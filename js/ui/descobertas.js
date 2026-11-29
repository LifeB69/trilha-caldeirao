// Rotas descobertas (gravadas fora de toda linha conhecida) e importação de GPX (Strava).
import { Detector, Passagem, juntar } from '../nucleo/descoberta.js';
import { criarLinha, situacao } from '../nucleo/rota.js';
import { lerGpx, gerarGpx, Processador } from '../nucleo/processar.js';
import { FiltroGps } from '../nucleo/gps.js';
import { Aprendiz, Paradas, EstadoCansaco, kPerfil, vBase } from '../nucleo/ritmo.js';
import { compactarRastro } from '../nucleo/pacote.js';
import { dist, comprimentoCum, xy, ll, reamostrar } from '../nucleo/geo.js';
import { el, abrirTela, fecharMenu, registrarItem, compartilharOuBaixar, pedirTexto } from './telas.js';

const comp = (pts) => comprimentoCum(pts).at(-1) || 0;
const km = (m) => (m >= 1000 ? (m / 1000).toFixed(2).replace('.', ',') + ' km' : Math.round(m) + ' m');

export async function recarregar(api) {
  const { S } = api;
  S.descobertas = (await S.db.todos('descobertas')).sort((a, b) => a.criado - b.criado);
  S.descLinhas = S.descobertas.map((d) => ({ id: d.id, nome: d.nome, linha: criarLinha(d.pts) }));
  api.mapa.setCamadas({ descobertas: S.descobertas.map((d) => ({ pts: d.pts })) });
}

function distMedia(a, b) {
  let s = 0, n = 0;
  for (let i = 0; i < b.length; i += Math.max(1, Math.floor(b.length / 30))) { let m = Infinity; for (const q of a) m = Math.min(m, dist(q, b[i])); s += m; n++; }
  return n ? s / n : Infinity;
}

export async function novoTrecho(api, pts, { silencioso = false } = {}) {
  const { S } = api;
  for (const d of S.descobertas) {
    const r = juntar(d.pts, pts, d.passagens || 1);
    if (r.media) {
      d.pts = r.media.map((p) => [+p[0].toFixed(6), +p[1].toFixed(6)]); d.passagens = (d.passagens || 1) + 1; d.alterado = Date.now();
      await S.db.put('descobertas', d); await recarregar(api);
      if (!silencioso) api.aviso(`${d.nome}: mesmo caminho, linha ajustada (${d.passagens} passagens).`);
      return;
    }
  }
  let partes = [pts];
  const perto = S.descobertas.map((d) => ({ d, m: distMedia(d.pts, pts) })).sort((a, b) => a.m - b.m)[0];
  if (perto && perto.m < 60) partes = juntar(perto.d.pts, pts, 1).separados;
  for (const parte of partes) {
    const n = S.descobertas.length + 1, agora = Date.now();
    const reg = { id: crypto.randomUUID(), nome: `Descoberta ${n}`, autor: S.autor, criado: agora, alterado: agora, passagens: 1, pts: reamostrar(parte, 5).map((p) => [+p[0].toFixed(6), +p[1].toFixed(6)]) };
    await S.db.put('descobertas', reg); S.descobertas.push(reg);
    if (!silencioso) api.aviso(`${reg.nome} guardada (${km(comp(reg.pts))}). Dê um nome no menu.`);
  }
  await recarregar(api);
}

function ligaFazenda(api, d) {
  const { S } = api, por = S.trilha.pontos.find((p) => p.id === 'porteira'), pa = S.trilha.pontos.find((p) => p.id === 'pontoA');
  const a = d.pts[0], b = d.pts.at(-1), P = [por.lat, por.lon], A = [pa.lat, pa.lon];
  return (dist(a, P) < 80 && dist(b, A) < 80) || (dist(a, A) < 80 && dist(b, P) < 80);   // a descoberta começa onde se afastou da reta
}

