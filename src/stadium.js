// 대운동장 (2024년 3월 새단장 뒤 모습).
// 근거: 수치지형도 스탠드 윤곽, V-World 위성사진, 서울시립대신문 2024.03.04 '개강 맞아 새단장한 대운동장' (트랙을 UOS Blue, UOS Gray 로 전면 교체,
// 가장자리에 영문 학교 이름, 100m 레인 반대편에 50m 레인 추가, 산책로 보도블록), 2023.11 아디다스 농구장 보수 드론 사진.
// 배치 (잔디 가운데 기준 u 동쪽, v 남쪽, 미터): 수치지형도 1:5000 스탠드 윤곽(3.9° 돌아간 직사각형)과 V-World 위성사진 z19 로 맞춘다.
//   인조잔디 63 x 94.5 (모서리 둥글게), 둘레 회색 띠 1.5m, 그 밖을 도는 레인 4개(남북 끝은 휘어 돈다),
//   서쪽 곧은 100m 레인 5개는 북쪽 스탠드까지, 동쪽 50m 레인 5개, 북쪽 레인 너머 농구장 두 면,
//   서쪽, 북쪽, 동쪽 계단식 스탠드. 동쪽 스탠드 뒤(맨 윗단 뒤 걷는 길 끝)는 과학기술관 쪽 길로 떨어지는 옹벽 5m.
import * as THREE from 'three';
import { splitTwoSided } from './twosided.js';
import { boxNIXform, boxXRec, expandBoxRecs } from './boxni.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

const A = (3.9 * Math.PI) / 180;
const F = { cx: -248.6, cz: -249.0, ux: Math.cos(A), uz: -Math.sin(A), vx: Math.sin(A), vz: Math.cos(A) };
const W = (u, v) => [F.cx + F.ux * u + F.vx * v, F.cz + F.uz * u + F.vz * v];
const TURF = { u0: -31.5, u1: 31.5, v0: -47.3, v1: 47.2, r: 7 };
const FLOOR = { u0: -40.7, u1: 40.3, v0: -73.5, v1: 53.6 };
const COURT = { u0: -31.8, u1: 39.6, v0: -71.8, v1: -53.6 };
// 서쪽 스탠드 뒤(옹벽 너머) 인조잔디 족구장: 둘레는 수치지형도 도로경계(0.2m 안), 안은 항공사진에서 잰 자리
const JOK = { u0: -67, u1: -49.6, v0: 10.5, v1: 53.5 };
// 서쪽 스탠드 남쪽 끝(v 42)과 남쪽 건물 사이, 족구장 가에서 산책로까지는 콘크리트 마당 (항공사진: 이음 없는 회색 판). 운동장 잔디에서 떼어 낸다
const APRON_V = 42;
const LANE = 1.2, RING = { b: 1.5, n: 4 };  // 잔디 둘레 회색 띠, 둘레를 도는 레인
const WEST = { border: [-33, -31.5], lanes: [-39, -33], n: 5, walk: [-40.7, -39] };
const EAST = { border: [31.5, 33], lanes: [33, 39], n: 5 };
// 스탠드: 앞(경기장 쪽) 가장자리, 뒤로 오르는 방향, 단 수, 단 높이(없으면 뒤 땅에 맞춤), 맨 윗단 뒤 걷는 길 폭
const STANDS = [
  { u0: -45.9, u1: -40.7, v0: -73.5, v1: 42, up: [-1, 0], n: 8 },  // 서쪽
  { u0: -45.9, u1: 45.1, v0: -78.3, v1: -73.5, up: [0, -1], n: 8 },  // 북쪽
  { u0: 40.3, u1: 47.2, v0: -73.5, v1: 40.8, up: [1, 0], n: 7, rise: 0.55, walk: 2.3 },  // 동쪽 (뒤는 옹벽)
];
// 서쪽 스탠드 지붕. 근거: 캠퍼스맵 28번 '운동장' 사진(동남쪽 높은 곳에서): 가운데 좌석 위 얇은 흰 평지붕, 뒤쪽 흰 기둥 여덟 개가 지붕 위로 솟고
//   기둥 머리에서 지붕 앞쪽으로 사선 줄. V-World 항공사진: 흰 지붕 u -47.5 ~ -39.4, v -18.3 ~ 17.6, 그림자는 동북쪽 땅으로.
//   높은 것이 남서쪽으로 기울어 찍히는 만큼(조형관 2.9m 에서 높이 비로 약 1m) 동북쪽으로 옮겨 잡는다. 지붕 밑 높이는 사진 어림 (맨 윗단 위 3m)
const ROOF = { u0: -46.4, u1: -38.6, v0: -19.2, v1: 16.7, clear: 3.0, t: 0.3, mastU: -45.55, masts: 8, mastUp: 1.4, stayU: -41.2 };
// 지붕 밑 좌석 (28번 사진: 지붕 밑 가운데만 짙은 회색 의자 줄, 통로로 나뉜 블록 셋, 그 양옆 흰 상자 사이). 맨 윗단은 난간 앞 걷는 단으로 비운다.
// 블록 자리는 사진 비율 어림 (지붕 길이의 가운데 56%)
const SEATS = { blocks: [[-11.25, -5.38], [-4.18, 1.69], [2.89, 8.76]], pitch: 0.5, rows: 7 };
// 의자 블록 양 끝 흰 상자 둘 (28번 사진: 아래 단 서너 개 높이, 앞이 트이고 속이 어둡다, 오른쪽 것 안에 앉은 사람들 = 선수 벤치).
// 아래 단 네 개(u -43.3 ~ -40.7)를 그 v 구간에서 비우고 바닥을 트랙 높이로. 폭은 사진 비율 어림
const DUG = { u0: -43.3, u1: -40.7, spans: [[8.85, 12.85], [-15.35, -11.35]], steps: 4 };
const BLUE = '#3f6cbf', GRAY = '#a3a6a9';
// 조명탑 넷 (보수공사 '밤되면 운동장은 라이트가 켜져, 총 4개'). 근거: 블로그 사진 (2024~2026, /workspace/uos-online-research/photos/stadium-lights):
//   잔디 네 모서리 바깥, 스탠드 앞 걷는 길·레인 끝에 선 회색 기둥 약 20m, 머리에 둥근 투광등 12개(3단 x 4열)와 피뢰침.
//   서쪽은 100m 레인 바깥 걷는 길(u -40.7 ~ -39), 동쪽은 50m 레인과 스탠드 사이, 남북은 골대 뒤 그물 울타리 바깥. 머리는 잔디 가운데를 본다
const TOWERS = { at: [[-39.85, -51.5], [39.65, -51.5], [-39.85, 50.5], [39.65, 50.5]], h: 20, cols: 4, rows: 3, tilt: 0.42 };

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const rect = (r) => [W(r.u0, r.v0), W(r.u1, r.v0), W(r.u1, r.v1), W(r.u0, r.v1)];

