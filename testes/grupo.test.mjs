import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumoGrupo } from '../js/nucleo/grupo.js';
import { compactarRastro } from '../js/nucleo/pacote.js';

const dia = Date.UTC(2026, 10, 29, 12, 0, 0);
const perfil = (autor, apelido, cond) => ({ id: autor, autor, alterado: 1, versoes: [{ em: 1, apelido, idade: 25, genero: 'masculino', peso: 70, altura: 175, cond }] });
function cam(autor, pessoas, desvioLat = 0) {
  const rastro = []; for (let i = 0; i < 600; i++) rastro.push([-16.3 + desvioLat, -41.79 + i * 1e-4, dia + i * 10000]);
  return { id: autor + '-c', autor, inicio: dia, fim: dia + 6000000, pessoas, rastro: compactarRastro(rastro), trechos: Array.from({ length: 20 }, () => ({ d: 300, t: 280, G: 0.02 })), paradas: [{ inicio: dia, dur: 120 }] };
}

test('grupo: medido, estimado, juntos e ranking', () => {
  const r = resumoGrupo({
    eu: 'a',
    perfis: [perfil('a', 'A', 3), perfil('b', 'B', 4), perfil('c', 'C', 1)],
    caminhadas: [cam('a', 3), cam('b', 3, 0.0001)],
  });
  const by = Object.fromEntries(r.pessoas.map((p) => [p.autor, p]));
  assert.equal(by.a.fonte, 'medido'); assert.equal(by.b.fonte, 'medido');
  assert.equal(by.c.fonte, 'estimado'); assert.equal(by.c.estimadoPor, 'A');
  assert.equal(by.a.distancia, 6000); assert.equal(by.a.movimento, 5600); assert.equal(by.a.paradas, 1);
  assert.ok(r.juntos.find((j) => j.a === 'a' && j.b === 'b').minutos > 60);
  assert.equal(r.ranking.length, 3);
  assert.equal(r.ranking[0].autor, 'c');                 // menos condicionado, mesmo trajeto → mais esforço relativo
});

test('grupo: sem caminhada minha com 2+ pessoas, quem não gravou fica sem números', () => {
  const r = resumoGrupo({ eu: 'a', perfis: [perfil('a', 'A', 3), perfil('c', 'C', 1)], caminhadas: [cam('a', 1)] });
  const c = r.pessoas.find((p) => p.autor === 'c');
  assert.equal(c.fonte, null);
  assert.equal(r.ranking.length, 1);
});

test('quem gravou mas ficou sem trechos não aparece como medido com 0 %', () => {
  const vazia = { ...cam('b', 3, 0.0001), trechos: [] };
  const r = resumoGrupo({ eu: 'a', perfis: [perfil('a', 'A', 3), perfil('b', 'B', 4)], caminhadas: [cam('a', 3), vazia] });
  const b = r.pessoas.find((p) => p.autor === 'b');
  assert.equal(b.fonte, 'estimado');
  assert.ok(r.ranking.find((x) => x.autor === 'b').relativo > 0);
});

test('distância medida usa a do filtro da caminhada quando existe', () => {
  const c = { ...cam('a', 1), estado: { distancia: 6400 } };
  const r = resumoGrupo({ eu: 'a', perfis: [perfil('a', 'A', 3)], caminhadas: [c] });
  assert.equal(r.pessoas[0].distancia, 6400);
});

test('B continuou "como A": A soma as duas partes e B não ganha números por isso', () => {
  const ida = { ...cam('a', 2), id: 'a-ida', emCurso: true };                         // celular de A morreu no meio
  const cont = { ...cam('b', 2, 0.0001), id: 'b-cont', continuacaoDe: 'a-ida', pessoaDe: 'a' };
  const r = resumoGrupo({ eu: 'b', perfis: [perfil('a', 'A', 3), perfil('b', 'B', 4)], caminhadas: [ida, cont] });
  const a = r.pessoas.find((p) => p.autor === 'a'), b = r.pessoas.find((p) => p.autor === 'b');
  assert.equal(a.fonte, 'medido');
  assert.equal(a.distancia, 12000);
  assert.notEqual(b.fonte, 'medido');
});

test('B continuou "como B": cada um fica com a sua parte', () => {
  const ida = { ...cam('a', 2), id: 'a-ida', emCurso: true };
  const cont = { ...cam('b', 2, 0.0001), id: 'b-cont', continuacaoDe: 'a-ida', pessoaDe: 'b' };
  const r = resumoGrupo({ eu: 'b', perfis: [perfil('a', 'A', 3), perfil('b', 'B', 4)], caminhadas: [ida, cont] });
  assert.equal(r.pessoas.find((p) => p.autor === 'a').fonte, 'medido');
  assert.equal(r.pessoas.find((p) => p.autor === 'a').distancia, 6000);
  assert.equal(r.pessoas.find((p) => p.autor === 'b').distancia, 6000);
  assert.equal(r.pessoas.find((p) => p.autor === 'b').fonte, 'medido');
});
