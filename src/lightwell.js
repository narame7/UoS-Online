// 미래관 동쪽 선큰 마당 (지하층 앞 낮은 마당)과 그리로 내려가는 남동 계단.
// 근거: 국토지리정보원 1:5000 수치지형도 37705063
//   옹벽 F004 …000798 (콘크리트, 높이 3.0m, 상단선) (-196.8,-152.9)(-197.5,-162.3)(-198.0,-169.3): 미래관 동쪽 면이 4m 들어간 자리(z -169 ~ -153) 앞을 곧게 따라간다
//   계단 C039 …000153 (폭 3.9m) x -200.2 ~ -196.3, z -145.4 ~ -152.9: 앞 광장 남동 모서리에서 북쪽으로 그 띠까지. 옹벽은 계단 북쪽 끝에서 시작한다
//   35m 등고선이 옹벽 위(동쪽 차도와 인도 높이)를 따라간다
//   캠퍼스맵 33번 사진 3 (2016, 남동쪽에서): 동쪽 면 앞 인도 가를 따라 사람 허리 높이 쇠 난간(세로 살)이 서 있고 그 너머로 건물 아래층이 내려간다
//   캠퍼스맵 33번 층 안내: 지하 1층(강의실, 학생 라운지), 지하 2층(강의실, 학생회실)
// 그래서 띠는 인도보다 3m 낮은 마당이고 계단은 광장에서 북쪽으로 내려간다. 전에는 계단이 북쪽으로 올라가 둔덕 위로 이어졌다.
// 마당 바닥 쪽 건물 면의 유리문과 창은 사진이 없어 짐작 (계단이 닿는 곳이니 문이 있어야 한다).
// 5m 지형 격자로는 곧은 옹벽을 깎을 수 없어 garage.js 경사로처럼 마당 안은 지형을 그리지 않고(셰이더 구멍) 높이는 마당 바닥, 계단 단으로 바꾼다.
import * as THREE from 'three';
import { boxXRec, expandBoxRecs } from './boxni.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { meshHeight } from './paths.js';
import { rectBox, outRect } from './pip.js';

// o: 계단 위 끝 가운데, t: 북쪽(계단이 내려가는 쪽). u = t 방향, v = 동쪽.
// stair: 계단 길이, len: 북쪽 끝(북동 1층 별동 남쪽 면), v0/v1: 서쪽(계단 서쪽 가)·동쪽(옹벽 선), face: 건물 동쪽 면(u 7.7 → 23.4), corner: 건물 남쪽 면 u
export const WELLS = [
  { name: '미래관 동쪽 선큰 마당', building: '미래관', o: [-198.25, -145.55], t: [-0.0762, -0.9971], stair: 7.2, len: 23.4,
    v0: -1.95, v1: 2.0, face: [-1.37, -1.26], corner: 7.68, depth: 3.0, door: 10.4, windows: [12.6, 22.6] },
  // 조형관 L자 안쪽 (서쪽 동 동쪽 면과 본동 남쪽 면 사이) 선큰 마당. 근거: 수치지형도 37705063
  //   옹벽 F004 …000803 (콘크리트, 높이 5.0m, 상단선) (-270.1,-105.0)(-270.7,-114.1)(-271.4,-124.1): 동쪽 광장 높이에서 5m 내려간 마당의 동쪽 벽
  //   계단 C039 …000141 (폭 1.8m) x -273.4 ~ -270.6, z -105.1 ~ -120.0: 옹벽 안쪽을 따라 남쪽 끝(광장 높이)에서 북쪽으로 내려간다
  //   조형관 건물(7층) 고리의 L자 안쪽 = 마당 서쪽은 서쪽 동 동쪽 면, 북쪽 끝은 본동 남쪽 면
  //   V-World 항공사진: x -277 ~ -270, z -124 ~ -103 짙은 그늘 띠 (게임은 잔디와 나무였다)
  // stairV: 계단은 v stairV ~ v1(옹벽) 만, 그 서쪽(건물 쪽)은 처음부터 마당 바닥 (남쪽 끝은 벽 + 난간). 마당 쪽 건물 면 문·창은 사진이 없어 짐작
  { name: '조형관 동쪽 선큰 마당', building: '조형관', o: [-271.5, -105.15], t: [-0.067, -0.998], stair: 14.9, len: 20.3,
    v0: -5.4, v1: 1.4, stairV: -0.9, face: [-5.14, -4.92], corner: 0, depth: 5.0, door: 17.4, windows: [1.5, 13.5] },
];
const RISE = 0.155, RAIL = 1.05, COPE = 0.3;