// 지형을 다지기 전에 부른다: 대운동장이 데이터에 있으면 바닥 높이를 정하고 땅을 평평하게 한다
export function planStadium(data, terrain) {
  const turf = data.areas.find((a) => a.t === 'leisure=pitch' && a.name === '잔디구장');
  const [tx, tz] = W(0, 0);
  if (!turf || !pointInPoly(tx, tz, turf.pts)) return null;
  // 바닥 높이: 잔디 위 원래 땅의 평균
  let s = 0, n = 0;
  for (let u = TURF.u0; u <= TURF.u1; u += 4) for (let v = TURF.v0; v <= TURF.v1; v += 4) { s += terrain.heightAt(...W(u, v)); n++; }
  const level = Math.round((s / n) * 10) / 10;
  const natural = (u, v) => terrain.heightAt(...W(u, v));
  // 스탠드 뒤 원래 땅 높이 (언덕에 기댄 스탠드는 단을 높여 뒤 땅에 닿게 한다)
  const backs = STANDS.map((st) => {
    let hi = -Infinity;
    const bu = st.up[0] > 0 ? st.u1 + 1.5 : st.up[0] < 0 ? st.u0 - 1.5 : null, bv = st.up[1] < 0 ? st.v0 - 1.5 : null;
    for (let t = 0; t <= 1; t += 0.05) {
      const u = bu ?? st.u0 + (st.u1 - st.u0) * t, v = bv ?? st.v0 + (st.v1 - st.v0) * t;
      hi = Math.max(hi, natural(u, v));
    }
    return hi;
  });
  terrain.grade(rect(FLOOR), level, 4);
  for (const [v0, v1] of DUG.spans) terrain.grade(rect({ u0: DUG.u0 - 0.2, u1: DUG.u1 + 0.2, v0: v0 - 0.2, v1: v1 + 0.2 }), level, 1);
  // 농구장은 위성사진에서 잰 자리(OSM 윤곽과 1m 안)로 맞추고 새단장 색을 준다
  const court = data.areas.find((a) => a.t === 'leisure=pitch' && a.sport === 'basketball' && pointInPoly(...W(0, -61), a.pts));
  if (court) { court.pts = rect(COURT); court.palette = { surround: '#6f8fb4', east: '#2a9fdf', west: '#2d5cc4', stripe: 0.12 }; }
  // 족구장 (항공사진: 15 x 6.5m 흰 선 코트, 학교 안내: 대운동장에 족구 시설). OSM 운동장 윤곽의 서쪽 혹(잔디밭으로 그려지던 자리)은
  // 떼어 내고 운동장은 족구장 동쪽 가까지만. 코트 땅은 그대로 (원래 0.4m 안으로 거의 평평하고, 5m 지형 칸을 다지면 스탠드 앞 바닥까지 번진다)
  const field = data.areas.find((a) => a.t === 'leisure=pitch' && a.name === '운동장');
  if (field) {
    const uv = ([x, z]) => [(x - F.cx) * F.ux + (z - F.cz) * F.uz, (x - F.cx) * F.vx + (z - F.cz) * F.vz];
    const lobe = (p) => { const [u, v] = uv(p); return u < -52 && v > 0; };
    const i = field.pts.findIndex(lobe);
    if (i >= 0) {
      field.pts = field.pts.filter((p) => !lobe(p));
      // 남쪽 가가 산책로 서쪽 가(u = FLOOR.u0)를 지나는 자리
      const [pu, pv] = uv(field.pts[(i - 1 + field.pts.length) % field.pts.length]);
      const vS = JOK.v1 + (pv - JOK.v1) * (FLOOR.u0 - JOK.u1) / (pu - JOK.u1);
      field.pts.splice(i, 0, W(FLOOR.u0, vS), W(FLOOR.u0, APRON_V), W(JOK.u1, APRON_V), W(JOK.u1, JOK.v0));
      data.areas.push({ t: 'area:paved', campus: true, color: '#b2b1ab', mat: 'none', walkOpen: true,
        pts: [W(JOK.u1, APRON_V), W(FLOOR.u0, APRON_V), W(FLOOR.u0, vS), W(JOK.u1, JOK.v1)], c: W((JOK.u1 + FLOOR.u0) / 2, (APRON_V + JOK.v1) / 2) });
      data.areas.push({ t: 'leisure=pitch', sport: 'jokgu', name: '족구장', campus: true, pts: rect(JOK), c: W((JOK.u0 + JOK.u1) / 2, (JOK.v0 + JOK.v1) / 2) });
    }
  }
  // 나무, 시설이 스탠드 위에 서지 않게
  const foot = rect({ u0: -47, u1: 47.4, v0: -79, v1: 54 });
  data.areas.push({ t: 'leisure=stadium', synthetic: true, pts: foot, c: W(0, 0) });
  return { level, backs, foot };
}

