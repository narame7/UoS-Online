// 철도: 청량리역, 회기역 둘레의 선로(OSM railway=rail/subway, 터널 구간 뺌), 승강장, 전차선.
// 근거: OSM 선로와 승강장 (본선, 측선, 차량기지 선로, 승강장 번호와 지붕 여부), Esri 항공사진 (선로는 땅 높이에 깔린 자갈 바닥,
// 회기역 승강장은 파란 지붕, 청량리역 승강장은 역 건물 밑).
// 지형 자료(5m 격자)에는 역 건물과 고가도로 높이가 섞여 선로가 4~15m 를 오르내린다. 선로 둘레 땅을 선로를 따라 여러 번
// 고르게 펴서 완만한 바닥을 만든다. 길과 엇갈리는 곳은 선로를 비워 길이 위로 지나가게 한다 (지형에 고가 틈이 없어서).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { roadW } from './landscape.js';
import { meshHeight } from './paths.js';
import { polyBox } from './pip.js';

const GAUGE = 1.435, RIBBON = 2.7, STEP = 4;

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
// 걸어서 선로 밑을 지나는 보행로 (OSM footway: 회기역 서쪽 토끼굴 → 파전골목 등)가 승강장을 가로지르면 그 자리 승강장을 3m 비운다.
// 지형에 굴을 팔 수 없어서 길이 선로 위로 지난다 (사용자 2026-12-07 "파전골목 가는 토끼굴… 길찾기는 되는데 걍 벽으로 막혀 있네")
const keepSide = (P, nx, nz, c) => { // n·p <= c 쪽만 (다각형 한 직선 자르기)
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length], fa = nx * A[0] + nz * A[1] - c, fb = nx * B[0] + nz * B[1] - c;
    if (fa <= 0) out.push(A);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) { const t = fa / (fa - fb); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); }
  }
  return out;
};
const segHits = (ax, az, bx, bz, P) => pointInPoly(ax, az, P) || pointInPoly(bx, bz, P) || P.some((C, i) => {
  const D = P[(i + 1) % P.length], cr = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  return cr(ax, az, bx, bz, ...C) * cr(ax, az, bx, bz, ...D) < 0 && cr(...C, ...D, ax, az) * cr(...C, ...D, bx, bz) < 0;
});
// 조각 상자와 보행로 토막 상자가 1cm 넘게 떨어져 있으면 segHits 를 묻지 않는다 (끝점이 안에 있거나 변과 엇갈리려면 상자가 겹쳐야 한다. 같은 답).
// 모든 보행로 토막(수천 개)마다 조각마다 다각형을 다 돌았다
function cutByFootways(pts, roads, half = 1.5) {
  let pieces = [pts];
  const BX = new Map(), box = (P) => { let b = BX.get(P); if (!b) { b = polyBox(P); BX.set(P, b); } return b; }, M = 0.01;
  for (const r of roads) {
    if (r.t !== 'footway') continue;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.1) continue;
      const x0 = Math.min(ax, bx) - M, x1 = Math.max(ax, bx) + M, z0 = Math.min(az, bz) - M, z1 = Math.max(az, bz) + M;
      if (pieces.every((P) => { const b = box(P); return b[0] > x1 || b[1] < x0 || b[2] > z1 || b[3] < z0; })) continue;
      const nx = -(bz - az) / L, nz = (bx - ax) / L, c = nx * ax + nz * az;
      pieces = pieces.flatMap((P) => { const b = box(P); if (b[0] > x1 || b[1] < x0 || b[2] > z1 || b[3] < z0) return [P]; return segHits(ax, az, bx, bz, P) ? [keepSide(P, nx, nz, c - half), keepSide(P, -nx, -nz, -(c + half))].filter((q) => q.length >= 3) : [P]; });
    }
  }
  return pieces;
}
function resample(pts, step) {
  const out = [{ x: pts[0][0], z: pts[0][1], s: 0 }];
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1], [x1, z1] = pts[i], L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 1e-6) continue;
    const n = Math.max(1, Math.round(L / step));
    for (let k = 1; k <= n; k++) out.push({ x: x0 + (x1 - x0) * k / n, z: z0 + (z1 - z0) * k / n, s: s + L * k / n });
    s += L;
  }
  return out;
}
// 선분 칸 (근처 선분 찾기)
class SegGrid {
  constructor(cell = 20) { this.c = cell; this.m = new Map(); }
  add(seg) {
    const c = this.c, x0 = Math.floor(Math.min(seg.ax, seg.bx) / c), x1 = Math.floor(Math.max(seg.ax, seg.bx) / c);
    const z0 = Math.floor(Math.min(seg.az, seg.bz) / c), z1 = Math.floor(Math.max(seg.az, seg.bz) / c);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i * 100003 + j; if (!this.m.has(k)) this.m.set(k, []); this.m.get(k).push(seg); }
  }
  // 근처 칸 선분마다 f(s), 참이 나오면 그만두고 참. 칸 둘에 걸친 선분은 두 번 볼 수 있어 "있나"·"가장 가까운 거리" 묻기에만 쓴다
  // (예전 near 는 부를 때마다 Set 을 만들어 겹친 선분을 걸렀다. 답은 같다)
  some(x, z, r, f) {
    const c = this.c;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
      const a = this.m.get(i * 100003 + j); if (a) for (let k = 0; k < a.length; k++) if (f(a[k])) return true;
    }
    return false;
  }
}
const segDist = (s, x, z) => {
  const ex = s.bx - s.ax, ez = s.bz - s.az, LL = ex * ex + ez * ez || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - s.ax) * ex + (z - s.az) * ez) / LL));
  return Math.hypot(x - s.ax - ex * t, z - s.az - ez * t);
};

