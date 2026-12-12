// 배봉관 앞 분수대와 대로로 내려가는 계단 (사용자 2026-12: "배봉관 앞에는 분수대가 있고 거기서도 계단으로 내려와서 대로로 가도록 연결되어 있어").
// 근거: 수치지형도 1:5000 (37705063)
//   - 기타콘크리트구조물: 남북으로 긴 물길 (15.6..20.1, z -146.7..-132.3) 과 그 남쪽 끝 수반 (16.3..20.3, z -132.7..-127.5)
//   - 계단 면 둘 (폭 4.5m): 물길 서쪽 (11.6..16.3, z -135.7..-132.6), 동쪽 (19.8..24.6, z -136.5..-132.3)
//   - 도로 경계선: 물길과 계단을 둘러싼 폭 12m 남북 광장 (x 11..25, z -148..-127.5), 북쪽은 배봉관 앞 주차장 앞 동서 보도
//   - 등고선 지형: z -140 31.9m → 대로 z -130 30.8m (1.1m 를 계단이 내려간다)
//   V-World 위성사진 z19: 물길 안이 어둡고(물), 양옆과 북쪽은 붉은 벽돌 포장, 수반은 대로 북쪽 가에 붙는다.
// 위 물길은 위 광장 높이, 수반은 대로 높이라 물길 남쪽 끝에서 수반으로 물이 떨어진다 (계단과 같은 1m 남짓).
// 물줄기(작은 분수) 여섯은 물길 가운데 줄에 둔다 (위성사진으로는 보이지 않아 대략).
import * as THREE from 'three';
import { splitTwoSided } from './twosided.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

const F = {
  up: [[15.6, -146.5], [18.9, -146.7], [20.0, -132.6], [16.3, -132.3]],   // 위 물길 (북서, 북동, 남동, 남서)
  basin: [[16.3, -132.3], [20.0, -132.6], [20.3, -127.8], [16.7, -127.5]], // 아래 수반
  flights: [ // 계단: 위 끝 선(북쪽) 두 점, 아래 끝 선(남쪽) 두 점 (서 → 동)
    { top: [[11.6, -135.5], [16.1, -135.7]], bot: [[11.8, -132.6], [16.3, -132.9]] },
    { top: [[19.8, -136.1], [24.3, -136.5]], bot: [[20.1, -132.3], [24.6, -132.8]] },
  ],
  // 광장 북쪽 끝: 붉은 벽돌은 z -153.9 까지 (항공사진 x 12 ~ 22 색: z -148 ~ -153 은 붉고(R-G +6), -154 ~ -161.5 는 회갈색(R-G -8),
  // -161.5 ~ -164.5 는 밝은 현관 앞 단). 캠퍼스맵 6번 사진 2 도 흰 돌 공 줄 너머는 회갈색 블록 포장 띠 → apron (주차장 통로가 그 위로 지난다)
  plaza: [[12.0, -127.8], [11.8, -132.6], [11.6, -135.5], [11.1, -146.8], [10.69, -153.9], [23.44, -153.9], [23.5, -148.5], [24.3, -136.5], [24.6, -132.8], [25.5, -127.8]],
  apron: [[10.69, -153.9], [23.44, -153.9], [23.4, -157.6], [22.8, -161.5], [10.4, -161.5], [10.5, -157.2]], // 동쪽 아래 모서리는 장애인 칸 빗금 앞에서 멈춘다
  landing: -140.6, // 계단 위 판 북쪽 끝 (그 북쪽은 원래 땅)
  rim: 0.3, rimUp: 0.45, rimLo: 0.4, steps: 7,
};

