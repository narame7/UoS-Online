// 높이가 다른 마당(단)과 그 사이 계단 (사용자 2026-12: "정보기술관 입구는 계단을 통해 올라가게 되어 있는데",
// "21세기관 안뜰은 통로보다 3m 넘게 낮다"). 5m 등고선 지형으로는 옹벽 단이 그냥 비탈로 뭉개져 있던 곳.
// 마당(pts, level): 안쪽 지형 격자점을 level 로 두고, 둘레보다 높은 마당은 돌 판(윗면 level)으로 덮어 격자 비탈을 가린다.
//   가장자리 바깥 땅이 0.4m 넘게 낮으면 옹벽 면, 위에 관목 띠와 떨어지지 않게 얇은 충돌 벽 (계단 자리와 건물 쪽은 비운다).
// 계단(a 아래 끝 가운데 → b 위 끝 가운데, 폭 w): 아래는 a 의 땅, 위는 b 너머 마당 높이. 단 높이 약 15cm, 양옆 낮은 콘크리트 벽.
// wall: 옹벽 면 색 (기본 회색 돌, '#9c7766' 은 벽돌 무늬). building: 그 건물 1층 바닥을 마당 높이 + floorUp 으로 (h 가 있으면 그 높이 조각만), noGrade 면 건물 터를 다지지 않는다. ground: 터 다지기 높이 = 마당 높이 + ground.
//   building.inside: 이름 대신 마당 안에 가운데가 든 건물 모두. groundTop: 윗면 판을 돌 색 대신 땅 그림(풀, 길)으로.
// 경사로(ramp: a 아래 끝 가운데 → b 위 끝 가운데, y0 생략 시 a 의 땅, y1): 높이가 a→b 로 고르게 오르는 판. 지형 격자는 그대로 두고
//   (옆 건물 벽이 묻히지 않게) 판을 그 위에 얹는다. rail: 관목 대신 쇠 난간. abut: 바깥이 테니스장 단인 변은 벽, 난간을 두지 않는다.
//   경사로(와 walk 가 있는 마당) 위를 지나는 땅의 보도는 잘라내고, 가운데 선(a→b, walk)을 hidden 보도로 걷는 길 그물에 잇는다.
import * as THREE from 'three';
import { boxXRec, expandBoxRecs } from './boxni.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

