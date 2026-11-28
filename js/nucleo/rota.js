// Linhas da trilha: projeção, pedaços, próxima curva e "fora da rota".
import { xy, ll, maisProximo, comprimentoCum } from './geo.js';

export const FORA_DIST = 40, FORA_ACC = 60, PERTO_DIST = 25, JANELA = 300;

// pts: [[lat, lon, ele?, d?, G?, piso?]]
export function criarLinha(pts) {
  const temD = pts.length && pts[0].length >= 4;
  const cumD = temD ? pts.map((p) => p[3]) : comprimentoCum(pts);
  return {
    pts, cumD, len: cumD[cumD.length - 1],
    xy: pts.map((p) => xy(p[0], p[1])),
    G: pts.map((p) => (p.length >= 5 ? p[4] : 0)),
    piso: pts.map((p) => (p.length >= 6 ? p[5] : 'estrada')),
  };
}

function indice(linha, d) {
  const c = linha.cumD; let lo = 0, hi = c.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= d) lo = m; else hi = m; }
  return lo;
}

export function pontoEm(linha, d) {
  const i = indice(linha, Math.max(0, Math.min(linha.len, d)));
  const seg = (linha.cumD[i + 1] - linha.cumD[i]) || 1, t = Math.max(0, Math.min(1, (d - linha.cumD[i]) / seg));
  const a = linha.xy[i], b = linha.xy[Math.min(i + 1, linha.xy.length - 1)];
  return ll(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
}

// p: [lat, lon]; dAnterior: prefere a solução perto dela (a linha pode passar perto de si mesma)
export function projetar(linha, p, dAnterior) {
  const q = xy(p[0], p[1]);
  const global = maisProximo(linha.xy, linha.cumD, q);
  if (dAnterior == null) return { d: global.d, dist: global.dist };
  const i0 = indice(linha, Math.max(0, dAnterior - JANELA)), i1 = indice(linha, Math.min(linha.len, dAnterior + JANELA)) + 2;
  const local = maisProximo(linha.xy, linha.cumD, q, i0, i1);
  // só pula para longe se lá estiver bem mais perto (ex.: voltou por outro caminho)
  const r = local.dist <= global.dist + 30 ? local : global;
  return { d: r.d, dist: r.dist };
}

// pedaços entre d0 e d1 no sentido andado (d1 < d0 = volta: G troca de sinal)
export function pecas(linha, d0, d1) {
  const volta = d1 < d0, a = Math.min(d0, d1), b = Math.max(d0, d1), out = [];
  for (let i = indice(linha, a); i < linha.cumD.length - 1 && linha.cumD[i] < b; i++) {
    const s0 = Math.max(a, linha.cumD[i]), s1 = Math.min(b, linha.cumD[i + 1]);
    if (s1 <= s0) continue;
    const G = (linha.G[i] + linha.G[i + 1]) / 2;
    out.push({ d: s1 - s0, G: volta ? -G : G, piso: linha.piso[i + 1] });
  }
  return volta ? out.reverse() : out;
}

const trocar = (l) => (l === 'esquerda' ? 'direita' : l === 'direita' ? 'esquerda' : l);

// curvas ordenadas por d; volta: ordem inversa, lado trocado
export function proximaCurva(curvas, d, sentido) {
  if (sentido === 'volta') {
    for (let i = curvas.length - 1; i >= 0; i--) if (curvas[i].d < d) return { curva: { ...curvas[i], lado: trocar(curvas[i].lado) }, falta: d - curvas[i].d };
    return null;
  }
  for (const c of curvas) if (c.d > d) return { curva: c, falta: c.d - d };
  return null;
}

// alternativas/descobertas: [{id, nome, linha}]
export function situacao({ linha, alternativas = [], descobertas = [], p, acc, d }) {
  const pr = projetar(linha, p, d);
  const fora = pr.dist > FORA_DIST && acc < FORA_ACC;
  let perto = null;
  if (pr.dist > PERTO_DIST) {
    for (const [tipo, lista] of [['descoberta', descobertas], ['alternativa', alternativas]]) {
      for (const a of lista) {
        const r = projetar(a.linha, p);
        if (r.dist < PERTO_DIST && (!perto || r.dist < perto.dist)) perto = { tipo, id: a.id, nome: a.nome, dist: r.dist };
      }
      if (perto) break;                        // descoberta tem prioridade
    }
  }
  return { fora, dist: pr.dist, d: pr.d, perto };
}
