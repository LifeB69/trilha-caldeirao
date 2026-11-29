// Perfil do dono do celular, com histórico: cada salvamento vira uma versão datada (nada é reescrito).
import { el, abrirTela, fecharMenu, registrarItem } from './telas.js';

export const NIVEIS = {
  1: 'Caminho às vezes, quase não faço exercício',
  2: 'Até 1 hora de atividade por semana',
  3: 'Mais de 1 hora de atividade por semana',
  4: 'Corro ou treino toda semana',
  5: 'Treino pesado várias vezes por semana',
};
const GENEROS = { masculino: 'Masculino', feminino: 'Feminino', outro: 'Prefiro não dizer' };

export async function salvarVersao(api, dados) {
  const { S } = api;
  const atual = (await S.db.get('perfis', S.autor)) || { id: S.autor, autor: S.autor, versoes: [] };
  atual.versoes.push({ em: Date.now(), ...dados });
  atual.alterado = Date.now();
  await S.db.put('perfis', atual);
  navigator.storage?.persist?.().catch(() => {});
  return atual;
}

export function validar(d) {
  const erros = [];
  if (!d.apelido || !d.apelido.trim()) erros.push('Escreva um apelido.');
  if (!(d.idade >= 8 && d.idade <= 100)) erros.push('Idade entre 8 e 100.');
  if (!(d.peso >= 25 && d.peso <= 250)) erros.push('Peso em kg, entre 25 e 250.');
  if (!(d.altura >= 100 && d.altura <= 230)) erros.push('Altura em cm, entre 100 e 230.');
  if (!NIVEIS[d.cond]) erros.push('Escolha o condicionamento.');
  if (!GENEROS[d.genero]) erros.push('Escolha uma opção de gênero.');
  return erros;
}

const fmt = (ms) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export async function telaPerfil(api) {
  const reg = await api.S.db.get('perfis', api.S.autor);
  const v = reg && reg.versoes.length ? reg.versoes[reg.versoes.length - 1] : {};
  const campo = (id, rot, attrs) => [el('label', { for: id }, rot), el('input', { id, ...attrs })];
  const sel = (id, rot, ops, val) => { const s = el('select', { id }); for (const [k, t] of Object.entries(ops)) { const o = el('option', { value: k }, t); if (String(k) === String(val)) o.selected = true; s.append(o); } return [el('label', { for: id }, rot), s]; };
  const erro = el('p', { role: 'alert', style: 'color:var(--perigo);font-weight:700' });
  const form = el('form', {},
    ...campo('pApelido', 'Apelido *', { value: v.apelido || '', autocomplete: 'nickname', maxlength: '30' }),
    ...campo('pNome', 'Nome (opcional)', { value: v.nome || '', autocomplete: 'name', maxlength: '60' }),
    ...campo('pIdade', 'Idade', { type: 'number', inputmode: 'numeric', value: v.idade ?? '', min: '8', max: '100' }),
    ...sel('pGenero', 'Gênero', { '': 'Escolha', ...GENEROS }, v.genero || ''),
    ...campo('pPeso', 'Peso (kg)', { type: 'text', inputmode: 'decimal', value: v.peso ?? '' }),   // texto: aceita vírgula do teclado Samsung
    ...campo('pAltura', 'Altura (cm)', { type: 'number', inputmode: 'numeric', value: v.altura ?? '' }),
    ...sel('pCond', 'Condicionamento', { '': 'Escolha', ...NIVEIS }, v.cond || ''),
    erro,
    el('button', { class: 'prim', type: 'submit' }, reg ? 'Salvar nova versão' : 'Criar perfil'),
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    const g = (id) => document.getElementById(id).value;
    const num = (id) => +g(id).replace(',', '.').trim();
    const d = { apelido: g('pApelido').trim(), nome: g('pNome').trim(), idade: num('pIdade'), genero: g('pGenero'), peso: num('pPeso'), altura: num('pAltura'), cond: +g('pCond') };
    const es = validar(d);
    if (es.length) { erro.textContent = es.join(' '); return; }
    await salvarVersao(api, d);
    api.aviso(reg ? 'Nova versão do perfil guardada (a anterior continua no histórico).' : 'Perfil criado.');
    fecharMenu();
  };
  const hist = el('div', {});
  if (reg && reg.versoes.length) {
    hist.append(el('h3', {}, `Histórico (${reg.versoes.length} ${reg.versoes.length === 1 ? 'versão' : 'versões'})`));
    const tab = el('table', {}, el('tr', {}, el('th', {}, 'Quando'), el('th', {}, 'Dados')));
    for (const x of [...reg.versoes].reverse()) tab.append(el('tr', {}, el('td', {}, fmt(x.em)), el('td', {}, `${x.apelido} · ${x.idade} anos · ${x.peso} kg · ${x.altura} cm · nível ${x.cond}`)));
    hist.append(tab, el('p', { class: 'sub' }, 'Versões antigas não são apagadas. Cada caminhada guarda o perfil do momento.'));
  }
  abrirTela('Meu perfil', el('p', {}, 'Fica só neste celular. Só vai para outro celular se você trocar dados.'), form, hist);
}

let pedidoInstalar = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e; });

export function iniciarPerfil(api) {
  registrarItem({ texto: 'Meu perfil', abrir: telaPerfil });
  registrarItem({ texto: 'Instalar o app neste celular', mostrar: () => !!pedidoInstalar, abrir: async () => { fecharMenu(); pedidoInstalar.prompt(); await pedidoInstalar.userChoice; pedidoInstalar = null; } });
  // primeiro uso: boas-vindas
  (async () => {
    if (api.SIM || (await api.S.db.conf('boasVindas', false))) return;
    if (await api.S.db.get('perfis', api.S.autor)) { api.S.db.setConf('boasVindas', true); return; }
    const r = await api.escolher('Bem-vindo ao mapa da trilha', 'Crie seu perfil (fica só neste celular). Depois, toque em GPS e permita a localização. Para usar sem internet, instale pelo menu ⋮ do Chrome.', [{ texto: 'Criar meu perfil', valor: 'perfil' }, { texto: 'Depois', valor: null, classe: 'sec' }]);
    if (r !== 'perfil') api.S.db.setConf('boasVindas', true);   // "Criar" sem salvar: o convite volta na próxima abertura
    if (r === 'perfil') telaPerfil(api);
  })();
}
