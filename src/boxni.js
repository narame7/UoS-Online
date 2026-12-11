// 옮긴 펼친 상자: new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed() 와 비트까지 같은 값을 바로 써 넣는다.
// 상자 꼭짓점은 크기 반값의 ± 뿐이고 (BoxGeometry 가 그렇게 잰다), 법선·uv·묶음(group)은 크기와 상관없어 1m 상자 하나에서 가져온다.
// 옮기기는 translate 의 이동 행렬 곱 (1·x + 0·y + 0·z + tx) 을 같은 차례로 더한다. 크기가 0 이하이거나 수가 아니면 THREE 로 그대로 만든다.
// 난간 기둥처럼 수천 개를 만들고 펼쳐 합치는 곳에서 상자 짓기·행렬 곱·펼치기를 덜어낸다
import * as THREE from 'three';

let U = null;
export function boxNIAt(w, h, d, x, y, z) {
  if (!(w > 0 && h > 0 && d > 0 && Number.isFinite(w + h + d + x + y + z))) return new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  if (!U) { const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(); U = { p: g.attributes.position.array, n: g.attributes.normal.array, uv: g.attributes.uv.array, groups: g.groups }; }
  const hw = w / 2, hh = h / 2, hd = d / 2, S = U.p, P = new Float32Array(S.length);
  const fx0 = Math.fround(-hw), fx1 = Math.fround(hw), fy0 = Math.fround(-hh), fy1 = Math.fround(hh), fz0 = Math.fround(-hd), fz1 = Math.fround(hd);
  for (let i = 0; i < S.length; i += 3) {
    const px = S[i] < 0 ? fx0 : fx1, py = S[i + 1] < 0 ? fy0 : fy1, pz = S[i + 2] < 0 ? fz0 : fz1;
    P[i] = px + 0 * py + 0 * pz + x; P[i + 1] = 0 * px + py + 0 * pz + y; P[i + 2] = 0 * px + 0 * py + pz + z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(U.n.slice(), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U.uv.slice(), 2));
  for (const q of U.groups) g.addGroup(q.start, q.count, q.materialIndex);
  return g;
}
