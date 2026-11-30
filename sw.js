// Guarda o app inteiro para abrir sem internet. Versão nova só assume quando o usuário toca em "Usar agora".
// SUBIR OS DOIS A CADA PUBLICAÇÃO (o app mostra no menu)
const NUMERO = '2.6', PUBLICADA = '2026-11-30 17:40';
const VERSAO = 'trilha-v' + NUMERO;
const ARQUIVOS = [
  './', 'index.html', 'app.css', 'manifest.json',
  'js/ui/app.js', 'js/ui/mapa.js', 'js/ui/armazem.js', 'js/ui/dialogo.js', 'js/ui/telas.js', 'js/ui/perfil.js', 'js/ui/descobertas.js', 'js/ui/troca.js', 'vendor/lean-qr.mjs',
  'js/nucleo/geo.js', 'js/nucleo/relevo.js', 'js/nucleo/rota.js', 'js/nucleo/gps.js', 'js/nucleo/ritmo.js',
  'js/nucleo/esforco.js', 'js/nucleo/descoberta.js', 'js/nucleo/pacote.js', 'js/nucleo/processar.js', 'js/nucleo/grupo.js', 'js/nucleo/continuar.js', 'js/nucleo/backup.js',
  'dados/trilha.json', 'dados/relevo.json',
  'icones/icone-192.png', 'icones/icone-512.png',
  'v1/index.html', 'arquivos/trilha-caldeirao-genipapo.gpx',
];
// cache: 'reload' pula o cache HTTP do navegador (o GitHub Pages manda max-age=600): nunca mistura arquivos velhos e novos
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('trilha-') && k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => {
  if (e.data === 'pular') self.skipWaiting();
  if (e.data === 'versao' && e.ports[0]) e.ports[0].postMessage({ numero: NUMERO, publicada: PUBLICADA });
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(VERSAO).then((c) => c.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))));
});
