// 고가 판 높이 셈: decks.js(판 짓기)와 길 깔기 일꾼(pathworker.js)이 같이 쓴다. three 를 부르지 않아 일꾼에서도 그대로 돈다
export const MG = 2; // at() 빠른 거르기 칸 크기
export const fitAt = (F, s) => { // F: [[s, lo, hi], ...] → [lo, hi]
  if (s <= F[0][0]) return [F[0][1], F[0][2]];
  for (let i = 1; i < F.length; i++) if (s <= F[i][0]) { const a = F[i - 1], b = F[i], u = (s - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
  return [F.at(-1)[1], F.at(-1)[2]];
};
// project 와 같은 값을 더 빨리: 판 꺾은선 조각을 미리 재 두고, 조각 둘레 상자까지의 거리가 지금 가장 가까운 거리보다 멀면 건너뛴다
// (처음과 끝 조각은 밖으로 늘여 재므로 늘 잰다). 판 높이를 물을 때마다 꺾은선 전체를 훑어 로딩이 1초 넘게 걸렸다
export function segsOf(P) {
  const S = []; let acc = 0;
  for (let i = 1; i < P.length; i++) {
    const [ax, az] = P[i - 1], [bx, bz] = P[i], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
    if (L < 1e-6) continue;
    S.push({ i, ax, az, ux: ex / L, uz: ez / L, L, acc, x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), open: i === 1 || i === P.length - 1 });
    acc += L;
  }
  return { S, n: P.length };
}
export function projectSeg({ S, n }, x, z) {
  let best = null;
  for (const g of S) {
    if (best && !g.open) {
      const dx = x < g.x0 ? g.x0 - x : x > g.x1 ? x - g.x1 : 0, dz = z < g.z0 ? g.z0 - z : z > g.z1 ? z - g.z1 : 0;
      if (Math.hypot(dx, dz) > best.d + 1e-9) continue;
    }
    const { ax, az, ux, uz, L } = g, u = (x - ax) * ux + (z - az) * uz;
    const lo = g.i === 1 ? -Infinity : 0, hi = g.i === n - 1 ? Infinity : L, uc = Math.max(lo, Math.min(hi, u));
    const qx = ax + ux * uc, qz = az + uz * uc, d = Math.hypot(x - qx, z - qz);
    if (!best || d < best.d) best = { d, s: g.acc + uc, t: (x - ax) * -uz + (z - az) * ux };
  }
  return best;
}
// 판 높이: 두 어깨 끝 줄 사이를 곧게
export function deckH(D, s, t) {
  const f = Math.min(1, Math.max(0, (s - D.slo) / (D.shi - D.slo || 1))), g = Math.min(D.n, Math.max(0, (t - D.tmin) / (D.tmax - D.tmin) * D.n));
  const k = Math.min(D.n - 1, Math.floor(g)), a = g - k;
  const h0 = D.h0[k] + (D.h0[k + 1] - D.h0[k]) * a, h1 = D.h1[k] + (D.h1[k + 1] - D.h1[k]) * a;
  let y = h0 + (h1 - h0) * f;
  if (D.up) { const u = Math.min(D.up.length - 1, Math.max(0, s - D.slo)), i = Math.min(D.up.length - 2, Math.floor(u)), b = u - i; y += D.up[i] + (D.up[i + 1] - D.up[i]) * b; }
  return y;
}

// 판 높이 물음 at(x, z) (판 밖이면 null) 과 지형 세모 칸 보간 vmesh. 판마다 D.vc(꼭짓점 값 기억)를 새로 만든다
export function makeDeckAt(decks, terrain) {
  const projectD = (D, x, z) => projectSeg(D.seg, x, z); // project(D.P, x, z) 와 같은 값 (2026-12-11 45만 번 견줘 다름 0)
  // 판 면: 지형 메시와 같은 세모 칸(b-c 대각선) 위에서 꼭짓점 값 max(땅, 판 높이)를 보간한다. 진입로처럼 돋운 꼭짓점에서는 땅과 같은 값이라
  // 판 가장자리에서 길, 선이 꺾이지 않고, 판 밑 꼭짓점(철길 바닥)은 판 높이로 친다
  const { x0, z0, step, nx, nz, h } = terrain;
  const V = (D, i, j) => {
    const c = D.vc, ci = i - c.i0, cj = j - c.j0;
    const inside = ci >= 0 && cj >= 0 && ci < c.w && cj < c.h, k = cj * c.w + ci;
    let v = inside ? c.a[k] : NaN;
    if (v !== v) { const key = j * nx + i, q = projectD(D, x0 + i * step, z0 + j * step); v = Math.max(h[key], deckH(D, q.s, Math.min(D.tmax, Math.max(D.tmin, q.t)))); if (inside) c.a[k] = v; }
    return v;
  };
  const vmesh = (D, x, z) => {
    let fx = (x - x0) / step, fz = (z - z0) / step;
    fx = Math.min(Math.max(fx, 0), nx - 1.0001); fz = Math.min(Math.max(fz, 0), nz - 1.0001);
    const i = fx | 0, j = fz | 0, ax = fx - i, az = fz - j;
    const a = V(D, i, j), b = V(D, i + 1, j), c = V(D, i, j + 1), d = V(D, i + 1, j + 1);
    return ax + az <= 1 ? a + (b - a) * ax + (c - a) * az : d + (c - d) * (1 - ax) + (b - d) * (1 - az);
  };
  for (const D of decks) { // 꼭짓점 값 기억: 판 bbox 둘레 지형 칸 (Map 대신 배열, 값은 같다)
    const i0 = Math.max(0, Math.floor((D.minx - x0) / step) - 2), j0 = Math.max(0, Math.floor((D.minz - z0) / step) - 2);
    const w = Math.min(nx, Math.ceil((D.maxx - x0) / step) + 3) - i0, hh = Math.min(nz, Math.ceil((D.maxz - z0) / step) + 3) - j0;
    D.vc = { i0, j0, w: Math.max(0, w), h: Math.max(0, hh), a: new Float64Array(Math.max(0, w) * Math.max(0, hh)).fill(NaN) };
  }
  const at = (x, z) => {
    for (const D of decks) {
      if (x < D.minx || x > D.maxx || z < D.minz || z > D.maxz) continue;
      if (!D.mask[(((z - D.gz0) / MG) | 0) * D.gw + (((x - D.gx0) / MG) | 0)]) continue;
      const q = projectD(D, x, z);
      if (q.s < D.smin || q.s > D.smax || q.t < D.lo(q.s) || q.t > D.hi(q.s)) continue;
      return vmesh(D, x, z);
    }
    return null;
  };
  // 모든 판을 두른 네모 (paths.js 가 이 밖 점은 at() 을 부르지 않고 땅 높이로 바로 간다: 길 꼭짓점 높이 물음 1370만 번 거의 다가 판에서 멀다)
  at.box = [Math.min(...decks.map((D) => D.minx)), Math.max(...decks.map((D) => D.maxx)), Math.min(...decks.map((D) => D.minz)), Math.max(...decks.map((D) => D.maxz))];
  at.state = () => deckState(decks); // 길 깔기 일꾼에게 보낼 판 (함수 없이)
  return { at, vmesh, V };
}

// 일꾼에게 보낼 판 (함수 없이). lo/hi 는 fit(잰 폭) 이나 tmin/tmax 로 일꾼이 다시 만든다 (planDecks 와 같은 식)
export function deckState(decks) {
  return decks.map((D) => ({ P: D.P, minx: D.minx, maxx: D.maxx, minz: D.minz, maxz: D.maxz, gx0: D.gx0, gz0: D.gz0, gw: D.gw, gh: D.gh, mask: D.mask,
    smin: D.smin, smax: D.smax, slo: D.slo, shi: D.shi, n: D.n, tmin: D.tmin, tmax: D.tmax, h0: D.h0, h1: D.h1, up: D.up, fit: D.fit || null }));
}
export function decksFromState(list) {
  return list.map((D) => {
    const fit = D.fit, tmin = D.tmin, tmax = D.tmax;
    return { ...D, seg: segsOf(D.P), lo: fit ? (s) => fitAt(fit, s)[0] : () => tmin, hi: fit ? (s) => fitAt(fit, s)[1] : () => tmax };
  });
}
