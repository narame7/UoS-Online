// 정문 진입로와 차량 출입 통제기 (사용자 2026-12: "입구에서 100주년 기념관 오른쪽 따라 들어가는 길이 넓어졌다 좁아지고
// 중앙 차선이 제대로 그어지지 않는다", "요금소 역할을 하는 차량 출입구"). 100주년기념관 동쪽 내려가는 길에는 통제기가 없다 (사용자).
// OSM 은 정문 로터리와 100주년기념관 앞 사이를 세 갈래(들어오는 1, 나가는 2)로 겹쳐 그려서 아스팔트가 덩어리지고 중앙선이 끊겼다.
// 근거: 위키미디어 공용 '100주년기념관.jpg' (전농관 앞 광장 위에서 북쪽을 봄).
//   로터리 쪽은 가로등과 통제기가 선 가운데 섬으로 나뉜 한 방향 차로이고, 그 동쪽은 노란 겹선 왕복 2차로이다.
//   왕복 2차로는 100주년기념관 동쪽 길(횡단보도, 노란 겹선)과 학생회관 쪽 길로 갈라진다.
// Esri z19 항공사진: 100주년기념관 동쪽 길의 아스팔트 띠 가운데가 OSM 선보다 약 2m 동쪽에 있다.
import * as THREE from 'three';
import { splitTwoSided } from './twosided.js';

const A1 = [-319.5, -62];                     // OSM 갈래가 합쳐지는 점
const UX = 0.88689, UZ = -0.46199;            // 진입로 방향 (정문에서 동북동)
const SX = -UZ, SZ = UX;                      // 남쪽 법선 (들어오는 차로 쪽)
const C = (s, o = 0) => [A1[0] + UX * s + SX * o, A1[1] + UZ * s + SZ * o];
const LANE = 3.8, ISL = 0.8, OFF = ISL + LANE / 2; // 한 방향 차로 폭, 섬 반폭, 섬 옆 차로 가운데
const S0 = -29, S1 = -4.8;                    // 섬 서쪽 끝과 동쪽 머리 (진입로 축 위 거리)
const W2 = 7;                                 // 왕복 2차로 폭 (사진: 차로 둘과 노란 겹선)

