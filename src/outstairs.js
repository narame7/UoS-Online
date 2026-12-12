// 바깥 계단: 땅에서 건물 받침 지붕(위층 마당) 높이로 곧게 오르는 넓은 계단, 위 끝 층계참, 그 옆 보행 데크.
// 100주년기념관 동쪽 (사용자 2026-12: "오른쪽은 건물이 아니라 그 위층으로 연결되는 외부 계단"):
//   학교 캠퍼스맵 37번 사진 1 (정문 쪽 높은 곳에서 북쪽): 동쪽 길 횡단보도 옆에서 북쪽으로 받침 지붕까지 곧게 오르는 계단,
//   바깥(동쪽)은 계단 따라 비스듬한 흰 옆벽 위 금속 난간. 사진 2: 위에서 북쪽으로 검은 난간 데크가 이어진다.
//   수치지형도 37705063 계단 면 C039 …000148 (폭 7.8m) (-324.2,-94.8)(-316.6,-95.3)(-315.4,-79.0)(-323.1,-78.5),
//   그 동쪽·북쪽 콘크리트 구조물 G003 …000469 (x -316.5..-312.5, z -114..-82) = 데크.
// 높이: 아래 끝은 땅, 위 끝은 건물 받침(OSM 원래 건물, id > 0) 지붕. 열린 가장자리에는 얇은 충돌 벽을 두어
// 떨어지거나 옆·아래에서 들어오지 않게 한다 (걸을 수 있는 면은 높이만 보고 고르기 때문).
import * as THREE from 'three';
import { splitTwoSided } from './twosided.js';
import { brickTexture } from './stuhall.js';

export const OUT_STAIRS = [
  {
    name: '100주년기념관 동쪽 바깥 계단', building: '100주년 기념관',
    a: [-319.25, -78.75], b: [-320.4, -95.05], w: 7.7, // 아래 끝 가운데, 위 끝 가운데(건물 면), 폭
    wall: 1, landing: 1.8,                              // 옆벽 쪽 (+1: 오르는 방향 오른쪽 = 동쪽), 위 층계참 깊이
    deck: [[-316.6, -93.2], [-312.9, -93.4], [-313.5, -114.0], [-317.7, -113.8]], // 남서 → 남동 → 북동 → 북서 (서쪽은 건물)
    // 위키미디어 공용 '100주년기념관.jpg'(2026-05, 남동쪽 위에서) 확대: 계단 동쪽은 건물이다. 계단 따라 비스듬한 두꺼운 콘크리트 띠(위에 화단 줄과 난간)
    // 밑이 길 쪽 짙은 유리 벽, 계단 위 끝 북쪽(데크 자리)은 세로 골 진 베이지 콘크리트 판 상자가 1층 위에 얹히고(밑은 기둥과 안으로 물린 짙은 유리),
    // 상자 지붕은 풀 덮인 옥상 정원 (전에는 기둥 위 얇은 판 + 검은 살 난간)
    // 같은 사진(c100east 확대): 띠 윗면은 바깥으로 넓은 화단 줄(풀 + 띄엄띄엄 떨기나무), 계단 쪽 가에 유리 난간
    sideGlass: { band: 1.2, planter: 0.75, shrubs: 2.4, glassRail: true },
    // 같은 사진 확대(c100w): 길 쪽 보도 서쪽 가를 따라 낮은 화단 생울타리(연두 잎, 허리 높이)와 그 뒤 쇠 난간(기둥 + 손잡이)이 횡단보도 북쪽
    //   자전거 거치대(남쪽 끝)에서 데크 상자 남동 모서리(북쪽 끝 흰 기둥)까지. 난간 너머는 짙은 돌 벽이 보도보다 낮게 내려간다 (바닥은 rest.js C100_WELL).
    //   남쪽 끝은 난간이 서쪽(계단 띠 쪽)으로 꺾이고 세로 살. 화단 바깥 가 = 수치지형도 도로경계 …6260 (보도 서쪽 가) (-312.2,-81.8) → (-314.4,-113.7) 위 데크 남쪽 끝까지
    footHedge: { a: [-312.2, -81.8], b: [-312.99, -93.3], w: 0.9, end: [-314.75, -81.7], color: '#7c9640' },
    // 같은 사진: 상자 옥상 서쪽 난간 옆에 긴 콘크리트 화단(위에 풀), 그 위 붉은 잎 작은 나무 셋, 화단 동쪽은 풀밭.
    // 화단 자리 (데크 틀: u 서→동, v 남→북 m) 와 길이는 사진 원근으로 어림 (상자 지붕 길이 20.6m 에 견줘 남쪽 절반)
    // 같은 사진: 계단 띠 위 유리 난간이 상자 옥상 서쪽 가(광장과 옥상 정원 사이)를 따라 북쪽 끝까지 이어진다 (glassWest)
    deckBox: { clear: 3.8, color: '#d2cbbb', roof: '#8a9460', parapet: 0.55, glassBack: 1.6, glassWest: true,
      planter: { u: [0.4, 1.9], v: [1.0, 12.0], h: 0.6 }, trees: [[1.15, 2.8], [1.15, 6.3], [1.15, 9.8]], treeColor: '#a3402f' },
  },
  {
    // 음악관 로비 (refs/music_front23.jpg 고해상도, 위키미디어 2026 사진): 금속판 덩어리 북쪽 벽을 따라 앞 길에서 로비 안쪽으로 곧게 오르는
    // 넓은 계단, 북쪽 가에 계단 따라 비스듬한 짙은 회색 낮은 벽(난간 없음). 위 끝은 로비 북쪽 절반을 덮은 2층 테라스
    // (1층 유리 현관의 지붕: 두꺼운 짙은 회색 앞판, 앞 가장자리에 유리 난간). 자리는 music.js 의 정면 틀 (s, d) 로 잰 값:
    // 계단 s 18.45 ~ 21.35, d -1.6 ~ 5.8, 테라스 s 9.4 ~ 18.45, d -0.3 ~ 6, 유리 난간 s 11 ~ 18.45
    name: '음악관 로비 바깥 계단', building: '음악관', rise: 3.6,
    a: [244.26, -40.26], b: [251.26, -37.84], w: 2.9, wall: -1, landing: 1.2,
    wallColor: '#55585c', wallH: 1.0, rail: false,
    deck: [[251.92, -39.14], [245.97, -41.2], [248.93, -49.76], [254.88, -47.69]], // 뒤 남 → 앞 남 → 앞 북 → 뒤 북
    deckRails: [[[245.97, -41.2], [248.41, -48.24]]], deckGlass: true, deckCols: false, deckColor: '#4f5256', deckTh: 0.9,
  },
  {
    // 학생회관 정문 오른쪽(남쪽) 바깥 계단 (src/stuhall.js 회랑 안): 블로그 사진(uos_everything 2024-11 "2층 아느칸으로 오르는 길", kimsun5670 2026-10,
    // nana-0u0- 2025-05): 정문 칸 남쪽 기둥 뒤에서 안쪽 벽을 따라 남쪽으로 곧게 2층까지 오르는 계단, 바깥(서쪽)은 계단 따라 비스듬한 벽돌 벽 위 난간.
    // 위 끝에서 2층 통로가 안쪽 벽을 따라 남쪽 끝까지 (앞 가장자리는 벽돌 띠 위 난간). 통로 밑은 1층 회랑이라 걸어 지나간다 (deckOver)
    name: '학생회관 정문 옆 바깥 계단', building: '학생회관', rise: 3.5,
    a: [31.97, -78.34], b: [31.6, -70.75], w: 2.0, wall: 1, landing: 0.35,
    wallColor: '#8e4a3c', wallH: 1.0, wallBrick: true, endCap: true,
    deck: [[32.11, -60.51], [29.91, -60.62], [30.41, -70.81], [32.6, -70.7]], // 뒤 남 → 앞 남 → 앞 북 → 뒤 북
    deckCols: false, deckColor: '#8e4a3c', deckTh: 0.6, deckOver: true,
  },
  {
    // 법학관 구름다리 서쪽 잔디 비탈의 벽돌 계단 (캠퍼스맵 20번 사진 1, 위키미디어 '서울시립대학교 법학관.jpg' 2011): 다리 머리 옆에서
    // 다리 서쪽 난간 바로 바깥을 따라 남쪽으로, 다리 밑 깎인 길(roadcut.js)로 내려간다. 붉은 벽돌 디딤판, 서쪽은 잔디.
    // 항공사진에는 나무 그늘에 가려 보이지 않아 자리는 사진(다리 난간 바로 옆, 다리 머리에서 길까지)으로 둔 것
    name: '법학관 구름다리 서쪽 계단', topGround: true,
    a: [-205.3, 51.4], b: [-205.3, 44.0], w: 2.4, wall: -1, landing: 0.6, rail: false,
    treadColor: '#ad6f5c',
  },
];

