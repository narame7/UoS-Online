// 면마다 사진에 맞춘 창과 벽 그림 (building_overrides 의 blank, windows, mural).
//   blank   'all' 또는 ['S', 'W', ...]: 그 방향 면은 1층 위를 창 없는 민벽으로 (world.js 가 민벽 띠로 그린다)
//           { face, near: [x, z] }: 같은 방향 벽이 여럿일 때 이 점(1.5m 안)을 지나는 벽만
//           { face, ground: true }: 1층까지 민벽으로 (단층 건물의 박공 벽 등)
//   windows 바깥에서 면을 볼 때 왼쪽 끝 0 ~ 오른쪽 끝 1 로 자리를 잡는 낱개 창. 두 가지로 적는다
//           { face, x0, x1, y0, y1 }: 창 하나, x 는 면 비율, y 는 1층 바닥 위 높이(m)
//           { face, from, to, cols, floors, w, h }: from~to 를 cols 칸으로 나눠 floors(1층 = 0) 마다 w x h(m) 창
//           { face, from, to, cols, y0, y1, mid? }: from~to 를 cols 칸으로 나눠 y0~y1 을 한 장으로 (여러 층에 걸친 유리 띠, w 없으면 칸 폭 - 0.12)
//           near [x, z]: 같은 방향 벽이 여럿일 때 이 점에 가장 가까운 벽. frame: 틀 색. mid: 가운데 가로 틀
//           block: true 면 유리 블록(0.2m 칸 밝은 반투명 블록, 회색 줄눈). panel: '#색' 이면 창 대신 그 색 민판 (박공 벽 가운데 판 등, 틀 없음)
//           grid: [가로 칸, 세로 칸] 이면 창 하나를 그만큼 틀로 나눈다 (계단탑의 여러 칸 큰 창). arch: true 면 위가 반원 (창 하나 꼴에서만)
//           유리 색은 facade.glass[0], facade.sheen(0~1)을 주면 그늘에서도 하늘빛(glass[1])이 비친다
//   mural   [{ face, from, to, y0, y1, kind: 'hawk' | 'text', lines, align, color?, out? }]: 흰 칠 그림(text 는 color 로 다른 색). y0/y1 은 1층 바닥 위 높이(m), out 벽에서 띄울 거리
//           glow: 스스로 밝은 정도 (0 ~ 1, 그늘에서도 밝게 보이는 금속·흰 글자 간판. 예: 법학관 '법학관 Law School')
//           hawk 는 hawk.js 의 윤곽(사진을 정면으로 펴서 딴 것), text 는 글줄마다 상자 너비에 맞춰 쓴다
//   ivy     [{ face, from, to, y1, y0?, top? }]: 담쟁이. 땅(y0 없으면)에서 y1(1층 바닥 위 m, 'top' 이면 벽 위 끝)까지 덩굴이 자라 오르고
//           창 자리는 비운다(world.js 가 외관 창 배치로 구멍 함수를 준다). top: 'flat' 이면 윗선이 고르다(가운데만 높지 않게)
//           near [x, z]: 같은 방향 벽이 여럿일 때 이 점에 가장 가까운 벽. holes: false 면 창 자리도 덮는다. out: 벽에서 띄울 거리(m, frame3d 기둥 앞)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { HAWK, HAWK_ASPECT } from './hawk.js';
import { paintIvy } from './ivypaint.js';

function pip(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0], NE: [0.7071, -0.7071], NW: [-0.7071, -0.7071], SE: [0.7071, 0.7071], SW: [-0.7071, 0.7071] };
// seg [x0, z0, x1, z1]: 그 벽. { face, near: [x, z] } 항목은 방향이 맞고 near 에서 1.5m 안을 지나는 벽만 (같은 방향 벽 가운데 하나만)
export function faceMatch(spec, nx, nz, seg) {
  if (!spec) return false;
  if (spec === 'all') return true;
  return spec.some((f) => {
    const d = DIRS[f.face || f];
    if (!d || nx * d[0] + nz * d[1] <= 0.64) return false;
    if (!f.near || !seg) return !f.near;
    const [x0, z0, x1, z1] = seg, ex = x1 - x0, ez = z1 - z0, L2 = ex * ex + ez * ez || 1e-9;
    const t = Math.max(0, Math.min(1, ((f.near[0] - x0) * ex + (f.near[1] - z0) * ez) / L2));
    return Math.hypot(f.near[0] - x0 - ex * t, f.near[1] - z0 - ez * t) < 1.5;
  });
}

// 방향에 맞는 가장 긴 벽 (near [x, z] 를 주면 방향이 맞는 벽 가운데 그 점에서 가장 가까운 벽): 바깥에서 볼 때 왼쪽 끝 L, 오른쪽 끝 R, 바깥 법선 n
function wallOf(pts, face, near) {
  const d = DIRS[face];
  let best = null, bestD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length], len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.5) continue;
    const nx = (z1 - z0) / len, nz = -(x1 - x0) / len;
    if (nx * d[0] + nz * d[1] < 0.64) continue;
    let dist = -len;
    if (near) {
      const u = Math.max(0, Math.min(len, ((near[0] - x0) * (x1 - x0) + (near[1] - z0) * (z1 - z0)) / len));
      dist = Math.hypot(near[0] - (x0 + (x1 - x0) * u / len), near[1] - (z0 + (z1 - z0) * u / len));
    }
    if (dist < bestD) { bestD = dist; best = { L: [x1, z1], R: [x0, z0], n: [nx, nz], len, i }; }
  }
  return best;
}

const PAINT = '#f1eee8';
const KO_FONT = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';

