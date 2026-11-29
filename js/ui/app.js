// App: liga GPS, rota, previsão, mapa e painel.
import { criarMapa } from './mapa.js';
import { abrir } from './armazem.js';
import { escolher, aviso } from './dialogo.js';
import { montarMenu } from './telas.js';
import { criarLinha, proximaCurva, situacao, pontoEm } from '../nucleo/rota.js';
import { FiltroGps } from '../nucleo/gps.js';
import { Processador, montarTravessia } from '../nucleo/processar.js';
import { montarContinuacao } from '../nucleo/continuar.js';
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
  filtro: new FiltroGps(), proc: null, aprendiz: new Aprendiz({ kPerfil: 1 }), paradas: new Paradas(),
  est: new EstadoCansaco(), cam: null, d: null, p: null, acc: null, sit: null,
  rastro: [], avisadas: new Set(), ultFix: 0, rumoMov: null, bussola: null, prev: null, ultPrev: 0,
  wl: null, faixaAte: 0, chegou: {}, descobertas: [], descLinhas: [], ganchos: { posicao: [], caminhada: [] },
};

async function carregar() {
  const [trilha, relevoJson] = await Promise.all(['dados/trilha.json', 'dados/relevo.json'].map((u) => fetch(u).then((r) => r.json())));
  S.trilha = trilha; S.relevo = criarRelevo(relevoJson);
  S.linhaBase = criarLinha(trilha.principal.pts); S.linha = S.linhaBase;
  S.curvas = trilha.principal.curvas; S.pontos = trilha.pontos;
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
  const ant = (await S.db.todos('caminhadas')).filter((c) => c.autor === S.autor && !c.emCurso && c.pessoas === pessoas && c.estado && c.estado.aprendiz).sort((a, b) => (b.fim || 0) - (a.fim || 0))[0];
  S.aprendiz = ant ? new Aprendiz({ estado: ant.estado.aprendiz }) : new Aprendiz({ kPerfil: kPerfil(perfil) });
  S.paradas = ant && ant.estado.paradasM ? new Paradas(ant.estado.paradasM) : new Paradas();
  S.est = new EstadoCansaco();
  S.filtro = new FiltroGps(); S.rastro = []; S.avisadas.clear(); S.chegou = {};
  // sentido: ida, a não ser que o GPS já mostre que você está mais perto do Caldeirão
  S.sentido = S.p && S.d != null && S.d > S.linha.len / 2 ? 'volta' : 'ida'; S.db.setConf('sentido', S.sentido); botoes();
  S.d = null;
  S.cam = { id: crypto.randomUUID(), autor: S.autor, inicio: agora(), fim: null, emCurso: true, pessoas, perfil, trechos: [], paradas: [] };
  novoProcessador(null);
  $('novaVersao').hidden = true;
  S.ganchos.caminhada.forEach((f) => f('inicio'));
  await salvar();
  return true;
}

export async function encerrarCaminhada() {
  if (!S.cam) return;
  desligarGps();
  S.proc.fechar(agora());
  S.ganchos.caminhada.forEach((f) => f('fim'));
  S.cam.fim = agora(); S.cam.emCurso = false;
  await salvar();
  S.cam = null; S.rastro = []; S.rastroAnterior = null;
  mapa.setCamadas({ rastro: [] });
  aviso('Caminhada encerrada e guardada.');
  atualizar();
}

export async function salvar() {
  if (!S.cam) return;
  S.cam.alterado = Date.now();
  S.cam.rastro = compactarRastro(S.rastro);
  S.cam.estado = { sentido: S.sentido, d: S.d, aprendiz: S.aprendiz.toJSON(), paradasM: S.paradas.toJSON(), est: S.est.toJSON(), estT: S.proc ? S.proc.estT : null, distancia: S.filtro.distancia, gps: S.gps, avisadas: [...S.avisadas], chegou: S.chegou };
  await S.db.put('caminhadas', S.cam);
}
let tSalvar = null;
const salvarDepois = () => { if (!tSalvar) tSalvar = setTimeout(() => { tSalvar = null; salvar(); }, 5000); };

