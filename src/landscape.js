// 조경과 거리 시설: 나무 심기 계획, 가로등, 벤치, 건물 안내판, 상징물.
// 캠퍼스 사진(위키미디어 공용, 학교 캠퍼스맵)과 항공사진을 보고 정했다.
// - 캠퍼스 길가에는 같은 수종을 줄지어 심는다 (은행나무, 느티나무, 벚나무, 메타세쿼이아)
// - 건물 앞에는 둥근 회양목, 철쭉, 구름 모양 향나무
// - 배봉산 숲은 참나무, 잣나무, 소나무
// - 가로등은 짙은 회색 기둥에 흰 공 모양 등 (캠퍼스), 큰길은 높은 가로등
// - 상징물: 정문 앞 시립대학교탑(흰 Λ 모양), 동문탑(독수리를 얹은 흰 기둥). 노천극장(잔디 계단과 층층 물길)은 하늘못 남동쪽, music.js
// - 하늘못 물가는 pond.js (자연석 물가, 철쭉 섬, 철쭉 무더기, 수양버들)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { buildTreeMeshes, SPECIES_R } from './trees.js';
const SHRUB_SP = new Set(['boxwood', 'azalea', 'forsythia', 'juniper']);
// [시작, 끝, 줄 (선에서 옆 거리), 포장 위에도]: 조형관 남쪽 앞마당 큰길 가 관목 띠, 본동 남쪽 벽 앞 화단 둘 (항공사진 (-262.1 ~ -255.0, -122.7 ~ -120.6), (-249.8 ~ -242.2, -123.6 ~ -121.5))
const JOHYEONG_SHRUBS = [
  [[-263.6, -101.9], [-234.3, -115.9], [0], false],
  [[-261.7, -121.65], [-255.4, -121.65], [-0.5, 0.5], true],
  [[-249.4, -122.55], [-242.6, -122.55], [-0.5, 0.5], true],
  // 전농관 앞 광장 북쪽 가 회양목 생울타리 (캠퍼스맵 1번 사진 2: 느티나무 줄 밑 광장 쪽). 점은 rest.js JN_EDGE 와 같다 (가져오면 paths.js 와 돌림 가져오기가 된다).
  // 가 0.5m 북쪽 (off 음수 = 북쪽)
  ...[[-349.3, -39.3], [-342, -42.4], [-319.8, -53.9], [-314.9, -57.5], [-300, -64]].map((a, i, P) => i ? [P[i - 1], a, [-0.5], true] : null).filter(Boolean),
  // 생활관 둥근 로비 곡면 벽 밑 낮은 생울타리 (캠퍼스맵 22번 사진 2: 벽 밑을 따라 떨기나무 줄, 출입구 쪽은 계단식 흰 화단). 점은 로비 벽(building_overrides 생활관 로비 조각),
  // 벽에서 0.9m 바깥. 서쪽 끝은 차도(벽에서 1m 안)라 (313.6,-194.6) 부터
  ...[[313.56, -194.58], [315.71, -192.40], [318.30, -190.38], [321.04, -188.80], [324.12, -187.35]].map((a, i, P) => i ? [P[i - 1], a, [0.9], true] : null).filter(Boolean),
];
import { POND, planPond, buildPond } from './pond.js';
import { nearEmblem } from './emblem.js';
import { OSM_LAMPS, OSM_SAME, FILL_R, PHOTO_LAMPS, LED_ROAD } from './streetlamps.js';
import { brickTexture } from './levels.js';
import { pointInPoly } from './pip.js'; // 같은 다각형을 거듭 물을 때 빠른 짝홀 판정 (답은 같다)

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
// 같은 안팎 검사를 꼭짓점 많은 다각형에 여러 번 할 때: z 2m 띠마다 그 띠에 걸친 변만 본다 (pointInPoly 와 같은 식이라 답이 같다).
// 캠퍼스 경계(꼭짓점 340개 남짓)를 나무 자리마다 다 돌아 불러오기가 0.6초 남짓 걸렸다
function polyTester(P) {
  let mz = Infinity, Mz = -Infinity;
  for (const p of P) { mz = Math.min(mz, p[1]); Mz = Math.max(Mz, p[1]); }
  const B = 2, nb = Math.max(1, Math.floor((Mz - mz) / B) + 1), bands = Array.from({ length: nb }, () => []);
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = Math.min(P[i][1], P[j][1]), b = Math.max(P[i][1], P[j][1]);
    for (let k = Math.max(0, Math.floor((a - mz) / B)); k <= Math.min(nb - 1, Math.floor((b - mz) / B)); k++) bands[k].push([P[i][0], P[i][1], P[j][0], P[j][1]]);
  }
  return (x, z) => {
    if (!(z >= mz && z <= Mz)) return false;
    let inside = false;
    for (const [xi, zi, xj, zj] of bands[Math.min(nb - 1, Math.floor((z - mz) / B))]) if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    return inside;
  };
}
// 학생회관 앞 잔디 (옛 농구장 자리, 2022 쉼터): 둘레 보행로 선(북 z -97, 동 x 14, 남 z -67.5, 서 x -24.5) 안쪽. 벤치 자리 (6-0)
const STU_FRONT_LAWN = [[-23.0, -99.0], [13.0, -95.5], [13.0, -67.5], [-22.5, -68.5]];
function polyArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return a / 2;
}
function bounds(pts) {
  let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
  for (const [x, z] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
  return { minx, maxx, minz, maxz };
}

export const ROAD_W = {
  secondary: 15, secondary_link: 8, tertiary: 10, residential: 6.5, unclassified: 6, service: 4.6,
  pedestrian: 5, living_street: 5, footway: 2.6, path: 1.8, steps: 3.2, cycleway: 2.2, track: 3,
};
// 길 하나의 폭: 근거로 따로 정한 폭(r.w, 예: 정문 진입로 왕복 2차로)이 있으면 그것
export const roadW = (r) => r.w || ROAD_W[r.t];

// 상징물 위치 (항공사진과 사진으로 추정한 곳)
export const LANDMARKS = {
  // 시립대학교탑: 서울시립대앞교차로 동쪽, 정문 진입로 가운데 콘크리트 섬 머리 (사용자 2026-12: "상징물이 도로 한가운데").
  // 수치지형도 37705063 기타콘크리트구조물 N3L_G0030000 UFID …G00310000000000000530 (4.2×2.8m) 가운데. 긴 변이 길을 따라 놓여
  // 두 다리가 섬을 따라 벌어진다 (섬 폭 3.3m 라 길을 가로질러 벌어질 수 없다). 섬은 world.js TOWER_ISLAND
  uosTower: { x: -503.2, z: -52.6, rot: 0.31, len: 4.2, dep: 2.8 },
  // 정문 안쪽 원형 화단: OSM 로터리 차도 고리(중심 -362.9, -40.1, 반지름 9.35m)에 맞춘 원. 반지름은 차도 안쪽 경계석까지 (9.35 - 2.3 - 0.18)
  gateCircle: { x: -362.9, z: -40.1, r: 6.85 },
  // '갤러리 빨간벽돌' 담 (경농관 가운데 현관 동쪽): 낮은 붉은 벽돌 담 위에 앉은 두 아이 청동상, 앞면에 쇠 글자.
  // 위키미디어 '서울시립대학교 경농관.jpg'(2011, 북동쪽에서: 현관 계단 동쪽, 앞은 포장 마당, 뒤는 잔디와 본동), 내 손안에 서울 2020-05 기사
  // ('경농관 측면에 자리 잡은 동상', 담 위 두 아이 가까이), 수치지형도 경농관 주기 '갤러리빨간벽돌'. 담 길이·높이는 사진의 벽돌 줄 수로 어림.
  // 자리는 사진의 현관 계단과 잔디 가로 어림 (항공사진에는 담이 안 보인다)
  galleryWall: { x0: -246.2, x1: -241.0, z: 2.0, h: 1.15, t: 0.4 }, // 앞면이 동서 벽돌길 남쪽 가에 붙는다
  alumniTower: { x: -184.4, z: -150.6 },             // 동문탑 (장산곶매): 대학본부 앞 주차장 입구 경계석 섬 위 (hqplaza.js HQ_JUNCTION). 근거는 아래 동문탑 만드는 곳
  // (예전 '노천극장' 돌 턱 넷은 하늘못 북쪽 길가에 두었는데 항공사진엔 못 물이 길 남쪽 잔디 띠까지 오고 수치지형도 계단도 없다.
  //  위키미디어 '서울시립대학교 노천극장.jpg'(2011) 의 잔디 계단과 물길은 못 남동쪽 음악관 앞 잔디 계단(music.js)이라 지웠다)
};

// ---------------------------------------------------------------- 길 격자 (나무, 시설이 길 위에 서지 않게)
class RoadMask {
  constructor(terrain, roads) {
    this.x0 = terrain.x0; this.z0 = terrain.z0; this.res = 1;
    this.w = Math.ceil(terrain.w); this.d = Math.ceil(terrain.d);
    this.a = new Uint8Array(this.w * this.d);
    this.s = new Uint8Array(this.w * this.d); // 인도 면 (가로수, 가로등은 설 수 있다)
    for (const r of roads) {
      if (r.noMask) continue; // world.js ROAD_FIX 에서 덧낸 짧은 건널목 선 (나무 자리를 바꾸지 않게)
      if (r.area) { this.fillPoly(r.pts, r.sidewalk ? this.s : this.a); continue; }
      const w = (roadW(r) || 3) / 2;
      for (let i = 1; i < r.pts.length; i++) {
        const [x0, z0] = r.pts[i - 1], [x1, z1] = r.pts[i];
        const L = Math.hypot(x1 - x0, z1 - z0);
        for (let s = 0; s <= L; s += 0.7) this.disc(x0 + (x1 - x0) * s / (L || 1), z0 + (z1 - z0) * s / (L || 1), w);
      }
    }
  }
  disc(x, z, r, arr = this.a) {
    const ci = Math.round(x - this.x0), cj = Math.round(z - this.z0), R = Math.ceil(r);
    // 줄마다 원 안 칸은 이어진 한 구간이다: 어림한 구간(앞뒤 한 칸 여유)을 같은 판정으로 깎아 구간째 칠한다 (칸마다 묻던 것과 답이 같다)
    const X = x - this.x0, rr = r * r + 0.5, ilo = Math.max(0, ci - R), ihi = Math.min(this.w - 1, ci + R);
    for (let j = Math.max(0, cj - R); j <= Math.min(this.d - 1, cj + R); j++) {
      const dz2 = (j - (z - this.z0)) ** 2, h = Math.sqrt(Math.max(0, rr - dz2));
      let a = Math.max(ilo, Math.ceil(X - h) - 1), b = Math.min(ihi, Math.floor(X + h) + 1);
      while (a <= b && !((a - X) ** 2 + dz2 <= rr)) a++;
      while (b >= a && !((b - X) ** 2 + dz2 <= rr)) b--;
      for (let k = j * this.w + a, e = j * this.w + b; k <= e; k++) arr[k] = 1; // 짧은 구간이라 fill 부르기보다 빠르다
    }
  }
  // 줄마다 경계와 만나는 x 를 한 번 구해 두고 칸을 훑는다 (pointInPoly 와 같은 셈·같은 판정: 점 오른쪽에 만나는 점이 홀수 개면 안)
  fillPoly(pts, arr = this.a) {
    const b = bounds(pts), xs = [];
    for (let z = Math.floor(b.minz); z <= b.maxz; z++) {
      xs.length = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, zi] = pts[i], [xj, zj] = pts[j];
        if ((zi > z) !== (zj > z)) xs.push(((xj - xi) * (z - zi)) / (zj - zi) + xi);
      }
      if (!xs.length) continue;
      xs.sort((p, q) => p - q);
      let k = 0;
      for (let x = Math.floor(b.minx); x <= b.maxx; x++) {
        while (k < xs.length && xs[k] <= x) k++;
        if ((xs.length - k) & 1) this.disc(x, z, 0.5, arr);
      }
    }
  }
  // side: 인도 면도 막힌 곳으로 본다 (가로수, 가로등은 false)
  on(x, z, pad = 0, side = true) {
    const R = Math.ceil(pad);
    const ci = Math.round(x - this.x0), cj = Math.round(z - this.z0);
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      if (i < 0 || j < 0 || i >= this.w || j >= this.d) return true;
      const k = j * this.w + i;
      if (this.a[k] || (side && this.s[k])) return true;
    }
    return false;
  }
}

