// 보행 다리 (OSM bridge=yes 인 보도).
// 하늘못 나무 다리: 근거는 OSM(surface=wood, 길이 약 18m)과 학교 갤러리 사진(물이 좁아지는 목을 건너는 갈색 나무 데크,
// 가운데가 살짝 높은 아치, X자 살이 든 나무 난간). 그 밖의 다리는 법학관 구름다리 사진처럼 밝은 판석 판, 촘촘한 세로살의
// 흰 철제 난간, 네모 기둥.
// 다리 판은 걸을 수 있는 면(surfaces)이고, 양쪽 난간은 얇은 충돌체라 물로 떨어지지 않는다.
// 하늘못 물가: 물 위 흰 판석 두 장(Esri z19 항공사진과 갤러리 사진), 물가를 지나는 보도의 물 쪽 나무 울타리(갤러리 사진:
// 둥근 머리 기둥, 위아래 가로대, 촘촘한 세로살). 울타리는 다른 길이 갈라지는 곳과 다리 끝에서 끊는다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { boxRec, boxXRec, expandBoxRecs } from './boxni.js';
import { meshHeight } from './paths.js';
import { polyBox, inBox } from './pip.js';

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// 꺾은선을 step 미터 간격으로 (끝점 포함)
function resample(pts, step) {
  const out = [{ x: pts[0][0], z: pts[0][1], s: 0 }];
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1], [x1, z1] = pts[i], L = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(L / step));
    for (let k = 1; k <= n; k++) out.push({ x: x0 + (x1 - x0) * k / n, z: z0 + (z1 - z0) * k / n, s: s + L * k / n });
    s += L;
  }
  return out;
}

// 두 점 사이 네모 막대 (a, b: [x, y, z]). 모두 add() 에서 펼쳐 합치니 표시(boxXRec)만 넣는다: 합칠 때 이어진 상자들과 한 배열에 적는다.
// BoxGeometry(sx, sy, L) → applyMatrix4(lookAt 행렬) → translate(가운데) 를 펼친 것과 같은 값 (translate 는 makeTranslation 행렬을 먹인다)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function beam(a, b, sx, sy) {
  _a.set(...a); _b.set(...b);
  const L = _a.distanceTo(_b);
  const up = Math.abs(_b.x - _a.x) + Math.abs(_b.z - _a.z) < 1e-4 ? new THREE.Vector3(1, 0, 0) : _up;
  const m = new THREE.Matrix4().lookAt(_a, _b, up); // lookAt 은 돌림 칸만 쓴다 (예전에 함께 쓰던 행렬도 다른 칸은 늘 단위 행렬 값)
  return boxXRec(sx, sy, L, [m, new THREE.Matrix4().makeTranslation((_a.x + _b.x) / 2, (_a.y + _b.y) / 2, (_a.z + _b.z) / 2)]);
}
// 기둥 상자: 모두 add() 에서 펼쳐 합치니 표시만 넣어 두고 add() 에서 이어진 기둥을 한 배열에 바로 적는다 (boxni.js expandBoxRecs, 같은 값)
const post = (x, y0, y1, z, s) => boxRec(s, y1 - y0, s, x, (y0 + y1) / 2, z);

