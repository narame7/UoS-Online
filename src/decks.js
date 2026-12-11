// 차도 다리 (OSM bridge=yes 인 차도 가운데 판 밑 땅이 2.5m 넘게 꺼진 곳: 전농로 경원선 위, 왕산로43길 등).
// 예전에는 bridges.js 가 이것도 보행 다리(폭 2.8m 흰 판과 난간)로 그리고 차도 그리기(paths.js)는 다리를 빼서, 차도가 철길 바닥까지
// 꺼지고 그 위로 흰 판 세 줄이 떠 있었다. 항공사진(전농로): 차도와 보도가 끊김 없이 철길 위를 지나고, 북쪽 철길에 판 그림자.
// 이제: 서로 가까운 차도 다리(오가는 차도를 따로 그린 큰길의 짝)와 그 옆 보도를 한 판으로 묶는다.
//   - 판 높이: 5m 격자 지형은 철길 마당의 깎인 벽을 비탈로 펴서 OSM 다리 끝이 비탈 중간(전농로 서쪽 끝 5.0m, 길 높이 10.7m)에
//     걸린다. 다리 끝에서 바깥으로 나가며 땅 오르막이 1m 에 0.1m 아래로 줄어드는 곳(어깨)을 찾고, 두 어깨 높이 사이를 곧게 잇는다.
//     어깨와 다리 끝 사이(진입로)는 땅을 그 높이까지 돋운다 (실제는 옹벽 위 흙 쌓기). paths.js 가 판 안 길, 선, 보도를 판 높이에 그린다
//   - 판 밑은 땅 그대로 (철길이 지나감). 판 아래 면과 옆 거더 면(1.4m), 양옆 콘크리트 난간벽(1m)
//   - 판 위는 걸을 수 있는 면 (groundAt: 사람, 달리는 차)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

const CAR = /^(primary|secondary|tertiary|trunk|residential|service|unclassified|living_street)(_link)?$/;
const SIDE = 3.5; // 바깥 차도 가장자리 밖 보도 폭 (전농로 다리 북쪽 보도, 항공사진 약 3.5m)
const GIRDER = 1.2, WALL_H = 1.0, WALL_T = 0.3;
// 판 폭을 항공사진으로 잰 다리 (가운데 기준 선 = 무리에서 가장 긴 차도, t 는 그 선의 진행 방향 오른쪽 +).
// 청량리역고가도로교: V-World 항공사진을 서쪽 가는 차도 선(OSM, 노란 가운데선 위)을 따라 펴서 잰 단면.
//   역 동쪽 (x -753 ~ -860): 북쪽 붉은 보도 바깥 가 +12, 남쪽 난간 -8.5. 역 앞 굽이 (x -950): 북쪽 보도 가 +11, 남쪽 역 건물 옥상 쪽 가 -10.
//   두 차도와 북쪽 보도가 끊김 없는 판 하나 (폭 20.5m 남짓). 동쪽 가는 차도 선은 남쪽으로 6.5m.
//   서쪽 반 (호 길이 s 240 ~ 406, 역 앞 굽이 너머 왕산로 쪽으로 내려가는 토막): 북쪽 붉은 보도 +4 ~ +7.5 (바깥 가 +8), 남쪽 가 -10 남짓.
//   그 사이 (s 140 ~ 200, 롯데 주차타워 옆)는 27m 옥상이 사진에서 판을 덮어 남쪽 가를 못 읽는다 (동쪽 반 폭을 그대로).
//   [s, 남쪽 가, 북쪽 가] 점 사이를 곧게 잇는다. 남쪽 가는 동쪽 가는 차도(-6.5 ± 3)가 판 밖으로 나가지 않게 -9.5 보다 안쪽으로 두지 않는다
//   2026-12-11 남쪽 가 s 116 ~ 272: 수치지형도 남쪽 보도 면(37705062 A003 …0830, 폭 5m) 바깥 가에서 0.3m 바깥으로
//   (보도 바깥 가 꼭짓점이 판 밖 땅 높이로 떨어지면 보도 삼각형이 톱니처럼 꺼진다. 넘친 0.3m 는 주차타워 벽 속). 항공사진은 7m 높이 판이
//   기복 변위로 북쪽에 4~5m 밀려 보여 (붉은 벽돌 보도 남쪽 가 항공 ↔ 수치지형도 5m) 남쪽 보도 대부분이 판 밖 땅 높이(철길 옆 바닥)에 깔렸다.
//   그 바깥 가는 수치지형도 롯데타워주차타워 북쪽 벽과 맞닿는다 (역 건물·주차타워 윤곽도 그 벽으로, building_overrides id:330258689)
//   2026-12-11 북쪽 가도 수치지형도 북쪽 보도 면(37705062 A003, 폭 3m, 게임 인도 면 그대로) 바깥 가 + 0.3 을 2m 마다 재어 줄인 점들.
//   항공(+12)은 역 동쪽 s 0 ~ 90 에서 4m 남짓 넓어 보도 바깥에 빈 판이 보였고, 서쪽 반(+8)도 1 ~ 2m 넓었다. 역 앞 s 156 ~ 200 은 조금 넓힘
//   2026-12-11 남쪽 가 s 0 ~ 90 넓힘: -9.5 는 밀린 항공 그대로였다. 항공 난간(s 5 ~ 40 에서 -9.5 ~ -11, 동쪽 끝 밀림 2m 남짓)과
//   수치지형도 도로경계(차도 남쪽 가 -9.7 ~ -8.5, 그 바깥 -14.4 ~ -13.5 에 또 한 줄)로 보아 판은 차도 가 바깥 3m 남짓까지
//   서쪽 반 s 340 ~ 406 남쪽 가 -10 → -11.2: 수치지형도 도로경계 남쪽 가가 -11 ~ -12.4 (서쪽 토막 2차로가 판 밖으로 나가지 않게)
const DECK_FIT = { 청량리역고가도로교: [[0, -13.0, 7.6], [50, -11.4, 9.6], [90, -9.6, 11.15], [100, -9.5, 11.55], [108, -9.5, 11.66], [116, -13.3, 11.76], [156, -13.3, 12.3], [195, -13.3, 12.59], [196, -13.55, 12.6], [198, -14.05, 12.45], [200, -14.55, 12.11],
  [204, -15.55, 11.13], [205, -15.8, 10.8], [206, -15.8, 10.47], [208, -15.8, 9.5], [210, -15.8, 9.36], [230, -15.5, 7.93], [234, -15.42, 7.65], [240, -15.3, 7.1], [245, -15.2, 7.08],
  [250, -14.97, 7.07], [262, -14.44, 6.93], [265, -14.3, 6.85], [270, -14.3, 6.71], [272, -14.3, 6.79], [280, -10, 7.12], [292, -10, 7.39], [320, -10, 7.28], [340, -11.2, 6.88], [344, -11.2, 6.78], [358, -11.2, 6.16],
  [376, -11.2, 6.23], [388, -11.2, 6.2], [396, -11.2, 6.47], [406, -11.2, 6.55]] };
