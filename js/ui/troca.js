// Troca de dados entre celulares (QR em sequência ou arquivo) e a tela do grupo (só aparece depois de uma troca).
import { montar, juntarNoLocal, codificar, decodificar, partir, Juntador, afinarRastro } from '../nucleo/pacote.js';
import { resumoGrupo } from '../nucleo/grupo.js';
import { generate, correction } from '../../vendor/lean-qr.mjs';
import { el, abrirTela, fecharMenu, registrarItem, compartilharOuBaixar } from './telas.js';
import { recarregar } from './descobertas.js';

const CABECALHO = 'TRILHA-CALDEIRAO-1';
const DIAS = 14;

export async function meuPacote(api) {
  const { S } = api;
  const desde = Date.now() - DIAS * 864e5;
  // encerradas dos últimos dias + a MINHA em andamento (rastro afinado), para outro celular poder continuar
  if (S.cam && S.cam.emCurso) await api.salvar();
  const caminhadas = (await S.db.todos('caminhadas'))
    .filter((c) => (!c.emCurso && (c.fim || c.inicio || 0) > desde) || (c.emCurso && c.autor === S.autor))
    .map((c) => (c.emCurso ? { ...c, rastro: afinarRastro(c.rastro || [], 10) } : c));
  return codificar(montar({ autor: S.autor, perfis: await S.db.todos('perfis'), caminhadas, descobertas: await S.db.todos('descobertas'), desde: 0 }));
}

export async function receber(api, texto) {
  const { S } = api;
  let obj;
  try { obj = await decodificar(texto.replace(/^\uFEFF?TRILHA-CALDEIRAO-1\r?\n/, '')); } catch { api.aviso('Não consegui ler esses dados.'); return; }
  if (!obj || obj.v !== 1) { api.aviso('Esses dados não são do mapa da trilha.'); return; }
  const local = { perfis: await S.db.todos('perfis'), caminhadas: await S.db.todos('caminhadas'), descobertas: await S.db.todos('descobertas') };
  const ids = Object.fromEntries(Object.entries(local).map(([k, l]) => [k, new Map(l.map((r) => [r.id, r.alterado || 0]))]));
  const { novo, contagem } = juntarNoLocal(local, obj);
  for (const k of ['perfis', 'caminhadas', 'descobertas']) for (const r of novo[k]) if (!ids[k].has(r.id) || ids[k].get(r.id) < (r.alterado || 0)) await S.db.put(k, r);
  await recarregar(api);
  const remetente = (novo.perfis.find((p) => p.autor === obj.autor)?.versoes || []).at(-1)?.apelido || 'outro celular';
  // outro celular continuou a MINHA caminhada aberta (o meu tinha parado)? oferece encerrar a minha para não contar em dobro
  const { candidato, continuacoesDaMinha } = await import('../nucleo/continuar.js');
  if (S.cam && S.cam.emCurso) {
    const conts = continuacoesDaMinha(await S.db.todos('caminhadas'), S.cam.id, S.autor);
    if (conts.length) {
      fecharMenu();
      const v = await api.escolher('Sua caminhada continuou em outro celular', `${remetente} continuou esta caminhada no celular dele. Encerrar a sua aqui, para a distância não contar em dobro?`, [{ texto: 'Encerrar a minha', valor: 1 }, { texto: 'Manter as duas', valor: null, classe: 'sec' }], { fechavel: false });
      if (v) await api.encerrarCaminhada();
    }
  }
  // chegou uma caminhada em andamento de outra pessoa? oferece continuar aqui
  const pos = S.gps && S.p && Date.now() - (S.ultFixReal || 0) < 120000 ? S.p : null;
  const cand = candidato({ caminhadas: await S.db.todos('caminhadas'), eu: S.autor, continuadas: await S.db.conf('continuadas', []), minhaPos: pos, agora: Date.now() });
  if (cand) { fecharMenu(); if (await api.continuarCaminhada(cand.cam, cand)) return; }
  abrirTela('Dados recebidos',
    el('p', {}, `De ${remetente}: ${contagem.perfis} perfil(is), ${contagem.caminhadas} caminhada(s), ${contagem.descobertas} rota(s) descoberta(s) novas ou atualizadas.`),
    el('button', { class: 'prim', onclick: () => telaGrupo(api) }, 'Ver o grupo'));
}

