// 차 모양 (주차된 차, traffic.js 의 달리는 차가 같이 쓴다). 사용자 2026-12: "한국에 흔한 차종들".
//   경차 해치백(모닝), 박스형 경차(레이), 준중형 세단(아반떼), 중형 세단(쏘나타, K5), 준대형 세단(그랜저),
//   준중형 SUV(투싼, 스포티지), 중형 SUV(쏘렌토, 싼타페), 미니밴(카니발), 1톤 트럭(포터), 큰길의 택시(쏘나타 모양, 지붕 표시등).
//   길이, 너비, 높이, 축간거리, 바퀴 크기는 각 차의 제원에 가깝게 잡았다.
//   몸통: 옆선(범퍼, 보닛, 벨트라인, 트렁크)과 폭(앞뒤 모서리가 좁아진다), 바퀴 아치를 단면으로 이어 붙인 덩어리.
//   유리 칸: 위로 갈수록 안으로 기울고, 앞 유리, 뒤 유리, 옆 창은 얇은 유리판. A, C 필러는 차 색으로 남고 B 필러는 검게.
//   달리는 차는 밤에 전조등과 후미등이 켜진다 (등 자리에 조금 큰 빛 상자, 낮에는 숨긴다).
//   따로 칠한 한 덩어리(정점 색): 전조등(그랜저는 가로 한 줄), 후미등(아반떼, 쏘나타, 그랜저, 카니발은 가로 한 줄, 쏘렌토, 레이는 세로),
//   그릴, 흰 번호판, 바퀴와 휠, 바퀴집 안쪽 그늘, SUV 의 검은 휠 아치와 사이드 몰딩, 루프랙, 포터 짐칸.
//   색: 한국 차 색 비율(흰색 1/3, 회색 1/4 남짓, 검정 1/5, 은색, 파랑, 빨강, 갈색 조금). 경차는 밝은 색도, 카니발은 검정이 많고,
//   포터는 흰색과 파랑, 택시는 서울 택시 꽃담황토색과 흰색.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { meshHeight } from './paths.js';

function hash(a, b) { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }

