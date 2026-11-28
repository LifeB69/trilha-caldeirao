import { test } from 'node:test';
import assert from 'node:assert/strict';
// perfil.js usa addEventListener do navegador; no Node, um substituto mínimo
globalThis.addEventListener ??= () => {};
const { validar, salvarVersao } = await import('../js/ui/perfil.js');

const ok = { apelido: 'X', nome: '', idade: 25, genero: 'masculino', peso: 70, altura: 175, cond: 3 };

test('validar aceita perfil completo e recusa faltas', () => {
  assert.deepEqual(validar(ok), []);
  assert.equal(validar({ ...ok, apelido: '  ' }).length, 1);
  assert.equal(validar({ ...ok, peso: 0, altura: 50 }).length, 2);
  assert.equal(validar({ ...ok, cond: 9 }).length, 1);
});

test('salvar sempre acrescenta versão, nunca reescreve', async () => {
  const mem = new Map();
  const api = { S: { autor: 'eu', db: { get: async (_, id) => mem.get(id), put: async (_, o) => mem.set(o.id, structuredClone(o)) } } };
  await salvarVersao(api, ok);
  await salvarVersao(api, { ...ok, peso: 68 });
  const r = mem.get('eu');
  assert.equal(r.versoes.length, 2);
  assert.equal(r.versoes[0].peso, 70);
  assert.equal(r.versoes[1].peso, 68);
  assert.ok(r.alterado >= r.versoes[1].em);
});
