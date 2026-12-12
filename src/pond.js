// 하늘못 물가 꾸미기: 자연석으로 쌓은 물가, 철쭉을 심은 돌섬, 물가 철쭉 무더기, 수양버들, 수양벚나무, 메타세쿼이아, 물 위 흰 원반.
// 근거: 학교 사진(철쭉 핀 하늘못, 돌로 두른 섬, 물가 나무 울타리 옆 철쭉과 수양버들, 노천극장 앞 메타세쿼이아)과
// Esri z19 항공사진(섬은 동쪽 물가 가까이 남북으로 긴 밝은 덩어리, 약 (195, -116)).
import * as THREE from 'three';
import { splitTwoSided } from './twosided.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

export const POND = '하늘못';
// 섬: 동쪽 물가와 2~3m 물길을 두고 남북으로 길다
const ISLAND = { x: 195, z: -116.5, rx: 2.3, rz: 4.6, rot: 0.12, top: 0.32 };
// 노천극장 앞(못 동쪽) 메타세쿼이아 줄, 물가 수양버들 자리
const METAS = [[204.5, -123.5], [206, -117], [205.5, -110.5], [203.5, -104.5]];
const WILLOWS = [[168, -116], [169, -97.5], [165.5, -76], [199.5, -66]];
// 서쪽 길가 울타리 안 벚나무 두 그루 (하나는 수양벚나무): 서울시 미디어허브 2026년 4월 사진
const CHERRIES = [['wcherry', [[165.5, -87]]], ['cherry', [[165, -63]]]];
// 물 위 흰 원반 (사진마다 보이는 작은 부유물). 하늘못 동전 던지기의 과녁도 된다 (story_wish.js)
export const FLOATS = [[186, -111], [182, -74]];
// 북쪽 끝 물가 돌벽: 서울시 미디어허브 2026년 4월 사진(벚꽃, 섬 남쪽 끝에서 북쪽을 봄)에서 왼쪽 먼 물가는 둥근 돌 줄이 아니라
// 납작하게 다듬은 자연석을 두세 켜 쌓은 벽(물 위 0.5 ~ 0.8m)이고 위에 관목. 오른쪽 섬 옆 좁은 물길 가는 흙 비탈.
// 둘레 중 이 자리(z < zMax, x0 ~ x1)의 큰 돌 줄을 쌓은 벽으로 바꾼다. 벽 높이는 뒤 땅(물가에서 1.2m)에 맞춰 두 켜나 세 켜
const NWALL = { zMax: -125.0, x0: 172.0, x1: 196.5 };
// 섬 동쪽 좁은 물길의 동쪽 가: 같은 사진(동쪽 물가 울타리 옆에서 북쪽을 봄)은 둥근 돌이 아니라 물 위로 비스듬한 밝은 콘크리트 턱(이끼),
// 그 위는 철쭉 심은 흙 비탈과 나무 울타리. NWALL 동쪽 끝(x 196.5)부터 섬 남쪽 끝 너머(z -108)까지
const ELIP = { x0: 196.5, z0: -125.0, z1: -108.0 };

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const area = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length]; a += x0 * z1 - x1 * z0; } return a / 2; };

// 다각형 둘레를 step 마다: { x, z, nx, nz (바깥쪽), s (둘레 거리) }
function* rim(pts, step, phase = 0) {
  const out = area(pts) > 0 ? 1 : -1; // 신발끈 넓이가 양수면 (dz, -dx) 가 바깥쪽
  let acc = phase;
  for (let i = 0; i < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length], L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 1e-6) continue;
    const nx = (z1 - z0) / L * out, nz = -(x1 - x0) / L * out;
    for (let t = acc; t < L; t += step) yield { x: x0 + (x1 - x0) * t / L, z: z0 + (z1 - z0) * t / L, nx, nz };
    acc = (acc - L) % step; if (acc < 0) acc += step;
  }
}

export function islandPts() {
  const I = ISLAND, out = [], c = Math.cos(I.rot), s = Math.sin(I.rot);
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2, w = 1 + 0.08 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5);
    const lx = Math.cos(a) * I.rx * w, lz = Math.sin(a) * I.rz * w;
    out.push([I.x + lx * c - lz * s, I.z + lx * s + lz * c]);
  }
  return out;
}

