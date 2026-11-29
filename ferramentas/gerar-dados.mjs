// Gera dados/trilha.json e dados/relevo.json a partir de ferramentas/fontes/.
// Uso: node ferramentas/gerar-dados.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const ler = (p) => JSON.parse(readFileSync(new URL(p, raiz), 'utf8'));
const fontes = ler('ferramentas/fontes/dados.json');
const road = ler('ferramentas/fontes/road.json');
const osm = ler('ferramentas/fontes/osm.json');
const anadem = ler('ferramentas/fontes/anadem.json');

// Declinação magnética (WMM, pacote npm "geomagnetism", data 2026-11-29, ponto -16.307,-41.757).
// Calculada uma vez fora do repositório: -23.3497°. Negativo = oeste.
const DECLINACAO = -23.35;

const LAT0 = -16.307, LON0 = -41.757;
const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110574;
const xy = (p) => [(p[1] - LON0) * KX, (p[0] - LAT0) * KY];
const dm = (a, b) => { const A = xy(a), B = xy(b); return Math.hypot(A[0] - B[0], A[1] - B[1]); };
const r6 = (v) => Math.round(v * 1e6) / 1e6;

// ---------- relevo ----------
function alt(lat, lon) {
  const { x0, y1, rx, ry, W, H, data } = anadem;
  const fx = (lon - x0) / rx - 0.5, fy = (y1 - lat) / ry - 0.5;
  const i = Math.floor(fx), j = Math.floor(fy);
  if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return null;
  const tx = fx - i, ty = fy - j, v = (a, b) => data[b * W + a];
  return (v(i, j) * (1 - tx) + v(i + 1, j) * tx) * (1 - ty) + (v(i, j + 1) * (1 - tx) + v(i + 1, j + 1) * tx) * ty;
}

// ---------- montagem da principal ----------
const [rotaA, rotaB, rota2] = fontes.rotas;
const [wIni, wPort, wPA, wCald] = fontes.wps;
const A = rotaA.pts.map((p) => [p[0], p[1]]);
const cumA = [0]; for (let i = 1; i < A.length; i++) cumA.push(cumA[i - 1] + dm(A[i - 1], A[i]));
const perto = (pt) => { let b = 0; for (let i = 1; i < A.length; i++) if (dm(A[i], pt) < dm(A[b], pt)) b = i; return b; };
const iJ1 = perto(road[142]), iJ2 = perto(road[153]);
const dJ1 = cumA[iJ1], dJ2 = cumA[iJ2];

// pedaços com piso
const pedacos = [
  { pts: A.slice(0, iJ1 + 1), piso: 'estrada' },
  { pts: road.slice(142, 154), piso: 'estrada' },
  { pts: A.slice(iJ2), piso: 'estrada' },                                     // até a porteira
  { pts: [[wPort.lat, wPort.lon], [wPA.lat, wPA.lon]], piso: 'fazenda' },     // travessia sem caminho
  { pts: rota2.pts.map((p) => [p[0], p[1]]), piso: 'estrada' },
  { pts: [[wCald.lat, wCald.lon]], piso: 'estrada' },
];
let bruto = [];                       // [lat, lon, piso do segmento que CHEGA no ponto]
for (const pc of pedacos) for (const p of pc.pts) {
  const ult = bruto[bruto.length - 1];
  if (ult && dm(ult, p) < 0.5) continue;
  bruto.push([p[0], p[1], pc.piso]);
}
// marcos (índices em bruto) para pontos e curvas
const marco = (pt) => { let b = 0; for (let i = 1; i < bruto.length; i++) if (dm(bruto[i], pt) < dm(bruto[b], pt)) b = i; return b; };

