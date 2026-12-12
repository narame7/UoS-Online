// 달리는 차 (사용자 2026-12: "차도에는 차가 다니도록"). 주차된 차(cars.js)와 같은 차종들(동네 큰길에는 트럭, 택시가 더 많다)이
// 차도 그물(캠퍼스 서비스 도로, 큰길, 동네 길)을 따라 오른쪽 차로로 달린다.
//   - 차도 선을 갈림길(두 길 이상이 만나는 점, 길 끝)에서 토막으로 나누고, 토막 끝에서 갈 수 있는 다음 토막을 고른다.
//     되돌아가기는 막다른 길에서만. 일방통행(oneway)은 그 방향으로만.
//   - 앞차, 사람(플레이어, 걷는 사람)이 차로 앞에 있으면 늦추고 멈춘다. 꺾이는 곳에서는 천천히.
//   - 캠퍼스 안 20~30km/h, 큰길 40~50km/h. 높이는 world.groundAt (다리 판 포함) + 도로 두께.
//   - 지하 차도(data.tunnels, 대운동장 밑 주차장 통로)도 달린다. 그 위에서는 지하 주차장 경사로 안(world.visibleAt)에서만 보인다:
//     경사로를 내려가 어두운 입구로 들어가면 사라지고, 다른 경사로로 올라온다.
// 그리기는 차종마다 몸통, 유리, 칠한 부분 InstancedMesh 한 벌.
import * as THREE from 'three';
import { KINDS, carMeshes, pickKind, pickPaint, setCarLamps } from './cars.js';
import { pointInPoly } from './world.js';
import { laneOffset, pickLane, lanesPerDir } from './lanes.js';
import { cityBusMesh, CITY_BUS } from './buses.js';

const CAR_T = { service: 1, living_street: 1, unclassified: 1, residential: 1, tertiary: 1, secondary_link: 1, secondary: 1 };
const W_DEF = { secondary: 15, secondary_link: 8, tertiary: 10, residential: 6.5, unclassified: 6, service: 4.6, living_street: 5 };
const LIFT = 0.075;

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// 차도 토막 그물
function network(data) {
  // 동네 골목 (수치지형도 도로폭으로 4m 아래, build_campus.py ngii_alleys): 마주 오는 차가 비켜 갈 수 없어 달리는 차는 다니지 않는다
  const roads = [...data.roads.filter((r) => !r.area && !r.noCars && CAR_T[r.t] && r.pts.length > 1 && (r.sv !== 'parking_aisle' || r.ramp) && !(r.w && r.w < 4 && !pointInPoly(r.pts[0][0], r.pts[0][1], data.campus))),
    ...(data.tunnels || []).filter((r) => CAR_T[r.t] && r.pts.length > 1).map((r) => ({ ...r, under: true }))];
  const key = (p) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
  const kp = (r, i) => (r.keys && r.keys[i]) || r.pts[i]; // 옮긴 짝 차도(lanes.js placePairs)는 옛 자리로 잇는다
  const use = new Map();
  for (const r of roads) r.pts.forEach((p, i) => { const k = key(kp(r, i)); use.set(k, (use.get(k) || 0) + (i === 0 || i === r.pts.length - 1 ? 2 : 1)); });
  const nodes = new Map(), segs = [];
  const node = (p) => { const k = key(p); if (!nodes.has(k)) nodes.set(k, { x: p[0], z: p[1], out: [] }); return nodes.get(k); };
  for (const r of roads) {
    const w = r.w || W_DEF[r.t] || 5, campus = pointInPoly(r.pts[Math.floor(r.pts.length / 2)][0], r.pts[Math.floor(r.pts.length / 2)][1], data.campus);
    const big = r.t === 'secondary' || r.t === 'secondary_link' || r.t === 'tertiary';
    let start = 0;
    for (let i = 1; i < r.pts.length; i++) {
      if (i < r.pts.length - 1 && (use.get(key(kp(r, i))) || 0) < 2) continue;
      const pts = r.pts.slice(start, i + 1);
      const cum = [0];
      for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      const L = cum[cum.length - 1];
      if (L > 0.5) {
        const A = node(kp(r, start)), B = node(kp(r, i));
        const lanes = r.lanes || (big ? (w >= 12 ? 4 : 2) : r.oneway ? 1 : 2);
        const s = { road: r, pts, cum, L, A, B, w, lanes, oneway: !!r.oneway, campus, big, under: !!r.under, vmax: big ? 11 + (w >= 12 ? 2.5 : 0) : campus ? 6.5 : 8 };
        segs.push(s);
        A.deg = (A.deg || 0) + 1; B.deg = (B.deg || 0) + 1; A.half = Math.max(A.half || 0, w / 2); B.half = Math.max(B.half || 0, w / 2);
        A.out.push({ s, dir: 1 });
        if (!s.oneway) B.out.push({ s, dir: -1 });
      }
      start = i;
    }
  }
  return { segs, nodes: [...nodes.values()] };
}

