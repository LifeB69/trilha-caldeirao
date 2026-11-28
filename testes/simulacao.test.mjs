// Dez caminhantes simultâneos, ida e volta na principal real (pedido do dono).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { vBase, faixa, FAIXAS, cansaco, kPerfil, Aprendiz, EstadoCansaco, Paradas, prever } from '../js/nucleo/ritmo.js';
import { FiltroGps, Segmentador } from '../js/nucleo/gps.js';
import { xy, ll, maisProximo } from '../js/nucleo/geo.js';
import { rng } from './util/aleatorio.mjs';

const trilha = JSON.parse(readFileSync(new URL('../dados/trilha.json', import.meta.url)));
const pts = trilha.principal.pts, LEN = trilha.principal.len;
const XY = pts.map((p) => xy(p[0], p[1])), CUM = pts.map((p) => p[3]);

function idx(d) { let lo = 0, hi = pts.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (CUM[m] <= d) lo = m; else hi = m; } return lo; }
function emD(d) {
  const i = idx(d), t = (d - CUM[i]) / ((CUM[i + 1] - CUM[i]) || 1);
  return { xy: [XY[i][0] + (XY[i + 1][0] - XY[i][0]) * t, XY[i][1] + (XY[i + 1][1] - XY[i][1]) * t], G: pts[i][4], piso: pts[i + 1][5] };
}
function Gmedio(d0, d1) {
  const a = Math.min(d0, d1), b = Math.max(d0, d1); let s = 0, n = 0;
  for (let i = idx(a); i < pts.length - 1 && CUM[i] <= b; i++) { s += pts[i][4]; n++; }
  return n ? s / n : emD(a).G;
}
function pecas(d0, d1, dir) {
  const a = Math.min(d0, d1), b = Math.max(d0, d1), out = [];
  for (let i = idx(a); i < pts.length - 1 && CUM[i] < b; i++) {
    const s0 = Math.max(a, CUM[i]), s1 = Math.min(b, CUM[i + 1]);
    if (s1 > s0) out.push({ d: s1 - s0, G: dir * (pts[i][4] + pts[i + 1][4]) / 2, piso: pts[i + 1][5] });
  }
  return out;
}
function projetar(p, dAnt) {
  const q = xy(...p);
  const i0 = idx(Math.max(0, dAnt - 300)), i1 = idx(Math.min(LEN, dAnt + 300)) + 2;
  return maisProximo(XY, CUM, q, i0, i1).d;
}

function sortear(R) {
  const kg = R.entre(0.75, 1.2), k = {};
  for (const f of FAIXAS) k[f] = Math.min(1.25, Math.max(0.7, kg * Math.exp(0.08 * R.normal())));
  return {
    k, alfa: R.entre(0, 0.015), beta: R.entre(0, 0.004),
    ruido: R.entre(4, 15), almoco: R.entre(1800, 3600),
    perfil: { cond: 1 + Math.floor(R() * 5) },
    paradas: () => { const n = 2 + Math.floor(R() * 7); return Array.from({ length: n }, () => ({ d: R.entre(200, LEN - 200), dur: R.entre(60, 180) })).sort((a, b) => a.d - b.d); },
  };
}

// Um sentido. O "relógio" é compartilhado: cada caminhante é avançado 1 s por vez no laço principal.
function criarCaminhante(id) {
  const R = rng(1000 + id), par = sortear(R);
  const c = {
    id, par, R, t: 0, sentido: 'ida', d: 0, dObs: 0, fim: false,
    estVerd: new EstadoCansaco(), estObs: new EstadoCansaco(),
    filtro: new FiltroGps(), seg: new Segmentador(),
    aprendiz: new Aprendiz({ kPerfil: kPerfil(par.perfil) }), paradasM: new Paradas(),
    plano: par.paradas(), parado: 0, almoco: 0,
    marcoPrev: 3000, prev: [], chegada: { ida: null, volta: null }, inicioVolta: null,
  };
  return c;
}

