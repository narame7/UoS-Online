// 담쟁이 붓질 (ivyStrokes 가 셈한 줄기·잎): 화면 쪽 캔버스와 그림 일꾼(paintworker.js)의 OffscreenCanvas 가 같은 함수로 그린다.
// S: 줄기 5개씩 (굵기, 시작 x y, 끝 x y), L: 잎 6개씩 (x, y, 크기, 기울기, 밝기 g, 불투명도 a)
export function paintIvy(gs, gl, S, L) {
  gs.strokeStyle = '#6b5a48'; gs.lineCap = 'round';
  for (let i = 0; i < S.length; i += 5) { gs.lineWidth = S[i]; gs.beginPath(); gs.moveTo(S[i + 1], S[i + 2]); gs.lineTo(S[i + 3], S[i + 4]); gs.stroke(); }
  for (let i = 0; i < L.length; i += 6) {
    const x = L[i], y = L[i + 1], sz = L[i + 2], ang = L[i + 3], g = L[i + 4], a = L[i + 5];
    gl.fillStyle = `rgba(${(g * 0.45) | 0},${(g * 0.45) | 0},${(g * 0.45) | 0},${a.toFixed(2)})`; // 잎 그림자
    gl.beginPath(); gl.ellipse(x + sz * 0.3, y + sz * 0.35, sz, sz * 0.78, ang, 0, Math.PI * 2); gl.fill();
    gl.fillStyle = `rgba(${g},${g},${g},${a.toFixed(2)})`;
    gl.beginPath(); gl.ellipse(x, y, sz, sz * 0.78, ang, 0, Math.PI * 2); gl.fill();
  }
}

// 담쟁이 판 그림 크기 (판 폭 wm, 높이 hm m): 1m 에 ppm 칸
export function ivySize(wm, hm) {
  const ppm = Math.min(36, 1400 / Math.max(wm, hm));
  return { ppm, W: Math.max(8, Math.round(wm * ppm)), H: Math.max(8, Math.round(hm * ppm)) };
}

// 줄기·잎 자리 (예전 wallart.js ivyCanvases 에서 셈하던 것: 그림 일꾼이 셈하고 바로 그린다). hole(s, y): 판 왼쪽 아래에서 (s, y) m 자리를 비우나
export function ivyStrokes(wm, hm, seed, hole, flat) {
  const { ppm, H } = ivySize(wm, hm);
  let t = (seed % 233280) + 1;
  const r = () => (t = (t * 9301 + 49297) % 233280) / 233280;
  const X = (x) => x * ppm, Y = (y) => H - y * ppm;
  const S = [], L = [];
  const leaves = [];
  const grow = (x, y, top, dx, w, depth) => {
    while (y < top) {
      const nx = x + dx * 0.12 + (r() - 0.5) * 0.16, ny = y + 0.09 + r() * 0.07;
      if (nx < 0 || nx > wm) return;
      if (!hole(nx, ny)) S.push(Math.max(1, w * ppm), X(x), Y(y), X(nx), Y(ny));
      x = nx; y = ny;
      const dens = 1 - 0.55 * Math.pow(y / top, 2);
      for (let q = 0; q < 10; q++) if (r() < dens) leaves.push(x + (r() - 0.5) * 0.9, y + (r() - 0.35) * 0.6); // 잎 자리는 x, y 를 이어 적는다 (잎마다 배열을 만들지 않게)
      if (depth < 3 && r() < 0.05) grow(x, y, Math.min(top, y + 0.8 + r() * 2.4), (r() < 0.5 ? -1 : 1) * (0.7 + r() * 0.8), w * 0.7, depth + 1);
    }
  };
  const n = Math.max(2, Math.round(wm / 0.75));
  for (let k = 0; k < n; k++) {
    const x = (k + 0.15 + r() * 0.7) * wm / n;
    const e = flat ? 1 : Math.pow(Math.sin(Math.PI * Math.min(0.98, Math.max(0.02, x / wm))), 0.5);
    const top = hm * (flat ? 0.82 + r() * 0.18 : (0.3 + 0.7 * e) * (0.72 + r() * 0.28));
    grow(x, 0, top, (r() - 0.5) * 0.4, 0.04, 0);
  }
  for (let i = 0; i < leaves.length; i += 2) {
    const x = leaves[i], y = leaves[i + 1];
    if (x < 0 || x > wm || y < 0 || y > hm || hole(x, y)) continue;
    const g = (165 + r() * 90) | 0, a = 0.4 + r() * 0.6, sz = (0.09 + r() * 0.09) * ppm, ang = r() * Math.PI;
    L.push(X(x), Y(y), sz, ang, g, a);
  }
  return { S: new Float64Array(S), L: new Float64Array(L) };
}
export const ivyJobStrokes = (job) => ivyStrokes(job.wm, job.hm, job.seed, ivyHoleFn(job.hole), job.flat);