// 매: 다각형 꼭짓점 사이 가운데를 지나는 2차 곡선으로 매끈하게 채운다
export function hawkCanvas() { // campus_fun.js 가 날아오르는 이루매로도 쓴다
  const W = 1024, H = Math.round(W / HAWK_ASPECT);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = PAINT;
  g.beginPath();
  for (const poly of HAWK.split('|')) {
    const p = poly.split(' ').map((v) => { const [x, y] = v.split(','); return [x * W / 1000, y * H / 1000]; });
    const n = p.length;
    if (n < 3) continue;
    const mid = (i) => { const a = p[i % n], b = p[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    g.moveTo(...mid(0));
    for (let i = 1; i <= n; i++) { const q = p[i % n], m = mid(i); g.quadraticCurveTo(q[0], q[1], m[0], m[1]); }
    g.closePath();
  }
  g.fill('evenodd');
  return c;
}

// 글자: 글자 높이를 줄 간격의 1/1.36 으로 (사진), 가장 긴 줄이 상자 너비를 꽉 채우게 가로로 맞춘다
function textCanvas(lines, aspect, align = 'left', color = PAINT) {
  const W = 2048, H = Math.max(64, Math.round(W / aspect));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = color; g.textBaseline = 'alphabetic';
  const cap = H / (1 + (lines.length - 1) * 1.36), pitch = cap * 1.36;
  const font = (px) => `600 ${px}px "Helvetica Neue", Helvetica, Arial, ${KO_FONT}`;
  g.font = font(100);
  const ink = (t) => { const m = g.measureText(t); return { l: m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent }; };
  const m0 = ink(lines[0]);
  const px = 100 * cap / Math.max(1, m0.a + m0.d);
  g.font = font(px);
  const ms = lines.map(ink);
  const sx = W / Math.max(...ms.map((m) => m.l + m.r));
  g.save(); g.scale(sx, 1);
  lines.forEach((t, i) => {
    const m = ms[i], w = m.l + m.r;
    const x = align === 'right' ? W / sx - w + m.l : align === 'center' ? (W / sx - w) / 2 + m.l : m.l;
    g.fillText(t, x, i * pitch + m.a);
  });
  g.restore();
  return c;
}

// 하늘빛이 비치는 유리(facade.sheen)와 그 틀: 밤에는 비칠 하늘이 없으니 끈다 (win: 0 낮 ~ 1 밤)
const SHEEN = [];
export function setWallArtNight(win) { for (const [m, k] of SHEEN) m.emissiveIntensity = k * (1 - win); }
// 그늘 면을 낮에만 제 색으로 조금 밝힌다 (땅과 하늘에서 되비친 빛 몫, 밤에는 끔)
export function shadeLift(mat, k) { mat.emissive.copy(mat.color); mat.emissiveIntensity = k; SHEEN.push([mat, k]); return mat; }

// b: 건물, pts: 반시계로 맞춘 윤곽, base: 1층 바닥 높이, fh: 층 높이
export function buildWallArt(b, pts, base, fh, opts = {}) {
  const group = new THREE.Group();
  // facade.sheen: 밝은 커튼월이 그늘에서도 하늘을 비추는 것 (사진). 비친 하늘빛(glass[1])을 그만큼 스스로 내게 한다
  const fa = b.facade || {}, gl = fa.glass || [];
  const glassM = new THREE.MeshStandardMaterial({ color: gl[0] || '#262e36', roughness: 0.2, metalness: fa.sheen ? 0.1 : 0.3,
    emissive: fa.sheen ? gl[1] || gl[0] : '#000000', emissiveIntensity: fa.sheen || 0 });
  if (fa.sheen) SHEEN.push([glassM, fa.sheen]);
  const frameM = new THREE.MeshStandardMaterial({ color: '#3a3c3e', roughness: 0.6 });
  const plane = (W, w, x0, x1, ya, yb, off, mat) => {
    const t = [(W.R[0] - W.L[0]) / W.len, (W.R[1] - W.L[1]) / W.len];
    const P = (s, y) => [W.L[0] + t[0] * s + W.n[0] * off, y, W.L[1] + t[1] * s + W.n[1] * off];
    const g = new THREE.BufferGeometry();
    const a = P(x0, ya), bq = P(x1, ya), c = P(x1, yb), d = P(x0, yb);
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...bq, ...c, ...a, ...c, ...d], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = !!opts.shadows; return m;
  };
  const frames = new Map();
  const frameOf = (c) => { if (!c) return frameM; if (!frames.has(c)) { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.2, emissive: fa.sheen ? c : '#000000', emissiveIntensity: (fa.sheen || 0) * 1.3 });
    frames.set(c, m); if (fa.sheen) SHEEN.push([m, fa.sheen * 1.3]); } return frames.get(c); };
  // 유리 블록: 칸마다 가운데가 밝고 가장자리가 조금 짙은 반투명 블록, 회색 줄눈
  const blockM = (wm, hm) => {
    const nx = Math.max(1, Math.round(wm / 0.2)), ny = Math.max(1, Math.round(hm / 0.2)), px = 16;
    const c = document.createElement('canvas'); c.width = nx * px; c.height = ny * px;
    const g = c.getContext('2d');
    g.fillStyle = '#8f948f'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const gr = g.createRadialGradient(i * px + px / 2, j * px + px / 2, 1, i * px + px / 2, j * px + px / 2, px * 0.7);
      gr.addColorStop(0, '#e8eee9'); gr.addColorStop(1, '#a9b6b1');
      g.fillStyle = gr; g.fillRect(i * px + 1.5, j * px + 1.5, px - 3, px - 3);
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.05 });
  };
  // 위가 반원인 창 (반지름 = 폭 / 2)
  const archPlane = (W, x0, x1, ya, yb, off, mat) => {
    const t = [(W.R[0] - W.L[0]) / W.len, (W.R[1] - W.L[1]) / W.len];
    const P = (s, y) => [W.L[0] + t[0] * s + W.n[0] * off, y, W.L[1] + t[1] * s + W.n[1] * off];
    const r = (x1 - x0) / 2, xm = (x0 + x1) / 2, yc = Math.max(ya, yb - r), V = [];
    const a = P(x0, ya), bq = P(x1, ya), c = P(x1, yc), d = P(x0, yc); V.push(...a, ...bq, ...c, ...a, ...c, ...d);
    const N = 12, m0 = P(xm, yc);
    for (let k = 0; k < N; k++) {
      const a0 = Math.PI * k / N, a1 = Math.PI * (k + 1) / N;
      V.push(...m0, ...P(xm + r * Math.cos(a0), yc + r * Math.sin(a0)), ...P(xm + r * Math.cos(a1), yc + r * Math.sin(a1)));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = !!opts.shadows; return m;
  };
  const win = (W, s0, s1, ya, yb, fc, mid, gm, grid, arch) => {
    const fm = frameOf(fc);
    if (arch) { group.add(archPlane(W, s0 - 0.08, s1 + 0.08, ya - 0.08, yb + 0.08, 0.02, fm)); group.add(archPlane(W, s0, s1, ya, yb, 0.035, gm || glassM)); return; }
    group.add(plane(W, null, s0 - 0.08, s1 + 0.08, ya - 0.08, yb + 0.08, 0.02, fm));
    group.add(plane(W, null, s0, s1, ya, yb, 0.035, gm || glassM));
    if (mid) group.add(plane(W, null, s0, s1, (ya + yb) / 2 - 0.06, (ya + yb) / 2 + 0.06, 0.045, fm));
    if (grid) { // 칸 틀은 한 덩어리로
      const R = [];
      for (let i = 1; i < grid[0]; i++) { const s = s0 + (s1 - s0) * i / grid[0]; R.push([s - 0.035, s + 0.035, ya, yb]); }
      for (let j = 1; j < grid[1]; j++) { const y = ya + (yb - ya) * j / grid[1]; R.push([s0, s1, y - 0.035, y + 0.035]); }
      if (R.length) {
        const t = [(W.R[0] - W.L[0]) / W.len, (W.R[1] - W.L[1]) / W.len], off = 0.045;
        const P = (s, y) => [W.L[0] + t[0] * s + W.n[0] * off, y, W.L[1] + t[1] * s + W.n[1] * off], V = [];
        for (const [x0, x1, y0, y1] of R) { const a = P(x0, y0), b2 = P(x1, y0), c = P(x1, y1), d = P(x0, y1); V.push(...a, ...b2, ...c, ...a, ...c, ...d); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.computeVertexNormals();
        group.add(new THREE.Mesh(g, fm));
      }
    }
  };
  for (const w of b.windows || []) {
    const W = wallOf(pts, w.face, w.near);
    if (!W) continue;
    if (w.panel) { group.add(plane(W, null, W.len * w.x0, W.len * w.x1, base + w.y0, base + w.y1, 0.012, new THREE.MeshStandardMaterial({ color: w.panel, roughness: 0.8 }))); continue; } // 창 틀(0.02)보다 뒤
    if (w.y0 !== undefined && !w.cols) {
      win(W, W.len * w.x0, W.len * w.x1, base + w.y0, base + w.y1, w.frame, w.mid, w.block ? blockM(W.len * (w.x1 - w.x0), w.y1 - w.y0) : null, w.grid, w.arch);
      continue;
    }
    if (w.y0 !== undefined) { // 여러 층에 걸친 유리 띠
      const cell = W.len * (w.to - w.from) / w.cols, ww = w.w ?? cell - 0.12;
      for (let k = 0; k < w.cols; k++) { const s = W.len * w.from + cell * (k + 0.5); win(W, s - ww / 2, s + ww / 2, base + w.y0, base + w.y1, w.frame, w.mid); }
      continue;
    }
    for (let k = 0; k < (w.cols || 1); k++) {
      const s = W.len * (w.from + (w.to - w.from) * (k + 0.5) / (w.cols || 1));
      for (const f of w.floors) {
        const ya = base + f * fh + (fh - w.h) * 0.55, yb = ya + w.h;
        win(W, s - w.w / 2, s + w.w / 2, ya, yb, w.frame);
      }
    }
  }
  for (const m of b.mural || []) {
    const W = wallOf(pts, m.face, m.near);
    if (!W) continue;
    const cv = m.kind === 'text' ? textCanvas(m.lines || [''], W.len * (m.to - m.from) / (m.y1 - m.y0), m.align, m.color) : hawkCanvas();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, roughness: 0.8, depthWrite: false,
      ...(m.glow ? { emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: m.glow } : {}) });
    if (m.glow) SHEEN.push([mat, m.glow]); // 낮에만 (밤에는 비칠 빛이 없다)
    const pm = plane(W, null, W.len * m.from, W.len * m.to, base + m.y0, base + m.y1, 0.04 + (m.out ?? 0), mat); // out: 벽 앞 내민 띠(frame3d) 위에 쓴 글자
    group.add(pm);
    if (m.kind === 'hawk') { pm.name = 'hawk-mural'; pm.userData.n = W.n; } // 이루매 벽화: 올려다보면 날아오른다 (campus_fun.js, 사용자 2026-12-09)
  }
  return group;
}

