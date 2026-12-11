// 시대융합관(2023) 남쪽 앞: 지하 1층 앞 선큰 광장, 그 동쪽 계단과 계단식 잔디(흰 공).
// 근거: 학교 사진(광장 안에서 본 정면: 회색 벽돌 옹벽 + 흰 살 난간, 아래층 초록 유리, 오른쪽 승강기),
//       위키미디어 공용 '시대융합관(구.제1공학관).jpg'(남쪽에서: 왼쪽 낮은 광장, 난간 달린 계단, 오른쪽 잔디 단과 흰 공),
//       Esri 항공사진 z19 (건물 가운데 앞 약 13m 폭 띠, 동쪽 잔디 단 줄무늬).
// 좌표: 틀(FRAME)의 서쪽 끝 O 에서 동쪽으로 u, 바깥(남쪽)으로 v. 앞마당은 남쪽으로 조금 낮아진다.
// 틀은 옛 OSM 윤곽의 남쪽 선(지하 1층 지붕 테라스 끝 = 광장 북쪽 끝). 본관 벽은 v≈-6.9 (수치지형도 건물, building_overrides).
// 광장 안은 지형 메시를 그리지 않고(셰이더 구멍) 바닥 높이는 광장 바닥으로 바꾼다 — 5m 격자로는 곧은 옹벽을 깎을 수 없어서.
import * as THREE from 'three';
import { lawnGrassMaterial } from './music.js';
import { rectBox, outRect } from './pip.js';

export const FUSION = '시대융합관';
// 사진(정면, 지붕 위, 남쪽에서 본 잔디 단)과 항공사진: 광장 바닥은 남쪽 앞마당(v≈48)까지 길게 이어지고,
// 양옆 옹벽 윗선과 동쪽 잔디 단은 건물 앞(U)에서 남쪽으로 내려가 앞마당 땅 높이에서 끝난다 (사용자: 잔디 단은 앞길보다 높다).
// 광장 바닥(지하 1층)은 앞마당보다 낮아 남쪽 끝 넓은 계단으로 앞마당에 오른다
// 위치: Esri z19 항공사진을 이 틀로 돌려 잰 것 (사용자 2026-12: "시대융합관 쪽 인도가 비스듬함"). 자갈빛 광장 바닥 u 21.6~36.4,
// 흰 옹벽 갓돌 뒤 계단 띠 36.6~39, 잔디 단(흰 공) 39~57.8. 서쪽 옹벽을 따라 2m 보도, 건물 앞은 테라스
const FRAME = [[-119.59, -174.92], [-62.33, -178.92]];
const L = {
  pit: [21.6, 36.4], pitV: 0.9, south: 48,              // 광장 u 범위, 북쪽 벽, 남쪽 끝(앞마당)
  stair: [36.6, 39.0], lawn: [39.0, 57.8], lawnV: 1.0,  // 동쪽 계단, 잔디 단 u 범위
  walk: 20.4, terrace: -2.5, face: -6.9,                 // 서쪽 보도 가운데 u, 건물 앞 테라스 길 v, 본관 남쪽 벽 v
  depth: 3.6, wall: 0.3,                                 // 광장 북쪽 끝 깊이(건물 앞에서), 옹벽 두께
  stepR: 0.16, stepT: 0.36,                              // 광장 남쪽 계단 챌판, 디딤판
  // 광장 서쪽 정원: V-World z19 항공사진을 이 틀로 돌려 잰 것 (사용자 2026-12: 광장과 잔디는 앞길까지, 서쪽은 숲이 아니다). 건물 앞 테라스에서
  // 남쪽으로 밝은 포장 마당(u 0.5 ~ 서쪽 보도, v ~20.5)이 이어지고 그 안에 흰 돌 턱 두른 잔디 사각형(u 8.85 ~ 18.1, v 1.1 ~ 15.9,
  // 안에 돌 줄 다섯 v 7.8 ~ 14.05: 틀 방향 밝기 단면으로 잼). 그 남쪽 v 20.5 ~ 29.5 는 흰 길 꽃밭: 가운데 (15.5, 25) 에서 북서·북쪽·동쪽·남동 갈래, 남서로 굽은 길
  // (밝은 점을 0.5m 칸으로 뽑아 잼). v 30 에 폭 1m 남짓 동서 보도 (OSM 숲길은 v 34.5 였다). 같은 사각형이 광장 동쪽 잔디 단 북쪽 끝에도 있다
  // 광장 동쪽도 같은 짜임 (같은 항공사진, 틀 방향 밝기 단면으로 잰 흰 돌 줄): 건물 앞 잔디 사각형(u 39 ~ 56.3, v 1 ~ 15.8)에 돌 줄 다섯
  // (v 7.5, 9.1, 10.7, 12.2, 13.8), 포장 띠 v 15.8 ~ 18.1, 그 남쪽이 흰 공 잔디 단: 단 앞 돌 턱 2.6m 간격 열하나와 남쪽 끝(48).
  // 예전에는 공 잔디 단이 건물 앞(v 1)부터 7.8m 단 여섯이었다. 사각형 남쪽 가에 그림자 띠가 있어 사각형이 띠보다 조금 낮을 수 있지만
  // 높이 근거가 없어 사각형과 띠는 건물 앞 높이로 둔다
  east: { rect: [39.05, 56.25], lines: [7.5, 9.1, 10.7, 12.2, 13.8], rectV1: 15.8, band: 18.1, fronts: [20.5, 23.15, 25.85, 28.5, 31.1, 33.8, 36.4, 39.0, 41.7, 44.3, 46.8] },
  west: { u0: 0.5, v1: 20.5, rect: [8.85, 18.1, 1.1, 15.9], lines: [7.8, 9.4, 10.95, 12.5, 14.05], bed: [5.0, 20.5, 29.5], path: 30.0, hub: [15.5, 25.0] },
};