// 웰니스센터(북쪽)·법학관(남쪽) 사이 선큰 마당 (하늘로 열린 틈). 근거:
//   수치지형도 건물 …3089 (법학관·웰니스센터 한 몸, 5층) 고리가 빼 둔 안마당: 북쪽 가 (-288.1,102.0) → (-212.9,99.9), 남쪽 가 (법학관 북쪽 벽)
//   (-287.6,109.3)(-246.2,106.3)(-213.4,104.0). 사방이 건물이다. 법학관 벽 앞 무벽건물 …7953 (폭 1.5m, 74m) = 긴 평지붕 차양,
//   북쪽 가 x -232 ~ -229 무벽건물 …7951 (2.3 × 5m) 과 고리의 오목한 홈 = 북쪽 마당에서 내려오는 입구 (V-World 항공사진에도 가를 건너는 구조물)
//   캠퍼스맵 32번 사진 1(동쪽을 봄): 왼쪽 웰니스센터 면 아래층 유리, 그 앞 난간 경사로 두 단, 오른쪽 법학관 높은 유리 벽 앞 긴 차양, 바닥 회색 판석
//   사진 2(법학관 쪽을 봄): 아래층 유리문 줄 위 차양 판, 앞쪽 경사로가 서쪽으로 내려간다. 깊이는 한 층 (층 안내: 지하 1 ~ 2층) — 4m 는 짐작
// 틀: 북서 모서리 o 에서 동쪽(북쪽 가)으로 u, 남쪽으로 v (z 가 남쪽). 북쪽 면은 곧게 v = rim (수치지형도 가는 0 ~ 0.74 로 조금 휘었다).
// 경사로는 입구(u 56.3 ~ 58.6)에서 북쪽 면을 따라 서쪽으로 내려가 층계참을 지나 바닥에 닿는다
export const COURTS = [
  { name: '웰니스센터 선큰 마당', o: [-288.1, 102.0], to: [-212.9, 99.9], rim: 0.5, vmax: 7.45,
    south: [[0, 7.31], [41.76, 5.47], [74.62, 4.08], [75.3, 4.06]], depth: 4.0,
    ramp: { entry: [56.3, 58.6], top: 56.3, land: [37.1, 39.5], bot: 20.3, w: 1.6 }, canopy: { h: 3.8, w: 1.5, gap: 0.15 },
    porch: [[-229.9, 103.5], [-232.2, 103.6], [-231.0, 98.7], [-229.0, 99.3]],
    buildings: ['법학관', '웰니스센터'] },
];
function courtFrame(C) {
  const dx = C.to[0] - C.o[0], dz = C.to[1] - C.o[1], len = Math.hypot(dx, dz), tx = dx / len, tz = dz / len, nx = -tz, nz = tx; // n: 북쪽
  const P = (u, v) => [C.o[0] + tx * u + nx * v, C.o[1] + tz * u + nz * v];
  const local = (x, z) => { const ex = x - C.o[0], ez = z - C.o[1]; return [ex * tx + ez * tz, ex * nx + ez * nz]; };
  const rect = (u0, u1, v0, v1) => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
  const sv = (u) => { const N = C.south; for (let i = 1; i < N.length; i++) if (u <= N[i][0]) return N[i - 1][1] + (N[i][1] - N[i - 1][1]) * (u - N[i - 1][0]) / (N[i][0] - N[i - 1][0]); return N[N.length - 1][1]; };
  return { ...C, o: C.o, len, tx, tz, nx, nz, P, local, rect, sv };
}
const inCourt = (F, x, z) => { const [u, v] = F.local(x, z); return u > 0 && u < F.len && v > F.rim - COPE && v < F.vmax; };