async function retomar() {
  const c = (await S.db.todos('caminhadas')).find((x) => x.emCurso && x.autor === S.autor);
  if (!c) return;
  // aberta há mais de 6 h (ex.: teste de ontem não encerrado): perguntar
  if (Date.now() - (c.alterado || c.inicio) > 6 * 3600e3) {
    const v = await escolher('Caminhada antiga aberta', `Começou em ${new Date(c.inicio).toLocaleString('pt-BR')} e não foi encerrada.`, [{ texto: 'Encerrar e começar nova', valor: 'nova' }, { texto: 'Continuar essa', valor: 'cont', classe: 'sec' }], { fechavel: false });
    if (v === 'nova') { c.emCurso = false; c.fim = c.alterado || c.inicio; await S.db.put('caminhadas', c); return; }
  }
  S.cam = c; const e = c.estado || {};
  S.rastro = expandirRastro(c.rastro || []);
  S.sentido = e.sentido || S.sentido; S.d = e.d ?? null;
  S.aprendiz = e.aprendiz ? new Aprendiz({ estado: e.aprendiz }) : new Aprendiz({ kPerfil: kPerfil(c.perfil) });
  S.paradas = new Paradas(e.paradasM || {}); S.est = new EstadoCansaco(e.est || {});
  c.trechos ||= []; c.paradas ||= [];
  novoProcessador(e.estT ?? null);
  S.filtro = new FiltroGps(); S.filtro.distancia = e.distancia || 0;
  if (S.rastro.length) { const u = S.rastro[S.rastro.length - 1]; S.p = [u[0], u[1]]; }
  if (c.continuacaoDe) { const o = await S.db.get('caminhadas', c.continuacaoDe); S.rastroAnterior = o ? expandirRastro(o.rastro || []) : null; }
  S.avisadas = new Set(e.avisadas || []); S.chegou = e.chegou || {};
  // o toque em "Continuar" também libera a vibração (o Chrome bloqueia antes do primeiro toque)
  await escolher('Caminhada retomada', `Continuando de onde parou (${S.sentido === 'ida' ? 'ida' : 'volta'}).`, [{ texto: 'Continuar', valor: 1 }], { fechavel: false });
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
  const r = S.filtro.push({ lat: c.latitude, lon: c.longitude, acc: c.accuracy, t });
  if (r.aceito) { S.ultFix = agora(); S.ultFixReal = Date.now(); }
  if (!r.aceito) { if (MOTIVO[r.motivo]) estado(`GPS: ${MOTIVO[r.motivo]} (precisão ${Math.round(c.accuracy)} m)`); return; }
  estado(`GPS ok · precisão ${Math.round(r.acc)} m`);
  if (!S.p && S.seguir) mapa.zoomPara(600);            // primeira posição: aproxima
  S.p = r.p; S.acc = r.acc;
  S.sit = situacao({ linha: S.linha, alternativas: S.alts, descobertas: S.descLinhas, p: r.p, acc: r.acc, d: S.d });
  S.d = S.sit.d;
  if (S.sit.fora && !S.foraAvisado) { S.foraAvisado = true; navigator.vibrate?.([500, 200, 500]); } else if (!S.sit.fora) S.foraAvisado = false;
  // chegou ao Caldeirão e começou a voltar sem tocar em "Ida": muda para a volta sozinho
  if (S.sentido === 'ida' && S.chegou.ida && S.d < S.linha.len - 150) {
    S.sentido = 'volta'; S.db.setConf('sentido', 'volta'); S.ultPrev = 0; botoes();
    faixa('Volta: mudei para a volta sozinho. Destino agora é o início.', '', 10000); navigator.vibrate?.([300, 100, 300]);
  }
  // na travessia da fazenda não há caminho conhecido: afastar-se da reta não é "fora da rota"
  if (S.sit.fora && S.sit.dist < 150 && pisoEm(S.sit.d) === 'fazenda') { S.sit.fora = false; S.sit.fazenda = true; }
  // rumo do movimento (≥ 15 m atrás, se andou a > 0,5 m/s)
  for (let i = S.rastro.length - 1; i >= 0; i--) {
    const q = S.rastro[i], dd = dist(q, r.p);
    if (dd >= 15) { if (dd / Math.max(1, (t - q[2]) / 1000) > 0.5) { const nv = rumo(q, r.p); S.rumoMov = S.rumoMov == null ? nv : (S.rumoMov + difAng(S.rumoMov, nv) * 0.5 + 360) % 360; } break; }
  }
  if (S.cam) {
    const u = S.rastro[S.rastro.length - 1];
    if (!u || dist(u, r.p) >= 3 || t - u[2] >= 15000) S.rastro.push([r.p[0], r.p[1], t]);
    S.proc.push({ p: r.p, t, acc: r.acc, d: S.filtro.distancia }, S.d);
    salvarDepois();
  }
  S.ganchos.posicao.forEach((f) => f({ p: r.p, acc: r.acc, sit: S.sit, t }));
  atualizar();
}

