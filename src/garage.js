// 지하 주차장 들머리 세 곳: 대운동장 밑 두 곳 (사용자 2026-12: "100주년 기념관 오른쪽 내려가는 길 아래에 지하 주차장으로 가는 길이 있고,
// 미래관 오른쪽 길로 내려가도 과학기술관 왼쪽에서 지하주차장으로 내려가는 길이 있다").
// 과 시대융합관 서쪽 (아래 RAMPS 셋째 줄).
// 근거: V-World 위성사진 z19 — 모두 지붕을 덮은 곧은 경사로.
//   서쪽(100주년기념관 동쪽 길 북쪽 끝): 짙은 청회색 골강판 지붕 약 7.5 x 19m, 남쪽 길에서 들어가 북쪽으로 내려간다.
//   동쪽(과학기술관 서쪽): 밝은 회색 골 진 폴리카보네이트 지붕 약 7.3 x 32m(5m 마다 가로보), 남쪽 길에서 북쪽으로 내려가고
//   북쪽 끝 바로 위 땅에는 차가 서 있다(그 밑이 지하).
//   수치지형도 1:5000 기타콘크리트구조물 윤곽이 두 지붕 자리와 맞고, 서쪽 경사로 동쪽에 옹벽 2.5m.
//   OSM 지하 주차 통로(tunnel=yes, layer=-1)가 두 경사로 밑 끝을 대운동장 밑으로 잇는다.
// 지형 5m 격자로는 곧은 벽을 깎을 수 없어 경사로 안은 지형 메시를 그리지 않고(셰이더 구멍) 높이는 경사로 바닥으로 바꾼다 (sunken.js 와 같은 방법).
// 달리는 차는 경사로를 내려가 어두운 입구로 들어가면 보이지 않고, 지하 통로를 지나 다른 경사로로 올라온다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { meshHeight } from './paths.js';
import { rectBox, outRect } from './pip.js';

