// 옮긴 펼친 상자: new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed() 와 비트까지 같은 값을 바로 써 넣는다.
// 상자 꼭짓점은 크기 반값의 ± 뿐이고 (BoxGeometry 가 그렇게 잰다), 법선·uv·묶음(group)은 크기와 상관없어 1m 상자 하나에서 가져온다.
// 옮기기는 translate 의 이동 행렬 곱 (1·x + 0·y + 0·z + tx) 을 같은 차례로 더한다. 크기가 0 이하이거나 수가 아니면 THREE 로 그대로 만든다.
// 난간 기둥처럼 수천 개를 만들고 펼쳐 합치는 곳에서 상자 짓기·행렬 곱·펼치기를 덜어낸다
import * as THREE from 'three';

let U = null;
const unit = () => {
  if (!U) {
    const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = g.attributes.position.array, cid = new Uint8Array(p.length / 3);
    for (let i = 0; i < cid.length; i++) cid[i] = (p[3 * i] < 0 ? 1 : 0) | (p[3 * i + 1] < 0 ? 2 : 0) | (p[3 * i + 2] < 0 ? 4 : 0);
    U = { p, n: g.attributes.normal.array, uv: g.attributes.uv.array, groups: g.groups, cid };
  }
  return U;
};
export function boxNIAt(w, h, d, x, y, z) {
  if (!(w > 0 && h > 0 && d > 0 && Number.isFinite(w + h + d + x + y + z))) return new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  unit();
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

// 행렬을 차례로 먹인 펼친 상자: g = new THREE.BoxGeometry(w, h, d); mats.forEach((m) => g.applyMatrix4(m)); g.toNonIndexed() 와 비트까지 같다.
// (g.translate(x, y, z) 는 applyMatrix4(makeTranslation(x, y, z)) 와 같다.) 꼭짓점 값은 처음 값에만 매인 셈이라 모서리 8개만
// THREE 의 Vector3.applyMatrix4 로 옮기고 행렬마다 Float32 로 담는다(setXYZ 처럼). 법선도 면 6개만 법선 행렬(getNormalMatrix)로 옮겨
// 정규화한다(applyNormalMatrix 처럼). 펼친 순서는 1m 상자에서 가져온다. 크기가 0 이하이거나 수가 아니면 THREE 로 그대로 만든다
const _v = new THREE.Vector3(), _nm = new THREE.Matrix3(), C = new Float64Array(24), N = new Float64Array(18);
// 모서리 8개(C)와 면 법선 6개(N)를 행렬마다 옮겨 두고, 펼친 차례로 P, Q 의 o 자리부터 적는다 (boxNIXform, BoxRunNI.addX 가 함께 쓴다)
function xformInto(w, h, d, mats, P, Q, o) {
  const T = unit(), f32 = Math.fround, hw = w / 2, hh = h / 2, hd = d / 2;
  for (let c = 0; c < 8; c++) { C[3 * c] = f32(c & 1 ? -hw : hw); C[3 * c + 1] = f32(c & 2 ? -hh : hh); C[3 * c + 2] = f32(c & 4 ? -hd : hd); }
  for (let f = 0; f < 6; f++) for (let k = 0; k < 3; k++) N[3 * f + k] = T.n[18 * f + k]; // 면마다 꼭짓점 6개가 같은 법선
  for (const m of mats) {
    for (let c = 0; c < 8; c++) { _v.set(C[3 * c], C[3 * c + 1], C[3 * c + 2]).applyMatrix4(m); C[3 * c] = f32(_v.x); C[3 * c + 1] = f32(_v.y); C[3 * c + 2] = f32(_v.z); }
    _nm.getNormalMatrix(m);
    for (let f = 0; f < 6; f++) { _v.set(N[3 * f], N[3 * f + 1], N[3 * f + 2]).applyNormalMatrix(_nm); N[3 * f] = f32(_v.x); N[3 * f + 1] = f32(_v.y); N[3 * f + 2] = f32(_v.z); }
  }
  for (let i = 0, n = T.cid.length; i < n; i++) {
    const c = 3 * T.cid[i], f = 3 * ((i / 6) | 0), q = o + 3 * i;
    P[q] = C[c]; P[q + 1] = C[c + 1]; P[q + 2] = C[c + 2];
    Q[q] = N[f]; Q[q + 1] = N[f + 1]; Q[q + 2] = N[f + 2];
  }
}
export function boxNIXform(w, h, d, mats) {
  if (!(w > 0 && h > 0 && d > 0 && Number.isFinite(w + h + d))) { const g = new THREE.BoxGeometry(w, h, d); for (const m of mats) g.applyMatrix4(m); return g.toNonIndexed(); }
  const T = unit(), n = T.cid.length, P = new Float32Array(3 * n), Q = new Float32Array(3 * n);
  xformInto(w, h, d, mats, P, Q, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Q, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(T.uv.slice(), 2));
  for (const q of T.groups) g.addGroup(q.start, q.count, q.materialIndex);
  return g;
}

// 옮기기만 한 펼친 상자 여러 개를 한 배열에 이어 적는다: boxNIAt 로 하나씩 만들어 mergeGeometries 로 이은 것과 같은 값
// (mergeGeometries 는 받은 차례로 값을 이어 붙일 뿐이다). 상자마다 지오메트리를 만들지 않는다. 크기가 0 이하이거나 수가 아니면
// boxNIAt(THREE 로 만든 것) 값을 그대로 옮겨 적는다. geometry() 는 position·normal·uv 를 그 차례로 단 지오메트리
export class BoxRunNI {
  constructor() { this.P = new Float32Array(108 * 32); this.N = new Float32Array(108 * 32); this.T = new Float32Array(72 * 32); this.n = 0; this.m = 0; }
  room(kp, kt) {
    const grow = (A, used, k) => { if (used + k <= A.length) return A; const B = new Float32Array(Math.max(A.length * 2, used + k)); B.set(A.subarray(0, used)); return B; };
    this.P = grow(this.P, this.n, kp); this.N = grow(this.N, this.n, kp); this.T = grow(this.T, this.m, kt);
  }
  copy(g) { const p = g.attributes.position.array, q = g.attributes.normal.array, t = g.attributes.uv.array; this.room(p.length, t.length); this.P.set(p, this.n); this.N.set(q, this.n); this.T.set(t, this.m); this.n += p.length; this.m += t.length; }
  // boxNIXform(w, h, d, mats) 를 펼친 값을 이어 적는다 (크기가 0 이하이거나 수가 아니면 그것이 THREE 로 만든 값을 옮겨 적는다)
  addX(w, h, d, mats) {
    if (!(w > 0 && h > 0 && d > 0 && Number.isFinite(w + h + d))) return this.copy(boxNIXform(w, h, d, mats));
    const U = unit(); this.room(U.p.length, U.uv.length);
    xformInto(w, h, d, mats, this.P, this.N, this.n);
    this.T.set(U.uv, this.m); this.n += U.p.length; this.m += U.uv.length;
  }
  add(w, h, d, x, y, z) {
    if (!(w > 0 && h > 0 && d > 0 && Number.isFinite(w + h + d + x + y + z))) return this.copy(boxNIAt(w, h, d, x, y, z));
    const U = unit(), S = U.p; this.room(S.length, U.uv.length);
    const P = this.P, o = this.n, hw = w / 2, hh = h / 2, hd = d / 2;
    const fx0 = Math.fround(-hw), fx1 = Math.fround(hw), fy0 = Math.fround(-hh), fy1 = Math.fround(hh), fz0 = Math.fround(-hd), fz1 = Math.fround(hd);
    for (let i = 0; i < S.length; i += 3) {
      const px = S[i] < 0 ? fx0 : fx1, py = S[i + 1] < 0 ? fy0 : fy1, pz = S[i + 2] < 0 ? fz0 : fz1;
      P[o + i] = px + 0 * py + 0 * pz + x; P[o + i + 1] = 0 * px + py + 0 * pz + y; P[o + i + 2] = 0 * px + 0 * py + pz + z;
    }
    this.N.set(U.n, o); this.T.set(U.uv, this.m); this.n += S.length; this.m += U.uv.length;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, this.n), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, this.n), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.T.slice(0, this.m), 2));
    return g;
  }
}

