// 건물 외관 그리기.
// 외관 하나는 캔버스 한 장(가로 4칸 x 세로: 옥상 난간, 꼭대기 층, 보통 층 4개, 1층)에 그린다.
// world.js 가 벽을 층별로 잘라 이 띠들에 맞춰 붙인다.
// 캠퍼스 건물 외관은 위키미디어 공용의 사진(CC BY-SA)과 항공사진을 보고 색과 창 모양을 정했다.
// 사진 자체는 쓰지 않고, 벽 재료, 색, 창 배치만 따라 그린다.
import * as THREE from 'three';
import { paintJob } from './paintjobs.js';
import { FLOOR, FW, FH, drawFacade, setShadeParse } from './facadepaint.js';

export { FW, FH };
export const FLOOR_V = FLOOR / FH;
// 화면 쪽 외관 색 읽기: '#rrggbb' 아닌 꼴은 THREE.Color 로 (facadepaint.js shade)
setShadeParse((s) => { const c = new THREE.Color(s); return [c.r, c.g, c.b]; });
// 각 띠의 v 범위 (텍스처는 아래가 v=0)
export const ROWS = {
  ground: [0, FLOOR / FH],
  typ: [FLOOR / FH, (FLOOR * 5) / FH],
  top: [(FLOOR * 5) / FH, (FLOOR * 6) / FH],
  para: [(FLOOR * 6) / FH, 1],
};

