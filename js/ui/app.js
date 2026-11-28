// App: liga GPS, rota, previsão, mapa e painel.
import { criarMapa } from './mapa.js';
import { abrir } from './armazem.js';
import { escolher, aviso } from './dialogo.js';
import { montarMenu } from './telas.js';
import { criarLinha, projetar, pecas, proximaCurva, situacao, pontoEm } from '../nucleo/rota.js';
import { FiltroGps, Segmentador } from '../nucleo/gps.js';
import { Aprendiz, Paradas, EstadoCansaco, prever, kPerfil } from '../nucleo/ritmo.js';
import { criarRelevo } from '../nucleo/relevo.js';
import { dist, rumo, difAng } from '../nucleo/geo.js';
import { compactarRastro, expandirRastro } from '../nucleo/pacote.js';

const URLP = new URLSearchParams(location.search);
const SIM = URLP.get('sim') === '1';
let relogioSim = Date.now();
export const agora = () => (SIM ? relogioSim : Date.now());
const $ = (id) => document.getElementById(id);
const hhmm = (ms) => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const km = (m) => (m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m) + ' m');

export const S = {
  sentido: 'ida', giroModo: 'norte', seguir: false, gps: false, watch: null,
  filtro: new FiltroGps(), seg: new Segmentador(), aprendiz: new Aprendiz({ kPerfil: 1 }), paradas: new Paradas(),
  est: new EstadoCansaco(), estT: null, cam: null, d: null, p: null, acc: null, sit: null,
  rastro: [], avisadas: new Set(), ultFix: 0, rumoMov: null, bussola: null, prev: null, ultPrev: 0,
  wl: null, faixaAte: 0, chegou: {}, descobertas: [], descLinhas: [], ganchos: { posicao: [], caminhada: [] },
};

async function carregar() {
  const [trilha, relevoJson] = await Promise.all(['dados/trilha.json', 'dados/relevo.json'].map((u) => fetch(u).then((r) => r.json())));
  S.trilha = trilha; S.relevo = criarRelevo(relevoJson);
  S.linhaBase = criarLinha(trilha.principal.pts); S.linha = S.linhaBase;
  S.alts = trilha.alternativas.map((a) => ({ id: a.id, nome: a.nome, linha: criarLinha(a.pts) }));
  S.db = await abrir(SIM ? 'trilha-simulacao' : 'trilha');   // a simulação nunca mistura com os dados reais
  S.autor = await S.db.conf('autor', null);
  if (!S.autor) { S.autor = crypto.randomUUID(); await S.db.setConf('autor', S.autor); }
  S.sentido = await S.db.conf('sentido', 'ida');
  S.giroModo = await S.db.conf('giro', 'norte');
  aplicarTema(await S.db.conf('tema', 'escuro'));
}

// ---------- perfil e caminhada ----------
export async function perfilAtual() {
  const p = await S.db.get('perfis', S.autor);
  return p && p.versoes && p.versoes.length ? p.versoes[p.versoes.length - 1] : null;
}

async function iniciarCaminhada() {
  const pessoas = await escolher('Quantas pessoas estão andando juntas?', 'O mapa aprende o ritmo do grupo que anda com este celular.', [
    { texto: 'Sozinho', valor: 1 }, { texto: 'Em 2', valor: 2 }, { texto: 'Em 3', valor: 3 }, { texto: 'Cancelar', valor: null, classe: 'sec' }]);
  if (!pessoas) return false;
  const perfil = await perfilAtual();
  const ant = (await S.db.todos('caminhadas')).filter((c) => !c.emCurso && c.pessoas === pessoas && c.estado && c.estado.aprendiz).sort((a, b) => (b.fim || 0) - (a.fim || 0))[0];
  S.aprendiz = ant ? new Aprendiz({ estado: ant.estado.aprendiz }) : new Aprendiz({ kPerfil: kPerfil(perfil) });
  S.paradas = ant && ant.estado.paradasM ? new Paradas(ant.estado.paradasM) : new Paradas();
  S.est = new EstadoCansaco(); S.estT = agora();
  S.filtro = new FiltroGps(); S.seg = new Segmentador(); S.rastro = []; S.d = null; S.avisadas.clear(); S.chegou = {};
  S.cam = { id: crypto.randomUUID(), autor: S.autor, inicio: agora(), fim: null, emCurso: true, pessoas, perfil, trechos: [], paradas: [], descobertas: [] };
  S.ganchos.caminhada.forEach((f) => f('inicio'));
  await salvar();
  return true;
}