// 갈래 판: 큰 판 가에서 갈라져 나가는 다리 차도. planDecks 가 큰 판 무리에 묶지만 판 폭(DECK_FIT) 밖이라 땅에 그려졌다.
// 청량리역 동쪽 역사 진입로: 고가 서쪽 끝 갈림목(흰 빗금 테두리)에서 남남서로 역 건물 동쪽 벽을 따라 가는 주차·택시 길.
//   OSM: 갈림목에서 내려가는 service 길과 그 남쪽 주차 통로 고리(parking_aisle) 모두 bridge=yes, layer=1.
//   게임은 판 남쪽 가에서 6m 아래 철길 마당 바닥으로 뚝 떨어졌다 (판 11.7m → 길 5.5m).
//   항공사진(V-World z19): 갈림목 차선과 화살표가 끊김 없이 이어지고, 북쪽 토막 밑으로 철길이 들어간다 (수치지형도 철길 선이 길 동쪽 가에서 끊김).
//   남쪽 260m 끝까지 길 양옆에 빗금 주차 칸, 노란 택시, 동쪽 가 벽 너머는 철길과 차량기지. 건축물대장(한화 민자역사): 3층이 철도시설(역 대합실 층).
//   P: 항공사진 길 가운데 어림 (남쪽 길 OSM 선 + 고리 두 줄 가운데). fit [s, 동쪽 가, 서쪽 가] (t 는 진행 방향 오른쪽 + = 서쪽):
//   서쪽 가는 수치지형도 보도 면(역 건물 북동 모서리를 도는 붉은 보도, 판 밖으로 나간 꼭짓점이 땅으로 떨어져 비탈이 졌다)을 덮고 게임 역 건물 동쪽 벽(t 5.5 ~ 12) 안까지 14 → 12, 동쪽 가는 항공 -13 남짓, 갈림목 쪽 s 15 ~ 80 은 -16 (북쪽 가는 3차로 정지선 동쪽 끝이 -15.6) (판 밑 게임 3m 가게 건물들은 판 밑에 든다).
//   남쪽 끝 s 232 부터는 게임 9m 건물(t -9 ~ -15.5)이 판을 뚫지 않게 -8.5.
//   높이: 북쪽 끝은 큰 판 높이 그대로 잇고, 남쪽 끝까지 그 평균 높이로 곧게 (잰 값 없음, 고리 길이라 끝까지 평평하다고 봄). 남쪽 끝은 난간벽으로 막는다
const BRANCH_DECKS = [
  { of: '청량리역고가도로교', name: '청량리역 동쪽 진입로', P: [[-843.9, 188.4], [-867.1, 227], [-878.7, 250.1], [-889, 268], [-916, 311], [-938, 349], [-960, 384], [-982, 414]],
    fit: [[0, -10, 14], [15, -16, 14], [30, -16, 12], [80, -16, 12], [110, -13, 12], [225, -13, 12], [232, -8.5, 12], [270, -8.5, 12]] },
];
const fitAt = (F, s) => { // F: [[s, lo, hi], ...] → [lo, hi]
  if (s <= F[0][0]) return [F[0][1], F[0][2]];
  for (let i = 1; i < F.length; i++) if (s <= F[i][0]) { const a = F[i - 1], b = F[i], u = (s - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
  return [F.at(-1)[1], F.at(-1)[2]];
};
const MG = 2; // at() 빠른 거르기 칸 크기
const RAIL_CLEAR = 7.0, RAMP = 0.06; // 철길 위 판 윗면은 땅에서 7m (전차선 밑 5.5m + 거더), 끝으로 6% 경사

// 꺾은선 위 가장 가까운 점: s (호 길이, 처음과 끝 조각은 밖으로 늘여 잰다), t (진행 방향 오른쪽 +)
function project(P, x, z) {
  let best = null, acc = 0;
  for (let i = 1; i < P.length; i++) {
    const [ax, az] = P[i - 1], [bx, bz] = P[i], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
    if (L < 1e-6) continue;
    const ux = ex / L, uz = ez / L, u = (x - ax) * ux + (z - az) * uz;
    const lo = i === 1 ? -Infinity : 0, hi = i === P.length - 1 ? Infinity : L, uc = Math.max(lo, Math.min(hi, u));
    const qx = ax + ux * uc, qz = az + uz * uc, d = Math.hypot(x - qx, z - qz);
    if (!best || d < best.d) best = { d, s: acc + uc, t: (x - ax) * -uz + (z - az) * ux };
    acc += L;
  }
  return best;
}
// project 와 같은 값을 더 빨리: 판 꺾은선 조각을 미리 재 두고, 조각 둘레 상자까지의 거리가 지금 가장 가까운 거리보다 멀면 건너뛴다
// (처음과 끝 조각은 밖으로 늘여 재므로 늘 잰다). 판 높이를 물을 때마다 꺾은선 전체를 훑어 로딩이 1초 넘게 걸렸다
function segsOf(P) {
  const S = []; let acc = 0;
  for (let i = 1; i < P.length; i++) {
    const [ax, az] = P[i - 1], [bx, bz] = P[i], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
    if (L < 1e-6) continue;
    S.push({ i, ax, az, ux: ex / L, uz: ez / L, L, acc, x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), open: i === 1 || i === P.length - 1 });
    acc += L;
  }
  return { S, n: P.length };
}
function projectSeg({ S, n }, x, z) {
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
// 꺾은선 위 호 길이 s 의 점과 오른쪽 법선 (처음과 끝 밖은 늘여서)
function pointAt(P, s) {
  let acc = 0;
  for (let i = 1; i < P.length; i++) {
    const [ax, az] = P[i - 1], [bx, bz] = P[i], L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) continue;
    if (s <= acc + L || i === P.length - 1) {
      const ux = (bx - ax) / L, uz = (bz - az) / L, u = s - acc;
      return { x: ax + ux * u, z: az + uz * u, nx: -uz, nz: ux };
    }
    acc += L;
  }
  return null;
}
const lenOf = (P) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; };
function inPoly(x, z, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }

