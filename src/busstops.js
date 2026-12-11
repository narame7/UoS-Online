// 버스 정류장: 정류장 기둥(둥근 버스 표지, 세로 안내판), 벤치, 쉘터.
// 근거: OpenStreetMap (© OpenStreetMap contributors, ODbL) highway=bus_stop 점 (Overpass 2026-12-09, 게임 범위).
//   shelter=yes 인 곳에 쉘터, bench=yes 인 곳에 벤치 (쉘터 안에는 늘 벤치). 태그가 없으면 기둥만.
//   안내판 글씨는 OSM name 과 route_ref.
// 모양은 카카오 로드뷰를 참고했다 (사진은 레포에 넣지 않는다).
//   서울시립대입구 (2025-06): 둥근 버스 표지를 단 기둥과 세로 노선 안내판, 등받이 없는 나무 벤치. 쉘터 없음.
//   시립대입구 (2025-06): 평지붕, 유리 뒷판, 끝에 밝은 광고판, 안에 벤치. 길이 4~5m.
// 가운데 버스전용차로 길(lanes.js r.bus: 망우로 등)의 정류장은 길 가운데 섬 위에 있어 길가에는 두지 않는다 (섬은 아래 ISLANDS).
// 자리: OSM 점에서 가장 가까운 차도의 가장자리(lanes.js 폭)에서 보도 쪽으로. 벤치와 쉘터는 차도를 본다.
//
// 가운데 정류장 섬 (사용자 2026-12-09 "웅 다 반영해줘": 지도 디테일 제안 #11 "망우로 가운데 정류장 섬과 쉘터를 만든다").
// 근거: 항공사진(Esri World Imagery)에서 가운데 버스차로 사이에 쉘터 지붕이 줄지어 선 섬이 보인 네 곳 (OSM 정류장 점 5개),
//   2026-07 카카오 로드뷰 시조사삼거리 (-209.6, -620.9): 가운데 섬에 난간, 평지붕 쉘터와 광고판, 지붕 밑 안내 화면, 쓰레기통.
//   at: 섬 가운데 어림 (항공사진 지붕 줄 가운데), len: 섬 길이 (지붕 줄 길이로 어림, ±5m), cross: 섬 끝 횡단보도 쪽 (항공사진).
//   섬은 cross 쪽으로 게임 횡단보도(OSM 보도 선)까지 늘인다 (planIsland)
// 청량리미주상가앞 (OSM 8721382293, 12241031054)은 항공사진에 섬이 보이지 않아 두지 않는다.
// 휘경동입구 (357831016)는 항공사진에서 길가 빨간 버스 칸 옆이라 길가 정류장(기둥)으로 둔다 (CURB_ON_BUS).
// 섬 자리를 내려고 섬 둘레의 짝 차도 두 줄(lanes.js)을 바깥으로 ISL_W/2 씩 옮긴다 (섬 앞뒤 ISL_T 에 걸쳐 차츰). 차도 옆 보도도 같이 옮긴다.
// 아스팔트, 차선, 달리는 차가 모두 옮긴 차도를 따른다. 차츰 벌어지는 틈은 아스팔트로 채운다 (data.islands flares, paths.js).
const ISLANDS = [
  { at: [-216.0, -609.5], len: 52, cross: [-246, -600] }, // 시조사삼거리.회기역 (357873338)
  { at: [101.0, -727.5], len: 46, cross: [74, -718] },    // 삼육서울병원 (8721382312), 삼육서울병원.삼육보건대학교 (357869951)
  { at: [205.0, -760.0], len: 44, cross: [233, -770] },   // 삼육서울병원.삼육보건대학교 (357833676)
  { at: [-970.5, 34.0], len: 34, cross: [-981, 55] },     // 청량리미주아파트.동대문세무서 (12241031055)
];
const ISL_W = 2.6, ISL_T = 22, ISL_TOP = 0.205; // 섬 폭, 차도가 벌어지는 길이, 섬 윗면 높이 (paths.js 차도 LIFT.road + 경계석 0.13m)
const WALK_B = 13; // 차도와 같이 옮길 보도·옆길: 섬 축에서 이 거리 안 (차도 가장자리 약 11m 에 붙은 보도 선과 인도 면, 옆길 입구)
const XC = 3; // 섬 끝이 횡단보도 가운데 선에서 더 나가는 길이 (큰길 횡단보도 폭 4m 의 반 + 1m)
const CURB_ON_BUS = new Set(['휘경동입구']);
// 소화전: 2025-06 카카오 로드뷰 서울시립대앞교차로 (-543.2, -85.9) — 시립대입구 정류장(맘스터치 앞) 근처 보도 가에 빨간 지상식 소화전 하나
// (사용자 2026-12-09 "웅 다 반영해줘": 지도 디테일 제안 #24). 자리는 사진 자리에서 가장 가까운 보도 가, 차도 가에서 0.55m (어림). 쉘터 자리면 쉘터 끝 너머
const HYDRANTS = [{ stop: '시립대입구', at: [-543.2, -85.9] }];
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { meshHeight } from './paths.js';
import { roadW } from './landscape.js';