export const LEVELS = [
  {
    // 정보기술관 동관 서쪽 앞 마당과 남관 북쪽 단. 근거: 국토지리정보원 1:5000 수치지형도 37705063
    //   옹벽 F004 …000827 (높이 4.0m, 상단선) (111.9,-24.8)(122.7,-24.3)(122.4,-14.3)(111.8,-14.5)(111.0,5.7)
    //   계단 C039 …000140 x 112.2..115.8, z -24.6..-15.2 (대로에서 마당으로 27단), …000132 / …000134 (폭 8m, 남관 북쪽 단으로)
    //   30m 등고선이 대로(서쪽, 북쪽)와 건물 터를 가르고, 남관 남쪽 표고점 33.5m: 건물 터는 대로보다 4m 높다.
    //   위키미디어 사진(서울시립대학교 정보기술관.jpg, 서쪽 언덕에서): 소나무 언덕 너머 2m 넘는 콘크리트 벽, 벽 위 관목, 그 위 입구 차양
    name: '정보기술관 앞 마당', level: 33.9 - 14.5,
    building: { name: '정보기술관', floorUp: 0.15, noGrade: true },
    pts: [[111.0, -14.5], [122.5, -14.5], [122.5, -21.0], [125.8, -21.0], [125.8, 5.0], [127.5, 5.0], [127.5, 20.0],
      [81.6, 19.0], [81.6, 13.4], [111.0, 13.4]],
    stairs: [
      { a: [114.05, -24.6], b: [113.95, -14.5], w: 3.5, name: '정보기술관 북쪽 계단' },
      { a: [85.7, 4.95], b: [85.6, 13.4], w: 6.9, name: '정보기술관 남관 서쪽 계단' },
      { a: [103.5, 5.6], b: [103.4, 13.4], w: 9.6, name: '정보기술관 남관 동쪽 계단' },
    ],
  },
  {
    // 21세기관 서쪽 광장과 날개 1층 통로 (건물 조각은 building_overrides.json split). 위성사진의 판석 광장: 서쪽 큰 계단(C039 …158, 폭 21.5m)
    // 위 길보다 1m 남짓 낮고, 북쪽 끝은 작은 계단(…159, 폭 3.3m)으로 0.6m 내려간다. 북동쪽 건물 옆은 옹벽(F004 …1783, 상단선, 1.0m) 밑 낮은 터,
    // 남쪽(z -8.5 남쪽)은 나무 언덕. 통로는 광장과 같은 높이 (위키미디어 사진: 광장에서 곧게 통로로)
    name: '21세기관 서쪽 광장', level: 17.0,
    building: { name: '21세기관', h: 26.6, floorUp: 0.1 },
    pts: [[-122.5, -7.35], [-127.5, -7.8], [-125.16, -43.4], [-112.9, -43.4], [-114.0, -28.5], [-108.8, -28.1], [-109.68, -15.98],
      [-98.54, -15.98], [-99.1, -7.7], [-110.29, -7.7]], // 동쪽 가는 날개 서쪽 벽(수치지형도), 통로는 날개 1층 조각과 같은 자리 (2026-12-07 폭 8.3m로 넓힘) // 서쪽 끝은 큰 계단 위 선을 북쪽 끝까지 곧게, 남서 모서리는 직각 (지형 구멍이 마당 안에 꼭 맞게)
    stairs: [
      { a: [-126.8, -18.45], b: [-128.05, -18.55], w: 21.3, name: '21세기관 서쪽 큰 계단' }, // 광장에서 서쪽 길로 오른다
      { a: [-117.7, -44.8], b: [-117.7, -43.4], w: 3.3, name: '21세기관 광장 북쪽 계단' },
    ],
  },
  {
    // 학생회관 서쪽 벽돌길과 위 정원 사이 단 (사용자 2026-12: "학생회관 앞 공터와 대강당 앞 광장 사이에도 단차가 있어서 계단이 있어").
    // 위성사진: 대로에서 학생회관 서쪽을 따라 북쪽으로 벽돌길(x 10~17)이 대로 높이로 이어지다 북쪽 끝 회색 계단으로 위 정원(산울타리, 잔디)에 오른다.
    // 서쪽은 나무 비탈, 동쪽은 석축 화단(F004 …784/785, 0.5m), 남쪽 끝은 대로 쪽으로 넓어진다. 계단 C039 …183 (폭 6.8m, z -63.6..-59.8).
    // 위키미디어 사진(서울시립대학교 학생회관.jpg): 학생회관 남서쪽 벽돌 광장, 돌 놓인 화단, 왼쪽 뒤로 넓은 계단이 올라간다
    name: '학생회관 서쪽 벽돌길', level: 14.35, color: '#9c7766', open: true,
    // 서쪽 가는 수치지형도 도로경계 …7285 (정원 블록 동쪽 선). walk: OSM 보행로가 마당 위를 비스듬히 지나며 붉은 띠를 한 겹 더 깔았다 → 마당 안은 걷는 길 그물에만
    pts: [[10.2, -59.8], [17.1, -59.8], [17.3, -46.0], // 북쪽 가는 계단 아래 끝(C039 …183, z -59.8)에 맞춰 곧게: 동쪽 끝이 계단보다 0.2m 남쪽이라 그 틈으로 하늘이 보였다
      [18.0, -40.0], [6.8, -40.0], [7.4, -46.1], [9.9, -46.2]],
    walk: [[13.65, -59.75], [13.2, -46.0], [12.4, -40.0]],
    stairs: [{ a: [13.65, -59.75], b: [13.6, -63.6], w: 6.8, name: '학생회관 서쪽 계단' }],
    reroute: [[[11, -61], [13.6, -66.2]]], // OSM 보행로 두 길이 만나는 점(벽돌길보다 3m 서쪽, 비탈 중간)을 계단 위 끝으로
  },
  {
    // 학생회관 북서 계단: 대로 쪽 회색 마당 → 위 칸 → 붉은 벽돌 층계참 → 아래 칸 → 학생회관 서쪽 벽돌 광장 (사용자 2026-12-10 "사진보다 짧고 완만하다", 사진 IMG_6853·6854:
    // 화강석 위 칸 여덟 단쯤, 화강석 테두리 벽돌 층계참, 아래 칸 한두 단, 위 칸 가운데보다 서쪽에 검은 쇠 난간과 살대, 서쪽 옆은 낮은 화강석 턱 너머 연두색 철망 울).
    // 계단 자리는 수치지형도 C039 (위 칸 z -103.7 ~ -100.7 폭 5.5m, 아래 칸 z -99.3 ~ -97.4 폭 6.6m). 전에는 땅 비탈에 칠한 계단 줄뿐이었다.
    // 높이: 등고선대로면 대로 쪽 마당(16.3)과 광장(15.5) 차이가 0.8m 라 단이 다섯이 안 된다 → 계단 위 끝 마당을 0.45m 올리고(대로 쪽 마당에서 8m 오르막) 층계참은 광장 + 0.2.
    //   위 칸 여덟 단(13cm, 사용자 2026-12-11 "그렇게 해줘": 사진처럼 여덟 단), 아래 칸 두 단. 층계참 깊이는 1.7m (지형 구멍 띠가 1.5m 라 그보다 얕으면 격자 비탈이 판 위로 비친다)
    // grid: 철망 울 잔디 북쪽 격자점은 올린 마당 쪽으로 (계단 서쪽 잔디가 계단을 따라 내려가는 사진처럼, 마당 서쪽 가 턱도 낮게),
    //   층계참 양옆 격자점은 층계참 높이로 (15.85 그대로면 계단 양옆 비탈이 첫 단보다 높아 첫 단이 0.3m 로 솟았다)
    name: '학생회관 북서 계단 층계참', level: 15.7, color: '#9c7766', open: true,
    grid: [[10, -105, 16.6], [10, -100, 15.7], [20, -100, 15.7]],
    pts: [[11.9, -100.7], [17.4, -100.7], [18.6, -99.0], [11.9, -99.0]],
    stairs: [
      { a: [14.7, -100.7], b: [14.75, -103.7], w: 5.5, steps: 8, cheekH: 0.3, midRail: -1.0, name: '학생회관 북서 계단' },
      { a: [15.15, -97.4], b: [15.15, -99.0], w: 6.6, cheeks: false, name: '학생회관 북서 계단' },
    ],
  },
  {
    // 그 위 끝 마당 (대로 쪽 회색 마당 남쪽 끝, world.js PLAZA_ADD): 윗면은 땅 그림 그대로 (회색 마당 칠).
    // 격자점 (15,-105) 를 품지 않게 얕게 (그 점이 마당 높이로 오르면 계단 양옆 비탈이 첫 단 위로 솟는다). 경사로 판이면 맨 윗단 앞에 쇠 난간이 선다
    name: '학생회관 북서 계단 위', level: 16.75, open: true, groundTop: true,
    pts: [[12.05, -104.95], [18.1, -104.95], [18.1, -103.7], [12.0, -103.7]],
  },
  {
    // 대로 쪽 마당(16.3)에서 그 마당으로 오르는 회색 마당 (8m, 5.5%, b 너머는 평평)
    name: '학생회관 북서 계단 위 오르막', ramp: { a: [15.0, -114.0], b: [15.0, -106.0], y1: 16.75 }, open: true, groundTop: true,
    pts: [[12.3, -114.0], [17.9, -114.0], [18.1, -104.95], [12.05, -104.95]],
  },
  {
    // 인문학관 서쪽 정문 길 (위키미디어 '서울시립대학교 인문학관.jpg' 2011, 서쪽 큰 보도에서 동쪽으로 정문을 봄): 보도 → 벽돌 계단 세 단 → 양옆이 길보다 높은
    // 벽돌 화단(관목)인 벽돌 길 → 계단 네다섯 단 → 정문 앞 벽돌 마당 → 현관. 캠퍼스맵 5번 사진: 정문 앞 마당 서쪽 끝에서 계단이 내려가고, 현관은 마당보다 두세 단 위.
    // 수치지형도 37705063 계단 C039 …133 (x 97.2 ~ 98.6, z -86 ~ -89.8, 폭 4), …138 (x 119.3 ~ 120.7, z -85.2 ~ -89.1), …130 (x 100 ~ 102.1, z -84.8 ~ -84.1: 남쪽 정원 띠로).
    // 등고선 30m(…472)는 서쪽 큰 보도를 z -60 에서 건너 옹벽 842·830 위를 따라간다 (북쪽이 높다) → 보도(16.0)보다 정문이 1m 남짓 높은 사진과 맞다.
    // 높이는 계단 단 수로 (단 0.15m): 길 = 보도 + 0.45, 앞마당 = 길 + 0.6. 예전엔 길이 평평하고 정문 앞마당이 오히려 0.6m 꺼져 있었다
    name: '인문학관 서쪽 정문 길', level: 16.45, color: '#9c7766', wall: '#9c7766', open: true, cutPaths: true,
    pts: [[98.6, -90.1], [119.35, -90.1], [119.35, -85.6], [98.6, -85.6]], // 북쪽 가 -90.1: 5m 격자점 z -90 이 화단(16.95)이 아니라 길 높이가 되게 (계단 윗단 위로 땅 비탈이 솟지 않게)
    stairs: [
      { a: [97.4, -87.75], b: [98.6, -87.75], w: 3.8, color: '#9c7766', wall: '#9c7766', name: '인문학관 서쪽 정문 길 계단' },
      { a: [101.05, -84.3], b: [101.05, -85.6], w: 2.0, color: '#9c7766', wall: '#9c7766', name: '인문학관 서쪽 정원 띠 계단' },
    ],
  },
  {
    name: '인문학관 서쪽 정문 앞마당', level: 17.05, color: '#9c7766', wall: '#9c7766', open: true,
    cutPaths: [ // 윤곽이 오목해 볼록 조각 넷으로 (paths.js 는 볼록 구멍만 뺀다): 가운데, 북쪽 동, 북서 둥근 모서리, 남쪽 띠
      [[120.7, -91.2], [129.9, -91.2], [129.3, -81.8], [120.9, -82.8], [120.7, -85.1]],
      [[125.0, -91.2], [130.9, -91.2], [131.3, -99.4], [125.2, -99.6]],
      [[120.4, -91.3], [125.0, -91.2], [125.0, -94.9], [120.8, -94.8], [120.3, -94.7], [119.6, -93.8], [119.4, -92.6]],
      [[120.9, -82.8], [134.4, -81.7], [134.3, -78.5], [120.2, -79.1], [119.6, -79.5], [119.0, -80.3], [118.9, -81.4], [119.4, -82.3], [119.9, -82.7]]],
    building: { name: '인문학관', floorUp: 0.2, ground: -0.45 }, // 둘레 터도 같이 올린다 (동쪽은 35m 등고선 쪽으로 오르는 비탈)
    // 앞마당 윤곽 = 수치지형도 도로경계 …7713 (북쪽: 둥근 모서리 x 119.4 ~ 120.8 를 돌아 z -94.9, x 125 에서 -99.8 까지) 과 …7699 (남쪽: 둥근 모서리를 돌아 z -79 선, 동쪽 건물 면 x 134.3 까지).
    // V-World 항공사진도 이 안이 한 판 포장 (북쪽 둥근 모서리에 흰 테두리 둥근 화단, x 125 ~ 131 북쪽 끝은 붉은 벽돌). 예전엔 계단 앞 9 x 8.6m 만 올리고 둘레는 땅 높이 포장이었다
    pts: [[120.7, -85.1], [120.9, -82.8], [119.9, -82.7], [119.4, -82.3], [118.9, -81.4], [119.0, -80.3], [119.6, -79.5], [120.2, -79.1], [134.3, -78.5], [134.4, -81.7],
      [129.3, -81.8], [129.9, -91.2], [130.9, -91.2], [131.3, -99.4], [125.2, -99.6], [125.0, -94.9], [120.8, -94.8], [120.3, -94.7], [119.6, -93.8], [119.4, -92.6],
      [120.4, -91.3], [120.7, -91.2]],
    stairs: [{ a: [119.35, -87.75], b: [120.7, -87.75], w: 3.9, color: '#9c7766', wall: '#9c7766', name: '인문학관 정문 앞 계단' }],
  },
  {
    // 길 양옆 높은 화단 (사진: 길보다 높은 벽돌 턱 위 관목). 남쪽 화단은 정원 남북 띠(계단 …130) 동쪽부터
    name: '인문학관 정문 길 북쪽 화단', level: 16.95, color: '#4a4036', wall: '#9c7766',
    pts: [[98.6, -92.0], [119.35, -92.0], [119.35, -90.1], [98.6, -90.1]],
  },
  {
    name: '인문학관 정문 길 남쪽 화단', level: 16.95, color: '#4a4036', wall: '#9c7766',
    pts: [[103.0, -85.6], [119.35, -85.6], [119.35, -83.6], [103.0, -83.6]],
  },
  {
    // 21세기관 안뜰 (북쪽 7층 동과 남쪽 3층 동 사이, 동쪽 대강당 쪽으로 열림): 통로보다 3m 넘게 낮다 (사용자).
    // 서쪽 끝 계단: 수치지형도 C039 …000166 (폭 4.3m, x -99.0..-89.1) 를 OSM 계단 선(-89.7,-11.9)→(-96.7,-12.7) 에 맞춰
    name: '21세기관 안뜰', level: 13.7, sunken: true,
    // 둘레는 수치지형도 건물 윤곽 (북쪽 동 남쪽 벽, 날개 동쪽 벽, 남쪽 동 북쪽 벽), 동쪽은 두 동 모서리를 잇는 선
    pts: [[-96.82, -23.7], [-38.66, -19.35], [-36.27, -1.69], [-50.85, -2.75], [-50.78, -4.62], [-69.71, -5.95], [-69.78, -4.0], [-71.99, -4.24],
      [-71.92, -6.1], [-79.56, -6.67], [-79.59, -4.87], [-99.23, -5.9], [-98.93, -10.3], [-98.58, -15.4], [-98.02, -23.7]],
    stairs: [{ a: [-89.3, -12.55], b: [-98.85, -12.8], w: 4.3, name: '21세기관 안뜰 계단' }],
  },
  {
    // 박물관 서쪽 현관 앞 벽돌 마당. 위키미디어 박물관 사진(북서쪽에서): 흰 박공 현관 앞 마당이 둘레 길보다 벽돌 계단 세 단 높고,
    // 계단은 현관 앞(서쪽)에서 북서 모서리를 비스듬히 돌아 북쪽 가로 이어진다. 현관 바닥은 마당보다 두 단 위, 현관 양옆 앞에 돌 해태 둘 (haetae.js).
    // 수치지형도 37705063 계단 면 C039 …000174 (폭 1.0m, ㄱ자): 북쪽 (-250.2,-13.1)~(-258.3,-13.4), 북서 모서리 비스듬히 (-261.2,-9.8),
    // 서쪽 x -261.2 (z -9.8..-4.0). 그 남쪽과 남쪽 가는 계단이 없어 낮은 벽돌 턱으로 둔다
    // cutPaths: OSM 벽돌 광장 면(지형 +0.03)이 판 윗면과 같은 높이로 겹쳐 깨지니 마당 안은 길을 깔지 않는다 (볼록 다각형이어야 한다)
    name: '박물관 앞마당', level: 23.1, color: '#9c7766', open: true, cutPaths: true,
    building: { name: '서울시립대학교박물관', floorUp: 0.3 },
    pts: [[-250.3, -12.45], [-257.95, -12.6], [-260.35, -9.6], [-260.35, -0.4], [-256.35, 0.0], [-250.3, 0.1]],
    stairs: [
      { a: [-254.1, -13.35], b: [-254.1, -12.5], w: 7.6, color: '#9c7766', cheeks: false, name: '박물관 앞마당 북쪽 계단' },
      { a: [-259.75, -11.6], b: [-259.15, -11.1], w: 3.9, color: '#9c7766', cheeks: false, name: '박물관 앞마당 북서 계단' },
      { a: [-261.2, -6.8], b: [-260.35, -6.8], w: 5.6, color: '#9c7766', cheeks: false, name: '박물관 앞마당 서쪽 계단' },
    ],
  },
  {
    // 시대인재관과 테니스장 사이 오르막길 (사용자 2026-12: "테니스장 올라가는 경로가 지금과 같은 위치에 있는 계단이 아니라 시대인재관과
    // 테니스장 사이길에 오르막길이 있어서 오르막길에서 들어가게 되어 있어"). 위성사진: 시대인재관 동쪽 벽(x 127)과 테니스장 서쪽 울타리(x 132.5)
    // 사이 띠가 남쪽 도로에서 북쪽 끝까지 이어진다. 수치지형도 등고선 35m(남쪽 끝, z -193)와 40m(북쪽 끝, z -230): 30m 남짓 동안 5m 오르는 길.
    // 동쪽 변은 테니스장 단 옹벽 바깥 면(울타리 선 + 0.3m)에 붙이고, 위 끝은 테니스장 단 높이(courts.js, 윗면 25.4)의 서쪽 문 앞
    name: '시대인재관-테니스장 오르막길', ramp: { a: [131.8, -190.9], b: [129.73, -222.9], y1: 25.37 }, color: '#9c7766', rail: true, abut: true,
    pts: [[133.4, -191.0], [131.33, -223.0], [128.14, -222.79], [130.2, -190.79]],
  },
  {
    // 오르막길 위 끝, 테니스장 서쪽 울타리 문 앞 (courts.js GATE_FIX). 안의 격자점(130,-225)도 이 높이로: 북쪽 내리막 옆 땅과 단차를 줄인다
    name: '테니스장 서쪽 문 앞', level: 25.37, color: '#9c7766', rail: true, abut: true, walk: [[129.73, -222.9], [129.53, -226.1]],
    pts: [[131.33, -223.0], [131.13, -226.2], [127.93, -225.99], [128.14, -222.79]],
  },
  {
    // 문 앞에서 북쪽으로 테니스장 북쪽 보행로, 시대인재관 뒤 마당까지 조금 내려간다
    name: '테니스장 서쪽 문 앞 북쪽 내리막', ramp: { a: [129.31, -229.5], b: [129.53, -226.1], y1: 25.37 }, color: '#9c7766', rail: true, abut: true,
    pts: [[131.13, -226.2], [130.91, -229.6], [127.71, -229.39], [127.93, -225.99]],
  },
  {
    // 대로 광장 → 자주터 북서쪽 흙 마당 넓은 계단. 수치지형도 37705063 계단 면 C039 …000171 (위 끝 (-91.1,-113.0)→(-77.0,-112.3), 아래 끝 (-77.2,-110.0)→(-91.1,-110.8), 폭 2.3m),
    // 30m 등고선(…794)이 계단 아래 끝(z -110.8)과 마당 서쪽 옹벽 …776 (상단 x -91.3 ~ -91.9, 높이 1m)을 따라 마당을 감싼다 → 마당은 30m(15.5) 밑, 광장은 그 위.
    // 5m 격자가 단을 z -110 ~ -100 비탈로 뭉개 마당이 광장보다 0.5 ~ 1m 높았고 계단을 못 놓았다. V-World 항공사진: 계단 단 줄, 마당은 나무 없는 맨흙 (rest.js JAJU_YARD)
    // 계단 위 띠: 광장 높이(둘레 땅 16.5 ~ 16.9 가운데)로 판을 깔아 격자 비탈을 덮고 계단 맨 윗단과 맞춘다
    name: '자주터 북서 계단 위', level: 16.7, open: true,
    pts: [[-91.1, -113.0], [-77.0, -112.3], [-77.0, -115.6], [-91.1, -115.6]],
  },
  {
    // 낮출 격자점 면: 흙 마당(rest.js JAJU_YARD) + 계단 자리 + 동쪽 띠 (격자점 (-75,-110), (-75,-105): 30m 등고선이 (-73,-109.7) 을 지나 그 남쪽은 15.5 밑인데
    // 16.3 ~ 16.4 였다 → 계단 동쪽 끝 단 위로 땅이 비쳤다). 계단 자리를 넣어 단 높이를 옆 격자 비탈에 맞춰 올리지 않는다
    name: '자주터 북서 마당', level: 15.45, sunken: true,
    // grid: 서쪽 옹벽 …776 위 (마당 + 1m, 17.0 이던 두 점이 계단 서쪽 끝 아랫단 위로 땅을 밀어 올렸다). (-90,-110) 은 15cm 낮춤: 계단 발치 선이 서쪽으로 갈수록 북쪽(광장 쪽 비탈)이라 첫 단 뒤로 땅이 비쳤다
    grid: [[-95, -110, 16.45], [-95, -105, 16.45], [-90, -110, 15.3]],
    pts: [[-91.1, -113.0], [-77.0, -112.3], [-77.1, -110.6], [-74.4, -110.6], [-74.4, -104.6], [-76.6, -104.6], [-82.6, -102.1], [-86.8, -101.8], [-88.2, -103.5], [-91.2, -104.9]],
    stairs: [{ a: [-83.75, -110.38], b: [-83.65, -112.63], w: 13.0, name: '자주터 북서 마당 계단' }], // 수치지형도 폭 14.1m (x -91.1 ~ -77.0) 에서 서쪽 끝을 0.85m 줄임: 5m 격자가 옹벽 위 땅(x -95)에서 내려오는 비탈이 아랫단 위로 비친다
  },
  // 자동화온실 동쪽 온실 마당 세 단. 근거: 국토지리정보원 1:5000 수치지형도 37705063
  //   옹벽 F004 …000825 (콘크리트, 높이 2.0m, 상단선) (137.8,54.2)(137.4,76.5)(136.8,100.5), …000829 (2.0m) (150.9,54.2)(150.5,76.9)(150.0,98.7): 남북으로 곧게 두 줄
  //   옹벽 …000858 (1.5m): 자동화온실 동쪽 벽을 따라 내려가 남쪽 흙 마당(x 115 ~ 128, z 83 ~ 101)을 감싼다. 옹벽 …001362 (2.0m): 동쪽 가 x 170
  //   35m 등고선이 가운데 단(x 141, z 51 ~ 96)을, 40m 등고선이 동쪽 옹벽 위(x 170)를 따라간다
  // 그래서 서쪽 단 = 자동화온실 바닥(16.8) + 1.5 = 18.3, 가운데 단 = 35m 쯤(20.4, 남쪽 낮은 숲 마당과 같게), 동쪽 단 = 그 위 2m 와 동쪽 옹벽 밑(40 - 2m) 사이 22.9.
  // 전에는 5m 등고선 지형이 x 125 → 170 을 17.7 → 25.5 매끈한 비탈로 이어 온실이 비탈에 떠 있었다.
  // 윗면은 돌 판 대신 땅 그림 그대로(groundTop, world.js 가 땅 재질로 그린다), 단 위 온실(이름 없는 유리 건물)은 1층 바닥을 단 높이로 (building.inside)
  // 옹벽 위 난간·관목은 사진이 없어 두지 않는다 (open). 동쪽 단 남쪽 끝은 등고선을 따라 숲 비탈로 내려간다 (수치지형도에 옹벽 없음)
  {
    name: '온실 서쪽 단', level: 18.3, open: true, groundTop: true,
    building: { inside: true, floorUp: 0.3, ground: 0 },
    pts: [[125.1, 54.2], [137.8, 54.2], [137.4, 76.5], [136.8, 100.5], [120.1, 102.0], [115.4, 101.5], [116.5, 82.8], [124.3, 83.0]],
  },
  {
    name: '온실 가운데 단', level: 20.4, open: true, groundTop: true,
    building: { inside: true, floorUp: 0.3, ground: 0 },
    pts: [[137.8, 54.2], [150.9, 54.2], [150.5, 76.9], [150.0, 98.7], [136.8, 100.5], [137.4, 76.5]],
  },
  {
    name: '온실 동쪽 단', level: 22.9, open: true, groundTop: true,
    building: { inside: true, floorUp: 0.3, ground: 0 },
    pts: [[150.9, 54.2], [166.5, 54.9], [170.4, 57.0], [169.4, 84.4], [169.5, 90.5], [150.2, 90.5], [150.5, 76.9]],
  },
];

