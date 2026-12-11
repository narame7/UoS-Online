// 건물 출입구.
// 자리: OSM 출입구 점, 건물 벽에서 끝나는 보도, building_overrides.json 의 entrances 를 먼저 쓰고,
// 아무것도 없으면 가장 가까운 길을 바라보는 벽에 둔다.
// 모양: 주출입구는 건물마다 사진을 보고 맞춘 LOOKS 를 쓴다 (사진이 없으면 얇은 판 캐노피). 화강석 단과 계단.
// 주출입구 앞에는 판석 앞마당을 깔고, 길과 떨어져 있으면 가까운 길까지 보도를 잇는다.
import * as THREE from 'three';
import { boxNIXform } from './boxni.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { roadW } from './landscape.js';
import { meshHeight, Raster } from './paths.js';
const SIGN_GLOW = 0.3; // 차양 이름 글자 낮 밝기 (법학관 벽 글자 glow 0.45 보다 약하게: 금색이 해 드는 앞면에서 뜨지 않게)

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function signedArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return a / 2;
}
// 가장 가까운 벽: 점, 거리, 벽 번호, 벽 위 위치 t(m)
function nearestWall(x, z, pts) {
  let best = { d: Infinity };
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez) || 1e-9;
    const t = Math.max(0, Math.min(L, ((x - ax) * ex + (z - az) * ez) / L));
    const px = ax + ex / L * t, pz = az + ez / L * t, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, i, t, L };
  }
  return best;
}

const DARK = new Set(['metalSilver', 'curtain', 'darkCurtain', 'modern', 'darkStone', 'concreteGlass', 'panelGrey', 'finsWhite']);

