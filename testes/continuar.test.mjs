import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidato, montarContinuacao } from '../js/nucleo/continuar.js';
import { compactarRastro } from '../js/nucleo/pacote.js';

const AGORA = Date.UTC(2026, 10, 29, 12, 0, 0);
const camDe = (autor, minAtras = 5, extra = {}) => ({
  id: 'c-' + autor, autor, emCurso: true, pessoas: 2, perfil: { apelido: 'X', idade: 30, peso: 80, altura: 180, cond: 2 },
  rastro: compactarRastro([[-16.31, -41.73, AGORA - 3600e3], [-16.3101, -41.7301, AGORA - minAtras * 60e3]]),
  estado: { sentido: 'volta', d: 5200, aprendiz: { kp: 1, s: { global: { Tp: 10, To: 12, D: 900 } } }, paradasM: { Tmov: 3000, Tpar: 300 }, est: { Ecum: 8, B: 2 }, avisadas: ['idaA1'], chegou: { ida: 1 }, gps: true },
  ...extra,
});

test('oferece a caminhada em andamento de outra pessoa, nunca a minha', () => {
  const r = candidato({ caminhadas: [camDe('eu'), camDe('outro')], eu: 'eu', continuadas: [], agora: AGORA });
  assert.equal(r.cam.autor, 'outro');
  assert.equal(r.posConferida, false);
  assert.equal(candidato({ caminhadas: [camDe('eu')], eu: 'eu', continuadas: [], agora: AGORA }), null);
});

test('não oferece de novo uma caminhada já continuada', () => {
  assert.equal(candidato({ caminhadas: [camDe('outro')], eu: 'eu', continuadas: ['c-outro'], agora: AGORA }), null);
});

test('longe (> 300 m) não oferece; perto oferece com posição conferida', () => {
  const c = [camDe('outro')];
  assert.equal(candidato({ caminhadas: c, eu: 'eu', continuadas: [], minhaPos: [-16.32, -41.73], agora: AGORA }), null);
  const r = candidato({ caminhadas: c, eu: 'eu', continuadas: [], minhaPos: [-16.3102, -41.7302], agora: AGORA });
  assert.equal(r.posConferida, true); assert.ok(r.dist < 50);
});

test('caminhada parada há mais de 2 h não é oferecida; encerrada também não', () => {
  assert.equal(candidato({ caminhadas: [camDe('outro', 150)], eu: 'eu', continuadas: [], agora: AGORA }), null);
  assert.equal(candidato({ caminhadas: [camDe('outro', 5, { emCurso: false })], eu: 'eu', continuadas: [], agora: AGORA }), null);
});

test('continuação copia o estado (sem compartilhar referência) e marca de quem são os números', () => {
  const o = camDe('outro');
  const a = montarContinuacao({ origem: o, eu: 'eu', comoQuem: 'eu', meuPerfil: { apelido: 'Eu' }, agora: AGORA, id: 'n1' });
  assert.equal(a.autor, 'eu'); assert.equal(a.continuacaoDe, 'c-outro'); assert.equal(a.origemAutor, 'outro');
  assert.equal(a.pessoaDe, 'eu'); assert.equal(a.perfil.apelido, 'Eu'); assert.equal(a.emCurso, true);
  assert.equal(a.estado.sentido, 'volta'); assert.equal(a.estado.d, 5200); assert.equal(a.estado.gps, undefined);
  assert.deepEqual(a.trechos, []); assert.deepEqual(a.rastro, []);
  a.estado.aprendiz.s.global.D = 1; assert.equal(o.estado.aprendiz.s.global.D, 900);
  const b = montarContinuacao({ origem: o, eu: 'eu', comoQuem: 'origem', meuPerfil: { apelido: 'Eu' }, agora: AGORA, id: 'n2' });
  assert.equal(b.pessoaDe, 'outro'); assert.equal(b.perfil.peso, 80); assert.equal(b.pessoas, 2);
});

import { continuacoesDaMinha } from '../js/nucleo/continuar.js';

test('não oferece continuar a continuação da MINHA caminhada (troca de volta)', () => {
  const contDeB = camDe('b', 5, { id: 'cont-b', continuacaoDe: 'minha-ida', origemAutor: 'eu' });
  assert.equal(candidato({ caminhadas: [contDeB], eu: 'eu', continuadas: [], agora: AGORA }), null);
});

test('não oferece de novo se já existe continuação minha dela (mesmo sem a marca em continuadas)', () => {
  const o = camDe('outro'), minha = { id: 'x', autor: 'eu', continuacaoDe: 'c-outro', emCurso: true };
  assert.equal(candidato({ caminhadas: [o, minha], eu: 'eu', continuadas: [], agora: AGORA }), null);
});

test('corrente A→B→C: números ficam com A quando B continuava "como A"', () => {
  const deB = camDe('b', 5, { id: 'cont-b', continuacaoDe: 'a-ida', origemAutor: 'a', pessoaDe: 'a', perfil: { apelido: 'A' } });
  const c = montarContinuacao({ origem: deB, eu: 'c', comoQuem: 'origem', meuPerfil: { apelido: 'C' }, agora: AGORA, id: 'n' });
  assert.equal(c.pessoaDe, 'a'); assert.equal(c.perfil.apelido, 'A');
  assert.equal(c.estado.distancia, undefined);
});

test('acha continuações recebidas da minha caminhada aberta', () => {
  const lista = [{ id: 'k', autor: 'b', continuacaoDe: 'minha' }, { id: 'z', autor: 'b', continuacaoDe: 'outra' }];
  assert.deepEqual(continuacoesDaMinha(lista, 'minha', 'eu').map((x) => x.id), ['k']);
  assert.deepEqual(continuacoesDaMinha(lista, 'minha', 'b'), []);   // as minhas próprias não contam
});
