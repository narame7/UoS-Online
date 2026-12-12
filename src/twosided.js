// 비치는(transparent) 양면 재질 메시를 뒷면 메시, 앞면 메시 둘로 나눈다.
// three 는 이런 메시를 그릴 때마다 재질 면을 뒷면→앞면으로 바꾸며 두 번 그리고, 바꿀 때마다 needsUpdate 를 켜 셰이더 고르기(getProgram)를
// 다시 한다 (메시 하나에 프레임마다 두 번, 합쳐 0.1ms 남짓). 나눈 두 메시는 같은 셰이더·같은 값으로 같은 차례(뒷면 먼저)로 그린다:
// 도형과 자리가 같아 멀고 가까운 차례(z)가 같고, 원래 메시(뒷면)가 먼저 만들어져 id 가 작다.
// 그림자를 드리우는 메시나 나중에 재질을 바꾸는 메시에는 쓰지 않는다 (재질이 둘이 된다)
import * as THREE from 'three';

export function splitTwoSided(mesh) {
  const m = mesh?.material;
  if (!m || Array.isArray(m) || !m.transparent || m.side !== THREE.DoubleSide || m.forceSinglePass || mesh.castShadow || !mesh.parent) return null;
  const back = m.clone(), front = m.clone();
  back.side = THREE.BackSide; front.side = THREE.FrontSide;
  mesh.material = back;
  const f = new THREE.Mesh(mesh.geometry, front);
  f.position.copy(mesh.position); f.quaternion.copy(mesh.quaternion); f.scale.copy(mesh.scale);
  f.name = mesh.name; f.userData = { ...mesh.userData }; // noGroundCheck 따위
  f.receiveShadow = mesh.receiveShadow; f.renderOrder = mesh.renderOrder; f.frustumCulled = mesh.frustumCulled; f.visible = mesh.visible;
  mesh.parent.add(f);
  m.dispose();
  return f;
}