function frame(W) {
  const L = Math.hypot(...W.t), tx = W.t[0] / L, tz = W.t[1] / L, nx = -tz, nz = tx; // n: 동쪽
  const P = (u, v) => [W.o[0] + tx * u + nx * v, W.o[1] + tz * u + nz * v];
  const local = (x, z) => { const dx = x - W.o[0], dz = z - W.o[1]; return [dx * tx + dz * tz, dx * nx + dz * nz]; };
  const rect = (u0, u1, v0, v1) => [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
  const faceV = (u) => W.face[0] + (W.face[1] - W.face[0]) * Math.min(1, Math.max(0, (u - W.corner) / (W.len - W.corner)));
  return { ...W, tx, tz, nx, nz, P, local, rect, faceV, hole: rect(0, W.len, W.v0, W.v1) };
}
const inRect = (F, x, z) => { const [u, v] = F.local(x, z); return u > 0 && u < F.len && v > F.v0 && v < F.v1; };

// 지형 메시 전에 (미래관 앞 광장 고르기 뒤): 바닥 높이, 마당 옆 격자점, 벽을 마당 바닥까지 내릴 건물
export function planWells(data, terrain) {
  const wells = [];
  for (const W of WELLS) {
    const F = frame(W);
    // 옹벽 위 인도 높이 (옹벽 바깥 1.6m), 계단 위 광장 높이
    let rim = 0, n = 0;
    for (let u = W.stair + 1; u <= W.len - 1; u += 1) { rim += terrain.heightAt(...F.P(u, W.v1 + 1.6)); n++; }
    rim /= n;
    F.floor = rim - W.depth;
    // 구멍 안 격자점은 바깥 인도 높이로: 미래관 앞 광장 고르기가 그 점들을 광장 높이(2m 넘게 위)로 올려 옹벽 위 인도가 건물 쪽으로 기울었다.
    // 수치지형도 35m 등고선이 옹벽 위를 따라오다 z -150 에서 계단을 가로질러 건물 모서리로 돌아간다: 계단 위쪽 광장 모서리도 인도 높이쯤.
    // 계단 위 끝 바로 남쪽 점(top)은 그 동쪽 점(차도 모서리)과 같게: 계단 위 끝이 가로로 기울지 않게
    const { nx: NX, nz: NZ, step, x0, z0, h } = terrain, writes = [];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = x0 + i * step, z = z0 + j * step, [u, v] = F.local(x, z);
      if (u > 0 && u < W.len && v > W.v0 && v < W.v1) writes.push([j * NX + i, terrain.heightAt(...F.P(u, W.v1 + 1.6))]);
      else if (u > -step && u <= 0 && v > W.v0 && v < W.v1) writes.push([j * NX + i, h[j * NX + i + 1]]);
    }
    for (const [k, y] of writes) h[k] = y;
    // 마당에 닿는 건물 조각은 벽을 마당 바닥 밑까지 (world.js 건물 아래 끝)
    for (const b of data.buildings) {
      if (!b.campus || b.name !== W.building) continue;
      if (b.pts.some(([x, z]) => { const [u, v] = F.local(x, z); return u > W.corner - 1 && u < W.len + 1 && v > W.v0 - 1.5 && v < W.v1 + 1; })) b.sink = Math.min(b.sink ?? Infinity, F.floor);
    }
    wells.push(F);
  }
  const courts = [];
  for (const C of COURTS) {
    const F = courtFrame(C);
    // 가 높이: 북쪽 면 바깥 1.5m 땅 (웰니스센터 계단식 옥상 정원 자리 = 게임은 포장 마당) 평균
    let rim = 0, n = 0;
    for (let u = 1; u <= F.len - 1; u += 1) { rim += terrain.heightAt(...F.P(u, C.rim - 1.5)); n++; }
    F.rimY = rim / n; F.floor = F.rimY - C.depth;
    // 틈 안 격자점은 같은 u 의 북쪽 바깥 땅 높이로 (마당 둘레 지형이 구멍 쪽으로 꺼지지 않게)
    const { nx: NX, nz: NZ, step, x0, z0, h } = terrain, writes = [];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = x0 + i * step, z = z0 + j * step, [u, v] = F.local(x, z);
      if (u > 0 && u < F.len && v > C.rim - COPE && v < C.vmax) writes.push([j * NX + i, terrain.heightAt(...F.P(u, C.rim - 1.5))]);
    }
    for (const [k, y] of writes) h[k] = y;
    // 마당에 닿는 건물(법학관 조각, 웰니스센터 서쪽 조각)은 벽을 마당 바닥 밑까지
    for (const b of data.buildings) {
      if (!b.campus || !C.buildings.includes(b.name)) continue;
      if (b.pts.some(([x, z]) => { const [u, v] = F.local(x, z); return u > -1 && u < F.len + 1 && v > C.rim - 1 && v < C.vmax + 1; })) b.sink = Math.min(b.sink ?? Infinity, F.floor);
    }
    courts.push(F);
  }
  return {
    wells, courts,
    keep: [...wells.map((F) => F.rect(-0.6, F.len + 0.3, F.v0 - 0.6, F.v1 + 0.6)), ...courts.map((F) => F.rect(-0.6, F.len + 0.6, F.rim - 1.0, F.vmax + 0.3))], // 나무, 잔디 소품, 틈 메우기가 들어가지 않을 자리
    holes: [...wells.map((F) => F.hole), ...courts.map((F) => F.rect(0, F.len, F.rim - COPE, F.vmax))], // 길 그림을 빼는 볼록 다각형
  };
}