// 이미 놓인 것과 너무 가깝지 않은지
class Spacing {
  constructor() { this.m = new Map(); }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  ok(x, z, r) {
    const i = Math.floor(x / 6), j = Math.floor(z / 6);
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const l = this.m.get(this.key(i + di, j + dj));
      if (l) for (const o of l) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (Math.min(r, o.r) * 0.75 + 0.6) ** 2) return false;
    }
    return true;
  }
  add(x, z, r) {
    const k = this.key(Math.floor(x / 6), Math.floor(z / 6));
    if (!this.m.has(k)) this.m.set(k, []);
    this.m.get(k).push({ x, z, r });
  }
}

// 길을 따라 간격마다 (x, z, 길 방향 dx dz, 길 옆 방향 nx nz)
function* along(pts, step, start = step / 2) {
  let carry = start;
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1], [x1, z1] = pts[i];
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 0.01) continue;
    const dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    for (let s = carry; s < L; s += step) yield { x: x0 + dx * s, z: z0 + dz * s, dx, dz, nx: -dz, nz: dx };
    carry = (carry - L) % step; if (carry < 0) carry += step;
  }
}
function lengthOf(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
function hashStr(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---------------------------------------------------------------- 계획 세우기
export const LAMP_STATS = {}; // 시험용: OSM 등 세운 수·못 세운 수, 규칙으로 채운 캠퍼스 등 수
// 다시 찾을 때 (revisit.js): 심을 자리 셈(plan: 나무·관목·가로등·벤치·안내판 자리, 다 칠한 길 격자, 가로등 셈 LAMP_STATS)을 담아 두고 꺼내 쓴다.
// 코드·자료가 같으면 값도 같다. 격자 둘(각 200만 칸)은 같은 값이 이어진 줄 길이로 접어 담는다. 담기(접기)는 불러오기가 끝난 뒤 한가할 때,
// 셈 바로 뒤에 베껴 둔 것으로 한다 (뒤에서 자리 값을 고쳐도 담는 값은 그대로)
function rle(A) {
  const v = [], n = [];
  for (let i = 0; i < A.length;) { const x = A[i]; let j = i + 1; while (j < A.length && A[j] === x) j++; v.push(x); n.push(j - i); i = j; }
  return { v: Uint8Array.from(v), n: Uint32Array.from(n) };
}
function unrle(R, len) {
  if (!R || !(R.v instanceof Uint8Array) || !(R.n instanceof Uint32Array) || R.v.length !== R.n.length) return null;
  const A = new Uint8Array(len); let o = 0;
  for (let k = 0; k < R.v.length; k++) { if (o + R.n[k] > len) return null; if (R.v[k]) A.fill(R.v[k], o, o + R.n[k]); o += R.n[k]; }
  return o === len ? A : null;
}
function planOf(data, terrain, isBlocked, opts) {
  const rv = opts.revisit, w = Math.ceil(terrain.w), d = Math.ceil(terrain.d);
  const got = rv?.take('plan', (o) => {
    if (!o || o.x0 !== terrain.x0 || o.z0 !== terrain.z0 || o.w !== w || o.d !== d || ![o.lamps, o.trees, o.benches, o.signs].every(Array.isArray)) return null;
    const a = unrle(o.a, w * d), s = unrle(o.s, w * d);
    if (!a || !s) return null;
    const mask = Object.create(RoadMask.prototype);
    mask.x0 = terrain.x0; mask.z0 = terrain.z0; mask.res = 1; mask.w = w; mask.d = d; mask.a = a; mask.s = s; // 생성자가 두는 값과 같은 차례
    Object.assign(LAMP_STATS, o.stats);
    return { lamps: o.lamps, trees: o.trees, benches: o.benches, signs: o.signs, mask };
  });
  if (got) return got;
  const P = plan(data, terrain, isBlocked, opts);
  if (rv) {
    const c = structuredClone({ lamps: P.lamps, trees: P.trees, benches: P.benches, signs: P.signs, stats: LAMP_STATS }), a = P.mask.a.slice(), s = P.mask.s.slice();
    rv.put('plan', () => ({ ...c, x0: P.mask.x0, z0: P.mask.z0, w, d, a: rle(a), s: rle(s) }));
  }
  return P;
}
const LAWN_TRIES = 2.8; // 잔디 칸마다 뽑아 보는 횟수 (칸 가득 캠퍼스일 때 목표 그루 수의 배)
function plan(data, terrain, isBlocked, opts) {
  // 나무·관목·벤치 자리 뽑기: 길·건물·면·잔디 칸마다 제 자리(첫·끝 점, 칸 번호)로 씨앗을 따로 둔다 (2026-12-06).
  // 예전 한 줄 난수(rng(2026))는 길 하나만 바뀌어도 그 뒤 뽑기가 모두 밀려 캠퍼스 곳곳 나무가 다시 섞였다
  const seed = (...a) => rng(hashStr(a.join('|')));
  const key = (pts) => pts[0].join(',') + '>' + pts[pts.length - 1].join(',');
  const mask = new RoadMask(terrain, data.roads);
  for (const I of data.islands || []) { mask.fillPoly(I.pts); for (const f of I.flares || []) mask.fillPoly(f.pts); } // 차로 사이 섬과 틈 채움도 차도
  // 운동장, 코트, 주차장, 놀이터(모두 캠퍼스 밖)에는 나무와 시설을 두지 않는다
  for (const a of data.areas) if (a.t === 'leisure=pitch' || a.t === 'leisure=track' || a.t === 'leisure=stadium' || a.t === 'amenity=parking' || a.t === 'leisure=playground') mask.fillPoly(a.pts);
  for (const p of opts.keepOut || []) mask.fillPoly(p); // 음악관 앞 잔디 계단 등
  { const g = opts.gapCells || []; for (let k = 0; k + 1 < g.length; k += 2) mask.disc(g[k], g[k + 1], 0.5, mask.s); } // 잔디 틈을 메운 포장 (관목은 피하고 가로수, 가로등은 설 수 있다)
  const sp = new Spacing();
  const inCampus = polyTester(data.campus);
  const inWorld = (x, z) => x > terrain.x0 + 3 && z > terrain.z0 + 3 && x < terrain.x0 + terrain.w - 3 && z < terrain.z0 + terrain.d - 3;
  const lamps = [], trees = [], shrubs = [], benches = [], signs = [];
  const L = LANDMARKS;
  const nearLandmark = (x, z) => nearEmblem(x, z) || Math.hypot(x - L.gateCircle.x, z - L.gateCircle.z) < L.gateCircle.r + 1.5
    || Math.hypot(x - L.uosTower.x, z - L.uosTower.z) < 7 || Math.hypot(x - L.alumniTower.x, z - L.alumniTower.z) < 6
    || (x > L.galleryWall.x0 - 1 && x < L.galleryWall.x1 + 1 && Math.abs(z - L.galleryWall.z) < 1.3);
  const freeSpot = (x, z, pad, rad, side = true) => inWorld(x, z) && !mask.on(x, z, pad, side) && !isBlocked(x, z, pad + 0.5) && !nearLandmark(x, z) && sp.ok(x, z, rad);

  // 1) 가로등. 두 길이 만나거나 나란한 곳에서 길마다 세운 가로등이 몇 m 거리로 겹쳐 서지 않게 가로등끼리 거리를 둔다
  //    (사용자 2026-12: 전농관 옆 큰길 가로등 둘이 4.7m 로 나란히). 큰 가로등끼리 14m, 그 밖에는 6m
  const lampGrid = new Map(), LG = 14;
  const lampFree = (x, z, big) => {
    const i = Math.floor(x / LG), j = Math.floor(z / LG);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) for (const o of lampGrid.get((i + di) * 7919 + (j + dj)) || []) {
      const d = (big && o.big ? 14 : 6); if ((o.x - x) ** 2 + (o.z - z) ** 2 < d * d) return false;
    }
    return true;
  };
  const lampAdd = (x, z, big) => { const k = Math.floor(x / LG) * 7919 + Math.floor(z / LG); if (!lampGrid.has(k)) lampGrid.set(k, []); lampGrid.get(k).push({ x, z, big }); };
  // 교차로 모서리 호(paths.js 가 길 격자 밖에 따로 깐 아스팔트) 위에는 가로등을 세우지 않는다 (정문 사거리 남동 모서리 가로등이 차도 위에 섰다)
  const onFillet = (x, z) => !!opts.fillets && [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([dx, dz]) => opts.fillets.on(x + dx, z + dz));
  // 1-0) 자리를 잰 가로등 (opts.fixedLamps, rest.js: 전농관 앞 광장 높은 등). 큰 등으로 쳐서 다른 등이 바로 옆에 서지 않게
  for (const l of opts.fixedLamps || []) { lamps.push({ ...l }); sp.add(l.x, l.z, 1); lampAdd(l.x, l.z, true); }
  // 1-0') OSM 가로등 자리 (streetlamps.js, 사용자 2026-12-09 "웅 다 반영해줘"). 자리가 길 면, 건물, 모서리 호 위면 3.5m 안 빈 곳으로 옮기고
  //   못 찾으면 세우지 않는다. 규칙 등(1))은 OSM 자리(손으로 둔 등과 같은 OSM_SAME 포함)에서 FILL_R 안에 서지 않는다 (OSM 이 비운 길만 채운다)
  const known = [...OSM_SAME, ...OSM_LAMPS.map(([x, z]) => [x, z]), ...PHOTO_LAMPS.map((l) => [l.x, l.z])];
  const nearKnown = (x, z) => known.some(([kx, kz]) => (kx - x) ** 2 + (kz - z) ** 2 < FILL_R * FILL_R);
  const lampNear = (x, z, r) => lamps.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < r * r);
  Object.assign(LAMP_STATS, { osm: 0, osmSkip: 0, fill: 0 });
  // 모양 (streetlamps.js): 캠퍼스 차도 가장자리 LED_ROAD 안은 LED 등 (머리는 차도 쪽), 그 밖은 흰 공 등 (사진에서 본 등은 PHOTO_LAMPS 의 모양)
  const carRoads = data.roads.filter((r) => r.t === 'service' && !r.area && !r.hidden && r.pts.length > 1 && r.pts.some(([x, z]) => inCampus(x, z)));
  const styleAt = (x, z) => {
    let best = null;
    for (const r of carRoads) {
      const hw = (roadW(r) || 3) / 2;
      for (let i = 1; i < r.pts.length; i++) {
        const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez;
        if (LL < 1e-6) continue;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL)), qx = ax + ex * t, qz = az + ez * t, d = Math.hypot(qx - x, qz - z);
        if (!best || d - hw < best.e) best = { e: d - hw, ax: (qx - x) / (d || 1), az: (qz - z) / (d || 1) };
      }
    }
    return best && best.e < LED_ROAD ? { type: 'led', ax: best.ax, az: best.az } : { type: 'globe' };
  };
  const nudge = (ox, oz) => {
    for (let r = 0; r <= 3.5; r += 0.5) for (let k = 0; k < (r ? 16 : 1); k++) {
      const x = ox + Math.cos(k * Math.PI / 8) * r, z = oz + Math.sin(k * Math.PI / 8) * r;
      if (!mask.on(x, z, 0, false) && !onFillet(x, z) && !isBlocked(x, z, 0.4) && !nearEmblem(x, z, 0.5) && !lampNear(x, z, 3)) return [x, z];
    }
    return null;
  };
  // 사진에서 본 등 (PHOTO_LAMPS): OSM 등처럼 옮기되, 빈 곳이 없으면 그 자리에 둔다
  for (const l of PHOTO_LAMPS) { const [x, z] = nudge(l.x, l.z) || [l.x, l.z]; lamps.push({ ...l, x, z }); sp.add(x, z, 1); lampAdd(x, z, false); }
  for (const [ox, oz] of OSM_LAMPS) {
    const spot = nudge(ox, oz);
    if (!spot) { LAMP_STATS.osmSkip++; continue; }
    LAMP_STATS.osm++;
    lamps.push({ x: spot[0], z: spot[1], ...styleAt(spot[0], spot[1]) }); sp.add(spot[0], spot[1], 1); lampAdd(spot[0], spot[1], false);
  }
  // 1) 가로등
  for (const rd of data.roads) {
    if (rd.area) continue;
    const w = roadW(rd) || 3;
    const campusRoad = ['service', 'pedestrian', 'footway'].includes(rd.t);
    if (campusRoad) {
      if (!rd.pts.some(([x, z]) => inCampus(x, z))) continue;
      if (rd.t === 'footway' && lengthOf(rd.pts) < 25) continue;
      let k = 0;
      for (const s of along(rd.pts, rd.t === 'footway' ? 26 : 24)) {
        const side = rd.t === 'footway' ? 1 : (k++ % 2 ? 1 : -1);
        let off = w / 2 + 0.6, x = s.x + s.nx * off * side, z = s.z + s.nz * off * side;
        for (let e = 0; e < 6 && onFillet(x, z); e++) { off += 1; x = s.x + s.nx * off * side; z = s.z + s.nz * off * side; } // 모서리 호 바깥 인도로
        if (!inCampus(x, z) || nearKnown(x, z) || mask.on(x, z, 0, false) || onFillet(x, z) || isBlocked(x, z, 0.6) || nearEmblem(x, z, 0.5) || !sp.ok(x, z, 1) || !lampFree(x, z, false)) continue;
        lamps.push({ x, z, ...styleAt(x, z) }); sp.add(x, z, 1); lampAdd(x, z, false); LAMP_STATS.fill++;
      }
    } else if (['secondary', 'secondary_link', 'tertiary', 'residential'].includes(rd.t)) {
      const big = rd.t !== 'residential';
      let k = 0;
      for (const s of along(rd.pts, big ? 30 : 34)) {
        const side = big ? (rd.med ? 1 : k++ % 2 ? 1 : -1) : 1; // 오가는 차도를 따로 그린 큰길(lanes.js med)은 바깥(오른쪽) 인도에만
        let off = w / 2 + 0.5, x = s.x + s.nx * off * side, z = s.z + s.nz * off * side;
        for (let e = 0; e < 6 && onFillet(x, z); e++) { off += 1; x = s.x + s.nx * off * side; z = s.z + s.nz * off * side; } // 모서리 호 바깥 인도로
        if (!inWorld(x, z) || mask.on(x, z, 0, false) || onFillet(x, z) || isBlocked(x, z, 0.3) || !sp.ok(x, z, 1) || !lampFree(x, z, big)) continue;
        lamps.push({ x, z, type: big ? 'tall' : 'alley', ax: -s.nx * side, az: -s.nz * side }); sp.add(x, z, 1); lampAdd(x, z, big);
      }
    }
  }

  // 1-1) 정원 길가 낮은 볼라드 등: 하늘못 동쪽 정원 사진(서울시 미디어허브 2026-04)에 경계석 밝은 길 가 덮개 흙 화단에 무릎 높이 검은 기둥, 삿갓 머리.
  //   정원 길(world.js ROAD_FIX look 'white', 'stones')을 따라 9m 마다 양옆 번갈아 (사진에 보이는 건 하나라 간격은 어림)
  for (const rd of data.roads) {
    if (rd.look !== 'white' && rd.look !== 'stones') continue;
    const w = roadW(rd) || 2;
    let k = 0;
    for (const s of along(rd.pts, 9, 3)) {
      const side = k++ % 2 ? 1 : -1, off = w / 2 + 0.45, x = s.x + s.nx * off * side, z = s.z + s.nz * off * side;
      if (mask.on(x, z, 0, false) || isBlocked(x, z, 0.3) || !sp.ok(x, z, 0.6)) continue;
      lamps.push({ x, z, type: 'bollard' }); sp.add(x, z, 0.6);
    }
  }

  // 1-2) 흰 공 등은 모두 세로 현수막 두 장을 단다 ('gbanner', 사용자 2026-12-10 "가로등에 현수막이 있는 거 없는 게 있던데 다 있게 해줘").
  //   예전엔 사진에서 본 중앙로 셋(rest.js BLVD_BANNERS)만 달았다. 현수막은 가장 가까운 길을 따라 걷는 쪽을 본다 (ax, az = 그 길 토막의 방향)
  const walks = data.roads.filter((r) => !r.area && r.pts.length > 1 && ['service', 'pedestrian', 'footway', 'path', 'steps', 'living_street'].includes(r.t));
  LAMP_STATS.banner = 0;
  for (const l of lamps) {
    if (l.type !== 'globe') continue;
    let best = Infinity, ax = 1, az = 0;
    for (const r of walks) for (let i = 1; i < r.pts.length; i++) {
      const [x0, z0] = r.pts[i - 1], [x1, z1] = r.pts[i], ex = x1 - x0, ez = z1 - z0, LL = ex * ex + ez * ez;
      if (LL < 1e-6 || Math.min(x0, x1) > l.x + best || Math.max(x0, x1) < l.x - best || Math.min(z0, z1) > l.z + best || Math.max(z0, z1) < l.z - best) continue;
      const t = Math.max(0, Math.min(1, ((l.x - x0) * ex + (l.z - z0) * ez) / LL)), d = Math.hypot(x0 + ex * t - l.x, z0 + ez * t - l.z);
      if (d < best) { best = d; ax = ex / Math.sqrt(LL); az = ez / Math.sqrt(LL); }
    }
    Object.assign(l, { type: 'gbanner', ax, az }); LAMP_STATS.banner++;
  }
  // 2) 상징물 자리 비워 두기
  sp.add(L.uosTower.x, L.uosTower.z, 6); sp.add(L.alumniTower.x, L.alumniTower.z, 4);
  // 2-1) 하늘못 물가: 섬 철쭉, 물가 철쭉 무더기, 수양버들, 메타세쿼이아 (다른 나무보다 먼저 자리를 잡는다)
  const pond = (opts.waters || []).find((w) => w.name === POND);
  if (pond) { const PP = planPond(pond, { mask, isBlocked, sp, nearLandmark }); trees.push(...PP.trees); shrubs.push(...PP.shrubs); }
  // 2-2) 광장 화단 안 나무 (rest.js): 포장 광장 위라 길 면 검사 없이 그 자리에
  for (const t of opts.fixedTrees || []) { trees.push({ ...t }); sp.add(t.x, t.z, SPECIES_R[t.sp] * 0.55); }

  // FAR_MAX: 캠퍼스 밖 큰 숲(배봉산)에만 따로 쓰는 몫 (데스크톱만). 다른 나무 몫(4800)은 그대로라 캠퍼스 나무 배치는 바뀌지 않는다
  const FAR_MAX = opts.low ? 0 : 2400, FAR_PER = 120;
  const maxTrees = (opts.low ? 1900 : 4800) + FAR_MAX;
  const pick = (table, r) => { let t = r() * table.reduce((a, [, w]) => a + w, 0); for (const [n, w] of table) { t -= w; if (t <= 0) return n; } return table[0][0]; };
  // 하늘못 북쪽 물가: 길(수치지형도 도로경계 …6286, z -135)과 물 사이 좁은 돌 띠. 항공사진에 나뭇가지 그림자가 없다 (서쪽 끝 x 171 에는 있다)
  const POND_BANK_N = [[172, -139], [201, -139], [201, -131], [192, -131.5], [180, -131], [174, -128.5], [170, -128.5]];
  const noTree = [...(opts.noTree || []), POND_BANK_N]; // 나무만 두지 않는 자리 (관목, 가로등은 선다)
  const addTree = (name, x, z, s, pad, radK = 0.55, side = true) => {
    const rad = SPECIES_R[name] * radK;
    if (trees.length >= maxTrees || !freeSpot(x, z, pad, rad, side) || noTree.some((p) => pointInPoly(x, z, p))) return false;
    trees.push({ sp: name, x, z, s }); sp.add(x, z, rad); return true;
  };
  // 3) 캠퍼스 길가 가로수: 길마다 한 수종, 일정한 간격
  const street = ['ginkgo', 'zelkova', 'cherry', 'meta', 'zelkova', 'ginkgo', 'cherry'];
  for (const rd of data.roads) {
    if (rd.area || !['service', 'pedestrian', 'footway'].includes(rd.t)) continue;
    const len = lengthOf(rd.pts);
    if (len < 35 || !rd.pts.some(([x, z]) => inCampus(x, z))) continue;
    const name = street[hashStr(rd.pts[0].join(',')) % street.length];
    const gap = name === 'meta' ? 6.5 : name === 'cherry' ? 8 : 9.5;
    const w = roadW(rd) || 3, r = seed('st', key(rd.pts));
    for (const s of along(rd.pts, gap)) {
      for (const side of rd.t === 'footway' ? [r() < 0.5 ? -1 : 1] : [-1, 1]) {
        const off = w / 2 + (name === 'meta' ? 1.4 : 1.8);
        const x = s.x + s.nx * off * side + (r() - 0.5) * 0.4, z = s.z + s.nz * off * side + (r() - 0.5) * 0.4;
        if (inCampus(x, z)) addTree(name, x, z, 0.85 + r() * 0.3, 1, 0.55, false); // 길가 가로수는 인도 위 나무 구덩이에도
      }
    }
  }
  // 3-1) 넓은 포장 띠(edgeTrees: 간격 m) 긴 가장자리 바깥 잔디에 가로수 한 줄: 띠 안(길 가운데)에는 두지 않는다
  for (const rd of data.roads) {
    if (!rd.area || !rd.edgeTrees) continue;
    const P = rd.pts, r = seed('edge', key(P)), ccw = polyArea(P) > 0, name = street[hashStr(P[0].join(',')) % street.length] === 'meta' ? 'zelkova' : street[hashStr(P[0].join(',')) % street.length];
    for (let i = 0; i < P.length; i++) {
      const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length], len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 8) continue;
      let nx = (z1 - z0) / len, nz = -(x1 - x0) / len;
      if (!ccw) { nx = -nx; nz = -nz; }
      if (pointInPoly((x0 + x1) / 2 + nx * 0.5, (z0 + z1) / 2 + nz * 0.5, P)) { nx = -nx; nz = -nz; } // 바깥쪽
      for (let s = rd.edgeTrees / 2; s < len; s += rd.edgeTrees) {
        const x = x0 + (x1 - x0) * s / len + nx * 2.0 + (r() - 0.5) * 0.4, z = z0 + (z1 - z0) * s / len + nz * 2.0 + (r() - 0.5) * 0.4;
        if (inCampus(x, z)) addTree(name, x, z, 0.9 + r() * 0.3, 0.8, 0.55);
      }
    }
  }
  { const r = seed('osm'); for (const [x, z] of data.trees) addTree('zelkova', x, z, 1 + r() * 0.2, 0.5); }
  // 4) 캠퍼스 잔디밭 곳곳 (항공사진에서 캠퍼스는 나무가 빽빽하다)
  //    40m 칸마다 따로: 칸 안 캠퍼스 넓이 / 190㎡ 그루까지 (사용자 2026-12: 사진처럼 잔디 위에 나무가 더 많다)
  {
    const b = bounds(data.campus), C = 40, per = 190;
    for (let j = Math.floor(b.minz / C); j * C < b.maxz; j++) for (let i = Math.floor(b.minx / C); i * C < b.maxx; i++) {
      const x0 = i * C, z0 = j * C;
      let inn = 0;
      for (let a = 0; a < 5; a++) for (let c = 0; c < 5; c++) if (inCampus(x0 + (a + 0.5) * C / 5, z0 + (c + 0.5) * C / 5)) inn++;
      if (!inn) continue;
      const n = (C * C / per) * inn / 25, r = seed('lawn', i, j);
      for (let k = 0, made = 0; k < (C * C / per) * LAWN_TRIES && made < n; k++) {
        const x = x0 + r() * C, z = z0 + r() * C;
        if (!inCampus(x, z)) continue;
        if (addTree(pick([['zelkova', 30], ['pine', 30], ['cherry', 15], ['ginkgo', 10], ['meta', 6], ['oak', 9]], r), x, z, 0.8 + r() * 0.35, 2)) made++;
      }
    }
  }
  // 공원, 정원, 큰길 가로수, 마지막으로 숲 (남은 수만큼)
  const kinds = {
    'leisure=park': { per: 110, table: [['zelkova', 35], ['cherry', 22], ['pine', 28], ['ginkgo', 15]] },
    'leisure=garden': { per: 90, table: [['pine', 45], ['zelkova', 25], ['cherry', 30]] },
    'landuse=forest': { per: 42, table: [['oak', 55], ['conifer', 25], ['pine', 20]] },
    'natural=wood': { per: 42, table: [['oak', 55], ['conifer', 25], ['pine', 20]] },
  };
  let farLeft = FAR_MAX;
  const fillAreas = (types) => {
    for (const a of data.areas) {
      if (!types.includes(a.t)) continue;
      // a.per: 면마다 따로 정한 밀도 (나무 한 그루당 ㎡, 항공사진에서 빽빽한 작은 숲 띠), a.pad: 길 가와 띄울 거리 (길이 촘촘히 지나는 숲 띠는 줄인다)
      const K = kinds[a.t], b = bounds(a.pts), r = seed(a.t, key(a.pts)), full = Math.abs(polyArea(a.pts)) / (a.per || K.per);
      let n = Math.min(full, 1500), skipCampus = false;
      // 1500 그루 끝에 걸리는 큰 숲(배봉산 natural=wood 32만㎡): 그대로 뿌리면 캠퍼스 안 숲도 110㎡에 한 그루로 성겼다 (항공사진은 빽빽한 숲, 음악관 동쪽).
      // 캠퍼스 안 부분부터 제 밀도(per)로 채우고, 남은 수만 캠퍼스 밖에 뿌린다
      if (full > 1500) {
        const cb = bounds(data.campus), x0 = Math.max(b.minx, cb.minx), x1 = Math.min(b.maxx, cb.maxx), z0 = Math.max(b.minz, cb.minz), z1 = Math.min(b.maxz, cb.maxz);
        if (x1 > x0 && z1 > z0) {
          const cells = []; // 숲 ∩ 캠퍼스 8m 칸 (이 칸들 안에서만 뽑는다: 상자 전체에서 뽑으면 대부분 밖이라 시도가 모자랐다)
          for (let x = x0 + 4; x < x1; x += 8) for (let z = z0 + 4; z < z1; z += 8) if (pointInPoly(x, z, a.pts) && inCampus(x, z)) cells.push([x, z]);
          const nIn = Math.min(cells.length * 64 / K.per, n), rc = seed(a.t + ':campus', key(a.pts));
          let madeIn = 0;
          for (let k = 0; k < nIn * 2.5 && madeIn < nIn && cells.length; k++) {
            const c = cells[Math.floor(rc() * cells.length)], x = c[0] + (rc() - 0.5) * 8, z = c[1] + (rc() - 0.5) * 8;
            if (pointInPoly(x, z, a.pts) && inCampus(x, z) && addTree(pick(K.table, rc), x, z, 0.75 + rc() * 0.45, 1.2, 0.5)) madeIn++;
          }
          n -= madeIn; skipCampus = true;
        }
      }
      for (let k = 0, made = 0; k < n * 2.2 && made < n; k++) {
        const x = b.minx + r() * (b.maxx - b.minx), z = b.minz + r() * (b.maxz - b.minz);
        if (pointInPoly(x, z, a.pts) && !((skipCampus || a.outOnly) && inCampus(x, z)) && !(a.holes || []).some((h) => pointInPoly(x, z, h)) && addTree(pick(K.table, r), x, z, (0.75 + r() * 0.45) * (a.scale || 1), a.pad || 1.2, 0.5)) made++; // scale: 먼 숲 면은 큰 나무로, holes: 나무를 두지 않는 구멍, outOnly: 캠퍼스 밖에만 (경계에 붙은 밖 숲 면)
      }
      // 큰 숲의 캠퍼스 밖 (배봉산 32만㎡): 위 1500 그루 끝 때문에 캠퍼스 밖은 300 그루 남짓으로 거의 맨 잔디였다 (항공사진은 산 전체가 숲).
      // 데스크톱에서만 큰 나무(1.3 ~ 1.9 배)를 FAR_PER ㎡에 한 그루로 더 뿌린다: 큰 갓 하나가 보통 나무 셋 자리를 덮어 나무 수를 아낀다
      if (skipCampus && farLeft > 0) {
        const rf = seed(a.t + ':far', key(a.pts)), want = Math.min(farLeft, Math.abs(polyArea(a.pts)) / FAR_PER);
        let made = 0;
        for (let k = 0; k < want * 3 && made < want; k++) {
          const x = b.minx + rf() * (b.maxx - b.minx), z = b.minz + rf() * (b.maxz - b.minz);
          if (pointInPoly(x, z, a.pts) && !inCampus(x, z) && addTree(pick(K.table, rf), x, z, 1.3 + rf() * 0.6, 1.2, 0.5)) made++;
        }
        farLeft -= made;
      }
    }
  };
  fillAreas(['leisure=park', 'leisure=garden']);
  // 큰길 가로수 (서울 큰길의 은행나무, 느티나무)
  for (const rd of data.roads) {
    if (rd.area || !['secondary', 'tertiary'].includes(rd.t)) continue;
    const w = roadW(rd), r = seed('big', key(rd.pts));
    const name = hashStr(rd.pts[0].join(',')) % 3 ? 'ginkgo' : 'zelkova';
    for (const s of along(rd.pts, 10)) for (const side of [-1, 1]) {
      if (side < 0 && rd.gap) continue; // 왼쪽은 빗금 안전지대 (lanes.js MEDIANS)
      addTree(name, s.x + s.nx * (w / 2 + 1.3) * side, s.z + s.nz * (w / 2 + 1.3) * side, 0.8 + r() * 0.25, 0.5, 0.4, false);
    }
  }
  fillAreas(['landuse=forest', 'natural=wood']);

  // 뜬 조각(lift) 밑은 지붕 덮인 통로·현관이라 관목·안내판을 두지 않는다 (인문학관 서쪽 정문처럼 두 층 높이로 들어간 현관 안)
  const lifted = data.buildings.filter((b) => b.lift && b.pts && b.pts.length > 2);
  const underLift = (x, z) => lifted.some((b) => pointInPoly(x, z, b.pts));
  // 5) 건물 앞 관목 (회양목 줄, 철쭉 무리, 모퉁이 향나무)
  const maxShrubs = opts.low ? 1200 : 4200;
  for (const bld of data.buildings) {
    if (!bld.campus || bld.canopy || bld.area < 150) continue;
    let pts = bld.pts;
    const r = seed('shrub', key(bld.pts));
    if (polyArea(pts) < 0) pts = pts.slice().reverse();
    for (let i = 0; i < pts.length; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 4) continue;
      const nx = (z1 - z0) / len, nz = -(x1 - x0) / len;
      const roll = r(), runKind = roll < 0.35 ? 'azalea' : roll < 0.55 ? 'forsythia' : 'boxwood';
      for (let s = 1.5; s < len - 1; s += runKind === 'forsythia' ? 2.4 : 1.9) {
        if (r() < 0.25) continue;
        const off = 2.0 + r() * 0.5;
        const x = x0 + (x1 - x0) * s / len + nx * off, z = z0 + (z1 - z0) * s / len + nz * off;
        if (!inWorld(x, z) || mask.on(x, z, 0) || isBlocked(x, z, 0.8) || nearLandmark(x, z) || underLift(x, z) || !sp.ok(x, z, 0.8)) continue;
        shrubs.push({ sp: runKind, x, z, s: 0.8 + r() * 0.35 }); sp.add(x, z, 0.8);
      }
      // 모퉁이에 향나무
      if (r() < 0.3) {
        const x = x0 + nx * 3 + (x1 - x0) / len * 2, z = z0 + nz * 3 + (z1 - z0) / len * 2;
        if (inWorld(x, z) && !mask.on(x, z, 0.5) && !isBlocked(x, z, 1) && !underLift(x, z) && sp.ok(x, z, 1)) { shrubs.push({ sp: 'juniper', x, z, s: 0.9 + r() * 0.4 }); sp.add(x, z, 1); }
      }
    }
  }
  // 캠퍼스 보도 몇 곳에는 한쪽에 개나리 울타리
  for (const rd of data.roads) {
    if (rd.area || rd.t !== 'footway' || hashStr(rd.pts.flat().join(',')) % 4 !== 0) continue;
    const m = rd.pts[Math.floor(rd.pts.length / 2)];
    if (!inCampus(m[0], m[1])) continue;
    const side = hashStr(String(rd.pts.length)) % 2 ? 1 : -1, off = (ROAD_W.footway / 2 + 1.5) * side, r = seed('fy', key(rd.pts));
    for (const p of along(rd.pts, 2.3, 1.5)) {
      const x = p.x + p.nx * off, z = p.z + p.nz * off;
      if (!inWorld(x, z) || mask.on(x, z, 0.3) || isBlocked(x, z, 0.8) || nearLandmark(x, z) || !sp.ok(x, z, 0.9)) continue;
      shrubs.push({ sp: 'forsythia', x, z, s: 0.8 + r() * 0.3 }); sp.add(x, z, 0.9);
    }
  }
  // 정문 원형 화단: 가운데 향나무, 둘레 철쭉
  {
    const c = L.gateCircle;
    shrubs.push({ sp: 'juniper', x: c.x, z: c.z, s: 1.5 });
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; shrubs.push({ sp: 'azalea', x: c.x + Math.cos(a) * (c.r - 1.6), z: c.z + Math.sin(a) * (c.r - 1.6), s: 0.9, rot: a }); }
  }
  // 조형관 남쪽 앞마당 관목 (V-World 항공사진 짙은 초록 띠·네모, Esri 여름 사진은 같은 자리가 잎 무늬): 큰길 가 관목 띠 (폭 2m,
  // 가운데 선 (-263.6,-101.9) → (-234.3,-115.9))와 본동 남쪽 벽 앞 화단 둘 (포장 마당 안, 두 줄). 0.9m 마다 회양목
  for (const [a, b, rows, onPave] of JOHYEONG_SHRUBS) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
    for (const off of rows) for (let s = 0.4; s <= len - 0.4 + 1e-6; s += 0.9) {
      const x = a[0] + ux * s - uz * off, z = a[1] + uz * s + ux * off;
      if (!inWorld(x, z) || (!onPave && mask.on(x, z, 0)) || isBlocked(x, z, 0.4)) continue;
      shrubs.push({ sp: 'boxwood', x, z, s: 0.95 }); sp.add(x, z, 0.5);
    }
  }
  // 덮개 흙 화단 (opts.beds, world.js POND_GARDEN_BED): 사진처럼 작은 향나무, 둥근 회양목, 연두 잎 관목을 띄엄띄엄 (길·지붕 둘레 빼고)
  for (const bed of opts.beds || []) {
    const r = seed('bed', bed.length, bed[0][0]);
    let mnx = Infinity, mxx = -Infinity, mnz = Infinity, mxz = -Infinity;
    for (const [x, z] of bed) { mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z); }
    for (let i = 0; i < 260; i++) {
      const x = mnx + r() * (mxx - mnx), z = mnz + r() * (mxz - mnz), k = r();
      if (!pointInPoly(x, z, bed) || mask.on(x, z, 0.5) || isBlocked(x, z, 0.6) || !sp.ok(x, z, 1.5)) continue;
      const kind = k < 0.35 ? 'juniper' : k < 0.65 ? 'boxwood' : 'forsythia'; // 향나무는 사람 허리 ~ 가슴 높이 (사진)
      shrubs.push({ sp: kind, x, z, s: kind === 'juniper' ? 0.38 + r() * 0.15 : 0.5 + r() * 0.25 }); sp.add(x, z, 1.1);
    }
  }
  if (shrubs.length > maxShrubs) shrubs.length = maxShrubs;

  // 6) 벤치: 캠퍼스 보행로와 공원 길가. 등받이(지역 +z)는 길 반대쪽, 앉으면 길을 본다.
  //    캠퍼스 길은 그려진 포장(paths.js 띠, 벽돌길 면)이 선 폭보다 넓어, 선 폭 바로 밖 후보가 모두 포장 위였다 (캠퍼스 안 95곳 모두 → 0개).
  //    보수공사 2026-12-08 "벤치들이 많이 반영이 안돼잇어 자주터나 중앙로 등등" → 포장 가장자리 밖까지 0.5m 씩 밀어 낸다 (5m 까지)
  for (const rd of data.roads) {
    if (rd.area || !['footway', 'pedestrian', 'path'].includes(rd.t) || lengthOf(rd.pts) < 30) continue;
    const w = roadW(rd) || 2, r = seed('bench', key(rd.pts));
    for (const s of along(rd.pts, 34, 12)) {
      if (r() < 0.4) continue;
      const side = r() < 0.5 ? -1 : 1;
      let x = 0, z = 0, off = w / 2 + 0.7;
      for (; off < w / 2 + 5; off += 0.5) { x = s.x + s.nx * off * side; z = s.z + s.nz * off * side; if (!mask.on(x, z, 0.4, true)) break; }
      if (off >= w / 2 + 5 || !inCampus(x, z) || !freeSpot(x, z, 0.2, 1)) continue;
      benches.push({ x, z, rot: Math.atan2(s.nx * side, s.nz * side) }); sp.add(x, z, 1);
      if (benches.length > 140) break;
    }
  }
  // 6-0) 자주터 잔디밭과 학생회관 앞 잔디 둘레 길: 잔디 쪽 가에 8m 마다 길을 보는 벤치 (보수공사 2026-12-08 "자주터나 중앙로 등등").
  //      사진 (uos-online-research/photos): benches-lounge 04 잔디 가 퍼걸러·벤치 줄, 06 가로수 길 옆 등받이 벤치 줄,
  //      student-center-renovated kimsun5670 2026-10 학생회관 앞 잔디 돌 테두리 나무 벤치. 퍼걸러(밑에 벤치가 따로 있다, rest.js) 둘레 2m 는 두지 않는다
  {
    const zones = [...data.areas.filter((a) => a.name === '자주터').map((a) => a.pts), STU_FRONT_LAWN];
    const PB = data.buildings.find((b) => b.pergola), pb = PB && bounds(PB.pts);
    const nearPergola = (x, z) => pb && x > pb.minx - 2 && x < pb.maxx + 2 && z > pb.minz - 2 && z < pb.maxz + 2;
    const mine = [];
    for (const rd of data.roads) {
      if (rd.area || !['footway', 'pedestrian', 'path'].includes(rd.t)) continue;
      const w = roadW(rd) || 2;
      for (const s of along(rd.pts, 4, 2)) for (const side of [-1, 1]) {
        let x = 0, z = 0, off = w / 2 + 0.7;
        for (; off < w / 2 + 5; off += 0.5) { x = s.x + s.nx * off * side; z = s.z + s.nz * off * side; if (!mask.on(x, z, 0.4, true)) break; }
        if (off >= w / 2 + 5 || !zones.some((P) => pointInPoly(x, z, P)) || nearPergola(x, z) || (opts.noBench || []).some((P) => pointInPoly(x, z, P))) continue; // noBench: 선베드 앞 (rest.js)
        if (mine.some((b) => Math.hypot(b.x - x, b.z - z) < 8) || !freeSpot(x, z, 0.2, 1)) continue;
        const b = { x, z, rot: Math.atan2(s.nx * side, s.nz * side) };
        mine.push(b); benches.push(b); sp.add(x, z, 1);
      }
    }
  }
  // 6-1) 넓은 포장 띠(edgeBenches: 간격 m) 긴 가장자리 바깥에 띠를 보는 벤치 줄: 가로수(edgeTrees, 변 가운데) 사이 = 변 끝점.
  //      캠퍼스 대로 = 중앙로 (보수공사 2026-12-08 "자주터나 중앙로 등등")
  for (const rd of data.roads) {
    if (!rd.area || !rd.edgeBenches) continue;
    const P = rd.pts, ccw = polyArea(P) > 0;
    let walked = rd.edgeBenches / 2;
    for (let i = 0; i < P.length; i++) {
      const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length], len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 8) { walked = rd.edgeBenches / 2; continue; } // 띠 끝 (짧은 변)
      let nx = (z1 - z0) / len, nz = -(x1 - x0) / len;
      if (!ccw) { nx = -nx; nz = -nz; }
      if (pointInPoly((x0 + x1) / 2 + nx * 0.5, (z0 + z1) / 2 + nz * 0.5, P)) { nx = -nx; nz = -nz; } // 바깥쪽
      walked += len;
      if (walked < rd.edgeBenches) continue;
      const x = x1 + nx * 1.3, z = z1 + nz * 1.3; // 변 끝점 (다음 가로수와의 사이), 띠 가에서 1.3m
      if (!inCampus(x, z) || !freeSpot(x, z, 0.3, 1.2)) continue;
      walked = 0;
      benches.push({ x, z, rot: Math.atan2(nx, nz) }); sp.add(x, z, 1);
    }
  }

  // 6-1) 출입구 앞마당 양옆 벤치 (사진에 벤치가 보이는 건물: LOOKS 의 benches 개수), 앞마당 쪽을 본다
  for (const e of opts.entrances || []) {
    const nb = e.main && e.look && e.look.benches;
    if (!nb) continue;
    const fw = (e.W + (e.look.extra || 2.4)) / 2 + 2.5, fd = (e.main ? 3.2 : 2.3) + 5 + (e.look.rise || 0) / 0.15 * 0.34;
    for (let k = 0; k < nb; k++) {
      const sgn = k % 2 ? 1 : -1, v = fd * (0.35 + 0.45 * Math.floor(k / 2) / Math.max(1, Math.ceil(nb / 2) - 1)), u = sgn * (fw + 0.9);
      const x = e.x + e.tx * u + e.nx * v, z = e.z + e.tz * u + e.nz * v;
      if (isBlocked(x, z, 0.4)) continue;
      benches.push({ x, z, rot: Math.atan2(-sgn * e.tx, -sgn * e.tz) }); sp.add(x, z, 1.2);
    }
  }

  // 7) 건물 안내판: 큰 캠퍼스 건물마다 길에서 가장 가까운 벽 앞에 파란 세로 안내판
  const seen = new Set();
  const named = data.buildings.filter((b) => b.campus && b.name && b.area > 300).sort((a, b) => b.area - a.area);
  // 문 바로 앞(문 가운데에서 3m 안)에는 세우지 않는다: 창공관 뒷문을 낸 뒤 안내판이 길에 더 가까운 뒷문 계단 앞으로 옮겨 갔다
  const doors = opts.entrances || [];
  const nearDoor = (x, z) => doors.some((e) => Math.hypot(x - e.x, z - e.z) < 3);
  for (const bld of named) {
    if (seen.has(bld.name)) continue;
    seen.add(bld.name);
    let pts = bld.pts;
    if (polyArea(pts) < 0) pts = pts.slice().reverse();
    let best = null;
    for (let i = 0; i < pts.length; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 6) continue;
      const nx = (z1 - z0) / len, nz = -(x1 - x0) / len;
      for (const t of [0.3, 0.5, 0.7]) {
        const x = x0 + (x1 - x0) * t + nx * 3.2, z = z0 + (z1 - z0) * t + nz * 3.2;
        // 길까지 거리: 바깥쪽으로 걸어가며 길을 만나는 거리
        let d = 99;
        for (let k = 1; k < 30; k++) if (mask.on(x + nx * k, z + nz * k, 0)) { d = k; break; }
        if (mask.on(x, z, 0) || isBlocked(x, z, 0.6) || underLift(x, z) || nearDoor(x, z)) continue;
        if (!best || d < best.d) best = { x, z, d, rot: Math.atan2(nx, nz) };
      }
    }
    if (best && best.d < 30) { signs.push({ ...best, name: bld.name }); sp.add(best.x, best.z, 1); }
  }
  return { lamps, trees: [...trees, ...shrubs], benches, signs, mask };
}

