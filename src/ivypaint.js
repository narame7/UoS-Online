// 담쟁이 붓질 (wallart.js ivyCanvases 가 적은 줄기·잎): 화면 쪽 캔버스와 그림 일꾼(paintworker.js)의 OffscreenCanvas 가 같은 함수로 그린다.
// S: 줄기 5개씩 (굵기, 시작 x y, 끝 x y), L: 잎 6개씩 (x, y, 크기, 기울기, 밝기 g, 불투명도 a)
export function paintIvy(gs, gl, S, L) {
  gs.strokeStyle = '#6b5a48'; gs.lineCap = 'round';
  for (let i = 0; i < S.length; i += 5) { gs.lineWidth = S[i]; gs.beginPath(); gs.moveTo(S[i + 1], S[i + 2]); gs.lineTo(S[i + 3], S[i + 4]); gs.stroke(); }
  for (let i = 0; i < L.length; i += 6) {
    const x = L[i], y = L[i + 1], sz = L[i + 2], ang = L[i + 3], g = L[i + 4], a = L[i + 5];
    gl.fillStyle = `rgba(${(g * 0.45) | 0},${(g * 0.45) | 0},${(g * 0.45) | 0},${a.toFixed(2)})`; // 잎 그림자
    gl.beginPath(); gl.ellipse(x + sz * 0.3, y + sz * 0.35, sz, sz * 0.78, ang, 0, Math.PI * 2); gl.fill();
    gl.fillStyle = `rgba(${g},${g},${g},${a.toFixed(2)})`;
    gl.beginPath(); gl.ellipse(x, y, sz, sz * 0.78, ang, 0, Math.PI * 2); gl.fill();
  }
}
