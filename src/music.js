// 음악관(2016): 사진(정면 서쪽 잔디 계단에서, 북서쪽 길에서)대로 따로 짓는다.
// 아래 두 층: 왼쪽(북) 밝은 회색 석재 덩어리 (로비 쪽으로 오목하게 휘고, 크기가 제각각인 네모 창),
//            오른쪽(남) 짙은 회색 금속판 덩어리 (사선 줄눈, 흰 '음악관' 글자), 가운데 깊이 들어간 두 층 높이 유리 로비.
// 위 두 층: 아래 덩어리 위에 통째로 얹힌 유리 상자. 앞에 흰 세로 핀이 줄지어 서고, 짙은 금속 지붕판이 내밀며
//           지붕선은 북쪽 끝에서 조금 내려가다 가운데 남쪽에서 꺾여 남쪽 끝까지 높게 오르는 V 자.
// 좌표: 서쪽 벽(정면)의 북쪽 끝 N0 에서 남쪽으로 s, 건물 안쪽(동쪽)으로 d. 윤곽은 수치지형도 건물(약 33.4 x 40m, building_overrides split).
//   OSM 윤곽(34 x 22.7m)은 정면이 14m 동쪽, 6~12m 남쪽이었다 (항공사진 지붕 가장자리와 서쪽 주차 길은 수치지형도와 1m 안).
import * as THREE from 'three';
import { splitTwoSided } from './twosided.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

export const MUSIC = '음악관';
const N0 = [252.29, -58.54], S0 = [241.36, -26.99]; // 수치지형도 윤곽의 정면 두 꼭짓점 (z 는 남쪽이 +: N0 가 북쪽 끝)
// 정면 비율 (캠퍼스맵 9번 정면 사진, 정면 33.4m = 307점): 석재 곧은 부분 7.5m, 오목한 곡면이 13.6m 에서 로비로, 금속판은 21.4m 부터
const CURVE_START = 7.5, STONE_END = 13.6, DARK_START = 21.4, RECESS = 6, LOBBY_BACK = 14;
// 로비 1층 (refs/music_front23.jpg 고해상도): 북쪽 절반(s 9.4 ~ 18.2)은 정면 선 가까이(d 0.3)까지 나온 유리 현관이고 그 지붕이 2층 테라스
// (1층 바닥 + 3.6m, 앞판 0.9m, outstairs.js 가 계단과 함께 짓는다). 남쪽(s 18.2 ~ 21.4)은 앞 길에서 테라스로 오르는 바깥 계단 자리
const VEST_S0 = 9.4, VEST_END = 18.2, VEST_D = 0.3, VEST_H = 2.7;
// 높이: 아래 덩어리 9m, 띠 1.2m. 지붕판 윗면은 북쪽 끝 17.6m, s = VALLEY(19m)에서 17.3m 로 가장 낮고 남쪽 끝 20.2m (같은 사진, 위키미디어 2026-05 사진도
// 남쪽으로 갈수록 유리 상자가 높다). 지붕판 두께 1.2m, 유리는 지붕판 밑까지. 유리 가운데 층 슬래브는 유리 밑에서 3m
const LOW = 9.0, BAND = 1.2, ROOF_N = 17.6, ROOF_V = 17.3, ROOF_S = 20.2, VALLEY = 19, ROOF_T = 1.2, SLAB = 3.0, OVER = 1.2;

// 건물 윤곽을 아래층 모양(로비만큼 파낸 것)으로 바꾸고, 정면 로비 앞에 문 자리를 준다. buildWorld 처음에 부른다.
export function prepMusic(data) {
  const b = data.buildings.find((o) => o.name === MUSIC && o.campus);
  if (!b) return null;
  const near = (p) => b.pts.some(([x, z]) => Math.hypot(x - p[0], z - p[1]) < 3);
  if (!near(N0) || !near(S0)) return null; // OSM 윤곽이 바뀌었으면 보통 건물로
  const L = Math.hypot(S0[0] - N0[0], S0[1] - N0[1]), u = [(S0[0] - N0[0]) / L, (S0[1] - N0[1]) / L];
  let iv = [-u[1], u[0]]; // 안쪽(d) 방향: 윤곽 가운데 쪽
  if ((b.c[0] - N0[0]) * iv[0] + (b.c[1] - N0[1]) * iv[1] < 0) iv = [-iv[0], -iv[1]];
  const W = (s, d) => [N0[0] + u[0] * s + iv[0] * d, N0[1] + u[1] * s + iv[1] * d];
  const local = ([x, z]) => [(x - N0[0]) * u[0] + (z - N0[1]) * u[1], (x - N0[0]) * iv[0] + (z - N0[1]) * iv[1]];
  const D = Math.max(...b.pts.map((p) => local(p)[1]));
  // 석재 덩어리 앞면: 곧게 가다가 로비 쪽으로 오목하게 휜다
  const curve = [];
  for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI / 2; curve.push([CURVE_START + (STONE_END - CURVE_START) * Math.sin(a), RECESS * (1 - Math.cos(a))]); }
  // 원래 윤곽을 N0 부터 돌려, 바로 다음 꼭짓점이 S0 가 되게 (반대 방향이면 뒤집는다). 정면 벽 자리에 파낸 모양을 끼운다
  const i0 = b.pts.findIndex(([x, z]) => Math.hypot(x - N0[0], z - N0[1]) < 3);
  let ring = [...b.pts.slice(i0), ...b.pts.slice(0, i0)];
  const isS = ([x, z]) => Math.hypot(x - S0[0], z - S0[1]) < 3;
  if (!isS(ring[1])) ring = [ring[0], ...ring.slice(1).reverse()];
  if (!isS(ring[1])) return null;
  const front = [[0, 0], [CURVE_START, 0], [VEST_S0, VEST_D], [VEST_END, VEST_D], [VEST_END, RECESS], [DARK_START, RECESS], [DARK_START, 0]].map(([s, d]) => W(s, d));
  const plan = { b, outline: b.pts, u, iv, L, D, W, local, curve };
  b.pts = [...front, ...ring.slice(1)];
  b.custom = 'music';
  b.entrances = [W(15.2, VEST_D)]; // 유리 현관 앞면 문
  return plan;
}

// ---------------------------------------------------------------- 무늬
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rs = true, rt = true) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.wrapS = rs ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.wrapT = rt ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  return t;
}
// 밝은 회색 석재 + 흩어진 네모 창 (12m x 9.6m 한 장, 1m = 32점, 아래 0.6m 는 민 돌)
const STONE_W = 12, STONE_H = 9.6;
const STONE_WINS = [[0.9, 1.7, 0.8, 0.8], [2.6, 2.4, 1.9, 1.3], [5.6, 1.5, 0.7, 0.7], [7.4, 3.3, 0.9, 0.9], [9.6, 1.9, 0.7, 0.7], [11.0, 3.9, 0.6, 0.6],
  [1.5, 5.4, 0.7, 0.7], [3.6, 6.1, 0.7, 0.7], [5.3, 4.6, 2.2, 1.5], [8.9, 6.3, 0.8, 0.8], [0.4, 8.0, 0.6, 0.6], [6.7, 7.9, 0.7, 0.7], [10.3, 5.6, 0.9, 0.9]];
