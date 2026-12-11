// 길 바닥을 지형 위에 얇은 띠로 깐다. 바닥 그림만으로는 가장자리가 흐려서, 보도와 차도는 따로 모양을 만든다.
// 캠퍼스 보도: 붉은 벽돌 블록(헤링본)에 화강석 테두리. 동네 보도: 회색 블록. 광장 길과 계단: 화강석 판석.
// 차도: 아스팔트. 큰길과 캠퍼스 차도에는 높이 13cm 화강석 경계석을 두고 길이 만나는 곳은 끊는다.
// 차선(노란 중앙선, 흰 차선)과 횡단보도는 아스팔트 위에 한 겹 더 얹는다.
import * as THREE from 'three';
import { roadW } from './landscape.js';
import { laneMarks, stopSpans, laneOffset } from './lanes.js';
import { groupSignals } from './signals.js';

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// 점에서 다각형 둘레까지 거리
function polyEdgeDist(x, z, P) {
  let m = 1e9;
  for (let i = 0; i < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
    m = Math.min(m, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return m;
}

// 지형 메시와 똑같이 삼각형으로 높이를 구한다 (격자 칸을 b-c 대각선으로 나눈 메시)
export function meshHeight(terrain) {
  const { x0, z0, step, nx, nz, h } = terrain;
  return (x, z) => {
    let fx = (x - x0) / step, fz = (z - z0) / step;
    fx = Math.min(Math.max(fx, 0), nx - 1.0001); fz = Math.min(Math.max(fz, 0), nz - 1.0001);
    const i = fx | 0, j = fz | 0, ax = fx - i, az = fz - j;
    const a = h[j * nx + i], b = h[j * nx + i + 1], c = h[(j + 1) * nx + i], d = h[(j + 1) * nx + i + 1];
    return ax + az <= 1 ? a + (b - a) * ax + (c - a) * az : d + (c - d) * (1 - ax) + (b - d) * (1 - az);
  };
}

// 바닥 무늬 (1.2m 한 장, 240px): 빨강 = 벽돌 블록 헤링본(20x10cm), 초록 = 화강석 판석(60x30cm), 파랑 = 아스팔트 알갱이
export function paverPattern() {
  const N = 240, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), r = rng(31);
  const img = g.createImageData(N, N), d = img.data;
  const U = 20, CN = N / U; // 벽돌 반 장 = 10cm = 20px, 한 장에 12칸
  const bVal = new Float32Array(CN * CN), sVal = new Float32Array(2 * 4);
  for (let i = 0; i < bVal.length; i++) bVal[i] = 0.4 + r() * 0.2;
  for (let i = 0; i < sVal.length; i++) sVal[i] = 0.45 + r() * 0.1;
  const mod = (a, n) => ((a % n) + n) % n;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // 헤링본: 칸 (i, j) 에서 k = (i - j) mod 4. 0,1 = 가로 벽돌 왼쪽, 오른쪽 / 3,2 = 세로 벽돌 아래, 위
    const i = Math.floor(x / U), j = Math.floor(y / U), u = x % U, v = y % U, k = mod(i - j, 4);
    let si = i, sj = j, joint = false;
    if (k === 0) { joint = u < 2 || v < 2; }
    else if (k === 1) { si = i - 1; joint = v < 2; }
    else if (k === 3) { joint = u < 2 || v < 2; }
    else { sj = j - 1; joint = u < 2; }
    const R = joint ? 0.14 : bVal[mod(sj, CN) * CN + mod(si, CN)] + (r() - 0.5) * 0.05;
    // 판석: 줄마다 반 장씩 어긋남
    const srow = Math.floor(y / 60), sx2 = (x + (srow % 2) * 60) % N, scol = Math.floor(sx2 / 120);
    const js = (y % 60 < 1.5) || (sx2 % 120 < 1.5);
    const G = js ? 0.27 : sVal[(srow % 4) * 2 + (scol % 2)] + (r() - 0.5) * 0.09;
    const B = 0.44 + (r() - 0.5) * 0.22 + (r() < 0.03 ? 0.2 : 0);
    const o = (y * N + x) * 4;
    d[o] = R * 255; d[o + 1] = G * 255; d[o + 2] = B * 255; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// 무늬를 고르는 셰이더 조각: pat = (벽돌, 판석, 아스팔트) 비율, 나머지는 민무늬
export const PATTERN_GLSL = `
  vec3 pvT = texture2D(paverMap, vWorldXZ / 1.2).rgb;
  float patF = pat.x * mix(1.0, pvT.r / 0.5, 0.6) + pat.y * mix(1.0, pvT.g / 0.5, 0.6) + pat.z * mix(1.0, pvT.b / 0.44, 0.5) + (1.0 - pat.x - pat.y - pat.z);
  float dnT = texture2D(detailMap, vWorldXZ * 0.35).r * 0.6 + texture2D(detailMap, vWorldXZ * 0.08).r * 0.4;
  diffuseColor.rgb *= patF * (0.92 + dnT * 0.16);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.92, 0.95), uSnow * (0.45 - pat.z * 0.3) * smoothstep(0.35, 0.75, dnT));`;

// 길 격자 (0.5m): 경계석을 끊을 자리
export class Raster {
  constructor(terrain, res = 0.5) {
    this.x0 = terrain.x0; this.z0 = terrain.z0; this.res = res;
    this.w = Math.ceil(terrain.w / res); this.d = Math.ceil(terrain.d / res);
    this.a = new Uint8Array(this.w * this.d);
  }
  line(pts, r) {
    for (let i = 1; i < pts.length; i++) {
      const [x0, z0] = pts[i - 1], [x1, z1] = pts[i], L = Math.hypot(x1 - x0, z1 - z0) || 1;
      for (let s = 0; s <= L; s += this.res) this.disc(x0 + (x1 - x0) * s / L, z0 + (z1 - z0) * s / L, r);
    }
  }
  disc(x, z, r) {
    const R = r / this.res, cx = (x - this.x0) / this.res, cz = (z - this.z0) / this.res;
    for (let j = Math.floor(cz - R); j <= cz + R; j++) for (let i = Math.floor(cx - R); i <= cx + R; i++) {
      if (i < 0 || j < 0 || i >= this.w || j >= this.d) continue;
      if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cz) ** 2 <= R * R) this.a[j * this.w + i] = 1;
    }
  }
  // pad: 가장자리에서 이만큼 바깥 칸까지 (얇은 띠가 다각형 경계에 걸칠 때, 예: 교차로 모서리 호 둘레의 경계석)
  poly(pts, pad = 0) {
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    for (const [x, z] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
    minx -= pad; maxx += pad; minz -= pad; maxz += pad;
    // 칸 가운데가 안에 있으면 칠한다 (점을 찍어 원으로 칠하면 경계가 격자에 딱 맞는 다각형은 한 칸도 안 칠해졌다)
    const i0 = Math.max(0, Math.floor((minx - this.x0) / this.res)), i1 = Math.min(this.w - 1, Math.floor((maxx - this.x0) / this.res));
    const j0 = Math.max(0, Math.floor((minz - this.z0) / this.res)), j1 = Math.min(this.d - 1, Math.floor((maxz - this.z0) / this.res));
    // 줄마다 변과 만나는 x 를 구해 그 오른쪽 개수가 홀수인 칸만 칠한다 (pointInPoly 와 같은 식이라 답이 같다).
    // 칸마다 다각형 전체를 돌던 때는 넓고 꼭짓점 많은 광장 면이 불러오기를 5초 남짓 잡아먹었다
    const n = pts.length, X = [];
    for (let j = j0; j <= j1; j++) {
      const z = this.z0 + (j + 0.5) * this.res; X.length = 0;
      for (let a = 0, b = n - 1; a < n; b = a++) { const [xi, zi] = pts[a], [xj, zj] = pts[b]; if ((zi > z) !== (zj > z)) X.push(((xj - xi) * (z - zi)) / (zj - zi) + xi); }
      if (!X.length) continue;
      X.sort((p, q) => p - q);
      for (let i = i0, p = 0; i <= i1; i++) { const x = this.x0 + (i + 0.5) * this.res; while (p < X.length && X[p] <= x) p++; if ((X.length - p) & 1) this.a[j * this.w + i] = 1; }
    }
    if (!(pad > 0)) return;
    // 둘레에서 pad 안: 변마다 그 변 상자(+pad) 안 칸만 polyEdgeDist 와 같은 식으로 잰다 (가장 가까운 변 거리 < pad 는 어느 한 변 거리 < pad 와 같다).
    // 예전엔 상자 안 칸마다 모든 변을 두 번(안팎, 거리) 돌았다. 이미 칠한 칸은 건너뛴다 (결과 같음)
    for (let e = 0; e < n; e++) {
      const [ax, az] = pts[e], [bx, bz] = pts[(e + 1) % n], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
      const ia = Math.max(i0, Math.floor((Math.min(ax, bx) - pad - this.x0) / this.res)), ib = Math.min(i1, Math.floor((Math.max(ax, bx) + pad - this.x0) / this.res));
      const ja = Math.max(j0, Math.floor((Math.min(az, bz) - pad - this.z0) / this.res)), jb = Math.min(j1, Math.floor((Math.max(az, bz) + pad - this.z0) / this.res));
      for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) {
        const k = j * this.w + i; if (this.a[k] === 1) continue;
        const x = this.x0 + (i + 0.5) * this.res, z = this.z0 + (j + 0.5) * this.res;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
        if (Math.hypot(x - ax - ex * t, z - az - ez * t) < pad) this.a[k] = 1;
      }
    }
  }
  on(x, z) {
    const i = Math.floor((x - this.x0) / this.res), j = Math.floor((z - this.z0) / this.res);
    if (i < 0 || j < 0 || i >= this.w || j >= this.d) return false;
    return this.a[j * this.w + i] === 1;
  }
}

// 길 덮임 격자 (0.5m): 칸마다 덮은 길 수와 마지막으로 덮은 길 번호. "다른 길 위인가"를 물을 때 쓴다
class Cover {
  constructor(terrain, res = 0.5) {
    this.x0 = terrain.x0; this.z0 = terrain.z0; this.res = res;
    this.w = Math.ceil(terrain.w / res); this.d = Math.ceil(terrain.d / res);
    this.n = new Uint8Array(this.w * this.d); this.id = new Uint16Array(this.w * this.d);
  }
  // 굵은 선 (양 끝이 둥근 띠)
  line(pts, r, id) {
    const res = this.res;
    for (let s = 1; s < pts.length; s++) {
      const [ax, az] = pts[s - 1], [bx, bz] = pts[s], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - this.x0) / res)), i1 = Math.min(this.w - 1, Math.floor((Math.max(ax, bx) + r - this.x0) / res));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - r - this.z0) / res)), j1 = Math.min(this.d - 1, Math.floor((Math.max(az, bz) + r - this.z0) / res));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = this.x0 + (i + 0.5) * res, z = this.z0 + (j + 0.5) * res;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
        const dx = x - ax - ex * t, dz = z - az - ez * t;
        if (dx * dx + dz * dz > r * r) continue;
        const k = j * this.w + i;
        if (this.id[k] === id) continue; // 같은 길이 두 번 세지 않게
        this.id[k] = id; if (this.n[k] < 255) this.n[k]++;
      }
    }
  }
  at(x, z) {
    const i = Math.floor((x - this.x0) / this.res), j = Math.floor((z - this.z0) / this.res);
    return i < 0 || j < 0 || i >= this.w || j >= this.d ? -1 : j * this.w + i;
  }
  any(x, z) { const k = this.at(x, z); return k >= 0 && this.n[k] > 0; }
  // id 가 아닌 다른 길이 덮고 있나
  other(x, z, id) { const k = this.at(x, z); return k >= 0 && (this.n[k] > 1 || (this.n[k] === 1 && this.id[k] !== id)); }
}

// 꺾은선을 촘촘히 다시 나눈다: 각 점의 위치, 진행 방향, 옆 방향(모서리에서는 폭을 늘려 띠가 접히지 않게)
function resample(pts, step) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-3) continue;
    const n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < n; k++) out.push({ x: ax + (bx - ax) * k / n, z: az + (bz - az) * k / n, seg: i });
  }
  const last = pts[pts.length - 1];
  out.push({ x: last[0], z: last[1], seg: pts.length - 2 });
  const dir = (i) => { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az) || 1; return [(bx - ax) / L, (bz - az) / L]; };
  let s = 0;
  for (let k = 0; k < out.length; k++) {
    const p = out[k];
    if (k) s += Math.hypot(p.x - out[k - 1].x, p.z - out[k - 1].z);
    p.s = s;
    let [dx, dz] = dir(Math.max(0, Math.min(pts.length - 2, p.seg)));
    let m = 1;
    // 원래 꼭짓점이면 앞뒤 방향의 평균
    const atVertex = p.seg > 0 && Math.abs(p.x - pts[p.seg][0]) < 1e-6 && Math.abs(p.z - pts[p.seg][1]) < 1e-6;
    if (atVertex) {
      const [px, pz] = dir(p.seg - 1);
      const ax = px + dx, az = pz + dz, L = Math.hypot(ax, az);
      if (L > 0.2) { const cos = (ax * dx + az * dz) / L; dx = ax / L; dz = az / L; m = Math.min(2, 1 / Math.max(0.5, cos)); }
    }
    p.dx = dx; p.dz = dz; p.nx = -dz * m; p.nz = dx * m;
  }
  return out;
}

// 볼록 다각형 p 에서 볼록 다각형 h 를 뺀 조각들 (볼록 다각형 목록)
function subtractConvex(p, h) {
  let cx = 0, cz = 0;
  for (const [x, z] of h) { cx += x; cz += z; }
  cx /= h.length; cz /= h.length;
  const out = [];
  let rem = p;
  for (let i = 0; i < h.length && rem.length >= 3; i++) {
    const a = h[i], b = h[(i + 1) % h.length];
    const side = (q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
    const sc = side([cx, cz]) >= 0 ? 1 : -1; // 안쪽 부호
    const cut = (poly, keepIn) => {
      const o = [];
      for (let j = 0; j < poly.length; j++) {
        const u = poly[j], v = poly[(j + 1) % poly.length], su = side(u) * sc, sv = side(v) * sc;
        const iu = keepIn ? su >= 0 : su < 0, iv = keepIn ? sv >= 0 : sv < 0;
        if (iu) o.push(u);
        if (iu !== iv) { const t = su / (su - sv); o.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]); }
      }
      return o;
    };
    const outside = cut(rem, false);
    if (outside.length >= 3) out.push(outside);
    rem = cut(rem, true);
  }
  return out;
}

