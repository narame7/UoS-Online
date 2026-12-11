// 동네 가게 간판 글 모음 그림 (signs.js 가 칸을 정하고, 그림 일꾼 paintworker.js 가 그린다: THREE 없이 캔버스 2D 붓질만)
export const SIGN_FONT = (px) => `bold ${px}px "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "Nanum Gothic", sans-serif`;
// list: 칸마다 [x, y, 폭, 이름, 바탕색, 글색], SH: 칸 높이 px. 글은 칸 폭에 들 때까지 19px 에서 2px 씩 줄인다
export function drawSigns(g, { SH, list }) {
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let curPx = 0; const setPx = (px) => { if (px !== curPx) { g.font = SIGN_FONT(px); curPx = px; } }; // 같은 글꼴이면 다시 넣지 않는다
  for (const [x, y, w, name, bg, fg] of list) {
    g.fillStyle = bg; g.fillRect(x, y, w, SH);
    g.fillStyle = fg;
    let px = 19; setPx(px);
    while (px > 10 && g.measureText(name).width > w - 14) { px -= 2; setPx(px); }
    g.fillText(name, x + w / 2, y + SH / 2 + 1, w - 10);
    // 테두리 띠
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y, w, 2); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + SH - 2, w, 2);
  }
}