// 지형 고르기(남쪽으로 기운 앞마당, 잔디 단 밑 낮추기), 걸리는 옛 길 빼기, 칠할 포장 면. 지형 메시 전에 부른다.
export function planSunken(data, terrain) {
  const b = data.buildings.find((o) => o.name === FUSION);
  if (!b || b.ground === undefined) return null;
  const [a, c] = FRAME, len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const tx = (c[0] - a[0]) / len, tz = (c[1] - a[1]) / len, nx = -tz, nz = tx;
  const W = (u, v) => [a[0] + tx * u + nx * v, a[1] + tz * u + nz * v];
  const local = (x, z) => { const dx = x - a[0], dz = z - a[1]; return [dx * tx + dz * tz, dx * nx + dz * nz]; };
  const U = b.ground, Pf = U - L.depth;
  // 남쪽 앞마당 높이: 광장 남쪽 끝 바로 앞 땅 (정문 큰길 고르기 뒤, 대로 띠 가라 아래 그대로 둔다). 건물 앞보다 0.4m 이상, 광장 바닥보다는 높게.
  // 잔디 단 남쪽 끝은 그 앞 대로 쪽 땅보다 조금 높다 (사용자: 잔디 단은 앞길보다 높다)
  const Gs = Math.min(U - 0.4, Math.max(Pf + 0.3, terrain.heightAt(...W((L.pit[0] + L.pit[1]) / 2, L.south + 1))));
  const drop = U - Gs;
  const slope = (v) => U - drop * Math.min(1, Math.max(0, v / L.south));
  // 동쪽 단 (건물 쪽부터): 잔디 사각형(rect), 포장 띠(band) 는 건물 앞 높이, 공 잔디 단(ball) 은 띠 높이에서 돌 턱마다 한 단씩 내려가
  // 남쪽 끝 단 앞에서 앞마당(Gs)으로 한 단 더. 단 높이 r 은 모두 같게
  const E = L.east, F = [E.band, ...E.fronts, L.south];
  const r = drop / (F.length - 1);
  const treads = [{ v0: L.lawnV, v1: E.rectV1, y: U, kind: 'rect' }, { v0: E.rectV1, v1: E.band, y: U, kind: 'band' }];
  for (let i = 0; i + 1 < F.length; i++) treads.push({ v0: F[i], v1: F[i + 1], y: U - i * r, kind: 'ball' });
  treads.forEach((t, k) => { t.k = k; });
  const treadAt = (v) => v < L.lawnV ? U : v >= L.south ? Gs : (treads.find((t) => v < t.v1) || treads[treads.length - 1]).y;
  const d = null;
  // 광장 바닥: 북쪽 끝(Pf)에서 남쪽 끝(Ps)으로 아주 조금 올라가 남쪽 끝은 앞마당과 같은 높이 (위키미디어 '시대융합관(구.제1공학관).jpg':
  // 광장 남쪽 끝에 서면 바닥이 발밑 땅과 이어지고 양옆 잔디 단도 그 높이까지 내려온다. 예전엔 바닥을 한 높이(건물 앞 - 4.3m)로 두어
  // 남쪽 끝이 앞 대로보다 1.3m 낮은 구덩이였다 — 사용자 2026-12-05: "시대융합관 앞에 푹 꺼진 지형"). 남쪽 계단은 바닥이 앞마당보다 낮을 때만
  const Ps = Math.max(Pf, Gs);
  const ns = Math.max(0, Math.round((Gs - Ps) / L.stepR)), floorEnd = L.south - ns * L.stepT;
  // 지형: 앞마당은 기운 면, 잔디 단과 계단 밑은 판보다 낮게(격자 보간까지 한 칸 남쪽 높이), 남쪽은 원래 땅으로 잇는다
  const { nx: gx, nz: gz, step, x0, z0 } = terrain, h = terrain.h;
  const side = (u) => { const e = u < 2 ? (2 - u) / 8 : u > 61 ? (u - 61) / 8 : 0; return Math.min(1, e); };
  // 캠퍼스 대로 (world.js 판석 띠): 띠와 띠 북쪽 격자 한 칸(띠 면 높이를 함께 정하는 점)은 큰길 고르기(smoothMainRoad) 높이 그대로.
  // 앞마당 남쪽을 한 높이(Gs)로 눌러 대로가 동쪽으로 내려가다 시대융합관 앞에서 2.5m 를 12m 안에 뚝 떨어지고 그 앞은 옆 땅보다 1~1.7m
  // 낮은 골이 됐다 (사용자 2026-12: "시대융합관 바로 앞 길이 갑자기 중간에 푹 파인다"). 광장과 잔디 단 밖 앞마당은 건물 앞(U)에서
  // 그 x 의 띠 북쪽 한 칸 높이까지 고르게 내려간다
  const band = data.roads.find((rd) => rd.area && rd.name === '캠퍼스 대로');
  const edgeZ = (x) => { // 띠 북쪽 가 z (띠가 없는 x 는 Infinity)
    let zn = Infinity;
    if (band) for (let i = 0, P = band.pts; i < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length];
      if (ax === bx || (ax - x) * (bx - x) > 0) continue;
      zn = Math.min(zn, az + (bz - az) * (x - ax) / (bx - ax));
    }
    return zn;
  };
  const col = [...Array(gx)].map((_, i) => { const x = x0 + i * step, zb = edgeZ(x) - step; return { zb, vb: local(x, zb)[1], hb: isFinite(zb) ? terrain.heightAt(x, zb) : 0 }; });
  const yard = (i, v) => { const c = col[i]; return isFinite(c.zb) && c.vb > 1 ? U + (c.hb - U) * Math.min(1, Math.max(0, v / c.vb)) : slope(v); };
  for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) {
    const [u, v] = local(x0 + i * step, z0 + j * step);
    if (u < -6 || u > 69 || v < L.face - 2 || v > L.south + 13) continue;
    if (z0 + j * step > col[i].zb) continue; // 대로 띠와 띠 북쪽 한 칸, 그 남쪽은 그대로
    const k = j * gx + i, orig = h[k];
    let t;
    if (v < -3) t = U; // 건물 앞 테라스 (지하 1층 지붕): 1층 앞 땅 높이
    else if (v <= L.south && u > L.pit[0] - 1 && u < L.pit[1] + 0.5) {
      // 광장 밑 (셰이더 구멍이라 그리지 않는다). 이 점들을 광장 바닥 아래로 내리면 5m 격자 삼각형이 옹벽 밖까지 기울어, 건물 바로 앞 테라스
      // (옹벽 북쪽, 지하 1층 지붕)가 옹벽 쪽으로 2~4m 꺼지고 서쪽 보도도 1m 꺼졌다 (사용자 2026-12-05: "푹 꺼진 건 시대융합관 건물 바로 앞").
      // 그래서 둘레 땅 높이에 맞춘다: 북쪽 옹벽 밖과 첫 줄은 건물 앞 높이, 서쪽 반은 앞마당 기울기, 동쪽 반은 계단 밑(계단 판보다 낮게)
      const east = u > (L.pit[0] + L.pit[1]) / 2;
      t = v < L.pitV ? U : v > L.south - step ? Gs - 0.12 : v < L.pitV + step ? U - 0.05 : east ? treadAt(v + step + 0.1) - 0.3 : yard(i, v);
    }
    // 잔디 단 밑: 내려가는 공 잔디 단은 판보다 낮게(격자 보간까지 한 칸 남쪽 높이 - 0.3). 건물 앞 높이의 잔디 사각형과 포장 띠 밑은 판 바로 아래 —
    // 예전에는 여기도 0.3m 눌러 사각형 북쪽 테라스(v -3 ~ 1) 바닥이 사각형보다 0.3m 꺼져 보였다
    else if (v <= L.south) t = u > (L.pit[0] + L.pit[1]) / 2 && u < L.lawn[1] + 1 ? (v < L.east.band ? U - 0.06 : treadAt(v + step + 0.1) - 0.3) : yard(i, v);
    else { const e = Math.min(1, Math.max(0, (v - L.south - step) / 12)), s = e * e * (3 - 2 * e); t = (Gs - 0.05) * (1 - s) + orig * s; } // 남쪽 첫 칸은 맨 위 계단 밑에 둔다
    const e = side(u), s = e * e * (3 - 2 * e);
    h[k] = t * (1 - s) + orig * s;
  }
  // 광장과 잔디 단을 지나던 옛 길(2023년 전 OSM)은 뺀다
  const solid = (x, z) => { const [u, v] = local(x, z); return u > L.pit[0] - L.wall && u < L.lawn[1] && v > L.pitV && v < L.south; };
  const crosses = (pts) => {
    for (let i = 1; i < pts.length; i++) {
      const [x1, z1] = pts[i - 1], [x2, z2] = pts[i], n = Math.ceil(Math.hypot(x2 - x1, z2 - z1));
      for (let s = 0; s <= n; s++) if (solid(x1 + (x2 - x1) * s / n, z1 + (z2 - z1) * s / n)) return true;
    }
    return false;
  };
  // OSM 길은 남북으로 곧아 이 틀과 4° 어긋나 광장 서쪽 옹벽 쪽으로 비스듬히 모였다. 항공사진대로: 서쪽 옹벽을 따라 곧은 보도,
  // 건물 앞 테라스를 동서로 지나 동쪽 잔디 단 옆 보도로. (OSM 길을 두 끝점으로 찾아 선만 바꾼다)
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5;
  const reshape = (e0, e1, pts, t, w, look) => { // look 'white': 밝은 보도블록 (paths.js)
    for (const rd of data.roads) {
      const p = rd.pts[0], q = rd.pts[rd.pts.length - 1];
      if (!rd.area && ((near(p, e0) && near(q, e1)) || (near(p, e1) && near(q, e0)))) { rd.pts = pts; if (t) { rd.t = t; delete rd.w; delete rd.sv; } if (w) rd.w = w; if (look) rd.look = look; } // sv: OSM parking_aisle 이면 통로 폭(6m)으로 그려진다
    }
  };
  const WK = L.walk, TR = L.terrace;
  const G = L.west;
  reshape([-94.94, -125.18], [-93.86, -174.31], [[-94.94, -125.18], W(WK, L.south + 1.6), W(WK, G.path), W(WK, TR)], null, 1.5, 'white'); // 서쪽 옹벽 따라 (V-World 항공사진: 붉은 띠 없이 밝은 포장. 1.5m + 양쪽 화강석 테두리 0.15m 가 옹벽 바깥 면 u 21.3 까지. 폭 2m 이면 테두리가 옹벽 갓돌(u 21.3 ~ 21.6) 위로 걸쳐 같은 높이로 겹쳤다)
  reshape([-94.47, -141.17], [-100.5, -141.15], [W(WK, G.path), W(1.5, G.path)], 'footway', 1.4, 'white');                        // 서쪽 숲길 잇기 (OSM 6m 차도 토막: 아스팔트가 보도를 덮어 걷는 길로), 항공사진 동서 띠 자리로
  reshape([-100.5, -141.15], [-118.1, -140.6], [W(1.5, G.path), [-118.1, -140.6]], null, 1.4);                               // 그 서쪽 OSM 숲길
  reshape([-94.1, -171.02], [-135.02, -167.84], [W(WK, TR), W(-3, TR), [-124.78, -171], [-135.02, -167.84]], null, null, 'white');       // 서쪽 계단 쪽 (항공사진: 테라스와 같은 밝은 포장)
  // look 'white': V-World 항공사진은 건물 앞 테라스와 동쪽 보도가 둘레 포장과 같은 밝은 돌 (붉은 벽돌 띠 없음)
  data.roads.push({ t: 'footway', look: 'white', pts: [W(WK, TR), W(59.8, TR), W(59.8, 33.1), [-55.7, -146.18]] }); // 테라스, 동쪽 보도
  const SMALL = new Set(['footway', 'path', 'pedestrian', 'steps', 'cycleway', 'service']);
  const before = data.roads.length;
  data.roads = data.roads.filter((rd) => !(SMALL.has(rd.t) && crosses(rd.pts)));
  const removed = before - data.roads.length;
  // 앞마당 남쪽 가장자리를 따라 동쪽 길로 잇는다 (뺀 대각선 길 대신)
  data.roads.push({ t: 'footway', look: 'white', pts: [W(WK, L.south + 1.6), W(37, L.south + 1.6), W(39.5, L.south + 2.6), W(62.3, L.south + 2.6)] }); // 서쪽 길과 동쪽 길(u≈62)을 앞마당으로 잇는다 (잔디 단 앞은 교표 조형물 받침 남쪽으로, emblem.js)
  // 바닥 그림: 광장 서쪽 길, 남쪽 앞마당 포장
  const poly = (u0, u1, v0, v1) => [W(u0, v0), W(u1, v0), W(u1, v1), W(u0, v1)];
  const paved = [poly(WK - 1, L.pit[0], 0, L.south + 0.5), poly(WK - 3, L.lawn[1] + 4, L.south, L.south + 7), poly(-4, 61, L.face, L.pitV)];
  for (const pts of paved) data.areas.push({ t: 'area:paved', pts, c: W(30, 10), campus: true });
  // 서쪽 정원: OSM 정원 면(나무를 심던 면) 둘을 빼고 포장 마당, 잔디 사각형, 꽃밭과 흰 길을 칠한다
  const inWest = (a) => { const n = a.pts.length, [u, v] = local(a.pts.reduce((q, p) => q + p[0], 0) / n, a.pts.reduce((q, p) => q + p[1], 0) / n); return u > -3 && u < L.pit[0] && v > 0 && v < G.path + 1; };
  data.areas = data.areas.filter((ar) => !(ar.t === 'leisure=garden' && inWest(ar)));
  const [r0, r1, rv0, rv1] = G.rect, area = (t, pts) => data.areas.push({ t, pts, c: W(10, 10), campus: true });
  area('area:paved', [W(G.u0, L.pitV), W(r0, L.pitV), W(r0, rv1), W(r1, rv1), W(r1, L.pitV), W(WK - 1, L.pitV), W(WK - 1, G.v1), W(G.u0, G.v1)]);
  area('landuse=grass', poly(r0, r1, rv0, rv1));
  const [b0, bv0, bv1] = G.bed;
  area('landuse=grass', poly(b0, WK - 1, bv0, bv1)); // 항공사진: 갈색 흙과 낮은 풀 (꽃 빛깔은 안 보인다)
  const hub = G.hub, line = (pts, hw = 0.3) => { for (let i = 1; i < pts.length; i++) { // 흰 길 (폭 0.6m) 토막마다 네모
    const [ua, va] = pts[i - 1], [ub, vb] = pts[i], l = Math.hypot(ub - ua, vb - va) || 1, pu = -(vb - va) / l * hw, pv = (ub - ua) / l * hw;
    area('area:paved', [W(ua + pu, va + pv), W(ub + pu, vb + pv), W(ub - pu, vb - pv), W(ua - pu, va - pv)]);
  } };
  const [hu, hv] = hub;
  line([[12.3, bv0], hub, [17.2, bv0]]);                                                  // 북서, 북쪽 갈래
  line([hub, [17.6, bv1]]); line([hub, [17.5, hv - 0.2], [19.4, hv - 0.2]]);               // 남동, 동쪽 (서쪽 보도까지)
  line([hub, [hu - 1.7, hv + 0.7], [hu - 3.0, hv + 1.6], [hu - 4.4, hv + 2.9], [hu - 5.6, bv1]]); // 남서로 굽는 길
  return {
    a, t: [tx, tz], n: [nx, nz], W, local, U, Gs, Pf, Ps, slope, treads, r, d, removed, ns, floorEnd,
    hole: [L.pit[0], L.pit[1], L.pitV, L.south],
    keep: [poly(WK - 1.5, L.lawn[1] + 2, -1, L.south + 6.5), poly(-4, 61, L.face, 1), poly(G.u0, WK, 0.5, G.bed[2])],
  };
}