function passo(c) {
  const dir = c.sentido === 'ida' ? 1 : -1;
  // parado (parada curta ou almoço)?
  if (c.parado > 0) { c.parado--; }
  else {
    const prox = c.plano[0];
    if (prox && (dir > 0 ? c.d >= prox.d : c.d <= LEN - prox.d)) { c.parado = Math.round(prox.dur); c.plano.shift(); }
    else {
      const e = emD(c.d), G = dir * e.G, f = faixa(G, e.piso);
      const v = vBase(G) * c.par.k[f] * cansaco(c.estVerd, { alfa: c.par.alfa, beta: c.par.beta });
      const dd = Math.min(v, dir > 0 ? LEN - c.d : c.d);
      c.estVerd.avancar({ d: dd, dh: G * dd, G, dt: 1 });
      c.d += dir * dd;
    }
  }
  if (c.parado > 0) c.estVerd.avancar({ d: 0, dh: 0, G: 0, dt: 1 });
  c.t++;
  // GPS com ruído
  const e = emD(c.d), [lat, lon] = ll(e.xy[0] + c.R.normal() * c.par.ruido / 1.4, e.xy[1] + c.R.normal() * c.par.ruido / 1.4);
  const r = c.filtro.push({ lat, lon, acc: Math.min(24, c.par.ruido * 1.3), t: c.t * 1000 });
  if (r.aceito) {
    c.dObs = projetar(r.p, c.dObs);
    for (const ev of c.seg.push({ p: r.p, t: c.t * 1000, acc: r.acc, d: c.filtro.distancia })) {
      if (ev.tipo === 'parada') c.paradasM.observarParada(ev.dur);
      else {
        const d0 = projetar(ev.de, c.dObs), d1 = projetar(ev.ate, c.dObs);
        const pc = pecas(d0, d1, dir);                // pedaços ao longo da rota (não a distância do filtro)
        c.aprendiz.observar({ pecas: pc, t: ev.t, Ecum: c.estObs.Ecum, B: c.estObs.B });
        c.paradasM.observarMovimento(ev.t);
        const dl = pc.reduce((x, q) => x + q.d, 0);
        for (const q of pc) c.estObs.avancar({ d: q.d, dh: q.G * q.d, G: q.G, dt: ev.t * q.d / (dl || 1) });
      }
    }
  }
  // previsões a cada 500 m depois de 3 km do sentido
  const feito = dir > 0 ? c.dObs : LEN - c.dObs;
  if (feito >= c.marcoPrev && feito < LEN - 300) {
    const p = prever({ pts, dDe: c.dObs, dAte: dir > 0 ? LEN : 0, aprendiz: c.aprendiz, estado: c.estObs, paradas: c.paradasM });
    // a mesma previsão sem nada aprendido (só o perfil), para medir se aprender ajuda
    const sem = prever({ pts, dDe: c.dObs, dAte: dir > 0 ? LEN : 0, aprendiz: new Aprendiz({ kPerfil: kPerfil(c.par.perfil) }), estado: c.estObs, paradas: new Paradas() });
    c.prev.push({ sentido: c.sentido, t0: c.t, ...p, tSem: sem.t });
    c.marcoPrev += 500;
  }
  // chegou?
  if (dir > 0 && c.d >= LEN - 0.01 && c.chegada.ida == null) {
    c.chegada.ida = c.t; c.parado = Math.round(c.par.almoco);
    c.sentido = 'volta'; c.marcoPrev = 3000; c.plano = c.par.paradas();
  } else if (dir < 0 && c.d <= 0.01 && c.chegada.volta == null && c.chegada.ida != null) {
    c.chegada.volta = c.t; c.fim = true;
  }
}

const mediana = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };

test('dez caminhantes ida e volta', { timeout: 120000 }, () => {
  const cs = Array.from({ length: 10 }, (_, i) => criarCaminhante(i));
  for (let s = 0; s < 6 * 3600 * 3 && cs.some((c) => !c.fim); s++) for (const c of cs) if (!c.fim) passo(c);

  let dentro = 0, total = 0; const errosTodos = [], resumo = [];
  let voltaMelhor = 0;
  for (const c of cs) {
    assert.ok(c.fim, `caminhante ${c.id} não terminou`);
    const err = { ida: [], volta: [] }, errSem = [];
    for (const p of c.prev) {
      // na ida, a chegada é ao caldeirão; o almoço não entra
      const real = (p.sentido === 'ida' ? c.chegada.ida : c.chegada.volta) - p.t0;
      total++; if (real >= p.tMin && real <= p.tMax) dentro++;
      const e = Math.abs(p.t - real) / real; err[p.sentido].push(e); errosTodos.push(e);
      if (p.sentido === 'volta') errSem.push(Math.abs(p.tSem - real) / real);
    }
    const mi = mediana(err.ida), mv = mediana(err.volta), ms = mediana(errSem);
    if (mv < ms) voltaMelhor++;
    resumo.push(`#${c.id} k≈${c.par.k.plano.toFixed(2)} α=${c.par.alfa.toFixed(3)} ida ${(c.chegada.ida / 3600).toFixed(2)} h erro ${(mi * 100).toFixed(1)}% | volta erro ${(mv * 100).toFixed(1)}% (sem aprender ${(ms * 100).toFixed(1)}%)`);
    assert.ok(mediana([...err.ida, ...err.volta]) < 0.25, resumo.at(-1));
  }
  const cobertura = dentro / total, erroMed = mediana(errosTodos);
  console.log(resumo.join('\n') + `\ncobertura ${(cobertura * 100).toFixed(1)}% (${dentro}/${total}) · erro mediano ${(erroMed * 100).toFixed(1)}% · aprender ajudou a volta em ${voltaMelhor}/10`);
  assert.ok(cobertura >= 0.8, `cobertura ${cobertura}`);
  assert.ok(erroMed < 0.10, `erro mediano ${erroMed}`);
  assert.ok(voltaMelhor >= 7, `volta melhor em ${voltaMelhor}`);
});
