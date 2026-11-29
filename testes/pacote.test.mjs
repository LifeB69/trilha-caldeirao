import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, juntarNoLocal, codificar, decodificar, partir, Juntador, base45, debase45, compactarRastro, expandirRastro } from '../js/nucleo/pacote.js';
import { rng } from './util/aleatorio.mjs';

test('base45 da RFC 9285', () => {
  assert.equal(base45(new TextEncoder().encode('AB')), 'BB8');
  assert.equal(base45(new TextEncoder().encode('Hello!!')), '%69 VD92EX0');
  assert.equal(new TextDecoder().decode(debase45('BB8')), 'AB');
  assert.equal(new TextDecoder().decode(debase45('%69 VD92EX0')), 'Hello!!');
});

test('codificar e decodificar um objeto de ~50 KB', async () => {
  const R = rng(1), obj = { a: Array.from({ length: 3000 }, (_, i) => ({ i, x: R() })) };
  assert.ok(JSON.stringify(obj).length > 50000);
  const s = await codificar(obj);
  assert.match(s, /^[0-9A-Z $%*+\-./:]+$/);
  assert.deepEqual(await decodificar(s), obj);
});

test('rastro compactado volta igual (1 m, 1 s)', () => {
  const R = rng(2); let lat = -16.3, lon = -41.79, t = 1700000000000;
  const pts = Array.from({ length: 500 }, () => [lat += R.normal() * 1e-4, lon += R.normal() * 1e-4, t += 1000 + Math.round(R() * 2000)]);
  const back = expandirRastro(compactarRastro(pts));
  assert.equal(back.length, pts.length);
  for (let i = 0; i < pts.length; i++) {
    assert.ok(Math.abs(back[i][0] - pts[i][0]) < 1e-5 && Math.abs(back[i][1] - pts[i][1]) < 1e-5);
    assert.ok(Math.abs(back[i][2] - pts[i][2]) < 1000);
  }
});

test('partir e Juntador: fora de ordem e com repetidas', () => {
  const s = 'ABC/DEF:'.repeat(400);
  const partes = partir(s, 600);
  assert.ok(partes.length > 4 && partes.every((p) => p.startsWith('TR1/')));
  const j = new Juntador(); let r;
  for (const p of [...partes].reverse()) r = j.add(p);
  assert.equal(j.add(partes[0]).completo, s);
  assert.equal(r.completo, s);
  const j2 = new Juntador();
  assert.equal(j2.add(partes[1]).faltam, partes.length - 1);
  assert.equal(j2.add('lixo').erro, 'nao_e_trilha');
});

test('montar só leva o que mudou; juntar fica com o mais recente', () => {
  const base = { perfis: [{ id: 'p1', autor: 'a', alterado: 5 }], caminhadas: [{ id: 'c1', autor: 'a', alterado: 10 }, { id: 'c0', autor: 'a', alterado: 1 }], descobertas: [] };
  const pac = montar({ autor: 'a', ...base, desde: 4 });
  assert.deepEqual(pac.caminhadas.map((c) => c.id), ['c1']);
  const local = { perfis: [{ id: 'p1', autor: 'a', alterado: 3, nome: 'velho' }], caminhadas: [], descobertas: [] };
  const r = juntarNoLocal(local, { ...pac, perfis: [{ id: 'p1', autor: 'a', alterado: 5, nome: 'novo' }] });
  assert.equal(r.novo.perfis[0].nome, 'novo');
  assert.equal(r.novo.perfis[0].via, 'a');
  assert.equal(r.contagem.caminhadas, 1);
  const r2 = juntarNoLocal(r.novo, { ...pac, perfis: [{ id: 'p1', autor: 'a', alterado: 4, nome: 'mais velho' }] });
  assert.equal(r2.novo.perfis[0].nome, 'novo');
  assert.equal(r2.contagem.perfis, 0);
});

function pessoa(R, k) {
  const autor = 'autor' + k, cam = (sentido) => {
    let lat = -16.3, lon = -41.79, t = 1764400000000;
    const pts = Array.from({ length: 1000 }, () => [lat += 9e-5 * R.entre(-0.2, 1), lon += 9e-5 * R.entre(-0.2, 1), t += 8000 + Math.round(R() * 4000)]);
    return { id: autor + '-' + sentido, autor, alterado: t, sentido, pessoas: 2, rastro: compactarRastro(pts), paradas: [{ inicio: t - 1e6, dur: 120 }], perfil: { v: 1 } };
  };
  return {
    autor,
    perfis: [{ id: autor, autor, alterado: 1, versoes: [{ em: 1, apelido: 'P' + k, idade: 20 + k, genero: 'masculino', peso: 70, altura: 175, cond: 3 }] }],
    caminhadas: [cam('ida'), cam('volta')],
    descobertas: [{ id: autor + '-d1', autor, alterado: 2, nome: 'Descoberta 1', passagens: 1, pts: Array.from({ length: 60 }, (_, i) => [-16.31 + i * 4e-5, -41.72]) }],
  };
}