// 지형 메시를 만든 뒤: 구멍 안 높이는 계단 단, 마당 바닥
export function wellHeights(WP, terrain) {
  if (!WP?.wells.length && !WP?.courts?.length) return;
  const MH = meshHeight(terrain), base = terrain.heightAt.bind(terrain);
  for (const F of WP.courts) {
    const R = F.ramp;
    F.MH = MH;
    F.top = MH(...F.P((R.entry[0] + R.entry[1]) / 2, F.rim - COPE - 0.8)); // 입구 (북쪽 바깥 포장)
    const mid = (F.top + F.floor) / 2;
    F.rampY = (u) => (u >= R.top ? F.top : u >= R.land[1] ? mid + (F.top - mid) * (u - R.land[1]) / (R.top - R.land[1]) : u >= R.land[0] ? mid : u >= R.bot ? F.floor + (mid - F.floor) * (u - R.bot) / (R.land[0] - R.bot) : F.floor);
    F.yAt = (u, v) => (v >= F.rim - 0.01 && v <= F.rim + R.w && u >= R.bot && u <= R.entry[1] ? F.rampY(u) : F.floor);
  }
  for (const F of WP.wells) {
    F.MH = MH;
    F.top = MH(...F.P(0, ((F.stairV ?? F.v0) + F.v1) / 2)); // 계단 위 끝 광장 (그려진 지형 높이)
    F.steps = Math.max(2, Math.round((F.top - F.floor) / RISE));
    F.rise = (F.top - F.floor) / F.steps;
    F.tread = F.stair / F.steps;
    F.yAt = (u, v) => (u >= F.stair || (F.stairV !== undefined && v < F.stairV) ? F.floor : Math.max(F.floor, F.top - F.rise * Math.max(1, Math.ceil(u / F.tread - 1e-6))));
  }
  // 상자 밖이면 local 을 셈하지 않는다 (pip.js rectBox: 답이 같다)
  const wB = WP.wells.map((F) => rectBox(F.P, 0, F.len, F.v0, F.v1)), cB = WP.courts.map((F) => rectBox(F.P, 0, F.len, F.rim, F.vmax));
  terrain.heightAt = (x, z) => {
    for (let k = 0; k < WP.wells.length; k++) {
      if (outRect(wB[k], x, z)) continue;
      const F = WP.wells[k], [u, v] = F.local(x, z);
      if (u > 0 && u < F.len && v > F.v0 && v < F.v1) return F.yAt(u, v);
    }
    for (let k = 0; k < WP.courts.length; k++) {
      if (outRect(cB[k], x, z)) continue;
      const F = WP.courts[k], [u, v] = F.local(x, z);
      if (u > 0 && u < F.len && v > F.rim && v < F.vmax) return F.yAt(u, v);
    }
    return base(x, z);
  };
}
export function wellHoles(WP) {
  return [...(WP ? WP.wells : []).map((F) => ({ o: F.o, t: [F.tx, F.tz], r: [0, F.len, F.v0, F.v1] })),
    ...(WP ? WP.courts : []).map((F) => ({ o: F.o, t: [F.tx, F.tz], r: [0, F.len, F.rim - COPE, F.vmax] }))];
}
// 선큰 마당(COURTS) 안: 출입구가 마당을 바라보는 벽에 생기지 않게 (옛 땅 높이에 문이 떠 있었다)
export function courtAt(WP) {
  if (!WP?.courts?.length) return () => false;
  return (x, z) => WP.courts.some((F) => inCourt(F, x, z));
}
export function wellHoleAt(WP) {
  if (!WP) return () => false;
  return (x, z) => WP.wells.some((F) => inRect(F, x, z)) || WP.courts.some((F) => inCourt(F, x, z));
}

