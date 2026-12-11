// 건물 외관 그리기.
// 외관 하나는 캔버스 한 장(가로 4칸 x 세로: 옥상 난간, 꼭대기 층, 보통 층 4개, 1층)에 그린다.
// world.js 가 벽을 층별로 잘라 이 띠들에 맞춰 붙인다.
// 캠퍼스 건물 외관은 위키미디어 공용의 사진(CC BY-SA)과 항공사진을 보고 색과 창 모양을 정했다.
// 사진 자체는 쓰지 않고, 벽 재료, 색, 창 배치만 따라 그린다.
import * as THREE from 'three';
import { CanvasRec, replayCanvas } from './canvasrec.js';
import { paintJob } from './paintjobs.js';

const BAY = 128, FLOOR = 128, PARA = 32;
export const FW = BAY * 4, FH = PARA + FLOOR * 6, FLOOR_V = FLOOR / FH;
// 각 띠의 v 범위 (텍스처는 아래가 v=0)
export const ROWS = {
  ground: [0, FLOOR / FH],
  typ: [FLOOR / FH, (FLOOR * 5) / FH],
  top: [(FLOOR * 5) / FH, (FLOOR * 6) / FH],
  para: [(FLOOR * 6) / FH, 1],
};
const Y = { para: 0, top: PARA, typ: PARA + FLOOR, ground: PARA + FLOOR * 5 }; // 캔버스 y (위가 0)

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

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// 바탕 색은 한 번만 읽어 둔다 (벽돌 한 장마다 부른다: 색 글 읽기와 sRGB 바꾸기가 반이었다. 읽은 값을 복사해 쓰니 값은 같다)
const SHADE_BASE = new Map(), SHADE_T = new THREE.Color(), SHADE_WHITE = new THREE.Color(1, 1, 1);
function shade(hex, k) {
  let b = SHADE_BASE.get(hex);
  if (!b) { b = new THREE.Color(hex); SHADE_BASE.set(hex, b); }
  const c = SHADE_T.copy(b);
  if (k >= 0) c.lerp(SHADE_WHITE, k); else c.multiplyScalar(1 + k);
  return '#' + c.getHexString();
}

