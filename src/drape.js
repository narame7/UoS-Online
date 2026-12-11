// 길·면을 지형에 붙여 까는 세모 쌓기 (paths.js 에서 옮김). three 는 상대 경로로 불러 (가져오기 지도 없이) 길 깔기 일꾼(pathworker.js)에서도 돈다.
// 같은 주소라 화면 쪽에서는 'three' 와 같은 모듈 하나를 쓴다
import * as THREE from '../vendor/three/three.core.js';
import { computeBoundingSphereFast } from './bsphere.js';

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

// 길 높이: 차도 다리 판 위는 판 높이 (decks.js at), 판을 두른 네모(at.box) 밖은 판을 묻지 않고 땅 높이(H0)로 바로 간다.
// paths.js 와 길 깔기 일꾼이 같은 식을 쓴다
export function pathHeights(terrain, deckAt) {
  const H0 = meshHeight(terrain), DB = deckAt && deckAt.box;
  const H = !deckAt ? H0 : DB ? (x, z) => (x < DB[0] || x > DB[1] || z < DB[2] || z > DB[3] ? H0(x, z) : deckAt(x, z) ?? H0(x, z)) : (x, z) => deckAt(x, z) ?? H0(x, z);
  return { H, H0 };
}

// 볼록 다각형 p 에서 볼록 다각형 h 를 뺀 조각들 (볼록 다각형 목록)
export function subtractConvex(p, h) {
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
  arrays() { return { pos: this.pos.take(), nor: this.nor.take(), col: this.col.take(), pat: this.pat.take() }; }
  geometry() { return geometryOf(this.arrays()); }
}

// 다 쌓은 배열로 BufferGeometry (Builder.geometry 와 일꾼이 돌려준 배열이 같은 길을 탄다)
export function geometryOf({ pos, nor, col, pat }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('pat', new THREE.BufferAttribute(pat, 3));
  computeBoundingSphereFast(g); // computeBoundingSphere 와 같은 값 (bsphere.js)
  return g;
}

// 쌓기 기록: Builder 와 같은 부름(drape, strip, polygon, quad, wall, H·holes 바꾸기)을 숫자 줄(Float64)에 적어 두고, 일꾼이 같은 순서로
// 진짜 Builder 에 다시 부른다 (replayDrape). 숫자는 그대로 옮겨져 쌓인 값이 같다. strip 의 폭 함수·keep 은 여기서 바로 셈해 drape 로 적는다.
// 색·무늬는 부를 때 값을 적는다 (나중에 바뀌어도 그때 값)
class F64 {
  constructor() { this.a = new Float64Array(1 << 16); this.n = 0; }
  room(k) { if (this.n + k > this.a.length) { let L = this.a.length * 2; while (L < this.n + k) L *= 2; const b = new Float64Array(L); b.set(this.a.subarray(0, this.n)); this.a = b; } }
  take() { return this.a.slice(0, this.n); }
}
const OP = { drape: 1, polygon: 2, quad: 3, wall: 4, setH: 5, holes: 6 };
export class DrapeRec {
  // out: 함께 쓰는 F64, id: 이 쌓기 번호, Hs: [H, H0] (H 를 바꾸면 그 번호를 적는다)
  constructor(out, id, Hs) { this.o = out; this.id = id; this.Hs = Hs; this._H = Hs[0]; this._holes = null; this.pos = { length: 0 }; }
  get H() { return this._H; }
  set H(f) { const k = this.Hs.indexOf(f); if (k < 0) throw new Error('DrapeRec: 모르는 높이 함수'); this._H = f; this.head(OP.setH, 1); this.o.a[this.o.n++] = k; }
  get holes() { return this._holes; }
  set holes(L) { this._holes = L; const o = this.o; this.head(OP.holes, 1); o.a[o.n++] = L ? L.length : 0; for (const h of L || []) this.hole(h); }
  head(op, k) { const o = this.o; o.room(k + 2); o.a[o.n++] = op; o.a[o.n++] = this.id; }
  cp(color, pat) { const o = this.o; o.room(6); const a = o.a; a[o.n++] = color.r; a[o.n++] = color.g; a[o.n++] = color.b; a[o.n++] = pat[0]; a[o.n++] = pat[1]; a[o.n++] = pat[2]; }
  pts2(P) { const o = this.o; o.room(1 + P.length * 2); o.a[o.n++] = P.length; for (const p of P) { o.a[o.n++] = p[0]; o.a[o.n++] = p[1]; } }
  hole(h) { const o = this.o; o.room(4); o.a[o.n++] = h.minx; o.a[o.n++] = h.maxx; o.a[o.n++] = h.minz; o.a[o.n++] = h.maxz; this.pts2(h.pts); }
  drape(Q, lift, color, pat) { this.head(OP.drape, 1); this.o.a[this.o.n++] = lift; this.cp(color, pat); this.pts2(Q); }
  strip(S, o0, o1, lift, color, pat, keep) { // Builder.strip 과 같은 셈
    const f0 = typeof o0 === 'function' ? o0 : () => o0, f1 = typeof o1 === 'function' ? o1 : () => o1;
    for (let k = 0; k < S.length - 1; k++) {
      const a = S[k], b = S[k + 1];
      if (keep && !keep(a, b)) continue;
      // drape([[a, f0(a)], [b, f0(b)], [b, f1(b)], [a, f1(a)]] 를 옮긴 네 점) 과 같은 숫자를 같은 차례로 줄에 바로 적는다 (토막마다 배열 열 개를 만들었다)
      const ta = f0(a), tb = f0(b), ub = f1(b), ua = f1(a);
      this.head(OP.drape, 1); const o = this.o; o.a[o.n++] = lift; this.cp(color, pat);
      o.room(9); const A = o.a; A[o.n++] = 4;
      A[o.n++] = a.x + a.nx * ta; A[o.n++] = a.z + a.nz * ta; A[o.n++] = b.x + b.nx * tb; A[o.n++] = b.z + b.nz * tb;
      A[o.n++] = b.x + b.nx * ub; A[o.n++] = b.z + b.nz * ub; A[o.n++] = a.x + a.nx * ua; A[o.n++] = a.z + a.nz * ua;
    }
  }
  polygon(pts, lift, color, pat, cell = 2.5, holes = null) {
    const o = this.o; this.head(OP.polygon, 2); o.a[o.n++] = lift; o.a[o.n++] = cell; this.cp(color, pat); this.pts2(pts);
    o.room(1); o.a[o.n++] = holes ? holes.length : 0; for (const h of holes || []) this.hole(h);
  }
  quad(P, color, pat, normal) {
    const o = this.o; this.head(OP.quad, 6 + 4 + 12); this.cp(color, pat);
    o.a[o.n++] = normal ? 1 : 0; o.a[o.n++] = normal ? normal.x : 0; o.a[o.n++] = normal ? normal.y : 0; o.a[o.n++] = normal ? normal.z : 0;
    for (let i = 0; i < 4; i++) { o.a[o.n++] = P[i][0]; o.a[o.n++] = P[i][1]; o.a[o.n++] = P[i][2]; }
  }
  wall(A, B, y0a, y1a, y0b, y1b, color) {
    const o = this.o; this.head(OP.wall, 11); const a = o.a;
    a[o.n++] = A[0]; a[o.n++] = A[1]; a[o.n++] = B[0]; a[o.n++] = B[1]; a[o.n++] = y0a; a[o.n++] = y1a; a[o.n++] = y0b; a[o.n++] = y1b; a[o.n++] = color.r; a[o.n++] = color.g; a[o.n++] = color.b;
  }
}
export function newDrapeStream() { return new F64(); }

