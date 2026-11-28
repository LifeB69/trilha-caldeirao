// Ritmo e previsão de chegada. Fórmulas: docs/pesquisa/ritmo-cansaco-esforco.md.

// Lorentz mediana de Campbell, Dennison e Thompson (2022), θ em graus, v em m/s.
const CA = -1.4579, CB = 22.0787, CC = 76.3271, CD = 0.0525, CE = -3.2002e-4;
export function vBase(G) {
  let th = Math.atan(G) * 180 / Math.PI;
  th = Math.max(-30, Math.min(30, th));
  return CC / (Math.PI * CB * (1 + ((th - CA) / CB) ** 2)) + CD + CE * th;
}

export const FAIXAS = ['dforte', 'desc', 'plano', 'sub', 'sforte', 'areia'];
export function faixa(G, piso) {
  if (piso === 'areia') return 'areia';
  if (G < -0.15) return 'dforte';
  if (G < -0.05) return 'desc';
  if (G <= 0.05) return 'plano';
  if (G <= 0.15) return 'sub';
  return 'sforte';
}

export const kPerfil = (perfil) => (perfil && perfil.cond ? 1 + 0.03 * (perfil.cond - 3) : 1);

// parâmetros de encolhimento por grupo (R§2.2)
const L = 200, H = 3000;
const PAR = {
  global: { D0: 350, s0: 0.15, so: 0.20 },
  plano: { D0: 350, s0: 0.15, so: 0.20 },
  desc: { D0: 350, s0: 0.15, so: 0.20 },
  sub: { D0: 300, s0: 0.20, so: 0.25 },
  dforte: { D0: 300, s0: 0.20, so: 0.25 },
  sforte: { D0: 300, s0: 0.25, so: 0.30 },
  areia: { D0: 300, s0: 0.25, so: 0.30 },
};

export const ALFA = 0.005, BETA = 0.002, TAU = 240;
export const cansaco = ({ Ecum, B }, { alfa = ALFA, beta = BETA } = {}) => Math.exp(-alfa * Ecum) * Math.exp(-beta * B);

export class EstadoCansaco {
  constructor(e = {}) { this.Ecum = e.Ecum || 0; this.B = e.B || 0; }
  // d em m, dh em m (sinal no sentido andado), dt em s
  avancar({ d, dh, G, dt }) {
    this.Ecum += d / 1000 + Math.max(0, dh) / 100;
    this.B = this.B * Math.exp(-dt / TAU) + (G > 0.10 ? Math.max(0, dh) : 0);
  }
  copia() { return new EstadoCansaco(this); }
  toJSON() { return { Ecum: this.Ecum, B: this.B }; }
}

const vazio = () => ({ Tp: 0, To: 0, D: 0 });

export class Aprendiz {
  constructor({ kPerfil: kp = 1, estado } = {}) {
    if (estado) { this.kp = estado.kp; this.s = estado.s; }
    else { this.kp = kp; this.s = { global: vazio() }; for (const f of FAIXAS) this.s[f] = vazio(); }
  }
  toJSON() { return { kp: this.kp, s: this.s }; }

  // trecho em movimento (≥ 50 m): t (s) e Ecum, B no início do trecho; e ou {d, G, piso} (um pedaço só)
  // ou pecas: [{d, G, piso}] (pedaços de ~10 m ao longo da rota, para não enviesar sobe-e-desce)
  observar({ d, t, G, piso, pecas, Ecum = 0, B = 0, alfa = ALFA, beta = BETA }) {
    const ps = pecas || [{ d, G, piso }];
    const dTot = ps.reduce((s2, p) => s2 + p.d, 0);
    if (!(dTot >= 50) || !(t > 0)) return;
    const F = cansaco({ Ecum, B }, { alfa, beta });
    const prev = ps.map((p) => p.d / (vBase(p.G) * F)), tPrev = prev.reduce((a2, b2) => a2 + b2, 0);
    const lam = 2 ** (-dTot / H);
    for (const k of Object.keys(this.s)) { const x = this.s[k]; x.Tp *= lam; x.To *= lam; x.D *= lam; }
    ps.forEach((p, i) => {
      const to = t * prev[i] / tPrev;
      for (const k of ['global', faixa(p.G, p.piso)]) { const x = this.s[k]; x.Tp += prev[i]; x.To += to; x.D += p.d; }
    });
  }

  uGlobal() {
    const x = this.s.global, w = x.D / (x.D + PAR.global.D0);
    const lp = Math.log(this.kp);
    return x.To > 0 ? w * Math.log(x.Tp / x.To) + (1 - w) * lp : lp;
  }
  u(f) {
    const x = this.s[f], ug = this.uGlobal();
    if (!(x.To > 0)) return ug;
    const w = x.D / (x.D + PAR[f].D0);
    return w * Math.log(x.Tp / x.To) + (1 - w) * ug;
  }
  varU(f) {
    const p = PAR[f], x = this.s[f];
    return 1 / (1 / p.s0 ** 2 + x.D / (L * p.so ** 2));
  }
}

export class Paradas {
  constructor(e = {}) { this.Tmov = e.Tmov || 0; this.Tpar = e.Tpar || 0; }
  observarMovimento(dt) { if (dt > 0) this.Tmov += dt; }
  observarParada(dur) { if (dur > 0 && dur <= 900) this.Tpar += dur; }
  fracao() {
    const w = this.Tmov / (this.Tmov + 1800);
    const obs = this.Tmov > 0 ? this.Tpar / this.Tmov : 0.2;
    return w * obs + (1 - w) * 0.2;
  }
  toJSON() { return { Tmov: this.Tmov, Tpar: this.Tpar }; }
}

const SIG_MOD = 0.10;

// pts: [[lat, lon, ele, d, G, piso]] da linha; dDe → dAte (dAte < dDe = volta, G troca de sinal)
export function prever({ pts, dDe, dAte, aprendiz, estado, paradas, alfa = ALFA, beta = BETA }) {
  const volta = dAte < dDe, lo = Math.min(dDe, dAte), hi = Math.max(dDe, dAte);
  const e = (estado || new EstadoCansaco()).copia();
  const seg = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i][3], b = pts[i + 1][3];
    const s0 = Math.max(a, lo), s1 = Math.min(b, hi);
    if (s1 <= s0) continue;
    seg.push({ d: s1 - s0, G: (pts[i][4] + pts[i + 1][4]) / 2, piso: pts[i + 1][5] });
  }
  if (volta) seg.reverse();
  let tMov = 0; const tFaixa = {};
  const Etot0 = e.Ecum;
  for (const s of seg) {
    const G = volta ? -s.G : s.G, f = faixa(G, s.piso);
    const v = vBase(G) * Math.exp(aprendiz.u(f)) * cansaco(e, { alfa, beta });
    const dt = s.d / v;
    tMov += dt; tFaixa[f] = (tFaixa[f] || 0) + dt;
    e.avancar({ d: s.d, dh: G * s.d, G, dt });
  }
  const Erest = e.Ecum - Etot0;
  let sdU = 0;
  for (const f of Object.keys(tFaixa)) sdU += (tFaixa[f] / (tMov || 1)) * Math.sqrt(aprendiz.varU(f));
  const sig = Math.sqrt(sdU ** 2 + SIG_MOD ** 2 + (0.5 * alfa * Erest) ** 2);
  const s = paradas ? paradas.fracao() : 0.2;
  return {
    tMov,
    t: tMov * (1 + s),
    tMin: tMov * Math.exp(-1.28 * sig) * (1 + 0.5 * s),
    tMax: tMov * Math.exp(1.28 * sig) * (1 + 1.8 * s),
  };
}