function pisoEm(d) {
  const c = S.linha.cumD; let lo = 0, hi = c.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= d) lo = m; else hi = m; }
  return S.linha.piso[hi];
}

function novoProcessador(estT) {
  S.proc = new Processador({ linha: S.linha, relevo: S.relevo, aprendiz: S.aprendiz, paradas: S.paradas, est: S.est, estT, trechos: S.cam.trechos, listaParadas: S.cam.paradas });
}

// descoberta como travessia da fazenda (null = volta à reta)
export function usarTravessia(desc) {
  if (desc) { const r = montarTravessia(S.trilha, S.relevo, desc.pts); S.linha = criarLinha(r.pts); S.curvas = r.curvas; S.pontos = r.pontos; }
  else { S.linha = S.linhaBase; S.curvas = S.trilha.principal.curvas; S.pontos = S.trilha.pontos; }
  if (S.proc) S.proc.linha = S.linha;
  mapa.setCamadas({ travessia: desc ? desc.pts : null });
  S.d = null; S.ultPrev = 0; atualizar();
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
    if (S.giroModo === 'bussola' && Math.abs(difAng(mapa.getGiro(), S.bussola)) > 1.5 && performance.now() - (S.tGiro || 0) > 66) {
      S.tGiro = performance.now(); mapa.setGiro(S.bussola); if (S.seguir && S.p) mapa.centrar(S.p);
    }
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
  return { t: `Vire à ${c.lado}`, sub: c.ramo ? `não pegue: ${c.ramo}` : '' };
}

export function atualizar() {
  if (!S.trilha || !mapa) return;
  const L = S.linha.len, ida = S.sentido === 'ida';
  const d = S.d ?? (ida ? 0 : L);
  const feito = ida ? d : L - d, falta = ida ? L - d : d;
  if (S.p) { $('vFeito').textContent = km(feito); $('vFalta').textContent = km(falta); }
  const pc = proximaCurva(S.curvas, d, S.sentido);
  // previsão a cada 5 s
  if (S.p && agora() - S.ultPrev > 5000) {
    S.ultPrev = agora();
    const e = S.est.copia(), estT = S.proc && S.proc.estT; if (estT != null) e.avancar({ d: 0, dh: 0, G: 0, dt: Math.max(0, (agora() - estT) / 1000) });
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
  } else if (S.sit && S.sit.fazenda) {
    const alvo = S.pontos.find((x) => x.id === (ida ? 'pontoA' : 'porteira'));
    $('seta').textContent = '⤳'; $('curvaTxt').textContent = 'Travessia da fazenda';
    $('curvaSub').textContent = `sem caminho conhecido: siga para ${ida ? 'o Ponto A' : 'a porteira'} (${km(dist(S.p, [alvo.lat, alvo.lon]))})`;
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
    else if (semGps) faixa(`Sem posição boa do GPS há ${Math.round((agora() - S.ultFix) / 1000)} s: o mapa mostra a última`, 'perigo', 0);
    else $('faixa').hidden = true;
  }
  // mapa
  mapa.setCamadas({ eu: S.p ? { p: S.p, acc: S.acc, rumo: S.giroModo === 'bussola' ? S.bussola : S.rumoMov } : null, rastro: S.rastroAnterior ? S.rastroAnterior.concat(S.rastro) : S.rastro, destaque: pc && pc.falta < 300 ? pc.curva.id : null });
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
  const mostrarFaixa = () => {
    const reg = S.reg;
    if (!reg || !reg.waiting || !navigator.serviceWorker.controller) return;
    if (S.cam && S.cam.emCurso) { setTimeout(mostrarFaixa, 60000); return; }      // nunca no meio de uma caminhada
    $('novaVersao').hidden = false;
    $('bAtualizar').onclick = () => reg.waiting && reg.waiting.postMessage('pular');
  };
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    S.reg = reg;
    mostrarFaixa();
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed') mostrarFaixa(); }); });
  }).catch(() => {});
  let recarregando = false; const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha && !recarregando) { recarregando = true; location.reload(); } });
  navigator.serviceWorker.ready.then(async () => {
    if (!(await S.db.conf('offlineAvisado', false))) { await S.db.setConf('offlineAvisado', true); aviso('Pronto: o mapa já funciona sem internet.', 5000); }
    // versão nova chegou neste celular? guarda quando
    const v = await versaoAtual();
    if (v && v.numero !== (await S.db.conf('versaoVista', null))) {
      const primeira = !(await S.db.conf('versaoVista', null));
      await S.db.setConf('versaoVista', v.numero); await S.db.setConf('atualizadaEm', Date.now());
      if (!primeira) aviso(`Mapa atualizado para a versão ${v.numero}.`, 5000);
    }
  });
}