// planBridges 뒤에 (지형 메시 전): 남은 차도 다리를 판으로 묶고 br 을 지운다 (paths.js 가 보통 길처럼 그리고, bridges.js 는 건너뛴다).
// 진입로 땅을 돋운다
export function planDecks(data, terrain) {
  // brLow: bridges.js 가 끝 높이로 본 틈이 작아 다리에서 뺀 차도. 홀로는 판을 만들지 않고, 다리 차도와 한 무리일 때만 판에 넣는다
  //   (청량리역 고가: 동쪽 가는 차도는 고가 한가운데(-987,154)에서 끝나 그 끝 땅 높이로 재면 틈이 없어, 땅바닥 철길 마당에 그려졌다)
  const cars = data.roads.filter((r) => (r.br || r.brLow) && !r.area && r.pts.length > 1 && CAR.test(r.t));
  const id = cars.map((_, i) => i), root = (i) => (id[i] === i ? i : (id[i] = root(id[i])));
  // brLow 조각은 이름(띄어쓰기 빼고)이 같은 차도하고만, 꺾은선 끝을 늘이지 않은 거리로 묶는다 (늘인 거리로는 600m 떨어진 망우로 조각과 역 옥상 주차장 길까지 묶였다)
  const nm = (r) => (r.name || '').replace(/\s/g, '');
  const segD = (P, x, z) => { let d = Infinity; for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL)); d = Math.min(d, Math.hypot(x - ax - ex * u, z - az - ez * u)); } return d; };
  for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) {
    const lim = (cars[a].w || 6) / 2 + (cars[b].w || 6) / 2 + 12, low = !cars[a].br || !cars[b].br;
    if (low) { if (nm(cars[a]) && nm(cars[a]) === nm(cars[b]) && (cars[a].pts.some((p) => segD(cars[b].pts, ...p) < lim) || cars[b].pts.some((p) => segD(cars[a].pts, ...p) < lim))) id[root(a)] = root(b); continue; }
    if (cars[a].pts.some((p) => project(cars[b].pts, ...p).d < lim)) id[root(a)] = root(b);
  }
  const groups = new Map(); cars.forEach((r, i) => { const k = root(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  const decks = [];
  for (const G of groups.values()) {
    if (!G.some((r) => r.br)) continue;
    const main = G.reduce((m, r) => (lenOf(r.pts) > lenOf(m.pts) ? r : m));
    const P = (main.deckRef || main.pts).map((p) => p.slice()); // deckRef: 차도 선을 옮긴 판은 단면(DECK_FIT)을 잰 OSM 선 (world.js ROAD_FIX)
    let smin = Infinity, smax = -Infinity, tmin = Infinity, tmax = -Infinity;
    for (const r of G) {
      const hw = (r.w || 6) / 2;
      for (let i = 1; i < r.pts.length; i++) for (let k = 0; k <= 4; k++) {
        const x = r.pts[i - 1][0] + (r.pts[i][0] - r.pts[i - 1][0]) * k / 4, z = r.pts[i - 1][1] + (r.pts[i][1] - r.pts[i - 1][1]) * k / 4, q = project(P, x, z);
        tmin = Math.min(tmin, q.t - hw); tmax = Math.max(tmax, q.t + hw);
      }
      for (const e of [r.pts[0], r.pts[r.pts.length - 1]]) { const q = project(P, ...e); smin = Math.min(smin, q.s); smax = Math.max(smax, q.s); }
    }
    if (smax - smin < 4) continue;
    for (const r of G) { r.br = 0; r.deck = true; }
    // 차도 옆을 나란히 가는 다리 보도(bridge=yes 보도, 차도 가에서 8m 안)는 판에 넣고 보통 보도로 (판 높이에 그려진다)
    const fit = DECK_FIT[main.name];
    for (const f of data.roads) {
      if (!f.br || f.area || CAR.test(f.t)) continue;
      const Q = f.pts.map((p) => project(P, ...p)), inside = (q) => q.s > smin - 5 && q.s < smax + 5 && q.t > (fit ? fitAt(fit, q.s)[0] : tmin - 8) && q.t < (fit ? fitAt(fit, q.s)[1] : tmax + 8);
      // 잰 폭이 있는 판: 보도 꼭짓점 거의 모두(끝 하나쯤은 판 끝 밖 진입로)가 판 안이면 판에 넣는다
      if (fit ? Q.filter(inside).length < Q.length * 0.9 : !Q.every(inside)) continue;
      f.br = 0;
      for (const q of Q) { tmin = Math.min(tmin, q.t - 1.5); tmax = Math.max(tmax, q.t + 1.5); }
    }
    tmin -= SIDE; tmax += SIDE;
    if (fit) { tmin = Math.min(...fit.map((f) => f[1])); tmax = Math.max(...fit.map((f) => f[2])); } // 높이 격자는 가장 넓은 폭으로
    const D = { P, smin, smax, tmin, tmax, name: main.name || main.t };
    D.lo = fit ? (s) => fitAt(fit, s)[0] : () => tmin; D.hi = fit ? (s) => fitAt(fit, s)[1] : () => tmax; // 이 자리 판 양쪽 가
    // 판 위 인도 면(수치지형도, world.js 가 넣은 sidewalk 면): 땅 그림(paintGround)에 칠하지 않게 onDeck 표시.
    // 판 밑이 비어 있어 비스듬히 보면 판 가 밑 땅에 칠한 붉은 보도 띠가 보였다 (청량리역 고가 서쪽 반, 철길 옆)
    for (const r of data.roads) {
      if (!r.area || !r.sidewalk || r.onDeck) continue;
      const Q = r.pts.map((p) => project(P, ...p));
      if (Q.filter((q) => q.s > smin && q.s < smax && q.t > D.lo(q.s) - 0.5 && q.t < D.hi(q.s) + 0.5).length >= Q.length * 0.8) r.onDeck = true;
    }
    // 어깨 찾기: 가운데 줄 땅 높이, 3m 창으로 바깥 오르막이 0.1m/m 아래가 되는 곳 (40m 까지)
    const hc = (s0) => { const p = pointAt(P, s0); return terrain.heightAt(p.x, p.z); };
    let slo = smin, shi = smax;
    while (slo > smin - 40 && (hc(slo - 3) - hc(slo)) / 3 >= 0.1) slo -= 1;
    while (shi < smax + 40 && (hc(shi + 3) - hc(shi)) / 3 >= 0.1) shi += 1;
    D.slo = slo; D.shi = shi;
    // 끝 줄 높이 (어깨에서, 0.5m 마다)
    const n = Math.max(1, Math.ceil((tmax - tmin) / 0.5));
    D.n = n; D.h0 = []; D.h1 = [];
    for (let k = 0; k <= n; k++) {
      const t = tmin + (tmax - tmin) * k / n, a = pointAt(P, slo), b = pointAt(P, shi);
      D.h0.push(terrain.heightAt(a.x + a.nx * t, a.z + a.nz * t)); D.h1.push(terrain.heightAt(b.x + b.nx * t, b.z + b.nz * t));
    }
    // 판 밑을 지나는 철길: 그 자리 판 윗면이 땅보다 RAIL_CLEAR 위가 되게 올리고, 양 끝(어깨)으로 RAMP 경사로 내린다
    // (청량리역 고가: 두 끝 높이를 곧게 이으면 역 철길 위가 땅에서 2.8m)
    D.up = null;
    const cross = [];
    for (const rl of data.rails || []) {
      const R = rl.pts || [];
      for (let i = 1; i < R.length; i++) {
        const L = Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]), m = Math.max(1, Math.ceil(L / 2));
        for (let k = 0; k <= m; k++) {
          const x = R[i - 1][0] + (R[i][0] - R[i - 1][0]) * k / m, z = R[i - 1][1] + (R[i][1] - R[i - 1][1]) * k / m, q = project(P, x, z);
          if (q.s > smin && q.s < smax && q.t > tmin && q.t < tmax) cross.push({ s: q.s, need: terrain.heightAt(x, z) + RAIL_CLEAR });
        }
      }
    }
    if (cross.length) {
      const N = Math.ceil(shi - slo), up = new Float32Array(N + 1);
      for (let k = 0; k <= N; k++) {
        const sk = slo + k, base = deckH(D, sk, (tmin + tmax) / 2);
        let u = 0;
        for (const c of cross) u = Math.max(u, c.need - RAMP * Math.abs(sk - c.s) - base);
        up[k] = Math.max(0, Math.min(u, RAMP * (sk - slo), RAMP * (shi - sk)));
      }
      // 철길이 여러 가닥이면 가닥마다 RAMP 경사 고깔을 겹친 꼴이라 가닥 사이가 0.1 ~ 0.3m 씩 꺼져 판 위가 물결쳤다 (청량리역 고가, 11m 마다).
      // 위 볼록 껍질로 골을 곧게 메운다 (봉우리와 양 끝 경사는 그대로, 판은 높아지기만 한다)
      const hull = [];
      for (let k = 0; k <= N; k++) {
        while (hull.length >= 2) { const [k1, u1] = hull[hull.length - 2], [k2, u2] = hull[hull.length - 1]; if ((u2 - u1) * (k - k1) <= (up[k] - u1) * (k2 - k1)) hull.pop(); else break; }
        hull.push([k, up[k]]);
      }
      for (let h = 1; h < hull.length; h++) { const [k1, u1] = hull[h - 1], [k2, u2] = hull[h]; for (let k = k1 + 1; k < k2; k++) up[k] = u1 + (u2 - u1) * (k - k1) / (k2 - k1); }
      if (up.some((u) => u > 0.05)) D.up = up;
    }
    // 교대: 다리 끝 안쪽 격자 한 칸(7.5m)까지 땅을 판 높이로 (끝에 걸친 지형 칸이 반만 돋워져 길이 꺼져 보이지 않게).
    // 판 밑 철길 앞 3m 에서 멈춘다
    const csA = cross.length ? Math.min(...cross.map((c) => c.s)) : Infinity, csB = cross.length ? Math.max(...cross.map((c) => c.s)) : -Infinity;
    const abA = slo < smin ? Math.max(1, Math.min(terrain.step * 1.5, csA - smin - 3)) : 1, abB = shi > smax ? Math.max(1, Math.min(terrain.step * 1.5, smax - csB - 3)) : 1;
    // 진입로 돋우기: 어깨와 다리 끝 사이, 판 폭 + 2m 안 격자점을 판 높이 줄까지 (낮추지는 않는다)
    const { nx, nz, step, x0, z0, h } = terrain;
    let raised = 0;
    const xs = [], zs = [];
    for (const s0 of [slo, shi]) for (const t of [tmin - 3, tmax + 3]) { const p = pointAt(P, s0); xs.push(p.x + p.nx * t); zs.push(p.z + p.nz * t); }
    for (const s0 of [smin, smax]) for (const t of [tmin - 3, tmax + 3]) { const p = pointAt(P, s0); xs.push(p.x + p.nx * t); zs.push(p.z + p.nz * t); }
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - x0) / step)), i1 = Math.min(nx - 1, Math.ceil((Math.max(...xs) - x0) / step));
    const j0 = Math.max(0, Math.floor((Math.min(...zs) - z0) / step)), j1 = Math.min(nz - 1, Math.ceil((Math.max(...zs) - z0) / step));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * step, z = z0 + j * step, q = project(P, x, z);
      if (q.t < tmin - 2 || q.t > tmax + 2) continue;
      if (!((q.s >= slo && q.s < smin + abA) || (q.s > smax - abB && q.s <= shi))) continue;
      const y = deckH(D, q.s, Math.min(tmax, Math.max(tmin, q.t)));
      if (y > h[j * nx + i]) { h[j * nx + i] = y; raised++; }
    }
    // 판 끝에 이어지는 차도(갈라지는 연결로): 그 길을 따라 바깥으로 어깨(같은 0.1m/m 규칙, 30m 까지)를 찾아
    // 판 높이에서 어깨 높이까지 곧게 길 폭 + 2m 안 땅을 돋운다 (전농로 서쪽 끝 북쪽 연결로가 철길 비탈로 꺼져 있었다)
    const inEnd = (x, z) => { const q = project(P, x, z); return q.s > slo - 2 && q.s < shi + 2 && q.t > tmin - 3 && q.t < tmax + 3 && (q.s < smin + 8 || q.s > smax - 8); };
    for (const r of data.roads) {
      if (r.deck || r.area || !CAR.test(r.t) || r.pts.length < 2) continue;
      const a0 = r.pts[0], a1 = r.pts[r.pts.length - 1];
      const Rp = inEnd(...a0) ? r.pts : inEnd(...a1) ? r.pts.slice().reverse() : null;
      if (!Rp) continue;
      const q0 = project(P, ...Rp[0]), y0 = deckH(D, Math.min(shi, Math.max(slo, q0.s)), Math.min(tmax, Math.max(tmin, q0.t)));
      const hr = (d) => { const p = pointAt(Rp, d); return terrain.heightAt(p.x, p.z); }, Lr = lenOf(Rp);
      let d1 = 0;
      while (d1 < Math.min(30, Lr - 3) && (hr(d1 + 3) - hr(d1)) / 3 >= 0.1) d1 += 1;
      if (d1 < 3) continue;
      const y1 = hr(d1), hw = (r.w || 6) / 2 + 2;
      for (let j = j0 - 8; j <= j1 + 8; j++) for (let i = i0 - 8; i <= i1 + 8; i++) {
        if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
        const x = x0 + i * step, z = z0 + j * step, q = project(Rp, x, z);
        if (Math.abs(q.t) > hw || q.s < -1 || q.s > d1) continue;
        const y = y0 + (y1 - y0) * Math.max(0, q.s) / d1;
        if (y > h[j * nx + i]) { h[j * nx + i] = y; raised++; }
      }
    }
    D.raised = raised;
    // 판 밑을 지나는 차도: 버스(3.2m)가 거더에 닿지 않게 거더를 얇게 (틈 4m 를 남기고, 0.5m 까지)
    D.girder = GIRDER;
    // 판 꺾은선 x 범위는 한 번만 (예전엔 차도 2m 점마다 배열을 새로 만들어 다시 쟀다, 결과 같음)
    const pxMin = Math.min(...P.map((p) => p[0])), pxMax = Math.max(...P.map((p) => p[0]));
    for (const r of data.roads) {
      if (r.deck || r.area || !CAR.test(r.t) || r.pts.length < 2) continue;
      for (let i = 1; i < r.pts.length; i++) for (let k = 0, m = Math.max(1, Math.ceil(Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]) / 2)); k <= m; k++) {
        const x = r.pts[i - 1][0] + (r.pts[i][0] - r.pts[i - 1][0]) * k / m, z = r.pts[i - 1][1] + (r.pts[i][1] - r.pts[i - 1][1]) * k / m;
        if (x < pxMin - 60 || x > pxMax + 60) continue;
        const q = project(P, x, z);
        if (q.s > smin + 1 && q.s < smax - 1 && q.t > tmin && q.t < tmax) D.girder = Math.min(D.girder, Math.max(0.5, deckH(D, q.s, q.t) - terrain.heightAt(x, z) - 4.0));
      }
    }
    D.bmin = smin; D.bmax = smax; D.abA = abA; D.abB = abB;
    // 판을 진입로 쪽으로 격자 한 칸(대각선)만큼 더 늘인다: 다리 끝에 걸친 지형 칸 가운데 판 밑 철길 때문에 못 돋운 꼭짓점이 있으면
    // 길이 꺼져 보이므로 판이 덮는다 (판 면은 지형과 같은 세모 칸 위 꼭짓점 보간이라 돋운 진입로와 꺾임 없이 맞물린다)
    D.smin = Math.max(slo, smin - terrain.step * 1.5); D.smax = Math.min(shi, smax + terrain.step * 1.5);
    decks.push(D);
  }
  for (const B of BRANCH_DECKS) {
    const D0 = decks.find((D) => D.name === B.of);
    if (!D0) continue;
    const P = B.P.map((p) => p.slice()), L = lenOf(P), lo = (s) => fitAt(B.fit, s)[0], hi = (s) => fitAt(B.fit, s)[1];
    const inD0 = (x, z) => { const q = project(D0.P, x, z); return q.s > D0.smin && q.s < D0.smax && q.t > D0.lo(q.s) && q.t < D0.hi(q.s); };
    let sx = 0;
    while (sx < L && inD0(pointAt(P, sx).x, pointAt(P, sx).z)) sx += 0.5;
    const smin = Math.max(0, sx - 1), tmin = Math.min(...B.fit.map((f) => f[1])), tmax = Math.max(...B.fit.map((f) => f[2])), n = Math.max(1, Math.ceil((tmax - tmin) / 0.5));
    const h0 = [], a = pointAt(P, smin);
    for (let k = 0; k <= n; k++) { // 큰 판에 닿는 끝 줄: 큰 판 높이 (판 밖이면 가장 가까운 판 가 높이)
      const t = tmin + (tmax - tmin) * k / n, q = project(D0.P, a.x + a.nx * t, a.z + a.nz * t);
      h0.push(deckH(D0, Math.min(D0.smax, Math.max(D0.smin, q.s)), Math.min(D0.hi(q.s), Math.max(D0.lo(q.s), q.t))));
    }
    const ym = h0.reduce((u, v) => u + v, 0) / h0.length;
    decks.push({ P, smin, smax: L, tmin, tmax, name: B.name, lo, hi, slo: smin, shi: L, n, h0, h1: h0.map(() => ym), up: null, girder: GIRDER, bmin: smin, bmax: L, abA: 1, abB: 1, raised: 0, cap: true });
  }
  return decks;
}
// 판 높이: 두 어깨 끝 줄 사이를 곧게
function deckH(D, s, t) {
  const f = Math.min(1, Math.max(0, (s - D.slo) / (D.shi - D.slo || 1))), g = Math.min(D.n, Math.max(0, (t - D.tmin) / (D.tmax - D.tmin) * D.n));
  const k = Math.min(D.n - 1, Math.floor(g)), a = g - k;
  const h0 = D.h0[k] + (D.h0[k + 1] - D.h0[k]) * a, h1 = D.h1[k] + (D.h1[k + 1] - D.h1[k]) * a;
  let y = h0 + (h1 - h0) * f;
  if (D.up) { const u = Math.min(D.up.length - 1, Math.max(0, s - D.slo)), i = Math.min(D.up.length - 2, Math.floor(u)), b = u - i; y += D.up[i] + (D.up[i + 1] - D.up[i]) * b; }
  return y;
}