function stoneTexture() {
  const K = 32, [c, g] = canvas(STONE_W * K, STONE_H * K);
  let s = 11; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let y = 0; y < STONE_H; y += 0.6) for (let x = (y / 0.6) % 2 ? -0.6 : 0; x < STONE_W; x += 1.2) {
    const l = 190 + Math.round((r() - 0.5) * 14);
    g.fillStyle = `rgb(${l},${l + 3},${l + 6})`; g.fillRect(x * K, (STONE_H - y - 0.6) * K, 1.2 * K, 0.6 * K);
    g.fillStyle = 'rgba(120,124,128,0.55)'; g.fillRect(x * K, (STONE_H - y - 0.6) * K, 1.2 * K, 1); g.fillRect(x * K, (STONE_H - y - 0.6) * K, 1, 0.6 * K);
  }
  // [x, y(바닥에서), w, h] m — 사진처럼 크고 작은 창을 고르지 않게
  const wins = STONE_WINS;
  for (const [x, y, w, h] of wins) {
    const X = x * K, Y = (STONE_H - y - h) * K;
    g.fillStyle = '#5a5e62'; g.fillRect(X - 3, Y - 3, w * K + 6, h * K + 6);
    const gr = g.createLinearGradient(0, Y, 0, Y + h * K); gr.addColorStop(0, '#6f8698'); gr.addColorStop(1, '#2a3540');
    g.fillStyle = gr; g.fillRect(X, Y, w * K, h * K);
    if (w > 1.2) { g.fillStyle = '#5a5e62'; g.fillRect(X + w * K / 2 - 1, Y, 2, h * K); }
  }
  return tex(c, true, false);
}
// 짙은 금속판: 사선 줄눈 판이 조금씩 다른 밝기 (4m 한 장)
function darkTexture() {
  const K = 64, N = 4 * K, [c, g] = canvas(N, N);
  g.fillStyle = '#6b6e73'; g.fillRect(0, 0, N, N);
  const slope = 0.62, w = 0.95 * K; // 판 폭
  let s = 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let k = -12; k < 12; k++) {
    const l = 104 + Math.round((r() - 0.5) * 22);
    g.fillStyle = `rgb(${l},${l + 2},${l + 6})`;
    g.beginPath();
    const x0 = k * w;
    g.moveTo(x0, N); g.lineTo(x0 + N / slope, 0); g.lineTo(x0 + w + N / slope, 0); g.lineTo(x0 + w, N); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(52,54,58,0.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, N); g.lineTo(x0 + N / slope, 0); g.stroke();
  }
  // 가로 이음 (판 길이 1.3m 마다 엇갈림)
  g.strokeStyle = 'rgba(30,32,35,0.5)'; g.lineWidth = 1;
  for (let y = 0; y < N; y += 1.3 * K) { g.beginPath(); g.moveTo(0, y); g.lineTo(N, y - N * 0.18); g.stroke(); }
  return tex(c);
}
// 위층 유리 (1.5m 폭, 유리 높이 H = 가장 높은 남쪽 끝): 하늘이 비친 푸른 유리, 세로 멀리언, 밑에서 SLAB m 에 층 슬래브, 층마다 1m 난간대
function glassTexture(H) {
  const K = 40, [c, g] = canvas(1.5 * K, Math.round(H * K)), f = 1 - SLAB / H, sy = c.height * f;
  const gr = g.createLinearGradient(0, 0, 0, c.height);
  gr.addColorStop(0, '#a9c3d6'); gr.addColorStop(Math.max(0, f - 0.05), '#7b98ae'); gr.addColorStop(f, '#3d4d5a'); gr.addColorStop(Math.min(1, f + 0.05), '#86a1b5'); gr.addColorStop(1, '#55707f');
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#c9ced2'; g.fillRect(0, 0, 3, c.height);
  g.fillStyle = '#c9ced2'; g.fillRect(0, sy - 4, c.width, 7);
  g.fillStyle = 'rgba(210,214,218,0.8)'; g.fillRect(0, sy - 1.0 * K, c.width, 2); g.fillRect(0, c.height - 1.0 * K, c.width, 2);
  return tex(c, true, false);
}
// 로비 유리 (짙은 틀 격자, 속은 어둡게)
function lobbyTexture() {
  const K = 32, [c, g] = canvas(1.6 * K, 9 * K);
  const gr = g.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, '#506676'); gr.addColorStop(1, '#1f2a33');
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#25282c'; g.fillRect(0, 0, 3, c.height);
  for (const y of [1.5, 3.0, 4.5, 6.0, 7.5]) g.fillRect(0, c.height - y * K - 2, c.width, 4);
  g.fillStyle = '#1a1c1f'; g.fillRect(0, c.height - 3.0 * K, c.width, 3.0 * K - 1.5 * K); // 아래 검은 살창 (사진 로비 아래)
  g.fillStyle = '#3a3e42'; for (let x = 0; x < c.width; x += 4) g.fillRect(x, c.height - 3.0 * K, 1, 1.5 * K);
  return tex(c, true, false);
}
// 로비 오른쪽 위 밝은 유리 상자 (위키미디어 2026 사진: 금속판 덩어리 옆 2층 높이에 하늘이 비친 밝은 회청색 유리, 가로 살 둘, 맨 위 줄은 어둡다)
function lobbyHiTexture() {
  const K = 32, [c, g] = canvas(1.6 * K, 9 * K), Y = (h) => c.height - h * K;
  const gr = g.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, '#506676'); gr.addColorStop(1, '#1f2a33');
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  // 아래 4.4m: 안쪽 회색 위 검은 마름모 살창 (0.32m 칸, 무늬 폭 1.6m 에 다섯 칸이라 이음매가 맞는다)
  g.fillStyle = '#5d6062'; g.fillRect(0, Y(4.4), c.width, 4.4 * K);
  g.save(); g.beginPath(); g.rect(0, Y(4.4), c.width, 4.4 * K); g.clip();
  g.strokeStyle = '#141516'; g.lineWidth = 2;
  for (let x = -6 * K; x < c.width + 6 * K; x += 0.32 * K) {
    g.beginPath(); g.moveTo(x, Y(0)); g.lineTo(x + 4.4 * K, Y(4.4)); g.stroke();
    g.beginPath(); g.moveTo(x, Y(0)); g.lineTo(x - 4.4 * K, Y(4.4)); g.stroke();
  }
  g.restore();
  const lg = g.createLinearGradient(0, Y(7.6), 0, Y(4.4)); lg.addColorStop(0, '#9fb4bf'); lg.addColorStop(1, '#c6d2d7');
  g.fillStyle = lg; g.fillRect(0, Y(7.6), c.width, 3.2 * K);
  g.fillStyle = '#3c4a54'; g.fillRect(0, Y(8.6), c.width, 1.0 * K); // 맨 위 어두운 줄
  g.fillStyle = '#2b2f33'; g.fillRect(0, 0, 3, c.height);
  for (const y of [4.4, 5.5, 6.6, 7.6, 8.6]) g.fillRect(0, Y(y) - 2, c.width, 4);
  return tex(c, true, false);
}
// 남쪽 면 아래 두 층 (같은 사진 오른쪽): 밝은 회색 판에 세로로 긴 좁은 창이 층마다 한 줄 (1.6m 한 칸)
function southTexture() {
  const K = 32, [c, g] = canvas(1.6 * K, 9 * K), Y = (h) => c.height - h * K;
  g.fillStyle = '#b4b7b8'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(0,0,0,.08)'; for (const y of [1.5, 3, 4.5, 6, 7.5]) g.fillRect(0, Y(y), c.width, 1); g.fillRect(0, 0, 1, c.height);
  for (const [y0, y1] of [[1.1, 3.0], [5.0, 6.9]]) {
    const x = 0.53 * K, w = 0.55 * K;
    g.fillStyle = '#4d5154'; g.fillRect(x - 2, Y(y1) - 2, w + 4, (y1 - y0) * K + 4);
    const gg = g.createLinearGradient(0, Y(y1), 0, Y(y0)); gg.addColorStop(0, '#5b7080'); gg.addColorStop(1, '#2c3740');
    g.fillStyle = gg; g.fillRect(x, Y(y1), w, (y1 - y0) * K);
  }
  return tex(c, true, false);
}
// 밤 무늬들: 검은 바탕에 불 켜진 곳만 (emissiveMap)
const rng = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
// 석재 덩어리 창: 낮 무늬와 같은 자리, 몇 개는 불이 꺼짐
function stoneNightTexture() {
  const K = 16, [c, g] = canvas(STONE_W * K, STONE_H * K), r = rng(21);
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  for (const [x, y, w, h] of STONE_WINS) {
    if (r() < 0.7) continue;
    const l = 0.6 + r() * 0.4, X = x * K, Y = (STONE_H - y - h) * K;
    const gr = g.createLinearGradient(0, Y, 0, Y + h * K);
    gr.addColorStop(0, `rgba(255,226,176,${l})`); gr.addColorStop(1, `rgba(200,160,110,${l * 0.8})`);
    g.fillStyle = gr; g.fillRect(X, Y, w * K, h * K);
  }
  return tex(c, true, false);
}
// 위 유리 상자 안 불빛: 8칸(12m) 한 장, 칸과 층마다 밝기가 다르고 몇 칸은 꺼짐. 천장 쪽이 밝다
const GN = 8;
function glassNightTexture(H) {
  const K = 24, PW = 1.5 * K, [c, g] = canvas(PW * GN, Math.round(H * K)), r = rng(7);
  const h = c.height, mid = h - SLAB * K;
  g.fillStyle = '#060504'; g.fillRect(0, 0, c.width, h);
  for (let i = 0; i < GN; i++) for (const [y0, y1] of [[0, mid], [mid, h]]) {
    if (r() < 0.62) continue;
    const l = 0.55 + r() * 0.45, gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, `rgba(255,236,200,${l})`); gr.addColorStop(0.25, `rgba(250,220,170,${l * 0.85})`); gr.addColorStop(1, `rgba(190,150,100,${l * 0.55})`);
    g.fillStyle = gr; g.fillRect(i * PW, y0, PW, y1 - y0);
  }
  g.fillStyle = '#0a0a0a';
  for (let i = 0; i < GN; i++) g.fillRect(i * PW, 0, 3, h); // 멀리언
  g.fillRect(0, mid - 5, c.width, 10); // 층 슬래브
  g.fillRect(0, mid - 1.0 * K, c.width, 2); g.fillRect(0, h - 1.0 * K, c.width, 2); // 난간대
  return tex(c, true, false);
}
// 로비 안 불빛 (낮 무늬와 같은 격자, 아래 살창은 틈으로만)
function lobbyNightTexture() {
  const K = 32, [c, g] = canvas(1.6 * K, 9 * K);
  const gr = g.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, '#d9b98a'); gr.addColorStop(1, '#f2dcb4');
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000'; g.fillRect(0, 0, 3, c.height);
  for (const y of [1.5, 3.0, 4.5, 6.0, 7.5]) g.fillRect(0, c.height - y * K - 2, c.width, 4);
  g.fillStyle = '#000'; g.fillRect(0, c.height - 3.0 * K, c.width, 1.5 * K);
  g.fillStyle = '#7a6448'; for (let x = 2; x < c.width; x += 4) g.fillRect(x, c.height - 3.0 * K, 1, 1.5 * K);
  return tex(c, true, false);
}
function signTexture() {
  const [c, g] = canvas(256, 96);
  g.fillStyle = '#f2f2ef'; g.font = 'bold 66px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('음 악 관', 128, 50);
  const t = tex(c, false, false); return t;
}