// 배봉관 마당 (건물 터 다지기 전에): 배봉관과 앞 주차장, 분수대 위 광장 북쪽을 물길 높이 + 0.1~0.4m 의 한 단으로.
// 등고선(5m 간격: 35m 는 배봉관 북쪽 z -218, 30m 는 대로 남쪽 z -95) 사이를 고르게 메운 땅이라 배봉관 앞이 물길보다 2m 높고
// 현관에서 분수대까지 10% 비탈이었다. 실제는 계단식: 배봉관 바로 북쪽에 2m 석축·옹벽(수치지형도 F004 …807, …965), 분수대
// 북쪽 끝에서 찍은 캠퍼스맵 6번 사진 2 는 현관 앞 사람 머리가 가까운 사람과 같은 눈높이 (앞마당이 물길 쪽보다 0.5m 안쪽으로 높다).
const BB = { x0: -10, x1: 55, z0: -200, z1: -150, front: -165, lift: 0.4, base: 0.1 };
export function gradeBaebong(terrain) {
  const { nx, step, x0, z0, h } = terrain;
  const k = (x, z) => Math.round((z - z0) / step) * nx + Math.round((x - x0) / step);
  const up = Math.max(h[k(15, -140)], h[k(20, -140)]);
  if (!(h[k(15, -175)] - up > 1 && h[k(15, -175)] - up < 3.5)) return null; // 지형이 바뀌었으면 하지 않는다
  const goal = (z) => up + BB.base + (BB.lift - BB.base) * Math.min(1, Math.max(0, (BB.z1 - z) / (BB.z1 - BB.front)));
  const set = [];
  for (let z = BB.z0 - step; z <= BB.z1; z += step) for (let x = BB.x0 - step; x <= BB.x1 + step; x += step) {
    const edge = z < BB.z0 || x < BB.x0 || x > BB.x1, g = goal(Math.max(z, BB.z0)), i = k(x, z);
    set.push([i, Math.min(h[i], edge ? (h[i] + g) / 2 : g)]); // 테두리 한 줄은 반쯤 (비탈), 높이기만 하지는 않는다
  }
  for (const [i, y] of set) h[i] = y;
  return { up, goal };
}
// 건물 터 다진 뒤: 창공관(1층이 0.75m 단 위, 남서쪽 1.5m 옹벽 …850) 서쪽 벽 앞 주차 줄(칸 끝 x 60)이 창공관 터 높이로 끌려 올라가
// 칸이 1.5m 기울었다 → x 60 격자 줄은 마당 높이로 (벽까지 남은 4.6m 띠가 비탈)
export function gradeBaebongEast(terrain, BG) {
  if (!BG) return;
  const { nx, step, x0, z0, h } = terrain;
  for (let z = -185; z <= -155; z += step) { const i = Math.round((z - z0) / step) * nx + Math.round((60 - x0) / step); h[i] = Math.min(h[i], BG.goal(z) + 0.05); }
}

// 지형 메시 전에: 계단 밑 격자 줄(z -135)을 대로 높이로 내리고, 벽돌 광장 면을 길 목록에 넣는다
export function planFountain(data, terrain) {
  const { nx, step, x0, z0, h } = terrain;
  const at = (x, z) => h[Math.round((z - z0) / step) * nx + Math.round((x - x0) / step)];
  const up = Math.max(at(15, -140), at(20, -140)), lo = (at(15, -130) + at(20, -130)) / 2;
  if (!(up - lo > 0.5 && up - lo < 2)) return null; // 지형이 바뀌었으면 하지 않는다
  for (const x of [10, 15, 20, 25]) { const k = Math.round((-135 - z0) / step) * nx + Math.round((x - x0) / step); h[k] = Math.min(h[k], lo - 0.05); }
  data.roads.push({ t: 'pedestrian', area: true, paving: 'brick', fountain: true, pts: F.plaza.map((p) => p.slice()) });
  data.roads.push({ t: 'pedestrian', area: true, paving: 'block', overRoad: true, fountain: true, pts: F.apron.map((p) => p.slice()) }); // 차도 위에 깐 블록 (차는 그대로 지난다)
  const keep = [F.up, F.basin, ...F.flights.map((f) => [f.top[0], f.top[1], f.bot[1], f.bot[0]])].map((q) => q.map((p) => p.slice()));
  keep.push([[10.5, -157.2], [23.4, -157.6], [23.5, -148.5], [11.0, -148.3]]); // 광장 북쪽 끝 (항공사진에 나무 없이 벽돌만): 가로수를 두지 않는다
  return { up, lo, keep };
}