test('troca entre dez: qualquer ordem dá o mesmo; repetir não duplica; ≤ 40 QRs por pacote', async () => {
  const R = rng(10), pessoas = Array.from({ length: 10 }, (_, k) => pessoa(R, k));
  const textos = [];
  for (const p of pessoas) {
    const s = await codificar(montar({ ...p, desde: 0 }));
    const n = partir(s).length;
    assert.ok(n <= 40, `${p.autor}: ${n} QRs`);
    if (p.autor === 'autor0') console.log(`pacote com 2 caminhadas de 1000 pontos + perfil + descoberta: ${s.length} caracteres, ${n} QRs`);
    textos.push(s);
  }
  const vazio = () => ({ perfis: [], caminhadas: [], descobertas: [] });
  const aplicar = async (ordem) => { let l = vazio(); for (const i of ordem) l = juntarNoLocal(l, await decodificar(textos[i])).novo; return l; };
  const ord = (l) => JSON.stringify(['perfis', 'caminhadas', 'descobertas'].map((k) => [...l[k]].sort((a, b) => a.id.localeCompare(b.id))));
  const A = await aplicar([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), B = await aplicar([9, 3, 5, 0, 7, 1, 8, 2, 6, 4]);
  assert.equal(ord(A), ord(B));
  assert.equal(A.perfis.length, 10); assert.equal(A.caminhadas.length, 20); assert.equal(A.descobertas.length, 10);
  const C = juntarNoLocal(A, await decodificar(textos[3]));
  assert.equal(C.novo.caminhadas.length, 20);
  assert.equal(C.contagem.caminhadas + C.contagem.perfis + C.contagem.descobertas, 0);
  // repassar: B recebe de C e passa para A — o autor original fica, via = quem mandou
  const repasse = montar({ autor: 'autor0', perfis: A.perfis, caminhadas: [], descobertas: [], desde: 0 });
  const D = juntarNoLocal(vazio(), await decodificar(await codificar(repasse)));
  const p5 = D.novo.perfis.find((p) => p.id === 'autor5');
  assert.equal(p5.autor, 'autor5'); assert.equal(p5.via, 'autor0');
});

test('pacote real que começa com espaço (válido no base45) é lido', async () => {
  // capturado no teste do navegador: perfil fictício "Ana"; o código começa com " +I4K"
  const real = ' +I4KMWOOO22-CWRJD%MHLDE54EMBS+55V.TE2Q7KMIK2V6282GKFA4B8PN6KFVSENNXL.5C.HAUDI X044WF 8LPR+FE W3S*J*:6I$EEZ8TFUC%0/LG3AH-6V-R1XLN-HSA$EYN3X8E3QI-5KWR0K M3 8AAJDFH5GRZCO+W7/85WWFY/GM+5PJG2QGOP5 LE6LO5:C3*DBIT1NE0X0Y.F7EK*279ZUK*LBQMC177M9SIQA976BTAKNT7O*NB$ZUYRU I189M1JGP+61VI%:V:V700';
  const obj = await decodificar(real);
  assert.equal(obj.perfis[0].versoes[0].apelido, 'Ana');
  assert.deepEqual(await decodificar(real + '\r\n'), obj);
});

test('dois celulares mostrando QR ao mesmo tempo: os dois pacotes completam', () => {
  const a = partir('A'.repeat(3000), 600), b = partir('B'.repeat(3000), 600);
  const j = new Juntador(); const completos = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) for (const p of [a[i], b[i]]) { if (!p) continue; const r = j.add(p); if (r.completo) completos.push(r.completo[0]); }
  assert.deepEqual(completos.sort(), ['A', 'B']);
});

test('parte com índice fora de 1..n é ignorada', () => {
  const j = new Juntador(), [p1, p2] = partir('ABCDEF'.repeat(150), 600);
  j.add(p1);
  const fora = p2.replace(/^TR1\/([0-9A-Z]+)\/2\//, 'TR1/$1/9/');
  assert.equal(j.add(fora).completo, undefined);
  assert.ok(j.add(p2).completo);
});

import { afinarRastro } from '../js/nucleo/pacote.js';

test('afinar rastro: ~3 m entre pontos vira ≥ 10 m e mantém o último', () => {
  const R = rng(31); let lat = -16.3, lon = -41.79, t = 1764400000000;
  const pts = Array.from({ length: 3000 }, () => [lat += 2.7e-5 * R.entre(0.8, 1.2), lon += 0, t += 2500]);
  const fino = expandirRastro(afinarRastro(compactarRastro(pts), 10));
  assert.ok(fino.length > 700 && fino.length < 1100, String(fino.length));
  const u = fino.at(-1), v = pts.at(-1);
  assert.ok(Math.abs(u[0] - v[0]) < 2e-5 && Math.abs(u[2] - v[2]) < 1000);
});

test('pacote com caminhada em andamento de ~10 km cabe em ≤ 15 QRs', async () => {
  const R = rng(32); let lat = -16.3, lon = -41.79, t = 1764400000000;
  const pts = Array.from({ length: 3400 }, () => [lat += 1.5e-5 * R.entre(-1, 1), lon += 2.5e-5 * R.entre(0.5, 1.2), t += 3000]);
  const cam = { id: 'c', autor: 'a', alterado: t, emCurso: true, pessoas: 2, perfil: { apelido: 'A' }, rastro: afinarRastro(compactarRastro(pts), 10),
    trechos: Array.from({ length: 180 }, () => ({ d: 55, t: 50, G: 0.012 })), paradas: [{ inicio: t, dur: 120 }],
    estado: { sentido: 'volta', d: 6000, aprendiz: { kp: 1, s: { global: { Tp: 1, To: 1, D: 1 } } }, paradasM: { Tmov: 1, Tpar: 1 }, est: { Ecum: 1, B: 0 }, avisadas: ['idaA1', 'idaA2'], chegou: { ida: 1 } } };
  const s = await codificar(montar({ autor: 'a', perfis: [{ id: 'a', autor: 'a', alterado: 1, versoes: [{ apelido: 'A' }] }], caminhadas: [cam], descobertas: [] }));
  const n = partir(s).length;
  assert.ok(n <= 15, `${n} QRs`);
});