// reamostrar a cada 10 m
const cumB = [0]; for (let i = 1; i < bruto.length; i++) cumB.push(cumB[i - 1] + dm(bruto[i - 1], bruto[i]));
const LEN = cumB[cumB.length - 1];
const PASSO = 10;
const pts = [];
{
  const n = Math.ceil(LEN / PASSO);
  let k = 1;
  for (let s = 0; s <= n; s++) {
    const d = Math.min(s * PASSO, LEN);
    while (k < bruto.length - 1 && cumB[k] < d) k++;
    const a = bruto[k - 1], b = bruto[k], seg = cumB[k] - cumB[k - 1];
    const t = seg ? (d - cumB[k - 1]) / seg : 0;
    pts.push({ lat: a[0] + (b[0] - a[0]) * t, lon: a[1] + (b[1] - a[1]) * t, d, piso: b[2] });
  }
  // se o último passo ficou curto (< 5 m), funde com o anterior
  if (pts.length > 2 && pts[pts.length - 1].d - pts[pts.length - 2].d < 5) pts.splice(pts.length - 2, 1);
}
pts[0].piso = 'estrada';

// altitude, suavização (100 m) e declividade (base 40 m)
const bruta = pts.map((p) => alt(p.lat, p.lon));
const suave = bruta.map((_, i) => {
  let s = 0, c = 0;
  for (let j = Math.max(0, i - 5); j <= Math.min(bruta.length - 1, i + 5); j++) { s += bruta[j]; c++; }
  return s / c;
});
pts.forEach((p, i) => {
  const a = Math.max(0, i - 2), b = Math.min(pts.length - 1, i + 2);
  p.ele = suave[i];
  p.G = (suave[b] - suave[a]) / (pts[b].d - pts[a].d);
});

// areia: a < 15 m de um córrego do OSM por >= 100 m seguidos
const corregos = osm.elements.filter((e) => e.type === 'way' && e.tags?.waterway === 'stream' && e.geometry)
  .map((e) => ({ nome: e.tags.name || '', g: e.geometry.map((q) => [q.lat, q.lon]) }));
function distPolilinha(p, linha) {
  const [px, py] = xy(p); let best = Infinity;
  for (let i = 0; i < linha.length - 1; i++) {
    const [ax, ay] = xy(linha[i]), [bx, by] = xy(linha[i + 1]);
    const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
    const t = L2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L2)) : 0;
    best = Math.min(best, Math.hypot(px - ax - t * vx, py - ay - t * vy));
  }
  return best;
}
{
  const junto = pts.map((p) => p.piso === 'estrada' && corregos.some((c) => distPolilinha([p.lat, p.lon], c.g) < 15));
  let i = 0;
  while (i < pts.length) {
    if (!junto[i]) { i++; continue; }
    let j = i; while (j + 1 < pts.length && junto[j + 1]) j++;
    if (pts[j].d - pts[i].d >= 100) for (let k = i; k <= j; k++) pts[k].piso = 'areia';
    i = j + 1;
  }
}

// ---------- pontos ----------
const dDe = (pt) => cumB[marco(pt)];
const pontos = [
  { id: 'inicio', nome: 'Início', lat: wIni.lat, lon: wIni.lon, d: 0 },
  { id: 'porteira', nome: 'Porteira (fim da Rota 1)', lat: wPort.lat, lon: wPort.lon, d: dDe([wPort.lat, wPort.lon]) },
  { id: 'pontoA', nome: 'Ponto A (Rota 2)', lat: wPA.lat, lon: wPA.lon, d: dDe([wPA.lat, wPA.lon]) },
  { id: 'caldeirao', nome: 'Caldeirão do Genipapo', lat: wCald.lat, lon: wCald.lon, d: pts[pts.length - 1].d },
];