// ---------------------------------------------------------------- 담쟁이
// 잎은 회색 농담으로 그려 두고 계절마다 재질 색을 곱한다: 봄 연두, 여름 초록, 초가을 누렇게, 단풍 붉게, 늦가을 듬성듬성, 겨울과 초봄엔 줄기만
const IVY_MATS = [];
const IVY_LOOK = {
  early: null, blossom: ['#b4d47c', 0.8], spring: ['#8cb656', 0.42], summer: ['#6c9a43', 0.3],
  autumn: ['#a09643', 0.32], foliage: ['#c44b30', 0.34], late: ['#9a4a2d', 0.76], winter: null,
};
let ivySeason = 'summer';
export function setIvySeason(season) {
  ivySeason = season;
  for (const m of IVY_MATS) lookIvy(m);
}
function lookIvy(m) {
  const L = IVY_LOOK[ivySeason];
  m.visible = !!L;
  if (L) { m.color.set(L[0]); m.alphaTest = L[1]; m.needsUpdate = true; }
}

function ivyCanvases(wm, hm, seed, hole, flat) {
  const ppm = Math.min(36, 1400 / Math.max(wm, hm));
  const W = Math.max(8, Math.round(wm * ppm)), H = Math.max(8, Math.round(hm * ppm));
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const leaf = mk(), stem = mk();
  let t = (seed % 233280) + 1;
  const r = () => (t = (t * 9301 + 49297) % 233280) / 233280;
  const X = (x) => x * ppm, Y = (y) => H - y * ppm;
  // 붓질은 적기만 하고 (S 줄기, L 잎) 그리기는 담쟁이 일꾼이 한다 (ivyPaintJob). 적는 순서·값은 예전에 바로 그리던 것과 같다
  const S = [], L = [];
  const leaves = [];
  const grow = (x, y, top, dx, w, depth) => {
    while (y < top) {
      const nx = x + dx * 0.12 + (r() - 0.5) * 0.16, ny = y + 0.09 + r() * 0.07;
      if (nx < 0 || nx > wm) return;
      if (!hole(nx, ny)) S.push(Math.max(1, w * ppm), X(x), Y(y), X(nx), Y(ny));
      x = nx; y = ny;
      const dens = 1 - 0.55 * Math.pow(y / top, 2);
      for (let q = 0; q < 10; q++) if (r() < dens) leaves.push([x + (r() - 0.5) * 0.9, y + (r() - 0.35) * 0.6]);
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
  for (const [x, y] of leaves) {
    if (x < 0 || x > wm || y < 0 || y > hm || hole(x, y)) continue;
    const g = (165 + r() * 90) | 0, a = 0.4 + r() * 0.6, sz = (0.09 + r() * 0.09) * ppm, ang = r() * Math.PI;
    L.push(X(x), Y(y), sz, ang, g, a);
  }
  return { leaf, stem, job: { W, H, S: Float64Array.from(S), L: Float64Array.from(L) } };
}

// 담쟁이 그림 일꾼 (ivyworker.js): 이 모듈을 부를 때 미리 띄운다. 일꾼이나 OffscreenCanvas 를 못 쓰면 여기서 바로 그린다
const IVY = { W: null, jobs: new Map(), id: 0, all: [] };
if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && !globalThis.__noIvyWorker) {
  try {
    IVY.W = new Worker(new URL('./ivyworker.js', import.meta.url), { type: 'module' });
    IVY.W.onmessage = (e) => { const J = IVY.jobs.get(e.data.id); if (!J) return; IVY.jobs.delete(e.data.id); if (e.data.error) J.here(e.data.error); else J.put(e.data.leaf, e.data.stem); };
    IVY.W.onerror = (e) => { e.preventDefault?.(); IVY.W = null; for (const J of [...IVY.jobs.values()]) J.here('worker error'); IVY.jobs.clear(); };
  } catch (e) { IVY.W = null; }
}
function ivyPaintJob(leaf, stem, job, texs) {
  const paintHere = () => paintIvy(stem.getContext('2d'), leaf.getContext('2d'), job.S, job.L);
  if (!IVY.W) { paintHere(); return; }
  IVY.all.push(new Promise((resolve) => {
    const id = ++IVY.id;
    IVY.jobs.set(id, {
      put: (a, b) => { leaf.getContext('2d').drawImage(a, 0, 0); stem.getContext('2d').drawImage(b, 0, 0); a.close(); b.close(); for (const t of texs) t.needsUpdate = true; resolve(); },
      here: (why) => { console.warn('담쟁이 일꾼 실패, 화면 쪽에서 그린다:', why); paintHere(); for (const t of texs) t.needsUpdate = true; resolve(); },
    });
    IVY.W.postMessage({ id, ...job });
  }));
}
// 담쟁이 그림을 다 받으면 풀린다 (world.js 가 첫 화면 전에 기다린다)
export function ivyReady() { const L = IVY.all; IVY.all = []; return Promise.all(L); }

// 태양광 그늘 루버 (b.louvers { faces, from, d, pitch, frame }): 면 앞 쇠 틀에 층마다 기울여 단 태양광판 두 줄 (100주년기념관 나동 남쪽 면,
// 캠퍼스맵 37번 사진 3). 층마다 바닥 높이에 d m 내민 선반, 바깥 끝에 pitch m 마다 세로 기둥(1층 위 ~ 지붕 밑), 판은 아래 끝이 벽 쪽
// (0.35m), 위 끝이 바깥(d - 0.1m)으로 기운다. from: 판을 달기 시작하는 층 (1층 = 0). pts 는 반시계 윤곽, base 1층 바닥, fh 층 높이, n 층 수
let PV_TEX = null;
function pvTexture() {
  if (PV_TEX) return PV_TEX;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#9db1c0'); gr.addColorStop(1, '#5d7386'); // 사진: 하늘이 비친 밝은 청회색
  g.fillStyle = gr; g.fillRect(0, 0, 128, 64);
  g.fillStyle = 'rgba(160,180,195,.35)'; for (let x = 8; x < 128; x += 8) g.fillRect(x, 0, 1, 64); for (let y = 8; y < 64; y += 8) g.fillRect(0, y, 128, 1);
  g.fillStyle = '#9aa1a6'; g.fillRect(0, 0, 128, 3); g.fillRect(0, 61, 128, 3); g.fillRect(0, 0, 3, 64); g.fillRect(63, 0, 2, 64); g.fillRect(125, 0, 3, 64);
  PV_TEX = new THREE.CanvasTexture(c); PV_TEX.colorSpace = THREE.SRGBColorSpace; PV_TEX.wrapS = THREE.RepeatWrapping; PV_TEX.anisotropy = 4;
  return PV_TEX;
}
// 지붕선 위로 솟은 세로 루버 머리 (b.crown { h, pitch, w, d, from, color, faces }): 벽 앞 세로 루버가 난간 위로 h 만큼 이어진다 (시대융합관 사진).
// from: 지붕선(top) 아래 어디서부터 (난간 띠 앞을 덮게), d: 벽에서 나온 깊이
export function buildCrown(b, pts, top, opts = {}) {
  const C = b.crown, h = C.h ?? 1.5, pitch = C.pitch ?? 0.6, w = C.w ?? 0.12, d = C.d ?? 0.35, y0 = top - (C.from ?? 0.9), geos = [];
  for (let i = 0; i < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length], len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1) continue;
    const nx = (z1 - z0) / len, nz = -(x1 - x0) / len, tx = (x1 - x0) / len, tz = (z1 - z0) / len;
    if (!faceMatch(C.faces || 'all', nx, nz, [x0, z0, x1, z1])) continue;
    const cnt = Math.max(1, Math.round(len / pitch)), ang = -Math.atan2(tz, tx);
    for (let k = 0; k < cnt; k++) {
      const s = (k + 0.5) * len / cnt, g = new THREE.BoxGeometry(w, top + h - y0, d);
      g.rotateY(ang); g.translate(x0 + tx * s + nx * d / 2, (y0 + top + h) / 2, z0 + tz * s + nz * d / 2); geos.push(g);
    }
  }
  const group = new THREE.Group(); group.name = '루버 머리';
  if (geos.length) {
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color: C.color || '#f4f4f0', roughness: 0.6 }));
    m.castShadow = m.receiveShadow = !!opts.shadows; group.add(m);
  }
  return group;
}
export function buildLouvers(b, pts, base, fh, n, top, opts = {}) {
  const L = b.louvers, group = new THREE.Group(); group.name = '태양광 루버';
  const d = L.d ?? 1.1, pitch = L.pitch ?? 2.7, frames = [], pos = [], uv = [];
  for (let i = 0; i < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length], len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1) continue;
    const nx = (z1 - z0) / len, nz = -(x1 - x0) / len, tx = (x1 - x0) / len, tz = (z1 - z0) / len;
    if (!faceMatch(L.faces || 'all', nx, nz, [x0, z0, x1, z1])) continue;
    const P = (s, y, o) => [x0 + tx * s + nx * o, y, z0 + tz * s + nz * o], ang = -Math.atan2(tz, tx);
    const box = (s, y, o, w, h, dd) => { const g = new THREE.BoxGeometry(w, h, dd); g.rotateY(ang); g.translate(...P(s, y, o)); frames.push(g); };
    for (let j = L.from ?? 1; j < n; j++) {
      const yf = base + j * fh;
      if (yf + fh > top + 0.2) break;
      box(len / 2, yf, d / 2, len, 0.12, d);                       // 선반
      box(len / 2, yf + 0.06, d - 0.05, len, 0.1, 0.08);           // 선반 바깥 끝 테
      for (const [ya, yb] of [[yf + 0.3, yf + fh / 2 - 0.1], [yf + fh / 2 + 0.15, yf + fh - 0.3]]) {
        const a0 = P(0.15, ya, 0.35), a1 = P(len - 0.15, ya, 0.35), b1 = P(len - 0.15, yb, d - 0.1), b0 = P(0.15, yb, d - 0.1);
        for (const q of [a0, a1, b1, a0, b1, b0]) pos.push(...q);
        const u1 = (len - 0.3) / 1.35;
        uv.push(0, 0, u1, 0, u1, 1, 0, 0, u1, 1, 0, 1);
      }
    }
    const y0 = base + fh * Math.max(1, L.from ?? 1), y1 = top - 0.2;
    for (let s = 0.1; s <= len - 0.05; s += len / Math.max(1, Math.round(len / pitch))) box(Math.min(s, len - 0.06), (y0 + y1) / 2, d - 0.05, 0.1, y1 - y0, 0.1);
  }
  if (frames.length) {
    const m = new THREE.Mesh(mergeGeometries(frames), new THREE.MeshStandardMaterial({ color: L.frame || '#5b6166', roughness: 0.5, metalness: 0.5 }));
    m.castShadow = m.receiveShadow = !!opts.shadows; group.add(m);
  }
  if (pos.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: pvTexture(), roughness: 0.35, metalness: 0.15, side: THREE.DoubleSide }));
    m.castShadow = m.receiveShadow = !!opts.shadows; group.add(m);
  }
  return group;
}

