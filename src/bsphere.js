// 경계 구: geometry.computeBoundingSphere() 와 비트까지 같은 값을 꼭짓점 배열을 바로 훑어 낸다.
// THREE 는 꼭짓점마다 Vector3 에 옮겨 Box3 를 넓히고(Math.min/max), 상자 가운데((min+max)*0.5)에서 가장 먼 점까지의 제곱 거리를
// Math.max 로 모아 sqrt 한다. 같은 셈을 같은 차례로 한다. 땅에 깐 큰 면(수십만 꼭짓점)에서 이 함수 부름이 느렸다.
// 3칸 보통 BufferAttribute 가 아니거나 morph 가 있거나 반지름이 NaN 이면(THREE 가 경고를 띄우는 경우) THREE 로 그대로 셈한다
import * as THREE from '../vendor/three/three.core.js'; // 일꾼(drape.js)에서도 쓴다: three.module.js 와 같은 모듈

export function computeBoundingSphereFast(g) {
  const P = g.attributes.position;
  if (!P || P.isGLBufferAttribute || P.isInterleavedBufferAttribute || P.itemSize !== 3 || P.normalized || g.morphAttributes.position) { g.computeBoundingSphere(); return; }
  const a = P.array, n = P.count * 3;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i += 3) {
    const x = a[i], y = a[i + 1], z = a[i + 2];
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
    x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
  }
  const empty = x1 < x0 || y1 < y0 || z1 < z0;
  const cx = empty ? 0 : (x0 + x1) * 0.5, cy = empty ? 0 : (y0 + y1) * 0.5, cz = empty ? 0 : (z0 + z1) * 0.5;
  let m = 0;
  for (let i = 0; i < n; i += 3) { const dx = cx - a[i], dy = cy - a[i + 1], dz = cz - a[i + 2]; m = Math.max(m, dx * dx + dy * dy + dz * dz); }
  const r = Math.sqrt(m);
  if (isNaN(r)) { g.computeBoundingSphere(); return; }
  if (g.boundingSphere === null) g.boundingSphere = new THREE.Sphere();
  g.boundingSphere.center.set(cx, cy, cz); g.boundingSphere.radius = r;
}