// 마당 높이 (경사로는 a→b 로 고르게)
const yAt = (L, x, z) => {
  const R = L.ramp;
  if (!R) return L.level;
  const ex = R.b[0] - R.a[0], ez = R.b[1] - R.a[1], t = Math.max(0, Math.min(1, ((x - R.a[0]) * ex + (z - R.a[1]) * ez) / (ex * ex + ez * ez)));
  return R.y0 + (R.y1 - R.y0) * t;
};

const pip = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const bbox = (P) => ({ minx: Math.min(...P.map((p) => p[0])), maxx: Math.max(...P.map((p) => p[0])), minz: Math.min(...P.map((p) => p[1])), maxz: Math.max(...P.map((p) => p[1])) });
const edgeDist = (x, z, P) => { let d = Infinity; for (let i = 0; i < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9))); d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t)); } return d; };
const mid = (P) => { const a = P[0], b = P[P.length - 1]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
const signed = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length]; a += x0 * z1 - x1 * z0; } return a / 2; };

// 터 다지기 전에: 건물 1층 바닥
export function prepLevels(data) {
  for (const L of LEVELS) {
    const B = L.building;
    if (!B) continue;
    for (const b of data.buildings) {
      if (!b.campus) continue;
      if (B.inside) { // 마당 안에 가운데가 든 건물 모두 (이름 없는 온실들)
        if (b.pts.length < 3) continue;
        const cx = b.pts.reduce((t, p) => t + p[0], 0) / b.pts.length, cz = b.pts.reduce((t, p) => t + p[1], 0) / b.pts.length;
        if (!pip(cx, cz, L.pts)) continue;
      } else if (b.name !== B.name || (B.h !== undefined && b.h !== B.h)) continue;
      b.fixBase = L.level + B.floorUp;
      if (B.ground !== undefined) b.fixGround = L.level + B.ground; // 건물 둘레 터 다지기 높이 (생략하면 둘레 땅 가운데 값)
      if (B.noGrade) b.noGrade = true;
    }
  }
}

