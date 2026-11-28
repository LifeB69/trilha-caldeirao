import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Processador, lerGpx, gerarGpx, montarTravessia } from '../js/nucleo/processar.js';
import { criarLinha, pontoEm } from '../js/nucleo/rota.js';
import { criarRelevo } from '../js/nucleo/relevo.js';
import { FiltroGps } from '../js/nucleo/gps.js';
import { Aprendiz, Paradas, EstadoCansaco, vBase } from '../js/nucleo/ritmo.js';
import { dist } from '../js/nucleo/geo.js';

const ler = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const trilha = ler('../dados/trilha.json'), relevo = criarRelevo(ler('../dados/relevo.json'));
const linha = criarLinha(trilha.principal.pts);

test('Processador: 3 km na rota a 90 % da curva → aprende ~0,9 e soma ~3 km de trechos', () => {
  const pr = new Processador({ linha, relevo, aprendiz: new Aprendiz({ kPerfil: 1 }), paradas: new Paradas(), est: new EstadoCansaco() });
  const f = new FiltroGps();
  let d = 0, t = 1e12;
  while (d < 3000) {
    const G = trilha.principal.pts[Math.floor(d / 10)][4];
    d += vBase(G) * 0.9; t += 1000;
    const p = pontoEm(linha, d), r = f.push({ lat: p[0], lon: p[1], acc: 6, t });
    if (r.aceito) pr.push({ p: r.p, t, acc: r.acc, d: f.distancia }, d);
  }
  const soma = pr.trechos.reduce((s, x) => s + x.d, 0);
  assert.ok(soma > 2700 && soma <= 3050, String(soma));
  const k = Math.exp(pr.aprendiz.uGlobal());
  assert.ok(k > 0.85 && k < 0.95, String(k));
});

test('lerGpx e gerarGpx vão e voltam', () => {
  const pts = [[-16.3, -41.79, Date.UTC(2026, 10, 29, 9, 0, 0)], [-16.3001, -41.7899, Date.UTC(2026, 10, 29, 9, 0, 5)]];
  const gpx = gerarGpx([{ nome: 'Teste & <x>', pts }]);
  assert.match(gpx, /<gpx[^>]+version="1.1"/);
  assert.ok(gpx.includes('Teste &amp; &lt;x&gt;'));
  const back = lerGpx(gpx);
  assert.equal(back.length, 2);
  assert.ok(Math.abs(back[1][0] - pts[1][0]) < 1e-7 && back[1][2] === pts[1][2]);
});

test('lerGpx aceita GPX do Strava (trkpt com ele e time)', () => {
  const s = '<?xml version="1.0"?><gpx creator="StravaGPX"><trk><trkseg><trkpt lat="-16.30042" lon="-41.79253"><ele>563.2</ele><time>2026-11-29T09:00:00Z</time></trkpt><trkpt lat="-16.30050" lon="-41.79240"><ele>563.0</ele><time>2026-11-29T09:00:04Z</time></trkpt></trkseg></trk></gpx>';
  const r = lerGpx(s);
  assert.equal(r.length, 2); assert.equal(r[1][2] - r[0][2], 4000);
});

test('montarTravessia troca a reta da fazenda pela descoberta', () => {
  const por = trilha.pontos.find((p) => p.id === 'porteira'), pa = trilha.pontos.find((p) => p.id === 'pontoA');
  // descoberta: um "U" de ~600 m da porteira ao ponto A (no sentido contrário, para testar a orientação)
  const desc = [[pa.lat, pa.lon], [pa.lat - 0.0012, pa.lon + 0.0015], [por.lat - 0.0012, por.lon + 0.0015], [por.lat, por.lon]];
  const r = montarTravessia(trilha, relevo, desc);
  assert.ok(r.len > trilha.principal.len + 100, `${r.len} vs ${trilha.principal.len}`);
  assert.ok(!r.pts.some((q) => q[5] === 'fazenda'));
  const rpa = r.pontos.find((p) => p.id === 'pontoA');
  assert.ok(Math.abs(r.pts.find((q) => Math.abs(q[3] - rpa.d) < 6)[0] - pa.lat) < 2e-4);
  const ult = trilha.principal.curvas.at(-1), novaUlt = r.curvas.at(-1);
  assert.ok(Math.abs((novaUlt.d - ult.d) - (r.len - trilha.principal.len)) < 1);
  for (let i = 1; i < r.pts.length; i++) assert.ok(r.pts[i][3] > r.pts[i - 1][3]);
});