async function mostrarQr(api) {
  const texto = await meuPacote(api), partes = partir(texto, 600);
  const cv = el('canvas', { class: 'qr', 'aria-label': 'QR code com os meus dados' }), info = el('p', { style: 'text-align:center;font-weight:700' });
  let i = 0, vivo = true;
  const desenhar = () => {
    if (!vivo || !document.body.contains(cv)) { vivo = false; return; }
    generate(partes[i], { minCorrectionLevel: correction.M }).toCanvas(cv, { padX: 4, padY: 4 });
    info.textContent = `Parte ${i + 1} de ${partes.length}`;
    i = (i + 1) % partes.length;
    setTimeout(desenhar, 650);
  };
  let trava = null; try { trava = await navigator.wakeLock?.request('screen'); } catch {}
  abrirTela('Mostrar meus dados',
    el('p', {}, 'No outro celular: Menu → Trocar dados → Ler dados de outro, e aponte a câmera para esta tela. As partes passam sozinhas; ele junta tudo, em qualquer ordem.'),
    cv, info,
    el('p', { class: 'sub' }, `${partes.length} partes. Aumente o brilho se a leitura demorar.`));
  desenhar();
  const fim = new MutationObserver(() => { if (!document.body.contains(cv)) { vivo = false; trava?.release?.(); fim.disconnect(); } });
  fim.observe(document.getElementById('menu'), { childList: true });
}

async function lerQr(api) {
  if (!('BarcodeDetector' in window) || !(await BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
    api.escolher('Leitor de QR indisponível', 'Este navegador não lê QR code (no Brave isso é comum). Use "Trocar por arquivo", ou abra o mapa no Chrome.', [{ texto: 'Entendi', valor: 1 }]);
    return;
  }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }); }
  catch { api.escolher('Câmera bloqueada', 'Libere a câmera para este site: cadeado ao lado do endereço → Permissões → Câmera → Permitir.', [{ texto: 'Entendi', valor: 1 }]); return; }
  const v = el('video', { class: 'cam', playsinline: '', muted: '' }), info = el('p', { style: 'font-weight:700' }, 'Procurando o QR…');
  abrirTela('Ler dados de outro', v, info, el('p', { class: 'sub' }, 'Aponte para o QR na tela do outro celular. Pode demorar alguns segundos por parte.'));
  v.srcObject = stream; v.muted = true; await v.play().catch(() => {});
  const det = new BarcodeDetector({ formats: ['qr_code'] }), j = new Juntador();
  const parar = () => stream.getTracks().forEach((t) => t.stop());
  const laco = async () => {
    if (!document.body.contains(v)) { parar(); return; }
    try {
      for (const c of await det.detect(v)) {
        const r = j.add(c.rawValue);
        if (r.erro) { info.textContent = 'Esse QR não é do mapa da trilha.'; continue; }
        info.textContent = `Lidas ${r.total - r.faltam} de ${r.total} partes`;
        if (r.completo) { parar(); navigator.vibrate?.(200); await receber(api, r.completo); return; }
      }
    } catch {}
    setTimeout(laco, 150);
  };
  laco();
}

async function porArquivo(api) {
  const { S } = api;
  const v = await api.escolher('Trocar por arquivo', 'Mandar: abre a lista de compartilhar (Quick Share ou Bluetooth). Nos Samsung, deixe Wi-Fi e Localização ligados, mesmo sem internet. Receber: escolha o arquivo que chegou.', [{ texto: 'Mandar meus dados', valor: 'mandar' }, { texto: 'Receber um arquivo', valor: 'receber' }, { texto: 'Cancelar', valor: null, classe: 'sec' }]);
  if (v === 'mandar') {
    const p = await S.db.get('perfis', S.autor), apelido = (p?.versoes?.at(-1)?.apelido || 'dados').replace(/[^\w-]+/g, '_');
    compartilharOuBaixar(api, `trilha-${apelido}.txt`, CABECALHO + '\n' + (await meuPacote(api)), 'text/plain');
  } else if (v === 'receber') {
    const inp = el('input', { type: 'file', accept: '.txt,text/plain' });
    inp.onchange = async () => { const f = inp.files[0]; if (f) receber(api, await f.text()); };
    inp.click();
  }
}

