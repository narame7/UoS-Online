// 현수막 글과 글 모음 그림 (banners.js 가 쓰고, 그림 일꾼 paintworker.js 도 부른다: THREE 없이 캔버스 2D 붓질만)
// 현수막 글 (2026-12 요청: "거기에 동아리나 기타 정보"). 광장 칸이 11개(3+4+4)라 11장, 아래 banner() 의 (k * 7) % 11 로 한 번씩 걸린다 (정문 앞 넷은 되풀이).
// 동아리 모집: 학교 누리집 동아리 현황(이름, 소개, 동아리방). 색은 분과 색 (content.js CLUB_BRANCHES)
// 안내: 인향제 = 학교 누리집 축제 안내(매년 9월 경, 60여 개 동아리), 천원의 아침밥 = 동대문신문(2023 시작), 박람회·맛집 수첩 = 게임 안내
export const TEXTS = [
  ['미지림 신입부원 모집 · 클래식 기타 동아리 · 학생회관 326호', '#2f6fb3', '#ffffff'],
  ['산악부 AMI 신입부원 모집 · 학생회관 339호', '#3f7f4a', '#ffffff'],
  ['동아리 박람회 · 자주터 · 언제든 가입해요', '#f2c14e', '#2b2f36'],
  ['UOStar 신입부원 모집 · 천체관측·천문학 동아리 · 학생회관 337호', '#c0563a', '#ffffff'],
  ['QUIPU 신입부원 모집 · IT 학술 동아리 · 학생회관 342호', '#5b4aa8', '#ffffff'],
  ['인향제 · 매년 9월, 60여 개 동아리가 여는 동아리 축제', '#ffffff', '#1f4f9a'],
  ['R.A.H 신입부원 모집 · 스트릿 댄스 동아리 · 학생회관 B109호', '#2f6fb3', '#f2c14e'],
  ['아마축구부 신입부원 모집 · 중앙 축구 동아리 · 미래관 B207호', '#3f7f4a', '#f2f2f0'],
  ['천원의 아침밥 · 학생회관 1층 학생식당', '#ffffff', '#c0392b'],
  ['하늘시 신입부원 모집 · 국궁 동아리 · 학생회관 341호', '#7e2a1c', '#f6e7c8'],
  ['동네 맛집·카페·술집 100여 곳 · 맛집 수첩을 채워 보세요 (도장판 B)', '#2b2f36', '#f2c14e'],
];

// 현수막 글 모음 (한 줄에 하나, 512px 넓이당 높이 85px: 5.4 x 0.9m 비율)
export const BANNER_W = 1024, BANNER_RH = 170;
export function drawBanners(g) {
  const W = BANNER_W, RH = BANNER_RH;
  const font = (px) => `bold ${px}px "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "Nanum Gothic", sans-serif`;
  TEXTS.forEach(([t, bg, fg], i) => {
    const y = i * RH;
    g.fillStyle = bg; g.fillRect(0, y, W, RH);
    g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 4; g.strokeRect(10, y + 10, W - 20, RH - 20); g.globalAlpha = 1;
    let px = 76; g.font = font(px);
    while (px > 30 && g.measureText(t).width > W - 70) { px -= 3; g.font = font(px); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, W / 2, y + RH / 2 + 3);
    for (const x of [22, W - 22]) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(x, y + 22, 5, 0, Math.PI * 2); g.arc(x, y + RH - 22, 5, 0, Math.PI * 2); g.fill(); } // 끈 구멍
  });
}
