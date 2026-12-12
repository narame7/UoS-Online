// 테니스 치는 학생들 (사용자 2026-12: "야외 테니스장에는 테니스를 치는 학생들이 가도록 해줘").
// 캠퍼스 테니스장 코트마다 단식(둘)이나 복식(넷)이 랠리를 한다. 공은 베이스라인 뒤 사이를 포물선으로 오가며 상대 코트에 한 번 튀고,
// 받는 사람은 공이 올 자리로 옆걸음하다 공이 닿을 때 라켓을 휘두른다. 몇 번 오가면 공이 네트에 걸리고, 잠깐 쉰 뒤 서브(토스, 내려치기).
// 낮(7시~21시)에만, 카메라가 가까울 때만 움직인다.
import * as THREE from 'three';
import { makeCharacter } from './player.js';
import { randomLook } from './figure.js';

const HALF = 23.77 / 2; // 베이스라인 (네트에서)
const BALL_R = 0.045;

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

// 라켓: 손에서 아래팔 방향으로 손잡이, 타원 테, 반투명 줄
let RACKET = null;
function racketParts() {
  if (RACKET) return RACKET;
  const frame = new THREE.MeshStandardMaterial({ color: '#2c2f36', roughness: 0.5, metalness: 0.3 });
  const grip = new THREE.MeshStandardMaterial({ color: '#e9e6df', roughness: 0.8 });
  // 줄은 뒷면 재질, 앞면 재질 두 메시로 그린다 (twosided.js 와 같은 까닭: 비치는 양면 재질은 three 가 그릴 때마다 셰이더를 다시 고른다)
  const net = new THREE.MeshStandardMaterial({ color: '#f1f1e8', transparent: true, opacity: 0.35, side: THREE.BackSide, depthWrite: false });
  const netF = net.clone(); netF.side = THREE.FrontSide;
  const handle = new THREE.CylinderGeometry(0.014, 0.016, 0.3, 6).translate(0, -0.15, 0);
  const throat = new THREE.CylinderGeometry(0.008, 0.008, 0.1, 5).translate(0, -0.35, 0);
  const ring = new THREE.TorusGeometry(0.135, 0.011, 5, 20).scale(0.78, 1, 1).translate(0, -0.53, 0);
  const strings = new THREE.CircleGeometry(0.13, 16).scale(0.78, 1, 1).translate(0, -0.53, 0);
  RACKET = { handle, throat, ring, strings, frame, grip, net, netF };
  return RACKET;
}
function makeRacket() {
  const P = racketParts(), g = new THREE.Group();
  g.add(new THREE.Mesh(P.handle, P.grip), new THREE.Mesh(P.throat, P.frame), new THREE.Mesh(P.ring, P.frame), new THREE.Mesh(P.strings, P.net), new THREE.Mesh(P.strings, P.netF)); // 뒷면을 먼저 만든다 (id 가 작아 먼저 그린다)
  g.rotation.x = -0.3; // 아래팔 방향 (figure.js 팔: 팔꿈치에서 0.3 rad 앞으로)
  g.position.set(0, -0.568, 0.08); // 손
  return g;
}

