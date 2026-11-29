// Números do grupo depois de uma troca de dados: por pessoa, juntos e ranking de esforço.
// "medido" = gravado no celular da pessoa; "estimado" = trajeto de quem gravou (andou junto) + perfil da pessoa.
import { ranking } from './esforco.js';
import { faixa } from './ritmo.js';
import { expandirRastro } from './pacote.js';
import { dist } from './geo.js';

const ultimaVersao = (p) => (p.versoes && p.versoes.length ? p.versoes[p.versoes.length - 1] : null);
const diaDe = (ms) => new Date(ms).toDateString();

function ritmoPorFaixa(trechos) {
  const s = {};
  for (const x of trechos) { const f = faixa(x.G, 'estrada'); (s[f] ||= { d: 0, t: 0 }); s[f].d += x.d; s[f].t += x.t; }
  return Object.fromEntries(Object.entries(s).map(([f, v]) => [f, v.t ? (v.d / v.t) * 3.6 : null]));
}

function minutosJuntos(ra, rb) {
  const bucket = (r) => { const m = new Map(); for (const [la, lo, t] of r) { const k = Math.floor(t / 60000); if (!m.has(k)) m.set(k, [la, lo]); } return m; };
  const A = bucket(ra), B = bucket(rb); let n = 0;
  for (const [k, p] of A) { const q = B.get(k); if (q && dist(p, q) < 50) n++; }
  return n;
}

export function resumoGrupo({ eu, perfis, caminhadas }) {
  // em andamento só conta se alguém continuou (o celular dela parou ali)
  const cams = caminhadas.filter((c) => c.inicio && (!c.emCurso || caminhadas.some((x) => x.continuacaoDe === c.id)));
  const dono = (c) => c.pessoaDe || c.autor;                 // de quem são os números
  const recente = cams.reduce((m, c) => Math.max(m, c.inicio), 0);
  const dia = recente ? diaDe(recente) : null;
  const doDia = cams.filter((c) => dia && diaDe(c.inicio) === dia);
  const meu = ultimaVersao(perfis.find((p) => p.autor === eu) || {});
  const minhas = doDia.filter((c) => dono(c) === eu);
  const comGente = minhas.some((c) => (c.pessoas || 1) >= 2);
  const pessoas = [];
  for (const p of perfis) {
    const v = ultimaVersao(p); if (!v) continue;
    const proprias = doDia.filter((c) => dono(c) === p.autor && (c.trechos || []).length);   // sem trechos não dá para medir
    const base = proprias.length ? proprias : (p.autor !== eu && comGente ? minhas : []);
    const trechos = base.flatMap((c) => c.trechos || []);
    pessoas.push({
      autor: p.autor, apelido: v.apelido, perfil: v, via: p.via,
      fonte: proprias.length ? 'medido' : base.length ? 'estimado' : null,
      estimadoPor: !proprias.length && base.length ? (meu ? meu.apelido : 'este celular') : null,
      distancia: proprias.length && proprias.every((c) => c.estado && c.estado.distancia) ? Math.round(proprias.reduce((s, c) => s + c.estado.distancia, 0)) : trechos.reduce((s, x) => s + x.d, 0),
      movimento: trechos.reduce((s, x) => s + x.t, 0),
      paradas: base.reduce((s, c) => s + (c.paradas || []).length, 0),
      tempoParado: base.reduce((s, c) => s + (c.paradas || []).reduce((a, x) => a + x.dur, 0), 0),
      ritmo: ritmoPorFaixa(trechos),
      trechos, rastro: proprias.length ? proprias.flatMap((c) => expandirRastro(c.rastro || [])) : null,
    });
  }
  const comNumeros = pessoas.filter((p) => p.fonte);
  const rk = ranking(comNumeros.map((p) => (p.fonte === 'medido' ? { autor: p.autor, apelido: p.apelido, perfil: p.perfil, trechos: p.trechos } : { autor: p.autor, apelido: p.apelido, perfil: p.perfil, trechosRef: p.trechos })));
  const kj = Object.fromEntries(rk.map((x) => [x.autor, x.kJ]));
  for (const p of pessoas) p.kJ = kj[p.autor] ?? null;
  const juntos = [];
  const medidos = pessoas.filter((p) => p.rastro && p.rastro.length);
  for (let i = 0; i < medidos.length; i++) for (let j = i + 1; j < medidos.length; j++) juntos.push({ a: medidos[i].autor, b: medidos[j].autor, minutos: minutosJuntos(medidos[i].rastro, medidos[j].rastro) });
  return { dia, pessoas, ranking: rk, juntos };
}