// 지형 메시 전에: 마당 격자점, 계단 높이, 걸을 수 있는 면
export function gradeLevels(data, terrain) {
  const { nx, nz, step, x0, z0, h } = terrain;
  for (const L of LEVELS) {
    if (L.ramp) continue; // 경사로는 판만 (격자를 올리면 옆 건물 벽이 묻힌다)
    const bb = bbox(L.pts);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, z = z0 + j * step;
      if (x < bb.minx - step || x > bb.maxx + step || z < bb.minz - step || z > bb.maxz + step) continue;
      if (pip(x, z, L.pts)) h[j * nx + i] = L.level;
    }
    for (const [gx, gz, gy] of L.grid || []) h[Math.round((gz - z0) / step) * nx + Math.round((gx - x0) / step)] = gy; // grid: 마당 밖 격자점 높이 [x, z, y] (옹벽 위 땅 등)
  }
  const levelAt = (x, z) => { for (const L of LEVELS) if (pip(x, z, L.pts)) return yAt(L, x, z) + 0.03; return terrain.heightAt(x, z); }; // 마당 판 윗면 (+0.03) 과 맨 윗단을 맞춘다
  const stairs = [];
  for (const L of LEVELS) for (const S of L.stairs || []) {
    const [ax, az] = S.a, [bx, bz] = S.b, len = Math.hypot(bx - ax, bz - az);
    const d = [(bx - ax) / len, (bz - az) / len], n = [-d[1], d[0]];
    const y0 = levelAt(ax - d[0] * 0.3, az - d[1] * 0.3), y1 = levelAt(bx + d[0] * 0.3, bz + d[1] * 0.3);
    const steps = S.steps || Math.max(2, Math.round((y1 - y0) / 0.155)); // steps: 사진에 맞춘 단 수 (없으면 15.5cm 쯤으로 나눔)
    stairs.push({ S, L, len, d, n, y0, y1, steps });
  }
  // 점이 건물 안인가: 40m 칸 색인으로 그 칸 건물만 본다 (예전에는 점마다 지도 전체 건물을 다 돌아, 아래 구멍 고르기만 불러오기 10초 남짓 걸렸다).
  // 건물 수가 바뀌면 색인을 다시 만든다 (이 함수는 buildLevels 에서도 쓴다)
  let bIdx = null, bIdxN = -1;
  const buildingAt = (x, z) => {
    if (bIdxN !== data.buildings.length) {
      bIdxN = data.buildings.length; bIdx = new Map();
      for (const b of data.buildings) {
        if (!b.pts || b.pts.length < 3) continue;
        const B = bbox(b.pts);
        for (let i = Math.floor(B.minx / 40); i <= Math.floor(B.maxx / 40); i++) for (let j = Math.floor(B.minz / 40); j <= Math.floor(B.maxz / 40); j++) {
          const k = i * 100003 + j; let L = bIdx.get(k); if (!L) bIdx.set(k, (L = [])); L.push([b, b.pts, B]);
        }
      }
    }
    // 건물 상자(1e-6 m 넓힘) 밖이면 pip 이 늘 거짓이라 건너뛴다 (pip.js polyBox 와 같은 까닭. 꼭짓점 배열이 바뀌었으면 상자 없이)
    const L = bIdx.get(Math.floor(x / 40) * 100003 + Math.floor(z / 40));
    return !!L && L.some(([b, P, B]) => !b.canopy && !b.lift && b.pts.length >= 3 && (b.pts !== P || !(x < B.minx - 1e-6 || x > B.maxx + 1e-6 || z < B.minz - 1e-6 || z > B.maxz + 1e-6)) && pip(x, z, b.pts));
  };
  // 바깥이 더 높은 가장자리 (계단으로 오르는 쪽): 5m 격자 비탈이 판 위로 솟으니, 그 안쪽 띠(와 계단 자리)는 지형을 그리지 않는다 (지형 셰이더 구멍)
  // 그려진 지형 메시 높이 (격자 칸을 b-c 대각선으로 나눈 삼각형, world.js 지형 메시와 같게)
  const meshH = (x, z) => {
    let fx = (x - x0) / step, fz = (z - z0) / step;
    fx = Math.min(Math.max(fx, 0), nx - 1.0001); fz = Math.min(Math.max(fz, 0), nz - 1.0001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, a = h[j * nx + i], b = h[j * nx + i + 1], c = h[(j + 1) * nx + i], d = h[(j + 1) * nx + i + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  // 경사로 아래 끝 높이 (생략하면): 아래 끝 변의 그려진 지형 중 가장 높은 곳 (끝에서 지형이 판 위로 솟지 않게)
  for (const L of LEVELS) {
    const R = L.ramp;
    if (!R || R.y0 !== undefined) continue;
    const ex = R.b[0] - R.a[0], ez = R.b[1] - R.a[1], LL = ex * ex + ez * ez;
    const end = L.pts.filter(([x, z]) => Math.abs((x - R.a[0]) * ex + (z - R.a[1]) * ez) / LL < 0.05);
    let y = meshH(...R.a);
    for (let k = 0; k + 1 < end.length; k++) for (let f = 0; f <= 1; f += 0.125) y = Math.max(y, meshH(end[k][0] + (end[k + 1][0] - end[k][0]) * f, end[k][1] + (end[k + 1][1] - end[k][1]) * f));
    R.y0 = y + 0.01;
  }
  const holes = [];
  for (const L of LEVELS) {
    if (L.sunken) continue;
    const P = signed(L.pts) < 0 ? L.pts.slice().reverse() : L.pts;
    for (let i = 0; i < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], len = Math.hypot(bx - ax, bz - az);
      if (len < 1) continue;
      const tx = (bx - ax) / len, tz = (bz - az) / len, ox = tz, oz = -tx;
      // 안쪽 그려질 지형(격자 보간)이 판보다 높아지는 곳이 있으면
      let hi = false;
      for (let u = 0.25; u < len && !hi; u += 0.5) for (const v of [0.2, 1.5, 3, 4.5]) {
        const x = ax + tx * u - ox * v, z = az + tz * u - oz * v;
        if (pip(x, z, L.pts) && !buildingAt(x, z) && meshH(x, z) > yAt(L, x, z) + 0.01) { hi = true; break; }
      }
      if (!hi) continue;
      // 이 가장자리에서 바깥으로 오르는 계단: 그 폭만큼은 계단 자리 지형도 그리지 않는다 (계단 상자가 덮는다)
      const bands = [];
      for (const st of stairs) if (st.L === L) {
        const v = (st.S.a[0] - ax) * ox + (st.S.a[1] - az) * oz, u = (st.S.a[0] - ax) * tx + (st.S.a[1] - az) * tz;
        if (Math.abs(v) < 0.6 && u > -1 && u < len + 1) bands.push([Math.max(0, u - st.S.w / 2 + 0.1), Math.min(len, u + st.S.w / 2 - 0.1), st.len + 0.25]);
      }
      // 사각형이 마당 밖으로 나가지 않게 (비스듬한 옆 가장자리): 깊이와 양 끝을 줄인다
      const inside = (u, v) => pip(ax + tx * u - ox * v, az + tz * u - oz * v, L.pts);
      let fit = null;
      for (const d of [5.5, 4.5, 3.5, 2.5, 1.5]) {
        const ok = (u) => { for (let v = 0.05; v < d; v += 0.5) if (!inside(u, v)) return false; return inside(u, d); };
        // 안으로 꺾인 꼭짓점에서는 옆 띠와 사이에 쐐기 틈이 생기니 마당 안이면 가장자리 끝 너머까지 늘린다
        let u0 = -3; while (u0 < len && !ok(u0)) u0 += 0.25;
        let u1 = len + 3; while (u1 > u0 && !ok(u1)) u1 -= 0.25;
        if (u1 - u0 > len * 0.6) { fit = { u0, u1, d }; break; }
      }
      if (fit) holes.push({ o: [ax, az], t: [tx, tz], r: [fit.u0, fit.u1, 0, fit.d], L });
      for (const [b0, b1, out] of bands) holes.push({ o: [ax, az], t: [tx, tz], r: [b0, b1, -out, 0.05], L });
    }
  }
  // (구멍을 고른 뒤) 올린 마당 안은 지형 높이를 마당 판 윗면으로 (길 그림, 차양, 가로등이 가장자리 격자 비탈을 따라 기울지 않게)
  for (const L of LEVELS) if (!L.sunken) terrain.flats.push({ pts: L.pts, y: L.level + 0.03, f: L.ramp && ((x, z) => yAt(L, x, z) + 0.03), ...bbox(L.pts) });
  const keep = [];
  for (const L of LEVELS) keep.push(L.pts);
  for (const s of stairs) {
    const P = (u, v) => [s.S.a[0] + s.d[0] * u + s.n[0] * v, s.S.a[1] + s.d[1] * u + s.n[1] * v], w = s.S.w / 2 + 0.6;
    keep.push([P(-1, -w), P(s.len + 0.5, -w), P(s.len + 0.5, w), P(-1, w)]);
  }
  // OSM 보행로 점 옮기기 (reroute: [옛 점, 새 점], 1.5m 안의 꼭짓점)
  for (const L of LEVELS) for (const [from, to] of L.reroute || []) for (const r of data.roads) {
    if (r.area) continue;
    r.pts = r.pts.map((p) => (Math.hypot(p[0] - from[0], p[1] - from[1]) < 1.5 ? to.slice() : p));
  }
  // 걷는 길(보도, 길)이 계단 자리를 지나면 그 토막을 뺀다 (땅 비탈에 깔린 길이 계단 단 사이로 비치지 않게, 계단은 hidden 계단 길이 잇는다)
  // 경사로 판 위도 같은 식으로 (땅에 깔린 길이 판 밑에 묻히거나 끝에서 판과 겹쳐 깜빡이지 않게): 경사로 가운데 선은 hidden 보도가 잇는다
  const rampP = LEVELS.filter((L) => L.ramp || L.walk).map((L) => L.pts);
  const stairRect = stairs.map((st) => { const w = st.S.w / 2 + 0.3, Q = (u, v) => [st.S.a[0] + st.d[0] * u + st.n[0] * v, st.S.a[1] + st.d[1] * u + st.n[1] * v]; return [Q(-1.6, -w), Q(st.len + 1.6, -w), Q(st.len + 1.6, w), Q(-1.6, w)]; }); // 길 끝 둥근 마감(반지름 1.5m 쯤)이 계단 단을 덮지 않게
  // 둘레 네모 밖이면 다각형 안일 수 없어 건너뛴다 (보행로를 0.5m 마다 묻는 셈이라 다각형을 다 도는 일이 많았다)
  const stairBox = [...stairRect, ...rampP].map((R) => [R, bbox(R)]);
  const inStair = (x, z) => stairBox.some(([R, b]) => !(x < b.minx || x > b.maxx || z < b.minz || z > b.maxz) && pip(x, z, R));
  const WALK = new Set(['footway', 'path', 'pedestrian', 'cycleway']);
  for (let k = data.roads.length - 1; k >= 0; k--) {
    const r = data.roads[k];
    if (r.area || !WALK.has(r.t) || r.pts.length < 2) continue;
    // 길 상자(1e-6 m 넓힘)가 어느 계단 상자와도 안 겹치면 촘촘한 점 모두 inStair 가 거짓이다: 점을 만들지 않고 건너뛴다 (지도의 보행로 전부를 0.5m 로 나눴다)
    let rx0 = Infinity, rx1 = -Infinity, rz0 = Infinity, rz1 = -Infinity;
    for (const [x, z] of r.pts) { if (x < rx0) rx0 = x; if (x > rx1) rx1 = x; if (z < rz0) rz0 = z; if (z > rz1) rz1 = z; }
    if (!stairBox.some(([, b]) => !(rx1 + 1e-6 < b.minx || rx0 - 1e-6 > b.maxx || rz1 + 1e-6 < b.minz || rz0 - 1e-6 > b.maxz))) continue;
    const dense = [];
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
      for (let m = i === 1 ? 0 : 1; m <= n; m++) dense.push([ax + (bx - ax) * m / n, az + (bz - az) * m / n, m === 0 || m === n]);
    }
    if (!dense.some(([x, z]) => inStair(x, z))) continue;
    const runs = []; let cur = [];
    const ins = dense.map(([x, z]) => inStair(x, z));
    for (let i = 0; i < dense.length; i++) {
      if (ins[i]) { if (cur.length) runs.push(cur); cur = []; continue; }
      if (dense[i][2] || !cur.length || ins[i - 1] || ins[i + 1]) cur.push([dense[i][0], dense[i][1]]); // 꼭짓점과 계단 앞뒤 끝점만
    }
    if (cur.length) runs.push(cur);
    data.roads.splice(k, 1, ...runs.filter((R) => R.length > 1 && Math.hypot(R[0][0] - R.at(-1)[0], R[0][1] - R.at(-1)[1]) > 1).map((R) => ({ ...r, pts: R })));
  }
  // OSM 계단 중 마당 위나 이 계단 자리에 있는 것은 빼고 (지형을 따라 그린 계단이 겹친다), 이 계단은 걷는 길 그물에만 (그림은 여기서)
  const inKeep = (x, z) => keep.some((K) => pip(x, z, K));
  for (let k = data.roads.length - 1; k >= 0; k--) {
    const r = data.roads[k];
    if (r.t === 'steps' && !r.area && r.pts.length > 1 && (r.pts.every(([x, z]) => inKeep(x, z)) || inKeep(...mid(r.pts)))) data.roads.splice(k, 1);
  }
  for (const s of stairs) data.roads.push({ t: 'steps', pts: [s.S.a.slice(), s.S.b.slice()], w: s.S.w, name: s.S.name, hidden: true });
  for (const L of LEVELS) if (L.ramp || L.walk) data.roads.push({ t: 'footway', pts: (L.walk || [L.ramp.a, L.ramp.b]).map((p) => p.slice()), w: 2.6, name: L.name, hidden: true });
  // 테니스장 단 (courts.js planCourts 가 먼저 높이를 정했다): 붙은 변은 단 옹벽이 맡는다
  const platAt = (x, z) => data.areas.some((a) => a.level !== undefined && pip(x, z, a.pts));
  return { stairs, keep, buildingAt, platAt, holes: holes.map(({ o, t, r }) => ({ o, t, r })), rawHoles: holes, pathHoles: LEVELS.filter((L) => L.cutPaths).flatMap((L) => (Array.isArray(L.cutPaths) ? L.cutPaths : [L.pts])) }; // cutPaths: true(볼록한 pts) 또는 볼록 조각 목록
}

