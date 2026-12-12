// 테니스장과 농구장 (OSM leisure=pitch 의 sport=tennis, basketball).
// 테니스: 붉은 바깥 바닥에 초록 코트(항공사진의 하드코트 색), 흰 선, 네트, 철망 울타리(출입문 하나).
// 농구: 초록 바닥에 붉은 제한구역, 흰 선, 양 끝 골대.
// 족구: 대운동장 서쪽 인조잔디 코트 (stadium.js 가 자리를 정한다), 흰 선만.
// 비탈의 테니스장은 평평한 단(붙은 코트는 한 단) 위에 놓고, 낮은 쪽은 옹벽, 출입문 앞은 계단.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { meshHeight, Builder } from './paths.js';
import { brickTexture } from './levels.js';
import { splitTwoSided } from './twosided.js';

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function distToPoly(x, z, pts) {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
    d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return d;
}

// 가장 작은 둘레 직사각형: 가운데, 긴 축 u, 짧은 축 v, 반 길이
function orientedRect(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, bz - az);
    if (L < 1) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of pts) {
      const u = x * ux + z * uz, v = -x * uz + z * ux;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, ux, uz, u0, u1, v0, v1 };
  }
  let { ux, uz } = best;
  const cu = (best.u0 + best.u1) / 2, cv = (best.v0 + best.v1) / 2;
  const cx = cu * ux - cv * uz, cz = cu * uz + cv * ux;
  let hu = (best.u1 - best.u0) / 2, hv = (best.v1 - best.v0) / 2;
  if (hv > hu) { [ux, uz] = [-uz, ux]; [hu, hv] = [hv, hu]; }
  return { cx, cz, ux, uz, vx: -uz, vz: ux, hu, hv };
}

// 테니스장 단: 붙어 있는 테니스장끼리 한 단, 단 높이는 땅이 가장 높은 곳보다 조금 위.
// 근거: 항공사진에서 중앙도서관 서쪽 테니스장 두 면의 남쪽 가장자리에 옹벽 그림자 (사용자: 테니스장은 지대가 더 높다).
export function planCourts(data, terrain) {
  const H = meshHeight(terrain);
  const tennis = data.areas.filter((a) => a.t === 'leisure=pitch' && a.sport === 'tennis' && a.pts.length >= 3);
  const inB = (x, z) => x > terrain.x0 + 2 && x < terrain.x0 + terrain.w - 2 && z > terrain.z0 + 2 && z < terrain.z0 + terrain.d - 2;
  const perim = (pts, step) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < L; s += step) out.push([ax + (bx - ax) * s / L, az + (bz - az) * s / L]);
    }
    return out;
  };
  // 둘레의 12% 넘게 다른 코트에 닿으면 붙은 코트
  const par = tennis.map((_, i) => i), find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
  for (let i = 0; i < tennis.length; i++) for (let j = i + 1; j < tennis.length; j++) {
    const ps = perim(tennis[i].pts, 1);
    const touch = ps.filter(([x, z]) => pointInPoly(x, z, tennis[j].pts) || distToPoly(x, z, tennis[j].pts) < 1.2).length;
    if (touch > ps.length * 0.12) par[find(i)] = find(j);
  }
  const groups = new Map();
  tennis.forEach((a, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(a); });
  for (const [gi, list] of groups) {
    const pts = [];
    for (const a of list) {
      pts.push(...perim(a.pts, 1.5));
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [x, z] of a.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) if (pointInPoly(x, z, a.pts)) pts.push([x, z]);
    }
    if (!pts.every(([x, z]) => inB(x, z))) continue;
    const hs = pts.map(([x, z]) => H(x, z)), lo = Math.min(...hs), hi = Math.max(...hs);
    if (hi - lo > 7) continue;
    for (const a of list) { a.level = hi + 0.1; a.grp = gi; }
  }
}

// 출입문 자리를 정한 테니스장: near 에 가장 가까운 울타리 변의 그 자리에 계단 없이 문 (같은 단의 붙은 코트는 문 없음).
// 시대인재관 옆 테니스장: 서쪽 오르막길 위 끝에서 들어간다 (사용자 2026-12, levels.js '테니스장 서쪽 문 앞')
const GATE_FIX = [{ near: [131.53, -224.6] }];
// 단 옹벽을 붉은 벽돌로 쌓은 테니스장 (near 가 울타리 1.5m 안인 단). 위키미디어 '서울시립대학교_시대인재관(구.언무관).jpg'(2026-05-28, 남서쪽 건널목):
// 시대인재관 동쪽 끝 창고 너머로 테니스장 단 남서 모서리 옹벽이 붉은 벽돌(흰 문 하나, 위 갓돌 너머 개나리와 초록 바람막이), 오르막길 쪽 벽도 같은 벽돌
const BRICK_WALL = [{ near: [131.53, -224.6] }];
const nearEdge = (pts, x, z) => {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL)), d = Math.hypot(x - ax - ex * t, z - az - ez * t);
    if (!best || d < best.d) best = { i, t, d };
  }
  return best;
};

