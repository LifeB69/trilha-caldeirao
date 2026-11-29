// Mapa em canvas: linhas da trilha, posição, giro e gestos (arrastar, pinça, girar com dois dedos).
import { xy, difAng } from '../nucleo/geo.js';

const TEMAS = {
  escuro: { fundo: '#0f1311', agua: '#2f6db5', alt: '#7d847c', princ: '#ff8a3d', desc: '#38c6ff', rastro: '#ff4d6d', texto: '#f2efe6', halo: '#0f1311', curva: '#ffd166', eu: '#4cc9f0', prec: 'rgba(76,201,240,.18)' },
  claro: { fundo: '#f4efe4', agua: '#3a7bd5', alt: '#8f948c', princ: '#e0631d', desc: '#0077b6', rastro: '#d62839', texto: '#1d1d1b', halo: '#f4efe4', curva: '#8a5a00', eu: '#0077b6', prec: 'rgba(0,119,182,.15)' },
};

export function criarMapa(canvas, trilha) {
  const ctx = canvas.getContext('2d');
  const W = (l) => l.map((p) => xy(p[0], p[1]));
  const base = {
    agua: (trilha.agua || []).map((a) => W(a.pts)),
    alt: trilha.alternativas.map((a) => W(a.pts)),
    princ: W(trilha.principal.pts),
    piso: trilha.principal.pts.map((p) => p[5]),
    curvas: trilha.principal.curvas.map((c) => ({ ...c, xy: xy(c.lat, c.lon) })),
    pontos: trilha.pontos.map((p) => ({ ...p, xy: xy(p.lat, p.lon) })),
  };
  let cam = { x: 0, y: 0, esc: 0.1, giro: 0 };          // esc = px de tela (CSS) por metro; giro = rumo que fica para cima
  let camadas = { descobertas: [], rastro: [], eu: null, destaque: null, travessia: null };
  let tema = TEMAS.escuro, seguir = false, dpr = 1, wCss = 0, hCss = 0, pendente = false;
  const cacheR = { xy: null, prim: null, n: 0 };
  const ouvintes = {};
  const emitir = (e, v) => (ouvintes[e] || []).forEach((f) => f(v));

  function tamanho() {
    dpr = window.devicePixelRatio || 1;
    const r = canvas.getBoundingClientRect(); wCss = r.width; hCss = r.height;
    canvas.width = Math.round(wCss * dpr); canvas.height = Math.round(hCss * dpr);
    agendar();
  }
  const ancora = () => [wCss / 2, seguir && cam.giro !== 0 ? hCss * 0.62 : hCss / 2];
  function tela([x, y]) {
    const g = cam.giro * Math.PI / 180, dx = (x - cam.x) * cam.esc, dy = (y - cam.y) * cam.esc;
    const [ax, ay] = ancora();
    return [ax + dx * Math.cos(g) - dy * Math.sin(g), ay - (dx * Math.sin(g) + dy * Math.cos(g))];
  }
  function mundo([sx, sy]) {
    const g = cam.giro * Math.PI / 180, [ax, ay] = ancora();
    const u = (sx - ax) / cam.esc, v = -(sy - ay) / cam.esc;
    return [cam.x + u * Math.cos(g) + v * Math.sin(g), cam.y - u * Math.sin(g) + v * Math.cos(g)];
  }

  function linha(pts, cor, larg, tracejado) {
    if (pts.length < 2) return;
    ctx.beginPath();
    let p = tela(pts[0]); ctx.moveTo(p[0], p[1]);
    for (let i = 1; i < pts.length; i++) { p = tela(pts[i]); ctx.lineTo(p[0], p[1]); }
    ctx.strokeStyle = cor; ctx.lineWidth = larg; ctx.setLineDash(tracejado || []); ctx.stroke();
  }
  function texto(t, [x, y], cor, tam = 13, peso = 600) {
    ctx.font = `${peso} ${tam}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = tema.halo; ctx.setLineDash([]); ctx.strokeText(t, x, y);
    ctx.fillStyle = cor; ctx.fillText(t, x, y);
  }

  function desenhar() {
    pendente = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = tema.fundo; ctx.fillRect(0, 0, wCss, hCss);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const a of base.agua) linha(a, tema.agua, 1.5);
    for (const a of base.alt) linha(a, tema.alt, 2, [6, 6]);
    // principal: trechos contínuos por piso (fazenda tracejada)
    let ini = 0;
    for (let i = 1; i <= base.princ.length; i++) {
      if (i === base.princ.length || base.piso[i] === 'fazenda' !== (base.piso[ini + 1] === 'fazenda')) {
        const fz = base.piso[ini + 1] === 'fazenda';
        if (!(fz && camadas.travessia)) linha(base.princ.slice(ini, i), tema.princ, fz ? 4 : 6, fz ? [8, 8] : null);
        ini = i - 1;
      }
    }
    if (camadas.travessia) linha(W(camadas.travessia), tema.princ, 6);
    for (const d of camadas.descobertas) linha(d.xy || (d.xy = W(d.pts)), tema.desc, 5);
    if (camadas.rastro.length > 1) {
      // projeta só os pontos novos (o rastro só cresce; se mudou o começo, refaz)
      const r = camadas.rastro;
      if (!cacheR.xy || r[0] !== cacheR.prim || r.length < cacheR.n) { cacheR.xy = W(r); cacheR.prim = r[0]; }
      else for (let i = cacheR.n; i < r.length; i++) cacheR.xy.push(xy(r[i][0], r[i][1]));
      cacheR.n = r.length;
      linha(cacheR.xy, tema.rastro, 2);
    }
    // curvas
    for (const c of base.curvas) {
      const s = tela(c.xy), dest = camadas.destaque === c.id;
      if (!dest && cam.esc < 0.25) {                   // longe: só um ponto, sem número
        ctx.beginPath(); ctx.arc(s[0], s[1], 3.5, 0, 2 * Math.PI); ctx.fillStyle = tema.curva; ctx.fill();
        continue;
      }
      ctx.beginPath(); ctx.arc(s[0], s[1], dest ? 13 : 10, 0, 2 * Math.PI);
      ctx.fillStyle = dest ? tema.curva : tema.fundo; ctx.fill();
      ctx.lineWidth = 2; ctx.setLineDash([]); ctx.strokeStyle = tema.curva; ctx.stroke();
      ctx.font = `700 ${dest ? 11 : 9}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = dest ? tema.fundo : tema.curva; ctx.fillText(c.id, s[0], s[1]);
    }
    for (const p of base.pontos) {
      const s = tela(p.xy);
      ctx.beginPath(); ctx.arc(s[0], s[1], 6, 0, 2 * Math.PI); ctx.fillStyle = tema.princ; ctx.fill();
      texto(p.nome, [s[0], s[1] - 16], tema.texto, 13);
    }
    // eu
    const eu = camadas.eu;
    if (eu && eu.p) {
      const s = tela(xy(eu.p[0], eu.p[1]));
      ctx.beginPath(); ctx.arc(s[0], s[1], Math.max(8, (eu.acc || 0) * cam.esc), 0, 2 * Math.PI); ctx.fillStyle = tema.prec; ctx.fill();
      ctx.save(); ctx.translate(s[0], s[1]);
      if (eu.rumo != null) {
        ctx.rotate((eu.rumo - cam.giro) * Math.PI / 180);
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(9, 9); ctx.lineTo(0, 4); ctx.lineTo(-9, 9); ctx.closePath();
      } else { ctx.beginPath(); ctx.arc(0, 0, 8, 0, 2 * Math.PI); }
      ctx.fillStyle = tema.eu; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.restore();
    }
    // indicador do norte (toque = volta ao norte)
    const nx = wCss - 34, ny = 34;
    ctx.beginPath(); ctx.arc(nx, ny, 22, 0, 2 * Math.PI); ctx.fillStyle = tema.fundo; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = tema.texto; ctx.stroke();
    ctx.save(); ctx.translate(nx, ny); ctx.rotate(-cam.giro * Math.PI / 180);
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(6, 0); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fillStyle = '#e63946'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(6, 0); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fillStyle = tema.texto; ctx.fill();
    ctx.restore();
    texto('N', [nx, ny - 30 > 0 ? ny + 32 : ny], tema.texto, 10);
    // escala
    const alvo = 100 / cam.esc, m = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((v) => v >= alvo * 0.6) || 5000;
    const px = m * cam.esc;
    ctx.fillStyle = tema.texto; ctx.fillRect(12, hCss - 18, px, 3);
    texto(m >= 1000 ? m / 1000 + ' km' : m + ' m', [12 + px / 2, hCss - 30], tema.texto, 11, 500);
  }
  function agendar() { if (!pendente) { pendente = true; requestAnimationFrame(desenhar); } }

  function encaixar() {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of base.princ) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    cam.x = (x0 + x1) / 2; cam.y = (y0 + y1) / 2;
    const g = cam.giro * Math.PI / 180, w = Math.abs((x1 - x0) * Math.cos(g)) + Math.abs((y1 - y0) * Math.sin(g)), h = Math.abs((x1 - x0) * Math.sin(g)) + Math.abs((y1 - y0) * Math.cos(g));
    cam.esc = Math.min(wCss / w, hCss / h) * 0.85;
    agendar();
  }

  // gestos
  const ptrs = new Map(); let ini = null;
  const meio = () => { const v = [...ptrs.values()]; return [(v[0][0] + v[1][0]) / 2, (v[0][1] + v[1][1]) / 2]; };
  const sep = () => { const v = [...ptrs.values()]; return [Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]), Math.atan2(v[1][1] - v[0][1], v[1][0] - v[0][0]) * 180 / Math.PI]; };
  function inicioGesto() {
    if (ptrs.size === 1) { const p = [...ptrs.values()][0]; ini = { tipo: 1, p, mundo: mundo(p), toque: true, t: Date.now() }; }
    else if (ptrs.size === 2) { const m = meio(), [d, a] = sep(); ini = { tipo: 2, mundo: mundo(m), d, a, esc: cam.esc, giro: cam.giro }; }
  }
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.offsetX, e.offsetY]); inicioGesto(); });
  canvas.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (!ini) return;
    if (ini.tipo === 1 && ptrs.size === 1) {
      const p = [e.offsetX, e.offsetY];
      if (Math.hypot(p[0] - ini.p[0], p[1] - ini.p[1]) > 8) ini.toque = false;
      if (ini.toque) return;
      const w = mundo(p); cam.x += ini.mundo[0] - w[0]; cam.y += ini.mundo[1] - w[1];
      emitir('gesto'); agendar();
    } else if (ini.tipo === 2 && ptrs.size === 2) {
      const [d, a] = sep();
      cam.esc = Math.max(0.01, Math.min(20, ini.esc * d / ini.d));
      const dg = difAng(ini.a, a);                    // dá a volta em ±180° (senão 1 px vira giro de 359°)
      if (Math.abs(dg) > 15 || ini.girando) { ini.girando = true; cam.giro = (ini.giro - dg + 360) % 360; emitir('giroManual', cam.giro); }
      const w = mundo(meio()); cam.x += ini.mundo[0] - w[0]; cam.y += ini.mundo[1] - w[1];
      emitir('gesto'); agendar();
    }
  });
  const fim = (e) => {
    if (ini && ini.tipo === 1 && ini.toque && Date.now() - ini.t < 400) {
      const [x, y] = [e.offsetX, e.offsetY];
      if (Math.hypot(x - (wCss - 34), y - 34) < 28) emitir('norte');
    }
    ptrs.delete(e.pointerId); inicioGesto();
  };
  canvas.addEventListener('pointerup', fim); canvas.addEventListener('pointercancel', fim);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = [e.offsetX, e.offsetY], w0 = mundo(p);
    cam.esc = Math.max(0.01, Math.min(20, cam.esc * Math.exp(-e.deltaY / 400)));
    const w1 = mundo(p); cam.x += w0[0] - w1[0]; cam.y += w0[1] - w1[1];
    emitir('gesto'); agendar();
  }, { passive: false });
  new ResizeObserver(tamanho).observe(canvas);
  tamanho();

  return {
    setCamadas(c) { Object.assign(camadas, c); agendar(); },
    setGiro(g) { cam.giro = ((g % 360) + 360) % 360; agendar(); },
    getGiro: () => cam.giro,
    centrar(p) { const q = xy(p[0], p[1]); cam.x = q[0]; cam.y = q[1]; agendar(); },
    zoomPara(m) { cam.esc = Math.min(wCss, hCss) / m; agendar(); },
    setSeguir(v) { seguir = v; agendar(); },
    setTema(n) { tema = TEMAS[n] || TEMAS.escuro; agendar(); },
    encaixar, redesenhar: agendar, tela, mundo,
    on(e, f) { (ouvintes[e] ||= []).push(f); },
  };
}