// 바닥 그림 (잔디, 레인, 테두리 글자, 산책로, 농구장 둘레)
function floorTexture() {
  const S = 10, w = Math.round((FLOOR.u1 - FLOOR.u0) * S), h = Math.round((FLOOR.v1 - FLOOR.v0) * S);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const X = (u) => (u - FLOOR.u0) * S, Y = (v) => (v - FLOOR.v0) * S;
  const box = (u0, u1, v0, v1, col) => { g.fillStyle = col; g.fillRect(X(u0), Y(v0), (u1 - u0) * S, (v1 - v0) * S); };
  box(FLOOR.u0, FLOOR.u1, FLOOR.v0, FLOOR.v1, GRAY);
  // 둥근 네모 길 (잔디, 회색 띠, 둘레 레인은 모두 같은 가운데의 둥근 네모)
  const rr = (d) => {
    const u0 = TURF.u0 - d, u1 = TURF.u1 + d, v0 = TURF.v0 - d, v1 = TURF.v1 + d, r = (TURF.r + d) * S;
    g.beginPath(); g.roundRect(X(u0), Y(v0), (u1 - u0) * S, (v1 - v0) * S, r);
  };
  const lineW = (w) => { g.strokeStyle = '#f4f4f4'; g.lineWidth = w * S; };
  // 산책로 보도블록 (서쪽 스탠드 앞)
  box(WEST.walk[0], WEST.walk[1], FLOOR.v0, FLOOR.v1, '#c9c3b8');
  g.strokeStyle = 'rgba(120,110,100,.35)'; g.lineWidth = 1;
  for (let v = FLOOR.v0; v < FLOOR.v1; v += 0.6) { g.beginPath(); g.moveTo(X(WEST.walk[0]), Y(v)); g.lineTo(X(WEST.walk[1]), Y(v)); g.stroke(); }
  // 농구장 둘레
  box(COURT.u0 - 0.2, COURT.u1 + 0.5, COURT.v0 - 1.4, COURT.v1, '#6f8fb4');
  // 레인 (UOS Blue): 잔디 둘레를 도는 4개, 서쪽 곧은 5개(북쪽 스탠드까지), 동쪽 곧은 5개
  const ring0 = RING.b, ring1 = RING.b + RING.n * LANE;
  g.fillStyle = BLUE; rr(ring1); g.fill();
  box(WEST.lanes[0], WEST.lanes[1], COURT.v0, FLOOR.v1 - 0.2, BLUE);
  box(EAST.lanes[0], EAST.lanes[1], TURF.v0 - ring0, TURF.v1 + ring0, BLUE);
  lineW(0.05);
  for (let k = 0; k <= RING.n; k++) { rr(ring0 + k * LANE); g.stroke(); }
  const straight = (u0, u1, n, v0, v1) => {
    for (let k = 0; k <= n; k++) { const u = u0 + (u1 - u0) * k / n; g.beginPath(); g.moveTo(X(u), Y(v0)); g.lineTo(X(u), Y(v1)); g.stroke(); }
  };
  straight(WEST.lanes[0], WEST.lanes[1], WEST.n, COURT.v0, FLOOR.v1 - 0.2);
  straight(EAST.lanes[0], EAST.lanes[1], EAST.n, TURF.v0 - ring0, TURF.v1 + ring0);
  // 잔디 둘레 회색 띠 (UOS Gray)
  g.fillStyle = GRAY; rr(ring0); g.fill();
  // 인조잔디: 5m 마다 결이 다른 띠, 모서리는 둥글게
  g.save(); rr(0); g.clip();
  for (let v = TURF.v0, k = 0; v < TURF.v1; v += 5, k++) box(TURF.u0, TURF.u1, v, Math.min(TURF.v1, v + 5), k % 2 ? '#4f8b3d' : '#58964a');
  g.restore();
  // 축구장 선 (터치라인은 잔디 끝에서 1.6m, 골라인은 3.7m 안 — 위성사진)
  g.strokeStyle = '#f2f2ec'; g.lineWidth = 0.12 * S;
  const L = { u0: TURF.u0 + 1.6, u1: TURF.u1 - 1.6, v0: TURF.v0 + 3.7, v1: TURF.v1 - 3.7 };
  const sr = (u0, v0, u1, v1) => g.strokeRect(X(u0), Y(v0), (u1 - u0) * S, (v1 - v0) * S);
  sr(L.u0, L.v0, L.u1, L.v1);
  g.beginPath(); g.moveTo(X(L.u0), Y(0)); g.lineTo(X(L.u1), Y(0)); g.stroke();
  g.beginPath(); g.arc(X(0), Y(0), 9.15 * S, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#f2f2ec'; g.beginPath(); g.arc(X(0), Y(0), 0.2 * S, 0, Math.PI * 2); g.fill();
  for (const s of [-1, 1]) {
    const e = s < 0 ? L.v0 : L.v1;
    sr(-20.15, Math.min(e, e - s * 16.5), 20.15, Math.max(e, e - s * 16.5));
    sr(-9.15, Math.min(e, e - s * 5.5), 9.15, Math.max(e, e - s * 5.5));
    g.beginPath(); g.arc(X(0), Y(e - s * 11), 0.2 * S, 0, Math.PI * 2); g.fill();
    const a = Math.acos(5.5 / 9.15);
    g.beginPath(); g.arc(X(0), Y(e - s * 11), 9.15 * S, s < 0 ? Math.PI / 2 - a : -Math.PI / 2 - a, s < 0 ? Math.PI / 2 + a : -Math.PI / 2 + a); g.stroke();
  }
  // 곧은 레인의 출발선과 결승선, 레인 번호
  const marks = (u0, u1, n, start, finish, rev) => {
    lineW(0.08);
    for (const v of [start, finish]) { g.beginPath(); g.moveTo(X(u0), Y(v)); g.lineTo(X(u1), Y(v)); g.stroke(); }
    g.fillStyle = '#f4f4f4'; g.font = `bold ${0.7 * S}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k < n; k++) {
      const u = u0 + (u1 - u0) * (k + 0.5) / n;
      g.save(); g.translate(X(u), Y(start - 1)); g.rotate(Math.PI); g.fillText(String(rev ? k + 1 : n - k), 0, 0); g.restore();
    }
  };
  marks(WEST.lanes[0], WEST.lanes[1], WEST.n, COURT.v0 + 3, COURT.v0 + 103, false);
  marks(EAST.lanes[0], EAST.lanes[1], EAST.n, -18, 32, true);
  // 잔디 가장자리 회색 띠에 영문 학교 이름 (레인 쪽에서 읽힌다)
  g.fillStyle = 'rgba(248,248,246,.92)'; g.font = `bold ${0.95 * S}px "Helvetica Neue", Arial, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
  const word = 'UNIVERSITY OF SEOUL', ww = g.measureText(word).width + 4 * S;
  // 동쪽: 남에서 북으로, 글자 위가 서쪽 / 서쪽: 북에서 남으로, 글자 위가 동쪽
  for (const [b, v0, rot] of [[EAST.border, TURF.v1 - 2, -Math.PI / 2], [WEST.border, TURF.v0 + 2, Math.PI / 2]]) {
    g.save(); g.translate(X((b[0] + b[1]) / 2), Y(v0)); g.rotate(rot);
    for (let d = 0; d < (TURF.v1 - TURF.v0 - 4) * S - ww / 2; d += ww) g.fillText(word, d, 0);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// 그물 무늬 (작은 네모)
// 조명탑 머리 빛 번짐 (가운데 밝고 가는 십자 빛살)
function flareTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(240,246,255,0.85)'); gr.addColorStop(0.4, 'rgba(200,220,255,0.18)'); gr.addColorStop(1, 'rgba(200,220,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  x.globalCompositeOperation = 'lighter';
  for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
    x.save(); x.translate(64, 64); x.rotate(a);
    const w = a % (Math.PI / 2) ? 0.6 : 1.1, lg = x.createLinearGradient(-64, 0, 64, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, `rgba(255,255,255,${a % (Math.PI / 2) ? 0.25 : 0.5})`); lg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = lg; x.fillRect(-64, -w, 128, w * 2); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 밤 경기장 바닥 빛: 네 탑에서 잔디 가운데로 퍼지는 흰 빛 (바닥 위 더하기 판). 판 크기 = FLOOR
function pitchLightTexture() {
  const c = document.createElement('canvas'), Wd = 160, Hd = Math.round(Wd * (FLOOR.v1 - FLOOR.v0) / (FLOOR.u1 - FLOOR.u0));
  c.width = Wd; c.height = Hd;
  const x = c.getContext('2d'), px = (u) => (u - FLOOR.u0) / (FLOOR.u1 - FLOOR.u0) * Wd, py = (v) => (v - FLOOR.v0) / (FLOOR.v1 - FLOOR.v0) * Hd;
  x.globalCompositeOperation = 'lighter';
  const blob = (u, v, r, a) => { const g = x.createRadialGradient(px(u), py(v), 0, px(u), py(v), r); g.addColorStop(0, `rgba(235,242,255,${a})`); g.addColorStop(1, 'rgba(235,242,255,0)'); x.fillStyle = g; x.fillRect(0, 0, Wd, Hd); };
  blob(0, 0, Wd * 0.95, 0.55); // 잔디 가운데
  for (const [u, v] of TOWERS.at) blob(u * 0.45, v * 0.5, Wd * 0.55, 0.32); // 탑 쪽으로 조금 더 밝게
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function netTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(30,33,36,.75)'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 0, 1, 16);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildStadium(S, terrain, opts) {
  const group = new THREE.Group(), colliders = [], surfaces = [];
  const L = S.level, Y0 = L + 0.095;
  const local = new THREE.Matrix4().makeBasis(new THREE.Vector3(F.ux, 0, F.uz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(F.vx, 0, F.vz)).setPosition(F.cx, 0, F.cz);
  // 바닥: 농구장 자리를 비운 네 조각
  const pos = [], uv = [];
  const q = (u0, u1, v0, v1) => {
    const P = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of [0, 3, 1, 1, 3, 2]) {
      const [u, v] = P[i], [x, z] = W(u, v);
      pos.push(x, Y0, z); uv.push((u - FLOOR.u0) / (FLOOR.u1 - FLOOR.u0), 1 - (v - FLOOR.v0) / (FLOOR.v1 - FLOOR.v0));
    }
  };
  q(FLOOR.u0, FLOOR.u1, COURT.v1, FLOOR.v1);
  q(FLOOR.u0, FLOOR.u1, FLOOR.v0, COURT.v0);
  q(FLOOR.u0, COURT.u0, COURT.v0, COURT.v1);
  q(COURT.u1, FLOOR.u1, COURT.v0, COURT.v1);
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  fg.computeVertexNormals();
  const floor = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 }));
  floor.receiveShadow = opts.shadows;
  group.add(floor);

  // 스탠드: 단마다 바닥까지 채운 상자. 윗면은 밝은 콘크리트, 챌판은 어둡게. 걸어 올라갈 수 있다
  const solid = [], rails = [], posts = [];
  const tint = (geo, top, side) => {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.normal, a = new Float32Array(n.count * 3);
    const ct = new THREE.Color(top), cs = new THREE.Color(side);
    for (let i = 0; i < n.count; i++) { const c = n.getY(i) > 0.5 ? ct : cs; a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
    return g;
  };
  // 펼친 상자 (boxni.js: BoxGeometry → translate → applyMatrix4(local) 와 같은 값). boxUV 는 표시(boxXRec)만 목록에 넣고
  // add() 가 합칠 때 이어진 상자들을 한 배열에 적는다. tint 할 상자(boxG)는 색을 칠해야 하니 바로 만든다
  const boxArgs = (u0, u1, v0, v1, y0, y1) => [u1 - u0, y1 - y0, v1 - v0, [new THREE.Matrix4().makeTranslation((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2), local]];
  const boxUV = (...a) => boxXRec(...boxArgs(...a)), boxG = (...a) => boxNIXform(...boxArgs(...a));
  const minAlong = (u0, u1, v0, v1) => {
    let lo = Infinity;
    for (let a = 0; a <= 1; a += 0.1) for (let b = 0; b <= 1; b += 0.5) lo = Math.min(lo, terrain.heightAt(...W(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b)), terrain.heightAt(...W(u0 + (u1 - u0) * b, v0 + (v1 - v0) * a)));
    return lo;
  };
  const maxAlong = (u0, u1, v0, v1) => {
    let hi = -Infinity;
    for (let a = 0; a <= 1; a += 0.1) for (let b = 0; b <= 1; b += 0.5) hi = Math.max(hi, terrain.heightAt(...W(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b)), terrain.heightAt(...W(u0 + (u1 - u0) * b, v0 + (v1 - v0) * a)));
    return hi;
  };
  const e = { x: F.cx, z: F.cz, tx: F.ux, tz: F.uz, nx: F.vx, nz: F.vz };
  const standTop = [], stepTops = [];
  STANDS.forEach((st, si) => {
    stepTops[si] = [];
    const across = st.up[0] !== 0, walk = st.walk || 0, D = (across ? st.u1 - st.u0 : st.v1 - st.v0) - walk, t = D / st.n;
    // 뒤 땅이 높으면 단을 높여 닿게 (0.42~0.6m). 단 높이를 정한 스탠드(옹벽 높이에 맞춘 동쪽)는 그대로
    const rise = st.rise ?? Math.min(0.6, Math.max(0.42, (S.backs[si] + 0.3 - L) / st.n));
    let prev = L;
    for (let k = 0; k < st.n; k++) {
      // 앞에서 k 번째 단의 범위
      const a = k * t, b = (k + 1) * t + (k === st.n - 1 ? walk : 0);  // 맨 윗단은 뒤 걷는 길까지
      const r = across
        ? (st.up[0] < 0 ? { u0: st.u1 - b, u1: st.u1 - a, v0: st.v0, v1: st.v1 } : { u0: st.u0 + a, u1: st.u0 + b, v0: st.v0, v1: st.v1 })
        : { u0: st.u0, u1: st.u1, v0: st.v1 - b, v1: st.v1 - a };
      const top = Math.max(prev + 0.2, L + (k + 1) * rise, maxAlong(r.u0, r.u1, r.v0, r.v1) + 0.15);
      prev = top; stepTops[si].push({ ...r, top });
      // 서쪽 스탠드 아래 단은 벤치 상자(DUG) 자리를 비운다
      const holes = si === 0 && k < DUG.steps ? DUG.spans : [];
      let va = r.v0;
      for (const [h0, h1] of [...holes].sort((p, q) => p[0] - q[0]).concat([[r.v1, r.v1]])) {
        const vb = Math.min(h0, r.v1);
        if (vb - va > 0.05) {
          const rr = { ...r, v0: va, v1: vb };
          solid.push(tint(boxG(rr.u0, rr.u1, rr.v0, rr.v1, Math.min(L, minAlong(rr.u0, rr.u1, rr.v0, rr.v1)) - 0.6, top), '#dcdad4', '#b4b3ae'));
          surfaces.push({ e, ...rr, y: top });
        }
        va = Math.max(va, h1);
      }
      // 맨 윗단 뒤 난간
      if (k === st.n - 1) {
        const ru0 = across ? (st.up[0] < 0 ? r.u0 + 0.1 : r.u1 - 0.1) : r.u0, ru1 = across ? ru0 : r.u1;
        const rv0 = across ? r.v0 : r.v0 + 0.1, rv1 = across ? r.v1 : rv0;
        const len = Math.hypot(ru1 - ru0, rv1 - rv0);
        rails.push(boxUV(Math.min(ru0, ru1) - 0.03, Math.max(ru0, ru1) + 0.03, Math.min(rv0, rv1) - 0.03, Math.max(rv0, rv1) + 0.03, top + 1.05, top + 1.1));
        for (let s = 0; s <= len; s += 2.5) {
          const pu = ru0 + (ru1 - ru0) * s / len, pv = rv0 + (rv1 - rv0) * s / len;
          posts.push(boxUV(pu - 0.03, pu + 0.03, pv - 0.03, pv + 0.03, top, top + 1.1));
          const [x, z] = W(pu, pv); colliders.push({ x, z, r: 0.25, h: 1.1 });
        }
      }
    }
    standTop[si] = prev;
  });
  // 서쪽 스탠드 지붕 (ROOF): 평지붕 판, 맨 윗단 위에 선 기둥, 기둥 머리에서 지붕 앞쪽으로 내려오는 사선 줄
  const roofParts = [];
  {
    const y0 = standTop[0] + ROOF.clear, y1 = y0 + ROOF.t, top = y1 + ROOF.mastUp;
    solid.push(tint(boxG(ROOF.u0, ROOF.u1, ROOF.v0, ROOF.v1, y0, y1), '#eef0ee', '#cfd2d1'));
    const du = ROOF.stayU - ROOF.mastU, dy = y1 - top, len = Math.hypot(du, dy);
    for (let i = 0; i < ROOF.masts; i++) {
      const v = ROOF.v0 + 0.6 + (ROOF.v1 - ROOF.v0 - 1.2) * i / (ROOF.masts - 1);
      roofParts.push(boxUV(ROOF.mastU - 0.13, ROOF.mastU + 0.13, v - 0.13, v + 0.13, standTop[0], top));
      const stay = new THREE.BoxGeometry(0.07, len, 0.07).rotateZ(Math.atan2(-du, dy)).translate((ROOF.mastU + ROOF.stayU) / 2, (top + y1) / 2, v);
      roofParts.push(stay.applyMatrix4(local));
      const [x, z] = W(ROOF.mastU, v); colliders.push({ x, z, r: 0.25, h: top - terrain.heightAt(x, z) });
    }
  }
  // 벤치 상자: 바닥, 흰 옆벽과 지붕, 어두운 뒷벽, 긴 의자. 충돌체는 높이를 가리지 않아 지붕 위는 걷지 않는 장애물로 둔다
  const dug = [], dugDark = [];
  for (const [v0, v1] of DUG.spans) {
    const roofY = Math.max(L + 2.35, stepTops[0][DUG.steps - 1].top);
    solid.push(tint(boxG(DUG.u0, DUG.u1, v0, v1, L - 0.4, Y0 + 0.025), '#bdbab3', '#bdbab3')); // 땅 위 풀 그림(9cm 안)을 덮게 조금 높게
    surfaces.push({ e, u0: DUG.u0, u1: DUG.u1, v0, v1, y: Y0 + 0.025 });
    for (const [a, b] of [[v0, v0 + 0.2], [v1 - 0.2, v1]]) dug.push(boxUV(DUG.u0, DUG.u1 + 0.12, a, b, L - 0.1, roofY));
    dug.push(boxUV(DUG.u0, DUG.u1 + 0.12, v0, v1, roofY - 0.25, roofY));
    dugDark.push(boxUV(DUG.u0, DUG.u0 + 0.2, v0 + 0.2, v1 - 0.2, L - 0.1, roofY - 0.25));
    dugDark.push(boxUV(DUG.u0 + 0.25, DUG.u0 + 0.7, v0 + 0.4, v1 - 0.4, L + 0.4, L + 0.47), boxUV(DUG.u0 + 0.2, DUG.u0 + 0.27, v0 + 0.4, v1 - 0.4, L + 0.47, L + 0.9));
    const wall = (u, v) => { const [x, z] = W(u, v); colliders.push({ x, z, r: 0.18, h: roofY - terrain.heightAt(x, z) }); };
    for (let u = DUG.u0 + 0.2; u <= DUG.u1 + 0.05; u += 0.45) { wall(u, v0 + 0.1); wall(u, v1 - 0.1); }
    for (let v = v0 + 0.5; v < v1 - 0.3; v += 0.45) wall(DUG.u0 + 0.15, v);
  }
  const seats = [];
  for (const st of stepTops[0].slice(0, SEATS.rows)) { // 서쪽 스탠드 단마다 (뒤쪽 = 작은 u)
    for (const [b0, b1] of SEATS.blocks) {
      const n = Math.floor((b1 - b0) / SEATS.pitch);
      for (let i = 0; i < n; i++) {
        const v = b0 + (b1 - b0 - n * SEATS.pitch) / 2 + (i + 0.5) * SEATS.pitch;
        seats.push(boxUV(st.u0 + 0.05, st.u0 + 0.12, v - 0.21, v + 0.21, st.top + 0.12, st.top + 0.78)); // 등받이
        seats.push(boxUV(st.u0 + 0.12, st.u0 + 0.5, v - 0.21, v + 0.21, st.top + 0.36, st.top + 0.45)); // 앉는 판
      }
    }
  }

  // 골대 뒤 그물 울타리 (농구장과 사이, 아래는 어두운 판), 남쪽 끝도 낮게
  const panels = [], nets = [], poles = [];
  const fence = (v, u0, u1, ph, nh) => {
    panels.push(boxUV(u0, u1, v - 0.08, v + 0.08, L - 0.3, L + ph));
    const [ax, az] = W(u0, v), [bx, bz] = W(u1, v), len = u1 - u0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([ax, L + ph, az, bx, L + ph, bz, bx, L + nh, bz, ax, L + ph, az, bx, L + nh, bz, ax, L + nh, az], 3));
    const ru = len / 0.12, rv = (nh - ph) / 0.12;
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, ru, 0, ru, rv, 0, 0, ru, rv, 0, rv], 2));
    g.computeVertexNormals(); nets.push(g);
    for (let u = u0; u <= u1 + 0.01; u += len / Math.round(len / 5)) {
      poles.push(boxUV(u - 0.07, u + 0.07, v - 0.07, v + 0.07, L, L + nh + 0.2));
    }
    for (let u = u0; u <= u1; u += 0.9) { const [x, z] = W(u, v); colliders.push({ x, z, r: 0.2, h: ph }); }
  };
  // 잔디 남북 끝 (둥근 모서리 사이 곧은 곳). 북쪽은 농구장 쪽으로 높게
  const fu = TURF.u1 - TURF.r + 1.5;
  fence(TURF.v0 - 0.3, -fu, fu, 2.4, 7);
  fence(TURF.v1 - 0.4, -fu, fu, 1.2, 5.5);
  // 축구 골대 (7.32 x 2.44) 와 그물
  const goal = [], gnet = [];
  for (const s of [-1, 1]) {
    const v = s < 0 ? TURF.v0 + 3.7 : TURF.v1 - 3.7, back = v + s * 1.6;  // 골라인 위
    for (const u of [-3.66, 3.66]) {
      goal.push(boxUV(u - 0.06, u + 0.06, v - 0.06, v + 0.06, L, L + 2.44));
      const [x, z] = W(u, v); colliders.push({ x, z, r: 0.15, h: 2.44 });
    }
    goal.push(boxUV(-3.72, 3.72, v - 0.06, v + 0.06, L + 2.38, L + 2.5));
    // 그물: 뒤판과 옆판, 윗판
    const P = (u, vv, y) => { const [x, z] = W(u, vv); return [x, y, z]; };
    const quad = (a, b, c, d) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 60, 0, 60, 20, 0, 0, 60, 20, 0, 20], 2)); g.computeVertexNormals(); gnet.push(g); };
    quad(P(-3.66, back, L), P(3.66, back, L), P(3.66, back, L + 1.6), P(-3.66, back, L + 1.6));
    quad(P(-3.66, v, L + 2.44), P(3.66, v, L + 2.44), P(3.66, back, L + 1.6), P(-3.66, back, L + 1.6));
    for (const u of [-3.66, 3.66]) quad(P(u, v, L), P(u, back, L), P(u, back, L + 1.6), P(u, v, L + 2.44));
  }

  const add = (list, mat, cast = true) => {
    if (!list.length) return;
    // expandBoxRecs: 상자 표시는 한 배열에 펼쳐 적고, 다른 것은 펼친다(index 가 있으면)
    const m = new THREE.Mesh(mergeGeometries(expandBoxRecs(list).map((g) => { if (!mat.vertexColors && g.attributes.color) g.deleteAttribute('color'); if (!mat.map && g.attributes.uv) g.deleteAttribute('uv'); return g; })), mat);
    m.castShadow = opts.shadows && cast; m.receiveShadow = opts.shadows; group.add(m);
    return m;
  };
  add(solid, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  const metal = new THREE.MeshStandardMaterial({ color: '#2f3337', roughness: 0.5, metalness: 0.4 });
  add([...rails, ...posts, ...poles], metal);
  add(panels, new THREE.MeshStandardMaterial({ color: '#3a3e43', roughness: 0.7 }));
  add(goal, new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.4 }));
  add(roofParts, new THREE.MeshStandardMaterial({ color: '#e9ecec', roughness: 0.5 }));
  add(seats, new THREE.MeshStandardMaterial({ color: '#4c5259', roughness: 0.6 }));
  add(dug, new THREE.MeshStandardMaterial({ color: '#eceeed', roughness: 0.6 }));
  add(dugDark, new THREE.MeshStandardMaterial({ color: '#45494d', roughness: 0.8 }));
  const nt = netTexture();
  // 그물은 뒷면, 앞면 둘로 (twosided.js)
  splitTwoSided(add(nets, new THREE.MeshStandardMaterial({ map: nt, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, depthWrite: false, roughness: 0.8 }), false));
  splitTwoSided(add(gnet, new THREE.MeshStandardMaterial({ map: nt, color: '#ffffff', transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, depthWrite: false, roughness: 0.8 }), false));

  // 조명탑: 기둥·받침·머리 틀·등 몸통은 회색 쇠, 등 앞 유리는 밤에 빛난다. 머리 앞에 빛 번짐, 바닥에 흰 빛
  const steel = [], housings = [], lenses = [], flares = [];
  const head = new THREE.Matrix4(), rot = new THREE.Matrix4(), tilt = new THREE.Matrix4().makeRotationX(TOWERS.tilt);
  const put = (g, m) => g.applyMatrix4(m).applyMatrix4(local);
  for (const [u, v] of TOWERS.at) {
    const H = TOWERS.h, gy = L, top = gy + H;
    steel.push(put(new THREE.CylinderGeometry(0.16, 0.3, H, 12), new THREE.Matrix4().makeTranslation(u, gy + H / 2, v)));
    steel.push(put(new THREE.BoxGeometry(0.9, 0.5, 0.9), new THREE.Matrix4().makeTranslation(u, gy + 0.25, v)));
    steel.push(put(new THREE.CylinderGeometry(0.03, 0.03, 3.2, 6), new THREE.Matrix4().makeTranslation(u, top + 2.6, v))); // 피뢰침
    // 머리: 잔디 가운데를 보고(+z), 앞으로 숙인다
    rot.makeRotationY(Math.atan2(-u, -v));
    head.makeTranslation(u, top + 0.4, v).multiply(rot).multiply(tilt);
    const cw = 0.7, rh = 0.7, w = cw * TOWERS.cols, h = rh * TOWERS.rows;
    for (let r = 0; r <= TOWERS.rows; r++) steel.push(put(new THREE.BoxGeometry(w + 0.2, 0.08, 0.1).translate(0, -h / 2 + r * rh, 0), head));
    for (const sx of [-1, 1]) steel.push(put(new THREE.BoxGeometry(0.08, h + 0.1, 0.1).translate(sx * (w / 2 + 0.1), 0, 0), head));
    steel.push(put(new THREE.BoxGeometry(0.22, 0.22, 0.9).translate(0, -h / 2 - 0.3, -0.45), head)); // 기둥에 붙는 팔
    for (let r = 0; r < TOWERS.rows; r++) for (let c = 0; c < TOWERS.cols; c++) {
      const lx = -w / 2 + (c + 0.5) * cw, ly = -h / 2 + (r + 0.5) * rh;
      housings.push(put(new THREE.CylinderGeometry(0.27, 0.22, 0.34, 14).rotateX(Math.PI / 2).translate(lx, ly, 0.12), head));
      lenses.push(put(new THREE.CircleGeometry(0.24, 14).translate(lx, ly, 0.295), head));
    }
    const f = new THREE.Vector3(0, 0, 1.4).applyMatrix4(head).applyMatrix4(local);
    flares.push(f);
    const [cx, cz] = W(u, v); colliders.push({ x: cx, z: cz, r: 0.5, h: H });
  }
  add([...steel, ...housings], new THREE.MeshStandardMaterial({ color: '#9da2a7', roughness: 0.45, metalness: 0.55 }));
  const lensMat = new THREE.MeshStandardMaterial({ color: '#dfe3e8', emissive: '#f2f6ff', emissiveIntensity: 0, roughness: 0.2 });
  add(lenses, lensMat, false);
  const flareMat = new THREE.SpriteMaterial({ map: flareTexture(), color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const sprites = flares.map((f) => { const sp = new THREE.Sprite(flareMat); sp.position.copy(f); sp.scale.setScalar(11); sp.visible = false; group.add(sp); return sp; });
  const fieldMat = new THREE.MeshBasicMaterial({ map: pitchLightTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const field = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR.u1 - FLOOR.u0, FLOOR.v1 - FLOOR.v0).rotateX(-Math.PI / 2).translate((FLOOR.u0 + FLOOR.u1) / 2, Y0 + 0.03, (FLOOR.v0 + FLOOR.v1) / 2).applyMatrix4(local), fieldMat);
  field.renderOrder = 2; field.visible = false; group.add(field);
  // 밤 정도 win (0 낮 ~ 1 밤, main.js): 해 질 녘부터 켜진다
  let litK = -1;
  const setNight = (win) => {
    const k = Math.max(0, Math.min(1, (win - 0.2) / 0.4));
    if (k === litK) return;
    litK = k;
    lensMat.emissiveIntensity = k * 3.2; flareMat.opacity = k * 0.9; fieldMat.opacity = k * 0.55;
    for (const sp of sprites) sp.visible = k > 0.02;
    field.visible = k > 0.02;
  };

  // 걸을 수 있는 면의 둘레 상자 (출입구 단과 같은 형식)
  for (const s of surfaces) {
    const P = [[s.u0, s.v0], [s.u1, s.v0], [s.u1, s.v1], [s.u0, s.v1]].map(([u, v]) => W(u, v));
    s.minx = Math.min(...P.map((p) => p[0])); s.maxx = Math.max(...P.map((p) => p[0]));
    s.minz = Math.min(...P.map((p) => p[1])); s.maxz = Math.max(...P.map((p) => p[1]));
  }
  // 축구하는 학생들 (sports.js): 긴 축 u 는 남쪽(v), 골라인은 골대 자리 (v ±43.5), 폭은 잔디 안쪽
  const [scx, scz] = W(0, (TURF.v0 + TURF.v1) / 2);
  const soccer = { type: 'soccer', cx: scx, cz: scz, ux: F.vx, uz: F.vz, vx: F.ux, vz: F.uz, hu: (TURF.v1 - TURF.v0) / 2 - 3.7, hv: TURF.u1 - 2, campus: true };
  return { group, colliders, surfaces, soccer, setNight };
}
