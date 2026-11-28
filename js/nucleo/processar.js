// Processamento de uma caminhada (ao vivo ou importada): trechos, paradas, aprendizado e cansaço.
// Também: GPX (ler/gerar) e a principal com uma descoberta no lugar da reta da fazenda.
import { Segmentador } from './gps.js';
import { projetar, pecas } from './rota.js';
import { dist, reamostrar } from './geo.js';
import { suavizar } from './relevo.js';

export const ZONA_PONTA = 150, V_MIN = 0.2, V_MAX_APRENDE = 2.5;

export class Processador {
  constructor({ linha, relevo, aprendiz, paradas, est, estT = null, trechos = [], listaParadas = [] }) {
    Object.assign(this, { linha, relevo, aprendiz, paradas, est, estT, trechos, listaParadas });
    this.seg = new Segmentador();
  }

  // q: ponto aceito do filtro {p, t (ms), acc, d (distância do filtro)}; dRef: posição projetada atual (dica)
  push(q, dRef) {
    for (const ev of this.seg.push(q)) this.#evento(ev, q.t, dRef);
  }
  fechar(t) { for (const ev of this.seg.fechar()) this.#evento(ev, t); }

  #evento(ev, t, dRef) {
    // perto do início ou do destino (encontro, almoço no Caldeirão) nada entra: nem paradas, nem ritmo
    const pontaRota = dRef != null && (dRef < ZONA_PONTA || dRef > this.linha.len - ZONA_PONTA);
    if (pontaRota) { if (ev.tipo === 'mov') this.estT = t; return; }
    if (ev.tipo === 'parada') { this.paradas.observarParada(ev.dur); this.listaParadas.push({ inicio: ev.inicio, dur: Math.round(ev.dur) }); return; }
    const a = projetar(this.linha, ev.de, dRef), b = projetar(this.linha, ev.ate, dRef);
    let pc;
    if (a.dist < 40 && b.dist < 40 && Math.abs(b.d - a.d) > 0.5 * ev.d) pc = pecas(this.linha, a.d, b.d);
    else {
      const h0 = this.relevo.alt(ev.de[0], ev.de[1]), h1 = this.relevo.alt(ev.ate[0], ev.ate[1]);
      pc = [{ d: ev.d, G: h0 != null && h1 != null ? Math.max(-0.4, Math.min(0.4, (h1 - h0) / ev.d)) : 0, piso: 'estrada' }];
    }
    const dl = pc.reduce((s, x) => s + x.d, 0);
    if (dl < 1) return;
    if (dl / ev.t < V_MIN || dl / ev.t > V_MAX_APRENDE) { this.estT = t; return; }   // carro, bicicleta ou erro: não é caminhada
    const inicio = t - ev.t * 1000;                       // o tempo entre trechos (paradas) só descansa
    if (this.estT != null && inicio > this.estT) this.est.avancar({ d: 0, dh: 0, G: 0, dt: (inicio - this.estT) / 1000 });
    this.aprendiz.observar({ pecas: pc, t: ev.t, Ecum: this.est.Ecum, B: this.est.B });
    this.paradas.observarMovimento(ev.t);
    for (const x of pc) this.est.avancar({ d: x.d, dh: x.G * x.d, G: x.G, dt: ev.t * x.d / dl });
    this.estT = t;
    this.trechos.push({ d: Math.round(dl), t: Math.round(ev.t), G: Math.round(pc.reduce((s, x) => s + x.G * x.d, 0) / dl * 1000) / 1000 });
  }
}

// ---------- GPX ----------
export function lerGpx(texto) {
  const out = [];
  const re = /<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>|<trkpt\b([^>]*)\/>/g;
  let m;
  while ((m = re.exec(texto))) {
    const at = m[1] || m[3] || '', corpo = m[2] || '';
    const lat = /lat="([-\d.]+)"/.exec(at), lon = /lon="([-\d.]+)"/.exec(at), tm = /<time>([^<]+)<\/time>/.exec(corpo);
    if (lat && lon) out.push([+lat[1], +lon[1], tm ? Date.parse(tm[1]) : NaN]);
  }
  return out;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function gerarGpx(lista) {
  const trks = lista.map(({ nome, pts }) => `<trk><name>${esc(nome)}</name><trkseg>${pts.map((p) => `<trkpt lat="${p[0].toFixed(6)}" lon="${p[1].toFixed(6)}">${Number.isFinite(p[2]) ? `<time>${new Date(p[2]).toISOString()}</time>` : ''}</trkpt>`).join('')}</trkseg></trk>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Trilha do Caldeirão" xmlns="http://www.topografix.com/GPX/1/1">${trks}</gpx>\n`;
}

// ---------- descoberta como travessia da fazenda ----------
export function montarTravessia(trilha, relevo, desc) {
  const P = trilha.principal, por = trilha.pontos.find((p) => p.id === 'porteira'), pa = trilha.pontos.find((p) => p.id === 'pontoA');
  let ds = desc.map((p) => [p[0], p[1]]);
  if (dist(ds[0], [pa.lat, pa.lon]) < dist(ds[0], [por.lat, por.lon])) ds = ds.reverse();
  const antes = P.pts.filter((q) => q[3] <= por.d + 0.01), depois = P.pts.filter((q) => q[3] >= pa.d - 0.01);
  const meio = reamostrar(ds, 10);
  // d: o gravado antes da fazenda; o trecho novo medido; depois, o gravado + deslocamento
  const meioV = [];
  let dAtual = antes.at(-1)[3], ult = antes.at(-1);
  for (const q of meio) {
    const passo = dist(ult, q);
    if (passo <= 0.5) continue;
    dAtual += passo; ult = q;
    meioV.push([q[0], q[1], relevo.alt(q[0], q[1]) ?? ult[2] ?? antes.at(-1)[2], dAtual, 'estrada']);
  }
  const delta = dAtual + dist(ult, depois[0]) - depois[0][3];
  const B = [...antes.map((q) => [q[0], q[1], q[2], q[3], q[5]]), ...meioV, ...depois.map((q) => [q[0], q[1], q[2], q[3] + delta, q[5]])];
  for (let k = 0; k < B.length; k++) if (B[k][2] == null) B[k][2] = B[k - 1][2];
  const ele = suavizar(B.map((q) => q[2]), 2);
  const pts = B.map((q, k) => {
    const a = Math.max(0, k - 2), b = Math.min(B.length - 1, k + 2);
    const G = B[b][3] > B[a][3] ? (ele[b] - ele[a]) / (B[b][3] - B[a][3]) : 0;
    return [q[0], q[1], Math.round(ele[k] * 10) / 10, Math.round(q[3] * 10) / 10, Math.round(Math.max(-0.4, Math.min(0.4, G)) * 1000) / 1000, q[4]];
  });
  const dPA = Math.round((pa.d + delta) * 10) / 10, len = pts.at(-1)[3];
  return {
    pts, len,
    curvas: P.curvas.map((c) => (c.d >= pa.d - 0.01 ? { ...c, d: Math.round(c.d + delta) } : c)),
    pontos: trilha.pontos.map((p) => (p.id === 'pontoA' ? { ...p, d: dPA } : p.id === 'caldeirao' ? { ...p, d: len } : p)),
  };
}