// top: 들어가는 쪽(땅 높이) 지붕 모서리 두 점, bot: 내려간 끝(지하 입구) 두 점 — 수치지형도 기타콘크리트구조물 윤곽
export const RAMPS = [
  { name: '100주년기념관 동쪽', top: [[-315.0, -164.2], [-307.2, -164.7]], bot: [[-315.8, -183.2], [-308.5, -183.8]], drop: 2.6, roof: 'steel' },
  { name: '과학기술관 서쪽', top: [[-199.1, -262.7], [-191.7, -263.0]], bot: [[-201.3, -294.5], [-194.1, -294.9]], drop: 3.3, roof: 'poly' },
  // 시대융합관 서쪽 (대학본부와 사이): 수치지형도 '지하주차장입구' G003 …001431 (8 x 17m) 윤곽, V-World 위성사진 z19 밝은 회색 지붕(가로줄).
  //   설계 설명(VMSPACE, 시대융합관)대로 북쪽은 차량 순환도로, 남쪽(앞)은 중앙 보행로라 북쪽 길에서 들어가 남쪽으로 내려간다 (지상 5층, 지하 2층).
  //   지하 통로 자료가 없어 달리는 차는 이 경사로로 들어가지 않는다 (cars: false)
  { name: '시대융합관 서쪽', top: [[-124.4, -207.9], [-116.3, -208.6]], bot: [[-123.4, -190.9], [-116.0, -191.5]], drop: 3.3, roof: 'poly', cars: false, // 남동 모서리는 시대융합관 서쪽 벽(x -116.0) 밖으로
    aisle: { from: [-126.1, -218.7], to: [-123.5, -185.2], via: [[-121.4, -212.6]] } }, // OSM 주차 통로(경사로 서쪽 옆 잔디를 지나던 선)를 경사로 안으로
];
// 과학기술관 서쪽 주차장 (V-World 위성사진 z19, 수치지형도 옹벽·경사로 윤곽, 사용자 2026-12: "지하주차장 근처 길들이 삐뚤빼뚤").
//   OSM 주차장 면은 꼭짓점이 들쭉날쭉하고 통로가 경사로 지붕을 비스듬히 지나서, 실제 포장 자리로 다시 그린다:
//   서쪽은 대운동장 옹벽 선, 동쪽은 과학기술관 앞 보도(x -182), 남쪽 끝은 경사로 들머리와 벽돌 띠(대각선), 경사로 자리는 뺀다.
//   통로는 경사로 동쪽 벽과 나란히 북쪽으로 올라가 지붕 북쪽 끝 너머에서 서쪽으로 꺾인다.
//   주차 칸 (위성사진의 차 자리): 통로 북쪽 줄 6칸, 경사로 지붕 북쪽 끝 3칸, 통로 동쪽 세로줄 7칸.
const LOT = {
  near: [-190, -295],
  pts: [[-205.6, -312.1], [-181.8, -311.8], [-182.0, -283.0], [-186.0, -282.6], [-188.8, -262.5], [-191.6, -262.5],
    [-194.0, -295.2], [-201.4, -294.8], [-199.2, -262.5], [-202.2, -262.5]],
  rows: [
    { o: [-203.4, -306.5], u: [1, 0], n: [0, -1], count: 6 },
    { o: [-201.8, -301.1], u: [1, 0], n: [0, 1], count: 3 },
    { o: [-187.5, -283.6], u: [-0.0744, -0.9972], n: [0.9972, -0.0744], count: 7 },
  ],
  aisle: { from: [-194.2, -259.6], to: [-204.7, -302.7], pts: [[-194.2, -259.6], [-188.8, -264.0], [-191.6, -301.5], [-193.0, -303.8], [-201.1, -303.8]] }, // 서쪽 끝: 둥근 차도 끝(2.3m)이 서쪽 보도(x -205)를 덮지 않게
};
// 길 꼭짓점 옮기기: 과학기술관 남서쪽 삼거리에서 남북 길이 서쪽으로 꺾였다 돌아오던 것을 곧게 (위성사진 횡단보도 x -195.5..-190).
// 삼거리 점은 대학본부 북쪽 동서 길 가운데 선(항공사진 흰 점선 z -218, world.js ROAD_FIX)에 맞춰 1m 북쪽으로
const MOVES = [{ from: [-197.7, -215.5], to: [-194.0, -217.2] }, { from: [-196.7, -210.3], to: [-194.6, -210.3] }];
const CAR = new Set(['service', 'living_street', 'unclassified', 'residential', 'tertiary', 'secondary_link', 'secondary']);
const TH = 0.3, FLAT = 1.2, EASE = 0.22, OPEN = 2.7, RECESS = 4;

function frame(R) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const O = mid(...R.top), E = mid(...R.bot), L = Math.hypot(E[0] - O[0], E[1] - O[1]);
  const tx = (E[0] - O[0]) / L, tz = (E[1] - O[1]) / L, nx = -tz, nz = tx;
  const len = (s) => Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]), w = (len(R.top) + len(R.bot)) / 2;
  const W = (u, v) => [O[0] + tx * u + nx * v, O[1] + tz * u + nz * v];
  const local = (x, z) => { const dx = x - O[0], dz = z - O[1]; return [dx * tx + dz * tz, dx * nx + dz * nz]; };
  const rect = (u0, u1, v0, v1) => [W(u0, v0), W(u1, v0), W(u1, v1), W(u0, v1)];
  return { ...R, O, E, L, w, tx, tz, nx, nz, W, local, rect, hole: rect(0, L, -w / 2, w / 2) };
}