// ---------------------------------------------------------------- 짓기
export function buildWells(WP, opts = {}) {
  const group = new THREE.Group(), colliders = [];
  if (!WP?.wells.length && !WP?.courts?.length) return { group, colliders };
  const lists = { wall: [], cope: [], floor: [], step: [], metal: [], glass: [], frame: [], pave: [], panel: [], lite: [] };
  // 틀 좌표 상자: u0..u1, v0..v1, y0..y1
  // 틀 기저로 돌리고 옮긴 상자 표시 (boxni.js boxXRec): 합칠 때 이어진 상자들을 한 배열에 펼쳐 적는다 (BoxGeometry → applyMatrix4 → translate → toNonIndexed 를 합친 것과 같은 값)
  const box = (F, list, u0, u1, v0, v1, y0, y1) => {
    const [cx, cz] = F.P((u0 + u1) / 2, (v0 + v1) / 2);
    list.push(boxXRec(u1 - u0, y1 - y0, v1 - v0, [new THREE.Matrix4().makeBasis(new THREE.Vector3(F.tx, 0, F.tz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(F.nx, 0, F.nz)), new THREE.Matrix4().makeTranslation(cx, (y0 + y1) / 2, cz)]));
  };
  const strip = (F, u0, u1, v0, v1, top) => { const c = F.rect(u0, u1, v0, v1); colliders.push({ pts: c, minx: Math.min(...c.map((p) => p[0])), maxx: Math.max(...c.map((p) => p[0])), minz: Math.min(...c.map((p) => p[1])), maxz: Math.max(...c.map((p) => p[1])), top }); };
  for (const F of WP.wells) {
    const MH = F.MH, low = F.floor - 0.3;
    // 마당 바닥 (밝은 콘크리트 블록), 계단 단 (화강석)
    const sv0 = F.stairV ?? F.v0; // 계단 서쪽 가
    box(F, lists.floor, F.stairV !== undefined ? 0 : F.stair - F.tread - 0.02, F.len + 0.2, F.v0, F.v1, low, F.floor + 0.02); // 계단 마지막 단(바닥 높이)부터, 건물 밑까지 (stairV: 건물 쪽 띠는 남쪽 끝부터)
    for (let k = 1; k < F.steps; k++) box(F, lists.step, (k - 1) * F.tread, k * F.tread + 0.02, sv0, F.v1, low, F.top - F.rise * k);
    // 계단 위 끝 화강석 턱 (광장 지형, 포장 가장자리를 덮는다): 0.5m 토막마다 바로 앞 광장 높이 + 6cm
    for (let v = sv0; v < F.v1 - 1e-6; v += 0.5) {
      const ve = Math.min(F.v1, v + 0.5);
      let y = -Infinity; for (const vv of [v, (v + ve) / 2, ve]) for (const u of [-COPE - 0.05, -0.15, -0.01]) y = Math.max(y, MH(...F.P(u, vv)));
      box(F, lists.cope, -COPE, 0.0, v - 0.01, ve + 0.01, low, y + 0.06);
    }
    // 옹벽 (동쪽 v1 바깥 0.3m, 남쪽 끝부터 북쪽 끝까지), 계단 서쪽 벽 (건물 남쪽 면까지). 1m 토막마다 바깥 그려진 땅 높이 + 갓돌
    const rail = [];
    const side = (v0, v1, vOut, u0, u1) => {
      for (let u = u0; u < u1 - 1e-6; u += 1) {
        const ue = Math.min(u1, u + 1), um = (u + ue) / 2;
        // 바깥 그려진 땅 (벽 위 띠 전체와 그 바깥): 갓돌이 어디서도 땅이나 인도 포장(+9cm 까지) 밑에 묻히지 않게
        const sgn = Math.sign(vOut - (v0 + v1) / 2), edge = sgn > 0 ? v0 : v1;
        let out = -Infinity;
        for (const uu of [u, um, ue]) for (const dv of [0.01, 0.15, 0.32, Math.abs(vOut - edge)]) out = Math.max(out, MH(...F.P(uu, edge + sgn * dv)));
        box(F, lists.wall, u, ue + 0.01, v0, v1, low, out + 0.03);
        box(F, lists.cope, u, ue + 0.01, v0 - 0.03, v1 + 0.03, out + 0.03, out + 0.12);
        if (out - F.yAt(Math.min(um, F.len - 0.01)) > 0.45) rail.push({ u, ue, v: edge + sgn * 0.15, y: out + 0.12 }); // 난간은 마당 쪽 가에서 15cm
      }
    };
    side(F.v1, F.v1 + COPE, F.v1 + COPE + 0.4, -COPE, F.len);
    // 계단 서쪽은 1m 두께 덩어리 (사진: 광장 모서리의 흰 덩어리). 옆 격자점을 인도 높이로 내려 건물 모서리 앞 지형이 꺼진 세모도 덮는다
    side(F.v0 - 1.0, F.v0, F.v0 - 1.4, -COPE, F.corner);
    // stairV: 건물 쪽 바닥 띠의 남쪽 끝 벽 (광장 높이까지, 갓돌, 난간), 계단 서쪽 가 난간 (단이 바닥보다 0.45m 넘게 높은 곳)
    if (F.stairV !== undefined) {
      let out = -Infinity;
      for (let v = F.v0; v <= sv0 + 1e-6; v += 0.5) for (const u of [-COPE - 0.35, -COPE - 0.05]) out = Math.max(out, MH(...F.P(u, v)));
      box(F, lists.wall, -COPE, 0.01, F.v0, sv0, low, out + 0.03);
      box(F, lists.cope, -COPE - 0.03, 0.03, F.v0, sv0 + 0.03, out + 0.03, out + 0.12);
      const y = out + 0.12, um = -COPE / 2;
      box(F, lists.metal, um - 0.03, um + 0.03, F.v0, sv0, y + RAIL - 0.05, y + RAIL);
      box(F, lists.metal, um - 0.015, um + 0.015, F.v0, sv0, y + 0.08, y + 0.11);
      for (let v = F.v0 + 0.1; v < sv0; v += 0.15) box(F, lists.metal, um - 0.008, um + 0.008, v - 0.008, v + 0.008, y, y + RAIL - 0.04);
      strip(F, -COPE, 0.02, F.v0, sv0 + 0.05, F.floor + F.depth + RAIL + 0.3);
      for (let u = F.tread; u < F.stair - 1e-6; u += 1) {
        const ue = Math.min(F.stair, u + 1), y0 = F.yAt(ue, sv0 + 0.01), y1 = F.yAt(u, sv0 + 0.01);
        if (y1 - F.floor < 0.45) continue;
        rail.push({ u, ue, v: sv0 + 0.15, y: Math.min(y0, y1) + 0.02, stairEdge: true });
        strip(F, u, ue, sv0 - 0.02, sv0 + 0.2, y1 + RAIL);
      }
    }
    // 쇠 난간 (사진: 가는 세로 살, 위 손잡이, 1.5m 마다 기둥)
    for (const R of rail) {
      box(F, lists.metal, R.u, R.ue + 0.01, R.v - 0.03, R.v + 0.03, R.y + RAIL - 0.05, R.y + RAIL);
      box(F, lists.metal, R.u, R.ue + 0.01, R.v - 0.015, R.v + 0.015, R.y + 0.08, R.y + 0.11);
      for (let k = 0; k < 8; k++) { const u = R.u + (k + 0.5) * (R.ue - R.u) / 8; box(F, lists.metal, u - 0.008, u + 0.008, R.v - 0.008, R.v + 0.008, R.y, R.y + RAIL - 0.04); }
      box(F, lists.metal, R.u - 0.025, R.u + 0.025, R.v - 0.025, R.v + 0.025, R.y - 0.05, R.y + RAIL);
    }
    // 걸어서 떨어지지 않게: 옹벽, 계단 옆 벽 위 충돌 띠 (마당 안에서도 벽이다)
    strip(F, -COPE, F.len, F.v1 - 0.05, F.v1 + COPE, F.floor + F.depth + RAIL + 0.3);
    strip(F, -COPE, F.corner, F.v0 - 1.0, F.v0 + 0.05, F.top + RAIL + 0.3);
    // 마당 쪽 건물 면: 유리 두짝문 (계단 발치 앞), 그 북쪽 띠창 (짐작)
    const fy = F.floor + 0.02, dv = (u) => F.faceV(u) + 0.04;
    { const u0 = F.door - 1.0, u1 = F.door + 1.0;
      box(F, lists.frame, u0 - 0.08, u1 + 0.08, dv(F.door) - 0.03, dv(F.door) + 0.05, fy, fy + 2.48);
      box(F, lists.glass, u0, u1, dv(F.door) + 0.05, dv(F.door) + 0.07, fy, fy + 2.4);
      box(F, lists.frame, F.door - 0.03, F.door + 0.03, dv(F.door) + 0.05, dv(F.door) + 0.09, fy, fy + 2.4);
      box(F, lists.metal, F.door - 0.2, F.door - 0.17, dv(F.door) + 0.08, dv(F.door) + 0.12, fy + 0.8, fy + 1.4);
      box(F, lists.metal, F.door + 0.17, F.door + 0.2, dv(F.door) + 0.08, dv(F.door) + 0.12, fy + 0.8, fy + 1.4); }
    { const [u0, u1] = F.windows, um = (u0 + u1) / 2;
      box(F, lists.frame, u0 - 0.08, u1 + 0.08, dv(um) - 0.03, dv(um) + 0.05, fy + 0.72, fy + 2.68);
      box(F, lists.glass, u0, u1, dv(um) + 0.05, dv(um) + 0.07, fy + 0.8, fy + 2.6);
      for (let u = u0; u <= u1 + 1e-6; u += (u1 - u0) / 7) box(F, lists.frame, u - 0.035, u + 0.035, dv(um) + 0.05, dv(um) + 0.1, fy + 0.8, fy + 2.6); }
  }
  for (const F of WP.courts) buildCourt(F, box, lists, colliders);
  const mats = {
    pave: new THREE.MeshStandardMaterial({ color: '#a9aaa6', roughness: 0.9 }),
    panel: new THREE.MeshStandardMaterial({ color: '#e4e5e1', roughness: 0.6 }),
    lite: new THREE.MeshStandardMaterial({ color: '#7f9aa3', roughness: 0.1, metalness: 0.5 }),
    wall: new THREE.MeshStandardMaterial({ color: '#b7b3ab', roughness: 0.92 }),
    cope: new THREE.MeshStandardMaterial({ color: '#cbc7bf', roughness: 0.85 }),
    floor: new THREE.MeshStandardMaterial({ color: '#c4bfb4', roughness: 0.9 }),
    step: new THREE.MeshStandardMaterial({ color: '#bdb9b1', roughness: 0.8 }),
    metal: new THREE.MeshStandardMaterial({ color: '#8f959b', roughness: 0.4, metalness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: '#28414c', roughness: 0.12, metalness: 0.5 }),
    frame: new THREE.MeshStandardMaterial({ color: '#555b61', roughness: 0.5, metalness: 0.4 }),
  };
  for (const [k, list] of Object.entries(lists)) {
    if (!list.length) continue;
    const m = new THREE.Mesh(mergeGeometries(expandBoxRecs(list)), mats[k]);
    m.castShadow = k !== 'glass' && k !== 'floor'; m.receiveShadow = true;
    if (k === 'wall') m.userData.noGroundCheck = true; // 벽 윗면은 갓돌 속에 묻힌다 (바닥 겹침 검사가 보이는 면만 보게)
    group.add(m);
  }
  return { group, colliders };
}

// 웰니스센터 선큰 마당: 판석 바닥, 북쪽 옹벽(갓돌, 흰 난간)과 그 안쪽 유리 면, 입구와 작은 지붕(…7951), 경사로(층계참, 난간),
// 남쪽 법학관 아래층 유리 벽과 긴 차양(…7953)
function buildCourt(F, box, lists, colliders) {
  const MH = F.MH, fl = F.floor, low = fl - 0.3, S = F.rim, R = F.ramp, [e0, e1] = R.entry;
  const col = (c, top) => colliders.push({ pts: c, minx: Math.min(...c.map((p) => p[0])), maxx: Math.max(...c.map((p) => p[0])), minz: Math.min(...c.map((p) => p[1])), maxz: Math.max(...c.map((p) => p[1])), top });
  box(F, lists.pave, 0, F.len, S, F.vmax, low, fl + 0.02);
  const rail = (u, ue, v, y) => {
    box(F, lists.metal, u, ue + 0.01, v - 0.03, v + 0.03, y + RAIL - 0.05, y + RAIL);
    box(F, lists.metal, u, ue + 0.01, v - 0.015, v + 0.015, y + 0.1, y + 0.13);
    for (let k = 0; k < 6; k++) { const uu = u + (k + 0.5) * (ue - u) / 6; box(F, lists.metal, uu - 0.008, uu + 0.008, v - 0.008, v + 0.008, y, y + RAIL - 0.04); }
    box(F, lists.metal, u - 0.025, u + 0.025, v - 0.025, v + 0.025, y - 0.05, y + RAIL);
  };
  // 북쪽 옹벽: 1m 토막마다 바깥 그려진 땅 + 갓돌, 흰 난간. 입구 자리는 문턱 높이
  const cuts = [...new Set([...Array.from({ length: Math.ceil(F.len) }, (_, i) => i), e0, e1, F.len])].sort((a, b) => a - b);
  for (let i = 0; i < cuts.length - 1; i++) {
    const u = cuts[i], ue = cuts[i + 1], um = (u + ue) / 2;
    if (ue - u < 1e-3) continue;
    let out = -Infinity;
    for (const uu of [u, um, ue]) for (const dv of [0.01, 0.15, 0.32, 0.7]) out = Math.max(out, MH(...F.P(uu, S - COPE - dv)));
    if (um > e0 && um < e1) { box(F, lists.cope, u, ue, S - COPE, S + 0.04, low, Math.max(out, F.top) + 0.03); continue; }
    box(F, lists.wall, u, ue + 0.01, S - COPE, S, low, out + 0.03);
    box(F, lists.panel, u, ue + 0.01, S - COPE - 0.03, S + 0.03, out + 0.03, out + 0.14);
    rail(u, ue, S - COPE / 2, out + 0.14);
    // 마당 쪽 면: 아래층 유리문 줄(2.9m), 띠 틀, 위 밝은 유리 (흰 살 2m)
    const top = out - 0.05;
    box(F, lists.glass, u, ue + 0.01, S, S + 0.04, fl, fl + 2.9);
    box(F, lists.frame, u, ue + 0.01, S, S + 0.07, fl + 2.9, fl + 3.08);
    if (top > fl + 3.2) box(F, lists.lite, u, ue + 0.01, S, S + 0.04, fl + 3.08, top);
    if (Number.isInteger(u) && u % 2 === 0) { box(F, lists.frame, u - 0.03, u + 0.03, S, S + 0.08, fl, fl + 2.9); if (top > fl + 3.2) box(F, lists.panel, u - 0.03, u + 0.03, S, S + 0.07, fl + 3.08, top); }
  }
  col(F.rect(0, e0, S - COPE, S + 0.02), F.rimY + RAIL + 0.6);
  col(F.rect(e1, F.len, S - COPE, S + 0.02), F.rimY + RAIL + 0.6);
  // 입구 작은 지붕 (…7951): 입구 높이 + 2.8m 판, 바깥쪽 두 기둥
  { const [A, B, C, D] = F.porch, y = F.top + 2.8, g = new THREE.BoxGeometry(1, 1, 1), pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const lu = pa.getX(i) + 0.5, lv = pa.getZ(i) + 0.5, w = [(1 - lu) * (1 - lv), lu * (1 - lv), lu * lv, (1 - lu) * lv];
      pa.setXYZ(i, w[0] * A[0] + w[1] * B[0] + w[2] * C[0] + w[3] * D[0], pa.getY(i) > 0 ? y + 0.2 : y, w[0] * A[1] + w[1] * B[1] + w[2] * C[1] + w[3] * D[1]);
    }
    g.computeVertexNormals(); lists.panel.push(g);
    for (const [x, z] of [C, D]) {
      const p = new THREE.BoxGeometry(0.14, y - F.top + 0.3, 0.14); p.translate(x, (y + F.top - 0.3) / 2, z); lists.frame.push(p);
      col([[x - 0.12, z - 0.12], [x + 0.12, z - 0.12], [x + 0.12, z + 0.12], [x - 0.12, z + 0.12]], y + 0.2);
    } }
  // 경사로 (밝은 콘크리트): 입구 단, 위 비탈, 층계참, 아래 비탈을 윗면이 기운 덩어리로. 걷는 높이는 wellHeights 의 yAt.
  // 마당 쪽 가와 입구 단 동쪽 끝에 쇠 난간과 충돌 띠 (옆에서 올라타거나 떨어지지 않게)
  const wedge = (u0, u1, v0, v1, yb, ya, yc) => {
    const g = new THREE.BoxGeometry(1, 1, 1), pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const lu = pa.getX(i) + 0.5, top = pa.getY(i) > 0, lv = pa.getZ(i) + 0.5, u = u0 + (u1 - u0) * lu, [x, z] = F.P(u, v0 + (v1 - v0) * lv);
      pa.setXYZ(i, x, top ? ya + (yc - ya) * lu : yb, z);
    }
    g.computeVertexNormals(); lists.step.push(g);
  };
  const ends = [R.bot, R.land[0], R.land[1], R.top, e1];
  for (let i = 0; i < ends.length - 1; i++) wedge(ends[i], ends[i + 1], S + 0.04, S + R.w, low, F.rampY(ends[i]), F.rampY(ends[i + 1]));
  for (let u = R.bot + 1; u < e1 - 1e-6; u += 1.5) {
    const ue = Math.min(e1, u + 1.5), y = Math.min(F.rampY(u), F.rampY(ue));
    rail(u, ue, S + R.w - 0.05, y);
    col(F.rect(u, ue, S + R.w - 0.1, S + R.w + 0.02), Math.max(F.rampY(u), F.rampY(ue)) + RAIL);
  }
  box(F, lists.metal, e1 - 0.08, e1 - 0.02, S + 0.04, S + R.w, F.top + RAIL - 0.05, F.top + RAIL);
  box(F, lists.metal, e1 - 0.07, e1 - 0.03, S + 0.04, S + R.w, F.top + 0.1, F.top + 0.13);
  for (const v of [S + 0.1, S + R.w / 2, S + R.w - 0.05]) box(F, lists.metal, e1 - 0.075, e1 - 0.025, v - 0.025, v + 0.025, F.top - 0.05, F.top + RAIL);
  col(F.rect(e1 - 0.12, e1 + 0.02, S, S + R.w), F.top + RAIL);
  // 남쪽 (법학관 북쪽 벽 앞): 아래층 유리 벽 (1.8m 살), 그 앞 긴 평지붕 차양 (무벽건물 …7953, 폭 1.5m, 바닥 + 3.8m).
  // 기둥 없이 벽에서 내민 판: 캠퍼스맵 32번 사진 1(법학관 쪽 유리문 줄 위 판, 15m 남짓 보이는 데 기둥 없음)·사진 2(차양 끝 모서리 밑이 비어 있음)
  const CN = F.canopy;
  for (let u = 0; u < F.len - 1e-6; u += 1) {
    const ue = Math.min(F.len, u + 1), v = F.sv((u + ue) / 2);
    box(F, lists.glass, u, ue + 0.01, v - 0.06, v - 0.02, fl, fl + 3.3);
    if (Math.round(u * 10) % 18 === 0) box(F, lists.frame, u - 0.03, u + 0.03, v - 0.09, v - 0.02, fl, fl + 3.3);
    box(F, lists.panel, u, ue + 0.01, v - CN.gap - CN.w, v - CN.gap, fl + CN.h, fl + CN.h + 0.22);
  }
}