// 나중에 펼쳐 합칠 목록에 넣는 옮기기만 한 상자 표시: { box: [w, h, d, x, y, z] }. expandBoxRecs 가 이어진 표시들을 BoxRunNI 한 덩이로 적고,
// 다른 지오메트리는 펼쳐(index 가 있으면) 그 자리에 둔다. mergeGeometries(expandBoxRecs(list)) 는 상자마다 boxNIAt 로 만들어 펼쳐 합친 것과 같은 값
export const boxRec = (w, h, d, x, y, z) => ({ box: [w, h, d, x, y, z] });
// 행렬을 먹인 상자 표시: { xbox: [w, h, d, mats] } (boxNIXform(w, h, d, mats) 대신). 같은 덩이에 이어 적는다
export const boxXRec = (w, h, d, mats) => ({ xbox: [w, h, d, mats] });
export function expandBoxRecs(list) {
  const out = []; let run = null;
  for (const g of list) {
    if (g.box) { (run ||= new BoxRunNI()).add(...g.box); continue; }
    if (g.xbox) { (run ||= new BoxRunNI()).addX(...g.xbox); continue; }
    if (run) { out.push(run.geometry()); run = null; }
    out.push(g.index ? g.toNonIndexed() : g);
  }
  if (run) out.push(run.geometry());
  return out;
}