// 늘어나는 Float32 배열: 길 정점이 백만 개를 넘어 보통 배열(숫자 하나 8바이트, 늘릴 때마다 복사)로 쌓으면
// 불러오는 동안 메모리가 순간 1GB 가까이 올라가 아이폰 사파리가 탭을 다시 띄웠다. push(x, y, z) 와 length 만 쓴다
class F32 {
  constructor() { this.a = new Float32Array(1 << 12); this.length = 0; }
  push(x, y, z) {
    if (this.length + 3 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    const a = this.a, n = this.length;
    a[n] = x; a[n + 1] = y; a[n + 2] = z; this.length = n + 3;
  }
  take() { const r = this.a.slice(0, this.length); this.a = new Float32Array(0); return r; } // 다 쓴 뒤 한 번: 딱 맞는 배열을 주고 속 배열은 놓는다
}

export class Builder {
  constructor(H, terrain) {
    this.H = H; this.pos = new F32(); this.nor = new F32(); this.col = new F32(); this.pat = new F32(); this.e = 2.0;
    this.G = { x0: terrain.x0, z0: terrain.z0, step: terrain.step, nx: terrain.nx, nz: terrain.nz };
    // 지형 밖으로 나간 길은 깔지 않는다 (허공에 뜬다)
    const m = 1;
    this.inB = (x, z) => x > terrain.x0 + m && x < terrain.x0 + terrain.w - m && z > terrain.z0 + m && z < terrain.z0 + terrain.d - m;
  }
  // 꼭짓점마다 부르니 새 Vector3 를 만들지 않고 한 개를 다시 쓴다 (값은 Vector3.normalize 와 같은 셈: 길이로 나누기 = 1/길이 곱하기)
  // 최근 8 꼭짓점 기억: 이웃 세모·띠 조각이 같은 꼭짓점을 거듭 물어 높이를 네 번씩 다시 쟀다 (값은 같다. H 가 바뀌면 비운다: 판 밑 길은 road.H = H0)
  normalAt(x, z) {
    const H = this.H, e = this.e, n = this._n || (this._n = { x: 0, y: 0, z: 0 });
    let C = this._nc;
    if (!C || this._nH !== H) { C = this._nc || (this._nc = new Float64Array(40)); C.fill(NaN); this._nH = H; this._nw = 0; }
    for (let i = 0; i < 40; i += 5) if (C[i] === x && C[i + 1] === z) { n.x = C[i + 2]; n.y = C[i + 3]; n.z = C[i + 4]; return n; }
    const nx = H(x - e, z) - H(x + e, z), ny = 2 * e, nz = H(x, z - e) - H(x, z + e), k = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    n.x = nx * k; n.y = ny * k; n.z = nz * k;
    const w = this._nw; C[w] = x; C[w + 1] = z; C[w + 2] = n.x; C[w + 3] = n.y; C[w + 4] = n.z; this._nw = (w + 5) % 40;
    return n;
  }
  vert(x, y, z, n, c, p) {
    this.pos.push(x, y, z); this.nor.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); this.pat.push(p[0], p[1], p[2]);
  }
  // 띠: samples 를 따라 옆 방향 o0~o1 사이를 덮는다 (지형 굴곡은 drape 가 따른다)
  // o0, o1: 옆 거리 (+ 는 진행 방향 오른쪽). 점마다 다르면 함수 (p) => 거리
  strip(S, o0, o1, lift, color, pat, keep) {
    const f0 = typeof o0 === 'function' ? o0 : () => o0, f1 = typeof o1 === 'function' ? o1 : () => o1;
    for (let k = 0; k < S.length - 1; k++) {
      const a = S[k], b = S[k + 1];
      if (keep && !keep(a, b)) continue;
      this.drape([[a, f0(a)], [b, f0(b)], [b, f1(b)], [a, f1(a)]].map(([p, t]) => [p.x + p.nx * t, p.z + p.nz * t]), lift, color, pat);
    }
  }
  // 지형에 붙여 까는 볼록 다각형 ([x, z] 들, 지형 위 lift m). 지형 삼각형 경계에서 잘라 조각마다 지형과 나란히 둔다.
  // 그냥 꼭짓점만 지형에 맞추면 가운데가 지형 굴곡보다 떠오르거나 파묻혀, 땅이 비치거나 다른 겹과 높이가 엇갈린다
  inHole(x, z) {
    return this.holes.some((h) => {
      if (x < h.minx || x > h.maxx || z < h.minz || z > h.maxz) return false;
      let sgn = 0;
      for (let i = 0; i < h.pts.length; i++) {
        const a = h.pts[i], b = h.pts[(i + 1) % h.pts.length], c = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
        if (c !== 0) { if (sgn && Math.sign(c) !== sgn) return false; sgn = Math.sign(c); }
      }
      return true;
    });
  }
  drape(Q, lift, color, pat) {
    if (this.holes?.length) {
      let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
      for (const [x, z] of Q) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
      let pieces = null;
      for (const h of this.holes) {
        if (h.minx > maxx || h.maxx < minx || h.minz > maxz || h.maxz < minz) continue;
        pieces = (pieces || [Q]).flatMap((pc) => subtractConvex(pc, h.pts));
      }
      if (pieces) { for (const pc of pieces) for (let i = 1; i + 1 < pc.length; i++) this.drapeTri([pc[0], pc[i], pc[i + 1]], lift, color, pat); return; }
    }
    for (let i = 1; i + 1 < Q.length; i++) this.drapeTri([Q[0], Q[i], Q[i + 1]], lift, color, pat);
  }
  drapeTri(T, lift, color, pat) {
    const [A0, B0, C0] = T;
    if (!this.inB(A0[0], A0[1]) || !this.inB(B0[0], B0[1]) || !this.inB(C0[0], C0[1])) return;
    const { x0, z0, step } = this.G, H = this.H;
    // 지형 삼각형 하나 안이면 그대로 (지형이 평면이라 정확하다). 칸 i, j 와 반쪽을 수 하나로 (거의 모든 세모가 여기서 끝나 배열·글자를 만들지 않는다)
    const cell = (fx, fz) => { const i = Math.floor(fx), j = Math.floor(fz); return (i * 65536 + j) * 2 + (fx - i + fz - j > 1 ? 1 : 0); };
    const c0 = cell((A0[0] - x0) / step, (A0[1] - z0) / step);
    if (cell((B0[0] - x0) / step, (B0[1] - z0) / step) === c0 && cell((C0[0] - x0) / step, (C0[1] - z0) / step) === c0) {
      return this.tri([[A0[0], H(A0[0], A0[1]) + lift, A0[1]], [B0[0], H(B0[0], B0[1]) + lift, B0[1]], [C0[0], H(C0[0], C0[1]) + lift, C0[1]]], color, pat);
    }
    const g = T.map(([x, z]) => [(x - x0) / step, (z - z0) / step]);
    const Y = T.map(([x, z]) => H(x, z) + lift);
    const emit = (P) => this.tri(P.map(([x, z], k) => [x, Y[k] ?? H(x, z) + lift, z]), color, pat);
    // 지형 칸, 대각선(b-c)으로 잘라 조각을 모은다
    const clip = (poly, f) => {
      const out = [];
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length], fa = f(a), fb = f(b);
        if (fa >= 0) out.push(a);
        if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      }
      return out;
    };
    const pieces = [];
    const i0 = Math.floor(Math.min(g[0][0], g[1][0], g[2][0])), i1 = Math.floor(Math.max(g[0][0], g[1][0], g[2][0]));
    const j0 = Math.floor(Math.min(g[0][1], g[1][1], g[2][1])), j1 = Math.floor(Math.max(g[0][1], g[1][1], g[2][1]));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      let q = clip(g, (p) => p[0] - i); if (q.length < 3) continue;
      q = clip(q, (p) => i + 1 - p[0]); if (q.length < 3) continue;
      q = clip(q, (p) => p[1] - j); if (q.length < 3) continue;
      q = clip(q, (p) => j + 1 - p[1]); if (q.length < 3) continue;
      for (const sd of [1, -1]) {
        const h = clip(q, (p) => sd * (1 - (p[0] - i) - (p[1] - j)));
        if (h.length >= 3) pieces.push(h.map(([fx, fz]) => [x0 + fx * step, z0 + fz * step]));
      }
    }
    // 조각 꼭짓점이 원래 삼각형 면에서 1mm 안이면 자를 필요가 없다
    const [A, B, C] = T, den = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
    let flat = Math.abs(den) > 1e-9;
    for (const pc of pieces) for (const [x, z] of pc) {
      if (!flat) break;
      const l1 = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (z - C[1])) / den, l2 = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (z - C[1])) / den;
      if (Math.abs(l1 * Y[0] + l2 * Y[1] + (1 - l1 - l2) * Y[2] - H(x, z) - lift) > 0.001) flat = false;
    }
    if (flat) return emit(T);
    for (const pc of pieces) for (let k = 1; k + 1 < pc.length; k++) {
      const P = [pc[0], pc[k], pc[k + 1]];
      if (Math.abs((P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[1][1] - P[0][1]) * (P[2][0] - P[0][0])) < 1e-6) continue; // 쪼가리
      this.tri(P.map(([x, z]) => [x, H(x, z) + lift, z]), color, pat);
    }
  }
  quad(P, color, pat, normal) {
    if (!P.every((p) => this.inB(p[0], p[2]))) return;
    // 윗면이 위를 보게 감는다
    const ux = P[1][0] - P[0][0], uz = P[1][2] - P[0][2], vx = P[3][0] - P[0][0], vz = P[3][2] - P[0][2];
    const up = uz * vx - ux * vz > 0;
    const order = up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of order) { const p = P[i]; this.vert(p[0], p[1], p[2], normal || this.normalAt(p[0], p[2]), color, pat); }
  }
  // 세운 면 (경계석 옆면, 계단 챌판): 양면. 법선은 모양에서 구한다
  wall(A, B, y0a, y1a, y0b, y1b, color) {
    if (!this.inB(A[0], A[1]) || !this.inB(B[0], B[1])) return;
    if (this.holes?.length && this.inHole((A[0] + B[0]) / 2, (A[1] + B[1]) / 2)) return; // 경사로 구멍 안 경계석
    const ex = B[0] - A[0], ez = B[1] - A[1], L = Math.hypot(ex, ez) || 1;
    const n = new THREE.Vector3(-ez / L, 0, ex / L), m = n.clone().negate();
    const P = [[A[0], y0a, A[1]], [B[0], y0b, B[1]], [B[0], y1b, B[1]], [A[0], y1a, A[1]]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.vert(P[i][0], P[i][1], P[i][2], n, color, [0, 0, 0]);
    for (const i of [0, 2, 1, 0, 3, 2]) this.vert(P[i][0], P[i][1], P[i][2], m, color, [0, 0, 0]);
  }
  tri(P, color, pat) {
    if (!P.every((p) => this.inB(p[0], p[2]))) return;
    const ux = P[1][0] - P[0][0], uz = P[1][2] - P[0][2], vx = P[2][0] - P[0][0], vz = P[2][2] - P[0][2];
    const order = uz * vx - ux * vz > 0 ? [0, 1, 2] : [0, 2, 1];
    for (const i of order) { const p = P[i]; this.vert(p[0], p[1], p[2], this.normalAt(p[0], p[2]), color, pat); }
  }
  // 면(광장, 앞마당): 2.5m 칸으로 잘라 지형을 따라 깐다
  // holes: 빼낼 볼록 다각형 목록 (예: 주차장 삼각형). 그 안은 깔지 않는다 (같은 높이 다른 면과 겹치지 않게)
  polygon(pts, lift, color, pat, cell = 2.5, holes = null) {
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    for (const [x, z] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
    const clip = (poly, axis, v, keepLess) => {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const ia = keepLess ? a[axis] <= v : a[axis] >= v, ib = keepLess ? b[axis] <= v : b[axis] >= v;
        if (ia) out.push(a);
        if (ia !== ib) { const t = (v - a[axis]) / (b[axis] - a[axis]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      }
      return out;
    };
    for (let x = Math.floor(minx / cell) * cell; x < maxx; x += cell) for (let z = Math.floor(minz / cell) * cell; z < maxz; z += cell) {
      let q = clip(pts, 0, x, false); if (q.length < 3) continue;
      q = clip(q, 0, x + cell, true); if (q.length < 3) continue;
      q = clip(q, 1, z, false); if (q.length < 3) continue;
      q = clip(q, 1, z + cell, true); if (q.length < 3) continue;
      let tris;
      try { tris = THREE.ShapeUtils.triangulateShape(q.map(([a, b]) => new THREE.Vector2(a, b)), []); } catch (e) { continue; }
      const hs = [...(holes || []), ...(this.holes || [])].filter((h) => h.maxx > x && h.minx < x + cell && h.maxz > z && h.minz < z + cell); // this.holes: 경사로 구멍, 길을 빼는 올린 마당 (levels.js cutPaths)
      for (const t of tris) {
        let pieces = [t.map((i) => q[i])];
        for (const h of hs) pieces = pieces.flatMap((pc) => subtractConvex(pc, h.pts));
        for (const pc of pieces) for (let k = 1; k + 1 < pc.length; k++) this.drapeTri([pc[0], pc[k], pc[k + 1]], lift, color, pat);
      }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.take(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.take(), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.take(), 3));
    g.setAttribute('pat', new THREE.BufferAttribute(this.pat.take(), 3));
    g.computeBoundingSphere();
    return g;
  }
}

export function pavedMaterial(paver, detail, opts, offset, snowU) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: offset });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.paverMap = { value: paver };
    sh.uniforms.detailMap = { value: detail };
    sh.uniforms.uSnow = snowU || { value: 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 pat; varying vec3 vPat; varying vec2 vWorldXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPat = pat; vWorldXZ = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D paverMap; uniform sampler2D detailMap; uniform float uSnow; varying vec3 vPat; varying vec2 vWorldXZ;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 pat = vPat;' + PATTERN_GLSL);
  };
  return m;
}

const lin = (hex) => new THREE.Color(hex);
const BRICK = [1, 0, 0], SLAB = [0, 1, 0], ASPH = [0, 0, 1], NONE = [0, 0, 0];

// 두 선분이 만나는 점
function segX(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { p: [a[0] + r[0] * t, a[1] + r[1] * t], t } : null;
}

export const AISLE_W = 5.5; // 주차장 통로 폭
const BODY = 6; // 길 몸통 띠 조각 길이 (지형 굴곡은 drape 가 따르니 길어도 된다)
// 지형 위로 띄우는 높이(m). 모든 면을 지형 삼각형마다 잘라 지형과 나란히 까니(drape) 몇 mm 차이로도 위아래가 확실하다.
// 겉모습(색, 무늬)이 다른 면은 겹칠 때 깨져 보이지 않게 모두 높이를 달리한다 (tools/check_ground.py 가 검사한다).
// 면: 주차장 < 건물 둘레 < 광장 / 보도: 테두리 < 회색 보도 < 벽돌 보도 < 판석 길 / 차도 / 선: 흰 선 < 노란 선
// OSM 인도가 차도를 건너지만 항공사진에 횡단보도 줄무늬가 없는 곳 ([x, z, 반지름]):
//   대학본부 앞 주차장 진입로 (-177.4,-148): V-World z19 사진은 그 자리 아스팔트에 흰 화살표 하나뿐 (사용자 2026-12-06: 항공샷에 맞게)
//   정문 안 진입로 남쪽 차로 (-376.2,-38.3): 항공사진 횡단보도 줄무늬는 북쪽 차로(z -46.2 ~ -41.8)에만 있다 (world.js ROAD_FIX)
const NO_ZEBRA = [[-177.4, -148.0, 3], [-376.2, -38.3, 2], [-94.1, 30.5, 2], [163.4, -58.4, 2], [-185.0, 57.6, 2], [-185.2, 56.1, 2], [-216.2, -120.3, 2], [-176.7, -545.3, 3]]; // 뒤 셋은 XWALKS 에 항공사진 자리로 다시 둠. [-216.2, -120.3]: 동문탑 갈림목 남서쪽 길 — 360도 사진 1 에 줄 없이 벽돌 화단이 이어지고 항공도 줄 없음.
// [-176.7, -545.3]: 망우로10길 블록 포장 생활도로에 서쪽 샛길 보도 끝이 닿는 곳 — 항공사진에 줄이 없고 블록 포장이 이어진다 (작은 차 한 대가 서 있다)
// 색을 칠한 차도 (선 겹에 차선보다 낮게 깐다. 차도 겹에 다른 색 띠를 겹치면 얼룩이 진다): pts 차도 가운데 선, w 칠 폭, from · to 앞뒤 끝에서 비울 길이
const TINTS = [
  // 망우로18다길 (회기역에서 학교 북쪽으로 오는 골목): V-World 항공사진에서 망우로18마길 갈림목 바로 남쪽부터 남쪽 끝(배봉산 숲 앞)까지
  // 길 전체가 붉은 갈색 칠. 가로 단면을 1m 마다 재면 햇빛 든 동쪽 반이 붉은 기 +5 ~ +10 (갈림목 북쪽 회색 구간은 같은 자리 -8 ~ -12),
  // 서쪽 반은 건물 그림자. 수치지형도 도로 면은 OSM 선 동쪽 3.3m ~ 서쪽 2.3m (폭 5.6m), 게임 차도는 6.5m 라 거의 다 칠한다
  { pts: [[117.06, -359.18], [121.42, -327.24], [123.1, -310.31], [125.6, -285.0], [125.88, -275.17], [127.65, -256.47], [128.94, -243.66]], w: 6.0, col: 'tintRed', from: 2.5, to: 0.3 },
  // 망우로10길 생활도로 (회기역에서 정문 가는 길이 지나는 비스듬한 골목, OSM living_street 폭 4m): V-World 항공사진에서 북쪽 갈림목부터 54m 가
  // 아스팔트가 아니라 밝은 불그스름한 블록 포장 (가운데 선 밝기 120 ~ 160, 붉은 기 +2 ~ +15. 갈림목 북쪽 같은 이름 골목 아스팔트는 45 ~ 65, -16 ~ -23).
  // 그 남쪽은 회색 포장과 섞여 확실하지 않아 둔다. 차는 그대로 다닌다 (블록 포장 생활도로)
  { pts: [[-189.4, -527.4], [-176.7, -545.3], [-171.8, -553.1], [-163.5, -566.8], [-160.4, -574.6]], w: 3.8, col: 'tintBlock', pat: 'brick', from: 2.0, to: 0 },
];
// 손으로 둔 횡단보도 (가운데 x, z, 차가 지나는 방향 dx, dz, 줄 길이의 절반 half, 가로지르는 폭 w, 줄 사이 step: 없으면 0.9): 차도 선 없이 주차장 면만 있는 입구를
// 길 가 보도가 가로지르는 곳. 창의혁신관 서쪽 주차장 입구: V-World 항공사진 북쪽 길 남쪽 가 줄무늬 x -55.1 ~ -42.7 (14줄), z -222.5 ~ -220.6 (양옆 보도 A003 …440/…441 이 끊긴 자리)
const XWALKS = [{ x: -48.9, z: -221.55, dx: 0, dz: 1, half: 0.95, w: 12.4 },
  // 서울시립대로 동쪽 보도가 서울시립대로18길 들머리를 건너는 노란 횡단보도: V-World z19 에 흰 줄과 노란 줄이 엇갈린 판 (가운데 (-683.8,233.8),
  //   골목을 가로질러 8m 남짓, 줄 길이 4m 남짓). 게임 보도 선이 골목과 만나는 점 (-684.5,234.6), 골목 방향, 게임 골목 폭 6.5m
  { x: -684.5, z: 234.6, dx: 0.846, dz: 0.533, half: 1.8, w: 6.5, yellow: true },
  // 청량리역 → 정문 길 서쪽 보도가 옆 골목 들머리를 건너는 횡단보도 셋 (V-World z19 흰 줄, 게임엔 없던 곳): 서울시립대로27길, 서울시립대로21길 (큰 횡단보도 바로 옆),
  //   전농로30길. 게임 보도 선과 골목 가운데 선이 만나는 점 둘레, 골목 방향, 길을 따라 3.5m, 게임 골목 폭
  { x: -575.98, z: 23.71, dx: 0.867, dz: 0.498, half: 1.75, w: 6.5 }, { x: -630.71, z: 110.98, dx: 0.991, dz: 0.131, half: 1.75, w: 5.0 },
  { x: -423.0, z: -43.0, dx: -0.299, dz: 0.954, half: 1.75, w: 5.0 },
  // 망우로18가길 (회기역 길 북쪽 골목) 노란 횡단보도 넷: V-World z19 흰·노란 엇갈린 판, 길을 따라 3.5m (밝기 띠로 잼). 게임 길 가운데 선 위 (둘째는 노란 띠 가운데가 0.8m 동쪽이라 그만큼), 길 방향, 게임 길 폭 5.5m
  { x: 115.12, z: -596.96, dx: 0.33, dz: -0.94, half: 1.75, w: 5.5, yellow: true }, { x: 105.93, z: -568.56, dx: 0.33, dz: -0.94, half: 1.75, w: 5.5, yellow: true },
  { x: 98.0, z: -544.49, dx: 0.24, dz: -0.97, half: 1.75, w: 5.5, yellow: true }, { x: 135.95, z: -629.19, dx: 0.65, dz: -0.76, half: 1.75, w: 5.5, yellow: true },
  // 청량리역 고가 동쪽 끝, 북쪽 벽돌 보도가 전농로37길 들머리를 건너는 횡단보도 (청량리역 → 정문 등교 길): V-World z19 흰 줄 일곱
  //   (밝기로 잼: 줄 사이 0.9m, 띠 방향 20°, 줄 길이 2.05m). 게임 보도 선이 길과 꼭짓점에서 만나 저절로 안 그려졌다
  //   lift 0.2: 고가 판 끝 언저리라 차도 띠가 땅(줄 밑면)보다 몇 cm 높게 깔려 (아래로 쏜 광선: (-746.35,230.6) 땅 7.153, 차도 7.253)
  //   기본 높이 줄 둘이 덮였다 (0.14 도 한 줄 가림). 판 높이 경계(decks.js deckAt)에 걸친 조각 탓으로 보임
  { x: -748.04, z: 229.99, dx: 0.342, dz: -0.94, half: 1.0, w: 6.6, lift: 0.2 },
  // 그 남동쪽, 서울시립대로 서쪽 보도가 전농로37길 들머리(두 갈래가 큰길에 붙는 곳)를 건너는 긴 횡단보도: V-World z19 흰 줄을 하나씩 찾아 잼
  //   (roadw/bars.py). 줄 길이 2.5m 짜리가 두 열로 나란히 (열 가운데 사이 3.0m), 줄 사이 1.13m, 두 열이 반 칸 엇갈림.
  //   큰길 쪽 열 17줄 (-719.0,248.0) ~ (-728.8,263.2), 골목 쪽 열 13줄 (-723.1,248.8) ~ (-730.2,260.3), 줄 방향 32°.
  //   게임 들머리 모서리가 실제보다 좁아 큰길 쪽 열 북쪽 두 줄·남쪽 한 줄은 보도에 얹혀 뺐다 (14줄)
  { x: -723.76, z: 256.01, dx: 0.845, dz: 0.534, half: 1.25, w: 15.79, step: 1.127 }, { x: -726.34, z: 254.39, dx: 0.845, dz: 0.534, half: 1.25, w: 14.66, step: 1.127 },
  // 청량리역 고가 위, 북쪽 벽돌 보도에서 남쪽 보도(주차타워 앞)로 건너는 횡단보도 (청량리역 → 정문 등교 길 들머리): V-World z19 흰 줄을 하나씩 잼
  //   (roadw/bars.py). 2.1m 줄 두 열 (열 사이 2.8m), 줄 사이 1.13m, 한 열 13줄. 고가 판이 땅보다 7m 높아 항공사진에서는 북쪽으로 5m 밀려 보여,
  //   항공에서 잰 자리를 판 법선 쪽으로 5m 옮겨 수치지형도 북쪽 보도 가(…0912)와 남쪽 보도 가(…0830) 사이에 맞췄다
  { x: -860.24, z: 175.15, dx: 0.826, dz: 0.564, half: 1.05, w: 14.66, step: 1.127 }, { x: -862.95, z: 174.15, dx: 0.826, dz: 0.564, half: 1.05, w: 14.66, step: 1.127 },
  // 서울시립대로·전농로 갈림목(정문 서쪽 오거리) 동쪽, 정문으로 가는 서울시립대로 두 갈래를 한꺼번에 건너는 긴 횡단보도: V-World z19 흰 줄을
  //   하나씩 잼 (roadw/bars.py). 3.5m 줄 두 열 (열 사이 4.15m), 줄 사이 1.09m, 반 칸 엇갈림. 서쪽 열 23줄 (-518.3,-58.8) ~ (-507.6,-37.2),
  //   동쪽 열 18줄 (-515.1,-59.9) ~ (-505.5,-44.1). 게임 차도 가가 실제보다 안쪽이라 보도에 얹히는 끝 줄(서쪽 열 북쪽 셋·남쪽 셋, 동쪽 열 북쪽 하나)은 뺐다
  { x: -512.76, z: -48.32, dx: 0.875, dz: -0.485, half: 1.75, w: 18.64, step: 1.094 }, { x: -509.92, z: -51.75, dx: 0.875, dz: -0.485, half: 1.75, w: 18.64, step: 1.094 },
  // 회기역 쪽 망우로 북쪽 보도가 골목 들머리(회기역 → 정문 등교 길이 망우로 횡단보도로 내려오는 골목)를 건너는 횡단보도:
  //   V-World z19 흰 줄 일곱 (-61.5,-678.2) ~ (-67.7,-675.9), 줄 사이 1.1m, 줄 길이 2.5m, 줄 방향 70° (roadw/bars.py)
  { x: -64.88, z: -678.07, dx: 0.342, dz: 0.94, half: 1.25, w: 7.74, step: 1.1 },
  // 21세기관 남쪽 길가 주차장 두 입구를 가로지르는 횡단보도 (V-World 항공사진: 세로 흰 줄 다섯, 길 남쪽 가를 따라 걷는 자리. 수치지형도 입구 사이 섬 …7564)
  { x: -94.5, z: 35.8, dx: 0, dz: 1, half: 1.2, w: 5.4 }, { x: -78.2, z: 36.9, dx: -0.066, dz: 0.998, half: 1.4, w: 5.0 },
  // 시대인재관 주출입구 남서쪽, 앞 길에서 남서쪽으로 갈라지는 길(폭 9m) 들머리를 가로지르는 횡단보도: V-World 항공사진 흰 줄 아홉
  //   (첫 줄 (86.9,-192.0) ~ 끝 줄 (93.3,-188.1), 줄은 그 길 방향), 위키미디어 대외협력과 2026-05-28 시대인재관 사진 앞쪽 횡단보도
  { x: 90.1, z: -190.0, dx: -0.52, dz: 0.854, half: 1.2, w: 8.4 },
  // 대학본부 북서쪽 갈림목 횡단보도 둘 (V-World 항공사진 흰 줄을 0.1m 마다 밝기로 잼, 2026-12-09 횡단보도 훑기 roadw/zsweep.py):
  //   북쪽 순환로(동서) 위: 줄 여덟, 줄 가운데 z -221.05 ~ -214.75, 줄 길이 x -181.6 ~ -177.7 (게임 차도 북쪽 가에 맞춰 0.2m 남쪽으로)
  //   갈림목 북쪽으로 올라가는 길(남북) 위: 줄 여섯, 줄 가운데 x -195.1 ~ -190.6, 줄 길이 z -228.2 ~ -225.0
  { x: -179.65, z: -217.6, dx: -0.9997, dz: 0.0256, half: 1.95, w: 7.4 }, { x: -193.1, z: -226.6, dx: 0.0379, dz: 0.9993, half: 1.6, w: 6.2 },
  // 21세기관 남쪽 길 (2026-12-09 횡단보도 훑기): 길이 보도와 만나는 자리(-94.1)에 저절로 그어졌는데 항공사진 줄은 4.7m 서쪽,
  //   줄 길이 x -101.1 ~ -96.5, 줄 일곱 z 27.8 ~ 33.2 (게임 길 폭 4.6m 라 다섯 줄만, 남쪽 끝이 위 주차장 입구 횡단보도 서쪽 끝에 닿는다)
  { x: -98.8, z: 30.7, dx: 0.9989, dz: -0.0463, half: 2.3, w: 4.7 },
  // 인문학관 동쪽 길: 항공사진 줄이 길 따라 12m (z -64.4 ~ -52.3, 가운데에서 반씩 나뉨), 줄 다섯 ~ 여섯 x 160.8 ~ 165.3. 저절로 그은 것은 3m
  { x: 163.65, z: -58.35, dx: 0.07, dz: -0.998, half: 6.05, w: 5.3 },
  // 법학관 앞 길 (구름다리 바로 동쪽): 법학관 들머리 갈림목(-185)에 저절로 그어졌는데 항공사진 줄은 10m 서쪽, 줄 길이 x -196.75 ~ -192.75.
  //   줄은 z 53.6 ~ 57.5 에 보이고 수치지형도 차도는 z 53.0 ~ 58.9 (world.js ROAD_FIX 로 길을 북쪽으로 옮김). 게임 길 폭 4.6m 라 줄 다섯
  { x: -194.75, z: 56.46, dx: 0.99993, dz: -0.0115, half: 2.0, w: 5.3 },
  // 시대인재관 서쪽 주차장 앞 동서 길: 주차 칸 줄 사이 붉은 벽돌 보도(x 60 ~ 64) 북쪽 끝에서 길을 건너는 횡단보도. 항공사진 줄 길이 x 59.6 ~ 62.9,
  //   줄 가운데 z -187.6 ~ -183.05 (여섯, 북쪽 끝 줄은 흐림). 보도가 길에 닿기만 해서 저절로 안 그어졌다
  { x: 61.25, z: -185.55, dx: -0.999, dz: 0.0446, half: 1.6, w: 6.2 },
  // 캠퍼스 밖 남동쪽 골목 (x 128 ~ 138 동서 길이 남북 길에 닿는 어귀): 항공사진 줄 길이 x 130.4 ~ 133.3, 줄 가운데 z 197.75 ~ 203.1 (남쪽은 나무 그늘).
  //   수치지형도 도로경계 z 198.4 ~ 206.0 = 게임 길 가운데 z 202.2 와 같아 길 가운데에 맞춤 (항공사진이 북쪽으로 1m 남짓 어긋남)
  { x: 131.85, z: 201.95, dx: -1.0, dz: 0.002, half: 1.45, w: 6.2 }];
