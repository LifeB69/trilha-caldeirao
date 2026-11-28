// Caixa de diálogo simples: título, texto (ou nó) e botões. Devolve o valor do botão tocado.
export function escolher(titulo, corpo, opcoes, { fechavel = true } = {}) {
  return new Promise((ok) => {
    const fundo = document.createElement('div'); fundo.className = 'dlg-fundo';
    const caixa = document.createElement('div'); caixa.className = 'dlg'; caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-modal', 'true');
    const h = document.createElement('h2'); h.textContent = titulo; caixa.append(h);
    if (corpo) { if (typeof corpo === 'string') { const p = document.createElement('p'); p.textContent = corpo; caixa.append(p); } else caixa.append(corpo); }
    const bts = document.createElement('div'); bts.className = 'dlg-bts';
    const fechar = (v) => { fundo.remove(); ok(v); };
    for (const o of opcoes) {
      const b = document.createElement('button'); b.textContent = o.texto; if (o.classe) b.className = o.classe;
      b.onclick = () => fechar(o.valor); bts.append(b);
    }
    caixa.append(bts); fundo.append(caixa);
    if (fechavel) fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(null); });
    document.body.append(fundo);
    caixa.querySelector('button')?.focus();
  });
}

export function aviso(texto, ms = 4000) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = texto; el.hidden = false;
  clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, ms);
}