// continuar neste celular a caminhada em andamento que chegou de outra pessoa (info = {posConferida, dist})
export async function continuarCaminhada(origem, info = {}) {
  const reg = await S.db.get('perfis', origem.pessoaDe || origem.autor);   // numa corrente, o nome é de quem são os números
  const nome = (reg && reg.versoes && reg.versoes.length && reg.versoes[reg.versoes.length - 1].apelido) || (origem.perfil && origem.perfil.apelido) || 'outra pessoa';
  const e0 = origem.estado || {}, L = S.linha.len, feito = e0.d == null ? null : (e0.sentido === 'volta' ? L + (L - e0.d) : e0.d);
  const onde = info.posConferida ? `Vocês estão a ${Math.round(info.dist)} m do último ponto dela.` : 'Não conferi a distância (o GPS deste celular está desligado).';
  let v = await escolher(`Continuar a caminhada de ${nome}?`, `${e0.sentido === 'volta' ? 'Na volta' : 'Na ida'}${feito != null ? `, ${km(feito)} feitos` : ''}. ${onde} Este celular passa a gravar daqui, com o ritmo que já foi aprendido.`, [{ texto: 'Continuar', valor: 'sim' }, { texto: 'Não', valor: 'nao', classe: 'sec' }], { fechavel: false });
  if (v !== 'sim') {
    v = await escolher('Tem certeza?', `A caminhada de ${nome} não vai continuar neste celular. Dá para ler o QR de novo depois.`, [{ texto: 'Sim, não continuar', valor: 'nao' }, { texto: 'Voltar e continuar', valor: 'sim', classe: 'sec' }], { fechavel: false });
    if (v !== 'sim') return false;
  }
  if (S.cam && S.cam.emCurso) {
    const ok = await escolher('Você já tem uma caminhada aberta', `Ela será encerrada e guardada (rastro, ritmo e descobertas) antes de continuar a de ${nome}. Isso não dá para desfazer.`, [{ texto: 'Encerrar e continuar', valor: 1 }, { texto: 'Cancelar', valor: null, classe: 'sec' }], { fechavel: false });
    if (!ok) return false;
    await encerrarCaminhada();
  }
  const meu = await perfilAtual();
  const como = await escolher('Continuar como quem?', `Os números desta parte ficam com quem você escolher. Os dados pessoais de ${nome} não aparecem aqui.`, [{ texto: `Com o meu perfil${meu ? ` (${meu.apelido})` : ''}`, valor: 'eu' }, { texto: `Como ${nome}`, valor: 'origem' }], { fechavel: false });
  const nova = montarContinuacao({ origem, eu: S.autor, comoQuem: como, meuPerfil: meu, agora: agora(), id: crypto.randomUUID() });
  const e = nova.estado;
  S.sentido = e.sentido || 'ida'; S.db.setConf('sentido', S.sentido);
  S.aprendiz = e.aprendiz ? new Aprendiz({ estado: e.aprendiz }) : new Aprendiz({ kPerfil: kPerfil(nova.perfil) });
  S.paradas = new Paradas(e.paradasM || {}); S.est = new EstadoCansaco(e.est || {});
  S.filtro = new FiltroGps(); S.rastro = []; S.d = e.d ?? null; S.avisadas = new Set(e.avisadas || []); S.chegou = e.chegou || {};
  S.cam = nova; novoProcessador(null);
  S.rastroAnterior = expandirRastro(origem.rastro || []);
  const cont = await S.db.conf('continuadas', []); cont.push(origem.id); await S.db.setConf('continuadas', cont);
  $('novaVersao').hidden = true;
  S.ganchos.caminhada.forEach((f) => f('inicio'));
  await salvar();
  if (!S.gps) ligarGps();
  S.ultPrev = 0; botoes(); atualizar();
  aviso(`Continuando a caminhada de ${nome}.`);
  return true;
}