// [[x, y], ...] (x 오름차순) 꺾은선 보간
function lerpTab(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const [x0, y0] = tab[i - 1], [x1, y1] = tab[i]; return x1 - x0 < 1e-9 ? y1 : y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return tab[tab.length - 1][1];
}
function tint(g, col) {
  const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function geo(pos, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return col ? tint(g, col) : g;
}
// three 기본 도형을 이어 붙일 수 있게: 색인을 풀고 uv 를 버린다
function prep(g, col) {
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute('uv');
  return col ? tint(g, col) : g;
}
const box = (sx, sy, sz, x, y, z, col) => prep(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), col);
// 볼록 다각형 한 장 (out 쪽을 바라보게)
function face(P, out, col) {
  const [a, b, c] = P, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) P = P.slice().reverse();
  const pos = [];
  for (let i = 1; i + 1 < P.length; i++) pos.push(...P[0], ...P[i], ...P[i + 1]);
  return geo(pos, col);
}
// x 마다의 단면(z, y 고리, 모두 같은 점 수)을 이어 붙인 덩어리. 고리는 오른쪽(+z) 옆을 올라가 지붕을 지나 왼쪽으로 내려온다.
function loft(xs, ringAt) {
  const R = xs.map((x) => ringAt(x).map(([z, y]) => [x, y, z])), n = R[0].length, pos = [];
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let s = 0; s + 1 < R.length; s++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, A = R[s][i], B = R[s + 1][i], C = R[s + 1][j], D = R[s][j];
    tri(A, B, C); tri(A, C, D);
  }
  const cap = (ring, front) => {
    const c = [0, 1, 2].map((k) => ring.reduce((m, p) => m + p[k], 0) / n);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (front) tri(c, ring[j], ring[i]); else tri(c, ring[i], ring[j]); }
  };
  cap(R[0], false); cap(R[R.length - 1], true);
  return geo(pos);
}
// 옆에서 본 다각형(x, y)을 유리 칸 옆면(높이에 따라 안으로 기운 면)에 붙인다. 양쪽.
function onSide(poly, zAt, off, col) {
  const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, y]) => new THREE.Vector2(x, y)), []), pos = [];
  for (const s of [1, -1]) for (const t of tris) {
    let [a, b, c] = t.map((i) => poly[i]);
    if (((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * s < 0) [b, c] = [c, b];
    for (const [x, y] of [a, b, c]) pos.push(x, y, s * (zAt(x, y) + off));
  }
  return geo(pos, col);
}

// 차종 제원. 차 앞이 +x. axles: 앞, 뒤 바퀴 x. xa: 앞 유리 아래 끝, xw: 앞 유리 위 끝, xc: 지붕 뒤 끝, xr: 뒤 유리 아래 끝.
// deck 가 있으면 트렁크가 있는 세단. tumble: 유리 칸이 위로 좁아지는 폭. aPil, cPil: 옆 창 앞뒤에 남는 필러 폭. B: 검은 필러 x.
const SPEC = {
  morning: { L: 3.595, W: 1.595, H: 1.485, axles: [1.15, -1.25], R: 0.29, clr: 0.16, noseH: 0.76, xa: 0.92, cowlH: 0.93, xw: 0.12, xc: -1.38, xr: -1.7, beltR: 1.0, tumble: 0.15, aPil: 0.1, cPil: 0.24, B: [-0.36], lamp: 'pair', tail: 'pair', grille: 0.8 },
  ray: { L: 3.595, W: 1.595, H: 1.7, axles: [1.18, -1.34], R: 0.29, clr: 0.16, noseH: 0.86, xa: 1.06, cowlH: 0.99, xw: 0.42, xc: -1.64, xr: -1.71, beltR: 1.02, tumble: 0.08, aPil: 0.12, cPil: 0.16, B: [-0.22, -1.18], lamp: 'pair', tail: 'vert', grille: 0.55 },
  avante: { L: 4.71, W: 1.825, H: 1.42, axles: [1.455, -1.265], R: 0.315, clr: 0.15, noseH: 0.72, xa: 1.02, cowlH: 0.91, xw: 0.08, xc: -0.95, xr: -1.62, beltR: 0.98, deck: 0.98, tumble: 0.17, aPil: 0.11, cPil: 0.3, B: [-0.24], lamp: 'pair', tail: 'bar', grille: 1.05 },
  sonata: { L: 4.91, W: 1.86, H: 1.445, axles: [1.505, -1.335], R: 0.33, clr: 0.15, noseH: 0.72, xa: 1.1, cowlH: 0.9, xw: 0.1, xc: -0.98, xr: -1.86, beltR: 0.98, deck: 0.97, tumble: 0.17, aPil: 0.11, cPil: 0.32, B: [-0.24], lamp: 'pair', tail: 'bar', grille: 1.1 },
  grandeur: { L: 5.035, W: 1.88, H: 1.46, axles: [1.5375, -1.3575], R: 0.34, clr: 0.15, noseH: 0.8, xa: 1.18, cowlH: 0.95, xw: 0.22, xc: -0.95, xr: -1.72, beltR: 1.0, deck: 1.01, tumble: 0.16, aPil: 0.12, cPil: 0.34, B: [-0.2], lamp: 'bar', tail: 'bar', grille: 1.25 },
  tucson: { L: 4.63, W: 1.865, H: 1.665, axles: [1.395, -1.36], R: 0.36, clr: 0.21, noseH: 0.92, xa: 1.22, cowlH: 1.06, xw: 0.42, xc: -1.95, xr: -2.2, beltR: 1.12, tumble: 0.14, aPil: 0.12, cPil: 0.4, B: [-0.15, -1.25], lamp: 'pair', tail: 'pair', grille: 1.2, clad: true, rails: true, rim: '#7d8287' },
  sorento: { L: 4.815, W: 1.9, H: 1.7, axles: [1.4575, -1.3575], R: 0.37, clr: 0.21, noseH: 0.98, xa: 1.28, cowlH: 1.09, xw: 0.5, xc: -2.08, xr: -2.3, beltR: 1.14, tumble: 0.13, aPil: 0.12, cPil: 0.3, B: [-0.12, -1.3], lamp: 'pair', tail: 'vert', grille: 1.3, clad: true, rails: true },
  carnival: { L: 5.155, W: 1.995, H: 1.775, axles: [1.6, -1.49], R: 0.355, clr: 0.18, noseH: 0.95, xa: 1.55, cowlH: 1.08, xw: 0.6, xc: -2.35, xr: -2.5, beltR: 1.1, tumble: 0.1, aPil: 0.14, cPil: 0.28, B: [0.15, -1.45], lamp: 'pair', tail: 'bar', grille: 1.35, rails: true },
  // 포터: 몸통 덩어리는 앞의 캡(cab ~ 앞 끝)만, 뒤는 짐칸. 뒷바퀴는 작다(Rr).
  porter: { L: 5.115, W: 1.69, H: 1.97, axles: [1.62, -1.02], R: 0.33, Rr: 0.29, clr: 0.46, noseH: 1.3, xa: 2.42, cowlH: 1.32, xw: 2.2, xc: 0.95, xr: 0.88, beltR: 1.3, tumble: 0.06, aPil: 0.09, cPil: 0.2, B: [], cab: 0.86, bedW: 1.74, rearPane: [0.2, 0.7, 0.32], rim: '#c3c7cb' },
};
SPEC.taxi = { ...SPEC.sonata, sign: true };

function build(S) {
  const { L, W, H, R, clr } = S, h = L / 2, hw = W / 2, RA = R + 0.075;
  const xb = S.cab ?? -h, truck = S.cab !== undefined; // 몸통 덩어리의 뒤 끝
  const topT = S.deck !== undefined
    ? [[xb, S.deck - 0.1], [xb + 0.12, S.deck], [S.xr, S.beltR], [S.xa, S.cowlH], [h - 0.1, S.noseH], [h, S.noseH - 0.07]]
    : [[xb, S.beltR - (truck ? 0.02 : 0.08)], [S.xr, S.beltR], [S.xa, S.cowlH], [h - 0.1, S.noseH], [h, S.noseH - 0.07]];
  const botT = [[xb, clr + (truck ? 0.03 : 0.16)], [xb + 0.35, clr], [h - 0.35, clr], [h, clr + 0.13]];
  const hwT = truck
    ? [[xb, hw * 0.98], [xb + 0.08, hw], [h - 0.25, hw], [h, hw * 0.93]]
    : [[xb, hw * 0.84], [xb + 0.18, hw * 0.95], [xb + 0.55, hw], [h - 0.65, hw], [h - 0.22, hw * 0.94], [h, hw * 0.78]];
  const ygT = [[S.xr, S.beltR], [S.xc, H - 0.05], [S.xc + 0.3, H - 0.015], [S.xw - 0.35, H], [S.xw, H - 0.04], [S.xa, S.cowlH]];
  const top = (x) => lerpTab(topT, x), bot = (x) => lerpTab(botT, x), hwx = (x) => lerpTab(hwT, x), yg = (x) => lerpTab(ygT, x);
  const arch = (x) => { // 옆 아래 끝: 바퀴 아치에서 둥글게 올라간다
    let y = bot(x);
    for (const a of S.axles) { const d = Math.abs(x - a); if (d <= RA + 1e-6) y = Math.max(y, R + Math.sqrt(Math.max(0, RA * RA - d * d))); }
    return y;
  };
  const uniq = (list, x0, x1) => [...new Set(list)].filter((x) => x >= x0 - 1e-6 && x <= x1 + 1e-6).sort((a, b) => a - b).filter((x, i, a) => i === 0 || x - a[i - 1] > 0.01);

  // 아랫몸: 범퍼, 보닛, 옆, 트렁크. 바퀴 자리는 바깥 27cm 만 아치로 파낸다 (안쪽은 막혀 있어 차 밑이 비치지 않는다).
  const lx = [...topT, ...botT, ...hwT].map(([x]) => x);
  for (const a of S.axles) { for (const f of [-1, -0.87, -0.5, 0, 0.5, 0.87, 1]) lx.push(a + f * RA); lx.push(a - RA - 0.012, a + RA + 0.012); }
  const ring = (x) => {
    const y0 = bot(x), yt = top(x), w = hwx(x);
    const ys = yt - Math.min(0.09, (yt - y0) * 0.3), yb = Math.min(arch(x), ys - 0.07), y1 = Math.min(yb + 0.06, ys - 0.01);
    const R1 = [[w - 0.27, y0], [w - 0.27, yb], [w - 0.03, yb], [w, y1], [w, ys], [w - 0.07, yt]];
    return [...R1, ...R1.slice().reverse().map(([z, y]) => [-z, y])];
  };
  const body = [loft(uniq(lx, xb, h), ring)];

  // 유리 칸 (차 색 덩어리 위에 유리판)
  const gAt = (x) => {
    const yb = top(x) - 0.02, hg = Math.max(0, yg(x) - yb), wb = hwx(x) - 0.045;
    return { yb, hg, d: Math.min(0.045, hg * 0.3), wb, wt: wb - S.tumble * Math.min(1, hg / (H - S.cowlH)), k: Math.min(1, hg / 0.2) };
  };
  const gRing = (x) => {
    const g = gAt(x), R1 = [[g.wb, g.yb], [g.wt, g.yb + g.hg - g.d], [g.wt - 0.05 * g.k, g.yb + g.hg]];
    return [...R1, ...R1.slice().reverse().map(([z, y]) => [-z, y])];
  };
  body.push(loft(uniq([S.xr, S.xc, S.xc + 0.3, S.xw - 0.35, S.xw, S.xa, ...hwT.map(([x]) => x), ...topT.map(([x]) => x)], S.xr, S.xa), gRing));
  const zSide = (x, y) => { const g = gAt(x), t = Math.min(1, Math.max(0, (y - g.yb) / Math.max(0.01, g.hg - g.d))); return g.wb + (g.wt - g.wb) * t; };
  // 사이드미러
  const gm = gAt(S.xa - 0.2);
  for (const s of [1, -1]) body.push(box(0.2, 0.12, 0.16, S.xa - 0.22, S.cowlH + 0.14, s * (gm.wb + 0.08)));

  const glass = [];
  // 앞, 뒤 유리: 두 단면 사이의 비탈면 가운데에 조금 띄워서
  const pane = (x0, x1, t0, t1, m) => {
    const g0 = gAt(x0), g1 = gAt(x1), y0 = yg(x0), y1 = yg(x1), z0 = g0.wt - 0.05 * g0.k, z1 = g1.wt - 0.05 * g1.k;
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l;
    const P = (t, s) => [x0 + dx * t + nx * 0.012, y0 + dy * t + ny * 0.012, s * (z0 + (z1 - z0) * t - m)];
    return face([P(t0, 1), P(t1, 1), P(t1, -1), P(t0, -1)], [nx, ny, 0]);
  };
  glass.push(pane(S.xa, S.xw, 0.05, 0.95, 0.07));
  const [r0, r1, rm] = S.rearPane || [0.06, 0.94, 0.08];
  glass.push(pane(S.xc, S.xr, r0, r1, rm));
  // 옆 창: 벨트라인 위, 앞뒤 필러와 지붕 테두리를 남긴 띠
  const dloTop = (x) => Math.min(yg(x + S.aPil), yg(x - S.cPil)) - 0.08;
  const lo = [], hi = [];
  for (let x = S.xr; x <= S.xa + 1e-6; x += 0.08) { const b = top(x) + 0.03, t = dloTop(x); if (t - b > 0.03) { lo.push([x, b]); hi.push([x, t]); } }
  if (lo.length > 1) glass.push(onSide([...lo, ...hi.reverse()], zSide, 0.012));

  const det = [], lit = [];
  // 등: 낮 색 상자 + 밤에 켜지는 조금 큰 빛 상자
  const lamp = (sx, sy, sz, x, y, z, day, night) => { det.push(box(sx, sy, sz, x, y, z, day)); lit.push(box(sx + 0.01, sy + 0.01, sz + 0.01, x + Math.sign(x) * 0.006, y, z, night)); };
  const HEAD = '#fff3d6', TAIL = '#ff2418';
  for (const xB of S.B) det.push(onSide([[xB - 0.045, top(xB) + 0.02], [xB + 0.045, top(xB) + 0.02], [xB + 0.045, dloTop(xB) + 0.01], [xB - 0.045, dloTop(xB) + 0.01]], zSide, 0.02, '#111214'));
  // 바퀴: 타이어, 휠, 바퀴집 안쪽 그늘
  S.axles.forEach((a, i) => {
    const r = i === 0 ? R : (S.Rr || R), wide = truck && i > 0, zc = (truck && i > 0 ? S.bedW / 2 : hw) - (wide ? 0.2 : 0.14);
    for (const s of [1, -1]) {
      det.push(prep(new THREE.CylinderGeometry(r, r, wide ? 0.3 : 0.21, 14).rotateX(Math.PI / 2).translate(a, r, s * zc), '#1a1b1d'));
      const rim = new THREE.CircleGeometry(r * 0.64, 14); if (s < 0) rim.rotateY(Math.PI);
      det.push(prep(rim.translate(a, r, s * (zc + (wide ? 0.152 : 0.107))), S.rim || '#a4a9ae'));
      if (!(truck && i > 0)) { const lin = new THREE.CircleGeometry(RA, 10, 0, Math.PI); if (s < 0) lin.rotateY(Math.PI); det.push(prep(lin.translate(a, R, s * (hw - 0.265)), '#0b0b0c')); }
    }
  });

  if (!truck) {
    const yN = S.noseH, yT = top(-h + 0.02) - 0.07, PLATE = '#f1f1ec';
    // 앞: 전조등, 그릴, 아래 흡기구, 번호판
    if (S.lamp === 'bar') {
      lamp(0.08, 0.035, hw * 1.55, h - 0.06, yN - 0.035, 0, '#f3f6f8', HEAD);
      for (const s of [1, -1]) lamp(0.1, 0.07, hw * 0.3, h - 0.02, yN - 0.2, s * hw * 0.6, '#dfe5e9', HEAD);
    } else for (const s of [1, -1]) lamp(0.16, 0.09, hw * 0.42, h - 0.07, yN - 0.07, s * hw * 0.58, '#e3e8eb', HEAD);
    const gh = yN - clr - 0.34;
    det.push(box(0.06, gh, hw * S.grille, h - 0.02, clr + 0.2 + gh / 2, 0, '#17181a'));
    det.push(box(0.05, 0.08, hw * 1.25, h - 0.012, clr + 0.18, 0, '#202124'));
    det.push(box(0.02, 0.11, 0.52, h + 0.016, clr + 0.29, 0, PLATE));
    // 뒤: 후미등, 번호판, 범퍼 아래
    if (S.tail === 'bar') {
      lamp(0.06, 0.04, hw * 1.6, -h + 0.02, yT, 0, '#a3141b', TAIL);
      for (const s of [1, -1]) lamp(0.08, 0.08, hw * 0.34, -h + 0.03, yT - 0.03, s * hw * 0.6, '#8f1218', TAIL);
    } else if (S.tail === 'vert') for (const s of [1, -1]) lamp(0.09, 0.3, 0.13, -h + 0.04, yT - 0.12, s * hw * 0.78, '#9a161c', TAIL);
    else for (const s of [1, -1]) lamp(0.1, 0.1, hw * 0.4, -h + 0.04, yT - 0.02, s * hw * 0.6, '#9a161c', TAIL);
    det.push(box(0.02, 0.11, 0.52, -h - 0.016, (clr + 0.16 + yT) / 2 - 0.04, 0, PLATE));
    det.push(box(0.05, 0.07, hw * 1.45, -h + 0.008, clr + 0.205, 0, '#232427'));
    if (S.clad) { // 검은 휠 아치, 사이드 몰딩
      for (const a of S.axles) for (const s of [1, -1]) { const g = new THREE.RingGeometry(RA - 0.01, RA + 0.06, 12, 1, 0, Math.PI); if (s < 0) g.rotateY(Math.PI); det.push(prep(g.translate(a, R, s * (hw + 0.006)), '#222326')); }
      const [af, ar] = S.axles;
      for (const s of [1, -1]) det.push(box(af - ar - 2 * RA, 0.14, 0.02, (af + ar) / 2, clr + 0.08, s * (hw + 0.004), '#222326'));
    }
    if (S.rails) { const g = gAt((S.xw + S.xc) / 2), x0 = S.xc + 0.3, x1 = S.xw - 0.35; for (const s of [1, -1]) det.push(box(x1 - x0, 0.05, 0.045, (x0 + x1) / 2, H + 0.018, s * (g.wt - 0.1), '#2a2b2e')); }
    if (S.sign) det.push(box(0.24, 0.14, 0.52, -0.3, H + 0.06, 0, '#f2e6b3')); // 택시 표시등
  } else {
    // 포터 앞: 전조등, 방향지시등, 그릴, 범퍼, 번호판
    for (const s of [1, -1]) { lamp(0.05, 0.15, 0.3, h + 0.005, 0.98, s * 0.58, '#e3e8eb', HEAD); det.push(box(0.05, 0.15, 0.08, h + 0.005, 0.98, s * 0.78, '#de8b2c')); }
    det.push(box(0.04, 0.16, 0.7, h + 0.005, 0.98, 0, '#202124'));
    det.push(box(0.14, 0.22, S.bedW, h + 0.02, 0.56, 0, '#4b4e52'));
    det.push(box(0.02, 0.11, 0.52, h + 0.1, 0.56, 0, '#f1f1ec'));
    // 짐칸: 바닥, 옆판, 뒷문, 앞 보호대, 차대, 흙받이, 뒤 등과 번호판
    const B = '#c9ccce', bw = S.bedW / 2, x1 = S.cab - 0.08, len = x1 + h, xm = (x1 - h) / 2;
    det.push(box(len, 0.1, S.bedW, xm, 0.83, 0, B));
    for (const s of [1, -1]) det.push(box(len, 0.4, 0.035, xm, 1.08, s * (bw - 0.018), B));
    det.push(box(0.035, 0.4, S.bedW, -h + 0.018, 1.08, 0, B));
    det.push(box(0.05, 0.8, S.bedW - 0.06, x1 - 0.03, 1.28, 0, '#3a3c40'));
    det.push(box(len, 0.18, 0.9, xm, 0.69, 0, '#1c1d1f'));
    for (const s of [1, -1]) { det.push(box(0.75, 0.03, 0.36, S.axles[1], 0.77, s * (bw - 0.2), '#1c1d1f')); lamp(0.05, 0.1, 0.22, -h - 0.01, 0.7, s * 0.66, '#a3141b', TAIL); }
    det.push(box(0.08, 0.08, 1.4, -h + 0.04, 0.62, 0, '#2a2b2d'));
    det.push(box(0.02, 0.11, 0.52, -h - 0.03, 0.72, 0, '#f1f1ec'));
  }
  return { body: mergeGeometries(body), glass: mergeGeometries(glass), detail: mergeGeometries(det), lamps: mergeGeometries(lit), len: L };
}

export const MODELS = Object.fromEntries(Object.entries(SPEC).map(([k, S]) => [k, build(S)]));
export const KINDS = Object.keys(MODELS);

// 색: [색, 비율]. 흰색 33, 회색 23, 은색 9, 검정 21, 파랑 6, 빨강 2, 갈색, 베이지 3, 초록 1 (한국 승용차 색 비율 어림)
const STD = [['#eef0ef', 20], ['#f6f5f1', 13], ['#5b5f64', 12], ['#45484d', 6], ['#787c80', 5], ['#aeb2b6', 6], ['#c9ccce', 3], ['#16171a', 14], ['#222327', 7], ['#22334d', 4], ['#3d5674', 2], ['#7a1e24', 2], ['#5d4b3d', 2], ['#9e937f', 1], ['#3e4a40', 1]];
const PAINTS = {
  morning: [['#f0f1ef', 30], ['#aeb2b6', 10], ['#5b5f64', 10], ['#16171a', 8], ['#c63a2e', 6], ['#e3c24f', 5], ['#7fb8ad', 5], ['#d9cdb4', 5], ['#3f6aa0', 5], ['#e07a35', 3]],
  carnival: [['#eef0ef', 34], ['#16171a', 26], ['#5b5f64', 16], ['#2b3c55', 8], ['#aeb2b6', 8], ['#6e5a48', 4]],
  porter: [['#f1f2f0', 70], ['#3966a8', 18], ['#b3b7bb', 8], ['#2d3036', 4]],
  taxi: [['#dc9a52', 70], ['#eef0ef', 30]],
};
PAINTS.ray = PAINTS.morning;
const pickW = (list, t) => { let s = t * list.reduce((a, [, w]) => a + w, 0); for (const [c, w] of list) { s -= w; if (s <= 0) return c; } return list[0][0]; };
export const pickPaint = (t, kind) => pickW(PAINTS[kind] || STD, t);
// 차종 비율: 캠퍼스 주차장과 캠퍼스 안 길, 동네 큰길 (트럭, 택시가 더 많다)
const MIX = {
  park: [['morning', 7], ['ray', 4], ['avante', 15], ['sonata', 15], ['grandeur', 13], ['tucson', 14], ['sorento', 13], ['carnival', 8], ['porter', 3]],
  town: [['morning', 6], ['ray', 4], ['avante', 13], ['sonata', 12], ['grandeur', 11], ['tucson', 12], ['sorento', 11], ['carnival', 9], ['porter', 10], ['taxi', 8]],
};
export const pickKind = (t, mix = 'park') => pickW(MIX[mix], t);

let MATS = null;
const mats = () => MATS || (MATS = {
  paint: new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.25 }),
  glass: new THREE.MeshStandardMaterial({ color: '#27313b', roughness: 0.12, metalness: 0.3, side: THREE.DoubleSide }),
  detail: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 }),
  lamps: new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x000000 }),
});
// 차종 하나를 n 대 그릴 InstancedMesh: [몸통(차마다 색), 유리, 칠한 부분, (lamps 면) 밤에 켜지는 등]
export function carMeshes(kind, n, lamps = false) {
  const M = MODELS[kind], m = mats();
  const out = [new THREE.InstancedMesh(M.body, m.paint, n), new THREE.InstancedMesh(M.glass, m.glass, n), new THREE.InstancedMesh(M.detail, m.detail, n)];
  if (lamps) { const l = new THREE.InstancedMesh(M.lamps, m.lamps, n); l.visible = false; l.userData.lamps = true; out.push(l); }
  return out;
}
// 밤(win 0 낮 ~ 1 밤): 달리는 차의 등 밝기
export function setCarLamps(meshes, win) {
  mats().lamps.color.setScalar(Math.min(1, win * 1.4));
  for (const m of meshes) if (m.userData.lamps) m.visible = win > 0.05;
}