// 주출입구 모양 (학교 캠퍼스맵, 위키미디어 공용 사진을 보고 맞춤)
// type: box 두꺼운 상자 캐노피, slab 얇은 판, curved 휜 금속 캐노피, frame 벽에서 튀어나온 문틀, gable 박공 현관,
//       portico 기둥 여럿에 평지붕, overhang 위층이 내민 아래 큰 유리벽(캐노피 없음), none 문과 단만
// color 캐노피(문틀) 색, extra 문보다 넓은 폭(m), depth 내민 길이, fascia/thick 두께, text 이름 글자 색(없으면 이름판 없음),
// landD 문 앞 단 깊이, soffit frame 윗보 밑면 색
// piers 기둥(brick, stone, tile, round, square 밝은 회색 네모), pierW 기둥 굵기, rise 문 앞 단 높이, rails 계단 난간, planters 계단 양옆 화단, tilt 판 기울기
// backWall 현관 지붕 밑 뒷벽 판 색(문 둘레), frosted 반투명 간유리 문
// shift 현관 지붕과 기둥을 문에서 벽 따라 옮긴 거리(m, + 는 바깥에서 볼 때 오른쪽), mark 문 가운데 둥근 마크, vsign { u, text } 문 옆 세로 이름판
// wallPlanters [{ u0, u1, d, h, kind: 'balls' | 'hedge', plaque, v0 }]: 벽에 붙인 벽돌 화단(u 는 문 가운데에서 벽 따라, d 바깥 깊이, h 땅 위 높이,
//   v0 를 주면 벽에서 v0 떨어진 단·계단 위 화단: 높이는 그 자리 가장 높은 땅(단 포함 안 함) + h)
// doorH 문 높이(없으면 2.75), portal { color, w, d, h } 문 둘레 내민 문설주·윗보, wood 짙은 나무 문(작은 유리 칸, 아래 판), pierColor 기둥 색,
// canopyH 캐노피 밑면 높이(단 위, 없으면 3.05), leaves 문짝 수. building_overrides 의 sideLook 은 그 건물 작은 문(side) 모양 (door 폭 포함),
// stepColor 단과 계단을 화강석 대신 이 색(벽돌)으로, cheeks 계단 양옆 볼벽 색 (steps 로 계단을 단보다 좁게)
// door 주출입구 문 폭(m, 없으면 3.6: 좁은 벽에 문을 둘 때), soffit 캐노피 밑면 색, landW 단 폭, steps 계단 폭(단보다 좁으면 양옆은 frontPlanters 벽돌 화단), sign 화단 위 파란 안내판
// grade 단과 계단 없이 문을 땅 높이에 (앞 통로가 보도와 바로 이어지는 건물)
// benches 앞마당 양옆 벤치 수, court 앞마당 포장('brick' 붉은 벽돌, 없으면 화강석), courtW/courtD 앞마당을 더 넓게/깊게
// overhang: height 내민 바닥 높이, glassW 유리벽 폭, wallSign [u, 높이] 벽에 붙인 이름 글자 자리
export const LOOKS = {
  '건설공학관': { type: 'box', color: '#7b6a68', fascia: 1.5, depth: 3.2, extra: 3.6, text: '#d9b866' },
  // 창공관: 짙은 회색 높은 띠의 큰 상자 캐노피(밑면은 흰 격자 천장), 굵은 벽돌 기둥, 넓은 단 앞 동쪽(오른쪽)으로 붙은 계단과 서쪽 벽돌 화단(회양목, 파란 안내판).
  //   계단 자리: 수치지형도 계단 …139 x 108.2 ~ 114.9 (캐노피 동쪽 끝까지), 위키미디어 경상관.jpg 2011·캠퍼스맵 4번 사진 2 도 화단은 왼쪽, 계단은 오른쪽
  // 크기는 수치지형도 무벽건물 …6499 (폭 9.7, 벽에서 10m) 와 계단 C039 …139 (폭 6.5, 캐노피 앞 끝): 문 3.6 + 6.0, 단은 캐노피 밑을 채운다
  //   단 높이: 2011 위키 사진 계단 서쪽 끝 7 단(1m 남짓), 동쪽 끝은 맨 아랫단이 땅에 묻힘 → rise 0.45 (0.75 는 입구가 13m 서쪽이던 때 값: 계단이 9 단이었다). 앞마당 깊이에 rise 몫이 들어 있어 courtD 6 → 6.7 로 마당 끝은 그대로
  '창공관': { type: 'box', color: '#2b2d30', soffit: '#e6e3dc', fascia: 1.6, depth: 9.8, extra: 6.0, text: '#f2f2f2', piers: 'brick', pierW: 0.9, rise: 0.45, landW: 9.6, landD: 9.4, steps: 6.5, stepsU: 1.55, sink: true, frontPlanters: true, sign: true, benches: 4, court: 'brick', courtW: 4, courtD: 6.7 },
  // 창의혁신관 (위키미디어 '창의혁신관(구.제2공학관).jpg' 2026-05-28): 옛 노란 처마 대신 짙은 회색 두꺼운 ㄷ자 문틀, 밑면 나무 판, 문틀 안에 흰 돌 계단
  // 같은 사진: 문틀 안 안쪽 면은 벽 없이 통유리 (문 양옆과 위, 세로 살) → glassWall
  // 같은 사진 (계단을 크게): 계단과 단은 흰 화강석, 계단 서쪽 끝은 문틀 서쪽 기둥 안에 위 끝이 비스듬히 내려가는 짙은 회색 볼벽(slopeCheek), 문틀 앞은 붉은 벽돌 마당
  '창의혁신관': { type: 'frame', color: '#3b3c3f', soffit: '#8a6849', height: 4.6, depth: 4.2, extra: 4.5, landD: 1.4, rise: 1.35, glassWall: true,
    stepColor: '#e6e5e0', court: 'brick', steps: 6.45, stepsU: 0.225, slopeCheek: { side: -1, w: 0.45, up: 0.5, color: '#3b3c3f' },
    ceil: { front: 1.3, line: '#3f4043', n: 6 } }, // 천장: 앞 나무 띠 뒤로 짙은 줄로 나뉜 밝은 판 여섯 줄 (같은 사진)
  // 시대융합관(2023): 1층 전체가 초록빛 유리벽, 캐노피 없이 유리문. (옛 제1공학관의 높은 계단은 없어졌다)
  '시대융합관': { type: 'none', rise: 0.15, walkLook: 'white' }, // walkLook: 문 앞에서 가까운 길로 긋는 보도 빛 (항공사진: 동쪽 보도까지 밝은 포장)
  '대학본부': { type: 'frame', color: '#2f3236', height: 3.6, depth: 3.9, extra: 2.8, text: '#eeeeea', rise: 1.2, planters: true }, // 계단 앞 360도 사진(2023)·뉴스레터 87호: 짙은 숯빛 상자 문틀 (양옆이 막힌 벽, 돌 기둥 없음), 높이 3.2 ~ 3.6m. 너비·깊이는 수치지형도 무벽건물 6.4 x 3.9m (building_overrides noCanopy)
  // 중앙도서관 (캠퍼스맵 21번 2025년 사진): 두 층 높이로 3m 들어간 현관(building_overrides split) 안에서 밖으로 내민 짙은 회색 상자 차양, 금색 글자
  '중앙도서관': { type: 'box', color: '#4a4c50', fascia: 0.9, depth: 5.0, extra: 7.0, text: '#dcc27a', rise: 0.6, rails: true,
    // 현관 동쪽 동 남쪽 면을 따라 동쪽으로 내려가는 난간 경사로 (사용자 2026-12-10 보수공사 '경사로'): 카카오 로드뷰 1197964839(228.3, -168.3) 60°·75°,
    //   1183817731(223.2, -170.7) 80° — 현관 동쪽 기둥에서 벽돌 벽 따라 쇠 난간 두 줄, 둥근 관목 앞에서 마당 높이. 길이는 사진에서 어림.
    //   현관이 3m 들어가 있어 경사로는 문 벽에서 3m 앞(동쪽 동 벽 면)을 따라가고, 단 동쪽 끝에서 현관 동쪽 벽까지(현관 안 동쪽 바닥 포함)는 단 높이 판
    ramp: { toward: [1, 0], v: 3.05, flat: 3.0, len: 12, w: 1.8 } },
  '생활관': { type: 'slab', color: '#b9bcbf', depth: 3.4, extra: 5.0, thick: 0.3, rise: 0.9, tilt: 0.06 },
  '21세기관': { type: 'box', color: '#c5ab9b', fascia: 0.9, depth: 2.8, extra: 3.0 },
  // 자작마루 (캠퍼스맵 18번 사진 1, 3): 서쪽 박공 앞 화강석 현관. 화강석 판 붙인 굵은 기둥 둘 위에 흰 평지붕, 안에 나무 두짝문(옆창, 윗창).
  // 크기는 수치지형도 무벽건물 …7949 (x -177.8 ~ -173.8, z 23.5 ~ 30.7: 깊이 4m, 폭 7.2m). 그 차양은 building_overrides noCanopy 로 뺀다
  '자작마루': { type: 'box', color: '#e8e6e0', soffit: '#efeee9', fascia: 0.7, depth: 4.0, door: 2.6, extra: 4.6, piers: 'stone', pierW: 1.25, rise: 0.3, wood: true, pierColor: '#cfcfca' },
  // 자연과학관 (위키미디어 '서울시립대학교 자연과학관.jpg' 2011, 캠퍼스맵 8번 사진 2026): 문 위 초록 틀 차양, 밑에 세모 트러스, 위에 벽과 직각인 흰 작은 박공 다섯
  // (2026 사진: 앞 끝 위로 흰 세모 다섯). 높이는 사진에서 잼: 판 약 4.2m, 트러스 밑 3.7m, 폭 약 7m
  '자연과학관': { type: 'slab', color: '#2f5446', depth: 2.6, extra: 3.4, thick: 0.15, tilt: -0.12, canopyH: 4.2, truss: 0.45, peaks: 5, peakH: 0.42,
    ramp: { toward: [1, 0], len: 4.8, w: 1.6 } }, // 문 동쪽 벽 따라 난간 경사로 (2011 사진 왼쪽 아래, 2026 사진 문 왼쪽 난간)
  // 음악관(2016): 건물은 music.js 가 따로 짓는다 (내민 유리 상자 밑 들어간 로비). 문 앞은 단과 계단만
  '음악관': { type: 'none', rise: 0.45 },
  // 인문학관 (위키미디어 2011 사진): 서쪽 정문은 내민 벽돌 덩어리에 두 층 높이로 깊게 들어간 현관(building_overrides split, lift 조각). 앞으로 나온 문틀은 없고 문은 안쪽 유리벽에
  '인문학관': { type: 'none', rise: 0.6, noCourt: true }, // 앞은 levels.js 정문 앞마당 판
  // 박물관 (위키미디어 박물관 사진): 흰 박공 현관 안 뒷벽은 벽돌이 아니라 밝은 회색 판, 가운데 한 장짜리 반투명(간유리) 문 (폭 약 2.6m)
  '서울시립대학교박물관': { type: 'gable', color: '#ecebe6', depth: 4.7, extra: 4.0, door: 2.6, piers: 'granite', woodCeil: true, boards: true, roofColor: '#62676a', rise: 0.35, backWall: '#dddcd6', frosted: true, // 캠퍼스맵 29번 사진 1, 2: 둥근 화강석 기둥, 나무 판 천장에 둥근 등 셋, 박공 면 흰 세로 판벽, 짙은 회색 금속 지붕
    shift: 1.5, mark: true, vsign: { u: -1.78, text: '박물관', sub: 'MUSEUM' }, wallPlanters: [{ u0: -5.45, u1: -2.75, d: 1.2, h: 0.5, kind: 'balls', plaque: true }, { u0: 2.65, u1: 4.3, d: 0.9, h: 0.45, kind: 'hedge' }] }, // 위키미디어 박물관 사진: 현관 지붕은 문보다 1.5m 남쪽, 문 왼쪽 짙은 세로 이름판, 문에 둥근 마크, 왼쪽(현관 밖) 벽돌 화단에 둥근 회양목과 검은 표석, 오른쪽(현관 지붕 밑) 산울타리 화단
  // 정문은 서쪽 회랑 안 (2026-12-07 사용자, building_overrides 학생회관): 바닥 단·계단·경사로·문 위 금색 글씨 띠는 stuhall.js 가 그리니 여기는 문만.
  // side: 동쪽 벽돌 문틀은 1층 카페 쪽 보조 출입구 (모양은 예전 정문 그대로, 이름 글씨만 서쪽 정문으로)
  '학생회관': { type: 'none', rise: 0.45, landW: 4.0, landD: 0.3, noCourt: true, // rise: 건물 1층 바닥 = 둘레 땅 + rise (world.js), 문은 그 바닥에
    side: { type: 'frame', color: '#8a4535', height: 7.4, depth: 4.4, extra: 9.4, soffit: '#3b3a38', panel: '#4a4440', rise: 0.45, landD: 3.6 } }, // side: 캠퍼스맵 12번 사진 3, 사진 1(2025-05): 2층 높이 벽돌 기둥 둘과 윗보가 창 세 칸 넓이로 깊게, 어두운 천장, 문 위 짙은 띠에 금색 이름, 몇 단 계단
  '경농관': { type: 'none', rise: 0.45 }, // 캠퍼스맵 10번 사진: 북쪽 현관동 문 앞은 평지붕 차양(OSM 지붕 조각)과 계단뿐, 박공 포치를 따로 달지 않는다
  '배봉관': { type: 'slab', color: '#c9c9c4', depth: 1.8, extra: 2.4, thick: 0.25, rise: 0.15 }, // 사진(위키미디어 배봉관): 문이 앞마당과 거의 같은 높이
  // 시대인재관 (캠퍼스맵 13번 2026년 사진): 서쪽 끝 동과 계단탑 사이 좁은 남쪽 벽에 1층 높이 짙은 회색 문틀, 흰 글자, 몇 단 계단
  '시대인재관': { type: 'frame', color: '#2f3236', height: 4.0, depth: 1.0, extra: 3.0, door: 2.4, text: '#f0f0f0', rise: 0.2 },
  // 정보기술관 (위키미디어 공용 서울시립대학교 정보기술관.jpg): 동관·남관 사이 초록 유리 아트리움 앞, 검은 '정보기술관' 글자 흰 상자 차양.
  // 크기와 자리는 수치지형도 무벽건물 …6500 (x 118.2 ~ 123.3, z 3.5 ~ 16.1: 벽에서 7.1m, 폭 12.6m, building_overrides noCanopy 로 가는 기둥 차양 대신)
  '정보기술관': { type: 'box', color: '#ecebe7', soffit: '#e2e1dc', fascia: 1.2, depth: 7.1, extra: 9.0, text: '#3d4247', piers: 'square', pierW: 0.5 },
  // 대강당 (캠퍼스맵 27번 사진): 유리 로비 폭 그대로 넓은 붉은 벽돌 단과 계단 서너 단, 문 오른쪽 단 위와 계단 밑에 벽돌 화단 둘
  '대강당': { type: 'none', rise: 0.6, landW: 18, landD: 2.6, stepColor: '#8e4a3c',
    wallPlanters: [{ u0: 3.6, u1: 5.0, v0: 0.9, d: 1.3, h: 1.05, kind: 'balls' }, { u0: 4.0, u1: 6.2, v0: 2.9, d: 1.5, h: 0.5, kind: 'balls' }] },
  '미디어관': { type: 'none', rise: 0.15 },
  '전농관': { type: 'none', rise: 0.3 },
  '법학관': { type: 'none', rise: 0 },
  '웰니스센터': { type: 'none', rise: 0 },
  '100주년 기념관': { type: 'none', rise: 0, grade: true },
  // 캠퍼스맵 33번 사진 3: 남쪽 면 가운데 들어간 유리 로비, 오른쪽에 베이지 석재 틀. 앞 세모 광장에서 남쪽 면 폭의 넓은 계단을 올라 입구 단으로
  '미래관': { type: 'frame', color: '#d8cdb8', height: 8.0, depth: 1.2, extra: 2.4, panel: '#ece6da', text: '#5a5040', rise: 1.35, landW: 31, steps: 31, rails: true }, // 사진: 벽돌 기둥 밑 통로가 보도와 같은 높이로 이어진다 (단, 계단 없음)
};
// 사진이 없는 건물: 기둥 없이 얇은 판 하나 (외관 색에 맞춰 밝게 또는 어둡게), 옆문은 더 작게
const lookOf = (b, main) => {
  if (main && LOOKS[b.name]) return b.entLook ? { ...LOOKS[b.name], ...b.entLook } : LOOKS[b.name]; // entLook: 조각 하나만 다르게 (building_overrides)
  if (!main && b.sideLook) return b.sideLook;
  if (!main && LOOKS[b.name]?.side) return LOOKS[b.name].side; // 모양을 정해 준 작은 문 (학생회관 동쪽 문틀)
  const dark = DARK.has(b.style), classic = b.style === 'oldbrick' || b.style === 'stucco';
  if (classic) return { type: 'none', rise: main ? 0.3 : 0.15 };
  return main ? { type: 'slab', color: dark ? '#3e4349' : '#d3d1cb', depth: 1.8, extra: 1.6, thick: 0.22, rise: 0.3 }
    : { type: 'slab', color: dark ? '#3e4349' : '#d3d1cb', depth: 1.3, extra: 0.9, thick: 0.18, rise: 0.15 };
};