const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
// [x, z, 이름, shelter, bench, route_ref] (OSM 점 번호는 줄 끝)
const STOPS = [
  [-1075.0, 131.4, '청량리미주상가앞', 0, 0, ''], // 8721382293
  [-1069.2, -382.6, '청량리한신아파트.청량사입구', 0, 0, ''], // 8721382290
  [-1063.0, 138.4, '청량리미주상가앞', 1, 1, ''], // 12241031054
  [-1043.3, -388.4, '청량리한신아파트.청량사입구', 0, 0, '2228'], // 357873240
  [-980.9, 46.5, '청량리미주아파트.동대문세무서', 0, 0, ''], // 12241031055
  [-877.1, -340.6, '동대문노인종합복지관', 0, 0, ''], // 13149289735
  [-863.3, -327.8, '동대문노인종합복지관', 0, 0, ''], // 8721382289
  [-811.9, -139.5, '서울성심병원', 1, 1, ''], // 8721382313
  [-765.0, -172.1, '서울성심병원', 1, 1, '3216;202;241;3215;201;2219;260;2227;420;720;2012;1227;1221;1222;271;1224;270;2230;272;261;2228;105;120;147;410;3220'], // 357877897
  [-739.4, 278.9, '청량리소화물취급소', 0, 0, ''], // 8721382252
  [-719.4, 282.2, '청량리소화물취급소', 0, 0, ''], // 8721382267
  [-663.5, -356.9, '떡전교사거리.동대문노인복지관', 1, 1, '272;261;270;1224;2227;2219;147;271;241;2012;1227;260;201;202;1221;1222;120;105'], // 357832678
  [-637.5, 127.8, '영광빌딩', 0, 0, ''], // 8721382253
  [-632.0, -416.5, '시조사', 0, 0, ''], // 12241031056
  [-624.1, 133.4, '영광빌딩', 0, 0, ''], // 8721382266
  [-604.2, -166.6, '떡전교앞', 1, 0, ''], // 8721382303
  [-597.4, -200.9, '떡전교앞', 0, 0, ''], // 8721382304
  [-555.7, -0.6, '서울시립대', 1, 1, ''], // 8721382254
  [-536.2, -86.1, '시립대입구', 1, 1, ''], // 8721382264
  [-490.5, 34.7, '서울시립대입구(공항버스정류장)', 0, 1, ''], // 13525478102
  [-483.8, 45.4, '서울시립대입구', 0, 1, '602'], // 357963333
  [-476.8, 56.1, '서울시립대학교앞', 0, 0, '2230;3215;3216;3220;410;420;1227;720'], // 357872554
  [-474.9, 19.7, '서울시립대입구', 0, 1, '602'], // 13525478101
  [-439.8, -660.8, '회기동현대아파트', 0, 0, '120;1222;147;261'], // 357824183
  [-430.5, -635.8, '우산빌딩앞', 0, 0, '1222;261;120;147'], // 357871183
  [-375.9, -511.7, '휘경동입구', 0, 0, '201;260;241;2228;2219;2227;1224;1221;1227;2012;271;270;272;202;105'], // 357831016
  [-239.5, 430.5, '서울시동부교육지원청.해성국제컨벤션고교', 0, 0, '2230;3215;720;420;410;3216'], // 357872423
  [-211.2, -613.7, '시조사삼거리.회기역', 1, 0, '2227;2219;1227;105;202;201;2012;260;272;271;270;2228;1221;1224;241'], // 357873338
  [-150.3, -756.0, '회기역', 0, 0, ''], // 8721382284
  [-62.9, -740.7, '회기역종점', 0, 0, ''], // 8721382261
  [-59.1, -746.7, '회기역종점', 0, 0, '2211'], // 357875323
  [93.5, -736.2, '삼육서울병원', 0, 0, ''], // 8721382312
  [95.4, -726.2, '삼육서울병원.삼육보건대학교', 1, 0, '1227;1221;1224;241;202;2227;272;105;270;260;2012;271;2228;201;2219'], // 357869951
  [215.0, -760.7, '삼육서울병원.삼육보건대학교', 1, 1, '270;105;201;260;271;241;1221;272;2227;2219;2012;202;1227;1224;2228'], // 357833676
];
const CAR = new Set(['secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service']);
const SH = { len: 4.6, dep: 1.6, h: 2.55 }; // 쉘터 길이, 깊이, 지붕 밑 높이