// 길 손질 (planGates 뒤, 길 그리기 전): 경사로 안에서 끝나는 차도, 지하 통로 끝은 경사로 밑 끝(지하 입구 앞)으로 모은다.
export function planGarage(data) {
  const ramps = RAMPS.map(frame);
  const near = (p, q, d = 1.5) => Math.hypot(p[0] - q[0], p[1] - q[1]) < d;
  for (const G of ramps) {
    const P = G.W(G.L - 0.5, 0);
    for (const r of [...data.roads, ...(data.tunnels || [])]) {
      if (r.area || r.pts.length < 2 || !(CAR.has(r.t) || r.tn)) continue;
      for (const k of [0, r.pts.length - 1]) {
        const [u, v] = G.local(...r.pts[k]);
        if (u > 0 && u < G.L + 1 && Math.abs(v) < G.w / 2) { r.pts[k] = P.slice(); if (!r.tn && G.cars !== false) r.ramp = 1; }
      }
    }
    // 경사로 옆을 지나던 통로 선을 경사로로: 바깥 길 끝 → 들머리 → 내려간 끝
    if (G.aisle) for (const r of data.roads) {
      if (r.area || r.sv !== 'parking_aisle' || r.pts.length < 2) continue;
      const a = r.pts[0], b = r.pts[r.pts.length - 1], A = G.aisle;
      if (!((near(a, A.from) && near(b, A.to)) || (near(b, A.from) && near(a, A.to)))) continue;
      r.pts = [A.from.slice(), ...A.via.map((p) => p.slice()), G.W(G.L * 0.4, 0), P.slice()];
    }
  }
  // 과학기술관 서쪽 주차장: 면, 통로, 주차 칸 줄
  const pip = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  const lot = data.areas.find((a) => a.t === 'amenity=parking' && pip(...LOT.near, a.pts));
  if (lot) { lot.pts = LOT.pts.map((p) => p.slice()); lot.rows = LOT.rows; }
  for (const r of data.roads) {
    if (r.area || r.sv !== 'parking_aisle' || r.tn) continue;
    const a = r.pts[0], b = r.pts[r.pts.length - 1];
    if ((near(a, LOT.aisle.from) && near(b, LOT.aisle.to)) || (near(b, LOT.aisle.from) && near(a, LOT.aisle.to))) {
      r.pts = LOT.aisle.pts.map((p) => p.slice()); if (near(b, LOT.aisle.from)) r.pts.reverse();
    }
  }
  for (const m of MOVES) for (const r of data.roads) for (const p of r.pts) if (near(p, m.from, 0.3)) { p[0] = m.to[0]; p[1] = m.to[1]; }
  // 나무, 가로등, 틈 메우기가 들어가지 않을 자리 (지붕보다 30cm 넓게)
  const keep = ramps.map((G) => G.rect(-0.3, G.L + 0.3, -G.w / 2 - 0.3, G.w / 2 + 0.3));
  return { ramps, keep, holes: ramps.map((G) => G.hole) };
}

// 지형 메시를 만든 뒤: 경사로 안 높이는 경사로 바닥. 들어가는 쪽 1.2m 는 바깥 길 높이(옆으로 기운 그대로)에서 가운데 높이로 맞춘다
export function garageHeights(GP, terrain) {
  if (!GP) return;
  const MH = meshHeight(terrain), base = terrain.heightAt.bind(terrain);
  const ease = (t) => { t = Math.min(1, Math.max(0, t)); const a = EASE, vm = 1 / (1 - a); return t < a ? vm * t * t / (2 * a) : t < 1 - a ? vm * (a / 2 + t - a) : 1 - vm * (1 - t) ** 2 / (2 * a); };
  for (const G of GP.ramps) {
    G.MH = MH;
    G.g0 = MH(...G.O);
    G.gL = Math.max(MH(...G.W(G.L + 1.5, -1.5)), MH(...G.W(G.L + 1.5, 1.5)));
    G.floorAt = (u, v = 0) => {
      const drop = G.drop * ease((u - FLAT) / (G.L - FLAT));
      const k = Math.min(1, Math.max(0, u / FLAT));
      return (u < FLAT ? MH(...G.W(0, v)) * (1 - k) + G.g0 * k : G.g0) - drop;
    };
    G.roofAt = (u) => { const a = G.g0 + 3.1, b = Math.max(G.gL + 2.7, a - 0.3); return a + (b - a) * Math.min(1, Math.max(0, u / G.L)); };
  }
  const rB = GP.ramps.map((G) => rectBox(G.W, 0, G.L, -G.w / 2, G.w / 2)); // 상자 밖이면 local 을 셈하지 않는다 (pip.js rectBox: 답이 같다)
  terrain.heightAt = (x, z) => {
    for (let k = 0; k < GP.ramps.length; k++) {
      if (outRect(rB[k], x, z)) continue;
      const G = GP.ramps[k], [u, v] = G.local(x, z);
      if (u > 0 && u < G.L && Math.abs(v) < G.w / 2) return G.floorAt(u, Math.max(-G.w / 2 + TH, Math.min(G.w / 2 - TH, v)));
    }
    return base(x, z);
  };
}