// 광장 안 바닥 높이 (남쪽 끝 계단은 걸을 수 있는 면이 따로 있어 경사로로 둔다)
function pitFloor(P, v) {
  if (v < P.floorEnd) return P.Pf + (P.Ps - P.Pf) * Math.min(1, Math.max(0, (v - L.pitV) / (P.floorEnd - L.pitV)));
  return P.Ps + (P.Gs - P.Ps) * Math.min(1, (v - P.floorEnd) / (L.south - P.floorEnd));
}

// 지형 메시를 만든 뒤: 광장 안에서는 지형 높이 대신 광장 바닥 (플레이어, 카메라, 이름표가 모두 이 값을 쓴다)
export function sunkenHeights(P, terrain) {
  if (!P) return;
  const base = terrain.heightAt.bind(terrain), [u0, u1, v0, v1] = P.hole, B = rectBox(P.W, u0, u1, v0, v1); // 상자 밖이면 local 을 셈하지 않는다 (pip.js rectBox)
  terrain.heightAt = (x, z) => {
    if (outRect(B, x, z)) return base(x, z);
    const [u, v] = P.local(x, z);
    return u > u0 && u < u1 && v > v0 && v < v1 ? pitFloor(P, v) : base(x, z);
  };
}

// 바닥 셰이더 구멍 (world.js 바닥 재질이 쓴다)
export function sunkenHoleUniforms(P) {
  if (!P) return { uHoleO: { value: new THREE.Vector2() }, uHoleT: { value: new THREE.Vector2(1, 0) }, uHoleR: { value: new THREE.Vector4(1, 0, 1, 0) } };
  const [u0, u1, v0, v1] = P.hole;
  return { uHoleO: { value: new THREE.Vector2(P.a[0], P.a[1]) }, uHoleT: { value: new THREE.Vector2(P.t[0], P.t[1]) }, uHoleR: { value: new THREE.Vector4(u0, u1, v0, v1) } };
}