// holeOf(W, s0, y0) → (s, y) => 창 자리인가 (s, y 는 덩굴 판 왼쪽 아래에서 m)
// 처마 (b.eave [{ from: [x, z], to: [x, z], d, h?, y?, color? }]): 윤곽을 따라 from 에서 to 까지(둘레가 짧은 쪽) 지붕 끝에서 d m 내민 얇은 판.
// from, to 는 윤곽 위 가장 가까운 점으로 (벽 가운데서 끊을 수 있다). y 를 주면 지붕 끝 대신 1층 바닥 위 y m 에 (벽 중간 차양, 창 밑 선반)
// tilt: 판 대신 벽에 붙은 밑 끝(h 아래)에서 바깥 위 끝(d 밖)으로 기운 띠 (학생회관 지붕 끝 금속 띠)
// 테라스 (y 와 함께): wall { h, t, color } 판 바깥 끝 위 돌 난간 벽 (t 두께, 세로 이음 줄 joint m 마다),
//   piers { at: [[x, z] ...], w, color } 판 바깥 끝 밑에서 땅까지 네모 기둥 (at 은 윤곽 위 가장 가까운 점, 부딪힌다)
// pts 는 반시계로 맞춘 윤곽(바깥 법선 = (dz, -dx)), top 은 난간 위 높이, base 는 1층 바닥 높이, groundAt(x, z) 는 땅 높이 (기둥 밑 끝)
export function buildEave(b, pts, top, opts = {}, base = 0, groundAt = null) {
  const group = new THREE.Group(), n = pts.length, colliders = [];
  const nrm = (i) => { const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % n], L = Math.hypot(x1 - x0, z1 - z0) || 1; return [(z1 - z0) / L, -(x1 - x0) / L]; };
  // 윤곽 위 가장 가까운 점: [변 번호, 그 변 위 비율 0~1]
  const onRing = (p) => {
    let bi = 0, bt = 0, bd = Infinity;
    for (let i = 0; i < n; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % n], ex = x1 - x0, ez = z1 - z0, L2 = ex * ex + ez * ez || 1e-9;
      const t = Math.max(0, Math.min(1, ((p[0] - x0) * ex + (p[1] - z0) * ez) / L2)), dd = Math.hypot(p[0] - x0 - ex * t, p[1] - z0 - ez * t);
      if (dd < bd - 1e-6) { bd = dd; bi = i; bt = t; }
    }
    return [bi, bt];
  };
  const at = (i, t) => { const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % n]; return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]; };
  // 앞으로(꼭짓점 번호가 느는 쪽) a 에서 b 까지: 점들과 점 사이 토막마다 바깥 법선
  const walk = ([i0, t0], [i1, t1]) => {
    const P = [at(i0, t0)], N = [];
    let i = i0;
    if (!(i1 === i0 && t1 >= t0)) {
      for (let k = 0; k <= n; k++) { N.push(nrm(i)); i = (i + 1) % n; P.push(pts[i]); if (i === i1) break; }
    }
    N.push(nrm(i1)); P.push(at(i1, t1));
    let len = 0; for (let k = 1; k < P.length; k++) len += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
    // 길이 0 인 토막(꼭짓점에서 끊긴 끝)은 뺀다
    const Q = [P[0]], M = [];
    for (let k = 1; k < P.length; k++) if (Math.hypot(P[k][0] - Q[Q.length - 1][0], P[k][1] - Q[Q.length - 1][1]) > 1e-3) { Q.push(P[k]); M.push(N[k - 1]); }
    return { P: Q, N: M, len };
  };
  for (const e of b.eave) {
    const a = onRing(e.from), c = onRing(e.to), f = walk(a, c), r = walk(c, a), { P: inner, N: segN } = f.len <= r.len ? f : r;
    if (inner.length < 2) continue;
    const d = e.d ?? 1.2, yt = e.y !== undefined ? base + e.y : top + 0.03, yb = yt - 0.03 - (e.h ?? 0.4);
    const off = (dd) => inner.map((p, k) => {
      const n0 = segN[Math.max(0, k - 1)], n1 = segN[Math.min(segN.length - 1, k)];
      const kk = Math.max(0.3, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
      return [p[0] + dd * (n0[0] + n1[0]) / kk, p[1] + dd * (n0[1] + n1[1]) / kk];
    });
    const outer = off(d);
    const P = [], tri = (...v) => { for (const q of v) P.push(q[0], q[1], q[2]); };
    const T = (p, y) => [p[0], y, p[1]];
    for (let k = 0; k + 1 < inner.length; k++) {
      const ia = inner[k], ib = inner[k + 1], oa = outer[k], ob = outer[k + 1];
      tri(T(ia, yt), T(ib, yt), T(ob, yt)); tri(T(ia, yt), T(ob, yt), T(oa, yt)); // 윗면
      if (e.tilt) { tri(T(oa, yt), T(ob, yt), T(ib, yb)); tri(T(oa, yt), T(ib, yb), T(ia, yb)); continue; } // 기운 띠: 벽 밑 끝에서 바깥 위 끝으로
      tri(T(ia, yb), T(ob, yb), T(ib, yb)); tri(T(ia, yb), T(oa, yb), T(ob, yb)); // 밑면
      tri(T(oa, yt), T(ob, yt), T(ob, yb)); tri(T(oa, yt), T(ob, yb), T(oa, yb)); // 바깥 끝
    }
    for (const k of [0, inner.length - 1]) { const ia = inner[k], oa = outer[k]; if (e.tilt) tri(T(ia, yt), T(oa, yt), T(ia, yb)); else { tri(T(ia, yt), T(oa, yt), T(oa, yb)); tri(T(ia, yt), T(oa, yb), T(ia, yb)); } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
    // 밑면은 그늘이라 낮에는 땅에서 되비친 빛만큼 조금 밝힌다 (밤에는 끔)
    const mat = new THREE.MeshStandardMaterial({ color: e.color || '#efede7', roughness: 0.7, side: THREE.DoubleSide, emissive: e.color || '#efede7', emissiveIntensity: 0.22 });
    SHEEN.push([mat, 0.22]);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = !!opts.shadows;
    group.add(m);
    if (e.wall) { // 돌 난간 벽: 바깥 면, 안쪽 면, 윗면, 양 끝
      const W = e.wall, wt = W.t ?? 0.25, wy = yt + (W.h ?? 1.0), Q = [], q3 = (...v) => { for (const p of v) Q.push(p[0], p[1], p[2]); };
      const wi = off(d - wt);
      for (let k = 0; k + 1 < inner.length; k++) {
        const oa = outer[k], ob = outer[k + 1], ia = wi[k], ib = wi[k + 1];
        q3(T(oa, yt), T(ob, yt), T(ob, wy)); q3(T(oa, yt), T(ob, wy), T(oa, wy));
        q3(T(ia, yt), T(ib, wy), T(ib, yt)); q3(T(ia, yt), T(ia, wy), T(ib, wy));
        q3(T(oa, wy), T(ob, wy), T(ib, wy)); q3(T(oa, wy), T(ib, wy), T(ia, wy));
      }
      for (const k of [0, inner.length - 1]) { const oa = outer[k], ia = wi[k]; q3(T(oa, yt), T(ia, yt), T(ia, wy)); q3(T(oa, yt), T(ia, wy), T(oa, wy)); }
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); wg.computeVertexNormals();
      const wm = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: W.color || '#ddd6c8', roughness: 0.85, side: THREE.DoubleSide }));
      wm.castShadow = wm.receiveShadow = !!opts.shadows; group.add(wm);
      if (W.joint) { // 돌판 이음 줄: 바깥 면에 짙은 가는 세로 줄
        const J = [];
        let acc = 0;
        for (let k = 0; k + 1 < inner.length; k++) {
          const oa = outer[k], ob = outer[k + 1], L = Math.hypot(ob[0] - oa[0], ob[1] - oa[1]), nx = segN[k][0], nz = segN[k][1];
          for (let s0 = W.joint - acc; s0 < L; s0 += W.joint) {
            const x = oa[0] + (ob[0] - oa[0]) * s0 / L + nx * 0.012, z = oa[1] + (ob[1] - oa[1]) * s0 / L + nz * 0.012, tx = (ob[0] - oa[0]) / L * 0.025, tz = (ob[1] - oa[1]) / L * 0.025;
            J.push(x - tx, yt + 0.05, z - tz, x + tx, yt + 0.05, z + tz, x + tx, wy - 0.05, z + tz, x - tx, yt + 0.05, z - tz, x + tx, wy - 0.05, z + tz, x - tx, wy - 0.05, z - tz);
          }
          acc = (acc + L) % W.joint;
        }
        if (J.length) { const jg = new THREE.BufferGeometry(); jg.setAttribute('position', new THREE.Float32BufferAttribute(J, 3)); jg.computeVertexNormals(); group.add(new THREE.Mesh(jg, new THREE.MeshStandardMaterial({ color: '#9d978b', roughness: 0.9, side: THREE.DoubleSide }))); }
      }
    }
    if (e.piers) { // 네모 기둥: 판 바깥 끝 안쪽에 붙여, 땅 밑 0.2m 에서 판 밑면까지
      const pw = e.piers.w ?? 0.9, pc = e.piers.color || '#8e4836', PG = [];
      for (const q of e.piers.at) {
        const [i, t] = onRing(q), p = at(i, t), [nx, nz] = nrm(i), [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % n], ang = Math.atan2(z1 - z0, x1 - x0);
        const cx = p[0] + nx * (d - pw / 2 - 0.08), cz = p[1] + nz * (d - pw / 2 - 0.08), ya = (groundAt ? groundAt(cx, cz) : base) - 0.2;
        const g2 = new THREE.BoxGeometry(pw, yb - ya, pw); g2.rotateY(-ang); g2.translate(cx, (ya + yb) / 2, cz); PG.push(g2);
        const c = Math.cos(ang), s2 = Math.sin(ang), hw = pw / 2, cs = [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]].map(([u, v]) => [cx + u * c - v * s2, cz + u * s2 + v * c]);
        colliders.push({ pts: cs, minx: Math.min(...cs.map((v) => v[0])), maxx: Math.max(...cs.map((v) => v[0])), minz: Math.min(...cs.map((v) => v[1])), maxz: Math.max(...cs.map((v) => v[1])), top: yb, name: b.name });
      }
      if (PG.length) { const pm = new THREE.Mesh(mergeGeometries(PG), new THREE.MeshStandardMaterial({ color: pc, roughness: 0.9 })); pm.castShadow = pm.receiveShadow = !!opts.shadows; group.add(pm); }
    }
  }
  group.userData.colliders = colliders;
  return group;
}