// ---------------------------------------------------------------- 만들기
function instanced(geo, mat, items, terrain, opts, place) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  items.forEach((it, i) => {
    const o = place ? place(it) : it;
    q.setFromAxisAngle(up, o.rot || 0);
    p.set(o.x, terrain.heightAt(o.x, o.z) + (o.dy || 0), o.z);
    s.setScalar(o.s || 1);
    m.compose(p, q, s); mesh.setMatrixAt(i, m);
  });
  mesh.count = items.length;
  mesh.castShadow = opts.shadows; mesh.receiveShadow = opts.shadows;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

function cyl(r0, r1, h, seg, y0 = 0, x = 0, z = 0) { const g = new THREE.CylinderGeometry(r1, r0, h, seg); g.translate(x, y0 + h / 2, z); return g; }
function box(w, h, d, x, y, z) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; }
function colored(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,220,160,1)'); grd.addColorStop(0.4, 'rgba(255,200,130,.45)'); grd.addColorStop(1, 'rgba(255,190,120,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function signTexture(names) {
  const cols = 8, rows = Math.ceil(names.length / cols) || 1, W = 96, H = 224;
  const c = document.createElement('canvas'); c.width = cols * W; c.height = rows * H;
  const g = c.getContext('2d');
  names.forEach((n, i) => {
    const x = (i % cols) * W, y = Math.floor(i / cols) * H;
    g.fillStyle = '#1d4f9c'; g.fillRect(x, y, W, H);
    g.fillStyle = '#163e7c'; g.fillRect(x, y + H - 40, W, 40);
    g.fillStyle = '#ffffff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
    // 세로로 한 글자씩
    const chars = [...n.replace(/\s/g, '')].slice(0, 7);
    chars.forEach((ch, k) => g.fillText(ch, x + W / 2, y + 34 + k * 24));
    g.fillStyle = 'rgba(255,255,255,.8)'; g.font = '13px sans-serif'; g.fillText('UOS', x + W / 2, y + H - 15);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { tex: t, cols, rows };
}

// 가로등 세로 현수막 두 장 (흰 판에 파란 글씨, 파란 판에 흰 글씨): "입학을 축하합니다" (사용자 2026-12-10 "현수막에 입학을 축하합니다를 써줘").
// 상자 앞뒤 면이 모두 바로 읽히게 붙는다 (BoxGeometry 는 면마다 바깥에서 본 방향으로 글이 놓인다). w·h 판 크기, dx 기둥에서 판 가운데까지, y 판 가운데 높이
let BANNER_TEX = null;
function bannerCloths(w, h, dx, y, lamps, terrain, opts, ang) {
  BANNER_TEX ||= [['#f3f5f8', '#1f4f9a'], ['#1f4f9a', '#ffffff']].map(([bg, fg]) => {
    const c = document.createElement('canvas'); c.width = 192; c.height = 620;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = fg; g.font = 'bold 62px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const chars = [...'입학을축하합니다'], step = 66, top = (c.height - step * 7.5) / 2; // 한 글자씩 세로로, '입학을' 과 '축하합니다' 사이는 반 칸 더
    chars.forEach((ch, k) => g.fillText(ch, c.width / 2, top + k * step + (k >= 3 ? step / 2 : 0)));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, metalness: 0.1 });
  });
  return [-dx, dx].map((x, i) => instanced(box(w, h, 0.012, x, y, 0), BANNER_TEX[i], lamps, terrain, opts, (l) => ({ ...l, rot: ang(l) })));
}

export function buildLandscape(data, terrain, isBlocked, opts) {
  const P = planOf(data, terrain, isBlocked, opts);
  const group = new THREE.Group();
  const T = buildTreeMeshes(P.trees, terrain, opts);
  T.group.name = '나무'; // 배봉산 정상 연출이 보는 쪽 나무를 잠깐 치울 때 찾는다 (seoulview.js clearView)
  group.add(T.group);
  const colliders = [];
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1 });

  // 가로등
  const mastLamps = P.lamps.filter((l) => l.type === 'mast'), globeLamps = P.lamps.filter((l) => l.type === 'globe' || l.type === 'gbanner'), tallLamps = P.lamps.filter((l) => l.type === 'tall' || l.type === 'alley'), bollards = P.lamps.filter((l) => l.type === 'bollard'), lanterns = P.lamps.filter((l) => l.type === 'lantern');
  const globePole = mergeGeometries([colored(cyl(0.16, 0.13, 0.6, 8), '#33373b'), colored(cyl(0.065, 0.055, 3.7, 8, 0.6), '#3a3e43'), colored(cyl(0.1, 0.12, 0.18, 8, 4.25), '#2c3034')]);
  const globeGeo = new THREE.SphereGeometry(0.27, 16, 10); globeGeo.translate(0, 4.68, 0);
  const tallPole = mergeGeometries([colored(cyl(0.13, 0.09, 7.5, 8), '#7d8288'), colored(box(0.08, 0.08, 1.6, 0, 7.4, 0.75), '#7d8288'), colored(box(0.32, 0.12, 0.6, 0, 7.36, 1.55), '#5e6267')]);
  const tallHead = new THREE.BoxGeometry(0.26, 0.04, 0.5); tallHead.translate(0, 7.29, 1.55);
  const lampMat = new THREE.MeshStandardMaterial({ color: '#f4f1ea', emissive: '#ffe2b0', emissiveIntensity: 0, roughness: 0.3 });
  const ang = (l) => Math.atan2(l.ax || 0, l.az ?? 1); // az 0 (동서를 보는 머리)도 그대로
  group.add(instanced(globePole, solid, globeLamps, terrain, opts));
  const globes = instanced(globeGeo, lampMat, globeLamps, terrain, opts); globes.castShadow = false; group.add(globes);
  group.add(instanced(tallPole, solid, tallLamps, terrain, opts, (l) => ({ ...l, rot: ang(l), s: l.type === 'alley' ? 0.75 : 1 })));
  const heads = instanced(tallHead, lampMat, tallLamps, terrain, opts, (l) => ({ ...l, rot: ang(l), s: l.type === 'alley' ? 0.75 : 1 })); heads.castShadow = false; group.add(heads);
  // 현수막 흰 공 등 ('gbanner', rest.js BLVD_BANNERS, 대학본부 계단 앞 대로): 흰 공 등에 팔 둘(1.3m, 3.4m), 그 사이 세로 현수막 두 장 (흰 것, 파란 것).
  // 현수막 면은 지역 x 축을 따라 펼쳐 지역 z 쪽을 본다 (rot = atan2(ax, az): ax 1 이면 동서로 걷는 사람이 본다, 파란 것이 북쪽)
  const bannerLamps = P.lamps.filter((l) => l.type === 'gbanner');
  const bn = mergeGeometries([colored(box(1.38, 0.035, 0.035, 0, 3.42, 0), '#2c3034'), colored(box(1.38, 0.035, 0.035, 0, 1.3, 0), '#2c3034')]); // 현수막 팔 둘 (LED 등도 쓴다)
  if (bannerLamps.length) {
    group.add(instanced(bn, solid, bannerLamps, terrain, opts, (l) => ({ ...l, rot: ang(l) })));
    for (const m of bannerCloths(0.62, 2.0, 0.38, 2.36, bannerLamps, terrain, opts, ang)) group.add(m);
  }
  // 깔때기 등 (lantern, 5.6m, rest.js 시대인재관 앞): 회색 기둥, 위가 넓은 거꾸로 선 깔때기 유리 머리 (밤에 빛남), 납작한 회색 뚜껑
  if (lanterns.length) {
    const lanPole = mergeGeometries([colored(cyl(0.12, 0.1, 0.4, 8), '#6d7277'), colored(cyl(0.065, 0.055, 4.75, 8, 0.4), '#7b8085'), colored(cyl(0.1, 0.07, 0.1, 8, 5.1), '#6d7277'), colored(cyl(0.44, 0.44, 0.06, 16, 5.55), '#6d7277')]);
    const lanHead = cyl(0.12, 0.42, 0.42, 16, 5.13);
    group.add(instanced(lanPole, solid, lanterns, terrain, opts));
    const lh = instanced(lanHead, lampMat, lanterns, terrain, opts); lh.castShadow = false; group.add(lh);
  }
  // 캠퍼스 가로등 모양 셋 (streetlamps.js, 사용자 2026-12-09 "웅 다 반영해줘"). 빛나는 곳은 모두 lampMat (밤에 다른 등과 같이 켜진다)
  // LED 등 ('led', 6.9m): 회색 가는 기둥 끝에서 앞(+z: 차도·잔디 쪽)으로 뻗은 납작한 LED 머리, 밑면이 빛난다
  const ledLamps = P.lamps.filter((l) => l.type === 'led');
  if (ledLamps.length) {
    const ledPole = mergeGeometries([colored(cyl(0.13, 0.11, 0.45, 8), '#5f646a'), colored(cyl(0.075, 0.05, 6.4, 8, 0.45), '#8f949a'), colored(box(0.08, 0.07, 0.45, 0, 6.8, 0.2), '#8f949a'), colored(box(0.32, 0.08, 0.8, 0, 6.86, 0.78), '#6b7076')]);
    const ledHead = new THREE.BoxGeometry(0.26, 0.015, 0.7); ledHead.translate(0, 6.813, 0.78);
    group.add(instanced(ledPole, solid, ledLamps, terrain, opts, (l) => ({ ...l, rot: ang(l) })));
    const lh = instanced(ledHead, lampMat, ledLamps, terrain, opts, (l) => ({ ...l, rot: ang(l) })); lh.castShadow = false; group.add(lh);
    // 세로 현수막 (사용자 2026-12-10 "가로등에 현수막이 … 다 있게 해줘"): 흰 공 등과 같은 팔·현수막 두 장. ax, az 는 차도 쪽이라 90° 돌려 차도를 따라 오가는 쪽을 본다
    const along = (l) => Math.atan2(l.az ?? 1, -(l.ax || 0));
    group.add(instanced(bn, solid, ledLamps, terrain, opts, (l) => ({ ...l, rot: along(l) })));
    for (const m of bannerCloths(0.62, 2.0, 0.38, 2.36, ledLamps, terrain, opts, along)) group.add(m);
  }
  // 구리색 쌍등 ('copper', 4.6m): 구리색 기둥, 가로대 양 끝에 검은 갓과 받침 사이 유리 등 두 개 (검은 살 넷), 가운데 꼭지
  const copperLamps = P.lamps.filter((l) => l.type === 'copper');
  if (copperLamps.length) {
    const dark = '#1c1d1f', cu = '#9b5b33', cuD = '#5a3520', parts = [colored(cyl(0.15, 0.12, 0.45, 10), cuD), colored(cyl(0.075, 0.06, 3.45, 10, 0.45), cu), colored(cyl(0.1, 0.1, 0.1, 10, 3.88), cuD), colored(box(1.15, 0.06, 0.06, 0, 3.98, 0), cuD), colored(cyl(0.05, 0.015, 0.3, 6, 3.98), cuD)];
    const glass = [];
    for (const x of [-0.55, 0.55]) {
      parts.push(colored(cyl(0.1, 0.1, 0.05, 8, 4.0, x, 0), dark), colored(cyl(0.17, 0.04, 0.16, 8, 4.39, x, 0), dark), colored(cyl(0.02, 0.01, 0.1, 6, 4.55, x, 0), dark));
      for (const [dx, dz] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) parts.push(colored(box(0.02, 0.34, 0.02, x + dx, 4.22, dz), dark));
      glass.push(cyl(0.1, 0.13, 0.34, 8, 4.05, x, 0));
    }
    group.add(instanced(mergeGeometries(parts), solid, copperLamps, terrain, opts, (l) => ({ ...l, rot: ang(l) })));
    const cg = instanced(mergeGeometries(glass), lampMat, copperLamps, terrain, opts, (l) => ({ ...l, rot: ang(l) })); cg.castShadow = false; group.add(cg);
  }
  // 대강당 앞 쌍구 등 ('dgtwin', 4.8m. 'twin' 은 교수님 동문탑 쌍 둥근 등): 어두운 기둥, 가로대 양 끝 흰 공 등 둘(검은 관), 가운데 꼭지. 기둥 양옆 팔 사이에 현수막 두 장 (흰 것, 파란 것)
  const twinLamps = P.lamps.filter((l) => l.type === 'dgtwin');
  if (twinLamps.length) {
    const dark = '#2b2e32', parts = [colored(cyl(0.18, 0.14, 0.55, 10), dark), colored(cyl(0.08, 0.065, 3.6, 10, 0.55), '#34373b'), colored(box(1.1, 0.06, 0.06, 0, 4.15, 0), dark), colored(cyl(0.04, 0.015, 0.4, 6, 4.15), dark),
      colored(box(1.36, 0.035, 0.035, 0, 3.55, 0), dark), colored(box(1.36, 0.035, 0.035, 0, 1.45, 0), dark)];
    const globes2 = [];
    for (const x of [-0.52, 0.52]) {
      parts.push(colored(cyl(0.07, 0.09, 0.08, 8, 4.18, x, 0), dark), colored(cyl(0.12, 0.05, 0.1, 8, 4.66, x, 0), dark));
      const g = new THREE.SphereGeometry(0.22, 14, 10); g.translate(x, 4.47, 0); globes2.push(g);
    }
    group.add(instanced(mergeGeometries(parts), solid, twinLamps, terrain, opts, (l) => ({ ...l, rot: ang(l) })));
    for (const m of bannerCloths(0.6, 2.05, 0.38, 2.5, twinLamps, terrain, opts, ang)) group.add(m);
    const tg = instanced(mergeGeometries(globes2), lampMat, twinLamps, terrain, opts, (l) => ({ ...l, rot: ang(l) })); tg.castShadow = false; group.add(tg);
  }
  // 쌍 둥근 등 (twin, rest.js 동문탑 갈림목 섬 모퉁이): 회색 기둥, 4m 높이 가로대 양끝 짧은 대 위에 둥근 등 둘 (밤에 빛남), 꼭대기에 투광등 둘.
  // 가로대는 지역 x 축 (rot 로 돌림), 투광등은 지역 -z 쪽으로 기운다
  const twins = P.lamps.filter((l) => l.type === 'twin');
  if (twins.length) {
    const flood = (sx) => { const g = new THREE.CylinderGeometry(0.13, 0.1, 0.42, 10); g.rotateX(-0.9); g.translate(sx, 5.95, -0.12); return colored(g, '#8a8c88'); };
    const twPole = mergeGeometries([colored(cyl(0.13, 0.11, 0.4, 8), '#8d8f8c'), colored(cyl(0.07, 0.055, 5.5, 8, 0.4), '#9a9c98'), colored(box(1.9, 0.05, 0.05, 0, 4.0, 0), '#9a9c98'),
      colored(box(0.04, 0.04, 0.9, 0.4, 3.75, 0).rotateZ(0), '#9a9c98'), colored(cyl(0.025, 0.025, 0.22, 6, 4.02, -0.95), '#9a9c98'), colored(cyl(0.025, 0.025, 0.22, 6, 4.02, 0.95), '#9a9c98'),
      colored(box(0.36, 0.05, 0.05, 0, 5.85, 0), '#9a9c98'), flood(-0.16), flood(0.16)]);
    const twGlobe = mergeGeometries([new THREE.SphereGeometry(0.22, 14, 9).translate(-0.95, 4.42, 0), new THREE.SphereGeometry(0.22, 14, 9).translate(0.95, 4.42, 0)]);
    group.add(instanced(twPole, solid, twins, terrain, opts));
    const tg = instanced(twGlobe, lampMat, twins, terrain, opts); tg.castShadow = false; group.add(tg);
  }
  // 광장 높은 등 (mast, 12.5m): 회색 기둥, 위에 둥근 삿갓 등 머리 (밑면이 밤에 빛남)
  if (mastLamps.length) {
    const mastPole = mergeGeometries([colored(cyl(0.3, 0.3, 0.5, 10), '#6f7378'), colored(cyl(0.2, 0.12, 12.0, 10, 0.5), '#8a8f94'), colored(cyl(0.6, 0.3, 0.28, 16, 12.42), '#5a5e63')]);
    const mastHead = new THREE.CylinderGeometry(0.55, 0.55, 0.05, 16); mastHead.translate(0, 12.4, 0);
    group.add(instanced(mastPole, solid, mastLamps, terrain, opts));
    const mh = instanced(mastHead, lampMat, mastLamps, terrain, opts); mh.castShadow = false; group.add(mh);
  }
  // 볼라드 등: 검은 기둥 0.7m, 그 위 짧은 등 통(밤에 빛남), 검은 삿갓
  const bollardGeo = mergeGeometries([colored(cyl(0.07, 0.06, 0.7, 10), '#1e2023'), colored(cyl(0.035, 0.035, 0.1, 6, 0.7), '#1e2023'), colored(cyl(0.17, 0.02, 0.12, 12, 0.8), '#1e2023')]);
  const bollardLit = new THREE.CylinderGeometry(0.065, 0.065, 0.1, 10); bollardLit.translate(0, 0.75, 0);
  group.add(instanced(bollardGeo, solid, bollards, terrain, opts));
  const blit = instanced(bollardLit, lampMat, bollards, terrain, opts); blit.castShadow = false; group.add(blit);
  // 밤에 등 아래 바닥이 밝아지는 빛 웅덩이
  const glowGeo = new THREE.PlaneGeometry(1, 1); glowGeo.rotateX(-Math.PI / 2);
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mid = (t) => t === 'globe' || t === 'gbanner' || t === 'bollard' || t === 'copper' || t === 'dgtwin', reach = (t) => (t === 'led' ? 0.8 : 1.5); // 빛 웅덩이 가운데: 머리가 기둥 위면 기둥 밑, 아니면 머리 쪽
  const glows = instanced(glowGeo, glowMat, P.lamps, terrain, opts, (l) => ({ x: mid(l.type) ? l.x : l.x + (l.ax || 0) * reach(l.type), z: mid(l.type) ? l.z : l.z + (l.az || 0) * reach(l.type), s: l.type === 'bollard' ? 3 : l.type === 'copper' ? 8 : l.type === 'globe' || l.type === 'lantern' || l.type === 'twin' ? 9 : l.type === 'led' ? 12 : l.type === 'mast' ? 18 : 13, dy: 0.08 }));
  glows.castShadow = glows.receiveShadow = false; glows.visible = false; glows.renderOrder = 2; group.add(glows);
  for (const l of P.lamps) colliders.push({ x: l.x, z: l.z, r: l.type === 'bollard' || l.type === 'lantern' ? 0.15 : l.type === 'mast' ? 0.3 : 0.25 });

  // 철망 공 화분 (opts.wireBalls: [x, z, 반지름]): 검은 쇠살 공(세로 고리 넷, 가로 고리 셋) 안에 둥근 풀포기 (하늘못 동쪽 정원 사진)
  for (const [bx, bz, r] of opts.wireBalls || []) {
    const parts = [];
    for (let k = 0; k < 4; k++) { const t = new THREE.TorusGeometry(r, 0.014, 4, 28); t.rotateY(k * Math.PI / 4); parts.push(colored(t, '#26282a')); }
    for (const lat of [-0.55, 0, 0.55]) { const t = new THREE.TorusGeometry(r * Math.cos(lat), 0.014, 4, 28); t.rotateX(Math.PI / 2); t.translate(0, r * Math.sin(lat), 0); parts.push(colored(t, '#26282a')); }
    const leaf = new THREE.IcosahedronGeometry(r * 0.72, 1); leaf.translate(0, -r * 0.12, 0); parts.push(colored(leaf, '#5d7d36'));
    const g = mergeGeometries(parts); g.translate(bx, terrain.heightAt(bx, bz) + r * 0.92, bz);
    const m = new THREE.Mesh(g, solid); m.castShadow = !!opts.shadows; m.receiveShadow = true; group.add(m);
    colliders.push({ x: bx, z: bz, r });
  }

  // 벤치: 나무 판 + 콘크리트 다리
  const benchGeo = mergeGeometries([
    colored(box(1.8, 0.06, 0.12, 0, 0.45, -0.18), '#8a5b3a'), colored(box(1.8, 0.06, 0.12, 0, 0.45, 0), '#94633f'), colored(box(1.8, 0.06, 0.12, 0, 0.45, 0.18), '#8a5b3a'),
    colored(box(1.8, 0.12, 0.05, 0, 0.72, 0.3), '#94633f'), colored(box(1.8, 0.12, 0.05, 0, 0.88, 0.32), '#8a5b3a'),
    colored(box(0.12, 0.42, 0.5, -0.75, 0.21, 0.05), '#a9a7a1'), colored(box(0.12, 0.42, 0.5, 0.75, 0.21, 0.05), '#a9a7a1'),
    colored(box(0.08, 0.5, 0.06, -0.75, 0.62, 0.31), '#a9a7a1'), colored(box(0.08, 0.5, 0.06, 0.75, 0.62, 0.31), '#a9a7a1'),
  ]);
  group.add(instanced(benchGeo, solid, P.benches, terrain, opts));

  // 건물 안내판
  if (P.signs.length) {
    const st = signTexture(P.signs.map((s) => s.name));
    const signMat = new THREE.MeshStandardMaterial({ map: st.tex, roughness: 0.5 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.4, metalness: 0.4 });
    const sg = new THREE.Group();
    P.signs.forEach((s, i) => {
      const g = new THREE.BoxGeometry(0.62, 1.7, 0.1);
      const u0 = (i % st.cols) / st.cols, v1 = 1 - Math.floor(i / st.cols) / st.rows, du = 1 / st.cols, dv = 1 / st.rows;
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * du, v1 - dv + uv.getY(k) * dv);
      const face = new THREE.Mesh(g, signMat);
      face.position.set(s.x, terrain.heightAt(s.x, s.z) + 1.3, s.z); face.rotation.y = s.rot;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.18), postMat);
      base.position.set(s.x, terrain.heightAt(s.x, s.z) + 0.22, s.z); base.rotation.y = s.rot;
      face.castShadow = base.castShadow = opts.shadows;
      sg.add(face, base);
      colliders.push({ x: s.x, z: s.z, r: 0.4 });
    });
    group.add(sg);
  }

  // 하늘못 물가 돌과 섬
  const pond = (opts.waters || []).find((w) => w.name === POND);
  if (pond) group.add(buildPond(pond, terrain, opts).group);

  // 상징물
  group.add(buildLandmarks(terrain, opts, colliders));

  const fall = makeFalling(opts);
  group.add(fall.points);
  let lastT = null;
  const update = (t, cam) => {
    T.time.value = t;
    const dt = lastT === null ? 0 : Math.min(0.1, t - lastT); lastT = t;
    if (cam) fall.update(dt, t, cam);
  };
  const setSeason = (season, falling) => { T.setSeason(season); fall.setKind(falling); };
  const setNight = (win) => {
    fall.setNight(win);
    lampMat.emissiveIntensity = win * 2.2;
    glows.visible = win > 0.05;
    glowMat.opacity = win * 0.55;
  };
  // 나무 자리 (행사 구경꾼·소품이 줄기나 덤불 안에 서지 않게): 키 큰 나무는 줄기, 덤불은 잎 덩이 반지름
  const TG = new Map(), cell = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  for (const t of P.trees) {
    const rad = SHRUB_SP.has(t.sp) ? (SPECIES_R[t.sp] || 1) * (t.s || 1) * 0.6 : 0.35 * (t.s || 1);
    const k = cell(t.x, t.z);
    if (!TG.has(k)) TG.set(k, []);
    TG.get(k).push([t.x, t.z, rad]);
  }
  const nearTree = (x, z, pad = 0) => {
    const n = Math.ceil((pad + 2) / 4), cx = Math.floor(x / 4), cz = Math.floor(z / 4);
    for (let i = cx - n; i <= cx + n; i++) for (let j = cz - n; j <= cz + n; j++) for (const [tx, tz, r] of TG.get(`${i},${j}`) || []) if (Math.hypot(x - tx, z - tz) < r + pad) return true;
    return false;
  };
  return { group, update, setNight, setSeason, treeCount: P.trees.length, lampCount: P.lamps.length, colliders, roadMask: P.mask, nearTree,
    seats: P.benches.map((b) => ({ x: b.x, z: b.z, y: terrain.heightAt(b.x, b.z), rot: b.rot, kind: 'bench' })) }; // 앉기 (game.js)
}