async function tela(api) {
  const { S } = api;
  const travessia = await S.db.conf('travessia', null);
  const lista = el('div', {});
  if (!S.descobertas.length) lista.append(el('p', {}, 'Nenhuma ainda. Quando vocês andarem por um caminho que nenhum mapa tem (por exemplo dentro da fazenda), o mapa grava sozinho e guarda aqui. Na volta, se passarem pelo mesmo caminho, ele ajusta a linha; se for outro, cria uma nova.'));
  for (const d of S.descobertas) {
    const usando = travessia === d.id;
    lista.append(el('h3', {}, d.nome), el('p', { class: 'sub' }, `${km(comp(d.pts))} · ${d.passagens || 1} ${d.passagens > 1 ? 'passagens' : 'passagem'}${d.via && d.autor !== S.autor ? ' · recebida' : ''}${usando ? ' · usada como travessia' : ''}`),
      el('button', { onclick: async () => { const t = await pedirTexto(api, 'Nome da rota', d.nome); if (t) { d.nome = t.slice(0, 40); d.alterado = Date.now(); await S.db.put('descobertas', d); await recarregar(api); tela(api); } } }, 'Renomear'),
      ...(ligaFazenda(api, d) ? [el('button', { onclick: async () => { await S.db.setConf('travessia', usando ? null : d.id); api.usarTravessia(usando ? null : d); fecharMenu(); api.aviso(usando ? 'Voltou a usar a reta da fazenda.' : 'Esta rota agora é a travessia da fazenda.'); } }, usando ? 'Deixar de usar como travessia' : 'Usar como travessia da fazenda')] : []),
      el('button', { onclick: () => compartilharOuBaixar(api, `${d.nome}.gpx`, gerarGpx([{ nome: d.nome, pts: d.pts }]), 'application/gpx+xml') }, 'Exportar GPX'),
      el('button', { onclick: async () => { const v = await api.escolher(`Apagar "${d.nome}"?`, 'Não dá para desfazer.', [{ texto: 'Apagar', valor: 1 }, { texto: 'Cancelar', valor: null, classe: 'sec' }]); if (!v) return; if (usando) { await S.db.setConf('travessia', null); api.usarTravessia(null); } await S.db.apagar('descobertas', d.id); await recarregar(api); tela(api); } }, 'Apagar'));
  }
  abrirTela('Rotas descobertas',
    ...(S.descobertas.length ? [el('button', { onclick: () => compartilharOuBaixar(api, 'rotas-descobertas.gpx', gerarGpx(S.descobertas.map((d) => ({ nome: d.nome, pts: d.pts }))), 'application/gpx+xml') }, 'Exportar todas em GPX')] : []),
    lista);
}