// 길 자료를 고치고, 섬과 통제기 자리를 돌려준다. 자료가 바뀌어 맞는 길이 없으면 손대지 않는다 (null)
export function planGates(data) {
  const R = data.roads, near = (p, q, d = 1.5) => Math.hypot(p[0] - q[0], p[1] - q[1]) < d;
  const find = (a, b) => R.filter((r) => !r.area && r.pts.length > 1 && ((near(r.pts[0], a) && near(r.pts.at(-1), b)) || (near(r.pts[0], b) && near(r.pts.at(-1), a))));
  const [r924] = find([-353.7, -38.7], [-338.9, -49.8]), [r917] = find([-345.8, -48.3], [-355.8, -46.4]);
  const [r288] = find([-301.7, -71.2], [-173.4, -160.2]), [r286] = find([-312, -176.7], [-301.7, -71.2]);
  const dup = [...find([-338.9, -49.8], [-319.5, -62]), ...find([-319.5, -62], [-345.8, -48.3]), ...find([-319.5, -62], [-301.7, -71.2])];
  if (!r924 || !r917 || !r288 || !r286 || dup.length < 3) return null;
  for (const r of [r924, r917, r288, r286, ...dup]) R.splice(R.indexOf(r), 1);
  const J = r288.pts[0]; // 100주년기념관 동쪽 길과 만나는 OSM 점 (교차로 모서리가 이 점으로 이어진다)
  const k = r288.pts.findIndex((p) => near(p, [-191.4, -135.4], 0.5));
  // 섬 양옆 한 방향 차로 (로터리 고리 점은 OSM 그대로), 섬 머리 동쪽에서 왕복 2차로의 제 차로로 모인다
  R.push({ t: 'service', w: LANE, oneway: true, pts: [r924.pts[0], r924.pts[1], C(S0, OFF), C(S1, OFF)] });
  R.push({ t: 'service', w: LANE, oneway: true, pts: [C(S1, -OFF), C(S0, -OFF), r917.pts.at(-1)] });
  // 왕복 2차로: 섬 머리 → 100주년 동쪽 길 갈림 → 학생회관 쪽 다음 갈림까지 (그 뒤는 OSM 폭)
  R.push({ t: 'service', w: W2, lanes: 2, pts: [C(S1), J, ...r288.pts.slice(1, k + 1)] });
  if (k > 0 && k < r288.pts.length - 1) R.push({ ...r288, pts: r288.pts.slice(k) });
  // 100주년기념관 동쪽 길: 다음 갈림(-310.4, -146.9)까지 왕복 2차로, 항공사진 아스팔트 띠에 맞춰 동쪽으로
  const j286 = r286.pts.findIndex((p) => near(p, [-310.4, -146.9], 0.5));
  const north = r286.pts.slice(0, j286 + 1), P2 = r286.pts[j286];
  const east = [P2, [-308.3, -138], [-304.7, -84], [-303.4, -76.8], J];
  R.push({ ...r286, pts: north });
  R.push({ t: 'service', w: W2, lanes: 2, pts: east });

  // 섬: 동쪽 머리는 반원, 서쪽은 로터리 차도 바깥(고리 중심에서 12.3m)까지
  const island = [];
  for (let a = -90; a <= 90; a += 22.5) { const t = a * Math.PI / 180; island.push(C(S1 + ISL * Math.cos(t), ISL * Math.sin(t))); }
  island.push(C(S0, ISL), [-351.47, -44.68], [-352.14, -46.09], C(S0, -ISL));
  // flare: 섬 머리에서 섬 옆 두 차로(폭 9.2m)가 왕복 2차로(7m)로 좁아지는 양옆 아스팔트 쐐기와 그 바깥 경계석
  const TAPER = 7, OUT = ISL + LANE;
  const flares = [1, -1].map((sg) => ({ pts: [C(S1, sg * W2 / 2), C(S1, sg * OUT), C(S1 + TAPER, sg * W2 / 2)], edge: [C(S1, sg * OUT), C(S1 + TAPER, sg * W2 / 2)], out: [sg * SX, sg * SZ] }));
  data.islands = [...(data.islands || []), { pts: island, flares }];

  // 통제기 (차단기 + 번호 인식 카메라 + 정산기). dir: 차단봉이 뻗는 쪽, up: 차가 다가오는 쪽
  const items = [];
  const U = [UX, UZ], N = [SX, SZ], neg = (v) => [-v[0], -v[1]];
  // 섬: 들어오는 차(남쪽 차로, 동쪽으로)는 섬 쪽이 운전석. 정산기 → 차단기 순서
  items.push({ kind: 'kiosk', p: C(-12.5, 0.42), face: N });
  items.push({ kind: 'barrier', p: C(-10, 0.4), dir: N, len: 3.7 });
  items.push({ kind: 'camera', p: C(-16, 0.45), face: neg(U), arm: N });
  // 나가는 차(북쪽 차로, 서쪽으로)
  items.push({ kind: 'kiosk', p: C(-11.5, -0.42), face: neg(N) });
  items.push({ kind: 'barrier', p: C(-14, -0.4), dir: neg(N), len: 3.7 });
  items.push({ kind: 'camera', p: C(-8, -0.45), face: U, arm: neg(N) });
  items.push({ kind: 'lamp', p: C(-20, 0) }, { kind: 'lamp', p: C(-6.5, 0) });
  // 100주년기념관 동쪽 내려가는 길에는 통제기가 없다 (사용자 2026-12 바로잡음)
  // 관리소 앞 남쪽 주차 통로 (폭 4.6m) 차단기: OSM 11800701972 barrier=lift_gate.
  // 카카오 로드뷰 2026-07: 노란 함이 통로 서쪽 가, 관리소 유리 부스 앞에 있다 (사진은 레포에 넣지 않는다).
  // 동쪽 일방 길의 OSM 차단기 4872695528 자리에는 같은 사진에 차단기가 없다 (빨간 자전거 띠와 차선 분리봉뿐)
  items.push({ kind: 'barrier', p: [-361.95, -16.0], dir: [1, 0], len: 4.6 });
  // 통제기 위 차양: 수치지형도 무벽건물 B001 …18758 (진입로 축 s -19.5 ~ -14.1, 섬 남쪽은 o 4.0 까지, 북쪽은 o -3.6 까지 s -15.25 에서 끊김 = 나가는 차단기 자리).
  // 차도 위라 build_campus 가 무벽건물 지붕으로 넣지 않았다. V-World 항공사진: 파란 지붕 두 쪽, 북동쪽 그림자 약 2.5m → 높이 약 4m.
  // 위키미디어 '100주년기념관.jpg'(2026-05) 왼쪽: 흰 갈빗대 친 곡면 파란 반투명 판 두 쪽, 섬 위 기둥. 판은 차로를 가로질러 둥글게 휜다
  const canopy = { panels: [{ s0: -19.5, s1: -15.25, o0: -3.6, o1: 4.0 }, { s0: -15.25, s1: -14.1, o0: 0, o1: 4.0 }], posts: [-19.1, -16.8, -14.5], h: 3.9, rise: 0.45 };
  // 나무와 시설이 섬과 통제기 위에 서지 않게
  const keep = [island, ...items.map((it) => { const [x, z] = it.p, r = it.kind === 'lamp' ? 0.6 : 0.9; return [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]]; })];
  return { items, keep, canopy };
}

