import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Detector, juntar } from '../js/nucleo/descoberta.js';
import { ll, xy, dist } from '../js/nucleo/geo.js';
import { rng } from './util/aleatorio.mjs';

const B0 = xy(-16.31, -41.73);
const P = (x, y) => ll(B0[0] + x, B0[1] + y);
const comp = (pts) => pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0);

test('detector: 200 m a 40 m da linha conhecida vira descoberta', () => {
  const d = new Detector(); const ev = [];
  for (let x = 0; x <= 100; x += 5) { const e = d.push(P(x, 0), 2); if (e) ev.push(e); }
  for (let x = 100; x <= 300; x += 5) { const e = d.push(P(x, 40), 40); if (e) ev.push(e); }
  for (let x = 300; x <= 350; x += 5) { const e = d.push(P(x, 0), 3); if (e) ev.push(e); }
  assert.equal(ev.length, 1);
  assert.equal(ev[0].tipo, 'novo');
  const L = comp(ev[0].pts); assert.ok(L >= 230 && L <= 290, String(L));   // 200 m + as ligações de saída e de volta
  assert.ok(dist(ev[0].pts[0], P(100, 0)) < 1, 'começa no último ponto perto da linha');
});

test('detector: desvio curto (< 30 m) não vira descoberta', () => {
  const d = new Detector(); let n = 0;
  for (let x = 0; x <= 20; x += 5) if (d.push(P(x, 30), 30)) n++;
  for (let x = 20; x <= 60; x += 5) if (d.push(P(x, 0), 2)) n++;
  assert.equal(n, 0);
});

test('detector: fechar() entrega o trecho aberto', () => {
  const d = new Detector();
  for (let x = 0; x <= 100; x += 5) d.push(P(x, 50), 50);
  const e = d.fechar(); assert.equal(e.tipo, 'novo'); assert.ok(comp(e.pts) > 90);
});

function caminho() { const pts = []; for (let x = 0; x <= 300; x += 10) pts.push(P(x, 30 * Math.sin(x / 60))); return pts; }

test('juntar: desvio de 5 m e sentidos opostos → média', () => {
  const R = rng(5), a = caminho();
  const b = a.map(([la, lo]) => { const q = xy(la, lo); return ll(q[0] + R.normal() * 3, q[1] + 5); }).reverse();
  const r = juntar(a, b, 1);
  assert.ok(r.media, 'sem média');
  assert.equal(r.separados.length, 0);
  // a média fica entre as duas (a 2,5 m de a no eixo y, em média)
  let s = 0; for (const p of r.media) { let m = Infinity; for (const q of a) m = Math.min(m, dist(p, q)); s += m; }
  assert.ok(s / r.media.length < 4, String(s / r.media.length));
});

test('juntar: um pedaço de 60 m afastado 40 m vira separado', () => {
  const a = caminho();
  const b = a.map(([la, lo], i) => { const q = xy(la, lo); const x = q[0] - B0[0]; return x >= 120 && x <= 180 ? ll(q[0], q[1] + 40) : [la, lo]; });
  const r = juntar(a, b, 1);
  assert.equal(r.media, null);
  assert.equal(r.separados.length, 1);
  assert.ok(comp(r.separados[0]) >= 50, String(comp(r.separados[0])));
});

import { Passagem } from '../js/nucleo/descoberta.js';

test('passagem: andar sobre uma descoberta e sair entrega os pontos para juntar', () => {
  const ps = new Passagem(); let r = null;
  for (let x = 0; x <= 200; x += 5) r = ps.push(P(x, 2), 'd1') || r;
  assert.equal(r, null);
  r = ps.push(P(205, 0), null);
  assert.equal(r.id, 'd1'); assert.ok(comp(r.pts) > 190);
});

test('passagem: trocar de descoberta fecha a anterior; sem descoberta não entrega nada', () => {
  const ps = new Passagem();
  for (let x = 0; x <= 50; x += 5) ps.push(P(x, 0), 'd1');
  const r = ps.push(P(55, 0), 'd2');
  assert.equal(r.id, 'd1');
  assert.equal(new Passagem().push(P(0, 0), null), null);
});

test('andando a 20 m da linha, um único ponto a 26 m não cria descoberta', () => {
  const d = new Detector(); let n = 0;
  for (let x = 0; x <= 40; x += 5) if (d.push(P(x, 0), 2)) n++;
  for (let x = 40; x <= 240; x += 5) if (d.push(P(x, 20), x === 140 ? 26 : 20)) n++;
  for (let x = 240; x <= 280; x += 5) if (d.push(P(x, 0), 2)) n++;
  assert.equal(n, 0);
});

test('com precisão ruim, desvio aparente de 30 m não cria descoberta', () => {
  const d = new Detector(); let n = 0;
  for (let x = 0; x <= 200; x += 5) if (d.push(P(x, 30), 30, 20)) n++;
  if (d.push(P(205, 0), 2, 20)) n++;
  assert.equal(n, 0);
});