// 심을 것: { trees, shrubs } (landscape.plan 의 간격, 길 가림과 같이 쓴다)
// ctx: { mask, isBlocked, sp, nearLandmark }
export function planPond(water, ctx) {
  const r = rng(515), trees = [], shrubs = [];
  const { mask, isBlocked, sp, nearLandmark } = ctx;
  const free = (x, z, pad, rad) => !mask.on(x, z, pad) && !isBlocked(x, z, pad + 0.3) && !nearLandmark(x, z) && sp.ok(x, z, rad);
  // 섬 위 철쭉: 빈틈없이 덮는다
  const isl = islandPts(), y = water.level + ISLAND.top;
  for (let i = -3; i <= 3; i++) for (let j = -5; j <= 5; j++) {
    const lx = i * 0.95 + (j % 2) * 0.45, lz = j * 0.95;
    if ((lx / (ISLAND.rx - 0.55)) ** 2 + (lz / (ISLAND.rz - 0.55)) ** 2 > 1) continue;
    const c = Math.cos(ISLAND.rot), s = Math.sin(ISLAND.rot);
    shrubs.push({ sp: 'azalea', x: ISLAND.x + lx * c - lz * s, z: ISLAND.z + lx * s + lz * c, y: y - 0.12, s: 0.85 + r() * 0.35 });
  }
  sp.add(ISLAND.x, ISLAND.z, ISLAND.rz);
  // 메타세쿼이아, 수양버들 (자리가 막혔으면 조금 옮겨 본다)
  const plant = (name, list, s0, rad) => {
    for (const [x0, z0] of list) {
      for (const [dx, dz] of [[0, 0], ...[1.2, 2.2, 3.2].flatMap((d) => [...Array(8)].map((_, k) => [Math.cos(k * 0.785) * d, Math.sin(k * 0.785) * d]))]) {
        const x = x0 + dx, z = z0 + dz;
        if (!free(x, z, 0.8, rad)) continue;
        trees.push({ sp: name, x, z, s: s0 + r() * 0.15, rot: r() * Math.PI * 2 }); sp.add(x, z, rad);
        break;
      }
    }
  };
  plant('meta', METAS, 1.0, 1.4);
  plant('willow', WILLOWS, 1.0, 2.2);
  for (const [name, list] of CHERRIES) plant(name, list, 1.0, 1.8);
  // 물가 철쭉 무더기: 물가에서 1~3.5m 띠에 무리 지어 (무리 사이는 비운다)
  let s = 0;
  for (const p of rim(water.pts, 1.15)) {
    s += 1.15;
    const g = Math.sin(s * 0.19) + 0.8 * Math.sin(s * 0.071 + 1.7);
    if (g < -0.35) continue;
    for (const off of [1.15, 2.2, 3.2]) {
      if (off > 2.5 && g < 0.6) continue;
      const x = p.x + p.nx * off + (r() - 0.5) * 0.5, z = p.z + p.nz * off + (r() - 0.5) * 0.5;
      if (!free(x, z, 0.35, 0.75)) continue;
      shrubs.push({ sp: 'azalea', x, z, s: 0.95 + r() * 0.5 }); sp.add(x, z, 0.75);
    }
  }
  return { trees, shrubs };
}

// 울퉁불퉁한 돌 (같은 방향 정점은 같은 높낮이)
export function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(0.5, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const h = Math.sin(x * 41.3 + y * 17.1 + z * 29.7 + seed * 3.1) * 43758.5453, k = 0.8 + 0.35 * (h - Math.floor(h));
    p.setXYZ(i, x * k * 1.15, y * k * (y > 0 ? 0.8 : 1), z * k);
  }
  g.computeVertexNormals();
  return g;
}