// 박공 테두리 (b.gableTrim { color, h, out, cap, eaveColor }): eaveColor 를 주면 수평 처마 띠만 그 색 (자작마루: 박공 비탈은 흰 판, 처마는 회색 물받이).
// 박공지붕 둘레(박공 끝 비탈과 처마)를 따라 굵은 띠 판.
// 위키미디어 박물관 사진: 짙은 지붕 끝을 흰 판(약 0.4m)이 감싸 박공 세모와 처마가 흰 선으로 또렷하다.
// ring 은 반시계 윤곽(용마루 점 포함, 바깥 법선 (dz, -dx)), H(x, z) 는 지붕 윗면 높이
export function buildGableTrim(b, ring, H, opts = {}) {
  const T = b.gableTrim, h = T.h ?? 0.4, out = T.out ?? 0.15, cap = T.cap ?? 0.08, n = ring.length, PR = [], PE = [];
  let P = PR;
  const tri = (...v) => { for (const q of v) P.push(q[0], q[1], q[2]); };
  for (let i = 0; i < n; i++) {
    const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % n], L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 0.05) continue;
    const tx = (x1 - x0) / L, tz = (z1 - z0) / L, nx = tz, nz = -tx;
    // 양 끝을 out 만큼 늘려 모서리에서 옆 띠와 겹치게 (틈 없이)
    const a = [x0 - tx * out, z0 - tz * out], c = [x1 + tx * out, z1 + tz * out];
    const ya = H(x0, z0) + cap, yc = H(x1, z1) + cap;
    P = T.eaveColor && Math.abs(ya - yc) < 0.05 ? PE : PR;
    const I = (p, y) => [p[0] - nx * 0.03, y, p[1] - nz * 0.03], O = (p, y) => [p[0] + nx * out, y, p[1] + nz * out];
    const ia = I(a, ya), ic = I(c, yc), oa = O(a, ya), oc = O(c, yc), ib = I(a, ya - cap - h), id = I(c, yc - cap - h), ob = O(a, ya - cap - h), od = O(c, yc - cap - h);
    tri(ia, oc, ic); tri(ia, oa, oc);   // 윗면
    tri(oa, od, oc); tri(oa, ob, od);   // 바깥 면
    tri(ib, id, od); tri(ib, od, ob);   // 밑면
    tri(ia, ob, oa); tri(ia, ib, ob); tri(ic, oc, od); tri(ic, od, id); // 양 끝
  }
  const group = new THREE.Group(); group.name = '박공 테두리';
  for (const [arr, color] of [[PR, T.color || '#ecebe6'], [PE, T.eaveColor]]) {
    if (!arr.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide }));
    m.castShadow = m.receiveShadow = !!opts.shadows; group.add(m);
  }
  return group;
}