/*
  외관 항목
  wall      벽 색            mat    brick | tile | panel | stone | concrete | stucco | metal | plain
  joint     줄눈 색           win    punched | pair | ribbon | curtain | fins | grid | arch | round | slit | stagger | none
  ribs      stagger 창의 칸 네 쪽 경계 세로 골 색
  winW, winH  창 너비(칸 대비), 높이(층 대비)       split  창 하나를 나누는 세로 창살 수
  glass     [위, 아래] 유리 색                       frame  창틀 색
  sill      창 아래 띠 색      lintel  창 위 띠 색     band  층 사이 띠 색
  apron     낱개 창 바로 밑 판 색 (apronH 창 높이 대비)
  spandrel  창 사이 벽 색 (ribbon, grid)             fin   세로 루버 색, fins 칸당 개수, finW 루버 굵기(px, 칸 128)
  ground    same | glass | pilotis | shop | solid | arcade | blank(창 없음)      groundWall  1층 벽 색   groundWinH  same 1층 창 높이(층 대비)
  top       same | glass | arch | none               parapet  옥상 난간 색 (없으면 벽 색)
  floor     층 높이(m)        bay  칸 너비(m)        roof  지붕 색      rough  거칠기
  ac        창 아래 실외기 확률   tint  건물마다 밝기 차이 (0.04 = ±4%)
  surround  창 둘레 판 색      piers  칸 경계 세로 날개 색 (pierW 굵기, groundPiers 1층까지)     gridPier  grid 창의 기둥 굵기
  glassBay  4칸 중 통유리로 채울 칸 번호 (bayGlass 유리 색)   accentBay, accent  색을 달리할 칸과 그 색
  boards    노출 콘크리트 거푸집 세로 무늬
  grooves   거푸집 판 사이 세로 홈 간격(px, 128px = 한 칸)
  groundCap 1층 위 끝 난간 띠 색 (1층 위 테라스의 돌 난간)
  topFloors 2 이면 맨 위 두 층을 꼭대기 층 줄로 (world.js)
  topFloor  맨 위층만 바꿀 항목 { wall, mat, win, winW, winH, split, ledge(창 밑 내민 선반 색), awning(창 위 천 차양 색) }
  parapetMat 난간 재료   coping 난간 위 금속 덮개 색   piersTop 세로 날개(piers)를 난간까지
  ground2   1층 위 둘째 층도 1층 벽(groundWall, groundMat)으로. 값은 그 층의 창 모양 (예: 'round'). 보통 층은 3층씩 되풀이
  blinds    유리창 안 블라인드·커튼 확률 (없으면 0.3)
  win 'pv'  건물 일체형 태양광판: 층마다 아래 판 한 줄, 가운데 유리 띠, 위 판 한 줄 (칸마다 두 장, pvFrame 틀 색)
*/
export const FACADES = {
  // --- 캠퍼스. 근거 사진: 위키미디어 공용 Category:University_of_Seoul, 학교 캠퍼스맵 건물 안내 사진
  // 붉은 벽돌 + 흰 창대 띠 + 가로로 긴 창 (경상관, 인문학관, 학생회관, 대강당)
  redbrick: {
    wall: '#8c4434', mat: 'brick', joint: '#b9a99a', win: 'ribbon', winW: 1, winH: 0.46, split: 3,
    glass: ['#3c4f60', '#8597a6'], frame: '#d9d6cf', sill: '#e4dfd4', lintel: '#d6d0c4', spandrel: null,
    ground: 'same', parapet: '#7d3c2f', roof: '#7a7c78', ac: 0.12, tint: 0.05,
  },
  // 짙은 붉은 벽돌 + 흰 창틀 낱개 창 (창공관)
  redbrickPunched: {
    wall: '#7e3d31', mat: 'brick', joint: '#a8968a', win: 'punched', winW: 0.62, winH: 0.46, split: 3,
    glass: ['#344757', '#7d909f'], frame: '#eceae4', sill: '#ddd6c9', ground: 'same', parapet: '#71372c',
    roof: '#80807a', ac: 0.12, tint: 0.04,
  },
  // 과학기술관: 붉은 벽돌, 흰 창틀 낱개 창, 1층은 유리와 석재 띠
  redbrickSci: {
    wall: '#9a4f3b', mat: 'brick', joint: '#c2ab98', win: 'punched', winW: 0.42, winH: 0.42, split: 2,
    glass: ['#2f4b4a', '#7aa39a'], frame: '#f0ede6', sill: '#e6e0d4', ground: 'glass', groundFrame: '#d8d2c4',
    lintel: '#ece7dc', vents: 'rgba(48,30,24,.78)', // 캠퍼스맵 14번 사진: 창 위 흰 상인방, 창 사이 세로 벽돌 환기 구멍 줄
    parapet: '#e2dccf', roof: '#6f8a5c', tint: 0.03,
  },
  // 배봉관: 붉은 벽돌, 흰 창틀, 꼭대기 층은 아치 창
  redbrickArch: {
    wall: '#7c3a2f', mat: 'brick', joint: '#a89485', win: 'punched', winW: 0.5, winH: 0.5, split: 2,
    glass: ['#3a4e60', '#90a5b6'], frame: '#f0ede6', sill: '#e8e3da', ground: 'same', top: 'arch',
    parapet: '#6f342a', roof: '#7c6a55', ac: 0.35, tint: 0.03, bay: 3.0,
  },
  // 자연과학관: 붉은 벽돌 + 큰 녹색 유리창
  redbrickGlass: {
    wall: '#96503f', mat: 'brick', joint: '#bba898', win: 'punched', winW: 0.66, winH: 0.56, split: 3,
    glass: ['#3f5a58', '#86a39c'], frame: '#3d4744', sill: '#8a4a3c', ground: 'same', parapet: '#7a4034',
    roof: '#7d6550', tint: 0.03,
  },
  // 대학본부: 2016년 사진(캠퍼스맵 7번 1, 2)은 황갈색 벽돌에 흰 창틀이었으나 외관 리모델링 뒤(사진 3, 2023년)
  // 주황빛 붉은 벽돌, 짙은 청회색 알루미늄 틀의 깊은 낱개 창 격자(창 밑 판 없음), 맨 위층은 하늘이 비치는 유리 상자
  redbrickHQ: {
    wall: '#ab573d', mat: 'brick', joint: '#c9a896', win: 'punched', winW: 0.62, winH: 0.54, split: 2,
    glass: ['#35597a', '#a9c3d8'], frame: '#4d5a66', surround: '#93492f', sill: null, ground: 'same', groundWinH: 0.8, groundFrame: '#55585a',
    top: 'glass', topFloors: 2, topFloor: { glass: ['#7f98ab', '#d3e0ea'], frame: '#8a98a3' }, fins: 0, parapet: '#93abbb', parapetMat: 'plain', coping: '#7d8a94', roof: '#8e7a5c', ac: 0, tint: 0.02,
    // 난간: 계단 앞·동문탑 갈림목 360도 사진(2023)과 뉴스레터 87호 사진에서 유리 상자가 지붕 끝까지 올라가 위에 가는 회색 테만 있다 (벽돌 띠 없음)
    // ground same + groundWinH: 뉴스레터 87호 사진에서 1층도 벽돌 벽에 낱개 창 (위층 창과 같은 너비, 키만 커서 층 높이 8할 남짓, 짙은 틀) — 물러난 유리 회랑이 아니다
    // topFloors 2: 같은 사진들에서 1층 위 벽돌 창 줄은 다섯, 그 위 유리 상자는 유리 두 줄(벽돌 층 두 개 높이 남짓) = 8층 가운데 7 ~ 8층이 유리
  },

  // 100주년 기념관 가동: 창이 거의 없는 붉은 벽돌 상자
  redbrickBlock: {
    wall: '#a24f3a', mat: 'brick', joint: '#c9ae98', win: 'punched', winW: 0.2, winH: 0.36, split: 1,
    glass: ['#262e36', '#5d6a76'], frame: '#4a2e24', ground: 'glass', groundFrame: '#3c4146',
    parapet: '#a24f3a', roof: '#8a5a48', tint: 0.01, bay: 4.5,
  },
  // 100주년 기념관 나동: 위키미디어 '100주년기념관.jpg'(2026) 확대: 밝은 회색 틀의 짙은 네모 태양광판 두 줄과 유리창 한 줄이 되풀이(한 층 약 4.4m, 옆 회색 동과 같은 높이), 1층 유리
  darkCurtain: {
    wall: '#2f3337', mat: 'plain', win: 'pv', split: 4, bay: 2.7, top: 'pv', blinds: 0,
    glass: ['#1f2a33', '#5d7182'], frame: '#3a3f44', band: '#8f9498', pvFrame: '#8f9498', ground: 'glass', groundFrame: '#25282b',
    parapet: '#3a3e42', roof: '#55595c', tint: 0.01,
  },
  // 100주년 기념관 다동, 받침: 밝은 회색 패널 + 작은 낱개 창
  greyPunched: {
    wall: '#b9bbbb', mat: 'panel', joint: '#a3a5a5', tileW: 40, tileH: 32, win: 'punched', winW: 0.3, winH: 0.3, split: 1,
    glass: ['#22282e', '#525d68'], frame: '#2f3337', ground: 'glass', groundFrame: '#3e4246',
    parapet: '#c0c2c2', roof: '#6d8a5c', tint: 0.01, bay: 3.0,
  },
  // 100주년 기념관 나동 동쪽 끝: 중간 회색 석재 판 상자 (창은 building_overrides 의 windows 로)
  greyStone: {
    wall: '#9a9996', mat: 'stone', joint: '#8a8986', tileW: 44, tileH: 30, win: 'none', ground: 'same',
    glass: ['#4f5d60', '#aebdb8'], frame: '#2b2e30', parapet: '#9a9996', parapetMat: 'stone', roof: '#8d8f90', tint: 0.01, bay: 3.4,
  },
  // 옛 단층 벽돌 건물 (경농관 1937, 박물관): 짙은 벽돌, 좁고 긴 창, 회색 금속(티타늄 아연) 박공지붕
  oldbrick: {
    wall: '#6e4234', mat: 'brick', joint: '#9a8a7c', win: 'punched', winW: 0.3, winH: 0.62, split: 1,
    glass: ['#2c3640', '#6a7a86'], frame: '#e6e1d6', sill: '#cfc6b6', ground: 'same', parapet: '#6e4234',
    roof: '#5a5f64', roofType: 'gable', floor: 4.6, tint: 0.04, bay: 3.0,
  },
  // 자작마루: 흰 회벽, 아치 창, 박공지붕
  stucco: {
    wall: '#ece6d8', mat: 'stucco', win: 'arch', winW: 0.4, winH: 0.58, split: 1,
    glass: ['#3b4650', '#7b8a95'], frame: '#8a7f70', ground: 'same', parapet: '#e4ddcd',
    roof: '#5a5f63', roofType: 'gable', floor: 5.5, tint: 0.02,
  },
  // 중앙도서관: 2016~2019 외관 리모델링으로 붉은 벽돌 (캠퍼스맵 21번 2025년 사진. 그 전의 베이지 타일, 둥근 기둥은 없어졌다).
  // 짙은 회색 틀의 가로로 긴 창, 칸 사이 벽돌 기둥 (옛 열주 자리)
  redbrickLib: {
    wall: '#9b513f', mat: 'brick', joint: '#c2a493', win: 'punched', winW: 0.72, winH: 0.44, split: 3,
    glass: ['#34516c', '#98b6cf'], frame: '#3b4147', sill: null, piers: '#a45946', pierW: 12,
    ground: 'same', parapet: '#954e3d', roof: '#c9c6be', tint: 0.02,
  },
  // 건설공학관 (캠퍼스맵 3번 사진, 위키미디어 공용 2011): 큰 베이지 석재 타일(줄눈이 조금 짙다), 청록 유리,
  // 칸마다 튀어나온 세로 기둥 사이에 두 짝 창, 1층도 같은 타일 벽 (출입구만 갈색 상자 캐노피)
  tileBeige: {
    wall: '#cbbfa8', mat: 'tile', joint: '#ada08a', tileW: 60, tileH: 30, win: 'punched', winW: 0.5, winH: 0.52, split: 2,
    glass: ['#2f6a70', '#93c9c8'], frame: '#a3a7a4', sill: null, piers: '#d6cbb5', pierW: 14,
    ground: 'same', groundFrame: '#5b4b48', parapet: '#c4b8a1', roof: '#86705c', tint: 0.03,
  },
  // 21세기관: 베이지 석재 타일 + 깊은 창틀 + 청회색 세로 날개
  beigeFins: {
    wall: '#dccdab', mat: 'tile', joint: '#cbbb98', tileW: 32, tileH: 32, win: 'punched', winW: 0.56, winH: 0.5, split: 2,
    glass: ['#2c4f5c', '#7fb0bb'], frame: '#53616b', surround: '#cfbf9c', piers: '#6f8ea6', pierW: 12,
    ground: 'glass', groundFrame: '#7d7568', parapet: '#d5c6a4', roof: '#5f6266', tint: 0.02,
  },
  // 전농관(1974): 흰 콘크리트 격자 속 깊은 창, 1층은 네모 기둥 열주. 캠퍼스맵 1번 사진 2(2025-05): 파란 창틀, 밝은 유리, 창 밑 회베이지 돌 판
  whiteFrame: {
    wall: '#e6e3dc', mat: 'concrete', win: 'grid', winW: 0.82, winH: 0.62, split: 2, gridPier: 14,
    glass: ['#4f6f8f', '#b4cadb'], frame: '#2d62a3', spandrel: '#bdb5a8', ground: 'arcade',
    parapet: '#ebe6de', roof: '#d9d6d0', tint: 0.02,
  },
  // 조형관: 노출 콘크리트, 깊은 창 상자 격자, 실외기
  concreteGrid: {
    wall: '#b3b1a9', mat: 'concrete', win: 'grid', winW: 0.5, winH: 0.5, split: 2, gridPier: 22,
    glass: ['#2e3a46', '#66788a'], frame: '#6d6f6c', spandrel: '#aaa8a0', ground: 'same',
    parapet: '#b0aea6', roof: '#c9c7c0', ac: 0.4, tint: 0.03,
  },
  // 법학관: 거푸집 무늬 짙은 노출 콘크리트 + 좁은 세로 창, 1층은 유리
  concreteBoard: {
    wall: '#8e8c85', mat: 'concrete', boards: true, win: 'slit', winW: 0.3, winH: 0.6, split: 1,
    glass: ['#26303a', '#5d7080'], frame: '#4d4b46', ground: 'glass', groundFrame: '#55534e',
    parapet: '#6f6d67', roof: '#5f7356', tint: 0.02,
  },
  // 정보기술관: 은회색 금속 패널 + 둘씩 묶인 낱개 창, 1층 유리
  metalSilver: {
    wall: '#c3c9d0', mat: 'panel', joint: '#a9b0b9', tileW: 64, tileH: 42, win: 'stagger', winH: 0.44, ribs: '#dfe3e8',
    glass: ['#4a8189', '#a9d3d6'], frame: '#6a7682', ground: 'glass', groundFrame: '#55606b',
    parapet: '#cdd2d8', roof: '#8d939a', tint: 0.02,
  },
  // 창의혁신관: 흰 타일, 낱개 창 밑에 회색 타일 판. 위키미디어 2026-05-28 사진(남쪽 면): 창이 칸 너비의 6할쯤으로 옆으로 길고(너비:높이 ≈ 1.2),
  //   창 바로 밑에 창 높이 절반쯤의 회색 판 (전에는 창 둘레 판에 좁은 네모 창)
  panelGrey: {
    wall: '#e3e1db', mat: 'tile', joint: '#d2d0ca', tileW: 32, tileH: 32, win: 'punched', winW: 0.6, winH: 0.46, split: 2,
    glass: ['#34495c', '#8399ac'], frame: '#4d5258', apron: '#a5a7a8', apronH: 0.5, ground: 'solid', groundWall: '#cbb68c', groundMat: 'panel',
    parapet: '#d8d6d0', roof: '#9a9c9c', tint: 0.02,
  },
  // 시대융합관(2023): 유리 커튼월 앞에 흰 세로 루버
  finsWhite: {
    wall: '#e9e9e4', mat: 'plain', win: 'fins', fins: 6, finW: 10, fin: '#f8f8f4',
    glass: ['#5d9cbc', '#c2e3f0'], frame: '#a9b3b8', band: '#e4e6e5', ground: 'arcade', groundFrame: '#4e5759', // 1층: 짙은 유리가 안으로 물러나 흰 기둥이 드러난다 (위키미디어 2026 사진)
    parapet: '#efefea', roof: '#6c7074', tint: 0.01, bay: 3.6,
  },
  // 새 음악관(2016): 짙은 회색 석재 + 맨 위층은 세로 루버 유리
  darkStone: {
    wall: '#6b6e71', mat: 'stone', joint: '#5c5f62', tileW: 40, tileH: 32, win: 'punched', winW: 0.3, winH: 0.32, split: 1,
    glass: ['#22303b', '#52687a'], frame: '#3a3d40', ground: 'glass', groundFrame: '#3a3d40', top: 'glass', fin: '#d8dcdc', fins: 5,
    parapet: '#4a4d50', roof: '#4f5356', tint: 0.01,
  },
  // 시대인재관 (캠퍼스맵 13번 2026년 사진): 붉은 벽돌 몸통에 짙은 틀의 두 짝 창, 맨 위층은 베이지 벽에 넓은 여러 칸 창(밑에 내민 선반),
  // 칸 사이 흰 세로 기둥이 난간 위까지, 베이지 난간에 초록 금속 덮개
  sidaeBrick: {
    wall: '#8a4537', mat: 'brick', joint: '#b39d8e', win: 'pair', winW: 0.36, winH: 0.5, split: 2,
    glass: ['#33444d', '#a3b5bc'], frame: '#2c2d2f', sill: null, ground: 'same',
    topFloor: { wall: '#d6c7ab', mat: 'stucco', win: 'punched', winW: 0.74, winH: 0.6, split: 4, ledge: '#c9bba1' },
    piers: '#ebe8e1', pierW: 12, piersTop: true, parapet: '#d6c7ab', parapetMat: 'stucco', coping: '#3f9a76',
    roof: '#cfd1ce', tint: 0.02, bay: 6.4,
  },
  // 학생회관 북서쪽 동 (캠퍼스맵 12번 사진 1): 적갈색 세로 판 외장, 회색 틀의 큰 창
  boardRed: {
    wall: '#a3624b', mat: 'panel', joint: '#7d4636', tileW: 7, tileH: 128, win: 'punched', winW: 0.6, winH: 0.56, split: 2,
    glass: ['#3b4d55', '#b7c8ce'], frame: '#aab4b8', ground: 'same', parapet: '#93563f', roof: '#9a9c98', tint: 0.02, bay: 4.0,
  },
  // 시대인재관 서쪽 끝 동과 계단탑 사이 (주출입구 위, Commons 2026-05-28 사진): 창 없는 붉은 벽돌(가는 세로창과 작은 창은 building_overrides 의 windows),
  // 4층부터 위는 베이지 회벽
  sidaeMid: {
    wall: '#8a4537', mat: 'brick', joint: '#b39d8e', win: 'none', ground: 'same', topFloor: { wall: '#d6c7ab', mat: 'stucco', win: 'none' },
    parapet: '#d6c7ab', parapetMat: 'stucco', coping: '#3f9a76', roof: '#cfd1ce', tint: 0.02, bay: 6.4,
  },
  // 시대인재관 서쪽 끝 동: 베이지 회벽, 작은 낱개 창
  sidaeEnd: {
    wall: '#d8c9ae', mat: 'stucco', win: 'punched', winW: 0.3, winH: 0.46, split: 2,
    glass: ['#33444d', '#a3b5bc'], frame: '#2c2d2f', ground: 'same', parapet: '#d8c9ae', parapetMat: 'stucco', roof: '#c9cbc8', tint: 0.02, bay: 4.2,
  },
  // 시대인재관 계단탑: 노란 베이지 벽, 짙은 틀의 여러 칸 큰 창, 1층과 맨 위는 민벽, 초록 덮개
  sidaeTower: {
    wall: '#d4bf8c', mat: 'stucco', win: 'punched', winW: 0.86, winH: 0.66, split: 3,
    glass: ['#33444d', '#a3b5bc'], frame: '#2c2d2f', ground: 'blank', top: 'none', parapet: '#d4bf8c', parapetMat: 'stucco', coping: '#3f9a76',
    roof: '#7fa891', tint: 0.01, bay: 2.2,
  },
  // 미디어관: 회색 콘크리트 + 유리 커튼월 띠
  concreteGlass: {
    wall: '#8e908f', mat: 'concrete', win: 'curtain', split: 3,
    glass: ['#4a5c74', '#a6b8cc'], frame: '#6b737a', band: '#7e8285', ground: 'solid', groundWall: '#9a9b99',
    parapet: '#8a8c8b', roof: '#8c8e8d', tint: 0.02,
  },
  // 미래관 탑: 흰 석재 면에 작은 네모 창이 듬성듬성 (캠퍼스맵 33번 사진 1~3). 남쪽 유리 커튼월과 서쪽 큰 창은 building_overrides 의 windows
  stoneGrid: {
    wall: '#dcdad4', mat: 'stone', joint: '#c9c6bf', tileW: 32, tileH: 32, win: 'pair', winW: 0.22, winH: 0.16, split: 1,
    glass: ['#2b4f55', '#7aa9ab'], frame: '#8f8c86',
    ground: 'same', parapet: '#e2e0da', roof: '#cfccc4', tint: 0.01,
  },
  // 웰니스센터: 유리 커튼월 + 흰 패널 (반쯤 땅에 묻힌 체육관, 옥상 정원)
  curtain: {
    wall: '#e6e8e6', mat: 'panel', joint: '#cfd2d0', tileW: 64, tileH: 64, win: 'curtain', split: 3,
    glass: ['#4d6b78', '#a9c4cc'], frame: '#c9cfd1', band: '#e3e6e4', ground: 'glass', groundFrame: '#b5bcbf',
    parapet: '#e9ebe9', roof: '#6d8a5c', tint: 0.01,
  },
  // 창고, 실험동: 금속 골판 + 작은 창
  shed: {
    wall: '#c3c6c4', mat: 'metal', win: 'punched', winW: 0.3, winH: 0.25, split: 1,
    glass: ['#3b4650', '#7b8a95'], frame: '#8a8f92', ground: 'solid', groundWall: '#a9acaa',
    parapet: '#b9bcba', roof: '#5f7d9c', tint: 0.03, floor: 4.5,
  },
  // 생활관(2006): 주황빛 벽돌에 흰 네모 틀 속 둥근 창, 아래는 흰 화강석
  dorm: {
    wall: '#b8694b', mat: 'brick', joint: '#d8c2b0', win: 'round', winW: 0.42, winH: 0.42, split: 1,
    glass: ['#3f6a72', '#8fc0c4'], frame: '#f2f0ea', surround: '#f2f0ea', ground: 'solid', groundWall: '#dcdedb', groundMat: 'stone', ground2: 'round',
    parapet: '#e6e6e2', roof: '#8d8a84', tint: 0.02, bay: 2.8,
  },
  // 생활관 8층 동 서쪽 끝(계단 유리 띠 서쪽): 같은 벽돌에 흰 틀 네모 창, 창 밑 흰 판 (캠퍼스맵 22번 사진 2: 띠 서쪽 열 칸)
  dormRect: {
    wall: '#b8694b', mat: 'brick', joint: '#d8c2b0', win: 'punched', winW: 0.46, winH: 0.42, split: 2,
    glass: ['#3f6a72', '#8fc0c4'], frame: '#f2f0ea', apron: '#ecebe6', apronH: 0.22, ground: 'solid', groundWall: '#dcdedb', groundMat: 'stone', ground2: 'round',
    parapet: '#e6e6e2', roof: '#8d8a84', tint: 0.02, bay: 3.0,
  },
  // 생활관 둥근 로비와 동쪽 날개(2층): 흰 화강석, 진한 틀의 네모 창 (캠퍼스맵 22번 사진 안뜰 쪽)
  dormWhite: {
    wall: '#dfe0dc', mat: 'stone', joint: '#c9cbc6', tileW: 48, tileH: 30, win: 'punched', winW: 0.56, winH: 0.5, split: 2,
    glass: ['#3f6a72', '#8fc0c4'], frame: '#5d6563', sill: '#eceeea', ground: 'same',
    parapet: '#e9eae6', roof: '#c9c9c4', tint: 0.02, bay: 3.2,
  },
  // 생활관 둥근 로비(2층): 흰 화강석 곡면 벽에 층마다 좁고 긴 세로 창 한 줄, 창 밑 작은 환기구 (캠퍼스맵 22번 사진 2: 칸 약 2.7m, 창 폭 약 0.4m)
  dormSlit: {
    wall: '#dfe0dc', mat: 'stone', joint: '#c9cbc6', tileW: 48, tileH: 30, win: 'slit', winW: 0.17, winH: 0.6, split: 1,
    glass: ['#3f6a72', '#8fc0c4'], frame: '#c3c6c2', apron: '#a3a6a4', apronH: 0.15, ground: 'same',
    parapet: '#e9eae6', roof: '#c9c9c4', tint: 0.02, bay: 2.7,
  },
  // 국제학사: 크림색 패널 + 적갈색 판, 낱개 창, 낮은 경사 회색 금속 지붕
  dormPanel: {
    wall: '#e6dcc4', mat: 'panel', joint: '#d4c9b0', tileW: 64, tileH: 64, win: 'punched', winW: 0.5, winH: 0.5, split: 2,
    glass: ['#3a4c5c', '#8698a8'], frame: '#8e8070', accentBay: 2, accent: '#8a4c38', sill: '#cfc4ad',
    ground: 'same', parapet: '#d9cfb6', roof: '#7d8288', roofType: 'gable', tint: 0.02,
  },
  // 베이지 석재 (사진 없는 건물)
  stone: {
    wall: '#c9b796', mat: 'stone', joint: '#b8a684', tileW: 42, tileH: 32, win: 'punched', winW: 0.56, winH: 0.52, split: 2,
    glass: ['#334c62', '#7d98ad'], frame: '#6a5b48', sill: '#ddd0b6', ground: 'same',
    parapet: '#c0ad8b', roof: '#8a857c', tint: 0.04,
  },
  // 사진 없는 근래 건물의 기본값: 밝은 패널 + 넓은 창
  modern: {
    wall: '#d6d3cc', mat: 'panel', joint: '#c2bfb8', tileW: 64, tileH: 64, win: 'punched', winW: 0.74, winH: 0.56, split: 3,
    glass: ['#3b5e7d', '#9dbad1'], frame: '#4a525c', band: '#c4c1ba', ground: 'glass', groundFrame: '#4a525c',
    parapet: '#dcd9d2', roof: '#8f918f', tint: 0.04,
  },

  // --- 캠퍼스 밖 동네
  villa: {
    wall: '#d8cdb8', mat: 'stucco', win: 'punched', winW: 0.42, winH: 0.46, split: 2,
    glass: ['#3a4a58', '#7d8b96'], frame: '#8a8a88', sill: '#c9bfa9', ground: 'pilotis', parapet: '#cfc3ad',
    roof: '#8c8f8a', floor: 3.0, ac: 0.25, tint: 0.08,
  },
  villaB: {
    wall: '#a96a52', mat: 'brick', joint: '#c8b8a6', win: 'punched', winW: 0.4, winH: 0.46, split: 2,
    glass: ['#34434f', '#76858f'], frame: '#d9d4c8', sill: '#d4ccbd', ground: 'pilotis', parapet: '#9a5f49',
    roof: '#868a86', floor: 3.0, ac: 0.25, tint: 0.08,
  },
  villaC: {
    wall: '#e6e2da', mat: 'tile', joint: '#d6d1c8', tileW: 32, tileH: 16, win: 'punched', winW: 0.46, winH: 0.46, split: 2,
    glass: ['#3a4a58', '#7d8b96'], frame: '#6f7377', ground: 'same', parapet: '#dcd7cd',
    roof: '#7f8c86', floor: 3.0, ac: 0.3, tint: 0.06,
  },
  // 1~2층 단독주택 (수치지형도 일반주택): 1층도 창 (빌라의 필로티 주차장 없이)
  houseA: {
    wall: '#9c5c47', mat: 'brick', joint: '#c2b2a0', win: 'punched', winW: 0.36, winH: 0.44, split: 2,
    glass: ['#34434f', '#76858f'], frame: '#d3cec3', sill: '#cfc6b6', ground: 'same', parapet: '#8e5341',
    roof: '#7f837e', floor: 3.0, ac: 0.2, tint: 0.09,
  },
  houseB: {
    wall: '#cbbda4', mat: 'stucco', win: 'punched', winW: 0.38, winH: 0.44, split: 2,
    glass: ['#3a4a58', '#7d8b96'], frame: '#76716a', sill: '#bfb29a', ground: 'same', parapet: '#c0b298',
    roof: '#878985', floor: 3.0, ac: 0.2, tint: 0.09,
  },
  apt: {
    wall: '#ece9e2', mat: 'plain', win: 'ribbon', winW: 1, winH: 0.5, split: 3,
    glass: ['#40566a', '#8ea3b4'], frame: '#b5b2aa', sill: '#d7d3ca', ground: 'same', parapet: '#e2dfd8',
    roof: '#8a8d8a', floor: 3.0, tint: 0.04,
  },
  comm: {
    wall: '#b8bcc0', mat: 'panel', joint: '#a6aaae', tileW: 64, tileH: 48, win: 'punched', winW: 0.8, winH: 0.58, split: 2,
    glass: ['#30475c', '#88a5bb'], frame: '#5d646b', ground: 'shop', parapet: '#aeb2b6',
    roof: '#7f8285', floor: 3.2, tint: 0.06,
  },
};
// 동네 빌라·단독주택 평지붕 색: V-World 항공사진(회기동 망우로10길 둘레, 전농동 골목)을 눈으로 본 대강의 비율로 고른 다섯 색.
// 사진에서 색을 뽑지 않았고 건물마다 맞추지도 않는다 (건물 번호로 고르게 섞는다). 밝은 회색 콘크리트가 가장 많고, 다음이 초록 방수 칠,
// 짙은 회색, 파란 칠, 붉은 갈색 칠 순. 박공 지붕과 캠퍼스 건물은 그대로
const TOWN_ROOFS = [['#b0b1ac', 35], ['#4e8b6b', 25], ['#868783', 20], ['#4f7da5', 12], ['#93594a', 8]];
for (const k of ['villa', 'villaB', 'villaC', 'houseA', 'houseB']) FACADES[k].roofMix = true;
export function townRoof(b, S, roofType) {
  if (b.campus || !S || !S.roofMix || roofType !== 'flat' || b.facade?.roof) return null;
  let h = b.id ? b.id % 4294967296 : Math.round((b.c?.[0] || 0) * 10) * 7919 + Math.round((b.c?.[1] || 0) * 10);
  h = Math.imul((h ^ (h >>> 16)) >>> 0, 0x45d9f3b) >>> 0; h = Math.imul((h ^ (h >>> 16)) >>> 0, 0x45d9f3b) >>> 0; h = (h ^ (h >>> 16)) >>> 0;
  let u = (h % 1000) / 10;
  for (const [c, w] of TOWN_ROOFS) if ((u -= w) < 0) return c;
  return TOWN_ROOFS[0][0];
}
// 1층에 가게가 든 동네 건물 (signs.js 가 OSM 가게 점으로 정한다): 같은 외관에 1층만 상가 유리와 간판 띠
for (const k of ['villa', 'villaB', 'villaC', 'houseA', 'houseB', 'apt']) FACADES[k + 'Shop'] = { ...FACADES[k], ground: 'shop' };

export function paintFacade(spec, seed, scale = 1) {
  // 밤 창문 그림은 흐릿해도 되므로 절반 크기
  const c = document.createElement('canvas'); c.width = FW * scale; c.height = FH * scale;
  const e = document.createElement('canvas'); e.width = FW * scale / 2; e.height = FH * scale / 2;
  const mk = (cv) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const map = mk(c), em = mk(e);
  // 그림 일꾼이 같은 붓질(facadepaint.js)로 그린다. 일꾼을 못 쓰면 여기서 바로 그린다
  paintJob('facade', { spec, seed, scale }, [c, e], [map, em], () => drawFacade(c.getContext('2d'), e.getContext('2d'), spec, seed, scale));
  return { map, em };
}