export function buildLevels(G, terrain, opts = {}) {
  const group = new THREE.Group(), surfaces = [], colliders = [];
  if (!G) return { group, surfaces, colliders };
  const H = (x, z) => terrain.heightAt(x, z);
  const slabs = {}, wall = [], walls = {}, hedge = [], stepBy = {}, rail = [], groundSlabs = [], nose = [], midRail = []; // groundSlabs: 땅 그림 윗면 (world.js 가 땅 재질로)
  const quad = (list, a, b, c, d) => { // 네 점(시계 반대로 바깥에서 볼 때)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    g.computeVertexNormals(); list.push(g);
  };
  const boxAt = (list, cx, cz, dx, dz, w, l, y0, y1) => { // 가운데, 방향(길이 축), 폭, 길이
    // 오른손 기준축 (X × Y = Z): (-dz, 0, dx) 로 두면 거울상이 되어 면이 뒤집혀(안쪽만 그려져) 단 윗면이 비어 보였다
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(dz, 0, -dx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, 0, dz)).setPosition(cx, (y0 + y1) / 2, cz);
    list.push(boxXRec(w, y1 - y0, l, [m])); // 모두 add() 에서 합치니 표시만 넣고, 합칠 때 이어진 상자들을 한 배열에 펼쳐 적는다 (boxni.js, BoxGeometry.applyMatrix4 → toNonIndexed 와 같은 값)
  };
  const strip = (ax, az, bx, bz, nx, nz, w, top) => { // 선 a-b 에서 n 쪽으로 폭 w 인 충돌 띠
    const c = [[ax, az], [bx, bz], [bx + nx * w, bz + nz * w], [ax + nx * w, az + nz * w]];
    colliders.push({ pts: c, ...bbox(c), top });
  };
  // 계단 위 끝이 닿는 가장자리 자리 (관목, 충돌 벽을 비운다). 계단 방향을 가로지르는 가장자리(t)만: 계단 폭이 마당 폭과 거의 같으면
  // 옆 가장자리 첫 토막도 입구 띠(폭 +0.15, 안쪽 1m) 안에 들어 옹벽 면이 빠지고 그 틈으로 땅 밑 하늘이 보였다 (학생회관 서쪽 계단 양 끝)
  const opening = (x, z, tx, tz) => G.stairs.some((s) => {
    const dx = x - s.S.a[0], dz = z - s.S.a[1], u = dx * s.d[0] + dz * s.d[1];
    const r = Math.abs(dx * s.n[0] + dz * s.n[1]) < s.S.w / 2 + 0.15 && u > -1 && u < s.len + 1;
    return r && Math.abs(tx * s.d[0] + tz * s.d[1]) < 0.7;
  });
  for (const L of LEVELS) {
    const wallL = L.wall ? (walls[L.wall] ||= []) : wall; // L.wall: 옹벽 면 색 (#9c7766 이면 벽돌 무늬)
    let P = L.pts;
    if (signed(P) < 0) P = P.slice().reverse(); // x 동, z 남에서 양의 넓이: 바깥 법선 (dz, -dx)
    const top = L.level + 0.03, topAt = (x, z) => yAt(L, x, z) + 0.03;
    if (!L.sunken) {
      // 윗면 판
      const tris = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), []);
      const pos = [];
      for (const t of tris) for (const i of [t[0], t[2], t[1]]) pos.push(P[i][0], topAt(P[i][0], P[i][1]), P[i][1]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      if (g.attributes.normal.getY(0) < 0) { for (let k = 0; k < pos.length; k += 9) { for (let c = 0; c < 3; c++) { const t = pos[k + 3 + c]; pos[k + 3 + c] = pos[k + 6 + c]; pos[k + 6 + c] = t; } } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); }
      if (L.groundTop) groundSlabs.push(g); else (slabs[L.color || '#c3bfb5'] ||= []).push(g);
      surfaces.push({ poly: P, y: top, f: L.ramp && topAt, ...bbox(P) });
    }
    // 가장자리: 1m 토막마다 바깥 땅과 비교
    for (let i = 0; i < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      const tx = (bx - ax) / len, tz = (bz - az) / len, ox = tz, oz = -tx; // 바깥 법선
      const segs = Math.max(1, Math.round(len));
      for (let k = 0; k < segs; k++) {
        const s0 = len * k / segs, s1 = len * (k + 1) / segs, sm = (s0 + s1) / 2;
        const p0 = [ax + tx * s0, az + tz * s0], p1 = [ax + tx * s1, az + tz * s1], pm = [ax + tx * sm, az + tz * sm];
        const out = [pm[0] + ox * 0.6, pm[1] + oz * 0.6];
        if (G.buildingAt(out[0], out[1]) || G.buildingAt(pm[0] - ox * 0.6, pm[1] - oz * 0.6)) continue; // 건물 벽 쪽
        if (L.abut && G.platAt(out[0], out[1])) continue; // 테니스장 단 옹벽 쪽
        const g0 = H(p0[0] + ox * 0.3, p0[1] + oz * 0.3), g1 = H(p1[0] + ox * 0.3, p1[1] + oz * 0.3);
        const lo = Math.min(g0, g1, H(out[0], out[1]));
        if (L.ramp || L.rail) {
          // 경사로, 그 위 끝 마당: 토막 양 끝 높이를 따로, 관목 대신 쇠 난간
          const t0 = topAt(...p0), t1 = topAt(...p1), tm = (t0 + t1) / 2;
          const e0 = H(p0[0] + ox * 0.05, p0[1] + oz * 0.05), e1 = H(p1[0] + ox * 0.05, p1[1] + oz * 0.05);
          if (Math.max(e0 - t0, e1 - t1) > 0.03) { quad(wallL, [p0[0], t0 - 0.05, p0[1]], [p1[0], t1 - 0.05, p1[1]], [p1[0], Math.max(e1, t1), p1[1]], [p0[0], Math.max(e0, t0), p0[1]]); continue; }
          if (lo < tm - 0.01) quad(wallL, [p0[0], g0 - 0.3, p0[1]], [p1[0], g1 - 0.3, p1[1]], [p1[0], t1, p1[1]], [p0[0], t0, p0[1]]);
          if (lo > tm - 0.4) continue;
          const rx0 = p0[0] - ox * 0.12, rz0 = p0[1] - oz * 0.12, rx1 = p1[0] - ox * 0.12, rz1 = p1[1] - oz * 0.12;
          rail.push([rx0, t0, rz0, rx1, t1, rz1]);
          strip(p0[0], p0[1], p1[0], p1[1], -ox, -oz, 0.25, Math.max(t0, t1) + 1.1);
          continue;
        }
        if (L.sunken) {
          // 낮은 마당: 바깥이 높으면 바깥 쪽에 떨어지지 않게 충돌 띠 (옹벽 면은 지형 비탈이 대신)
          if (lo > L.level + 0.6 && !opening(pm[0], pm[1], tx, tz)) strip(p0[0], p0[1], p1[0], p1[1], ox, oz, 0.3, lo + 1);
          continue;
        }
        // 바깥이 더 높은 곳 (지형 구멍 가장자리): 판 윗면에서 바깥 땅까지 세운 면
        const e0 = H(p0[0] + ox * 0.05, p0[1] + oz * 0.05), e1 = H(p1[0] + ox * 0.05, p1[1] + oz * 0.05);
        if (Math.max(e0, e1) > top + 0.03) {
          if (!opening(pm[0], pm[1], tx, tz)) quad(wallL, [p0[0], top - 0.05, p0[1]], [p1[0], top - 0.05, p1[1]], [p1[0], Math.max(e1, top), p1[1]], [p0[0], Math.max(e0, top), p0[1]]);
          continue;
        }
        // 옹벽 면: 판 윗면에서 바깥 땅 밑까지 (낮은 턱도: 안쪽 지형 구멍 사이로 판 밑이 비치지 않게)
        if (lo < top - 0.01) quad(wallL, [p0[0], g0 - 0.3, p0[1]], [p1[0], g1 - 0.3, p1[1]], [p1[0], top, p1[1]], [p0[0], top, p0[1]]);
        if (L.open || lo > L.level - 0.4 || opening(pm[0], pm[1], tx, tz)) continue;
        // 벽 위 관목 띠 (안쪽 0.15~0.85m) 와 충돌 띠
        const hx0 = p0[0] - ox * 0.5, hz0 = p0[1] - oz * 0.5, hx1 = p1[0] - ox * 0.5, hz1 = p1[1] - oz * 0.5;
        boxAt(hedge, (hx0 + hx1) / 2, (hz0 + hz1) / 2, tx, tz, 0.7, s1 - s0 + 0.02, top - 0.12, top + 0.55); // 밑면은 판 밑에 묻는다
        strip(p0[0], p0[1], p1[0], p1[1], -ox, -oz, 0.9, top + 1.2);
      }
    }
  }
  // 계단: 단마다 상자, 양옆 벽
  // 그려진 지형 메시 높이 (격자 칸을 b-c 대각선으로 나눈 삼각형): heightAt(쌍선형)과 5m 칸 안에서 수십 cm 다를 수 있다
  const HM = (x, z) => {
    const { x0, z0, step, nx, nz, h } = terrain;
    let fx = (x - x0) / step, fz = (z - z0) / step;
    fx = Math.min(Math.max(fx, 0), nx - 1.0001); fz = Math.min(Math.max(fz, 0), nz - 1.0001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, a = h[j * nx + i], b = h[j * nx + i + 1], c = h[(j + 1) * nx + i], dd = h[(j + 1) * nx + i + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : dd + (c - dd) * (1 - u) + (b - dd) * (1 - v);
  };
  const inHole = (x, z) => G.holes.some((h) => { const dx = x - h.o[0], dz = z - h.o[1], u = dx * h.t[0] + dz * h.t[1], v = -dx * h.t[1] + dz * h.t[0]; return u > h.r[0] && u < h.r[1] && v > h.r[2] && v < h.r[3]; });
  // 마당 판 안인가: 상자 밖이면 pip 가 늘 거짓이라 건너뛴다 (z 는 정확히, x 는 1e-6 여유. 단마다 점 15개 × 마당 수십 개를 다 셈했다)
  const LB = LEVELS.map((L) => [L.pts, bbox(L.pts)]);
  const inLevel = (x, z) => LB.some(([P, b]) => !(z < b.minz || z > b.maxz || x < b.minx - 1e-6 || x > b.maxx + 1e-6) && pip(x, z, P));
  for (const s of G.stairs) {
    const { d, n, len, y0, y1, steps } = s, w = s.S.w, tread = len / steps, rise = (y1 - y0) / steps;
    const P = (u, v) => [s.S.a[0] + d[0] * u + n[0] * v, s.S.a[1] + d[1] * u + n[1] * v];
    const list = (stepBy[s.S.color || '#c9c5bb'] ||= []);
    const topInYard = LEVELS.some((L) => !L.sunken && pip(s.S.b[0] + d[0] * 0.3, s.S.b[1] + d[1] * 0.3, L.pts));
    for (let k = 0; k < steps; k++) {
      let ya = y0 + rise * (k + 1);
      const u0 = k * tread, u1 = (k + 1) * tread;
      let gl = Infinity, gh = -Infinity;
      for (const v of [-w / 2, -w / 4, 0, w / 4, w / 2]) for (const u of [u0, (u0 + u1) / 2, u1]) {
        const [x, z] = P(u, v);
        gl = Math.min(gl, H(x, z));
        if (!inHole(x, z) && !inLevel(x, z)) gh = Math.max(gh, HM(x, z)); // 마당 판 밑 땅은 판이 덮는다
      }
      const last = k === steps - 1;
      if (last && !topInYard) for (const v of [-w / 2, 0, w / 2]) { const [x, z] = P(u1 + 0.3, v); if (!inHole(x, z)) gh = Math.max(gh, HM(x, z)); }
      // 단이 옆으로 기운 땅보다 낮으면 그려진 땅이 단 위로 비친다: 그 단만 땅보다 조금 높게 (지형 구멍 자리는 빼고, 마당에 닿는 맨 윗단은 판 높이 그대로)
      if ((!last || !topInYard) && gh + 0.012 > ya) ya = gh + 0.012;
      const [cx, cz] = P((u0 + u1) / 2, 0);
      boxAt(list, cx, cz, d[0], d[1], w, u1 - u0, Math.min(gl, ya) - 0.4, ya);
      // 맨 윗단은 0.3m 더 늘인다: 마당 판 밑으로 들어가면 판 윗면과 겹치지 않게 1.2cm 낮춰서 (3cm 낮추면 판 밑 격자 땅 높이와 같아진다), 땅이면 단 높이 그대로
      if (last) { const [ox, oz] = P(u1 + 0.15, 0), yt = topInYard ? ya - 0.012 : ya; boxAt(list, ox, oz, d[0], d[1], w, 0.3, Math.min(gl, yt) - 0.4, yt); }
      const e = { x: s.S.a[0], z: s.S.a[1], nx: d[0], nz: d[1], tx: n[0], tz: n[1] };
      const c = [P(u0, -w / 2), P(u1, -w / 2), P(u1, w / 2), P(u0, w / 2)];
      surfaces.push({ e, u0: -w / 2, u1: w / 2, v0: u0, v1: u1, y: ya, ...bbox(c) });
      // 계단코 미끄럼막이 홈 두 줄 (paths.js 계단과 같게): 단 앞 모서리(오르는 계단은 u0, 내려가는 계단은 u1)에서 3 ~ 8cm. 벽돌 계단은 없음.
      // 내려가는 계단의 맨 끝 단은 u1 너머가 같은 높이 땅이라 모서리가 아니다
      if (s.S.color !== '#9c7766' && (rise >= 0 || k < steps - 1)) for (const [o0, o1] of [[0.03, 0.045], [0.065, 0.08]]) {
        const [f0, f1] = rise >= 0 ? [u0 + o0, u0 + o1] : [u1 - o1, u1 - o0];
        const q = [P(f0, -w / 2 + 0.05), P(f1, -w / 2 + 0.05), P(f1, w / 2 - 0.05), P(f0, w / 2 - 0.05)], yy = ya + 0.006; // 디딤판 위 6mm (3mm 는 깜빡였다)
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => [q[i][0], yy, q[i][1]]), 3));
        g.computeVertexNormals();
        if (g.attributes.normal.getY(0) < 0) g.setAttribute('position', new THREE.Float32BufferAttribute([0, 2, 1, 0, 3, 2].flatMap((i) => [q[i][0], yy, q[i][1]]), 3)), g.computeVertexNormals();
        nose.push(g);
      }
    }
    // 양옆 낮은 벽 (cheeks: false 면 없음: 마당 가장자리를 따라 이어지는 낮은 단)
    if (s.S.cheeks !== false) for (const side of [-1, 1]) {
      const v = side * (w / 2 + 0.15);
      for (let k = 0; k < steps; k++) {
        const u0 = k * tread, u1 = (k + 1) * tread, ya = y0 + rise * (k + 1);
        const [cx, cz] = P((u0 + u1) / 2, v);
        const gl = Math.min(H(...P(u0, v)), H(...P(u1, v)));
        boxAt(s.S.wall ? (walls[s.S.wall] ||= []) : wall, cx, cz, d[0], d[1], 0.3, tread + 0.01, Math.min(gl, ya) - 0.4, ya + (s.S.cheekH ?? 0.9)); // S.wall: 옆 벽 색, S.cheekH: 단 위 높이
      }
      const a = P(0, v), b = P(len, v);
      strip(a[0], a[1], b[0], b[1], n[0] * side, n[1] * side, 0.3, y1 + 1);
    }
    // 계단 안 쇠 난간 (S.midRail: 가운데 선에서 n 쪽으로 떨어진 거리, 학생회관 북서 계단 사진 IMG_6853): 단 앞 모서리 선 위 0.85m 손잡이, 0.2m 마다 살대,
    // 양 끝 기둥. 사람은 못 지나가게 얇은 충돌 띠 (걷는 길 그물의 계단 선은 가운데라 닿지 않는다)
    if (s.S.midRail !== undefined) {
      const v = s.S.midRail, u0 = 0.12, u1 = len - 0.12, yr = (u) => y0 + rise * (1 + u / tread) + 0.85, top = (u) => y0 + rise * (Math.min(steps - 1, Math.floor(u / tread)) + 1);
      const A = P(u0, v), B = P(u1, v);
      midRail.push({ A, B, ya: yr(u0), yb: yr(u1), posts: [[...A, top(u0), yr(u0)], [...B, top(u1), yr(u1)]], bars: [] });
      for (let u = u0 + 0.2; u < u1 - 0.1; u += 0.2) { const [x, z] = P(u, v); midRail.at(-1).bars.push([x, z, top(u), yr(u)]); }
      const c0 = P(0, v - 0.06), c1 = P(len, v - 0.06);
      strip(c0[0], c0[1], c1[0], c1[1], n[0], n[1], 0.12, y1 + 1);
    }
  }
  const add = (list, mat, name) => {
    if (!list.length) return;
    const m = new THREE.Mesh(mergeGeometries(expandBoxRecs(list).map((g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; })), mat);
    m.name = name; m.castShadow = !!opts.shadows; m.receiveShadow = !!opts.shadows;
    group.add(m);
  };
  // 쇠 난간: 토막마다 기둥 하나와 손잡이, 가운데 가로대
  const iron = [];
  for (const [x0, y0, z0, x1, y1, z1] of rail) {
    const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L, pitch = Math.atan2(y1 - y0, L);
    const post = new THREE.CylinderGeometry(0.03, 0.03, 1.05, 6); post.translate(x0, y0 + 0.52, z0); iron.push(post);
    for (const hh of [1.05, 0.55]) {
      const bar = new THREE.BoxGeometry(Math.hypot(L, y1 - y0) + 0.02, hh > 1 ? 0.05 : 0.03, hh > 1 ? 0.05 : 0.03);
      bar.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, Math.atan2(-dz, dx), pitch, 'YZX')).setPosition((x0 + x1) / 2, (y0 + y1) / 2 + hh, (z0 + z1) / 2));
      iron.push(bar);
    }
  }
  for (const R of midRail) { // 계단 안 난간: 기울어진 손잡이, 살대, 양 끝 기둥
    const L = Math.hypot(R.B[0] - R.A[0], R.B[1] - R.A[1]), dx = (R.B[0] - R.A[0]) / L, dz = (R.B[1] - R.A[1]) / L;
    const bar = new THREE.BoxGeometry(Math.hypot(L, R.yb - R.ya) + 0.05, 0.045, 0.045);
    bar.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, Math.atan2(-dz, dx), Math.atan2(R.yb - R.ya, L), 'YZX')).setPosition((R.A[0] + R.B[0]) / 2, (R.ya + R.yb) / 2, (R.A[1] + R.B[1]) / 2));
    iron.push(bar);
    for (const [x, z, y0, y1, r] of [...R.posts.map((p) => [...p, 0.025]), ...R.bars.map((p) => [...p, 0.011])]) {
      const c = new THREE.CylinderGeometry(r, r, y1 - y0 + 0.02, r > 0.02 ? 8 : 5); c.translate(x, (y0 + y1) / 2, z); iron.push(c);
    }
  }
  add(iron, new THREE.MeshStandardMaterial({ color: '#3b4046', roughness: 0.5, metalness: 0.5 }), '난간');
  for (const [c, list] of Object.entries(slabs)) {
    // 벽돌 판 (#9c7766): 둘레 보도와 같은 붉은 벽돌 무늬, 땅 좌표 1.2m 한 장
    const brick = c === '#9c7766';
    if (brick) for (const g of list) { const p = g.attributes.position, uv = []; for (let k = 0; k < p.count; k++) uv.push(p.getX(k) / 1.2, p.getZ(k) / 1.2); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
    add(list, brick ? new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9 }) : new THREE.MeshStandardMaterial({ color: c, roughness: 0.88 }), '마당 판');
  }
  add(wall, new THREE.MeshStandardMaterial({ color: '#b4b1aa', roughness: 0.9, side: THREE.DoubleSide }), '옹벽');
  for (const [c, L0] of Object.entries(walls)) {
    const brick = c === '#9c7766'; // 벽돌 화단 턱: 계단 챌판과 같은 무늬 (벽 방향 좌표, 높이)
    const list = brick ? expandBoxRecs(L0) : L0; // 꼭짓점마다 무늬 좌표를 매기려면 상자 표시를 먼저 펼친다 (꼭짓점마다 같은 셈이라 값이 같다)
    if (brick) for (const g of list) { const p = g.attributes.position, nm = g.attributes.normal, uv = []; for (let k = 0; k < p.count; k++) uv.push((Math.abs(nm.getX(k)) < 0.5 ? p.getX(k) : p.getZ(k)) / 1.2, (p.getY(k) * 2) / 1.2); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
    add(list, brick ? new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide }), '옹벽');
  }
  add(hedge, new THREE.MeshStandardMaterial({ color: '#3d6234', roughness: 0.95 }), '관목');
  add(nose, new THREE.MeshStandardMaterial({ color: '#6c6b67', roughness: 0.9 }), '계단 미끄럼막이 홈');
  for (const [c, L0] of Object.entries(stepBy)) {
    // 계단 색 (S.color): 벽돌(#9c7766)은 마당 판과 같은 벽돌 무늬 (땅 좌표 1.2m 한 장, 챌판은 높이로)
    const brick = c === '#9c7766', list = brick ? expandBoxRecs(L0) : L0; // 무늬 좌표를 매기려면 상자 표시를 먼저 펼친다
    if (brick) for (const g of list) { const p = g.attributes.position, nm = g.attributes.normal, uv = []; for (let k = 0; k < p.count; k++) { const up = Math.abs(nm.getY(k)) > 0.5; uv.push((up || Math.abs(nm.getX(k)) < 0.5 ? p.getX(k) : p.getZ(k)) / 1.2, (up ? p.getZ(k) : p.getY(k) * 2) / 1.2); } g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
    add(list, brick ? new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9 }) : new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }), '계단');
  }
  return { group, surfaces, colliders, groundSlabs };
}

// 붉은 벽돌 바른 쌓기 무늬 (1.2m 한 장 = 240px: 벽돌 20x10cm, 줄눈 1cm)
let brickTex = null;
export function brickTexture() {
  if (brickTex) return brickTex;
  const N = 240, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#8f7f74'; g.fillRect(0, 0, N, N);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let row = 0; row < N / 20; row++) for (let col = -1; col < N / 40 + 1; col++) {
    const x = col * 40 + (row % 2 ? 20 : 0), y = row * 20, k = 0.88 + rnd() * 0.22;
    g.fillStyle = `rgb(${Math.round(173 * k)},${Math.round(111 * k)},${Math.round(92 * k)})`;
    g.fillRect(x + 1, y + 1, 38, 18);
  }
  brickTex = new THREE.CanvasTexture(c); brickTex.wrapS = brickTex.wrapT = THREE.RepeatWrapping; brickTex.colorSpace = THREE.SRGBColorSpace; brickTex.anisotropy = 4;
  return brickTex;
}