// 볼록 사각형 띠 상자: 바닥 네 점(xz)과 높이 y0..y1
function prism(q, y0, y1) {
  const P = [...q.map(([x, z]) => [x, y0, z]), ...q.map(([x, z]) => [x, y1, z])];
  const pos = [], tri = (a, b, c) => pos.push(...P[a], ...P[b], ...P[c]);
  // 윗면, 밑면, 옆면 (q 는 위에서 볼 때 시계/반시계 어느 쪽이든: 법선은 나중에 고친다)
  tri(4, 6, 5); tri(4, 7, 6); tri(0, 1, 2); tri(0, 2, 3);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(i, j, j + 4); tri(i, j + 4, i + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // 감김 방향: 윗면 첫 삼각형 법선이 아래를 보면 모두 뒤집는다
  const a = new THREE.Vector3(...P[4]), b = new THREE.Vector3(...P[6]), c = new THREE.Vector3(...P[5]);
  if (b.clone().sub(a).cross(c.clone().sub(a)).y < 0) { const p = g.attributes.position; for (let t = 0; t < p.count; t += 3) { for (const k of [0, 1, 2]) { const tmp = p.getComponent(t + 1, k); p.setComponent(t + 1, k, p.getComponent(t + 2, k)); p.setComponent(t + 2, k, tmp); } } }
  g.computeVertexNormals();
  return g;
}
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// 사각형 q 의 변 i→i+1 을 안쪽으로 d 만큼 들인 띠 (테두리 돌)
function rimQuad(q, i, d) {
  const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4], e = q[(i + 3) % 4];
  const L = (p, r) => Math.hypot(r[0] - p[0], r[1] - p[1]);
  return [a, b, lerp2(b, c, d / L(b, c)), lerp2(a, e, d / L(a, e))];
}

