// Exportar tudo deste celular: um JSON com todas as lojas (cópia fiel) e um GPX com o rastro de cada caminhada.
import { expandirRastro } from './pacote.js';
import { gerarGpx } from './processar.js';

export function montarBackup({ lojas, versao = null, agora = Date.now() }) {
  return { formato: 'trilha-backup', versao, exportadoEm: new Date(agora).toISOString(), ...lojas };
}

export function gpxDasCaminhadas(caminhadas) {
  const fmt = (ms) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const lista = caminhadas
    .map((c) => ({ nome: `Caminhada ${fmt(c.inicio)} (${c.pessoaDe || c.autor || '?'})`, pts: expandirRastro(c.rastro || []) }))
    .filter((t) => t.pts.length);
  return gerarGpx(lista);
}

export function nomeBackup(agora = Date.now()) {
  const d = new Date(agora), z = (n) => String(n).padStart(2, '0');
  return `trilha-backup-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;
}
