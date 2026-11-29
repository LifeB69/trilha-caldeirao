import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lcda, minetti, vo2max, energiaDeTrechos, energiaPorDistancia, ranking } from '../js/nucleo/esforco.js';
import { rng } from './util/aleatorio.mjs';

test('LCDA a 1,39 m/s no plano ~ 4–5 W/kg; subida custa mais', () => {
  assert.ok(lcda(1.39, 0) > 4.0 && lcda(1.39, 0) < 5.0, String(lcda(1.39, 0)));
  assert.ok(lcda(1.0, 0.15) > lcda(1.0, 0));
});

test('Minetti: plano = 2,5; subida > plano > descida leve', () => {
  assert.equal(minetti(0), 2.5);
  assert.ok(minetti(0.3) > minetti(0) && minetti(0) > minetti(-0.1));
});

test('VO2máx de Jackson para 30 anos, masculino, 70 kg, 175 cm, cond 3', () => {
  const v = vo2max({ idade: 30, genero: 'masculino', peso: 70, altura: 175, cond: 3 });
  assert.ok(v > 40 && v < 50, String(v));
  assert.ok(vo2max({ idade: 30, genero: 'feminino', peso: 70, altura: 175, cond: 3 }) < v);
  assert.ok(vo2max({ idade: 30, genero: 'masculino', peso: 70, altura: 175, cond: 5 }) > v);
});

test('energia: trechos e por distância, proporcional à massa', () => {
  const tr = [{ d: 1000, t: 800, G: 0 }, { d: 500, t: 600, G: 0.1 }];
  const e70 = energiaDeTrechos(tr, 70), e90 = energiaDeTrechos(tr, 90);
  assert.ok(e70 > 200 && e70 < 600, String(e70));
  assert.ok(Math.abs(e90 / e70 - 90 / 70) < 1e-9);
  assert.ok(Math.abs(energiaPorDistancia(tr, 70) - (2.5 * 70 * 1000 + minetti(0.1) * 70 * 500) / 1000) < 1e-9);
});

const perfil = (idade, genero, peso, altura, cond) => ({ idade, genero, peso, altura, cond });
const tr = [{ d: 3000, t: 2600, G: 0 }, { d: 1000, t: 1100, G: 0.12 }];

test('ranking de 3: empate quando < 15 % e estimado sem rastro próprio', () => {
  const r = ranking([
    { autor: 'a', apelido: 'A', perfil: perfil(30, 'masculino', 70, 175, 1), trechos: tr },
    { autor: 'b', apelido: 'B', perfil: perfil(30, 'masculino', 72, 176, 2), trechos: tr },
    { autor: 'c', apelido: 'C', perfil: perfil(25, 'masculino', 70, 180, 5), trechosRef: tr },
  ]);
  assert.deepEqual(r.map((x) => x.autor), ['a', 'b', 'c']);
  assert.ok(r[0].empateCom.includes('b') && r[1].empateCom.includes('a'));
  assert.equal(r[2].fonte, 'estimado');
  assert.equal(r[0].fonte, 'medido');
  assert.ok(r[0].relativo > r[2].relativo);
});

test('ranking de dez: ordenado, 10 itens, empates simétricos', () => {
  const R = rng(42);
  const pessoas = Array.from({ length: 10 }, (_, i) => ({
    autor: 'p' + i, apelido: 'P' + i,
    perfil: perfil(18 + Math.floor(R() * 40), R() < 0.5 ? 'masculino' : 'feminino', 55 + R() * 40, 155 + R() * 35, 1 + Math.floor(R() * 5)),
    trechos: tr.map((x) => ({ ...x, t: x.t * R.entre(0.8, 1.3) })),
  }));
  const r = ranking(pessoas);
  assert.equal(r.length, 10);
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].relativo >= r[i].relativo);
  const by = Object.fromEntries(r.map((x) => [x.autor, x]));
  for (const x of r) for (const y of x.empateCom) assert.ok(by[y].empateCom.includes(x.autor), `${x.autor}~${y}`);
});

test('VO2máx nunca fica absurdo (mínimo 15) fora da faixa da fórmula', () => {
  assert.ok(vo2max({ idade: 80, genero: 'feminino', peso: 120, altura: 160, cond: 1 }) >= 15);
});