// ---------------------------------------------------------------- 무늬
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, ru = 1, rv = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / ru, 1 / rv); return t;
}
const rng = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
// 밝은 회색 긴 벽돌 (2.4 x 1.2m 한 장, 벽돌 0.4 x 0.1m)
function brickTexture() {
  const K = 100, [c, g] = canvas(2.4 * K, 1.2 * K), r = rng(5);
  g.fillStyle = '#d4d1ca'; g.fillRect(0, 0, c.width, c.height);
  for (let row = 0; row < 12; row++) for (let i = -1; i < 7; i++) {
    const x = (i + (row % 2) * 0.5) * 0.4 * K, l = 172 + Math.round((r() - 0.5) * 16);
    g.fillStyle = `rgb(${l},${l - 2},${l - 6})`; g.fillRect(x + 1, row * 0.1 * K + 1, 0.4 * K - 2, 0.1 * K - 2);
  }
  return tex(c, 2.4, 1.2);
}
// 연한 돌 포장 (0.6 x 0.3m 판)
function paveTexture() {
  const K = 80, [c, g] = canvas(2.4 * K, 2.4 * K), r = rng(17);
  g.fillStyle = '#9d9a94'; g.fillRect(0, 0, c.width, c.height);
  for (let row = 0; row < 8; row++) for (let i = -1; i < 5; i++) {
    const x = (i + (row % 2) * 0.5) * 0.6 * K, l = 196 + Math.round((r() - 0.5) * 22);
    g.fillStyle = `rgb(${l},${l - 2},${l - 6})`; g.fillRect(x + 1, row * 0.3 * K + 1, 0.6 * K - 2, 0.3 * K - 2);
  }
  return tex(c, 2.4, 2.4);
}
// 지하층 초록 유리 (1.5m 칸, 높이 3m): 낮 무늬와 밤 불빛
function glassTextures() {
  const K = 40, w = 1.5 * K, hh = 3 * K;
  const [c, g] = canvas(w, hh);
  const gr = g.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#5d9e93'); gr.addColorStop(0.5, '#2c6c63'); gr.addColorStop(1, '#3d7f74');
  g.fillStyle = gr; g.fillRect(0, 0, w, hh);
  g.fillStyle = '#39413f'; g.fillRect(0, 0, 3, hh); g.fillRect(0, 0.6 * K, w, 3); g.fillRect(0, hh - 4, w, 4);
  const [cn, gn] = canvas(w, hh);
  const gr2 = gn.createLinearGradient(0, 0, 0, hh); gr2.addColorStop(0, '#f6e6c4'); gr2.addColorStop(1, '#c9b48d');
  gn.fillStyle = gr2; gn.fillRect(0, 0, w, hh);
  gn.fillStyle = '#000'; gn.fillRect(0, 0, 3, hh); gn.fillRect(0, 0.6 * K, w, 3);
  return [tex(c, 1.5, 1), tex(cn, 1.5, 1)];
}
// 흰 세로 살 난간 (살 간격 0.12m, 높이 1.1m 한 장, 위아래 띠)
function railTexture() {
  const [c, g] = canvas(16, 128);
  g.fillStyle = '#f4f4f1'; g.fillRect(6, 0, 4, 128); g.fillRect(0, 0, 16, 6); g.fillRect(0, 118, 16, 5);
  const t = tex(c, 0.12, 1.1); return t;
}

