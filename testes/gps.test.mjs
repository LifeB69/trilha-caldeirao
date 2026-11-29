import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FiltroGps, Segmentador } from '../js/nucleo/gps.js';
import { ll, xy } from '../js/nucleo/geo.js';
import { rng } from './util/aleatorio.mjs';

const BASE = xy(-16.31, -41.76);
const fix = (x, y, acc, t) => { const [lat, lon] = ll(BASE[0] + x, BASE[1] + y); return { lat, lon, acc, t }; };

test('filtro descarta até a primeira boa', () => {
  const f = new FiltroGps();
  const r = [30, 22, 18, 12].map((acc, i) => f.push(fix(0, 0, acc, i * 1000)));
  assert.deepEqual(r.map((x) => x.aceito), [false, false, false, true]);
  assert.equal(r[0].motivo, 'precisao');
  assert.equal(r[1].motivo, 'aguardando');
  assert.equal(f.push(fix(1, 0, 22, 5000)).aceito, true);       // depois da primeira boa, ≤ 25 vale
});

test('ruído de ±8 m parado por 5 min soma < 20 m', () => {
  const R = rng(1), f = new FiltroGps();
  for (let t = 0; t <= 300; t++) f.push(fix(R.normal() * 4, R.normal() * 4, 10, t * 1000));
  assert.ok(f.distancia < 20, String(f.distancia));
});

test('reta de 1 km a 1,2 m/s com ruído de 5 m soma 1000 ± 40 m', () => {
  const R = rng(2), f = new FiltroGps();
  for (let t = 0; t * 1.2 <= 1000; t++) f.push(fix(t * 1.2 + R.normal() * 2.5, R.normal() * 2.5, 5, t * 1000));
  f.push(fix(1000, 0, 5, 840000)); f.push(fix(1000, 0, 5, 845000)); f.push(fix(1000, 0, 5, 850000));
  assert.ok(Math.abs(f.distancia - 1000) < 40, String(f.distancia));
});

test('salto impossível (> 3 m/s) é descartado', () => {
  const f = new FiltroGps();
  f.push(fix(0, 0, 8, 0));
  assert.equal(f.push(fix(200, 0, 8, 5000)).motivo, 'salto');
});

function andar(f, s, pts) { const ev = []; for (const q of pts) { const r = f.push(q); if (r.aceito) { const e = s.push({ p: r.p, t: q.t, acc: q.acc, d: f.distancia }); ev.push(...e); } } return ev; }

test('parada de 3 min vira um evento de parada', () => {
  const R = rng(3), f = new FiltroGps(), s = new Segmentador(), pts = [];
  let t = 0, x = 0;
  for (; x < 200; x += 1.2, t++) pts.push(fix(x + R.normal() * 2, R.normal() * 2, 6, t * 1000));
  for (let k = 0; k < 180; k++, t++) pts.push(fix(x + R.normal() * 3, R.normal() * 3, 6, t * 1000));
  for (let k = 0; k < 150; k++, t++, x += 1.2) pts.push(fix(x + R.normal() * 2, R.normal() * 2, 6, t * 1000));
  const ev = andar(f, s, pts);
  const par = ev.filter((e) => e.tipo === 'parada');
  assert.equal(par.length, 1, JSON.stringify(par));
  assert.ok(Math.abs(par[0].dur - 180) <= 15, String(par[0].dur));
  const mov = ev.filter((e) => e.tipo === 'mov');
  assert.ok(mov.length >= 5);
  for (const m of mov) assert.ok(m.d >= 50 && m.d / m.t < 2, JSON.stringify(m));
});

test('buraco de tempo fecha o trecho', () => {
  const f = new FiltroGps(), s = new Segmentador(), pts = [];
  let t = 0, x = 0;
  for (; x < 100; x += 1.2, t++) pts.push(fix(x, 0, 6, t * 1000));
  t += 120;                                                     // tela apagada: 2 min sem posição
  for (let k = 0; k < 100; k++, t++, x += 1.2) pts.push(fix(x + 140, 0, 6, t * 1000));
  const ev = andar(f, s, pts).filter((e) => e.tipo === 'mov');
  for (const m of ev) assert.ok(m.t < 60, JSON.stringify(m));
});

test('sem posição boa em 20 s, aceita a primeira ≤ 25 m (sob árvores)', () => {
  const f = new FiltroGps();
  const r = [];
  for (let t = 0; t <= 25; t++) r.push(f.push(fix(0, 0, 20, t * 1000)));
  assert.equal(r[0].aceito, false);
  assert.ok(r.some((x) => x.aceito), 'nunca aceitou');
  const primeiro = r.findIndex((x) => x.aceito);
  assert.ok(primeiro >= 19 && primeiro <= 21, String(primeiro));
});

test('GPS ruidoso (σ 10 m) andando: quase nada recusado e sem atraso grande', () => {
  const R = rng(9), f = new FiltroGps();
  let recusados = 0, n = 0, x = 0, t = 0, ult;
  for (; x < 1000; x += 1.3, t++) {
    const r = f.push(fix(x + R.normal() * 10, R.normal() * 10, 18, t * 1000)); n++;
    if (!r.aceito && t > 25) recusados++;
    if (r.aceito) ult = r.p;
  }
  assert.ok(recusados / n < 0.05, `recusados ${recusados}/${n}`);
  const fimX = xy(...ult)[0] - BASE[0];
  assert.ok(Math.abs(fimX - x) < 35, `atraso ${x - fimX}`);
});

test('subida lenta (0,6 m/s) com precisão de 20 m não vira parada falsa', () => {
  const R = rng(21), f = new FiltroGps(), s = new Segmentador(), pts = [];
  for (let t = 0, x = 0; t < 1200; t++, x += 0.6) pts.push(fix(x + R.normal() * 6, R.normal() * 6, 20, t * 1000));
  const ev = andar(f, s, pts);
  assert.equal(ev.filter((e) => e.tipo === 'parada').length, 0, JSON.stringify(ev.filter((e) => e.tipo === 'parada').slice(0, 2)));
});