// 바닥 셰이더 구멍 (world.js 바닥 재질): [원점, 방향, u0 u1 v0 v1]
export function garageHoles(GP) {
  return (GP ? GP.ramps : []).map((G) => ({ o: G.O, t: [G.tx, G.tz], r: [0, G.L, -G.w / 2, G.w / 2] }));
}
// 차가 보이는 자리: 경사로 안, 지하 입구 앞까지 (지하 통로 위 차는 이 밖에서 숨긴다)
export function garageVisible(GP) {
  if (!GP) return () => false;
  return (x, z) => GP.ramps.some((G) => { const [u, v] = G.local(x, z); return u > -2 && u < G.L - 0.9 && Math.abs(v) < G.w / 2 + 2; });
}
export function garageHoleAt(GP) {
  if (!GP) return () => false;
  return (x, z) => GP.ramps.some((G) => { const [u, v] = G.local(x, z); return u > 0 && u < G.L && Math.abs(v) < G.w / 2; });
}

// ---------------------------------------------------------------- 무늬
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
// 골 진 지붕: 길이 방향 골 (한 장 = 폭 p m)
function ribTexture(base, rib, p, srgb = true) {
  const [c, g] = canvas(32, 8);
  g.fillStyle = base; g.fillRect(0, 0, 32, 8);
  g.fillStyle = rib; g.fillRect(0, 0, 5, 8); g.fillRect(16, 0, 2, 8);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.userData.period = p;
  return t;
}
// 높이 제한 바: 노랑 검정 빗금
function hazardTexture() {
  const [c, g] = canvas(64, 16);
  g.fillStyle = '#f2c230'; g.fillRect(0, 0, 64, 16);
  g.fillStyle = '#1d1d1d';
  for (let x = -16; x < 64; x += 16) { g.beginPath(); g.moveTo(x, 16); g.lineTo(x + 8, 16); g.lineTo(x + 16, 0); g.lineTo(x + 8, 0); g.closePath(); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

// ---------------------------------------------------------------- 짓기
export function buildGarage(GP, opts = {}) {
  const group = new THREE.Group(), colliders = [];
  if (!GP) return { group, colliders };
  const concrete = new THREE.MeshStandardMaterial({ color: '#b9b6ae', roughness: 0.92 });
  const asphalt = new THREE.MeshStandardMaterial({ color: '#4a4c50', roughness: 0.95 });
  const paint = new THREE.MeshStandardMaterial({ color: '#e0b830', roughness: 0.7 });
  const steel = new THREE.MeshStandardMaterial({ color: '#59616a', roughness: 0.55, metalness: 0.5 });
  const dark = new THREE.MeshBasicMaterial({ color: '#07080a', side: THREE.BackSide });
  const hazard = new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.6 });
  const roofs = {
    steel: new THREE.MeshStandardMaterial({ map: ribTexture('#4e5b66', '#3b4650', 0.25), roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }),
    poly: new THREE.MeshStandardMaterial({ map: ribTexture('#cfd3d4', '#a9afb2', 0.6), roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
  };
  for (const G of GP.ramps) {
    const parts = { concrete: [], asphalt: [], paint: [], steel: [], dark: [], hazard: [], roof: [] };
    const m4 = new THREE.Matrix4().makeBasis(new THREE.Vector3(G.tx, 0, G.tz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(G.nx, 0, G.nz)).setPosition(G.O[0], 0, G.O[1]);
    const box = (list, u0, u1, v0, v1, y0, y1) => {
      const g = new THREE.BoxGeometry(u1 - u0, y1 - y0, v1 - v0);
      g.translate((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2);
      list.push(g.applyMatrix4(m4));
    };
    const collide = (u0, u1, v0, v1, top) => {
      const c = G.rect(u0, u1, v0, v1), xs = c.map((p) => p[0]), zs = c.map((p) => p[1]);
      colliders.push({ pts: c, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs), top });
    };
    const hw = G.w / 2, iw = hw - TH, end = G.L + RECESS;
    // 바닥: 경사로 길이 방향 0.5m, 폭 4칸, 지하 입구 문턱까지 (그 안은 어둠 상자 바닥)
    {
      const fe = G.L - TH + 0.05, nu = Math.ceil(fe / 0.5), nv = 4, pos = [], idx = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const u = fe * i / nu, v = -iw + 2 * iw * j / nv, [x, z] = G.W(u, v);
        pos.push(x, G.floorAt(u, v), z);
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const nrm = g.attributes.normal; let up = 0; for (let k = 0; k < nrm.count; k++) up += nrm.getY(k);
      if (up < 0) { g.setIndex(idx.map((_, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]])); g.computeVertexNormals(); }
      parts.asphalt.push(g);
      // 가운데 노란 겹선 (들어가는 길 끝에서 입구 앞까지)
      for (const off of [-0.17, 0.07]) {
        const lp = [], li = [], n = Math.ceil((G.L - 1.5) / 0.5);
        for (let i = 0; i <= n; i++) for (const s of [0, 1]) { const u = 0.5 + (G.L - 1.5) * i / n, v = off + s * 0.1, [x, z] = G.W(u, v); lp.push(x, G.floorAt(u, v) + 0.012, z); }
        for (let i = 0; i < n; i++) { const a = i * 2; li.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setIndex(li); lg.computeVertexNormals();
        const ln = lg.attributes.normal; if (ln.getY(0) < 0) { lg.setIndex(li.map((_, k) => li[k - (k % 3) + [0, 2, 1][k % 3]])); lg.computeVertexNormals(); }
        parts.paint.push(lg);
      }
    }
    // 양옆 옹벽: 1.5m 토막, 위는 바깥 땅보다 1m (난간 높이), 밑은 바닥과 구멍 가장자리 바깥 땅 중 낮은 쪽보다 30cm 아래
    // (들어가는 쪽은 바닥이 가운데 땅 높이라, 옆으로 낮은 바깥 땅보다 벽 밑이 높으면 그 틈으로 지형 구멍 너머 하늘이 보였다)
    const outside = (u0, u1, sg) => { let hi = -Infinity; for (let k = 0; k <= 3; k++) { const u = u0 + (u1 - u0) * k / 3; hi = Math.max(hi, G.MH(...G.W(u, sg * (hw + 0.4))), G.MH(...G.W(u, sg * (hw + 1.2)))); } return hi; };
    const edgeLo = (u0, u1, sg) => { let lo = Infinity; for (let k = 0; k <= 3; k++) lo = Math.min(lo, G.MH(...G.W(u0 + (u1 - u0) * k / 3, sg * (hw + 0.02)))); return lo; };
    const segs = Math.ceil(G.L / 1.5), wallTop = [];
    for (const sg of [-1, 1]) for (let s = 0; s < segs; s++) {
      const u0 = G.L * s / segs, u1 = G.L * (s + 1) / segs;
      const top = Math.max(outside(u0, u1, sg) + 1.0, G.floorAt(u0) + 1.0), lo = Math.min(G.floorAt(u0), G.floorAt(u1), edgeLo(u0, u1, sg)) - 0.3;
      const [v0, v1] = sg < 0 ? [-hw, -iw] : [iw, hw];
      box(parts.concrete, u0, u1, v0, v1, lo, top);
      collide(u0, u1, v0, v1, top + 0.6);
      wallTop[(sg < 0 ? 0 : segs) + s] = top;
    }
    // 지하 입구: 끝벽(입구 위 상인방은 지붕까지), 입구 너머 어둠 상자, 들어갈 수 없게 막는 충돌체
    const yF = G.floorAt(G.L), roofL = G.roofAt(G.L);
    box(parts.concrete, G.L - TH, G.L, -hw, hw, yF + OPEN, roofL);
    box(parts.dark, G.L - TH - 0.02, end, -iw, iw, yF - 0.05, yF + OPEN + 0.01);
    collide(G.L - TH - 0.6, G.L, -hw, hw, roofL + 1);
    // 지붕: 들어가는 쪽에서 입구 쪽으로 땅을 따라 조금 기운 판, 옆과 앞으로 25cm 내밀고, 기둥은 옹벽 위에 4~5m 마다
    {
      const o = 0.25, a = -o, b = G.L + o, ya = G.roofAt(0), yb = roofL, k = (yb - ya) / G.L;
      const pitch = Math.atan2(yb - ya, G.L);
      const g = new THREE.BoxGeometry(Math.hypot(b - a, (b - a) * k), 0.1, G.w + 2 * o);
      // 지붕 무늬: 길이 방향 골 (판 크기에 맞춰 uv 반복)
      const uv = g.attributes.uv, pz = g.attributes.position, per = roofs[G.roof].map.userData.period;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (pz.getZ(i) + (G.w / 2 + o)) / per, pz.getX(i) / 2);
      g.rotateZ(pitch);
      g.translate((a + b) / 2, (ya + yb) / 2, 0); // (a + b) / 2 = L / 2: 가운데 높이는 두 끝의 가운데
      parts.roof.push(g.applyMatrix4(m4));
      const n = Math.max(2, Math.round(G.L / 4.8));
      for (let i = 0; i <= n; i++) {
        const u = 0.15 + (G.L - 0.3) * i / n, s = Math.min(segs - 1, Math.floor(u / (G.L / segs)));
        for (const sg of [-1, 1]) {
          const v = sg * (hw - TH / 2), top = wallTop[(sg < 0 ? 0 : segs) + s];
          box(parts.steel, u - 0.08, u + 0.08, v - 0.08, v + 0.08, top, G.roofAt(u) - 0.05);
        }
        // 가로보 (폴리카보네이트 지붕 밑에 보인다)
        box(parts.steel, u - 0.06, u + 0.06, -hw, hw, G.roofAt(u) - 0.22, G.roofAt(u) - 0.05);
      }
      // 지붕 가장자리 보 (긴 쪽)
      for (const sg of [-1, 1]) for (let i = 0; i < n; i++) {
        const u0 = 0.15 + (G.L - 0.3) * i / n, u1 = 0.15 + (G.L - 0.3) * (i + 1) / n, y = (G.roofAt(u0) + G.roofAt(u1)) / 2;
        box(parts.steel, u0, u1, sg * hw - 0.08, sg * hw + 0.08, y - 0.24, y - 0.05);
      }
    }
    // 높이 제한 바 (2.3m): 들어가는 쪽 첫 기둥 사이
    box(parts.hazard, 0.1, 0.3, -iw, iw, G.g0 + 2.3, G.g0 + 2.55);
    const mats = { concrete, asphalt, paint, steel, dark, hazard, roof: roofs[G.roof] };
    for (const k in parts) {
      if (!parts[k].length) continue;
      const m = new THREE.Mesh(mergeGeometries(parts[k].map((g) => (g.index ? g.toNonIndexed() : g))), mats[k]);
      m.castShadow = !!opts.shadows && k !== 'dark' && k !== 'paint' && k !== 'asphalt';
      m.receiveShadow = !!opts.shadows && k !== 'dark';
      m.userData.noGroundCheck = true; // 땅 밑으로 내려가는 바닥 (지형은 그 자리를 그리지 않는다)
      m.name = `${G.name}:${k}`;
      group.add(m);
    }
  }
  return { group, colliders };
}