// 손으로 둔 노면 표시 (x, z 표시 가운데, dx, dz 차가 가는 방향): arrow 직진 화살표 (len 길이, hw 화살촉 반폭), stop 정지선 (o0 ~ o1 옆 거리, 차가 가는 방향의 오른쪽이 +)
//   대학본부 앞 북쪽 길, 남쪽으로 가는 차로 (V-World z19, 40px/m: 화살 x -192.5 ~ -190.8, z -149.5 ~ -145.3, 바로 앞 정지선 z -145): 게임 차로는 수치지형도 도로경계를 따라
//   항공사진보다 1.7m 서쪽이라 차로 가운데(x -193.3)에 둔다
const ROAD_MARKS = [{ arrow: true, x: -193.3, z: -147.6, dx: 0.021, dz: 1, len: 4.1, hw: 0.75 },
  { stop: true, x: -193.32, z: -144.98, dx: 0.021, dz: 1, o0: -1.55, o1: 1.5 },
  // 대학본부 서쪽 길, 북쪽으로 가는 차로의 횡단보도(z -207.6 ~ -203.5) 남쪽 4m 정지선: V-World z19 그늘 속 흰 가로줄 z -199.3, x -194 ~ -190.3
  //   (가운데 노란 선에서 동쪽 차도 가까지). 게임 가운데 선 x -193.8, 동쪽 가 x -190.5
  { stop: true, x: -192.1, z: -199.3, dx: -0.0407, dz: -1, o0: -1.45, o1: 1.5 },
  // yline: 노란 겹선 (꼭짓점 목록). 정문 안 진입로 두 한 방향 차로(world.js ROAD_FIX, cl) 사이: V-World 항공사진 노란 실선 z -41.3, 횡단보도 서쪽 끝 x -378 까지.
  //   게임 두 차로가 맞닿는 자리 (북쪽 차로 남쪽 가와 남쪽 차로 북쪽 가 사이 가운데)
  { yline: [[-393.6, -41.15], [-388.0, -41.45], [-378.2, -41.45]] },
  // 청량리역 고가 서쪽으로 가는 두 차로, 역 앞 갈림목(흰 점선 X 칸) 동쪽 끝 정지선과 그 뒤 직진 화살표 둘: V-World z19 정지선 가운데 (-818.1, 191.25),
  //   화살 가운데 정지선 뒤 4m 남짓, 길이 5m. 이 언저리 항공사진은 게임 판보다 3m 남짓 북쪽으로 어긋나 (수치지형도 보도 경계로 잰 것) 게임 차로 위에 옮겨 둔다
  { stop: true, x: -818.35, z: 194.66, dx: -0.8536, dz: -0.5208, o0: -3.4, o1: 3.4 },
  { arrow: true, x: -813.93, z: 195.28, dx: -0.8536, dz: -0.5208, len: 5.0, hw: 0.75 },
  { arrow: true, x: -815.77, z: 198.31, dx: -0.8536, dz: -0.5208, len: 5.0, hw: 0.75 },
  // 같은 고가 동쪽 끝 (V-World z19 ov3): 동쪽으로 가는 두 차로 정지선 (전농로37길 횡단보도 16m 앞, 항공 가운데 (-765.7, 233.8)),
  //   서쪽으로 가는 두 차로 직진 화살표 둘 (항공 (-771.1, 219.6)·(-772.9, 222.5)). 여기 판은 땅에서 1.5 ~ 2m 라 항공 어긋남이 1m 남짓 →
  //   게임 차로 가운데에 맞춤 (항공 차로가 게임보다 0.5m 남짓 안쪽). 화살 뒤 두 차로의 흰 글자는 못 읽어 두지 않았다
  { stop: true, x: -766.04, z: 235.02, dx: 0.807, dz: 0.590, o0: -3.5, o1: 3.5 },
  { arrow: true, x: -771.44, z: 221.39, dx: -0.855, dz: -0.518, len: 5.0, hw: 0.75 },
  { arrow: true, x: -773.02, z: 223.99, dx: -0.855, dz: -0.518, len: 5.0, hw: 0.75 },
  // ybox: 교차로 정차금지 노란 테두리 (꼭짓점 넷, 테두리를 따라 노란 빗금 띠 폭 0.6m, 빗금 0.55m 마다). 정문 앞 서울시립대로·전농로 갈림목:
  //   V-World z19 노란 칠 (빛깔 (r+g)/2 - b > 12) 로 잰 띠 가운데, 마주 보는 두 변을 평균해 평행사변형으로 (15 x 35m)
  { ybox: [[-536.9, -48.77], [-524.8, -57.49], [-505.6, -27.91], [-517.7, -19.19]] },
  // gl: 갈림목 길잡이 선 (꼭짓점 목록, 노란 테두리 안 토막만). 같은 갈림목 V-World z19 (빛·대비 올려 본 판 scratchpad gj_zoom.jpg):
  //   분홍 노면색깔유도선 (실선 폭 0.45m, 북동 차로에서 들어와 남쪽 차도로) 과 흰 점선 둘 (서쪽 긴 줄, 분홍 왼쪽 줄)
  { gl: [[-516.6, -49.0], [-517.4, -46.9], [-517.9, -42.6], [-517.7, -37.6], [-517.1, -33.3], [-515.9, -28.3], [-514.5, -24.0], [-513.1, -19.7]], col: 'pink', w: 0.45 },
  // 분홍 유도선 테두리 밖 토막 (항공 vw_cgs: 테두리 북쪽 가에서 북북동으로 12m, 흰 차로 점선 오른쪽에 붙어 북쪽 횡단보도 앞에서 끝남)
  { gl: [[-513.84, -21.97], [-513.1, -19.7], [-511.9, -16.4], [-510.6, -13.9], [-509.4, -12.0], [-508.4, -10.6]], col: 'pink', w: 0.45, free: true },
  { gl: [[-528.43, -53.29], [-527.36, -47.57], [-526.79, -41.14], [-526.86, -36.14], [-527.71, -31.5], [-529.14, -27.93], [-530.57, -25.43]], dash: [0.9, 0.9] },
  { gl: [[-527.0, -53.86], [-524.5, -52.57], [-522.0, -51.29], [-520.0, -49.71], [-519.0, -47.21], [-518.93, -42.57], [-519.07, -37.57], [-518.86, -32.57], [-518.21, -28.29], [-517.36, -24.71]], dash: [0.9, 0.9] },
  // (남쪽 가 서쪽 길 → 남쪽 길 굽은 점선은 테두리 밖인데 게임은 그 자리에 보행섬 끝이 3 ~ 4m 북쪽으로 나와 있어 긋지 않았다)
  // 청량리역 고가 서쪽 끝 갈림목 (판 위): 같은 꼴 빗금 테두리인데 항공사진 빛은 흰색 (노란 기 (r+g)/2 - b 가 3 ~ 8, 정문 노란 테두리는 22, 흰 횡단보도와 같은 밝기).
  //   V-World z19 로 잰 네 모서리를 평행사변형으로 고르고, 판이 땅에서 6 ~ 7m 라 항공이 3.5m 북쪽으로 찍힌 것을 되돌림 (서쪽 정지선은 3m)
  { ybox: [[-846.3, 174.5], [-823.9, 188.1], [-831.1, 200.5], [-853.5, 186.9]], col: 'paint' },
  //   테두리 안 흰 점선 (항공사진, 같은 3.5m 되돌림): 서쪽 차로에서 동쪽 차로로 가는 길잡이 줄 하나 (테두리 안만),
  //   남쪽 진입로(decks.js 갈래 판)로 굽는 줄 둘 — 서쪽 머리에서 남쪽으로, 동쪽 차로에서 남서쪽으로. 둘 다 테두리 밖 진입로 가운데(-847.6, 204.4)에서 만난다 (free: 테두리 밖도 긋는다)
  { gl: [[-849.5, 179.75], [-841.38, 183.81], [-833.88, 187.56], [-827.0, 191.6], [-821.4, 196.0]], dash: [1.0, 1.0] },
  { gl: [[-849.5, 179.75], [-848.56, 182.9], [-847.6, 186.6], [-846.7, 190.4], [-846.7, 194.75], [-847.0, 198.5], [-847.3, 202.25], [-847.6, 204.4]], dash: [1.0, 1.0], free: true },
  // 남쪽 역 진입로 (decks.js 갈래 판) 어귀: 항공사진 노란 가운데 겹선 (테두리 남쪽 4m 에서 남남서로 23.5m, 끝에서 흰 점선 굽은 줄로 바뀜)과
  //   북쪽 가는 차로(3차로, 폭 9.1m)의 정지선 (테두리 남쪽 가에서 5 ~ 8m). 차로 화살표는 꼴(직진·좌회전)을 못 읽어 넣지 않았다. 같은 3.5m 되돌림
  { yline: [[-847.69, 204.9], [-853.94, 214.9], [-860.19, 224.9]] },
  { stop: true, x: -843.47, z: 207.22, dx: 0.53, dz: -0.848, o0: -4.55, o1: 4.55 },
  { gl: [[-828.56, 195.4], [-830.75, 196.0], [-834.5, 197.25], [-838.25, 198.5], [-841.4, 200.1], [-843.9, 201.6], [-846.4, 203.2], [-847.6, 204.4]], dash: [1.0, 1.0], free: true },
];
// 노면 속도 글씨 (아래 ROAD_TEXT 그리기): V-World z19 항공사진에서 본 흰 "50" (안전속도 5030). at = 항공에서 잰 글씨 가운데
const ROAD_TEXT = [
  { text: '50', at: [-614.0, 105.4] }, { text: '50', at: [-635.2, 130.8] }, // 전농로, 청량리역 길 횡단보도 (-624,118) 양쪽 12m 지나서 (가는 차로마다 하나씩 보이는 곳만)
  // 왕산로: 가는 쪽 세 차로에 하나씩 ((-757.5,-218.75), (-754.5,-216.7), (-751.9,-215.15)). all: 그 쪽 모든 차로에 (항공 자리가 게임 차로와 1.5m 어긋나 하나씩 맞추면 둘이 겹침)
  { text: '50', at: [-754.5, -216.7], all: true },
];
// 볼록 다각형 clip 으로 poly 를 자른다 (둘 다 [x, z] 꼭짓점, 방향은 아무쪽이나)
export function clipConvex(poly, clip) {
  let ar = 0; for (let i = 0; i < clip.length; i++) { const [ax, az] = clip[i], [bx, bz] = clip[(i + 1) % clip.length]; ar += ax * bz - bx * az; }
  const sg = Math.sign(ar) || 1;
  let out = poly;
  for (let i = 0; i < clip.length && out.length; i++) {
    const A = clip[i], B = clip[(i + 1) % clip.length];
    const side = (q) => ((B[0] - A[0]) * (q[1] - A[1]) - (B[1] - A[1]) * (q[0] - A[0])) * sg;
    const inp = out; out = [];
    for (let j = 0; j < inp.length; j++) {
      const p = inp[j], q = inp[(j + 1) % inp.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
  }
  return out;
}
const LIFT = { over: 0.082, fill: 0.008, side: 0.012, lot: 0.012, apron: 0.018, plaza: 0.024, plazaBrick: 0.03, stripe: 0.036, edge: 0.042, walk: 0.048, brick: 0.054, slab: 0.06, road: 0.075, tint: 0.08, line: 0.088, lineY: 0.094, lineB: 0.1 };
// 주차 칸 줄용: 거의 곧은 꼭짓점(꺾임 12° 미만, 줄에서 0.8m 안)을 빼서 칸이 마디마다 새로 시작해 어긋나지 않게
function straighten(P, closed, deg = 12, tol = 0.8) {
  let Q = P.map((p) => p.slice()), changed = true;
  const cosMax = Math.cos((deg * Math.PI) / 180);
  while (changed && Q.length > (closed ? 3 : 2)) {
    changed = false;
    for (let i = closed ? 0 : 1; i < (closed ? Q.length : Q.length - 1); i++) {
      const a = Q[(i - 1 + Q.length) % Q.length], b = Q[i], c = Q[(i + 1) % Q.length];
      const d1x = b[0] - a[0], d1z = b[1] - a[1], d2x = c[0] - b[0], d2z = c[1] - b[1];
      const l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z), lc = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (!l1 || !l2 || !lc) { Q.splice(i, 1); changed = true; break; }
      const cos = (d1x * d2x + d1z * d2z) / (l1 * l2), off = Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / lc;
      if (cos > cosMax && off < tol) { Q.splice(i, 1); changed = true; break; }
    }
  }
  return Q;
}

export function buildPaths(data, terrain, opts, { paver, detail, inCampus, snowU, isBlocked, entrances = [], keepOut = [], holes = [], deckAt = null }) {
  const H0 = meshHeight(terrain), DB = deckAt && deckAt.box; // 차도 다리 판 위는 판 높이 (decks.js). DB: 모든 판을 두른 네모 (밖이면 판을 묻지 않는다)
  const H = !deckAt ? H0 : DB ? (x, z) => (x < DB[0] || x > DB[1] || z < DB[2] || z > DB[3] ? H0(x, z) : deckAt(x, z) ?? H0(x, z)) : (x, z) => deckAt(x, z) ?? H0(x, z);
  const step = opts.low ? 2.5 : 1.5;
  // under: 차도 다리 판 밑을 지나는 길 (world.js ROAD_FIX). 판 위 높이(H)가 아니라 땅 높이(H0)로 깔고, 판 밑 토막은 차도 덮개(carC)에서 빼
  // 판 위 보도·차선이 이 길에 막혀 끊기지 않게 한다 (청량리역 고가 밑 남북 service 길이 판 위에 아스팔트 띠로 올라와 남쪽 붉은 보도를 끊었다)
  const offDeck = (r) => {
    if (!r.under || !deckAt) return [r.pts];
    const runs = []; let cur = [];
    for (const p of resample(r.pts, 1)) { if (deckAt(p.x, p.z) == null) cur.push([p.x, p.z]); else if (cur.length) { if (cur.length > 1) runs.push(cur); cur = []; } }
    if (cur.length > 1) runs.push(cur);
    return runs;
  };
  // 층: 면(광장, 주차장) < 보도 < 차도 < 선. 겹치면 위층이 이긴다
  const base = new Builder(H, terrain), ground = new Builder(H, terrain), road = new Builder(H, terrain), lines = new Builder(H, terrain);
  // 지형을 그리지 않는 구멍(지하 주차장 경사로)에는 아무것도 깔지 않는다 (경사로 바닥은 garage.js 가 깐다)
  const HB = holes.map((pts) => ({ pts, minx: Math.min(...pts.map((p) => p[0])), maxx: Math.max(...pts.map((p) => p[0])), minz: Math.min(...pts.map((p) => p[1])), maxz: Math.max(...pts.map((p) => p[1])) }));
  for (const b of [base, ground, road, lines]) b.holes = HB;
  const UP = new THREE.Vector3(0, 1, 0);
  // lot: 주차장 면도 차도와 같은 빛 (항공사진: 한 빛. 밝게 두면 통로 띠가 주차장 한가운데 어두운 네모로 보였다 — 대학본부 남서쪽 주차장)
  const C = {
    brick: lin('#ad6f5c'), block: lin('#9e968a'), edge: lin('#b3afa6'), walk: lin('#a9a59c'), white: lin('#d3d0c8'), slab: lin('#bdb8ae'), steps: lin('#c4c0b6'), mulch: lin('#3a342d'), stone: lin('#a8a8a3'),
    asphalt: lin('#47494c'), alley: lin('#55575a'), lot: lin('#47494c'), yard: lin('#a19d94'), curb: lin('#c2beb4'), island: lin('#b1ada4'), yellow: lin('#e0ad24'), blue: lin('#2a62c4'), paint: lin('#ecece6'), pink: lin('#d9849f'), tintRed: lin('#6b4a41'), tintBlock: lin('#ab9b8d'),
  };
  const car = { service: 1, living_street: 1, unclassified: 1, residential: 1, tertiary: 1, secondary_link: 1, secondary: 1 };
  const roads = data.roads.filter((r) => !r.area && r.pts.length > 1 && !r.br); // 다리는 bridges.js 가 판으로 놓는다
  const campusOf = new Map(roads.map((r) => [r, inCampus(r.pts)]));
  const idOf = new Map(roads.map((r, i) => [r, i + 1]));
  // 오가는 차도를 따로 그린 큰길의 짝(lanes.js)은 한 길로 센다: 짝끼리 맞닿아 겹친 아스팔트에서 차선을 지우지 않게
  // 빗금 구간에서 끊긴 토막(lanes.js seam)도 짝 무리가 갈려도 한 길로 (이음매에서 정지선·차선이 지워졌다)
  { const first = new Map(); for (const r of roads) if (r.pair) { const k = r.seam != null ? `s${r.seam}` : r.pair; if (!first.has(k)) first.set(k, idOf.get(r)); idOf.set(r, first.get(k)); } }
  const aisle = (r) => r.sv === 'parking_aisle';
  const widthOf = (r) => (aisle(r) ? AISLE_W : roadW(r) || (car[r.t] ? 5 : 2));
  const walkT = (r) => r.t === 'footway' || r.t === 'pedestrian' || r.t === 'steps' || r.t === 'cycleway';
  const hasCurb = (r) => !aisle(r) && (r.t === 'secondary' || r.t === 'secondary_link' || r.t === 'tertiary' || (r.t === 'service' && campusOf.get(r)) || (r.t === 'residential' && campusOf.get(r)));

  // 어디가 무엇으로 덮였나: 보도(선), 차도(선), 광장(면), 주차장(면)
  const walkC = new Cover(terrain), carC = new Cover(terrain), areaR = new Raster(terrain), lotR = new Raster(terrain);
  for (const r of roads) {
    if (car[r.t]) for (const run of offDeck(r)) carC.line(run, widthOf(r) / 2, idOf.get(r));
    if (car[r.t] && r.gap && r.gapDraw) carC.line(resample(r.pts, 2).map((p) => [p.x - p.nx * (widthOf(r) + r.gap) / 2, p.z - p.nz * (widthOf(r) + r.gap) / 2]), r.gap / 2 - 0.3, idOf.get(r)); // 빗금 안전지대 (lanes.js MEDIANS): 나무·소품이 서지 않게
    else if (walkT(r) && !r.underBand) walkC.line(r.pts, widthOf(r) / 2 + 0.2, idOf.get(r)); // underBand: 판석 띠(대로)가 덮은 OSM 선
  }
  for (const r of data.roads) if (r.area && r.pts.length > 3) areaR.poly(r.pts);
  for (const a of data.areas) if (a.walkOpen) areaR.poly(a.pts); // 사람이 가로질러 다니는 흙 마당·포장 마당 (rest.js walkOpen): 보행로 띠를 광장처럼 끊는다
  // 차도 옆 4.5m 띠: 이 안을 따라가는 인도는 흰 보도블록, 잔디 사이나 건물 가까이 난 길은 붉은 벽돌 (사용자 2026-12)
  const nearCar = new Raster(terrain, 1);
  for (const r of roads) if (car[r.t] && !aisle(r)) nearCar.line(r.pts, widthOf(r) / 2 + 4.5);
  const lots = data.areas.filter((a) => a.t === 'amenity=parking');
  const dirtYards = data.areas.filter((a) => a.t === 'area:dirt'); // 흙 공터 (lots.js dirt: OSM 주차장이 실제로는 맨흙)
  for (const a of lots) lotR.poly(a.pts);
  // 띠 조각 가운데 (옆으로 o 만큼)
  const midOf = (a, b, o) => [(a.x + b.x) / 2 + (a.nx + b.nx) / 2 * o, (a.z + b.z) / 2 + (a.nz + b.nz) / 2 * o];

  // 이음매를 메우는 원판 (지형을 따라 두 고리)
  const disc = (B, x, z, r, lift, color, pat) => {
    const n = 16, ring = [], mid = [];
    for (let k = 0; k < n; k++) { const t = k / n * Math.PI * 2; ring.push([x + Math.cos(t) * r, z + Math.sin(t) * r]); mid.push([x + Math.cos(t) * r * 0.5, z + Math.sin(t) * r * 0.5]); }
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      B.drape([[x, z], mid[k], mid[k2]], lift, color, pat); // drape: 구멍(경사로, 선큰 마당) 안은 빼고
      B.drape([mid[k], ring[k], ring[k2]], lift, color, pat);
      B.drape([mid[k], ring[k2], mid[k2]], lift, color, pat);
    }
  };
  // 크게 꺾이는 꼭짓점 (띠 바깥 모서리가 벌어지는 곳)
  const sharpVerts = (pts) => {
    const out = [];
    for (let i = 1; i < pts.length - 1; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], [cx, cz] = pts[i + 1];
      const u = [bx - ax, bz - az], v = [cx - bx, cz - bz], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1;
      if ((u[0] * v[0] + u[1] * v[1]) / (lu * lv) < 0.64) out.push(pts[i]);
    }
    return out;
  };

  // 계단: 지형을 따라 15cm 챌판으로 나누고, 양옆 옆면, 길면 난간
  const rail = lin('#8c9298'), riserC = lin('#a9a59b'), cheek = lin('#b7b3a9'), noseC = lin('#6c6b67');
  const stairs = (pts, w) => {
    const S = resample(pts, 0.34);
    if (S.length < 2) return;
    const h0 = H(S[0].x, S[0].z), R = 0.15;
    const side = (p, k) => [p.x + p.nx * k, p.z + p.nz * k];
    // 디딤판 높이: 판 넓이 안에서 가장 높은 땅보다 위 (15cm 단위로 올림), 땅이 판 사이로 비치지 않게
    const top = (a, b) => Math.max(...[a, b].flatMap((p) => [-w / 2, 0, w / 2].map((k) => H(...side(p, k)))));
    const LS = [LIFT.edge, LIFT.walk, LIFT.brick, LIFT.slab, LIFT.road, LIFT.plaza, LIFT.plazaBrick];
    const q = S.map((p, k) => {
      const t = top(p, S[Math.min(k + 1, S.length - 1)]);
      let y = h0 + Math.ceil((t + 0.02 - h0) / R - 0.3) * R + 0.05;
      // 평평한 곳에서 다른 길 높이와 몇 mm 차이면 같이 깜빡인다: 1cm 올린다
      const g = H(p.x, p.z);
      for (let n = 0; n < 6 && LS.some((l) => Math.abs(y - g - l) < 0.006); n++) y += 0.007;
      return y;
    });
    // 차도 위, 건물 출입구 단과 계단 자리(출입구 쪽이 따로 짓는다)는 디딤판을 깔지 않는다 (같은 높이로 겹쳐 깜빡인다)
    const atEntrance = (x, z) => entrances.some((e) => { if (e.deck) return false; const dx = x - e.x, dz = z - e.z, o = dx * e.nx + dz * e.nz, t = dx * e.tx + dz * e.tz; return o > -0.5 && o < 6 && Math.abs(t) < e.W / 2 + 2.5; });
    const skip = (k) => { const a = S[k], b = S[k + 1], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2; return [0, -w / 2, w / 2].some((o) => carC.any(mx + a.nx * o, mz + a.nz * o)) || atEntrance(mx, mz); };
    for (let k = 0; k < S.length - 1; k++) {
      const a = S[k], b = S[k + 1], y = q[k];
      if (skip(k)) continue;
      ground.quad([side(a, -w / 2), side(b, -w / 2), side(b, w / 2), side(a, w / 2)].map(([x, z]) => [x, y, z]), C.steps, SLAB, UP);
      if (q[k + 1] !== y) ground.wall(side(b, -w / 2), side(b, w / 2), Math.min(y, q[k + 1]), Math.max(y, q[k + 1]), Math.min(y, q[k + 1]), Math.max(y, q[k + 1]), riserC);
      // 계단코 미끄럼막이 홈 두 줄 (보수공사 '계단 디테일'): 챌판 위 모서리에서 3 ~ 8cm, 높은 쪽 디딤판에. 멀리서도 단이 보인다.
      // 근거: 학생회관 바깥 계단 블로그 사진 (uos_everything 2024-11) — 화강석 디딤판 앞 모서리 뒤 짙은 줄
      const upNext = q[k + 1] > y, hi = upNext ? k + 1 : k;
      if (q[k + 1] !== y && hi < S.length - 1 && !skip(hi)) {
        const sgn = upNext ? 1 : -1, yy = Math.max(y, q[k + 1]) + 0.006; // 디딤판 위 6mm (3mm 는 깜빡였다)
        for (const [o0, o1] of [[0.03, 0.045], [0.065, 0.08]]) {
          const p0 = { x: b.x + b.dx * sgn * o0, z: b.z + b.dz * sgn * o0, nx: b.nx, nz: b.nz }, p1 = { x: b.x + b.dx * sgn * o1, z: b.z + b.dz * sgn * o1, nx: b.nx, nz: b.nz };
          ground.quad([side(p0, -w / 2 + 0.05), side(p1, -w / 2 + 0.05), side(p1, w / 2 - 0.05), side(p0, w / 2 - 0.05)].map(([x, z]) => [x, yy, z]), noseC, NONE, UP);
        }
      }
      for (const sg of [-1, 1]) {
        const A = side(a, sg * w / 2), B = side(b, sg * w / 2);
        ground.wall(A, B, H(A[0], A[1]) - 0.3, y, H(B[0], B[1]) - 0.3, y, cheek);
      }
    }
    // 난간: 높이 차가 60cm 넘는 계단 양옆
    if (Math.abs(q[q.length - 1] - q[0]) < 0.6 || S[S.length - 1].s < 3) return;
    for (const sg of [-1, 1]) {
      const o = sg * (w / 2 - 0.12);
      let last = null;
      for (let k = 0; k < S.length; k++) {
        const p = S[k], isPost = k === 0 || k === S.length - 1 || Math.round(p.s / 0.34) % 7 === 0;
        const [x, z] = side(p, o), y = q[Math.min(k, q.length - 2)];
        if (last) lines.wall(last.xz, [x, z], last.y + 0.86, last.y + 0.93, y + 0.86, y + 0.93, rail);
        if (isPost) {
          lines.wall([x - p.dx * 0.025, z - p.dz * 0.025], [x + p.dx * 0.025, z + p.dz * 0.025], y, y + 0.93, y, y + 0.93, rail);
          lines.wall([x - p.nx * 0.025, z - p.nz * 0.025], [x + p.nx * 0.025, z + p.nz * 0.025], y, y + 0.93, y, y + 0.93, rail);
        }
        last = { xz: [x, z], y };
      }
    }
  };

  // 건물 둘레 포장 (캠퍼스 건물, 폭 1.8m)
  const apronC = lin('#bab6ad');
  for (const b of data.buildings) {
    if (!b.campus || b.canopy || b.area < 60) continue;
    const pts = b.pts, n = pts.length, AW = 1.8;
    const nrm = [];
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n], L = Math.hypot(bx - ax, bz - az) || 1;
      let nx = (bz - az) / L, nz = -(bx - ax) / L;
      if (pointInPoly((ax + bx) / 2 + nx * 0.3, (az + bz) / 2 + nz * 0.3, pts)) { nx = -nx; nz = -nz; }
      nrm.push([nx, nz, L]);
    }
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n], [nx, nz, L] = nrm[i];
      const k = Math.max(1, Math.ceil(L / 2.5));
      for (let j = 0; j < k; j++) {
        const t0 = j / k, t1 = (j + 1) / k;
        const p0 = [ax + (bx - ax) * t0, az + (bz - az) * t0], p1 = [ax + (bx - ax) * t1, az + (bz - az) * t1];
        base.drape([p0, p1, [p1[0] + nx * AW, p1[1] + nz * AW], [p0[0] + nx * AW, p0[1] + nz * AW]], LIFT.apron, apronC, SLAB);
      }
      // 꺾인 곳 메우기
      const [px, pz] = nrm[(i + n - 1) % n];
      base.drape([[ax, az], [ax + px * AW, az + pz * AW], [ax + nx * AW, az + nz * AW]], LIFT.apron, apronC, SLAB);
    }
  }
  // 광장과 출입구 앞마당 (면). 인도 면은 주차장과 같은 높이라 주차장 자리를 빼고 깐다
  let lotTris = null;
  const lotHoles = () => {
    if (lotTris) return lotTris;
    lotTris = [];
    for (const a of lots) {
      let tr;
      try { tr = THREE.ShapeUtils.triangulateShape(a.pts.map(([x, z]) => new THREE.Vector2(x, z)), []); } catch (e) { continue; }
      for (const t of tr) {
        const P = t.map((i) => a.pts[i]);
        lotTris.push({ pts: P, minx: Math.min(...P.map((q) => q[0])), maxx: Math.max(...P.map((q) => q[0])), minz: Math.min(...P.map((q) => q[1])), maxz: Math.max(...P.map((q) => q[1])) });
      }
    }
    return lotTris;
  };
  for (const r of data.roads) {
    if (!r.area || r.pts.length < 3 || r.t !== 'pedestrian') continue;
    if (r.overRoad) base.polygon(r.pts, LIFT.over, r.paving === 'grey' ? C.walk : C.block, SLAB); // 차도·통로 위에 깐 블록 포장 (배봉관 현관 앞, 'grey': 회기역 2번 출구 앞 회색 블록)
    else if (r.paving === 'brick') base.polygon(r.pts, LIFT.plazaBrick, C.brick, BRICK);
    else if (r.paving === 'block') base.polygon(r.pts, LIFT.plazaBrick, C.block, BRICK); // 회갈색 벽돌 블록 (생활관 주출입구 앞마당, 캠퍼스맵 22번 사진 2)
    else if (r.sidewalk) base.polygon(r.pts, LIFT.side, inCampus(r.pts) ? C.slab : lin('#b0aba1'), SLAB, 2.5, lotHoles());
    else base.polygon(r.pts, LIFT.plaza, inCampus(r.pts) ? C.slab : lin('#b0aba1'), SLAB);
  }
  // 줄무늬 포장 (data.areas 의 stripes, rest.js GATE_STRIPES): 마당 땅 그림은 보도·출입구 판에 덮여 안 보이므로 짙은 띠를 판으로 따로 깐다.
  // 점 = o + u·(cos, -sin) + t·(sin, cos), 띠 가운데 u = u0 + k·P, 폭 w (또는 bands: [[u, w], …]). holes: 띠를 비울 볼록 면 (붉은 띠 등). 같은 S 를 쓰는 면끼리 줄이 이어진다
  for (const a of data.areas) {
    const S = a.stripes;
    if (!S) continue;
    const r = S.a * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r), col = lin(S.color);
    const at = (q, t) => [S.o[0] + q * cs + t * sn, S.o[1] - q * sn + t * cs];
    const HS = (S.holes || []).map((pts) => ({ pts, minx: Math.min(...pts.map((p) => p[0])), maxx: Math.max(...pts.map((p) => p[0])), minz: Math.min(...pts.map((p) => p[1])), maxz: Math.max(...pts.map((p) => p[1])) }));
    let tr; // 면을 세모로 나눠 세모마다 띠를 자른다 (면이 오목해도)
    try { tr = THREE.ShapeUtils.triangulateShape(a.pts.map(([x, z]) => new THREE.Vector2(x, z)), []); } catch (e) { continue; }
    for (const part of tr.map((t) => t.map((k) => a.pts[k]))) {
      const us = part.map(([x, z]) => (x - S.o[0]) * cs - (z - S.o[1]) * sn), ts = part.map(([x, z]) => (x - S.o[0]) * sn + (z - S.o[1]) * cs);
      const t0 = Math.min(...ts) - 1, t1 = Math.max(...ts) + 1, umin = Math.min(...us), umax = Math.max(...us);
      const list = []; // [가운데 u, 폭]: S.bands 가 있으면 그 띠들 (사진에서 잰 고르지 않은 띠), 없으면 P 마다 폭 w
      if (S.bands) list.push(...S.bands.filter(([u, w]) => u + w / 2 > umin && u - w / 2 < umax));
      else for (let u = S.u0 + Math.floor((umin - S.u0) / S.P) * S.P; u - S.w / 2 < umax; u += S.P) list.push([u, S.w]);
      for (const [u, w] of list) {
        const q = clipConvex([at(u - w / 2, t0), at(u + w / 2, t0), at(u + w / 2, t1), at(u - w / 2, t1)], part);
        if (q.length >= 3) base.polygon(q, LIFT.stripe, col, SLAB, 2.5, HS);
      }
    }
  }
  // 주차장 바닥
  for (const a of lots) base.polygon(a.pts, LIFT.lot, a.pave === 'concrete' ? C.yard : C.lot, ASPH); // pave: 밝은 콘크리트 마당 (lots.js)
  // 판석 띠 가장자리 경계석 (r.curb: 캠퍼스 대로, 사용자 2026-12 "좌우 연석도 없고"): 띠 안쪽으로 폭 0.2m, 높이 0.1m.
  // 바깥 0.9m 에 다른 길, 광장, 차도, 주차장이 붙은 곳(갈래 입구)은 비운다
  for (const r of data.roads) {
    if (!r.area || !r.curb) continue;
    const P = r.pts, cw = 0.2, top = LIFT.plaza + 0.1;
    for (let i = 0; i < P.length; i++) {
      const A = P[i], B = P[(i + 1) % P.length], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (L < 0.3) continue;
      const tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L;
      let nx = tz, nz = -tx; // 띠 안쪽
      if (!pointInPoly((A[0] + B[0]) / 2 + nx * 0.5, (A[1] + B[1]) / 2 + nz * 0.5, P)) { nx = -nx; nz = -nz; }
      const n = Math.max(1, Math.round(L));
      for (let k = 0; k < n; k++) {
        const s0 = L * k / n, s1 = L * (k + 1) / n, sm = (s0 + s1) / 2, ox = A[0] + tx * sm - nx * 0.9, oz = A[1] + tz * sm - nz * 0.9;
        if (walkC.any(ox, oz) || carC.any(ox, oz) || areaR.on(ox, oz) || lotR.on(ox, oz)) continue;
        const o0 = [A[0] + tx * s0, A[1] + tz * s0], o1 = [A[0] + tx * s1, A[1] + tz * s1];
        const i0 = [o0[0] + nx * cw, o0[1] + nz * cw], i1 = [o1[0] + nx * cw, o1[1] + nz * cw];
        base.drape([o0, o1, i1, i0], top, C.curb, NONE);
        base.wall(o0, o1, H(...o0) - 0.05, H(...o0) + top, H(...o1) - 0.05, H(...o1) + top, C.curb);
        base.wall(i0, i1, H(...i0) + LIFT.plaza - 0.02, H(...i0) + top, H(...i1) + LIFT.plaza - 0.02, H(...i1) + top, C.curb);
      }
    }
  }

  // 1) 보도: 테두리는 다른 길, 차도, 광장 위에서 끊고, 다른 보도와 만나는 끝은 둥글게 메운다
  const K = { car: 1, white: 2, brick: 3, slab: 4, apron: 5, lot: 6, walk: 7, island: 8 }, walkKind = new Map(); // 틈 메우기(6)가 쓰는 바닥 종류
  for (const r of roads) {
    if (car[r.t]) continue;
    const w = widthOf(r), S = resample(r.pts, step), campus = campusOf.get(r), id = idOf.get(r);
    if (r.hidden && r.t !== 'steps') continue; // hidden: 다른 모듈이 판을 깐 길 (levels.js 경사로), 걷는 길 그물에만
    if (r.look === 'stones') { // 징검돌 길 (world.js ROAD_FIX look): 검은 덮개 흙 띠 위에 회색 판석 두 줄을 엇갈려 (하늘못 동쪽 정원 사진)
      walkKind.set(r, K.walk);
      ground.strip(resample(r.pts, 1), -w / 2, w / 2, LIFT.walk, C.mulch, SLAB, (a, b) => !walkC.other((a.x + b.x) / 2, (a.z + b.z) / 2, id));
      // 두 줄 판석 (진행 방향 0.56m x 옆 0.5m), 줄끼리 반 장 엇갈림, 줄눈 6cm
      for (const [t, ph] of [[-0.28, 0], [0.28, 0.31]]) {
        const T = [];
        for (let i = 0, acc = ph; i < r.pts.length - 1; i++) { // 둘레 거리로 0.62m 마다 (꺾인 점에서 끊기지 않게)
          const [ax0, az0] = r.pts[i], [bx0, bz0] = r.pts[i + 1], L = Math.hypot(bx0 - ax0, bz0 - az0);
          if (L < 1e-3) continue;
          for (; acc < L; acc += 0.62) T.push({ x: ax0 + (bx0 - ax0) * acc / L, z: az0 + (bz0 - az0) * acc / L, nx: -(bz0 - az0) / L, nz: (bx0 - ax0) / L });
          acc -= L;
        }
        for (let k = 1; k < T.length - 1; k++) {
          const p = T[k], cx = p.x + p.nx * t, cz = p.z + p.nz * t;
          const ax = -p.nz * 0.28, az = p.nx * 0.28, bx = p.nx * 0.25, bz = p.nz * 0.25;
          const Q = [[cx - ax - bx, cz - az - bz], [cx + ax - bx, cz + az - bz], [cx + ax + bx, cz + az + bz], [cx - ax + bx, cz - az + bz]];
          if (walkC.other(cx, cz, id) || Q.some((q) => walkC.other(q[0], q[1], id))) continue; // 다른 길과 만나는 곳: 그 길 바닥에 맡긴다 (같은 높이라 겹쳐 깨진다)
          ground.drape(Q, LIFT.slab, C.stone, SLAB);
        }
      }
      continue;
    }
    if (r.t === 'footway' || r.t === 'cycleway' || r.t === 'pedestrian') {
      // 캠퍼스 인도: 넓은 보행로와 차도를 따라가는 인도는 흰 보도블록, 잔디 사이나 건물 가까이 난 길은 붉은 벽돌 (사용자 2026-12).
      // 판석 광장 안을 지나는 구간은 광장 바닥에 맡긴다
      const brick = campus; // 캠퍼스 인도 (테두리, 광장 잘라내기에 쓴다)
      const byRoad = r.t === 'pedestrian' || S.filter((p) => nearCar.on(p.x, p.z)).length > S.length * 0.5;
      const red = (brick && !byRoad && r.look !== 'white') || r.look === 'red'; // look 'white': 사진·항공사진에서 밝은 콘크리트 길, 'red': 캠퍼스 밖 붉은 벽돌 보도 (world.js ROAD_FIX)
      walkKind.set(r, red ? K.brick : brick ? K.white : r.t === 'pedestrian' ? K.slab : K.walk);
      const col = red ? C.brick : brick ? C.white : r.t === 'pedestrian' ? C.slab : C.walk, pat = red ? BRICK : SLAB;
      const lift = red ? LIFT.brick : brick ? LIFT.slab : r.t === 'pedestrian' ? LIFT.slab : LIFT.walk;
      const inPlaza = brick && S.some((p) => areaR.on(p.x, p.z));
      const open = (a, b) => { const [mx, mz] = midOf(a, b, 0); return !areaR.on(mx, mz); };
      if (inPlaza) ground.strip(S, -w / 2, w / 2, lift, col, pat, open);
      else ground.strip(resample(r.pts, BODY), -w / 2, w / 2, lift, col, pat); // 몸통은 굵게 (가장자리는 촘촘한 띠와 같은 선)
      if (brick) {
        const e = 0.15;
        for (const side of [-1, 1]) {
          const keep = (a, b) => { const [mx, mz] = midOf(a, b, side * (w / 2 + e / 2)); return !walkC.other(mx, mz, id) && !carC.any(mx, mz) && !areaR.on(mx, mz); };
          ground.strip(S, side < 0 ? -w / 2 - e : w / 2, side < 0 ? -w / 2 : w / 2 + e, LIFT.edge, C.edge, SLAB, keep);
        }
      }
      const free = (p) => !(brick && areaR.on(p[0], p[1])); // 판석 광장 위에는 둥근 이음을 두지 않는다
      for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) if (walkC.other(p[0], p[1], id) && !carC.any(p[0], p[1]) && free(p)) disc(ground, p[0], p[1], w / 2, lift, col, pat);
      for (const p of sharpVerts(r.pts)) if (free(p)) disc(ground, p[0], p[1], w / 2, lift, col, pat);
    } else if (r.t === 'steps' && !r.hidden) { // hidden: 다른 모듈이 지은 계단 (levels.js), 걷는 길 그물에만
      stairs(r.pts, w * 0.95);
    }
  }

  // 2) 차도와 경계석 (주차장 통로는 경계석, 차선 없이)
  const curbH = 0.13, curbW = 0.18;
  // 교차로 모서리: 차도 셋 이상이 만나는 점에서 이웃한 두 갈래 가장자리 사이를 반지름 R 호로 메우고, 경계석도 호를 따라 돌린다
  const filR = new Raster(terrain);
  // 차로 사이 섬 (data.islands): 섬 위와 가장자리 40cm 안에는 차도 경계석을 두지 않는다 (섬 옆면이 경계석)
  const islands = (data.islands || []).map((I) => I.pts).map((pts) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, z] of pts) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return { pts, a, b, c, d }; });
  for (const I of data.islands || []) for (const f of I.flares || []) filR.poly(f.pts, 0.35);
  const fills = (data.islands || []).flatMap((I) => (I.flares || []).filter((f) => !f.edge).map((f) => f.pts)); // 차로 사이 틈 채움: 모서리 호 경계석도 두지 않는다
  const onIsland = (x, z) => islands.some((I) => x > I.a - 0.5 && x < I.b + 0.5 && z > I.c - 0.5 && z < I.d + 0.5 && (pointInPoly(x, z, I.pts) || polyEdgeDist(x, z, I.pts) < 0.4));
  {
    const nodes = new Map(), kf = (p) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
    for (const r of roads) {
      if (!car[r.t]) continue;
      r.pts.forEach((p, i) => {
        const k = kf(p);
        if (!nodes.has(k)) nodes.set(k, { p, arms: [] });
        for (const j of [i - 1, i + 1]) {
          if (j < 0 || j >= r.pts.length) continue;
          const q = r.pts[j], L0 = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (L0 < 0.5) continue;
          // 갈래 길이: 처음 방향에서 크게 꺾이기 전까지 이어지는 길이 (20m 까지)
          const dx = (q[0] - p[0]) / L0, dz = (q[1] - p[1]) / L0;
          let L = L0;
          for (let m = j, sg = j - i; L < 20 && m + sg >= 0 && m + sg < r.pts.length; m += sg) {
            const a = r.pts[m], b = r.pts[m + sg], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
            if (((b[0] - a[0]) * dx + (b[1] - a[1]) * dz) / l < 0.94) break;
            L += l;
          }
          nodes.get(k).arms.push({ r, dx, dz, L: Math.min(L, 20), h: widthOf(r) / 2, ang: Math.atan2(dz, dx) });
        }
      });
    }
    // 콘크리트·흙 마당 안 갈림목(통로, service 길끼리)은 모서리 호 아스팔트를 깔지 않는다 (길 띠도 안 깐다)
    const yardNode = (p, arms) => arms.every((a) => aisle(a.r) || a.r.t === 'service') && (lots.some((a) => a.pave === 'concrete' && pointInPoly(p[0], p[1], a.pts)) || dirtYards.some((a) => pointInPoly(p[0], p[1], a.pts)));
    for (const { p, arms } of nodes.values()) {
      if (arms.length < 3 || new Set(arms.map((a) => a.r)).size < 2) continue;
      if (yardNode(p, arms)) continue;
      arms.sort((a, b) => a.ang - b.ang);
      for (let i = 0; i < arms.length; i++) {
        const A = arms[i], B = arms[(i + 1) % arms.length];
        let phi = B.ang - A.ang; if (phi <= 0) phi += Math.PI * 2;
        if (phi > 2.7 || phi < 0.35) continue;
        // A 의 B 쪽 가장자리 선, B 의 A 쪽 가장자리 선이 만나는 모서리 X
        const a0 = [p[0] - A.dz * A.h, p[1] + A.dx * A.h], b0 = [p[0] + B.dz * B.h, p[1] - B.dx * B.h];
        const det = -A.dx * B.dz + B.dx * A.dz;
        if (Math.abs(det) < 1e-6) continue;
        const ex = b0[0] - a0[0], ez = b0[1] - a0[1];
        const t = (-ex * B.dz + B.dx * ez) / det, sB = (A.dx * ez - A.dz * ex) / det;
        if (t < -0.5 || sB < -0.5) continue;
        const X = [a0[0] + A.dx * t, a0[1] + A.dz * t];
        let R = (A.r.t === 'secondary' || B.r.t === 'secondary' || A.r.t === 'tertiary' || B.r.t === 'tertiary') ? 5 : aisle(A.r) || aisle(B.r) ? 2 : 3.5;
        const tn = Math.tan(phi / 2);
        R = Math.min(R, (A.L - t + 0.6) * tn, (B.L - sB + 0.6) * tn); // 짧은 갈래(촘촘한 꼭짓점)에서는 작게
        if (R < 0.8) continue;
        const td = R / tn, bl = Math.hypot(A.dx + B.dx, A.dz + B.dz) || 1, cd = R / Math.sin(phi / 2);
        const Cx = X[0] + (A.dx + B.dx) / bl * cd, Cz = X[1] + (A.dz + B.dz) / bl * cd;
        const TA = [X[0] + A.dx * td, X[1] + A.dz * td], TB = [X[0] + B.dx * td, X[1] + B.dz * td];
        let a1 = Math.atan2(TA[1] - Cz, TA[0] - Cx), a2 = Math.atan2(TB[1] - Cz, TB[0] - Cx);
        let da = a2 - a1; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        const n = Math.max(4, Math.ceil(Math.abs(da) * R / 0.6)), arc = [];
        for (let k = 0; k <= n; k++) { const an = a1 + da * k / n; arc.push([Math.cos(an), Math.sin(an), an]); }
        const poly = [X, ...arc.map(([c, sn]) => [Cx + c * R, Cz + sn * R])];
        road.polygon(poly, LIFT.road, C.asphalt, ASPH, 1.25);
        filR.poly(poly, 0.35);
        if (!hasCurb(A.r) && !hasCurb(B.r)) continue;
        // 호가 다른 차도(갈래가 아닌 길) 아스팔트나 섬을 지나가는 곳은 경계석을 두지 않는다 (로터리 갈래가 촘촘한 곳)
        const near = roads.filter((o) => o !== A.r && o !== B.r && car[o.t] && o.pts.some(([x, z]) => Math.abs(x - p[0]) < 60 && Math.abs(z - p[1]) < 60));
        const onOther = (x, z) => onIsland(x, z) || fills.some((P) => pointInPoly(x, z, P)) || near.some((o) => { const h = widthOf(o) / 2 - 0.05; for (let i = 1; i < o.pts.length; i++) { const [ax, az] = o.pts[i - 1], [bx, bz] = o.pts[i], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL)); if (Math.hypot(x - ax - ex * t, z - az - ez * t) < h) return true; } return false; });
        // 호를 따라 경계석 (안쪽 R - curbW ~ R), 윗면과 양 옆면
        for (let k = 0; k < n; k++) {
          const [c0, s0] = arc[k], [c1, s1] = arc[k + 1];
          const P = (c, sn, rr) => [Cx + c * rr, Cz + sn * rr];
          const o0 = P(c0, s0, R), o1 = P(c1, s1, R), i0 = P(c0, s0, R - curbW), i1 = P(c1, s1, R - curbW);
          // 주차장 면 위(통로와 진입로가 만나는 주차장 안 모서리)도 두지 않는다: 항공사진은 그냥 한 판 아스팔트 (사용자 2026-12-06: "대학본부 앞에 코너 연석이 도로 위에 있다")
          if (onOther((o0[0] + o1[0]) / 2, (o0[1] + o1[1]) / 2) || lotR.on((i0[0] + i1[0]) / 2, (i0[1] + i1[1]) / 2)) continue;
          road.drape([o0, o1, i1, i0], LIFT.road + curbH, C.curb, NONE);
          const ya = H(...o0) + LIFT.road, yb = H(...o1) + LIFT.road;
          road.wall(o0, o1, ya - 0.02, ya + curbH, yb - 0.02, yb + curbH, C.curb);
          road.wall(i0, i1, H(...i0) - 0.05, H(...i0) + LIFT.road + curbH, H(...i1) - 0.05, H(...i1) + LIFT.road + curbH, C.curb);
        }
      }
    }
  }
  for (const r of roads) {
    if (!car[r.t]) continue;
    road.H = r.under ? H0 : H; // 판 밑을 지나는 길은 땅 높이로 (offDeck)
    const w = widthOf(r), S = resample(r.pts, step), campus = campusOf.get(r), id = idOf.get(r);
    const col = C.asphalt; // 색이 다른 차도가 겹치면 얼룩이 진다
    // 콘크리트 마당 주차장(lots.js pave) 안 통로는 아스팔트 띠를 깔지 않는다 (마당 바닥이 그대로 보인다)
    // 콘크리트·흙 마당 안에서는 통로와 마당 안 service 길에 아스팔트 띠를 깔지 않는다 (항공사진: 마당 전체가 밝은 콘크리트나 흙, 길은 지나는 자리일 뿐)
    const yard = (x, z) => (aisle(r) || r.t === 'service') && (lots.some((a) => a.pave === 'concrete' && pointInPoly(x, z, a.pts)) || dirtYards.some((a) => pointInPoly(x, z, a.pts)));
    road.strip(resample(r.pts, BODY), -w / 2, w / 2, LIFT.road, col, ASPH, (a, b) => !(yard(a.x, a.z) && yard(b.x, b.z)));
    if (r.gap && r.gapDraw && r.med) road.strip(resample(r.pts, BODY), -w / 2 - r.gap - 0.05, -w / 2 + 0.05, LIFT.road, col, ASPH); // 빗금 안전지대 바닥 (왼쪽 가에서 짝 차도 가까지, 빗금은 4) 에서)
    for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) if (carC.other(p[0], p[1], id) && !yard(p[0], p[1])) disc(road, p[0], p[1], w / 2, LIFT.road, col, ASPH);
    for (const p of sharpVerts(r.pts)) disc(road, p[0], p[1], w / 2, LIFT.road, col, ASPH);
    if (!hasCurb(r)) continue;
    for (const side of [-1, 1]) {
      if (side < 0 && r.med) continue; // 짝이 있는 한쪽 차도의 왼쪽(가운데)은 짝 차도와 맞닿는 노란 겹선 자리 (lanes.js)
      const o0 = side * w / 2, o1 = side * (w / 2 + curbW);
      const keep = (a, b) => {
        const [mx, mz] = midOf(a, b, (o0 + o1) / 2);
        return !carC.other(mx, mz, id) && !walkC.any(mx, mz) && !areaR.on(mx, mz) && !lotR.on(mx, mz) && !filR.on(mx, mz) && !onIsland(mx, mz);
      };
      road.strip(S, Math.min(o0, o1), Math.max(o0, o1), LIFT.road + curbH, C.curb, NONE, keep);
      // 차도 쪽 옆면과 바깥 옆면
      for (let k = 0; k < S.length - 1; k++) {
        const a = S[k], b = S[k + 1];
        if (!keep(a, b)) continue;
        const A = [a.x + a.nx * o0, a.z + a.nz * o0], B = [b.x + b.nx * o0, b.z + b.nz * o0];
        const ya = road.H(A[0], A[1]) + LIFT.road, yb = road.H(B[0], B[1]) + LIFT.road;
        road.wall(A, B, ya - 0.02, ya + curbH, yb - 0.02, yb + curbH, C.curb);
        const A2 = [a.x + a.nx * o1, a.z + a.nz * o1], B2 = [b.x + b.nx * o1, b.z + b.nz * o1];
        const ya2 = road.H(A2[0], A2[1]), yb2 = road.H(B2[0], B2[1]);
        road.wall(A2, B2, ya2 - 0.05, ya2 + LIFT.road + curbH, yb2 - 0.05, yb2 + LIFT.road + curbH, C.curb);
      }
    }
  }

  road.H = H;

  // 2.5) 차로 사이 섬 (정문 진입로 통제기 섬): 경계석 높이의 콘크리트 윗면과 옆면
  for (const isl of data.islands || []) {
    const top = LIFT.road + curbH, P = isl.pts;
    road.polygon(P, top, C.island, SLAB, 1.25);
    // 섬 위 빗금 칸 (hatch: 볼록 다각형, dir: 줄 방향): 어두운 바탕에 노란 빗금 (항공사진, hqplaza.js 대학본부 앞 주차장 입구 섬)
    if (isl.hatch) {
      const H0 = clipConvex(isl.hatch.pts, P), [sx, sz] = isl.hatch.dir, nx = -sz, nz = sx;
      if (H0.length > 2) {
        road.drape(H0, top + 0.004, C.asphalt, ASPH);
        const pr = H0.map(([x, z]) => x * nx + z * nz), cx = H0.reduce((a, q) => a + q[0], 0) / H0.length, cz = H0.reduce((a, q) => a + q[1], 0) / H0.length;
        const c0 = cx * nx + cz * nz;
        for (let t = Math.min(...pr) + 0.25; t < Math.max(...pr); t += isl.hatch.step || 0.9) {
          const o0 = t - c0, o1 = o0 + (isl.hatch.w || 0.32), L = 20;
          const band = [[cx + nx * o0 - sx * L, cz + nz * o0 - sz * L], [cx + nx * o0 + sx * L, cz + nz * o0 + sz * L], [cx + nx * o1 + sx * L, cz + nz * o1 + sz * L], [cx + nx * o1 - sx * L, cz + nz * o1 - sz * L]];
          const Q = clipConvex(band, H0);
          if (Q.length > 2) road.drape(Q, top + 0.008, C.yellow, NONE);
        }
      }
    }
    for (let i = 0; i < P.length; i++) {
      const A = P[i], B = P[(i + 1) % P.length];
      road.wall(A, B, H(...A) - 0.02, H(...A) + top, H(...B) - 0.02, H(...B) + top, C.curb);
    }
    // 좁아지는 쐐기: 아스팔트와 바깥 경계석 (차도 경계석은 filR 로 비웠다)
    for (const f of isl.flares || []) {
      road.polygon(f.pts, LIFT.road + (f.lift || 0), C.asphalt, ASPH, 1.25);
      if (!f.edge) continue; // 바깥 경계석 없는 채움 (차로 사이 틈)
      const [A, B] = f.edge, [ox, oz] = f.out, A2 = [A[0] + ox * curbW, A[1] + oz * curbW], B2 = [B[0] + ox * curbW, B[1] + oz * curbW];
      road.drape([A, B, B2, A2], LIFT.road + curbH, C.curb, NONE);
      road.wall(A, B, H(...A) + LIFT.road - 0.02, H(...A) + LIFT.road + curbH, H(...B) + LIFT.road - 0.02, H(...B) + LIFT.road + curbH, C.curb);
      road.wall(A2, B2, H(...A2) - 0.05, H(...A2) + LIFT.road + curbH, H(...B2) - 0.05, H(...B2) + LIFT.road + curbH, C.curb);
    }
  }

  // 3) 횡단보도: 보행로가 차도를 건너는 곳. 줄은 차가 다니는 방향으로 길게, 길을 가로질러 늘어선다.
  //    교차로 한가운데(다른 차도 위)와 주차장 안은 빼고, 차선은 횡단보도 자리를 비운다
  const cars = roads.filter((r) => car[r.t] && !aisle(r) && (r.t !== 'service' || campusOf.get(r)) && (r.t !== 'residential' || campusOf.get(r)) || r.t === 'secondary' || r.t === 'tertiary');
  const walks = roads.filter((r) => r.t === 'footway' || r.t === 'pedestrian' || r.t === 'steps');
  const bb = (pts) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, z] of pts) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return [a, b, c, d]; };
  const wbs = walks.map((wk) => bb(wk.pts));
  const done = [], zebra = [], signals = [], diamonds = []; // signals: 큰길 횡단보도 신호등 자리 (signals.js, traffic.js)
  // 다른 차도가 이 점을 지나가나 (끝나는 길이면 괜찮다: 골목 입구 앞 횡단보도)
  const throughOther = (cr, P) => cars.some((o) => {
    if (o === cr) return false;
    const h = widthOf(o) / 2 + 0.5, e0 = o.pts[0], e1 = o.pts[o.pts.length - 1];
    if (Math.hypot(e0[0] - P[0], e0[1] - P[1]) < h + 2.5 || Math.hypot(e1[0] - P[0], e1[1] - P[1]) < h + 2.5) return false;
    for (let i = 1; i < o.pts.length; i++) {
      const [ax, az] = o.pts[i - 1], [bx, bz] = o.pts[i], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
      const t = Math.max(0, Math.min(1, ((P[0] - ax) * ex + (P[1] - az) * ez) / LL));
      if (Math.hypot(P[0] - ax - ex * t, P[1] - az - ez * t) < h) return true;
    }
    return false;
  });
  // 횡단보도 줄: 차 방향(dx, dz)으로 길이 2 half, 폭 w 를 0.9m 간격으로 가로지르는 0.45m 흰 줄
  // yellow: 흰 줄 사이를 노랗게 (어린이보호구역 노란 횡단보도)
  const stripes = (px, pz, dx, dz, half, w, lift = LIFT.line, step = 0.9, yellow = false) => {
    const nx = -dz, nz = dx;
    for (let k = -w / 2 + 0.6; k <= w / 2 - 0.5; k += step) {
      for (const [kk, col, hw] of yellow && k + step <= w / 2 - 0.5 + 1e-6 ? [[k, C.paint, 0.225], [k + step / 2, C.yellow, step / 2 - 0.225]] : [[k, C.paint, 0.225]]) {
        const cx = px + nx * kk, cz = pz + nz * kk;
        for (const [s0, s1] of [[-half, 0], [0, half]]) {
          lines.drape([[s0, -hw], [s1, -hw], [s1, hw], [s0, hw]].map(([s, t]) => [cx + dx * s + nx * t, cz + dz * s + nz * t]), lift, col, NONE);
        }
      }
    }
  };
  let crossings = 0;
  for (const cr of cars) {
    const w = widthOf(cr), cb = bb(cr.pts);
    walks.forEach((wk, wi) => {
      const wb = wbs[wi];
      if (wb[1] < cb[0] || wb[0] > cb[1] || wb[3] < cb[2] || wb[2] > cb[3]) return;
      for (let i = 1; i < cr.pts.length; i++) for (let j = 1; j < wk.pts.length; j++) {
        const X = segX(cr.pts[i - 1], cr.pts[i], wk.pts[j - 1], wk.pts[j]);
        if (!X) continue;
        let P = X.p;
        // 이미 그은 횡단보도 8m 안이면 건너뛴다. 오가는 차도를 따로 그린 큰길의 짝(lanes.js)은 저마다 긋는다 (한쪽 차도에만 횡단보도가 생기지 않게)
        if (done.some((q) => Math.hypot(q[0] - P[0], q[1] - P[1]) < 8 && !(cr.pair && q.pair === cr.pair && q.road !== cr))) continue;
        if (lotR.on(P[0], P[1]) || filR.on(P[0], P[1]) || throughOther(cr, P) || NO_ZEBRA.some(([x, z, r]) => Math.hypot(P[0] - x, P[1] - z) < r)) continue;
        const [ax, az] = cr.pts[i - 1], [bx, bz] = cr.pts[i], L = Math.hypot(bx - ax, bz - az) || 1;
        let dx = (bx - ax) / L, dz = (bz - az) / L;
        // 짝 차도의 같은 보도 횡단보도는 먼저 그은 쪽과 방향·길 방향 자리를 맞춘다: 짝 차도 선이 횡단보도 언저리에서 저마다 조금 꺾여 (4~7°)
        // 두 반쪽 줄무늬가 서로 돌아 가운데에서 1.5m 남짓 계단처럼 어긋났다 (서울시립대로 (-704,247): 항공사진은 두 차도를 곧게 가로지르는 한 줄)
        const mate = cr.pair && done.find((q) => q.pair === cr.pair && q.road !== cr && q.wi === wi && Math.hypot(q[0] - P[0], q[1] - P[1]) < 16);
        if (mate) { const sg = Math.sign(dx * mate.dx + dz * mate.dz) || 1; dx = mate.dx * sg; dz = mate.dz * sg; const t = (P[0] - mate[0]) * dx + (P[1] - mate[1]) * dz; P = [P[0] - dx * t, P[1] - dz * t]; }
        const nx = -dz, nz = dx;
        done.push(Object.assign([P[0], P[1]], { pair: cr.pair, road: cr, wi, dx, dz })); crossings++;
        const half = wk.xw || (cr.t === 'secondary' ? 2.0 : 1.5); // 줄 길이의 절반 (xw: 사진으로 잰 횡단보도 폭의 절반, hqplaza.js)
        zebra.push({ x: P[0], z: P[1], dx, dz, half, w, curb: hasCurb(cr) });
        // 정지선: 큰길 횡단보도 앞 2m, 다가오는 쪽 차로를 가로지르는 굵은 흰 실선 (폭 0.45m). 교차로 안(다른 차도 위)이면 두지 않는다
        const sg = cr.lw ? { key: wi + 1, x: P[0], z: P[1], dx, dz, nx, nz, half, w, road: cr, med: !!cr.med, right: w / 2, left: -w / 2, stops: [] } : null;
        if (sg) { signals.push(sg); for (const sp of stopSpans(cr)) sg.stops.push({ ...sp, sx: P[0] - dx * sp.dir * (half + 2.2), sz: P[1] - dz * sp.dir * (half + 2.2) }); }
        stripes(P[0], P[1], dx, dz, half, w);
      }
    });
  }
  for (const c of XWALKS) { zebra.push(c); stripes(c.x, c.z, c.dx, c.dz, c.half, c.w, c.lift, c.step, c.yellow); }
  for (const m of ROAD_MARKS) {
    if (m.yline || m.ybox || m.gl) continue;
    const L = Math.hypot(m.dx, m.dz), dx = m.dx / L, dz = m.dz / L, nx = -dz, nz = dx;
    const at = (s, t) => [m.x + dx * s + nx * t, m.z + dz * s + nz * t];
    if (m.arrow) {
      const h = m.len / 2, hd = m.len * 0.37;
      lines.drape([at(-h, -0.15), at(h - hd + 0.1, -0.15), at(h - hd + 0.1, 0.15), at(-h, 0.15)], LIFT.line, C.paint, NONE); // 화살대
      lines.drape([at(h - hd, -m.hw), at(h, 0), at(h - hd, m.hw)], LIFT.line, C.paint, NONE); // 화살촉
    }
    if (m.stop) lines.drape([at(-0.225, m.o0), at(0.225, m.o0), at(0.225, m.o1), at(-0.225, m.o1)], LIFT.line, C.paint, NONE);
  }
  {
    const YB = ROAD_MARKS.filter((m) => m.ybox).map((m) => m.ybox);
    for (const m of ROAD_MARKS) if (m.gl) {
      const S = resample(m.gl, 0.3), hw = (m.w || 0.15) / 2;
      const keep = (a, b) => (m.free || YB.some((P) => pointInPoly((a.x + b.x) / 2, (a.z + b.z) / 2, P))) && (!m.dash || ((a.s + b.s) / 2) % (m.dash[0] + m.dash[1]) < m.dash[0]);
      lines.strip(S, -hw, hw, LIFT.line, m.col === 'pink' ? C.pink : C.paint, NONE, keep);
    }
  }
  for (const m of ROAD_MARKS) if (m.ybox) {
    const P = m.ybox, cx = P.reduce((t, p) => t + p[0], 0) / P.length, cz = P.reduce((t, p) => t + p[1], 0) / P.length;
    const col = m.col === 'paint' ? C.paint : C.yellow, lift = m.col === 'paint' ? LIFT.line : LIFT.lineY;
    for (let k = 0; k < P.length; k++) {
      const a = P[k], b = P[(k + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
      const sg = (-tz * (cx - a[0]) + tx * (cz - a[1])) > 0 ? 1 : -1, nx = -tz * sg, nz = tx * sg; // 안쪽 법선
      const at = (u, o) => [a[0] + tx * u + nx * o, a[1] + tz * u + nz * o];
      for (let u = 0.3; u + 0.75 <= L - 0.3; u += 0.55) lines.drape([at(u, -0.3), at(u + 0.15, -0.3), at(u + 0.75, 0.3), at(u + 0.6, 0.3)], lift, col, NONE);
    }
  }
  for (const m of ROAD_MARKS) if (m.yline) {
    const S = resample(m.yline, 1);
    lines.strip(S, -0.27, -0.12, LIFT.lineY, C.yellow, NONE);
    lines.strip(S, 0.12, 0.27, LIFT.lineY, C.yellow, NONE);
  }
  // 노면 속도 글씨 (ROAD_TEXT): 항공사진(V-World z19)에서 본 흰 "50". at 에 가장 가까운 차도(차로가 있는 길)의 가까운 차로 가운데로 옮기고,
  // 그 차로로 가는 차에서 바로 읽히게 (글자 위가 가는 쪽, 첫 글자가 왼쪽). 글자는 가는 쪽으로 긴 꼴 (폭 0.6m, 길이 3m, 획 0.2m)
  {
    const GW = 0.6, GL = 3.0, GAP = 0.3, SW = 0.2, R = GW / 2;
    const arc = (cu, cv, a0, a1, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cu + Math.cos(a) * R, cv + Math.sin(a) * R]; });
    const PI = Math.PI;
    // 글자 획 (u: 왼쪽 0 → 오른쪽 GW, v: 차 쪽 0 → 먼 쪽 GL)
    const GLYPH = {
      0: [[...arc(R, GL - R, 0, PI), ...arc(R, R, PI, 2 * PI), [GW, GL - R]]],
      5: [[[GW, GL], [0, GL], [0, GL * 0.56], [GW - R, GL * 0.56], ...arc(GW - R, GL * 0.56 - R, PI / 2, 0), [GW, R], ...arc(GW - R, R, 0, -PI / 2), [0.1, 0]]],
      3: [[[0, GL], [GW - R, GL], ...arc(GW - R, GL - R, PI / 2, 0), [GW, GL * 0.5 + R], ...arc(GW - R, GL * 0.5 + R, 0, -PI / 2), [0.15, GL * 0.5]],
        [[GW - R, GL * 0.5], ...arc(GW - R, GL * 0.5 - R, PI / 2, 0), [GW, R], ...arc(GW - R, R, 0, -PI / 2), [0, 0]]],
    };
    for (const T of ROAD_TEXT) {
      let best = null;
      for (const r of data.roads) {
        if (r.area || !car[r.t] || !r.lw || r.pts.length < 2) continue;
        for (let i = 1; i < r.pts.length; i++) {
          const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
          if (L < 1e-6) continue;
          const t = Math.max(0, Math.min(1, ((T.at[0] - ax) * ex + (T.at[1] - az) * ez) / (L * L))), qx = ax + ex * t, qz = az + ez * t, d = Math.hypot(T.at[0] - qx, T.at[1] - qz);
          if (d > r.w / 2 + 1) continue;
          const dx = ex / L, dz = ez / L, o = (T.at[0] - qx) * -dz + (T.at[1] - qz) * dx;
          const sg = r.oneway || r.med ? 1 : Math.sign(o) || 1, n = r.oneway || r.med ? r.lanes : Math.max(1, Math.floor(r.lanes / 2));
          for (let k = 0; k < n; k++) { const off = sg * laneOffset(r, k), e = Math.abs(off - o); if (!best || e < best.e) best = { e, x: qx - dz * off, z: qz + dx * off, tx: dx * sg, tz: dz * sg, at: T.all ? Array.from({ length: n }, (_, j) => sg * laneOffset(r, j)).map((f) => [qx - dz * f, qz + dx * f]) : null }; }
        }
      }
      if (!best || best.e > 2.5) continue;
      const { tx, tz } = best, nx = -tz, nz = tx, total = T.text.length * GW + (T.text.length - 1) * GAP;
      for (const [cx, cz] of best.at || [[best.x, best.z]]) [...T.text].forEach((ch, i) => {
        const u0 = -total / 2 + i * (GW + GAP);
        for (const line of GLYPH[ch] || []) for (let j = 1; j < line.length; j++) {
          const P = (u, v) => [cx + nx * (u0 + u) + tx * (v - GL / 2), cz + nz * (u0 + u) + tz * (v - GL / 2)];
          const [ua, va] = line[j - 1], [ub, vb] = line[j], l = Math.hypot(ub - ua, vb - va) || 1e-6, su = (ub - ua) / l * SW / 2, sv = (vb - va) / l * SW / 2;
          lines.drape([P(ua - su + sv, va - sv - su), P(ub + su + sv, vb + sv - su), P(ub + su - sv, vb + sv + su), P(ua - su - sv, va - sv + su)], LIFT.line, C.paint, NONE);
        }
      });
    }
  }

  // 정지선: 교차로 무리를 매긴 뒤(signals.js), 교차로로 들어오는 쪽에만. 선 위 다섯 점 가운데 셋 넘게 다른 차도 위면 교차로 안이라 두지 않는다
  groupSignals(signals);
  for (const sg of signals) for (const sp of sg.stops) {
    if (sp.exit) continue;
    const { x: px, z: pz, dx, dz, nx, nz, half, road: cr } = sg;
    const s0 = -sp.dir * (half + 2.0), s1 = -sp.dir * (half + 2.45);
    const at = (s, t) => [px + dx * s + nx * t, pz + dz * s + nz * t];
    let covered = 0;
    for (let q = 0; q < 5; q++) if (carC.other(...at((s0 + s1) / 2, sp.o0 + (sp.o1 - sp.o0) * (q + 0.5) / 5), idOf.get(cr))) covered++;
    if (covered >= 3) continue;
    lines.drape([at(s0, sp.o0), at(s1, sp.o0), at(s1, sp.o1), at(s0, sp.o1)], LIFT.line, C.paint, NONE);
  }
  // 횡단보도 예고 마름모: 흰 마름모 테두리 (길이 4.3m, 폭 1.4m, 선 0.2m). 항공사진에서 본 자리만 (아래 DIAMONDS_SEEN)
  {
    const walkTo = (pts, x, z) => { let best = null, acc = 0; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez) || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (L * L))), d = Math.hypot(x - ax - ex * t, z - az - ez * t); if (!best || d < best.d) best = { d, s: acc + t * L }; acc += L; } return best.s; };
    const pointAt = (pts, s) => { if (s < 0) return null; let acc = 0; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az); if (L > 1e-6 && acc + L >= s) { const t = (s - acc) / L; return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / L, dz: (bz - az) / L }; } acc += L; } return null; };
    const diamond = (cx, cz, ux, uz) => {
      const vx = -uz, vz = ux, Q = [[cx + ux * 2.15, cz + uz * 2.15], [cx + vx * 0.7, cz + vz * 0.7], [cx - ux * 2.15, cz - uz * 2.15], [cx - vx * 0.7, cz - vz * 0.7]];
      for (let k = 0; k < 4; k++) {
        const a = Q[k], b = Q[(k + 1) % 4], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez), ox = -ez / l * 0.1, oz = ex / l * 0.1;
        lines.drape([[a[0] - ox, a[1] - oz], [b[0] - ox, b[1] - oz], [b[0] + ox, b[1] + oz], [a[0] + ox, a[1] + oz]], LIFT.line, C.paint, NONE);
      }
    };
    const onZ = (x, z) => zebra.some((c) => { const ex = x - c.x, ez = z - c.z; return Math.abs(ex * c.dx + ez * c.dz) < c.half + 4 && Math.abs(-ex * c.dz + ez * c.dx) < c.w / 2 + 1; });
    // 27m 앞이 길 조각 밖이면 그 끝에 곧게 이어지는 같은 이름 조각으로 (예전에는 빠졌다)
    // 길이는 길마다 한 번만 (마름모 찾기가 같은 길을 수백 번 물어 로딩이 1초 가까이 늘었다)
    const lenMemo = new WeakMap();
    const lenOf = (P) => { let L = lenMemo.get(P); if (L === undefined) { L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); lenMemo.set(P, L); } return L; };
    const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.6;
    let carByName = null, carAll = null;
    const along = (r, sAt, flip, depth = 0) => {
      const L = lenOf(r.pts);
      if (sAt >= 0 && sAt <= L) { const p = pointAt(r.pts, sAt); return p && { p, r, flip }; }
      if (depth > 3) return null;
      const end = sAt < 0 ? r.pts[0] : r.pts[r.pts.length - 1], over = sAt < 0 ? -sAt : sAt - L;
      const e = sAt < 0 ? pointAt(r.pts, 0) : pointAt(r.pts, Math.max(0, L - 0.01)); if (!e) return null;
      if (!carByName) { // 이름별 차도 목록 (처음 물을 때 한 번, 원래 순서대로)
        carByName = new Map(); carAll = [];
        for (const q of data.roads) { if (q.area || !car[q.t] || q.pts.length < 2) continue; carAll.push(q); if (!carByName.has(q.name)) carByName.set(q.name, []); carByName.get(q.name).push(q); }
      }
      for (const q of r.name ? carByName.get(r.name) || [] : carAll) {
        if (q === r) continue;
        if (!near(q.pts[0], end) && !near(q.pts[q.pts.length - 1], end)) continue;
        const Lq = lenOf(q.pts);
        // q 의 어느 끝이 맞닿고, 그 끝에서의 방향이 r 과 곧게 이어지는지 (r 의 앞쪽으로 갈 때 q 도 같은 쪽)
        if (near(q.pts[q.pts.length - 1], end) && sAt < 0) { const g = pointAt(q.pts, Math.max(0, Lq - 0.01)); if (g && g.dx * e.dx + g.dz * e.dz > 0.8) return along(q, Lq - over, flip, depth + 1); }
        if (near(q.pts[0], end) && sAt > L) { const g = pointAt(q.pts, 0); if (g && g.dx * e.dx + g.dz * e.dz > 0.8) return along(q, over, flip, depth + 1); }
        if (near(q.pts[0], end) && sAt < 0) { const g = pointAt(q.pts, 0); if (g && g.dx * e.dx + g.dz * e.dz < -0.8) return along(q, over, !flip, depth + 1); }
        if (near(q.pts[q.pts.length - 1], end) && sAt > L) { const g = pointAt(q.pts, Math.max(0, Lq - 0.01)); if (g && g.dx * e.dx + g.dz * e.dz < -0.8) return along(q, Lq - over, !flip, depth + 1); }
      }
      return null;
    };
    // 항공사진(V-World z19)에서 본 마름모 줄만 긋는다. at = 본 마름모 하나의 자리. 신호 횡단보도로 들어오는 쪽마다 d 8 ~ 90m 를 0.5m 씩 훑어
    // 차로 마름모 자리 가운데 at 에 가장 가까운 것(3m 안)을 찾고, 그 d 에서 모든 차로(버스 차로 포함)에 하나씩.
    // 2026-12-11: 예전에는 모든 신호 횡단보도 27m 앞에 그었는데, 44곳을 항공으로 훑으니 보이는 곳 대부분은 그 자리에 마름모가 없었고
    // (그늘·차에 가린 곳 빼고), 있는 곳도 자리가 달랐다 (처음 근거로 삼은 세 곳도 지금 게임 줄과 어긋남). scratchpad dsheet0/1.jpg
    // 본 곳 가운데 (-1151,224) 청량리역 서쪽 넷은 게임 건물 지붕 밑(지도 서쪽 끝), (-857.5,-331) 둘은 게임에 신호 횡단보도가 없어 뺐다
    const DIAMONDS_SEEN = [
      { at: [2.0, -693.9] },      // 망우로 회기역 남쪽 횡단보도 동쪽 (서쪽으로 가는 차로), 마름모 셋, 횡단보도 가운데에서 60m 남짓
      { at: [-97.5, -644.9] },    // 같은 횡단보도 서쪽 (동쪽으로 가는 차로), 건물 그늘 속 넷 (밝기 늘려 봄)
      { at: [-748.5, -215.0] },   // 왕산로 (-755,-209) 둘레, 둘 보임 (하나는 차에 가린 듯) + 그 앞 "50" 글씨 셋
      { at: [-816.0, -128.8] },   // 왕산로, 셋
      { at: [-168.2, -636.4] },   // 망우로, 둘
      // 서울시립대로 남쪽으로 가는 두 차로, 둘 ((-675.9,188.8), (-673.5,190.8)). 앞 신호 횡단보도 (-709,244) 까지 63m 인데 게임에선 그 사이 길이
      //   신호 길과 다른 토막이라 위 찾기로 못 닿음 → free: 가까운 차로가 있는 차도에 바로 (차로 가운데로)
      { at: [-674.7, 189.8], free: true },
      // 신호 횡단보도 앞 15 ~ 88m 를 길 따라 펼친 항공 띠에서 마름모 꼴 찾기 (2026-12-11, 31곳) → 본 줄. 모두 free (가까운 차로에 바로)
      // 제기로, 앞 신호 (-823,-316) 37m, 둘 보임 (예전엔 신호 길 토막 밖이라 뺐던 것). 남쪽 골목 들머리 앞이라 게임은 골목 선이 큰길 가운데까지
      //   들어와 겹침 → force: 다른 차도 위여도 그림 (항공도 들머리 앞 차로에 그려 있음)
      { at: [-857.7, -327.9], free: true, force: true },
      { at: [-463.6, -636.7], free: true }, // 이문로, 셋, 앞 신호 (-509,-579) 73m
      { at: [-315.5, 310.4], free: true },  // 전농로 어린이보호구역 '30' 원 사이, 하나 보임
      { at: [-772.3, -314.3], free: true }, // 제기로, 하나 보임 (옆 차로는 차에 가림)
      { at: [-663.0, -249.0], free: true, only: [[-662.1, -250.5], [-663.9, -247.4]] }, // 전농로, 둘 (바깥 차로는 비어 보임)
      { at: [-386.8, 203.1], free: true },  // 전농로, 둘
      { at: [-821.0, 417.2], free: true }, { at: [-810.4, 415.9], free: true }, // 서울시립대로 빗금 분리대 양쪽 (서쪽 둘, 동쪽 하나)
      { at: [-751.8, 327.4], free: true }, { at: [-758.8, 323.2], free: true }, // 서울시립대로 빗금 분리대 양쪽 (둘, 하나)
      // 같은 훑기, 길 그래프가 끊긴 곳은 마지막 방향으로 곧게 이어 봄
      { at: [-309.6, -557.1], free: true }, // 망우로, 셋 (앞 신호 (-240,-596) 80m)
      { at: [17.0, -689.5], free: true, force: true }, // 망우로 회기역 남쪽, 동쪽으로 가는 차로 셋 (앞 신호 (77.6,-711.3) 64m). 게임은 여기서 갈라진 길과 하나 된 길이 겹침 → force
      { at: [-896.3, -30.6], free: true },
      // 청량리역 고가 동쪽 가는 차로 안쪽 둘 (항공 (-895.7,149.3)/(-894.1,152.0): 판 위라 북쪽으로 4m 밀린 것을 되돌림, 앞 횡단보도 (-857,171) 45m)
      { at: [-898.5, 154.0], free: true, only: [[-897.7, 152.7], [-899.3, 155.3]] },  // 왕산로, 셋 (앞 신호 (-848,-85.5) 73m)
      // 청량리역 고가 서쪽으로 가는 두 차로, 둘 (항공 (-791.8,206.5)/(-793.3,209.0) → 고가 둘레는 항공이 3m 북쪽이라 되돌림). 정지선 (-818.4,194.7) 30m 앞, 두 마름모 가운데가 정지선 가운데 줄에 놓인다
      { at: [-791.8, 209.5], free: true },
    ];
    const laneN = (cr) => (cr.oneway || cr.med ? cr.lanes : Math.max(1, Math.floor(cr.lanes / 2)));
    const lanePt = (h, dir, k) => { const off = (h.flip ? -dir : dir) * laneOffset(h.r, k); return [h.p.x - h.p.dz * off, h.p.z + h.p.dx * off]; };
    for (const E of DIAMONDS_SEEN) {
      let best = null;
      for (const sg of signals) {
        if (Math.hypot(sg.x - E.at[0], sg.z - E.at[1]) > 110) continue;
        const s0 = walkTo(sg.road.pts, sg.x, sg.z);
        for (const sp of sg.stops) {
          if (sp.exit) continue;
          for (let d = 8; d <= 90; d += 0.5) {
            const h = along(sg.road, s0 - sp.dir * (sg.half + d), false);
            if (!h) continue;
            for (let k = 0; k < laneN(h.r); k++) { const [x, z] = lanePt(h, sp.dir, k), e = Math.hypot(x - E.at[0], z - E.at[1]); if (!best || e < best.e) best = { e, h, dir: sp.dir }; }
          }
        }
      }
      if (E.free && (!best || best.e > 3)) {
        // 신호 길과 이어지지 않은 토막: at 에 가장 가까운 차로 가진 차도, 일방·분리대 길이면 길 방향, 아니면 at 쪽 차로들
        best = null;
        for (const r of roads) {
          if (!car[r.t] || !r.lw) continue;
          for (let i = 1; i < r.pts.length; i++) {
            const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
            if (L < 1e-6) continue;
            const t = Math.max(0, Math.min(1, ((E.at[0] - ax) * ex + (E.at[1] - az) * ez) / (L * L))), qx = ax + ex * t, qz = az + ez * t;
            if (Math.hypot(E.at[0] - qx, E.at[1] - qz) > r.w / 2 + 1) continue;
            const h = { r, p: { x: qx, z: qz, dx: ex / L, dz: ez / L }, flip: false }, o = (E.at[0] - qx) * -h.p.dz + (E.at[1] - qz) * h.p.dx;
            const dir = r.oneway ? 1 : Math.sign(o) || 1; // 분리대 길(med)도 양방향: at 쪽
            for (let k = 0; k < laneN(r); k++) { const [x, z] = lanePt(h, dir, k), e = Math.hypot(x - E.at[0], z - E.at[1]); if (!best || e < best.e) best = { e, h, dir }; }
          }
        }
      }
      if (!best || best.e > 3) continue;
      const { h, dir } = best, { p, r: cr } = h;
      for (let k = 0; k < laneN(cr); k++) {
        const [x, z] = lanePt(h, dir, k);
        if ((!E.force && carC.other(x, z, idOf.get(cr))) || onZ(x, z) || lotR.on(x, z)) continue;
        if (E.only && !E.only.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < 2)) continue; // 본 차로만 (빈 차로가 보이는 곳)
        diamond(x, z, p.dx, p.dz); diamonds.push([+x.toFixed(1), +z.toFixed(1)]);
      }
    }
  }

  for (const T of TINTS) {
    const S = resample(T.pts, 1), L = S[S.length - 1].s;
    lines.strip(S, -T.w / 2, T.w / 2, LIFT.tint, C[T.col], T.pat === 'brick' ? BRICK : ASPH, (a, b) => a.s >= (T.from || 0) && b.s <= L - (T.to || 0));
  }

  // 4) 차선: 교차로(다른 차도 위), 모서리, 주차장 안, 횡단보도는 비운다
  const onZebra = (x, z) => zebra.some((c) => { const ex = x - c.x, ez = z - c.z, a = ex * c.dx + ez * c.dz, b = -ex * c.dz + ez * c.dx; return Math.abs(a) < c.half + 0.9 && Math.abs(b) < c.w / 2 + 0.6; });
  const dashed = (len, gap) => (a, b) => ((a.s + b.s) / 2) % (len + gap) < len;
  // 정차금지 노란 테두리(ROAD_MARKS ybox) 안은 차선을 긋지 않는다 (항공사진: 테두리 안엔 가운데선·차선 없이 갈림 길잡이 점선만)
  const YBOX = ROAD_MARKS.filter((m) => m.ybox).map((m) => m.ybox), inYBox = (x, z) => YBOX.some((P) => pointInPoly(x, z, P));
  for (const r of roads) {
    if (!car[r.t] || aisle(r)) continue;
    const w = widthOf(r), campus = campusOf.get(r), id = idOf.get(r);
    const S = resample(r.pts, step);
    const L = S.length ? S[S.length - 1].s : 0;
    if (L < 6) continue;
    const clear = (o) => (a, b) => { const [mx, mz] = midOf(a, b, o); return a.s > 3 && b.s < L - 3 && !carC.other(mx, mz, id) && !lotR.on(mx, mz) && !filR.on(mx, mz) && !onZebra(mx, mz) && !inYBox(mx, mz); };
    const both = (f, g) => (a, b) => f(a, b) && g(a, b);
    if (r.lw && (r.t === 'secondary' || r.t === 'secondary_link' || r.t === 'tertiary' || r.yl)) { // yl: 판 위 일방 차도 (lanes.js DECK_LANES)
      // 큰길: 차로 수와 우측통행에 맞춘 선 (lanes.js). 왕복은 가운데 노란 겹선, 오가는 차도를 따로 그린 짝은 저마다 왼쪽 가에 노란 실선
      // 짝 사이 거리는 길을 따라 조금씩 달라서, 가운데 노란 실선은 점마다 짝까지 거리를 두 차도 med 비로 나눈 자리에 둔다
      // (두 선이 포개져 노란 겹선이 되게). 예전에는 거리의 절반이라, 차로 수가 다른 짝(전농로 다리 동쪽 3 · 서쪽 5)은
      // 두 노란 선이 1.3m 벌어져 홑선 두 줄로 보였다
      const mates = r.med ? roads.filter((o) => o !== r && o.pair === r.pair) : [];
      if (mates.length) {
        const raw = S.map((p) => {
          let d = Infinity, dm = r.med;
          for (const o of mates) for (let i = 1; i < o.pts.length; i++) {
            const [ax, az] = o.pts[i - 1], [bx, bz] = o.pts[i], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
            if (ex * p.dx + ez * p.dz > -0.9 * Math.sqrt(LL)) continue; // 마주 달리는 토막만 (같은 쪽으로 이어지는 조각은 이음매에서 거리 0 이라 노란 선이 꺾였다)
            const t = Math.max(0, Math.min(1, ((p.x - ax) * ex + (p.z - az) * ez) / LL));
            const di = Math.hypot(p.x - ax - ex * t, p.z - az - ez * t);
            if (di < d) { d = di; dm = o.med || r.med; }
          }
          return Math.max(r.med - 1.5, 0.4, Math.min(r.med + 0.2, d * r.med / (r.med + dm)));
        });
        S.forEach((p, k) => { let t = 0, n = 0; for (let j = Math.max(0, k - 4); j <= Math.min(S.length - 1, k + 4); j++) { t += raw[j]; n++; } p.hm = t / n; }); // 길을 따라 고르게
      }
      const half = (p) => p.hm ?? r.med;
      for (const m of laneMarks(r)) {
        const keep = m.dash ? both(clear(m.o), dashed(...m.dash)) : clear(m.o);
        const o0 = m.median ? (p) => -half(p) + 0.075 : m.o0, o1 = m.median ? (p) => -half(p) + 0.225 : m.o1;
        lines.strip(S, o0, o1, m.color === 'yellow' ? LIFT.lineY : m.color === 'blue' ? LIFT.lineB : LIFT.line, m.color === 'yellow' ? C.yellow : m.color === 'blue' ? C.blue : C.paint, NONE, keep);
      }
      if (r.gap && r.gapDraw && r.med) {
        // 빗금 안전지대 (lanes.js MEDIANS): 두 차도 가의 노란 실선(위 median 선) 사이에 45° 노란 빗금 2.5m 마다, 양 끝 가로 노란 선.
        // 횡단보도·옆길과 겹치는 빗금은 뺀다
        const G = r.gap, oL = -w / 2, oR = -w / 2 - G;
        const at = (s, o) => { let k = 0; while (k < S.length - 2 && S[k + 1].s < s) k++; const a = S[k], b = S[k + 1], t = (s - a.s) / ((b.s - a.s) || 1); return [a.x + (b.x - a.x) * t + a.nx * o, a.z + (b.z - a.z) * t + a.nz * o]; };
        const free = (s) => { const [cx, cz] = at(s, (oL + oR) / 2); return !onZebra(cx, cz) && !carC.other(cx, cz, id); };
        for (let s0 = 1; s0 + G + 0.45 < L - 1; s0 += 2.5) if (free(s0 + G / 2) && free(s0) && free(s0 + G)) lines.drape([at(s0, oL), at(s0 + 0.45, oL), at(s0 + G + 0.45, oR), at(s0 + G, oR)], LIFT.lineY, C.yellow, NONE);
        for (const s0 of [0.3, L - 0.45]) if (free(s0)) lines.drape([at(s0, oL), at(s0 + 0.15, oL), at(s0 + 0.15, oR), at(s0, oR)], LIFT.lineY, C.yellow, NONE);
      }
    } else if (r.lanes === 2) {
      // 왕복 2차로 (gates.js: 정문 진입로, 100주년기념관 동쪽 길): 가운데 노란 홑 실선, 양쪽 연석 옆 노란 실선 (주정차 금지).
      // 위키미디어 '100주년기념관.jpg'(2026-05) 확대: 두 길 모두 가운데 노란 선은 하나 (진입로는 섬 머리에서만 두 갈래로 벌어진다),
      // 양쪽 연석 옆에 노란 실선. 동대문구청 360도 사진 1 (동문탑 갈림목)에서 본 진입로 동쪽 끝도 같다 (예전에는 노란 겹선으로 그렸다)
      lines.strip(S, -0.075, 0.075, LIFT.lineY, C.yellow, NONE, clear(0));
      for (const side of [-1, 1]) { const eo = side * (w / 2 - 0.35), e1 = eo + side * 0.15; lines.strip(S, Math.min(eo, e1), Math.max(eo, e1), LIFT.lineY, C.yellow, NONE, clear(eo)); }
    } else if (r.oneway) {
      // 일방통행 (캠퍼스 순환로, 정문 회전 교차로, 통제기 섬 양옆): 중앙선 없이 차로 가운데 흰 직진 화살표.
      // 항공사진: 전농관 남쪽 순환로에 노란 선이 없고 흰 화살표 표시가 보인다 (OSM oneway=yes, 사용자 2026-12 확인)
      // 양쪽 가장자리 흰 실선 (캠퍼스맵 26번 사진 2: 온실 앞 순환로, 항공사진 전농관 남쪽)
      if (campus) for (const side of [-1, 1]) {
        if (side < 0 && r.cl) continue; // 왼쪽 가는 ROAD_MARKS 노란 가운데선 (정문 안 진입로)
        const eo = side * (w / 2 - 0.4);
        lines.strip(S, Math.min(eo, eo + side * 0.12), Math.max(eo, eo + side * 0.12), LIFT.line, C.paint, NONE, clear(eo));
      }
      if (campus && L > 24) {
        const ok = clear(0);
        for (let s0 = 12; s0 + 4.5 < L - 6; s0 += 40) {
          let k = 0;
          while (k < S.length - 1 && S[k].s < s0) k++;
          let j = k;
          while (j < S.length - 1 && S[j].s < s0 + 4) j++;
          let free = k > 0;
          for (let q = k; q < j && free; q++) free = ok(S[q], S[q + 1]);
          if (!free) continue;
          const p = S[k], q = S[j], dx = (q.x - p.x) / (q.s - p.s || 1), dz = (q.z - p.z) / (q.s - p.s || 1), nx = -dz, nz = dx;
          const at = (s, t) => [p.x + dx * s + nx * t, p.z + dz * s + nz * t];
          lines.drape([at(0, -0.15), at(2.6, -0.15), at(2.6, 0.15), at(0, 0.15)], LIFT.line, C.paint, NONE); // 화살대
          lines.drape([at(2.5, -0.55), at(4, 0), at(2.5, 0.55)], LIFT.line, C.paint, NONE);                    // 화살촉
        }
      }
    } else if (r.lines === 'alley') {
      // 좁은 골목 (전농관 북쪽, 캠퍼스맵 1번 사진 1): 양쪽 연석 앞 노란 실선(세우지 말라는 선), 가운데 흰 점선
      for (const side of [-1, 1]) {
        const eo = side * (w / 2 - 0.3);
        lines.strip(S, Math.min(eo, eo + side * 0.12), Math.max(eo, eo + side * 0.12), LIFT.lineY, C.yellow, NONE, clear(eo));
      }
      lines.strip(S, -0.06, 0.06, LIFT.line, C.paint, NONE, both(clear(0), dashed(2, 4)));
    } else if (campus && r.t === 'service' || campus && r.t === 'residential') {
      lines.strip(S, -0.075, 0.075, LIFT.lineY, C.yellow, NONE, both(clear(0), dashed(4, 3)));
    }
  }

  // 5) 주차 칸: 통로 양옆에 직각으로, 통로 없는 주차장은 가장자리를 따라. 흰 선은 양옆과 뒤
  const stalls = [], SW = 2.5, SD = 5.0;
  // 이미 그은 칸과 겹치는지: 칸 네모끼리 (분리축). 가운데 거리만 보면 통로 칸과 가장자리 칸처럼 방향이 다른 두 줄이 포개진다
  const taken = new Map(), key = (i, j) => `${i},${j}`;
  const box = (cx, cz, ux, uz, nx, nz, sw = SW) => { const a = sw / 2 - 0.1, b = SD / 2 - 0.1; return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([p, q]) => [cx + ux * p + nx * q, cz + uz * p + nz * q]); };
  const apart = (A, B) => {
    for (const P of [A, B]) for (let i = 0; i < 4; i++) {
      const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % 4], ax = z0 - z1, az = x1 - x0;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, z] of A) { const d = x * ax + z * az; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
      for (const [x, z] of B) { const d = x * ax + z * az; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      if (a1 <= b0 || b1 <= a0) return true;
    }
    return false;
  };
  const near = (Bx, cx, cz) => { // 겹칠 수 있는 칸은 가운데가 5.4m 안: 6m 칸 이웃만 본다
    const i = Math.floor(cx / 6), j = Math.floor(cz / 6);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) for (const q of taken.get(key(i + di, j + dj)) || []) if (!apart(q, Bx)) return true;
    return false;
  };
  const lotOf = (x, z) => lots.find((a) => pointInPoly(x, z, a.pts));
  // 칸 하나: 통로 쪽 가장자리 가운데 (ox, oz), 통로 방향 (ux, uz), 안쪽 방향 (nx, nz), 폭 sw (lots.js 줄은 항공사진 칸 폭, 2.3m 인 곳도 있다)
  const tryStall = (ox, oz, ux, uz, nx, nz, selfId, lot, sw = SW, fill) => {
    const P = (a, b) => [ox + ux * a + nx * b, oz + uz * a + nz * b];
    const cx = ox + nx * SD / 2, cz = oz + nz * SD / 2, Bx = box(cx, cz, ux, uz, nx, nz, sw);
    if (near(Bx, cx, cz)) return false;
    for (const [a, b] of [[-sw / 2 + 0.2, 0.3], [sw / 2 - 0.2, 0.3], [-sw / 2 + 0.2, SD - 0.3], [sw / 2 - 0.2, SD - 0.3], [0, SD / 2]]) {
      const [x, z] = P(a, b);
      if (lot ? !pointInPoly(x, z, lot.pts) : !lotR.on(x, z)) return false;
      if (isBlocked && isBlocked(x, z, 0.3)) return false;
      if (walkC.any(x, z) || areaR.on(x, z)) return false;
      // 손으로 정한 칸 줄(lot.rows)은 위성사진의 차 자리라, 경사로 끝이나 통로 모서리 차도 폭 여유에 걸려도 긋는다
      if (!lot?.rows && (selfId ? carC.other(x, z, selfId) : carC.any(x, z))) return false;
    }
    const lineQ = (a0, b0, a1, b1, t) => {
      const dx = a1 - a0, db = b1 - b0, L = Math.hypot(dx, db) || 1, pa = -db / L * t / 2, pb = dx / L * t / 2;
      const n = Math.max(1, Math.ceil(L / 2));
      for (let k = 0; k < n; k++) {
        const s0 = k / n, s1 = (k + 1) / n;
        lines.drape([[a0 + dx * s0 - pa, b0 + db * s0 - pb], [a0 + dx * s1 - pa, b0 + db * s1 - pb], [a0 + dx * s1 + pa, b0 + db * s1 + pb], [a0 + dx * s0 + pa, b0 + db * s0 + pb]]
          .map(([a, b]) => P(a, b)), LIFT.line, C.paint, NONE);
      }
    };
    lineQ(-sw / 2, 0.2, -sw / 2, SD, 0.12); lineQ(sw / 2, 0.2, sw / 2, SD, 0.12); lineQ(-sw / 2, SD - 0.06, sw / 2, SD - 0.06, 0.12);
    stalls.push({ x: cx, z: cz, ax: ux, az: uz, nx, nz, ...(fill !== undefined ? { fill } : {}) });
    const k = key(Math.floor(cx / 6), Math.floor(cz / 6)); if (!taken.has(k)) taken.set(k, []); taken.get(k).push(Bx);
    return true;
  };
  // 칸 줄을 정해 둔 주차장 (garage.js, lots.js): 그 줄대로만 긋는다
  for (const lot of lots) for (const R of lot.rows || []) {
    const w = R.w || SW;
    for (let k = 0; k < R.count; k++) {
      const t = w * (k + 0.5);
      tryStall(R.o[0] + R.u[0] * t, R.o[1] + R.u[1] * t, R.u[0], R.u[1], R.n[0], R.n[1], 0, lot, w, R.fill); // R.fill: 그 줄에 차가 선 비율 (항공사진)
    }
  }
  // 장애인 칸 (lots.js marks): 빗금 통로와 칸을 파랗게 칠하고 흰 테두리, 흰 빗금, 칸 가운데 흰 휠체어 그림. 차는 세우지 않는다.
  // 파란 칠은 흰 선보다 6mm 아래 (순환로 가장자리 실선이 지나가도 겹쳐 깨지지 않게)
  const BLUE = lin('#2b62a6'), LB = LIFT.line - 0.006;
  for (const lot of lots) for (const M of lot.marks || []) {
    const W = M.hatch + M.w;
    const P = ([a, b]) => [M.o[0] + M.u[0] * a + M.n[0] * b, M.o[1] + M.u[1] * a + M.n[1] * b];
    const put = (Q, lift, c) => lines.drape(Q.map(P), lift, c, NONE);
    const box = (a0, b0, a1, b1, lift, c) => put([[a0, b0], [a1, b0], [a1, b1], [a0, b1]], lift, c);
    // 칸 안 (0.06 ~ W - 0.06, 0.2 ~ SD) 으로 자르기
    const clipBox = (Q) => {
      for (const [k, lim, sg] of [[0, 0.06, 1], [0, W - 0.06, -1], [1, 0.2, 1], [1, SD, -1]]) {
        const out = [];
        for (let i = 0; i < Q.length; i++) {
          const a = Q[i], b = Q[(i + 1) % Q.length], fa = sg * (a[k] - lim), fb = sg * (b[k] - lim);
          if (fa >= 0) out.push(a);
          if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
        }
        Q = out; if (Q.length < 3) return null;
      }
      return Q;
    };
    box(0.06, 0.2, W - 0.06, SD, LB, BLUE);
    const T = 0.12;
    box(0, 0.2, T, SD, LIFT.line, C.paint); box(W - T, 0.2, W, SD, LIFT.line, C.paint);
    box(M.hatch - T / 2, 0.2, M.hatch + T / 2, SD, LIFT.line, C.paint); box(0, SD - T, W, SD, LIFT.line, C.paint);
    for (let b = -M.hatch; b < SD; b += 0.55) { const Q = clipBox([[0, b], [M.hatch, b + M.hatch], [M.hatch, b + M.hatch + 0.16], [0, b + 0.16]]); if (Q) put(Q, LIFT.line, C.paint); }
    // 휠체어: 바퀴 고리, 머리, 등과 앉은 자리, 다리 (칸 머리 쪽이 그림 위)
    const ca = M.hatch + M.w / 2, cb = SD / 2 - 0.2;
    for (let k = 0; k < 14; k++) {
      const t0 = (k / 14) * Math.PI * 2, t1 = ((k + 1) / 14) * Math.PI * 2, ring = (r, t) => [ca + 0.08 + Math.cos(t) * r, cb + Math.sin(t) * r];
      put([ring(0.38, t0), ring(0.38, t1), ring(0.5, t1), ring(0.5, t0)], LIFT.line, C.paint);
      put([[ca - 0.22, cb + 1.12], [ca - 0.22 + Math.cos(t0) * 0.13, cb + 1.12 + Math.sin(t0) * 0.13], [ca - 0.22 + Math.cos(t1) * 0.13, cb + 1.12 + Math.sin(t1) * 0.13]], LIFT.line, C.paint);
    }
    box(ca - 0.3, cb + 0.1, ca - 0.15, cb + 0.85, LIFT.line, C.paint);
    box(ca - 0.3, cb + 0.1, ca + 0.4, cb + 0.24, LIFT.line, C.paint);
    box(ca + 0.3, cb - 0.55, ca + 0.44, cb + 0.24, LIFT.line, C.paint);
    box(ca + 0.3, cb - 0.55, ca + 0.62, cb - 0.42, LIFT.line, C.paint);
  }
  for (const r of roads) {
    if (lotOf(...r.pts[Math.floor(r.pts.length / 2)])?.rows) continue;
    if (!aisle(r) && !(r.t === 'service' && lotOf(...r.pts[Math.floor(r.pts.length / 2)]))) continue;
    const w = widthOf(r), id = idOf.get(r), Q = straighten(r.pts, false);
    for (let i = 1; i < Q.length; i++) {
      const [ax, az] = Q[i - 1], [bx, bz] = Q[i], L = Math.hypot(bx - ax, bz - az);
      if (L < SW + 1) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      // 칸을 가운데로 모아 양 끝 여유를 같게
      const n = Math.floor((L - 1) / SW), t0 = (L - n * SW) / 2 + SW / 2;
      for (let t = t0, k = 0; k < n; t += SW, k++) {
        const x = ax + ux * t, z = az + uz * t;
        for (const sd of [-1, 1]) {
          const nx = -uz * sd, nz = ux * sd;
          if (lotOf(x + nx * (w / 2 + SD / 2), z + nz * (w / 2 + SD / 2))?.rows) continue; // 칸 줄을 정해 둔 주차장 안 (lots.js)
          tryStall(x + nx * (w / 2), z + nz * (w / 2), ux, uz, nx, nz, id, null);
        }
      }
    }
  }
  for (const lot of lots) {
    if (lot.rows) continue;
    const pts = lot.pts, Q = straighten(pts, true);
    for (let i = 0; i < Q.length; i++) {
      const [ax, az] = Q[i], [bx, bz] = Q[(i + 1) % Q.length], L = Math.hypot(bx - ax, bz - az);
      if (L < 2 * SW + 1.2) continue;  // 한 칸만 비스듬히 남는 짧은 가장자리는 두지 않는다
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      let nx = -uz, nz = ux;
      if (!pointInPoly((ax + bx) / 2 + nx * 0.6, (az + bz) / 2 + nz * 0.6, pts)) { nx = -nx; nz = -nz; }
      const n = Math.floor((L - 1.2) / SW), t0 = (L - n * SW) / 2 + SW / 2;
      for (let t = t0, k = 0; k < n; t += SW, k++) tryStall(ax + ux * t + nx * 0.4, az + uz * t + nz * 0.4, ux, uz, nx, nz, 0, lot);
    }
  }

  // 6) 틈 메우기: 포장 면 사이에 남은 폭 1.6m 이하 잔디 띠 (차도와 인도, 인도와 건물 둘레 포장 사이 …)는 옆 포장으로 메운다.
  //    실제로는 경계석에 보도가 바로 붙고 건물 둘레 포장이 보도까지 이어진다 (사용자 2026-12: 곳곳에 잔디가 삐져나옴)
  const gapFill = fillGaps(data, { roads, car, walkT, walkKind, K, widthOf, hasCurb, curbW, lots, islands: data.islands || [], fillets: filR, entrances, keepOut, inCampus });
  {
    const look = { [K.car]: [C.asphalt, ASPH], [K.white]: [C.white, SLAB], [K.brick]: [C.brick, BRICK], [K.slab]: [C.slab, SLAB], [K.apron]: [apronC, SLAB], [K.lot]: [C.lot, ASPH], [K.walk]: [C.walk, SLAB], [K.island]: [C.island, SLAB] };
    for (const [x0, z0, x1, z1, k] of gapFill.rects) base.drape([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], LIFT.fill, ...look[k]);
    for (let t = 0; t < gapFill.tris.length; t += 2) base.drape(gapFill.tris[t], LIFT.fill, ...look[gapFill.tris[t + 1]]);
  }

  const group = new THREE.Group();
  const add = (B, offset, order, name) => {
    const m = new THREE.Mesh(B.geometry(), pavedMaterial(paver, detail, opts, offset, snowU));
    m.receiveShadow = opts.shadows; m.renderOrder = order; m.name = name;
    group.add(m);
  };
  add(base, -1, 0, '면'); add(ground, -2, 0, '보도'); add(road, -3, 0, '차도'); add(lines, -5, 1, '선');
  // zebra, walkOn, carOn: 횡단보도 진입부 점자블록 (tactile.js)
  return { group, crossings, signals, diamonds, stalls, gapCells: gapFill.cells, fillets: filR, zebra, walkOn: (x, z) => walkC.any(x, z) || areaR.on(x, z), carOn: (x, z) => carC.any(x, z), tris: (ground.pos.length + road.pos.length + lines.pos.length + base.pos.length) / 9 };
}

