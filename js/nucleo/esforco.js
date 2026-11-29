// Esforço: energia (LCDA, Minetti) e esforço relativo ao condicionamento (VO2máx de Jackson 1990).
// Fórmulas: docs/pesquisa/ritmo-cansaco-esforco.md, parte 6. Erro típico ±20–30 %: diferença < 15 % = empate.

// W/kg; S em m/s, G fração
export function lcda(S, G) {
  return 1.44 + 1.94 * S ** 0.43 + 0.24 * S ** 4 + 34 * S * G * (1 - 1.05 ** (1 - 1.1 ** (100 * G + 32)));
}

// J/(kg·m)
export const minetti = (G) => 280.5 * G ** 5 - 58.7 * G ** 4 - 76.8 * G ** 3 + 51.9 * G ** 2 + 19.6 * G + 2.5;

const PAR = { 1: 1, 2: 2, 3: 3, 4: 5, 5: 7 };
// ml/kg/min
export function vo2max({ idade, genero, peso, altura, cond }) {
  const imc = peso / (altura / 100) ** 2;
  const v = 56.363 + 1.921 * (PAR[cond] ?? 3) - 0.381 * idade - 0.754 * imc + 10.987 * (genero === 'masculino' ? 1 : 0);
  return Math.max(15, v);                              // a fórmula sai do intervalo válido em idade/IMC extremos
}
const pMax = (perfil) => vo2max(perfil) * 20.9 / 60;           // W/kg

// trechos: [{d (m), t (s), G}] → kJ
export const energiaDeTrechos = (trechos, massa) => trechos.reduce((s, x) => s + lcda(x.d / x.t, x.G) * massa * x.t, 0) / 1000;
export const energiaPorDistancia = (trechos, massa) => trechos.reduce((s, x) => s + minetti(x.G) * massa * x.d, 0) / 1000;

const intensidade = (trechos, perfil) => {
  let w = 0, t = 0;
  for (const x of trechos) { w += lcda(x.d / x.t, x.G) * x.t; t += x.t; }
  return t ? w / t / pMax(perfil) : 0;
};

// pessoas: [{autor, apelido, perfil, trechos?, trechosRef?}]
//   trechos = gravação da própria pessoa (medido); trechosRef = gravação de quem andou junto (estimado)
export function ranking(pessoas) {
  const r = pessoas.map((p) => {
    const tr = p.trechos && p.trechos.length ? p.trechos : p.trechosRef || [];
    return {
      autor: p.autor, apelido: p.apelido,
      fonte: p.trechos && p.trechos.length ? 'medido' : 'estimado',
      kJ: energiaDeTrechos(tr, p.perfil.peso),
      relativo: intensidade(tr, p.perfil),
      empateCom: [],
    };
  }).sort((a, b) => b.relativo - a.relativo);
  for (const a of r) for (const b of r) {
    if (a !== b && Math.abs(a.relativo - b.relativo) / Math.max(a.relativo, b.relativo) < 0.15) a.empateCom.push(b.autor);
  }
  return r;
}