// ---------- curvas ----------
function pontoEm(d) {
  let k = 1; while (k < bruto.length - 1 && cumB[k] < d) k++;
  const a = bruto[k - 1], b = bruto[k], seg = cumB[k] - cumB[k - 1], t = seg ? (d - cumB[k - 1]) / seg : 0;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
const rumo = (a, b) => { const A2 = xy(a), B2 = xy(b); return (Math.atan2(B2[0] - A2[0], B2[1] - A2[1]) * 180 / Math.PI + 360) % 360; };
function anguloEm(d) {
  const r1 = rumo(pontoEm(Math.max(0, d - 30)), pontoEm(d)), r2 = rumo(pontoEm(d), pontoEm(Math.min(LEN, d + 30)));
  return ((r2 - r1 + 540) % 360) - 180;               // + = direita, − = esquerda
}
const curvas = [];
const dPort = pontos[1].d, dPA = pontos[2].d;
for (const t of rotaA.turns) {
  if (t.d < dJ1 - 5) curvas.push({ d: dDe([t.lat, t.lon]), lat: t.lat, lon: t.lon, ang: t.ang, lado: t.lado });
  else if (t.d > dJ2 + 5) curvas.push({ d: dDe([t.lat, t.lon]), lat: t.lat, lon: t.lon, ang: t.ang, lado: t.lado });
}
for (const n of [142, 153]) {
  const d = dDe(road[n]), ang = anguloEm(d);
  if (Math.abs(ang) >= 25) { const p = pontoEm(d); curvas.push({ d, lat: p[0], lon: p[1], ang: Math.round(ang), lado: ang > 0 ? 'direita' : 'esquerda' }); }
}
for (const t of rota2.turns) curvas.push({ d: dDe([t.lat, t.lon]), lat: t.lat, lon: t.lon, ang: t.ang, lado: t.lado });
curvas.forEach((c) => { c.tipo = 'curva'; });

// ---------- alternativas ----------
const principalLL = pts.map((p) => [p.lat, p.lon]);
const alternativas = [
  { id: 'google-b', nome: 'Rota 1 · opção B (Google)', origem: 'google', pts: rotaB.pts.map((p) => [r6(p[0]), r6(p[1])]) },
  { id: 'a9-antigo', nome: 'Trecho antigo da A9 (por baixo)', origem: 'antigo', pts: A.slice(iJ1, iJ2 + 1).map((p) => [r6(p[0]), r6(p[1])]) },
];
for (const e of osm.elements) {
  if (e.type !== 'way' || !e.tags?.highway || !e.geometry) continue;
  const g = e.geometry.map((q) => [q.lat, q.lon]);
  const sobre = g.filter((q) => distPolilinha(q, principalLL) < 15).length / g.length;
  if (sobre > 0.8) continue;
  alternativas.push({ id: 'osm-' + e.id, nome: e.tags.name || 'Caminho sem nome', origem: 'osm', pts: g.map((q) => [r6(q[0]), r6(q[1])]) });
}

// ---------- bifurcações: onde um caminho alternativo encosta na principal e sai ----------
const pXY = pts.map((p) => xy([p.lat, p.lon]));
function projetarP(p) {
  const [px, py] = xy(p); let best = { dist: Infinity, d: 0 };
  for (let i = 0; i < pXY.length - 1; i++) {
    const [ax, ay] = pXY[i], [bx, by] = pXY[i + 1];
    const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
    const t = L2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L2)) : 0;
    const dd = Math.hypot(px - ax - t * vx, py - ay - t * vy);
    if (dd < best.dist) best = { dist: dd, d: pts[i].d + t * (pts[i + 1].d - pts[i].d) };
  }
  return best;
}
function reamostrarLL(g, passo) {
  const out = [g[0]];
  for (let i = 1; i < g.length; i++) {
    const L = dm(g[i - 1], g[i]), n = Math.max(1, Math.round(L / passo));
    for (let k = 1; k <= n; k++) out.push([g[i - 1][0] + (g[i][0] - g[i - 1][0]) * k / n, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * k / n]);
  }
  return out;
}
const PERTO = 12, LONGE = 30;
const forks = [];
for (const a of alternativas) {
  const g = reamostrarLL(a.pts, 5).map((q) => ({ q, ...projetarP(q) }));
  // pontos de contato: um "perto" vizinho de uma sequência que chega a "longe"
  for (const dir of [1, -1]) {
    for (let i = dir > 0 ? 0 : g.length - 1; dir > 0 ? i < g.length - 1 : i > 0; i += dir) {
      if (g[i].dist >= PERTO || g[i + dir].dist < PERTO) continue;
      // anda no sentido dir até ficar longe (≤ 80 m) sem voltar a encostar
      let j = i + dir, ok = false;
      while (j >= 0 && j < g.length && Math.abs(j - i) <= 16) { if (g[j].dist < PERTO) break; if (g[j].dist > LONGE) { ok = true; break; } j += dir; }
      if (!ok) continue;
      const d = g[i].d;
      if (d < 30 || d > LEN - 30) continue;
      const pIda = pontoEm(Math.min(LEN, d + 30)), pJ = g[Math.min(g.length - 1, Math.max(0, i + dir * 8))].q;
      const rP = rumo(pontoEm(d), pIda), rR = rumo(pontoEm(d), pJ);
      const ang = ((rR - rP + 540) % 360) - 180;          // ramo relativo ao sentido da ida
      forks.push({ d, ang, ramo: a.nome });
    }
  }
}
forks.sort((x, y) => x.d - y.d);
// 1) junta bifurcações vizinhas (< 25 m) somando os nomes dos caminhos
const grupos = [];
for (const f of forks) {
  const g = grupos.find((x) => Math.abs(x.d - f.d) < 25);
  if (g) { if (!g.ramos.includes(f.ramo)) g.ramos.push(f.ramo); } else grupos.push({ d: f.d, ang: f.ang, ramos: [f.ramo] });
}
// 2) perto de uma curva (< 30 m), o nome do outro caminho vai para a curva; senão vira bifurcação
for (const g of grupos) {
  const ramo = g.ramos.join(' / ');
  const c = curvas.find((x) => x.tipo === 'curva' && Math.abs(x.d - g.d) < 30);
  if (c) { c.ramo = c.ramo ? c.ramo + ' / ' + ramo : ramo; continue; }
  const p = pontoEm(g.d);
  curvas.push({ d: g.d, lat: p[0], lon: p[1], ang: Math.round(g.ang), lado: g.ang < 0 ? 'direita' : 'esquerda', tipo: 'bifurcacao', ramo });
}
curvas.sort((a, b) => a.d - b.d);
const curvasF = curvas.filter((c, i) => i === 0 || c.d - curvas[i - 1].d > 15)
  .map((c, i) => ({ id: 'A' + (i + 1), tipo: c.tipo, d: Math.round(c.d), lat: r6(c.lat), lon: r6(c.lon), lado: c.lado, ang: c.ang, ...(c.ramo ? { ramo: c.ramo } : {}) }));

