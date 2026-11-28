// Relevo: grade ANADEM em decímetros (Int16, base64), interpolação bilinear.
function b64(s) {
  if (typeof atob === 'function') { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  return new Uint8Array(Buffer.from(s, 'base64'));
}

export function criarRelevo(json) {
  const { x0, y1, rx, ry, W, H } = json;
  const u8 = b64(json.dm), v = new Int16Array(u8.buffer, u8.byteOffset, u8.length / 2);
  function alt(lat, lon) {
    let fx = (lon - x0) / rx - 0.5, fy = (y1 - lat) / ry - 0.5;
    const e = 1e-6;
    if (!(fx >= -e && fy >= -e && fx <= W - 1 + e && fy <= H - 1 + e)) return null;
    fx = Math.min(Math.max(fx, 0), W - 1); fy = Math.min(Math.max(fy, 0), H - 1);
    const i = Math.min(Math.floor(fx), W - 2), j = Math.min(Math.floor(fy), H - 2), tx = fx - i, ty = fy - j;
    const g = (a, b) => v[b * W + a] / 10;
    return (g(i, j) * (1 - tx) + g(i + 1, j) * tx) * (1 - ty) + (g(i, j + 1) * (1 - tx) + g(i + 1, j + 1) * tx) * ty;
  }
  return { alt };
}

// média móvel com meia-janela `janela` (em número de pontos)
export function suavizar(vals, janela) {
  return vals.map((_, i) => {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - janela); j <= Math.min(vals.length - 1, i + janela); j++) { s += vals[j]; c++; }
    return s / c;
  });
}

export function subidaHisterese(alts, h = 2) {
  let sobe = 0, desce = 0, ref = alts[0];
  for (const a of alts) {
    if (a - ref >= h) { sobe += a - ref; ref = a; } else if (ref - a >= h) { desce += ref - a; ref = a; }
  }
  return { sobe, desce };
}