export async function encerrarCaminhada() {
  if (!S.cam) return;
  desligarGps();
  for (const ev of S.seg.fechar()) tratarEvento(ev);
  S.ganchos.caminhada.forEach((f) => f('fim'));
  S.cam.fim = agora(); S.cam.emCurso = false;
  await salvar();
  S.cam = null; S.rastro = [];
  mapa.setCamadas({ rastro: [] });
  aviso('Caminhada encerrada e guardada.');
  atualizar();
}

export async function salvar() {
  if (!S.cam) return;
  S.cam.alterado = Date.now();
  S.cam.rastro = compactarRastro(S.rastro);
  S.cam.estado = { sentido: S.sentido, d: S.d, aprendiz: S.aprendiz.toJSON(), paradasM: S.paradas.toJSON(), est: S.est.toJSON(), estT: S.estT, distancia: S.filtro.distancia, gps: S.gps };
  await S.db.put('caminhadas', S.cam);
}
let tSalvar = null;
const salvarDepois = () => { if (!tSalvar) tSalvar = setTimeout(() => { tSalvar = null; salvar(); }, 5000); };

async function retomar() {
  const c = (await S.db.todos('caminhadas')).find((x) => x.emCurso);
  if (!c) return;
  S.cam = c; const e = c.estado || {};
  S.rastro = expandirRastro(c.rastro || []);
  S.sentido = e.sentido || S.sentido; S.d = e.d ?? null;
  S.aprendiz = e.aprendiz ? new Aprendiz({ estado: e.aprendiz }) : new Aprendiz({ kPerfil: kPerfil(c.perfil) });
  S.paradas = new Paradas(e.paradasM || {}); S.est = new EstadoCansaco(e.est || {}); S.estT = e.estT || agora();
  S.filtro = new FiltroGps(); S.filtro.distancia = e.distancia || 0;
  if (S.rastro.length) { const u = S.rastro[S.rastro.length - 1]; S.p = [u[0], u[1]]; }
  aviso('Caminhada retomada de onde parou.');
  if (e.gps) ligarGps();
}