// ---------------------------------------------------------------- 자리 정하기
export function planEntrances(data, terrain, isBlocked) {
  // 운동장, 코트(울타리 안)를 바라보는 벽에는 문을 두지 않는다
  const fields = data.areas.filter((a) => a.t === 'leisure=pitch' || a.t === 'leisure=track');
  const onField = (x, z) => fields.some((a) => pointInPoly(x, z, a.pts));
  const walk = new Raster(terrain, 1);
  for (const r of data.roads) {
    if (r.area) { if (r.pts.length > 3) walk.poly(r.pts); }
    else walk.line(r.pts, (roadW(r) || 3) / 2);
  }
  const osm = data.entrances || [];
  const out = [];
  for (const b of data.buildings) {
    if (!b.campus || ((b.style === 'glass' || b.style === 'shed') && !b.entrances)) continue; // 유리·가건물도 building_overrides 가 문을 정해 주면 둔다 (학생회관 동쪽 뜰 가건물 차양 밑 문)
    if (b.area < (b.name ? 120 : 400) && !b.entrances) continue; // 작은 조각도 정해 준 출입구(building_overrides entrances)는 둔다
    const pts = signedArea(b.pts) < 0 ? b.pts.slice().reverse() : b.pts;
    // 벽 i 의 위치 t 에 문을 둘 수 있는지 보고, 되면 자리 정보를 돌려준다
    const at = (i, t, W) => {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, bz - az);
      if (L < W + 1.2) return null;
      t = Math.max(W / 2 + 0.6, Math.min(L - W / 2 - 0.6, t));
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      let nx = tz, nz = -tx;
      const x = ax + tx * t, z = az + tz * t;
      if (pointInPoly(x + nx * 0.4, z + nz * 0.4, pts)) { nx = -nx; nz = -nz; }
      // 문 앞이 다른 건물(덩어리)에 막혀 있거나 지형 밖이면 안 된다
      if (isBlocked(x + nx * 0.4, z + nz * 0.4, 0) || isBlocked(x + nx * 3, z + nz * 3, 0.6)) return null;
      if (onField(x + nx * 2, z + nz * 2) || onField(x + nx * 6, z + nz * 6)) return null;
      if (!terrain.inBounds(x, z, 12)) return null;
      return { x, z, nx, nz, i, t };
    };
    const cand = [];
    const add = (x, z, prio, kind, courtU = 0, doorW, deck) => {
      const w = nearestWall(x, z, pts);
      if (w.d < 3.5 || prio === 0) cand.push({ i: w.i, t: w.t, prio, kind, courtU, doorW, deck });
    };
    // 정해 준 출입구: [x, z] 주출입구, [x, z, 'side'] 작은 문. 빈 목록이면 문을 두지 않는다 (옆 조각에 문이 있는 덩어리).
    // [x, z, 'main', u]: 앞마당을 문 가운데가 아니라 벽을 따라 u m 옮긴다 (+ = 바깥을 보고 왼쪽)
    // [x, z, 'side', u, w]: 문 폭 w m (좁은 벽의 작은 현관 동: 창공관 서쪽 1층 동 벽 3.1m)
    // [x, z, kind, u, w, y]: y 를 주면 그 높이(구름다리 판)에 문만 둔다 — 단·계단 없이 (법학관 구름다리 2층 문, 사용자 2026-12-08). w 가 null 이면 보통 폭
    if (b.entrances) for (const [x, z, k, u, dw, y] of b.entrances) add(x, z, 0, k || 'main', u || 0, dw, y);
    else {
      for (const [x, z, k] of osm) add(x, z, k === 'main' ? 1 : 2, k);
      for (const r of data.roads) {
        if (r.area || !(r.t === 'footway' || r.t === 'steps' || r.t === 'pedestrian' || r.t === 'path')) continue;
        for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) add(p[0], p[1], 3, 'path');
      }
    }
    cand.sort((a, b2) => a.prio - b2.prio);
    const chosen = [];
    const max = b.area > 1500 ? 3 : 2;
    for (const c of cand) {
      if (chosen.length >= max) break;
      const W = c.doorW ?? (chosen.length === 0 ? (LOOKS[b.name]?.door ?? 3.6) : (b.sideLook?.door ?? 2.4));
      const e = at(c.i, c.t, W);
      if (!e || chosen.some((o) => !o.deck === (c.deck == null) && Math.hypot(o.x - e.x, o.z - e.z) < 10)) continue; // 구름다리 문은 밑 1층 문과 따로 센다
      chosen.push({ ...e, W, kind: c.kind, courtU: c.courtU, deck: c.deck });
    }
    // 없으면: 길이 가장 가까운 쪽 벽
    if (!chosen.length && !b.entrances) {
      let best = null;
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, bz - az);
        if (L < 5) continue;
        for (let t = 2.4; t <= L - 2.4; t += 3) {
          const e = at(i, t, 3.6);
          if (!e) continue;
          let d = 40;
          for (let k = 2; k < 40; k++) if (walk.on(e.x + e.nx * k, e.z + e.nz * k)) { d = k; break; }
          const score = d - Math.min(L, 40) * 0.05; // 같은 거리면 긴 벽(정면)
          if (!best || score < best.score) best = { ...e, score };
        }
      }
      if (best) chosen.push({ ...best, W: 3.6 });
    }
    chosen.forEach((e, k) => {
      const main = k === 0 && e.kind !== 'side' && (b.area >= 250 || (!!b.entrances && e.kind === 'main'));
      out.push({ x: e.x, z: e.z, nx: e.nx, nz: e.nz, tx: e.nz, tz: -e.nx, W: e.W, main, name: b.name, look: lookOf(b, main), floor: e.deck ?? b.base, courtU: e.courtU || 0, ...(e.deck != null ? { deck: true } : {}) });
    });
  }
  return { list: out, walk };
}

// 주출입구 앞마당과, 길에서 떨어진 출입구를 잇는 보도 (data.roads 에 더해 바닥 그림, 띠, 나무 자리에 함께 쓰인다)
export function entranceWalks(ents, walk, isBlocked, onLot = () => false) {
  const roads = [];
  const rect = (e, u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [e.x + e.tx * u + e.nx * v, e.z + e.tz * u + e.nz * v]);
  for (const e of ents) {
    if (e.deck) continue; // 구름다리 2층 문: 다리 판이 앞마당
    const depth = e.main ? 3.2 : 2.3;
    let F;
    if (e.main) {
      const fw = (e.W + (e.look.extra || 2.4)) / 2 + 2.5 + (e.look.courtW || 0), fd = depth + 5 + (e.look.rise || 0) / 0.15 * 0.34 + (e.look.courtD || 0);
      const U = e.courtU || 0, poly = rect(e, U - fw, U + fw, 0.2, fd);
      // noCourt: 문 앞이 이미 높인 마당 판(levels.js)이라 땅에 깔 앞마당 면이 판 바로 밑에 겹쳐 가는 줄로 비친다
      if (!e.look.noCourt) roads.push({ t: 'pedestrian', area: true, synthetic: true, pts: poly, paving: e.look.court });
      walk.poly(poly);
      F = [e.x + e.tx * U + e.nx * (fd - 0.5), e.z + e.tz * U + e.nz * (fd - 0.5)];
    } else F = [e.x + e.nx * depth, e.z + e.nz * depth];
    // 작은 문이 주차장으로 바로 열리면(문 앞 3m 안에 주차장) 보도를 긋지 않는다 (건설공학관 동쪽 문: 계단을 내려가면 주차장. 주차장 통로를 가로질러 벽돌 보도가 났다)
    if (!e.main && [0, 1.5, 3].some((k) => onLot(F[0] + e.nx * k, F[1] + e.nz * k))) continue;
    // 이미 길 위면 그만
    let near = false;
    for (let k = 0; k < 9 && !near; k++) near = walk.on(F[0] + e.nx * (k % 3 - 1) * 1.5 + e.tx * (Math.floor(k / 3) - 1) * 1.5, F[1] + e.nz * (k % 3 - 1) * 1.5 + e.tz * (Math.floor(k / 3) - 1) * 1.5);
    if (near && !e.main) continue;
    if (e.main) {
      // 앞마당 앞 가장자리에서 바로 길이 닿으면 그만
      let touch = false;
      for (let k = 0; k <= 3 && !touch; k++) touch = walk.on(F[0] + e.nx * (1 + k), F[1] + e.nz * (1 + k));
      if (touch) continue;
    }
    // 가까운 길 찾기 (부채꼴로 바깥쪽부터)
    let hit = null;
    for (let rr = 2; rr <= 40 && !hit; rr += 1) {
      for (let a = 0; a <= 12 && !hit; a++) {
        for (const sgn of a ? [1, -1] : [1]) {
          const ang = sgn * a * 0.13, ca = Math.cos(ang), sa = Math.sin(ang);
          const dx = e.nx * ca - e.tx * sa, dz = e.nz * ca - e.tz * sa;
          const qx = F[0] + dx * rr, qz = F[1] + dz * rr;
          if (!walk.on(qx, qz)) continue;
          let clear = true;
          for (let s = 0.5; s < rr; s += 1) if (isBlocked(F[0] + dx * s, F[1] + dz * s, 0.4)) { clear = false; break; }
          if (clear) { hit = [qx + dx * 0.8, qz + dz * 0.8]; break; }
        }
      }
    }
    if (hit) roads.push({ t: 'footway', synthetic: true, pts: [F, hit], ...(e.look.walkLook ? { look: e.look.walkLook } : {}) });
  }
  return roads;
}

// ---------------------------------------------------------------- 모양
function doorTexture() {
  // 문짝 하나 (128 x 256): 알루미늄 틀, 위쪽 고정창, 유리, 손잡이 막대
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const e = document.createElement('canvas'); e.width = 128; e.height = 256;
  const g = c.getContext('2d'), ge = e.getContext('2d');
  g.fillStyle = '#9aa0a6'; g.fillRect(0, 0, 128, 256);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 128, 256);
  const glass = (x, y, w, h) => {
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, '#2b3a46'); gr.addColorStop(0.45, '#3f5566'); gr.addColorStop(0.55, '#5f7a8c'); gr.addColorStop(1, '#22303a');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    ge.fillStyle = '#ffe2b0'; ge.fillRect(x, y, w, h);
  };
  glass(10, 10, 108, 36);      // 위 고정창
  glass(10, 56, 108, 190);     // 문 유리
  g.fillStyle = '#c9cdd1'; g.fillRect(98, 120, 8, 70); // 손잡이
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  const te = new THREE.CanvasTexture(e); te.colorSpace = THREE.SRGBColorSpace; te.wrapS = THREE.RepeatWrapping;
  return { map: t, em: te };
}