// 판재 무늬 (다리를 가로지르는 나무 판)
function plankTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 16; i++) {
    const l = 0.85 + ((i * 37) % 11) / 50;
    g.fillStyle = `rgb(${Math.round(150 * l)},${Math.round(112 * l)},${Math.round(76 * l)})`;
    g.fillRect(0, i * 16, 64, 15);
    g.fillStyle = 'rgba(40,25,15,0.85)'; g.fillRect(0, i * 16 + 15, 64, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 밝은 판석 (구름다리 바닥)
function stoneTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#a8a59e'; g.fillRect(0, 0, 128, 256); // 줄눈
  for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) {
    const l = 0.93 + (((i * 7 + j * 13) % 9) / 100);
    g.fillStyle = `rgb(${Math.round(212 * l)},${Math.round(209 * l)},${Math.round(202 * l)})`;
    g.fillRect(i * 64 + 1.5, j * 64 + 1.5, 61, 61);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 다리로 놓을 것 고르기: 물 위 다리, 그리고 판 아래 땅이 2.5m 이상 꺼진 다리만. 지형 자료(5m 격자)에 아래 틈이 없는
// 다리(법학관 구름다리처럼 깎인 길 위를 건너는 다리)는 판을 띄우면 끝이 공중에 뜨므로 평범한 보도로 둔다.
export function planBridges(data, terrain, waters) {
  for (const r of data.roads) {
    if (!r.br) continue;
    const P = resample(r.pts, 1), L = P[P.length - 1].s;
    if (P.some((p) => waters.some((w) => pointInPoly(p.x, p.z, w.pts)))) continue;
    const hA = terrain.heightAt(P[0].x, P[0].z), hB = r.flat ? hA : terrain.heightAt(P[P.length - 1].x, P[P.length - 1].z); // flat: 시작 끝 높이로 평평 (법학관 구름다리)
    const gap = Math.max(...P.map((p) => hA + (hB - hA) * (p.s / L) - terrain.heightAt(p.x, p.z)));
    if (gap < 2.5) { r.br = 0; r.brLow = 1; } // brLow: 차도면 decks.js 가 옆 차도 다리 판에 붙인다 (끝이 다리 한가운데서 갈라지는 짝 차도)
  }
}

// 토막 a-b 가 네모 B [x0, x1, z0, z1] 에 걸치는가 (토막 bbox 로만: 넉넉히 참)
function segBoxHit(a, b, B) {
  return Math.max(a[0], b[0]) >= B[0] && Math.min(a[0], b[0]) <= B[1] && Math.max(a[1], b[1]) >= B[2] && Math.min(a[1], b[1]) <= B[3];
}
function distPoly(x, z, pts) {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
    d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return d;
}
// 물 위 갈대 덩이 (가운데, 크기, 돌림). Esri 항공사진의 밝은 네모 둘을 흰 판석으로 두었으나, V-World 항공사진에는 그 자리가 어두운 물이고
// 학교 웹진 캠퍼스 투어 하늘못 사진(철쭉 철)은 분수 앞 물에 흰 판 없이 낮은 풀 덩이(갈대)만 떠 있다 → 같은 자리에 갈대 덩이 (마르면 밝게 보임)
export const SLABS = [{ x: 182.6, z: -121.6, w: 2.6, d: 3.6, rot: -0.1 }, { x: 183.2, z: -117.4, w: 2.4, d: 3.0, rot: -0.1 }];

export function buildBridges(data, terrain, waters, opts) {
  const group = new THREE.Group(), surfaces = [], walls = [];
  const deckW = [], deckC = [], under = [], woodR = [], metalR = [], piers = [];
  const H = (x, z) => terrain.heightAt(x, z), HM = meshHeight(terrain);
  let bldBox = null; // 건물 상자 (구름다리 끝 찾기에서 처음 쓸 때 만든다)
  const waterAt = (x, z) => waters.find((w) => pointInPoly(x, z, w.pts));
  const CAR = new Set(['service', 'residential', 'tertiary', 'secondary', 'primary', 'trunk', 'unclassified', 'living_street']);
  const carRoads = data.roads.filter((o) => !o.area && !o.br && CAR.has(o.t) && o.pts.length > 1);
  const onCarRoad = (x, z) => carRoads.some((o) => {
    const hw = (o.w || 6.6) / 2 + 1.0;
    for (let i = 1; i < o.pts.length; i++) {
      const [ax, az] = o.pts[i - 1], [bx, bz] = o.pts[i], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
      if (Math.hypot(x - ax - ex * t, z - az - ez * t) < hw) return true;
    }
    return false;
  });

  for (const r of data.roads) {
    if (!r.br || r.pts.length < 2) continue;
    const P0 = resample(r.pts, 1);
    if (P0[P0.length - 1].s < 2) continue;
    const overWater = P0.some((p) => waterAt(p.x, p.z));
    const wood = r.sf === 'wood' || overWater;
    const w = r.bw || (wood ? 2.4 : 2.8), hw = w / 2, thick = wood ? 0.28 : 0.6;
    // 끝 높이: 끝이 닿는 땅. 물 위 다리는 판이 수면보다 0.5m 이상 위 (물가 땅이 수면 가까이 낮아도)
    const wl = Math.max(-Infinity, ...waters.filter((wt) => P0.some((p) => pointInPoly(p.x, p.z, wt.pts))).map((wt) => wt.level + 0.5));
    const g0 = H(...r.pts[0]), g1 = H(...r.pts[r.pts.length - 1]);
    const hA = Math.max(g0, wl) + 0.07, hB = r.flat ? hA : Math.max(g1, wl) + 0.07;
    // 끝이 땅보다 높으면 땅으로 내려오는 경사판 (기울기 1:4, 길이 3m 까지). flat 다리의 끝은 건물 안이라 경사판 없음
    const extA = Math.min(3, (hA - 0.07 - g0) * 4), extB = r.flat ? 0 : Math.min(3, (hB - 0.07 - g1) * 4);
    const ext = (i, j, e) => { const [x0, z0] = r.pts[i], [x1, z1] = r.pts[j], l = Math.hypot(x0 - x1, z0 - z1) || 1; return [x0 + (x0 - x1) / l * e, z0 + (z0 - z1) / l * e]; };
    const pts = [...(extA > 0.3 ? [ext(0, 1, extA)] : []), ...r.pts, ...(extB > 0.3 ? [ext(r.pts.length - 1, r.pts.length - 2, extB)] : [])];
    const P = resample(pts, 1), L = P[P.length - 1].s;
    // flat 다리의 끝은 건물 안 (법학관 구름다리 → 2층 문, entrances.js 다섯째 값): 판이 건물 벽을 넘는 곳을 막는다.
    //   막지 않으면 판 끝에서 1층을 비운 필로티 동을 지나 땅으로 떨어졌다 (사용자 2026-12-08). bottom: 판 밑 길·필로티에서는 막지 않는다
    if (r.flat) {
      const BB = (bldBox ||= data.buildings.map((o) => (o.pts ? polyBox(o.pts) : null))); // 건물 상자 (밖이면 다각형 판정이 늘 거짓, pip.js)
      const inB = (x, z) => data.buildings.some((o, k) => o.pts && inBox(BB[k], x, z) && pointInPoly(x, z, o.pts));
      const k = P.findIndex((p) => inB(p.x, p.z));
      if (k > 0) {
        const A = P[k - 1], B = P[k];
        let lo = 0, hi = 1; // 벽 자리: 두 점 사이를 반씩 좁혀 찾는다
        for (let it = 0; it < 8; it++) { const m = (lo + hi) / 2; if (inB(A.x + (B.x - A.x) * m, A.z + (B.z - A.z) * m)) hi = m; else lo = m; }
        const dl = Math.hypot(B.x - A.x, B.z - A.z) || 1, dx = (B.x - A.x) / dl, dz = (B.z - A.z) / dl, cx = A.x + (B.x - A.x) * lo, cz = A.z + (B.z - A.z) * lo, e = hw + 0.2;
        const q = [[cx - dz * e, cz + dx * e], [cx + dz * e, cz - dx * e], [cx + dz * e + dx * 0.3, cz - dx * e + dz * 0.3], [cx - dz * e + dx * 0.3, cz + dx * e + dz * 0.3]];
        walls.push({ pts: q, minx: Math.min(...q.map((o) => o[0])), maxx: Math.max(...q.map((o) => o[0])), minz: Math.min(...q.map((o) => o[1])), maxz: Math.max(...q.map((o) => o[1])), top: hA + 3, prop: true, bottom: hA - thick - 0.15 });
      }
    }
    const s0 = extA > 0.3 ? P.find((p) => Math.hypot(p.x - r.pts[0][0], p.z - r.pts[0][1]) < 0.05)?.s ?? extA : 0;
    const s1 = extB > 0.3 ? L - extB : L;
    const gA = extA > 0.3 ? H(P[0].x, P[0].z) + 0.07 : hA, gB = extB > 0.3 ? H(P[P.length - 1].x, P[P.length - 1].z) + 0.07 : hB;
    const arch = wood ? Math.min(0.8, (s1 - s0) * 0.045) : 0;
    const yAt = (s) => {
      if (s < s0) return gA + (hA - gA) * (s / s0);
      if (s > s1) return hB + (gB - hB) * ((s - s1) / (L - s1));
      const t = (s - s0) / (s1 - s0);
      return hA + (hB - hA) * t + arch * 4 * t * (1 - t);
    };
    // 점마다 옆 방향 (앞뒤 방향의 평균)
    const N = P.map((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      return [-dz / l, dx / l];
    });
    // 판 높이: 판 폭 안 땅보다 4cm 위 (끝 경사판에서 옆으로 기운 땅이 판 위로 비치지 않게)
    const Y = P.map((p, i) => Math.max(yAt(p.s), ...[-hw, 0, hw].map((k) => HM(p.x + N[i][0] * k, p.z + N[i][1] * k) + 0.04)));
    const V = (i, side, dy = 0) => [P[i].x + N[i][0] * side, Y[i] + dy, P[i].z + N[i][1] * side];
    // 판: 윗면, 옆면, 아랫면 (나무는 판 무늬 uv)
    const pos = [], uv = [];
    const quad = (a, b, c, d, u0 = 0, u1 = 1, v0 = 0, v1 = 1) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); };
    for (let i = 0; i < P.length - 1; i++) {
      const v0 = P[i].s / 1, v1 = P[i + 1].s / 1;
      // 윗면 uv: u 는 다리 길이 쪽, v 는 폭 쪽. 판석(나무 아닌 다리)은 한 장 0.6m 네모 (텍스처 가로 2장 · 세로 4장;
      // 법학관 구름다리 2011·캠퍼스맵 20번 사진의 회색 네모 판석). 나무는 예전 그대로
      if (wood) quad(V(i, hw), V(i + 1, hw), V(i + 1, -hw), V(i, -hw), 0, 1, v0, v1);
      else quad(V(i, hw), V(i + 1, hw), V(i + 1, -hw), V(i, -hw), P[i].s / 1.2, P[i + 1].s / 1.2, 0, 2 * hw / 2.4);
      quad(V(i, -hw), V(i + 1, -hw), V(i + 1, -hw, -thick), V(i, -hw, -thick), 0, 0.1, v0, v1);
      quad(V(i + 1, hw), V(i, hw), V(i, hw, -thick), V(i + 1, hw, -thick), 0, 0.1, v0, v1);
      quad(V(i, -hw, -thick), V(i + 1, -hw, -thick), V(i + 1, hw, -thick), V(i, hw, -thick), 0, 0.1, v0, v1);
      // 걸을 수 있는 면 (앞뒤로 기운 판)
      const dx = P[i + 1].x - P[i].x, dz = P[i + 1].z - P[i].z, l = Math.hypot(dx, dz);
      const e = { x: P[i].x, z: P[i].z, nx: dx / l, nz: dz / l, tx: -dz / l, tz: dx / l };
      const s = { e, u0: -hw, u1: hw, v0: -0.05, v1: l + 0.05, y: Y[i], y1: Y[i + 1], over: !!r.flat }; // over: 밑으로 길이 지나는 판 (world.js groundAt 이 아래에 있는 것은 판으로 올리지 않는다)
      const xs = [P[i].x + e.tx * hw, P[i].x - e.tx * hw, P[i + 1].x + e.tx * hw, P[i + 1].x - e.tx * hw];
      const zs = [P[i].z + e.tz * hw, P[i].z - e.tz * hw, P[i + 1].z + e.tz * hw, P[i + 1].z - e.tz * hw];
      s.minx = Math.min(...xs); s.maxx = Math.max(...xs); s.minz = Math.min(...zs); s.maxz = Math.max(...zs);
      surfaces.push(s);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    (wood ? deckW : deckC).push(g);

    // 난간: 기둥, 손잡이, 가운데 막대 (나무는 X자 살), 그리고 막는 벽
    const rh = wood ? 1.0 : 1.1, ps = wood ? 0.12 : r.rail === 'h' ? 0.07 : 0.06, gap = wood ? 1.8 : r.rail === 'h' ? 1.2 : 2.0;
    const R = wood ? woodR : metalR;
    for (const side of [-1, 1]) {
      const off = side * (hw - (wood ? 0.08 : 0.05));
      const idx = [0];
      for (let i = 1; i < P.length; i++) if (P[i].s - P[idx[idx.length - 1]].s >= gap - 0.3 || i === P.length - 1) idx.push(i);
      for (const i of idx) { const [x, y, z] = V(i, off); R.push(post(x, y - 0.02, y + rh, z, ps)); }
      for (let i = 0; i < P.length - 1; i++) {
        R.push(beam(V(i, off, rh), V(i + 1, off, rh), wood ? 0.14 : 0.06, wood ? 0.08 : 0.06));
        if (wood) R.push(beam(V(i, off, 0.12), V(i + 1, off, 0.12), 0.08, 0.08));
        if (!wood && r.rail === 'h') {
          // 기둥 사이 가로대 다섯 (법학관 구름다리 2011·캠퍼스맵 20번 사진: 손잡이 밑 가로 살 여럿)
          for (const dy of [0.12, 0.31, 0.5, 0.69, 0.88]) R.push(beam(V(i, off, dy), V(i + 1, off, dy), 0.04, 0.04));
        } else if (!wood) {
          R.push(beam(V(i, off, 0.1), V(i + 1, off, 0.1), 0.05, 0.05));
          // 세로살 (12cm 간격)
          const seg = P[i + 1].s - P[i].s, nb = Math.max(1, Math.round(seg / 0.12));
          for (let k = 0; k < nb; k++) {
            const t = (k + 0.5) / nb, A = V(i, off), B2 = V(i + 1, off);
            const x = A[0] + (B2[0] - A[0]) * t, y = A[1] + (B2[1] - A[1]) * t, z = A[2] + (B2[2] - A[2]) * t;
            R.push(post(x, y + 0.1, y + rh, z, 0.025));
          }
        }
        // 막는 벽 (플레이어가 판 밖으로 나가지 않게)
        const a = V(i, side * hw), b = V(i + 1, side * hw), c = V(i + 1, side * (hw + 0.12)), d = V(i, side * (hw + 0.12));
        const pts = [[a[0], a[2]], [b[0], b[2]], [c[0], c[2]], [d[0], d[2]]];
        walls.push({ pts, minx: Math.min(...pts.map((p) => p[0])), maxx: Math.max(...pts.map((p) => p[0])), minz: Math.min(...pts.map((p) => p[1])), maxz: Math.max(...pts.map((p) => p[1])), top: b[1] + rh, prop: true, ...(r.flat ? { bottom: Math.min(a[1], b[1]) - thick - 0.15 } : {}) }); // bottom: 판 밑 길에서는 막지 않는다
      }
      if (wood) for (let k = 0; k < idx.length - 1; k++) {
        const i = idx[k], j = idx[k + 1];
        R.push(beam(V(i, off, 0.16), V(j, off, rh - 0.06), 0.05, 0.05));
        R.push(beam(V(i, off, rh - 0.06), V(j, off, 0.16), 0.05, 0.05));
      }
    }
    // 받침: 나무 다리는 물속 말뚝, 콘크리트 다리는 땅이 1.5m 이상 낮은 곳마다 네모 기둥
    if (wood) {
      for (const t of [0.33, 0.67]) {
        const sm = s0 + (s1 - s0) * t, i = P.reduce((bi, p, k) => (Math.abs(p.s - sm) < Math.abs(P[bi].s - sm) ? k : bi), 0);
        const wt = waterAt(P[i].x, P[i].z), bot = wt ? wt.level - 1.2 : H(P[i].x, P[i].z) - 0.3;
        for (const side of [-1, 1]) { const [x, y, z] = V(i, side * (hw - 0.25)); under.push(post(x, bot, y - thick, z, 0.22)); }
        under.push(beam(V(i, -hw + 0.2, -thick - 0.1), V(i, hw - 0.2, -thick - 0.1), 0.18, 0.2));
      }
    } else {
      let last = -1e9;
      for (let i = 1; i < P.length - 1; i++) {
        const [x, y, z] = V(i, 0), gnd = H(x, z);
        if (y - thick - gnd < 1.5 || P[i].s - last < 8 || P[i].s < 3 || L - P[i].s < 3) continue;
        if (onCarRoad(x, z)) continue; // 밑을 지나는 차도 위에는 기둥을 두지 않는다 (법학관 구름다리)
        piers.push(post(x, gnd - 0.4, y - thick, z, 0.6)); last = P[i].s;
      }
    }
  }

  // 하늘못 물가 나무 울타리
  const walksAll = data.roads.filter((r) => !r.area && r.pts.length > 1 && ['footway', 'pedestrian', 'path', 'steps', 'cycleway'].includes(r.t));
  const brEnds = data.roads.filter((r) => r.br).flatMap((r) => [r.pts[0], r.pts[r.pts.length - 1]]);
  // 보행로 상자를 2.41m 넓혀 그 밖이면 건너뛴다 (토막까지 거리 < 2.4 인 점은 그 상자 안. 답은 같다)
  const walkBox = walksAll.map((o) => { const b = polyBox(o.pts); return [b[0] - 2.41, b[1] + 2.41, b[2] - 2.41, b[3] + 2.41]; });
  const nearOther = (x, z, self) => walksAll.some((o, k) => {
    if (o === self || !inBox(walkBox[k], x, z)) return false;
    for (let i = 1; i < o.pts.length; i++) {
      const [ax, az] = o.pts[i - 1], [bx, bz] = o.pts[i], ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
      if (Math.hypot(x - ax - ex * t, z - az - ez * t) < 2.4) return true;
    }
    return false;
  });
  const pond = waters.filter((w) => w.name === '하늘못');
  // 못 bbox 를 8m 넓힌 네모: 그 밖 점은 못까지 8m 넘어 (d0 - hw < 4.5 를 못 채움, hw 는 많아야 2.5) 울타리 자리가 될 수 없다.
  // 예전엔 지도 모든 보행로의 1m 마다 못 둘레까지 거리를 네 번씩 재어 불러오기 0.15초 남짓 (결과 같음)
  const PB = [Infinity, -Infinity, Infinity, -Infinity];
  for (const w of pond) for (const [x, z] of w.pts) { PB[0] = Math.min(PB[0], x - 8); PB[1] = Math.max(PB[1], x + 8); PB[2] = Math.min(PB[2], z - 8); PB[3] = Math.max(PB[3], z + 8); }
  const nearPond = (x, z) => x >= PB[0] && x <= PB[1] && z >= PB[2] && z <= PB[3];
  for (const r of walksAll) {
    if (r.br || r.t === 'steps' || !pond.length) continue;
    if (!r.pts.some(([x, z]) => nearPond(x, z)) && !r.pts.some((q, i) => i > 0 && segBoxHit(r.pts[i - 1], q, PB))) continue;
    const hw = r.t === 'pedestrian' ? 2.5 : 1.3;
    const P = resample(r.pts, 1);
    let run = [];
    const flush = () => {
      if (run.length >= 3) {
        const Y = ([x, z]) => H(x, z);
        for (let k = 0; k < run.length; k++) {
          const [x, z] = run[k], y = Y(run[k]);
          if (k % 2 === 0 || k === run.length - 1) woodR.push(post(x, y - 0.1, y + 1.0, z, 0.12), post(x, y + 1.0, y + 1.07, z, 0.09));
          if (k === 0) continue;
          const [px, pz] = run[k - 1], py = Y(run[k - 1]);
          woodR.push(beam([px, py + 0.92, pz], [x, y + 0.92, z], 0.07, 0.09), beam([px, py + 0.18, pz], [x, y + 0.18, z], 0.06, 0.08));
          const seg = Math.hypot(x - px, z - pz), n = Math.max(1, Math.round(seg / 0.28));
          for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, sx = px + (x - px) * t, sz = pz + (z - pz) * t, sy = py + (y - py) * t; woodR.push(post(sx, sy + 0.18, sy + 0.92, sz, 0.035)); }
          const nx = -(z - pz) / seg * 0.06, nz = (x - px) / seg * 0.06;
          const pts = [[px - nx, pz - nz], [x - nx, z - nz], [x + nx, z + nz], [px + nx, pz + nz]];
          walls.push({ pts, minx: Math.min(...pts.map((q) => q[0])), maxx: Math.max(...pts.map((q) => q[0])), minz: Math.min(...pts.map((q) => q[1])), maxz: Math.max(...pts.map((q) => q[1])), top: Math.max(py, y) + 1, prop: true });
        }
      }
      run = [];
    };
    for (let i = 0; i < P.length; i++) {
      if (!nearPond(P[i].x, P[i].z)) { flush(); continue; }
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      // 물 쪽: 두 옆 가운데 물에 가까운 쪽
      const dW = (x, z) => Math.min(...pond.map((w) => (pointInPoly(x, z, w.pts) ? 0 : distPoly(x, z, w.pts))));
      const dl = dW(P[i].x + nx * 3, P[i].z + nz * 3), dr = dW(P[i].x - nx * 3, P[i].z - nz * 3);
      const sd = dl < dr ? 1 : -1, d0 = dW(P[i].x, P[i].z);
      const fx = P[i].x + nx * sd * (hw + 0.35), fz = P[i].z + nz * sd * (hw + 0.35);
      const ok = d0 - hw > 0.6 && d0 - hw < 4.5 && dW(fx, fz) > 0.3
        && !brEnds.some(([bx, bz]) => Math.hypot(bx - P[i].x, bz - P[i].z) < 3.5) && !nearOther(fx, fz, r);
      if (ok) run.push([fx, fz]); else flush();
    }
    flush();
  }
  // 물 위 갈대 덩이: 네모 안(가장자리는 성기게)에 빽빽한 잎 다발, 키 0.4 ~ 0.75m
  const slab = [], slabCol = [];
  const pondL = pond[0]?.level;
  if (pondL !== undefined) { let sd = 4242; const rr = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (const S of SLABS) {
      const c = Math.cos(S.rot), sn = Math.sin(S.rot), n = Math.round(S.w * S.d * 45);
      for (let i = 0; i < n; i++) {
        const u = (rr() - 0.5) * S.w, v = (rr() - 0.5) * S.d, edge = Math.max(Math.abs(u) / (S.w / 2), Math.abs(v) / (S.d / 2));
        if (edge > 0.75 && rr() < 0.6) continue;
        const h = (0.4 + rr() * 0.35) * (1 - 0.35 * edge), g = new THREE.ConeGeometry(0.06, h, 3);
        g.translate(0, h / 2, 0); g.rotateZ((rr() - 0.5) * 0.5); g.rotateX((rr() - 0.5) * 0.5);
        g.translate(S.x + u * c + v * sn, pondL - 0.05, S.z - u * sn + v * c); slab.push(g); slabCol.push(rr() < 0.25 ? '#a39a62' : rr() < 0.5 ? '#6f8240' : '#5d7436');
      }
    } }

  const add = (list, mat, cast = true) => {
    if (!list.length) return;
    const m = new THREE.Mesh(mergeGeometries(expandBoxRecs(list)), mat);
    m.castShadow = opts.shadows && cast; m.receiveShadow = opts.shadows; group.add(m);
  };
  const pt = plankTexture(); pt.repeat.set(1, 0.25);
  add(deckW, new THREE.MeshStandardMaterial({ map: pt, roughness: 0.85 }));
  const st = stoneTexture(); st.repeat.set(1, 0.5);
  add(deckC, new THREE.MeshStandardMaterial({ map: st, roughness: 0.9 }));
  add(woodR, new THREE.MeshStandardMaterial({ color: '#7a5537', roughness: 0.8 }));
  add(under, new THREE.MeshStandardMaterial({ color: '#4a3526', roughness: 0.9 }), false);
  add(metalR, new THREE.MeshStandardMaterial({ color: '#efefec', roughness: 0.45, metalness: 0.2 }));
  add(piers, new THREE.MeshStandardMaterial({ color: '#bdb9b1', roughness: 0.9 }));
  if (slab.length) { // 갈대 잎: 다발마다 색 (꼭짓점 색)
    const col = new THREE.Color();
    slab.forEach((g, i) => { col.set(slabCol[i]); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { a[k * 3] = col.r; a[k * 3 + 1] = col.g; a[k * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); });
    add(slab, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), false);
  }
  return { group, surfaces, walls };
}