// ---------- GPS ----------
function ligarGps() {
  if (SIM) simular();
  else if (!navigator.geolocation) { aviso('Este navegador não tem GPS.'); return; }
  else S.watch = navigator.geolocation.watchPosition(aoFix, aoErro, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  S.gps = true; S.ultFix = agora(); S.seguir = true;
  pedirTela(); botoes(); salvarDepois();
}
function desligarGps() {
  if (S.watch != null) navigator.geolocation.clearWatch(S.watch);
  clearInterval(S.simTimer); S.watch = null; S.gps = false;
  if (S.wl) { S.wl.release().catch(() => {}); S.wl = null; }
  botoes(); salvarDepois();
}
function aoErro(e) {
  if (e.code === 1) {
    desligarGps();
    escolher('Localização bloqueada', 'Libere a localização para este site: toque no cadeado ao lado do endereço → Permissões → Local → Permitir. Depois toque em GPS de novo.', [{ texto: 'Entendi', valor: 1 }]);
  } else estado('GPS: ainda procurando sinal…');
}

const MOTIVO = { precisao: 'sinal fraco', aguardando: 'esperando precisão melhor', salto: 'posição estranha ignorada', repetido: '' };
function aoFix(pos) {
  const c = pos.coords, t = SIM ? agora() : pos.timestamp;
  S.ultFix = agora();
  const r = S.filtro.push({ lat: c.latitude, lon: c.longitude, acc: c.accuracy, t });
  if (!r.aceito) { if (MOTIVO[r.motivo]) estado(`GPS: ${MOTIVO[r.motivo]} (precisão ${Math.round(c.accuracy)} m)`); return; }
  estado(`GPS ok · precisão ${Math.round(r.acc)} m`);
  if (!S.p && S.seguir) mapa.zoomPara(600);            // primeira posição: aproxima
  S.p = r.p; S.acc = r.acc;
  S.sit = situacao({ linha: S.linha, alternativas: S.alts, descobertas: S.descLinhas, p: r.p, acc: r.acc, d: S.d });
  S.d = S.sit.d;
  // rumo do movimento (≥ 15 m atrás, se andou a > 0,5 m/s)
  for (let i = S.rastro.length - 1; i >= 0; i--) {
    const q = S.rastro[i], dd = dist(q, r.p);
    if (dd >= 15) { if (dd / Math.max(1, (t - q[2]) / 1000) > 0.5) { const nv = rumo(q, r.p); S.rumoMov = S.rumoMov == null ? nv : (S.rumoMov + difAng(S.rumoMov, nv) * 0.5 + 360) % 360; } break; }
  }
  if (S.cam) {
    S.rastro.push([r.p[0], r.p[1], t]);
    for (const ev of S.seg.push({ p: r.p, t, acc: r.acc, d: S.filtro.distancia })) tratarEvento(ev);
    salvarDepois();
  }
  S.ganchos.posicao.forEach((f) => f({ p: r.p, acc: r.acc, sit: S.sit, t }));
  atualizar();
}

function decairCansaco(cobertoS = 0) {
  const t = agora();
  if (S.estT != null) { const livre = (t - S.estT) / 1000 - cobertoS; if (livre > 0) S.est.avancar({ d: 0, dh: 0, G: 0, dt: livre }); }
  S.estT = t;
}

function tratarEvento(ev) {
  if (!S.cam) return;
  if (ev.tipo === 'parada') { S.paradas.observarParada(ev.dur); S.cam.paradas.push({ inicio: ev.inicio, dur: Math.round(ev.dur) }); return; }
  const a = projetar(S.linha, ev.de, S.d), b = projetar(S.linha, ev.ate, S.d);
  let pc;
  if (a.dist < 40 && b.dist < 40 && Math.abs(b.d - a.d) > 0.5 * ev.d) pc = pecas(S.linha, a.d, b.d);
  else {
    const h0 = S.relevo.alt(ev.de[0], ev.de[1]), h1 = S.relevo.alt(ev.ate[0], ev.ate[1]);
    pc = [{ d: ev.d, G: h0 != null && h1 != null ? Math.max(-0.4, Math.min(0.4, (h1 - h0) / ev.d)) : 0, piso: 'estrada' }];
  }
  const dl = pc.reduce((s, q) => s + q.d, 0);
  if (dl < 1) return;
  decairCansaco(ev.t);
  S.aprendiz.observar({ pecas: pc, t: ev.t, Ecum: S.est.Ecum, B: S.est.B });
  S.paradas.observarMovimento(ev.t);
  for (const q of pc) S.est.avancar({ d: q.d, dh: q.G * q.d, G: q.G, dt: ev.t * q.d / dl });
  S.cam.trechos.push({ d: Math.round(dl), t: Math.round(ev.t), G: Math.round(pc.reduce((s, q) => s + q.G * q.d, 0) / dl * 1000) / 1000 });
}

// ---------- tela acesa, bateria ----------
function pedirTela() {
  if (!('wakeLock' in navigator) || !S.gps || document.visibilityState !== 'visible') return;
  navigator.wakeLock.request('screen').then((l) => { S.wl = l; }).catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { pedirTela(); atualizar(); } else salvar(); });
navigator.getBattery?.().then((b) => {
  const ver = () => { if (b.level <= 0.2 && !b.charging && !S.bateriaAvisada) { S.bateriaAvisada = true; faixa(`Bateria em ${Math.round(b.level * 100)} %. Diminua o brilho e use o carregador portátil.`, 'perigo', 15000); } };
  b.addEventListener('levelchange', ver); ver();
}).catch(() => {});

// ---------- bússola ----------
let ouvindoBussola = false, leituras = 0;
function ligarBussola() {
  if (ouvindoBussola) return;
  ouvindoBussola = true; leituras = 0;
  const ev = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
  addEventListener(ev, (e) => {
    if (e.alpha == null || (ev === 'deviceorientation' && !e.absolute)) return;
    leituras++;
    const ang = (screen.orientation && screen.orientation.angle) || 0;
    const h = ((360 - e.alpha + ang) % 360 + S.trilha.declinacao + 360) % 360;
    S.bussola = S.bussola == null ? h : (S.bussola + difAng(S.bussola, h) * 0.2 + 360) % 360;
    if (S.giroModo === 'bussola') { mapa.setGiro(S.bussola); if (S.seguir && S.p) mapa.centrar(S.p); }
  });
  setTimeout(() => { if (!leituras && S.giroModo === 'bussola') { aviso('Bússola indisponível neste navegador. Usando a direção da caminhada.'); setGiro('rumo'); } }, 3000);
}

