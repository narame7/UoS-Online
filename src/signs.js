// 동네 가게 간판 (사용자 2026-12: "학교 주변의 건물들, 주요 상가들, 편의점, 식당들을 다 만들어줘").
// OSM 가게·식당 점(이름 있는 amenity/shop, 캠퍼스 밖 약 850곳)을 가장 가까운 건물의 길 쪽 벽에 간판으로 붙인다.
// 한 벽에 여럿이면 1층 간판 띠에 나란히, 모자라면 2층, 3층 … (우리 동네 상가 건물처럼 층마다 간판).
// 이름 글씨는 캔버스 한 장(아틀라스)에 모아 그리고 간판 판은 한 덩어리로 합친다. 밤에는 간판이 빛난다.
// 상표 그림은 그리지 않고 가게 이름만 쓴다. 색은 업종별 팔레트에서 이름으로 고른다.
import * as THREE from 'three';
import { roadW } from './landscape.js';

// 간판을 달지 않는 장소 (가게가 아닌 곳, 따로 그리는 곳)
const SKIP = new Set(['police', 'school', 'kindergarten', 'place_of_worship', 'bicycle_rental', 'townhall', 'social_facility', 'peak', 'yes',
  'parking', 'toilets', 'bench', 'shelter', 'fire_station', 'community_centre', 'library', 'university', 'college', 'fuel', 'post_box', 'atm',
  'vending_machine', 'waste_basket', 'drinking_water', 'charging_station', 'bus_station', 'taxi', 'grave_yard', 'clock']);
const PAL = {
  food: [['#b8302a', '#fff'], ['#d0661c', '#fff'], ['#7e2a1c', '#f6e7c8'], ['#e2a91f', '#3a2410'], ['#2f5d3a', '#fff'], ['#1f3f6e', '#fff'], ['#f3efe4', '#a8261d'], ['#141414', '#f1c84b']],
  cafe: [['#2e4a3a', '#f3efe4'], ['#5a3d2b', '#f3efe4'], ['#f4efe6', '#3b2a1e'], ['#1c1c1c', '#ffffff'], ['#8a6d4b', '#ffffff']],
  store: [['#1d6fb8', '#ffffff'], ['#5b2c83', '#ffffff'], ['#1f8a4c', '#ffffff'], ['#f2f2f2', '#1d6fb8'], ['#e8b51c', '#2b2b2b']],
  night: [['#1b1f3a', '#f5d36b'], ['#3a1420', '#ffd9a0'], ['#0f2b2b', '#9ff0e0'], ['#141414', '#ff6a6a']],
  beauty: [['#f2c4d0', '#5a2a3a'], ['#ffffff', '#c2416b'], ['#2b2b2b', '#f2c4d0'], ['#b98fc9', '#ffffff']],
  care: [['#ffffff', '#1b7f5b'], ['#1b7f5b', '#ffffff'], ['#ffffff', '#1d5fa8']],
  other: [['#2c3e50', '#ffffff'], ['#f4f1ea', '#2c3e50'], ['#c0392b', '#ffffff'], ['#16a085', '#ffffff'], ['#f39c12', '#2b2b2b'], ['#34495e', '#f4d03f']],
};
const GROUP = {
  restaurant: 'food', fast_food: 'food', food_court: 'food', bakery: 'food', butcher: 'food', deli: 'food',
  cafe: 'cafe', ice_cream: 'cafe', tea: 'cafe',
  convenience: 'store', supermarket: 'store', greengrocer: 'store', variety_store: 'store',
  bar: 'night', pub: 'night', karaoke_box: 'night', nightclub: 'night',
  beauty: 'beauty', hairdresser: 'beauty', cosmetics: 'beauty', nails: 'beauty',
  doctors: 'care', dentist: 'care', pharmacy: 'care', clinic: 'care', hospital: 'care', optician: 'care', veterinary: 'care',
};
const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