// 물가 돌과 섬
export function buildPond(water, terrain, opts) {
  const group = new THREE.Group(), r = rng(808);
  const rocks = [];
  const L = water.level;
  // 물가: 물 쪽으로 조금 들어간 큰 돌 줄 (수면 가장자리와 물가 흙을 덮는다), 바깥쪽에 드문드문 작은 돌
  for (const p of rim(water.pts, 0.72)) {
    const sx = 0.75 + r() * 0.45;
    rocks.push({ x: p.x - p.nx * 0.12, z: p.z - p.nz * 0.12, y: L - 0.22 + r() * 0.12, sx, sy: 1.0 + r() * 0.35, sz: 0.7 + r() * 0.3, rot: Math.atan2(p.nx, p.nz) + (r() - 0.5) * 0.8 });
    if (r() < 0.4) {
      const o = 0.5 + r() * 0.3, x = p.x + p.nx * o, z = p.z + p.nz * o;
      rocks.push({ x, z, y: Math.max(L, terrain.heightAt(x, z)) - 0.05, sx: 0.4 + r() * 0.25, sy: 0.4 + r() * 0.2, sz: 0.4 + r() * 0.2, rot: r() * 6.28 });
    }
  }
  // 물가 나무 데크 옹벽 자리(opts.pondSkip)에는 돌을 두지 않는다
  const inPoly = (x, z, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > z) !== (q[j][1] > z) && x < (q[j][0] - q[i][0]) * (z - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
  for (let k = rocks.length - 1; k >= 0; k--) if ((opts.pondSkip || []).some((q) => inPoly(rocks[k].x, rocks[k].z, q))) rocks.splice(k, 1);
  const inWall = (x, z) => z < NWALL.zMax && x > NWALL.x0 && x < NWALL.x1;
  const inLip = (x, z) => x > ELIP.x0 && z > ELIP.z0 && z < ELIP.z1;
  for (let k = rocks.length - 1; k >= 0; k--) if (inWall(rocks[k].x, rocks[k].z) || (inLip(rocks[k].x, rocks[k].z) && Math.hypot(rocks[k].x - ISLAND.x, rocks[k].z - ISLAND.z) > 3.4)) rocks.splice(k, 1);
  // 쌓은 돌: 켜마다 반 장씩 엇갈려 놓는다 (따로 난수: 다른 돌 자리·빛은 그대로)
  const wr = rng(4242), stones = [];
  const lips = [];
  for (const p of rim(water.pts, 0.8)) if (inLip(p.x, p.z)) lips.push({ x: p.x - p.nx * 0.05, z: p.z - p.nz * 0.05, rot: Math.atan2(p.nx, p.nz) });
  for (const p of rim(water.pts, 0.85)) {
    if (!inWall(p.x, p.z) || (opts.pondSkip || []).some((q) => inPoly(p.x, p.z, q))) continue;
    const back = terrain.heightAt(p.x + p.nx * 1.2, p.z + p.nz * 1.2);
    const H = Math.min(0.8, Math.max(0.45, back - L + 0.08)), n = H > 0.62 ? 3 : 2, ch = (H + 0.12) / n;
    const tx = -p.nz, tz = p.nx, rot = Math.atan2(p.nx, p.nz);
    for (let k = 0; k < n; k++) {
      const off = (k % 2) * 0.42 - 0.21 + (wr() - 0.5) * 0.08;
      stones.push({ x: p.x + tx * off - p.nx * 0.08, z: p.z + tz * off - p.nz * 0.08, y: L - 0.12 + k * ch + ch / 2,
        sx: 0.8 + wr() * 0.18, sy: ch * (0.9 + wr() * 0.06), sz: 0.5 + wr() * 0.12, rot: rot + (wr() - 0.5) * 0.06 });
    }
  }

  // 섬 둘레 돌 (사진: 납작한 돌을 한두 켜 쌓았다)
  const isl = islandPts();
  for (const p of rim(isl, 0.62)) {
    rocks.push({ x: p.x, z: p.z, y: L + ISLAND.top - 0.32 + r() * 0.06, sx: 0.65 + r() * 0.3, sy: 0.7 + r() * 0.2, sz: 0.55 + r() * 0.2, rot: Math.atan2(p.nx, p.nz) + (r() - 0.5) * 0.6 });
  }
  const geos = [rockGeo(1), rockGeo(2), rockGeo(3)];
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  geos.forEach((geo, gi) => {
    const list = rocks.filter((_, i) => i % 3 === gi);
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((o, i) => {
      q.setFromAxisAngle(up, o.rot); sc.set(o.sx, o.sy, o.sz); pv.set(o.x, o.y, o.z);
      m4.compose(pv, q, sc); mesh.setMatrixAt(i, m4);
      // 화강암 회색에서 이끼 낀 누런 회색까지 (선형 색 공간이라 낮게 잡는다)
      const v = 0.13 + r() * 0.1, warm = r() * 0.025, moss = r() < 0.25 ? 0.02 : 0;
      col.setRGB(v + warm, v + warm * 0.7 + moss, v - 0.005); mesh.setColorAt(i, col);
    });
    mesh.castShadow = mesh.receiveShadow = opts.shadows;
    group.add(mesh);
  });
  // 쌓은 돌벽: 모서리를 조금 흐트린 상자, 밝은 화강석 회색
  if (stones.length) {
    const sg = new THREE.BoxGeometry(1, 1, 1, 2, 1, 1), sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), hh = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5453, j = (hh - Math.floor(hh)) - 0.5;
      sp.setXYZ(i, x * (1 - 0.06 * Math.abs(j)), y * (1 + 0.08 * j), z + (z > 0 ? 0.05 * j : 0));
    }
    sg.computeVertexNormals();
    const sm = new THREE.InstancedMesh(sg, mat, stones.length);
    stones.forEach((o, i) => {
      q.setFromAxisAngle(up, o.rot); sc.set(o.sx, o.sy, o.sz); pv.set(o.x, o.y, o.z);
      m4.compose(pv, q, sc); sm.setMatrixAt(i, m4);
      const v = 0.24 + wr() * 0.1, warm = wr() * 0.03, moss = wr() < 0.15 ? 0.02 : 0;
      col.setRGB(v + warm, v + warm * 0.75 + moss, v - 0.01); sm.setColorAt(i, col);
    });
    sm.castShadow = sm.receiveShadow = opts.shadows;
    group.add(sm);
  }
  // 콘크리트 턱: 물 쪽으로 기운 판 (위 끝이 물 위 0.2m, 물가 흙 쪽으로 0.45m)
  if (lips.length) {
    const lg = new THREE.BoxGeometry(0.9, 0.08, 0.55).translate(0, 0, 0.1).rotateX(-0.42);
    const lm = new THREE.InstancedMesh(lg, mat, lips.length);
    lips.forEach((o, i) => {
      q.setFromAxisAngle(up, o.rot); sc.set(1, 1, 1); pv.set(o.x, L + 0.06, o.z);
      m4.compose(pv, q, sc); lm.setMatrixAt(i, m4);
      const v = 0.19 + wr() * 0.04; col.setRGB(v - 0.025, v + 0.005, v - 0.045); lm.setColorAt(i, col); // 이끼 낀 회녹색
    });
    lm.castShadow = lm.receiveShadow = opts.shadows;
    group.add(lm);
  }
  // 물 위 흰 원반
  const fl = new THREE.CylinderGeometry(0.5, 0.56, 0.16, 20);
  const flMat = new THREE.MeshStandardMaterial({ color: '#f2f1ec', roughness: 0.5 });
  for (const [x, z] of FLOATS) { const m = new THREE.Mesh(fl, flMat); m.position.set(x, L + 0.03, z); m.castShadow = opts.shadows; group.add(m); }
  // 남쪽 원반은 분수: 학교 웹진 '서울인세계인' 캠퍼스 투어 하늘못 사진(철쭉 철, 섬 남쪽에서 다리 쪽을 봄)에서 다리 앞 물 한가운데 원반에서
  // 물줄기가 원반 지름의 2.3배 남짓(약 2.4m) 솟아 종 모양으로 퍼져 내린다 (아래 폭 약 3m). 가운데 물기둥 + 퍼지는 물막 + 물 위 물보라 고리
  {
    const [x, z] = FLOATS[0], wm = new THREE.MeshStandardMaterial({ color: '#eef6f8', transparent: true, opacity: 0.5, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide });
    const jet = new THREE.CylinderGeometry(0.05, 0.1, 2.4, 10, 1, true); jet.translate(x, L + 0.1 + 1.2, z);
    const prof = [[0.08, 2.5], [0.4, 2.42], [0.8, 2.15], [1.15, 1.65], [1.4, 1.0], [1.55, 0.35], [1.6, 0.05]].map(([r, y]) => new THREE.Vector2(r, y));
    const bell = new THREE.LatheGeometry(prof, 24); bell.translate(x, L, z);
    const bm = wm.clone(); bm.opacity = 0.1;
    const ring = new THREE.RingGeometry(0.6, 1.8, 28); ring.rotateX(-Math.PI / 2); ring.translate(x, L + 0.04, z);
    const rm = wm.clone(); rm.opacity = 0.35;
    const arcs = []; // 꼭대기에서 바깥으로 휘어 떨어지는 가는 물줄기들
    for (let i = 0; i < 20; i++) {
      const t = (i / 20) * Math.PI * 2 + 0.13 * (i % 3), R = 1.35 + 0.25 * ((i * 7) % 5) / 4, dx = Math.cos(t), dz = Math.sin(t);
      const pts = [0, 0.25, 0.5, 0.75, 1].map((u) => new THREE.Vector3(x + dx * R * u, L + 2.45 + 0.25 * Math.sin(u * Math.PI * 0.6) - 2.45 * u * u, z + dz * R * u));
      arcs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.035, 5, false));
    }
    const am = wm.clone(); am.opacity = 0.55;
    for (const [g, m] of [[jet, wm], [bell, bm], [ring, rm], [mergeGeometries(arcs), am]]) { const o = new THREE.Mesh(g, m); o.name = '하늘못분수'; o.userData.noGroundCheck = true; group.add(o); splitTwoSided(o); }
  }
  // 섬 흙 (철쭉 밑)
  const shape = new THREE.Shape(isl.map(([x, z]) => new THREE.Vector2(x, -z)));
  const top = new THREE.ShapeGeometry(shape); top.rotateX(-Math.PI / 2); top.translate(0, L + ISLAND.top - 0.04, 0);
  const soil = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ color: '#4d4232', roughness: 1 }));
  soil.receiveShadow = opts.shadows;
  group.add(soil);
  return { group, rockCount: rocks.length };
}