// ---------------------------------------------------------------- 떨어지는 것 (벚꽃잎, 낙엽, 눈, 비)
// 카메라 둘레 상자 안에서 내려오고, 상자를 벗어나면 반대편으로 돌아온다.
// 비 (몰입감, 사용자 2026-12-09): 같은 점 묶음(도형 하나)을 쓰되 점을 더 많이(빗줄기는 촘촘해야 비 같다) 좁은 상자에서 빠르게 떨어뜨린다.
// 꽃잎·낙엽·눈은 예전처럼 앞의 N0 개만 그린다. 점 그림은 세로 줄, 밤엔 어둡게. 매 프레임 새로 만드는 것은 없다.
// 점 그림은 늘 화면을 보고 가까울수록 커지니 빗줄기는 카메라 둘레 2m 기둥 안엔 두지 않는다 (렌즈 앞을 큰 줄이 가로지르지 않게)
function makeFalling(opts) {
  const N0 = opts.low ? 260 : 700, N = opts.low ? 650 : 1500, BX = 44, BY = 24;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), seed = new Float32Array(N);
  const r = rng(404);
  for (let i = 0; i < N; i++) { pos[i * 3] = (r() - 0.5) * BX; pos[i * 3 + 1] = r() * BY; pos[i * 3 + 2] = (r() - 0.5) * BX; seed[i] = r(); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sprite = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 32; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const tex = {
    petal: sprite((g) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(16, 16, 11, 6, 0.6, 0, Math.PI * 2); g.fill(); }),
    leaf: sprite((g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(16, 3); g.quadraticCurveTo(30, 16, 16, 29); g.quadraticCurveTo(2, 16, 16, 3); g.fill(); }),
    snow: sprite((g) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 14); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }),
    rain: sprite((g) => { const gr = g.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(15.25, 1, 1.5, 31); }),
  };
  const mat = new THREE.PointsMaterial({ size: 0.2, vertexColors: true, transparent: true, alphaTest: 0.35, depthWrite: false, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false; points.visible = false;
  const KIND = {
    petal: { size: 0.16, speed: 0.7, sway: 0.9, cols: ['#ffd9e4', '#ffe6ee', '#f7c3d3'] },
    leaf: { size: 0.24, speed: 1.1, sway: 1.2, cols: ['#e3b12f', '#d9822b', '#b8562a', '#f0cf45', '#9c5a2c'] },
    snow: { size: 0.11, speed: 1.3, sway: 0.4, cols: ['#ffffff'] },
    rain: { size: 0.75, speed: 10, sway: 0.03, cols: ['#d4dce6'], n: N, box: [26, 14], test: 0, opacity: 0.6, near: 2 }, // n: 점 수, box: 상자 가로·높이, test: 알파 자르기 없음, near: 카메라 둘레 빈 기둥
  };
  const wx = (v, c, B) => v - c > B / 2 ? v - B : v - c < -B / 2 ? v + B : v;
  let kind = null, center = null, count = N0, night = 0;
  const tint = () => mat.color.setScalar(kind === 'rain' ? 1 - 0.6 * night : 1); // 빗줄기는 밤에 어둡게 (점 재질은 빛을 안 받는다)
  const setKind = (k) => {
    if (k === kind) return;
    kind = k; points.visible = !!k;
    if (!k) return;
    const K = KIND[k], c = new THREE.Color(), [bx, by] = K.box || [BX, BY], o = center || { x: 0, y: 0, z: 0 };
    count = K.n || N0; geo.setDrawRange(0, count);
    for (let i = 0; i < count; i++) {
      c.set(K.cols[i % K.cols.length]); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      pos[i * 3] = o.x + (r() - 0.5) * bx; pos[i * 3 + 1] = o.y + (r() - 0.45) * by; pos[i * 3 + 2] = o.z + (r() - 0.5) * bx; // 상자 크기가 바뀌니 새 상자에 고루
    }
    geo.attributes.color.needsUpdate = true; geo.attributes.position.needsUpdate = true;
    mat.map = tex[k]; mat.size = K.size; mat.alphaTest = K.test ?? 0.35; mat.opacity = K.opacity ?? 1; mat.needsUpdate = true;
    tint();
  };
  const setNight = (win) => { if (Math.abs(win - night) < 0.02) return; night = win; tint(); };
  const update = (dt, t, cam) => {
    if (!kind) return;
    const K = KIND[kind], [bx, by] = K.box || [BX, BY];
    center = cam;
    for (let i = 0; i < count; i++) {
      const s = seed[i];
      let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      y -= K.speed * (0.7 + s * 0.6) * dt;
      x += Math.sin(t * (0.8 + s) + s * 40) * K.sway * dt + 0.25 * dt;
      z += Math.cos(t * (0.7 + s) + s * 17) * K.sway * dt;
      // 카메라 둘레 상자 안으로 감싸기
      x = wx(x, cam.x, bx); z = wx(z, cam.z, bx);
      if (y < cam.y - by * 0.45) y += by;
      if (y > cam.y + by * 0.55) y -= by;
      if (K.near) { const dx = x - cam.x, dz = z - cam.z; if (dx * dx + dz * dz < K.near * K.near) x += dx < 0 ? -2 * K.near : 2 * K.near; } // 카메라 둘레 빈 기둥 (비)
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    geo.attributes.position.needsUpdate = true;
  };
  return { points, setKind, setNight, update };
}

// ---------------------------------------------------------------- 상징물
function buildLandmarks(terrain, opts, colliders) {
  const g = new THREE.Group();
  const L = LANDMARKS;
  const white = new THREE.MeshStandardMaterial({ color: '#ecebe6', roughness: 0.6 });
  const granite = new THREE.MeshStandardMaterial({ color: '#b9b6ae', roughness: 0.8 });
  const bronze = new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.45, metalness: 0.6 });
  const shadow = (m) => { m.castShadow = opts.shadows; m.receiveShadow = opts.shadows; return m; };

  // 시립대학교탑: 바닥판 위에서 두 다리가 기울어 꼭대기에서 만나는 흰 Λ
  {
    const t = L.uosTower, y = terrain.heightAt(t.x, t.z);
    const tower = new THREE.Group();
    tower.add(shadow(new THREE.Mesh(new THREE.BoxGeometry(t.len, 0.5, t.dep), granite)).translateY(0.25));
    const H = 11, spread = t.len / 2 - 0.5; // 다리 밑동 바깥이 바닥판 안에
    for (const sgn of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.75, Math.hypot(H, spread), 0.9), white);
      leg.position.set(sgn * spread / 2, 0.5 + H / 2, 0); leg.rotation.z = sgn * Math.atan2(spread, H);
      tower.add(shadow(leg));
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 0.6), white); cap.position.set(0, 0.5 + H + 0.4, 0); tower.add(shadow(cap));
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 0.12), bronze); plate.position.set(0, 0.8, t.dep / 2 + 0.02); tower.add(plate);
    tower.position.set(t.x, y, t.z); tower.rotation.y = t.rot;
    g.add(tower);
    colliders.push({ x: t.x, z: t.z, r: t.len / 2, h: 12 });
  }
  // 정문 원형 화단 테두리
  {
    // 차도 경계석 바로 안쪽. 화단이 비탈에 있어 둘레 땅높이를 따라 휜 관으로 만든다
    const c = L.gateCircle, rr = c.r - 0.25, pts = [];
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2, x = c.x + Math.cos(a) * rr, z = c.z + Math.sin(a) * rr;
      pts.push(new THREE.Vector3(x, terrain.heightAt(x, z) + 0.12, z));
    }
    const ring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, 0.18, 6, true), granite);
    g.add(shadow(ring));
  }
  // 동문탑 (1988, 총동창회): 팔각 화강석 기둥, 둥근 머리, 날개 편 청동 장산곶매. 앞면에 교표와 '同門塔', 앞 오른쪽에 비스듬한 검은 머릿돌.
  // 위치: 위키미디어 공용 '서울시립대학교 동문탑.jpg'(2011, 남서쪽 길에서: 노란 연석이 둥글게 도는 섬 위, 뒤로 주차장과 대학본부 서쪽 끝)와
  // V-World 항공사진(섬 서쪽 반 (-184.5,-150.3) 에서 북북동으로 뻗은 기둥 그림자), 수치지형도 섬 경계(hqplaza.js). 예전 자리(-185.8,-132.4)는
  // 섬 남쪽 18m 큰길 가였다 (사용자 2026-12-05: "장산곶매 동상 위치도 잘못된 거 같아")
  {
    const t = L.alumniTower, y = terrain.heightAt(t.x, t.z) + 0.17; // 섬 윗면 (paths.js 섬: 경계석 높이)
    const a = new THREE.Group();
    const oct = (r0, r1, h, m) => { const g8 = new THREE.CylinderGeometry(r0, r1, h, 8); g8.rotateY(Math.PI / 8); return shadow(new THREE.Mesh(g8, m)); }; // 앞(+z)이 판판한 면
    a.add(oct(1.15, 1.2, 0.35, granite).translateY(0.0));          // 받침 턱
    a.add(oct(0.6, 0.76, 1.4, white).translateY(0.17 + 0.7));      // 아래 마디 (조금 퍼진다)
    a.add(oct(0.53, 0.6, 6.4, white).translateY(1.57 + 3.2));      // 기둥
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.55, 0.25, 24), new THREE.MeshStandardMaterial({ color: '#5a5650', roughness: 0.7 }));
    band.position.y = 8.1; a.add(shadow(band));
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.84, 0.6, 32), granite); head.position.y = 8.52; a.add(shadow(head));
    // 앞면: 교표 원판과 세로 '同門塔'
    const ap = (yy) => (0.6 + (0.53 - 0.6) * (yy - 1.57) / 6.4) * Math.cos(Math.PI / 8) + 0.012;
    const medal = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), bronze); medal.position.set(0, 6.9, ap(6.9)); a.add(medal);
    {
      const c = document.createElement('canvas'); c.width = 64; c.height = 256;
      const x2 = c.getContext('2d'); x2.fillStyle = '#1d1b19'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.font = 'bold 52px serif';
      ['同', '門', '塔'].forEach((ch, k) => x2.fillText(ch, 32, 46 + k * 82));
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.68), new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: 0.7, depthWrite: false }));
      lab.position.set(0, 5.2, ap(5.2)); a.add(lab);
    }
    // 머릿돌: 기둥 앞 오른쪽, 뒤로 젖힌 검은 돌판
    const plaque = new THREE.Group();
    const pb = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.25, 0.5), granite); pb.position.y = 0.12; plaque.add(shadow(pb));
    const pf = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.14), new THREE.MeshStandardMaterial({ color: '#2b2a29', roughness: 0.35 }));
    pf.position.set(0, 0.5, 0); pf.rotation.x = -0.45; plaque.add(shadow(pf));
    plaque.position.set(0.75, 0, 1.55); plaque.rotation.y = -0.15; a.add(plaque);
    // 독수리 (m 단위, +z = 기둥 앞면, +x = 앞에서 보아 오른쪽): 위키미디어 공용 2011 사진, 뉴스레터 87호 사진, 동대문구청 VR 360도 사진(2023) 모두
    // 남서쪽에서 보아 두 날개를 앞면과 나란히 위로 치켜들었다. 왼쪽 날개가 더 가파르고 길다 (3m, 50° 남짓, 끝이 앞으로), 오른쪽은 2.4m 30° 남짓.
    // 몸통은 머리 지름(1.84m)의 반 남짓 너비에 키 1.8m, 머리를 오른쪽으로 돌리고 꽁지는 왼쪽 아래. 날개 끝 사이 너비는 머리 지름의 2.5배쯤
    const eagle = new THREE.Group();
    const perch = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), bronze); perch.scale.set(1.3, 0.35, 1.0); perch.position.y = 0.08; eagle.add(perch);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), bronze); body.scale.set(0.8, 1.7, 0.75); body.position.set(0.05, 0.95, 0); body.rotation.z = -0.22; eagle.add(body);
    const ehead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bronze); ehead.scale.set(1.25, 1, 0.95); ehead.position.set(0.3, 1.75, 0.08); eagle.add(ehead);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 6), bronze); beak.rotation.z = -Math.PI / 2 - 0.35; beak.position.set(0.6, 1.68, 0.1); eagle.add(beak);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.75, 5), bronze); tail.scale.set(1, 1, 0.3); tail.rotation.z = -2.2; tail.position.set(-0.45, 0.42, -0.08); eagle.add(tail);
    for (const [s, L, el, sw] of [[-1, 3.0, 0.93, -0.55], [1, 2.4, 0.6, 0.1]]) {
      // 날개: 뿌리에서 끝으로 앞 가장자리는 곧게, 뒤 가장자리는 깃 끝이 톱니처럼
      const P = [[0, 0.18], [0.5, 0.26], [L * 0.6, 0.2], [L, 0.06], [L * 0.94, -0.1], [L * 0.88, -0.02], [L * 0.8, -0.22], [L * 0.73, -0.12], [L * 0.64, -0.36], [L * 0.5, -0.44], [L * 0.3, -0.5], [0.1, -0.42]];
      const wing = new THREE.Shape(P.map(([u, v]) => new THREE.Vector2(s * u, v)));
      const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.08, bevelEnabled: false }); wg.translate(0, 0, -0.04);
      const w = new THREE.Mesh(wg, bronze); w.position.set(s * 0.24, 1.35, -0.05); w.rotation.z = s * el; w.rotation.y = s * sw; // sw: 끝을 뒤로 (왼쪽 날개는 앞으로: 가까운 360도 사진에서 더 길어 보인다)
      eagle.add(w);
    }
    eagle.position.y = 8.82; a.add(eagle);
    for (const m of eagle.children) shadow(m);
    a.position.set(t.x, y, t.z); a.rotation.y = -0.38; // 앞면이 남남서 (갈림목 쪽 길)
    g.add(a);
    colliders.push({ x: t.x, z: t.z, r: 1.0, h: 10 });
    { const c = Math.cos(a.rotation.y), sn = Math.sin(a.rotation.y); colliders.push({ x: t.x + 0.75 * c + 1.55 * sn, z: t.z - 0.75 * sn + 1.55 * c, r: 0.6, h: 1 }); } // 머릿돌
  }
  // '갤러리 빨간벽돌' 담: 앞(북쪽)에서 보아 왼쪽(동쪽) 2/5 에 두 아이가 담 위에 앉아 다리를 앞으로 늘어뜨린다 (큰 아이는 내려다보고 작은 아이는 올려다본다)
  {
    const W = L.galleryWall, len = W.x1 - W.x0, cx = (W.x0 + W.x1) / 2, front = W.z - W.t / 2;
    const gy = [W.x0, cx, W.x1].map((x) => terrain.heightAt(x, W.z)), base = Math.min(...gy) - 0.3, top = Math.max(...gy) + W.h;
    const box = new THREE.BoxGeometry(len, top - base, W.t), uv = box.attributes.uv;
    const dims = [[W.t, top - base], [W.t, top - base], [len, W.t], [len, W.t], [len, top - base], [len, top - base]]; // +x -x +y -y +z -z
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / 1.2, uv.getY(i) * dims[f][1] / 1.2); }
    const wall = shadow(new THREE.Mesh(box, new THREE.MeshStandardMaterial({ map: brickTexture(), color: new THREE.Color().setRGB(1.25, 1.18, 1.12), roughness: 0.9 }))); // 사진의 밝은 주황 벽돌
    wall.position.set(cx, (top + base) / 2, W.z); g.add(wall);
    for (let s = 0.2; s < len; s += 0.45) colliders.push({ x: W.x0 + s, z: W.z, r: 0.28, h: top - base });
    // 쇠 글자: 앞면 오른쪽 가운데
    {
      const c = document.createElement('canvas'); c.width = 512; c.height = 64;
      const x2 = c.getContext('2d'); x2.fillStyle = '#3a2f27'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.font = 'bold 44px sans-serif';
      x2.fillText('갤러리 빨간벽돌', 256, 34);
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.15), new THREE.MeshStandardMaterial({ map: tx, transparent: true, roughness: 0.6, metalness: 0.3, depthWrite: false }));
      lab.rotation.y = Math.PI; lab.position.set(W.x1 - 0.64 * len, top - 0.36, front - 0.006); g.add(lab);
    }
    const patina = new THREE.MeshStandardMaterial({ color: '#8f927e', roughness: 0.55, metalness: 0.15 }); // 녹청 든 옷
    const skin = new THREE.MeshStandardMaterial({ color: '#937454', roughness: 0.5, metalness: 0.15 });
    const limb = (r, l, m, x, y, z, rx = 0, rz = 0) => { const q = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 8), m); q.position.set(x, y, z); q.rotation.set(rx, 0, rz); return shadow(q); };
    const child = (x, s, up) => {
      const k = new THREE.Group(), zc = W.z - 0.02;
      k.add(limb(0.12 * s, 0.26 * s, patina, 0, top + 0.31 * s, zc + 0.02, up ? -0.12 : 0.18));              // 몸통 (셔츠)
      const head = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.1 * s, 12, 10), skin));
      head.position.set(0, top + 0.63 * s, zc + (up ? 0.03 : -0.05)); k.add(head);
      for (const sd of [-1, 1]) {
        k.add(limb(0.058 * s, 0.24 * s, patina, sd * 0.07 * s, top + 0.07 * s, zc - 0.14 * s, Math.PI / 2));  // 넓적다리 (반바지)
        k.add(limb(0.045 * s, 0.3 * s, skin, sd * 0.075 * s, top - 0.17 * s, front - 0.06));                 // 정강이: 담 앞으로 늘어뜨림
        k.add(limb(0.035 * s, 0.3 * s, skin, sd * 0.17 * s, top + 0.2 * s, zc - 0.02, 0, sd * 0.12));       // 팔: 담 위를 짚는다
      }
      k.position.x = x; g.add(k);
    };
    child(W.x1 - 0.2 * len, 1.0, false);
    child(W.x1 - 0.33 * len, 0.85, true);
  }
  return g;
}