function nearestCarRoad(roads, x, z) {
  let best = null;
  for (const r of roads) {
    if (r.area || r.hidden || r.pts.length < 2 || !CAR.has(r.t)) continue;
    const P = r.pts;
    for (let i = 1; i < P.length; i++) {
      const [ax, az] = P[i - 1], [bx, bz] = P[i], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
      if (L2 < 1e-6) continue;
      const s = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), px = ax + dx * s, pz = az + dz * s, d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) { const L = Math.sqrt(L2); best = { r, x: px, z: pz, t: [dx / L, dz / L], d }; }
    }
  }
  return best;
}

// 가운데 정류장 섬 하나: 짝 차도를 옮기고 섬(data.islands)을 더한다. 섬 축 가운데 C, 길 방향 u, 옆 방향 v
function planIsland(data, I) {
  let best = null;
  for (const r of data.roads) {
    if (!r.bus || !r.med || r.area || r.pts.length < 2) continue;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
      if (L2 < 1e-6) continue;
      const s = Math.max(0, Math.min(1, ((I.at[0] - ax) * dx + (I.at[1] - az) * dz) / L2)), px = ax + dx * s, pz = az + dz * s, d = Math.hypot(I.at[0] - px, I.at[1] - pz);
      if (!best || d < best.d) { const L = Math.sqrt(L2); best = { r, d, px, pz, t: [dx / L, dz / L] }; }
    }
  }
  if (!best || best.d > 12) return null;
  const u = best.t, v = [u[1], -u[0]]; // v: 차도의 왼쪽 (짝 쪽, lanes.js)
  const C = [best.px + v[0] * best.r.med, best.pz + v[1] * best.r.med];
  const half = I.len / 2;
  const ab = ([x, z]) => [(x - C[0]) * u[0] + (z - C[1]) * u[1], (x - C[0]) * v[0] + (z - C[1]) * v[1]];
  const end = Math.sign(ab(I.cross)[0]) || 1; // 횡단보도 쪽 끝
  // 섬은 횡단보도까지 늘인다: 가운데 정류장으로 건너는 횡단보도가 섬 끝에 닿는다 (lanes.js 항공사진 메모). len 은 지붕 줄 길이라,
  // 그쪽 끝 너머 ISL_T 안에서 섬 축을 가로지르는 보도 선(횡단보도)이 있으면 섬 끝을 그 선 너머 XC 까지 늘인다 (쉘터·난간·기둥 자리는 그대로)
  let lo = -half, hi = half;
  // 축과 만나는 점은 C 에서 half + ISL_T 안이어야 쓰인다: 길 상자가 C 에서 그보다 1m 넘게 떨어진 보도는 건너뛴다 (같은 답. 지도 모든 보도를 돌았다)
  const reach = half + ISL_T + 1;
  for (const r of data.roads) {
    if (!/^(footway|pedestrian|path)$/.test(r.t) || r.area) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of r.pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (Math.hypot(Math.max(0, x0 - C[0], C[0] - x1), Math.max(0, z0 - C[1], C[1] - z1)) > reach) continue;
    for (let i = 1; i < r.pts.length; i++) {
      const [a0, b0] = ab(r.pts[i - 1]), [a1, b1] = ab(r.pts[i]);
      if ((b0 > 0) === (b1 > 0)) continue;
      const a = a0 + (a1 - a0) * b0 / (b0 - b1);
      if (a * end > half - XC && a * end < half + ISL_T) { if (end > 0) hi = Math.max(hi, a + XC); else lo = Math.min(lo, a - XC); }
    }
  }
  const fall = (a) => { const s = (a < lo ? lo - a : a > hi ? a - hi : 0) / ISL_T; return s <= 0 ? 1 : s >= 1 ? 0 : 1 - s * s * (3 - 2 * s); };
  // 점을 섬 축에서 멀어지는 쪽으로 ISL_W/2 (섬 앞뒤 ISL_T 에 걸쳐 차츰). 축 옆 lim 안은 다 옮기고, 그 밖은 fade m 에 걸쳐 차츰 덜 옮긴다
  const move = (p, lim, fade = 0) => {
    const [a, b] = ab(p), g = Math.abs(b) <= lim ? 1 : fade ? Math.max(0, 1 - (Math.abs(b) - lim) / fade) : 0, o = Math.sign(b) * ISL_W / 2 * fall(a) * g;
    return o ? [+(p[0] + v[0] * o).toFixed(2), +(p[1] + v[1] * o).toFixed(2)] : [p[0], p[1]];
  };
  // 짝 차도 (축 옆 12m 안)
  for (const r of data.roads) if (r.bus && r.med && r.pair === best.r.pair) r.pts = r.pts.map((p) => move(p, 12));
  // 차도 옆 보도·횡단보도 선, 인도 면, 들어오는 옆길도 같이 옮긴다: 안 옮기면 넓어진 차도가 보도를 덮고, 횡단보도 보도 쪽 끝 점자블록(tactile.js)이
  // 설 자리가 없어진다 (옆길 입구가 그대로면 보도 모서리가 옆길에 먹힌다). 축 옆 WALK_B 안은 다, 그 밖 6m 에 걸쳐 차츰 (먼 끝은 제자리라 다른 길과 이어진 채).
  // 듬성한 선·변은 섬 둘레에서 4m 마다 점을 더해 차도처럼 차츰 옮긴다. 옮긴 점이 건물 바닥 안이면 그 점은 그대로 둔다 (건물이 보도에 붙은 곳)
  const near = (p) => { const [a, b] = ab(p); return a > lo - ISL_T && a < hi + ISL_T && Math.abs(b) < WALK_B + 6; };
  const blds = (data.buildings || []).filter((b) => b.pts && b.pts.some((p) => { const [a, bb] = ab(p); return a > lo - ISL_T - 30 && a < hi + ISL_T + 30 && Math.abs(bb) < WALK_B + 36; }));
  const inBld = ([x, z]) => blds.some(({ pts: Q }) => {
    let c = false;
    for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > z) !== (Q[j][1] > z) && x < (Q[j][0] - Q[i][0]) * (z - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c;
    return c;
  });
  const dense = (P) => P.flatMap((q, i) => {
    if (!i) return [q];
    const p = P[i - 1], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4), at = (k) => [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n];
    if (n < 2 || ![...Array(n + 1).keys()].some((k) => near(at(k)))) return [q];
    return [...Array(n).keys()].map((k) => (k === n - 1 ? q : at(k + 1)));
  });
  // near 자리는 C 에서 nearR 안이다: 길 상자가 그보다 1m 넘게 떨어진 길은 점을 더하지 않고 건너뛴다 (dense 는 바꾸는 것이 없어 같은 답. 지도 모든 길을 4m 로 나눴다)
  const nearR = Math.hypot(Math.max(Math.abs(lo - ISL_T), Math.abs(hi + ISL_T)), WALK_B + 6) + 1;
  for (const r of data.roads) {
    if (r.pts.length < 2 || (r.bus && r.med && r.pair === best.r.pair)) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of r.pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (Math.hypot(Math.max(0, x0 - C[0], C[0] - x1), Math.max(0, z0 - C[1], C[1] - z1)) > nearR) continue;
    const D = dense(r.pts);
    if (D.some(near)) r.pts = D.map((p) => { const q = move(p, WALK_B, 6); return (q[0] !== p[0] || q[1] !== p[1]) && inBld(q) ? [p[0], p[1]] : q; });
  }
  const P = (a, b) => [C[0] + u[0] * a + v[0] * b, C[1] + u[1] * a + v[1] * b];
  const pts = [P(lo, -ISL_W / 2), P(hi, -ISL_W / 2), P(hi, ISL_W / 2), P(lo, ISL_W / 2)];
  // 섬 앞뒤 차츰 좁아지는 틈: 옮긴 차도 안쪽 가를 따라 (끝은 뾰족)
  const flares = [1, -1].map((sg) => {
    const L = [], R = [];
    for (let k = 0; k <= 8; k++) { const a = (sg > 0 ? hi : lo) + sg * ISL_T * k / 8, h = ISL_W / 2 * fall(a); L.push(P(a, h)); if (k < 8) R.push(P(a, -h)); }
    return { pts: [...L, ...R.reverse()], lift: -0.006 };
  });
  data.islands = [...(data.islands || []), { pts, flares }];
  const stops = STOPS.filter(([x, z]) => Math.hypot(x - C[0], z - C[1]) < half + 10);
  const named = stops.find((s) => s[5]) || stops[0];
  return { C, u, v, len: I.len, end, name: named ? named[2] : '', routes: named ? named[5] : '' };
}

