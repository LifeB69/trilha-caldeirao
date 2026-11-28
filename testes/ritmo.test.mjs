import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vBase, faixa, kPerfil, Aprendiz, cansaco, EstadoCansaco, Paradas, prever } from '../js/nucleo/ritmo.js';

const grau = (g) => Math.tan(g * Math.PI / 180);

test('curva de Campbell: pico ~1,15 m/s em −1,53°', () => {
  assert.ok(Math.abs(vBase(grau(-1.53)) - 1.15) < 0.01, String(vBase(grau(-1.53))));
});
test('curva de Campbell: plano entre 1,10 e 1,15; subida e descida forte mais lentas', () => {
  assert.ok(vBase(0) > 1.10 && vBase(0) < 1.15);
  assert.ok(vBase(0.25) > 0.70 && vBase(0.25) < 0.85, String(vBase(0.25)));
  assert.ok(vBase(-0.25) < vBase(0));
  assert.ok(vBase(5) > 0 && vBase(5) === vBase(Math.tan(30 * Math.PI / 180)));   // limitado a 30°
});

test('faixas de declividade e areia', () => {
  assert.equal(faixa(0.2, 'estrada'), 'sforte');
  assert.equal(faixa(0.1, 'estrada'), 'sub');
  assert.equal(faixa(0, 'estrada'), 'plano');
  assert.equal(faixa(-0.1, 'estrada'), 'desc');
  assert.equal(faixa(-0.2, 'fazenda'), 'dforte');
  assert.equal(faixa(0, 'areia'), 'areia');
});

test('kPerfil por condicionamento', () => {
  assert.equal(kPerfil(null), 1);
  assert.ok(Math.abs(kPerfil({ cond: 5 }) - 1.06) < 1e-9);
  assert.ok(Math.abs(kPerfil({ cond: 1 }) - 0.94) < 1e-9);
});

test('aprendiz sem dados usa o perfil', () => {
  const a = new Aprendiz({ kPerfil: 1.06 });
  assert.ok(Math.abs(a.u('plano') - Math.log(1.06)) < 1e-12);
  assert.ok(Math.abs(a.u('sforte') - Math.log(1.06)) < 1e-12);
});

test('aprendiz: 1 km no plano 20 % mais lento → encolhido mas perto do real', () => {
  const a = new Aprendiz({ kPerfil: 1 });
  for (let i = 0; i < 20; i++) a.observar({ d: 50, t: 50 / (vBase(0) * 0.8), G: 0, piso: 'estrada', Ecum: 0, B: 0 });
  const k = Math.exp(a.u('plano'));
  assert.ok(k > 0.805 && k < 0.86, String(k));
  // outra faixa puxa pelo global, menos que o plano
  assert.ok(Math.exp(a.u('sforte')) > k && Math.exp(a.u('sforte')) < 1);
});

test('aprendiz ignora trechos curtos (< 50 m)', () => {
  const a = new Aprendiz({ kPerfil: 1 });
  a.observar({ d: 30, t: 300, G: 0, piso: 'estrada', Ecum: 0, B: 0 });
  assert.equal(a.u('plano'), 0);
});

test('aprendiz: toJSON e estado devolvem o mesmo u', () => {
  const a = new Aprendiz({ kPerfil: 0.97 });
  for (let i = 0; i < 10; i++) a.observar({ d: 80, t: 100, G: 0.12, piso: 'estrada', Ecum: 1, B: 20 });
  const b = new Aprendiz({ estado: JSON.parse(JSON.stringify(a.toJSON())) });
  for (const f of ['plano', 'sub', 'sforte', 'desc', 'dforte', 'areia']) assert.equal(b.u(f), a.u(f));
  assert.ok(a.varU('sub') < new Aprendiz({ kPerfil: 1 }).varU('sub'));
});

test('cansaço: dívida de subida decai com τ = 4 min', () => {
  const e = new EstadoCansaco();
  e.avancar({ d: 100, dh: 15, G: 0.15, dt: 120 });
  assert.ok(Math.abs(e.Ecum - (0.1 + 0.15)) < 1e-9);
  assert.ok(Math.abs(e.B - 15) < 1e-9);
  e.avancar({ d: 0, dh: 0, G: 0, dt: 240 });
  assert.ok(Math.abs(e.B - 15 * Math.exp(-1)) < 1e-9);
  assert.ok(Math.abs(cansaco({ Ecum: 10, B: 100 }) - Math.exp(-0.05) * Math.exp(-0.2)) < 1e-12);
  const s = new EstadoCansaco(); s.avancar({ d: 100, dh: 5, G: 0.05, dt: 60 });
  assert.equal(s.B, 0);                     // subida leve não gera dívida
});

test('paradas: fração encolhe para 0,20 e parada longa fica fora', () => {
  const p = new Paradas();
  assert.ok(Math.abs(p.fracao() - 0.2) < 1e-12);
  p.observarMovimento(3600); p.observarParada(360);
  const s1 = p.fracao();
  assert.ok(s1 < 0.2 && s1 > 0.1, String(s1));
  p.observarParada(40 * 60);
  assert.ok(Math.abs(p.fracao() - s1) < 0.01);
});

function linhaSubida(G, len = 1000) {
  const pts = [];
  for (let d = 0; d <= len; d += 10) pts.push([0, 0, 500 + G * d, d, G, 'estrada']);
  return pts;
}

test('prever: volta numa linha só de subida é mais rápida que a ida', () => {
  const pts = linhaSubida(0.1);
  const a = new Aprendiz({ kPerfil: 1 }), par = new Paradas();
  const ida = prever({ pts, dDe: 0, dAte: 1000, aprendiz: a, estado: new EstadoCansaco(), paradas: par });
  const volta = prever({ pts, dDe: 1000, dAte: 0, aprendiz: a, estado: new EstadoCansaco(), paradas: par });
  assert.ok(volta.tMov < ida.tMov, `${volta.tMov} vs ${ida.tMov}`);
  assert.ok(ida.tMin < ida.t && ida.t < ida.tMax);
  assert.ok(Math.abs(ida.t - ida.tMov * 1.2) < 1e-6);
});

test('prever: plano de 1 km sem dados ~ 1000/vBase(0)', () => {
  const pts = linhaSubida(0);
  const r = prever({ pts, dDe: 0, dAte: 1000, aprendiz: new Aprendiz({ kPerfil: 1 }), estado: new EstadoCansaco(), paradas: new Paradas() });
  const esperado = 1000 / vBase(0);
  assert.ok(r.tMov > esperado && r.tMov < esperado * 1.02, `${r.tMov} vs ${esperado}`);
  assert.ok(r.tMax / r.tMin > 1.2);          // sem dados a faixa é larga
});

test('observar com peças: sobe-e-desce no mesmo trecho não enviesa o ritmo', () => {
  const pecas = [{ d: 50, G: 0.2, piso: 'estrada' }, { d: 50, G: -0.2, piso: 'estrada' }];
  const t = 50 / vBase(0.2) + 50 / vBase(-0.2);                  // anda exatamente na curva base
  const a = new Aprendiz({ kPerfil: 1 });
  for (let i = 0; i < 30; i++) a.observar({ pecas, t, Ecum: 0, B: 0, alfa: 0, beta: 0 });
  assert.ok(a.s.sforte.D > 500 && a.s.dforte.D > 500, 'não aprendeu nada');
  for (const f of ['sforte', 'dforte']) assert.ok(Math.abs(a.u(f)) < 0.005, `${f} ${a.u(f)}`);
  assert.ok(Math.abs(a.uGlobal()) < 0.005);
});