// versão que está rodando (vem do service worker): {numero, publicada} ou null
export function versaoAtual() {
  const c = navigator.serviceWorker && navigator.serviceWorker.controller;
  if (!c) return Promise.resolve(null);
  return new Promise((ok) => {
    const ch = new MessageChannel(); const t = setTimeout(() => ok(null), 2000);
    ch.port1.onmessage = (e) => { clearTimeout(t); ok(e.data); };
    c.postMessage('versao', [ch.port2]);
  });
}

// botão do menu: procura agora e oferece a versão nova
export async function procurarAtualizacao() {
  if (!navigator.onLine) { aviso('Sem internet: conecte e tente de novo.'); return; }
  const reg = S.reg; if (!reg) { aviso('Não deu para procurar: abra pelo link no Chrome.'); return; }
  aviso('Procurando atualização…', 15000);
  try { await reg.update(); } catch { aviso('Não consegui falar com o site. Tente de novo.'); return; }
  const t0 = Date.now();
  while (!reg.waiting && reg.installing && Date.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 300));
  const v = await versaoAtual();
  if (!reg.waiting) { aviso(`Você já tem a versão mais recente${v ? ` (${v.numero})` : ''}.`, 5000); return; }
  const texto = S.cam && S.cam.emCurso ? 'O mapa recarrega e a caminhada continua de onde está.' : 'O mapa recarrega em seguida.';
  const ok = await escolher('Nova versão disponível', texto, [{ texto: 'Atualizar agora', valor: 1 }, { texto: 'Depois', valor: null, classe: 'sec' }]);
  if (ok) { if (S.cam) await salvar(); reg.waiting.postMessage('pular'); }
}

// ---------- simulação (?sim=1) ----------
function simular() {
  let d = S.d ?? (URLP.get('de') ? +URLP.get('de') : S.sentido === 'ida' ? 0 : S.linha.len);   // ?de=9000 começa adiante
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

export const api = { S, mapa: null, versaoAtual, procurarAtualizacao, continuarCaminhada, agora, atualizar, salvar, encerrarCaminhada, aplicarTema, perfilAtual, faixa, aviso, escolher, ligarGps, desligarGps, usarTravessia, SIM };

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
  window.__trilha = api;                                   // ajuda para conferir pelo console
  if (SIM) aviso('Modo simulação: o GPS anda sozinho pela trilha, 20× mais rápido.');
  const { iniciarExtras } = await import('./telas.js');
  iniciarExtras?.(api);
}
iniciar().catch((e) => { console.error(e); document.body.insertAdjacentHTML('afterbegin', '<p style="padding:12px;background:#c1121f;color:#fff">Erro ao abrir o mapa. Recarregue a página.</p>'); });