export function buildFountain(FP, terrain, opts = {}) {
  const group = new THREE.Group(), surfaces = [], colliders = [], props = [];
  if (!FP) return { group, surfaces, colliders, props, update: () => {}, setNight: () => {} };
  const H = (x, z) => terrain.heightAt(x, z), { up, lo } = FP;
  const stone = [], granite = [], floor = [], brick = [];
  const bbox = (q) => ({ minx: Math.min(...q.map((p) => p[0])), maxx: Math.max(...q.map((p) => p[0])), minz: Math.min(...q.map((p) => p[1])), maxz: Math.max(...q.map((p) => p[1])) });
  const lowUnder = (q) => { let m = Infinity; for (const p of q) m = Math.min(m, H(...p)); for (let i = 0; i < 4; i++) m = Math.min(m, H(...lerp2(q[i], q[(i + 1) % 4], 0.5))); return m; };
  const hiUnder = (q) => { let m = -Infinity; for (let s = 0; s <= 4; s++) for (let t = 0; t <= 4; t++) m = Math.max(m, H(...lerp2(lerp2(q[0], q[1], s / 4), lerp2(q[3], q[2], s / 4), t / 4))); return m; };
  // 계단: 위 판(북쪽 끝 ~ 계단 위 선) + 단 7개. 윗면은 걸을 수 있는 면 (볼록 사각형 면: e 틀 대신 pts 로 surfaceHeight 를 쓰는 대신 축 정렬 틀)
  for (const f of F.flights) {
    const [tA, tB] = f.top, [bA, bB] = f.bot;
    const land = [[tA[0], F.landing], [tB[0], F.landing], tB, tA];
    const g = { lo: lowUnder(land) }, top = Math.max(up, hiUnder(land) + 0.04) + 0.03;
    stone.push(prism(land, g.lo - 0.4, top));
    brick.push(prism(land, top - 0.01, top + 0.015)); // 위 판 윗면은 둘레 광장과 같은 붉은 벽돌 (위성사진: 계단만 밝은 돌)
    addSurf(surfaces, land, top + 0.015);
    for (let k = 0; k < F.steps; k++) {
      const s0 = k / F.steps, s1 = (k + 1) / F.steps;
      const q = [lerp2(tA, bA, s0), lerp2(tB, bB, s0), lerp2(tB, bB, s1), lerp2(tA, bA, s1)];
      const y = Math.max(up - (up - lo) * (k + 1) / (F.steps + 1), hiUnder(q) + 0.04) + 0.03;
      stone.push(prism(q, lowUnder(q) - 0.4, y));
      addSurf(surfaces, q, y);
    }
  }
  // 물길과 수반: 테두리 돌(30cm), 물 바닥(어두운 돌), 물
  const pools = [{ q: F.up, rimTop: up + F.rimUp, base: Math.min(lo, lowUnder(F.up)) - 0.3 }, { q: F.basin, rimTop: lo + F.rimLo, base: lowUnder(F.basin) - 0.3 }];
  const waters = [];
  for (const P of pools) {
    for (let i = 0; i < 4; i++) granite.push(prism(rimQuad(P.q, i, F.rim), P.base, P.rimTop));
    floor.push(prism(P.q, P.base, P.rimTop - 0.45));
    waters.push({ q: P.q, y: P.rimTop - 0.1 });
    colliders.push({ pts: P.q.map((p) => p.slice()), ...bbox(P.q), top: P.rimTop + 0.6 });
  }
  const mk = (list, mat, name, shadow = true) => {
    const m = new THREE.Mesh(mergeGeometries(list), mat);
    m.castShadow = !!opts.shadows && shadow; m.receiveShadow = !!opts.shadows; m.name = name; m.userData.noGroundCheck = true;
    group.add(m); return m;
  };
  mk(stone, new THREE.MeshStandardMaterial({ color: '#c3bfb5', roughness: 0.85 }), '계단');
  mk(granite, new THREE.MeshStandardMaterial({ color: '#b4b0a8', roughness: 0.6 }), '테두리');
  mk(floor, new THREE.MeshStandardMaterial({ color: '#3f4f55', roughness: 0.9 }), '물바닥', false);
  {
    const m = mk(brick, new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9 }), '위판벽돌', false);
    // 윗면 uv: 월드 xz (벽돌 한 장 무늬 1.2m)
    const p = m.geometry.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 1.2; uv[i * 2 + 1] = p.getZ(i) / 1.2; }
    m.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const water = new THREE.MeshStandardMaterial({ color: '#5b8e98', roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0.82 });
  for (const w of waters) {
    const shape = new THREE.Shape(w.q.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, water); m.position.y = w.y; m.receiveShadow = !!opts.shadows; m.name = '분수물'; m.userData.noGroundCheck = true;
    group.add(m);
  }
  // 떨어지는 물: 위 물길 남쪽 끝에서 수반 물 위까지 흰 물막 (무늬가 아래로 흐른다)
  const [c, g2] = (() => { const cv = document.createElement('canvas'); cv.width = 16; cv.height = 64; return [cv, cv.getContext('2d')]; })();
  g2.fillStyle = 'rgba(235,245,250,0.55)'; g2.fillRect(0, 0, 16, 64);
  for (let i = 0; i < 14; i++) { g2.fillStyle = `rgba(255,255,255,${0.3 + (i % 3) * 0.2})`; g2.fillRect((i * 5) % 16, (i * 23) % 64, 2, 18); }
  const fallTex = new THREE.CanvasTexture(c); fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping; fallTex.repeat.set(4, 1.2);
  const fallMat = new THREE.MeshStandardMaterial({ map: fallTex, transparent: true, opacity: 0.85, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false });
  {
    const a = lerp2(F.up[3], F.up[2], 0.08), b = lerp2(F.up[3], F.up[2], 0.92), yT = up + F.rimUp - 0.12, yB = lo + F.rimLo - 0.1;
    const nz = 0.06; // 테두리 바깥으로 조금
    const pos = [a[0], yT, a[1] + nz, b[0], yT, b[1] + nz, b[0], yB, b[1] + nz + 0.18, a[0], yB, a[1] + nz + 0.18];
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); gg.setIndex([0, 1, 2, 0, 2, 3]); gg.computeVertexNormals();
    const m = new THREE.Mesh(gg, fallMat); m.name = '떨어지는물'; m.userData.noGroundCheck = true; group.add(m); splitTwoSided(m); // 뒷면, 앞면 둘로 (twosided.js)
  }
  // 물줄기: 물길 가운데 줄에 여섯
  const jetMat = new THREE.MeshStandardMaterial({ color: '#eef6f8', transparent: true, opacity: 0.55, roughness: 0.2, depthWrite: false });
  const jetGeo = new THREE.CylinderGeometry(0.035, 0.11, 1, 10, 1, true); jetGeo.translate(0, 0.5, 0);
  const jets = [];
  for (let i = 0; i < 6; i++) {
    const t = 0.12 + 0.76 * i / 5, p = lerp2(lerp2(F.up[0], F.up[1], 0.5), lerp2(F.up[3], F.up[2], 0.5), t);
    const m = new THREE.Mesh(jetGeo, jetMat); m.position.set(p[0], up + F.rimUp - 0.1, p[1]); m.name = '물줄기'; m.userData.noGroundCheck = true;
    group.add(m); jets.push(m);
  }
  // 배봉관 현관 앞 흰 돌 공 다섯 (차막이). 근거: 캠퍼스맵 6번 사진 2 — 분수대 쪽 벽돌 광장 북쪽 끝 가까이에 현관을 향해 한 줄,
  // 네 개가 보이고 다섯째는 사진 왼쪽 사람 뒤. 지름은 곁의 사람 키와 견주어 약 0.55m. 줄 자리는 항공사진의 밝은 띠(건물 앞면과
  // 나란히 x 12 ~ 22, z -153.8 ~ -154.5)이고, 사진 속 사람 크기로 잰 거리(현관까지가 공까지의 1.7배)와도 맞다
  {
    const R = 0.275, ballGeo = new THREE.SphereGeometry(R, 20, 14), ballMat = new THREE.MeshStandardMaterial({ color: '#ecebe5', roughness: 0.75 });
    for (let i = 0; i < 5; i++) {
      const x = 12.0 + i * 2.6, z = -153.9 - (x - 13.5) * 0.07, y = H(x, z) + R - 0.03;
      const m = new THREE.Mesh(ballGeo, ballMat); m.position.set(x, y, z); m.castShadow = !!opts.shadows; m.receiveShadow = !!opts.shadows; m.name = '돌공차막이'; m.userData.noGroundCheck = true;
      group.add(m);
      const q = [[x - R, z - R], [x + R, z - R], [x + R, z + R], [x - R, z + R]];
      colliders.push({ pts: q, minx: x - R, maxx: x + R, minz: z - R, maxz: z + R, top: y + R });
    }
  }
  // 배봉관 현관 앞 태양광 가로등 넷. 근거: 캠퍼스맵 6번 사진 2 (분수대 북쪽 끝에서 현관을 봄) — 현관 앞 보도 양쪽 가에 둘씩,
  // 붉은 갈색 네모 기둥, 4m 높이에서 보도 가운데 쪽으로 뻗은 팔 끝에 어두운 등머리, 꼭대기에 남쪽을 보고 비스듬히 누운 태양광 판 두 장.
  // 자리: 사진의 공 간격(2.6m, 32px)으로 잡은 초점 거리와 판 크기 비(앞 둘이 뒤 둘보다 1.5배 크다)로 잰 거리 — 앞 둘은 공 줄 양 끝 바깥
  // (공 줄 가운데에서 공 간격의 2.9배 = 7.4m, z -154.6, 동쪽 것은 화단 가), 뒤 둘은 블록 포장 띠 북쪽 끝 (z -161) 양쪽 가 (항공사진 블록 띠 x 10.5 ~ 23.4)
  const lampHeads = new THREE.MeshStandardMaterial({ color: '#3a3d40', emissive: '#ffe6bd', emissiveIntensity: 0, roughness: 0.5 });
  {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#a2552f', roughness: 0.7 }), armMat = new THREE.MeshStandardMaterial({ color: '#4a4c4e', roughness: 0.6 });
    const panelMat = new THREE.MeshStandardMaterial({ color: '#1f2f52', roughness: 0.35, metalness: 0.3 }), frameMat = new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.5 });
    const poles = [], arms = [], heads = [], panels = [], frames = [];
    const box = (list, w, h, d, x, y, z, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); g.translate(x, y, z); list.push(g); };
    for (const [x, z, side] of [[9.9, -154.6, 1], [10.5, -161.0, 1], [23.3, -161.0, -1], [24.5, -154.6, -1]]) {
      const y = H(x, z), top = 4.45;
      box(poles, 0.2, top, 0.2, x, y + top / 2, z);
      box(arms, 1.0, 0.07, 0.07, x + side * 0.55, y + 4.0, z);                // 보도 쪽으로 뻗은 팔
      box(heads, 0.55, 0.1, 0.24, x + side * 1.05, y + 3.94, z);              // 등머리
      box(arms, 0.08, 0.3, 0.08, x, y + top + 0.12, z);                       // 판 받침
      box(arms, 1.75, 0.05, 0.05, x, y + top + 0.27, z);
      const rad55 = (55 * Math.PI) / 180; // 사진에서 판 앞면이 땅에서도 보일 만큼 가파르다
      for (const dx of [-0.44, 0.44]) {                                       // 판 두 장: 남쪽(+z)을 보고 55도
        box(panels, 0.82, 0.03, 0.55, x + dx, y + top + 0.4, z, rad55);
        box(frames, 0.86, 0.02, 0.59, x + dx, y + top + 0.385, z, rad55);
      }
      const q = [[x - 0.12, z - 0.12], [x + 0.12, z - 0.12], [x + 0.12, z + 0.12], [x - 0.12, z + 0.12]];
      colliders.push({ pts: q, minx: x - 0.12, maxx: x + 0.12, minz: z - 0.12, maxz: z + 0.12, top: y + top });
    }
    for (const [list, mat] of [[poles, poleMat], [arms, armMat], [heads, lampHeads], [panels, panelMat], [frames, frameMat]]) {
      const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = !!opts.shadows; m.receiveShadow = !!opts.shadows; m.name = '태양광가로등'; m.userData.noGroundCheck = true;
      group.add(m);
    }
  }
  const update = (t) => {
    fallTex.offset.y = (t * 1.6) % 1;
    jets.forEach((m, i) => { m.scale.y = 0.75 + 0.3 * Math.sin(t * 1.7 + i * 1.1); });
  };
  const setNight = (win) => { lampHeads.emissiveIntensity = win * 2.2; };
  return { group, surfaces, colliders, props, update, setNight };
}