// ---------------------------------------------------------------- 짓기
export function buildMusic(plan, terrain, opts) {
  const group = new THREE.Group();
  if (!plan) return group;
  const { b, W, local, D } = plan;
  const B = b.base ?? b.y0;
  let gmin = Infinity;
  for (const [x, z] of plan.outline) gmin = Math.min(gmin, terrain.heightAt(x, z));
  const bottom = Math.min(gmin, B) - 2;
  const lists = { stone: [], dark: [], lobby: [], lobbyHi: [], south: [], glass: [], metal: [], fin: [], soffit: [], fence: [], rooftop: [], pv: [], pvLight: [], pvEdge: [], roofBox: [] };
  // 벽 한 장: (s,d) 두 점, y0~y1, 무늬 좌표는 미터 (u: 벽 따라 / uw, v: (y - v0) / vh). y1 이 [a 쪽, c 쪽] 이면 윗변이 기운다
  const wall = (key, a, c, y0, y1, uw, v0, vh, uStart = 0, out = 0) => {
    const [ax, az] = W(...a), [cx, cz] = W(...c), L = Math.hypot(cx - ax, cz - az);
    if (L < 1e-3) return;
    const [ya, yc] = Array.isArray(y1) ? y1 : [y1, y1];
    const g = new THREE.BufferGeometry();
    let nx = (cz - az) / L, nz = -(cx - ax) / L; // 이 방향이 바깥이 되게 점 순서를 맞춘다
    const ox = nx * out, oz = nz * out;
    const pos = [ax + ox, y0, az + oz, cx + ox, y0, cz + oz, cx + ox, yc, cz + oz, ax + ox, ya, az + oz];
    const u0 = uStart / uw, u1 = (uStart + L) / uw;
    const uv = [u0, (y0 - v0) / vh, u1, (y0 - v0) / vh, u1, (yc - v0) / vh, u0, (ya - v0) / vh];
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    g.computeVertexNormals();
    // 바깥(nx,nz)을 보게: 법선이 반대면 뒤집는다
    const n = g.attributes.normal;
    if (n.getX(0) * nx + n.getZ(0) * nz < 0) { g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); }
    lists[key].push(g);
  };
  // 바깥 방향이 (s,d) 기준 오른쪽이 되게 점을 주는 대신, wall 은 두 점 사이 법선 (dz, -dx) 를 바깥으로 본다.
  // 정면(d=0)은 바깥이 -d 쪽: s 가 커지는 방향 a→c 로 주면 (W 좌표에서) 법선이 바깥인지 아래에서 맞춘다.
  const outward = (a, c, mid) => { // mid: 덩어리 안쪽 한 점 (s,d). 안쪽을 보면 a,c 를 바꿔서 돌려준다
    const [ax, az] = W(...a), [cx, cz] = W(...c), [mx, mz] = W(...mid);
    const nx = cz - az, nz = -(cx - ax), px = (ax + cx) / 2, pz = (az + cz) / 2;
    return (mx - px) * nx + (mz - pz) * nz > 0 ? [c, a] : [a, c];
  };
  const W2 = (key, a, c, mid, y0, y1, uw, v0, vh, uStart = 0, out = 0) => {
    const [p, q] = outward(a, c, mid);
    wall(key, p, q, y0, Array.isArray(y1) && p !== a ? [y1[1], y1[0]] : y1, uw, v0, vh, uStart, out);
  };
  const top = B + LOW, sv0 = B - 0.6;
  // 석재 덩어리: 정면 곧은 부분 + 오목한 곡면 + 북쪽, 뒤
  const stoneMid = [6, 12];
  const front = [[0, 0], ...plan.curve];
  let acc = 0;
  for (let i = 1; i < front.length; i++) {
    const a = front[i - 1], c = front[i];
    W2('stone', a, c, stoneMid, bottom, top, STONE_W, sv0, STONE_H, acc);
    acc += Math.hypot(c[0] - a[0], c[1] - a[1]);
  }
  W2('stone', [0, 0], [0, D], stoneMid, bottom, top, STONE_W, sv0, STONE_H, 3);
  W2('stone', [0, D], [STONE_END, D], stoneMid, bottom, top, STONE_W, sv0, STONE_H, 7);
  // 금속판 덩어리: 정면, 남쪽, 뒤, 로비 쪽 옆면
  const darkMid = [29, 12];
  W2('dark', [DARK_START, 0], [plan.L, 0], darkMid, bottom, top, 4, B, 4);
  // 남쪽 면: 정면 모서리 1.5m 만 금속판이 감싸고 나머지는 밝은 회색 판 + 세로 창 (사진 오른쪽)
  W2('dark', [plan.L, 0], [plan.L, 1.5], darkMid, bottom, top, 4, B, 4);
  W2('south', [plan.L, 1.5], [plan.L, D], darkMid, bottom, top, 1.6, B, 9);
  W2('dark', [STONE_END, D], [plan.L, D], darkMid, bottom, top, 4, B, 4);
  W2('dark', [DARK_START, 0], [DARK_START, RECESS], darkMid, bottom, top, 4, B, 4);
  // 로비 유리 (들어간 면): 테라스 위 2층 높이까지 검은 마름모 살창, 그 위 밝은 유리 띠와 맨 위 어두운 줄이 로비 폭 전체에 (고해상도 사진)
  W2('lobbyHi', [STONE_END, RECESS], [DARK_START, RECESS], [20, 10], bottom, top, 1.6, B, 9);
  // 1층 유리 현관: 앞면(d 0.3)과 계단 쪽 옆면. 무늬는 로비 유리의 가운데 줄(살창 없는 격자)을 쓴다
  W2('lobby', [VEST_S0, VEST_D], [VEST_END, VEST_D], [15, 3], bottom, B + VEST_H, 1.6, B - 3.1, 9);
  W2('lobby', [VEST_END, VEST_D], [VEST_END, RECESS], [15, 3], bottom, B + VEST_H, 1.6, B - 3.1, 9);
  // 북쪽 면 계단실 유리 띠 (북서쪽 길 사진)
  W2('lobby', [0, D * 0.42], [0, D * 0.42 + 3.2], stoneMid, B, top - 0.4, 1.6, B, 9, 0, 0.03);
  // 로비 쪽 금속판 면의 가로 창 두 줄
  for (const y of [B + 2.4, B + 5.6]) W2('lobby', [DARK_START, 1.0], [DARK_START, 5.0], darkMid, y, y + 0.9, 1.6, y - 1.5, 9, 0, 0.03);

  // 위 유리 상자: 바닥 띠(짙은 금속), 유리, 흰 핀, 내민 지붕판 (V 자). 지붕판 윗면 높이 hAt(s), 밑면(= 유리 위) rbAt(s)
  const box = [[0, 0], [plan.L, 0], [plan.L, D], [0, D]], mid = [plan.L / 2, D / 2];
  const hAt = (s) => B + (s <= VALLEY ? ROOF_N + (ROOF_V - ROOF_N) * s / VALLEY : ROOF_V + (ROOF_S - ROOF_V) * (s - VALLEY) / (plan.L - VALLEY));
  const rbAt = (s) => hAt(s) - ROOF_T;
  const gH = Math.max(rbAt(0), rbAt(plan.L)) - (top + BAND);
  for (let i = 0; i < 4; i++) {
    const a = box[i], c = box[(i + 1) % 4];
    W2('metal', a, c, mid, top, top + BAND, 4, top, 4, 0, 0.9);
    // 앞뒤 벽은 골(VALLEY)에서 나눠 윗변이 지붕을 따른다
    const cuts = a[0] !== c[0] ? [a, [VALLEY, a[1]], c] : [a, c];
    let u = 0;
    for (let k = 0; k + 1 < cuts.length; k++) {
      const p = cuts[k], q = cuts[k + 1];
      W2('glass', p, q, mid, top + BAND, [rbAt(p[0]), rbAt(q[0])], 1.5, top + BAND, gH, u);
      u += Math.hypot(q[0] - p[0], q[1] - p[1]);
    }
  }
  // 바닥 띠 밑면과 위, 상자 밑면(로비 위 처마)
  const flat = (key, poly, y, down = false) => {
    const sh = new THREE.Shape(poly.map(([s, d]) => { const [x, z] = W(s, d); return new THREE.Vector2(x, -z); }));
    const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
    if (down) { const idx = g.index.array; for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]]; g.computeVertexNormals(); }
    lists[key].push(g);
  };
  const grow = (d) => [[-d, -d], [plan.L + d, -d], [plan.L + d, D + d], [-d, D + d]];
  flat('soffit', grow(0.9), top - 0.001, true);
  flat('metal', grow(0.9), top + BAND);
  // 흰 핀: 상자 둘레 1.5m 마다, 유리에서 0.75m 앞, 지붕판 밑까지
  for (let i = 0; i < 4; i++) {
    const a = box[i], c = box[(i + 1) % 4], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const ts = (c[0] - a[0]) / L, td = (c[1] - a[1]) / L;
    // 바깥 쪽 (s,d) 법선
    let ns = td, nd = -ts;
    if ((mid[0] - a[0]) * ns + (mid[1] - a[1]) * nd > 0) { ns = -ns; nd = -nd; }
    for (let t = 0.75; t < L - 0.3; t += 1.5) {
      const fs = a[0] + ts * t, [x, z] = W(fs + ns * 0.75, a[1] + td * t + nd * 0.75);
      const finH = rbAt(Math.max(-OVER, Math.min(plan.L + OVER, fs + ns * 0.75))) - (top + BAND);
      const g = new THREE.BoxGeometry(0.22, finH, 0.22); g.translate(x, top + BAND + finH / 2, z);
      lists.fin.push(g);
    }
  }
  // 지붕판: 1.2m 내밀고, 윗면과 밑면 모두 s = VALLEY 에서 꺾인 V (남쪽이 높다)
  {
    const pts = [], idx = [], tp = [], ti = [];
    const v = (s, d, y) => { const [x, z] = W(s, d); pts.push(x, y, z); return pts.length / 3 - 1; };
    const vt = (s, d, y) => { const [x, z] = W(s, d); tp.push(x, y, z); return tp.length / 3 - 1; };
    const quad = (a, c2, d2, e) => idx.push(a, c2, d2, a, d2, e);
    const s0 = -OVER, s1 = plan.L + OVER, d0 = -OVER, d1 = D + OVER;
    for (const [sa, sb] of [[s0, VALLEY], [VALLEY, s1]]) {
      // 윗면 (밝은 회색 막, 따로 rooftop)
      { const a = vt(sa, d0, hAt(sa)), c2 = vt(sb, d0, hAt(sb)), d2 = vt(sb, d1, hAt(sb)), e = vt(sa, d1, hAt(sa)); ti.push(a, c2, d2, a, d2, e); }
      // 앞뒤 옆면
      quad(v(sa, d0, rbAt(sa)), v(sb, d0, rbAt(sb)), v(sb, d0, hAt(sb)), v(sa, d0, hAt(sa)));
      quad(v(sb, d1, rbAt(sb)), v(sa, d1, rbAt(sa)), v(sa, d1, hAt(sa)), v(sb, d1, hAt(sb)));
      // 밑면 (유리 상자 윗면도 덮는다)
      quad(v(sa, d1, rbAt(sa)), v(sb, d1, rbAt(sb)), v(sb, d0, rbAt(sb)), v(sa, d0, rbAt(sa)));
    }
    quad(v(s0, d1, rbAt(s0)), v(s0, d0, rbAt(s0)), v(s0, d0, hAt(s0)), v(s0, d1, hAt(s0)));
    quad(v(s1, d0, rbAt(s1)), v(s1, d1, rbAt(s1)), v(s1, d1, hAt(s1)), v(s1, d0, hAt(s1)));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pts.length / 3) * 2).fill(0), 2));
    g.setIndex(idx); g.computeVertexNormals();
    lists.roof = [g];
    const gt = new THREE.BufferGeometry();
    gt.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
    gt.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((tp.length / 3) * 2).fill(0), 2));
    gt.setIndex(ti); gt.computeVertexNormals();
    lists.rooftop.push(gt);
  }
  // 옥상 (V-World 항공사진. 항공사진 지붕 네 모서리를 이 윤곽 + 지붕판 내민 길이에 맞추면 4m 북쪽으로 옮겨진다): 윗면은 밝은 회색 막.
  // 정면에서 d 16.5 안쪽(서쪽) 지붕은 비었고, 동쪽 반에 태양광 판 줄(북쪽 끝 짙은 두 줄, 가운데 s 7.5 ~ 16 다섯 줄, 남쪽 끝 두 줄)과
  // 짙은 천창·설비 상자. 높이는 그 자리 지붕(hAt)을 따른다 (어느 것도 골 s = VALLEY 를 넘지 않는다)
  {
    const slab = (key, sa, sb, da, db, lo, hi) => {
      const pts = [];
      const P = (s, d, y) => { const [x, z] = W(s, d); return [x, y, z]; };
      const c = [[sa, da], [sb, da], [sb, db], [sa, db]];
      const L0 = c.map(([s, d]) => P(s, d, hAt(s) + lo)), H0 = c.map(([s, d]) => P(s, d, hAt(s) + hi));
      const tri = (a, b2, c2) => pts.push(...a, ...b2, ...c2);
      tri(H0[0], H0[2], H0[1]); tri(H0[0], H0[3], H0[2]);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(L0[i], L0[j], H0[j]); tri(L0[i], H0[j], H0[i]); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.computeVertexNormals();
      lists[key].push(g);
    };
    const rows = (key, sa, n, step, depth, da, db) => {
      for (let k = 0; k < n; k++) { const a = sa + k * step; slab(key, a, a + depth, da, db, 0.05, 0.5); slab('pvEdge', a + depth - 0.12, a + depth, da, db, 0.05, 0.56); }
    };
    rows('pv', 0.0, 2, 1.5, 1.1, 20.6, 36.5);        // 북쪽 끝 짙은 판 두 줄
    rows('pvLight', 7.5, 5, 1.8, 1.2, 17.0, 38.0);   // 가운데 다섯 줄 (항공사진에서 하늘이 비쳐 밝은 판)
    rows('pvLight', 28.8, 2, 2.0, 1.2, 17.0, 38.6);  // 남쪽 끝 두 줄
    slab('roofBox', 4.5, 6.1, 16.8, 37.8, 0, 0.5);   // 긴 짙은 띠 (천창)
    slab('roofBox', 23.7, 26.5, 17.0, 24.4, 0, 0.7); // 짙은 네모 둘 (천창)
    slab('roofBox', 22.3, 25.2, 26.0, 32.6, 0, 0.7);
    slab('roofBox', 26.8, 28.2, 25.6, 37.8, 0, 0.4); // 짧은 짙은 띠
  }

  // 붉은 갈색 나무 울타리 (사진: 금속판 덩어리 앞 잔디 끝에서 남쪽 끝 너머까지, 사람 허리 높이 세로 판자, 2m 마다 기둥)
  const colliders = [];
  {
    const s0 = DARK_START - 0.5, s1 = plan.L + 5, dF = -3.0, Hf = 1.15;
    for (let s = s0; s < s1 - 1e-6; s += 0.16) {
      const [x, z] = W(s, dF), y = terrain.heightAt(x, z);
      const g = new THREE.BoxGeometry(0.11, Hf, 0.04); g.rotateY(Math.atan2(plan.u[0], plan.u[1]) + Math.PI / 2); g.translate(x, y + Hf / 2, z); lists.fence.push(g);
    }
    for (let s = s0; s <= s1 + 1e-6; s += 2) {
      const [x, z] = W(s, dF), y = terrain.heightAt(x, z);
      const g = new THREE.BoxGeometry(0.14, Hf + 0.15, 0.14); g.translate(x, y + (Hf + 0.15) / 2, z); lists.fence.push(g);
    }
    for (let s = s0; s < s1 - 1e-6; s += 2) {
      const [xa, za] = W(s, dF + 0.07), [xb, zb] = W(Math.min(s1, s + 2), dF + 0.07), ya = terrain.heightAt(xa, za), yb = terrain.heightAt(xb, zb);
      const L2 = Math.hypot(xb - xa, zb - za), g = new THREE.BoxGeometry(L2, 0.08, 0.06);
      g.rotateZ(Math.atan2(yb - ya, L2)); g.rotateY(-Math.atan2(zb - za, xb - xa)); g.translate((xa + xb) / 2, (ya + yb) / 2 + Hf - 0.12, (za + zb) / 2); lists.fence.push(g);
      const n = Math.ceil(L2 / 0.8);
      for (let k = 0; k <= n; k++) { const t = k / n, x = xa + (xb - xa) * t, z = za + (zb - za) * t; colliders.push({ x, z, r: 0.45, h: 1.2 }); }
    }
  }
  group.userData.colliders = colliders;

  const M = {
    stone: new THREE.MeshStandardMaterial({ map: stoneTexture(), emissiveMap: stoneNightTexture(), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.85 }),
    dark: new THREE.MeshStandardMaterial({ map: darkTexture(), roughness: 0.5, metalness: 0 }),
    lobby: new THREE.MeshStandardMaterial({ map: lobbyTexture(), emissiveMap: lobbyNightTexture(), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.25, metalness: 0.1 }),
    lobbyHi: new THREE.MeshStandardMaterial({ map: lobbyHiTexture(), emissiveMap: lobbyNightTexture(), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.25, metalness: 0.1 }),
    south: new THREE.MeshStandardMaterial({ map: southTexture(), roughness: 0.8 }),
    fence: new THREE.MeshStandardMaterial({ color: '#7b4532', roughness: 0.9 }),
    glass: (() => { const t = glassTexture(gH); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.2, metalness: 0 }); })(), // 하늘이 비친 밝은 유리
    metal: new THREE.MeshStandardMaterial({ color: '#66686c', roughness: 0.55, metalness: 0, side: THREE.DoubleSide }),
    soffit: new THREE.MeshStandardMaterial({ color: '#5a5c60', roughness: 0.7 }),
    fin: new THREE.MeshStandardMaterial({ color: '#eef0f0', roughness: 0.5 }),
    roof: new THREE.MeshStandardMaterial({ color: '#6a6c70', roughness: 0.55, metalness: 0, side: THREE.DoubleSide }),
    rooftop: new THREE.MeshStandardMaterial({ color: '#c6c9c7', roughness: 0.85, metalness: 0, side: THREE.DoubleSide }), // 항공사진의 밝은 지붕 (색은 눈으로)
    pv: new THREE.MeshStandardMaterial({ color: '#2d3a4d', roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide }),
    pvLight: new THREE.MeshStandardMaterial({ color: '#7e8892', roughness: 0.3, metalness: 0.3, side: THREE.DoubleSide }),
    pvEdge: new THREE.MeshStandardMaterial({ color: '#d4d6d7', roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }),
    roofBox: new THREE.MeshStandardMaterial({ color: '#3d4347', roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide }),
  };
  // 밤: 유리 상자는 하늘빛 대신 안쪽 불빛 (낮 emissive 를 밤 무늬로 바꿔 섞는다), 석재 창과 로비도 켜짐
  const night = { value: 0 }, nightMap = { value: glassNightTexture(gH) };
  M.glass.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = night; sh.uniforms.uNightMap = nightMap;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; uniform sampler2D uNightMap;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance = mix(totalEmissiveRadiance, texture2D(uNightMap, vec2(vEmissiveMapUv.x / ${GN}.0, vEmissiveMapUv.y)).rgb * 1.15, uNight);`);
  };
  group.userData.setNight = (win) => {
    night.value = win;
    M.stone.emissiveIntensity = win * 0.8;
    M.lobby.emissiveIntensity = win * 0.55; M.lobbyHi.emissiveIntensity = win * 0.55;
  };
  for (const [k, list] of Object.entries(lists)) {
    if (!list.length) continue;
    const m = new THREE.Mesh(mergeGeometries(list.map((g) => g.index ? g.toNonIndexed() : g).map((g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 2).fill(0), 2)); return g; }), false), M[k]);
    m.castShadow = opts.shadows && k !== 'soffit'; m.receiveShadow = opts.shadows;
    group.add(m);
  }
  // '음악관' 흰 글자: 금속판 정면 왼쪽 위
  {
    const [x, z] = W(DARK_START + 2.1, -0.04), g = new THREE.PlaneGeometry(2.6, 0.95);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: signTexture(), transparent: true, roughness: 0.6 }));
    m.position.set(x, B + 6.6, z);
    const [nx, nz] = [-plan.iv[0], -plan.iv[1]]; // 정면 바깥
    m.rotation.y = Math.atan2(nx, nz);
    group.add(m);
  }
  return group;
}

// ---------------------------------------------------------------- 정면 잔디 계단
// 사진(위키미디어 '서울시립대 음악관.jpg' 2026-05, 남서쪽 아래 잔디에서): 화강석 턱을 두른 넓은 잔디 단이 여러 켜, 단 위에 흰 공 조명.
// 수치지형도 계단 면(C039 …439, …440)과 항공사진의 호: 단은 건물 앞이 아니라 서쪽 길 건너, 북서쪽 둥근 마당 (192.5, -64) 을
// 가운데로 한 동심 호(반지름 25.3 ~ 43.2m, 방위 동쪽에서 남쪽으로 9 ~ 91°). 가운데(북서) 쪽이 낮다: 등고선 35m 가 반지름 29m,
// 40m 가 반지름 53m 언저리. 방위 50.6° 의 틈(수치지형도 …439 와 …440 사이, 폭 2.5m)은 계단이 아니라 층층 물길:
// 위키미디어 '서울시립대학교 노천극장.jpg'(2011-04) 는 단 가운데를 흰 돌 테두리 칸이 단마다 한 칸씩 내려오고 칸 안에 물이 고였다.
// V-World 항공사진도 같은 자리 (202.5, -51) → (221, -30) 에 흰 테두리 네모 칸이 2.5m 마다 줄지어 있다 (둘레길 바깥 끝부터 맨 위 턱 2m 너머까지).
// 지형(2.5m 격자)으로는 3m 폭 단을 못 만들어서, 단마다 평평한 잔디 판(걸을 수 있는 면)을 깔고 그 밑 땅을 낮춘다.
const T = { C: [192.5, -64.0], rIn: 25.3, rOut: 43.2, n: 6, a0: 9.0 * Math.PI / 180, a1: 91.0 * Math.PI / 180, chan: 50.6 * Math.PI / 180, chanW: 2.5, cap: 0.35, blend: 10, edge: 4 };

// 하늘못 물가 나무 무대 데크: 수치지형도 옹벽(F004, 못 쪽 노란 선)과 도로 경계(A001), 항공사진의 회색 부채꼴이 잔디 계단과
// 같은 가운데 둘레에 반지름 6.5(못 가 옹벽) ~ 14.3m, 방위 9 ~ 96°.
// 사진(2024~2026 블로그, /workspace/uos-online-research/photos/haneulmot-deck, 보수공사 '나무판자로 된 부채꼴 모양 공간, 여기서 영화 상영'):
//   잔디 단 아래 둘레길 앞에 반원 나무 무대 데크가 평평하게 한 판, 둘레길보다 한 뼘 높고 앞 끝에 짙은 돌 턱.
//   판재는 둘레를 따라 돌고(바랜 회갈색), 못 쪽과 양 끝은 쇠기둥에 나무 손잡이, 가는 쇠줄 난간. 그 뒤가 못. 에어스크린을 데크 위에 세운다
// 둘레길(반지름 14.3 ~ 16.6, 항공사진 밝은 회색 포장 띠)은 데크와 한 몸으로 판을 깐다 (데크 밑 땅을 낮춘 자리가 길 밑까지 온다)
const PS = { rIn: 6.5, rOut: 14.3, ring: 16.6, n: 6, a0: 9 * Math.PI / 180, a1: 96 * Math.PI / 180, pad: 2.7, edge: 2.5, cap: 0.4, lift: 0.22, rail: 1.05 };

// 단 자리와 높이. 지형을 고친다 (지형 메시 전에, 건물 터 다지기 뒤에). level: 하늘못 수면 높이
export function planMusicLawn(plan, terrain, level = null) {
  if (!plan) return null;
  const C = T.C, dir = (a) => [Math.cos(a), Math.sin(a)];
  const at = (r, a) => [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r];
  // 아래(둥근 마당 쪽)와 위(단 바깥 둘레) 높이: 원래 땅을 여러 방위에서 재어 평균
  const avg = (r) => { let t = 0, k = 0; for (let a = T.a0; a <= T.a1 + 1e-6; a += (T.a1 - T.a0) / 8) { const [x, z] = at(r, a); t += terrain.heightAt(x, z); k++; } return t / k; };
  const Yb0 = avg(T.rIn - 3), Yt0 = avg(T.rOut + 3);
  const riser = Math.max(0.35, Math.min(0.7, (Yt0 - Yb0) / (T.n + 1)));
  const Yb = Yb0, Yt = Yb + (T.n + 1) * riser, dep = (T.rOut - T.rIn) / T.n;
  const treads = [];
  for (let k = 0; k < T.n; k++) treads.push({ k, r0: T.rIn + k * dep, r1: T.rIn + (k + 1) * dep, y: Yb + (k + 1) * riser });
  const treadY = (r) => (r < T.rIn ? Yb : r >= T.rOut ? Yt : treads[Math.min(T.n - 1, Math.floor((r - T.rIn) / dep))].y);
  // 지형: 단 밑은 판보다 낮게(격자 사이 보간까지 생각해 7m 안쪽 판 높이 기준), 안팎 둘레는 원래 땅으로 잇는다
  const { nx, nz, step, x0, z0 } = terrain, h = terrain.h;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * step, z = z0 + j * step, dx = x - C[0], dz = z - C[1];
    const r = Math.hypot(dx, dz);
    // 격자(2.5m) 보간이 판 위로 솟지 않게, 가장자리 바깥 3m(PAD)까지는 단 쪽 낮은 땅을 그대로 두고 그다음에 원래 땅으로 잇는다
    const PAD = 3;
    if (r < T.rIn - PAD - 6 || r > T.rOut + PAD + T.blend) continue;
    const a = Math.atan2(dz, dx), pa = PAD / Math.max(r, 1), m = T.edge / Math.max(r, 1);
    if (a < T.a0 - pa - m || a > T.a1 + pa + m) continue;
    const k = j * nx + i, orig = h[k];
    let v;
    if (r < T.rIn) { const t = Math.max(0, (T.rIn - PAD - r) / 6), s = t * t * (3 - 2 * t); v = (Yb - 0.05) * (1 - s) + orig * s; } // 둥근 마당 쪽 평지
    else if (r <= T.rOut) v = treadY(r - 7.1) - 0.3;
    else if (r <= T.rOut + PAD) v = Yt - 0.05 - 0.45 * (1 - (r - T.rOut) / PAD); // 맨 위 턱 뒤: 살짝 낮게 (턱 윗돌이 덮는다)
    else { const t = Math.min(1, (r - T.rOut - PAD) / T.blend), s = t * t * (3 - 2 * t); v = (Yt - 0.05) * (1 - s) + orig * s; }
    // 옆 가장자리: 방위 밖 PAD 너머로 갈수록 원래 땅
    const e = a < T.a0 - pa ? (T.a0 - pa - a) / m : a > T.a1 + pa ? (a - T.a1 - pa) / m : 0;
    const s = e * e * (3 - 2 * e);
    h[k] = v * (1 - s) + orig * s;
  }
  // 하늘못 물가 나무 데크: 둘레길(바깥 0.5m 땅 가운데 가장 높은 곳)보다 한 뼘 높은 판 하나. 판 밑과 양옆 pad 까지 땅을 낮춘다 (옛 돌계단 높이 계산을 그대로 써 판보다 낮다)
  let pond = null;
  if (level !== null) {
    let Ytop = -Infinity;
    for (let k = 0; k <= 8; k++) for (const rr of [PS.rOut + 0.5, PS.ring]) { const [x, z] = at(rr, PS.a0 + (PS.a1 - PS.a0) * k / 8); Ytop = Math.max(Ytop, terrain.heightAt(x, z)); }
    const Ybot = level + 0.45, riser = (Ytop - Ybot) / PS.n, pdep = (PS.rOut - PS.rIn) / PS.n;
    const ptreads = [];
    for (let k = 0; k < PS.n; k++) ptreads.push({ k, r0: PS.rIn + k * pdep, r1: PS.rIn + (k + 1) * pdep, y: Ybot + k * riser });
    const pY = (r) => ptreads[Math.max(0, Math.min(PS.n - 1, Math.floor((r - PS.rIn) / pdep)))].y;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, z = z0 + j * step, dx = x - C[0], dz = z - C[1], r = Math.hypot(dx, dz);
      if (r < PS.rIn - 0.2 || r > PS.rOut + 0.4) continue; // 이보다 바깥 격자점이 높아도 보간은 갓돌(rOut - cap) 밖에서 끝난다
      const a = Math.atan2(dz, dx), pa = PS.pad / r, m = PS.edge / r;
      if (a < PS.a0 - pa - m || a > PS.a1 + pa + m) continue;
      // 격자 보간이 2.6m 안 판 위로 솟지 않게. 양 끝 바깥(돌벽 너머)은 한 단만 물려 덜 낮춘다 (못 쪽 땅은 원래 단보다 낮다)
      // 갓돌 바로 안팎 격자점(r > rOut - cap - 0.6)은 맨 위 단 바로 밑까지만: 둘레 포장 띠 바깥 땅이 덜 꺼진다
      const inside = a >= PS.a0 - 2.6 / r && a <= PS.a1 + 2.6 / r, k = j * nx + i, orig = h[k];
      const v = Math.min(orig, r > PS.rOut - PS.cap - 0.6 ? Ytop - riser - 0.06 : inside ? pY(r - 2.6) - 0.12 : pY(r - 1.3) - 0.05);
      const e = a < PS.a0 - pa ? (PS.a0 - pa - a) / m : a > PS.a1 + pa ? (a - PS.a1 - pa) / m : 0, sm = e * e * (3 - 2 * e);
      h[k] = v * (1 - sm) + orig * sm;
    }
    const pkeep = [];
    const w0 = PS.a0 - (PS.pad + 0.5) / PS.rOut, w1 = PS.a1 + (PS.pad + 0.5) / PS.rOut;
    for (let a = w0; a <= w1 + 1e-6; a += (w1 - w0) / 16) pkeep.push(at(PS.ring + 0.3, a));
    for (let a = w1; a >= w0 - 1e-6; a -= (w1 - w0) / 16) pkeep.push(at(PS.rIn - 1.3, a));
    pond = { Ytop, Ybot, riser, dep: pdep, treads: ptreads, level, keep: pkeep, deck: Ytop + 0.04 + PS.lift };
  }
  // 나무, 시설을 두지 않을 자리 (단 둘레)
  const keep = [];
  for (let a = T.a0 - 0.05; a <= T.a1 + 0.05001; a += 0.05) keep.push(at(T.rIn - 2, a));
  for (let a = T.a1 + 0.05; a >= T.a0 - 0.05; a -= 0.05) keep.push(at(T.rOut + 2, a));
  // 단 위에서 음악관 정면까지 (서쪽 주차 길과 그 둘레): 위키미디어 2026-05 사진은 탁 트인 잔디와 길, 낮은 관목뿐이라 나무를 심지 않는다 (가로등은 선다)
  const noTree = [];
  for (let a = 3; a <= 80.001; a += 7) noTree.push(at(T.rOut + 1, a * Math.PI / 180));
  noTree.push(plan.W(plan.L + 2, -0.5), plan.W(-2, -0.5));
  return { C, dir, at, Yb, Yt, riser, dep, treads, keep, noTree, pond };
}

// 데크 판재: 한 장 = 둘레 방향 2.4m x 반지름 방향 1.2m, 판 8장 (폭 15cm), 판마다 조금씩 다른 바랜 회갈색과 결, 이음 줄
function deckTexture() {
  const [c, g] = canvas(512, 256);
  let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let k = 0; k < 8; k++) {
    const y = k * 32, l = (r() - 0.5) * 22;
    g.fillStyle = `rgb(${150 + l},${128 + l},${106 + l * 0.8})`; g.fillRect(0, y, 512, 32);
    for (let i = 0; i < 26; i++) { const ly = y + 3 + r() * 26, a = 0.05 + r() * 0.08; g.fillStyle = `rgba(70,52,38,${a})`; g.fillRect(r() * 512, ly, 60 + r() * 220, 1); }
    g.fillStyle = 'rgba(40,30,22,0.55)'; g.fillRect(0, y, 512, 2); // 판 사이 틈
    const j = r() * 512; g.fillRect(j, y, 2, 32); // 판 끝 이음
  }
  return tex(c);
}

function grassTexture() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#6e8f4e'; g.fillRect(0, 0, 128, 128);
  let s = 3; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 2200; i++) { const l = (r() - 0.5) * 40; g.fillStyle = `rgb(${110 + l},${143 + l},${78 + l * 0.6})`; g.fillRect(r() * 128, r() * 128, 2, 2); }
  return tex(c);
}

// 잔디 판 재질 (바닥 잔디처럼 계절 색과 눈). 무늬 좌표는 3m 한 장. 시대융합관 잔디 계단도 쓴다
export function lawnGrassMaterial(opts) {
  const m = new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.95, side: THREE.DoubleSide });
  if (opts.grassU) m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrass = opts.grassU; sh.uniforms.uSnow = opts.snowU || { value: 0 };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uGrass; uniform float uSnow;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= uGrass; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.92, 0.95), uSnow * 0.85);');
  };
  return m;
}

// 잔디 판, 화강석 턱과 앞면, 옆 마감, 곧은 계단, 흰 공 조명. { group, surfaces, colliders }
export function buildMusicLawn(lawn, terrain, opts) {
  const group = new THREE.Group(), surfaces = [], colliders = [];
  if (!lawn) return { group, surfaces, colliders };
  const { at, treads, Yb, Yt, dep } = lawn;
  const grass = { p: [], uv: [], i: [] }, stone = { p: [], i: [] };
  const vtx = (B, x, y, z) => { B.p.push(x, y, z); if (B.uv) B.uv.push(x / 3, z / 3); return B.p.length / 3 - 1; };
  const quad = (B, a, b, c, d) => { const k = [a, b, c, d].map((q) => vtx(B, ...q)); B.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); };
  const P3 = (r, a, y) => { const [x, z] = at(r, a); return [x, y, z]; };
  const rect = (r0, r1, a0, a1, y) => { // 걸을 수 있는 면: 토막을 바깥 둘레 현 길이만큼 덮는 네모
    const am = (a0 + a1) / 2, [cx, cz] = at((r0 + r1) / 2, am), ox = Math.cos(am), oz = Math.sin(am), half = Math.sin((a1 - a0) / 2) * r1 + 0.15;
    const cs = [P3(r0, a0, 0), P3(r0, a1, 0), P3(r1, a1, 0), P3(r1, a0, 0)];
    surfaces.push({ e: { x: cx, z: cz, tx: -oz, tz: ox, nx: ox, nz: oz }, u0: -half, u1: half, v0: -(r1 - r0) / 2, v1: (r1 - r0) / 2, y,
      minx: Math.min(...cs.map((p) => p[0])) - 1, maxx: Math.max(...cs.map((p) => p[0])) + 1, minz: Math.min(...cs.map((p) => p[2])) - 1, maxz: Math.max(...cs.map((p) => p[2])) + 1 });
  };
  // 호를 약 2m 토막으로. 물길 자리(방위 chan ± 폭/2, 반지름마다 각이 다르니 바깥 둘레 기준)는 비운다 (안쪽 단에서 물길보다 좁은 틈은 물길 돌이 덮는다)
  const SW = T.chanW / 2 / T.rOut, n0 = Math.ceil((T.a1 - T.a0) * T.rOut / 2.0);
  const angs = [...new Set([...[...Array(n0 + 1)].map((_, k) => T.a0 + (T.a1 - T.a0) * k / n0).filter((a) => Math.abs(a - T.chan) > SW), T.chan - SW, T.chan + SW].map((v) => +v.toFixed(6)))].sort((p, q) => p - q);
  const inChan = (a0, a1) => Math.abs((a0 + a1) / 2 - T.chan) < SW;
  // 턱: 단 안쪽 끝마다 (가운데를 바라보는 앞면). 맨 바깥 턱은 위 평지(Yt) 끝
  const edges = treads.map((t) => ({ r: t.r0, yTop: t.y, yBot: t.k === 0 ? Yb : treads[t.k - 1].y }));
  edges.push({ r: T.rOut, yTop: Yt, yBot: treads[treads.length - 1].y });
  for (let s = 0; s + 1 < angs.length; s++) {
    const a0 = angs[s], a1 = angs[s + 1];
    if (inChan(a0, a1)) continue;
    for (const t of treads) {
      // 판: 턱 윗돌 바깥부터 다음 턱까지
      quad(grass, P3(t.r0 + T.cap, a0, t.y), P3(t.r0 + T.cap, a1, t.y), P3(t.r1, a1, t.y), P3(t.r1, a0, t.y));
      rect(t.r0, t.r1, a0, a1, t.y);
    }
    for (const E of edges) {
      const top = E.yTop + 0.04;
      quad(stone, P3(E.r, a0, top), P3(E.r, a1, top), P3(E.r + T.cap, a1, top), P3(E.r + T.cap, a0, top)); // 윗돌 (폭 0.35m)
      quad(stone, P3(E.r, a0, top), P3(E.r, a1, top), P3(E.r, a1, E.yBot - 0.15), P3(E.r, a0, E.yBot - 0.15));
    }
  }
  // 층층 물길: 칸마다 양옆 테두리(위 0.3m), 아래쪽 끝 넘침턱(0.17m), 어두운 돌 바닥, 물. 칸 = 둘레길 바깥 끝 ~ 첫 턱 사이 평지 셋, 단마다 하나, 맨 위 턱 너머 하나.
  // 평지 칸은 둥근 마당 쪽으로 0.1m 씩 낮게, 맨 위 칸은 뒤 땅 높이에 맞춘다 (턱 뒤 땅이 맨 위 턱보다 낮다)
  const CW = T.chanW / 2, RIM = 0.35, [sx, sz] = [Math.cos(T.chan), Math.sin(T.chan)], rotY = Math.atan2(sx, sz);
  const cells = [], flat0 = PS.ring, flatN = 3, fl = (T.rIn - flat0) / flatN;
  // 평지 칸 바닥은 칸 밑 땅(격자 보간이라 몇 cm 들쭉날쭉) 가장 높은 곳보다 위에. 위 칸보다 높지 않게
  const under = (ra, rb) => { let m = -Infinity; for (let r = ra; r <= rb + 1e-6; r += 0.5) for (let u = -CW; u <= CW + 1e-6; u += CW / 3) m = Math.max(m, terrain.heightAt(lawn.C[0] + sx * r - sz * u, lawn.C[1] + sz * r + sx * u)); return m; };
  for (let k = 0; k < flatN; k++) cells.push({ ra: flat0 + k * fl, rb: flat0 + (k + 1) * fl, y: Math.max(Yb - 0.1 * (flatN - 1 - k), under(flat0 + k * fl, flat0 + (k + 1) * fl) + 0.08) });
  for (let k = flatN - 2; k >= 0; k--) cells[k].y = Math.min(cells[k].y, cells[k + 1].y);
  for (const t of treads) cells.push({ ra: t.r0, rb: t.r1, y: t.y });
  const topEnd = T.rOut + 1.9;
  cells.push({ ra: T.rOut, rb: topEnd, y: Math.min(Yt, terrain.heightAt(...at(topEnd, T.chan)) + 0.05) });
  const rimG = [], bedG = [], waterG = [], fallG = [];
  const box = (L, ra, rb, u0, u1, y0, y1) => {
    const g = new THREE.BoxGeometry(u1 - u0, y1 - y0, rb - ra), rc = (ra + rb) / 2, uc = (u0 + u1) / 2;
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(rotY));
    g.translate(lawn.C[0] + sx * rc - sz * uc, (y0 + y1) / 2, lawn.C[1] + sz * rc + sx * uc);
    L.push(g);
  };
  const walk = (ra, rb, u0, u1, y) => {
    const rc = (ra + rb) / 2, x = lawn.C[0] + sx * rc, z = lawn.C[1] + sz * rc;
    surfaces.push({ e: { x, z, tx: -sz, tz: sx, nx: sx, nz: sz }, u0, u1, v0: ra - rc, v1: rb - rc, y, minx: x - 3, maxx: x + 3, minz: z - 3, maxz: z + 3 });
  };
  cells.forEach((c, k) => {
    const prev = cells[k - 1], base = Math.min(c.y, prev ? prev.y : c.y) - 0.5, w = c.y + 0.15;
    for (const sg of [-1, 1]) { box(rimG, c.ra, c.rb, sg > 0 ? CW - RIM : -CW, sg > 0 ? CW : -CW + RIM, base, c.y + 0.3); walk(c.ra, c.rb, sg > 0 ? CW - RIM : -CW, sg > 0 ? CW : -CW + RIM, c.y + 0.3); }
    const wr = prev ? 0.17 : 0.3; // 맨 아래 칸 끝은 막는 턱
    box(rimG, c.ra - 0.05, c.ra + 0.3, -CW, CW, base, c.y + wr); walk(c.ra - 0.05, c.ra + 0.3, -CW, CW, c.y + wr);
    box(bedG, c.ra + 0.3, c.rb, -CW + RIM, CW - RIM, base, c.y + 0.03); walk(c.ra + 0.3, c.rb, -CW + RIM, CW - RIM, c.y + 0.03);
    { const g = new THREE.PlaneGeometry(2 * (CW - RIM), c.rb - c.ra - 0.3); g.rotateX(-Math.PI / 2); g.applyMatrix4(new THREE.Matrix4().makeRotationY(rotY)); const rc = (c.ra + 0.3 + c.rb) / 2; g.translate(lawn.C[0] + sx * rc, w, lawn.C[1] + sz * rc); waterG.push(g); }
    if (prev && c.y + wr - (prev.y + 0.15) > 0.05) { // 넘침턱 아래쪽 면을 타고 아래 칸 물로 떨어지는 물막
      const y0 = prev.y + 0.15, y1 = c.y + wr, g = new THREE.PlaneGeometry(2 * (CW - RIM) - 0.1, y1 - y0);
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(rotY)); g.translate(lawn.C[0] + sx * (c.ra - 0.07), (y0 + y1) / 2, lawn.C[1] + sz * (c.ra - 0.07)); fallG.push(g);
    }
  });
  { const c = cells[cells.length - 1]; box(rimG, c.rb - 0.05, c.rb + 0.3, -CW, CW, c.y - 0.5, c.y + 0.3); walk(c.rb - 0.05, c.rb + 0.3, -CW, CW, c.y + 0.3); } // 맨 위 끝 막음
  // 옆 마감: 단 양 끝 돌 벽 (땅이 판보다 낮은 만큼만 내려온다)
  const low = (r, a, y) => { const [x, z] = at(r, a); return Math.min(y - 0.1, terrain.heightAt(x, z) - 0.25); };
  for (const a of [T.a0, T.a1]) for (const t of treads) {
    quad(stone, P3(t.r0, a, t.y + 0.04), P3(t.r1, a, t.y + 0.04), P3(t.r1, a, low(t.r1, a, t.y)), P3(t.r0, a, low(t.r0, a, t.y)));
  }
  const mk = (B, mat) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
    if (B.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    g.setIndex(B.i); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = opts.shadows; m.castShadow = opts.shadows && !B.uv; group.add(m);
  };
  mk(grass, lawnGrassMaterial(opts));
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#c9c5bb', roughness: 0.85, side: THREE.DoubleSide });
  mk(stone, stoneMat);
  {
    const rim = new THREE.Mesh(mergeGeometries(rimG, false), new THREE.MeshStandardMaterial({ color: '#d8d5cd', roughness: 0.7 }));
    rim.castShadow = rim.receiveShadow = opts.shadows; rim.name = '물길 테두리'; group.add(rim);
    const bed = new THREE.Mesh(mergeGeometries(bedG, false), new THREE.MeshStandardMaterial({ color: '#3f4a4e', roughness: 0.9 }));
    bed.receiveShadow = opts.shadows; bed.name = '물길 바닥'; group.add(bed);
    const wm = new THREE.Mesh(mergeGeometries(waterG, false), new THREE.MeshStandardMaterial({ color: '#5b8e98', roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0.8 }));
    wm.receiveShadow = opts.shadows; wm.name = '물길 물'; wm.userData.noGroundCheck = true; group.add(wm);
    const [fc, fg] = canvas(16, 32);
    fg.fillStyle = 'rgba(235,245,250,0.5)'; fg.fillRect(0, 0, 16, 32);
    for (let i = 0; i < 10; i++) { fg.fillStyle = `rgba(255,255,255,${0.35 + (i % 3) * 0.2})`; fg.fillRect((i * 5) % 16, (i * 11) % 32, 2, 10); }
    const ft = tex(fc); ft.repeat.set(3, 1);
    const fm = new THREE.Mesh(mergeGeometries(fallG, false), new THREE.MeshStandardMaterial({ map: ft, transparent: true, opacity: 0.85, roughness: 0.2, side: THREE.DoubleSide, depthWrite: false }));
    fm.name = '물길 물막'; fm.userData.noGroundCheck = true; group.add(fm); splitTwoSided(fm); // 뒷면, 앞면 둘로 (twosided.js)
  }
  // 흰 공 조명: 단마다 몇 m 걸러 하나씩 (계단 자리 비움)
  const ballG = new THREE.SphereGeometry(0.32, 16, 10), ballM = new THREE.MeshStandardMaterial({ color: '#f4f3ee', roughness: 0.4, emissive: '#fff4d6', emissiveIntensity: 0.12 });
  const rnd = rng(9), balls = [];
  for (const t of treads) {
    const rm = (t.r0 + t.r1) / 2;
    for (let a = T.a0 + (2 + rnd() * 3) / rm; a < T.a1 - 1.5 / rm; a += (6 + rnd() * 6) / rm) {
      if (Math.abs(a - T.chan) < (T.chanW / 2 + 1.2) / rm) continue;
      const r = t.r0 + T.cap + 0.7 + rnd() * (dep - T.cap - 1.4), [x, z] = at(r, a);
      balls.push([x, t.y + 0.26, z]);
      colliders.push({ x, z, r: 0.32, h: 0.6 });
    }
  }
  if (balls.length) {
    const im = new THREE.InstancedMesh(ballG, ballM, balls.length), m4 = new THREE.Matrix4();
    balls.forEach(([x, y, z], i) => im.setMatrixAt(i, m4.makeTranslation(x, y, z)));
    im.castShadow = opts.shadows; im.computeBoundingSphere(); group.add(im);
  }
  // 하늘못 물가 나무 데크: 판재 바닥, 못 쪽 옹벽, 둘레길 쪽 짙은 돌 턱, 양 끝 돌벽, 못 쪽·양 끝 난간
  if (lawn.pond) {
    const Pd = lawn.pond, Y = Pd.deck, yt = Pd.Ytop + 0.04;
    const pf = { p: [], i: [] }, pr = { p: [], i: [] }, curb = { p: [], i: [] }, wood = { p: [], uv: [], i: [] };
    const m0 = Math.ceil((PS.a1 - PS.a0) * PS.rOut / 1.5);
    const pang = [...Array(m0 + 1)].map((_, k) => PS.a0 + (PS.a1 - PS.a0) * k / m0);
    // 판재 무늬: u = 둘레 길이(가운데 반지름 기준), v = 반지름 → 판이 둘레를 따라 돈다
    const wv = (r, a) => { const [x, z] = at(r, a); wood.p.push(x, Y, z); wood.uv.push(a * (PS.rIn + PS.rOut) / 2 / 2.4, r / 1.2); return wood.p.length / 3 - 1; };
    const RS = [PS.rIn, PS.rIn + 2, PS.rIn + 4, PS.rIn + 6, PS.rOut - PS.cap];
    for (let s2 = 0; s2 + 1 < pang.length; s2++) {
      const a0 = pang[s2], a1 = pang[s2 + 1];
      for (let q = 0; q + 1 < RS.length; q++) {
        const k = [wv(RS[q], a0), wv(RS[q], a1), wv(RS[q + 1], a1), wv(RS[q + 1], a0)];
        wood.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
      }
      rect(PS.rIn, PS.rOut, a0, a1, Y);
      quad(pf, P3(PS.rIn, a0, Y), P3(PS.rIn, a1, Y), P3(PS.rIn, a1, Pd.level - 0.4), P3(PS.rIn, a0, Pd.level - 0.4)); // 못 쪽 옹벽
      // 둘레길 쪽 돌 턱(윗면, 앞면), 그 밖 둘레 포장 띠, 바깥 끝은 땅까지
      quad(curb, P3(PS.rOut - PS.cap, a0, Y + 0.01), P3(PS.rOut - PS.cap, a1, Y + 0.01), P3(PS.rOut, a1, Y + 0.01), P3(PS.rOut, a0, Y + 0.01));
      quad(curb, P3(PS.rOut, a0, Y + 0.01), P3(PS.rOut, a1, Y + 0.01), P3(PS.rOut, a1, yt - 0.02), P3(PS.rOut, a0, yt - 0.02));
      quad(pr, P3(PS.rOut, a0, yt), P3(PS.rOut, a1, yt), P3(PS.ring, a1, yt), P3(PS.ring, a0, yt));
      const gl = (r, a) => { const [x, z] = at(r, a); return Math.min(yt - 0.05, terrain.heightAt(x, z) - 0.1); };
      quad(pf, P3(PS.ring, a0, yt), P3(PS.ring, a1, yt), P3(PS.ring, a1, gl(PS.ring, a1)), P3(PS.ring, a0, gl(PS.ring, a0)));
      rect(PS.rOut, PS.ring, a0, a1, yt);
    }
    // 양 끝 돌벽 (두께 0.35m): 윗면은 데크 높이, 바깥은 땅 밑까지. 둘레길 구간은 길 높이
    for (const [a, sg] of [[PS.a0, -1], [PS.a1, 1]]) {
      const lo = (r, aa) => { const [x, z] = at(r, aa); return Math.min(Y - 0.3, terrain.heightAt(x, z) - 0.25); };
      for (const [r0, r1, top] of [[PS.rIn, PS.rOut, Y], [PS.rOut, PS.ring, yt]]) {
        const da = sg * 0.35 / r0, db = sg * 0.35 / r1;
        quad(pf, P3(r0, a + da, top), P3(r1, a + db, top), P3(r1, a + db, lo(r1, a + db)), P3(r0, a + da, lo(r0, a + da))); // 바깥 면
        quad(curb, P3(r0, a, top + 0.01), P3(r1, a, top + 0.01), P3(r1, a + db, top + 0.01), P3(r0, a + da, top + 0.01)); // 윗면
      }
      const da = sg * 0.35 / PS.rIn;
      quad(pf, P3(PS.rIn, a, Y), P3(PS.rIn, a + da, Y), P3(PS.rIn, a + da, Pd.level - 0.4), P3(PS.rIn, a, Pd.level - 0.4)); // 못 쪽 끝
    }
    // 난간: 못 쪽 호(옹벽 0.15m 안)와 양 끝(둘레길 1.5m 앞까지). 쇠기둥 1.8m 마다, 나무 손잡이, 쇠줄 넷
    const railPath = [];
    const arcN = Math.ceil((PS.a1 - PS.a0) * PS.rIn / 1.8), rr = PS.rIn + 0.15;
    const endA = (a, sg) => a - sg * 0.2 / rr;
    for (let k = 0; k <= Math.ceil((PS.rOut - 1.5 - rr) / 1.8); k++) railPath.push([PS.rOut - 1.5 - k * (PS.rOut - 1.5 - rr) / Math.ceil((PS.rOut - 1.5 - rr) / 1.8), endA(PS.a0, -1)]);
    for (let k = 1; k < arcN; k++) railPath.push([rr, PS.a0 + (PS.a1 - PS.a0) * k / arcN]);
    for (let k = 0; k <= Math.ceil((PS.rOut - 1.5 - rr) / 1.8); k++) railPath.push([rr + k * (PS.rOut - 1.5 - rr) / Math.ceil((PS.rOut - 1.5 - rr) / 1.8), endA(PS.a1, 1)]);
    const metalG = [], handG = [];
    const seg = (A, B, y, w, h, list) => {
      const dx = B[0] - A[0], dz = B[2] - A[2], L = Math.hypot(dx, dz);
      const g = new THREE.BoxGeometry(w, h, L + (list === handG ? 0.06 : 0)); g.rotateY(Math.atan2(dx, dz)); g.translate((A[0] + B[0]) / 2, y, (A[2] + B[2]) / 2); list.push(g);
    };
    const pts = railPath.map(([r, a]) => P3(r, a, Y));
    pts.forEach((P) => {
      const g = new THREE.BoxGeometry(0.06, PS.rail, 0.06); g.translate(P[0], Y + PS.rail / 2, P[2]); metalG.push(g);
    });
    for (let k = 0; k + 1 < pts.length; k++) {
      const A = pts[k], B = pts[k + 1];
      seg(A, B, Y + PS.rail + 0.03, 0.12, 0.06, handG);
      for (const h of [0.22, 0.42, 0.62, 0.82]) seg(A, B, Y + h, 0.012, 0.012, metalG);
      const n = Math.max(1, Math.round(Math.hypot(B[0] - A[0], B[2] - A[2]) / 0.5));
      for (let j = 0; j <= n; j++) colliders.push({ x: A[0] + (B[0] - A[0]) * j / n, z: A[2] + (B[2] - A[2]) * j / n, r: 0.18, h: Y + PS.rail - terrain.heightAt(A[0], A[2]) });
    }
    const merged = (list, mat) => { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = opts.shadows; m.receiveShadow = opts.shadows; group.add(m); };
    merged(metalG, new THREE.MeshStandardMaterial({ color: '#4a4f55', roughness: 0.45, metalness: 0.6 }));
    merged(handG, new THREE.MeshStandardMaterial({ color: '#7a5f46', roughness: 0.75 }));
    mk(wood, new THREE.MeshStandardMaterial({ map: deckTexture(), roughness: 0.85, side: THREE.DoubleSide }));
    mk(pf, new THREE.MeshStandardMaterial({ color: '#a9a69f', roughness: 0.85, side: THREE.DoubleSide }));
    mk(pr, new THREE.MeshStandardMaterial({ color: '#c8c2b6', roughness: 0.9, side: THREE.DoubleSide }));
    mk(curb, new THREE.MeshStandardMaterial({ color: '#5f5c58', roughness: 0.8, side: THREE.DoubleSide }));
  }
  // 밤: 공이 땅 조명처럼 켜진다
  const setNight = (win) => { ballM.emissiveIntensity = 0.12 + win * 1.6; };
  return { group, surfaces, colliders, setNight };
}