// 선로 자리 정하기 + 둘레 땅 고르기. 지형 메시를 만들기 전에 부른다.
export function planRails(data, terrain) {
  const lines = (data.rails || []).filter((r) => r.pts.length >= 2);
  if (!lines.length) return null;
  // 길 선분 (선로와 엇갈리는 길 찾기)
  const roads = new SegGrid(20);
  for (const r of data.roads) {
    if (r.area || r.pts.length < 2) continue;
    const w = (roadW(r) || 3) / 2;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = Math.hypot(bx - ax, bz - az);
      if (L > 1e-6) roads.add({ ax, az, bx, bz, dx: (bx - ax) / L, dz: (bz - az) / L, w });
    }
  }
  const blds = data.buildings.map((b) => {
    let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
    for (const [x, z] of b.pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
    return { pts: b.pts, minx, maxx, minz, maxz, station: b.kind === 'train_station' };
  });
  // station: 선상역사(청량리역, 회기역)는 선로 위에 걸친 건물이라 그 밑 선로 띠도 고르게 편다.
  // 점이 다각형 안이어야 참이라 그 점이 든 칸(16m)의 건물만 보면 된다 (안에 든 점은 늘 그 건물 bbox 안, bbox 가 걸친 칸마다 넣어 둔다).
  // 예전엔 부를 때마다 건물 5천 채를 다 훑어, 선로 둘레 격자점마다 불러 불러오기 0.3초 남짓 들었다
  const BC = 16, bkt = new Map(), cell = (i, j) => i * 65536 + j;
  for (const b of blds) for (let i = Math.floor(b.minx / BC); i <= Math.floor(b.maxx / BC); i++) for (let j = Math.floor(b.minz / BC); j <= Math.floor(b.maxz / BC); j++) {
    const k = cell(i, j); let L = bkt.get(k); if (!L) bkt.set(k, (L = [])); L.push(b);
  }
  const inBuilding = (x, z, pad = 0, station = true) => {
    const L = bkt.get(cell(Math.floor(x / BC), Math.floor(z / BC)));
    return !!L && L.some((b) => (station || !b.station) && x > b.minx - pad && x < b.maxx + pad && z > b.minz - pad && z < b.maxz + pad && pointInPoly(x, z, b.pts));
  };
  // 점마다 엇갈리는 길이 덮는가 (길 폭 절반 + 1m 안, 길과 선로가 25도 넘게 엇갈림)
  const crossed = (x, z, tx, tz, pad = 1) => {
    return roads.some(x, z, 10, (s) => !(Math.abs(s.dx * tx + s.dz * tz) > 0.9) && segDist(s, x, z) < s.w + pad);
  };
  const tracks = lines.map((r) => {
    const P = resample(r.pts, STEP);
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      P[i].tx = (b.x - a.x) / L; P[i].tz = (b.z - a.z) / L;
      P[i].gap = crossed(P[i].x, P[i].z, P[i].tx, P[i].tz);
      P[i].inb = inBuilding(P[i].x, P[i].z); // 건물 밑 (두 끝이 다 건물 안인 토막만 뺀다)
      P[i].out = !terrain.inBounds(P[i].x, P[i].z, 3); // 지형 끝 밖
    }
    return { ...r, P, main: !r.sv };
  });
  // 선로 둘레 격자점: 선로에서 4m 안 (건물 밑과 길이 엇갈리는 곳은 빼서 길 높이를 그대로 둔다)
  const { nx, nz, step, x0, z0 } = terrain;
  const segs = new SegGrid(20);
  for (const t of tracks) for (let i = 1; i < t.P.length; i++) segs.add({ ax: t.P[i - 1].x, az: t.P[i - 1].z, bx: t.P[i].x, bz: t.P[i].z });
  const dist = new Float32Array(nx * nz).fill(Infinity);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    let d = Infinity;
    segs.some(x, z, 12, (s) => { d = Math.min(d, segDist(s, x, z)); return false; });
    dist[j * nx + i] = d;
  }
  const mask = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = x0 + i * step, z = z0 + j * step;
    if (dist[k] > 4) continue;
    if (inBuilding(x, z, 1.5, false)) continue;
    if (!roads.some(x, z, 10, (s) => segDist(s, x, z) < s.w + 2.5)) mask[k] = 1;
  }
  // 선로 띠 안에서만 이웃끼리 평균 (띠 밖 땅에 끌리지 않게): 약 40m 길이로 고르게 펴진다
  const h = terrain.h, tmp = new Float32Array(h.length);
  for (let it = 0; it < 80; it++) {
    tmp.set(h);
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i;
      if (!mask[k]) continue;
      let s = tmp[k], c = 1;
      for (const o of [-1, 1, -nx, nx, -nx - 1, -nx + 1, nx - 1, nx + 1]) if (mask[k + o]) { s += tmp[k + o]; c++; }
      h[k] = s / c;
    }
  }
  // 띠 바깥 4~10m: 원래 땅과 부드럽게 잇는다 (가장 가까운 띠 점 높이 쪽으로)
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i, d = dist[k];
    if (mask[k] || d > 10 || d <= 4) continue;
    const x = x0 + i * step, z = z0 + j * step;
    if (inBuilding(x, z, 1.5, false)) continue;
    let s = 0, c = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const q = k + dj * nx + di; if (q >= 0 && q < h.length && mask[q]) { s += h[q]; c++; } }
    if (!c) continue;
    const t = (d - 4) / 6, w = 1 - t * t * (3 - 2 * t);
    h[k] = h[k] * (1 - w) + (s / c) * w;
  }
  return { tracks };
}