// ---------- painel ----------
let mapa;
export function faixa(texto, tipo = '', ms = 8000) {
  const el = $('faixa'); el.textContent = texto; el.className = 'faixa ' + tipo; el.hidden = false; S.faixaAte = agora() + ms;
}
function estado(t) { $('estado').textContent = t; }

const SETAS = { curva: { esquerda: '↰', direita: '↱' }, bifurcacao: { esquerda: '↖', direita: '↗' } };
function textoCurva(c) {
  if (c.tipo === 'bifurcacao') return { t: `Mantenha à ${c.lado}`, sub: c.ramo ? `sai caminho: ${c.ramo}` : 'sai outro caminho' };
  return { t: `Vire à ${c.lado}`, sub: '' };
}

export function atualizar() {
  if (!S.trilha || !mapa) return;
  const L = S.linha.len, ida = S.sentido === 'ida';
  const d = S.d ?? (ida ? 0 : L);
  const feito = ida ? d : L - d, falta = ida ? L - d : d;
  if (S.p) { $('vFeito').textContent = km(feito); $('vFalta').textContent = km(falta); }
  const pc = proximaCurva(S.trilha.principal.curvas, d, S.sentido);
  // previsão a cada 5 s
  if (S.p && agora() - S.ultPrev > 5000) {
    S.ultPrev = agora();
    const e = S.est.copia(); if (S.estT != null) e.avancar({ d: 0, dh: 0, G: 0, dt: Math.max(0, (agora() - S.estT) / 1000) });
    S.prev = prever({ pts: S.linha.pts, dDe: d, dAte: ida ? L : 0, aprendiz: S.aprendiz, estado: e, paradas: S.paradas });
    S.prevCurva = pc ? prever({ pts: S.linha.pts, dDe: d, dAte: pc.curva.d, aprendiz: S.aprendiz, estado: e, paradas: S.paradas }) : null;
  }
  if (S.prev && S.p) {
    const t0 = agora();
    $('vChegada').textContent = hhmm(t0 + S.prev.t * 1000);
    $('vFaixa').textContent = `${hhmm(t0 + S.prev.tMin * 1000)}–${hhmm(t0 + S.prev.tMax * 1000)} · ${ida ? 'Caldeirão' : 'Início'}`;
  }
  // próxima curva / fora da rota
  if (!S.p) { $('curvaTxt').textContent = S.gps ? 'Procurando o GPS…' : 'Ligue o GPS'; $('curvaSub').textContent = S.gps ? 'melhor ao ar livre' : 'para ver onde você está'; $('seta').textContent = '◎'; }
  else if (S.sit && S.sit.fora) {
    $('seta').textContent = '⚠';
    $('curvaTxt').textContent = `Fora da rota · ${Math.round(S.sit.dist)} m`;
    $('curvaSub').textContent = S.sit.perto ? `Você está em: ${S.sit.perto.nome} (${S.sit.perto.tipo === 'descoberta' ? 'rota descoberta' : 'rota alternativa'})` : 'Volte para a linha laranja';
  } else if (falta < 30) {
    $('seta').textContent = '★'; $('curvaTxt').textContent = ida ? 'Você chegou ao Caldeirão!' : 'Você chegou ao início!'; $('curvaSub').textContent = '';
    if (!S.chegou[S.sentido]) { S.chegou[S.sentido] = 1; faixa(ida ? 'Chegou ao Caldeirão! Para voltar, toque em "Ida" para mudar para "Volta".' : 'Chegou ao início. Encerre a caminhada no Menu.', '', 15000); navigator.vibrate?.([300, 100, 300, 100, 300]); }
  } else if (pc) {
    const tc = textoCurva(pc.curva), min = S.prevCurva ? Math.max(1, Math.round(S.prevCurva.tMov / 60)) : null;
    $('seta').textContent = SETAS[pc.curva.tipo]?.[pc.curva.lado] || '↑';
    $('curvaTxt').textContent = `${pc.curva.id}: ${tc.t}`;
    $('curvaSub').textContent = `em ${km(pc.falta)}${min ? ` · ~${min} min` : ''}${tc.sub ? ' · ' + tc.sub : ''}`;
    const chave = S.sentido + pc.curva.id;
    if (pc.falta <= 60 && !S.avisadas.has(chave)) {
      S.avisadas.add(chave);
      faixa(`${pc.curva.id}: ${tc.t.toLowerCase()} em ${Math.round(pc.falta)} m`);
      navigator.vibrate?.([200, 100, 200]);
    }
  } else { $('seta').textContent = '↑'; $('curvaTxt').textContent = 'Siga a linha laranja'; $('curvaSub').textContent = ''; }
  // faixa: avisos temporários; depois, fora da rota e sem GPS
  if (agora() > S.faixaAte) {
    const semGps = S.gps && agora() - S.ultFix > 30000;
    if (S.sit && S.sit.fora && S.p) faixa(`Fora da rota: ${Math.round(S.sit.dist)} m da linha laranja`, 'perigo', 0);
    else if (semGps) faixa(`Sem sinal do GPS há ${Math.round((agora() - S.ultFix) / 1000)} s`, 'perigo', 0);
    else $('faixa').hidden = true;
  }
  // mapa
  mapa.setCamadas({ eu: S.p ? { p: S.p, acc: S.acc, rumo: S.giroModo === 'bussola' ? S.bussola : S.rumoMov } : null, rastro: S.rastro, destaque: pc && pc.falta < 300 ? pc.curva.id : null });
  if (S.giroModo === 'rumo' && S.rumoMov != null) mapa.setGiro(S.rumoMov);
  if (S.seguir && S.p) mapa.centrar(S.p);
  perfil(d);
}