export class Tennis {
  // frames: courts.js 가 그린 코트마다 { cx, cz, ux, uz, vx, vz, campus }
  constructor(world, frames = []) {
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = '테니스 치는 학생';
    const ballGeo = new THREE.SphereGeometry(BALL_R, 10, 8), ballMat = new THREE.MeshStandardMaterial({ color: '#d9ec3c', roughness: 0.6, emissive: '#3a4010' });
    this.courts = frames.filter((f) => f.campus).map((f, i) => {
      const r = rng(9173 + i * 7919), doubles = i % 2 === 1;
      const players = [];
      for (const s of [-1, 1]) for (const home of doubles ? [-2.6, 2.6] : [0]) {
        const look = { ...randomLook(r), bag: null, outer: 0, tee: true, shorts: r() < 0.7, skirt: false, season: 'summer' };
        const ch = makeCharacter(look);
        ch.armR.add(makeRacket());
        this.group.add(ch.root);
        players.push({ ch, s, home, u: s * (HALF + 0.6), v: home, tu: s * (HALF + 0.6), tv: home, swing: -1, kind: 'fore', phase: r() * 6 });
      }
      const ball = new THREE.Mesh(ballGeo, ballMat);
      this.group.add(ball);
      const C = { f, r, doubles, players, ball, rally: null, wait: 1 + r() * 2, shots: 0, serveSide: i % 2 ? 1 : -1 };
      return C;
    });
    this.visible = true;
  }
  // 코트 좌표 → 땅
  at(f, u, v) { return [f.cx + f.ux * u + f.vx * v, f.cz + f.uz * u + f.vz * v]; }
  // 새 공: 친 사람 p 에서 반대편 받는 사람에게 (net: 네트에 걸리는 공)
  shot(C, p, from, net) {
    const r = C.r, s = p.s, w = C.doubles ? 4.6 : 3.6;
    const tv = (r() * 2 - 1) * w, tu = -s * (HALF + 0.4 + r() * 1.4);
    const others = C.players.filter((q) => q.s === -s);
    const q = others.reduce((a, b) => (Math.abs(b.v - tv) < Math.abs(a.v - tv) ? b : a));
    const bu = -s * (5.5 + r() * 4.5), bv = lerp(from[1], tv, 0.75);
    const R = { from, hitter: p, recv: q, net, t: 0 };
    if (net) { R.legs = [{ a: [...from, 1.0], b: [0, lerp(from[1], tv, 0.5), 0.55], h: 0.5, T: 0.55 }, { a: [0, lerp(from[1], tv, 0.5), 0.55], b: [-s * 0.8, lerp(from[1], tv, 0.5), BALL_R], h: 0.15, T: 0.35 }]; }
    else {
      const d1 = Math.hypot(bu - from[0], bv - from[1]), d2 = Math.hypot(tu - bu, tv - bv);
      R.legs = [{ a: [...from, 1.0], b: [bu, bv, BALL_R], h: 1.6 + r() * 0.8, T: d1 / (15 + r() * 4) }, { a: [bu, bv, BALL_R], b: [tu, tv, 0.95], h: 0.9 + r() * 0.4, T: d2 / 11 }];
      q.tu = tu; q.tv = tv - 0.55 * -s; // 라켓이 오른손 쪽에 오게 (받는 사람 기준 오른쪽은 -s v... 대략)
    }
    R.T = R.legs[0].T + R.legs[1].T;
    C.rally = R;
  }
  update(dt, cam, hour) {
    const day = hour === undefined || (hour >= 7 && hour < 21);
    if (this.group.visible !== day) this.group.visible = day;
    if (!day) return;
    dt = Math.min(dt, 0.1);
    for (const C of this.courts) {
      const f = C.f, near = !cam || Math.hypot(cam.x - f.cx, cam.z - f.cz) < 260;
      for (const p of C.players) p.ch.root.visible = near;
      C.ball.visible = near && !!C.rally;
      if (!near) continue;
      // 랠리 진행
      if (C.rally) {
        const R = C.rally;
        R.t += dt;
        if (!R.net && !R.swung && R.T - R.t < 0.2) { R.swung = true; R.recv.swing = 0; R.recv.kind = 'fore'; } // 공이 닿기 0.2초 전부터 휘두른다
        if (R.t >= R.T) {
          C.shots++;
          if (R.net) { C.rally = null; C.wait = 2.2; C.shots = 0; C.serveSide = -C.serveSide; }
          else this.shot(C, R.recv, [R.legs[1].b[0], R.legs[1].b[1]], C.shots > 5 + C.r() * 10);
        }
      } else if ((C.wait -= dt) <= 0 && !C.serve) {
        // 서브: 베이스라인 뒤 가운데 옆에서 공을 띄우고 내려친다
        const s = C.serveSide, p = C.players.filter((q) => q.s === s)[0];
        p.tu = s * (HALF + 0.3); p.tv = (C.r() < 0.5 ? -1 : 1) * 1.2;
        C.serve = { p, t: -0.8 };
      }
      if (C.serve) {
        const S = C.serve, p = S.p;
        S.t += dt;
        if (S.t >= 0.35 && !S.sw) { S.sw = true; p.swing = 0; p.kind = 'serve'; } // 내려치는 순간이 토스 꼭대기(0.7초)에
        // 토스한 공 (0~0.7초): 손에서 2.6m 까지 오른다
        const [hx, hz] = this.at(f, p.u, p.v);
        if (S.t >= 0) {
          const k = Math.min(1, S.t / 0.7), y = this.world.groundAt(hx, hz) + 1.3 + 1.4 * Math.sin(k * Math.PI * 0.5);
          C.ball.visible = true; C.ball.position.set(hx, y, hz);
        }
        if (S.t >= 0.7) { C.serve = null; this.shot(C, p, [p.u, p.v], false); C.rally.legs[0].a[2] = 2.6; }
      }
      // 공 위치
      if (C.rally) {
        const R = C.rally, L0 = R.legs[0], L = R.t < L0.T ? L0 : R.legs[1], tt = R.t < L0.T ? R.t / L0.T : (R.t - L0.T) / R.legs[1].T;
        const u = lerp(L.a[0], L.b[0], tt), v = lerp(L.a[1], L.b[1], tt);
        const [x, z] = this.at(f, u, v);
        const y = this.world.groundAt(x, z) + lerp(L.a[2], L.b[2], tt) + 4 * L.h * tt * (1 - tt);
        C.ball.position.set(x, y, z);
      }
      // 사람
      for (const p of C.players) {
        const du = p.tu - p.u, dv = p.tv - p.v, d = Math.hypot(du, dv), sp = Math.min(d, 4.2 * dt);
        if (d > 1e-4) { p.u += du / d * sp; p.v += dv / d * sp; }
        const moving = d > 0.15;
        // 공을 받으러 가는 사람 말고는 제자리로 (친 사람은 가운데로 돌아가고, 짝은 제 자리를 지킨다)
        if (C.rally && C.rally.recv !== p) { p.tu = p.s * (HALF + 0.6); p.tv = p.home; }
        else if (!C.rally && !C.serve) { p.tu = p.s * (HALF + 0.6); p.tv = p.home; }
        p.phase += dt * (moving ? 11 : 2);
        const ch = p.ch, [x, z] = this.at(f, p.u, p.v), y = this.world.groundAt(x, z);
        const face = Math.atan2(-p.s * f.ux, -p.s * f.uz);
        // 휘두르기 (0.5초)
        let sw = -1;
        if (p.swing >= 0) { p.swing += dt; sw = p.swing / 0.5; if (sw >= 1) { p.swing = -1; sw = -1; } }
        const crouch = moving ? 0.06 : 0.04 + Math.sin(p.phase) * 0.01;
        ch.root.position.set(x, y - crouch, z);
        let twist = 0;
        ch.armR.rotation.set(-0.45, 0, 0.15); ch.armL.rotation.set(-0.5, 0, -0.1);
        if (sw >= 0 && p.kind === 'fore') {
          // 뒤로 당겼다가(0~0.4) 앞으로 휘둘러 반대쪽 어깨 위로
          const k = sw < 0.4 ? ease(sw / 0.4) : 1 - ease((sw - 0.4) / 0.6);
          const fw = sw < 0.4 ? 0 : ease(Math.min(1, (sw - 0.4) / 0.35));
          ch.armR.rotation.set(-0.2, lerp(lerp(0, 1.0, k), -1.3, fw), lerp(0.15, 1.25, Math.max(k, fw * (1 - fw) * 4)));
          twist = lerp(0.5 * k, -0.5, fw);
        } else if (sw >= 0) {
          // 서브: 라켓을 머리 위로 들었다가 앞으로 내려친다
          const up = ease(Math.min(1, sw / 0.45)), down = sw > 0.45 ? ease((sw - 0.45) / 0.55) : 0;
          ch.armR.rotation.set(lerp(lerp(-0.45, -3.0, up), -0.6, down), 0, 0.2);
          ch.armL.rotation.set(lerp(-0.5, -2.6, up * (1 - down)), 0, -0.1);
        }
        ch.root.rotation.y = face + twist;
        const s1 = Math.sin(p.phase);
        if (moving) {
          ch.legL.rotation.set(-0.25 + s1 * 0.45, 0, -0.08); ch.legR.rotation.set(-0.25 - s1 * 0.45, 0, 0.08);
          ch.kneeL.rotation.x = 0.45 + Math.max(0, -s1) * 0.5; ch.kneeR.rotation.x = 0.45 + Math.max(0, s1) * 0.5;
        } else {
          ch.legL.rotation.set(-0.22, 0, -0.12); ch.legR.rotation.set(-0.22, 0, 0.12);
          ch.kneeL.rotation.x = ch.kneeR.rotation.x = 0.42;
        }
      }
    }
  }
}
