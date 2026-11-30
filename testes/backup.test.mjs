import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarBackup, gpxDasCaminhadas, nomeBackup } from '../js/nucleo/backup.js';
import { compactarRastro } from '../js/nucleo/pacote.js';

const rastro = [[-16.2, -41.8, Date.UTC(2026, 10, 29, 9)], [-16.2001, -41.8002, Date.UTC(2026, 10, 29, 9, 1)]];
const lojas = {
  perfis: [{ id: 'p1', apelido: 'Caio' }],
  caminhadas: [{ id: 'c1', autor: 'a', inicio: rastro[0][2], rastro: compactarRastro(rastro) }, { id: 'c2', autor: 'b', inicio: 0, rastro: [] }],
  descobertas: [{ id: 'd1', nome: 'Atalho' }],
  config: [{ id: 'tema', v: 'escuro' }],
};

test('backup leva todas as lojas sem perder nada', () => {
  const b = montarBackup({ lojas, versao: '2.6', agora: 1000 });
  assert.equal(b.formato, 'trilha-backup');
  assert.equal(b.versao, '2.6');
  assert.equal(b.exportadoEm, new Date(1000).toISOString());
  for (const k of Object.keys(lojas)) assert.deepEqual(b[k], lojas[k]);
  assert.deepEqual(JSON.parse(JSON.stringify(b)).caminhadas, lojas.caminhadas);
});

test('GPX traz um trilho por caminhada com pontos e horários, e pula caminhada sem rastro', () => {
  const g = gpxDasCaminhadas(lojas.caminhadas);
  assert.equal((g.match(/<trk>/g) || []).length, 1);
  assert.equal((g.match(/<trkpt /g) || []).length, 2);
  assert.match(g, /<time>2026-11-29T09:00:00.000Z<\/time>/);
});

test('nome do arquivo tem a data', () => {
  assert.equal(nomeBackup(new Date(2026, 10, 30, 15, 7).getTime()), 'trilha-backup-2026-11-30-1507');
});
