// 점이 다각형 안인가 (짝홀 규칙: 점 오른쪽에서 만나는 변이 홀수 개면 안). 예전 pointInPoly 와 같은 식이라 답이 같다.
// 같은 다각형(같은 배열)을 여러 번 물으면(숲 안 나무 자리 뽑기 등) z 띠마다 걸치는 변 번호를 모아 두고 그 변만 잰다:
// 점 z 를 지나는 변(zi > z 와 zj > z 가 다른 변)은 그 z 의 띠에 반드시 들어 있고, 변 순서는 짝홀에 상관없다
const IDX = new WeakMap();
export function pointInPoly(x, z, pts) {
  const n = pts.length;
  if (n >= 12) {
    let I = IDX.get(pts);
    if (I === undefined) IDX.set(pts, (I = { q: 0, n, B: null }));
    if (I.n === n && (I.B || ++I.q >= 6)) return inBands(x, z, pts, I.B || (I.B = bandsOf(pts)));
  }
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function bandsOf(pts) {
  const n = pts.length;
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
  const nb = Math.max(1, Math.min(512, n >> 2)), h = (hi - lo) / nb || 1, L = Array.from({ length: nb }, () => []);
  const band = (v) => Math.max(0, Math.min(nb - 1, Math.floor((v - lo) / h)));
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = pts[i][1], b = pts[j][1];
    for (let k = band(Math.min(a, b)), k1 = band(Math.max(a, b)); k <= k1; k++) L[k].push(i);
  }
  return { lo, hi, h, nb, L: L.map((e) => Int32Array.from(e)) };
}
function inBands(x, z, pts, B) {
  if (!(z >= B.lo && z <= B.hi)) return false; // 위아래 밖(NaN 포함): 지나는 변이 없다
  const n = pts.length, E = B.L[Math.max(0, Math.min(B.nb - 1, Math.floor((z - B.lo) / B.h)))];
  let inside = false;
  for (let t = 0; t < E.length; t++) {
    const i = E[t], [xi, zi] = pts[i], [xj, zj] = pts[i === 0 ? n - 1 : i - 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
// 다각형 상자 (판정 앞 거르기): 상자 밖 점은 위 판정이 늘 거짓이다 (위아래 밖은 지나는 변이 없고, 왼쪽 밖은 지나는 변이 모두 오른쪽에서
// 만나 짝수 개, 오른쪽 밖은 만나는 변이 없다). 교점 셈의 반올림 몫으로 1e-6 m 넓힌다
export function polyBox(pts) {
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
  for (const [x, z] of pts) { if (x < a) a = x; if (x > b) b = x; if (z < c) c = z; if (z > d) d = z; }
  return [a - 1e-6, b + 1e-6, c - 1e-6, d + 1e-6];
}
export const inBox = (B, x, z) => x >= B[0] && x <= B[1] && z >= B[2] && z <= B[3];