function perfil(d) {
  const cv = $('perfil'), r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (!r.width) return;
  if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height);
  const pts = S.linha.pts, L = S.linha.len, ida = S.sentido === 'ida';
  let h0 = Infinity, h1 = -Infinity; for (const p of pts) { h0 = Math.min(h0, p[2]); h1 = Math.max(h1, p[2]); }
  const X = (dd) => (ida ? dd : L - dd) / L * r.width, Y = (h) => r.height - 4 - (h - h0) / (h1 - h0 || 1) * (r.height - 10);
  const cs = getComputedStyle(document.body);
  ctx.beginPath(); ctx.moveTo(X(pts[0][3]), r.height);
  for (const p of pts) ctx.lineTo(X(p[3]), Y(p[2]));
  ctx.lineTo(X(pts[pts.length - 1][3]), r.height); ctx.closePath();
  ctx.fillStyle = cs.getPropertyValue('--borda'); ctx.fill();
  if (S.p) { const x = X(d); ctx.fillStyle = cs.getPropertyValue('--acento'); ctx.fillRect(x - 1.5, 0, 3, r.height); }
  ctx.fillStyle = cs.getPropertyValue('--mut'); ctx.font = '11px system-ui'; ctx.fillText(`${Math.round(h1)} m`, 4, 11); ctx.fillText(`${Math.round(h0)} m`, 4, r.height - 4);
}

// ---------- botões ----------
const GIROS = { norte: ['N', 'Norte'], rumo: ['➤', 'Caminhada'], bussola: ['🧭', 'Bússola'], livre: ['↻', 'Livre'] };
function setGiro(m) {
  S.giroModo = m; S.db.setConf('giro', m);
  if (m === 'norte') mapa.setGiro(0);
  if (m === 'bussola') ligarBussola();
  mapa.setSeguir(S.seguir); botoes(); atualizar();
}
function botoes() {
  $('bGps').setAttribute('aria-pressed', String(S.gps));
  $('bSeguir').setAttribute('aria-pressed', String(S.seguir));
  $('icGiro').textContent = GIROS[S.giroModo][0]; $('txGiro').textContent = GIROS[S.giroModo][1];
  $('txSentido').textContent = S.sentido === 'ida' ? 'Ida' : 'Volta';
}
export function aplicarTema(t) {
  document.body.className = t; S.tema = t;
  document.querySelector('meta[name=theme-color]').content = t === 'claro' ? '#f4efe4' : '#0f1311';
  mapa?.setTema(t); atualizar();
}