function telaTroca(api) {
  abrirTela('Trocar dados',
    el('p', {}, 'Passa perfil, caminhadas e rotas descobertas para o celular de um amigo, sem internet. Quem recebe passa a ver o grupo e o ranking.'),
    el('button', { class: 'prim', onclick: () => mostrarQr(api) }, 'Mostrar meus dados (QR)'),
    el('button', { onclick: () => lerQr(api) }, 'Ler dados de outro (câmera)'),
    el('button', { onclick: () => porArquivo(api) }, 'Trocar por arquivo (Quick Share / Bluetooth)'));
}

const FAIXAS_TXT = { plano: 'plano', sub: 'subida', sforte: 'subida forte', desc: 'descida', dforte: 'descida forte' };
const hm = (s) => { const m = Math.round(s / 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
const kmTxt = (m) => (m / 1000).toFixed(1).replace('.', ',') + ' km';

async function telaGrupo(api) {
  const { S } = api;
  const r = resumoGrupo({ eu: S.autor, perfis: await S.db.todos('perfis'), caminhadas: await S.db.todos('caminhadas') });
  const nome = Object.fromEntries(r.pessoas.map((p) => [p.autor, p.apelido]));
  const selo = (f, por) => el('span', { class: 'selo' }, f === 'medido' ? 'medido' : `estimado pelo trajeto de ${por}`);
  const blocos = [];
  if (r.ranking.length) {
    const t = el('table', {}, el('tr', {}, el('th', {}, '#'), el('th', {}, 'Quem'), el('th', {}, 'Esforço'), el('th', {}, 'Energia')));
    r.ranking.forEach((x, i) => t.append(el('tr', {}, el('td', {}, String(i + 1)), el('td', {}, x.apelido + (x.empateCom.length ? ' (empate)' : ''), ' ', selo(r.pessoas.find((p) => p.autor === x.autor)?.fonte || x.fonte, r.pessoas.find((p) => p.autor === x.autor)?.estimadoPor || '—')), el('td', {}, x.relativo >= 1 ? '≥ 100 %' : `${Math.round(x.relativo * 100)} %`), el('td', {}, `${Math.round(x.kJ / 4.184)} kcal`))));
    blocos.push(el('h3', {}, 'Ranking de esforço'), t, el('p', { class: 'sub' }, 'Esforço = quanto do fôlego máximo estimado de cada um a caminhada pediu, em média (depende de idade, peso, altura e condicionamento do perfil). Diferenças menores que 15 % = empate. Energia é estimativa (±25 %).'));
  } else blocos.push(el('p', {}, 'Ainda não há caminhada com números para comparar.'));
  for (const p of r.pessoas) {
    blocos.push(el('h3', {}, p.apelido + (p.autor === S.autor ? ' (você)' : '')));
    if (!p.fonte) { blocos.push(el('p', { class: 'sub' }, 'Sem números: não há gravação dessa pessoa nem uma sua com mais gente no mesmo dia.')); continue; }
    blocos.push(el('p', {}, selo(p.fonte, p.estimadoPor), ` ${kmTxt(p.distancia)} · ${hm(p.movimento)} andando · ${p.paradas} paradas (${Math.round(p.tempoParado / 60)} min)`),
      el('p', { class: 'sub' }, Object.entries(p.ritmo).filter(([f, v]) => v && FAIXAS_TXT[f]).map(([f, v]) => `${FAIXAS_TXT[f]} ${v.toFixed(1).replace('.', ',')} km/h`).join(' · ')));
  }
  if (r.juntos.length) blocos.push(el('h3', {}, 'Juntos'), ...r.juntos.map((j) => el('p', {}, `${nome[j.a]} e ${nome[j.b]}: ${j.minutos} min a menos de 50 m`)));
  abrirTela(`Grupo${r.dia ? ' · ' + new Date(r.dia).toLocaleDateString('pt-BR') : ''}`, ...blocos);
}

export function iniciarTroca(api) {
  registrarItem({ texto: 'Trocar dados com um amigo', abrir: telaTroca });
  // o Grupo só existe depois que chegou o perfil de outra pessoa
  registrarItem({ texto: 'Grupo e ranking', mostrar: async (a) => (await a.S.db.todos('perfis')).some((p) => p.autor !== a.S.autor), abrir: telaGrupo });
}