// 철망 무늬 (마름모)
function meshTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(40,60,50,1)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildCourts(data, terrain, opts) {
  const H0 = meshHeight(terrain);
  // 단 위 코트는 단 높이 (가장자리 25cm 까지: 울타리 기둥)
  const plats = data.areas.filter((a) => a.level !== undefined);
  // 둘레 네모 (+0.25m) 밖 점은 다각형 안도 아니고 가장자리에서 0.25m 넘게 떨어져 있어 바로 건너뛴다 (꼭짓점마다 다섯 번씩 묻는 높이라 셈이 많았다)
  const pb = plats.map((a) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of a.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [x0 - 0.25, x1 + 0.25, z0 - 0.25, z1 + 0.25]; });
  const H = (x, z) => {
    for (let k = 0; k < plats.length; k++) {
      const b = pb[k], a = plats[k];
      if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue;
      if (pointInPoly(x, z, a.pts) || distToPoly(x, z, a.pts) < 0.25) return a.level;
    }
    return H0(x, z);
  };
  const group = new THREE.Group(), colliders = [], surfaces = [], frames = [], sports = []; // sports: 농구, 족구 코트 틀 (sports.js)
  const surround = new Builder(H, terrain), court = new Builder(H, terrain), lines = new Builder(H, terrain);
  const col = (h) => new THREE.Color(h);
  // 테니스장 둘레 빛을 코트마다 (V-World 항공사진): 중앙도서관 서쪽 테니스장 가운데 남쪽 코트 (171, -177) 는 둘레까지 연초록 한 빛이다 (북쪽 두 코트는 갈색 둘레 + 초록 코트)
  // court: 코트 안쪽 빛도 바꿀 때. 전농중 동쪽 코트 (53, 197, 캠퍼스 밖) 는 둘레와 코트가 모두 흙 바닥 (흰 선만), 전일중 코트는 파란 칠
  const SURROUND = [{ near: [171.2, -176.8], color: '#5e8a66' }, { near: [53.1, 197.2], color: '#c4ae89', court: '#c4ae89' },
    { near: [-121.4, 188.2], color: '#3f6150', court: '#4d6f94' }]; // 전일중 테니스장 (캠퍼스 밖): 짙은 초록 둘레에 파란 코트
  const C = { clay: col('#a8644e'), green: col('#4b7d5a'), bball: col('#557f66'), key: col('#9c5444'), white: col('#eeeeea'),
    turf: col('#5e8a5f'), dark: col('#4e5d52'), rim: col('#a8a69e') };
  const NONE = [0, 0, 0];
  const solids = { post: [], net: [], tape: [], board: [], rim: [], fence: [], rail: [] };
  const posts = [];
  const walks = data.roads.filter((r) => !r.area && ['footway', 'pedestrian', 'path', 'service', 'steps'].includes(r.t));
  // 길마다 꼭짓점 상자와 덧값(service 15m): 상자까지 거리 + 덧값이 지금 가장 가까운 값보다 크면 그 길 꼭짓점은 볼 필요가 없다 (같은 답)
  const walkBox = walks.map((w) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of w.pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return [x0, x1, z0, z1, w.t === 'service' ? 15 : 0]; });
  // 차도 위인가 (차도 폭 + 40cm)
  const CAR_W = { service: 4.6, residential: 6.5, unclassified: 6, living_street: 5, tertiary: 10, secondary: 15, primary: 15, secondary_link: 8, tertiary_link: 8 };
  const cars = data.roads.filter((r) => !r.area && CAR_W[r.t] && r.pts.length > 1);
  // 차도마다 테두리 상자 (+h): 그 밖 점은 토막마다 보는 상자 검사도 다 걸러지니 길째 건너뛴다 (결과 같음, 처음 물을 때 한 번 잰다)
  // 상자를 20m 칸 색인에 넣어 그 점이 든 칸의 차도만 본다 (점이 든 상자는 늘 그 칸에 걸쳐 있다. "있나" 묻기라 차례는 상관없다)
  let carBB = null, carGrid = null;
  const CG = 20, cgKey = (i, j) => i * 100003 + j;
  const onCar = (x, z) => {
    if (!carBB) {
      carBB = cars.map((r) => {
        const h = (r.w || CAR_W[r.t]) / 2 + 0.4; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const [px, pz] of r.pts) { x0 = Math.min(x0, px); x1 = Math.max(x1, px); z0 = Math.min(z0, pz); z1 = Math.max(z1, pz); }
        return [x0 - h, x1 + h, z0 - h, z1 + h];
      });
      carGrid = new Map();
      carBB.forEach((B, k) => { for (let i = Math.floor(B[0] / CG); i <= Math.floor(B[1] / CG); i++) for (let j = Math.floor(B[2] / CG); j <= Math.floor(B[3] / CG); j++) { const q = cgKey(i, j); let L = carGrid.get(q); if (!L) carGrid.set(q, (L = [])); L.push(k); } });
    }
    const L = carGrid.get(cgKey(Math.floor(x / CG), Math.floor(z / CG)));
    return !!L && L.some((k) => onCarRoad(cars[k], k, x, z));
  };
  const onCarRoad = (r, k, x, z) => {
    const B = carBB[k]; if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) return false;
    const h = (r.w || CAR_W[r.t]) / 2 + 0.4;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i];
      if (Math.min(ax, bx) - h > x || Math.max(ax, bx) + h < x || Math.min(az, bz) - h > z || Math.max(az, bz) + h < z) continue;
      const ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
      if (Math.hypot(x - ax - ex * t, z - az - ez * t) < h) return true;
    }
    return false;
  };

  const courts = data.areas.filter((a) => a.t === 'leisure=pitch' && (a.sport === 'tennis' || a.sport === 'basketball' || a.sport === 'jokgu'));
  const tennis = courts.filter((a) => a.sport === 'tennis');

  for (const a of courts) {
    const R = orientedRect(a.pts);
    const P = (u, v) => [R.cx + R.ux * u + R.vx * v, R.cz + R.uz * u + R.vz * v];
    // 코트 좌표 (가운데 cu, cv 기준)의 직사각형 면, 굵은 선
    const rectQ = (B, cu, cv, u0, u1, v0, v1, lift, color) => {
      const nu = Math.max(1, Math.ceil((u1 - u0) / 2.5)), nv = Math.max(1, Math.ceil((v1 - v0) / 2.5));
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a0 = u0 + (u1 - u0) * i / nu, a1 = u0 + (u1 - u0) * (i + 1) / nu, b0 = v0 + (v1 - v0) * j / nv, b1 = v0 + (v1 - v0) * (j + 1) / nv;
        B.drape([[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([u, v]) => P(cu + u, cv + v)), lift, color, NONE);
      }
    };
    const lineU = (cu, cv, v, u0, u1, t = 0.08) => rectQ(lines, cu, cv, u0, u1, v - t / 2, v + t / 2, 0.12, C.white);
    const lineV = (cu, cv, u, v0, v1, t = 0.08) => rectQ(lines, cu, cv, u - t / 2, u + t / 2, v0, v1, 0.12, C.white);
    const arc = (cu, cv, ou, r, a0, a1, t = 0.08) => {
      const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * r / 0.5));
      for (let k = 0; k < n; k++) {
        const s0 = a0 + (a1 - a0) * k / n, s1 = a0 + (a1 - a0) * (k + 1) / n;
        lines.drape([[s0, r - t / 2], [s1, r - t / 2], [s1, r + t / 2], [s0, r + t / 2]].map(([s, rr]) => P(cu + ou + Math.cos(s) * rr, cv + Math.sin(s) * rr)), 0.12, C.white, NONE);
      }
    };
    const tn = a.sport === 'tennis', jk = a.sport === 'jokgu', pal = a.palette;
    const sf = tn && SURROUND.find((f) => Math.hypot(a.c[0] - f.near[0], a.c[1] - f.near[1]) < 4);
    surround.polygon(a.pts, 0.1, sf ? col(sf.color) : tn ? C.clay : pal ? col(pal.surround) : jk ? C.rim : C.bball, NONE);

    if (tn) {
      // 규격: 23.77 x 10.97 (단식 8.23), 서비스 라인은 네트에서 6.40
      const L = 23.77, Wd = 10.97, Ws = 8.23, sv = 6.4;
      const n = Math.max(1, Math.round((2 * R.hv) / 17.5));
      for (let k = 0; k < n; k++) {
        const cv = (k - (n - 1) / 2) * (2 * R.hv / n), cu = 0;
        const [fx, fz] = P(cu, cv);
        frames.push({ cx: fx, cz: fz, ux: R.ux, uz: R.uz, vx: R.vx, vz: R.vz, campus: !!a.campus }); // 테니스 치는 학생들 (tennis.js)
        rectQ(court, cu, cv, -L / 2 - 1.2, L / 2 + 1.2, -Wd / 2 - 0.9, Wd / 2 + 0.9, 0.11, sf && sf.court ? col(sf.court) : C.green);
        for (const s of [-1, 1]) {
          lineV(cu, cv, s * L / 2, -Wd / 2, Wd / 2);            // 베이스라인
          lineU(cu, cv, s * Wd / 2, -L / 2, L / 2);             // 복식 사이드라인
          lineU(cu, cv, s * Ws / 2, -L / 2, L / 2);             // 단식 사이드라인
          lineV(cu, cv, s * sv, -Ws / 2, Ws / 2);               // 서비스 라인
          lineV(cu, cv, s * (L / 2 - 0.1), -0.05, 0.05, 0.2);   // 센터 마크
        }
        lineU(cu, cv, 0, -sv, sv);                              // 센터 서비스 라인
        // 네트: 기둥에서 1.07m, 가운데 0.914m
        const hw = Wd / 2 + 0.914;
        const pts = [-hw, 0, hw].map((v, i) => { const [x, z] = P(cu, cv + v); return { x, z, y: H(x, z), h: i === 1 ? 0.914 : 1.07 }; });
        for (let i = 0; i < 2; i++) {
          const A = pts[i], B = pts[i + 1];
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute([A.x, A.y + 0.05, A.z, B.x, B.y + 0.05, B.z, B.x, B.y + B.h, B.z, A.x, A.y + 0.05, A.z, B.x, B.y + B.h, B.z, A.x, A.y + A.h, A.z], 3));
          g.computeVertexNormals(); solids.net.push(g);
          const L2 = Math.hypot(B.x - A.x, B.z - A.z), tg = new THREE.BoxGeometry(L2, 0.06, 0.03);
          const ang = Math.atan2(-(B.z - A.z), B.x - A.x), mid = new THREE.Vector3((A.x + B.x) / 2, (A.y + A.h + B.y + B.h) / 2 - 0.03, (A.z + B.z) / 2);
          const tilt = Math.atan2(B.y + B.h - A.y - A.h, L2);
          tg.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ang, tilt, 'YZX')).setPosition(mid)); solids.tape.push(tg);
        }
        for (const q of [pts[0], pts[2]]) {
          const pg = new THREE.CylinderGeometry(0.045, 0.045, 1.1, 8); pg.translate(q.x, q.y + 0.55, q.z); solids.post.push(pg);
          colliders.push({ x: q.x, z: q.z, r: 0.12, h: 1.1 });
        }
      }
      // 울타리: 윤곽을 따라 3.6m 철망. 이웃 테니스장과 붙은 변은 빼고, 길에 가장 가까운 변 가운데에 문
      const pts = a.pts, FH = 3.6;
      const shared = (x, z) => tennis.some((o) => o !== a && (pointInPoly(x, z, o.pts) || distToPoly(x, z, o.pts) < 1.2));
      // 출입문: 보행로(보도, 오솔길, 계단)에 가까운 변. 단 위 코트면 문 앞 계단이 바깥으로 뻗는 자리가 차도에 걸리지 않는 변만
      // (사용자 2026-12: "테니스장 출입구 계단이 도로를 가로막고 있을 리가 없다")
      let ar = 0;
      for (let i = 0; i < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length]; ar += x0 * z1 - x1 * z0; }
      const sg = ar > 0 ? -1 : 1;
      let gate = null, gd = Infinity, any = null, anyD = Infinity;
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
        if (L < 4 || shared(mx, mz)) return;
        let d = Infinity;
        walks.forEach((w, k) => {
          const b = walkBox[k];
          if (Math.hypot(Math.max(0, b[0] - mx, mx - b[1]), Math.max(0, b[2] - mz, mz - b[3])) + b[4] > d + 1e-9) return;
          for (const [x, z] of w.pts) d = Math.min(d, Math.hypot(x - mx, z - mz) + (w.t === 'service' ? 15 : 0));
        });
        if (d < anyD) { anyD = d; any = i; }
        if (a.level !== undefined) {
          const dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, nx = -dz * sg, nz = dx * sg, top = a.level + 0.1;
          let drop = top - H0(mx + nx * 1.3, mz + nz * 1.3), run = 0;
          for (let it = 0; it < 2; it++) { run = Math.ceil(Math.max(0, drop) / 0.16) * 0.32; drop = top - H0(mx + nx * (run + 0.6), mz + nz * (run + 0.6)); }
          for (let v = 0.3; v <= run + 0.9 && d < Infinity; v += 0.5) for (const u of [-1.1, 0, 1.1]) if (onCar(mx + nx * v + dx * u, mz + nz * v + dz * u)) { d = Infinity; break; }
        }
        if (d < gd) { gd = d; gate = i; }
      });
      a.gate = gate ?? any;
      a.gateStair = gate !== null; // 계단 놓을 자리가 없으면 문만 (차도를 막지 않게)
      a.gateT = 0.5;
      const fix = GATE_FIX.map((f) => ({ f, e: nearEdge(pts, ...f.near) })).find((q) => q.e.d < 1.5);
      if (fix) { a.gate = fix.e.i; a.gateT = fix.e.t; a.gateStair = false; }
      else if (a.grp !== undefined && tennis.some((o) => o !== a && o.grp === a.grp && GATE_FIX.some((f) => nearEdge(o.pts, ...f.near).d < 1.5))) a.gate = null;
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, bz - az);
        const n = Math.max(1, Math.round(L / 3)), cuts = [];
        for (let k = 0; k < n; k++) cuts.push([k / n, (k + 1) / n]);
        if (i === a.gate) { // 출입문 자리 (폭 1.2m): 그 토막을 문 양옆으로 나눈다
          const g0 = a.gateT - 0.6 / L, g1 = a.gateT + 0.6 / L;
          for (let k = cuts.length - 1; k >= 0; k--) {
            const [c0, c1] = cuts[k];
            if (c1 <= g0 || c0 >= g1) continue;
            cuts.splice(k, 1, ...[[c0, g0], [g1, c1]].filter(([p, q]) => q - p > 0.15 / L));
          }
        }
        for (let k = 0; k < cuts.length; k++) {
          const [t0, t1] = cuts[k];
          const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
          if (shared((x0 + x1) / 2, (z0 + z1) / 2)) continue;
          const y0 = H(x0, z0), y1 = H(x1, z1), seg = Math.hypot(x1 - x0, z1 - z0);
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y0, z0, x1, y1, z1, x1, y1 + FH, z1, x0, y0, z0, x1, y1 + FH, z1, x0, y0 + FH, z0], 3));
          const ru = seg / 0.55, rv = FH / 0.55;
          g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, ru, 0, ru, rv, 0, 0, ru, rv, 0, rv], 2));
          g.computeVertexNormals(); solids.fence.push(g);
          posts.push([x0, y0, z0]);
          if (k === cuts.length - 1 || cuts[k + 1][0] !== t1) posts.push([x1, y1, z1]);
          for (let s = 0; s < seg; s += 0.9) colliders.push({ x: x0 + (x1 - x0) * s / seg, z: z0 + (z1 - z0) * s / seg, r: 0.2, h: 1.2 });
          const rg = new THREE.BoxGeometry(seg, 0.05, 0.05);
          rg.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, Math.atan2(-(z1 - z0), x1 - x0), Math.atan2(y1 - y0, seg), 'YZX')).setPosition(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2 + FH, (z0 + z1) / 2)));
          solids.rail.push(rg);
        }
      }
    } else if (jk) {
      // 족구장 (대운동장 서쪽, stadium.js): 시멘트 테두리 안 인조잔디, 북쪽 끝 5m 는 어두운 바닥 (항공사진 색 그대로),
      // 15 x 6.5m 코트와 가운데 줄 (족구 규격). 옆줄은 끝줄 너머 3m 씩 더 그어져 있다 (항공사진에서 잰 대로)
      const S = R.uz > 0 ? [R.ux, R.uz] : [-R.ux, -R.uz], E = [S[1], -S[0]]; // 긴 축은 남쪽, 짧은 축은 동쪽으로
      const Q = (e, s) => [R.cx + E[0] * e + S[0] * s, R.cz + E[1] * e + S[1] * s];
      const rq = (B, e0, e1, s0, s1, lift, color) => {
        const ne = Math.max(1, Math.ceil((e1 - e0) / 2.5)), ns = Math.max(1, Math.ceil((s1 - s0) / 2.5));
        for (let i = 0; i < ne; i++) for (let j = 0; j < ns; j++) {
          const a0 = e0 + (e1 - e0) * i / ne, a1 = e0 + (e1 - e0) * (i + 1) / ne, b0 = s0 + (s1 - s0) * j / ns, b1 = s0 + (s1 - s0) * (j + 1) / ns;
          B.drape([[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([e, s]) => Q(e, s)), lift, color, NONE);
        }
      };
      const e0 = -R.hv + 1.2, e1 = R.hv - 0.8, sB = -R.hu + 4.9;
      rq(court, e0, e1, -R.hu + 0.1, sB, 0.11, C.dark);
      rq(court, e0, e1, sB, R.hu - 0.2, 0.11, C.turf);
      const ce = -0.2, cs = -0.3, t = 0.08; // 코트 가운데
      for (const k of [-1, 1]) rq(lines, ce + k * 3.25 - t / 2, ce + k * 3.25 + t / 2, cs - 10.45, cs + 10.45, 0.12, C.white);
      for (const k of [-7.5, 0, 7.5]) rq(lines, ce - 3.25, ce + 3.25, cs + k - t / 2, cs + k + t / 2, 0.12, C.white);
      { const [x, z] = Q(ce, cs); sports.push({ type: 'jokgu', cx: x, cz: z, ux: S[0], uz: S[1], vx: E[0], vz: E[1], hu: 7.5, hv: 3.25, campus: !!a.campus }); } // 족구하는 학생들 (sports.js): u 긴 축, 네트는 u 0
    } else {
      // 농구: 28 x 15 에 맞추되 땅이 작으면 줄인다
      const n = Math.max(1, Math.floor((2 * R.hu + 2) / 31));
      const L = Math.min(28, 2 * R.hu / n - 2), Wc = Math.min(15, 2 * R.hv - 2);
      for (let k = 0; k < n; k++) {
        const cu = (k - (n - 1) / 2) * (2 * R.hu / n), cv = 0;
        // 색을 칠한 코트 (대운동장 새단장): 동쪽, 서쪽 코트 색이 다르고 밝은 줄무늬
        let key = C.key;
        if (pal) {
          const base = col(P(cu, 0)[0] > R.cx ? pal.east : pal.west), light = base.clone().lerp(C.white, pal.stripe);
          for (let i = 0; i < 9; i++) { const u0 = -L / 2 - 1 + (L + 2) * i / 9; rectQ(court, cu, cv, u0, u0 + (L + 2) / 9, -Wc / 2 - 1, Wc / 2 + 1, 0.11, i % 2 ? light : base); }
          key = null; // 제한구역은 선만
        }
        for (const s of [-1, 1]) {
          lineV(cu, cv, s * L / 2, -Wc / 2, Wc / 2);
          lineU(cu, cv, s * Wc / 2, -L / 2, L / 2);
          // 제한구역 (붉은 칠)과 자유투 원
          const kd = Math.min(5.8, L / 2 - 2), kw = Math.min(4.9, Wc - 2);
          if (key) rectQ(court, cu, cv, s > 0 ? L / 2 - kd : -L / 2, s > 0 ? L / 2 : -L / 2 + kd, -kw / 2, kw / 2, 0.11, key);
          lineV(cu, cv, s * (L / 2 - kd), -kw / 2, kw / 2);
          lineU(cu, cv, -kw / 2, s > 0 ? L / 2 - kd : -L / 2, s > 0 ? L / 2 : -L / 2 + kd);
          lineU(cu, cv, kw / 2, s > 0 ? L / 2 - kd : -L / 2, s > 0 ? L / 2 : -L / 2 + kd);
          arc(cu, cv, s * (L / 2 - kd), 1.8, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2);
          // 3점 선 (반지름 6.75, 바구니에서)
          const bu = s * (L / 2 - 1.575), r3 = Math.min(6.75, Wc / 2 - 0.4, L / 2 - 2);
          arc(cu, cv, bu, r3, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2);
          // 골대: 기둥, 팔, 백보드, 링
          const [px, pz] = P(cu + s * (L / 2 + 1.0), cv), py = H(px, pz);
          const pg = new THREE.CylinderGeometry(0.08, 0.1, 3.4, 8); pg.translate(px, py + 1.7, pz); solids.post.push(pg);
          colliders.push({ x: px, z: pz, r: 0.2, h: 3.4 });
          const [bx, bz] = P(cu + s * (L / 2 - 1.2), cv);
          const arm = new THREE.BoxGeometry(2.2, 0.1, 0.1);
          arm.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(-R.uz, R.ux)).setPosition(new THREE.Vector3((px + bx) / 2, py + 3.3, (pz + bz) / 2))); solids.post.push(arm);
          const bd = new THREE.BoxGeometry(0.05, 1.05, 1.8);
          bd.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(-R.uz, R.ux)).setPosition(new THREE.Vector3(bx, py + 3.4, bz))); solids.board.push(bd);
          const [rx, rz] = P(cu + s * (L / 2 - 1.575), cv);
          const rg = new THREE.TorusGeometry(0.23, 0.02, 6, 16); rg.rotateX(Math.PI / 2); rg.translate(rx, py + 3.05, rz); solids.rim.push(rg);
        }
        lineV(cu, cv, 0, -Wc / 2, Wc / 2);
        arc(cu, cv, 0, 1.8, 0, Math.PI * 2);
        { const [x, z] = P(cu, cv); sports.push({ type: 'basketball', cx: x, cz: z, ux: R.ux, uz: R.uz, vx: R.vx, vz: R.vz, hu: L / 2, hv: Wc / 2, rim: L / 2 - 1.575, campus: !!a.campus }); } // 농구하는 학생들 (sports.js)
      }
    }
  }

  // 단: 걸을 수 있는 면, 낮은 쪽 옹벽(위에 갓돌), 출입문 앞 계단
  const wallQ = [], wallB = [];
  let Q = wallQ; // 지금 단의 옹벽 면을 모으는 곳 (BRICK_WALL 단은 wallB)
  // 네 점 면: 법선이 nrm 쪽을 보도록 감는다 (앞면만 그려 그림자 얼룩이 없게)
  const quadG = (a, b, c, d, nrm) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const dot = (uy * vz - uz * vy) * nrm[0] + (uz * vx - ux * vz) * nrm[1] + (ux * vy - uy * vx) * nrm[2];
    if (dot >= 0) Q.push(a, b, c, a, c, d); else Q.push(a, c, b, a, d, c);
  };
  const UP = [0, 1, 0];
  const boxY = (cx, cz, ux, uz, hu, hv, y0, y1) => {
    const C = [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]].map(([u, v]) => [cx + ux * u - uz * v, cz + uz * u + ux * v]);
    for (let i = 0; i < 4; i++) {
      const [ax, az] = C[i], [bx, bz] = C[(i + 1) % 4];
      quadG([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], [(ax + bx) / 2 - cx, 0, (az + bz) / 2 - cz]);
    }
    quadG([C[0][0], y1, C[0][1]], [C[1][0], y1, C[1][1]], [C[2][0], y1, C[2][1]], [C[3][0], y1, C[3][1]], UP);
  };
  const bounds = (s, P) => { s.minx = Math.min(...P.map((p) => p[0])) - 1; s.maxx = Math.max(...P.map((p) => p[0])) + 1; s.minz = Math.min(...P.map((p) => p[1])) - 1; s.maxz = Math.max(...P.map((p) => p[1])) + 1; return s; };
  for (const a of plats) {
    const R = orientedRect(a.pts), top = a.level + 0.1, O = 0.3;
    Q = BRICK_WALL.some((f) => pointInPoly(f.near[0], f.near[1], a.pts) || distToPoly(f.near[0], f.near[1], a.pts) < 1.5) ? wallB : wallQ;
    const e = { x: R.cx, z: R.cz, tx: R.ux, tz: R.uz, nx: R.vx, nz: R.vz };
    surfaces.push(bounds({ e, u0: -R.hu, u1: R.hu, v0: -R.hv, v1: R.hv, y: top }, [[-R.hu, -R.hv], [R.hu, -R.hv], [R.hu, R.hv], [-R.hu, R.hv]].map(([u, v]) => [R.cx + R.ux * u + R.vx * v, R.cz + R.uz * u + R.vz * v])));
    let pts = a.pts, ar = 0;
    for (let i = 0; i < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length]; ar += x0 * z1 - x1 * z0; }
    const sgn = ar > 0 ? -1 : 1; // 바깥쪽 법선 방향
    const mates = plats.filter((o) => o !== a && o.grp === a.grp);
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz * sgn, nz = dx * sgn;
      const n = Math.max(1, Math.ceil(L / 1.5));
      for (let k = 0; k < n; k++) {
        const s0 = k === 0 ? -O : L * k / n, s1 = k === n - 1 ? L + O : L * (k + 1) / n;
        const x0 = ax + dx * s0, z0 = az + dz * s0, x1 = ax + dx * s1, z1 = az + dz * s1;
        const mx = (x0 + x1) / 2 + nx * 0.6, mz = (z0 + z1) / 2 + nz * 0.6;
        if (mates.some((o) => pointInPoly(mx, mz, o.pts))) continue;
        const g0 = H0(x0 + nx * (O + 0.2), z0 + nz * (O + 0.2)), g1 = H0(x1 + nx * (O + 0.2), z1 + nz * (O + 0.2));
        if (top - Math.min(g0, g1) < 0.15) continue;
        const o0 = [x0 + nx * O, z0 + nz * O], o1 = [x1 + nx * O, z1 + nz * O];
        quadG([o0[0], Math.min(g0, top) - 0.4, o0[1]], [o1[0], Math.min(g1, top) - 0.4, o1[1]], [o1[0], top + 0.08, o1[1]], [o0[0], top + 0.08, o0[1]], [nx, 0, nz]);
        quadG([x0, top + 0.08, z0], [x1, top + 0.08, z1], [o1[0], top + 0.08, o1[1]], [o0[0], top + 0.08, o0[1]], UP);
      }
      // 출입문 앞 계단 (단 높이 16cm, 너비 32cm)
      if (i !== a.gate || a.gateStair === false) continue;
      const cx = (ax + bx) / 2, cz = (az + bz) / 2;
      let drop = top - H0(cx + nx * (O + 1), cz + nz * (O + 1));
      for (let it = 0; it < 2; it++) { const run = Math.ceil(Math.max(0, drop) / 0.16) * 0.32; drop = top - H0(cx + nx * (O + run + 0.3), cz + nz * (O + run + 0.3)); }
      if (drop < 0.25) continue;
      const ns = Math.ceil(drop / 0.16), rise = drop / ns, tr = 0.32, se = { x: cx, z: cz, tx: dx, tz: dz, nx, nz };
      surfaces.push(bounds({ e: se, u0: -1, u1: 1, v0: -0.05, v1: O, y: top }, [[cx - dx + nx * O, cz - dz + nz * O], [cx + dx, cz + dz]]));
      for (let k = 0; k < ns - 1; k++) {
        const y = top - (k + 1) * rise, v0 = O + k * tr, v1 = v0 + tr, vm = (v0 + v1) / 2;
        const gx = cx + nx * vm, gz = cz + nz * vm;
        boxY(gx, gz, dx, dz, 0.95, tr / 2, Math.min(H0(gx, gz), y) - 0.4, y);
        surfaces.push(bounds({ e: se, u0: -0.95, u1: 0.95, v0, v1, y }, [[cx - dx + nx * v0, cz - dz + nz * v0], [cx + dx + nx * v1, cz + dz + nz * v1]]));
      }
    }
  }
  if (wallQ.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wallQ.flat(), 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#a8a49b', roughness: 0.92 }));
    m.castShadow = opts.shadows; m.receiveShadow = opts.shadows; group.add(m);
  }
  if (wallB.length) { // 벽돌 옹벽: 벽 면은 (가로 거리, 높이 x2), 갓돌 윗면은 (x, z) 로 무늬 (levels.js 벽돌, 1.2m 한 판)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wallB.flat(), 3));
    g.computeVertexNormals();
    const p = g.attributes.position, nm = g.attributes.normal, uv = [];
    for (let k = 0; k < p.count; k++) { const up = Math.abs(nm.getY(k)) > 0.5; uv.push((up || Math.abs(nm.getX(k)) < 0.5 ? p.getX(k) : p.getZ(k)) / 1.2, (up ? p.getZ(k) : p.getY(k) * 2) / 1.2); }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9 }));
    m.castShadow = opts.shadows; m.receiveShadow = opts.shadows; group.add(m);
  }

  const flat = (offset) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: offset });
  const addB = (B, offset, order, name) => {
    if (!B.pos.length) return;
    const m = new THREE.Mesh(B.geometry(), flat(offset)); m.receiveShadow = opts.shadows; m.renderOrder = order; m.name = name; group.add(m);
  };
  addB(surround, -3.5, 0, '둘레'); addB(court, -4.2, 0, '바닥'); addB(lines, -5.5, 1, '선'); // 보도, 차도 위로
  const addS = (list, mat, cast = true) => {
    if (!list.length) return null;
    const m = new THREE.Mesh(mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))), mat);
    m.castShadow = opts.shadows && cast; m.receiveShadow = opts.shadows; group.add(m);
    return m;
  };
  const dark = new THREE.MeshStandardMaterial({ color: '#2f4438', roughness: 0.6, metalness: 0.3 });
  addS(solids.post, dark); addS(solids.rail, dark);
  splitTwoSided(addS(solids.net, new THREE.MeshStandardMaterial({ color: '#1c1f22', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }), false)); // 뒷면, 앞면 둘로 (twosided.js)
  addS(solids.tape, new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.6 }), false);
  addS(solids.board, new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.4 }));
  addS(solids.rim, new THREE.MeshStandardMaterial({ color: '#d9612a', roughness: 0.5, metalness: 0.4 }), false);
  splitTwoSided(addS(solids.fence, new THREE.MeshStandardMaterial({ map: meshTexture(), color: '#ffffff', transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.7 }), false));
  if (posts.length) {
    const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.04, 3.6, 6).translate(0, 1.8, 0), dark, posts.length);
    const m = new THREE.Matrix4();
    posts.forEach(([x, y, z], i) => pm.setMatrixAt(i, m.makeTranslation(x, y, z)));
    pm.castShadow = opts.shadows; group.add(pm);
  }
  return { group, colliders, surfaces, frames, sports, count: courts.length };
}