// 비울 자리 값(일꾼에게 보낼 수 있는 값)으로 hole(s, y) 를 만든다. null: 비우지 않는다.
// 'art' (wallart.js artHoles): 따로 그린 낱개 창 둘레 네모 R [s 시작, 끝, y 아래, 위]. 'facade' (world.js ivyHoles): 외관 그림의 창 배치
const GLASSY = new Set(['glass', 'curtain', 'fins', 'shop', 'pilotis', 'arcade', 'grid']);
export function ivyHoleFn(h) {
  if (!h) return () => false;
  if (h.kind === 'art') { const { R, s0, y0 } = h; return (s, y) => R.some(([a, c, d, e]) => s0 + s > a && s0 + s < c && y0 + y > d && y0 + y < e); }
  const { S, bay, uOff, base, fh, n, F3, start, len, s0, y0 } = h; // facades.js paintFloor 의 창 배치를 그대로 따른다
  const kindOf = (f) => (f === 0 && S.ground && S.ground !== 'same' ? S.ground : f === n - 1 && S.top && S.top !== 'same' ? S.top : S.win);
  const winH = S.winH ?? 0.5, v1 = 1 - (1 - winH) * 0.42, v0 = v1 - winH;
  const cells = (w) => { // 칸(bay) 안 창 [시작, 끝] 비율
    if (w === 'ribbon') return [[0, 1]];
    const per = w === 'pair' ? 2 : w === 'slit' ? (S.split || 4) : 1, cw = 128 / per, out = [];
    const ww = w === 'slit' ? cw * 0.42 * (S.winW ?? 1) * 2 : cw * (S.winW ?? 0.5) * (w === 'pair' ? 1.6 : 1), w2 = Math.min(ww, cw - 4);
    for (let k = 0; k < per; k++) out.push([(k * cw + (cw - w2) / 2) / 128, (k * cw + (cw + w2) / 2) / 128]);
    return out;
  };
  const mh = 0.02 / bay, mv = 0.02 / fh; // 잎은 창틀 바로 옆까지
  return (s, y) => {
    const yy = y0 + y - base, f = Math.floor(yy / fh);
    if (f < 0 || f >= n) return false;
    const w = kindOf(f);
    if (w === 'none' || w === 'solid' || w === 'blank') return false;
    const tv = yy / fh - f;
    if (F3 && (w === 'grid' || w === 'arcade')) { // 기둥은 둘레 길이 bay 배수 자리 (frame3d 와 같게)
      const q = (start + len - (s0 + s)) / bay, fq = q - Math.floor(q), pf = ((F3.pw ?? 0.5) / 2 + 0.12) / bay, sl = ((F3.slab ?? 0.3) / 2 + 0.08) / fh;
      return !(fq < pf || fq > 1 - pf || tv < sl || tv > 1 - sl);
    }
    if (GLASSY.has(w)) return true;
    if (tv < v0 - mv || tv > v1 + mv) return false;
    const q = (start + len - (s0 + s)) / bay + uOff, fr = q - Math.floor(q);
    return cells(w).some(([a, c]) => fr > a - mh && fr < c + mh);
  };
}
