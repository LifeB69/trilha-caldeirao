import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { xy, ll, dist, rumo, reamostrar, maisProximo } from '../js/nucleo/geo.js';
import { criarRelevo, suavizar, subidaHisterese } from '../js/nucleo/relevo.js';

const relevoJson = JSON.parse(readFileSync(new URL('../dados/relevo.json', import.meta.url)));

function haversine(a, b) {
  const R = 6371000, r = Math.PI / 180;
  const dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

test('dist Início–Caldeirão bate com haversine (±40 m)', () => {
  const a = [-16.300419, -41.792539], b = [-16.3029918, -41.7263961];
  assert.ok(Math.abs(dist(a, b) - haversine(a, b)) < 40, `${dist(a, b)} vs ${haversine(a, b)}`);
});

test('xy e ll são inversos', () => {
  const p = [-16.31, -41.75]; const q = ll(...xy(...p));
  assert.ok(Math.abs(q[0] - p[0]) < 1e-9 && Math.abs(q[1] - p[1]) < 1e-9);
});

test('rumo para leste = 90°', () => {
  assert.ok(Math.abs(rumo([-16.3, -41.76], [-16.3, -41.75]) - 90) < 0.5);
  assert.ok(Math.abs(rumo([-16.3, -41.76], [-16.29, -41.76]) - 0) < 0.5);
});

test('reamostrar reta de ~100 m com passo 10 → 11 pontos', () => {
  const a = [-16.3, -41.76], b = ll(xy(...a)[0] + 100, xy(...a)[1]);
  const r = reamostrar([a, b], 10);
  assert.equal(r.length, 11);
});

test('maisProximo: ponto a 30 m do meio da reta', () => {
  const linha = [[0, 0], [100, 0]], cum = [0, 100];
  const r = maisProximo(linha, cum, [50, 30]);
  assert.ok(Math.abs(r.d - 50) < 0.5 && Math.abs(r.dist - 30) < 0.5 && r.i === 0);
});

test('relevo: canto = 613,4 e fora da grade = null', () => {
  const R = criarRelevo(relevoJson);
  const lon = relevoJson.x0 + relevoJson.rx / 2, lat = relevoJson.y1 - relevoJson.ry / 2;
  assert.ok(Math.abs(R.alt(lat, lon) - 613.4) < 0.11, String(R.alt(lat, lon)));
  assert.equal(R.alt(0, 0), null);
  const v = R.alt(-16.31, -41.76); assert.ok(v > 400 && v < 900, String(v));
});

test('suavizar média móvel', () => {
  assert.deepEqual(suavizar([0, 0, 3, 0, 0], 1), [0, 1, 1, 1, 0]);
});

test('subida com histerese de 2 m ignora ±1', () => {
  assert.equal(subidaHisterese([0, 1, 0, 1, 0, 5, 3, 8]).sobe, 10);
  assert.equal(subidaHisterese([10, 4, 5, 0]).desce, 10);
});
