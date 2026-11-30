// Menu e telas: ajuda, tema, encerrar, apagar dados. (Perfil, descobertas, troca e grupo entram nas próximas tarefas.)
const el = (tag, attrs = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === 'onclick') e.onclick = v; else if (k === 'class') e.className = v; else e.setAttribute(k, v); }
  for (const f of filhos) e.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return e;
};
export { el };
import { montarBackup, gpxDasCaminhadas, nomeBackup } from '../nucleo/backup.js';

let menu;
export function fecharMenu() { menu ||= document.getElementById('menu'); menu.hidden = true; menu.replaceChildren(); }
export function abrirTela(titulo, ...conteudo) {
  menu = document.getElementById('menu');
  menu.replaceChildren(el('button', { class: 'prim', onclick: fecharMenu }, '← Voltar ao mapa'), el('h2', {}, titulo), ...conteudo);
  menu.hidden = false; menu.scrollTop = 0;
}

const itensExtras = [];
export function registrarItem(item) { itensExtras.push(item); }   // {texto, mostrar?: (api) => bool|Promise<bool>, abrir: (api) => void}

export async function montarMenu(api) {
  const extras = [];
  for (const it of itensExtras) if (!it.mostrar || (await it.mostrar(api))) extras.push(el('button', { onclick: () => it.abrir(api) }, it.texto));
  const v = await api.versaoAtual(), em = await api.S.db.conf('atualizadaEm', null);
  const fmt = (ms) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const pub = v ? v.publicada.replace(/^(\d{4})-(\d{2})-(\d{2}) /, '$3/$2 ') : null;
  const linhaVersao = el('p', { class: 'sub' }, v ? `Versão ${v.numero} · publicada em ${pub}${em ? ` · neste celular desde ${fmt(em)}` : ''}` : 'Versão: abra uma vez com internet para guardar o app.');
  abrirTela('Menu',
    linhaVersao,
    el('button', { onclick: () => { fecharMenu(); api.procurarAtualizacao(); } }, 'Procurar atualização'),
    ...extras,
    el('button', { onclick: () => ajuda(api) }, 'Ajuda: como usar'),
    el('button', { onclick: () => { api.aplicarTema(api.S.tema === 'claro' ? 'escuro' : 'claro'); api.S.db.setConf('tema', api.S.tema); fecharMenu(); } }, api.S.tema === 'claro' ? 'Tema escuro (gasta menos bateria)' : 'Tema claro (melhor no sol forte)'),
    ...(api.S.cam ? [el('button', { onclick: async () => { fecharMenu(); const v = await api.escolher('Encerrar a caminhada?', 'Ela fica guardada e ensina o ritmo para a próxima.', [{ texto: 'Encerrar', valor: 1 }, { texto: 'Cancelar', valor: null, classe: 'sec' }]); if (v) api.encerrarCaminhada(); } }, 'Encerrar caminhada')] : []),
    el('button', { onclick: () => exportarTudo(api) }, 'Exportar tudo (backup: JSON + GPX)'),
    el('button', { onclick: () => apagar(api) }, 'Apagar meus dados deste celular'),
  );
}