const agua = corregos.map((c) => ({ nome: c.nome, pts: c.g.map((q) => [r6(q[0]), r6(q[1])]) }));

const trilha = {
  versao: 2,
  declinacao: DECLINACAO,
  origem: { lat0: LAT0, lon0: LON0 },
  principal: {
    pts: pts.map((p) => [r6(p.lat), r6(p.lon), Math.round(p.ele * 10) / 10, Math.round(p.d * 10) / 10, Math.round(p.G * 1000) / 1000, p.piso]),
    curvas: curvasF,
    len: Math.round(pts[pts.length - 1].d * 10) / 10,
  },
  pontos: pontos.map((p) => ({ ...p, d: Math.round(p.d * 10) / 10 })),
  alternativas,
  agua,
};

// relevo em Int16 (decímetros), base64
const i16 = new Int16Array(anadem.data.length);
anadem.data.forEach((v, i) => { i16[i] = Math.round(v * 10); });
const relevo = { x0: anadem.x0, y1: anadem.y1, rx: anadem.rx, ry: anadem.ry, W: anadem.W, H: anadem.H, dm: Buffer.from(i16.buffer).toString('base64') };

mkdirSync(new URL('dados/', raiz), { recursive: true });
writeFileSync(new URL('dados/trilha.json', raiz), JSON.stringify(trilha));
writeFileSync(new URL('dados/relevo.json', raiz), JSON.stringify(relevo));
console.log(`principal ${trilha.principal.len} m, ${trilha.principal.pts.length} pontos, ${curvasF.length} curvas, ${alternativas.length} alternativas`);
