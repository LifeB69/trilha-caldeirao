import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarLinha, projetar, pecas, proximaCurva, situacao, pontoEm } from '../js/nucleo/rota.js';
import { xy, ll } from '../js/nucleo/geo.js';

const trilha = JSON.parse(readFileSync(new URL('../dados/trilha.json', import.meta.url)));
const L = criarLinha(trilha.principal.pts);
const alts = trilha.alternativas.map((a) => ({ ...a, linha: criarLinha(a.pts) }));
const desloca = (p, dx, dy) => { const q = xy(...p); return ll(q[0] + dx, q[1] + dy); };

test('linha da principal: comprimento e pontoEm', () => {
  assert.ok(Math.abs(L.len - trilha.principal.len) < 1);
  const p = pontoEm(L, 0); assert.ok(Math.abs(p[0] - trilha.principal.pts[0][0]) < 1e-9);
});

test('projeta um ponto deslocado 10 m em d = 5000 ± 15', () => {
  const p = desloca(pontoEm(L, 5000), 7, 7);
  const r = projetar(L, p, 4990);
  assert.ok(Math.abs(r.d - 5000) < 15 && r.dist < 15, JSON.stringify(r));
});

test('com dAnterior, fica perto do trecho anterior', () => {
  // sem dica, um ponto perto do início projeta perto do início; com dica longe e ponto no meio, segue a dica
  const p = pontoEm(L, 1000);
  assert.ok(Math.abs(projetar(L, p, 1000).d - 1000) < 5);
  assert.ok(Math.abs(projetar(L, p).d - 1000) < 5);
});

test('pecas: soma das distâncias e sinal de G na volta', () => {
  const ida = pecas(L, 2000, 2500), volta = pecas(L, 2500, 2000);
  const s = (a) => a.reduce((x, q) => x + q.d, 0);
  assert.ok(Math.abs(s(ida) - 500) < 1e-6 && Math.abs(s(volta) - 500) < 1e-6);
  assert.ok(Math.abs(ida[0].G + volta[volta.length - 1].G) < 1e-9);
});

test('ida: próxima curva depois de d', () => {
  const c = trilha.principal.curvas;
  const r = proximaCurva(c, c[3].d - 50, 'ida');
  assert.equal(r.curva.id, c[3].id);
  assert.ok(Math.abs(r.falta - 50) < 1e-6);
  assert.equal(r.curva.lado, c[3].lado);
});

test('volta inverte curvas e lados', () => {
  const c = trilha.principal.curvas, ult = c[c.length - 1];
  const r = proximaCurva(c, ult.d + 100, 'volta');
  assert.equal(r.curva.id, ult.id);
  assert.ok(Math.abs(r.falta - 100) < 1e-6);
  assert.equal(r.curva.lado, ult.lado === 'esquerda' ? 'direita' : 'esquerda');
  assert.equal(proximaCurva(c, c[0].d - 1, 'volta'), null);
});

test('fora da rota ignora precisão ruim', () => {
  const a = xy(...pontoEm(L, 5990)), b = xy(...pontoEm(L, 6010));
  const n = Math.hypot(b[0] - a[0], b[1] - a[1]), perp = [-(b[1] - a[1]) / n, (b[0] - a[0]) / n];
  const p = desloca(pontoEm(L, 6000), perp[0] * 60, perp[1] * 60);
  assert.equal(situacao({ linha: L, alternativas: [], descobertas: [], p, acc: 70, d: 6000 }).fora, false);
  assert.equal(situacao({ linha: L, alternativas: [], descobertas: [], p, acc: 10, d: 6000 }).fora, true);
});

test('no trecho antigo da A9: fora e perto da alternativa', () => {
  const ant = alts.find((a) => a.origem === 'antigo');
  const meio = pontoEm(ant.linha, ant.linha.len / 2);
  const s = situacao({ linha: L, alternativas: alts, descobertas: [], p: meio, acc: 8, d: 4100 });
  assert.equal(s.fora, true);
  assert.equal(s.perto.tipo, 'alternativa');
});
