import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const ler = (p) => JSON.parse(readFileSync(new URL(p, raiz), 'utf8'));
const trilha = ler('dados/trilha.json');
const relevo = ler('dados/relevo.json');
const road = ler('ferramentas/fontes/road.json');
const P = trilha.principal;

// distância plana local em metros (suficiente para < 15 km)
const KX = 111320 * Math.cos(-16.307 * Math.PI / 180), KY = 110574;
const dm = (a, b) => Math.hypot((a[1] - b[1]) * KX, (a[0] - b[0]) * KY);
function distAPolilinha(p, linha) {
  let best = Infinity;
  for (let i = 0; i < linha.length - 1; i++) {
    const ax = linha[i][1] * KX, ay = linha[i][0] * KY, bx = linha[i + 1][1] * KX, by = linha[i + 1][0] * KY;
    const px = p[1] * KX, py = p[0] * KY;
    const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
    const t = L2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L2)) : 0;
    best = Math.min(best, Math.hypot(px - ax - t * vx, py - ay - t * vy));
  }
  return best;
}

test('comprimento da principal ~ 9282 − 191 + 289 + 1035 m', () => {
  assert.ok(P.len > 10350 && P.len < 10560, `len=${P.len}`);
});

test('trecho da A9 passa pela estrada de cima (nós 142–153)', () => {
  const cima = road.slice(142, 154);
  const pts = P.pts.filter((q) => q[3] > 3932 && q[3] < 4270);
  assert.ok(pts.length > 20);
  for (const q of pts) assert.ok(distAPolilinha(q, cima) < 10, `d=${q[3]} dist=${distAPolilinha(q, cima)}`);
});

test('pontos com d crescente e passo entre 5 e 15 m', () => {
  for (let i = 1; i < P.pts.length; i++) {
    const passo = P.pts[i][3] - P.pts[i - 1][3];
    assert.ok(passo > 5 && passo <= 15, `i=${i} passo=${passo}`);
  }
});

test('pontos da trilha em ordem e caldeirão no fim', () => {
  const by = Object.fromEntries(trilha.pontos.map((p) => [p.id, p]));
  assert.ok(by.inicio.d < by.porteira.d && by.porteira.d < by.pontoA.d && by.pontoA.d < by.caldeirao.d);
  assert.ok(Math.abs(by.caldeirao.d - P.len) <= 1);
  assert.ok(by.inicio.d === 0);
});

test('tem travessia da fazenda e areia', () => {
  const pisos = P.pts.map((q) => q[5]);
  assert.ok(pisos.includes('fazenda'));
  const areia = P.pts.filter((q) => q[5] === 'areia').length * 10;
  assert.ok(areia >= 100, `areia=${areia}`);
  for (const p of pisos) assert.ok(['estrada', 'areia', 'fazenda'].includes(p));
});

test('curvas ordenadas, ids contínuos, só as junções no trecho trocado', () => {
  const c = P.curvas;
  c.forEach((x, i) => assert.equal(x.id, 'A' + (i + 1)));
  for (let i = 1; i < c.length; i++) assert.ok(c[i].d > c[i - 1].d);
  const noTrecho = c.filter((x) => x.d > 3940 && x.d < 4270 && x.tipo === 'curva');
  assert.ok(noTrecho.length <= 2, JSON.stringify(noTrecho));
  for (const x of c) assert.ok(x.lado === 'esquerda' || x.lado === 'direita');
});

test('alternativas: rota B, trecho antigo e vias OSM', () => {
  const A = trilha.alternativas;
  assert.ok(A.some((a) => a.origem === 'google'));
  const antigo = A.filter((a) => a.origem === 'antigo');
  assert.equal(antigo.length, 1);
  let len = 0; const g = antigo[0].pts;
  for (let i = 1; i < g.length; i++) len += dm(g[i - 1], g[i]);
  assert.ok(len > 500 && len < 600, `antigo=${len}`);
  assert.ok(A.filter((a) => a.origem === 'osm').length >= 20);
});

test('declividade plausível e subida total entre 150 e 600 m', () => {
  let sobe = 0, ref = P.pts[0][2];
  for (const q of P.pts) {
    assert.ok(Math.abs(q[4]) <= 0.4, `G=${q[4]} d=${q[3]}`);
    if (q[2] - ref >= 2) { sobe += q[2] - ref; ref = q[2]; } else if (ref - q[2] >= 2) ref = q[2];
  }
  assert.ok(sobe > 150 && sobe < 600, `sobe=${sobe}`);
});

test('declinação é número plausível para MG (−30 a −15 graus)', () => {
  assert.equal(typeof trilha.declinacao, 'number');
  assert.ok(trilha.declinacao > -30 && trilha.declinacao < -15, String(trilha.declinacao));
});

test('relevo: canto da grade = 613,4 m', () => {
  const b = Buffer.from(relevo.dm, 'base64');
  const v = new Int16Array(b.buffer, b.byteOffset, b.length / 2);
  assert.equal(v.length, relevo.W * relevo.H);
  assert.ok(Math.abs(v[0] / 10 - 613.4) < 0.11, String(v[0]));
});

test('bifurcação onde a A9 antiga sai da principal', () => {
  const c = P.curvas.filter((x) => x.tipo === 'bifurcacao' && x.d > 3880 && x.d < 4120);
  assert.equal(c.length, 1, JSON.stringify(P.curvas.filter((x) => x.d > 3800 && x.d < 4400)));
  assert.ok(c[0].ramo && typeof c[0].ramo === 'string');
});

test('toda curva tem tipo; bifurcações em número razoável', () => {
  for (const x of P.curvas) assert.ok(x.tipo === 'curva' || x.tipo === 'bifurcacao');
  const n = P.curvas.filter((x) => x.tipo === 'bifurcacao').length;
  assert.ok(n >= 3 && n <= 45, `bifurcacoes=${n}`);
});

test('A9 antiga aparece no aviso da bifurcação e a curva da 2ª junção avisa o outro caminho', () => {
  const b = P.curvas.find((x) => x.tipo === 'bifurcacao' && x.d > 3880 && x.d < 4120);
  assert.match(b.ramo, /antigo/i, b.ramo);
  const c = P.curvas.find((x) => x.tipo === 'curva' && x.d > 4250 && x.d < 4330);
  assert.ok(c && c.ramo && /antigo/i.test(c.ramo), JSON.stringify(c));
});