export function buildCars(stalls, terrain, opts) {
  const H = opts.heightAt || meshHeight(terrain); // heightAt: 차도 다리 판 위 칸은 판 높이 (world.js, decks.js)
  const group = new THREE.Group(), colliders = [];
  const fill = opts.low ? 0.5 : 0.72;
  const placed = Object.fromEntries(KINDS.map((k) => [k, []]));
  // 이미 세운 차와 몸통이 겹치면 세우지 않는다 (사선 칸 두 줄 뒤끝이 맞닿는 자리에 긴 차 둘이 마주 서면 0.3m 겹쳤다)
  const boxes = new Map(), cell = (x, z) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
  const corners = (b) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [b.x + b.ux * b.hl * i - b.uz * b.hw * j, b.z + b.uz * b.hl * i + b.ux * b.hw * j]);
  const hits = (a, b) => {
    const A = corners(a), B = corners(b);
    for (const [px, pz] of [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]]) {
      const pa = A.map((q) => q[0] * px + q[1] * pz), pb = B.map((q) => q[0] * px + q[1] * pz);
      if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
    }
    return true;
  };
  const clash = (b) => {
    const cx = Math.floor(b.x / 8), cz = Math.floor(b.z / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of boxes.get(`${cx + i},${cz + j}`) || []) if (hits(b, o)) return true;
    return false;
  };
  for (const s of stalls) {
    if (hash(s.x, s.z) > (s.fill ?? fill)) continue; // s.fill: 칸 줄마다 차가 선 비율 (lots.js, 항공사진)
    const kind = pickKind(hash(s.z, s.x));
    const flip = hash(s.x * 3.1, s.z) < 0.25 ? -1 : 1; // 대부분 뒤로 넣는다
    const dx = s.nx * flip, dz = s.nz * flip;
    const jit = (hash(s.x * 7.3, s.z * 1.7) - 0.5) * 0.3;
    // 겹치면 통로 쪽(-n)으로 조금씩 당겨 본다 (5m 칸에 5.1m 카니발이 뒤 줄 차와 맞닿는 곳)
    let box = null;
    for (const t of [jit, -0.25, -0.45]) {
      const b = { x: s.x + s.nx * t, z: s.z + s.nz * t, ux: dx, uz: dz, hl: SPEC[kind].L / 2 + 0.05, hw: SPEC[kind].W / 2 + 0.05 };
      if (!clash(b)) { box = b; break; }
    }
    if (!box) continue;
    const { x, z } = box, key = cell(x, z);
    if (!boxes.has(key)) boxes.set(key, []);
    boxes.get(key).push(box);
    const yf = H(x + dx * 1.6, z + dz * 1.6), yb = H(x - dx * 1.6, z - dz * 1.6);
    placed[kind].push({ x, z, y: Math.min(yf, yb) + Math.abs(yf - yb) / 2, yaw: Math.atan2(-dz, dx) + (hash(s.z * 5.1, s.x) - 0.5) * 0.06, pitch: Math.atan2(yf - yb, 3.2), color: pickPaint(hash(s.x * 1.3, s.z * 9.7), kind) });
    const k = Math.max(0.6, MODELS[kind].len / 2 - 1.0);
    for (const q of [-k, k]) colliders.push({ x: x + s.nx * q, z: z + s.nz * q, r: 0.95, h: 1.5 });
  }
  const o = new THREE.Object3D(), c = new THREE.Color();
  let count = 0;
  for (const kind of KINDS) {
    const list = placed[kind];
    if (!list.length) continue;
    const meshes = carMeshes(kind, list.length);
    list.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.yaw, p.pitch, 'YZX'); o.updateMatrix();
      for (const m of meshes) m.setMatrixAt(i, o.matrix);
      meshes[0].setColorAt(i, c.set(p.color));
    });
    for (const m of meshes) { m.castShadow = opts.shadows; m.receiveShadow = opts.shadows; group.add(m); }
    count += list.length;
  }
  return { group, colliders, count };
}