// 자리 잡기 (world.js 에서 나무를 심기 전에: keep 자리에는 나무·벤치·가로등을 두지 않는다)
export function planBusStops(data) {
  const list = [], keep = [], islands = [];
  for (const I of ISLANDS) { const s = planIsland(data, I); if (s) islands.push(s); }
  for (const [ox, oz, name, shelter, bench, routes] of STOPS) {
    const nr = nearestCarRoad(data.roads, ox, oz);
    if (!nr || nr.d > 25 || (nr.r.bus && !CURB_ON_BUS.has(name))) continue; // 가운데 버스전용차로 정류장은 섬 위 (ISLANDS)
    const w = roadW(nr.r) || 6;
    let n = [-nr.t[1], nr.t[0]];
    if ((ox - nr.x) * n[0] + (oz - nr.z) * n[1] < 0) n = [-n[0], -n[1]]; // 차도 → 보도 쪽
    const edge = (o, a = 0) => [nr.x + n[0] * (w / 2 + o) + nr.t[0] * a, nr.z + n[1] * (w / 2 + o) + nr.t[1] * a];
    const s = { name, routes, t: nr.t, n, pole: edge(0.55, 0) };
    const HY = HYDRANTS.find((h) => h.stop === name);
    if (HY) { // 쉘터 쪽이면 쉘터 끝 너머로 (쉘터·벤치 안에 서지 않게), 반대쪽이면 기둥에서 0.8m 넘게
      const a = (HY.at[0] - nr.x) * nr.t[0] + (HY.at[1] - nr.z) * nr.t[1];
      s.hydrant = edge(0.55, a >= 0 ? Math.max(a, shelter ? SH.len + 1.8 : bench ? 3.2 : 0.8) : Math.min(a, -0.8));
    }
    if (shelter) s.shelter = edge(0.45 + SH.dep / 2, SH.len / 2 + 1.0);
    else if (bench) s.bench = edge(1.3, 1.6);
    list.push(s);
    const box = (c, hl, hd) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c[0] + nr.t[0] * hl * a + n[0] * hd * b, c[1] + nr.t[1] * hl * a + n[1] * hd * b]);
    keep.push(box(s.pole, 0.8, 0.8));
    if (s.shelter) keep.push(box(s.shelter, SH.len / 2 + 0.5, SH.dep / 2 + 0.4));
    if (s.bench) keep.push(box(s.bench, 1.3, 0.7));
    if (s.hydrant) keep.push(box(s.hydrant, 0.6, 0.6));
  }
  // 섬 위 정류장 기둥: 횡단보도 쪽 끝 (기둥 그리기는 길가 정류장과 같게, 섬 윗면 높이만큼 올린다)
  for (const I of islands) list.push({ name: I.name, routes: I.routes, t: I.u, n: I.v, pole: [I.C[0] + I.u[0] * I.end * (I.len / 2 - 0.8), I.C[1] + I.u[1] * I.end * (I.len / 2 - 0.8)], lift: ISL_TOP });
  return { list, keep, islands };
}