// 적은 줄을 진짜 Builder 들(bs[id])에 같은 순서로 다시 부른다. Hs: [H, H0]. bs[id] 가 없으면 그 쌓기의 부름은 건너뛴다 (일꾼 둘이 나눠 쌓는다)
export function replayDrape(a, bs, Hs) {
  let i = 0;
  const pts = () => { const n = a[i++], P = new Array(n); for (let k = 0; k < n; k++) { P[k] = [a[i], a[i + 1]]; i += 2; } return P; };
  const cp = () => { const c = { r: a[i], g: a[i + 1], b: a[i + 2] }, p = [a[i + 3], a[i + 4], a[i + 5]]; i += 6; return [c, p]; };
  const hole = () => { const h = { minx: a[i], maxx: a[i + 1], minz: a[i + 2], maxz: a[i + 3] }; i += 4; h.pts = pts(); return h; };
  const skipPts = () => { i += 1 + 2 * a[i]; }, skipHoles = () => { for (let k = 0, nh = a[i++]; k < nh; k++) { i += 4; skipPts(); } };
  while (i < a.length) {
    const op = a[i++], B = bs[a[i++]];
    if (!B) {
      if (op === OP.drape) { i += 7; skipPts(); } else if (op === OP.polygon) { i += 8; skipPts(); skipHoles(); } else if (op === OP.quad) i += 22;
      else if (op === OP.wall) i += 11; else if (op === OP.setH) i += 1; else if (op === OP.holes) skipHoles();
      else throw new Error('replayDrape: 모르는 부름 ' + op);
      continue;
    }
    if (op === OP.drape) { const lift = a[i++], [c, p] = cp(); B.drape(pts(), lift, c, p); }
    else if (op === OP.polygon) { const lift = a[i++], cell = a[i++], [c, p] = cp(), P = pts(), nh = a[i++], hs = []; for (let k = 0; k < nh; k++) hs.push(hole()); B.polygon(P, lift, c, p, cell, nh ? hs : null); }
    else if (op === OP.quad) { const [c, p] = cp(), has = a[i++], nrm = has ? { x: a[i], y: a[i + 1], z: a[i + 2] } : undefined; i += 3; const P = []; for (let k = 0; k < 4; k++) { P.push([a[i], a[i + 1], a[i + 2]]); i += 3; } B.quad(P, c, p, nrm); }
    else if (op === OP.wall) { const A = [a[i], a[i + 1]], Bp = [a[i + 2], a[i + 3]], y = [a[i + 4], a[i + 5], a[i + 6], a[i + 7]], c = { r: a[i + 8], g: a[i + 9], b: a[i + 10] }; i += 11; B.wall(A, Bp, y[0], y[1], y[2], y[3], c); }
    else if (op === OP.setH) B.H = Hs[a[i++]];
    else if (op === OP.holes) { const nh = a[i++], hs = []; for (let k = 0; k < nh; k++) hs.push(hole()); B.holes = nh ? hs : null; }
    else throw new Error('replayDrape: 모르는 부름 ' + op);
  }
}