// 흰 세로 판벽: 0.12m 폭 판 여덟 줄 (한 장 0.96m 네모)
function boardTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#efeee9'; g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 8; k++) { g.fillStyle = 'rgba(120,118,110,0.45)'; g.fillRect(k * 16, 0, 1.6, 128); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(k * 16 + 1.6, 0, 1, 128); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// 나무 판 천장: 앞뒤로 달리는 좁은 판 여덟 줄 (한 장이 0.88m 네모, 판마다 빛이 조금씩 다르다)
function woodCeilTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let k = 0; k < 8; k++) { const l = 0.9 + ((k * 37) % 7) / 30; g.fillStyle = `rgb(${Math.round(176 * l)},${Math.round(118 * l)},${Math.round(72 * l)})`; g.fillRect(k * 16, 0, 16, 128); }
  g.fillStyle = 'rgba(70,40,20,0.55)'; for (let k = 0; k < 8; k++) g.fillRect(k * 16, 0, 1.5, 128);
  g.fillStyle = 'rgba(70,40,20,0.35)'; for (let k = 0; k < 8; k++) g.fillRect(k * 16, ((k * 53) % 128), 16, 1.2); // 판 이음
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// 나무 문짝 (자작마루 캠퍼스맵 18번 사진 2, 3): 짙은 갈색 나무 틀, 위 채광 칸 둘, 가운데 작은 유리 2 x 3, 아래 판 둘
function woodDoorTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const e = document.createElement('canvas'); e.width = 128; e.height = 256;
  const g = c.getContext('2d'), ge = e.getContext('2d');
  g.fillStyle = '#563725'; g.fillRect(0, 0, 128, 256);
  g.fillStyle = '#3f281b'; g.fillRect(0, 0, 4, 256); g.fillRect(124, 0, 4, 256);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 128, 256);
  const glass = (x, y, w, h) => {
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, '#2a3036'); gr.addColorStop(0.5, '#46525b'); gr.addColorStop(1, '#262c31');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    ge.fillStyle = '#ffe2b0'; ge.fillRect(x, y, w, h);
  };
  for (const x of [14, 68]) glass(x, 12, 46, 30);                       // 위 채광 칸
  g.fillStyle = '#3f281b'; g.fillRect(4, 48, 120, 8);                  // 가로대
  for (let r = 0; r < 3; r++) for (const x of [16, 68]) glass(x, 66 + r * 34, 44, 28); // 유리 2 x 3
  for (const y of [176, 214]) { g.fillStyle = '#6a4630'; g.fillRect(16, y, 96, 30); g.fillStyle = '#4a2f20'; g.fillRect(22, y + 5, 84, 20); } // 아래 판
  g.fillStyle = '#c8b27a'; g.fillRect(104, 150, 6, 18);                 // 손잡이
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  const te = new THREE.CanvasTexture(e); te.colorSpace = THREE.SRGBColorSpace; te.wrapS = THREE.RepeatWrapping;
  return { map: t, em: te };
}

// 간유리 문짝 (박물관): 가는 은색 틀, 밝은 회녹색 반투명 유리, 아래쪽 가로 줄무늬 띠
function frostTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const e = document.createElement('canvas'); e.width = 128; e.height = 256;
  const g = c.getContext('2d'), ge = e.getContext('2d');
  g.fillStyle = '#b4b8b9'; g.fillRect(0, 0, 128, 256);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 128, 256);
  const gr = g.createLinearGradient(0, 6, 0, 250);
  gr.addColorStop(0, '#c9d0cd'); gr.addColorStop(0.5, '#d6dcd9'); gr.addColorStop(1, '#c4cbc8');
  g.fillStyle = gr; g.fillRect(4, 6, 120, 244);
  ge.fillStyle = '#e4e8e6'; ge.fillRect(4, 6, 120, 244); // 낮에도 안쪽 빛이 비쳐 밝다 (밤에는 더)
  g.fillStyle = 'rgba(255,255,255,.35)'; for (let y = 196; y < 246; y += 5) g.fillRect(4, y, 120, 2); // 아래 줄무늬 띠
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  const te = new THREE.CanvasTexture(e); te.colorSpace = THREE.SRGBColorSpace; te.wrapS = THREE.RepeatWrapping;
  return { map: t, em: te };
}