function ligarBotoes() {
  $('bGps').onclick = async () => {
    if (S.gps) {
      const v = await escolher('GPS ligado', 'Pausar desliga o GPS e guarda a caminhada. Você pode ligar de novo depois.', [{ texto: 'Pausar GPS', valor: 'pausar' }, { texto: 'Encerrar caminhada', valor: 'encerrar', classe: 'sec' }, { texto: 'Continuar', valor: null, classe: 'sec' }]);
      if (v === 'pausar') desligarGps();
      if (v === 'encerrar') encerrarCaminhada();
      return;
    }
    if (!S.cam && !(await iniciarCaminhada())) return;
    ligarGps(); atualizar();
  };
  $('bSeguir').onclick = () => { S.seguir = !S.seguir; mapa.setSeguir(S.seguir); if (S.seguir && S.p) { mapa.centrar(S.p); mapa.zoomPara(500); } botoes(); };
  $('bGiro').onclick = () => setGiro({ norte: 'rumo', rumo: 'bussola', bussola: 'norte', livre: 'norte' }[S.giroModo]);
  $('bSentido').onclick = () => {
    S.sentido = S.sentido === 'ida' ? 'volta' : 'ida'; S.db.setConf('sentido', S.sentido);
    S.ultPrev = 0; botoes(); atualizar(); salvarDepois();
    aviso(S.sentido === 'volta' ? 'Volta: agora o destino é o início.' : 'Ida: o destino é o Caldeirão.');
  };
  $('bMenu').onclick = () => montarMenu(api);
  mapa.on('gesto', () => { if (S.seguir) { S.seguir = false; mapa.setSeguir(false); botoes(); } });
  mapa.on('giroManual', () => { if (S.giroModo !== 'livre') { S.giroModo = 'livre'; botoes(); } });
  mapa.on('norte', () => setGiro('norte'));
}

// ---------- atualização do app (service worker) ----------
function registrarSw() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const checar = () => {
      if (!reg.waiting || !navigator.serviceWorker.controller) return;
      if (S.cam && S.cam.emCurso) { setTimeout(checar, 60000); return; }      // nunca no meio de uma caminhada
      $('novaVersao').hidden = false;
      $('bAtualizar').onclick = () => reg.waiting && reg.waiting.postMessage('pular');
    };
    checar();
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed') checar(); }); });
  }).catch(() => {});
  let recarregando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recarregando) { recarregando = true; location.reload(); } });
}

// ---------- simulação (?sim=1) ----------
function simular() {
  let d = S.d ?? (S.sentido === 'ida' ? 0 : S.linha.len);
  const ruido = () => (Math.random() + Math.random() + Math.random() - 1.5) * 8e-5;
  clearInterval(S.simTimer);
  S.simTimer = setInterval(() => {
    relogioSim += 1000;
    const L = S.linha.len, dir = S.sentido === 'ida' ? 1 : -1;
    d = Math.max(0, Math.min(L, d + dir * 1.1));
    let p = pontoEm(S.linha, d);
    if (S.simDesvio) p = S.simDesvio(d, p);
    aoFix({ coords: { latitude: p[0] + ruido(), longitude: p[1] + ruido(), accuracy: 8 }, timestamp: relogioSim });
  }, 50);
}

export const api = { S, mapa: null, agora, atualizar, salvar, encerrarCaminhada, aplicarTema, perfilAtual, faixa, aviso, escolher, ligarGps, desligarGps, SIM };

async function iniciar() {
  await carregar();
  mapa = criarMapa($('mapa'), S.trilha); api.mapa = mapa;
  mapa.setTema(S.tema);
  requestAnimationFrame(() => { mapa.encaixar(); if (S.giroModo === 'bussola') ligarBussola(); });
  ligarBotoes(); botoes();
  await retomar();
  atualizar();
  setInterval(atualizar, 2000);
  registrarSw();
  if (SIM) { window.__trilha = api; aviso('Modo simulação: o GPS anda sozinho pela trilha, 20× mais rápido.'); }
  const { iniciarExtras } = await import('./telas.js');
  iniciarExtras?.(api);
}
iniciar().catch((e) => { console.error(e); document.body.insertAdjacentHTML('afterbegin', '<p style="padding:12px;background:#c1121f;color:#fff">Erro ao abrir o mapa. Recarregue a página.</p>'); });