// 토막 위 d 거리 (dir 방향) 의 점, 진행 방향
function at(s, dir, d) {
  const D = dir > 0 ? d : s.L - d, { pts, cum } = s;
  let k = 1;
  while (k < pts.length - 1 && cum[k] < D) k++;
  const a = pts[k - 1], b = pts[k], l = cum[k] - cum[k - 1] || 1e-6, t = Math.min(1, Math.max(0, (D - cum[k - 1]) / l));
  let dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
  if (dir < 0) { dx = -dx; dz = -dz; }
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx, dz };
}

export function buildTraffic(data, world, opts = {}) {
  const group = new THREE.Group();
  const N = network(data);
  // 신호등 정지선 (signals.js): 그 길의 토막 위 거리 D 에 둔다 (dir: 선 방향으로 가는 차 +1, 반대 -1)
  for (const S of world.signals || []) for (const st of S.stops) for (const s of N.segs) {
    if (s.road !== S.road) continue;
    let best = null;
    for (let k = 1; k < s.pts.length; k++) {
      const [ax, az] = s.pts[k - 1], [bx, bz] = s.pts[k], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
      const t = Math.max(0, Math.min(1, ((st.sx - ax) * ex + (st.sz - az) * ez) / LL)), d = Math.hypot(st.sx - ax - ex * t, st.sz - az - ez * t);
      if (!best || d < best.d) best = { d, D: s.cum[k - 1] + t * Math.sqrt(LL) };
    }
    if (best && best.d < 1.5 && best.D > 0.5 && best.D < s.L - 0.5) (s.stops ||= []).push({ D: best.D, dir: st.dir, exit: !!st.exit, S });
  }
  const r = rng(77);
  const campusSegs = N.segs.filter((s) => s.campus && s.L > 8 && !s.under), townSegs = N.segs.filter((s) => !s.campus && s.L > 8 && !s.under);
  const nCampus = Math.min(opts.low ? 10 : 22, campusSegs.length), nTown = Math.min(opts.low ? 18 : 45, townSegs.length);
  // 큰길에 더 많이: 길이에 비례해 고른다
  const pick = (list) => { let tot = 0; for (const s of list) tot += s.L * (s.big ? 3 : 1); let x = r() * tot; for (const s of list) { x -= s.L * (s.big ? 3 : 1); if (x <= 0) return s; } return list[list.length - 1]; };
  const cars = [];
  for (let i = 0; i < nCampus + nTown; i++) {
    const s = pick(i < nCampus ? campusSegs : townSegs);
    const dir = s.oneway ? 1 : r() < 0.5 ? 1 : -1;
    const kind = pickKind(r(), i < nCampus ? 'park' : 'town');
    cars.push({ s, dir, d: r() * s.L, v: 0, vmax: s.vmax * (0.85 + r() * 0.25), lane: s.road.lw ? pickLane(s.road, r(), null) : 0, kind, color: pickPaint(r(), kind), wait: 0, x: 0, y: 0, z: 0, yaw: 0, fx: 1, fz: 0, campus: i < nCampus });
  }
  // 시내버스: 가운데 버스전용차로(lanes.js r.bus)가 있는 토막에서 출발해, 갈림길에서는 버스 차로가 이어지는 길을 고른다
  const busSegs = N.segs.filter((s) => s.road.bus && s.L > 8);
  for (let i = 0; i < Math.min(opts.low ? 3 : 7, busSegs.length ? 99 : 0); i++) {
    const s = busSegs[Math.floor(r() * busSegs.length)], dir = s.oneway ? 1 : r() < 0.5 ? 1 : -1;
    cars.push({ s, dir, d: r() * s.L, v: 0, vmax: s.vmax * 0.85, lane: 0, kind: 'bus', bus: true, hl: CITY_BUS.L / 2, wait: 0, x: 0, y: 0, z: 0, yaw: 0, fx: 1, fz: 0, campus: false });
  }
  // 그리기
  const sets = {};
  const col = new THREE.Color();
  for (const kind of KINDS) {
    const list = cars.filter((c) => c.kind === kind);
    if (!list.length) continue;
    const meshes = carMeshes(kind, list.length, true);
    list.forEach((c, i) => { c.slot = i; meshes[0].setColorAt(i, col.set(c.color)); });
    for (const m of meshes) { m.castShadow = !!opts.shadows && !m.userData.lamps; m.receiveShadow = false; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); }
    sets[kind] = meshes;
  }
  { const list = cars.filter((c) => c.bus); if (list.length) { const m = cityBusMesh(list.length, opts); list.forEach((c, i) => { c.slot = i; }); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); sets.bus = [m]; } }

  // 차로 옆 거리: 오른쪽 차로 가운데 (왕복이면 차로 수의 오른쪽 절반, 일방이면 가운데)
  // 큰길은 차선 그림과 같은 차로 가운데 (lanes.js)
  const laneOff = (s, c) => s.road.lw ? laneOffset(s.road, c.lane) : (s.oneway ? (s.lanes > 1 ? (c.lane - (s.lanes - 1) / 2) * (s.w / s.lanes) : 0) : (s.w / 2) * (0.5 + (s.lanes >= 4 ? (c.lane % 2) * 0.5 - 0.25 : 0)));
  // 토막 끝에서 갈 다음 토막 (미리 골라 두어 그 토막의 신호도 내다본다). null: 갈 데가 없다 (지도 끝)
  const choose = (c) => chooseFrom(c.s, c.dir, c.bus);
  const chooseFrom = (cs, cdir, bus) => {
    const end = cdir > 0 ? cs.B : cs.A;
    const here = at(cs, cdir, cs.L);
    let opts2 = end.out.filter((o) => o.s !== cs);
    if (!opts2.length) opts2 = end.out.filter((o) => o.s === cs && o.dir === -cdir); // 막다른 길: 돌아 나온다
    if (!opts2.length) return null;
    if (bus) { const bigs = opts2.filter((o) => o.s.big || o.s.road.lw); if (bigs.length) opts2 = bigs; } // 버스는 큰길로만 (골목, 주차장 길 말고)
    // 크게 꺾는 길보다 곧은 길을 조금 더 자주
    const w = opts2.map((o) => { const p = at(o.s, o.dir, Math.min(2, o.s.L)); const dot = p.dx * here.dx + p.dz * here.dz; return (0.4 + Math.max(0, dot) * 1.2) * (bus && o.s.road.bus ? 30 : 1); });
    let tot = w.reduce((a, b) => a + b, 0), x = r() * tot, k = 0;
    for (; k < w.length - 1; k++) { x -= w[k]; if (x <= 0) break; }
    return opts2[k];
  };
  // 다음 토막 차로 (갈림점 곡선을 그리려고 갈림점 앞에서 미리 정해 둔다)
  const laneFor = (c, o) => c.bus ? (o.s.road.bus ? 0 : o.s.road.lw ? lanesPerDir(o.s.road) - 1 : 0) // 버스: 버스 차로, 없으면 가장 바깥 차로
    : o.s.road.lw ? pickLane(o.s.road, r(), c.lane, r() < 0.2) // 버스 차로(망우로, 왕산로 가장 안쪽)는 비운다
    : o.s.lanes >= 4 ? Math.floor(r() * 2) : 0;
  const next = (c) => {
    const here = at(c.s, c.dir, c.s.L);
    const o = c.nxt !== undefined ? c.nxt : choose(c);
    c.nxt = o && c.nxt2 !== undefined ? c.nxt2 : undefined; c.nxt2 = undefined;
    if (c.go && !(o && (o.s.stops || []).includes(c.go)) && !(c.nxt && (c.nxt.s.stops || []).includes(c.go))) c.go = null; // 노랑에 지나가기로 한 선이 짧은 토막 너머여도 잊지 않는다
    if (!o) { // 일방통행이 지도 끝에서 끊긴 곳: 같은 무리의 다른 길에서 다시 나온다
      const s = c.bus ? busSegs[Math.floor(r() * busSegs.length)] : pick(c.campus ? campusSegs : townSegs);
      c.s = s; c.dir = s.oneway ? 1 : r() < 0.5 ? 1 : -1; c.d = 0; c.v = 0; c.vmax = s.vmax * (0.85 + r() * 0.25);
      c.lane = c.bus ? 0 : s.road.lw ? pickLane(s.road, r(), null) : 0; c.go = null; c.curve = null; c.nxtFor = null; releaseAll(c);
      return true;
    }
    const turn = at(o.s, o.dir, Math.min(2, o.s.L)), dot = turn.dx * here.dx + turn.dz * here.dz;
    c.s = o.s; c.dir = o.dir; c.d = 0; c.vmax = o.s.vmax * (0.85 + r() * 0.25);
    // 차로: 큰길은 앞 토막 차로를 이어 가고 가끔 바꾼다 (차로 수가 줄면 바깥쪽부터 합친다)
    c.lane = c.nxtFor === o && c.nxtLane !== undefined ? c.nxtLane : laneFor(c, o); c.nxtFor = null; c.nxtLane = undefined;
    if (dot < 0.6) c.v = Math.min(c.v, 3.5); // 꺾는 곳에서는 천천히
    if (dot < -0.5) c.wait = 1.5;
    return true;
  };

  // 갈림점 차례 (사용자 2026-12-05 교통 체계): 세 갈래 넘는 갈림점마다 지금 지나는 차 목록. 엇갈리는 움직임(다른 길에서 들어와
  // 꺾거나 가로지르는 차)은 먼저 든 차가 빠져나갈 때까지 갈림점 앞에서 기다린다. 같은 토막에서 함께 드는 차, 같은 길을 곧게
  // 지나는 차(마주 오는 쪽 포함)는 함께 지난다. 꺾는 차는 3초 안에 닿을 곧은 차를 먼저 보낸다 (좌회전은 마주 오는 직진 뒤에)
  const sameRoad = (a, b) => a === b || (!!a.name && a.name === b.name);
  const move = (s, dir, nx) => {
    const e = at(s, dir, s.L), g = at(nx.s, nx.dir, Math.min(2, nx.s.L)), straight = sameRoad(s.road, nx.s.road) || e.dx * g.dx + e.dz * g.dz > 0.85;
    return { inS: s, inDir: dir, outS: nx.s, lane: 0, straight, side: straight ? 0 : Math.sign(e.dx * g.dz - e.dz * g.dx) }; // side +1 오른쪽, -1 왼쪽
  };
  // 같은 토막에서 드는 차: 같은 곳으로 가거나 차로가 다르면 함께 (같은 차로에서 앞차가 꺾으면 뒤차는 앞차가 빠질 때까지)
  // (차로 번호는 안쪽이 0: 오른쪽으로 꺾는 차가 더 바깥 차로에 있을 때만 함께)
  const compat = (a, b) => (a.inS === b.inS && a.inDir === b.inDir && (a.outS === b.outS || (!!a.inS.road.lw && (a.side - b.side) * (a.lane - b.lane) > 0))) || (a.straight && b.straight && (sameRoad(a.inS.road, b.inS.road) || a.inS === b.outS || a.outS === b.inS));
  // 기다리는 자리: 갈림점에 닿는 다른 길(곧게 이어지는 길 빼고)의 가장자리에서 1m 떨어지게. 비스듬히 만나는 길일수록 멀리 (12m 까지)
  const standoff = (s, dir, nd) => {
    const k = dir > 0 ? 'so1' : 'so0'; if (s[k] !== undefined) return s[k];
    const e = at(s, dir, s.L); let so = 0.8;
    for (const o of nd.out) { if (o.s === s) continue; const g = at(o.s, o.dir, Math.min(2, o.s.L)), sn = Math.abs(e.dx * g.dz - e.dz * g.dx); if (sn < 0.26) continue; so = Math.max(so, Math.min(12, (o.s.w / 2 + 1) / sn)); }
    return (s[k] = so);
  };
  const releaseAll = (c) => { if (c.claims) for (const k of c.claims) k.nd.users.delete(c); c.claims = []; };
  const claimed = (c, nd) => c.claims && c.claims.some((k) => k.nd === nd);
  const o3 = new THREE.Object3D();
  let peds = () => [];
  const update = (dt, who) => {
    dt = Math.min(dt, 0.1);
    const P = peds();
    // 걷는 사람은 10m 칸에 나눠 두고 차마다 둘레 칸만 본다 (예전엔 차마다 사람 수백 명을 다 훑어 이 함수 시간의 2/3 를 썼다).
    // 칸은 ±10.5m 로 넉넉히 보고 고르는 판정(10m 안)은 그대로라 보는 사람이 같다. gap 은 가장 작은 값이라 보는 차례와 상관없다
    const PG = new Map(), cell = (v) => Math.floor(v / 10);
    for (const p of P) if (p.on && Math.abs(p.x) < 2e6 && Math.abs(p.z) < 2e6) { const k = cell(p.x) * 1e6 + cell(p.z), b = PG.get(k); if (b) b.push(p); else PG.set(k, [p]); }
    // 차도 같은 10m 칸에 나눠 두고, 앞차는 둘레 칸에서만 찾는다 (예전엔 차마다 차 70여 대를 다 훑어 이 함수 시간의 절반을 썼다).
    // 차가 움직이면 바로 칸을 옮겨 칸은 늘 지금 자리다. 앞차로 칠 수 있는 차는 앞으로 9.2m + 두 차 반길이, 옆으로 1.6m 안이라
    // 앞 방향 길이가 1 에 가까우면 둘레 R 안에 다 든다 (아니면 예전처럼 다 훑는다). gap 은 가장 작은 값이라 보는 차례와 상관없다
    const CG = new Map(), odd = [], ckey = (o) => (Math.abs(o.x) < 1e6 && Math.abs(o.z) < 1e6 ? cell(o.x) * 1e6 + cell(o.z) : null);
    const put = (o) => { const k = o.cellK = ckey(o); if (k === null) odd.push(o); else { const b = CG.get(k); if (b) b.push(o); else CG.set(k, [o]); } };
    let hlMax = 2.4;
    for (const o of cars) { put(o); if ((o.hl || 2.4) > hlMax) hlMax = o.hl; }
    for (const c of cars) {
      if (c.wait > 0) { c.wait -= dt; c.v = 0; }
      else {
        // 앞을 본다: 같은 쪽으로 가는 차, 사람
        const ahead = at(c.s, c.dir, Math.min(c.s.L, c.d)), fx = ahead.dx, fz = ahead.dz;
        let gap = 99;
        const front = (o) => {
          if (o === c || o.hidden !== c.hidden) return;
          const dx = o.x - c.x, dz = o.z - c.z, f = dx * fx + dz * fz;
          if (f <= 0 || f > 9.2 + (c.hl || 2.4) + (o.hl || 2.4)) return;
          const side = Math.abs(dx * fz - dz * fx);
          if (side < 1.6 && o.fx * fx + o.fz * fz > -0.2) gap = Math.min(gap, f - (c.hl || 2.4) - (o.hl || 2.4)); // 마주 오는 차는 빼고 (버스는 길다)
        };
        const F2 = fx * fx + fz * fz;
        if (c.cellK === null || !(F2 > 0.98 && F2 < 1.02)) for (const o of cars) front(o);
        else {
          const R = (9.2 + (c.hl || 2.4) + hlMax + 1.6) / 0.98 + 0.5;
          for (let i = cell(c.x - R), i1 = cell(c.x + R); i <= i1; i++) for (let j = cell(c.z - R), j1 = cell(c.z + R); j <= j1; j++) {
            const b = CG.get(i * 1e6 + j);
            if (b) for (const o of b) front(o);
          }
          for (const o of odd) front(o);
        }
        const look = (px, pz) => { const dx = px - c.x, dz = pz - c.z, f = dx * fx + dz * fz; const hl = c.hl || 2.4; if (f > 0 && f < 6.6 + hl && Math.abs(dx * fz - dz * fx) < 1.7) gap = Math.min(gap, f - hl - 0.8); };
        if (who && !c.hidden) look(who.x, who.z);
        if (c.hidden) { /* 지하 통로 안 */ } else if (Math.abs(c.x) < 1e6 && Math.abs(c.z) < 1e6) {
          for (let i = cell(c.x - 10.5), i1 = cell(c.x + 10.5); i <= i1; i++) for (let j = cell(c.z - 10.5), j1 = cell(c.z + 10.5); j <= j1; j++) {
            const b = PG.get(i * 1e6 + j);
            if (b) for (const p of b) if (Math.abs(p.x - c.x) < 10 && Math.abs(p.z - c.z) < 10) look(p.x, p.z);
          }
        } else for (const p of P) if (p.on && Math.abs(p.x - c.x) < 10 && Math.abs(p.z - c.z) < 10) look(p.x, p.z);
        let want = Math.min(c.vmax, Math.max(0, gap) * 0.9);
        // 신호: 빨강이면 정지선 앞에 선다. 노랑은 멈출 수 있을 만큼 떨어져 있을 때만.
        // 토막 끝이 45m 안이면 다음 토막을 미리 골라 그 토막의 정지선도 본다 (토막 들머리 바로 뒤 정지선에 못 서고 지나가지 않게)
        if (c.nxt === undefined && c.s.L - c.d < 45) c.nxt = choose(c);
        // 다음 토막이 짧으면(교차로 안 이음 토막) 그다음 토막도 미리 골라 그 정지선까지 본다
        if (c.nxt && c.nxt2 === undefined && c.s.L - c.d + c.nxt.s.L < 45) c.nxt2 = chooseFrom(c.nxt.s, c.nxt.dir, c.bus);
        const stopAt = (seg, dir, base) => {
          for (const st of seg.stops || []) {
            if (st.dir !== dir || st.exit || !st.S.sig || st.S.sig.car === 0) continue;
            const ahead = base + (dir > 0 ? st.D : seg.L - st.D) - (c.hl || 2.4) - 0.2; // 차 앞머리가 선 앞에
            if (c.go === st) { if (ahead < -1.5) c.go = null; continue; } // 노랑에 지나가기로 한 차는 빨강으로 바뀌어도 그대로 지나간다
            if (ahead < -1.5 || ahead > 45) continue;
            if (st.S.sig.car === 1 && ahead < c.v * c.v / 8 + 0.5 && !c.held) { c.go = st; continue; } // 노랑: 편히(4m/s²) 못 설 만큼 가까우면 지나간다
            want = ahead < 0.3 ? 0 : Math.min(want, Math.sqrt(2 * 4 * ahead));
            if (want === 0) c.held = true;
          }
        };
        c.held = c.v < 0.5 && c.held; // 선 앞에 서 있던 차는 노랑으로 바뀌어도 그대로
        stopAt(c.s, c.dir, -c.d);
        if (c.nxt) stopAt(c.nxt.s, c.nxt.dir, c.s.L - c.d);
        if (c.nxt && c.nxt2) stopAt(c.nxt2.s, c.nxt2.dir, c.s.L - c.d + c.nxt.s.L);
        // 갈림점 차례: 지나간 갈림점은 차 뒤끝이 1.5m 벗어나면 놓고, 다가가는 갈림점은 설 수 있는 거리 안에서 맡는다
        {
          const hl = c.hl || 2.4, rem = c.s.L - c.d, nd = c.dir > 0 ? c.s.B : c.s.A;
          c.claims ||= [];
          for (let k = c.claims.length - 1; k >= 0; k--) { const K = c.claims[k];
            const gone = K.seg !== c.s && (c.d > hl + 1.5 || K.seg2 !== c.s), back = K.seg === c.s && rem > 0.5 && want < 0.3;
            if (gone || back || c.hidden) { K.nd.users.delete(c); c.claims.splice(k, 1); } }
          if (!c.hidden && (nd.deg || 0) >= 3 && c.nxt && !claimed(c, nd) && rem < Math.max(6, c.v * c.v / 8 + hl + standoff(c.s, c.dir, nd) + 3) && want > 0.3) {
            const mv = move(c.s, c.dir, c.nxt); mv.lane = c.lane; nd.users ||= new Set();
            let ok = true;
            for (const o of nd.users) if (!compat(mv, o.mvAt.get(nd))) { ok = false; break; }
            if (ok && !mv.straight) for (const o of cars) {
              if (o === c || !o.nxt || o.v < 2 || claimed(o, nd) || (o.dir > 0 ? o.s.B : o.s.A) !== nd || (o.s.L - o.d) / o.v > 3) continue;
              const om = move(o.s, o.dir, o.nxt); om.lane = o.lane; if (om.straight && !compat(mv, om)) { ok = false; break; }
            }
            c.waitAt = ok ? null : { nd, mv };
            if (ok) { nd.users.add(c); (c.mvAt ||= new Map()).set(nd, mv); c.claims.push({ nd, seg: c.s, seg2: c.nxt.s }); }
            else { const room = rem - hl - Math.min(standoff(c.s, c.dir, nd), Math.max(0.8, c.s.L / 2 - hl)); want = room < 0.3 ? 0 : Math.min(want, Math.sqrt(8 * room)); }
          }
        }
        c.v += Math.max(-6 * dt, Math.min(2.2 * dt, want - c.v));
        c.d += c.v * dt;
        for (let g = 0; c.d >= c.s.L && g < 3; g++) { const over = c.d - c.s.L; if (!next(c)) { c.d = c.s.L; c.v = 0; break; } c.d = over; }
      }
      const dd = Math.min(c.d, c.s.L), p = at(c.s, c.dir, dd), off = laneOff(c.s, c), rem = c.s.L - dd;
      let x = p.x - p.dz * off, z = p.z + p.dx * off, hx = p.dx, hz = p.dz; // 오른쪽 (진행 방향 기준)
      // 갈림점 곡선: 갈림점 앞뒤 (3m + 옆 거리) 를 두 차로 선이 만나는 점을 지나는 곡선으로 잇는다. 꺾을 때나 차로가 바뀔 때
      // 옆으로 순간 이동하지 않고 돌아 나간다 (되돌아 나오는 막다른 길은 빼고)
      if (!c.curve && c.nxt && !c.hidden && rem <= Math.min(3 + Math.abs(off), c.s.L / 2)) {
        if (c.nxtFor !== c.nxt) { c.nxtLane = laneFor(c, c.nxt); c.nxtFor = c.nxt; }
        const ns = c.nxt.s, e = at(c.s, c.dir, c.s.L), g0 = at(ns, c.nxt.dir, 0), off2 = laneOff(ns, { lane: c.nxtLane });
        if (e.dx * g0.dx + e.dz * g0.dz > -0.5) {
          const r2 = Math.min(3 + Math.abs(off2), ns.L / 2), g2 = at(ns, c.nxt.dir, r2);
          const ax = e.x - e.dz * off, az = e.z + e.dx * off, bx = g0.x - g0.dz * off2, bz = g0.z + g0.dx * off2, cr = e.dx * g0.dz - e.dz * g0.dx;
          let P1 = null;
          if (Math.abs(cr) > 0.1) { const t = ((bx - ax) * g0.dz - (bz - az) * g0.dx) / cr; if (Math.abs(t) < 8) P1 = [ax + e.dx * t, az + e.dz * t]; }
          c.curve = { s1: c.s, s2: ns, r1: rem, r2, P0: [x, z], P1: P1 || [(ax + bx) / 2, (az + bz) / 2], P2: [g2.x - g2.dz * off2, g2.z + g2.dx * off2] };
        }
      }
      if (c.curve) {
        const C = c.curve, t = c.s === C.s1 && rem <= C.r1 ? (C.r1 - rem) / (C.r1 + C.r2) : c.s === C.s2 && c.s !== C.s1 && dd <= C.r2 ? (C.r1 + dd) / (C.r1 + C.r2) : -1;
        if (t < 0 || C.r1 + C.r2 < 0.1) c.curve = null;
        else {
          const u = 1 - t, [P0, P1, P2] = [C.P0, C.P1, C.P2];
          x = u * u * P0[0] + 2 * u * t * P1[0] + t * t * P2[0]; z = u * u * P0[1] + 2 * u * t * P1[1] + t * t * P2[1];
          const tx = u * (P1[0] - P0[0]) + t * (P2[0] - P1[0]), tz = u * (P1[1] - P0[1]) + t * (P2[1] - P1[1]), tl = Math.hypot(tx, tz);
          if (tl > 1e-3) { hx = tx / tl; hz = tz / tl; }
        }
      }
      const yf = world.groundAt(x + hx * 1.6, z + hz * 1.6), yb = world.groundAt(x - hx * 1.6, z - hz * 1.6);
      const goalYaw = Math.atan2(-hz, hx);
      let dy = goalYaw - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      c.yaw = c.x === 0 && c.z === 0 ? goalYaw : c.yaw + dy * Math.min(1, dt * 8);
      c.x = x; c.z = z; c.y = (yf + yb) / 2 + LIFT; c.fx = hx; c.fz = hz;
      { const k = ckey(c); if (k !== c.cellK) { const b = c.cellK === null ? odd : CG.get(c.cellK); b.splice(b.indexOf(c), 1); put(c); } } // 칸 옮기기
      c.hidden = c.s.under && !(world.visibleAt && world.visibleAt(x, z)); // 지하 통로 안
      o3.position.set(c.x, c.y, c.z); o3.rotation.set(0, c.yaw, Math.atan2(yf - yb, 3.2), 'YZX'); o3.scale.setScalar(c.hidden ? 0 : 1); o3.updateMatrix();
      for (const m of sets[c.kind]) m.setMatrixAt(c.slot, o3.matrix);
    }
    for (const k in sets) for (const m of sets[k]) m.instanceMatrix.needsUpdate = true;
  };
  update(0.016, null);
  const setNight = (win) => setCarLamps(Object.values(sets).flat(), win); // 밤에 전조등, 후미등
  return { group, cars, update, setNight, setPeds: (f) => { peds = f; }, count: cars.length, segs: N.segs.length, net: N };
}
