// 벽 글자 그림 (wallart.js 가 쓰고, 그림 일꾼 paintworker.js 도 부른다: THREE 없이 캔버스 2D 붓질만)
export const PAINT = '#f1eee8';
export const KO_FONT = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';

// 캔버스 크기: 넓이 2048, 높이는 글자 상자 비율대로 (64 아래로는 안 줄인다)
export function wallTextSize(aspect) { const W = 2048; return [W, Math.max(64, Math.round(W / aspect))]; }

// 글자: 글자 높이를 줄 간격의 1/1.36 으로 (사진), 가장 긴 줄이 상자 너비를 꽉 채우게 가로로 맞춘다
export function drawWallText(g, W, H, lines, align = 'left', color = PAINT) {
  g.fillStyle = color; g.textBaseline = 'alphabetic';
  const cap = H / (1 + (lines.length - 1) * 1.36), pitch = cap * 1.36;
  const font = (px) => `600 ${px}px "Helvetica Neue", Helvetica, Arial, ${KO_FONT}`;
  g.font = font(100);
  const ink = (t) => { const m = g.measureText(t); return { l: m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent }; };
  const m0 = ink(lines[0]);
  const px = 100 * cap / Math.max(1, m0.a + m0.d);
  g.font = font(px);
  const ms = lines.map(ink);
  const sx = W / Math.max(...ms.map((m) => m.l + m.r));
  g.save(); g.scale(sx, 1);
  lines.forEach((t, i) => {
    const m = ms[i], w = m.l + m.r;
    const x = align === 'right' ? W / sx - w + m.l : align === 'center' ? (W / sx - w) / 2 + m.l : m.l;
    g.fillText(t, x, i * pitch + m.a);
  });
  g.restore();
}