// 옥상과 벽 소품 (b.roofProps [{ kind, ... }]): top 은 지붕 높이, y0 는 둘레 가장 낮은 땅
//   chimney { at: [x, z], r, h, cap, color, capColor }: 지붕 위 금속 굴뚝 (넓은 원뿔 갓)
//   rail { pts: [[x, z] ...], h, color }: 지붕 끝 쇠 난간 (기둥 1.5m 마다, 위 손잡이와 가운데 살)
//   box { pts, h, color, matte, solid }: 옥상 기계실 같은 상자 (볼록 아니어도 된다). matte: 금속 느낌 없이, solid: 부딪힌다 (옥상 벤치, 화단)
//       ground: true 면 땅 위 (꼭짓점 아래 가장 낮은 땅에서 h), louver: i 면 i 번째 변 바깥 면에 가로 살 (실외기 상자, louverColor)
//   pipe { at: [x, z], r, color, above }: 땅에서 지붕 끝까지 벽에 붙은 선홈통. above m 면 지붕 위로 그만큼 더 솟고 둥근 갓 (배기관)
//   mast { at: [x, z], h, r, color }: 지붕 위 가는 안테나 기둥, 2/3 높이에서 세 줄로 지붕에 붙든다
//   tree { at: [x, z], r, h, on }: 옥상 정원 작은 나무 (줄기 + 둥근 잎 덩이, r 은 잎 반지름, h 는 잎 가운데 높이). on m 위 (화단 위)
//   pavilion { at: [x, z], w, d, h, ang, color, roofColor }: 옥상 정자 (기둥 넷 + 네모뿔 지붕), ang 도만큼 돌림
// kind column: 뜬 조각 밑 둥근 기둥 (at, r, 위 끝 = 그 조각의 뜬 높이 ctx.liftY 또는 base + h), 충돌체 있음
// 펼친(index 없는) 상자를 크기마다 한 번만 만들어 두고 복제해 준다. 옥상 태양광 틀·난간이 같은 크기 상자를 수천 개 만들고
// put 에서 하나씩 펼쳤다. 펼친 뒤 돌리고 옮겨도 꼭짓점마다 같은 셈이라 값이 같다
const BOX_NI = new Map();
function boxNI(w, h, d) {
  const k = w + ',' + h + ',' + d; let g = BOX_NI.get(k);
  if (!g) { g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); BOX_NI.set(k, g); }
  return g.clone();
}
export function buildRoofProps(b, top, y0, opts = {}, ctx = {}) {
  const group = new THREE.Group(); group.name = '옥상 소품';
  const byColor = {}, colliders = [];
  const matte = new Set(); // 칠한 콘크리트 (기둥): 금속 느낌 없이
  const put = (c, g) => (byColor[c] ||= []).push(g.index ? g.toNonIndexed() : g);
  for (const p of b.roofProps) {
    if (p.kind === 'chimney') {
      const [x, z] = p.at, r = p.r ?? 0.4, h = p.h ?? 2.6, cr = p.cap ?? r * 2;
      const g = new THREE.CylinderGeometry(r, r, h, 16); g.translate(x, top + h / 2, z); put(p.color || '#b9bbbd', g);
      const c = new THREE.ConeGeometry(cr, cr * 0.5, 16); c.translate(x, top + h + 0.12 + cr * 0.25, z); put(p.capColor || '#55585c', c);
      const d = new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.24, 12); d.translate(x, top + h + 0.12, z); put(p.capColor || '#55585c', d); // 갓 밑 틈 기둥
    } else if (p.kind === 'rail') {
      const h = p.h ?? 1.1, c = p.color || '#8d9194';
      for (let i = 0; i + 1 < p.pts.length; i++) {
        const [xa, za] = p.pts[i], [xb, zb] = p.pts[i + 1], L = Math.hypot(xb - xa, zb - za), ang = Math.atan2(zb - za, xb - xa);
        for (const [yy, t] of [[h, 0.05], [h * 0.5, 0.03]]) { const g = boxNI(L + 0.05, t, t); g.rotateY(-ang); g.translate((xa + xb) / 2, top + yy, (za + zb) / 2); put(c, g); }
        const n = Math.max(1, Math.round(L / 1.5));
        for (let k = 0; k <= n; k++) { if (k === 0 && i > 0) continue; const g = boxNI(0.05, h, 0.05); g.translate(xa + (xb - xa) * k / n, top + h / 2, za + (zb - za) * k / n); put(c, g); }
      }
    } else if (p.kind === 'box') {
      // ground: 지붕 대신 땅 위 (꼭짓점 가운데 가장 낮은 땅에서 h, 0.3m 묻는다). louver: 앞면(louver 번째 변 바깥) 가로 살
      const gy = p.ground && ctx.groundAt ? Math.min(...p.pts.map(([x, z]) => ctx.groundAt(x, z))) : null;
      const h = p.h ?? 2.5, base = gy == null ? top : gy - 0.3, hh = gy == null ? h : h + 0.3;
      const sh = new THREE.Shape(p.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
      const g = new THREE.ExtrudeGeometry(sh, { depth: hh, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, base, 0); put(p.color || '#b7b4ad', g);
      if (p.matte) matte.add(p.color || '#b7b4ad');
      if (p.louver != null) {
        const a = p.pts[p.louver], q = p.pts[(p.louver + 1) % p.pts.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]);
        const cx = p.pts.reduce((s, v) => s + v[0], 0) / p.pts.length, cz = p.pts.reduce((s, v) => s + v[1], 0) / p.pts.length;
        let nx = -(q[1] - a[1]) / L, nz = (q[0] - a[0]) / L; if ((a[0] - cx) * nx + (a[1] - cz) * nz < 0) { nx = -nx; nz = -nz; }
        const ang = Math.atan2(q[1] - a[1], q[0] - a[0]), y1 = base + hh;
        for (let y = base + 0.45; y < y1 - 0.08; y += 0.11) {
          const s = boxNI(L - 0.12, 0.035, 0.05); s.rotateY(-ang); s.translate((a[0] + q[0]) / 2 + nx * 0.02, y, (a[1] + q[1]) / 2 + nz * 0.02); put(p.louverColor || '#2d3033', s);
        }
      }
      if (p.solid) { const xs = p.pts.map((q) => q[0]), zs = p.pts.map((q) => q[1]); colliders.push({ pts: p.pts, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs), top: base + hh, name: b.name }); }
    } else if (p.kind === 'solar') {
      // 기둥 위로 띄운 태양광 틀: 다각형 pts 를 덮는 얇은 판(짙은 파랑), 그 위 밝은 틀 격자(x 방향 gx m, z 방향 gz m 마다), 기둥은 grid m 마다
      const h = p.h ?? 2.4, t = 0.12, fc = p.frame || '#d4d6d7', sh = new THREE.Shape(p.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
      const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, top + h, 0); put(p.color || '#2b3a52', g);
      const xs = p.pts.map((q) => q[0]), zs = p.pts.map((q) => q[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), inside = (x, z) => pip(x, z, p.pts);
      const gx = p.gx ?? 2.5, gz = p.gz ?? 2.0, gp = p.grid ?? 4.5;
      for (let x = x0; x <= x1 + 1e-6; x += gx) for (let z = z0; z < z1; z += 0.5) { // z 방향 틀 (안쪽 토막만)
        const za = z, zb = Math.min(z1, z + 0.5), xc = Math.min(x, x1 - 0.04);
        if (!inside(xc + (x === x0 ? 0.05 : 0), (za + zb) / 2)) continue;
        const b = boxNI(0.08, 0.06, zb - za); b.translate(xc + (x === x0 ? 0.04 : 0), top + h + t + 0.03, (za + zb) / 2); put(fc, b);
      }
      for (let z = z0; z <= z1 + 1e-6; z += gz) for (let x = x0; x < x1; x += 0.5) {
        const xa = x, xb = Math.min(x1, x + 0.5), zc = Math.min(Math.max(z, z0 + 0.04), z1 - 0.04);
        if (!inside((xa + xb) / 2, zc)) continue;
        const b = boxNI(xb - xa, 0.06, 0.08); b.translate((xa + xb) / 2, top + h + t + 0.03, zc); put(fc, b);
      }
      for (let x = x0 + 0.3; x <= x1 - 0.2; x += gp) for (let z = z0 + 0.3; z <= z1 - 0.2; z += gp) {
        if (!inside(x, z)) continue;
        const c = boxNI(0.14, h, 0.14); c.translate(x, top + h / 2, z); put(fc, c);
      }
    } else if (p.kind === 'column') {
      const [x, z] = p.at, r = p.r ?? 0.35, ya = y0 - 0.2, yb = ctx.liftY ?? (b.base ?? y0) + (p.h ?? 3.6);
      const g = new THREE.CylinderGeometry(r, r, yb - ya, 20); g.translate(x, (ya + yb) / 2, z); put(p.color || '#e9e8e3', g); matte.add(p.color || '#e9e8e3');
      colliders.push({ pts: [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]], minx: x - r, maxx: x + r, minz: z - r, maxz: z + r, top: yb, name: b.name });
    } else if (p.kind === 'pipe') {
      const [x, z] = p.at, r = p.r ?? 0.07, ya = y0 - 0.2, yb = top + (p.above ?? -0.15);
      const g = new THREE.CylinderGeometry(r, r, yb - ya, p.above ? 14 : 8); g.translate(x, (ya + yb) / 2, z); put(p.color || '#cbbfa6', g);
      if (p.above) { const c = new THREE.SphereGeometry(r * 1.35, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2); c.translate(x, yb, z); put(p.color || '#cbbfa6', c); matte.add(p.color || '#cbbfa6'); } // 칠한 관
    } else if (p.kind === 'tree') {
      const [x, z] = p.at, r = p.r ?? 1.2, h = p.h ?? r * 1.8, y = top + (p.on ?? 0);
      const t = new THREE.CylinderGeometry(0.07, 0.11, h, 6); t.translate(x, y + h / 2, z); put(p.trunk || '#5b4636', t); matte.add(p.trunk || '#5b4636');
      const c = new THREE.IcosahedronGeometry(r, 1); c.scale(1, p.flat ?? 0.85, 1); c.translate(x, y + h, z); put(p.color || '#4f6a37', c); // flat: 납작한 덤불 matte.add(p.color || '#4f6a37');
    } else if (p.kind === 'pavilion') {
      const [x, z] = p.at, w = p.w ?? 3.6, d = p.d ?? w, h = p.h ?? 2.5, a = -((p.ang ?? 0) * Math.PI) / 180, pc = p.color || '#6b5a48', rcol = p.roofColor || '#8e9599';
      const place = (g) => { g.rotateY(a); g.translate(x, top, z); return g; };
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const g = new THREE.BoxGeometry(0.16, h, 0.16); g.translate(sx * (w / 2 - 0.2), h / 2, sz * (d / 2 - 0.2)); put(pc, place(g)); }
      const rf = new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.35, 1.1, 4, 1); rf.rotateY(Math.PI / 4); rf.scale(1, 1, d / w); rf.translate(0, h + 0.55, 0); put(rcol, place(rf));
      const bench = new THREE.BoxGeometry(w - 0.6, 0.42, 0.4); bench.translate(0, 0.21, -(d / 2 - 0.45)); put(pc, place(bench)); matte.add(pc);
    } else if (p.kind === 'flag') { // 깃대와 바람 없이 늘어진 깃발. cloth: 깃발 빛 (둘이면 반씩)
      const [x, z] = p.at, h = p.h ?? 4, c = p.color || '#d6d8d9', L = p.len ?? 1.7, cl = p.cloth || ['#ecebe6'];
      const g = new THREE.CylinderGeometry(0.03, 0.05, h, 8); g.translate(x, top + h / 2, z); put(c, g);
      const k = new THREE.SphereGeometry(0.07, 8, 6); k.translate(x, top + h + 0.05, z); put(c, k);
      cl.forEach((col, i) => { const w = 0.26 / cl.length, f = new THREE.BoxGeometry(w, L, 0.04); f.translate(x + 0.06 + w * (i + 0.5), top + h - 0.1 - L / 2, z); put(col, f); matte.add(col); });
    } else if (p.kind === 'mast') {
      const [x, z] = p.at, h = p.h ?? 5, r = p.r ?? 0.07, c = p.color || '#b8bcbf';
      const g = new THREE.CylinderGeometry(r * 0.6, r, h, 8); g.translate(x, top + h / 2, z); put(c, g);
      const yk = top + h * 0.68, R = p.stay ?? 1.8;
      for (let k = 0; k < 3; k++) { // 지붕에 붙든 줄: 가는 원기둥을 기둥 위에서 지붕 점으로
        const a = k * 2.094 + 0.5, ax = x + Math.cos(a) * R, az = z + Math.sin(a) * R;
        const A = new THREE.Vector3(x, yk, z), B = new THREE.Vector3(ax, top + 0.05, az), L = A.distanceTo(B);
        const w = new THREE.CylinderGeometry(0.008, 0.008, L, 4);
        w.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
        w.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); put(c, w);
      }
    }
  }
  for (const [c, list] of Object.entries(byColor)) {
    const m = new THREE.Mesh(mergeGeometries(list), new THREE.MeshStandardMaterial({ color: c, roughness: matte.has(c) ? 0.8 : 0.55, metalness: matte.has(c) ? 0 : 0.35 }));
    m.castShadow = m.receiveShadow = !!opts.shadows;
    group.add(m);
  }
  group.userData.colliders = colliders;
  return group;
}