// 걸을 수 있는 면: 사각형 q (위에서 본 볼록 사각형)를 감싸는 틀 — 계단 면은 거의 축 정렬이라 q 의 첫 변 방향 틀로 쓴다
function addSurf(surfaces, q, y) {
  const [a, b, , d] = q, L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -tz, nz = tx;
  const loc = (p) => [(p[0] - a[0]) * tx + (p[1] - a[1]) * tz, (p[0] - a[0]) * nx + (p[1] - a[1]) * nz];
  const us = q.map((p) => loc(p)[0]), vs = q.map((p) => loc(p)[1]);
  surfaces.push({ e: { x: a[0], z: a[1], tx, tz, nx, nz }, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs), y,
    minx: Math.min(...q.map((p) => p[0])), maxx: Math.max(...q.map((p) => p[0])), minz: Math.min(...q.map((p) => p[1])), maxz: Math.max(...q.map((p) => p[1])) });
  void d;
}

// 붉은 벽돌 헤링본 (길 그림 paths.js 벽돌 포장과 비슷한 색): 1.2m 한 장, 벽돌 20x10cm
function brickTexture() {
  const N = 240, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'); let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.fillStyle = '#7d4c3f'; g.fillRect(0, 0, N, N);
  const u = N / 12; // 10cm
  for (let y = -2; y < 14; y++) for (let x = -2; x < 14; x += 2) {
    const ox = (x + y) % 4 === 0;
    const l = 0.9 + r() * 0.2, col = `rgb(${Math.round(173 * l)},${Math.round(111 * l)},${Math.round(92 * l)})`;
    g.fillStyle = col;
    if (ox) g.fillRect(x * u + 1, y * u + 1, 2 * u - 2, u - 2); else g.fillRect(x * u + 1, y * u + 1, u - 2, 2 * u - 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