// ---------------------------------------------------------------- 짓기
export function buildSunken(P, terrain, opts) {
  const group = new THREE.Group(), surfaces = [], colliders = [], props = [];
  if (!P) return { group, surfaces, colliders, props, setNight: () => {} };
  const { W, U, Gs, Pf, treads, r } = P;
  const [tx, tz] = P.t, [nx, nz] = P.n;
  const lists = {};
  const L3 = (u, v, y) => { const [x, z] = W(u, v); return [x, y, z]; };
  // 네 점 면 (바깥에서 볼 때 반시계), uv 는 미터
  const quad = (key, p, uv) => {
    const B = lists[key] || (lists[key] = { p: [], n: [], uv: [] });
    const [A, Bq, C, D] = p.map((q) => L3(...q));
    const e1 = [Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    let N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(...N) || 1; N = N.map((q) => q / l);
    for (const i of [0, 1, 2, 0, 2, 3]) { B.p.push(...[A, Bq, C, D][i]); B.n.push(...N); B.uv.push(...uv[i]); }
  };
  // 상자: 윗면 네 모서리 높이(y00 u0v0, y10 u1v0, y11 u1v1, y01 u0v1)가 다를 수 있다. faces: 그릴 면 (t,n,s,w,e)
  const box = (key, u0, u1, v0, v1, yb, yt, faces = 'tnswe', topKey = key) => {
    const [y00, y10, y11, y01] = typeof yt === 'number' ? [yt, yt, yt, yt] : yt;
    const yr = (y) => y - Pf;
    if (faces.includes('t')) quad(topKey, [[u0, v0, y00], [u0, v1, y01], [u1, v1, y11], [u1, v0, y10]], [[u0, v0], [u0, v1], [u1, v1], [u1, v0]]);
    if (faces.includes('n')) quad(key, [[u0, v0, yb], [u0, v0, y00], [u1, v0, y10], [u1, v0, yb]], [[u0, yr(yb)], [u0, yr(y00)], [u1, yr(y10)], [u1, yr(yb)]]);
    if (faces.includes('s')) quad(key, [[u1, v1, yb], [u1, v1, y11], [u0, v1, y01], [u0, v1, yb]], [[-u1, yr(yb)], [-u1, yr(y11)], [-u0, yr(y01)], [-u0, yr(yb)]]);
    if (faces.includes('w')) quad(key, [[u0, v1, yb], [u0, v1, y01], [u0, v0, y00], [u0, v0, yb]], [[-v1, yr(yb)], [-v1, yr(y01)], [-v0, yr(y00)], [-v0, yr(yb)]]);
    if (faces.includes('e')) quad(key, [[u1, v0, yb], [u1, v0, y10], [u1, v1, y11], [u1, v1, yb]], [[v0, yr(yb)], [v0, yr(y10)], [v1, yr(y11)], [v1, yr(yb)]]);
  };
  // 세로 면 하나 (벽에 붙인 유리, 난간): a→b 가 바깥에서 볼 때 왼쪽→오른쪽
  const panel = (key, a, b, ya0, ya1, yb0, yb1, uScale = 1) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) * uScale;
    quad(key, [[a[0], a[1], ya0], [b[0], b[1], yb0], [b[0], b[1], yb1], [a[0], a[1], ya1]], [[0, 0], [len, 0], [len, 1], [0, 1]]);
  };
  const surf = (u0, u1, v0, v1, y, y1) => {
    const C = [W(u0, v0), W(u1, v0), W(u1, v1), W(u0, v1)];
    surfaces.push({ e: { x: P.a[0], z: P.a[1], tx, tz, nx, nz }, u0, u1, v0, v1, y, y1,
      minx: Math.min(...C.map((q) => q[0])), maxx: Math.max(...C.map((q) => q[0])), minz: Math.min(...C.map((q) => q[1])), maxz: Math.max(...C.map((q) => q[1])) });
  };
  const solid = (u0, u1, v0, v1, top) => {
    const pts = [W(u0, v0), W(u1, v0), W(u1, v1), W(u0, v1)];
    colliders.push({ pts, minx: Math.min(...pts.map((q) => q[0])), maxx: Math.max(...pts.map((q) => q[0])), minz: Math.min(...pts.map((q) => q[1])), maxz: Math.max(...pts.map((q) => q[1])), top });
  };
  const [p0, p1] = L.pit, V0 = L.pitV, S = L.south, wt = L.wall, cap = 0.06;
  const low = Pf - 0.3;

  // 광장 바닥: 남쪽 계단까지 평평하게, 서쪽 가에 노란 줄. 남쪽 끝 넓은 계단으로 앞마당(Gs)에 오른다
  const fe = P.floorEnd, ns = P.ns, Ps = P.Ps, sr = ns ? (Gs - Ps) / ns : 0, fy = (v) => pitFloor(P, v);
  // 남쪽 계단이 없으면 바닥 판을 남쪽 끝 너머 땅 위로 조금 덮어 (구멍 가장자리 틈으로 하늘이 비치지 않게) 앞면도 막는다
  const fe2 = ns ? fe : fe + 0.4, Ps2 = ns ? Ps : Ps + (Ps - Pf) * 0.4 / Math.max(1, fe - V0);
  box('pave', p0, p1, V0, fe2, low, [Pf, Pf, Ps2, Ps2], ns ? 't' : 'ts');
  surf(p0, p1, V0, fe, Pf, Ps);
  { const ya = fy(V0 + 1.5) + 0.008, yb = fy(fe - 0.3) + 0.008; box('yellow', p0 + 2.2, p0 + 2.32, V0 + 1.5, fe - 0.3, Pf, [ya, ya, yb, yb], 't'); }
  for (let i = 0; i < ns; i++) {
    const v0 = fe + i * L.stepT, v1 = i === ns - 1 ? S + 0.4 : v0 + L.stepT, y = Ps + (i + 1) * sr; // 맨 위 단은 앞마당 땅 위로 조금 덮는다
    box('stone', p0, p1, v0, v1, y - sr - 0.02, y, 'tn');
    surf(p0, p1, v0, v1, y);
  }
  // 북쪽 벽 (지하 1층 앞면: 초록 유리 + 위 벽돌 띠, 위에 난간)
  box('brick', p0 - wt, p1 + wt, -0.3, V0, low, U + cap, 'ts', 'stone');
  panel('glass', [p0 + 0.6, V0 + 0.02], [p1 - 0.6, V0 + 0.02], Pf, Pf + 2.6, Pf, Pf + 2.6, 1); // 사진: 유리 위 벽돌 띠가 벽 높이의 1/3 쯤
  // 서쪽 옹벽: 위는 기운 앞마당을 따라간다. 광장 쪽에 낮은 동의 초록 유리, 그 앞 화단
  const sl = P.slope, ys = (v) => Math.max(sl(v), terrain.heightAt(...W(p0 - wt - 0.5, v))) + cap; // 옆 땅보다 낮아지지 않게
  box('brick', p0 - wt, p0, V0, S, low, [ys(V0), ys(V0), ys(S), ys(S)], 'tews', 'stone');
  panel('glass', [p0 + 0.02, 11.0], [p0 + 0.02, 2.0], Pf, Pf + 2.7, Pf, Pf + 2.7);
  box('stone', p0, p0 + 1.1, 3.0, 10.5, low, Pf + 0.45, 'tse', 'hedge');
  solid(p0, p0 + 1.1, 3.0, 10.5, Pf + 0.45);
  // 동쪽 옹벽 + 계단 + 잔디 단: 단 높이와 사이 계단(세 단)
  const [s0, s1] = L.stair, [l0, l1] = L.lawn;
  const bands = []; // [v0, v1, y] 계단 쪽 디딤 높이
  // 단 사이 높이차를 15cm 남짓 계단 몇 단으로 (디딤 0.3m, 다음 단 안쪽으로 들어간다). 높이가 같은 단 사이(넷째 단 → 포장 띠 → 첫 공 단)는 계단 없이
  let lead = 0;
  treads.forEach((t, k) => {
    const yNext = k + 1 < treads.length ? treads[k + 1].y : Gs, dy = t.y - yNext, m = dy > 0.01 ? Math.max(1, Math.round(dy / 0.16)) : 0;
    bands.push([k === 0 ? V0 : t.v0 + lead, t.v1, t.y]);
    for (let j = 1; j < m; j++) bands.push([t.v1 + 0.3 * (j - 1), t.v1 + 0.3 * j, t.y - dy * j / m]);
    lead = m > 1 ? 0.3 * (m - 1) : 0;
    if (k + 1 === treads.length) bands.push([t.v1 + lead, t.v1 + lead, yNext]);
  });
  for (const [v0, v1, y] of bands) {
    if (v1 - v0 < 0.01) continue;
    box('stone', s0, s1, v0, v1, Gs - 0.8, y, 'ts');
    box('brick', p1, s0, v0, v1, low, y + cap, 'tws', 'stone');
    surf(s0, s1, v0, v1, y);
  }
  panel('glass', [p1 - 0.02, 1.8], [p1 - 0.02, 8.6], Pf, Pf + 2.6, Pf, Pf + 2.6);
  // 승강기 (광장 동쪽 벽, 휠체어 표지)
  box('dark', p1 - 0.45, p1, 10.2, 12.0, low, Pf + 2.5, 'tnsw');
  panel('door', [p1 - 0.46, 10.45], [p1 - 0.46, 11.75], Pf, Pf + 2.15, Pf, Pf + 2.15);
  panel('sign', [p1 - 0.02, 12.3], [p1 - 0.02, 12.9], Pf + 1.5, Pf + 2.1, Pf + 1.5, Pf + 2.1);
  solid(p1 - 0.45, p1, 10.2, 12.0, Pf + 2.5);
  // 잔디 단: 판(잔디), 앞 끝 돌 턱(앞면이 단 높이차), 동쪽 끝 돌 벽
  // 포장 띠는 돌 판, 잔디 사각형 북쪽 끝(테라스 쪽)과 띠 양쪽 가에도 흰 돌 턱 (항공사진의 흰 테)
  treads.forEach((t, k) => {
    const yNext = k + 1 < treads.length ? treads[k + 1].y : Gs;
    if (t.kind === 'band') box('stone', l0, l1, t.v0, t.v1, t.y - 0.3, t.y, 't');
    else {
      const north = k === 0 || treads[k - 1].kind !== t.kind; // 사각형 북쪽 끝, 띠 남쪽 첫 공 단
      const ue = t.kind === 'rect' ? L.east.rect[1] : l1;
      if (north) box('stone', l0, ue, t.v0, t.v0 + 0.3, t.y - 0.3, t.y + 0.02, 'tn');
      box('grass', l0, ue, t.v0 + (north ? 0.3 : 0), t.v1 - 0.35, t.y - 0.3, t.y - 0.02, 't');
      box('stone', l0, ue, t.v1 - 0.35, t.v1, yNext - 0.1, t.y + 0.02, 'ts');
      if (t.kind === 'rect') {
        for (const v of L.east.lines) box('stone', l0, ue, v - 0.12, v + 0.12, t.y - 0.1, t.y + 0.02, 't'); // 사각형 안 흰 돌 줄
        box('stone', ue - 0.3, ue, t.v0, t.v1, t.y - 0.3, t.y + 0.02, 't');                                // 사각형 동쪽 턱
        box('stone', ue, l1, t.v0, t.v1, t.y - 0.3, t.y, 't');                                             // 그 동쪽 포장 (서쪽 보도까지 이어지는 테라스)
      }
    }
    const [ex, ez] = W(l1 + 0.3, (t.v0 + t.v1) / 2), yb = Math.min(yNext, terrain.heightAt(ex, ez)) - 0.3;
    box('stone', l1, l1 + 0.3, t.v0, t.v1, yb, t.y + 0.05, 'tes');
    surf(l0, l1 + 0.3, t.v0, t.v1, t.y);
  });
  // 난간: 서쪽(기운 앞마당 가), 북쪽, 동쪽(계단 따라)
  const RH = 1.1, rail = (pts) => { // pts: [u, v, y] 바닥 줄, 양쪽에서 보이게 두 번
    for (let i = 1; i < pts.length; i++) {
      const [ua, va, ya] = pts[i - 1], [ub, vb, yb] = pts[i];
      panel('rail', [ua, va], [ub, vb], ya, ya + RH, yb, yb + RH);
      panel('rail', [ub, vb], [ua, va], yb, yb + RH, ya, ya + RH);
    }
  };
  const um = p0 - wt / 2, ue = p1 + wt / 2;
  rail([[um, S, ys(S)], [um, V0 - 0.15, ys(V0)], [ue, V0 - 0.15, U + cap]]);
  const east = [[ue, V0 - 0.15, U + cap]];
  for (const [v0, v1, y] of bands) { if (v1 - v0 < 0.01) continue; if (v1 - v0 > 0.5) east.push([ue, v0 + 0.05, y + cap], [ue, v1 - 0.05, y + cap]); else east.push([ue, (v0 + v1) / 2, y + cap]); }
  east.push([ue, S + 0.6, Gs + cap]);
  rail(east);
  solid(p0 - wt, p0, V0, S, U + RH);
  solid(p1, s0, V0, S + 0.6, U + RH);
  solid(p0 - wt, p1 + wt, V0 - 0.3, V0, U + RH);

  // 서쪽 정원 잔디 사각형: 둘레 흰 돌 턱과 남쪽 단을 나누는 턱 (땅 + 0.15m, 땅을 따라 기운다)
  {
    const G = L.west, [r0, r1, rv0, rv1] = G.rect, cw = 0.35, gy = (u, v) => terrain.heightAt(...W(u, v));
    const curb = (u0, u1, v0, v1) => {
      const y = [gy(u0, v0), gy(u1, v0), gy(u1, v1), gy(u0, v1)];
      box('stone', u0, u1, v0, v1, Math.min(...y) - 0.25, y.map((q) => q + 0.15));
    };
    curb(r0, r1, rv0, rv0 + cw); curb(r0, r1, rv1 - cw, rv1); curb(r0, r0 + cw, rv0 + cw, rv1 - cw); curb(r1 - cw, r1, rv0 + cw, rv1 - cw);
    for (const v of G.lines) curb(r0 + cw, r1 - cw, v - 0.12, v + 0.12);
  }
  // 흰 공 (잔디 단 위, 사진처럼 크다)
  const ballR = 0.42, ballG = new THREE.SphereGeometry(ballR, 18, 12);
  const ballM = new THREE.MeshStandardMaterial({ color: '#f4f3ee', roughness: 0.4, emissive: '#fff4d6', emissiveIntensity: 0.1 });
  const rnd = rng(31), balls = [];
  for (const t of treads.filter((q) => q.kind === 'ball')) for (let u = l0 + 1.2 + rnd() * 4; u < l1 - 1; u += 8 + rnd() * 6) { // 항공사진: 단 열둘에 스물 남짓 (단이 2.6m 로 촘촘해져 간격을 넓힘)
    const v = t.v0 + 0.8 + rnd() * (t.v1 - t.v0 - 2.0), [x, z] = W(u, v);
    balls.push([x, t.y + ballR * 0.85, z]); props.push({ x, z, r: ballR, h: t.y - terrain.heightAt(x, z) + ballR * 1.7 });
  }
  const im = new THREE.InstancedMesh(ballG, ballM, balls.length), m4 = new THREE.Matrix4();
  balls.forEach(([x, y, z], i) => im.setMatrixAt(i, m4.makeTranslation(x, y, z)));
  im.castShadow = opts.shadows; im.computeBoundingSphere(); group.add(im);

  // 재질
  const [glassT, glassN] = glassTextures();
  const M = {
    brick: new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9 }),
    stone: new THREE.MeshStandardMaterial({ color: '#cdc9c0', roughness: 0.85 }),
    yellow: new THREE.MeshStandardMaterial({ color: '#d8b13a', roughness: 0.7 }),
    pave: new THREE.MeshStandardMaterial({ map: paveTexture(), roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ map: glassT, emissiveMap: glassN, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.2, metalness: 0.1 }),
    grass: lawnGrassMaterial(opts),
    hedge: new THREE.MeshStandardMaterial({ color: '#4f7a3a', roughness: 0.95 }),
    dark: new THREE.MeshStandardMaterial({ color: '#4a4f53', roughness: 0.6 }),
    door: new THREE.MeshStandardMaterial({ color: '#8d9599', roughness: 0.35, metalness: 0.4 }),
    sign: new THREE.MeshStandardMaterial({ color: '#1f3f8f', roughness: 0.5, emissive: '#1f3f8f', emissiveIntensity: 0.2 }),
    rail: new THREE.MeshStandardMaterial({ map: railTexture(), alphaTest: 0.5, transparent: false, roughness: 0.5 }),
  };
  M.rail.map.repeat.set(1 / 0.12, 1);
  for (const [k, B] of Object.entries(lists)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    const m = new THREE.Mesh(g, M[k]);
    m.receiveShadow = opts.shadows; m.castShadow = opts.shadows && k !== 'grass' && k !== 'pave'; m.name = k;
    group.add(m);
  }
  const setNight = (win) => { M.glass.emissiveIntensity = win * 0.4; ballM.emissiveIntensity = 0.1 + win * 1.5; M.sign.emissiveIntensity = 0.2 + win * 0.6; };
  return { group, surfaces, colliders, props, setNight };
}