// 자갈 위 콘크리트 침목 (한 장 = 1.2m, 침목 두 개)
function sleeperTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#6d675e'; g.fillRect(0, 0, 64, 128);
  let s = 7;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 900; i++) { const l = 70 + r() * 70; g.fillStyle = `rgb(${l + 8},${l + 3},${l - 4})`; g.fillRect(r() * 64, r() * 128, 2, 2); }
  for (const y of [16, 80]) {
    g.fillStyle = '#9d9991'; g.fillRect(3, y, 58, 14);
    g.fillStyle = '#b3afa6'; g.fillRect(3, y, 58, 4);
    g.fillStyle = '#4a4540'; g.fillRect(3, y + 14, 58, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// 긴 띠/면을 모으는 도구
const QUAD_UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
class Buf {
  // 값을 처음부터 Float32 배열(색인은 Uint32)에 적는다: 예전엔 JS 배열에 쌓고 geo() 에서 Float32 로 바꿨다 (반올림은 같은 한 번이라 값이 같다)
  constructor() { this.P = new Float32Array(3 << 12); this.N = new Float32Array(3 << 12); this.T = new Float32Array(2 << 12); this.C = new Float32Array(3 << 12); this.I = new Uint32Array(3 << 11); this.np = 0; this.nt = 0; this.nc = 0; this.ni = 0; }
  // 꼭짓점 a, b, c, d ([x, y, z]), uv 넷 ([u, v]), col [r, g, b]. 펼쳐 넣기(...)와 임시 배열 없이 같은 차례로 바로 넣는다
  quad(a, b, c, d, uv = QUAD_UV, col = null) {
    const k = this.np / 3;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1;
    nx /= L; ny /= L; nz /= L;
    this.P = grow(this.P, this.np, 12); this.N = grow(this.N, this.np, 12); this.T = grow(this.T, this.nt, 8); this.I = grow(this.I, this.ni, 6);
    const P = this.P, N = this.N, T = this.T, I = this.I, o = this.np, t = this.nt, j = this.ni;
    P[o] = a[0]; P[o + 1] = a[1]; P[o + 2] = a[2]; P[o + 3] = b[0]; P[o + 4] = b[1]; P[o + 5] = b[2];
    P[o + 6] = c[0]; P[o + 7] = c[1]; P[o + 8] = c[2]; P[o + 9] = d[0]; P[o + 10] = d[1]; P[o + 11] = d[2];
    for (let q = o; q < o + 12; q += 3) { N[q] = nx; N[q + 1] = ny; N[q + 2] = nz; }
    T[t] = uv[0][0]; T[t + 1] = uv[0][1]; T[t + 2] = uv[1][0]; T[t + 3] = uv[1][1]; T[t + 4] = uv[2][0]; T[t + 5] = uv[2][1]; T[t + 6] = uv[3][0]; T[t + 7] = uv[3][1];
    if (col) { this.C = grow(this.C, this.nc, 12); const C = this.C; for (let q = this.nc; q < this.nc + 12; q += 3) { C[q] = col[0]; C[q + 1] = col[1]; C[q + 2] = col[2]; } this.nc += 12; }
    I[j] = k; I[j + 1] = k + 1; I[j + 2] = k + 2; I[j + 3] = k; I[j + 4] = k + 2; I[j + 5] = k + 3;
    this.np += 12; this.nt += 8; this.ni += 6;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P.subarray(0, this.np), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N.subarray(0, this.np), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.T.subarray(0, this.nt), 2));
    if (this.nc) g.setAttribute('color', new THREE.Float32BufferAttribute(this.C.subarray(0, this.nc), 3));
    // setIndex(JS 배열) 과 같은 고르기: 65535 이상인 색인이 있으면 Uint32, 아니면 Uint16
    const I = this.I.subarray(0, this.ni); let big = false;
    for (let i = I.length - 1; i >= 0; --i) if (I[i] >= 65535) { big = true; break; }
    g.setIndex(new (big ? THREE.Uint32BufferAttribute : THREE.Uint16BufferAttribute)(I, 1));
    return g;
  }
}
const grow = (A, used, k) => { if (used + k <= A.length) return A; const B = new A.constructor(Math.max(A.length * 2, used + k)); B.set(A.subarray(0, used)); return B; };

