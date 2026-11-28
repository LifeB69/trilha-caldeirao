// Menu e telas: ajuda, tema, encerrar, apagar dados. (Perfil, descobertas, troca e grupo entram nas próximas tarefas.)
const el = (tag, attrs = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === 'onclick') e.onclick = v; else if (k === 'class') e.className = v; else e.setAttribute(k, v); }
  for (const f of filhos) e.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return e;
};
export { el };

let menu;
export function fecharMenu() { menu.hidden = true; menu.replaceChildren(); }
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
  abrirTela('Menu',
    ...extras,
    el('button', { onclick: () => ajuda(api) }, 'Ajuda: como usar'),
    el('button', { onclick: () => { api.aplicarTema(api.S.tema === 'claro' ? 'escuro' : 'claro'); api.S.db.setConf('tema', api.S.tema); fecharMenu(); } }, api.S.tema === 'claro' ? 'Tema escuro (gasta menos bateria)' : 'Tema claro (melhor no sol forte)'),
    ...(api.S.cam ? [el('button', { onclick: async () => { fecharMenu(); const v = await api.escolher('Encerrar a caminhada?', 'Ela fica guardada e ensina o ritmo para a próxima.', [{ texto: 'Encerrar', valor: 1 }, { texto: 'Cancelar', valor: null, classe: 'sec' }]); if (v) api.encerrarCaminhada(); } }, 'Encerrar caminhada')] : []),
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
    el('h3', {}, 'Outros'),
    el('p', {}, el('a', { href: 'teste/' }, 'Teste do celular'), ' · ', el('a', { href: 'v1/' }, 'Mapa antigo (versão 1)'), ' · ', el('a', { href: 'arquivos/trilha-caldeirao-genipapo.gpx', download: '' }, 'Trilha em GPX')),
    el('p', {}, 'Para ver funcionando sem sair de casa: ', el('a', { href: '?sim=1' }, 'abrir em modo simulação'), '.'),
  );
}

async function apagar(api) {
  fecharMenu();
  const v = await api.escolher('Apagar tudo deste celular?', 'Perfil, caminhadas, descobertas e dados recebidos. Não dá para desfazer.', [{ texto: 'Apagar tudo', valor: 1 }, { texto: 'Cancelar', valor: null, classe: 'sec' }]);
  if (!v) return;
  api.desligarGps(); await api.S.db.apagarTudo(); location.reload();
}

export async function iniciarExtras(api) {
  const { iniciarPerfil } = await import('./perfil.js');
  iniciarPerfil(api);
}