const RISE = 0.165;

export function planOutStairs(data, terrain, roofTop) {
  const out = [];
  for (const S of OUT_STAIRS) {
    // rise: 위 끝 = 건물 1층 바닥 + rise (받침 지붕이 아니라 2층 테라스로 오르는 계단)
    // topGround: 위 끝 = b 의 땅 (비탈 위아래를 잇는 계단)
    const bb = S.rise != null ? data.buildings.find((o) => o.name === S.building && o.campus) : null;
    const y1 = S.topGround ? terrain.heightAt(...S.b) : S.rise != null ? (bb ? (bb.base ?? bb.y0) + S.rise : NaN) : roofTop(S.building);
    if (!Number.isFinite(y1)) continue;
    const [ax, az] = S.a, [bx, bz] = S.b, L = Math.hypot(bx - ax, bz - az);
    const d = [(bx - ax) / L, (bz - az) / L], n = [-d[1], d[0]]; // 오르는 방향, 오른쪽
    const y0 = terrain.heightAt(ax, az);
    if (y1 - y0 < 1) continue;
    const steps = Math.max(2, Math.round((y1 - y0) / RISE));
    const P = (s, v) => [ax + d[0] * s + n[0] * v, az + d[1] * s + n[1] * v];
    const box = (pts, pad) => { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); return [[Math.min(...xs) - pad, Math.min(...zs) - pad], [Math.max(...xs) + pad, Math.min(...zs) - pad], [Math.max(...xs) + pad, Math.max(...zs) + pad], [Math.min(...xs) - pad, Math.max(...zs) + pad]]; };
    const foot = [P(0, -S.w / 2), P(0, S.w / 2), P(L, S.w / 2), P(L, -S.w / 2)];
    out.push({ S, L, d, n, y0, y1, steps, P, keep: [box(foot, 1), ...(S.deck ? [box(S.deck, 1)] : [])] });
  }
  return out;
}