// 다각형을 d 만큼 안쪽(음수) / 바깥(양수)으로
function offsetPoly(pts, d) {
  let a = 0; for (let i = 0; i < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length]; a += x0 * z1 - x1 * z0; }
  const sgn = a > 0 ? 1 : -1, n = pts.length;
  return pts.map((p1, i) => {
    const p0 = pts[(i - 1 + n) % n], p2 = pts[(i + 1) % n], ns = [];
    for (const [A, B] of [[p0, p1], [p1, p2]]) { const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1; ns.push([dz / L * sgn, -dx / L * sgn]); }
    const k = Math.max(0.3, 1 + ns[0][0] * ns[1][0] + ns[0][1] * ns[1][1]);
    return [p1[0] + d * (ns[0][0] + ns[1][0]) / k, p1[1] + d * (ns[0][1] + ns[1][1]) / k];
  });
}
function flatPoly(pts, y) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))));
  g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  return g;
}

export function buildRails(plan, data, terrain, opts) {
  const group = new THREE.Group(), colliders = [];
  if (!plan) return { group, colliders };
  const H = (x, z) => terrain.heightAt(x, z), HM = meshHeight(terrain);
  // 자갈판 높이: 판 폭 안 그려진 지형 가운데 가장 높은 곳 (옆으로 기운 땅이 판 위로 비치지 않게)
  const bedY = (p) => Math.max(H(p.x, p.z), ...[-0.5, -0.25, 0.25, 0.5].map((k) => HM(p.x - p.tz * RIBBON * k, p.z + p.tx * RIBBON * k)));
  const bed = new Buf(), steel = new Buf();
  const TOP = [0.66, 0.64, 0.61], SIDE = [0.2, 0.15, 0.12];
  plan.tracks.forEach((t, li) => {
    const P = t.P, lift = 0.1 + (li % 4) * 0.012; // 겹치는 갈림목에서 띠가 깜빡이지 않게 조금씩 다른 높이
    // 점 사이(4m)에서 볼록한 땅이 판 위로 솟지 않게 양 끝을 올린다
    const Yb = P.map(bedY);
    for (let i = 1; i < P.length; i++) for (const f of [0.25, 0.5, 0.75]) {
      const a = P[i - 1], b = P[i], dev = bedY({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, tx: a.tx, tz: a.tz }) - (Yb[i - 1] * (1 - f) + Yb[i] * f);
      if (dev > 0) { Yb[i - 1] += dev; Yb[i] += dev; }
    }
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i];
      if (a.gap || b.gap || a.out || b.out || (a.inb && b.inb)) continue;
      const ya = Yb[i - 1], yb = Yb[i];
      const na = [-a.tz, a.tx], nb = [-b.tz, b.tx];
      const at = (p, n, y, off, dy) => [p.x + n[0] * off, y + dy, p.z + n[1] * off];
      const va = a.s / 1.2, vb = b.s / 1.2;
      bed.quad(at(a, na, ya, -RIBBON / 2, lift), at(a, na, ya, RIBBON / 2, lift), at(b, nb, yb, RIBBON / 2, lift), at(b, nb, yb, -RIBBON / 2, lift), [[0, va], [1, va], [1, vb], [0, vb]]);
      // 레일 두 줄: 윗면 + 양 옆면
      for (const side of [-1, 1]) {
        const o = side * GAUGE / 2, w = 0.035, y0 = lift + 0.02, y1 = lift + 0.18;
        steel.quad(at(a, na, ya, o - w, y1), at(a, na, ya, o + w, y1), at(b, nb, yb, o + w, y1), at(b, nb, yb, o - w, y1), undefined, TOP);
        steel.quad(at(a, na, ya, o - w, y0), at(a, na, ya, o - w, y1), at(b, nb, yb, o - w, y1), at(b, nb, yb, o - w, y0), undefined, SIDE);
        steel.quad(at(b, nb, yb, o + w, y0), at(b, nb, yb, o + w, y1), at(a, na, ya, o + w, y1), at(a, na, ya, o + w, y0), undefined, SIDE);
      }
    }
  });
  const bedMat = new THREE.MeshStandardMaterial({ map: sleeperTexture(), roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const bedMesh = new THREE.Mesh(bed.geo(), bedMat);
  bedMesh.receiveShadow = opts.shadows;
  group.add(bedMesh);
  const steelMesh = new THREE.Mesh(steel.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 }));
  group.add(steelMesh);

  // 승강장: 레일 윗면보다 높은 콘크리트 단, 가장자리 노란 점자 띠, 지붕(shelter)
  const plat = [], platSide = [], roofs = [], posts = [], yellow = [];
  const stations = data.buildings.filter((b) => b.kind === 'train_station'); // 선상역사 (승강장 지붕을 그 밑에선 뺀다)
  for (const a0 of data.areas) {
    if (a0.t !== 'railway=platform') continue;
    for (const cut of cutByFootways(a0.pts, data.roads)) { // 보행로가 가로지르면 조각마다 (cutByFootways)
    const a = { ...a0, pts: cut };
    const pts = a.pts, ys = pts.map(([x, z]) => H(x, z));
    // 안쪽 땅도 2m 간격으로 본다 (긴 승강장 가운데 땅이 볼록하면 윗면 위로 비친다)
    {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) if (pointInPoly(x, z, pts)) ys.push(HM(x, z));
    }
    // 긴 축: 높이 토막과 지붕이 쓴다
    const cx = a.c[0], cz = a.c[1];
    let sxx = 0, szz = 0, sxz = 0;
    for (const [x, z] of pts) { sxx += (x - cx) ** 2; szz += (z - cz) ** 2; sxz += (x - cx) * (z - cz); }
    const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux;
    const proj = pts.map(([x, z]) => (x - cx) * ux + (z - cz) * uz), u0 = Math.min(...proj), u1 = Math.max(...proj);
    const span = (u) => { // 긴 축 u 자리 가로 단면 [t0, t1] (t: 가로 방향)
      let t0 = Infinity, t1 = -Infinity;
      for (let i = 0, k = pts.length - 1; i < pts.length; k = i++) {
        const pa = (pts[i][0] - cx) * ux + (pts[i][1] - cz) * uz - u, pb = (pts[k][0] - cx) * ux + (pts[k][1] - cz) * uz - u;
        if ((pa >= 0) === (pb >= 0)) continue;
        const f = pa / (pa - pb), t = (pts[i][0] + (pts[k][0] - pts[i][0]) * f - cx) * vx + (pts[i][1] + (pts[k][1] - pts[i][1]) * f - cz) * vz;
        t0 = Math.min(t0, t); t1 = Math.max(t1, t);
      }
      return t0 > t1 ? null : [t0, t1];
    };
    const mid = (u) => { const q = span(u); return q && [cx + ux * u + vx * (q[0] + q[1]) / 2, cz + uz * u + vz * (q[0] + q[1]) / 2]; };
    const half = (P, c, sg) => { // (p - 중심)·u 가 c 보다 sg 쪽인 부분만
      const o = [];
      for (let i = 0; i < P.length; i++) {
        const A = P[i], B = P[(i + 1) % P.length], da = sg * ((A[0] - cx) * ux + (A[1] - cz) * uz - c), db = sg * ((B[0] - cx) * ux + (B[1] - cz) * uz - c);
        if (da >= 0) o.push(A);
        if ((da >= 0) !== (db >= 0)) { const f = da / (da - db); o.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f]); }
      }
      return o;
    };
    const clip = (P, lo, hi) => half(half(P, lo, 1), hi, -1);
    // 높이 토막: 승강장 땅 높낮이가 0.6m 안이면 예전처럼 한 장 (땅 최고점 + 1.15). 넘으면 긴 축으로 약 2m 토막마다 그 토막 땅 최고점 + 1.15 를 잡는다.
    // 회기역 남서쪽 두 승강장은 끝 20m 땅이 4m 솟는데, 승강장 전체를 그 높이로 평평하게 두어 역 쪽 선로 옆에선 승강장이 5m 벽이었다
    // (선로는 땅을 따라 깔린다)
    let strips;
    if (Math.max(...ys) - Math.min(...ys) <= 0.6) strips = [[-1e9, 1e9, Math.max(...ys) + 1.15, Math.min(...ys) - 0.3]];
    else {
      strips = [];
      const n = Math.max(1, Math.round((u1 - u0) / 2)), du = (u1 - u0) / n;
      for (let k = 0; k < n; k++) {
        const ua = u0 + k * du, ub = ua + du, hs = [];
        for (let q = 0; q <= 2; q++) {
          const u = Math.min(u1 - 0.01, Math.max(u0 + 0.01, ua + q * du / 2)), sp = span(u);
          if (!sp) continue;
          for (let t = sp[0]; t < sp[1] + 0.5; t += 1) { const tt = Math.min(t, sp[1]); hs.push(HM(cx + ux * u + vx * tt, cz + uz * u + vz * tt)); }
        }
        pts.forEach(([x, z], m) => { if (proj[m] >= ua - 1e-6 && proj[m] <= ub + 1e-6) hs.push(H(x, z)); });
        if (!hs.length) continue;
        strips.push([k ? ua : -1e9, k < n - 1 ? ub : 1e9, Math.max(...hs) + 1.15, Math.min(...hs) - 0.3]);
      }
    }
    const one = strips.length === 1, inset = offsetPoly(pts, -0.75);
    // 토막마다 평평하면 계단(지붕은 2m 판이 엇갈린 줄무늬)이 되어, 윗면은 토막 가운데 높이를 잇는 꺾은선을 따라 기울인다 (토막 경계에서 이어진다)
    const mids = strips.map((q) => [(Math.max(q[0], u0) + Math.min(q[1], u1)) / 2, q[2]]);
    const prof = (u) => {
      if (u <= mids[0][0]) return mids[0][1];
      for (let k = 1; k < mids.length; k++) if (u <= mids[k][0]) { const [ua, ha] = mids[k - 1], [ub, hb] = mids[k]; return ha + (hb - ha) * (u - ua) / (ub - ua || 1); }
      return mids[mids.length - 1][1];
    };
    const bend = (g, flat, off) => { // flat 높이(±0.3m) 꼭짓점을 그 자리 윤곽 높이 + off 로
      if (one) return g;
      const Q = g.attributes.position;
      for (let i = 0; i < Q.count; i++) { const y = Q.getY(i); if (Math.abs(y - flat) <= 0.3) Q.setY(i, y + prof((Q.getX(i) - cx) * ux + (Q.getZ(i) - cz) * uz) + off - flat); }
      g.computeVertexNormals();
      return g;
    };
    for (const [sa, sb, top, y0] of strips) {
      const P = one ? pts : clip(pts, sa, sb);
      if (P.length < 3) continue;
      yellow.push(bend(flatPoly(P, top), top, 0));
      const I = one ? inset : clip(inset, sa, sb);
      if (I.length >= 3) plat.push(bend(flatPoly(I, top + 0.01), top + 0.01, 0.01));
      for (let i = 0; i < P.length; i++) {
        const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.05) continue;
        const g = new THREE.PlaneGeometry(L, top - y0);
        g.rotateY(Math.atan2(-(bz - az), bx - ax));
        g.translate((ax + bx) / 2, (top + y0) / 2, (az + bz) / 2);
        platSide.push(bend(g, top, 0));
      }
      let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
      for (const [x, z] of P) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
      colliders.push({ pts: P, minx, maxx, minz, maxz, top });
    }
    if (!a.shelter) continue;
    // 지붕: 승강장 긴 축을 따라 기둥, 그 위 얇은 판 (승강장 윗면 + 3.6m, 윗면처럼 기울인다)
    const roofPts = offsetPoly(pts, -0.4);
    // 선상역사 밑은 지붕을 뺀다: 회기역은 역 건물(6m 평지붕)이 승강장 가운데를 덮는데, 승강장 지붕 판(승강장 위 3.6m)이 그보다
    // 높아 역 지붕 위로 파란 띠 둘이 떠 보였다 (항공사진엔 역 지붕만 보인다). 0.5m 마다 승강장 가로 단면 가운데가 역 건물 안인지 보고,
    // 밖인 토막(1m 넘는)만 지붕을 반평면 둘로 잘라 깐다. 역 건물에 안 걸친 승강장은 예전 그대로 한 장
    const underSt = (x, z) => stations.some((b) => pointInPoly(x, z, b.pts));
    const open = [];
    for (let u = u0, a = null; u <= u1 + 0.5; u += 0.5) {
      const m = u <= u1 ? mid(u) : null, out = m && !underSt(m[0], m[1]);
      if (out && a === null) a = u;
      if (!out && a !== null) { open.push([a, u - 0.5]); a = null; }
    }
    const whole = open.length === 1 && open[0][0] <= u0 + 0.5 && open[0][1] >= u1 - 1;
    const runs = whole ? [[-1e9, 1e9]] : open.filter(([a, b]) => b - a > 1).map(([a, b]) => [a <= u0 + 0.5 ? -1e9 : a, b >= u1 - 0.5 ? 1e9 : b]);
    for (const [ra, rb] of runs) for (const [sa, sb, top] of strips) {
      const lo = Math.max(ra, sa), hi = Math.min(rb, sb);
      if (hi - lo < 0.05) continue;
      const RP = whole && one ? roofPts : clip(roofPts, lo, hi);
      if (RP.length < 3) continue;
      const rg = new THREE.ExtrudeGeometry(new THREE.Shape(RP.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: 0.25, bevelEnabled: false });
      rg.rotateX(-Math.PI / 2); rg.translate(0, top + 3.6, 0);
      roofs.push(bend(rg, top + 3.6, 3.6));
    }
    for (let u = u0 + 4; u < u1 - 2; u += 9) {
      const x = cx + ux * u, z = cz + uz * u;
      if (!pointInPoly(x, z, pts) || (!whole && underSt(x, z))) continue;
      const top = prof(u), rt = top + 3.6;
      const g = new THREE.BoxGeometry(0.28, rt - top, 0.28); g.translate(x, (top + rt) / 2, z);
      posts.push(g);
    }
    }
  }
  const add = (list, mat, shadow = true) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list, false), mat); m.castShadow = shadow && opts.shadows; m.receiveShadow = opts.shadows; group.add(m); };
  add(yellow, new THREE.MeshStandardMaterial({ color: '#d9b62f', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), false);
  add(plat, new THREE.MeshStandardMaterial({ color: '#a9a69f', roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), false);
  add(platSide, new THREE.MeshStandardMaterial({ color: '#86837c', roughness: 0.95, side: THREE.DoubleSide }), false);
  add(roofs, new THREE.MeshStandardMaterial({ color: '#6f78a8', roughness: 0.6, metalness: 0.2 }));
  add(posts, new THREE.MeshStandardMaterial({ color: '#d6d6d2', roughness: 0.6, metalness: 0.3 }));

  // 전차선: 본선은 45m 마다 기둥과 팔, 전기가 들어오는 선로 위에 전차선과 조가선
  const all = new SegGrid(20);
  for (const t of plan.tracks) for (let i = 1; i < t.P.length; i++) all.add({ ax: t.P[i - 1].x, az: t.P[i - 1].z, bx: t.P[i].x, bz: t.P[i].z, t });
  const poleG = [], wire = [];
  // 차도 다리 밑: 전차선(5.3m)과 조가선(6.5m)이 거더(판 밑 면, 땅에서 약 5.8m)를 뚫고 지나갔다 (전농로 다리).
  // 실제처럼 판 밑에서는 두 줄을 판 아래 면 밑으로 내리고 (조가선 0.15m, 전차선 0.4m 아래), 앞뒤로 5% 기울기로 이어 원래 높이로
  const under = opts.deckBottom || (() => null);
  const SLOPE = 0.05;
  for (const t of plan.tracks) {
    if (!t.el) continue;
    const P = t.P;
    // 판 밑을 지나는 조각은 2m 마다 나누어 높이 상한을 정하고, 앞뒤로 기울기 상한을 퍼뜨린다
    const runs = [];
    let cur = null;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i];
      if (a.gap || b.gap || a.out || b.out || a.inb || b.inb) { cur = null; continue; }
      if (!cur) { cur = [{ x: a.x, z: a.z, y: H(a.x, a.z), d: 0 }]; runs.push(cur); }
      const L = Math.hypot(b.x - a.x, b.z - a.z), m = Math.max(1, Math.ceil(L / 3));
      let near = false;
      for (let k = 0; k <= m && !near; k++) near = under(a.x + (b.x - a.x) * k / m, a.z + (b.z - a.z) * k / m) !== null;
      const n = near ? Math.max(1, Math.ceil(L / 2)) : 1, d0 = cur[cur.length - 1].d;
      for (let k = 1; k <= n; k++) { const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n; cur.push({ x, z, y: H(x, z), d: d0 + L * k / n }); }
    }
    for (const R of runs) {
      const cap = R.map((q) => { const u = under(q.x, q.z); return u === null ? Infinity : u - q.y; });
      for (let k = 1; k < R.length; k++) cap[k] = Math.min(cap[k], cap[k - 1] + SLOPE * (R[k].d - R[k - 1].d));
      for (let k = R.length - 2; k >= 0; k--) cap[k] = Math.min(cap[k], cap[k + 1] + SLOPE * (R[k + 1].d - R[k].d));
      const hc = (k) => Math.max(4.6, Math.min(5.3, cap[k] - 0.4)), hm = (k) => Math.max(hc(k) + 0.25, Math.min(6.5, cap[k] - 0.15));
      for (let k = 1; k < R.length; k++) {
        const a = R[k - 1], b = R[k];
        wire.push(a.x, a.y + hc(k - 1), a.z, b.x, b.y + hc(k), b.z);
        if (t.main) wire.push(a.x, a.y + hm(k - 1), a.z, b.x, b.y + hm(k), b.z);
      }
    }
    let next = 20;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i];
      if (a.gap || b.gap || a.out || b.out || a.inb || b.inb) continue;
      const yb = H(b.x, b.z);
      if (!t.main || b.s < next || under(b.x, b.z) !== null) continue; // 판 밑에는 기둥을 세우지 않고 다음 점으로
      next = b.s + 45;
      // 다른 선로가 없는 쪽에 기둥
      for (const side of [1, -1]) {
        const off = 2.9 * side, px = b.x - b.tz * off, pz = b.z + b.tx * off;
        if (all.some(px, pz, 4, (s) => s.t !== t && segDist(s, px, pz) < 2.4)) continue; // 다른 선로가 가깝다
        const y = H(px, pz) - 0.3, top = yb + 7.4;
        const g = new THREE.BoxGeometry(0.32, top - y, 0.32); g.translate(px, (y + top) / 2, pz); poleG.push(g);
        // 선로 위로 뻗은 팔
        const arm = new THREE.BoxGeometry(0.12, 0.12, Math.abs(off) + 0.6);
        arm.rotateY(Math.atan2(b.tz * off, -b.tx * off));
        arm.translate((px + b.x) / 2, yb + 6.6, (pz + b.z) / 2); poleG.push(arm);
        break;
      }
    }
  }
  add(poleG, new THREE.MeshStandardMaterial({ color: '#8d8f8e', roughness: 0.7, metalness: 0.4 }));
  if (wire.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#2b2a28' })));
  }
  const TR = parkTrains(plan, terrain, opts);
  group.add(TR.group); colliders.push(...TR.colliders);
  return { group, colliders, trackCount: plan.tracks.length, trainCars: TR.count };
}