// ---------------------------------------------------------------- 벽 재료
function paintMaterial(g, r, o, mat, base, x, y, w, h) {
  g.fillStyle = base; g.fillRect(x, y, w, h);
  const jitter = (a) => `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * a})`;
  if (mat === 'brick') {
    const bw = 12, bh = 5;
    g.fillStyle = o.joint || 'rgba(220,210,200,.5)'; g.globalAlpha = 0.55; g.fillRect(x, y, w, h); g.globalAlpha = 1;
    for (let yy = y, row = 0; yy < y + h; yy += bh, row++) {
      for (let xx = x - (row % 2 ? bw / 2 : 0); xx < x + w; xx += bw) {
        const k = (r() - 0.5) * 0.16;
        g.fillStyle = shade(base, k);
        g.fillRect(Math.max(x, xx), yy, Math.min(bw - 1, x + w - xx, xx + bw - 1 - x), bh - 1);
      }
    }
  } else if (mat === 'tile' || mat === 'panel' || mat === 'stone') {
    const tw = o.tileW || 32, th = o.tileH || 24, va = mat === 'stone' ? 0.1 : mat === 'tile' ? 0.06 : 0.035;
    for (let yy = y, row = 0; yy < y + h; yy += th, row++) {
      const off = mat === 'stone' && row % 2 ? tw / 2 : 0;
      for (let xx = x - off; xx < x + w; xx += tw) {
        g.fillStyle = shade(base, (r() - 0.5) * va);
        g.fillRect(Math.max(x, xx), yy, Math.min(tw, x + w - xx), Math.min(th, y + h - yy));
      }
    }
    g.fillStyle = o.joint || shade(base, -0.12);
    for (let yy = y; yy < y + h; yy += th) g.fillRect(x, yy, w, 1);
    for (let yy = y, row = 0; yy < y + h; yy += th, row++) {
      const off = mat === 'stone' && row % 2 ? tw / 2 : 0;
      for (let xx = x - off; xx < x + w; xx += tw) if (xx >= x) g.fillRect(xx, yy, 1, Math.min(th, y + h - yy));
    }
  } else if (mat === 'concrete') {
    for (let i = 0; i < w * h / 60; i++) { g.fillStyle = jitter(0.07); g.fillRect(x + r() * w, y + r() * h, 2 + r() * 6, 1 + r() * 3); }
    g.fillStyle = 'rgba(0,0,0,.06)';
    for (let yy = y; yy < y + h; yy += 32) g.fillRect(x, yy, w, 1);
    for (let xx = x; xx < x + w; xx += 64) g.fillRect(xx, y, 1, h);
    g.fillStyle = 'rgba(0,0,0,.12)';
    for (let yy = y + 8; yy < y + h; yy += 16) for (let xx = x + 10; xx < x + w; xx += 21) g.fillRect(xx, yy, 1.5, 1.5);
    if (o.boards) for (let xx = x; xx < x + w; xx += 5) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.06})`; g.fillRect(xx, y, 2 + r() * 3, h); }
    // grooves: 거푸집 판 사이 세로 홈 (px 간격, 법학관 사진: 0.6m 쯤마다 또렷한 세로 줄)
    if (o.grooves) { g.fillStyle = 'rgba(0,0,0,.2)'; for (let xx = x + o.grooves / 2; xx < x + w; xx += o.grooves) g.fillRect(xx, y, 1.5, h); }
  } else if (mat === 'stucco') {
    for (let i = 0; i < w * h / 40; i++) { g.fillStyle = jitter(0.05); g.fillRect(x + r() * w, y + r() * h, 1 + r() * 3, 1 + r() * 2); }
  } else if (mat === 'metal') {
    for (let xx = x; xx < x + w; xx += 6) {
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(xx, y, 2, h);
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(xx + 3, y, 1, h);
    }
  }
  // 빗물 얼룩 약간
  if (mat !== 'plain') for (let i = 0; i < w / 40; i++) {
    const sx = x + r() * w, grd = g.createLinearGradient(0, y, 0, y + h);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.05)');
    g.fillStyle = grd; g.fillRect(sx, y, 3 + r() * 8, h);
  }
}

// ---------------------------------------------------------------- 유리
function glassRect(g, ge, r, o, x, y, w, h, litP, split = 1, frame = o.frame) {
  const grd = g.createLinearGradient(x, y, x + w * 0.3, y + h);
  grd.addColorStop(0, o.glass[1]); grd.addColorStop(0.55, o.glass[0]); grd.addColorStop(1, shade(o.glass[0], -0.15));
  g.fillStyle = grd; g.fillRect(x, y, w, h);
  // 하늘 반사
  g.fillStyle = 'rgba(255,255,255,.07)';
  g.beginPath(); g.moveTo(x + w * 0.15, y); g.lineTo(x + w * 0.45, y); g.lineTo(x + w * 0.2, y + h); g.lineTo(x, y + h); g.lineTo(x, y + h * 0.6); g.fill();
  const seg = w / split;
  for (let s = 0; s < split; s++) {
    const sx = x + s * seg;
    // 블라인드, 커튼
    if (r() < (o.blinds ?? 0.3)) { g.fillStyle = r() < 0.5 ? 'rgba(230,226,214,.55)' : 'rgba(200,205,210,.45)'; g.fillRect(sx + 1, y + 1, seg - 2, h * (0.2 + r() * 0.5)); }
    if (r() < litP) {
      ge.fillStyle = r() < 0.75 ? '#ffd9a0' : '#d6ebff';
      ge.fillRect(sx + 1, y + 1, seg - 2, h - 2);
    }
  }
  g.fillStyle = frame;
  for (let s = 1; s < split; s++) g.fillRect(x + s * seg - 1.5, y, 3, h);
  if (o.panes) { // panes { cols, rows, top, topCols, topRows }: 창살 격자 (top 위 칸 높이 비율, 그 밑 굵은 가로대)
    const P = o.panes, ht = h * (P.top || 0);
    const grid = (y0, hh, c, n) => { for (let k = 1; k < c; k++) g.fillRect(x + k * w / c - 1, y0, 2, hh); for (let k = 1; k < n; k++) g.fillRect(x, y0 + k * hh / n - 1, w, 2); };
    if (ht) { grid(y, ht, P.topCols || 2, P.topRows || 2); g.fillRect(x, y + ht - 3, w, 6); }
    grid(y + ht, h - ht, P.cols || 4, P.rows || 4);
  }
  g.strokeStyle = frame; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  // 안쪽 그림자(깊이)
  g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 3, y + 3, w - 6, 3); g.fillRect(x + 3, y + 3, 3, h - 6);
}

function archPath(g, x, y, w, h) {
  const rr = w / 2;
  g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + rr); g.arc(x + rr, y + rr, rr, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath();
}

function acUnit(g, x, y) {
  g.fillStyle = '#d5d6d2'; g.fillRect(x, y, 18, 12);
  g.fillStyle = '#9a9c98'; g.beginPath(); g.arc(x + 11, y + 6, 4, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + 12, 18, 2);
}

// ---------------------------------------------------------------- 층 하나
function paintFloor(g, ge, r, o, y0, kind) {
  const W = FW, F = FLOOR;
  const win = kind === 'top' && o.top && o.top !== 'same' ? o.top : o.win;
  if (kind === 'top' && win === 'glass') return paintGlassFloor(g, ge, r, o, y0, (o.fins ?? 5) > 0);
  if (win === 'none') return;
  const litP = 0.17; // 저녁에 불 켜진 창 비율 (사용자: 실제는 많이 안 켜져 있다)
  const wh = F * (o.winH ?? 0.5), wy = y0 + (F - wh) * 0.42;
  if (win === 'punched' || win === 'pair' || win === 'arch' || win === 'round' || win === 'slit') {
    const per = win === 'pair' ? 2 : win === 'slit' ? (o.split || 4) : 1;
    for (let b = 0; b < 4; b++) {
      const bx = b * BAY, cellW = BAY / per;
      if (o.accentBay === b && o.accent) paintMaterial(g, r, o, 'panel', o.accent, bx, y0, BAY, F);
      for (let k = 0; k < per; k++) {
        const ww = win === 'slit' ? cellW * 0.42 * (o.winW ?? 1) * 2 : cellW * (o.winW ?? 0.5) * (win === 'pair' ? 1.6 : 1);
        const wx = bx + k * cellW + (cellW - Math.min(ww, cellW - 4)) / 2, w2 = Math.min(ww, cellW - 4);
        if (win === 'round') {
          const rr = Math.min(w2, wh) / 2, cx = wx + w2 / 2, cy = wy + wh / 2;
          // 둘레 판(surround)은 네모 판에 둥근 창, 판 아래쪽에 환기구 (생활관 사진)
          if (o.surround) { const sq = rr + 11; g.fillStyle = o.surround; g.fillRect(cx - sq, cy - sq, sq * 2, sq * 2 + 12); }
          g.fillStyle = 'rgba(70,72,74,.7)'; g.fillRect(cx - rr * 0.7, cy + rr + 8, rr * 1.4, 6);
          g.fillStyle = o.frame; g.beginPath(); g.arc(cx, cy, rr + 3, 0, Math.PI * 2); g.fill();
          g.save(); g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.clip();
          glassRect(g, ge, r, o, cx - rr, cy - rr, rr * 2, rr * 2, litP, 1, 'rgba(0,0,0,0)'); g.restore();
          continue;
        }
        if (o.surround) { g.fillStyle = o.surround; g.fillRect(wx - 9, wy - 8, w2 + 18, wh + 16); }
        if (win === 'arch') {
          const ah = wh * 1.1;
          g.fillStyle = o.frame; archPath(g, wx - 3, wy - 3 - wh * 0.1, w2 + 6, ah + 6); g.fill();
          g.save(); archPath(g, wx, wy - wh * 0.1, w2, ah); g.clip();
          glassRect(g, ge, r, o, wx, wy - wh * 0.1, w2, ah, litP, o.split || 1); g.restore();
        } else {
          glassRect(g, ge, r, o, wx, wy, w2, wh, litP, win === 'slit' ? 1 : (o.split || 1));
        }
        if (o.apron) { g.fillStyle = o.apron; g.fillRect(wx, wy + wh, w2, wh * (o.apronH ?? 0.3)); }
        if (o.sill) { g.fillStyle = o.sill; g.fillRect(wx - 4, wy + wh, w2 + 8, 5); }
        // lintel: 창 위 돌 상인방 (창보다 조금 넓은 밝은 띠와 밑 그늘), vents: 칸 경계(창 사이)에 세로로 늘어선 작은 환기 구멍 두 줄
        if (o.lintel && win !== 'arch') { g.fillStyle = o.lintel; g.fillRect(wx - 5, wy - 11, w2 + 10, 8); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(wx - 5, wy - 3, w2 + 10, 2); }
        if (o.vents && k === 0) {
          g.fillStyle = o.vents;
          for (const vx of b === 0 ? [0, W] : [bx]) for (let yy = wy + 2; yy < wy + wh - 4; yy += 8) { g.fillRect(vx - 6, yy, 3, 5); g.fillRect(vx + 3, yy, 3, 5); }
        }
        if (o.awning) { // 창 위 천 차양 (정면에서 본 비스듬한 천: 위 밝은 선, 아래 그늘, 흰 글자 줄)
          const ax = wx - 8, aw = w2 + 16, ah = Math.min(30, wh * 0.48), ay = wy - ah * 0.4;
          g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(wx, ay + ah, w2, 7);
          g.fillStyle = o.awning; g.fillRect(ax, ay, aw, ah);
          g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(ax, ay, aw, 3);
          g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(ax, ay + ah - 3, aw, 3);
          g.fillStyle = 'rgba(240,240,240,.8)'; g.fillRect(ax + aw * 0.32, ay + ah * 0.45, aw * 0.36, 2);
        }
        if (o.ac && kind !== 'ground' && r() < o.ac) acUnit(g, wx + w2 / 2 - 9 + (r() - 0.5) * 20, wy + wh + 7);
      }
    }
  } else if (win === 'stagger') {
    // 정보기술관 (캠퍼스맵 19번 사진): 칸을 네 쪽으로 나눠 한두세 쪽을 이은 창, 층마다 자리가 엇갈린다. 쪽 경계마다 세로 골(ribs)
    const S4 = BAY / 4;
    if (o.ribs) for (let x = 0; x < W; x += S4) { g.fillStyle = o.ribs; g.fillRect(x - 1, y0, 3, F); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + 2, y0, 2, F); }
    for (let b = 0; b < 4; b++) {
      const n = r() < 0.55 ? 2 : r() < 0.78 ? 3 : 1, s0 = Math.floor(r() * (5 - n)), x = b * BAY + s0 * S4 + 3, w2 = n * S4 - 6;
      g.fillStyle = o.frame; g.fillRect(x - 3, wy - 3, w2 + 6, wh + 6);
      glassRect(g, ge, r, o, x, wy, w2, wh, litP, n);
    }
  } else if (win === 'ribbon') {
    if (o.spandrel) { g.fillStyle = o.spandrel; g.fillRect(0, y0, W, F); }
    glassRect(g, ge, r, o, 0, wy, W, wh, litP, (o.split || 3) * 4);
    if (o.sill) { g.fillStyle = o.sill; g.fillRect(0, wy + wh, W, 7); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, wy + wh + 7, W, 2); }
    if (o.lintel) { g.fillStyle = o.lintel; g.fillRect(0, wy - 6, W, 6); }
    if (o.ac && kind !== 'ground') for (let b = 0; b < 4; b++) if (r() < o.ac) acUnit(g, b * BAY + 20 + r() * 80, wy + wh + 12);
  } else if (win === 'curtain' || win === 'fins') {
    paintGlassFloor(g, ge, r, o, y0, win === 'fins');
  } else if (win === 'pv') { // 건물 일체형 태양광판: 아래 판 줄, 가운데 유리 띠, 위 판 줄 (칸마다 두 장, 밝은 회색 틀, 잔 셀 격자)
    const mw = BAY / 2, fc = o.pvFrame || '#8f9498';
    g.fillStyle = fc; g.fillRect(0, y0, W, F);
    const row = (ry, rh) => {
      for (let i = 0; i < 8; i++) {
        const x = i * mw;
        const grd = g.createLinearGradient(x, ry, x + mw * 0.5, ry + rh); grd.addColorStop(0, '#2e3c50'); grd.addColorStop(1, '#151d28');
        g.fillStyle = grd; g.fillRect(x + 3, ry + 3, mw - 6, rh - 6);
        g.fillStyle = 'rgba(150,170,195,.2)';
        for (let cx = x + 10; cx < x + mw - 4; cx += 8) g.fillRect(cx, ry + 3, 1, rh - 6);
        for (let cy = ry + 10; cy < ry + rh - 4; cy += 8) g.fillRect(x + 3, cy, mw - 6, 1);
      }
    };
    const hTop = Math.round(F * 0.33), hGlass = Math.round(F * 0.36);
    row(y0, hTop);
    glassRect(g, ge, r, o, 0, y0 + hTop, W, hGlass, litP, (o.split || 4) * 4, o.frame);
    row(y0 + hTop + hGlass, F - hTop - hGlass);
  } else if (win === 'grid') {
    // 기둥과 슬래브가 만드는 격자, 그 안에 깊이 들어간 창
    const pier = o.gridPier || 16, slab = 14;
    g.fillStyle = o.spandrel || shade(o.wall, -0.06);
    for (let b = 0; b < 4; b++) {
      const x = b * BAY + pier / 2, w = BAY - pier;
      g.fillRect(x, y0 + slab, w, F - slab * 2);
      const gw = w * (o.winW ?? 0.8), gh = (F - slab * 2) * (o.winH ?? 0.6);
      const gx = x + (w - gw) / 2, gy = y0 + slab + 4;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(gx - 4, gy - 4, gw + 8, gh + 8);
      glassRect(g, ge, r, o, gx, gy, gw, gh, litP, o.split || 2);
      if (o.ac && r() < o.ac) acUnit(g, gx + 6 + r() * (gw - 30), gy + gh + 6);
      // 기둥과 슬래브 그림자로 깊이 표현
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, y0 + slab, w, 6); g.fillRect(x, y0 + slab, 5, F - slab * 2);
    }
  }
  if (o.glassBay != null) {
    const bx = o.glassBay * BAY;
    g.fillStyle = o.frame; g.fillRect(bx, y0, BAY, F);
    glassRect(g, ge, r, { ...o, glass: o.bayGlass || o.glass }, bx + 6, y0, BAY - 12, F - 10, 0.45, 2);
  }
  if (o.band) { g.fillStyle = o.band; g.fillRect(0, y0 + F - 7, W, 7); }
  if (o.piers) paintPiers(g, o, y0, F);
}

function paintPiers(g, o, y0, h) {
  const w = o.pierW || 10;
  for (let b = 0; b < 4; b++) {
    const x = b * BAY + BAY - w / 2;
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + w, y0, 4, h);
    g.fillStyle = o.piers; g.fillRect(x, y0, w, h);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y0, 2, h);
  }
}

function paintGlassFloor(g, ge, r, o, y0, fins) {
  const W = FW, F = FLOOR, band = 12;
  glassRect(g, ge, r, o, 0, y0, W, F - band, 0.45, (o.split || 3) * 4);
  g.fillStyle = o.band || o.frame; g.fillRect(0, y0 + F - band, W, band);
  g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, y0 + F - band - 3, W, 3);
  if (fins) {
    const n = (o.fins || 6) * 4, step = W / n;
    for (let i = 0; i < n; i++) {
      const x = i * step + step * 0.3;
      const fw = o.finW || 6;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + fw - 1, y0, 3, F);
      g.fillStyle = o.fin || '#eeeeea'; g.fillRect(x, y0, fw, F);
    }
  }
}

function paintGround(g, ge, r, o, y0) {
  paintGroundBody(g, ge, r, o, y0);
  if (o.piers && o.groundPiers) paintPiers(g, o, y0, FLOOR); // 세로 날개가 1층 유리 사이로도 땅까지 (배봉관 가운데 현관 사진)
  if (o.groundCap) { // 돌 난간: 위 손잡이, 동자 사이 틈, 아래 띠
    const h = FLOOR * 0.17;
    g.fillStyle = o.groundCap; g.fillRect(0, y0, FW, h);
    g.fillStyle = 'rgba(0,0,0,.38)'; for (let x = 2; x < FW; x += 9) g.fillRect(x, y0 + 5, 4, h - 9);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y0 + h, FW, 3);
  }
}
function paintGroundBody(g, ge, r, o, y0) {
  const W = FW, F = FLOOR, kind = o.ground || 'same';
  if (kind === 'same') return paintFloor(g, ge, r, o.groundWinH ? { ...o, winH: o.groundWinH, ac: 0 } : o, y0, 'ground'); // groundWinH: 1층만 키 큰 창
  if (kind === 'blank') return paintMaterial(g, r, o, o.groundMat || o.mat, o.groundWall || o.wall, 0, y0, W, F); // 창 없는 1층 (유리 로비 같은 것은 building_overrides windows 로)
  if (kind === 'solid') {
    paintMaterial(g, r, o, o.groundMat || o.mat, o.groundWall || o.wall, 0, y0, W, F);
    const oo = { ...o, winW: 0.5, winH: 0.42, sill: null, ac: 0 };
    paintFloor(g, ge, r, { ...oo, win: 'punched' }, y0, 'ground');
    return;
  }
  const frame = o.groundFrame || o.frame;
  if (kind === 'glass' || kind === 'shop') {
    const gy = y0 + F * 0.16, gh = F * 0.84 - 4;
    if (kind === 'shop') { // 간판 띠
      for (let b = 0; b < 4; b++) {
        const cols = ['#c8463c', '#2f6db3', '#f0b429', '#3d9a5b', '#e0e0e0', '#8a3fa0'];
        g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(b * BAY + 4, y0 + 4, BAY - 8, F * 0.13);
        ge.fillStyle = 'rgba(255,240,200,.8)'; ge.fillRect(b * BAY + 4, y0 + 4, BAY - 8, F * 0.13);
      }
    } else { g.fillStyle = frame; g.fillRect(0, y0 + F * 0.08, W, F * 0.08); }
    glassRect(g, ge, r, o, 0, gy, W, gh, kind === 'shop' ? 0.9 : 0.7, 12, frame);
    // 문
    const dx = BAY * 1 + 34; g.fillStyle = 'rgba(20,25,30,.55)'; g.fillRect(dx, gy + gh * 0.3, 60, gh * 0.7);
    g.fillStyle = frame; g.fillRect(dx + 29, gy + gh * 0.3, 2, gh * 0.7);
  } else if (kind === 'pilotis' || kind === 'arcade') {
    const grd = g.createLinearGradient(0, y0, 0, y0 + F);
    grd.addColorStop(0, '#1f2226'); grd.addColorStop(1, '#3a3d40');
    g.fillStyle = grd; g.fillRect(0, y0, W, F);
    if (kind === 'arcade') glassRect(g, ge, r, { ...o, glass: [shade(o.glass[0], -0.3), shade(o.glass[1], -0.35)] }, 0, y0 + F * 0.22, W, F * 0.72, 0.6, 12, frame);
    else paintPilotiBays(g, ge, r, y0, F);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y0, W, 8);
    for (let b = 0; b <= 4; b++) { // 기둥
      const x = b * BAY - 9;
      paintMaterial(g, r, o, o.mat === 'brick' ? 'brick' : 'plain', o.wall, Math.max(0, x), y0, 18, F);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 15, y0, 3, F);
    }
  }
}

// 다세대 빌라 1층 필로티 주차장 (길에서 들여다본 모습): 형광등 달린 천장, 어두운 안쪽 벽, 바닥 주차선,
// 칸마다 코를 안쪽으로 넣고 선 차의 뒷모습(뒷유리, 빨간 미등, 흰 번호판, 바퀴) 또는 공동현관 유리문.
// 예전엔 검은 면에 색 네모 둘(차 옆모습)이라 가까이서 보면 무엇인지 알 수 없었다. 칸(BAY 128px) = 3.4m, 층(128px) = 3m 남짓
function paintPilotiBays(g, ge, r, y0, F) {
  const W = FW, px = BAY / 3.4, py = F / 3.0; // m 당 px
  g.fillStyle = '#6a6d70'; g.fillRect(0, y0, W, F * 0.13); // 천장 (형광등 빛)
  g.fillStyle = '#3c3f43'; g.fillRect(0, y0 + F * 0.13, W, F * 0.75); // 안쪽 벽
  g.fillStyle = 'rgba(255,255,255,.05)'; for (let x = 0; x < W; x += 32) g.fillRect(x, y0 + F * 0.13, 1, F * 0.75); // 벽 판 이음
  g.fillStyle = '#56585b'; g.fillRect(0, y0 + F * 0.88, W, F * 0.12); // 바닥
  let door = Math.floor(r() * 4);
  for (let b = 0; b < 4; b++) {
    const bx = b * BAY;
    g.fillStyle = '#eef0f0'; g.fillRect(bx + BAY * 0.3, y0 + F * 0.045, BAY * 0.4, 3); // 천장 형광등
    ge.fillStyle = 'rgba(235,245,255,.9)'; ge.fillRect(bx + BAY * 0.3, y0 + F * 0.045, BAY * 0.4, 3);
    g.fillStyle = 'rgba(240,240,230,.55)'; g.fillRect(bx + 4, y0 + F * 0.93, 3, F * 0.07); // 주차선 끝
    if (b === door) { // 공동현관: 유리문 두 짝, 안은 밝은 계단실
      const dw = 1.6 * px, dh = 2.2 * py, dx = bx + (BAY - dw) / 2, dy = y0 + F * 0.88 - dh;
      g.fillStyle = '#6f6a60'; g.fillRect(dx - 4, dy - 4, dw + 8, dh + 4);
      g.fillStyle = '#9fb0b8'; g.fillRect(dx, dy, dw, dh);
      ge.fillStyle = 'rgba(255,236,190,.7)'; ge.fillRect(dx, dy, dw, dh);
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(dx + 3, dy + 3, dw * 0.18, dh - 6);
      g.fillStyle = '#3d4246'; g.fillRect(dx + dw / 2 - 1, dy, 2, dh); g.fillRect(dx, dy + dh * 0.45, dw, 2);
      g.fillStyle = '#b8b2a4'; g.fillRect(dx + dw + 8, dy + dh * 0.35, 0.5 * px, 0.6 * py); // 우편함
      door = -1; continue;
    }
    if (r() < 0.25) continue; // 빈 칸
    const cw = (1.75 + r() * 0.1) * px, ch = (1.45 + r() * 0.25) * py, cx = bx + (BAY - cw) / 2 + (r() - 0.5) * 10, fy = y0 + F * 0.97;
    const cc = ['#e9eaea', '#e9eaea', '#1d2023', '#8e9398', '#5d6266', '#2f4a6e', '#9b2c26'][Math.floor(r() * 7)];
    g.fillStyle = '#141516'; g.fillRect(cx + cw * 0.06, fy - 0.35 * py, cw * 0.2, 0.35 * py); g.fillRect(cx + cw * 0.74, fy - 0.35 * py, cw * 0.2, 0.35 * py); // 바퀴
    const by = fy - ch, bodyTop = by + ch * 0.42;
    g.fillStyle = cc; // 몸통 (위는 좁은 지붕)
    g.beginPath(); g.moveTo(cx, fy - 0.25 * py); g.lineTo(cx, bodyTop + 4); g.lineTo(cx + cw * 0.14, by + 3); g.lineTo(cx + cw * 0.86, by + 3); g.lineTo(cx + cw, bodyTop + 4); g.lineTo(cx + cw, fy - 0.25 * py); g.closePath(); g.fill();
    g.fillStyle = '#1b2228'; g.fillRect(cx + cw * 0.17, by + ch * 0.1, cw * 0.66, ch * 0.28); // 뒷유리
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(cx + cw * 0.2, by + ch * 0.12, cw * 0.2, ch * 0.08);
    g.fillStyle = '#c21f1f'; g.fillRect(cx + 2, bodyTop + 6, cw * 0.17, ch * 0.1); g.fillRect(cx + cw * 0.83 - 2, bodyTop + 6, cw * 0.17, ch * 0.1); // 미등
    g.fillStyle = '#f2f2ee'; g.fillRect(cx + cw * 0.38, bodyTop + ch * 0.2, cw * 0.24, ch * 0.09); // 번호판
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(cx, fy - 0.3 * py, cw, 0.08 * py); // 범퍼 그늘
  }
}

// ---------------------------------------------------------------- 외관 한 장
export function paintFacade(spec, seed, scale = 1) {
  const o = spec;
  // 밤 창문 그림은 흐릿해도 되므로 절반 크기
  const c = document.createElement('canvas'); c.width = FW * scale; c.height = FH * scale;
  const e = document.createElement('canvas'); e.width = FW * scale / 2; e.height = FH * scale / 2;
  // 붓질은 적기만 하고 그림 일꾼이 그린다 (canvasrec.js, paintjobs.js). 적는 부름과 순서는 바로 그릴 때와 같다
  const g = new CanvasRec(), ge = new CanvasRec();
  g.setTransform(scale, 0, 0, scale, 0, 0); ge.setTransform(scale / 2, 0, 0, scale / 2, 0, 0);
  const r = rng(seed);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, FW, FH);
  paintMaterial(g, r, o, o.mat || 'plain', o.wall, 0, 0, FW, FH);
  // 옥상 난간
  if (o.parapet) paintMaterial(g, r, o, o.parapetMat || (o.mat === 'brick' ? 'brick' : 'plain'), o.parapet, 0, Y.para, FW, PARA);
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, 0, FW, 4);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, PARA - 3, FW, 3);
  if (o.coping) { g.fillStyle = o.coping; g.fillRect(0, 0, FW, 6); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 6, FW, 2); }
  if (o.piers && o.piersTop) paintPiers(g, o, 0, PARA);
  // 맨 위층만 다른 벽과 창 (topFloor), ledge: 창 밑 내민 선반
  const ot = o.topFloor ? { ...o, ...o.topFloor } : o;
  if (o.topFloor?.wall) paintMaterial(g, r, ot, ot.mat || 'plain', ot.wall, 0, Y.top, FW, FLOOR);
  if (ot.ledge) {
    const ly = Y.top + (FLOOR - FLOOR * (ot.winH ?? 0.5)) * 0.42 + FLOOR * (ot.winH ?? 0.5);
    g.fillStyle = ot.ledge; g.fillRect(0, ly, FW, 9); g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(0, ly + 9, FW, 4);
  }
  paintFloor(g, ge, r, ot, Y.top, 'top');
  for (let f = 0; f < 4; f++) {
    const y = Y.typ + f * FLOOR;
    if (f === 3 && o.ground2) { // 맨 아래 보통 층 줄 = 둘째 층 (world.js 가 따로 붙인다)
      paintMaterial(g, r, o, o.groundMat || o.mat, o.groundWall || o.wall, 0, y, FW, FLOOR);
      paintFloor(g, ge, r, { ...o, win: o.ground2, surround: null, ac: 0 }, y, 'typ');
      continue;
    }
    paintFloor(g, ge, r, o, y, 'typ');
  }
  paintGround(g, ge, r, o, Y.ground);
  const mk = (cv) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const map = mk(c), em = mk(e), recs = [g.take(), ge.take()];
  paintJob('rec', recs, [c, e], [map, em], () => { replayCanvas(c.getContext('2d'), recs[0]); replayCanvas(e.getContext('2d'), recs[1]); });
  return { map, em };
}
