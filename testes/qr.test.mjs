import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate, correction } from '../vendor/lean-qr.mjs';
import { partir } from '../js/nucleo/pacote.js';

test('cada parte de 600 caracteres base45 cabe num QR versão ≤ 20 com correção M', () => {
  const B45 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  let s = ''; for (let i = 0; i < 3000; i++) s += B45[(i * 7919) % 45];
  for (const parte of partir(s, 600)) {
    const q = generate(parte, { minCorrectionLevel: correction.M });
    const versao = (q.size - 17) / 4;
    assert.ok(versao <= 20, `versão ${versao}`);
  }
});