// 전동차 옆면: 스테인리스 차체, 창문 띠, 출입문 네 짝, 창 밑 청록 띠 (경의중앙선 전동차처럼)
function carSideTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 128); grd.addColorStop(0, '#d9dcdf'); grd.addColorStop(1, '#a9adb1');
  g.fillStyle = grd; g.fillRect(0, 0, 512, 128);
  for (let x = 0; x < 512; x += 6) { g.fillStyle = 'rgba(90,95,100,0.12)'; g.fillRect(x, 0, 1, 128); } // 골판
  g.fillStyle = '#20262d'; g.fillRect(14, 30, 484, 40); // 창문 띠
  g.fillStyle = '#2aa59a'; g.fillRect(0, 76, 512, 9); // 청록 띠
  g.fillStyle = '#1d6fb0'; g.fillRect(0, 85, 512, 3);
  for (const dx of [58, 186, 314, 442]) { // 출입문
    g.fillStyle = '#c4c8cc'; g.fillRect(dx - 15, 24, 30, 100);
    g.fillStyle = '#30373f'; g.fillRect(dx - 12, 30, 10, 42); g.fillRect(dx + 2, 30, 10, 42);
    g.fillStyle = '#7e8389'; g.fillRect(dx - 0.5, 24, 1, 100);
  }
  for (let x = 14; x < 498; x += 32) { g.fillStyle = '#9ea3a8'; g.fillRect(x, 30, 2, 40); } // 창틀
  g.fillStyle = '#e9b23c'; g.fillRect(0, 118, 512, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 차량기지와 측선에 선 전동차 (긴 빈 토막에 6~8량)
function parkTrains(plan, terrain, opts) {
  const group = new THREE.Group(), colliders = [];
  const H = (x, z) => terrain.heightAt(x, z);
  const CAR = 19.5, GAP = 0.6, W = 3.12;
  const runs = [];
  for (const t of plan.tracks) {
    if (t.main) continue;
    const P = t.P;
    let i0 = 0;
    for (let i = 1; i <= P.length; i++) {
      const bad = i === P.length || P[i].gap || P[i].out || P[i].inb || P[i - 1].gap || P[i - 1].out || P[i - 1].inb;
      if (!bad) continue;
      if (P[i - 1].s - P[i0].s > 4 * (CAR + GAP) + 10) runs.push({ P, a: i0, b: i - 1, L: P[i - 1].s - P[i0].s });
      i0 = i;
    }
  }
  runs.sort((a, b) => b.L - a.L);
  const at = (P, s) => {
    let lo = 0, hi = P.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= s) lo = m; else hi = m; }
    const a = P[lo], b = P[hi], f = (s - a.s) / ((b.s - a.s) || 1);
    return [a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f];
  };
  const cars = [];
  let n = 0;
  for (const [ri, r] of runs.entries()) {
    if (n >= 12) break;
    if (ri % 3 === 2) continue; // 빈 선로도 남긴다
    const k = Math.min(8, Math.floor((r.L - 10) / (CAR + GAP)));
    const s0 = r.P[r.a].s + 5;
    for (let c = 0; c < k; c++) {
      const [ax, az] = at(r.P, s0 + c * (CAR + GAP)), [bx, bz] = at(r.P, s0 + c * (CAR + GAP) + CAR);
      cars.push({ x: (ax + bx) / 2, z: (az + bz) / 2, yaw: Math.atan2(-(bz - az), bx - ax), y: H((ax + bx) / 2, (az + bz) / 2) + 0.3 });
    }
    n++;
  }
  if (!cars.length) return { group, colliders, count: 0 };
  const side = new THREE.MeshStandardMaterial({ map: carSideTexture(), roughness: 0.45, metalness: 0.15 });
  const roof = new THREE.MeshStandardMaterial({ color: '#9a9ea2', roughness: 0.6, metalness: 0.1 });
  const end = new THREE.MeshStandardMaterial({ color: '#c3c7cb', roughness: 0.5, metalness: 0.1 });
  const body = new THREE.BoxGeometry(CAR, 3.0, W); body.translate(0, 0.95 + 1.5, 0);
  const under = new THREE.BoxGeometry(CAR - 2, 0.8, 2.5); under.translate(0, 0.55, 0);
  const B = new THREE.InstancedMesh(body, [end, end, roof, roof, side, side], cars.length);
  const U = new THREE.InstancedMesh(under, new THREE.MeshStandardMaterial({ color: '#2e2f31', roughness: 0.8 }), cars.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  cars.forEach((c, i) => {
    q.setFromAxisAngle(up, c.yaw); p.set(c.x, c.y, c.z); m4.compose(p, q, one);
    B.setMatrixAt(i, m4); U.setMatrixAt(i, m4);
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), hx = CAR / 2, hz = W / 2;
    // 차 네 귀퉁이 (돌림: 지역 x 축 = (cos, -sin) 방향)
    const pts = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([u, v]) => [c.x + u * cs + v * sn, c.z - u * sn + v * cs]);
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    colliders.push({ pts, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs), top: c.y + 3.95 });
  });
  B.castShadow = U.castShadow = opts.shadows; B.receiveShadow = opts.shadows;
  group.add(B, U);
  return { group, colliders, count: cars.length };
}