// 벽 앞 내민 기둥과 띠 상자들 [{ c: [x, z], w(벽 따라), d(바깥으로), y0, y1, tx, tz(벽 방향) }] → 한 메시
export function buildFrame3d(list, color, opts = {}) {
  const geos = list.map(({ c, w, d, y0, y1, tx, tz }) => {
    const g = new THREE.BoxGeometry(w, y1 - y0, d);
    g.rotateY(-Math.atan2(tz, tx)); g.translate(c[0], (y0 + y1) / 2, c[1]);
    return g;
  });
  const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  m.castShadow = m.receiveShadow = !!opts.shadows; m.name = '벽 격자';
  return m;
}

// 같은 벽(W)에 그린 낱개 창(b.windows 의 x0/x1/y0/y1 과 cols 줄, 판 panel 은 빼고) 둘레 0.1m 까지: 담쟁이 잎·줄기를 두지 않는 자리
function artHoles(b, pts, W, base, s0, y0) {
  const R = [];
  for (const w of b.windows || []) {
    if (w.panel || w.y0 === undefined) continue;
    const A = wallOf(pts, w.face, w.near);
    if (!A || A.i !== W.i) continue;
    if (!w.cols) { R.push([W.len * w.x0 - 0.1, W.len * w.x1 + 0.1, base + w.y0 - 0.1, base + w.y1 + 0.1]); continue; }
    const cell = W.len * (w.to - w.from) / w.cols, ww = w.w ?? cell - 0.12; // 칸마다 낱개 창 (buildWallArt 의 cols 와 같게)
    for (let k = 0; k < w.cols; k++) { const s = W.len * w.from + cell * (k + 0.5); R.push([s - ww / 2 - 0.1, s + ww / 2 + 0.1, base + w.y0 - 0.1, base + w.y1 + 0.1]); }
  }
  return (s, y) => R.some(([a, c, d, e]) => s0 + s > a && s0 + s < c && y0 + y > d && y0 + y < e);
}