function polyArea(P) { let a = 0; for (let i = 0; i < P.length; i++) { const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % P.length]; a += x0 * z1 - x1 * z0; } return a / 2; }
function pip(x, z, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }
function segDist(x, z, ax, az, bx, bz) {
  const ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez || 1e-9;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L));
  return Math.hypot(x - ax - ex * t, z - az - ez * t);
}

// 간판을 달 가게 점과 그 건물 벽 (건물 외관을 고르기 전에: 가게가 있는 건물은 1층을 상가로)
export function planSigns(data) {
  const G = 20, cells = new Map();
  const bs = data.buildings.filter((b) => !b.campus && !b.custom && !b.canopy && b.pts.length >= 3);
  for (const b of bs) {
    let a = 1e9, c = -1e9, d = 1e9, e = -1e9;
    for (const [x, z] of b.pts) { a = Math.min(a, x); c = Math.max(c, x); d = Math.min(d, z); e = Math.max(e, z); }
    for (let i = Math.floor(a / G); i <= Math.floor(c / G); i++) for (let j = Math.floor(d / G); j <= Math.floor(e / G); j++) {
      const k = `${i},${j}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(b);
    }
  }
  // 길 조각 격자: 벽 바깥이 길 쪽인지 본다
  const RG = 25, rcells = new Map();
  for (const r of data.roads) {
    if (r.area || r.tn || r.pts.length < 2 || r.t === 'steps') continue;
    const h = (roadW(r) || 3) / 2;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], s = { ax, az, bx, bz, h };
      for (let x = Math.floor(Math.min(ax, bx) / RG); x <= Math.floor(Math.max(ax, bx) / RG); x++) for (let z = Math.floor(Math.min(az, bz) / RG); z <= Math.floor(Math.max(az, bz) / RG); z++) {
        const k = `${x},${z}`; if (!rcells.has(k)) rcells.set(k, []); rcells.get(k).push(s);
      }
    }
  }
  const onRoad = (x, z) => (rcells.get(`${Math.floor(x / RG)},${Math.floor(z / RG)}`) || []).some((s) => segDist(x, z, s.ax, s.az, s.bx, s.bz) < s.h + 1);
  const near = (x, z) => {
    const out = new Set();
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of cells.get(`${Math.floor(x / G) + i},${Math.floor(z / G) + j}`) || []) out.add(b);
    return [...out];
  };
  const signs = [];
  for (const p of data.pois) {
    if (p.campus || !p.name || SKIP.has(p.cat)) continue;
    const [x, z] = p.p;
    const cand = near(x, z);
    let b = cand.find((q) => pip(x, z, q.pts));
    if (!b) {
      let best = 12;
      for (const q of cand) for (let i = 0; i < q.pts.length; i++) {
        const [ax, az] = q.pts[i], [bx, bz] = q.pts[(i + 1) % q.pts.length], d = segDist(x, z, ax, az, bx, bz);
        if (d < best) { best = d; b = q; }
      }
    }
    if (!b) continue;
    const P = polyArea(b.pts) < 0 ? b.pts.slice().reverse() : b.pts;
    let pick = null, ps = 1e9;
    for (let i = 0; i < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], len = Math.hypot(bx - ax, bz - az);
      if (len < 2.6) continue;
      const nx = (bz - az) / len, nz = -(bx - ax) / len, mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const road = [2.5, 5, 8].some((d) => onRoad(mx + nx * d, mz + nz * d));
      const s = segDist(x, z, ax, az, bx, bz) + (road ? 0 : 8) - Math.min(len, 12) * 0.15;
      if (s < ps) { ps = s; pick = { i, ax, az, bx, bz, len, nx, nz }; }
    }
    if (!pick) continue;
    b.shop = true;
    signs.push({ poi: p, b, edge: pick });
  }
  return signs;
}

// 간판 판: 건물 높이(b.base, siteHeights 뒤)와 층 높이를 알아야 하므로 건물을 지은 뒤에
export function buildSigns(signs, floorOf, opts = {}) {
  const group = new THREE.Group();
  if (!signs.length) return { group, spots: new Map(), setNight() {} };
  // 1) 벽마다 층별로 나누기
  const walls = new Map();
  for (const s of signs) {
    const k = `${s.b.id}:${s.edge.i}:${s.b.pts.length}`;
    if (!walls.has(k)) walls.set(k, { b: s.b, e: s.edge, list: [] });
    walls.get(k).list.push(s);
  }
  // 2) 글씨 아틀라스 (선반 쌓기). 간판 높이 H 에 글씨 칸 높이 SH px
  const SH = 26, AW = 2048, items = [];
  const font = (px) => `bold ${px}px "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "Nanum Gothic", sans-serif`;
  // 글꼴 글은 한 번만 넣고(넣을 때마다 글꼴을 다시 읽는다), 같은 이름(편의점, 카페 체인) 폭은 한 번만 잰다. 잰 값은 같다
  const meas = document.createElement('canvas').getContext('2d'), width28 = new Map();
  meas.font = font(28);
  for (const w of walls.values()) {
    const { b, e } = w;
    const base = b.base ?? b.y0, floorH = floorOf(b);
    const top = Math.max(base + b.h, b.y1 + floorH * 0.9), paraH = Math.min(0.9, (top - base) * 0.12);
    const n = Math.max(1, Math.round((top - paraH - base) / floorH)), fh = (top - paraH - base) / n;
    let floor = 0, used = 0.3;
    const rows = [[]];
    for (const s of w.list) {
      const name = s.poi.name.trim();
      let tw = width28.get(name);
      if (tw === undefined) { tw = meas.measureText(name).width; width28.set(name, tw); }
      const H = Math.min(0.62, fh * 0.2);
      let W = Math.min(Math.max(1.6, (tw / 28) * H * 1.15 + H * 0.9), 6.5, e.len - 0.6);
      if (W < 1.2) continue;
      if (used + W > e.len - 0.3 && rows[floor].length) { floor++; used = 0.3; rows.push([]); }
      if (floor >= n || floor > 4) break;
      rows[floor].push({ s, name, W, H });
      used += W + 0.3;
    }
    rows.forEach((row, f) => {
      const tot = row.reduce((a, r) => a + r.W, 0) + 0.3 * (row.length - 1);
      let t = (e.len - tot) / 2;
      for (const r of row) {
        items.push({ ...r, e, y: base + f * fh + fh * 0.86, t0: t, t1: t + r.W });
        t += r.W + 0.3;
      }
    });
  }
  // 칸 크기: 폭은 간판 가로세로 비율대로
  let cx = 0, cy = 0;
  for (const it of items) {
    it.pw = Math.min(AW - 4, Math.max(40, Math.round(SH * it.W / it.H)));
    if (cx + it.pw > AW) { cx = 0; cy += SH + 2; }
    it.px = cx; it.py = cy; cx += it.pw + 2;
  }
  const AH = Math.min(4096, 2 ** Math.ceil(Math.log2(cy + SH + 2)));
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
  const g = cv.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let curPx = 0; const setPx = (px) => { if (px !== curPx) { g.font = font(px); curPx = px; } };
  for (const it of items) {
    if (it.py + SH > AH) { it.skip = true; continue; }
    const grp = GROUP[it.s.poi.cat] || 'other', pal = PAL[grp], [bg, fg] = pal[hash(it.name) % pal.length];
    g.fillStyle = bg; g.fillRect(it.px, it.py, it.pw, SH);
    g.fillStyle = fg;
    let px = 19; setPx(px);
    while (px > 10 && g.measureText(it.name).width > it.pw - 14) { px -= 2; setPx(px); }
    g.fillText(it.name, it.px + it.pw / 2, it.py + SH / 2 + 1, it.pw - 10);
    // 테두리 띠
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(it.px, it.py, it.pw, 2); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(it.px, it.py + SH - 2, it.pw, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  // 3) 판 (앞면 + 위·아래·양옆, 벽에서 6cm 띄워 10cm 두께)
  const pos = [], nor = [], uv = [];
  // 반시계(앞면): 건물 벽(world.js)과 같은 돌림 (a, c, b), (a, d, c)
  const quad = (a, b, c, d, n, ua, ub, uc, ud) => {
    for (const [p, u] of [[a, ua], [c, uc], [b, ub], [a, ua], [d, ud], [c, uc]]) { pos.push(...p); nor.push(...n); uv.push(...u); }
  };
  for (const it of items) {
    if (it.skip) continue;
    const { e } = it, ux = (e.bx - e.ax) / e.len, uz = (e.bz - e.az) / e.len, off0 = 0.06, off1 = 0.16;
    const P = (t, y, o) => [e.ax + ux * t + e.nx * o, y, e.az + uz * t + e.nz * o];
    const y0 = it.y - it.H / 2, y1 = it.y + it.H / 2;
    const u0 = (it.px + 0.5) / AW, u1 = (it.px + it.pw - 0.5) / AW, v1 = 1 - (it.py + 0.5) / AH, v0 = 1 - (it.py + SH - 0.5) / AH;
    const bgU = [u0 + 1 / AW, (v0 + v1) / 2];
    // 바깥에서 보면 벽 방향(+u)이 왼쪽: 글씨가 바로 읽히게 u 를 뒤집는다
    quad(P(it.t0, y0, off1), P(it.t1, y0, off1), P(it.t1, y1, off1), P(it.t0, y1, off1), [e.nx, 0, e.nz], [u1, v0], [u0, v0], [u0, v1], [u1, v1]);
    quad(P(it.t0, y1, off1), P(it.t1, y1, off1), P(it.t1, y1, off0), P(it.t0, y1, off0), [0, 1, 0], bgU, bgU, bgU, bgU);
    quad(P(it.t0, y0, off0), P(it.t1, y0, off0), P(it.t1, y0, off1), P(it.t0, y0, off1), [0, -1, 0], bgU, bgU, bgU, bgU);
    quad(P(it.t0, y0, off0), P(it.t0, y0, off1), P(it.t0, y1, off1), P(it.t0, y1, off0), [-ux, 0, -uz], bgU, bgU, bgU, bgU);
    quad(P(it.t1, y0, off1), P(it.t1, y0, off0), P(it.t1, y1, off0), P(it.t1, y1, off1), [ux, 0, uz], bgU, bgU, bgU, bgU);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.55, metalness: 0.05 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = !!opts.shadows;
  group.add(mesh);
  // 간판 앞 땅 자리 (가게 점 → {x, z}): 간판 가운데에서 길 쪽으로 1.3m. 가게 장소(game.js)는 이 자리에서 F 를 누른다
  //   (사용자 2026-12-07 "같은 건물인 경우 가게 간판 앞에 가면 f 누를 수 있게, 각각 가게마다 다르게")
  //   층마다 간판이 겹쳐 서면 자리도 겹치니, 벽 하나의 간판들을 가로 순서(같으면 아래층 먼저)대로 벽을 따라 고르게 나눠 선다
  const spots = new Map(), byWall = new Map();
  for (const it of items) if (!it.skip) { if (!byWall.has(it.e)) byWall.set(it.e, []); byWall.get(it.e).push(it); }
  for (const [e, list] of byWall) {
    list.sort((a, b) => (a.t0 + a.t1) - (b.t0 + b.t1) || a.y - b.y);
    const ux = (e.bx - e.ax) / e.len, uz = (e.bz - e.az) / e.len;
    list.forEach((it, k) => { const t = list.length === 1 ? (it.t0 + it.t1) / 2 : (k + 0.5) * e.len / list.length; spots.set(it.s.poi, { x: e.ax + ux * t + e.nx * 1.3, z: e.az + uz * t + e.nz * 1.3 }); });
  }
  group.userData.count = items.filter((it) => !it.skip).length;
  group.userData.total = items.length;
  return { group, spots, setNight: (win) => { mat.emissiveIntensity = win * 0.85; } };
}