// 안내판 그림: 정류장 이름과 노선 번호 (이름마다 한 칸, 한 장에 모은다)
function panelAtlas(names) {
  const TW = 128, TH = 256, cols = 8, rows = Math.max(1, Math.ceil(names.length / cols));
  const c = document.createElement('canvas'); c.width = TW * cols; c.height = TH * rows;
  const g = c.getContext('2d'), uv = new Map();
  names.forEach(({ key, name, routes }, i) => {
    const x0 = (i % cols) * TW, y0 = Math.floor(i / cols) * TH;
    g.fillStyle = '#f4f5f2'; g.fillRect(x0, y0, TW, TH);
    g.fillStyle = '#1f6b4a'; g.fillRect(x0, y0, TW, 34);
    g.fillStyle = '#ffffff'; g.font = `700 18px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('정류장', x0 + TW / 2, y0 + 18);
    // 이름: 점(.)과 괄호에서 줄을 바꾸고, 긴 줄은 글자 수로 자른다 (세 줄까지)
    const parts = name.replace(/\(/g, '\n(').split(/[.\n]/).flatMap((p) => (p.length > 7 ? [p.slice(0, 7), p.slice(7)] : [p])).filter(Boolean).slice(0, 3);
    g.fillStyle = '#16191c'; g.font = `800 19px ${FONT}`;
    parts.forEach((p, k) => g.fillText(p, x0 + TW / 2, y0 + 56 + k * 24));
    const rs = routes ? routes.split(';').slice(0, 12) : [];
    g.font = `700 15px ${FONT}`;
    rs.forEach((r, k) => {
      const cx = x0 + 10 + (k % 2) * 56, cy = y0 + 56 + parts.length * 24 + 6 + Math.floor(k / 2) * 24;
      g.fillStyle = r.length === 4 ? '#4f9e2b' : r.length === 3 && r[0] !== '6' ? '#3b5ba5' : '#7a7f86'; // 4자리 지선 초록, 3자리 간선 파랑
      g.fillRect(cx, cy, 52, 20); g.fillStyle = '#ffffff'; g.fillText(r, cx + 26, cy + 10.5);
    });
    uv.set(key, [x0 / c.width, 1 - (y0 + TH) / c.height, TW / c.width, TH / c.height]);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { t, uv };
}

// 둥근 버스 표지: 파란 원에 흰 버스 그림
function signTexture() {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, N, N);
  g.fillStyle = '#2a5aa8'; g.beginPath(); g.arc(N / 2, N / 2, N / 2 - 4, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.roundRect(34, 30, 60, 58, 10); g.fill();
  g.fillStyle = '#2a5aa8'; g.fillRect(41, 40, 46, 22);
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(46, 92, 7, 0, Math.PI * 2); g.arc(82, 92, 7, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildBusStops(plan, terrain, opts = {}) {
  const H = meshHeight(terrain), group = new THREE.Group(), props = [];
  const names = [], seen = new Set();
  for (const s of plan.list) { const key = s.name + '|' + s.routes; if (!seen.has(key)) { seen.add(key); names.push({ key, name: s.name, routes: s.routes }); } }
  const atlas = panelAtlas(names);
  const poleG = [], panelG = [], signG = [], wood = [], legs = [], roof = [], glass = [], adG = [], lit = [], hyd = [], hydCap = [];
  // 지역 좌표 → 세계: u 길 방향(t), v 보도 쪽(n), y 위
  const put = (geo, c, t, n, y0) => {
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(t[0], 0, t[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n[0], 0, n[1]));
    m.setPosition(c[0], y0, c[1]); geo.applyMatrix4(m); return geo;
  };
  const uvTile = (geo, [u0, v0, du, dv]) => { const a = geo.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u0 + a.getX(i) * du, v0 + a.getY(i) * dv); return geo; };
  const bench = (c, t, n, y0) => { // 등받이 없는 나무 벤치 1.8m (판 셋), 쇠 다리 둘
    for (const v of [-0.13, 0, 0.13]) wood.push(put(new THREE.BoxGeometry(1.8, 0.04, 0.11).translate(0, 0.44, v), c, t, n, y0));
    for (const u of [-0.7, 0.7]) legs.push(put(new THREE.BoxGeometry(0.06, 0.42, 0.36).translate(u, 0.21, 0), c, t, n, y0));
  };
  for (const s of plan.list) {
    const { t, n } = s;
    // 기둥: 회색 둥근 기둥 3m, 꼭대기 둥근 표지, 그 아래 세로 안내판 (앞뒤 두 면, 보도 쪽과 차도 쪽)
    const y = H(s.pole[0], s.pole[1]) + (s.lift || 0);
    poleG.push(put(new THREE.CylinderGeometry(0.05, 0.05, 3.05, 12).translate(0, 1.5, 0), s.pole, t, n, y));
    for (const side of [1, -1]) {
      const disc = new THREE.CircleGeometry(0.27, 24); if (side < 0) disc.rotateY(Math.PI);
      signG.push(put(disc.translate(0, 2.72, 0.055 * side), s.pole, t, n, y));
    }
    panelG.push(put(new THREE.BoxGeometry(0.5, 1.45, 0.06).translate(0.3, 1.55, 0), s.pole, t, n, y));
    for (const side of [1, -1]) {
      const p = uvTile(new THREE.PlaneGeometry(0.46, 1.4), atlas.uv.get(s.name + '|' + s.routes)); if (side < 0) p.rotateY(Math.PI);
      adG.push(put(p.translate(0.3, 1.55, 0.032 * side), s.pole, t, n, y));
    }
    props.push({ x: s.pole[0], z: s.pole[1], r: 0.12 }); // 가로등처럼 낮게: 가는 기둥이 카메라를 당기지 않게
    if (s.bench) {
      const yb = H(s.bench[0], s.bench[1]);
      bench(s.bench, t, n, yb); // 벤치는 차도를 본다 (앞 = -n)
      for (const u of [-0.55, 0.55]) props.push({ x: s.bench[0] + t[0] * u, z: s.bench[1] + t[1] * u, r: 0.3, h: 0.45 });
    }
    if (s.hydrant) { // 빨간 몸통, 위 둥근 머리, 양옆 은색 마개 둘
      const c = s.hydrant, yh = H(c[0], c[1]);
      hyd.push(put(new THREE.CylinderGeometry(0.12, 0.14, 0.7, 14).translate(0, 0.35, 0), c, t, n, yh), put(new THREE.SphereGeometry(0.13, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.7, 0), c, t, n, yh),
        put(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14).translate(0, 0.62, 0), c, t, n, yh));
      for (const sd of [1, -1]) hydCap.push(put(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 10).rotateZ(Math.PI / 2).translate(sd * 0.17, 0.5, 0), c, t, n, yh));
      props.push({ x: c[0], z: c[1], r: 0.2, h: 0.75 });
    }
    if (s.shelter) {
      const c = s.shelter, ys = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => H(c[0] + t[0] * a * SH.len / 2 + n[0] * b * SH.dep / 2, c[1] + t[1] * a * SH.len / 2 + n[1] * b * SH.dep / 2)));
      roof.push(put(new THREE.BoxGeometry(SH.len + 0.2, 0.14, SH.dep + 0.25).translate(0, SH.h + 0.07, 0.05), c, t, n, ys));
      for (const u of [-SH.len / 2 + 0.1, SH.len / 2 - 0.1]) roof.push(put(new THREE.BoxGeometry(0.09, SH.h + 0.3, 0.09).translate(u, (SH.h - 0.3) / 2 + 0.15, SH.dep / 2 - 0.05), c, t, n, ys - 0.3));
      glass.push(put(new THREE.BoxGeometry(SH.len - 1.2, 2.1, 0.02).translate(-0.5, 1.2, SH.dep / 2 - 0.05), c, t, n, ys)); // 뒤 유리
      roof.push(put(new THREE.BoxGeometry(SH.len - 1.2, 0.06, 0.06).translate(-0.5, 0.15, SH.dep / 2 - 0.05), c, t, n, ys));
      // 끝 광고판 (밝은 상자): 길 방향 끝, 쉘터 깊이만큼
      roof.push(put(new THREE.BoxGeometry(0.22, 2.3, SH.dep - 0.1).translate(SH.len / 2 - 0.25, 1.2, 0), c, t, n, ys));
      for (const side of [1, -1]) { const p = new THREE.PlaneGeometry(SH.dep - 0.3, 1.9); p.rotateY(side * Math.PI / 2); lit.push(put(p.translate(SH.len / 2 - 0.25 + side * 0.112, 1.25, 0), c, t, n, ys)); }
      bench([c[0] + n[0] * 0.25, c[1] + n[1] * 0.25], t, n, ys);
      for (const u of [-1.6, -0.55, 0.5]) props.push({ x: c[0] + t[0] * u + n[0] * 0.55, z: c[1] + t[1] * u + n[1] * 0.55, r: 0.35, h: 2.4 });
      props.push({ x: c[0] + t[0] * (SH.len / 2 - 0.25), z: c[1] + t[1] * (SH.len / 2 - 0.25), r: 0.5, h: 2.4 });
    }
  }
  // 가운데 정류장 섬 위 (로드뷰 2026-07 시조사삼거리): 쉘터 두 채 (평지붕, 가운데 유리 칸막이, 양쪽 벤치, 끝 광고판, 지붕 밑 안내 화면),
  // 쉘터 밖 섬 가에 난간, 횡단보도 반대쪽 끝에 쓰레기통. 쉘터 길이·난간 높이는 어림 (쉘터 9m, 지붕 밑 2.6m, 난간 1m)
  const bit = [], SL = 9, MH = 2.6;
  for (const I of plan.islands || []) {
    const { C, u, v, len, end } = I, half = len / 2;
    const at = (a, b = 0) => [C[0] + u[0] * a + v[0] * b, C[1] + u[1] * a + v[1] * b];
    const yAt = (a, b = 0) => { const p = at(a, b); return H(p[0], p[1]) + ISL_TOP; };
    const spans = [-(SL + 2.5) / 2, (SL + 2.5) / 2].map((a) => a - end * 2); // 쉘터 가운데 (횡단보도 쪽 끝은 비워 둔다)
    for (const a0 of spans) {
      const c = at(a0), y = Math.min(yAt(a0 - SL / 2), yAt(a0), yAt(a0 + SL / 2));
      roof.push(put(new THREE.BoxGeometry(SL + 0.2, 0.14, ISL_W - 0.3).translate(0, MH + 0.07, 0), c, u, v, y));
      for (const a of [-SL / 2 + 0.15, 0, SL / 2 - 0.15]) roof.push(put(new THREE.BoxGeometry(0.1, MH, 0.1).translate(a, MH / 2, 0), c, u, v, y));
      glass.push(put(new THREE.BoxGeometry(SL - 1.4, 2.0, 0.02).translate(-0.3, 1.15, 0), c, u, v, y)); // 가운데 유리 칸막이
      for (const sd of [1, -1]) bench(at(a0 - 1.2, sd * 0.55), u, v, y);
      roof.push(put(new THREE.BoxGeometry(0.22, 2.3, 1.7).translate(SL / 2 - 0.3, 1.2, 0), c, u, v, y)); // 끝 광고판
      for (const side of [1, -1]) { const p = new THREE.PlaneGeometry(1.4, 1.9); p.rotateY(side * Math.PI / 2); lit.push(put(p.translate(SL / 2 - 0.3 + side * 0.112, 1.25, 0), c, u, v, y)); }
      roof.push(put(new THREE.BoxGeometry(1.5, 0.38, 0.1).translate(0, MH - 0.32, 0), c, u, v, y)); // 지붕 밑 안내 화면
      for (const side of [1, -1]) { const p = new THREE.PlaneGeometry(1.4, 0.3); if (side < 0) p.rotateY(Math.PI); bit.push(put(p.translate(0, MH - 0.32, side * 0.052), c, u, v, y)); }
      for (const a of [-SL / 2 + 0.15, 0, SL / 2 - 0.15]) { const p = at(a0 + a); props.push({ x: p[0], z: p[1], r: 0.2, h: 2.4 }); }
      for (const sd of [1, -1]) { const p = at(a0 - 1.2, sd * 0.55); props.push({ x: p[0], z: p[1], r: 0.4, h: 0.45 }); }
    }
    // 난간: 섬 양쪽 가, 쉘터 자리는 비운다 (버스 타는 곳)
    const cuts = spans.map((a0) => [a0 - SL / 2 - 0.2, a0 + SL / 2 + 0.2]).sort((p, q) => p[0] - q[0]);
    const runs = [];
    let a = -half + 0.3;
    for (const [c0, c1] of cuts) { if (c0 - a > 0.8) runs.push([a, c0]); a = Math.max(a, c1); }
    if (half - 0.3 - a > 0.8) runs.push([a, half - 0.3]);
    for (const sd of [1, -1]) for (const [a0, a1] of runs) {
      const b = sd * (ISL_W / 2 - 0.15), L = a1 - a0, c = at((a0 + a1) / 2, b), y = Math.min(yAt(a0, b), yAt(a1, b));
      for (const hy of [0.55, 1.0]) poleG.push(put(new THREE.BoxGeometry(L, 0.05, 0.05).translate(0, hy, 0), c, u, v, y));
      const n = Math.max(1, Math.ceil(L / 2));
      for (let k = 0; k <= n; k++) poleG.push(put(new THREE.BoxGeometry(0.05, 1.0, 0.05).translate(-L / 2 + L * k / n, 0.5, 0), c, u, v, y));
      for (let s = 0.5; s < L; s += 1) { const p = at(a0 + s, b); props.push({ x: p[0], z: p[1], r: 0.2, h: 1.0 }); }
    }
    // 쓰레기통: 횡단보도 반대쪽 쉘터 끝 옆
    const far = end > 0 ? Math.min(...spans) : Math.max(...spans), at0 = far - end * (SL / 2 + 0.7), tc = at(at0), ty = yAt(at0);
    roof.push(put(new THREE.CylinderGeometry(0.24, 0.22, 0.85, 12).translate(0, 0.425, 0), tc, u, v, ty), put(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 12).translate(0, 0.88, 0), tc, u, v, ty));
    props.push({ x: tc[0], z: tc[1], r: 0.3, h: 0.9 });
  }
  if (bit.length) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 56;
    const g = c.getContext('2d');
    g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, 256, 56);
    g.fillStyle = '#ff9a2e'; g.font = `700 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('버스 도착 안내', 128, 30);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(mergeGeometries(bit), new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.6, roughness: 0.4 }));
    m.name = '정류장 안내 화면'; group.add(m);
  }
  const add = (list, mat, name, shadow = true) => { if (!list.length) return; const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = shadow && !!opts.shadows; m.receiveShadow = !!opts.shadows; m.name = name; m.userData.noGroundCheck = true; group.add(m); }; // 소품: 바닥 겹침 검사에서 뺀다 (나무·벤치 같은 인스턴스 소품처럼)
  const steel = new THREE.MeshStandardMaterial({ color: '#5d636a', roughness: 0.45, metalness: 0.5 });
  add(poleG, steel, '정류장 기둥');
  add(panelG, new THREE.MeshStandardMaterial({ color: '#3f454c', roughness: 0.5, metalness: 0.4 }), '정류장 안내판 틀');
  add(adG, new THREE.MeshStandardMaterial({ map: atlas.t, roughness: 0.5, emissive: '#ffffff', emissiveMap: atlas.t, emissiveIntensity: 0.12 }), '정류장 안내판');
  add(signG, new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.45 }), '정류장 표지');
  add(wood, new THREE.MeshStandardMaterial({ color: '#9a6a42', roughness: 0.75 }), '정류장 벤치');
  add(legs, steel, '정류장 벤치 다리');
  add(roof, new THREE.MeshStandardMaterial({ color: '#3a3f45', roughness: 0.5, metalness: 0.4 }), '정류장 쉘터');
  add(lit, new THREE.MeshStandardMaterial({ color: '#f1f1ec', roughness: 0.3, emissive: '#d9d9d2', emissiveIntensity: 0.45 }), '정류장 쉘터 광고판', false);
  add(glass, new THREE.MeshStandardMaterial({ color: '#cfe0e6', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }), '정류장 쉘터 유리', false);
  add(hyd, new THREE.MeshStandardMaterial({ color: '#c42a26', roughness: 0.45, metalness: 0.2 }), '소화전');
  add(hydCap, new THREE.MeshStandardMaterial({ color: '#b9bdc1', roughness: 0.35, metalness: 0.6 }), '소화전 마개');
  return { group, props };
}
