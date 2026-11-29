// GPS: filtro de posições, distância sem inflar com o ruído, paradas e trechos.
import { xy, ll } from './geo.js';

export const ACC_MAX = 25, ACC_PRIMEIRA = 15, ESPERA_MAX = 20, V_MAX = 3, Q = 1.5, BURACO = 30;

export class FiltroGps {
  constructor() { this.x = null; this.P = 0; this.t = 0; this.ok = false; this.espera = null; this.distancia = 0; this.ancora = null; }

  // {lat, lon, acc (m), t (ms)} → {aceito, p?: [lat, lon], motivo?}
  push({ lat, lon, acc, t }) {
    if (!(acc <= ACC_MAX)) return { aceito: false, motivo: 'precisao' };
    if (!this.ok && acc > ACC_PRIMEIRA) {
      if (this.espera == null) this.espera = t;
      if (t - this.espera < ESPERA_MAX * 1000) return { aceito: false, motivo: 'aguardando' };
    }
    const z = xy(lat, lon), R = acc * acc;
    const dt = this.x ? (t - this.t) / 1000 : 0;
    if (!this.x || dt > BURACO) {
      this.x = z; this.P = R; this.t = t; this.ok = true;
      this.ancora = z;                                      // depois de um buraco, não soma o salto
      return { aceito: true, p: ll(...z), acc };
    }
    if (dt <= 0) return { aceito: false, motivo: 'repetido' };
    const salto = Math.hypot(z[0] - this.x[0], z[1] - this.x[1]);
    // só saltos grosseiros: o ruído normal (até ~2× a precisão) não pode ser recusado, senão a estimativa atrasa
    if (salto > 2 * acc + V_MAX * dt + 10) return { aceito: false, motivo: 'salto' };
    this.P += Q * Q * dt;
    const K = this.P / (this.P + R);
    this.x = [this.x[0] + K * (z[0] - this.x[0]), this.x[1] + K * (z[1] - this.x[1])];
    this.P = (1 - K) * this.P; this.t = t;
    const anda = Math.hypot(this.x[0] - this.ancora[0], this.x[1] - this.ancora[1]);
    if (anda >= Math.max(5, acc)) { this.distancia += anda; this.ancora = this.x; }
    return { aceito: true, p: ll(...this.x), acc };
  }
}

const dxy = (a, b) => { const A = xy(...a), B = xy(...b); return Math.hypot(A[0] - B[0], A[1] - B[1]); };

// Recebe pontos aceitos {p, t (ms), acc, d (distância acumulada do filtro)} e devolve eventos:
//   {tipo:'mov', d, t (s), de, ate}  trechos de movimento com ≥ 50 m
//   {tipo:'parada', inicio, fim (ms), dur (s), p}
export class Segmentador {
  constructor() { this.ult = null; this.ini = null; this.cand = null; this.parada = null; }

  push(q) {
    const ev = [];
    const R = Math.max(15, 2 * q.acc);                 // para ENCERRAR uma parada (histerese)
    const R0 = Math.max(15, q.acc);                    // para COMEÇAR: menor, senão subida lenta vira parada
    if (this.ult && (q.t - this.ult.t) / 1000 > BURACO) {
      if (this.parada) ev.push(this.#fimParada());
      this.ini = q; this.cand = q; this.ult = q;
      return ev;
    }
    if (!this.ult) { this.ini = q; this.cand = q; this.ult = q; return ev; }

    if (this.parada) {
      if (dxy(q.p, this.parada.p) > R) { ev.push(this.#fimParada()); this.ini = q; this.cand = q; }
      else this.parada.fim = q.t;
      this.ult = q;
      return ev;
    }
    if (dxy(q.p, this.cand.p) > R0) this.cand = q;
    else if ((q.t - this.cand.t) / 1000 >= 60) {
      this.parada = { p: this.cand.p, inicio: this.cand.t, fim: q.t };
      this.ult = q;
      return ev;                                   // o resto do trecho antes da parada (< 50 m) é descartado
    }
    if (q.d - this.ini.d >= 50) {
      ev.push({ tipo: 'mov', d: q.d - this.ini.d, t: (q.t - this.ini.t) / 1000, de: this.ini.p, ate: q.p });
      this.ini = q;
    }
    this.ult = q;
    return ev;
  }

  #fimParada() {
    const p = this.parada; this.parada = null;
    return { tipo: 'parada', inicio: p.inicio, fim: p.fim, dur: (p.fim - p.inicio) / 1000, p: p.p };
  }

  // fecha uma parada em aberto (ex.: ao parar a gravação)
  fechar() { return this.parada ? [this.#fimParada()] : []; }
}
