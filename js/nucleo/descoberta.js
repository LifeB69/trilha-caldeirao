// Rotas descobertas: trechos fora de toda linha conhecida e junção da ida com a volta.
import { xy, ll, dist, reamostrar, maisProximo, comprimentoCum } from './geo.js';

export const ABRE = 25, FECHA = 15, MIN = 30, P90_MAX = 15, FRECHET_MAX = 25, SEP = 25;

export class Detector {
  constructor() { this.buf = []; this.fora = 0; this.aberto = false; this.perto = null; }

  // p: [lat, lon]; distAoConhecido: m até a linha conhecida mais próxima; acc: precisão (desconta até 15 m)
  push(p, distAoConhecido, acc = 0) {
    distAoConhecido -= Math.min(acc || 0, 15);
    if (distAoConhecido > ABRE) {
      const ligacao = !this.buf.length && this.perto;
      if (ligacao) this.buf.push(this.perto);                        // liga a descoberta à linha conhecida
      if (this.buf.length && !ligacao) this.fora += dist(this.buf[this.buf.length - 1], p);  // a ligação não conta
      this.buf.push(p);
      if (this.fora >= MIN) this.aberto = true;
      return null;
    }
    if (distAoConhecido < FECHA) {
      const ev = this.aberto ? { tipo: 'novo', pts: [...this.buf, p] } : null;
      this.buf = []; this.fora = 0; this.aberto = false; this.perto = p;
      return ev;
    }
    if (this.buf.length) { this.fora += dist(this.buf[this.buf.length - 1], p); this.buf.push(p); }  // entre 15 e 25: segue o que estiver aberto
    else this.perto = p;                                            // senão, este é o ponto de ligação mais recente
    return null;
  }

  fechar() {
    const ev = this.aberto && this.fora >= MIN ? { tipo: 'novo', pts: this.buf } : null;
    this.buf = []; this.fora = 0; this.aberto = false; this.perto = null;
    return ev;
  }
}

function frechet(A, B) {
  const n = A.length, m = B.length, d = (i, j) => Math.hypot(A[i][0] - B[j][0], A[i][1] - B[j][1]);
  let prev = new Float64Array(m), cur = new Float64Array(m);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const c = d(i, j);
      if (i === 0 && j === 0) cur[j] = c;
      else if (i === 0) cur[j] = Math.max(cur[j - 1], c);
      else if (j === 0) cur[j] = Math.max(prev[0], c);
      else cur[j] = Math.max(Math.min(prev[j], prev[j - 1], cur[j - 1]), c);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[m - 1];
}

// pedaços de B com separação > SEP de A por ≥ MIN m seguidos
function pedacosLonge(Bll, Bxy, sep) {
  const out = []; let ini = -1;
  for (let i = 0; i <= Bxy.length; i++) {
    const longe = i < Bxy.length && sep[i] > SEP;
    if (longe && ini < 0) ini = i;
    if (!longe && ini >= 0) {
      const pts = Bll.slice(Math.max(0, ini - 1), Math.min(Bll.length, i + 1));
      const L = comprimentoCum(pts).at(-1);
      if (L >= MIN) out.push(pts);
      ini = -1;
    }
  }
  return out;
}

// a: descoberta existente (com `passagens` passagens), b: gravação nova. Pontos [lat, lon].
export function juntar(a, b, passagens = 1) {
  const ida = (p, q) => dist(p, q);
  if (ida(a[0], b[b.length - 1]) + ida(a[a.length - 1], b[0]) < ida(a[0], b[0]) + ida(a[a.length - 1], b[b.length - 1])) b = [...b].reverse();
  const Ar = reamostrar(a, 5), Br = reamostrar(b, 5);
  const Ax = Ar.map((p) => xy(p[0], p[1])), Bx = Br.map((p) => xy(p[0], p[1]));
  const cumB = comprimentoCum(Br), cumA = comprimentoCum(Ar);
  const sepA = Ax.map((p) => maisProximo(Bx, cumB, p));
  const sepB = Bx.map((p) => maisProximo(Ax, cumA, p).dist);
  const ord = sepA.map((x) => x.dist).sort((x, y) => x - y);
  const p90 = ord[Math.min(ord.length - 1, Math.floor(ord.length * 0.9))];
  if (p90 <= P90_MAX && frechet(Ax, Bx) <= FRECHET_MAX) {
    const w = passagens / (passagens + 1);
    const media = Ax.map((p, i) => {
      const r = sepA[i], j = r.i, t = r.t, q0 = Bx[j], q1 = Bx[Math.min(j + 1, Bx.length - 1)];
      const q = [q0[0] + (q1[0] - q0[0]) * t, q0[1] + (q1[1] - q0[1]) * t];
      return ll(p[0] * w + q[0] * (1 - w), p[1] * w + q[1] * (1 - w));
    });
    return { media, separados: [] };
  }
  return { media: null, separados: pedacosLonge(Br, Bx, sepB) };
}

// Passagem sobre uma descoberta já conhecida: junta os pontos enquanto o caminhante está nela e
// entrega {id, pts} ao sair (para juntar() fazer a média com a linha guardada).
export class Passagem {
  constructor() { this.id = null; this.pts = []; }
  push(p, idDescoberta) {
    if (idDescoberta && idDescoberta === this.id) { this.pts.push(p); return null; }
    const fim = this.id ? { id: this.id, pts: this.pts } : null;
    this.id = idDescoberta || null; this.pts = idDescoberta ? [p] : [];
    return fim;
  }
}