export function buildGates(plan, terrain, opts) {
  const group = new THREE.Group();
  const arms = [], colliders = [];
  if (!plan) return { group, colliders, update() {}, setNight() {} };
  const shadow = (m) => { m.castShadow = opts.shadows; m.receiveShadow = opts.shadows; return m; };
  const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
  const yellow = M('#e2b11c'), dark = M('#2d3033'), steel = M('#9aa0a6', { metalness: 0.5, roughness: 0.4 }), white = M('#f1f0ea');
  const red = M('#cf3428'), glass = M('#1d2a33', { roughness: 0.15, metalness: 0.3 }), lampHead = M('#e9e6dc', { emissive: '#fff1c8', emissiveIntensity: 0 });
  const box = (w, h, d, m) => shadow(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m));
  const yawOf = (v) => Math.atan2(-v[1], v[0]); // 로컬 +x 를 v 쪽으로
  for (const it of plan.items) {
    const [x, z] = it.p, y = terrain.heightAt(x, z) + (it.lift ?? 0.2); // 섬 윗면(0.2m) 또는 길가 땅
    const g = new THREE.Group(); g.position.set(x, y, z);
    if (it.kind === 'barrier') {
      // 본체: 노란 함, 검은 뚜껑. 차단봉: 흰 바탕 빨간 띠, 바닥에서 0.95m
      g.rotation.y = yawOf(it.dir);
      const body = box(0.34, 1.02, 0.4, yellow); body.position.y = 0.51; g.add(body);
      const cap = box(0.38, 0.06, 0.44, dark); cap.position.y = 1.05; g.add(cap);
      const arm = new THREE.Group(); arm.position.set(0.2, 0.92, 0); g.add(arm);
      const n = Math.round(it.len / 0.4);
      for (let i = 0; i < n; i++) { const s = box(it.len / n, 0.075, 0.05, i % 2 ? red : white); s.position.x = (i + 0.5) * it.len / n; arm.add(s); }
      const tip = box(0.12, 0.1, 0.07, red); tip.position.x = it.len; arm.add(tip);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 12), dark); hub.rotation.x = Math.PI / 2; arm.add(hub);
      arms.push({ arm, x, z, cx: x + it.dir[0] * it.len / 2, cz: z + it.dir[1] * it.len / 2, a: 0 });
      colliders.push({ x, z, r: 0.25, h: 1.1 });
    } else if (it.kind === 'camera') {
      // 번호 인식 카메라: 기둥, 차로 쪽으로 뻗은 팔, 다가오는 차를 보는 카메라와 조명
      const pole = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.7, 10), steel)); pole.position.y = 1.35; g.add(pole);
      const head = new THREE.Group(); head.position.y = 2.6; head.rotation.y = yawOf(it.arm); g.add(head);
      const bar = box(0.7, 0.05, 0.05, steel); bar.position.x = 0.35; head.add(bar);
      const cam = new THREE.Group(); cam.position.x = 0.6; cam.rotation.y = yawOf(it.face) - yawOf(it.arm); head.add(cam);
      const housing = box(0.34, 0.14, 0.16, white); housing.position.set(0.05, -0.1, 0); cam.add(housing);
      const lens = box(0.02, 0.08, 0.1, glass); lens.position.set(0.23, -0.1, 0); cam.add(lens);
      colliders.push({ x, z, r: 0.12, h: 2.7 });
    } else if (it.kind === 'kiosk') {
      // 정산기 (요금소 몫): 회색 함, 차 쪽 화면과 카드 구멍, 작은 차양
      g.rotation.y = yawOf(it.face);
      const body = box(0.42, 1.4, 0.55, M('#d9d8d2')); body.position.y = 0.7; g.add(body);
      const screen = box(0.02, 0.32, 0.36, glass); screen.position.set(0.22, 1.08, 0); g.add(screen);
      const slot = box(0.02, 0.18, 0.3, dark); slot.position.set(0.22, 0.72, 0); g.add(slot);
      const roof = box(0.62, 0.05, 0.7, yellow); roof.position.set(0.08, 1.45, 0); g.add(roof);
      const base = box(0.6, 0.08, 0.7, M('#8f918f')); base.position.y = 0.04; g.add(base);
      colliders.push({ x, z, r: 0.3, h: 1.45 });
    } else if (it.kind === 'lamp') {
      // 섬 가로등: 기둥 하나에 양쪽 차로로 두 머리 (사진)
      const pole = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 6, 10), M('#5d6266'))); pole.position.y = 3; g.add(pole);
      g.rotation.y = yawOf([SX, SZ]);
      for (const s of [-1, 1]) {
        const arm = box(1.1, 0.06, 0.06, M('#5d6266')); arm.position.set(s * 0.55, 5.85, 0); g.add(arm);
        const hd = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), lampHead); hd.position.set(s * 1.1, 5.7, 0); g.add(hd);
      }
      colliders.push({ x, z, r: 0.15, h: 6 });
    }
    group.add(g);
  }
  // 통제기 위 곡면 차양 (planGates canopy): 차로를 가로질러 휜 파란 반투명 판, 판 위 흰 갈빗대(1m 마다)와 가장자리 보, 섬 위 기둥과 그 위 길이 보
  if (plan.canopy) {
    const K = plan.canopy, [cx0, cz0] = C((K.panels[0].s0 + K.panels[0].s1) / 2, 0), gy = terrain.heightAt(cx0, cz0) + 0.2;
    const oA = Math.min(...K.panels.map((q) => q.o0)), oB = Math.max(...K.panels.map((q) => q.o1)), oc = (oA + oB) / 2, half = (oB - oA) / 2;
    const yAt = (o) => gy + K.h + K.rise * (1 - ((o - oc) / half) ** 2);
    const P3 = (s, o, dy = 0) => { const [x, z] = C(s, o); return [x, yAt(o) + dy, z]; };
    const pos = [];
    for (const q of K.panels) {
      const n = Math.max(2, Math.ceil((q.o1 - q.o0) / 0.5));
      for (let i = 0; i < n; i++) {
        const oa = q.o0 + (q.o1 - q.o0) * i / n, ob = q.o0 + (q.o1 - q.o0) * (i + 1) / n;
        const a = P3(q.s0, oa), b = P3(q.s1, oa), c = P3(q.s1, ob), d = P3(q.s0, ob);
        pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
    }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.computeVertexNormals();
    const panel = new THREE.Mesh(pg, M('#3f7cc8', { transparent: true, opacity: 0.78, side: THREE.DoubleSide, roughness: 0.35, depthWrite: false }));
    panel.userData.noGroundCheck = true; group.add(panel); splitTwoSided(panel); // 뒷면, 앞면 둘로 (twosided.js)
    const ribM = M('#e6eaec', { roughness: 0.5 }), beamM = M('#cfd4d7', { metalness: 0.3, roughness: 0.45 });
    const tube = (pts, r, m) => { const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), Math.max(4, pts.length * 2), r, 6), m); t.userData.noGroundCheck = true; t.castShadow = opts.shadows; group.add(t); };
    for (const q of K.panels) {
      for (let s = q.s0; s <= q.s1 + 1e-6; s += Math.max(0.9, (q.s1 - q.s0) / Math.round((q.s1 - q.s0) / 1.0))) { // 갈빗대: 판을 가로지르는 호
        const arc = []; for (let i = 0; i <= 10; i++) arc.push(P3(s, q.o0 + (q.o1 - q.o0) * i / 10, 0.03)); tube(arc, 0.035, ribM);
      }
      for (const o of [q.o0, q.o1]) tube([P3(q.s0, o, -0.02), P3(q.s1, o, -0.02)], 0.06, beamM); // 가장자리 보
    }
    tube([P3(K.panels[0].s0, 0, -0.12), P3(K.panels[1].s1, 0, -0.12)], 0.11, beamM); // 섬 위 길이 보
    for (const s of K.posts) {
      const [x, z] = C(s, 0), y0 = terrain.heightAt(x, z) + 0.2, y1 = yAt(0) - 0.12;
      const post = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, y1 - y0, 12), beamM)); post.position.set(x, (y0 + y1) / 2, z); group.add(post);
      colliders.push({ x, z, r: 0.14, h: y1 - y0 });
    }
  }
  // 플레이어가 차단봉 가까이 오면 들어 올린다 (차가 지나가듯)
  const update = (t, who, cars = []) => {
    for (const A of arms) {
      const open = (who ? Math.hypot(who.x - A.cx, who.z - A.cz) < 5 : false) || cars.some((c) => Math.abs(c.x - A.cx) < 9 && Math.abs(c.z - A.cz) < 9 && Math.hypot(c.x - A.cx, c.z - A.cz) < 9); // 차가 다가오면 들린다
      const goal = open ? Math.PI * 0.47 : 0;
      A.a += (goal - A.a) * 0.08;
      A.arm.rotation.z = A.a;
    }
  };
  const setNight = (win) => { lampHead.emissiveIntensity = win * 2.2; };
  return { group, colliders, update, setNight };
}