export function buildOutStairs(plans, terrain, opts = {}) {
  const group = new THREE.Group(), surfaces = [], colliders = [];
  const shadow = (m) => { m.castShadow = !!opts.shadows; m.receiveShadow = !!opts.shadows; return m; };
  const stone = new THREE.MeshStandardMaterial({ color: '#c9c6bf', roughness: 0.85 });
  const white = new THREE.MeshStandardMaterial({ color: '#e9e8e4', roughness: 0.7 });
  const conc = new THREE.MeshStandardMaterial({ color: '#bdbab3', roughness: 0.9 });
  const noseM = new THREE.MeshStandardMaterial({ color: '#6c6b67', roughness: 0.9 }); // 계단코 미끄럼막이 홈
  const metal = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.5, metalness: 0.6 });
  const glassRail = new THREE.MeshStandardMaterial({ color: '#b9cbd2', roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.35, depthWrite: false });
  const wallC = (pts, top, name, bottom) => { // bottom: 그보다 낮으면 밑으로 지나간다 (플레이어)
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    colliders.push({ pts, minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs), top, name, ...(bottom !== undefined && { bottom }) });
  };
  const thin = (A, B, t) => { const dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * t / 2, nz = dx / l * t / 2; return [[A[0] - nx, A[1] - nz], [B[0] - nx, B[1] - nz], [B[0] + nx, B[1] + nz], [A[0] + nx, A[1] + nz]]; };
  for (const T of plans || []) {
    const { S, L, d, n, y0, y1, steps, P } = T, w = S.w, hw = w / 2, rise = (y1 - y0) / steps;
    const run = (L - S.landing) / (steps - 1);
    const pos = { stone: [], white: [], conc: [], metal: [], deck: [], nose: [] };
    // wallBrick: 옆벽과 데크 앞 띠를 벽돌 무늬로 (학생회관 회랑 계단, 사진: 벽돌 벽)
    const brickM = S.wallBrick ? new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.85 }) : null;
    const wallM = brickM || (S.wallColor ? new THREE.MeshStandardMaterial({ color: S.wallColor, roughness: 0.75 }) : white), wh = S.wallH ?? 0.15;
    const treadM = S.treadColor ? new THREE.MeshStandardMaterial({ color: S.treadColor, roughness: 0.85 }) : stone;
    const deckM = brickM || (S.deckColor ? new THREE.MeshStandardMaterial({ color: S.deckColor, roughness: 0.75 }) : conc);
    const tri = (arr, a, b, c) => arr.push(...a, ...b, ...c);
    const quad = (arr, a, b, c, e) => { tri(arr, a, b, c); tri(arr, a, c, e); };
    const V = (s, v, y) => { const [x, z] = P(s, v); return [x, y, z]; };
    // 계단 덩어리: 단마다 디딤판, 챌판, 양옆면 (밑은 땅 아래까지)
    let minG = Infinity;
    for (let s = 0; s <= L; s += 1) for (const v of [-hw, 0, hw]) minG = Math.min(minG, terrain.heightAt(...P(s, v)));
    const yb = minG - 0.4;
    const e = { x: P(0, -hw)[0], z: P(0, -hw)[1], tx: n[0], tz: n[1], nx: d[0], nz: d[1] }; // 면: u 가로(0..w), v 오르는 쪽
    let prevY = y0;
    for (let k = 0; k < steps; k++) {
      const s0 = k * run, s1 = k === steps - 1 ? L : (k + 1) * run;
      let gmax = -Infinity; // 디딤판 밑 땅이 더 높으면(아래 끝 땅이 고르지 않다) 그 위로
      for (const ss of [s0, (s0 + s1) / 2, s1]) for (let v = -hw; v <= hw + 1e-6; v += hw / 4) gmax = Math.max(gmax, terrain.heightAt(...P(ss, v)));
      const y = Math.max(y0 + rise * (k + 1), gmax + 0.04);
      quad(pos.stone, V(s0, -hw, y), V(s0, hw, y), V(s1, hw, y), V(s1, -hw, y));          // 디딤판 (위를 본다)
      quad(pos.stone, V(s0, -hw, prevY), V(s0, hw, prevY), V(s0, hw, y), V(s0, -hw, y));  // 챌판
      quad(pos.stone, V(s0, -hw, yb), V(s0, -hw, y), V(s1, -hw, y), V(s1, -hw, yb));      // 왼쪽 옆면
      quad(pos.stone, V(s1, hw, yb), V(s1, hw, y), V(s0, hw, y), V(s0, hw, yb));          // 오른쪽 옆면
      // 계단코 미끄럼막이 홈 두 줄 (보수공사 '계단 디테일', paths.js 계단과 같게): 돌 디딤판만, 벽돌 디딤판(treadColor)은 없음.
      // 근거: 학생회관 바깥 계단 블로그 사진 (uos_everything 2024-11) — 화강석 디딤판 앞 모서리 뒤 짙은 줄
      if (!S.treadColor) for (const [o0, o1] of [[0.03, 0.045], [0.065, 0.08]]) {
        const yy = y + 0.006; // 0.003 은 groundcheck.js 겹침 기준(gap 3mm)과 같아 디딤판과 깜빡였다
        quad(pos.nose, V(s0 + o0, -hw + 0.04, yy), V(s0 + o0, hw - 0.04, yy), V(s0 + o1, hw - 0.04, yy), V(s0 + o1, -hw + 0.04, yy));
      }
      surfaces.push({ e, u0: 0, u1: w, v0: s0, v1: s1, y: y + 0.01, minx: Math.min(...[P(s0, -hw), P(s1, hw), P(s0, hw), P(s1, -hw)].map((p) => p[0])) - 0.5, maxx: Math.max(...[P(s0, -hw), P(s1, hw), P(s0, hw), P(s1, -hw)].map((p) => p[0])) + 0.5, minz: Math.min(...[P(s0, -hw), P(s1, hw), P(s0, hw), P(s1, -hw)].map((p) => p[1])) - 0.5, maxz: Math.max(...[P(s0, -hw), P(s1, hw), P(s0, hw), P(s1, -hw)].map((p) => p[1])) + 0.5 });
      prevY = y;
    }
    // 옆벽 (흰, 두께 0.25): 계단 코 선을 따라 비스듬히, 디딤판 위 0.15. 층계참 앞에서 끝난다 (데크로 이어지는 곳)
    const ws = S.wall * (hw + 0.125), sEnd = L - S.landing;
    const W = 0.25, segs = Math.ceil(sEnd / 0.5);
    for (let i = 0; i < segs; i++) {
      const s0 = sEnd * i / segs, s1 = sEnd * (i + 1) / segs;
      const t0 = y0 + (s0 / sEnd) * (y1 - y0 - rise) + rise + wh, t1 = y0 + (s1 / sEnd) * (y1 - y0 - rise) + rise + wh;
      for (const side of [-1, 1]) {
        const v = ws + side * W / 2;
        quad(pos.white, V(s0, v, yb), V(s1, v, yb), V(s1, v, t1), V(s0, v, t0));
      }
      quad(pos.white, V(s0, ws - W / 2, t0), V(s1, ws - W / 2, t1), V(s1, ws + W / 2, t1), V(s0, ws + W / 2, t0));
    }
    quad(pos.white, V(0, ws - W / 2, yb), V(0, ws - W / 2, y0 + rise + wh), V(0, ws + W / 2, y0 + rise + wh), V(0, ws + W / 2, yb));
    // endCap: 위 끝 밑을 막는 벽 (학생회관 회랑: 위 끝 너머가 건물이 아니라 2층 통로 밑이라 계단 덩어리 속이 들여다보였다)
    if (S.endCap) quad(pos.white, V(L, -hw, yb), V(L, ws + W / 2, yb), V(L, ws + W / 2, y1), V(L, -hw, y1));
    // sideGlass: 옆벽 바깥 면 = 위 band m 콘크리트 띠 밑으로 짙은 유리 벽 (계단 밑 실내가 길을 본다), 세로 멀리언 1.5m 마다
    if (S.sideGlass) {
      const gv = ws + S.wall * (W / 2 + 0.02), band = S.sideGlass.band, glass = [], mull = [];
      for (let i = 0; i < segs; i++) {
        const s0 = sEnd * i / segs, s1 = sEnd * (i + 1) / segs;
        const t0 = y0 + (s0 / sEnd) * (y1 - y0 - rise) + rise + wh - band, t1 = y0 + (s1 / sEnd) * (y1 - y0 - rise) + rise + wh - band;
        const g0 = terrain.heightAt(...P(s0, gv)) + 0.05, g1 = terrain.heightAt(...P(s1, gv)) + 0.05;
        if (t0 - g0 < 0.6 && t1 - g1 < 0.6) continue;
        quad(glass, V(s0, gv, g0), V(s1, gv, g1), V(s1, gv, Math.max(g1, t1)), V(s0, gv, Math.max(g0, t0)));
      }
      for (let sm = 1.5; sm < sEnd; sm += 1.5) {
        const t = y0 + (sm / sEnd) * (y1 - y0 - rise) + rise + wh - band, g = terrain.heightAt(...P(sm, gv));
        if (t - g < 0.6) continue;
        const m = new THREE.BoxGeometry(0.08, t - g, 0.08); const [x, z] = P(sm, gv + S.wall * 0.03); m.translate(x, (t + g) / 2, z); mull.push(m);
      }
      if (glass.length) {
        const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(glass, 3)); gg.computeVertexNormals();
        const gm = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: '#46555f', roughness: 0.2, metalness: 0.15, side: THREE.DoubleSide })); gm.name = `${S.name} 유리`; group.add(gm);
      }
      for (const m of mull) group.add(new THREE.Mesh(m, metal));
      // planter m: 옆벽 바깥으로 그만큼 넓힌 띠 윗면 화단 (풀, 바깥 가 0.08m 턱), 밑면은 band 깊이. shrubs m 마다 떨기나무
      const pw = S.sideGlass.planter;
      if (pw) {
        const vi = ws + S.wall * W / 2, vo = ws + S.wall * (W / 2 + pw), soil = [], lip = [];
        for (let i = 0; i < segs; i++) {
          const s0 = sEnd * i / segs, s1 = sEnd * (i + 1) / segs;
          const t0 = y0 + (s0 / sEnd) * (y1 - y0 - rise) + rise + wh, t1 = y0 + (s1 / sEnd) * (y1 - y0 - rise) + rise + wh;
          quad(soil, V(s0, vi, t0 - 0.02), V(s1, vi, t1 - 0.02), V(s1, vo, t1 - 0.02), V(s0, vo, t0 - 0.02));
          quad(lip, V(s0, vo, t0 - band), V(s1, vo, t1 - band), V(s1, vo, t1 + 0.06), V(s0, vo, t0 + 0.06));
          quad(lip, V(s0, vi, t0 - band), V(s1, vi, t1 - band), V(s1, vo, t1 - band), V(s0, vo, t0 - band));
        }
        quad(lip, V(0, vi, y0 + rise + wh - band), V(0, vo, y0 + rise + wh - band), V(0, vo, y0 + rise + wh + 0.06), V(0, vi, y0 + rise + wh + 0.06));
        for (const [arr, col, nm] of [[soil, '#6f8a4c', '띠 화단'], [lip, '#e9e8e4', '띠']]) {
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals();
          const m = shadow(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, side: THREE.DoubleSide }))); m.name = `${S.name} ${nm}`; group.add(m);
        }
        const shrubM = new THREE.MeshStandardMaterial({ color: '#557238', roughness: 0.95 });
        for (let sm = 1.2; S.sideGlass.shrubs && sm < sEnd - 0.5; sm += S.sideGlass.shrubs) {
          const t = y0 + (sm / sEnd) * (y1 - y0 - rise) + rise + wh, b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 1), shrubM);
          b.scale.set(1.2, 0.75, 0.9); b.position.set(...V(sm, (vi + vo) / 2, t + 0.18)); group.add(shadow(b));
        }
      }
      // glassRail: 옆벽 위 난간 기둥 사이 유리 판 (사진: 투명 유리 난간)
      if (S.sideGlass.glassRail) {
        const gr = [];
        for (let i = 0; i < segs; i++) {
          const s0 = sEnd * i / segs, s1 = sEnd * (i + 1) / segs;
          const t0 = y0 + (s0 / sEnd) * (y1 - y0 - rise) + rise + 0.15, t1 = y0 + (s1 / sEnd) * (y1 - y0 - rise) + rise + 0.15;
          quad(gr, V(s0, ws, t0 + 0.08), V(s1, ws, t1 + 0.08), V(s1, ws, t1 + 0.9), V(s0, ws, t0 + 0.9));
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(gr, 3)); g.computeVertexNormals();
        const m = new THREE.Mesh(g, glassRail.clone()); m.material.side = THREE.DoubleSide; m.name = `${S.name} 유리 난간`; group.add(m); splitTwoSided(m); // 뒷면, 앞면 둘로 (twosided.js)
      }
    }
    // 난간: 옆벽 위 기둥과 손잡이 (rail: false 면 낮은 벽만)
    const railH = 0.95;
    if (S.rail !== false) for (let s = 0.3; s < sEnd; s += 1.6) {
      const t = y0 + (s / sEnd) * (y1 - y0 - rise) + rise + 0.15;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, railH, 0.05), metal); post.position.set(...V(s, ws, t + railH / 2)); group.add(post);
    }
    if (S.rail !== false) {
      const A = V(0, ws, y0 + rise + 0.15 + railH), B = V(sEnd, ws, y1 + 0.15 + railH);
      const len = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 6), metal);
      bar.position.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize());
      group.add(bar);
    }
    wallC(thin(P(0, ws), P(sEnd, ws), 0.3), y1 + 1.1, S.name);
    // 데크: 위 끝 높이 판(두께 0.35), 바깥 두 변에 검은 난간(살), 동쪽 가장자리 밑 기둥
    if (S.deck && S.deckBox) {
      const D = S.deck, top = y1 + 0.02, X = S.deckBox, par = X.parapet ?? 0.5;
      const at = (A, B, t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
      let gmax = -Infinity;
      for (let t = 0; t <= 1.0001; t += 0.1) gmax = Math.max(gmax, terrain.heightAt(...at(D[1], D[2], t)));
      const bot = Math.min(top - 1.5, gmax + (X.clear ?? 3.6));
      const box = [], green = [], dark = [];
      // 상자 바깥 면 (남·동·북): 밑 bot 에서 난간 벽 위 top + par 까지, 밑면
      for (const [i, j] of [[0, 1], [1, 2], [2, 3]]) { const A = D[i], B = D[j]; quad(box, [A[0], bot, A[1]], [B[0], bot, B[1]], [B[0], top + par, B[1]], [A[0], top + par, A[1]]); }
      quad(box, [D[0][0], bot, D[0][1]], [D[3][0], bot, D[3][1]], [D[2][0], bot, D[2][1]], [D[1][0], bot, D[1][1]]);
      // 난간 벽 안쪽 면과 갓 (두께 0.25)
      const cx = D.reduce((a, p) => a + p[0], 0) / 4, cz = D.reduce((a, p) => a + p[1], 0) / 4;
      const inn = D.map(([x, z]) => { const dx = cx - x, dz = cz - z, l = Math.hypot(dx, dz); return [x + dx / l * 0.35, z + dz / l * 0.35]; });
      for (const [i, j] of [[0, 1], [1, 2], [2, 3]]) {
        quad(box, [inn[i][0], top, inn[i][1]], [inn[j][0], top, inn[j][1]], [inn[j][0], top + par, inn[j][1]], [inn[i][0], top + par, inn[i][1]]);
        quad(box, [D[i][0], top + par, D[i][1]], [D[j][0], top + par, D[j][1]], [inn[j][0], top + par, inn[j][1]], [inn[i][0], top + par, inn[i][1]]);
      }
      // 옥상 정원 (풀)
      quad(green, [D[0][0], top, D[0][1]], [D[1][0], top, D[1][1]], [D[2][0], top, D[2][1]], [D[3][0], top, D[3][1]]);
      // 동쪽 면 세로 골: 넓고 좁은 판 사이 짙은 홈 (사진: 판 폭이 고르지 않다)
      const E0 = D[1], E1 = D[2], el = Math.hypot(E1[0] - E0[0], E1[1] - E0[1]), ex = (E1[0] - E0[0]) / el, ez = (E1[1] - E0[1]) / el;
      const ox = -ez * 0.02, oz = ex * 0.02; // 바깥(동쪽)으로 조금
      const widths = [1.1, 2.4, 1.6, 2.4, 1.1, 1.6];
      for (let u = 0.4, k = 0; u < el - 0.3; u += widths[k++ % widths.length]) {
        const a0 = [E0[0] + ex * u + ox, E0[1] + ez * u + oz], a1 = [E0[0] + ex * (u + 0.14) + ox, E0[1] + ez * (u + 0.14) + oz];
        quad(dark, [a0[0], bot + 0.25, a0[1]], [a1[0], bot + 0.25, a1[1]], [a1[0], top + par - 0.2, a1[1]], [a0[0], top + par - 0.2, a0[1]]);
      }
      // 1층: 동쪽 가에서 glassBack 만큼 안으로 물린 짙은 유리 벽 (상자 밑), 남·북 끝까지
      const gb = X.glassBack ?? 1.5, G0 = [E0[0] - ez * -gb, E0[1] + ex * -gb], G1 = [E1[0] - ez * -gb, E1[1] + ex * -gb];
      const gl = [];
      const gg0 = terrain.heightAt(...G0) - 0.1, gg1 = terrain.heightAt(...G1) - 0.1;
      quad(gl, [G0[0], gg0, G0[1]], [G1[0], gg1, G1[1]], [G1[0], bot, G1[1]], [G0[0], bot, G0[1]]);
      // 옥상 화단 (planter: 데크 틀 u 서→동, v 남→북) 과 그 위 붉은 잎 나무
      const pl = [], plTop = [];
      if (X.planter) {
        const vx = D[3][0] - D[0][0], vz = D[3][1] - D[0][1], vl = Math.hypot(vx, vz), Vx = vx / vl, Vz = vz / vl;
        let Ux = -Vz, Uz = Vx; if (Ux * (D[1][0] - D[0][0]) + Uz * (D[1][1] - D[0][1]) < 0) { Ux = -Ux; Uz = -Uz; }
        const W = (u, v) => [D[0][0] + Ux * u + Vx * v, D[0][1] + Uz * u + Vz * v];
        const P = X.planter, ya = top, yb = top + P.h;
        const c = [W(P.u[0], P.v[0]), W(P.u[1], P.v[0]), W(P.u[1], P.v[1]), W(P.u[0], P.v[1])];
        for (let i = 0; i < 4; i++) { const A = c[i], B = c[(i + 1) % 4]; quad(pl, [A[0], ya, A[1]], [B[0], ya, B[1]], [B[0], yb, B[1]], [A[0], yb, A[1]]); }
        quad(plTop, [c[0][0], yb + 0.01, c[0][1]], [c[1][0], yb + 0.01, c[1][1]], [c[2][0], yb + 0.01, c[2][1]], [c[3][0], yb + 0.01, c[3][1]]);
        // 붉은 잎 단풍: 가는 줄기 위 성긴 잎 덩이 넷 (빛 셋을 돌려 쓴다)
        const leafs = ['#9c3a2c', '#b4503a', '#88302a'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 })), barkM = new THREE.MeshStandardMaterial({ color: '#4e3d30', roughness: 0.9 });
        const BLOBS = [[0, 0, 0, 0.62], [0.45, -0.15, 0.25, 0.48], [-0.4, -0.1, -0.3, 0.5], [0.1, 0.3, -0.45, 0.42]];
        (X.trees || []).forEach(([u, v], n) => {
          const [x, z] = W(u, v), tr = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 1.3, 6), barkM); tr.position.set(x, yb + 0.65, z); group.add(shadow(tr));
          BLOBS.forEach(([dx, dy, dz, r], k) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafs[(n + k) % 3]); m.scale.set(1, 0.8, 1); m.position.set(x + dx, yb + 1.55 + dy, z + dz); group.add(shadow(m)); });
        });
      }
      // glassWest: 옥상 서쪽 가(광장 쪽) 유리 판 + 가는 기둥 + 위 손잡이, 걸어 넘지 못하게 벽
      if (X.glassWest) {
        const A = D[0], B = D[3], len = Math.hypot(B[0] - A[0], B[1] - A[1]), ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
        const gp = new THREE.Mesh(new THREE.BoxGeometry(len, 0.95, 0.03), glassRail); gp.position.set((A[0] + B[0]) / 2, top + 0.55, (A[1] + B[1]) / 2); gp.rotation.y = -ang; gp.name = `${S.name} 옥상 유리 난간`; group.add(gp);
        const hr = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.06), metal); hr.position.set((A[0] + B[0]) / 2, top + 1.05, (A[1] + B[1]) / 2); hr.rotation.y = -ang; group.add(hr);
        const n = Math.max(1, Math.round(len / 1.6));
        for (let k = 0; k <= n; k++) { const po = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.05, 0.04), metal); po.position.set(A[0] + (B[0] - A[0]) * k / n, top + 0.525, A[1] + (B[1] - A[1]) * k / n); group.add(po); }
        wallC(thin(A, B, 0.3), top + 1.1, S.name);
      }
      for (const [arr, col, nm, rough, metal_] of [[box, X.color || '#d2cbbb', '상자', 0.85, 0], [green, X.roof || '#8a9460', '옥상 정원', 0.95, 0], [dark, '#5c5850', '골', 0.9, 0], [gl, '#3f4c55', '1층 유리', 0.2, 0.15], [pl, X.color || '#d2cbbb', '화단', 0.85, 0], [plTop, X.roof || '#8a9460', '화단 풀', 0.95, 0]]) {
        if (!arr.length) continue;
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals();
        const m = shadow(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: metal_, side: THREE.DoubleSide }))); m.name = `${S.name} ${nm}`; group.add(m);
      }
      for (const [i, j] of [[0, 1], [1, 2], [2, 3]]) wallC(thin(D[i], D[j], 0.3), top + 1.1, S.name);
      // 기둥: 동쪽 가 안쪽 0.4m, 5m 마다 (네모)
      for (let u = 1; u < el; u += 5) {
        const x = E0[0] + ex * u - ez * -0.4, z = E0[1] + ez * u + ex * -0.4, g = terrain.heightAt(x, z);
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.5, bot - g + 0.2, 0.5), conc); col.position.set(x, (bot + g - 0.2) / 2, z); group.add(shadow(col));
      }
      const ux = D[3][0] - D[0][0], uz = D[3][1] - D[0][1], ul = Math.hypot(ux, uz), tx = -uz / ul, tz = ux / ul;
      const wid = Math.min(Math.abs((D[1][0] - D[0][0]) * tx + (D[1][1] - D[0][1]) * tz), Math.abs((D[2][0] - D[3][0]) * tx + (D[2][1] - D[3][1]) * tz));
      const xs = D.map((p) => p[0]), zs = D.map((p) => p[1]);
      const sg = Math.sign(tx * (D[1][0] - D[0][0]) + tz * (D[1][1] - D[0][1]));
      surfaces.push({ e: { x: D[0][0], z: D[0][1], tx: sg * tx, tz: sg * tz, nx: ux / ul, nz: uz / ul }, u0: 0, u1: wid, v0: 0, v1: ul, y: top, minx: Math.min(...xs) - 0.5, maxx: Math.max(...xs) + 0.5, minz: Math.min(...zs) - 0.5, maxz: Math.max(...zs) + 0.5 });
    } else if (S.deck) {
      const D = S.deck, top = y1 + 0.02, th = S.deckTh ?? 0.35;
      quad(pos.conc, [D[0][0], top, D[0][1]], [D[1][0], top, D[1][1]], [D[2][0], top, D[2][1]], [D[3][0], top, D[3][1]]); // 윗면 (위를 본다)
      quad(pos.conc, [D[0][0], top - th, D[0][1]], [D[3][0], top - th, D[3][1]], [D[2][0], top - th, D[2][1]], [D[1][0], top - th, D[1][1]]);
      for (const [i, j] of [[0, 1], [1, 2]]) { const A = D[i], B = D[j]; quad(S.deckColor ? pos.deck : pos.conc, [A[0], top - th, A[1]], [B[0], top - th, B[1]], [B[0], top, B[1]], [A[0], top, A[1]]); }
      // 난간: deckRails [[A, B] …] (없으면 바깥 두 변). deckGlass 면 유리 판과 위 손잡이, 아니면 검은 살
      for (const [A, B] of S.deckRails || [[D[0], D[1]], [D[1], D[2]]]) {
        const len = Math.hypot(B[0] - A[0], B[1] - A[1]), ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
        if (S.deckGlass) {
          const gp = new THREE.Mesh(new THREE.BoxGeometry(len, 1.0, 0.03), glassRail); gp.position.set((A[0] + B[0]) / 2, top + 0.55, (A[1] + B[1]) / 2); gp.rotation.y = -ang; group.add(gp);
          const hr = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.07), metal); hr.position.set((A[0] + B[0]) / 2, top + 1.07, (A[1] + B[1]) / 2); hr.rotation.y = -ang; group.add(hr);
          for (let t = 0; t <= len + 1e-6; t += len / Math.max(1, Math.round(len / 1.5))) { const po = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.07, 0.05), metal); po.position.set(A[0] + (B[0] - A[0]) * t / len, top + 0.535, A[1] + (B[1] - A[1]) * t / len); group.add(po); }
          wallC(thin(A, B, 0.3), top + 1.1, S.name);
          continue;
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.06), metal);
        rail.position.set((A[0] + B[0]) / 2, top + 1.05, (A[1] + B[1]) / 2); rail.rotation.y = -ang; group.add(rail);
        const nb = Math.max(2, Math.round(len / 0.12));
        const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 1.05, 0.025), metal, nb + 1);
        const m = new THREE.Matrix4();
        for (let k = 0; k <= nb; k++) { const t = k / nb; m.makeTranslation(A[0] + (B[0] - A[0]) * t, top + 0.525, A[1] + (B[1] - A[1]) * t); bars.setMatrixAt(k, m); }
        group.add(bars);
        wallC(thin(A, B, 0.3), top + 1.1, S.name, S.deckOver ? top - th : undefined);
      }
      // 기둥 (동쪽 가장자리 안쪽 0.4m, 5m 마다). deckCols: false 면 없음 (음악관 테라스는 1층 유리 현관 위)
      const A = D[1], B = D[2], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (S.deckCols !== false) for (let s = 1; s < len; s += 5) {
        const t = s / len, x = A[0] + (B[0] - A[0]) * t - 0.4, z = A[1] + (B[1] - A[1]) * t, g = terrain.heightAt(x, z);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, top - th - g + 0.2, 10), conc);
        col.position.set(x, (top - th + g - 0.2) / 2, z); group.add(shadow(col));
      }
      // 걸을 수 있는 면: 데크를 서쪽 변(0→3) 방향 네모로
      const ux = D[3][0] - D[0][0], uz = D[3][1] - D[0][1], ul = Math.hypot(ux, uz), tx = -uz / ul, tz = ux / ul;
      const wid = Math.min(Math.abs((D[1][0] - D[0][0]) * tx + (D[1][1] - D[0][1]) * tz), Math.abs((D[2][0] - D[3][0]) * tx + (D[2][1] - D[3][1]) * tz));
      const xs = D.map((p) => p[0]), zs = D.map((p) => p[1]);
      surfaces.push({ e: { x: D[0][0], z: D[0][1], tx: Math.sign(tx * (D[1][0] - D[0][0]) + tz * (D[1][1] - D[0][1])) * tx, tz: Math.sign(tx * (D[1][0] - D[0][0]) + tz * (D[1][1] - D[0][1])) * tz, nx: ux / ul, nz: uz / ul }, u0: 0, u1: wid, v0: 0, v1: ul, y: top, minx: Math.min(...xs) - 0.5, maxx: Math.max(...xs) + 0.5, minz: Math.min(...zs) - 0.5, maxz: Math.max(...zs) + 0.5, over: !!S.deckOver });
    }
    // footHedge: 땅 위 화단 띠(낮은 콘크리트 틀 + 생울타리)와 그 서쪽 가 쇠 난간, end: 난간 남쪽 끝에서 꺾여 가는 점 (세로 살)
    if (S.footHedge) {
      const F = S.footHedge, [ax2, az2] = F.a, [bx2, bz2] = F.b, fl = Math.hypot(bx2 - ax2, bz2 - az2), fx = (bx2 - ax2) / fl, fz = (bz2 - az2) / fl;
      let wx = fz, wz = -fx; if (wx > 0) { wx = -wx; wz = -wz; } // 화단 안쪽 = 서쪽 (난간 쪽)
      const Q = (t, o) => [ax2 + fx * t + wx * o, az2 + fz * t + wz * o], G = (x, z) => terrain.heightAt(x, z);
      const curb = [], segN = Math.ceil(fl / 0.5);
      for (let i = 0; i < segN; i++) {
        const t0 = fl * i / segN, t1 = fl * (i + 1) / segN;
        for (const o of [0, F.w]) { const A = Q(t0, o), B = Q(t1, o); quad(curb, [A[0], G(...A) - 0.1, A[1]], [B[0], G(...B) - 0.1, B[1]], [B[0], G(...B) + 0.3, B[1]], [A[0], G(...A) + 0.3, A[1]]); }
        const A = Q(t0, 0), B = Q(t1, 0), C = Q(t1, F.w), D2 = Q(t0, F.w);
        quad(curb, [A[0], G(...A) + 0.3, A[1]], [B[0], G(...B) + 0.3, B[1]], [C[0], G(...C) + 0.3, C[1]], [D2[0], G(...D2) + 0.3, D2[1]]);
      }
      const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(curb, 3)); cg.computeVertexNormals();
      const cm = shadow(new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: '#c4c1ba', roughness: 0.9, side: THREE.DoubleSide }))); cm.name = `${S.name} 길가 화단`; group.add(cm);
      const hm = new THREE.MeshStandardMaterial({ color: F.color, roughness: 0.95 }), hm2 = new THREE.MeshStandardMaterial({ color: '#6a8538', roughness: 0.95 });
      for (let t = 0.35, k = 0; t < fl - 0.2; t += 0.55, k++) { // 촘촘한 잎 덩이를 겹쳐 이어진 생울타리로
        const j = ((k * 7) % 5) / 4, [x, z] = Q(t, F.w / 2 + (j - 0.5) * 0.16), m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), k % 3 ? hm : hm2);
        m.scale.set(0.9 + j * 0.25, 0.85 + j * 0.2, 0.9 + j * 0.15); m.rotation.y = k * 1.3; m.position.set(x, G(x, z) + 0.6 + j * 0.06, z); group.add(shadow(m)); // 덩이마다 크기·자리 조금씩 (사진: 다듬지 않은 떨기나무 줄)
      }
      const railH2 = 1.1, rv = F.w + 0.04, R0 = Q(0, rv), R1 = Q(fl, rv);
      const rail = (A, B, posts, bal) => { // 기둥 + 손잡이 (땅 따라 토막), bal: 세로 살 간격
        const L2 = Math.hypot(B[0] - A[0], B[1] - A[1]), n2 = Math.max(1, Math.round(L2 / 0.5));
        for (let i = 0; i < n2; i++) {
          const P0 = [A[0] + (B[0] - A[0]) * i / n2, A[1] + (B[1] - A[1]) * i / n2], P1 = [A[0] + (B[0] - A[0]) * (i + 1) / n2, A[1] + (B[1] - A[1]) * (i + 1) / n2];
          for (const hh of [railH2, 0.15]) {
            const p0 = [P0[0], G(...P0) + hh, P0[1]], p1 = [P1[0], G(...P1) + hh, P1[1]], len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
            const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 5), metal);
            bar.position.set((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2);
            bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize()); group.add(bar);
          }
        }
        const step = bal || posts;
        for (let t = 0; t <= L2 + 1e-6; t += step) {
          const x = A[0] + (B[0] - A[0]) * t / L2, z = A[1] + (B[1] - A[1]) * t / L2, g = G(x, z), th = bal ? 0.02 : 0.05;
          const po = new THREE.Mesh(new THREE.BoxGeometry(th, railH2, th), metal); po.position.set(x, g + railH2 / 2, z); group.add(po);
        }
        let gm = -Infinity; for (let t = 0; t <= 1.0001; t += 0.1) gm = Math.max(gm, G(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t));
        wallC(thin(A, B, 0.3), gm + railH2, S.name);
      };
      rail(R0, R1, 1.6, 0);
      if (F.end) rail(R0, F.end, 0, 0.12);
    }
    for (const [k, mat] of [['stone', treadM], ['white', wallM], ['conc', conc], ['deck', deckM], ['nose', noseM]]) {
      if (!pos[k].length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos[k], 3));
      g.computeVertexNormals();
      if (brickM && (k === 'white' || k === 'deck')) { // 벽돌 무늬 자리: 계단 방향 거리와 높이 (0.96m 마다 한 번)
        const p = g.attributes.position, uv = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) * (d[0] + n[0]) + p.getZ(i) * (d[1] + n[1])) / 0.96; /* 계단 방향 면과 끝 막이 면 둘 다 */ uv[i * 2 + 1] = p.getY(i) / 0.96; }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      }
      const mesh = shadow(new THREE.Mesh(g, mat)); mesh.material.side = THREE.DoubleSide; mesh.name = `${S.name} ${k}`;
      group.add(mesh);
    }
  }
  return { group, surfaces, colliders };
}
