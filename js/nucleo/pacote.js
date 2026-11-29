// Pacote de troca de dados entre celulares: JSON → deflate-raw → base45 → partes para QR.
const TIPOS = ['perfis', 'caminhadas', 'descobertas'];

export function montar({ autor, perfis = [], caminhadas = [], descobertas = [], desde = 0 }) {
  const f = (l) => l.filter((r) => (r.alterado || 0) > desde);
  return { v: 1, autor, em: Date.now(), perfis: f(perfis), caminhadas: f(caminhadas), descobertas: f(descobertas) };
}

// junta por id; fica a versão mais recente (alterado); `via` = quem mandou o pacote
export function juntarNoLocal(local, recebido) {
  const novo = {}, contagem = {};
  for (const k of TIPOS) {
    const m = new Map((local[k] || []).map((r) => [r.id, r]));
    let n = 0;
    for (const r of recebido[k] || []) {
      const atual = m.get(r.id);
      if (!atual || (r.alterado || 0) > (atual.alterado || 0)) { m.set(r.id, { ...r, via: recebido.autor }); n++; }
    }
    novo[k] = [...m.values()]; contagem[k] = n;
  }
  return { novo, contagem };
}

// rastro [[lat, lon, t(ms)]] → inteiros em diferença (1e5 graus ≈ 1 m; t em s)
export function compactarRastro(pts) {
  const out = []; let a = 0, b = 0, c = 0;
  for (const [lat, lon, t] of pts) {
    const A = Math.round(lat * 1e5), B = Math.round(lon * 1e5), C = Math.round(t / 1000);
    out.push(A - a, B - b, C - c); a = A; b = B; c = C;
  }
  return out;
}
export function expandirRastro(d) {
  const out = []; let a = 0, b = 0, c = 0;
  for (let i = 0; i + 2 < d.length; i += 3) { a += d[i]; b += d[i + 1]; c += d[i + 2]; out.push([a / 1e5, b / 1e5, c * 1000]); }
  return out;
}

// rastro compactado → só pontos a ≥ minDist m do último mantido (e sempre o último): pacote menor
export function afinarRastro(compacto, minDist = 10) {
  const pts = expandirRastro(compacto); if (pts.length < 3) return compacto;
  const KX = 111320 * Math.cos(pts[0][0] * Math.PI / 180), KY = 110574, out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const u = out[out.length - 1], p = pts[i];
    if (i === pts.length - 1 || Math.hypot((p[1] - u[1]) * KX, (p[0] - u[0]) * KY) >= minDist) out.push(p);
  }
  return compactarRastro(out);
}

// base45 (RFC 9285): cabe no modo alfanumérico do QR
const B45 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
export function base45(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 2) {
    if (i + 1 < bytes.length) {
      let n = bytes[i] * 256 + bytes[i + 1];
      const c = n % 45; n = (n - c) / 45; const d = n % 45, e = (n - d) / 45;
      s += B45[c] + B45[d] + B45[e];
    } else { const n = bytes[i]; s += B45[n % 45] + B45[(n - (n % 45)) / 45]; }
  }
  return s;
}
export function debase45(s) {
  const v = [...s].map((ch) => { const k = B45.indexOf(ch); if (k < 0) throw new Error('base45 inválido'); return k; });
  const out = [];
  for (let i = 0; i < v.length; i += 3) {
    if (i + 2 < v.length) { const n = v[i] + v[i + 1] * 45 + v[i + 2] * 2025; if (n > 65535) throw new Error('base45 inválido'); out.push(n >> 8, n & 255); }
    else { const n = v[i] + v[i + 1] * 45; if (n > 255) throw new Error('base45 inválido'); out.push(n); }
  }
  return new Uint8Array(out);
}

async function passar(bytes, stream) {
  const r = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(r).arrayBuffer());
}
export async function codificar(obj) {
  return base45(await passar(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('deflate-raw')));
}
export async function decodificar(s) {
  // só tira quebras de linha: o espaço é um caractere válido do base45
  return JSON.parse(new TextDecoder().decode(await passar(debase45(s.replace(/[\r\n]+/g, '')), new DecompressionStream('deflate-raw'))));
}

// partes: "TR1/<id>/<i>/<n>/<pedaço>" (só caracteres do base45)
export function partir(str, tamanho = 600) {
  const id = Math.random().toString(36).slice(2, 8).toUpperCase(), n = Math.max(1, Math.ceil(str.length / tamanho)), out = [];
  for (let i = 0; i < n; i++) out.push(`TR1/${id}/${i + 1}/${n}/${str.slice(i * tamanho, (i + 1) * tamanho)}`);
  return out;
}

export class Juntador {
  constructor() { this.pacotes = new Map(); }          // id → {n, partes}; vários celulares podem aparecer na câmera
  add(parte) {
    const m = /^TR1\/([0-9A-Z]+)\/(\d+)\/(\d+)\/([\s\S]*)$/.exec(parte || '');
    if (!m) return { erro: 'nao_e_trilha', ...this.#melhor() };
    const id = m[1], i = +m[2], n = +m[3];
    if (!(n >= 1) || i < 1 || i > n) return this.#melhor();
    let pk = this.pacotes.get(id);
    if (!pk || pk.n !== n) { pk = { n, partes: new Map() }; this.pacotes.set(id, pk); }
    pk.partes.set(i, m[4]);
    if (pk.partes.size < n) return { ...this.#melhor(), id };
    let s = ''; for (let k = 1; k <= n; k++) s += pk.partes.get(k);
    return { faltam: 0, total: n, completo: s };
  }
  // progresso do pacote com mais partes lidas
  #melhor() {
    let b = null; for (const pk of this.pacotes.values()) if (!b || pk.partes.size > b.partes.size) b = pk;
    return b ? { faltam: b.n - b.partes.size, total: b.n } : { faltam: null, total: null };
  }
}