// 포장 면 사이 얇은 잔디 띠 찾기 (0.25m 격자). 칸마다 바닥 종류를 칠하고, 잔디 칸에서 네 방향(가로, 세로, 두 대각)으로
// 양쪽이 모두 포장에 막히고 그 사이가 1.6m 이하이면 메운다. 메우는 색은 차도가 아닌 쪽 (건물 둘레 > 광장 > 인도 > 주차장).
// 차도 둘 사이는 0.75m 이하만 아스팔트로 (더 넓으면 일부러 둔 중앙 녹지). 꽃밭, 물, 잔디 단(keepOut) 은 건드리지 않는다.
// 포장 쪽으로 한 칸 더 깔아 칸 가장자리에 남는 잔디도 덮는다 (포장 밑이라 보이지 않는다).
function fillGaps(data, { roads, car, walkT, walkKind, K, widthOf, hasCurb, curbW, lots, islands, fillets, entrances, keepOut, inCampus }) {
  const R = 0.25, MAXW = 1.6, KEEP = 15, FIELD = 9; // FIELD: 운동장, 코트 (옆 틈은 메우되 그 색으로는 칠하지 않는다)
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
  for (const [x, z] of data.campus) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
  bx0 -= 4; bz0 -= 4; bx1 += 4; bz1 += 4;
  const NX = Math.ceil((bx1 - bx0) / R), NZ = Math.ceil((bz1 - bz0) / R), T = new Uint8Array(NX * NZ);
  const cx = (i) => bx0 + (i + 0.5) * R, cz = (j) => bz0 + (j + 0.5) * R;
  // 다각형 칠하기: 줄마다 경계와 만나는 점 사이 칸 (pad: 둘레를 따라 그만큼 굵은 선도)
  const poly = (pts, v, pad = 0) => {
    let c = 1e9, d = -1e9;
    for (const p of pts) { c = Math.min(c, p[1]); d = Math.max(d, p[1]); }
    const j0 = Math.max(0, Math.ceil((c - bz0) / R - 0.5)), j1 = Math.min(NZ - 1, Math.floor((d - bz0) / R - 0.5)), xs = [];
    for (let j = j0; j <= j1; j++) {
      const z = cz(j); xs.length = 0;
      for (let i = 0, k = pts.length - 1; i < pts.length; k = i++) { const [xi, zi] = pts[i], [xk, zk] = pts[k]; if ((zi > z) !== (zk > z)) xs.push(xi + ((z - zi) * (xk - xi)) / (zk - zi)); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] - bx0) / R - 0.5)), i1 = Math.min(NX - 1, Math.floor((xs[k + 1] - bx0) / R - 0.5));
        for (let i = i0; i <= i1; i++) T[j * NX + i] = v;
      }
    }
    if (pad > 0) line([...pts, pts[0]], pad, v);
  };
  const line = (pts, r, v) => {
    for (let s = 1; s < pts.length; s++) {
      const [ax, az] = pts[s - 1], [bx, bz] = pts[s], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - bx0) / R)), i1 = Math.min(NX - 1, Math.floor((Math.max(ax, bx) + r - bx0) / R));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - r - bz0) / R)), j1 = Math.min(NZ - 1, Math.floor((Math.max(az, bz) + r - bz0) / R));
      // 줄마다 선에서 r 안인 띠가 걸친 x 구간만 (길고 비스듬한 토막이 bbox 네모를 다 돌지 않게. 띠 밖 칸은 아래 거리 검사에서 어차피 빠진다)
      const hw = Math.abs(ez) > 1e-6 ? Math.abs(r * Math.sqrt(LL) / ez) : 0;
      for (let j = j0; j <= j1; j++) {
        let ia = i0, ib = i1;
        if (hw) { const xc = ax + (cz(j) - az) * ex / ez; ia = Math.max(i0, Math.floor((xc - hw - bx0) / R - 0.5) - 1); ib = Math.min(i1, Math.ceil((xc + hw - bx0) / R - 0.5) + 1); }
        for (let i = ia; i <= ib; i++) {
          const x = cx(i), z = cz(j), t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
          if ((x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2 <= r * r) T[j * NX + i] = v;
        }
      }
    }
  };
  // 아래에서 위로: 건물 둘레 < 광장 < 주차장 < 보도 < 차도 < 섬. 꽃밭, 물 같은 지킬 곳은 맨 나중에
  for (const b of data.buildings) poly(b.pts, K.apron, b.campus && b.area >= 60 ? 1.8 : 0);
  for (const e of entrances) {
    if (e.deck) continue; // 구름다리 2층 문 (entrances.js): 땅에 앞마당이 없다
    const hw = Math.max(e.W / 2 + 1.5, (e.look?.landW || 0) / 2), dp = (e.look?.depth || 0) + 2.5;
    poly([[e.x - e.tx * hw, e.z - e.tz * hw], [e.x + e.tx * hw, e.z + e.tz * hw], [e.x + e.tx * hw + e.nx * dp, e.z + e.tz * hw + e.nz * dp], [e.x - e.tx * hw + e.nx * dp, e.z - e.tz * hw + e.nz * dp]], K.slab);
  }
  for (const r of data.roads) if (r.area && r.pts.length > 3 && r.t === 'pedestrian') poly(r.pts, r.paving === 'brick' ? K.brick : K.slab);
  for (const a of lots) poly(a.pts, K.lot);
  for (const r of roads) {
    if (car[r.t]) continue;
    if (r.t === 'steps') line(r.pts, widthOf(r) * 0.95 / 2, K.slab);
    else if (walkT(r) && !r.underBand) line(r.pts, widthOf(r) / 2 + (walkKind.get(r) === K.brick || walkKind.get(r) === K.white ? 0.15 : 0), walkKind.get(r) || K.walk);
  }
  for (const r of roads) if (car[r.t]) line(r.pts, widthOf(r) / 2 + (hasCurb(r) ? curbW : 0), K.car);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (!T[j * NX + i] && fillets.on(cx(i), cz(j))) T[j * NX + i] = K.car;
  for (const I of islands) { poly(I.pts, K.island); for (const f of I.flares || []) poly(f.pts, K.car); }
  const fieldT = { 'leisure=pitch': 1, 'leisure=track': 1, 'leisure=playground': 1, 'leisure=stadium': 1 };
  for (const a of data.areas) if (fieldT[a.t]) poly(a.pts, FIELD);
  for (const a of data.areas) if (a.t === 'landuse=flowerbed' || a.t === 'natural=water') poly(a.pts, KEEP);
  for (const p of keepOut) poly(p, KEEP);
  // 캠퍼스 밖은 지킨다 (줄마다 경계와 만나는 점으로 안팎)
  const C = data.campus;
  for (let j = 0; j < NZ; j++) {
    const z = cz(j), xs = [];
    for (let i = 0, k = C.length - 1; i < C.length; k = i++) { const [xi, zi] = C[i], [xk, zk] = C[k]; if ((zi > z) !== (zk > z)) xs.push(xi + ((z - zi) * (xk - xi)) / (zk - zi)); }
    xs.sort((a, b) => a - b);
    for (let i = 0, n = 0; i < NX; i++) { const x = cx(i); while (n < xs.length && xs[n] < x) n++; if (!(n & 1)) T[j * NX + i] = KEEP; }
  }
  const hard = (v) => v > 0 && v < KEEP;
  const lim = Math.round(MAXW / R), F = new Uint8Array(NX * NZ);
  const pref = [K.apron, K.slab, K.white, K.brick, K.walk, K.lot, K.island];
  // 네 방향마다 잔디 칸이 이어진 토막을 찾는다. 격자를 행 차례로 한 번 훑어, 칸마다 네 방향 각각 토막 첫 칸(그 방향 바로 앞 칸이
  // 잔디가 아닌 칸)이면 앞으로 L + 1 칸까지 걸어 본다. 토막은 한 방향 안에서 겹치지 않는다. 방향 차례(앞 방향 메움이 이긴다)는
  // 칸에 방향 번호를 위 4비트로 같이 적어 지킨다 (메움 값은 8 이하): 번호가 더 작은 방향만 덮어쓰고, 다 훑은 뒤 번호를 지운다.
  // 예전엔 방향마다 격자 전체를 따로 훑었다 (결과 같음). 격자 밖 앞 칸은 KEEP 로 친다
  {
    const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]].map(([di, dj], d) => ({ di, dj, d, L: di && dj ? Math.floor(lim / Math.SQRT2) : lim, diag: di && dj ? Math.SQRT2 : 1, dq: dj * NX + di }));
    for (let j = 0; j < NZ; j++) {
      for (let i = 0, q = j * NX; i < NX; i++, q++) {
        if (T[q]) continue;
        for (const { di, dj, d, L, diag, dq } of DIRS) {
          const pi = i - di, pj = j - dj, prev = pj >= 0 && pj < NZ && pi >= 0 && pi < NX ? T[q - dq] : KEEP;
          if (!prev) continue; // 토막 가운데
          if (!hard(prev)) continue; // 앞이 KEEP·운동장이면 이 토막은 안 메운다
          let run = 1, ii = i + di, jj = j + dj, v = 0;
          while (ii >= 0 && jj >= 0 && ii < NX && jj < NZ) { v = T[jj * NX + ii]; if (v) break; if (++run > L) break; ii += di; jj += dj; }
          if (!v || run > L || !hard(v)) continue;
          let f = 0;
          if (prev === K.car && v === K.car) f = run * R * diag <= 0.75 ? K.car : 0;
          else f = pref.find((p) => p === prev || p === v);
          if (!f) continue;
          const tag = f | (d << 4);
          for (let k = 0, qq = q; k < run; k++, qq += dq) { const o = F[qq]; if (!o || o >> 4 > d) F[qq] = tag; }
        }
      }
    }
    for (let q = 0; q < F.length; q++) F[q] &= 15;
  }
  // 쐐기 끝 톱니 없애기: 네 방향으로만 재면 비스듬한 쐐기(ㄱ자 갈림 안쪽, 비스듬히 만나는 보도 사이)에서 메움 끝이 줄마다 달라
  // 0.5 ~ 1m 계단(톱니)이 된다. 지름 MAXW 원이 통째로 들어가는 잔디(꽃밭 · 물 · 캠퍼스 밖도 원이 들어갈 수 있는 곳으로 친다)는
  // 메우지 않고, 원이 안 들어가는 얇은 잔디는 이웃 메움 색으로 이어 메운다 (4칸 = 1m 까지). 메움 끝이 원호가 된다.
  // 거리는 5-7 챔퍼 (한 칸 5, 대각 7)
  const F0 = F.slice(); // 네 방향 메움 (조경이 나무를 두지 않는 칸은 이것도 그대로 둔다: 이 다듬기로 나무 자리가 바뀌지 않게)
  {
    const N = NX * NZ, INF = 60000, D = new Uint16Array(N), RR = Math.round((MAXW / 2 / R) * 5);
    const chamfer = () => {
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const q = j * NX + i; let v = D[q]; if (!v) continue;
        if (i > 0) v = Math.min(v, D[q - 1] + 5);
        if (j > 0) { v = Math.min(v, D[q - NX] + 5); if (i > 0) v = Math.min(v, D[q - NX - 1] + 7); if (i + 1 < NX) v = Math.min(v, D[q - NX + 1] + 7); }
        D[q] = Math.min(v, INF);
      }
      for (let j = NZ - 1; j >= 0; j--) for (let i = NX - 1; i >= 0; i--) {
        const q = j * NX + i; let v = D[q]; if (!v) continue;
        if (i + 1 < NX) v = Math.min(v, D[q + 1] + 5);
        if (j + 1 < NZ) { v = Math.min(v, D[q + NX] + 5); if (i + 1 < NX) v = Math.min(v, D[q + NX + 1] + 7); if (i > 0) v = Math.min(v, D[q + NX - 1] + 7); }
        D[q] = Math.min(v, INF);
      }
    };
    for (let q = 0; q < N; q++) D[q] = hard(T[q]) ? 0 : INF; // 포장에서 떨어진 거리
    chamfer();
    for (let q = 0; q < N; q++) D[q] = D[q] > RR ? 0 : INF;  // 원 가운데가 될 수 있는 칸에서 떨어진 거리
    chamfer();
    const thin = (q) => !T[q] && D[q] > RR; // 어떤 원에도 들지 않는 잔디
    let left = [];
    for (let q = NX; q < N - NX; q++) {
      if (!thin(q)) { F[q] = 0; continue; }
      if (!F[q]) left.push(q);
    }
    for (let it = 0; it < 4 && left.length; it++) {
      const add = [], rest = [];
      for (const q of left) { const v = F[q - 1] || F[q + 1] || F[q - NX] || F[q + NX]; if (v) add.push(q, v); else rest.push(q); }
      if (!add.length) break;
      for (let k = 0; k < add.length; k += 2) F[add[k]] = add[k + 1];
      left = rest;
    }
  }
  // 포장 쪽으로 한 칸 더
  const G = F.slice();
  for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const v = F[j * NX + i]; if (!v) continue;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const q = (j + dj) * NX + i + di; if (!G[q] && hard(T[q])) G[q] = v; }
  }
  // 줄마다 같은 종류가 이어지는 칸을 한 직사각형으로
  const rects = [], cells = [];
  for (let j = 0; j < NZ; j++) {
    for (let i = 0; i < NX;) {
      const v = G[j * NX + i]; if (!v) { i++; continue; }
      let e = i; while (e + 1 < NX && G[j * NX + e + 1] === v) e++;
      rects.push([bx0 + i * R, bz0 + j * R, bx0 + (e + 1) * R, bz0 + (j + 1) * R, v]);
      i = e + 1;
    }
  }
  for (let q = 0; q < NX * NZ; q++) if (F[q] || F0[q]) cells.push(cx(q % NX), cz(Math.floor(q / NX)));
  // 메움 가장자리 계단을 비스듬히: 잔디 칸의 이웃 두 칸(가로 하나, 세로 하나)이 같은 메움이면 그 모서리 쪽 반 칸(세모)도 깐다
  const tris = [];
  for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const q = j * NX + i; if (G[q] || T[q]) continue;
    const l = G[q - 1], r = G[q + 1], u = G[q - NX], d = G[q + NX];
    const x0 = bx0 + i * R, z0 = bz0 + j * R, x1 = x0 + R, z1 = z0 + R;
    if (l && l === u) tris.push([[x0, z0], [x1, z0], [x0, z1]], l);
    if (r && r === u) tris.push([[x0, z0], [x1, z0], [x1, z1]], r);
    if (l && l === d) tris.push([[x0, z0], [x1, z1], [x0, z1]], l);
    if (r && r === d) tris.push([[x1, z0], [x1, z1], [x0, z1]], r);
  }
  return { rects, cells, tris };
}
