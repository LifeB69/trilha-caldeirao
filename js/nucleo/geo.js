// Geometria plana local (metros) em volta da trilha. Erro < 0,1 % na área.
export const LAT0 = -16.307, LON0 = -41.757;
export const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110574;

export const xy = (lat, lon) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export const ll = (x, y) => [y / KY + LAT0, x / KX + LON0];

export function dist(a, b) {
  return Math.hypot((b[1] - a[1]) * KX, (b[0] - a[0]) * KY);
}

// graus, 0 = norte, 90 = leste
export function rumo(a, b) {
  const dx = (b[1] - a[1]) * KX, dy = (b[0] - a[0]) * KY;
  return (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
}

// diferença de ângulo em (-180, 180]
export const difAng = (a, b) => ((b - a + 540) % 360) - 180;

export function comprimentoCum(pts) {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + dist(pts[i - 1], pts[i]));
  return c;
}

// pts [lat, lon, ...] → pontos a cada `passo` m (só lat, lon)
export function reamostrar(pts, passo) {
  if (pts.length < 2) return pts.map((p) => [p[0], p[1]]);
  const cum = comprimentoCum(pts), L = cum[cum.length - 1];
  const n = Math.max(1, Math.round(L / passo)), out = [];
  let k = 1;
  for (let s = 0; s <= n; s++) {
    const d = (L * s) / n;
    while (k < pts.length - 1 && cum[k] < d) k++;
    const seg = cum[k] - cum[k - 1], t = seg ? (d - cum[k - 1]) / seg : 0;
    out.push([pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t]);
  }
  return out;
}

// linhaXY: [[x,y]], cumD: distância acumulada, p: [x,y] → {d, dist, i, t}
export function maisProximo(linhaXY, cumD, p, i0 = 0, i1 = linhaXY.length - 1) {
  let best = { d: 0, dist: Infinity, i: 0, t: 0 };
  for (let i = Math.max(0, i0); i < Math.min(linhaXY.length - 1, i1); i++) {
    const [ax, ay] = linhaXY[i], [bx, by] = linhaXY[i + 1];
    const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
    const t = L2 ? Math.max(0, Math.min(1, ((p[0] - ax) * vx + (p[1] - ay) * vy) / L2)) : 0;
    const dd = Math.hypot(p[0] - ax - t * vx, p[1] - ay - t * vy);
    if (dd < best.dist) best = { d: cumD[i] + t * (cumD[i + 1] - cumD[i]), dist: dd, i, t };
  }
  return best;
}