// 땅 고르기가 다 끝난 뒤 (buildPaths 앞): 판 높이 함수, 걸을 수 있는 면, 판 아래 면과 난간벽
export function buildDecks(decks, terrain, opts = {}) {
  const projectD = (D, x, z) => projectSeg(D.seg, x, z); // project(D.P, x, z) 와 같은 값 (2026-12-11 45만 번 견줘 다름 0)
  const group = new THREE.Group(), surfaces = [], walls = [];
  if (!decks.length) return { at: () => null, group, surfaces, walls, count: 0 };
  for (const D of decks) {
    const W = (s, t) => { const p = pointAt(D.P, s); return [p.x + p.nx * t, p.z + p.nz * t]; };
    // 판 테두리 (왼쪽 가를 따라 가고 오른쪽 가로 돌아온다)
    const m = Math.max(2, Math.ceil((D.smax - D.smin) / 2)), L = [], R = [];
    for (let k = 0; k <= m; k++) { const s = D.smin + (D.smax - D.smin) * k / m; L.push(W(s, D.lo(s))); R.push(W(s, D.hi(s))); }
    D.poly = [...L, ...R.reverse()];
    D.minx = Math.min(...D.poly.map((p) => p[0])); D.maxx = Math.max(...D.poly.map((p) => p[0]));
    D.minz = Math.min(...D.poly.map((p) => p[1])); D.maxz = Math.max(...D.poly.map((p) => p[1]));
    D.m = m; D.seg = segsOf(D.P);
    // 빠른 거르기 칸 (MG m): 판 테두리 안이거나 테두리에서 MG + 2m 안인 칸만 at() 이 정확히 잰다. 판 bbox 가 넓어 (청량리역 고가 350 x 130m)
    // 판 밖 땅 점마다 판 꺾은선을 재던 것이 로딩 0.5초 남짓 (차도·보도 꼭짓점마다 높이를 물음). 판 면은 테두리와 같은 lo/hi 라 결과는 같다
    D.gx0 = D.minx - 4; D.gz0 = D.minz - 4; D.gw = Math.ceil((D.maxx - D.minx + 8) / MG) + 1; D.gh = Math.ceil((D.maxz - D.minz + 8) / MG) + 1;
    D.mask = new Uint8Array(D.gw * D.gh);
    const near = MG + 2, P = D.poly, n = P.length, xs = [];
    for (let j = 0; j < D.gh; j++) { // 안쪽: 줄마다 테두리와 만나는 점 사이
      const z = D.gz0 + (j + 0.5) * MG; xs.length = 0;
      for (let k = 0, l = n - 1; k < n; l = k++) { const [xk, zk] = P[k], [xl, zl] = P[l]; if ((zk > z) !== (zl > z)) xs.push(xk + ((z - zk) * (xl - xk)) / (zl - zk)); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - D.gx0) / MG - 0.5)); i < D.gw && D.gx0 + (i + 0.5) * MG <= xs[k + 1]; i++) D.mask[j * D.gw + i] = 1;
    }
    for (let k = 0; k < n; k++) { // 테두리 둘레 near 안
      const [ax, az] = P[k], [bx, bz] = P[(k + 1) % n], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - near - D.gx0) / MG)), i1 = Math.min(D.gw - 1, Math.floor((Math.max(ax, bx) + near - D.gx0) / MG));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - near - D.gz0) / MG)), j1 = Math.min(D.gh - 1, Math.floor((Math.max(az, bz) + near - D.gz0) / MG));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = D.gx0 + (i + 0.5) * MG, z = D.gz0 + (j + 0.5) * MG, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
        if (Math.hypot(x - ax - ex * u, z - az - ez * u) < near) D.mask[j * D.gw + i] = 1;
      }
    }
  }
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
  const hOf = (D, s, t) => { const p = pointAt(D.P, s); return vmesh(D, p.x + p.nx * t, p.z + p.nz * t); };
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
  const concrete = [], under = [];
  const quad = (list, a, b, c, d) => { // a b c d: [x, y, z] 반시계 (바깥에서 볼 때)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    g.computeVertexNormals(); list.push(g);
  };
  for (const D of decks) {
    const sAt = (k) => D.smin + (D.smax - D.smin) * k / D.m;
    const W = (s, t) => { const p = pointAt(D.P, s); return [p.x + p.nx * t, p.z + p.nz * t]; };
    for (let k = 0; k < D.m; k++) {
      const s0 = sAt(k), s1 = sAt(k + 1);
      // 판 아래 면 (밑에서 보이는 면)
      const l0 = D.lo(s0), l1 = D.lo(s1), r0 = D.hi(s0), r1 = D.hi(s1);
      const [lx0, lz0] = W(s0, l0), [lx1, lz1] = W(s1, l1), [rx0, rz0] = W(s0, r0), [rx1, rz1] = W(s1, r1);
      const yl0 = hOf(D, s0, l0) - D.girder, yl1 = hOf(D, s1, l1) - D.girder, yr0 = hOf(D, s0, r0) - D.girder, yr1 = hOf(D, s1, r1) - D.girder;
      quad(under, [lx0, yl0, lz0], [rx0, yr0, rz0], [rx1, yr1, rz1], [lx1, yl1, lz1]);
      // 양옆: 거더 면 (판 아래 끝에서 난간벽 꼭대기까지)과 난간벽 안쪽 면, 꼭대기
      for (const [t, u, sg] of [[l0, l1, -1], [r0, r1, 1]]) {
        const [mx, mz] = W((s0 + s1) / 2, (t + u) / 2);
        if (decks.some((O) => O !== D && mx >= O.minx && mx <= O.maxx && mz >= O.minz && mz <= O.maxz && inPoly(mx, mz, O.poly))) continue; // 다른 판과 겹친 곳 (갈래 판이 갈라지는 입)
        const [ax, az] = W(s0, t), [bx, bz] = W(s1, u), [cx, cz] = W(s0, t - sg * WALL_T), [dx, dz] = W(s1, u - sg * WALL_T);
        const ya = hOf(D, s0, t), yb = hOf(D, s1, u);
        const out = sg > 0 ? [[bx, yb - D.girder, bz], [ax, ya - D.girder, az], [ax, ya + WALL_H, az], [bx, yb + WALL_H, bz]] : [[ax, ya - D.girder, az], [bx, yb - D.girder, bz], [bx, yb + WALL_H, bz], [ax, ya + WALL_H, az]];
        quad(concrete, ...out);
        const inn = sg > 0 ? [[cx, ya - 0.05, cz], [dx, yb - 0.05, dz], [dx, yb + WALL_H, dz], [cx, ya + WALL_H, cz]] : [[dx, yb - 0.05, dz], [cx, ya - 0.05, cz], [cx, ya + WALL_H, cz], [dx, yb + WALL_H, dz]];
        quad(concrete, ...inn);
        const top = sg > 0 ? [[ax, ya + WALL_H, az], [cx, ya + WALL_H, cz], [dx, yb + WALL_H, dz], [bx, yb + WALL_H, bz]] : [[cx, ya + WALL_H, cz], [ax, ya + WALL_H, az], [bx, yb + WALL_H, bz], [dx, yb + WALL_H, dz]];
        quad(concrete, ...top);
        const pts = [[ax, az], [bx, bz], [dx, dz], [cx, cz]];
        walls.push({ pts, minx: Math.min(ax, bx, cx, dx), maxx: Math.max(ax, bx, cx, dx), minz: Math.min(az, bz, cz, dz), maxz: Math.max(az, bz, cz, dz), top: Math.max(ya, yb) + WALL_H, prop: true });
      }
    }
    if (D.cap) { // 끝 막음 난간벽 (갈래 판 남쪽 끝): 끝 줄을 따라 lo 에서 hi 까지, 바깥 면은 거더 밑까지
      const s1 = D.smax, s0 = s1 - WALL_T, mt = Math.max(2, Math.ceil((D.hi(s1) - D.lo(s1)) / 2));
      for (let k = 0; k < mt; k++) {
        const t0 = D.lo(s1) + (D.hi(s1) - D.lo(s1)) * k / mt, t1 = D.lo(s1) + (D.hi(s1) - D.lo(s1)) * (k + 1) / mt;
        const [ax, az] = W(s1, t0), [bx, bz] = W(s1, t1), [cx, cz] = W(s0, t0), [dx, dz] = W(s0, t1), ya = hOf(D, s1, t0), yb = hOf(D, s1, t1);
        quad(concrete, [ax, ya - D.girder, az], [bx, yb - D.girder, bz], [bx, yb + WALL_H, bz], [ax, ya + WALL_H, az]);
        quad(concrete, [dx, yb - 0.05, dz], [cx, ya - 0.05, cz], [cx, ya + WALL_H, cz], [dx, yb + WALL_H, dz]);
        quad(concrete, [cx, ya + WALL_H, cz], [ax, ya + WALL_H, az], [bx, yb + WALL_H, bz], [dx, yb + WALL_H, dz]);
        walls.push({ pts: [[ax, az], [bx, bz], [dx, dz], [cx, cz]], minx: Math.min(ax, bx, cx, dx), maxx: Math.max(ax, bx, cx, dx), minz: Math.min(az, bz, cz, dz), maxz: Math.max(az, bz, cz, dz), top: Math.max(ya, yb) + WALL_H, prop: true });
      }
    }
    surfaces.push({ poly: D.poly, minx: D.minx, maxx: D.maxx, minz: D.minz, maxz: D.maxz, f: (x, z) => at(x, z) ?? -Infinity });
  }
  // 판 윗면: 길과 보도는 paths.js 가 판 높이에 그리지만, 그 사이와 바깥 가(보도 폭 SIDE)는 아무것도 없어 위에서 보면 판 밑 땅(철길 마당)이
  // 비쳐 보였다. 판 면 높이(같은 세모 칸 보간)에서 1cm 아래에 아스팔트 빛 면을 깐다 (길 0.075m, 보도 0.048m 위라 그 밑에 숨는다)
  const top = [];
  for (const D of decks) {
    const ns = Math.max(2, Math.ceil((D.smax - D.smin) / 1.5)), nt = Math.max(2, Math.ceil((D.tmax - D.tmin) / 1.5)), pos = [];
    const vx = (k, l) => { const s = D.smin + (D.smax - D.smin) * k / ns, t = D.lo(s) + (D.hi(s) - D.lo(s)) * l / nt, p = pointAt(D.P, s), x = p.x + p.nx * t, z = p.z + p.nz * t; return [x, vmesh(D, x, z) - 0.01, z]; };
    for (let k = 0; k < ns; k++) for (let l = 0; l < nt; l++) {
      const a = vx(k, l), b = vx(k + 1, l), c = vx(k + 1, l + 1), d = vx(k, l + 1);
      pos.push(...a, ...c, ...b, ...a, ...d, ...c); // 법선이 위로 (s 앞, t 오른쪽이라 a b c 차례면 아래를 본다: 그림자 normalBias 0.6m 가 판 밑 면 아래로 찾아가 빗금 줄무늬가 났다)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); top.push(g);
  }
  if (top.length) { const g = new THREE.Mesh(mergeGeometries(top), new THREE.MeshStandardMaterial({ color: '#55565a', roughness: 0.95, side: THREE.DoubleSide })); g.receiveShadow = true; g.name = '차도다리판'; g.userData.noGroundCheck = true; group.add(g); }
  const M = new THREE.MeshStandardMaterial({ color: '#b9b5ac', roughness: 0.9, side: THREE.DoubleSide });
  const MU = new THREE.MeshStandardMaterial({ color: '#8e8a83', roughness: 0.95, side: THREE.BackSide }); // 판 아래 면: 밑에서만 보인다
  if (concrete.length) { const g = new THREE.Mesh(mergeGeometries(concrete), M); g.castShadow = !!opts.shadows; g.receiveShadow = true; g.name = '차도다리난간'; g.userData.noGroundCheck = true; group.add(g); } // 구조물 (바닥 칠이 아님)
  if (under.length) { const g = new THREE.Mesh(mergeGeometries(under), MU); g.castShadow = !!opts.shadows; g.receiveShadow = true; g.name = '차도다리밑'; g.userData.noGroundCheck = true; group.add(g); }
  // 판 아래 면 높이 (판 밖이면 null): 판 밑 전차선을 거더 밑으로 낮출 때 (rail.js)
  const bottomAt = (x, z) => {
    for (const D of decks) {
      if (x < D.minx || x > D.maxx || z < D.minz || z > D.maxz) continue;
      const q = projectD(D, x, z);
      if (q.s < D.smin || q.s > D.smax || q.t < D.lo(q.s) - 1 || q.t > D.hi(q.s) + 1) continue;
      return hOf(D, q.s, Math.min(D.hi(q.s), Math.max(D.lo(q.s), q.t))) - D.girder;
    }
    return null;
  };
  // 모든 판을 두른 네모 (paths.js 가 이 밖 점은 at() 을 부르지 않고 땅 높이로 바로 간다: 길 꼭짓점 높이 물음 1370만 번 거의 다가 판에서 멀다)
  at.box = [Math.min(...decks.map((D) => D.minx)), Math.max(...decks.map((D) => D.maxx)), Math.min(...decks.map((D) => D.minz)), Math.max(...decks.map((D) => D.maxz))];
  return { at, bottomAt, group, surfaces, walls, count: decks.length, decks };
}