// 간유리 문 가운데 둥근 마크 (박물관 사진: 흰 고리 안에 가로 줄과 글자 띠)
function markTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(250,250,250,.95)'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2.5; g.beginPath(); g.arc(64, 64, 44, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(245,245,245,.95)'; g.fillRect(30, 52, 68, 6); g.fillRect(36, 63, 56, 3); g.fillRect(42, 72, 44, 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// 세로 이름판 글자 (위에서 아래로)
function vTextTexture(text, sub) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 288;
  const g = c.getContext('2d'); g.fillStyle = '#ecebe6'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 40px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  [...text].forEach((ch, i) => g.fillText(ch, 32, 50 + i * 52));
  if (sub) { g.fillRect(14, 222, 36, 2); g.font = '15px sans-serif'; g.fillText(sub, 32, 245); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// 이름 글자 줄 (줄마다 글자 색이 다르다): items = [{ name, color }]
function nameTexture(items) {
  const RH = 64, c = document.createElement('canvas'); c.width = 512; c.height = Math.max(64, RH * items.length);
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  items.forEach(({ name, color }, i) => {
    g.font = `bold ${name.length > 8 ? 40 : 48}px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillText(name, 257, i * RH + RH / 2 + 1.5);
    g.fillStyle = color; g.fillText(name, 256, i * RH + RH / 2);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { tex: t, RH, H: c.height };
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,226,170,1)'); gr.addColorStop(0.5, 'rgba(255,214,150,.35)'); gr.addColorStop(1, 'rgba(255,210,140,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const PIER = { brick: '#8b4a3a', stone: '#cbbfa5', tile: '#c9a99a', round: '#e4e1da', square: '#dcdad4', granite: '#cfcac1' };

export function buildEntrances(ents, terrain, opts) {
  const H = meshHeight(terrain);
  const group = new THREE.Group();
  const stone = [], solid = [], frames = [], doors = [], doorsF = [], doorsW = [], signs = [], glows = [], hedge = [], ceil = [], ceilW = [], lamps = [], peds = [], marks = [], vsigns = [];
  const surfaces = [], colliders = [];
  const items = [];
  for (const e of ents) if (e.main && e.name && e.look.text && !items.some((it) => it.name === e.name)) items.push({ name: e.name, color: e.look.text });
  const NT = items.length ? nameTexture(items) : null;
  const m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3();
  const place = (geo, e, y) => { X.set(e.tx, 0, e.tz); Z.set(e.nx, 0, e.nz); m.makeBasis(X, Y, Z).setPosition(e.x, y, e.z); geo.applyMatrix4(m); return geo; };
  const tint = (geo, hex) => {
    const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g;
  };
  const shade = (hex, f) => '#' + new THREE.Color(hex).multiplyScalar(f).getHexString(); // 계단 단마다 조금 다른 벽돌색
  // 밑면만 다른 색 (캐노피 천장)
  const tint2 = (geo, hex, under) => {
    const g = tint(geo, hex);
    if (!under) return g;
    const n = g.attributes.normal, c = g.attributes.color, cu = new THREE.Color(under);
    for (let i = 0; i < n.count; i++) if (n.getY(i) < -0.5) c.setXYZ(i, cu.r, cu.g, cu.b);
    return g;
  };
  // 상자는 모두 add()·tint() 에서 펼쳐 합치니 펼친 상자로 바로 만든다 (boxni.js: BoxGeometry → translate(u, 0, v) → place 행렬과 같은 값)
  const boxAt = (e, u, v, y, w, h, d) => { X.set(e.tx, 0, e.tz); Z.set(e.nx, 0, e.nz); m.makeBasis(X, Y, Z).setPosition(e.x, y, e.z); return boxNIXform(w, h, d, [new THREE.Matrix4().makeTranslation(u, 0, v), m]); };
  const W2 = (e, u, v) => [e.x + e.tx * u + e.nx * v, e.z + e.tz * u + e.nz * v];
  // 기둥 (네모 또는 둥근), 바닥 y0 에서 y1 까지
  const pier = (e, kind, u, v, y0, y1) => {
    const h = y1 - y0;
    const pw = e.look.pierW ?? 0.7;
    const col = e.look.pierColor || PIER[kind] || '#d8d6d0';
    if (kind === 'granite') { // 돌기둥: 둥근 몸통 위아래로 넓은 받침과 머리 (박물관 캠퍼스맵 29번 사진 1, 2: 밝은 화강석 기둥)
      for (const [ga, y] of [[new THREE.CylinderGeometry(0.25, 0.28, h - 0.42, 16), y0 + 0.18 + (h - 0.42) / 2], [new THREE.CylinderGeometry(0.36, 0.36, 0.18, 16), y0 + 0.09], [new THREE.CylinderGeometry(0.35, 0.26, 0.24, 16), y0 + h - 0.12]]) {
        ga.translate(u, 0, v); solid.push(tint(place(ga, e, y), col));
      }
    } else {
      const g = kind === 'round' ? new THREE.CylinderGeometry(0.28, 0.3, h, 16) : kind === 'tile' ? new THREE.CylinderGeometry(0.5, 0.5, h, 20) : new THREE.BoxGeometry(pw, h, pw);
      g.translate(u, 0, v);
      solid.push(tint(place(g, e, y0 + h / 2), col));
    }
    const [cx, cz] = W2(e, u, v);
    colliders.push({ x: cx, z: cz, r: kind === 'tile' ? 0.55 : Math.max(0.38, pw * 0.55), h });
  };
  // 이름판: 앞면(v) 가운데 높이 y, 글자 높이 sh
  const sign = (e, v, y, sh, maxW, u = 0) => {
    if (!NT) return;
    const row = items.findIndex((it) => it.name === e.name);
    if (row < 0) return;
    const sw = Math.min(maxW, sh * 8), g = new THREE.PlaneGeometry(sw, sw / 8);
    const v1 = 1 - row * NT.RH / NT.H, v0 = v1 - NT.RH / NT.H, a = g.attributes.uv;
    for (let k = 0; k < a.count; k++) a.setY(k, v0 + a.getY(k) * (v1 - v0));
    g.translate(u, y, v);
    signs.push(place(g, e, 0));
  };

  for (const e of ents) {
    const L = e.look, W = e.W;
    const CW = W + (L.extra ?? 1.6), CD = L.depth ?? 1.8;
    const LW = L.landW ?? Math.max(W + (e.main ? 2.4 : 1.6), L.type === 'frame' ? CW - 1.2 : 0), LD = L.landD ?? (e.main ? Math.max(2.4, Math.min(CD, 3.6)) : 1.6);
    const rise = L.rise ?? (e.main ? 0.3 : 0.15);
    // 단: 바닥에서 가장 높은 곳보다 rise 만큼 위
    // 판 아래 땅 높이: 50cm 간격으로 (모서리만 보면 가운데 솟은 땅이 판 위로 비친다)
    const under = (u0, u1, v0, v1) => {
      const out = [], nu = Math.max(1, Math.ceil((u1 - u0) / 0.5)), nv = Math.max(1, Math.ceil((v1 - v0) / 0.5));
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) out.push(H(...W2(e, u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv)));
      return out;
    };
    const corners = under(-LW / 2, LW / 2, 0.1, LD);
    // 건물 1층 바닥(e.floor)에 맞추되, 땅보다는 위에
    // 0.09: 보도, 차도(지형 위 4~8cm)보다 확실히 위 (같은 높이면 겹쳐 깜빡인다)
    const top = L.grade ? H(...W2(e, 0, 0.2)) + 0.02 : e.floor !== undefined ? Math.max(Math.max(...corners) + 0.09, e.floor) : Math.max(...corners) + Math.max(0.09, rise), bottom = Math.min(...corners) - 0.4;
    if (!L.grade && !e.deck) { // e.deck: 구름다리 2층 문 — 다리 판이 단이라 단·계단을 두지 않는다
      const land = boxAt(e, 0, LD / 2, (top + bottom) / 2, LW, top - bottom, LD);
      if (L.stepColor) solid.push(tint(land, L.stepColor)); else stone.push(land);
      surfaces.push({ e, u0: -LW / 2, u1: LW / 2, v0: 0, v1: LD, y: top });
    }
    // 앞 계단 (단 폭 그대로)
    const SWd = Math.min(LW, L.steps ?? LW), SU = Math.max(-(LW - SWd) / 2, Math.min((LW - SWd) / 2, L.stepsU ?? 0)); // stepsU: 계단 가운데를 단 가운데에서 벽 따라 옮긴 거리 (+ 는 바깥에서 볼 때 오른쪽, 단 끝까지만)
    // 계단 밑 땅: 계단을 한쪽으로 붙였으면(stepsU) 계단 폭 안에서만 잰다 (단 반대쪽 화단 밑 낮은 땅으로 단 수를 세지 않게)
    const hu = L.stepsU ? [SU - SWd / 2, SU, SU + SWd / 2] : [-LW / 2, 0, LW / 2];
    const hf = Math.min(...hu.map((u) => H(...W2(e, u, LD + 0.6))));
    const n = L.grade || e.deck ? 0 : Math.max(0, Math.min(14, Math.round((top - hf) / 0.15) - 1)), riser = (top - hf) / (n + 1), tread = 0.34;
    // sink: 땅이 계단 폭을 따라 기울면 아랫단이 높은 쪽 땅에 묻힌다 (창공관 2011 사진: 서쪽 끝 7 단, 동쪽 끝은 맨 아랫단이 땅에 묻힘).
    //   계단을 폭 따라 80cm 남짓 토막으로 나눠, 제 높이가 그 토막 밑 땅(+9cm)에 못 미치는 토막은 뺀다 (윗단 앞면이 땅까지 내려간다).
    //   없으면 한 판으로, 계단 밑 가장 높은 땅 위에서 멈춘다
    const segN = L.sink ? Math.max(1, Math.round(SWd / 0.8)) : 1, sw = SWd / segN, lastS = new Array(segN).fill(top);
    for (let k = 1; k <= n; k++) {
      const v0 = LD + (k - 1) * tread;
      for (let j = 0; j < segN; j++) {
        const ua = SU - SWd / 2 + j * sw, ub = ua + sw, g = Math.max(...under(ua, ub, v0, v0 + tread)) + 0.09; // 길(지형 위 4~8cm)보다 위
        if (L.sink && top - k * riser < g) continue;
        const yk = Math.max(top - k * riser, g);
        if (yk > lastS[j] - 0.04) continue; // 땅이 솟아 앞 단과 붙으면 뺀다
        lastS[j] = yk;
        const st = boxAt(e, (ua + ub) / 2, v0 + tread / 2, (yk + bottom) / 2, sw, yk - bottom, tread);
        if (L.stepColor) solid.push(tint(st, k % 2 ? L.stepColor : shade(L.stepColor, 0.92))); else stone.push(st);
        surfaces.push({ e, u0: ua, u1: ub, v0, v1: v0 + tread, y: yk });
      }
    }
    const SL = n * tread; // 계단 길이
    // ramp { toward: [dx, dz], len, w, rail, v, flat }: 단 옆 끝에서 벽을 따라 내려가는 경사로 (자연과학관 주출입구 동쪽: 2011·2026 사진의 난간 경사로).
    // toward 쪽 단 끝(u = ±LW/2)에서 len m 가며 단 높이 → 땅, 벽에서 w m 폭, 바깥 가에 난간 (0.9 / 0.45m 두 줄)
    // v: 문 벽에서 경사로 안쪽 가까지 (기본 0.05. 들어간 현관이면 옆 동 벽 면까지), flat: 단 끝과 기울기 사이 길이(m), 그 사이는 문 벽부터 경사로 바깥 가까지 단 높이 판 (기본 0, 중앙도서관)
    if (L.ramp && !L.grade && !e.deck) {
      const R = L.ramp, sg = Math.sign(e.tx * R.toward[0] + e.tz * R.toward[1]) || 1, len = R.len ?? 4.8, w = R.w ?? 1.6, v0 = R.v ?? 0.05, fl = R.flat ?? 0;
      const uF = sg * LW / 2, uA = sg * (LW / 2 + fl), uB = sg * (LW / 2 + fl + len), hb = H(...W2(e, uB, v0 - 0.05 + w / 2)) + 0.06, dh = top - hb, T = top - bottom + 0.3;
      if (dh > 0.05) {
        const th = -sg * Math.atan2(dh, len), rg = new THREE.BoxGeometry(Math.hypot(len, dh), T, w);
        rg.rotateZ(th); rg.translate((uA + uB) / 2 + Math.sin(th) * T / 2, (top + hb) / 2 - Math.cos(th) * T / 2, v0 + w / 2);
        stone.push(place(rg, e, 0));
        surfaces.push({ e, u0: Math.min(uA, uB), u1: Math.max(uA, uB), v0, v1: v0 + w, y: sg > 0 ? top : hb, yu: sg > 0 ? hb : top });
        const yAt = (u) => top - dh * Math.min(1, Math.max(0, (u - uA) / (uB - uA))), vr = v0 - 0.05 + w;
        if (fl > 0) { // 단 높이 판 (단 끝 → 기울기 시작, 문 벽 → 경사로 바깥 가)과 바깥 가 난간
          const fb = Math.min(...under(Math.min(uF, uA), Math.max(uF, uA), 0.05, v0 + w)) - 0.4;
          stone.push(boxAt(e, (uF + uA) / 2, (0.05 + v0 + w) / 2, (top + fb) / 2, fl, top - fb, v0 + w - 0.05));
          surfaces.push({ e, u0: Math.min(uF, uA), u1: Math.max(uF, uA), v0: 0.05, v1: v0 + w, y: top });
          for (const hh of [0.9, 0.45]) solid.push(tint(boxAt(e, (uF + uA) / 2, vr, top + hh, fl, 0.045, 0.045), R.rail ?? '#b9bdc0'));
          solid.push(tint(boxAt(e, uF + sg * 0.1, vr, top + 0.45, 0.05, 0.9, 0.05), R.rail ?? '#b9bdc0'));
        }
        for (const hh of [0.9, 0.45]) {
          const a0 = [uA, top + hh], a1 = [uB - sg * 0.1, yAt(uB - sg * 0.1) + hh], L2 = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
          const bg = new THREE.BoxGeometry(L2, 0.045, 0.045); bg.rotateZ(Math.atan2(a1[1] - a0[1], a1[0] - a0[0])); bg.translate((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2, vr);
          solid.push(tint(place(bg, e, 0), R.rail ?? '#b9bdc0'));
        }
        const np = Math.max(2, Math.round(len / 1.2) + 1);
        for (let k = 0; k < np; k++) { const u = uA + (uB - sg * 0.1 - uA) * k / (np - 1); solid.push(tint(boxAt(e, u, vr, yAt(u) + 0.45, 0.05, 0.9, 0.05), R.rail ?? '#b9bdc0')); }
      }
    }
    // cheeks: 계단 양옆(단 폭 - 계단 폭)에 단 높이 그대로 낮은 콘크리트 볼벽 (경농관 가운데 현관 사진). 값 = 색
    if (L.cheeks && n >= 2 && LW - SWd >= 0.3) for (const sgn of [-1, 1]) {
      const cw = (LW - SWd) / 2, u = sgn * (SWd / 2 + cw / 2);
      solid.push(tint(boxAt(e, u, LD + SL / 2, (top + bottom) / 2, cw, top - bottom, SL), L.cheeks));
      surfaces.push({ e, u0: u - cw / 2, u1: u + cw / 2, v0: LD, v1: LD + SL, y: top });
    }
    // slopeCheek { side, w, color, up }: 계단 한쪽(side -1 = 바깥에서 볼 때 왼쪽) 옆, 단 끝에서 계단을 따라 위 끝이 비스듬히 내려가는 볼벽.
    //   폭 w 는 단 가장자리 안쪽 (steps/stepsU 로 계단을 그만큼 비켜 둔다). 문틀(frame) 안에서는 문틀 앞 끝(depth)까지만 (창의혁신관 2026 사진)
    if (L.slopeCheek && n >= 2) {
      const C = L.slopeCheek, cw = C.w ?? 0.45, up = C.up ?? 0.2, uc = (C.side ?? -1) * (LW / 2 - cw / 2);
      const vEnd = Math.min(LD + SL, L.type === 'frame' ? (L.depth ?? 1.4) : LD + SL), yEnd = top - (vEnd - LD) / tread * riser;
      const g = new THREE.BoxGeometry(cw, 1, vEnd - LD), P = g.attributes.position;
      for (let k = 0; k < P.count; k++) { const vz = P.getZ(k) + (vEnd - LD) / 2; P.setY(k, P.getY(k) > 0 ? (vz <= 0.001 ? top : yEnd) + up : bottom); }
      g.computeVertexNormals(); g.translate(uc, 0, (LD + vEnd) / 2);
      solid.push(tint(place(g, e, 0), C.color ?? '#3b3c3f'));
    }
    // 난간 (계단 양옆, 높이 0.9)
    if (L.rails && n >= 3) {
      for (const sgn of [-1, 1]) {
        const u = sgn * (LW / 2 - 0.15);
        const p0 = [u, LD - 0.2, top + 0.9], p1 = [u, LD + SL, top - n * riser + 0.9];
        const len = Math.hypot(p1[1] - p0[1], p1[2] - p0[2]), rg = new THREE.BoxGeometry(0.05, 0.05, len);
        rg.rotateX(Math.atan2(p0[2] - p1[2], p1[1] - p0[1])); // 앞으로 갈수록 낮게
        rg.translate(u, (p0[2] + p1[2]) / 2, (p0[1] + p1[1]) / 2);
        frames.push(place(rg, e, 0));
        for (const t of [0, 0.5, 1]) {
          const v = p0[1] + (p1[1] - p0[1]) * t, yb = top - Math.min(n, Math.ceil(Math.max(0, v - LD) / tread)) * riser;
          frames.push(boxAt(e, u, v, yb + 0.45, 0.05, 0.9, 0.05));
        }
      }
    }
    // 계단 양옆 화단 (벽돌 또는 돌 상자 위에 회양목)
    if (L.planters && n >= 2) {
      for (const sgn of [-1, 1]) {
        const u = sgn * (LW / 2 + 0.75), ph = 0.7, v0 = LD * 0.3, v1 = LD + SL;
        const yb = Math.min(H(...W2(e, u, v0)), H(...W2(e, u, v1))) - 0.2, yt = top + 0.1;
        solid.push(tint(boxAt(e, u, (v0 + v1) / 2, (yb + yt) / 2, 1.3, yt - yb, v1 - v0), L.piers === 'stone' ? '#bfb6a2' : '#8b4a3a'));
        hedge.push(boxAt(e, u, (v0 + v1) / 2, yt + ph / 2 - 0.15, 1.1, ph, v1 - v0 - 0.3));
        const [cx, cz] = W2(e, u, (v0 + v1) / 2);
        colliders.push({ x: cx, z: cz, r: 0.6, h: 1.0 });
      }
    }
    // 계단 양옆을 채우는 벽돌 화단 (창공관): 단 앞 가장자리에서 계단 끝까지, 단보다 50cm 높게, 회양목과 둥근 관목
    if (L.frontPlanters && SWd < LW - 1 && !e.deck) {
      for (const sgn of [-1, 1]) {
        const u0 = SU + sgn * SWd / 2, u1 = sgn * LW / 2, um = (u0 + u1) / 2, pw = Math.abs(u1 - u0), v0 = LD - 1.4, v1 = LD + Math.max(SL, 1.2);
        if ((u1 - u0) * sgn < 0.6) continue; // 계단을 한쪽으로 붙이면 그쪽 화단은 없다
        const yb = Math.min(H(...W2(e, um, v1)), top) - 0.3, yt = top + 0.12;
        solid.push(tint(boxAt(e, um, (v0 + v1) / 2, (yb + yt) / 2, pw, yt - yb, v1 - v0), '#6c3a2f'));
        hedge.push(boxAt(e, um, (v0 + v1) / 2, yt + 0.2, pw - 0.3, 0.45, v1 - v0 - 0.3));
        for (let k = 0; k < Math.max(1, Math.round(pw / 1.6)); k++) {
          const g = new THREE.SphereGeometry(0.62, 10, 8); g.scale(1, 0.85, 1);
          g.translate(u0 + (u1 - u0) * (k + 0.5) / Math.max(1, Math.round(pw / 1.6)), 0, (v0 + v1) / 2);
          hedge.push(place(g, e, yt + 0.75));
        }
        const [cx, cz] = W2(e, um, (v0 + v1) / 2);
        colliders.push({ x: cx, z: cz, r: Math.min(pw, v1 - v0) / 2, h: 1.0 });
        // 왼쪽 화단 앞에 파란 안내판
        if (L.sign && sgn < 0) solid.push(tint(boxAt(e, u0 - 0.9, v1 - 0.4, yt + 0.85, 0.7, 1.7, 0.14), '#1f5cc0'));
      }
    }
    // 문틀과 유리문
    const DH = L.doorH ?? 2.75;
    const fr = boxAt(e, 0, 0.06, top + (DH + 0.25) / 2, W + 0.4, DH + 0.25, 0.14);
    if (L.wood) solid.push(tint(fr, '#4a3022')); else frames.push(fr);
    if (L.portal) { // portal { color, w, d, h }: 문틀 둘레로 내민 흰 문설주 둘 + 윗보 (h 윗보 위 끝, 단 위에서)
      const P = L.portal, jw = P.w ?? 0.4, pd = P.d ?? 0.3, ph = P.h ?? DH + 0.6;
      for (const sgn of [-1, 1]) solid.push(tint(boxAt(e, sgn * (W / 2 + 0.2 + jw / 2), pd / 2, top + ph / 2, jw, ph, pd), P.color));
      if (ph > DH + 0.3) solid.push(tint(boxAt(e, 0, pd / 2, top + (DH + 0.25 + ph) / 2, W + 0.4 + 2 * jw, ph - DH - 0.25, pd), P.color));
    }
    const leaves = L.leaves ?? Math.round(W / 1.2);
    const dg = new THREE.PlaneGeometry(W, DH);
    const uv = dg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * leaves);
    dg.translate(0, DH / 2, 0.14);
    (L.wood ? doorsW : L.frosted ? doorsF : doors).push(place(dg, e, top));
    if (L.backWall) solid.push(tint(boxAt(e, 0, 0.05, top + 1.525, W + 2.6, 3.05, 0.1), L.backWall));
    if (L.mark) { const mg = new THREE.PlaneGeometry(1.05, 1.05); mg.translate(0, 1.4, 0.16); marks.push(place(mg, e, top)); }
    if (L.vsign) {
      solid.push(tint(boxAt(e, L.vsign.u, 0.13, top + 2.05, 0.4, 1.6, 0.06), '#3d3e40'));
      const vg = new THREE.PlaneGeometry(0.34, 1.5); vg.translate(L.vsign.u, 2.05, 0.165); vsigns.push({ g: place(vg, e, top), text: L.vsign.text, sub: L.vsign.sub });
    }
    for (const P of L.wallPlanters || []) { // 벽에 붙인 벽돌 화단
      const um = (P.u0 + P.u1) / 2, pw = P.u1 - P.u0, pv = (P.v0 ?? 0.05) + P.d / 2, hs = under(P.u0, P.u1, P.v0 ?? 0.05, (P.v0 ?? 0) + P.d);
      const yb = Math.min(...hs) - 0.25, yt = P.v0 ? Math.max(...hs) + P.h : Math.max(Math.max(...hs) + P.h, top + 0.05); // v0: 벽에서 떨어진 단, 계단 위 화단
      solid.push(tint(boxAt(e, um, pv, (yb + yt) / 2, pw, yt - yb, P.d), '#7a3d2f'));
      if (P.kind === 'balls') {
        const nb = Math.max(1, Math.round(pw / 1.25));
        for (let k = 0; k < nb; k++) { const g = new THREE.SphereGeometry(0.5, 10, 8); g.scale(1, 0.9, 1); g.translate(P.u0 + pw * (k + 0.5) / nb, 0, pv); hedge.push(place(g, e, yt + 0.4)); }
      } else hedge.push(boxAt(e, um, pv, yt + 0.3, pw - 0.2, 0.6, P.d - 0.2));
      if (P.plaque) solid.push(tint(boxAt(e, um, pv + P.d / 2 - 0.1, yt + 0.22, 0.75, 0.42, 0.12), '#2c2d2f'));
      for (let k = 0; k <= Math.floor(pw / 0.9); k++) { const [cx, cz] = W2(e, P.u0 + 0.45 + Math.min(k * 0.9, pw - 0.9), pv); colliders.push({ x: cx, z: cz, r: Math.max(0.45, P.d / 2), h: yt - yb + 0.6 }); }
    }

    // 캐노피, 문틀, 현관
    const base = top + (L.canopyH ?? 3.05); // 캐노피 밑면
    if (L.type === 'box' || L.type === 'slab' || L.type === 'portico') {
      const CT = L.type === 'slab' ? (L.thick ?? 0.22) : (L.fascia ?? 0.8);
      const g = new THREE.BoxGeometry(CW, CT, CD);
      g.translate(0, CT / 2, CD / 2);
      if (L.tilt) g.rotateX(-L.tilt);
      g.translate(0, base, 0);
      solid.push(tint2(place(g, e, 0), L.color, L.soffit));
      // 판과 같이 기울여 놓기 (벽 쪽 끝이 v 0, 판 밑면이 y 0)
      const onSlab = (geo) => { if (L.tilt) geo.rotateX(-L.tilt); geo.translate(0, base, 0); return place(geo, e, 0); };
      if (L.peaks) { // peaks: 판 위에 벽과 직각인 작은 박공 줄 (용마루가 앞으로), 앞 끝에서 보면 세모가 나란히
        const n = L.peaks, pw = CW / n, ph = L.peakH ?? 0.4;
        for (let k = 0; k < n; k++) {
          const pg = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-pw / 2, 0), new THREE.Vector2(pw / 2, 0), new THREE.Vector2(0, ph)]), { depth: CD, bevelEnabled: false });
          pg.translate(-CW / 2 + pw * (k + 0.5), CT, 0);
          solid.push(tint(onSlab(pg), L.peakColor ?? '#e9ece9'));
        }
      }
      if (L.truss) { // truss: 판 밑 세모 트러스 (박공 경계마다 벽에서 앞으로, 앞 끝 가로 한 줄), 판 색
        const td = L.truss === true ? 0.45 : L.truss, n = L.peaks || Math.max(2, Math.round(CW / 1.5)), pw = CW / n, sg = Math.max(2, Math.round(CD / 0.8)), r = 0.06;
        const Q = new THREE.Quaternion(), M = new THREE.Matrix4(), Zv = new THREE.Vector3(0, 0, 1);
        const bar = (a, c) => {
          const d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]), len = d.length();
          const bg = new THREE.BoxGeometry(r, r, len);
          bg.applyMatrix4(M.makeRotationFromQuaternion(Q.setFromUnitVectors(Zv, d.normalize())));
          bg.translate((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2);
          solid.push(tint(onSlab(bg), L.trussColor ?? L.color));
        };
        const v0 = 0.25, v1 = CD - 0.12;
        for (let i = 0; i <= n; i++) {
          const u = Math.max(-CW / 2 + 0.06, Math.min(CW / 2 - 0.06, -CW / 2 + pw * i));
          bar([u, -td, v0], [u, -td, v1]);
          for (let k = 0; k < sg; k++) { const va = v0 + (v1 - v0) * k / sg, vb = v0 + (v1 - v0) * (k + 1) / sg; bar([u, k % 2 ? -td : 0, va], [u, k % 2 ? 0 : -td, vb]); }
        }
        bar([-CW / 2 + 0.06, -td, v1], [CW / 2 - 0.06, -td, v1]);
        for (let i = 0; i < n; i++) { const ua = -CW / 2 + pw * i, ub = ua + pw; bar([ua + 0.06, -td, v1], [(ua + ub) / 2, 0, v1]); bar([(ua + ub) / 2, 0, v1], [ub - 0.06, -td, v1]); }
      }
      // 밝은 천장 (조명이 든 격자 천장): 밑면 바로 아래 얇은 판
      if (L.soffit && L.type === 'box') { const cg = new THREE.PlaneGeometry(CW - 0.3, CD - 0.3); cg.rotateX(Math.PI / 2); cg.translate(0, base - 0.012, CD / 2); ceil.push(place(cg, e, 0)); }
      if (L.piers) {
        const np = L.type === 'portico' ? 4 : 2, inset = L.type === 'portico' ? 0.6 : Math.max(0.5, (L.pierW ?? 0.7) * 0.7);
        for (let k = 0; k < np; k++) {
          const u = -CW / 2 + inset + (CW - 2 * inset) * k / (np - 1);
          if (L.type === 'portico' && Math.abs(u) < W / 2 + 0.4) continue; // 문 앞은 비운다
          pier(e, L.piers, u, CD - inset, Math.min(top, H(...W2(e, u, CD - inset))), base);
        }
      }
      if (L.text) sign(e, CD + 0.015 + (L.tilt ? Math.sin(L.tilt) * 0 : 0), base + CT / 2 + (L.tilt ? Math.sin(L.tilt) * CD : 0), Math.min(0.62, CT * 0.62), CW - 0.4);
    } else if (L.type === 'curved') {
      // 벽에서 0.9m 위로 붙어 앞으로 휘어 내려오는 금속판
      const pts = [], N = 10, T = 0.16;
      for (let i = 0; i <= N; i++) { const t = i / N; pts.push(new THREE.Vector2(CD * t, base + 0.9 * (1 - t * t) + T)); }
      for (let i = N; i >= 0; i--) { const t = i / N; pts.push(new THREE.Vector2(CD * t, base + 0.9 * (1 - t * t))); }
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: CW, bevelEnabled: false, curveSegments: 1 });
      g.rotateY(-Math.PI / 2); g.translate(CW / 2, 0, 0);
      solid.push(tint(place(g, e, 0), L.color));
      if (L.piers) for (const sgn of [-1, 1]) pier(e, L.piers, sgn * (CW / 2 - 0.6), CD - 0.7, Math.min(top, H(...W2(e, sgn * (CW / 2 - 0.6), CD - 0.7))), base + 0.3);
    } else if (L.type === 'frame') {
      // 벽에서 튀어나온 문틀: 양옆 벽과 윗보, 문은 안쪽으로 들어가 보인다
      const FT = 0.6, FH = L.height ?? 4.2, FD = L.depth ?? 1.4, BH = 0.9;
      for (const sgn of [-1, 1]) {
        const u = sgn * (CW / 2 - FT / 2), yb = Math.min(top, H(...W2(e, u, FD))) - 0.3;
        solid.push(tint(boxAt(e, u, FD / 2, (yb + top + FH) / 2, FT, top + FH - yb, FD), L.color));
        const [cx, cz] = W2(e, u, FD / 2);
        colliders.push({ x: cx, z: cz, r: 0.45, h: FH });
      }
      solid.push(tint(boxAt(e, 0, FD / 2, top + FH - BH / 2, CW, BH, FD), L.color));
      // ceil { front, line, n }: 윗보 밑면 나무 판(soffit)은 앞 front m 띠만, 그 뒤 문 쪽 천장은 밝은 판에 앞뒤로 짙은 줄 n-1 개 (창의혁신관 2026 사진)
      const SF = L.ceil ? Math.min(FD, L.ceil.front ?? 1.2) : FD;
      if (L.soffit) solid.push(tint(boxAt(e, 0, FD - SF / 2, top + FH - BH - 0.03, CW - 2 * FT, 0.06, SF), L.soffit)); // 윗보 밑면 (나무 판 등)
      if (L.ceil && FD - SF > 0.2) {
        const C = L.ceil, IW = CW - 2 * FT, cd = FD - SF, yc = top + FH - BH - 0.03, nn = C.n ?? 6;
        { const cg = new THREE.PlaneGeometry(IW, cd); cg.rotateX(Math.PI / 2); cg.translate(0, yc - 0.03, cd / 2); ceil.push(place(cg, e, 0)); } // 밝은 천장 판 (box 캐노피 천장과 같은 재질: 그늘이라도 밝게)
        for (let k = 1; k < nn; k++) solid.push(tint(boxAt(e, -IW / 2 + IW * k / nn, cd / 2, yc - 0.035, 0.05, 0.02, cd), C.line ?? '#3f4043'));
      }
      if (L.panel) {
        solid.push(tint(boxAt(e, 0, 0.12, top + 3.1, Math.min(W + 0.8, CW - 2 * FT), 0.55, 0.1), L.panel));
        if (L.text) sign(e, 0.18, top + 3.1, 0.4, Math.min(W + 0.6, CW - 2 * FT - 0.2));
      } else if (L.text) sign(e, FD + 0.015, top + FH - BH / 2, Math.min(0.55, BH * 0.62), CW - 0.4);
      if (L.glassWall) { // 문틀 안을 채운 통유리: 문 양옆 고정 유리(문짝 그림의 손잡이 없는 쪽만), 문 위부터 윗보 밑까지 고정창 줄
        const IW = CW - 2 * FT - 0.1, sw = (IW - W) / 2 - 0.2;
        if (sw > 0.3) for (const sgn of [-1, 1]) {
          const g = new THREE.PlaneGeometry(sw, DH + 0.25), a = g.attributes.uv;
          for (let k = 0; k < a.count; k++) a.setX(k, a.getX(k) * 0.72);
          g.translate(sgn * (W / 2 + 0.2 + sw / 2), (DH + 0.25) / 2, 0.14); doors.push(place(g, e, top));
          frames.push(boxAt(e, sgn * (W / 2 + 0.2 + sw), 0.08, top + (DH + 0.25) / 2, 0.08, DH + 0.25, 0.1));
        }
        const gh = FH - BH - 0.12 - (DH + 0.25);
        if (gh > 0.3) {
          const cols = Math.max(2, Math.round(IW / 1.2)), g = new THREE.PlaneGeometry(IW, gh), a = g.attributes.uv;
          for (let k = 0; k < a.count; k++) a.setXY(k, a.getX(k) * cols, 0.8 + a.getY(k) * 0.18);
          g.translate(0, DH + 0.25 + gh / 2, 0.14); doors.push(place(g, e, top));
          frames.push(boxAt(e, 0, 0.08, top + DH + 0.25, IW, 0.1, 0.1));
        }
      }
    } else if (L.type === 'overhang') {
      // 위층이 내민 아래 (음악관): 두꺼운 바닥판과 밑면, 문 위로 두 층 높이 유리벽, 벽에 이름 글자
      const OH = L.height ?? 7, OD = L.depth ?? 4.5, GW = L.glassW ?? W + 4;
      solid.push(tint2(boxAt(e, 0, OD / 2, top + OH + 0.45, CW, 0.9, OD), L.color, L.soffit));
      const gh = OH - DH - 0.25, cols = Math.max(2, Math.round(GW / 1.2));
      const gg = new THREE.PlaneGeometry(GW, gh), guv = gg.attributes.uv;
      for (let k = 0; k < guv.count; k++) guv.setXY(k, guv.getX(k) * cols, guv.getY(k) * 2);
      gg.translate(0, DH + 0.25 + gh / 2, 0.15);
      doors.push(place(gg, e, top));
      frames.push(boxAt(e, 0, 0.08, top + OH - 0.1, GW + 0.3, 0.2, 0.2));
      for (const sgn of [-1, 1]) frames.push(boxAt(e, sgn * (GW / 2 + 0.1), 0.08, top + OH / 2, 0.2, OH, 0.2));
      if (L.text && L.wallSign) sign(e, 0.06, top + L.wallSign[1], 0.55, 4.4, L.wallSign[0]);
    } else if (L.type === 'gable') {
      // 박공 현관: 앞쪽 두 기둥 위에 세모 지붕 (용마루가 벽에 직각)
      const ER = base, RH = Math.min(1.6, CW * 0.28);
      const sh = new THREE.Shape([new THREE.Vector2(-CW / 2 - 0.25, 0), new THREE.Vector2(CW / 2 + 0.25, 0), new THREE.Vector2(0, RH)]);
      const g = new THREE.ExtrudeGeometry(sh, { depth: CD + 0.3, bevelEnabled: false });
      const S0 = L.shift ?? 0;
      g.translate(S0, ER + 0.3, 0);
      const gg = tint(place(g, e, 0), L.color);
      if (L.roofColor) { const rc = new THREE.Color(L.roofColor), N = gg.attributes.normal, C = gg.attributes.color; for (let k = 0; k < N.count; k++) if (N.getY(k) > 0.3) C.setXYZ(k, rc.r, rc.g, rc.b); } // 지붕 비탈만 (박공 면, 처마 밑은 L.color)
      solid.push(gg);
      if (L.boards) { // 박공 면 흰 세로 판벽 (가장자리 0.15m 띠는 테두리로 남긴다)
        const hw0 = CW / 2 + 0.25, yb = 0.1, xb = hw0 * (1 - yb / RH) - 0.15, ya = RH * (1 - 0.15 / hw0) - 0.05, zf = CD + 0.3 + 0.01;
        const P = [[-xb, yb], [xb, yb], [0, ya]], pos = [], uv = [];
        for (const [x, y] of P) { pos.push(S0 + x, ER + 0.3 + y, zf); uv.push(x / 0.96, y / 0.96); }
        const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.computeVertexNormals();
        peds.push(place(pg, e, 0));
      }
      solid.push(tint(boxAt(e, S0, (CD + 0.3) / 2, ER + 0.15, CW + 0.2, 0.3, CD + 0.3), L.color));
      // 밝은 천장 (사진: 현관 지붕 밑이 땅에서 되비친 빛으로 밝은 회색, 등 둘)
      { const cg = new THREE.PlaneGeometry(CW - 0.1, CD + 0.1); cg.rotateX(Math.PI / 2); cg.translate(S0, ER - 0.012, (CD + 0.3) / 2);
        if (L.woodCeil) { // 나무 판 천장 (판은 앞뒤로, 0.11m 폭) + 둥근 등 (박물관 캠퍼스맵 29번 사진 1)
          const uv = cg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (CW - 0.1) / 0.88, uv.getY(k) * (CD + 0.1) / 0.88);
          ceilW.push(place(cg, e, 0));
          for (const lu of [-CW * 0.3, 0, CW * 0.3]) { const lg = new THREE.CylinderGeometry(0.13, 0.13, 0.04, 14); lg.translate(S0 + lu, ER - 0.03, CD * 0.45); lamps.push(place(lg, e, 0)); }
        } else ceil.push(place(cg, e, 0)); }
      for (const sgn of [-1, 1]) { const pu = S0 + sgn * (CW / 2 - 0.35); pier(e, L.piers || 'round', pu, CD - 0.35, Math.min(top, H(...W2(e, pu, CD - 0.35))), ER); }
    }
    // 밤 불빛 웅덩이
    const gl = new THREE.PlaneGeometry(e.main ? 7 : 4.5, e.main ? 7 : 4.5); gl.rotateX(-Math.PI / 2); gl.translate(0, 0.02, LD / 2 + 0.6);
    glows.push(place(gl, e, top));
  }

  const add = (list, mat, cast = true) => {
    if (!list.length) return null;
    const mesh = new THREE.Mesh(mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))), mat);
    mesh.castShadow = opts.shadows && cast; mesh.receiveShadow = opts.shadows;
    group.add(mesh);
    return mesh;
  };
  add(stone, new THREE.MeshStandardMaterial({ color: '#c6c2b8', roughness: 0.85 }));
  add(solid, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 }));
  add(hedge, new THREE.MeshStandardMaterial({ color: '#3f6435', roughness: 0.95 }));
  add(ceil, new THREE.MeshStandardMaterial({ color: '#e9e6df', emissive: '#d9d4c8', emissiveIntensity: 0.32, roughness: 0.8 }), false);
  const ceilWT = ceilW.length ? woodCeilTexture() : null;
  if (ceilWT) add(ceilW, new THREE.MeshStandardMaterial({ map: ceilWT, emissiveMap: ceilWT, emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.7 }), false); // 그늘 천장: 땅에서 되비친 빛
  const lampMat = new THREE.MeshStandardMaterial({ color: '#f4f1e8', emissive: '#fff4d8', emissiveIntensity: 0.4, roughness: 0.4 });
  if (peds.length) { const bt = boardTexture(); add(peds, new THREE.MeshStandardMaterial({ map: bt, emissiveMap: bt, emissive: '#ffffff', emissiveIntensity: 0.15, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), false); }
  add(lamps, lampMat, false);
  add(frames, new THREE.MeshStandardMaterial({ color: '#4e5358', roughness: 0.5, metalness: 0.3 }));
  const DT = doorTexture();
  const doorMat = new THREE.MeshStandardMaterial({ map: DT.map, emissiveMap: DT.em, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.15, metalness: 0.4 });
  add(doors, doorMat, false);
  const FT = frostTexture();
  const frostMat = new THREE.MeshStandardMaterial({ map: FT.map, emissiveMap: FT.em, emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.45, metalness: 0.1 });
  add(doorsF, frostMat, false);
  const WT = doorsW.length ? woodDoorTexture() : null;
  const woodMat = WT && new THREE.MeshStandardMaterial({ map: WT.map, emissiveMap: WT.em, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.6 });
  if (WT) add(doorsW, woodMat, false);
  if (marks.length) { const mm = add(marks, new THREE.MeshStandardMaterial({ map: markTexture(), transparent: true, alphaTest: 0.3, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), false); if (mm) mm.renderOrder = 1; }
  for (const { g, text, sub } of vsigns) add([g], new THREE.MeshStandardMaterial({ map: vTextTexture(text, sub), transparent: true, alphaTest: 0.3, roughness: 0.5 }), false);
  let signMat = null;
  if (NT) {
    // 차양 이름 글자: 금속 글자라 그늘진 차양 앞면에서도 밝게 보인다 (캠퍼스맵 21번 사진 1 중앙도서관 금색, 13번 사진 3 시대인재관 흰 글자) → 낮에 조금 스스로 밝게
    signMat = new THREE.MeshStandardMaterial({ map: NT.tex, transparent: true, alphaTest: 0.4, roughness: 0.4, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      emissive: 0xffffff, emissiveMap: NT.tex, emissiveIntensity: SIGN_GLOW });
    const sm = add(signs, signMat, false);
    if (sm) sm.renderOrder = 1;
  }
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const gm = add(glows, glowMat, false);
  if (gm) { gm.receiveShadow = false; gm.visible = false; gm.renderOrder = 2; }

  const setNight = (win) => {
    if (signMat) signMat.emissiveIntensity = SIGN_GLOW * (1 - win);
    doorMat.emissiveIntensity = win * 0.9; frostMat.emissiveIntensity = 0.3 + win * 0.5; if (woodMat) woodMat.emissiveIntensity = win * 0.8; lampMat.emissiveIntensity = 0.4 + win * 1.4;
    if (gm) { gm.visible = win > 0.05; glowMat.opacity = win * 0.6; }
  };
  // 걸을 수 있는 면 (단, 계단): 로컬 좌표 u(벽 따라), v(바깥쪽) 범위
  for (const s of surfaces) {
    const P = [[s.u0, s.v0], [s.u1, s.v0], [s.u1, s.v1], [s.u0, s.v1]].map(([u, v]) => W2(s.e, u, v));
    s.minx = Math.min(...P.map((p) => p[0])); s.maxx = Math.max(...P.map((p) => p[0]));
    s.minz = Math.min(...P.map((p) => p[1])); s.maxz = Math.max(...P.map((p) => p[1]));
  }
  return { group, surfaces, colliders, setNight, count: ents.length };
}

// 걸을 수 있는 면 위의 높이 (없으면 -Infinity)
export function surfaceHeight(s, x, z) {
  if (s.poly) return x >= s.minx && x <= s.maxx && z >= s.minz && z <= s.maxz && inPoly(x, z, s.poly) ? (s.f ? s.f(x, z) : s.y) : -Infinity; // 다각형 판 (levels.js 마당, f: 경사로)
  const dx = x - s.e.x, dz = z - s.e.z;
  const u = dx * s.e.tx + dz * s.e.tz, v = dx * s.e.nx + dz * s.e.nz;
  if (u < s.u0 || u > s.u1 || v < s.v0 || v > s.v1) return -Infinity;
  if (s.yu !== undefined) return s.y + (s.yu - s.y) * Math.min(1, Math.max(0, (u - s.u0) / (s.u1 - s.u0))); // yu: 벽 따라 기운 면 (경사로)
  return s.y1 === undefined ? s.y : s.y + (s.y1 - s.y) * Math.min(1, Math.max(0, (v - s.v0) / (s.v1 - s.v0))); // y1: 앞뒤로 기운 면 (다리)
}

function inPoly(x, z, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }
