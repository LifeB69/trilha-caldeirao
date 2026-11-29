// Continuar no celular de outra pessoa a caminhada que ela estava gravando (ex.: a bateria dela acabou).
import { expandirRastro } from './pacote.js';
import { dist } from './geo.js';

export const DIST_MAX = 300, IDADE_MAX = 2 * 3600e3;

// caminhadas: lista local (já com o que chegou); continuadas: ids que este celular já continuou
// minhaPos: [lat, lon] deste celular, se souber → {cam, posConferida, dist} | null
export function candidato({ caminhadas, eu, continuadas = [], minhaPos = null, agora = Date.now() }) {
  const ok = [];
  for (const c of caminhadas) {
    if (!c.emCurso || c.autor === eu || continuadas.includes(c.id)) continue;
    if (c.origemAutor === eu) continue;                                     // é a continuação da MINHA caminhada
    if (caminhadas.some((x) => x.continuacaoDe === c.id && x.autor === eu)) continue;   // já continuei
    const r = expandirRastro(c.rastro || []), u = r[r.length - 1];
    if (!u || agora - u[2] > IDADE_MAX) continue;
    let d = null;
    if (minhaPos) { d = dist(minhaPos, [u[0], u[1]]); if (d > DIST_MAX) continue; }
    ok.push({ cam: c, posConferida: !!minhaPos, dist: d, t: u[2] });
  }
  ok.sort((a, b) => b.t - a.t);
  return ok.length ? { cam: ok[0].cam, posConferida: ok[0].posConferida, dist: ok[0].dist } : null;
}

// comoQuem: 'eu' (números ficam com o meu perfil) | 'origem' (ficam com quem compartilhou)
export function montarContinuacao({ origem, eu, comoQuem, meuPerfil, agora = Date.now(), id }) {
  const e = structuredClone(origem.estado || {});
  delete e.gps; delete e.distancia;
  const dono = origem.pessoaDe || origem.autor;                // numa corrente A→B→C, os números seguem com A
  return {
    id, autor: eu, continuacaoDe: origem.id, origemAutor: origem.autor, comoQuem,
    pessoaDe: comoQuem === 'origem' ? dono : eu,
    perfil: comoQuem === 'origem' ? structuredClone(origem.perfil || null) : meuPerfil,
    pessoas: origem.pessoas || 2, inicio: agora, fim: null, emCurso: true,
    trechos: [], paradas: [], rastro: [], estado: e,
  };
}

// continuações (de outros celulares) da minha caminhada aberta: o meu celular voltou e o de outro também grava
export function continuacoesDaMinha(caminhadas, minhaId, eu) {
  return caminhadas.filter((c) => c.continuacaoDe === minhaId && c.autor !== eu);
}