export function buildIvy(b, pts, base, opts, holeOf, top) {
  const group = new THREE.Group();
  (b.ivy || []).forEach((v, k) => {
    const W = wallOf(pts, v.face, v.near);
    if (!W) return;
    const t = [(W.R[0] - W.L[0]) / W.len, (W.R[1] - W.L[1]) / W.len];
    const s0 = W.len * v.from, s1 = W.len * v.to;
    const y0 = base + (v.y0 ?? Math.min(b.y0, base) - base - 0.3), y1 = v.y1 === 'top' ? top - 0.15 : base + v.y1; // 'top': 처마(벽 위 끝)까지
    // holes: false = 창이 없는 면(외관 그림과 달리 사진에서 민벽). 'art' = 외관 그림 창 대신 이 면에 따로 그린 창(b.windows) 자리만 비운다 (민벽 + 사진 창)
    const hole = v.holes === 'art' ? artHoles(b, pts, W, base, s0, y0) : holeOf && v.holes !== false ? holeOf(W, s0, y0) : () => false;
    const { leaf, stem, job } = ivyCanvases(s1 - s0, y1 - y0, (Math.abs(b.id) * 31 + k * 977) >>> 0, hole, v.top === 'flat');
    const texs = [];
    for (const [cv, off, isLeaf] of [[stem, 0.05 + (v.out ?? 0), false], [leaf, 0.08 + (v.out ?? 0), true]]) { // out: 앞으로 내민 기둥(frame3d) 앞에
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; texs.push(tex);
      const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: false, alphaTest: 0.5, roughness: 0.92, side: THREE.DoubleSide });
      if (isLeaf) { IVY_MATS.push(mat); lookIvy(mat); }
      const P = (s, y) => [W.L[0] + t[0] * s + W.n[0] * off, y, W.L[1] + t[1] * s + W.n[1] * off];
      const g = new THREE.BufferGeometry();
      const a = P(s0, y0), bq = P(s1, y0), c = P(s1, y1), d = P(s0, y1);
      g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...bq, ...c, ...a, ...c, ...d], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = !!opts.shadows; m.userData.ivy = true;
      group.add(m);
    }
    ivyPaintJob(leaf, stem, job, texs);
  });
  return group;
}