// GPX do Strava (ou de outro app): vira caminhada importada (ensina o ritmo) e passa pelo detector de descobertas
async function importar(api) {
  const { S } = api;
  const inp = el('input', { type: 'file', accept: '.gpx,application/gpx+xml,text/xml' });
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    const pts = lerGpx(await f.text());
    if (pts.length < 10) { api.aviso('Não achei pontos de trilha nesse arquivo.'); return; }
    const pessoas = await api.escolher('Quantas pessoas andavam juntas nessa gravação?', null, [{ texto: 'Sozinho', valor: 1 }, { texto: 'Em 2', valor: 2 }, { texto: 'Em 3', valor: 3 }, { texto: 'Cancelar', valor: null, classe: 'sec' }]);
    if (!pessoas) return;
    api.aviso('Processando o GPX…', 2000);
    const perfil = await api.perfilAtual();
    const cam = { id: crypto.randomUUID(), autor: S.autor, importada: true, nomeArquivo: f.name.slice(0, 60), inicio: pts[0][2], fim: pts.at(-1)[2], emCurso: false, pessoas, perfil, trechos: [], paradas: [] };
    // começa do que já foi aprendido (última caminhada minha com o mesmo número de pessoas), não do zero
    const ant = (await S.db.todos('caminhadas')).filter((c) => c.autor === S.autor && !c.emCurso && c.pessoas === pessoas && c.estado && c.estado.aprendiz).sort((a, b) => (b.fim || 0) - (a.fim || 0))[0];
    const aprendiz = ant ? new Aprendiz({ estado: structuredClone(ant.estado.aprendiz) }) : new Aprendiz({ kPerfil: kPerfil(perfil) }), paradas = new Paradas(), est = new EstadoCansaco();
    const proc = new Processador({ linha: S.linha, relevo: S.relevo, aprendiz, paradas, est, trechos: cam.trechos, listaParadas: cam.paradas });
    const filtro = new FiltroGps(), det = new Detector(), novos = [], rastro = [];
    const temTempo = pts.every((p) => Number.isFinite(p[2]));
    let d = null;
    pts.forEach((p, i) => {
      const t = temTempo ? p[2] : i * 1000;
      const r = filtro.push({ lat: p[0], lon: p[1], acc: 8, t });
      if (!r.aceito) return;
      const sit = situacao({ linha: S.linha, alternativas: S.alts, descobertas: S.descLinhas, p: r.p, acc: 8, d });
      d = sit.d; rastro.push([r.p[0], r.p[1], t]);
      if (temTempo) proc.push({ p: r.p, t, acc: 8, d: filtro.distancia }, d);
      if (sit.dist <= 1000) { const ev = det.push(r.p, sit.perto ? sit.perto.dist : sit.dist, 8); if (ev) novos.push(ev.pts); }
    });
    const evf = det.fechar(); if (evf) novos.push(evf.pts);
    if (temTempo) proc.fechar(pts.at(-1)[2]);
    cam.rastro = compactarRastro(rastro); cam.alterado = Date.now();
    cam.estado = { aprendiz: aprendiz.toJSON(), paradasM: paradas.toJSON(), est: est.toJSON(), distancia: filtro.distancia };
    await S.db.put('caminhadas', cam);
    for (const n of novos) await novoTrecho(api, n, { silencioso: true });
    const mov = cam.trechos.reduce((s, x) => s + x.t, 0);
    abrirTela('GPX importado',
      el('p', {}, `${f.name}: ${km(filtro.distancia)}${temTempo ? `, ${Math.round(mov / 60)} min em movimento, ${cam.paradas.length} paradas` : ' (sem horários: só serve para rotas, não para ritmo)'}.`),
      ...(temTempo ? [el('p', {}, `Ritmo no plano: ${Math.round(Math.exp(aprendiz.u('plano')) * 100)} % da média de caminhantes (${(vBase(0) * Math.exp(aprendiz.u('plano')) * 3.6).toFixed(1).replace('.', ',')} km/h). A próxima caminhada com ${pessoas === 1 ? '1 pessoa' : pessoas + ' pessoas'} começa daqui.`)] : []),
      el('p', {}, novos.length ? `${novos.length} trecho(s) fora dos mapas viraram rotas descobertas.` : 'Nenhum trecho novo fora dos mapas.'));
  };
  inp.click();
}

export async function iniciarDescobertas(api) {
  const { S } = api;
  await recarregar(api);
  const det = new Detector(), pass = new Passagem();
  // passou de novo por uma descoberta (ex.: na volta): se cobriu boa parte dela, a linha é ajustada pela média
  const fimPassagem = (fim) => {
    if (!fim) return;
    const dd = S.descobertas.find((x) => x.id === fim.id);
    if (dd && comp(fim.pts) >= 0.6 * comp(dd.pts)) novoTrecho(api, fim.pts);
  };
  S.ganchos.posicao.push(({ p, acc, sit }) => {
    if (!S.cam || !sit || sit.dist > 1000) return;     // longe da trilha (rua, cidade) não é descoberta
    const ev = det.push(p, sit.perto ? sit.perto.dist : sit.dist, acc);
    if (ev) novoTrecho(api, ev.pts);
    fimPassagem(pass.push(p, sit.perto && sit.perto.tipo === 'descoberta' ? sit.perto.id : null));
  });
  S.ganchos.caminhada.push((fase) => { if (fase === 'fim') { const ev = det.fechar(); if (ev) novoTrecho(api, ev.pts); fimPassagem(pass.push(null, null)); } });
  registrarItem({ texto: 'Rotas descobertas', abrir: tela });
  registrarItem({ texto: 'Importar GPX (Strava)', abrir: importar });
  const tid = await S.db.conf('travessia', null);
  if (tid) { const dd = S.descobertas.find((x) => x.id === tid); if (dd) api.usarTravessia(dd); }
  // simulação com desvio (?sim=1&desvio=1): na fazenda, o caminhante sai até 60 m para o lado
  if (api.SIM && new URLSearchParams(location.search).get('desvio') === '1') {
    const por = S.trilha.pontos.find((p) => p.id === 'porteira').d, pa = S.trilha.pontos.find((p) => p.id === 'pontoA').d;
    S.simDesvio = (d, p) => {
      if (d < por || d > pa) return p;
      const q = xy(p[0], p[1]), off = 60 * Math.sin(Math.PI * (d - por) / (pa - por));
      return ll(q[0] + off, q[1] - off * 0.3);
    };
  }
}