function ajuda(api) {
  abrirTela('Como usar',
    el('h3', {}, 'Antes de sair'),
    el('p', {}, 'Abra este mapa uma vez com internet e instale: menu ⋮ do Chrome → "Instalar app" ou "Adicionar à tela inicial". Depois ele abre sem internet.'),
    el('h3', {}, 'Na trilha'),
    el('p', {}, 'Toque em GPS. A tela fica acesa sozinha: com a tela apagada o navegador para o GPS. O Strava pode gravar em paralelo com a tela apagada.'),
    el('p', {}, 'Linha laranja: o caminho. Tracejado laranja: travessia da fazenda (sem caminho conhecido). Cinza tracejado: rotas alternativas (passagem não confirmada). Azul claro: rotas descobertas por vocês. Vermelho fino: por onde você já passou. Azul: córregos.'),
    el('p', {}, 'Círculos amarelos: curvas e bifurcações (A1, A2…). O celular vibra a 60 m de cada uma. "Mantenha à esquerda" quer dizer que sai outro caminho e você não deve pegar.'),
    el('p', {}, 'Giro: Norte (norte para cima) → Caminhada (para onde você anda fica para cima) → Bússola. Com dois dedos você gira à mão; toque no N para voltar ao norte.'),
    el('p', {}, 'Chegada: hora prevista e uma faixa (mais cedo–mais tarde). Ela aprende o ritmo de vocês, conta subidas, descidas, cansaço e paradas. No Caldeirão, toque em "Ida" para mudar para "Volta".'),
    el('h3', {}, 'Bateria'),
    el('p', {}, 'Modo avião com a Localização ligada: o GPS continua funcionando e o celular não gasta procurando sinal. Brilho no mínimo que der para ler. Tema escuro.'),
    el('p', {}, 'Na economia máxima de energia, coloque o Chrome (com este mapa) e o Strava entre os apps permitidos, senão eles podem ser parados.'),
    el('h3', {}, 'Bateria acabando? Passe a caminhada para outro celular'),
    el('p', {}, 'No seu celular: Menu → Trocar dados → Mostrar meus dados (QR). No do amigo: Menu → Trocar dados → Ler dados de outro. Ele vai perguntar se quer continuar a sua caminhada e como quem. O ritmo aprendido, a ida/volta e os avisos continuam de onde estavam. Depois, troquem dados de novo para cada um ficar com a caminhada inteira.'),
    el('h3', {}, 'Outros'),
    el('p', {}, el('a', { href: 'teste/' }, 'Teste do celular'), ' · ', el('a', { href: 'v1/index.html' }, 'Mapa antigo (versão 1)'), ' · ', el('a', { href: 'arquivos/trilha-caldeirao-genipapo.gpx', download: '' }, 'Trilha em GPX')),
    el('p', {}, 'Para ver funcionando sem sair de casa: ', el('a', { href: '?sim=1' }, 'abrir em modo simulação'), '.'),
  );
}

// Exportar tudo: cópia fiel de todas as lojas (JSON) + rastro de cada caminhada (GPX). Só lê; não muda nada.
async function exportarTudo(api) {
  fecharMenu();
  try {
    if (api.S.cam) await api.salvar();
    const db = api.S.db, lojas = {};
    for (const l of ['perfis', 'caminhadas', 'descobertas', 'config']) lojas[l] = await db.todos(l);
    const v = await api.versaoAtual(), nome = nomeBackup();
    const json = new File([JSON.stringify(montarBackup({ lojas, versao: v ? v.numero : null }))], nome + '.json', { type: 'application/json' });
    const gpx = new File([gpxDasCaminhadas(lojas.caminhadas)], nome + '.gpx', { type: 'application/gpx+xml' });
    const n = lojas.caminhadas.length;
    if (navigator.canShare && navigator.canShare({ files: [json, gpx] })) {
      try { await navigator.share({ files: [json, gpx], title: nome }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    for (const f of [json, gpx]) {
      const url = URL.createObjectURL(f), a = el('a', { href: url, download: f.name });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    api.aviso(`Backup baixado (pasta Downloads): ${n} caminhada(s), JSON + GPX.`);
  } catch (e) { api.aviso('Não consegui exportar: ' + (e && e.message || e)); }
}

async function apagar(api) {
  fecharMenu();
  const v = await api.escolher('Apagar tudo deste celular?', 'Perfil, caminhadas, descobertas e dados recebidos. Não dá para desfazer.', [{ texto: 'Apagar tudo', valor: 1 }, { texto: 'Cancelar', valor: null, classe: 'sec' }]);
  if (!v) return;
  api.desligarGps(); await api.S.db.apagarTudo(); location.reload();
}

// manda um arquivo: lista de compartilhar do Android (Quick Share, Bluetooth…) e, se não der, baixa
export async function compartilharOuBaixar(api, nome, conteudo, tipo = 'text/plain') {
  const f = new File([conteudo], nome, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f], title: nome }); return 'compartilhado'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelado'; }
  }
  const url = URL.createObjectURL(f), a = el('a', { href: url, download: nome });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  api.aviso(`Arquivo "${nome}" baixado (pasta Downloads).`);
  return 'baixado';
}

export async function pedirTexto(api, titulo, valor = '') {
  const inp = el('input', { value: valor, maxlength: '40', style: 'width:100%;min-height:48px;font:inherit;padding:8px;border-radius:10px;margin-bottom:10px' });
  setTimeout(() => inp.focus(), 50);
  const v = await api.escolher(titulo, inp, [{ texto: 'Salvar', valor: 'ok' }, { texto: 'Cancelar', valor: null, classe: 'sec' }]);
  return v === 'ok' ? inp.value.trim() : null;
}

export async function iniciarExtras(api) {
  const { iniciarPerfil } = await import('./perfil.js');
  iniciarPerfil(api);
  const { iniciarDescobertas } = await import('./descobertas.js');
  await iniciarDescobertas(api);
  const { iniciarTroca } = await import('./troca.js');
  iniciarTroca(api);
}
