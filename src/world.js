// 캠퍼스 세계 만들기: 지형, 바닥 그림, 건물, 나무, 물, 충돌 정보
import * as THREE from 'three';
import { splitTwoSided } from './twosided.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { FACADES, ROWS, FLOOR_V, paintFacade, townRoof } from './facades.js';
import { buildLandscape, roadW, LANDMARKS } from './landscape.js';
import { buildPaths, paverPattern, meshHeight } from './paths.js';
import { openRevisit } from './revisit.js';
import { paintReady, paintJob } from './paintjobs.js';
import { Brush, drawBrush } from './brush.js';
import { planGates, buildGates } from './gates.js';
import { grassTint } from './season.js';
import { planEntrances, entranceWalks, buildEntrances, surfaceHeight, LOOKS } from './entrances.js';
import { planCourts, buildCourts } from './courts.js';
import { planStadium, buildStadium } from './stadium.js';
import { planBridges, buildBridges } from './bridges.js';
import { planDecks, buildDecks } from './decks.js';
import { buildCars } from './cars.js';
import { buildDepotBuses } from './buses.js';
import { buildTraffic } from './traffic.js';
import { planRails, buildRails } from './rail.js';
import { prepMusic, buildMusic, planMusicLawn, buildMusicLawn } from './music.js';
import { planSunken, sunkenHeights, sunkenHoleUniforms, buildSunken } from './sunken.js';
import { planTerraces, buildTerraces } from './terraces.js';
import { gradeHqPlaza, buildHqPlaza, planHqJunction } from './hqplaza.js';
import { prepLevels, gradeLevels, buildLevels } from './levels.js';
import { planFountain, buildFountain, gradeBaebong, gradeBaebongEast } from './fountain.js';
import { planRest, buildRest } from './rest.js';
import { STU_KEEP, buildStuHall } from './stuhall.js';
import { buildBanners, BANNER_KEEP } from './banners.js';
import { planGarage, garageHeights, garageHoles, garageVisible, garageHoleAt, buildGarage } from './garage.js';
import { planWells, wellHeights, wellHoles, wellHoleAt, courtAt, buildWells } from './lightwell.js';
import { planLots, gradeLots, raiseLots, LOOSE_CARS, LOT_TREES } from './lots.js';
import { STREET_TREES } from './streettrees.js'; // 캠퍼스 밖 큰길 가로수 (항공사진 자리)
import { planLanes } from './lanes.js';
import { buildSignals } from './signals.js';
import { planSigns, buildSigns } from './signs.js';
import { buildEmblems } from './emblem.js';
import { buildHaetae } from './haetae.js';
import { buildParasols } from './parasols.js';
import { buildRockBanks, rockBankKeep } from './rockbank.js';
import { planOutStairs, buildOutStairs } from './outstairs.js';
import { buildEscalators } from './escalator.js';
import { buildAlleyGates } from './alleygate.js';
import { cutRoads } from './roadcut.js';
import { buildTactile } from './tactile.js';
import { buildRoadBits } from './roadbits.js';
import { buildFences } from './fences.js';
import { buildMapBoards, MAP_BOARD_KEEP } from './mapboards.js';
import { planBusStops, buildBusStops } from './busstops.js';
import { planPoles, buildPoles } from './poles.js';
import { faceMatch, buildWallArt, buildIvy, buildEave, buildGableTrim, buildRoofProps, buildFrame3d, buildLouvers, buildCrown, setIvySeason, setWallArtNight, shadeLift } from './wallart.js';

// 계절 값 (바닥 잔디 색, 눈 덮임). 바닥과 지붕 셰이더가 함께 쓴다
const SEASON_U = { uGrass: { value: new THREE.Vector3(1, 1, 1) }, uSnow: { value: 0 } };

// ------------------------------------------------------------ 작은 도구
// 작은 모자이크 타일 (4 x 4 장, 줄눈과 장마다 조금 다른 갈색): 전농관 옆면 창 밑 판
const TILE_TEX = new Map();
function tileTexture(hex) {
  if (TILE_TEX.has(hex)) return TILE_TEX.get(hex);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), base = new THREE.Color(hex);
  g.fillStyle = '#cbbfae'; g.fillRect(0, 0, 64, 64);
  let s = 7;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    s = (s * 16807) % 2147483647; const k = 0.85 + (s % 1000) / 1000 * 0.3;
    g.fillStyle = '#' + base.clone().multiplyScalar(k).getHexString(); g.fillRect(i * 16 + 1, j * 16 + 1, 14, 14);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  TILE_TEX.set(hex, t); return t;
}

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pointInPoly(x, z, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}

export function polyBounds(pts) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, z] of pts) { if (x < a) a = x; if (z < b) b = z; if (x > c) c = x; if (z > d) d = z; }
  return { minx: a, minz: b, maxx: c, maxz: d };
}

// 점에서 다각형 테두리까지 가장 가까운 점
export function closestOnPoly(x, z, pts) {
  let best = Infinity, bx = 0, bz = 0, nx = 0, nz = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[j][0], az = pts[j][1], ex = pts[i][0] - ax, ez = pts[i][1] - az;
    const L = ex * ex + ez * ez || 1e-9;
    let t = ((x - ax) * ex + (z - az) * ez) / L;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + ex * t, pz = az + ez * t;
    const d = (x - px) ** 2 + (z - pz) ** 2;
    if (d < best) { best = d; bx = px; bz = pz; nx = ez; nz = -ex; }
  }
  return { d: Math.sqrt(best), x: bx, z: bz, nx, nz };
}

function polyArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return a / 2;
}

// ------------------------------------------------------------ 지형
export class Terrain {
  constructor(t) {
    this.x0 = t.x0; this.z0 = t.z0; this.step = t.step; this.nx = t.nx; this.nz = t.nz;
    this.h = new Float32Array(t.nx * t.nz);
    t.h.forEach((row, j) => row.forEach((v, i) => { this.h[j * t.nx + i] = v / 10; }));
    this.w = (t.nx - 1) * t.step;
    this.d = (t.nz - 1) * t.step;
    this.flats = []; // 옹벽으로 올린 평평한 마당 {pts, y, minx..}: 격자(5m)보다 가는 가장자리 안은 마당 높이 (levels.js)
  }
  heightAt(x, z) {
    for (const f of this.flats) if (x >= f.minx && x <= f.maxx && z >= f.minz && z <= f.maxz && pointInPoly(x, z, f.pts)) return f.f ? f.f(x, z) : f.y; // f: 기운 판 (levels.js 경사로)
    let fx = (x - this.x0) / this.step, fz = (z - this.z0) / this.step;
    fx = Math.min(Math.max(fx, 0), this.nx - 1.0001);
    fz = Math.min(Math.max(fz, 0), this.nz - 1.0001);
    const i = fx | 0, j = fz | 0, ax = fx - i, az = fz - j, n = this.nx, h = this.h;
    return h[j * n + i] * (1 - ax) * (1 - az) + h[j * n + i + 1] * ax * (1 - az)
      + h[(j + 1) * n + i] * (1 - ax) * az + h[(j + 1) * n + i + 1] * ax * az;
  }
  // 다각형 안쪽 지형을 level 아래로 낮춘다 (연못)
  carve(pts, level) {
    const b = polyBounds(pts);
    for (let j = 0; j < this.nz; j++) {
      const z = this.z0 + j * this.step;
      if (z < b.minz - this.step || z > b.maxz + this.step) continue;
      for (let i = 0; i < this.nx; i++) {
        const x = this.x0 + i * this.step;
        if (x < b.minx - this.step || x > b.maxx + this.step) continue;
        // 물 안은 깊게, 물가 한 칸 안쪽은 얕게(돌 물가 밑), 바깥 가까운 점은 수면보다 조금 높게 (물가가 도랑이 되지 않게)
        const inside = pointInPoly(x, z, pts), d = closestOnPoly(x, z, pts).d;
        if (inside) this.h[j * this.nx + i] = Math.min(this.h[j * this.nx + i], d < this.step ? level - 0.45 : level - 1.2);
        else if (d < this.step * 0.8) this.h[j * this.nx + i] = Math.min(this.h[j * this.nx + i], level + 0.15);
      }
    }
  }
  // 다각형 안을 level 높이로 평평하게 다지고, 바깥 blend m 안에서 원래 땅으로 부드럽게 잇는다 (운동장, 건물 터)
  grade(pts, level, blend = 8, maxDiff = Infinity) {
    const b = polyBounds(pts), pad = blend + this.step, edge = this.step * 0.75;
    for (let j = 0; j < this.nz; j++) {
      const z = this.z0 + j * this.step;
      if (z < b.minz - pad || z > b.maxz + pad) continue;
      for (let i = 0; i < this.nx; i++) {
        const x = this.x0 + i * this.step;
        if (x < b.minx - pad || x > b.maxx + pad) continue;
        const d = pointInPoly(x, z, pts) ? 0 : closestOnPoly(x, z, pts).d;
        if (d > edge + blend) continue;
        const t = Math.max(0, d - edge) / blend, s = t * t * (3 - 2 * t), k = j * this.nx + i, h0 = this.h[k];
        this.h[k] = Math.min(h0 + maxDiff, Math.max(h0 - maxDiff, level * (1 - s) + h0 * s));
      }
    }
  }
  // 면 안(가장자리 한 칸까지)의 땅을 y 아래로 (단 밑으로 땅이 삐져나오지 않게)
  clampBelow(pts, y) {
    const b = polyBounds(pts), edge = this.step * 0.75;
    for (let j = 0; j < this.nz; j++) {
      const z = this.z0 + j * this.step;
      if (z < b.minz - edge || z > b.maxz + edge) continue;
      for (let i = 0; i < this.nx; i++) {
        const x = this.x0 + i * this.step;
        if (x < b.minx - edge || x > b.maxx + edge) continue;
        if (!pointInPoly(x, z, pts) && closestOnPoly(x, z, pts).d > edge) continue;
        const k = j * this.nx + i;
        this.h[k] = Math.min(this.h[k], y);
      }
    }
  }
  inBounds(x, z, m = 0) {
    return x > this.x0 + m && x < this.x0 + this.w - m && z > this.z0 + m && z < this.z0 + this.d - m;
  }
}

// ------------------------------------------------------------ 공간 격자 (충돌, 근처 찾기)
export class Grid {
  constructor(cell = 24) { this.cell = cell; this.map = new Map(); }
  key(i, j) { return i * 100003 + j; }
  add(item, b) {
    const c = this.cell;
    for (let i = Math.floor(b.minx / c); i <= Math.floor(b.maxx / c); i++)
      for (let j = Math.floor(b.minz / c); j <= Math.floor(b.maxz / c); j++) {
        const k = this.key(i, j);
        if (!this.map.has(k)) this.map.set(k, []);
        this.map.get(k).push(item);
      }
  }
  query(x, z, r = 0) {
    const c = this.cell, out = new Set();
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
      for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
        const a = this.map.get(this.key(i, j));
        if (a) for (const it of a) out.add(it);
      }
    return out;
  }
}

// ------------------------------------------------------------ 색, 무늬

// 잡음 화소 (RGBA, 회색): 바닥 그림 결 무늬(그림 일꾼에게 화소로 보낸다)와 detail 텍스처가 같이 쓴다
function noisePixels(size, seed, amp) {
  const d = new Uint8ClampedArray(size * size * 4);
  const r = rng(seed);
  for (let i = 0; i < size * size; i++) {
    const v = 128 + (r() - 0.5) * amp * 2;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  return d;
}
function noiseCanvas(size, seed, amp = 40) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  img.data.set(noisePixels(size, seed, amp));
  g.putImageData(img, 0, 0);
  return c;
}

// 바닥 그림: 땅, 잔디, 숲, 운동장, 길을 한 장의 큰 텍스처에 그린다
// 바닥 그림: 잔디, 숲, 운동장, 주차장, 건물 앞 화강석 포장, 광장, 흙길.
// 보도와 차도도 같은 색으로 조금 좁게 칠해 두고, 또렷한 모양은 paths.js 의 띠가 그 위에 덮는다.
// mask 캔버스에는 재료를 칠해 두고(빨강 = 벽돌, 초록 = 판석, 파랑 = 아스팔트) 바닥 셰이더가 무늬를 입힌다.

// rect: { x0, z0, w, d } 이 사각형을 size x size 그림에 담는다 (캠퍼스 둘레는 촘촘한 그림, 넓힌 동네까지는 거친 그림)
// 선 P 를 1m 마다 끊어 inside(x, z) 가 아닌 토막들만 (길이 1m 넘는 것)
function runsOutside(P, inside) {
  const runs = []; let cur = [];
  for (let i = 1; i < P.length; i++) {
    const [ax, az] = P[i - 1], [bx, bz] = P[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
      if (inside(x, z)) { if (cur.length > 1) runs.push(cur); cur = []; } else cur.push([x, z]);
    }
  }
  if (cur.length > 1) runs.push(cur);
  return runs;
}

const mkCanvas = (w, h) => { const t = document.createElement('canvas'); t.width = w; t.height = h; return t; }; // drawBrush 무늬 캔버스
function paintGround(data, rect, size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const mc = document.createElement('canvas'); mc.width = mc.height = size / 2;
  // 붓질은 적기만 하고 (Brush) 그리기는 그림 일꾼이 한다 (brush.js, 맨 끝 paintJob). 적는 차례·값은 예전에 바로 그리던 것과 같다
  const g = new Brush(), gm = new Brush();
  const sx = size / rect.w, sz = size / rect.d;
  const X = (x) => (x - rect.x0) * sx, Z = (z) => (z - rect.z0) * sz;
  const path = (ctx, pts, close) => {
    ctx.beginPath();
    pts.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z))));
    if (close) ctx.closePath();
  };
  gm.setTransform(0.5, 0, 0, 0.5, 0, 0);
  gm.fillStyle = '#000'; gm.fillRect(0, 0, size, size);
  const MAT = { brick: '#ff0000', slab: '#00ff00', asphalt: '#0000ff', none: '#000000' };
  const fill = (pts, color, mat) => {
    path(g, pts, true); g.fillStyle = color; g.fill();
    if (mat) { path(gm, pts, true); gm.fillStyle = MAT[mat]; gm.fill(); }
  };
  const stroke = (pts, color, w, mat, dash) => {
    path(g, pts, false); g.strokeStyle = color; g.lineWidth = w * sx; if (dash) g.setLineDash(dash.map((v) => v * sx)); g.stroke(); if (dash) g.setLineDash([]);
    if (mat) { path(gm, pts, false); gm.strokeStyle = MAT[mat]; gm.lineWidth = w * sx; gm.stroke(); }
  };
  g.lineJoin = gm.lineJoin = 'round'; g.lineCap = gm.lineCap = 'round';
  const inCampus = (pts) => { const m = pts[Math.floor(pts.length / 2)]; return pointInPoly(m[0], m[1], data.campus); };

  // 동네 바닥, 캠퍼스 잔디
  g.fillStyle = '#86847e'; g.fillRect(0, 0, size, size);
  fill(data.campus, '#6e8f4e');

  const order = {
    'landuse=forest': 1, 'natural=wood': 1, 'natural=scrub': 1, 'leisure=park': 2, 'leisure=garden': 3,
    'landuse=grass': 3, 'landuse=meadow': 3, 'landuse=flowerbed': 4, 'leisure=playground': 5,
    'leisure=sports_centre': 5, 'area:paved': 5, 'area:dirt': 5, 'area:mulch': 5, 'amenity=parking': 6, 'leisure=track': 6.5, 'leisure=pitch': 7, 'natural=water': 9, // 트랙(속까지 찬 면)을 먼저, 그 안 경기장을 위에 (전일중 인조잔디)
  };
  const areas = data.areas.filter((a) => order[a.t]).sort((a, b) => order[a.t] - order[b.t]);
  const mulch = (a) => { // 검은 덮개 흙, 사이사이 낮은 풀포기 (연두, 초록, 마른 풀빛)
    fill(a.pts, a.soil || '#3a342d', 'none'); // soil, tufts: 다른 흙빛·풀포기 수 (시대인재관 서쪽 맨흙 화단)
    const r = rng(4711), b = polyBounds(a.pts), cols = ['#9aa64a', '#6f8a3c', '#8c7a4e'];
    for (let i = 0; i < (a.tufts ?? 2500); i++) {
      const x = b.minx + r() * (b.maxx - b.minx), z = b.minz + r() * (b.maxz - b.minz);
      if (!pointInPoly(x, z, a.pts)) continue;
      g.fillStyle = cols[i % 3]; g.fillRect(X(x), Z(z), 1, 1);
    }
  };
  for (const a of areas) {
    switch (a.t) {
      case 'landuse=forest': case 'natural=wood': case 'natural=scrub': fill(a.pts, '#4c6a37'); break;
      case 'leisure=park': fill(a.pts, a.campus ? '#6f9550' : '#6a8a4c'); break;
      case 'leisure=garden': case 'landuse=grass': case 'landuse=meadow': fill(a.pts, '#77a056'); break;
      case 'landuse=flowerbed': {
        fill(a.pts, '#6f9a4f');
        const r = rng(a.pts.length * 977), b = polyBounds(a.pts);
        const cols = ['#e9a3c0', '#f4d35e', '#ffffff', '#e85d75'];
        for (let i = 0; i < 160; i++) {
          const x = b.minx + r() * (b.maxx - b.minx), z = b.minz + r() * (b.maxz - b.minz);
          if (!pointInPoly(x, z, a.pts)) continue;
          g.fillStyle = cols[i % 4]; g.fillRect(X(x), Z(z), 2, 2);
        }
        break;
      }
      case 'leisure=playground': fill(a.pts, '#c7a26b'); break;
      case 'leisure=sports_centre': fill(a.pts, '#b9b2a3', 'slab'); break;
      case 'area:paved': fill(a.pts, a.color || '#c3beb4', a.mat || 'slab'); break; // 건물 앞 포장 마당 (sunken.js, rest.js). color/mat: 다른 빛 띠. stripes 는 paths.js 가 판으로
      case 'area:dirt': fill(a.pts, '#a39275', 'none'); break; // 공터 흙바닥 (없어진 농구장 자리)
      case 'area:mulch': mulch(a); break; // 검은 덮개 흙 화단 (POND_GARDEN_BED, rest.js)
      case 'amenity=parking': fill(a.pts, '#55575a', 'asphalt'); break;
      case 'leisure=pitch': {
        const nm = a.name || '';
        // 테니스장, 농구장은 courts.js 가 코트를 그린다. 바닥 그림은 멀리서 보일 색만
        if (a.sport === 'tennis') { fill(a.pts, '#a8644e', 'none'); break; }
        if (a.sport === 'basketball') { fill(a.pts, '#557f66', 'none'); break; }
        if (a.sport === 'jokgu') { fill(a.pts, '#5e8a5f', 'none'); break; }
        if (a.surface === 'concrete') { fill(a.pts, '#8e8d87', 'none'); break; } // 콘크리트 마당 (rest.js: 삼육치과병원 남쪽)
        if (a.surface === 'dirt') { // 흙 운동장 (rest.js: 전농중). lanes: 붉은 달리기 길 [짧은 변 두 점, 먼 끝 두 점], n 레인 흰 선
          fill(a.pts, '#c4ae89', 'none');
          for (const L of a.lanes || []) {
            fill(L.pts, '#b4513c', 'none');
            const [p0, p1, p2, p3] = L.pts, at = (u, v, t) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];
            g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = Math.max(1, 0.08 * sx);
            for (let k = 1; k < L.n; k++) { path(g, [at(p0, p1, k / L.n), at(p3, p2, k / L.n)], false); g.stroke(); }
          }
          break;
        }
        const color = nm === '운동장' && a.campus ? '#5f9a46' : '#5c9446';
        fill(a.pts, color);
        path(g, a.pts, true); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1, 0.25 * sx); g.stroke();
        break;
      }
      case 'leisure=track': fill(a.pts, '#b4513c'); break;
      case 'natural=water': fill(a.pts, '#4a4f3a'); break; // 물 밑과 물가 흙 (돌 물가 사이로 보일 때 진흙빛)
    }
  }

  // 철도 부지와 선로 밑 자갈
  for (const a of data.areas) if (a.t === 'landuse=railway') fill(a.pts, '#7d786f');
  for (const r of data.rails || []) stroke(r.pts, '#6a645b', 4.2);

  // 건물 앞 포장: 캠퍼스는 화강석 판석
  for (const b of data.buildings) {
    if (b.campus) { stroke([...b.pts, b.pts[0]], '#bab6ad', 3.2, 'slab'); fill(b.pts, '#bab6ad', 'slab'); }
    else { stroke([...b.pts, b.pts[0]], '#9b9589', 2); fill(b.pts, '#9d978b'); }
  }
  for (const a of areas) if (a.t === 'area:mulch' && a.wallBed) mulch(a); // 벽 밑 화단 (rest.js SIDAE_BED): 위 건물 앞 판석 띠(벽에서 1.6m)보다 나중에

  // 보행 광장(면)
  for (const r of data.roads.filter((r) => r.area && r.pts.length > 3 && !r.onDeck)) { // onDeck: 차도 다리 판 위 인도 면 (decks.js)
    if (r.paving === 'brick') fill(r.pts, '#ad6f5c', 'brick');
    else fill(r.pts, inCampus(r.pts) ? '#bcb7ad' : '#b0aba1', 'slab');
  }

  const rank = { footway: 0, path: 0, steps: 1, cycleway: 0, pedestrian: 1, track: 0, service: 2, living_street: 2, unclassified: 3, residential: 3, tertiary: 4, secondary_link: 4, secondary: 5 };
  const roads = data.roads.filter((r) => !r.area && rank[r.t] !== undefined).sort((a, b) => rank[a.t] - rank[b.t]);
  const isCar = (t) => rank[t] >= 2;
  // 보행로 (띠보다 조금 좁게). 사람이 가로질러 다니는 흙·포장 마당(walkOpen, rest.js) 안 토막은 칠하지 않는다
  const openYard = data.areas.filter((a) => a.walkOpen);
  const oyB = openYard.map((a) => polyBounds(a.pts)); // 테두리 상자 밖이면 안을 묻지 않는다 (1m 마다 묻는다, 결과 같음)
  const inOpenYard = (x, z) => openYard.some((a, k) => { const B = oyB[k]; return x >= B.minx && x <= B.maxx && z >= B.minz && z <= B.maxz && pointInPoly(x, z, a.pts); });
  for (const r of roads) {
    if (isCar(r.t)) continue;
    const w = roadW(r) || 2, campus = inCampus(r.pts);
    if (r.t === 'footway' || r.t === 'cycleway' || r.t === 'pedestrian') for (const run of openYard.length ? runsOutside(r.pts, inOpenYard) : [r.pts]) stroke(run, campus ? '#d3d0c8' : r.t === 'pedestrian' ? '#b0aba1' : '#a9a59c', w - 0.2, 'slab');
    else if (r.t === 'path' || r.t === 'track') stroke(r.pts, campus ? '#c0a77f' : '#8d7759', w);
    else if (r.t === 'steps' && !r.hidden) stroke(r.pts, '#c4c0b6', w - 0.2, 'slab');
  }
  // 차도: 막다른 끝은 네모나게 (3D 길도 거기서 네모나게 끝난다. 둥근 끝을 그리면 길 끝 너머 2m 에 흐린 검은 반달이 남는다).
  // 다른 차도와 만나는 끝만 둥글게 칠해 꺾인 이음매에 틈이 없게
  const cars = roads.filter((r) => isCar(r.t));
  const segD = (p, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], L = ex * ex + ez * ez || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / L)); return Math.hypot(p[0] - a[0] - ex * t, p[1] - a[1] - ez * t); };
  // 길마다 1m 넓힌 bbox 를 미리 (그 밖 점은 토막 거리 1m 안일 수 없다, 결과 같음). 예전엔 길 끝마다 차도 천여 개 토막을 다 재어 불러오기 0.3초
  const carBox = new Map(cars.map((o) => { const xs = o.pts.map((q) => q[0]), zs = o.pts.map((q) => q[1]); return [o, [Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...zs) - 1, Math.max(...zs) + 1]]; }));
  // 상자를 16m 칸에 나눠 담아 둔다: 점을 품은 상자는 모두 점이 든 칸에 있다 (길 끝마다 차도 천여 개 상자를 다 보던 것, 결과 같음)
  const carBk = new Map();
  for (const o of cars) { const B = carBox.get(o); for (let i = Math.floor(B[0] / 16); i <= Math.floor(B[1] / 16); i++) for (let j = Math.floor(B[2] / 16); j <= Math.floor(B[3] / 16); j++) { const k = i * 65536 + j; let L = carBk.get(k); if (!L) carBk.set(k, (L = [])); L.push(o); } }
  const joined = (p, self) => (carBk.get(Math.floor(p[0] / 16) * 65536 + Math.floor(p[1] / 16)) || []).some((o) => { if (o === self) return false; const B = carBox.get(o); return p[0] >= B[0] && p[0] <= B[1] && p[1] >= B[2] && p[1] <= B[3] && o.pts.some((q, i) => i > 0 && segD(p, o.pts[i - 1], q) < 1); });
  g.lineCap = gm.lineCap = 'butt';
  // 흙 공터(area:dirt) 안을 지나는 통로·service 길은 칠하지 않는다 (paths.js 의 3D 띠와 같이): 1m 마다 끊어 공터 밖 토막만
  const dirt = data.areas.filter((a) => a.t === 'area:dirt');
  const dirtB = dirt.map((a) => polyBounds(a.pts)); // 테두리 상자 밖이면 안을 묻지 않는다 (결과 같음)
  const inDirt = (x, z) => dirt.some((a, k) => { const B = dirtB[k]; return x >= B.minx && x <= B.maxx && z >= B.minz && z <= B.maxz && pointInPoly(x, z, a.pts); });
  const outRuns = (P) => runsOutside(P, inDirt);
  for (const r of cars) {
    const w = (roadW(r) || 4) - 0.3;
    const cut = dirt.length && (r.sv === 'parking_aisle' || r.t === 'service');
    for (const run of cut ? outRuns(r.pts) : [r.pts]) stroke(run, '#47494c', w, 'asphalt');
    for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) {
      if (!joined(p, r) || (cut && inDirt(p[0], p[1]))) continue;
      for (const [ctx, c] of [[g, '#47494c'], [gm, MAT.asphalt]]) { ctx.beginPath(); ctx.arc(X(p[0]), Z(p[1]), w * sx / 2, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); }
    }
  }
  g.lineCap = gm.lineCap = 'round';
  for (const a of areas) if (a.t === 'area:mulch' && a.overPaths) mulch(a); // 넓은 보행로 띠 가장자리를 파낸 화단 (rest.js WALK_NORTH_BED): 보행로 칠 위에
  // 5) 정문 안쪽 원형 화단
  {
    const gc = LANDMARKS.gateCircle, pts = [];
    for (let k = 0; k < 48; k++) { const a = (k / 48) * Math.PI * 2; pts.push([gc.x + Math.cos(a) * gc.r, gc.z + Math.sin(a) * gc.r]); }
    fill(pts, '#c4c1b9', 'none');
    const inner = pts.map(([x, z]) => [gc.x + (x - gc.x) * 0.95, gc.z + (z - gc.z) * 0.95]);
    fill(inner, '#6f9a4e', 'none');
  }

  // 결 (자글자글한 질감)
  g.globalCompositeOperation = 'overlay';
  g.globalAlpha = 0.18;
  g.fillStyle = g.createPattern({ w: 256, h: 256, data: noisePixels(256, 7, 50) }, 'repeat');
  g.fillRect(0, 0, size, size);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  // texs: 이 그림으로 만든 텍스처 (groundMaterial 이 넣는다: 그림을 다 받으면 다시 올린다)
  const texs = [], job = { b: [g.pack(), gm.pack()] };
  paintJob('brush', job, [c, mc], texs, () => { drawBrush(c.getContext('2d'), job.b[0], mkCanvas); drawBrush(mc.getContext('2d'), job.b[1], mkCanvas); });
  return { canvas: c, mask: mc, texs };
}

// ------------------------------------------------------------ 건물
// 외관(style)은 src/facades.js 의 FACADES 이름. 건물별 외관, 지붕, 층수는 data/building_overrides.json 에서 정한다.
const LEGACY = { brick: 'redbrick' };
function styleOf(b) {
  const s0 = baseStyle(b);
  return b.shop && !b.campus && FACADES[s0 + 'Shop'] ? s0 + 'Shop' : s0; // 가게 든 건물은 1층 상가 (signs.js)
}
function baseStyle(b) {
  const s = LEGACY[b.style] || b.style;
  if (s && (FACADES[s] || s === 'glass')) return s;
  if (b.campus) return 'redbrick';
  if (b.kind === 'apartments' && b.h > 18) return 'apt';
  if (['commercial', 'civic', 'school', 'church', 'retail', 'office', 'public'].includes(b.kind) || b.area > 900) return 'comm';
  const k = Math.abs(b.id) % 7;
  if (b.kind === 'house' && b.h <= 6.5) return k < 3 ? 'houseA' : k < 6 ? 'houseB' : 'villaC'; // 1~2층 단독주택
  return k < 3 ? 'villa' : k < 5 ? 'villaB' : 'villaC';
}

// 가장 작은 둘러싼 직사각형의 긴 변 방향을 용마루로 하는 박공지붕
function gableShape(pts, top, opt = {}) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length];
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 0.5) continue;
    const ax = (x1 - x0) / L, az = (z1 - z0) / L;
    let a0 = 1e9, a1 = -1e9, n0 = 1e9, n1 = -1e9;
    for (const [x, z] of pts) {
      const a = x * ax + z * az, n = -x * az + z * ax;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); n0 = Math.min(n0, n); n1 = Math.max(n1, n);
    }
    const area = (a1 - a0) * (n1 - n0);
    if (!best || area < best.area) best = { area, ax, az, a0, a1, n0, n1 };
  }
  // 용마루와 수직인 방향 q 로 잰 거리
  // opt.along: 외쪽 지붕을 opt.shed 방향 축을 따라 기울인다 (긴 축을 따라 오르는 비탈도). 없으면 짧은 축을 따라
  let qx, qz, d0, d1;
  // opt.ridge [x, z]: 용마루 방향을 정해 준다 (네모에 가까운 현관동처럼 긴 변이 사진의 용마루와 어긋날 때)
  const across = opt.shed && opt.along ? Math.abs(best.ax * opt.shed[0] + best.az * opt.shed[1]) < Math.abs(-best.az * opt.shed[0] + best.ax * opt.shed[1])
    : opt.ridge && !opt.shed ? Math.abs(best.ax * opt.ridge[0] + best.az * opt.ridge[1]) >= Math.abs(-best.az * opt.ridge[0] + best.ax * opt.ridge[1])
    : best.a1 - best.a0 >= best.n1 - best.n0;
  if (across) { qx = -best.az; qz = best.ax; d0 = best.n0; d1 = best.n1; }
  else { qx = best.ax; qz = best.az; d0 = best.a0; d1 = best.a1; }
  // opt.shed [x, z]: 외쪽 지붕. 용마루를 그 방향 끝 변에 두고 반대쪽으로만 내린다
  const shedSide = opt.shed ? (qx * opt.shed[0] + qz * opt.shed[1] >= 0 ? 1 : -1) : 0;
  const dm = shedSide > 0 ? d1 : shedSide < 0 ? d0 : (d0 + d1) / 2, half = Math.max(0.5, shedSide ? d1 - d0 : (d1 - d0) / 2);
  const rise = Math.min(half * (opt.pitch ?? 0.5), opt.maxRise ?? 7);
  const D = (x, z) => x * qx + z * qz - dm;
  // opt.vault: 둥근 볼트(원호) 지붕. 용마루와 나란한 선 vault 개로 잘라 띠마다 평면으로 (원호를 꺾은선으로)
  const VN = opt.vault || 0, R = (half * half + rise * rise) / (2 * rise);
  // opt.venlo: 폭 venlo(m) 남짓 칸마다 작은 박공이 줄지은 유리 온실 지붕 (용마루 사이 골은 벽 높이). 칸 수는 폭을 나눠 떨어지게
  const VL = opt.venlo ? Math.max(1, Math.round(2 * half / opt.venlo)) : 0, VP = VL ? 2 * half / VL : 0, VR = VL ? Math.min(VP / 2 * (opt.pitch ?? 0.45), opt.maxRise ?? 7) : 0;
  const H = VL ? (x, z) => { const t = (((D(x, z) + half) / VP) % 1 + 1) % 1; return top + VR * (1 - Math.abs(t * 2 - 1)); }
    : VN ? (x, z) => top + Math.max(0, Math.sqrt(Math.max(0, R * R - D(x, z) ** 2)) - (R - rise))
    : (x, z) => top + rise * (1 - Math.min(1, Math.abs(D(x, z)) / half));
  const cuts = VL ? Array.from({ length: 2 * VL - 1 }, (_, k) => -half + VP * (k + 1) / 2)
    : VN ? Array.from({ length: VN - 1 }, (_, k) => -half + (2 * half * (k + 1)) / VN) : [0];
  // 용마루(볼트면 자르는 선들)를 지나는 변에 점을 끼워 넣는다
  const ring = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    ring.push(p);
    const da = D(p[0], p[1]), db = D(q[0], q[1]), add = [];
    for (const c of cuts) if ((da - c) * (db - c) < 0) add.push((da - c) / (da - db));
    add.sort((a, b) => a - b);
    for (const t of add) ring.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
  }
  // 용마루 양쪽으로 다각형을 자른다 (Sutherland-Hodgman, 반평면 하나)
  const clip = (sign) => {
    const out = [];
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const dp = D(p[0], p[1]) * sign, dq = D(q[0], q[1]) * sign;
      if (dp <= 1e-6) out.push(p);
      if ((dp < -1e-6 && dq > 1e-6) || (dp > 1e-6 && dq < -1e-6)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return out;
  };
  if (VN || VL) { // 띠: 자르는 선 사이마다 (D - c) 반평면 두 번
    const clipAt = (poly, c, sign) => {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        const dp = (D(p[0], p[1]) - c) * sign, dq = (D(q[0], q[1]) - c) * sign;
        if (dp <= 1e-6) out.push(p);
        if ((dp < -1e-6 && dq > 1e-6) || (dp > 1e-6 && dq < -1e-6)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
      }
      return out;
    };
    const edges = [-Infinity, ...cuts, Infinity], strips = [];
    for (let k = 0; k + 1 < edges.length; k++) {
      let poly = ring;
      if (edges[k + 1] < Infinity) poly = clipAt(poly, edges[k + 1], 1);
      if (edges[k] > -Infinity && poly.length >= 3) poly = clipAt(poly, edges[k], -1);
      strips.push(poly);
    }
    return { ring, H, rise: VL ? VR : rise, halves: strips };
  }
  return { ring, H, rise, halves: shedSide ? [clip(shedSide)] : [clip(1), clip(-1)] };
}

// 맨사드 지붕 (b.roof 'mansard', b.mansard { w, rise, color }): 벽 위 둘레에서 w 만큼 안쪽으로 rise 오르는 금속 비탈 띠, 그 안은 평지붕.
// 안쪽 둘레 점은 이웃한 두 변을 w 안으로 옮긴 선이 만나는 점. 안쪽 변이 바깥 변과 거꾸로 서면(좁은 턱) 두 점을 하나로 모은다.
// open: 같은 높이 이웃 조각과 붙은 변 번호 (비탈 없이 평지붕이 그대로 이어진다). 꼬이면 null (그냥 평지붕)
function mansardShape(pts, w, rise, open) {
  const n = pts.length;
  if (n < 3) return null;
  let A = 0; for (let i = 0; i < n; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % n]; A += x0 * z1 - x1 * z0; }
  const sg = A > 0 ? 1 : -1, cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const E = pts.map((p, k) => { // 변 k (pts[k] → pts[k+1]) 를 안쪽으로 옮긴 선: 시작점 o, 방향 u, 길이 L
    const q = pts[(k + 1) % n], dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz) || 1e-9, d = open.has(k) ? 0 : w;
    return { o: [p[0] - dz / L * sg * d, p[1] + dx / L * sg * d], u: [dx / L, dz / L], L };
  });
  const meet = (a, b) => { // a 로 들어와 b 로 나가는 점
    const c = cross(a.u, b.u), ae = [a.o[0] + a.u[0] * a.L, a.o[1] + a.u[1] * a.L];
    if (Math.abs(c) < 0.05) return a.u[0] * b.u[0] + a.u[1] * b.u[1] < 0 ? null : [(ae[0] + b.o[0]) / 2, (ae[1] + b.o[1]) / 2];
    const t = cross([b.o[0] - a.o[0], b.o[1] - a.o[1]], b.u) / c;
    return [a.o[0] + a.u[0] * t, a.o[1] + a.u[1] * t];
  };
  const G = pts.map((_, i) => [i, i]); // 안쪽 점마다 모은 바깥 점 [첫, 끝]
  let Q;
  for (;;) {
    if (G.length < 3) return null;
    Q = G.map(([s, e]) => meet(E[(s - 1 + n) % n], E[e]));
    if (Q.some((q) => !q)) return null;
    let worst = -1, wv = -1e-6;
    for (let g = 0; g < G.length; g++) {
      const a = Q[g], b = Q[(g + 1) % G.length], u = E[G[g][1]].u, v = (b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1];
      if (v < wv) { wv = v; worst = g; }
    }
    if (worst < 0) break;
    const g2 = (worst + 1) % G.length, merged = [G[worst][0], G[g2][1]];
    if (g2 === 0) { G[0] = merged; G.pop(); } else G.splice(worst, 2, merged);
  }
  // 안쪽 둘레가 꼬이거나 바깥으로 나가면 포기
  const m = Q.length;
  let Ai = 0; for (let i = 0; i < m; i++) Ai += cross(Q[i], Q[(i + 1) % m]);
  if (Ai * A <= 0 || Math.abs(Ai) / 2 < 4) return null;
  const inside = ([x, z]) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  const segX = (p, q, r, s) => { const d1 = cross([q[0] - p[0], q[1] - p[1]], [r[0] - p[0], r[1] - p[1]]), d2 = cross([q[0] - p[0], q[1] - p[1]], [s[0] - p[0], s[1] - p[1]]),
    d3 = cross([s[0] - r[0], s[1] - r[1]], [p[0] - r[0], p[1] - r[1]]), d4 = cross([s[0] - r[0], s[1] - r[1]], [q[0] - r[0], q[1] - r[1]]); return d1 * d2 < 0 && d3 * d4 < 0; };
  for (let i = 0; i < m; i++) {
    const c = [(Q[i][0] + Q[(i + 1) % m][0]) / 2, (Q[i][1] + Q[(i + 1) % m][1]) / 2];
    if (!inside(c) && !open.has(G[i][1])) return null;
    for (let j = i + 2; j < m; j++) if (!(i === 0 && j === m - 1) && segX(Q[i], Q[(i + 1) % m], Q[j], Q[(j + 1) % m])) return null;
  }
  const vg = new Array(n);
  G.forEach(([s, e], g) => { for (let i = s; ; i = (i + 1) % n) { vg[i] = g; if (i === e) break; } });
  return { inner: Q, vg, rise };
}

// 건물 터: 1층 바닥(base)은 둘레 땅 높이의 가운데값 + 입구 단 높이. 캠퍼스 건물은 둘레 땅을 그 높이로 다진다
// (실제 캠퍼스처럼 건물 앞은 평평하다). 깎고 메우는 깊이는 1.5m 까지: 큰 비탈에 걸친 건물은 낮은 쪽에 지하층(창)이
// 드러나고, 한 층이 안 되는 틈은 창 없는 기단이다.
function perimeterHeights(b, terrain, out = 1.5, skip = null) { // skip(x, z): 그 자리 표본은 뺀다 (붙은 조각 속)
  let pts = b.pts;
  if (polyArea(pts) < 0) pts = pts.slice().reverse();
  const hs = [];
  for (let i = 0; i < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length], L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 0.01) continue;
    const nx = (z1 - z0) / L, nz = -(x1 - x0) / L;
    for (let s = 0; s < L; s += 2) {
      const x = x0 + (x1 - x0) * s / L + nx * out, z = z0 + (z1 - z0) * s / L + nz * out;
      if (!skip || !skip(x, z)) hs.push(terrain.heightAt(x, z));
    }
  }
  return hs.sort((a, c) => a - c);
}
function gradeSites(data, terrain, waters) {
  const nearWater = (b) => waters.some((w) => b.pts.some(([x, z]) => pointInPoly(x, z, w.pts) || closestOnPoly(x, z, w.pts).d < 4));
  const list = data.buildings.filter((b) => b.pts.length >= 3);
  for (const b of list) {
    const hs = perimeterHeights(b, terrain);
    if (!hs.length) continue;
    const med = hs[Math.floor(hs.length / 2)];
    b.ground = b.fixGround ?? med;                    // 둘레 땅 (다진 높이; fixGround: levels.js building.ground)
    b.base = b.fixBase ?? med + (b.floorRise ?? (b.campus ? (LOOKS[b.name]?.rise ?? 0.3) : 0.15)); // 1층 바닥 (fixBase: 단 위 건물, levels.js)
    // floorRise: 조각 하나만 1층 바닥을 둘레 땅보다 더 올린다 (building_overrides, 경농관 가운데 현관동: 사진의 문 앞 세 단)
    b.grade = b.campus && b.area >= 80 && b.style !== 'glass' && b.style !== 'shed' && !b.canopy && !b.noGrade && !nearWater(b);
    b.span = Math.max(med - hs[0], hs[hs.length - 1] - med);
  }
  // sameBase: 한 덩어리를 외관 따라 나눈 조각들(building_overrides split, 생활관 8층 동의 창 모양이 다른 서쪽 끝과 계단 유리 띠)은
  // 나누기 전처럼 바깥 둘레 전체(붙은 조각 속 표본은 뺌)의 가운데값 하나로 1층 바닥과 다짐 높이를 같게 둔다. 작은 조각도 다진다
  const SB = new Map();
  for (const b of list) if (b.sameBase) { if (!SB.has(b.id)) SB.set(b.id, []); SB.get(b.id).push(b); }
  for (const grp of SB.values()) {
    const hs = grp.flatMap((b) => perimeterHeights(b, terrain, 1.5, (x, z) => grp.some((o) => o !== b && pointInPoly(x, z, o.pts)))).sort((a, c) => a - c);
    if (!hs.length) continue;
    const med = hs[Math.floor(hs.length / 2)], span = Math.max(med - hs[0], hs[hs.length - 1] - med);
    for (const b of grp) {
      b.ground = b.fixGround ?? med;
      b.base = b.fixBase ?? med + (b.floorRise ?? (b.campus ? (LOOKS[b.name]?.rise ?? 0.3) : 0.15));
      b.grade = b.campus && b.style !== 'glass' && b.style !== 'shed' && !b.canopy && !b.noGrade && !nearWater(b);
      b.span = span;
    }
  }
  // 1층을 뚫은 통로가 있는 건물(building_overrides split, lift 조각): 높이가 같은 조각은 가장 큰 조각의 1층 바닥에 맞춰 층이 이어지게
  // alignBase: 같은 건물(id)의 모든 조각을 가장 큰 조각의 1층 바닥에 (앞으로 조금 내민 조각 등)
  for (const b of list.filter((o) => o.lift || o.alignBase)) {
    const sib = list.filter((o) => o.id === b.id && (o.h === b.h || b.alignBase));
    const big = sib.reduce((a, o) => (o.area > a.area ? o : a), sib[0]);
    for (const o of sib) if (o !== big) { o.base = big.base; o.ground = big.ground; }
  }
  // 작은 건물부터 다져 큰 건물이 나중에 이기게
  for (const b of list.filter((o) => o.grade).sort((a, c) => a.area - c.area)) {
    terrain.grade(b.pts, b.ground, Math.min(8, Math.max(4, b.span)), 1.5);
  }
}
// 정문에서 캠퍼스 안으로 이어지는 큰길: 실제로는 턱이나 기울어짐 없이 걷기 좋은 길이다 (사용자).
// 위성 고도(30m)와 건물 터 다지기로 울퉁불퉁해진 땅을, 길을 따라 크게 편 높이(가우시안 sigma m)로 고르고
// 길 폭(halfW m) 안은 가로로 수평, 바깥 blend m 안에서 원래 땅으로 잇는다. 건물 자리는 건드리지 않는다.
export const MAIN_ROAD = { gate: [-387, -40.5], halfW: 12, blend: 10, sigma: 30 };
function mainRoadLine(data) {
  const G = MAIN_ROAD.gate, dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const len = (r) => r.pts.reduce((a, p, i) => (i ? a + dist(p, r.pts[i - 1]) : 0), 0);
  // mainLine: 캠퍼스 대로 띠(BOULEVARD)가 나눈 OSM 선의 원래 모양 (땅 고르기는 나누기 전 선을 따른다)
  const cand = data.roads.filter((r) => r.t === 'pedestrian' && !r.area && r.pts.length > 1 && Math.min(dist(r.pts[0], G), dist(r.pts[r.pts.length - 1], G)) < 45)
    .map((r) => (r.mainLine ? { pts: r.mainLine } : r));
  if (!cand.length) return null;
  const axis = cand.sort((a, b) => len(b) - len(a))[0];
  if (len(axis) < 300) return null;
  const pts = dist(axis.pts[0], G) < dist(axis.pts[axis.pts.length - 1], G) ? axis.pts : axis.pts.slice().reverse();
  // 정문 → 원형 화단 둘레 → 큰길
  return [[G[0] - 14, G[1] - 1], G, [-371.2, -36.1], [-363.6, -30.5], ...pts];
}
function smoothMainRoad(data, terrain) {
  const line = mainRoadLine(data);
  if (!line) return null;
  const { halfW, blend, sigma } = MAIN_ROAD, ds = 2;
  // 길을 따라 2m 마다: 위치, 방향, 가로 ±10m 땅 높이의 가운데 값
  const S = [];
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-3) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    for (let t = S.length ? ds : 0; t <= L; t += ds) S.push({ x: ax + tx * t, z: az + tz * t, s: S.length ? S[S.length - 1].s + ds : 0, tx, tz });
  }
  for (const p of S) {
    const hs = [];
    for (let o = -10; o <= 10; o += 2.5) hs.push(terrain.heightAt(p.x - p.tz * o, p.z + p.tx * o));
    hs.sort((a, b) => a - b); p.h = hs[Math.floor(hs.length / 2)];
  }
  const R = Math.ceil(sigma * 2.5 / ds);
  for (let k = 0; k < S.length; k++) {
    let a = 0, w = 0;
    for (let m = Math.max(0, k - R); m <= Math.min(S.length - 1, k + R); m++) { const g = Math.exp(-0.5 * ((m - k) * ds / sigma) ** 2); a += S[m].h * g; w += g; }
    S[k].y = a / w;
  }
  // 건물 (길 가까운 것만): 안이나 3m 안은 그대로, 8m 까지 조금씩
  // 표본을 칸에 나눠 담아 둔다 (칸 폭을 잴 거리보다 1m 넓게: 찾는 표본은 점이 든 칸과 이웃 여덟 칸 안에 다 있다. 결과 같음)
  const bucket = (cs, n) => { const M = new Map(); for (let k = 0; k < n; k++) { const key = Math.floor(S[k].x / cs) * 65536 + Math.floor(S[k].z / cs); let L = M.get(key); if (!L) M.set(key, (L = [])); L.push(k); } return M; };
  const around = (M, cs, x, z, f) => { const ci = Math.floor(x / cs), cj = Math.floor(z / cs); for (let a = ci - 1; a <= ci + 1; a++) for (let c = cj - 1; c <= cj + 1; c++) { const L = M.get(a * 65536 + c); if (L) for (const k of L) if (f(k)) return true; } return false; };
  const B60 = bucket(61, S.length);
  const near = data.buildings.filter((b) => b.pts.length >= 3 && b.pts.some(([x, z]) => around(B60, 61, x, z, (k) => Math.abs(S[k].x - x) < 60 && Math.abs(S[k].z - z) < 60)));
  const keepB = (x, z) => {
    let d = Infinity;
    for (const b of near) { if (pointInPoly(x, z, b.pts)) return 0; d = Math.min(d, closestOnPoly(x, z, b.pts).d); }
    return Math.min(1, Math.max(0, (d - 3) / 5));
  };
  const { nx, nz, step, x0, z0 } = terrain, h = terrain.h, reach = halfW + blend;
  // 바닥을 평면으로 맞춘 주차장 안 격자점은 그대로 (gradeRoads 와 같은 까닭: 건설공학관 동쪽 주차장 북쪽 끝이 대로 높이로 끌려 올라
  // 칸 앞만 0.5m 높아지고 칸 뒤(옹벽 …776 위, levels.js 로 정한 높이)는 그대로라 칸이 0.6 ~ 0.8m 기울었다)
  const planed = data.areas.filter((a) => a.planed).map((a) => ({ pts: a.pts, ...polyBounds(a.pts) }));
  let n = 0;
  // 가장 가까운 표본: 이웃 칸 표본만 (거리가 같으면 앞 표본, 예전 차례대로 훑을 때와 같은 답). 맨 끝 표본은 예전처럼 빼고
  const CS = reach + 4, BR = bucket(CS, S.length - 1);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    let best = null;
    around(BR, CS, x, z, (k) => {
      const p = S[k];
      if (Math.abs(p.x - x) > reach + 3 || Math.abs(p.z - z) > reach + 3) return false;
      const d = Math.hypot(x - p.x, z - p.z);
      if (!best || d < best.d || (d === best.d && k < best.k)) best = { d, k };
      return false;
    });
    if (!best || best.d > reach) continue;
    if (planed.some((a) => x >= a.minx && x <= a.maxx && z >= a.minz && z <= a.maxz && pointInPoly(x, z, a.pts))) continue;
    const e = Math.max(0, best.d - halfW) / blend, sm = 1 - e * e * (3 - 2 * e), w = sm * keepB(x, z);
    if (w <= 0) continue;
    const kk = j * nx + i;
    h[kk] = h[kk] * (1 - w) + S[best.k].y * w; n++;
  }
  return { line, S, n };
}

// 시립대학교탑 섬 (사용자 2026-12: "학교 정문 사거리 쪽 상징물이 여전히 도로 한가운데").
// 수치지형도 37705063: 서울시립대앞교차로 동쪽 진입로 가운데 콘크리트 섬 테두리(N3L_C0520000 UFID …C05210000000000000012,
// 머리 폭 3.3m, 동쪽으로 17m 에 걸쳐 뾰족해진다), 그 머리에 탑 바닥(G003, LANDMARKS.uosTower).
// OSM 은 이 길을 한 방향 두 길(동쪽으로 가는 길, 서쪽으로 가는 길)로 그려 그 사이 5m 가 맨땅이었다:
// 그 틈은 아스팔트로 채우고(차도 띠보다 6mm 낮게, 차도 경계석은 비운다) 섬을 올린다.
const TOWER_ISLAND = [[-504.6, -50.3], [-505.8, -53.4], [-502.4, -54.7], [-491.0, -56.8], [-488.3, -57.2], [-488.3, -56.7], [-496.8, -53.3]];
const TOWER_GAP = [[-487.9, -58.4], [-512.6, -44.4], [-515.5, -49.5], [-512.6, -54.0], [-510.6, -54.9], [-497.8, -58.0], [-491.7, -58.6]];
function addTowerIsland(data) {
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5;
  const ends = (a, b) => data.roads.some((r) => !r.area && r.pts.length > 1 && near(r.pts[0], a) && near(r.pts.at(-1), b));
  if (!ends([-515.91, -35.58], [-479.7, -57.61]) || !ends([-479.7, -57.61], [-521.28, -45.59])) return; // OSM 이 바뀌면 손대지 않는다
  data.islands = [...(data.islands || []), { pts: TOWER_ISLAND, flares: [{ pts: TOWER_GAP, lift: -0.006 }] }];
}

// 캠퍼스 차도 가로 기울기 없애기 (사용자 2026-12: 정보기술관 뒤 길이 옆으로 기울어 있다).
// 등고선 지형은 길과 상관없이 비탈져 있어, 길 단면이 기운다. 길을 따라 1m 마다 단면(폭 안) 땅높이의 가운데 값을 잡아
// 길 방향으로 펴고(가우스 6m), 길 폭 + 1m 안은 그 높이로, 바깥 4m 에 걸쳐 원래 땅으로 잇는다. 건물 둘레 3m 안은 그대로.
const CAMPUS_CAR = new Set(['service', 'residential', 'unclassified', 'living_street', 'tertiary']);
function gradeRoads(data, terrain) {
  const inC = (x, z) => pointInPoly(x, z, data.campus);
  const roads = data.roads.filter((r) => CAMPUS_CAR.has(r.t) && !r.area && !r.br && r.pts.length > 1 && r.pts.some(([x, z]) => inC(x, z)));
  const { nx, nz, step, x0, z0 } = terrain, h = terrain.h, blend = 4, ds = 1, sigma = 6;
  const bestD = new Float32Array(nx * nz).fill(Infinity), bestY = new Float32Array(nx * nz), bestH = new Float32Array(nx * nz);
  for (const r of roads) {
    const half = (roadW(r) || 4.6) / 2, S = [];
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = Math.hypot(bx - ax, bz - az);
      if (L < 1e-3) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      for (let t = S.length ? ds : 0; t <= L; t += ds) S.push({ x: ax + tx * t, z: az + tz * t, tx, tz });
    }
    if (S.length < 2) continue;
    for (const p of S) {
      const hs = [];
      for (let o = -half; o <= half + 1e-6; o += 1) hs.push(terrain.heightAt(p.x - p.tz * o, p.z + p.tx * o));
      hs.sort((a, b) => a - b); p.h = hs[Math.floor(hs.length / 2)];
    }
    const R = Math.ceil(sigma * 2.5 / ds);
    for (let k = 0; k < S.length; k++) {
      let a = 0, w = 0;
      for (let m = Math.max(0, k - R); m <= Math.min(S.length - 1, k + R); m++) { const g = Math.exp(-0.5 * ((m - k) * ds / sigma) ** 2); a += S[m].h * g; w += g; }
      S[k].y = a / w;
    }
    const reach = half + 1 + blend;
    for (const p of S) {
      if (!inC(p.x, p.z)) continue;
      const i0 = Math.max(0, Math.floor((p.x - reach - x0) / step)), i1 = Math.min(nx - 1, Math.ceil((p.x + reach - x0) / step));
      const j0 = Math.max(0, Math.floor((p.z - reach - z0) / step)), j1 = Math.min(nz - 1, Math.ceil((p.z + reach - z0) / step));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * nx + i, d = Math.hypot(x0 + i * step - p.x, z0 + j * step - p.z);
        if (d < reach && d - half < bestD[k]) { bestD[k] = d - half; bestY[k] = p.y; bestH[k] = half; }
      }
    }
  }
  // 지붕만 있는 차양(canopy: 골목 차고 지붕, 출입구 차양)은 터를 다지지 않으니 둘레 땅도 지키지 않는다 (숲 옆 골목 차양 밑 차가 0.75m 옆으로 기울었다)
  const near = data.buildings.filter((b) => b.campus && b.pts.length >= 3 && !b.canopy).map((b) => ({ pts: b.pts, ...polyBounds(b.pts) }));
  const keepB = (x, z) => {
    let d = Infinity;
    for (const b of near) {
      if (x < b.minx - 8 || x > b.maxx + 8 || z < b.minz - 8 || z > b.maxz + 8) continue;
      if (pointInPoly(x, z, b.pts)) return 0;
      d = Math.min(d, closestOnPoly(x, z, b.pts).d);
    }
    return Math.min(1, Math.max(0, (d - 3) / 5));
  };
  // 바닥을 평면으로 맞춘 주차장 안 격자점은 그대로 (통로마다 둘레 7m 를 통로 높이로 끌면 칸 줄 사이가 계단처럼 꺾여 차가 기운다, lots.js gradeLots)
  const planed = data.areas.filter((a) => a.planed).map((a) => ({ pts: a.pts, ...polyBounds(a.pts) }));
  let n = 0;
  for (let k = 0; k < nx * nz; k++) {
    if (bestD[k] === Infinity) continue;
    const e = Math.max(0, bestD[k] - 1) / blend, sm = 1 - e * e * (3 - 2 * e);
    if (sm <= 0) continue;
    const x = x0 + (k % nx) * step, z = z0 + Math.floor(k / nx) * step;
    if (planed.some((a) => x >= a.minx && x <= a.maxx && z >= a.minz && z <= a.maxz && pointInPoly(x, z, a.pts))) continue;
    const w = sm * keepB(x, z);
    if (w <= 0) continue;
    h[k] = h[k] * (1 - w) + bestY[k] * w; n++;
  }
  return { roads: roads.length, n };
}

// 지형을 다 다진 뒤: 건물 바닥의 가장 낮은 곳, 높은 곳
// 미래관 앞 세모 광장 (사용자 2026-12: 앞은 세모난 광장이고 계단을 올라 건물로 들어간다).
// 수치지형도 37705063 도로경계선이 둘러싼 세모: 큰길 인도 가(대각선), 조형관 동쪽 끝, 미래관 남쪽 면 앞 계단 띠.
// 넓은 계단은 남쪽 면 서쪽 끝 x -232 ~ -201, 남동 모서리는 따로 계단(C039 …153, 폭 3.9m)이 동쪽 선큰 마당으로 내려간다 (lightwell.js).
// 큰길이 서쪽에서 동쪽으로 2m 내려가므로 광장은 인도 가 band m 안에서만 길 높이를 따르고 건물 쪽은 평평하게 (계단 발치가 수평이 되게).
// 사진(캠퍼스맵 33번 3): 광장은 큰길 인도와 같은 높이의 밝은 판석 바닥이고, 건물 앞 넓은 계단을 올라 입구 단으로 간다.
// 5m 등고선 지형은 건물 쪽으로 2m 쯤 내려가 있어서, 광장 땅을 인도 높이(물매 1%)로 올리고
// 미래관 1층 바닥을 광장보다 stepUp 위에 둔다 (출입구 단과 계단은 entrances.js 가 그 높이로 짓는다).
export const MIRAE_PLAZA = {
  building: '미래관', stepUp: 1.35, door: [-216.5, -152.2], band: 7,
  edge: [[-232.8, -118.3], [-195.4, -144.7]], // 인도 쪽 대각선
  stairSE: [[-198.25, -145.55], [-198.8, -152.75]], // 남동 모서리 계단 가운데 선: 광장에서 북쪽 선큰 마당으로 내려간다 (lightwell.js 가 짓는다)
  // 북쪽 끝은 수치지형도 안쪽 선 대신 건물 앞 계단 발치(남쪽 면에서 5m, 면과 나란히)까지: 계단 사이에 잔디가 남지 않게
  pts: [[-232.8, -118.3], [-195.4, -144.7], [-195.8, -148.6], [-232.4, -146.1], [-232.0, -142.0],
    [-230.5, -142.1], [-230.2, -139.0], [-231.6, -138.9], [-231.2, -135.2], [-231.1, -134.2], [-229.1, -134.4], [-228.5, -127.3], [-232.1, -127.1], [-233.3, -127.0]],
  // 땅을 맞출 곳: 광장 + 건물 앞 계단 띠 (건물 안쪽 한 줄까지, 면 앞이 꺼져 보이지 않게)
  // 동쪽 가는 차도(수치지형도 도로경계 x -195.4 ~ -195.9) 밖 x -196.6 까지: 차도 위 격자점(x -195)을 광장 높이로 올리면 차도 서쪽 절반이 1.7m 들려 옆으로 기울었다
  grade: [[-233.4, -117.8], [-196.4, -144.1], [-196.6, -157.6], [-233.9, -155.0], [-232.6, -146.2], [-231.4, -127.0]],
};
function gradeMiraePlaza(data, terrain) {
  const P = MIRAE_PLAZA, [A, B] = P.edge;
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L;
  let nx = tz, nz = -tx; // 인도 쪽
  if ((-220 - A[0]) * nx + (-138 - A[1]) * nz > 0) { nx = -nx; nz = -nz; }
  const edgeH = (s) => terrain.heightAt(A[0] + tx * s + nx * 1.5, A[1] + tz * s + nz * 1.5);
  let flat = 0;
  for (let k = 0; k <= 20; k++) flat += edgeH(L * k / 20) / 21;
  const target = (x, z) => {
    const s = Math.max(0, Math.min(L, (x - A[0]) * tx + (z - A[1]) * tz)), d = Math.max(0, -((x - A[0]) * nx + (z - A[1]) * nz));
    const w = Math.min(1, d / P.band), t = w * w * (3 - 2 * w);
    return edgeH(s) * (1 - t) + flat * t + 0.05 + 0.005 * d;
  };
  const { nx: NX, nz: NZ, step, x0, z0, h } = terrain, writes = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    if (pointInPoly(x, z, P.grade)) writes.push([j * NX + i, target(x, z)]);
  }
  for (const [k, y] of writes) h[k] = y;
  const floor = target(P.door[0], P.door[1] + 5) + P.stepUp; // 계단 아래(광장) 높이 + 단 높이
  for (const b of data.buildings) if (b.campus && b.name === P.building && !b.ownFloor) b.base = floor; // ownFloor: 운동장 쪽 낮은 서쪽 날개는 제 둘레 땅에
  data.roads.push({ t: 'pedestrian', area: true, pts: P.pts, name: '미래관 앞 광장' });
}

function siteHeights(data, terrain) {
  for (const b of data.buildings) {
    if (b.pts.length < 3) continue;
    let lo = Infinity, hi = -Infinity;
    for (const [x, z] of b.pts) { const h = terrain.heightAt(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    for (const h of perimeterHeights(b, terrain, 0.3)) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
    b.y0 = lo; b.y1 = hi;
    if (b.base === undefined) b.base = lo;
  }
}

// 담쟁이가 비워 둘 창 자리 (facades.js paintFloor 의 창 배치를 그대로 따른다). 벽 W(wallOf), 판 왼쪽 아래 (s0, y0) 기준
function ivyHoles(S, pts, bay, uOff, base, fh, n, F3) { // F3: frame3d 가 있으면 유리 면이라도 내민 기둥·층 띠 앞에는 잎
  // 셈은 그림 일꾼에서 한다 (ivypaint.js ivyHoleFn 'facade'): 여기서는 그 셈에 쓸 값만 모은다
  const st = { ground: S.ground, top: S.top, win: S.win, winH: S.winH, split: S.split, winW: S.winW }, f3 = F3 ? { pw: F3.pw, slab: F3.slab } : null;
  return (W, s0, y0) => {
    let start = 0;
    for (let k = 0; k < W.i; k++) { const [a, c] = [pts[k], pts[(k + 1) % pts.length]]; start += Math.hypot(c[0] - a[0], c[1] - a[1]); }
    return { kind: 'facade', S: st, bay, uOff, base, fh, n, F3: f3, start, len: W.len, s0, y0 };
  };
}

// 늘어나는 Float32 배열 (외관 벽 정점): room(m) 으로 m 칸 자리를 만들고 a[n…] 에 바로 적는다. push 는 유리 지붕 세모가 쓴다
class GrowF32 {
  constructor(k) { this.a = new Float32Array(k); this.n = 0; }
  room(m) { if (this.n + m > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.n + m)); b.set(this.a.subarray(0, this.n)); this.a = b; } return this.a; }
  push(x, y, z) { const k = arguments.length, a = this.room(k); a[this.n++] = x; a[this.n++] = y; if (k > 2) a[this.n++] = z; } // 유리 지붕 roofTri (RT = push('glass')): 2·3개씩
  take() { const r = this.a.slice(0, this.n); this.a = new Float32Array(0); return r; }
}
function buildBuildings(data, terrain, opts) {
  const parts = {}; // 외관 이름 -> 벽 정점
  const specs = {};
  const roof = { pos: new GrowF32(3 << 14), nor: new GrowF32(3 << 14), col: new GrowF32(3 << 14) }; // 지붕 면도 처음부터 Float32 배열에 (예전엔 보통 배열에 쌓고 끝에 옮겼다, 반올림은 같은 한 번)
  const colliders = [], labels = [], domes = [], arts = [];
  const tint = new THREE.Color(), rc = new THREE.Color();
  // 외관 벽 정점은 처음부터 Float32 배열에 적는다: 보통 배열에 push 하고 다 쌓은 뒤 Float32 로 옮기는 데 0.3초 남짓 걸렸다 (적는 값의 반올림은 같다)
  const push = (key) => (parts[key] ||= { pos: new GrowF32(3 << 12), nor: new GrowF32(3 << 12), uv: new GrowF32(2 << 12), col: new GrowF32(3 << 12) });
  const RV = FLOOR_V;

  const glassFrames = [];
  const glassBands = {}; // 유리 온실 밑 불투명 띠 (색마다 삼각형 점)
  const seamBars = {}; // 금속 지붕 줄눈 살 (색마다)
  const beam = (a, b, w) => { // a 에서 b 까지 굵기 w 네모 막대
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1e-3;
    const g = new THREE.BoxGeometry(w, w, len);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(dx / len, dy / len, dz / len)));
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    return g.toNonIndexed();
  };
  let RT = roof; // 지붕 면을 넣을 곳: 유리 건물(온실)은 지붕도 유리 (밑에서 보면 불투명한 지붕 밑면이 비쳐 보였다)
  const roofTri = (a, b, c) => { // 위를 보게 맞춰 넣는다
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (ny < 0) { [b, c] = [c, b]; nx = -nx; ny = -ny; nz = -nz; }
    const l = Math.hypot(nx, ny, nz) || 1;
    for (const p of [a, b, c]) { RT.pos.push(p[0], p[1], p[2]); RT.nor.push(nx / l, ny / l, nz / l); RT.col.push(rc.r, rc.g, rc.b); if (RT.uv) RT.uv.push(0, 0); }
  };
  const flatRoof = (poly, hf) => {
    try {
      const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), []);
      for (const t of tris) roofTri(...t.map((i) => [poly[i][0], hf(poly[i][0], poly[i][1]), poly[i][1]]));
    } catch (e) { /* 꼬인 다각형은 지붕 생략 */ }
  };

  // 벽 없는 지붕 (수치지형도 무벽건물, building_overrides.json rings 의 canopy): 비탈을 따라 땅에서 b.h 위에 얇은 판,
  // 긴 변(5m 넘는)을 따라 4.5m 마다 가는 기둥. 밑으로 걸어 지나가게 충돌체와 터 다지기는 없다
  const side = (x0, z0, x1, z1, ya0, ya1, yb0, yb1) => { // 세로 면 (x0,z0)-(x1,z1), 아래 ya, 위 yb
    const L = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (z1 - z0) / L, nz = -(x1 - x0) / L;
    for (const [x, y, z] of [[x0, ya0, z0], [x1, yb1, z1], [x1, ya1, z1], [x0, ya0, z0], [x0, yb0, z0], [x1, yb1, z1]]) {
      roof.pos.push(x, y, z); roof.nor.push(nx, 0, nz); roof.col.push(rc.r, rc.g, rc.b);
    }
  };
  // 차도 위에는 기둥을 세우지 않는다 (국제학사 신관~본관 무벽 통로: 수치지형도 도로경계가 지붕 밑을 지나 안뜰 차도로 이어진다)
  const CAR_T = new Set(['service', 'living_street', 'unclassified', 'residential', 'tertiary', 'secondary_link', 'secondary']);
  // 토막을 16m 칸에 나눠 담아 둔다: 점을 품을 수 있는 토막(상자가 점을 품음)은 모두 점이 든 칸에 있다 (기둥마다 모든 차도 토막을 돌던 것, 결과 같음)
  let carSegs = null, carBk = null;
  const onCar = (x, z) => {
    if (!carSegs) {
      carSegs = data.roads.filter((r) => CAR_T.has(r.t) && !r.area && !r.tn && r.pts.length > 1).flatMap((r) => r.pts.slice(1).map((q, i) => {
        const a = r.pts[i], h = (r.w || 5) / 2 + 0.4;
        return { a, b: q, h, x0: Math.min(a[0], q[0]) - h, x1: Math.max(a[0], q[0]) + h, z0: Math.min(a[1], q[1]) - h, z1: Math.max(a[1], q[1]) + h };
      }));
      carBk = new Map();
      for (const sg of carSegs) for (let i = Math.floor(sg.x0 / 16); i <= Math.floor(sg.x1 / 16); i++) for (let j = Math.floor(sg.z0 / 16); j <= Math.floor(sg.z1 / 16); j++) {
        const k = i * 65536 + j; let L = carBk.get(k); if (!L) carBk.set(k, (L = [])); L.push(sg);
      }
    }
    const L = carBk.get(Math.floor(x / 16) * 65536 + Math.floor(z / 16));
    return !!L && L.some(({ a, b, h, x0, x1, z0, z1 }) => {
      if (x < x0 || x > x1 || z < z0 || z > z1) return false;
      const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1e-9)));
      return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < h;
    });
  };
  const canopy = (b, pts) => {
    // onFloor [x, z]: 그 점을 품은 건물 1층 바닥 + b.h 높이에 수평 판 (비탈 따라 기울지 않게: 경농관 가운데 현관 차양 위 끝 = 처마)
    const ob = b.onFloor && data.buildings.find((o) => !o.canopy && o.base !== undefined && pointInPoly(b.onFloor[0], b.onFloor[1], o.pts));
    const r = rng(b.id), th = b.thick ?? 0.28, hf = ob ? () => ob.base + b.h : (x, z) => terrain.heightAt(x, z) + b.h; // thick: 판 두께 (생활관 주출입구 두꺼운 흰 차양)
    rc.set(b.roofColor || '#b9bec0').multiplyScalar(0.95 + r() * 0.1);
    const st = STRIPED_CANOPIES.find((c) => pointInPoly(c.at[0], c.at[1], pts));
    if (st) stripedRoof(pts, hf, st.bands); else flatRoof(pts, hf);
    rc.set(b.roofColor || '#b9bec0');
    for (let i = 0; i < pts.length; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length];
      side(x0, z0, x1, z1, hf(x0, z0) - th, hf(x1, z1) - th, hf(x0, z0), hf(x1, z1));
    }
    // posts { at: [[x, z], …], w, color }: 사진에 맞춘 기둥만 세운다 (자동 가는 기둥 대신, 벽에 붙은 쪽엔 기둥 없음)
    if (b.posts) {
      const hw = (b.posts.w ?? 0.5) / 2, F = b.posts.foot;
      // foot { h, color, on: [x, z] }: 기둥 밑동 띠. 띠 위 끝 = on 점을 품은 건물 1층 바닥 + h (기둥은 그 건물 현관 단 위에 선다)
      const fb = F && data.buildings.find((o) => !o.canopy && o.base !== undefined && pointInPoly(F.on[0], F.on[1], o.pts));
      for (const [cx, cz] of b.posts.at) {
        const g = terrain.heightAt(cx, cz) - 0.1, t = hf(cx, cz) - th, m = fb ? Math.min(t, fb.base + F.h) : g;
        const c = [[cx - hw, cz - hw], [cx + hw, cz - hw], [cx + hw, cz + hw], [cx - hw, cz + hw]];
        for (let j = 0; j < 4; j++) {
          const [ax, az] = c[j], [bx, bz] = c[(j + 1) % 4];
          if (fb) { rc.set(F.color); side(ax, az, bx, bz, g, g, m, m); }
          rc.set(b.posts.color || '#9ea3a5'); side(ax, az, bx, bz, m, m, t, t);
        }
      }
      return;
    }
    rc.set('#9ea3a5');
    const w = 0.12;
    for (let i = 0; i < pts.length; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length], L = Math.hypot(x1 - x0, z1 - z0);
      if (L < 5) continue;
      const nx = (z1 - z0) / L, nz = -(x1 - x0) / L, cnt = Math.max(2, Math.round(L / 4.5) + 1);
      for (let k = 0; k < cnt; k++) {
        const s = 0.5 + (L - 1) * k / (cnt - 1), cx = x0 + (x1 - x0) * s / L - nx * 0.3, cz = z0 + (z1 - z0) * s / L - nz * 0.3;
        if (onCar(cx, cz)) continue;
        const g = terrain.heightAt(cx, cz) - 0.1, t = hf(cx, cz) - th;
        const c = [[cx - w, cz - w], [cx + w, cz - w], [cx + w, cz + w], [cx - w, cz + w]];
        for (let j = 0; j < 4; j++) { const [ax, az] = c[j], [bx, bz] = c[(j + 1) % 4]; side(ax, az, bx, bz, g, g, t, t); }
      }
    }
  };

  // 줄무늬 천막 지붕: 가장 긴 변 방향으로 bands([색, 폭] 되풀이) 띠를 잘라 칠한다 (서쪽 끝부터)
  const stripedRoof = (pts, hf, bands) => {
    let best = 0, ux = 1, uz = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, bz - az);
      if (L > best) { best = L; ux = (bx - ax) / L; uz = (bz - az) / L; }
    }
    if (ux < 0) { ux = -ux; uz = -uz; }
    const U = ([x, z]) => x * ux + z * uz, us = pts.map(U), u0 = Math.min(...us), u1 = Math.max(...us);
    const clip = (P, c, sg) => { // sg * (u - c) >= 0 인 쪽만
      const out = [];
      for (let i = 0; i < P.length; i++) {
        const p = P[i], q = P[(i + 1) % P.length], dp = sg * (U(p) - c), dq = sg * (U(q) - c);
        if (dp >= 0) out.push(p);
        if (dp * dq < 0) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
      }
      return out;
    };
    for (let u = u0, k = 0; u < u1 - 1e-3; k++) {
      const [col, w] = bands[k % bands.length], P = clip(clip(pts, u, 1), Math.min(u1, u + w), -1);
      if (P.length >= 3) { rc.set(col); flatRoof(P, hf); }
      u += w;
    }
  };

  // 맨사드 지붕 조각끼리 붙은 변 (지붕 높이가 같으면 비탈 없이 잇는다): 변 양 끝 점 → 그 변을 가진 조각 지붕 높이들
  const mansTop = (b) => Math.max((b.base ?? b.y0) + b.h, b.y1 + (b.floor || FACADES[styleOf(b)]?.floor || 3.8) * 0.9);
  const mansKey = (p, q) => { const a = `${p[0].toFixed(2)},${p[1].toFixed(2)}`, c = `${q[0].toFixed(2)},${q[1].toFixed(2)}`; return a < c ? `${a}|${c}` : `${c}|${a}`; };
  const mansEdges = new Map();
  for (const b of data.buildings) if (b.roof === 'mansard' && !b.canopy) {
    const t = mansTop(b);
    b.pts.forEach((p, k) => { const key = mansKey(p, b.pts[(k + 1) % b.pts.length]); (mansEdges.get(key) || mansEdges.set(key, []).get(key)).push(t); });
  }

  for (const b of data.buildings) {
    let pts = b.pts;
    if (polyArea(pts) < 0) pts = pts.slice().reverse();
    const style = styleOf(b);
    RT = style === 'glass' && !b.roofColor ? push('glass') : roof; // roofColor 를 준 유리 건물(웰니스센터 채광 지붕)은 불투명 지붕 그대로
    // 외장을 덮어쓴 건물은 건물·외장마다 따로 (같은 건물 조각이라도 외장이 다르면 따로 — 예전엔 건물 번호만 써서 나중 조각 외장이 앞 조각을 덮었다: 21세기관 날개 겉면, 시대인재관 가운데 동)
    const key = b.facade && style !== 'glass' ? `${style}@${b.id}@${JSON.stringify(b.facade)}` : style;
    const S = style === 'glass' ? { floor: 3.8, roof: '#cfe0dc' } : b.facade ? { ...FACADES[style], ...b.facade } : FACADES[style];
    specs[key] = S;
    const floorH = b.floor || S.floor || 3.8;
    const bay = S.bay || 3.4;
    const roofType = b.roof || S.roofType || 'flat';
    const bottom = Math.min(b.y0, b.base, b.sink ?? Infinity) - 2, base = b.base ?? b.y0; // sink: 옆 선큰 마당 바닥 (lightwell.js)
    const top = Math.max(base + b.h, b.y1 + floorH * 0.9);
    if (b.custom) { // 따로 짓는 건물(음악관, music.js): 충돌체와 이름표만
      colliders.push({ pts, ...polyBounds(pts), top: base + 19, name: b.name, campus: b.campus, id: b.id });
      if (b.name && b.campus) labels.push({ name: b.name, x: b.c[0], y: base + 22, z: b.c[1], kind: 'bld', area: b.area });
      continue;
    }
    if (b.canopy) { if (!b.pergola) canopy(b, pts); continue; } // pergola: rest.js 가 나무 퍼걸러로
    const r = rng(b.id);
    const P = push(key);
    const tv = S.tint ?? 0.06;
    const lum = 1 + (r() - 0.5) * 2 * tv;
    tint.setRGB(lum, lum * (1 + (r() - 0.5) * tv * 0.5), lum * (1 + (r() - 0.5) * tv));
    const uOff = Math.floor(r() * 8);

    // 지붕 모양
    let ring = pts, H = () => top, rise = 0, gable = null;
    if (roofType === 'gable' || roofType === 'shed' || roofType === 'vault' || roofType === 'venlo') { // shed: 외쪽 지붕, b.shed 쪽(N, S, E, W)이 높다. vault: 둥근 볼트
      const sd = roofType === 'shed' ? ({ N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] })[b.shed || 'N'] : null;
      gable = gableShape(pts, top, { pitch: b.pitch ?? (roofType === 'vault' ? 0.2 : roofType === 'venlo' ? 0.45 : 0.55), shed: sd, along: !!b.shedAlong, vault: roofType === 'vault' ? 12 : 0, venlo: roofType === 'venlo' ? (b.bay ?? 3.2) : 0, ridge: ({ NS: [0, 1], EW: [1, 0] })[b.ridge] }); ring = gable.ring; H = gable.H; rise = gable.rise;
    }
    let mans = null;
    if (roofType === 'mansard') {
      const open = new Set();
      pts.forEach((p, k) => { const ts = mansEdges.get(mansKey(p, pts[(k + 1) % pts.length])) || []; if (ts.length > 1 && Math.max(...ts) - Math.min(...ts) < 0.3) open.add(k); });
      mans = mansardShape(pts, b.mansard?.w ?? 2.2, b.mansard?.rise ?? 1.4, open);
      if (mans) { mans.open = open; rise = mans.rise; }
    }
    const paraH = roofType === 'flat' && style !== 'glass' ? Math.min(0.9, (top - base) * 0.12) : 0;
    // 층 나누기: 기단(1층 바닥 아래, 창 없음), 1층, 보통 층(4개씩 반복), 꼭대기 층, 난간
    const region = top - paraH - base;
    const n = Math.max(1, Math.round(region / floorH));
    const fh = region / n;
    const bands = []; // [아래 y, 위 y, 아래 v, 위 v]
    // 1층 바닥 아래: 땅이 한 층 넘게 낮으면 지하층(보통 층 창), 그 아래 남는 틈은 기단(난간 띠 아래쪽 민벽을 0.9m 마다)
    // S.ground2: 맨 아래 보통 층 줄은 둘째 층 전용, 보통 층은 그 위 세 줄을 되풀이
    const t0 = ROWS.typ[0] + (S.ground2 ? RV : 0), per = S.ground2 ? 3 : 4;
    const nb = Math.max(0, Math.floor((base - b.y0 - 0.5) / fh)), plinthTop = base - nb * fh;
    for (let f = 0; f < nb; f += per) {
      const cnt = Math.min(per, nb - f);
      bands.push([plinthTop + f * fh, plinthTop + (f + cnt) * fh, t0, t0 + cnt * RV]);
    }
    const pv0 = ROWS.para[0] + (ROWS.para[1] - ROWS.para[0]) * 0.08, pv1 = ROWS.para[0] + (ROWS.para[1] - ROWS.para[0]) * 0.7;
    for (let y = plinthTop; y > bottom + 1e-3; y -= 0.9) bands.push([Math.max(bottom, y - 0.9), y, pv1 - (pv1 - pv0) * Math.min(1, (y - Math.max(bottom, y - 0.9)) / 0.9), pv1]);
    bands.push([base, base + fh, 0, RV]);
    let f1 = 1;
    if (S.ground2 && n >= 3) { bands.push([base + fh, base + 2 * fh, ROWS.typ[0], ROWS.typ[0] + RV]); f1 = 2; }
    const nTop = S.topFloors === 2 && n >= 3 ? 2 : 1; // S.topFloors: 꼭대기 층 줄을 맨 위 두 층에 (대학본부 유리 상자)
    for (let f = f1; f <= n - 1 - nTop; f += per) {
      const cnt = Math.min(per, n - nTop - f);
      bands.push([base + f * fh, base + (f + cnt) * fh, t0, t0 + cnt * RV]);
    }
    if (n >= 2) for (let k = nTop; k >= 1; k--) bands.push([base + (n - k) * fh, base + (n - k + 1) * fh, ROWS.top[0], ROWS.top[1]]);
    if (paraH > 0) bands.push([top - paraH, top, ROWS.para[0], ROWS.para[1]]);
    // 뜬 조각(b.lift 층을 비움): 그 높이 아래 띠는 버리고 걸친 띠는 자른다
    const liftY = b.lift ? base + b.lift * fh : null;
    if (liftY !== null) {
      for (let k = bands.length - 1; k >= 0; k--) {
        const bd = bands[k];
        if (bd[1] <= liftY + 1e-3) bands.splice(k, 1);
        else if (bd[0] < liftY) { bd[2] += (bd[3] - bd[2]) * (liftY - bd[0]) / (bd[1] - bd[0]); bd[0] = liftY; }
      }
    }
    // 창 없는 면 (b.blank, 사진): 1층 위 보통 층과 꼭대기 층 자리를 민벽 띠(난간 띠의 벽 부분, 0.9m 마다)로
    let plain = null;
    if (b.blank) {
      plain = bands.filter(([, yb, va]) => yb <= base + 1e-3 || va < ROWS.typ[0] - 1e-6 || va >= ROWS.para[0] - 1e-6);
      for (let y = Math.max(base + fh, liftY ?? -Infinity); y < top - paraH - 1e-3; y += 0.9) { const y2 = Math.min(top - paraH, y + 0.9); plain.push([y, y2, pv1 - (pv1 - pv0) * (y2 - y) / 0.9, pv1]); }
    }
    // { face, ground: true }: 1층도 민벽
    const blankG = Array.isArray(b.blank) ? b.blank.filter((f) => f.ground) : [];
    let plainG = null;
    if (blankG.length) {
      plainG = bands.filter(([, yb, va]) => yb <= base + 1e-3 || va >= ROWS.para[0] - 1e-6);
      for (let y = Math.max(base, liftY ?? -Infinity); y < top - paraH - 1e-3; y += 0.9) { const y2 = Math.min(top - paraH, y + 0.9); plainG.push([y, y2, pv1 - (pv1 - pv0) * (y2 - y) / 0.9, pv1]); }
    }
    if (b.windows || b.mural) arts.push(buildWallArt(b, pts, base, fh, opts));
    if (b.eave) { const ev = buildEave(b, pts, top, opts, base, (x, z) => terrain.heightAt(x, z)); arts.push(ev); colliders.push(...ev.userData.colliders); }
    if (b.louvers) arts.push(buildLouvers(b, pts, base, fh, n, top - paraH, opts));
    if (b.crown) arts.push(buildCrown(b, pts, top, opts));
    if (b.ivy) arts.push(buildIvy(b, pts, base, opts, ivyHoles(S, pts, bay, uOff, base, fh, n, b.frame3d), top - paraH));

    let perim = 0;
    const f3 = [], grB = [], grT = []; // frame3d 와 그 칸 창의 쇠살, 창 밑 타일 판 (frame3d.grille)
    const gr2 = [], lin2 = []; // grilles: 외관 그림 창 앞 쇠창살과 창 위 인방
    for (let i = 0; i < ring.length; i++) {
      const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % ring.length];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.01) continue;
      const u0 = (perim / bay + uOff) / 4, u1 = ((perim + len) / bay + uOff) / 4;
      perim += len;
      const nx = (z1 - z0) / len, nz = -(x1 - x0) / len; // 바깥쪽
      const quad = (ya0, ya1, yb0, yb1, va, vb) => {
        // (p0 아래, p1 위, p1 아래), (p0 아래, p0 위, p1 위)
        const a = P.pos.room(18); let n = P.pos.n;
        a[n] = x0; a[n + 1] = ya0; a[n + 2] = z0; a[n + 3] = x1; a[n + 4] = yb1; a[n + 5] = z1; a[n + 6] = x1; a[n + 7] = ya1; a[n + 8] = z1;
        a[n + 9] = x0; a[n + 10] = ya0; a[n + 11] = z0; a[n + 12] = x0; a[n + 13] = yb0; a[n + 14] = z0; a[n + 15] = x1; a[n + 16] = yb1; a[n + 17] = z1; P.pos.n = n + 18;
        const u = P.uv.room(12); n = P.uv.n;
        u[n] = u0; u[n + 1] = va; u[n + 2] = u1; u[n + 3] = vb; u[n + 4] = u1; u[n + 5] = va; u[n + 6] = u0; u[n + 7] = va; u[n + 8] = u0; u[n + 9] = vb; u[n + 10] = u1; u[n + 11] = vb; P.uv.n = n + 12;
        const N = P.nor.room(18), C = P.col.room(18), r = tint.r, g = tint.g, bl = tint.b; n = P.nor.n;
        for (let k = 0; k < 18; k += 3) { N[n + k] = nx; N[n + k + 1] = 0; N[n + k + 2] = nz; C[n + k] = r; C[n + k + 1] = g; C[n + k + 2] = bl; }
        P.nor.n = P.col.n = n + 18;
      };
      const seg = [x0, z0, x1, z1];
      for (const [ya, yb, va, vb] of (plainG && faceMatch(blankG, nx, nz, seg) ? plainG : plain && faceMatch(b.blank, nx, nz, seg) ? plain : bands)) quad(ya, ya, yb, yb, va, vb);
      // frame3d: 벽 앞으로 내민 기둥(외관 그림의 칸 경계 = 둘레 길이 bay 배수 자리)과 층 띠, 맨 위 난간 띠 (전농관 흰 콘크리트 격자)
      if (b.frame3d && faceMatch(b.frame3d.faces || 'all', nx, nz, seg) && !faceMatch(b.frame3d.except, nx, nz, seg) && len > 1) { // except: 격자 없는 면
        const F3 = b.frame3d, d = F3.d ?? 0.45, pw = F3.pw ?? 0.5, sh = F3.slab ?? 0.3, tx = (x1 - x0) / len, tz = (z1 - z0) / len, start = perim - len;
        const at = (s, off) => [x0 + tx * s + nx * off, z0 + tz * s + nz * off];
        // at: 기둥 자리를 벽 길이 비율로 직접 (바깥에서 볼 때 왼쪽 0 → 오른쪽 1; 둘레는 시계 반대라 벽 끝 x1 쪽이 왼쪽), pierY [아래, 위] 1층 바닥 위 m
        // slabs: false 면 층 띠 없음, bands [[아래, 위] …] 1층 바닥 위 m 에 띠 (기둥 위 보)
        const ss = F3.at ? F3.at.map((f) => Math.min(len - pw / 2, Math.max(pw / 2, (1 - f) * len))) : [pw / 2, len - pw / 2];
        if (!F3.at) for (let k = Math.ceil(start / bay); k * bay - start < len; k++) { const sv = k * bay - start; if (sv > pw * 1.5 && sv < len - pw * 1.5) ss.push(sv); }
        const py0 = F3.pierY ? base + F3.pierY[0] : b.y0 - 0.2, py1 = F3.pierY ? base + F3.pierY[1] : top;
        for (const sv of ss) f3.push({ c: at(sv, d / 2), w: pw, d, y0: py0, y1: py1, tx, tz });
        const ys = []; if (F3.slabs !== false) for (let k = 1; k < n; k++) ys.push([base + fh * k - sh / 2, base + fh * k + sh / 2]);
        for (const [ya, yb] of F3.bands || []) ys.push([base + ya, base + yb]);
        if (F3.top !== false) ys.push([top - Math.max(paraH, F3.topH ?? 0.9), top]);
        for (const [ya, yb] of ys) f3.push({ c: at(len / 2, d / 2), w: len + 2 * d * 0, d, y0: ya, y1: yb, tx, tz });
        // grille { faces, from, pitch }: 그 면 칸마다 창 앞 세로 쇠살(방범창)과 창 밑 갈색 타일 판. 자리는 외관 그림(win 'grid')의
        // 칸 안 창과 같게: 칸 가운데 폭 0.73 bay, 층 바닥 위 0.375~0.86 fh 가 유리, 0.115~0.36 fh 가 창 밑 판 (전농관 동쪽 면, 캠퍼스맵 1번 사진 1)
        const G = F3.grille;
        if (G && faceMatch(G.faces || 'all', nx, nz, seg)) {
          const P = (sv, y, off) => [x0 + tx * sv + nx * off, y, z0 + tz * sv + nz * off], ang = -Math.atan2(tz, tx);
          for (let k = Math.floor(start / bay); k * bay - start < len; k++) {
            const sc = (k + 0.5) * bay - start, cl = (v) => Math.max(pw / 2, Math.min(len - pw / 2, v)); // 벽 끝 칸은 끝 기둥까지 자른다
            if (cl(sc + 0.365 * bay) - cl(sc - 0.365 * bay) < 0.4) continue;
            for (let j = G.from ?? 1; j < n; j++) {
              const fb = base + j * fh, t0 = cl(sc - 0.445 * bay), t1 = cl(sc + 0.445 * bay), ya = fb + 0.115 * fh, yb = fb + 0.36 * fh;
              const q = [P(t0, ya, 0.03), P(t1, ya, 0.03), P(t1, yb, 0.03), P(t0, yb, 0.03)];
              grT.push({ q, uv: [[t0, ya], [t1, ya], [t1, yb], [t0, yb]] });
              const g0 = cl(sc - 0.365 * bay), g1 = cl(sc + 0.365 * bay), ga = fb + 0.375 * fh, gb = fb + 0.86 * fh;
              for (let sv = g0 + 0.05; sv < g1 - 0.02; sv += G.pitch ?? 0.12) { const bx = new THREE.BoxGeometry(0.028, gb - ga, 0.028); bx.rotateY(ang); bx.translate(...P(sv, (ga + gb) / 2, 0.12)); grB.push(bx); }
              for (const y of [ga + 0.03, ga + (gb - ga) * 0.62, gb - 0.03]) { const bx = new THREE.BoxGeometry(g1 - g0, 0.04, 0.04); bx.rotateY(ang); bx.translate(...P((g0 + g1) / 2, y, 0.12)); grB.push(bx); }
            }
          }
        }
      }
      // grilles { faces, floors, pitch, color, lintel }: frame3d 없는 건물의 외관 그림 창(win 'punched' | 'pair') 앞 쇠창살과 창 위 인방.
      // 창 자리는 paintFloor 와 같게: 칸(둘레 bay 배수)을 per 쪽으로 나눈 가운데 폭 쪽 x winW (pair 는 x 1.6), 층 바닥 위 1 - 0.42(1 - winH) - winH ~ 1 - 0.42(1 - winH)
      if (b.grilles && faceMatch(b.grilles.faces || 'all', nx, nz, seg) && (S.win === 'punched' || S.win === 'pair')) {
        const GR = b.grilles, tx = (x1 - x0) / len, tz = (z1 - z0) / len, start = perim - len, ang = -Math.atan2(tz, tx);
        const P = (sv, y, off) => [x0 + tx * sv + nx * off, y, z0 + tz * sv + nz * off];
        const per = S.win === 'pair' ? 2 : 1, ww = (bay / per) * (S.winW ?? 0.5) * (per === 2 ? 1.6 : 1), wh = S.winH ?? 0.5;
        const fa = 1 - 0.42 * (1 - wh) - wh, fb = 1 - 0.42 * (1 - wh);
        for (let k = Math.floor(start / bay); k * bay - start < len; k++) for (let q = 0; q < per; q++) {
          const sc = k * bay - start + (q + 0.5) * (bay / per), g0 = sc - ww / 2, g1 = sc + ww / 2;
          if (g0 < 0.3 || g1 > len - 0.3) continue; // 벽 끝에 잘린 창은 두지 않는다
          for (const j of GR.floors || [0]) {
            const ga = base + (j + fa) * fh, gb = base + (j + fb) * fh;
            for (let sv = g0 + 0.06; sv < g1 - 0.03; sv += GR.pitch ?? 0.11) { const bx = new THREE.BoxGeometry(0.026, gb - ga, 0.026); bx.rotateY(ang); bx.translate(...P(sv, (ga + gb) / 2, 0.07)); gr2.push(bx); }
            for (const y of [ga + 0.04, ga + (gb - ga) * 0.36, gb - 0.04]) { const bx = new THREE.BoxGeometry(g1 - g0, 0.035, 0.035); bx.rotateY(ang); bx.translate(...P(sc, y, 0.07)); gr2.push(bx); }
            if (GR.lintel) { const bx = new THREE.BoxGeometry(ww + 0.3, 0.22, 0.12); bx.rotateY(ang); bx.translate(...P(sc, gb + 0.13, 0.04)); lin2.push(bx); }
          }
        }
      }
      if (gable) { // 박공 벽 (지붕 아래 삼각형 부분)
        const h0 = H(x0, z0), h1 = H(x1, z1);
        if (h0 > top + 0.05 || h1 > top + 0.05) quad(top, top, h0, h1, ROWS.para[0] + 0.004, ROWS.para[1] - 0.004);
      }
    }

    if (f3.length) arts.push(buildFrame3d(f3, b.frame3d.color || S.wall, opts));
    if (grB.length) {
      const gm = new THREE.Mesh(mergeGeometries(grB), new THREE.MeshStandardMaterial({ color: b.frame3d.grille.color || '#5d4a3a', roughness: 0.6, metalness: 0.4 }));
      gm.castShadow = !!opts.shadows; gm.name = '방범창'; arts.push(gm);
      const pos = [], uv = [];
      for (const { q, uv: u } of grT) for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); uv.push(u[i][0] / 0.4, u[i][1] / 0.4); }
      const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); tg.computeVertexNormals();
      const tm = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: tileTexture(b.frame3d.grille.tile || '#9b7654'), roughness: 0.75, side: THREE.DoubleSide }));
      tm.receiveShadow = !!opts.shadows; tm.name = '창 밑 타일'; arts.push(tm);
    }
    if (gr2.length) {
      const gm = new THREE.Mesh(mergeGeometries(gr2), new THREE.MeshStandardMaterial({ color: b.grilles.color || '#2a2b2d', roughness: 0.55, metalness: 0.45 }));
      gm.castShadow = !!opts.shadows; gm.name = '방범창'; arts.push(gm);
    }
    if (lin2.length) {
      const lm = new THREE.Mesh(mergeGeometries(lin2), new THREE.MeshStandardMaterial({ color: b.grilles.lintel, roughness: 0.85 }));
      lm.castShadow = lm.receiveShadow = !!opts.shadows; lm.name = '창 인방'; arts.push(lm);
    }
    // 유리 건물(온실): 흰 쇠 틀. 벽마다 3m 쯤 간격 기둥과 위 띠, 평지붕은 긴 벽과 나란한 살 (항공사진의 밝은 틀 줄)
    if (style === 'glass') {
      const yb = Math.min(base, b.y0) - 0.1;
      for (let i = 0; i < ring.length; i++) {
        const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % ring.length], L = Math.hypot(x1 - x0, z1 - z0);
        if (L < 0.3) continue;
        const n = Math.max(1, Math.round(L / 3));
        for (let k = 0; k < n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; glassFrames.push(beam([x, yb, z], [x, H(x, z), z], 0.09)); }
        glassFrames.push(beam([x0, H(x0, z0), z0], [x1, H(x1, z1), z1], 0.1));
        if (!b.glassBase) glassFrames.push(beam([x0, base + 0.4, z0], [x1, base + 0.4, z1], 0.07)); // 밑 띠가 있으면 문턱 살 대신
      }
      if (b.glassBase) { // 밑 띠 { bands: [{ top, color }], raise: [{ face, h }] }: 바깥 땅(raise 면은 땅 + h, 돌 비탈 위) 위 top(m) 까지 아래부터 쌓는 불투명 띠,
        // 땅을 따라 2m 토막, 유리 벽 3cm 바깥 (자동화온실: 캠퍼스맵 26번 사진 2 콘크리트 기단과 짙은 초록 판이 오르는 길을 따라 돌 비탈 위로 같은 높이)
        const sg = Math.sign(polyArea(ring)) || 1, GB = b.glassBase;
        for (let i = 0; i < ring.length; i++) {
          const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % ring.length], L = Math.hypot(x1 - x0, z1 - z0);
          if (L < 0.05) continue;
          const ox = sg * (z1 - z0) / L, oz = -sg * (x1 - x0) / L, n = Math.max(1, Math.round(L / 2));
          const up = (GB.raise || []).find((r) => faceMatch([r], ox, oz, [x0, z0, x1, z1]))?.h ?? 0;
          for (let k = 0; k < n; k++) {
            const ax = x0 + (x1 - x0) * k / n + ox * 0.03, az = z0 + (z1 - z0) * k / n + oz * 0.03, cx = x0 + (x1 - x0) * (k + 1) / n + ox * 0.03, cz = z0 + (z1 - z0) * (k + 1) / n + oz * 0.03;
            const ga = terrain.heightAt(ax + ox * 0.3, az + oz * 0.3), gc = terrain.heightAt(cx + ox * 0.3, cz + oz * 0.3);
            let ya = ga - 0.3, yc = gc - 0.3;
            for (const bd of GB.bands) {
              const ta = ga + up + bd.top, tc = gc + up + bd.top;
              (glassBands[bd.color] ||= []).push(ax, ya, az, cx, yc, cz, cx, tc, cz, ax, ya, az, cx, tc, cz, ax, ta, az);
              ya = ta; yc = tc;
            }
          }
        }
      }
      if (!gable && !b.roofColor) { // 평지붕 살: 가장 긴 벽에 직각으로 2.6m 마다, 나란히 6m 마다 (자동화온실 항공사진: 동서 줄 + 가운데 남북 통로), 다각형 안 구간만 (볼록한 윤곽)
        let li = 0, lb = 0;
        for (let i = 0; i < pts.length; i++) { const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]); if (l > lb) { lb = l; li = i; } }
        const [ax, az] = pts[li], q = pts[(li + 1) % pts.length], tx = (q[0] - ax) / lb, tz = (q[1] - az) / lb;
        const bars = (nx, nz, step) => {
          const ds = pts.map(([x, z]) => (x - ax) * nx + (z - az) * nz), d0 = Math.min(...ds), d1 = Math.max(...ds);
          for (let d = d0 + step; d < d1 - 0.5; d += step) {
            const hits = [];
            for (let i = 0; i < pts.length; i++) {
              const [px, pz] = pts[i], [qx, qz] = pts[(i + 1) % pts.length], dp = ds[i] - d, dq = ds[(i + 1) % pts.length] - d;
              if ((dp < 0) !== (dq < 0)) { const t = dp / (dp - dq); hits.push([px + (qx - px) * t, pz + (qz - pz) * t]); }
            }
            if (hits.length >= 2) glassFrames.push(beam([hits[0][0], top + 0.03, hits[0][1]], [hits[1][0], top + 0.03, hits[1][1]], 0.08));
          }
        };
        bars(tx, tz, 2.6); bars(-tz, tx, 6);
      }
    }

    // 지붕
    rc.set(b.roofColor || townRoof(b, S, roofType) || S.roof || (b.campus ? '#7f817e' : '#7b7a76')).multiplyScalar(0.9 + r() * 0.2); // townRoof: 동네 빌라 평지붕 색 섞기 (facades.js)
    if (roofType === 'dome') domes.push({ pts, top, r });
    if (gable && b.gableTrim) arts.push(buildGableTrim(b, ring, H, opts));
    if (gable && b.seams) { // 금속 지붕 세운 줄눈 { gap, color }: 비탈마다 처마에서 용마루로 gap(m) 마다 가는 살 (자작마루 캠퍼스맵 18번 사진 2)
      const gap = b.seams.gap ?? 0.45, L = (seamBars[b.seams.color || '#9a9ea1'] ||= []);
      for (const half of gable.halves) {
        if (half.length < 3) continue;
        const cx = half.reduce((a, q) => a + q[0], 0) / half.length, cz = half.reduce((a, q) => a + q[1], 0) / half.length;
        let gx = H(cx + 0.5, cz) - H(cx - 0.5, cz), gz = H(cx, cz + 0.5) - H(cx, cz - 0.5); const gl = Math.hypot(gx, gz);
        if (gl < 1e-4) continue;
        gx /= gl; gz /= gl; const tx = -gz, tz = gx;
        const ds = half.map(([x, z]) => (x - cx) * tx + (z - cz) * tz), d0 = Math.min(...ds), d1 = Math.max(...ds);
        for (let d = d0 + gap * 0.5; d < d1 - 0.1; d += gap) {
          const hits = [];
          for (let i = 0; i < half.length; i++) {
            const j = (i + 1) % half.length, a = ds[i] - d, c = ds[j] - d;
            if ((a < 0) !== (c < 0)) { const t = a / (a - c); hits.push([half[i][0] + (half[j][0] - half[i][0]) * t, half[i][1] + (half[j][1] - half[i][1]) * t]); }
          }
          if (hits.length < 2) continue;
          const [p, q] = hits;
          L.push(beam([p[0], H(p[0], p[1]) + 0.03, p[1]], [q[0], H(q[0], q[1]) + 0.03, q[1]], 0.05));
        }
      }
    }
    if (b.roofProps) {
      const rp = buildRoofProps(b, mans ? top + mans.rise : top, b.y0, opts, { liftY, groundAt: (x, z) => terrain.heightAt(x, z) });
      arts.push(rp); colliders.push(...rp.userData.colliders);
    }
    if (gable) for (const half of gable.halves) { if (half.length >= 3) flatRoof(half, H); }
    else if (roofType === 'pyramid') {
      // 무게중심 꼭짓점으로 모이는 각뿔 지붕 (대강당)
      let cx = 0, cz = 0, A = 0;
      for (let i = 0; i < pts.length; i++) {
        const [xa, za] = pts[i], [xb, zb] = pts[(i + 1) % pts.length], cr = xa * zb - xb * za;
        A += cr; cx += (xa + xb) * cr; cz += (za + zb) * cr;
      }
      cx /= 3 * A; cz /= 3 * A;
      if (b.apex) [cx, cz] = b.apex; // 꼭짓점을 무게중심 대신 정한 자리로 (항공사진 지붕 마루가 모이는 점)
      rise = Math.min(Math.sqrt(Math.abs(A / 2) / Math.PI) * (b.pitch ?? 0.3), 10);
      const apex = [cx, top + rise, cz];
      for (let i = 0; i < pts.length; i++) roofTri([pts[i][0], top, pts[i][1]], [pts[(i + 1) % pts.length][0], top, pts[(i + 1) % pts.length][1]], apex);
    } else if (mans) {
      // 둘레 비탈 띠 (금속 판 빛), 안쪽 평지붕 (roofColor)
      const flatC = rc.clone(), n = pts.length, I = mans.inner, y1 = top + mans.rise;
      rc.set(b.mansard?.color || S.roof || '#7d8288').multiplyScalar(0.96 + r() * 0.08);
      for (let k = 0; k < n; k++) {
        if (mans.open.has(k)) continue;
        const p = pts[k], q = pts[(k + 1) % n], ga = mans.vg[k], gb = mans.vg[(k + 1) % n];
        const P0 = [p[0], top, p[1]], P1 = [q[0], top, q[1]], A = [I[ga][0], y1, I[ga][1]], B = [I[gb][0], y1, I[gb][1]];
        if (ga === gb) roofTri(P0, P1, A); else { roofTri(P0, P1, B); roofTri(P0, B, A); }
      }
      rc.copy(flatC);
      flatRoof(I, () => y1);
    } else flatRoof(pts, () => top);
    // roofPave: 평지붕 위에 칠한 바닥 [{ pts, color, lift }] (100주년기념관 받침 옥상의 돌 광장 위 붉은 테라스와 잔디, 옥상 정원)
    if (roofType === 'flat') for (const pv of b.roofPave || []) { rc.set(pv.color); flatRoof(pv.pts, () => top + (pv.lift ?? 0.03)); }

    if (liftY !== null) { // 통로 천장 (아래를 보는 면), 충돌체 없음: 밑으로 걸어 지나간다
      rc.set(b.liftCeil || '#d9d7d1'); // liftCeil: 천장 색 (학생회관 서쪽 회랑은 짙은 회색)
      try {
        const tris = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []);
        for (const t of tris) for (const i of t) { roof.pos.push(pts[i][0], liftY, pts[i][1]); roof.nor.push(0, -1, 0); roof.col.push(rc.r, rc.g, rc.b); }
      } catch (e) { /* 꼬인 다각형 */ }
      continue;
    }
    const bounds = polyBounds(pts);
    colliders.push({ pts, ...bounds, top: top + rise * 0.8, name: b.name, campus: b.campus, id: b.id });
    if (b.name && b.campus && b.area > 120) labels.push({ name: b.name, x: b.c[0], y: top + rise + 3, z: b.c[1], kind: 'bld', area: b.area });
  }
  RT = roof;
  if (glassFrames.length) {
    const gm = new THREE.Mesh(mergeGeometries(glassFrames.map((g) => { g.deleteAttribute('uv'); return g; })), new THREE.MeshStandardMaterial({ color: '#e6e8e6', roughness: 0.5, metalness: 0.3 }));
    gm.castShadow = gm.receiveShadow = !!opts.shadows; gm.name = '온실 틀'; gm.userData.noGroundCheck = true; // 기둥 밑동은 일부러 땅에 묻는다
    arts.push(gm);
  }
  for (const [col, list] of Object.entries(seamBars)) {
    if (!list.length) continue;
    const m = new THREE.Mesh(mergeGeometries(list.map((g) => { g.deleteAttribute('uv'); return g; })), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: 0.35 }));
    m.castShadow = false; m.receiveShadow = !!opts.shadows; m.name = '지붕 줄눈'; m.userData.noGroundCheck = true;
    arts.push(m);
  }
  for (const [col, P] of Object.entries(glassBands)) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, shadeLift(new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, side: THREE.DoubleSide }), 0.25));
    m.castShadow = m.receiveShadow = !!opts.shadows; m.name = '온실 밑 띠'; m.userData.noGroundCheck = true; // 밑동은 땅에 묻는다
    arts.push(m);
  }

  const group = new THREE.Group();
  let seed = 11;
  for (const [key, P] of Object.entries(parts)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P.pos.take(), 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(P.nor.take(), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(P.uv.take(), 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(P.col.take(), 3));
    let mat;
    const glass = key === 'glass';
    if (glass) {
      mat = new THREE.MeshStandardMaterial({ color: '#cfe8e4', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    } else {
      const S = specs[key];
      const f = paintFacade(S, seed++, opts.low ? 0.5 : 1);
      mat = new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.em, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: S.rough ?? 0.82, metalness: 0.02 });
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = opts.shadows && !glass;
    mesh.receiveShadow = opts.shadows;
    mesh.userData.facade = !glass;
    group.add(mesh);
    if (glass) splitTwoSided(mesh); // 뒷면, 앞면 메시 둘로 (twosided.js: 프레임마다 셰이더를 다시 고르지 않게)
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(roof.pos.take(), 3));
  rg.setAttribute('normal', new THREE.Float32BufferAttribute(roof.nor.take(), 3));
  rg.setAttribute('color', new THREE.Float32BufferAttribute(roof.col.take(), 3));
  const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
  // 눈 오는 날엔 위를 보는 지붕 면이 하얘진다
  roofMat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = SEASON_U.uSnow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUpN;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvUpN = abs(normal.y);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow; varying float vUpN;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.97), uSnow * smoothstep(0.55, 0.85, vUpN));');
  };
  const roofMesh = new THREE.Mesh(rg, roofMat);
  roofMesh.receiveShadow = opts.shadows;
  roofMesh.castShadow = opts.shadows;
  group.add(roofMesh);
  for (const a of arts) group.add(a); // 손으로 놓은 창, 벽 그림
  const domeMat = new THREE.MeshStandardMaterial({ color: '#6f9c86', roughness: 0.55, metalness: 0.15 });
  for (const d of domes) {
    const bb = polyBounds(d.pts);
    const rx = (bb.maxx - bb.minx) / 2, rz = (bb.maxz - bb.minz) / 2;
    const g = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(rx * 0.97, Math.min(rx, rz) * 0.42, rz * 0.97);
    const m = new THREE.Mesh(g, domeMat);
    m.position.set((bb.minx + bb.maxx) / 2, d.top - 0.2, (bb.minz + bb.maxz) / 2);
    m.castShadow = opts.shadows; m.receiveShadow = opts.shadows;
    group.add(m);
    for (const c of colliders) if (c.pts === d.pts) c.top += Math.min(rx, rz) * 0.42;
  }
  // 여러 조각으로 된 건물(기숙사 등)은 가장 큰 조각에만 이름표
  // 덩어리로 나눈 건물(미래관 등)은 가장 높은 덩어리 위에
  const byName = new Map();
  for (const l of labels) {
    const o = byName.get(l.name);
    if (!o) byName.set(l.name, { ...l });
    else { if (l.y > o.y) Object.assign(o, { x: l.x, y: l.y, z: l.z }); o.area = Math.max(o.area, l.area); }
  }
  // 지붕 재질의 onBeforeCompile 함수가 이 함수의 변수 묶음을 계속 붙잡아, 다 쓴 정점 배열(150MB 넘게)이 남아 있었다.
  // 아이폰 사파리가 메모리 초과로 탭을 다시 띄우던 큰 원인이라 여기서 비운다
  for (const k of Object.keys(parts)) delete parts[k];
  roof.pos = roof.nor = roof.col = null;
  return { group, colliders, labels: [...byName.values()] };
}

// ------------------------------------------------------------ 하늘
// 지형 바깥 둘레: 격자 끝에서 4km 바깥까지 낮게 이어지는 땅. 높이 떠서 보거나 저녁 하늘일 때
// 세상 끝이 잘려 보이지 않게 한다 (안개 속으로 사라진다)
function terrainSkirt(terrain) {
  const { x0, z0, step, nx, nz, h } = terrain;
  const ring = []; // 둘레 꼭짓점 (시계 방향), 바깥 방향
  for (let i = 0; i < nx - 1; i++) ring.push([i, 0, 0, -1]);
  for (let j = 0; j < nz - 1; j++) ring.push([nx - 1, j, 1, 0]);
  for (let i = nx - 1; i > 0; i--) ring.push([i, nz - 1, 0, 1]);
  for (let j = nz - 1; j > 0; j--) ring.push([0, j, -1, 0]);
  for (const r of ring) { // 모서리는 대각선으로
    if ((r[0] === 0 || r[0] === nx - 1) && (r[1] === 0 || r[1] === nz - 1)) { r[2] = r[0] ? 0.7071 : -0.7071; r[3] = r[1] ? 0.7071 : -0.7071; }
  }
  let avg = 0;
  for (const [i, j] of ring) avg += h[j * nx + i];
  avg /= ring.length;
  const D = [0, 60, 400, 4000], pos = [], idx = [], n = ring.length;
  for (const [i, j, ox, oz] of ring) {
    const y = h[j * nx + i], x = x0 + i * step, z = z0 + j * step;
    for (let k = 0; k < D.length; k++) {
      const t = k === 0 ? 0 : k === 1 ? 0.15 : k === 2 ? 0.7 : 1;
      pos.push(x + ox * D[k], (k === 0 ? y : y + (avg - 6 - y) * t), z + oz * D[k]);
    }
  }
  const L = D.length;
  for (let a = 0; a < n; a++) {
    const b = (a + 1) % n;
    for (let k = 0; k < L - 1; k++) idx.push(a * L + k, a * L + k + 1, b * L + k, b * L + k, a * L + k + 1, b * L + k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#8b9187', roughness: 1, side: THREE.DoubleSide }));
  m.userData.terrain = true; m.name = '바깥 땅';
  return m;
}

export function makeSky() {
  const geo = new THREE.SphereGeometry(1800, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color('#4f8fd6') }, horizon: { value: new THREE.Color('#cfe3f5') },
      bottom: { value: new THREE.Color('#9fb0bf') }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunColor: { value: new THREE.Color('#fff2cc') }, stars: { value: 0 },
      time: { value: 0 }, cloud: { value: 0.45 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    // 구름: 하늘 높이 깔린 평면에 비춘 잡음(fbm). 해 쪽 가장자리는 밝게, 지평선 가까이는 옅게, 천천히 흐른다
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor; uniform float stars; uniform float time; uniform float cloud; varying vec3 vDir;
      float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1.0,0.0)), f.x), mix(h2(i+vec2(0.0,1.0)), h2(i+vec2(1.0,1.0)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a*n2(p); p = p*2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
      void main(){ float y = vDir.y; vec3 c = y > 0.0 ? mix(horizon, top, pow(clamp(y,0.0,1.0),0.45)) : mix(horizon, bottom, clamp(-y*4.0,0.0,1.0));
        float s = max(dot(vDir, sunDir), 0.0), cov = 0.0;
        if (y > 0.0 && cloud > 0.0) {
          vec2 uv = vDir.xz / (y + 0.16) * 1.15 + vec2(time*0.006, time*0.002);
          float f = fbm(uv), f2 = fbm(uv + sunDir.xz*0.12);
          cov = smoothstep(0.62 - cloud*0.3, 0.86 - cloud*0.3, f) * smoothstep(0.015, 0.22, y);
          float day = clamp(sunDir.y*3.0 + 0.2, 0.0, 1.0);
          vec3 cc = mix(horizon*0.9, vec3(1.0), 0.7*day) * clamp(0.82 + (f - f2)*3.0, 0.62, 1.12) + sunColor*pow(s, 5.0)*0.35*day;
          c = mix(c, cc, cov*0.92);
        }
        c += sunColor * (pow(s, 600.0)*2.0*(1.0 - cov) + pow(s, 12.0)*0.25);
        if (stars > 0.0 && y > 0.05) { vec3 q = floor(vDir*420.0); float h = hash(q); c += vec3(step(0.9975, h)) * stars * smoothstep(0.05,0.3,y); }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -1;
  m.frustumCulled = false;
  return m;
}

// OSM 보정 (근거를 함께 적는다). near: 이 점들(1.5m 안)을 원 위로 옮김, drop: 두 끝이 이 점들인 길을 뺌,
// ends: 두 끝점으로 찾은 길을 pts 로 (t, w, sv 도), seg: 긴 길의 두 꼭짓점 사이 토막만 pts(seg[0] 에서 seg[1] 쪽으로)로
const ROAD_FIX = [
  // 경농관 남쪽에서 남쪽 길로 내려가는 보도: V-World 항공사진은 붉은 벽돌이 아니라 폭 4.8m 남짓 밝은 콘크리트 띠 (x -203.8 ~ -199, z 33 ~ 47)
  { ends: [[-200.73, 32.98], [-200.16, 48.75]], w: 4.5, set: { look: 'white' } },
  // 하늘못 동쪽 정원 (x 204 ~ 224, z -110 ~ -62): V-World 항공사진의 길은 모두 밝은 콘크리트 띠 (붉은 벽돌 아님), 서울시 미디어허브
  // 2026년 4월 사진도 경계석 두른 밝은 길과, 검은 덮개 흙 화단 사이 회색 판석 징검돌 길. 항공사진에서 밝은 띠가 없는 서쪽 굽은 길(OSM 495622934)이 징검돌
  // 큰 길(495622932)은 항공사진 밝은 띠 가운데로 (OSM 선은 1 ~ 2m 서쪽: 띠 가운데 z -76 에서 x 221.2, -92 에서 224.5, -102 에서 220.4).
  // 다른 길이 붙는 꼭짓점 둘((217.5,-83.1), (218.3,-100.6))도 띠 위로 옮기고 그 길 끝도 같이
  { ends: [[219.5, -61.5], [218.3, -109.2]], set: { look: 'white' },
    pts: [[219.5, -61.5], [219.4, -67.4], [221.0, -69.8], [221.3, -73.5], [221.2, -76.7], [220.0, -79.6], [219.8, -83.0], [223.0, -87.6], [224.5, -92.8], [224.2, -96.3], [223.4, -98.4], [221.9, -100.2], [220.4, -102.0], [218.3, -109.2]] },
  { ends: [[219.4, -67.4], [217.5, -83.1]], set: { look: 'white' }, pts: [[219.4, -67.4], [211.6, -68.0], [211.5, -79.6], [219.8, -83.0]] },
  { ends: [[207.4, -87.1], [218.3, -109.2]], set: { look: 'white' } },
  { ends: [[209.5, -94.9], [209.3, -108.5]], set: { look: 'white' } },
  { ends: [[211.5, -79.6], [218.3, -100.6]], w: 1.4, set: { look: 'stones' }, pts: [[211.5, -79.6], [207.5, -82.2], [207.5, -85.2], [207.4, -87.1], [209.0, -90.5], [209.5, -94.9], [214.1, -99.0], [220.4, -102.0]] },
  // 학생회관 서쪽 정원 둘레 보행로 (사용자 2026-12: 학생회관 앞 공터 근처 길이 삐죽빼죽). 항공사진의 길과 수치지형도 도로경계 블록 사이 틈:
  // 동서 길은 …7285 북쪽 선과 …7286 남쪽 선 사이 (z -67..-70, OSM 은 5m 남쪽 정원 안), 남북 길은 …7268 과 …7285 사이 (x -23.5..-25,
  // OSM 은 4m 서쪽 잔디 안에서 공터로 비스듬히 꺾였다). 세 길이 만나는 점을 두 틈이 만나는 곳으로
  { seg: [[11.1, -61.3], [-28.3, -63.5]], pts: [[11.1, -61.3], [10.2, -67.1], [-23.6, -68.2]] },
  { ends: [[-25.4, -101.0], [-28.3, -63.5]], pts: [[-25.4, -101.0], [-23.6, -68.2]] },
  { ends: [[-28.3, -63.5], [-30.1, -34.7]], pts: [[-23.6, -68.2], [-23.5, -65.5], [-25.0, -42.5], [-25.2, -34.2]] },
  // 학생회관 앞 공터(옛 농구장) 동쪽 벽돌길 (사용자 2026-12: "공터 오른쪽 인도가 꺾여있잖아"): 항공사진은 대로 계단 밑에서 학생회관 서쪽
  // 계단까지 곧은 폭 5~6m 띠 (서쪽 가 수치지형도 …7609, …7284, 화단 벽 …512, …7286 / 동쪽 가 화단 …7474, 나무 줄). OSM 은 두 번 꺾였다.
  // 가운데 선을 대로 쪽 (15.2, -113.3) 에서 계단 위 (13.6, -66.2, levels.js reroute) 까지 곧게, 만나는 두 길 끝도 그 선 위로
  // 대로 쪽 끝: 수치지형도에 계단이 없고 항공사진은 평평한 회색 콘크리트 (OSM 계단은 아래 두 계단 자리를 잘못 둔 것) → 걷는 길로.
  // 계단은 수치지형도 C039 …161 (폭 5.5m, z -103.7..-100.7) 과 …160 (폭 6.6m, z -99.3..-97.4), 사이 층계참. 대로 높이에서 벽돌 마당으로 내려간다
  // 배봉관 현관에서 분수대 광장 서쪽 계단까지 (사용자 2026-12-04: "배봉관 입구에서 나와서 오는 길이 반듯하지 않고 기울어져"):
  // OSM 선이 x 15.5 → 13.1 → 14.4 로 꺾여 잔디 위를 비스듬히 가로질렀다. 현관(x 15) 에서 서쪽 계단(…162, x 11.6..16.3) 까지 곧게
  { ends: [[14.96, -166.71], [17.19, -117.77]], pts: [[14.96, -166.71], [14.74, -157.65], [14.49, -147.6], [14.0, -127.44], [17.19, -117.77]] },
  { seg: [[-25.36, -146.41], [21.29, -148.59]], pts: [[-25.36, -146.41], [14.49, -147.6], [21.29, -148.59]] },
  { ends: [[13.8, -113.3], [13.8, -117.8]], pts: [[15.2, -113.3], [15.35, -117.8]], t: 'footway' },
  // 건설공학관 동쪽 주차장: OSM 보도 끝이 동쪽 세로 주차 줄(x -104..-99)을 가로질러 통로까지 갔다 → 항공사진엔 그 자리에 차 두 대. 줄 앞(동쪽)에서 멈춘다
  { ends: [[-91.7, -68.4], [-106.2, -69.4]], pts: [[-91.7, -68.4], [-97.0, -68.8]] },
  // 배봉관 동쪽 통로 동쪽 벽돌 보도: 항공사진 밝은 띠보다 1m 서쪽이라 북쪽 끝에서 주차 칸 하나를 막았다
  { seg: [[63.4, -154.8], [61.0, -180.1]], pts: [[63.4, -154.8], [62.1, -180.1]] },
  { seg: [[61.0, -180.1], [60.9, -183.1]], pts: [[62.1, -180.1], [60.9, -183.1]] },
  { ends: [[13.8, -113.3], [8.9, -32.4]], pts: [[15.15, -97.4], [14.63, -96.5], [14.11, -81.0], [11.1, -61.3], [9.3, -37.5], [8.9, -32.4]], w: 4.5 },
  // 법학관 구름다리 (roadcut.js 가 밑 길을 낮춘다): V-World 항공사진의 판 x -204 ~ -198.5 가운데 선으로 옮기고, 북쪽 잔디 비탈 위(z 44)에서 시작.
  // 판 폭 5m, 평평 (북쪽 땅 높이로 법학관 2층 높이에 닿는다), 흰 난간은 기둥 사이 가로대 (캠퍼스맵 20번 사진, 2011 위키미디어 사진)
  { ends: [[-200.7, 33.0], [-200.2, 48.8]], pts: [[-200.7, 33.0], [-201.25, 44.0]] },
  { ends: [[-200.2, 48.8], [-199.4, 69.3]], pts: [[-201.25, 44.0], [-201.1, 69.3]], set: { bw: 5.0, flat: true, rail: 'h' } },
  // 대학본부 남서쪽 갈림목 바로 남서쪽, 미래관 쪽 대각선 길을 건너는 횡단보도 (V-World 항공사진: 줄무늬 x -198.8 ~ -193, z -137 ~ -129.8,
  // 가운데 (-196.3, -133.0)). OSM 에 건너는 길이 없어 횡단보도가 13m 남서쪽 (-216, -120) 하나뿐이었다.
  // noMask: 차도와 양옆 인도 사이 몇 칸만 덮는 선이라 나무 심기 격자(landscape.js RoadMask)는 바꾸지 않는다 (캠퍼스 나무가 통째로 뒤섞이지 않게)
  { add: { t: 'footway', noMask: true, pts: [[-198.92, -137.27], [-194.41, -129.93]] } },
  // 정문 안 진입로 (정문 x -400 ~ 회전교차로 x -372): 수치지형도 인도(A003 …466 북쪽, …468 남쪽) 사이 차도는 x -389 동쪽에서 폭 12m
  // (북쪽 가 z -47.2, 남쪽 가 z -35.1), V-World 항공사진도 그 사이가 모두 아스팔트이고 노란 가운데선은 z -41.3.
  // 게임은 OSM 서울시립대로(6.5m)가 x -386.9 에서 두 한 방향 차로(4.6m)로 갈라져 6m 남짓만 아스팔트였고, 양옆 3m 띠는 잔디였다.
  // 갈림을 x -393.6 으로 당기고, 두 차로를 북쪽 가와 가운데선 사이, 가운데선과 남쪽 가 사이로
  { seg: [[-393.6, -41.1], [-386.9, -40.5]], pts: [[-393.6, -41.1]] },
  // cl: 안쪽(왼쪽) 가장자리 흰 선 대신 paths.js ROAD_MARKS 의 노란 가운데선 (항공사진: 두 차로 사이 노란 실선 z -41.3, x -398 ~ -378)
  { ends: [[-368.8, -47.3], [-386.9, -40.5]], w: 6.0, set: { cl: true }, pts: [[-368.8, -47.3], [-372.4, -45.4], [-376.0, -44.45], [-382.0, -44.3], [-388.0, -44.3], [-391.2, -43.2], [-393.6, -41.1]] },
  { ends: [[-386.9, -40.5], [-371.2, -36.1]], w: 6.4, set: { cl: true }, pts: [[-393.6, -41.1], [-390.6, -39.5], [-386.5, -38.5], [-380.0, -38.3], [-376.0, -38.3], [-373.3, -37.4], [-371.2, -36.1]] },
  // 그 진입로를 건너는 횡단보도: 항공사진 흰 줄 x -378 ~ -374.5 (길이 3.5m), 북쪽 차로(z -46.2 ~ -41.8)에만 있다 (남쪽 차로엔 줄이 없어 paths.js NO_ZEBRA).
  // 북쪽 인도 가운데 OSM 보도에서 남쪽 인도 OSM 보도 꼭짓점 (-376.1, -32.1)까지. OSM 에 건너는 길이 없어 게임엔 횡단보도가 없었다
  { add: { t: 'footway', noMask: true, xw: 1.75, pts: [[-376.3, -52.0], [-376.1, -32.1]] } },
  // 시대융합관 동쪽 벽을 따라 창의혁신관 서쪽 주차장에서 남쪽 마당(…1880)·남북 보도(OSM, x -60)로 가는 통로: V-World 항공사진은 벽과 나무 사이
  // x -61 ~ -57 이 주차장 남쪽 끝(z -201)부터 마당(z -186)까지 그늘 속 포장 띠 (게임은 잔디). 수치지형도 옹벽 …1785(1m)는 통로 서쪽을 남북으로 따라
  // z -186 에서 끝나 통로를 막지 않는다. OSM 에 이 토막이 없어 길찾기가 대학본부를 한 바퀴 돌았다 (과학기술관 → 창의혁신관 387m).
  // 주차장 안(통로)은 route.js LINKS 로 길찾기에만 잇는다 (길로 넣으면 주차 칸이 그 자리를 비켜 사라진다)
  { add: { t: 'footway', w: 3.0, look: 'white', pts: [[-59.5, -201.5], [-59.6, -191.0], [-60.1, -181.6]] } },
  // 대학본부 서쪽 길 북쪽 횡단보도: OSM 운동장 쪽 길이 차도 가운데 (-196.7, -210.3, garage.js MOVES 가 -194.6 으로 옮김) 까지 와서 횡단보도가 z -212 ~ -209 에 그어졌는데,
  // V-World 항공사진 줄무늬는 x -196.3 ~ -191.3, z -207.8 ~ -203.5 (4m 남쪽, 길이 4.3m). 동쪽 끝은 대학본부 서쪽 벽 계단
  // (hqplaza.js westStair, 수치지형도 계단 …000152) 발치 (-187.9, -203.2) 에 닿는다. 운동장 쪽 길은 서쪽 인도에서 끝낸다
  { ends: [[-211.8, -209.1], [-196.7, -210.3]], pts: [[-211.8, -209.1], [-205.5, -209.5], [-199.2, -209.8]] },
  { add: { t: 'footway', xw: 2.15, pts: [[-198.94, -205.5], [-190.4, -205.5], [-188.3, -204.6], [-187.9, -203.4]] } },
  // 대학본부 서쪽·북쪽을 도는 길 (미래관과 대학본부 사이 남북, 대학본부 북쪽 동서): 실제 폭이 7m 남짓인데 service 기본 폭(4.6m)으로 그려져
  // 동쪽 옹벽(수치지형도 F004 …810, 2m) 앞에 1.7 ~ 2.4m 잔디 띠가 남고 횡단보도가 길 반쪽만 덮었다.
  // 근거: 수치지형도 도로경계 N3L_A0010000 (남북 구간 z -165 에서 x -196.7 ~ -189.7, 동쪽 선 = 옹벽 810 선; 동서 구간 북쪽 선 z -221 ~ -222.6),
  // V-World 항공사진 (남북 구간 횡단보도 줄 x -195 ~ -188.5, 아스팔트가 옹벽 밑까지, 서쪽 경계석 x -195.5 (z -149 ~ -144);
  // 동서 구간 횡단보도 줄 z -220.8 ~ -213.8 (x -185 ~ -181), 가운데 흰 점선 z -218).
  // 남북 구간 가운데 선은 동쪽 가가 옹벽(x -189.2) 앞 0.2m 에 오게 동쪽으로 0.7 ~ 1.3m, 동서 구간은 북쪽으로 1m 옮기고 폭 6.6m
  { seg: [[-128.3, -218.7], [-151.1, -217.3]], pts: [[-128.3, -218.7], [-151.1, -218.3]] },
  // 법학관 앞 길 (구름다리 x -201 ~ 법학관 들머리 갈림목): 수치지형도 차도 면(북쪽 인도 …0024 남쪽 가 z 53.0 ~ 53.4, 남쪽 인도 …0471·도로경계 …6286 북쪽 가 z 58.8 ~ 59.3)
  //   가운데는 x -215 에서 z 56.3, x -195 에서 z 55.95 인데 OSM 갈림목 점 (-185, 57.6) 이 남쪽으로 처져 게임 길이 x -195 에서 1.4m 남쪽이었다
  //   (북쪽 인도와 길 사이 2m 잔디 띠, 항공사진 횡단보도 줄 z 53.6 ~ 57.5 가 길 북쪽 반을 벗어남). 갈림목 점을 북쪽으로, 법학관 들머리 길·법학관 앞 보도 끝도 같이
  { seg: [[-228.5, 56.6], [-185.0, 57.6]], pts: [[-228.5, 56.6], [-185.2, 56.1]] }, // 꼭짓점 수를 그대로 두어 이 길 다른 토막의 나무 자리가 안 바뀌게
  { ends: [[-186.2, 101.4], [-185.0, 57.6]], pts: [[-186.2, 101.4], [-185.2, 56.1]] },
  { seg: [[-195.0, -203.9], [-192.0, -150.9]], pts: [[-194.0, -203.9], [-193.1, -181.8], [-192.7, -165.0], [-192.3, -150.9]] },
  { ends: [[-126.1, -218.7], [-191.4, -135.4]], w: 6.6 },
  // 창의혁신관 동쪽 건물 사이 틈 북쪽 끝 계단 (수치지형도 계단 면 C039 …000223, 폭 4.3m, x -19.2 ~ -14.6, z -221 ~ -215.5):
  // 북쪽 차도 가 보도에서 남쪽 두 건물 사이로 내려간다. 게임 땅도 그 자리에서 0.7m 남짓 비탈이라 비탈 대신 계단 (항공사진은 건물 그늘이라 안 보임)
  { add: { t: 'steps', pts: [[-16.85, -221.0], [-16.95, -215.6]], w: 4.3, name: '창의혁신관 동쪽 계단' } },
  // 자작마루 동쪽 숲 계단 (OSM 에 없음): 수치지형도 계단 면 C039 …000154 (폭 2m, 30m)와 양쪽 가 도로경계 …7287 / …7537.
  // 서쪽 차도 가 (-117, 43) 에서 서남서로 숲 비탈을 올라 자작마루 북동 모서리 (-146.3, 36.7), 옹벽 …801 위 끝에 닿는다.
  // 게임 땅도 15.3 → 22.0 (6.7m). 항공사진은 나무 갓에 가려 계단이 안 보인다
  // 자작마루 동쪽 차도 (캠퍼스 둘레 길, 21세기관 남쪽 갈림 (-109.2, 31.2) → 남서쪽 (-128.1, 68.9)): OSM 선이 수치지형도 도로경계 …6261(북서 가)·…6286(남동 가)
  // 가운데(폭 5.4m)보다 1.7 ~ 2m 북서쪽, 북서 가 바로 옆을 지났다 (V-World 항공사진 아스팔트 띠도 두 경계 사이). 두 경계 가운데로
  { seg: [[-128.1, 68.9], [-109.2, 31.2]], pts: [[-128.1, 68.9], [-124.5, 63.4], [-115.2, 46.0], [-111.2, 38.4], [-109.2, 31.2]] },
  { add: { t: 'steps', pts: [[-116.25, 43.68], [-123.4, 41.0], [-132.1, 37.65], [-140.4, 37.1], [-146.3, 36.7]], w: 2.2, name: '자작마루 동쪽 숲 계단' } }, // 아래 끝은 옮긴 차도 북서 가 안 0.3m
  // 중앙도서관 서쪽 벽을 따라 북쪽 숲으로 오르는 곧은 계단: 수치지형도 계단 면 …0489 (폭 1.7, (191.3 ~ 193.0, -225) → (194.1 ~ 195.9, -242)), 서쪽 가 옹벽 1m 선.
  // 항공사진도 벽 옆 밝은 띠. 게임 땅은 그 17m 에 27.8 → 31.8 (오르막 24%) 인데 잔디 비탈이었다. 아래 끝은 서쪽 출입구 앞 길 끝 (193.5, -222.6)
  { add: { t: 'footway', w: 1.7, pts: [[193.5, -222.6], [192.15, -225.1]] } },
  { add: { t: 'steps', pts: [[192.15, -225.1], [195.0, -242.05]], w: 1.7, name: '중앙도서관 서쪽 계단' } },
  // 미래관 서쪽 마당 계단: 수치지형도 계단 면 …143 ~ 146 (폭 3.7 ~ 4m, 길이 3.4 ~ 3.9m, 사이 1.8 ~ 2.2m 층계참)과 광장 쪽 …142 (폭 1.5). 마당은 rest.js MIRAE_YARD
  { add: { t: 'steps', pts: [[-231.75, -139.45], [-231.95, -141.7]], w: 1.5, name: '미래관 서쪽 계단' } },
  { add: { t: 'steps', pts: [[-234.7, -141.65], [-235.0, -145.5]], w: 3.8, name: '미래관 서쪽 계단' } },
  { add: { t: 'footway', w: 3.6, pts: [[-235.0, -145.5], [-235.25, -147.45]] } },
  { add: { t: 'steps', pts: [[-235.25, -147.45], [-235.55, -150.85]], w: 3.7, name: '미래관 서쪽 계단' } },
  { add: { t: 'footway', w: 3.6, pts: [[-235.55, -150.85], [-235.7, -153.05]] } },
  { add: { t: 'steps', pts: [[-235.7, -153.05], [-235.95, -156.3]], w: 3.8, name: '미래관 서쪽 계단' } },
  { add: { t: 'footway', w: 3.6, pts: [[-235.95, -156.3], [-236.1, -158.45]] } },
  { add: { t: 'steps', pts: [[-236.1, -158.45], [-236.35, -161.85]], w: 3.7, name: '미래관 서쪽 계단' } },
  // 조형관 동쪽 끝 계단: 수치지형도 계단 면 C039 …000151 (폭 2.0m) x -235.3 ~ -232.8, z -127 ~ -118.2. 남쪽 끝은 큰길 북쪽 인도(도로경계 …6378), 북쪽 끝은
  // 조형관 본동 남동 모서리 앞 앞마당. 동쪽 가는 도로경계 …7541 (광장 가), 항공사진도 그 선을 따라 짙은 줄. 게임 땅이 이 9m 에 23.6 → 21.7 로 내려가는데 잔디 띠였다
  { add: { t: 'steps', pts: [[-233.8, -118.25], [-234.3, -126.9]], w: 2.0, name: '조형관 동쪽 계단' } },
  // 100주년기념관 서쪽 캠퍼스 가 계단: 수치지형도 계단 면 C039 …000147 (폭 1.7m) x -383.6 ~ -371.0, z -148 ~ -145.5. 동쪽 끝은 캠퍼스 서쪽 가 옹벽
  // (…0795 1m, …0763 3m) 사이 남북 보도, 서쪽은 숲 비탈 위 주택가. 항공사진: 숲 사이로 동서로 곧은 밝은 띠 (x -387 ~ -372, z -147). 게임 땅이 그 12m 에 23.0 → 27.9
  { add: { t: 'steps', pts: [[-371.05, -147.15], [-383.55, -146.3]], w: 1.7, name: '100주년기념관 서쪽 계단' } },
  // 창의혁신관 남쪽 면 앞 동서 보도와 그 서쪽 끝 계단: 수치지형도 도로경계 …7275 (북쪽 가 z -154.8 ~ -153.0)와 …7608 (남쪽 가 z -152.6 ~ -150.5) 사이
  // 폭 2.2 ~ 2.5m 띠가 x -53.4 에서 -28 까지, 서쪽 끝 x -53.4 ~ -48.6 은 계단 면 C039 …000179 (폭 2m, 게임 땅 0.7m 오름). 서쪽은 남북 벽돌 보도, 동쪽 끝은
  // 남쪽 숲 동쪽 가 벽돌 띠(항공사진 밝은 갈색). 항공사진에서는 나무 갓에 가린다
  { add: { t: 'footway', w: 2.0, pts: [[-56.2, -153.45], [-53.3, -153.5]] } },
  { add: { t: 'steps', pts: [[-53.3, -153.5], [-48.7, -153.7]], w: 2.0, name: '창의혁신관 남쪽 계단' } },
  { add: { t: 'footway', w: 2.3, pts: [[-48.7, -153.7], [-42.4, -152.9], [-34.35, -152.25], [-27.5, -150.6]] } },
  // 음악관 서쪽 숲 비탈 계단길 (OSM 에 없음): 수치지형도 계단 면 C039 …000438 (폭 1.7m, (183.4,-50.4) → (186.2,-33) → (188.5,-23.7), 27m)과
  // …000433 (폭 1.4m, z -12 ~ -4.5), 그 서쪽 가를 따라가는 도로경계 …8674 (남쪽 끝 z 3 에서 서쪽으로 꺾임). 항공사진: 북쪽 보행로에서 남쪽으로
  // 내려가는 밝은 계단 줄 (x 183 ~ 185, z -52 ~ -40), 그 남쪽은 벚나무 갓에 가림. 게임 땅도 북쪽 끝 19.9 → 남쪽 23.1 로 오른다.
  // 북쪽 보행로(z -52)와 남쪽 두 길 만나는 점 (185.8, 9.3) 을 잇는다
  { add: { t: 'steps', pts: [[183.35, -51.4], [186.15, -33.05], [188.5, -23.7]], w: 1.7, name: '음악관 서쪽 숲 계단' } },
  { add: { t: 'footway', w: 1.6, pts: [[188.5, -23.7], [188.0, -18.5], [187.6, -12.1]] } },
  { add: { t: 'steps', pts: [[187.6, -12.1], [187.15, -4.5]], w: 1.4, name: '음악관 서쪽 숲 계단' } },
  { add: { t: 'footway', w: 1.6, pts: [[187.15, -4.5], [187.0, 1.0], [185.8, 9.3]] } },
  // 음악관 남쪽 비닐온실 앞 동서 길: OSM 선 (141.6, 45.7) → (179.4, 48.3) 은 실제 길보다 4 ~ 5m 북쪽, 차도 옆 나무 띠 위에 있었다.
  // 수치지형도 도로경계 …6925 (북쪽 가 z 50.5) 와 …9267 (남쪽 가 z 54) 사이 3.4m 길이 x 127 ~ 158 을 지나고, 서쪽 끝 x 127 ~ 135 에서
  // 북쪽 차도로 열린다. x 161 동쪽은 …6872 / …9267 사이 좁은 띠 (z 49 ~ 50.6). 항공사진의 밝은 띠도 같은 자리
  { ends: [[141.6, 45.7], [185.8, 9.3]], pts: [[179.4, 50.4], [185.8, 9.3]] },
  { add: { t: 'footway', w: 3.4, pts: [[131.0, 46.9], [131.2, 52.2], [155.0, 52.3], [158.3, 51.0], [161.2, 49.8]] } },
  { add: { t: 'footway', w: 1.6, pts: [[161.2, 49.8], [165.6, 49.6], [171.0, 50.1], [179.4, 50.4]] } },
  // 그 길에서 북쪽 차도 동쪽 가로 올라가는 굽은 길 (OSM 에 없음): 도로경계 …6925 / …6872 사이 (z 18 북쪽 1.2m, 남쪽 2.4 ~ 3.4m),
  // 북쪽 끝은 계단 면 C039 …000125 (폭 1.5m). 항공사진에 z 25 ~ 48 굽은 밝은 길이 또렷하다
  { add: { t: 'steps', pts: [[157.3, 6.5], [160.5, 8.9]], w: 1.5, name: '음악관 남쪽 굽은 길 계단' } },
  { add: { t: 'footway', w: 1.3, pts: [[160.5, 8.9], [161.3, 14.0], [161.6, 18.4]] } },
  { add: { t: 'footway', w: 2.6, pts: [[161.6, 18.4], [161.8, 20.0], [161.6, 27.8], [161.9, 30.5], [162.3, 32.3], [162.9, 35.6], [163.4, 37.5], [163.8, 39.2], [163.9, 40.6], [163.4, 43.1], [162.4, 45.4], [161.2, 47.4], [160.6, 49.4], [161.2, 49.8]] } },
  { add: { t: 'footway', pts: [[15.2, -113.3], [14.75, -103.7]], w: 4.5 } },
  // 그 남쪽 두 계단과 층계참은 levels.js '학생회관 북서 계단 층계참' (진짜 단, 2026-12-10)
  // 공터 북쪽 동서 길: 수치지형도 …7609 남쪽 선과 …7284 북쪽 선 사이 (OSM 은 2.5m 북쪽 정원 가)
  { ends: [[14.9, -98.3], [-89.5, -103.4]], pts: [[14.63, -96.5], [9.0, -96.0], [-19.4, -97.7], [-25.4, -101.0], [-89.5, -103.4]] },
  { ends: [[12.2, -80.9], [26.4, -80.3]], pts: [[14.11, -81.0], [26.4, -80.3]] },
  // 음악관 둘레 차도: OSM 은 건물(OSM 윤곽)과 함께 14m 동쪽에 있어 수치지형도 건물(음악관 split) 안을 지났다.
  // 수치지형도 차도 경계: 남북 큰 차도 서쪽 가 x 246.2~246.9 (z -60..-67), 동쪽 가 x 251~253 (z -75..-81) → 갈림목 (249.2, -63).
  // 건물 서쪽 면을 따라 내려가는 주차 길(항공사진 차 줄, 잔디 계단 동쪽 가 x 236~244)은 면에서 3.5m, 북쪽 면 앞 길은
  // 차도 경계 …7799 와 건물 북쪽 면(…7828 의 들어간 마당) 사이 가운데로 x 283 까지
  { seg: [[266.5, -54.5], [250.1, -70.8]], pts: [[249.2, -63.0], [250.1, -70.8]] },
  { ends: [[266.5, -54.5], [255.45, -23.3]], pts: [[249.2, -63.0], [245.6, -52.0], [241.9, -41.0], [238.6, -30.5], [238.0, -26.5]] },
  { ends: [[266.5, -54.5], [283.16, -45.69]], pts: [[249.2, -63.0], [262.0, -62.7], [275.0, -60.5], [283.0, -58.5]] },
  // 하늘못 북쪽 노천극장 둘레 차도는 OSM 그대로 둔다: 수치지형도 차도 경계(남쪽 가, 북쪽 인도 면)의 가운데와 1m 안이다
  // (예전에 반지름 36m 원으로 옮겼으나 그 원은 북쪽 인도 바깥 가였다. 항공사진의 횡단보도도 OSM 선 위)
  // 국제학사 (사용자 2026-12: "국제학사 건물 사이로 차가 들어가는 것처럼 되어 있고 그쪽 도로 모양이 왜곡").
  // OSM 단지 안 차도 넷이 건물을 뚫는다 (신관 연결동, 신관 남서동, 본관 정원 지붕동). V-World 위성사진의 아스팔트는
  // 북쪽 주차장에서 정원동 서쪽(x 297~303)으로 무벽 통로 앞까지 내려오는 길과 생활관 둥근 로비 남쪽 앞마당뿐이다.
  // 정원동 서쪽 길: 건물(신관 좁은 동 x 297, 정원동 x 303) 사이 가운데로, 앞마당 동쪽 끝까지만 (정원동과 본관 동 사이 2m 틈으로 도는 고리는 뺀다)
  { ends: [[302, -155], [313, -163]], pts: [[300, -151], [300, -162], [300.5, -172], [302.5, -180], [307, -187], [310, -190], [324, -182]] },
  { drop: [[313, -163], [304, -159]] }, // 정원 지붕동을 가로지르던 토막
  // 무벽 통로 밑으로 남쪽 안뜰을 지나 신관 남서동 남쪽 끝 1층 통로(building_overrides 국제학사(신관) lift 조각)로 서쪽 길에 나가는 차도
  // (사용자 2026-12-06: "아마 아래쪽으로 차량이 나가는 통로가 있는거 같은데"). 수치지형도 도로경계: 무벽 통로 밑 두 가(x 294~301),
  // 안뜰 U자 화단 남쪽을 도는 가(…8333, 본관 쪽 보도 …7831), 남서동 동쪽 벽과 서쪽 벽에서 끊기는 가(…8335, …8337, …8332)
  { ends: [[304, -159], [269, -139]], w: 5.6, pts: [[300, -151], [297.6, -146.2], [294.6, -140.6], [291, -136.6], [285.5, -135.3], [279, -135.8], [273.5, -137.6]] },
  // 통로 안에서는 북쪽 조각 벽(동쪽 벽 z -140.1 북쪽, 잘린 남쪽 벽)에서 떨어져 남쪽으로
  { ends: [[269, -139], [244, -129]], w: 5.0, pts: [[273.5, -137.6], [269.4, -137.0], [264, -134.6], [256, -131.4], [249.5, -129.6], [244.5, -129.0]] },
  // 중앙도서관과 신관 좁은 동 사이 뒷길 (위성사진: 흰 차 두 대가 선 4m 틈): 신관 연결동 앞에서 끝 (그 남쪽은 건물을 뚫는다)
  // 남쪽 토막은 항공사진의 아스팔트 틈(도서관 동쪽 벽 x 279.6 ~ 신관 서쪽 벽 x 285.2) 가운데로 (예전 선은 신관 서쪽 벽 밑으로 1.6m 들어갔다)
  { ends: [[249, -209], [274, -137]], sv: 'parking_aisle', pts: [[249, -209], [260, -210], [272, -206], [284, -201], [286.5, -198], [285.5, -194], [282.6, -188], [282.4, -180], [282.3, -174.5]] },
  // 중앙도서관 서쪽 (사용자 2026-12: "중앙도서관 왼쪽에는 도로가 없었던 것 같은데, 차량이 지나가는 통로가 있는지"):
  // OSM 은 폭 5.3m 차도로 그렸으나 위성사진은 건물 벽과 나무 사이 4~5m 포장 띠이고, 남쪽 끝은 보행 벽돌 광장으로만 이어진다
  // (차가 들어올 길이 없다). 걷는 통로로 (북쪽 끝은 도서관 밑 OSM 지하 통로, 그 동쪽 뒷길은 주차 골목)
  // 항공사진의 포장 띠는 서쪽 도로경계(x 184.7~185)와 건물 앞 화단 턱(x 188.5) 사이 폭 3.5m. 북쪽 끝은 건물 모서리 위였다 → 모서리 서쪽으로 돌아
  { ends: [[188, -188], [194, -223]], t: 'footway', w: 3.4, pts: [[186.3, -187.6], [186.6, -195], [187.1, -200.3], [187.8, -204.1], [188.8, -209], [191, -218.1], [191.7, -218.6], [193.5, -222.6]] },
  { seg: [[186.88, -182.52], [187.7, -188.2]], pts: [[186.88, -182.52], [186.3, -187.6]] },
  // 시대인재관과 테니스장 사이 오르막길 (levels.js): 길 가운데로, 시대인재관 북쪽으로 비스듬히 내려가던 끝 토막(경사로 난간 너머 비탈)은 빼고
  // 테니스장 북쪽 보행로와 만나는 점까지
  { ends: [[130.4, -187.7], [116.7, -229.7]], pts: [[130.4, -187.7], [131.75, -191.3], [129.73, -222.9], [130.1, -228.2]], w: 2.6 },
  // 자주터 동쪽 벽돌길: 위성사진에서 퍼걸러(rest.js)를 품은 폭 10~14m 붉은 벽돌 띠 (x -35..-21, 북쪽 끝은 좁아진다)
  { ends: [[-25.4, -101], [-28.3, -63.5]], w: 9 },
  { ends: [[122.2, -232.4], [130.1, -228.2]], pts: [[122.2, -232.4], [129.3, -229.6]] }, // 시대인재관 뒤 마당에서 오르는 길: 내리막 북쪽 끝으로 (서쪽 난간을 넘지 않게)
  // 인문학관 안뜰 길: 건물(수치지형도 윤곽, building_overrides)과 함께 OSM 이 남쪽으로 5m 밀리고 5° 기울었다.
  // 항공사진: 서쪽 큰 보도에서 곧게 동쪽으로 z -88.5 의 밝은 띠, 주출입구 앞 붉은 벽돌 마당까지.
  // 폭: 수치지형도 도로경계 …7713(북쪽 가 z -89 ~ -90.8)과 …7699(남쪽 가 z -85.1 ~ -86) 사이 4m 남짓, 항공사진 밝은 띠 z -91 ~ -86 (예전 2.6m)
  { ends: [[89.71, -82.4], [124.63, -80.21]], pts: [[92.3, -87.75], [129.4, -87.75]], w: 4.0 }, // 계단 …133/…138 가운데 줄 (levels.js 인문학관 서쪽 정문 길)
  // 학생회관과 인문학관 사이 남북 벽돌길: OSM 선이 수치지형도 도로경계(폭 6m, 서쪽 가 x 87.3→90.6, 동쪽 가 x 93→96.8) 서쪽 가를 따라
  // 2m 서쪽으로 치우쳤다. 띠 가운데로. 인문학관 안뜰 길과 학생회관 동쪽 출입구 길은 마주 보는 z -88.5 에서 만난다
  // (항공사진: 출입구 앞 밝은 판석 마당이 안뜰 길 맞은편)
  { ends: [[87.41, -30.72], [93.22, -118.96]], pts: [[87.41, -30.72], [90.15, -40], [91.95, -82.4], [92.3, -88.5], [93.1, -100], [93.22, -118.96]], w: 6 },
  { ends: [[89.71, -82.4], [77.76, -86.34]], pts: [[92.3, -88.5], [77.76, -88.5]] },
  // 건설공학관 앞 주차장 동쪽 통로 (사용자 2026-12: "주차장에서 도로가 그 앞 인도까지 삐져나와 있는데 인도를 침범하지 않게"):
  // OSM 은 북쪽 큰 보행로 가운데(z -120)까지 그어 아스팔트가 보행로를 가로질렀다. 항공사진의 아스팔트는 보행로 남쪽 가(z -117.6)에서
  // 끝난다. 차도 끝은 둥글게(반지름 2.3m) 그려지니 끝점을 그만큼 남쪽에 둔다 (보행로와 4.5m 라 걷는 길은 이어진다)
  { ends: [[-124.35, -51.38], [-103.93, -120.06]], pts: [[-124.35, -51.38], [-107.62, -50.62], [-106.15, -69.37], [-103.9, -96], [-104.2, -115.3]] },
  // 21세기관 북쪽 보행로: 건물(수치지형도 윤곽)과 함께 OSM 이 4~5m 남쪽이라 북쪽 계단탑들을 뚫었다. 수치지형도 도로경계의 잔디 남쪽 선
  // (-88.1,-45.9)→(-26.7,-42.1) 과 계단탑 북쪽 벽 사이 5m 띠 가운데로. 서쪽 끝은 북쪽에서 내려오는 길(수치지형도 x -99.4..-91.6)과 만나는 점,
  // 동쪽은 대강당 사이 광장으로
  { ends: [[-22.08, -33.94], [-93.5, -38.24]], pts: [[-22.08, -33.94], [-30.1, -39.8], [-94.6, -43.77]] },
  { ends: [[-91.71, -68.37], [-93.5, -38.24]], pts: [[-91.71, -68.37], [-94.6, -43.77]] },
  { ends: [[-28.27, -63.55], [-30.12, -34.68]], pts: [[-28.27, -63.55], [-30.0, -39.8]] },
  // 그 서쪽으로 서쪽 광장 북쪽 계단까지: OSM 계단(z -37)은 북서쪽 3층 덩어리 안. 수치지형도 포장 띠(z -42.2..-46.4) 가운데, 0.7m 오르막이라 걷는 길로
  { ends: [[-93.5, -38.24], [-104.73, -37.04]], t: 'footway', pts: [[-94.6, -43.77], [-106, -44.5], [-117.3, -44.9]] },
  // 서쪽 광장을 남북으로 지나는 길: 옛 계단 끝(북서 덩어리 안)에서 옹벽을 넘어 들어오던 첫 토막 대신 광장 북쪽 계단 위에서 시작
  { ends: [[-104.73, -37.04], [-133.1, -5.3]], pts: [[-117.7, -43.4], [-120.06, -36.53], [-122.81, -8.6], [-133.1, -5.3]] },
  // 박물관 북쪽 보행로: 박물관(수치지형도 윤곽, 4m 북쪽으로 옮김)과 함께 OSM 이 4m 남쪽이라 박물관 북쪽 벽 안을 지났다.
  // 수치지형도 도로경계: 박물관 북쪽 벽 선 z -13.2 와 북쪽 나무 화단 띠(z -19.3..-21.7) 사이 6m 포장 띠 (항공사진 밝은 판석) 가운데로
  { ends: [[-133.1, -5.3], [-345.96, -31.67]], pts: [[-133.1, -5.3], [-177.55, -9.72], [-193.8, -16.0], [-201.55, -16.2], [-258.0, -16.3], [-303.0, -16.4], [-332.06, -18.38], [-345.96, -31.67]] },
  // 박물관 남쪽 벽돌길: OSM 선(z 6.3..7.7)은 박물관과 경농관 사이 정원 한가운데. 수치지형도 도로경계와 항공사진의 붉은 벽돌 띠는
  // 박물관 남쪽 벽에 붙은 폭 2m 띠(z -0.5..1.7)로 서쪽 판석 광장(x -308)에서 동쪽 남북 벽돌길(x -195)까지 곧다
  { ends: [[-343.15, -3.22], [-193.79, -11.28]], pts: [[-343.15, -3.22], [-322, 0.6], [-308, 0.7], [-258.0, 0.75], [-195.2, 0.9], [-193.8, -16.0]] },
  { ends: [[-194.38, 27.77], [-195.46, 7.66]], pts: [[-194.38, 27.77], [-195.2, 0.9]] }, // 그 남북 벽돌길 남쪽 토막을 새 만나는 점까지
  { ends: [[-201.55, -11.4], [-228.65, -29.95]], pts: [[-201.55, -16.2], [-228.65, -29.95]] },
  { ends: [[-262.95, -12.34], [-263.16, 6.9]], pts: [[-258.0, -16.3], [-258.0, 0.75]] }, // 박물관 서쪽 벽돌 마당 (수치지형도: 서쪽 L자 계단 x -260.5 와 박물관 부속동 x -255 사이)
  { ends: [[69.8, -18.6], [68.43, -32.4]], pts: [[69.8, -18.6], [68.91, -27.6]] }, // 학생회관 남쪽 주차장 북쪽 통로: 같은 까닭으로 큰 보행로(z -32.4) 남쪽 가에서
  // 자연과학관 동쪽 콘크리트 통로: OSM 보도는 서쪽 창고 줄(x 21..25) 위. 항공사진의 밝은 통로(x 25.5..31, 동쪽은 주차 칸)와
  // 큰길 횡단보도(x 26.5..32) 가운데로, 큰길과는 횡단보도 자리에서 만난다
  // 자연과학관 남서 모서리: OSM 보도가 (-67.3, 69.1) → (-54.6, 80.2) 로 비스듬히 질러 수치지형도 남서 날개 모서리(-59.3, 76.0) 위를 지났다.
  // 모서리와 남쪽 경계 옹벽(…822, 3m) 사이 가운데로 돌린다 (모서리에서 2.3m, 옹벽에서 2.8m)
  { seg: [[-67.27, 69.06], [-54.62, 80.23]], pts: [[-67.27, 69.06], [-61.3, 77.4], [-57.2, 80.2], [-54.62, 80.23]] },
  { seg: [[21.25, 69.37], [24.2, 43.5]], pts: [[21.25, 69.37], [26.5, 66.5], [28.2, 62], [28.4, 50], [28.5, 43.5]] },
  { seg: [[24.2, 43.5], [47.2, 43.4]], pts: [[24.2, 43.5], [28.5, 43.5], [47.2, 43.4]] },
  // 정보기술관 남쪽 차도: OSM 선이 곧게 그어져 수치지형도 차도 경계(북쪽 인도 면 남쪽 가 z 40.6~42.8, 남쪽 가 z 46.5~48.4) 가운데보다
  // 1.2~2m 남쪽이었다 (항공사진 아스팔트 띠도 같음). 두 경계 가운데로
  { seg: [[60.5, 44.7], [138.3, 47.0]], pts: [[60.5, 44.7], [76, 44.0], [98, 43.8], [121.7, 44.8], [128, 45.15], [138.3, 45.55]] },
  // 창의혁신관 북쪽 차도: OSM 선이 굽은 길을 곧게 질러 x 30 서쪽에서 수치지형도 도로경계(남쪽 가 인도, 북쪽 가 옹벽 밑) 가운데보다
  // 3~7m 남쪽이었다 (x 1.5 에서 7.6m, x -76 에서 7m). 두 경계 가운데로 (항공사진의 아스팔트 띠)
  { ends: [[79.6, -204.7], [-126.1, -218.7]], pts: [[79.6, -204.7], [65, -211.8], [38.9, -213.8], [28.7, -215.6], [20, -217.9], [10, -220.7], [1.5, -223.1], [-6, -225.0], [-12.7, -226.6], [-25, -226.2], [-42, -224.9], [-63, -223.7], [-78, -222.6], [-100, -221.0], [-109, -220.4], [-126.1, -218.7]] },
  // 족구장(stadium.js) 둘레와 서쪽 스탠드 뒤 벽돌길: OSM 보도는 족구장 서쪽 화단을 가로지르고, 북쪽은 스탠드 뒤 벽돌길(수치지형도 도로경계,
  // 폭 2.5~4m, 서쪽 가 x -297.8 → -303.6)보다 4~6m 서쪽 나무 비탈로 났다. 서쪽 차도 옆 → 화단 북쪽 벽돌 갈래 → 코트 북쪽 벽돌 띠 → 벽돌길 가운데로
  { ends: [[-322.18, -219.32], [-280.61, -329.55]], pts: [[-322.18, -219.32], [-323.3, -222], [-323.4, -226.4], [-317.4, -227.6], [-316.3, -229.5], [-316.2, -234.0], [-315.0, -235.5], [-299.0, -236.55], [-297.1, -238.8], [-297.1, -244.0], [-298.6, -266.0], [-300.25, -289.95], [-300.55, -306.0], [-301.6, -322.0], [-301.33, -328.36], [-280.61, -329.55]] },
  { ends: [[-287.25, -291.24], [-305.52, -289.43]], pts: [[-287.25, -291.24], [-300.25, -289.95]] }, // 서쪽 스탠드 들머리로 가는 갈래도 새 길에서
  // 100주년 기념관 동쪽: OSM 보도가 건물 동쪽 벽 안(x -316~-314)으로 42m 지났다. 수치지형도 서쪽 인도 면은 z -146.5 에서 끝나고,
  // 항공사진에서 사람은 남북 횡단보도로 동서 차도를 건너 지하주차장 경사로 동쪽 벽돌 띠를 따라 코트 남쪽 길로 간다.
  // 옛 보도는 건물 북쪽 벽 밖(z -192)부터만 남기고, 경사로 옆 길을 새로 낸다. 서쪽 인도 위 보도는 벽 밑에서 인도 면 가운데로
  { ends: [[-315.12, -141.07], [-323.5, -220.7]], pts: [[-319.2, -192.0], [-320, -204.71], [-322.18, -219.32], [-325.1, -221.5]] }, // 끝은 서울시립대로29나길 남쪽 토막의 옮긴 꼭짓점
  { ends: [[-280.13, -198.45], [-319.04, -188.01]], pts: [[-280.13, -198.45], [-288.84, -190.85], [-305.79, -189.18], [-319.2, -192.0]] },
  { add: { t: 'footway', pts: [[-305.0, -138.2], [-304.6, -142], [-305.0, -147.6], [-305.4, -155], [-306.2, -161], [-306.4, -172], [-306.4, -184], [-305.79, -189.18]] } },
  { seg: [[-312.34, -95.47], [-315.12, -141.07]], pts: [[-312.34, -95.47], [-313.3, -121.9], [-314.4, -137.9], [-314.9, -143.5]] },
  { ends: [[-305.0, -138.2], [-314.94, -137.89]], pts: [[-305.0, -138.2], [-308.8, -138.1], [-314.4, -137.9]] },
  // 동쪽 테니스장(x 161~181) 남서 모서리에서 남쪽으로 내려오던 OSM 계단: 단 위에서 시작해 3D 계단이 아래 벽돌 보도를 가로질렀다.
  // 수치지형도 계단 면, 항공사진에 계단이 없다 (사용자 2026-12: "거기에 계단이 없고 계단이 인도를 막을리도 없다")
  { drop: [[164.38, -158.46], [164.45, -154.67]] },
  // 미래관 동쪽 보도: 건물 동쪽 벽(x -198.1 ~ -197.3)에 0.6m 붙어 27m 벽 밑으로 들어갔다. 항공사진은 벽과 차도(아스팔트) 사이 좁은 띠뿐 → 벽에서 1.3m 떨어진 띠로
  { seg: [[-199.17, -209.85], [-195.75, -151.25]], pts: [[-199.17, -209.85], [-198.4, -196.5], [-197.0, -195.3], [-196.0, -169.5], [-195.9, -160], [-195.75, -151.25]] },
  // 전농관 북쪽·동쪽 골목 (OSM 에 없음, 숲이 벽까지 붙어 있었다). 수치지형도 도로경계: 북쪽 골목은 남쪽 가 …7203 과 북쪽 가 …7553 사이
  // 폭 4.4m, 서쪽 끝은 큰길 보도로 열린다. 동쪽 골목은 건물 동쪽 벽과 …7568/…7567 (x -221.8) 사이. 캠퍼스맵 사진(북쪽 면, 서쪽 끝에서 봄):
  // 숲과 건물 사이 좁은 아스팔트 길. 항공사진: 북쪽은 그늘진 회색 띠, 동쪽 골목에 세운 차 (STREET_PARK). 큰 차도와 이어지지 않아 달리는 차는 없다
  { add: { t: 'service', w: 4.4, noCars: true, lines: 'alley', pts: [[-272.5, -74.6], [-267.5, -71.0], [-256.6, -71.25], [-250.0, -71.55], [-239.3, -71.9], [-229.0, -72.15], [-225.1, -72.15]] } },
  { add: { t: 'service', w: 6.4, noCars: true, pts: [[-225.1, -72.15], [-225.1, -60.0], [-225.0, -45.0], [-225.0, -31.0]] } },
  // 북동 모서리에서 북쪽 숲으로 폭 2m 오솔길 (…7553 과 …7568 사이): 계단 …156 (폭 2m) 을 올라 둥근 빈터를 지나 큰길 보도로
  { add: { t: 'path', w: 2, pts: [[-225.1, -72.15], [-221.2, -74.2], [-219.9, -76.85]] } },
  { add: { t: 'steps', w: 2, pts: [[-219.9, -76.85], [-218.6, -81.75]] } },
  { add: { t: 'path', w: 2, pts: [[-218.6, -81.75], [-217.6, -85.9], [-217.3, -91.5], [-221.2, -97.3], [-224.6, -102.6]] } },
  { drop: [[-131.4, -19.0], [-159.4, -24.6]] }, // 건설공학관 남쪽 주차장 통로: 별관(2020)이 그 자리에 섰다 (lots.js)
  // 캠퍼스 밖 동쪽 마당 주차장 동쪽 둑 위 골목 (OSM '망우로' 토막, 차선 표시 없음): 항공사진은 벚나무 둑과 건물 사이 폭 3.5m 남짓 띠.
  // 기본 폭 6.5m 로 그려 둑 비탈과 주차장 칸 뒤까지 아스팔트가 덮였다
  { ends: [[380.41, -448.01], [398.97, -391.66]], w: 3.5 },
  // 수치지형도 건물 채우기(build_campus ngii_buildings)가 벽을 스치는 골목 선을 봐주게 되어 새로 선 집 옆 골목 (둘 다 폭 3m 아래라 달리는 차는 없음):
  // 서울시립대로29나길 북쪽 토막 (z -312 ~ -256): OSM 선은 집(수치지형도 …13469) 북동 모서리를 1.5m 깎아 지났다. 한때 항공사진으로 그 집 북쪽 틈으로 돌렸는데
  // 그 '틈'은 빠져 있던 2층집(…14018) 지붕이었다. 수치지형도 도로중심선(…4893 · 4894 · 4994 · 4904, 폭 3m)은 그 2층집 북동쪽 벽을 따라 비스듬히 내려와
  // …13469 동쪽 틈으로 남쪽으로 간다. 그 선을 따르되 꼭짓점을 양쪽 벽 틈 가운데로 (가장 좁은 데 2.8m 라 폭 2.7m)
  { ends: [[-325.9, -312.1], [-316.65, -256.26]], w: 2.7, pts: [[-325.9, -312.1], [-325.44, -307.39], [-321.4, -304.6], [-317.3, -301.1], [-316.7, -300.3], [-316.4, -299.3], [-314.5, -286.27], [-313.1, -279.06], [-310.9, -268.6], [-310.8, -267.0], [-310.9, -265.9], [-311.13, -264.28], [-313.83, -258.27], [-314.84, -256.62], [-316.65, -256.26]] },
  // 필모텔(…13639) 동쪽 모서리: 이문로 골목 갈림점과 골목 꺾인 점이 벽 안 0.4 ~ 0.9m. 갈림점을 북동쪽 틈 가운데로 (둘레 건물과 틈이 거의 없는 곳)
  { seg: [[-375.2, -677.0], [-355.3, -670.9]], pts: [[-375.2, -677.0], [-362.0, -667.5], [-355.3, -670.9]] },
  { seg: [[-362.7, -667.1], [-344.9, -661.6]], pts: [[-362.0, -667.5], [-357.4, -663.2], [-344.9, -661.6]] },
  // 청량리신현대아파트: 동 윤곽을 수치지형도 바닥으로 옮기니 (building_overrides 'id:478449400' 등) 단지 안 길 둘이 벽을 지났다.
  // 9동 동쪽 날개 (x -765 ~ -753) 를 2m 깎던 길은 날개 동쪽 아스팔트로 (항공사진: 날개 동쪽 가와 7동 서쪽 모서리 사이 11m 틈),
  // 7동 동쪽 끝을 1m 깎으며 돌던 고리는 4m 동쪽으로 (항공사진: 7동 동쪽 끝과 8동 사이 아스팔트 띠 가운데가 x -710)
  { seg: [[-762.6, -729.3], [-754.3, -695.9]], pts: [[-762.6, -729.3], [-754.0, -724.0], [-749.5, -716.0], [-750.5, -706.0], [-754.3, -695.9]] },
  { seg: [[-721.2, -737.8], [-731.6, -768.8]], pts: [[-721.2, -737.8], [-709.9, -750.1], [-709.4, -753.0], [-709.9, -755.8], [-712.0, -758.4], [-731.6, -768.8]] },
  // 망우로10가길 남북 골목 (다복주택 동쪽): OSM 선이 벽 사이 틈의 서쪽 가를 지나 폭 6.5m 길이 서쪽 집 벽을 1m 깎았다 (다복주택은 그래서 빠졌었다).
  // V-World 항공사진 아스팔트 띠와 수치지형도 벽: 다복주택 – 동쪽 집 틈 5.7m, 그 남쪽 7.6m, 남쪽 끝은 차고 지붕(무벽 …18761)과 4층 집(…2936) 사이 4.8m.
  // 선을 틈 가운데로 옮기고 폭 5m (동쪽으로 갈리는 3.5m 골목 첫 점도 함께)
  { ends: [[-186.1, -376.3], [-166.9, -428.3]], w: 5, pts: [[-182.4, -374.9], [-180.2, -388.0], [-177.1, -396.4], [-174.6, -405.1], [-168.3, -422.0], [-166.9, -428.3]] },
  { ends: [[-181.6, -388.5], [-156.0, -386.4]], pts: [[-180.2, -388.0], [-175.1, -386.7], [-163.0, -386.1], [-156.0, -386.4]] },
  // 회기로28길 (21세기빌딩 남쪽): OSM 선이 남쪽 집들(수치지형도 …14022, …13731) 북쪽 벽 위를 지나고 21세기빌딩 OSM 윤곽도 5m 남쪽으로 나와 길을 덮었다.
  // V-World 항공사진: 아스팔트 띠는 21세기빌딩 남쪽 벽(수치지형도 …14023)과 남쪽 집들 사이 5 ~ 5.5m. 선을 그 가운데로 (수치지형도 도로중심선도 그쪽). 서쪽 토막도 OSM 선이 북쪽 집(…14064) 벽을 0.7m 깎아 틈 가운데로 (두 끝 갈림점은 그대로)
  { ends: [[-355.3, -670.9], [-294.2, -683.9]], pts: [[-355.3, -670.9], [-349.3, -672.9], [-340.0, -677.1], [-332.0, -680.5], [-320.0, -684.4], [-309.0, -685.6], [-299.5, -686.8], [-294.2, -683.9]] },
  // 이문로 골목 (필모텔 남쪽): OSM 선이 남쪽 4층 집(수치지형도 …13640) 북동쪽 벽 위를 지났다 (그래서 그 집이 빠졌었다).
  // V-World 항공사진: 골목 그늘 띠는 그 집 벽과 필모텔(…13639) 사이 4m. 선을 2m 북쪽 틈 가운데로
  { seg: [[-403.1, -670.8], [-352.0, -637.7]], pts: [[-403.1, -670.8], [-374.3, -647.8], [-359.8, -641.2], [-352.0, -637.7]] },
  // 동대문세무서 주차 통로: OSM 선 끝 토막(-1005,-25 에서 북서쪽으로 12m)이 우리누리어린이집(수치지형도 …13244, 3층) 한가운데로 들어간다.
  // 다른 길과 이어지지 않는 막다른 토막이고 V-World 항공사진은 그 자리에 지붕. 그 토막을 뺀다
  { ends: [[-1053.6, 28.2], [-1017.1, -37.9]], pts: [[-1053.64, 28.19], [-1036.73, 11.38], [-1026.21, 0.73], [-1005.01, -25.19]] },
  // 전농로34길 동쪽 끝 50m (서울시립대로29길 ~ 남북 3.5m 골목): OSM 은 폭 없는 길(6.5m)로 남쪽 집 세 채 북쪽 1m 를 덮었다.
  // 수치지형도 도로중심선(A002 …4370, …4363, …4339, …4495, …4496): 폭 2m (동쪽 끝 1.6m) 골목, 집들 북쪽 벽 앞 z -185 쯤으로 휜다. 그 서쪽은 7m 길 그대로.
  // 긴 길에서 그 토막을 떼어 폭 2m 골목으로 따로 낸다
  { ends: [[-423.9, -182.6], [-572.4, -180.2]], pts: [[-474.6, -181.9], [-507.6, -182.1], [-523.9, -182.0], [-546.1, -181.9], [-566.1, -181.6], [-568.1, -181.3], [-572.4, -180.2]] },
  { add: { t: 'residential', w: 2.0, name: '전농로34길', pts: [[-474.6, -181.9], [-472.0, -185.0], [-466.3, -185.8], [-463.8, -185.8], [-458.0, -185.0], [-453.4, -184.6], [-450.3, -185.0], [-445.9, -185.7], [-442.6, -185.6], [-438.5, -185.2], [-433.7, -184.4], [-430.6, -183.9], [-427.6, -182.3], [-423.9, -182.6]] } },
  // 전농로38다길 남쪽으로 꺾인 끝 (x -411, z -335 ~ -275) 과 그 동쪽 골목: OSM 은 폭 없는 길(6.5m)과 2.5m 길로 둘레 집 세 채를 덮었다.
  // 수치지형도 도로중심선(A002): 남북 토막은 z -311.6 까지 5.5m(…5429), 그 남쪽 3m(…5440) → 2m(…5427) → 1m(…5426, z -284.8 남쪽은 선 없음),
  // 동서 골목은 1.3m(…5454) ~ 2m(…5163), 선이 OSM 보다 0.7m 북쪽. 넓은 길은 z -311.6 에서 끊고 남쪽은 폭대로 따로 낸다
  { ends: [[-578.8, -347.5], [-411.7, -275.4]], pts: [[-578.76, -347.51], [-574.56, -347.52], [-546.5, -345.9], [-512.58, -346.27], [-473.91, -346.14], [-445.87, -346.04], [-420.09, -345.95], [-416.26, -344.54], [-412.84, -341.8], [-410.86, -339.05], [-409.61, -334.6], [-409.7, -311.6]] },
  { add: { t: 'residential', w: 3.0, name: '전농로38다길', pts: [[-409.7, -311.6], [-410.1, -306.9], [-410.4, -302.0]] } },
  { add: { t: 'residential', w: 2.0, name: '전농로38다길', pts: [[-410.4, -302.0], [-410.5, -300.6], [-410.7, -293.8], [-411.0, -292.1]] } },
  { add: { t: 'footway', w: 1.0, pts: [[-411.0, -292.1], [-411.1, -290.9], [-411.4, -287.5], [-411.6, -284.8], [-411.71, -275.37]] } },
  { ends: [[-410.8, -300.6], [-378.5, -302.1]], w: 1.3, pts: [[-410.4, -302.0], [-409.2, -301.4], [-401.5, -301.2], [-399.0, -301.3], [-397.0, -301.5], [-394.8, -301.8], [-391.8, -302.1], [-390.6, -302.2], [-379.6, -302.0], [-378.54, -302.12]] },
  // 전농로36길 동쪽 끝 30m (x -443 ~ -415): OSM 은 폭 없는 길(6.5m)로 북쪽 3층집(수치지형도 …14224)을 2m 덮었다.
  // 수치지형도 도로중심선: x -435.7 서쪽은 4.5m(…5302), 동쪽은 2.7m(…5339, …5301) → 2.6m(…5340, …3317) 골목. 끝 토막은 그 집과 남쪽 교회(…18708) 틈 가운데로
  { ends: [[-618.3, -248.0], [-415.26, -230.88]], pts: [[-618.3, -248.0], [-611.68, -248.4], [-546.54, -250.09], [-507.59, -248.49], [-468.7, -248.2], [-442.97, -247.21]] },
  { add: { t: 'residential', w: 2.7, name: '전농로36길', pts: [[-442.97, -247.21], [-435.7, -244.3], [-431.7, -241.8], [-430.5, -241.1], [-429.21, -239.11], [-426.6, -238.8], [-424.0, -236.6], [-417.0, -232.5], [-415.6, -231.9]] } },
  // 서울시립대로29나길 남쪽 토막 (z -256 ~ -196): OSM 은 폭 없는 길(6.5m)로, 동쪽 2층집(수치지형도 …13500)을 2m 덮고 서쪽 집들 벽도 1m 남짓 깎았다.
  // 수치지형도 도로중심선(…4806 · 4958 · 4805 · 3306)은 폭 4m 이고 OSM 선보다 1 ~ 2m 서쪽. 그 선을 따르되 꼭짓점을 양쪽 벽 틈 가운데로 (가장 좁은 데 벽과 틈 0 ~ 4cm)
  { ends: [[-316.65, -256.26], [-342.81, -196.24]], w: 4, pts: [[-316.65, -256.26], [-318.0, -254.1], [-320.36, -252.5], [-321.33, -251.4], [-326.12, -245.94], [-326.5, -244.3], [-328.1, -240.5], [-328.5, -238.88], [-328.6, -237.9], [-328.38, -232.33], [-326.0, -224.62], [-325.1, -221.5], [-325.34, -219.25], [-327.12, -216.48], [-329.76, -214.96], [-331.25, -212.93], [-333.02, -209.41], [-335.74, -205.58], [-337.82, -202.31], [-342.81, -196.24]] },
  // 망우로12길 남쪽 끝 40m (z -407 ~ -442): OSM 은 폭 없는 길(6.5m)로 서쪽 2층집 두 채(수치지형도 …14139, …13704)를 1.5m 남짓, 남쪽 끝은 집(…14160)을 2m 덮었다.
  // 수치지형도 도로중심선 …4887(폭 3m)은 망우로10가길 갈림목 북쪽부터 4m(…4789). 3m 토막만 떼어 그 선대로, 꼭짓점은 벽 틈 가운데로. 북쪽 4m 구간은 그대로
  // 그 북동쪽 망우로10가길 갈림목 ~ 망우로12길 갈래 갈림목(z -442 ~ -518)도 OSM 6.5m 가 둘레 집 다섯 채(…14159 · 14068 · 18226 · 13694 · 13572) 벽을 1 ~ 2m 깎았다.
  // 수치지형도 도로중심선 …4789 · 5000 은 폭 4m (끝 10m 는 6m 로 적혔지만 건물 사이가 4.5m 남짓). 그 선대로 4m, 꼭짓점은 벽 틈 가운데로. 갈래 갈림목 북동쪽은 그대로
  { ends: [[-223.03, -405.05], [-22.22, -607.44]], pts: [[-171.88, -517.53], [-161.96, -534.6], [-154.92, -547.08], [-144.37, -565.75], [-122.35, -573.27], [-94.2, -582.8], [-22.22, -607.44]] },
  { add: { t: 'residential', w: 3, name: '망우로12길', pts: [[-220.9, -406.9], [-220.6, -407.6], [-216.9, -416.3], [-213.47, -425.27], [-209.23, -435.27], [-206.65, -441.35], [-206.35, -442.36]] } },
  { add: { t: 'residential', w: 4, name: '망우로12길', pts: [[-206.35, -442.36], [-205.3, -442.8], [-204.69, -444.84], [-198.84, -458.47], [-194.0, -472.5], [-189.74, -482.31], [-186.45, -489.83], [-185.69, -493.24], [-182.68, -498.15], [-177.5, -506.4], [-176.9, -507.5], [-176.48, -508.5], [-172.98, -515.09], [-171.88, -517.53]] } },
  // 망우로10길 북동쪽 끝 60m (z -477 ~ -528): OSM 은 폭 없는 길(6.5m)을 곧게 그어 4층 연립 도담채(수치지형도 …3058)를 3m 덮고 레몬트리(…13492) 등 둘레 벽도 1 ~ 3m 깎았다.
  // 수치지형도 도로중심선: 남쪽은 5m(…4734 · 5017), 레몬트리 북서쪽 모서리부터 도담채 서쪽 벽을 따라 2m 골목(…5257 · 5027), 북쪽 끝 3.5m(…5256 · 5028 · 5029).
  // 골목 가장 좁은 데(도담채와 북서쪽 단층집 사이)는 수치지형도 건물끼리 1.4m 라 그 폭으로. 5m 토막은 레몬트리 서쪽 벽 때문에 4.5m. 남서쪽 6.5m 구간은 그대로
  { ends: [[-191.0, -528.8], [-324.93, -382.91]], pts: [[-220.52, -477.01], [-223.74, -466.92], [-228.73, -459.08], [-233.42, -453.18], [-235.98, -449.96], [-241.43, -446.01], [-264.02, -429.64], [-269.48, -424.34], [-296.4, -404.79], [-324.93, -382.91]] },
  { add: { t: 'residential', w: 4.5, name: '망우로10길', pts: [[-211.64, -497.26], [-213.75, -495.39], [-214.66, -492.8], [-217.16, -487.03], [-218.2, -482.2], [-219.65, -479.44], [-220.52, -477.01]] } },
  { add: { t: 'residential', w: 3.4, name: '망우로10길', pts: [[-209.6, -500.8], [-211.64, -497.26]] } },
  { add: { t: 'residential', w: 1.4, name: '망우로10길', pts: [[-198.0, -519.3], [-198.4, -518.3], [-199.44, -513.72], [-202.66, -509.11], [-206.8, -504.4], [-209.6, -500.8]] } },
  { add: { t: 'residential', w: 3.5, name: '망우로10길', pts: [[-189.4, -527.4], [-191.8, -526.6], [-193.5, -525.6], [-196.4, -522.2], [-197.7, -520.0], [-198.0, -519.3]] } },
  // 그 남서쪽 (z -477 ~ -424, 회기역에서 학교 오는 길): 남은 OSM 선은 폭 없는 길(6.5m). 수치지형도 37705063 도로중심선 도로폭: 전농로38길 갈림목(-220.5,-477)부터
  // 망우로8길 갈림목(-241.4,-446)까지 …4779 · 4777 · 4778 · 5004 4m, 그 너머 전농로38길(-269.5,-424) 까지 …4781 · 4782 6m (남쪽 가에 폭 1.5 ~ 2m 블록 보도 …0338 · 0339)
  { drop: [[-220.52, -477.01], [-324.93, -382.91]] },
  { add: { t: 'residential', w: 4, name: '망우로10길', pts: [[-220.52, -477.01], [-223.74, -466.92], [-228.73, -459.08], [-233.42, -453.18], [-235.98, -449.96], [-241.43, -446.01]] } },
  { add: { t: 'residential', w: 6, name: '망우로10길', pts: [[-241.43, -446.01], [-264.02, -429.64], [-269.48, -424.34]] } },
  { add: { t: 'residential', name: '망우로10길', pts: [[-269.48, -424.34], [-296.4, -404.79], [-324.93, -382.91]] } },
  // 청량리역 고가 북쪽 보도의 OSM 보도 선: 보도 면 전체가 붉은 벽돌이라 (SIDEWALK_BRICK 와 같은 항공사진) 선도 같은 벽돌로 (회색 보도블록 띠가 가운데 남았다)
  { ends: [[-752.59, 228.9], [-1104.79, 196.59]], set: { look: 'red' } },
  // 고가를 건너는 OSM 보도 선 (두 차도 선은 아래 '청량리역 고가 차도' 항목이 차선 자리로 옮긴다. 예전 동쪽 가는 차도 두 꼭짓점 옮김은 그 항목에 들어감)
  { ends: [[-866.8, 186.45], [-854.77, 167.91]], pts: [[-866.8, 186.45], [-862.27, 179.34], [-859.57, 175.27], [-854.77, 167.91]] },
  // 망우로12가길 동쪽 끝 (x 104 ~ 139): OSM 선은 Λ 꼴로 집 세 채(수치지형도 …13273 인성빌 · 13403 · 13158) 지붕 위를 지났다 (V-World 항공사진: 파란 지붕 둘 위).
  // 수치지형도 도로중심선: 폭 4m 길은 x 104 에서 끝나고(…4590), 그 뒤는 집들 북서쪽 벽을 따라 북동쪽으로 가는 1.7m 골목(…6446 · 2865),
  // 다시 남동쪽으로 …13403 · 13158 북동쪽 벽을 따라 망우로18가길까지 3.3m 골목(…2912 · 2913 · 2846). 항공사진의 어두운 골목 줄과 맞는다. 꼭짓점은 벽 틈 가운데로
  { ends: [[-22.22, -607.44], [139.45, -633.28]], pts: [[-22.22, -607.44], [7.5, -616.3], [47.12, -627.96], [51.44, -626.24], [78.98, -629.21], [104.0, -631.9]] },
  { add: { t: 'residential', w: 1.7, name: '망우로12가길', pts: [[104.0, -631.9], [105.19, -632.22], [106.01, -632.79], [106.33, -633.1], [109.83, -637.21], [114.47, -642.83], [124.59, -653.91], [125.8, -654.9]] } },
  { add: { t: 'residential', w: 3.3, name: '망우로12가길', pts: [[125.8, -654.9], [126.37, -654.37], [126.67, -653.97], [128.32, -652.34], [132.6, -646.0], [139.32, -637.24], [140.0, -635.6], [139.45, -633.28]] } },
  // 망우로1길 동쪽 토막 (x -334 ~ -294)과 그리로 나가는 이문로 골목 둘: OSM 선이 수치지형도 도로중심선보다 3 ~ 5m 북동쪽이라, 골목 둘이 단층집 두 채
  // (수치지형도 …13740, …13793) 위를 지나고, 남북 토막(x -294)은 그 동쪽 2m 골목 대신 단층 가게 두 채(…13737, …13763) 동쪽 벽 위를 지났다 (그래서 네 채가 빠졌다).
  // 도로중심선대로: 망우로1길 3m(…5259 · 5239 · 5233 · 5240 · 5241 · 5232 · 5242) → 남북 2m(…5258 · 5243, 동쪽 가게 윤곽을 수치지형도로 옮겨도 틈 1.6m 라 1.5m).
  // 남쪽 골목: 단층집(…13740) 남쪽 2m(…5145 · 5146 · 5215 · 5147 · 5148 · 5214 · 5149 · 5150). 북쪽 골목: 서쪽 1.5m(…1240, 집 사이 틈 1.2m 라 1.2m) →
  // 3.5 · 3m(…5262 · 5261 · 5236, 벽 틈 때문에 2.5m) → 단층집(…13793) 북동쪽 벽을 따라 1.5m(…5168 · 5132 · 5133). V-World 항공사진에 네 채 지붕과 남북 골목 줄이 보인다. 꼭짓점은 벽 틈 가운데로
  { ends: [[-437.76, -552.23], [-294.18, -683.92]], pts: [[-437.76, -552.23], [-432.1, -556.93], [-399.83, -577.15], [-377.53, -590.79], [-355.39, -603.92], [-350.55, -607.93], [-344.51, -613.39], [-341.31, -616.07], [-334.12, -625.13], [-331.56, -627.06], [-329.02, -627.52], [-326.3, -627.5], [-320.8, -629.2], [-318.0, -629.7], [-317.0, -630.8], [-314.82, -633.26], [-312.95, -636.88], [-311.87, -639.16], [-309.63, -640.2], [-298.55, -648.98], [-292.9, -654.1]] },
  { add: { t: 'service', w: 1.5, name: '망우로1길', pts: [[-292.9, -654.1], [-292.3, -654.9], [-292.2, -658.4], [-292.6, -664.59], [-292.6, -665.26], [-293.1, -668.0], [-292.7, -669.98], [-292.5, -678.9], [-293.36, -682.74], [-294.18, -683.92]] } },
  { ends: [[-403.11, -670.82], [-322.17, -625.5]], w: 2, pts: [[-403.11, -670.82], [-374.3, -647.8], [-362.64, -642.06], [-357.29, -641.79], [-351.06, -640.75], [-347.81, -639.62], [-343.7, -637.1], [-341.48, -636.12], [-335.65, -633.59], [-333.13, -631.17], [-330.2, -629.0], [-329.02, -627.52]] },
  { ends: [[-362.0, -667.5], [-310.58, -637.9]], w: 1.2, pts: [[-362.0, -667.5], [-356.84, -663.91], [-353.37, -660.36], [-351.5, -660.8], [-348.86, -662.01], [-347.31, -662.8], [-344.7, -662.1], [-339.27, -660.8], [-337.76, -660.24], [-335.7, -658.8], [-335.0, -658.2], [-334.9, -657.4]] },
  { add: { t: 'service', sv: 'alley', w: 2.5, name: '이문로', pts: [[-334.9, -657.4], [-335.19, -656.57], [-337.0, -650.92], [-335.54, -649.63], [-329.9, -647.53], [-327.1, -647.5]] } },
  { add: { t: 'service', sv: 'alley', w: 1.5, name: '이문로', pts: [[-327.1, -647.5], [-326.4, -647.6], [-325.52, -647.77], [-323.91, -646.96], [-320.0, -645.08], [-315.98, -643.33], [-313.9, -641.3], [-311.87, -639.16]] } },
  // 망우로12나길 북쪽 끝 40m (z -458 ~ -498, 망우로12라길 갈림목까지): OSM 은 폭 없는 길(6.5m)로 서쪽 단층집(수치지형도 …14149)을 1.9m 덮고 둘레 집 넷의 벽도 0.4 ~ 1.6m 깎았다.
  // 수치지형도 도로중심선 …4829 · 4939 는 폭 4.5m 이고 OSM 선보다 1 ~ 2m 동쪽. 그 선대로, 꼭짓점은 벽 틈 가운데로. 남쪽(6m, …4938)은 그대로
  { ends: [[-61.61, -389.61], [-88.46, -498.33]], pts: [[-61.61, -389.61], [-84.34, -386.47], [-92.48, -426.35], [-94.14, -436.58], [-96.13, -458.0]] },
  { add: { t: 'residential', w: 4.5, name: '망우로12나길', pts: [[-96.13, -458.0], [-94.7, -459.1], [-94.5, -464.2], [-94.3, -467.6], [-94.4, -469.53], [-93.8, -473.1], [-92.5, -477.87], [-90.3, -484.6], [-88.1, -491.2], [-87.7, -495.52], [-88.46, -498.33]] } },
  // 회기로12다길 서쪽 토막 (x -947 ~ -989): OSM 선이 곧게 그어져 2층집(수치지형도 37705062 …14437) 북쪽을 3m 덮었다 (V-World 항공사진: 그 선 아래 짙은 회색 지붕).
  // 수치지형도 도로중심선 …9066 · 8202(폭 2m)는 회기로12길 갈림목에서 그 집 북쪽 끝과 북서쪽 벽을 돌아 가고, 서쪽은 3.4m(…8454). 그 선대로 2m · 3m, 꼭짓점은 벽 틈 가운데로
  { ends: [[-843.39, -834.08], [-989.3, -746.33]], pts: [[-843.39, -834.08], [-864.62, -819.04], [-867.07, -814.82], [-882.52, -803.96], [-892.62, -799.0], [-919.53, -789.61], [-944.45, -776.64], [-947.28, -774.52], [-947.26, -770.93]] },
  { add: { t: 'residential', w: 2, name: '회기로12다길', pts: [[-947.26, -770.93], [-948.48, -772.28], [-950.94, -772.19], [-953.5, -770.4], [-953.8, -767.3], [-954.2, -766.8], [-960.9, -763.0], [-962.2, -762.1], [-963.2, -761.4]] } },
  { add: { t: 'residential', w: 3, name: '회기로12다길', pts: [[-963.2, -761.4], [-964.8, -760.1], [-975.4, -753.53], [-978.48, -752.79], [-987.68, -747.56], [-989.3, -746.33]] } },
  // 사가정로13길 전농로20다길 갈림목 둘레 (z 320 ~ 365): OSM 은 폭 없는 길(6.5m)이고 꺾인 데 둘레에서 1 ~ 4m 서쪽이라 북서쪽 단층집(수치지형도 37705063 …09280)을 1.2m 덮었다 (V-World 항공사진: 그 자리 밝은 회색 지붕).
  // 수치지형도 도로중심선: 북쪽(…4232) 폭 6m, 동쪽 골목(…4287)과 만나는 꺾인 데부터 남쪽(…4254 · 3292 · 3962 · 3432 · 3991)은 4.5m. 그 선대로, 꼭짓점은 벽 틈 가운데로 (0.6m 안)
  { ends: [[-127.72, 574.04], [-32.69, 261.08]], pts: [[-127.72, 574.04], [-125.42, 563.3], [-120.26, 530.5], [-118.13, 521.64], [-103.82, 499.13], [-102.57, 493.66], [-99.74, 481.23], [-99.74, 464.89], [-99.74, 456.33], [-101.42, 416.65], [-97.32, 411.3], [-79.86, 405.4], [-75.36, 402.69], [-69.46, 399.13], [-64.27, 393.22], [-63.15, 384.92], [-65.01, 378.65], [-69.09, 370.71], [-72.44, 365.18]] },
  { add: { t: 'residential', w: 4.5, name: '사가정로13길', pts: [[-72.44, 365.18], [-74.0, 359.63], [-72.9, 356.8], [-72.49, 353.92], [-71.3, 350.7], [-70.5, 347.8], [-69.36, 346.15], [-68.28, 343.85], [-68.28, 341.47], [-65.8, 338.3]] } },
  { add: { t: 'residential', w: 6, name: '사가정로13길', pts: [[-65.8, 338.3], [-67.17, 335.67], [-70.78, 331.25], [-71.97, 329.92], [-73.38, 324.43], [-74.69, 319.66]] } },
  { add: { t: 'residential', name: '사가정로13길', pts: [[-74.69, 319.66], [-76.26, 314.36], [-76.43, 309.61], [-75.32, 304.23], [-69.24, 290.81], [-64.64, 280.86], [-55.53, 274.59], [-32.69, 261.08]] } },
  // 전농로20다길 동쪽 토막 (x -158 ~ -70): OSM 선이 1 ~ 1.6m 남쪽이라 남쪽 집 넷(수치지형도 …09369 · 09370 · 12094 · 12107)의 벽을 0.8 ~ 1.8m 파고들었다 (V-World 항공사진: 길은 그 지붕들 북쪽).
  // 수치지형도 도로중심선 …4241 · 4239 · 4237(폭 3.5m), …4244 · 3285(4m)대로, 꼭짓점은 벽 틈 가운데로 (0.3m 안). 동쪽 끝은 사가정로13길 새 선의 갈림목. 4m 토막은 짧은 막다른 차도가 되지 않게 차를 들이지 않는다 (서쪽 3.5m 와 같게)
  { ends: [[-191.34, 319.74], [-70.19, 348.99]], pts: [[-191.34, 319.74], [-182.82, 319.91], [-170.38, 320.1], [-157.75, 321.22], [-147.05, 323.99], [-138.4, 325.9], [-135.7, 326.6], [-129.63, 328.5], [-124.59, 330.29], [-115.65, 332.89], [-114.3, 333.1], [-112.7, 333.6], [-104.3, 336.2], [-97.8, 338.2], [-96.24, 338.61], [-95.11, 338.85], [-94.0, 339.9]] },
  { add: { t: 'residential', w: 4, name: '전농로20다길', noCars: true, pts: [[-94.0, 339.9], [-92.7, 340.5], [-90.51, 341.88], [-86.83, 342.9], [-80.06, 345.09], [-72.33, 347.4], [-70.5, 347.8]] } },
  // 답십리로23다길 북쪽 끝 90m (z 219 ~ 140, 서울시립대로 갈림목 앞까지): OSM 은 곧은 폭 없는 길(6.5m)이고 1 ~ 2m 서쪽이라 서쪽 2층집(수치지형도 37705063 …04835)을 1.5m 덮고 양옆 집 다섯의 벽도 0.8 ~ 1.3m 깎았다.
  // 수치지형도 도로중심선: 남쪽 …1851 · 1811 은 폭 6m, 북쪽 …2008 · 2009 는 5m 이고 살짝 굽는다. 그 선대로, 꼭짓점은 벽 틈 가운데로 (0.6m 안). 갈림목 둘레 굽이는 OSM 그대로
  { ends: [[-923.86, 693.89], [-565.92, 139.51]], pts: [[-923.86, 693.89], [-918.35, 688.82], [-890.13, 649.45], [-888.16, 643.91], [-887.25, 638.85], [-885.26, 629.42], [-879.23, 617.04], [-874.86, 612.0], [-852.89, 577.24], [-838.7, 555.38], [-825.85, 535.71], [-818.52, 524.49], [-813.68, 517.24], [-800.46, 495.57], [-785.66, 473.94], [-777.6, 461.09], [-774.3, 455.74], [-760.8, 433.95], [-748.82, 414.61], [-736.92, 395.39], [-729.82, 383.92], [-723.81, 376.0], [-715.85, 365.5], [-696.62, 336.69], [-689.67, 326.27], [-671.98, 298.07], [-665.21, 287.29], [-662.61, 283.14], [-647.79, 257.69], [-622.02, 219.2]] },
  { add: { t: 'residential', w: 6, name: '답십리로23다길', pts: [[-622.02, 219.2], [-614.48, 208.14], [-609.6, 202.93], [-600.79, 188.7], [-596.23, 180.5], [-595.9, 179.6]] } },
  { add: { t: 'residential', w: 5, name: '답십리로23다길', pts: [[-595.9, 179.6], [-594.7, 177.7], [-592.5, 174.2], [-582.0, 157.3], [-576.2, 147.8], [-574.0, 142.85], [-572.85, 140.8], [-571.49, 140.0], [-570.16, 139.78], [-565.92, 139.51]] } },
  // 청량리역 고가 차도 (cg 등굣길이 고가 북쪽 보도를 걷는다). 서쪽 가는 선(호 길이 s, 동쪽 끝 0)을 따라 편 V-World 항공사진에 수치지형도 인도 면·도로경계를 겹쳐 잼.
  //   판 위는 항공이 수치지형도보다 북쪽으로 밀려 보여(기복 변위, 역 앞 4m, 동쪽 끝 2m 남짓) 차선 자리는 연석에서 잰 거리로 옮긴다.
  //   역 앞 s 130 ~ 200: 수치지형도 북쪽 연석 ~ 남쪽 연석 17m. 항공: 북쪽 연석에서 노란 겹선까지 7.1m (서쪽 가는 2차로), 노란선 남쪽 3차로 (점선 둘, 마름모 둘).
  //   동쪽 s 0 ~ 100: 수치지형도 도로경계 남쪽 가가 북쪽 연석 - 14.2m (s 10 ~ 40) 라 동쪽 가는 쪽은 2차로. 수치지형도 도로중심선도 '차로수 4'.
  //   역 앞 굽이 너머 (s 209 ~ 406, 동쪽 가는 서쪽 토막): 남쪽 보도 면(s 272 까지)·도로경계(s 320 ~) 안에 2차로.
  //   예전 게임은 서쪽 가는 선이 노란선 자리보다 1.7 ~ 3.5m 남쪽이라 북쪽 보도 옆 판 4.75m 가 비고 서쪽 가는 차가 가운데선 남쪽을 달렸다.
  //   서쪽 가는 차도: 가운데 = 북쪽 연석(수치지형도 북쪽 보도 면 안쪽 가, 22m 이동 평균) - 3.55, 폭 7.1, 2차로. 양 끝 12m 는 OSM 끝점으로 (옆길 이음).
  //   동쪽 가는 차도 (노란선이 왼쪽 가): 역 앞 토막 가운데 북쪽 연석 - 12.05 폭 9.9 3차로, 동쪽 토막(남쪽 출구 길 갈림에서 나눔, add) - 10.8 폭 7.4 2차로,
  //   서쪽 토막 - 10.4 폭 6.6 2차로. 토막 이음 점은 두 가운데 사이 (왼쪽 가가 맞게 14m 에 걸쳐 옮겨 간다).
  //   deckRef: 판 단면(decks.js DECK_FIT)을 잰 OSM 선 그대로. 남쪽 출구 길(service)은 옮긴 두 꼭짓점에 다시 잇는다
  { ends: [[-753.8, 234.6], [-1101.82, 205.26]], pts: [[-753.8, 234.6], [-758.8, 231.25], [-763.74, 227.78], [-768.9, 224.71], [-774.04, 221.6], [-779.17, 218.49], [-784.32, 215.39], [-789.46, 212.29], [-794.59, 209.17], [-799.72, 206.05], [-804.84, 202.92], [-809.96, 199.78], [-815.09, 196.65], [-820.22, 193.52], [-825.34, 190.4], [-830.47, 187.27], [-835.61, 184.17], [-839.92, 181.62], [-845.7, 177.98], [-850.81, 174.82], [-855.92, 171.68], [-861.03, 168.52], [-866.14, 165.37], [-871.25, 162.23], [-876.36, 159.08], [-881.47, 155.93], [-886.58, 152.8], [-891.7, 149.67], [-896.83, 146.55], [-901.96, 143.43], [-907.08, 140.31], [-912.21, 137.2], [-917.46, 134.28], [-922.96, 131.79], [-928.61, 129.55], [-935.47, 128.12], [-941.99, 128.09], [-948.0, 128.25], [-954.15, 129.24], [-960.08, 130.6], [-965.92, 132.34], [-971.33, 134.95], [-976.57, 137.88], [-981.47, 141.33], [-985.91, 145.37], [-990.45, 149.3], [-994.74, 153.49], [-999.07, 157.65], [-1003.38, 161.83], [-1007.67, 166.0], [-1012.01, 170.14], [-1016.33, 174.3], [-1020.64, 178.48], [-1024.93, 182.67], [-1029.26, 186.81], [-1033.64, 190.91], [-1038.21, 194.79], [-1042.76, 198.7], [-1047.76, 202.06], [-1052.89, 205.17], [-1058.2, 208.04], [-1063.87, 210.22], [-1069.56, 212.17], [-1075.57, 213.37], [-1081.67, 213.28], [-1087.71, 212.15], [-1093.24, 209.8], [-1098.57, 206.99], [-1101.82, 205.26]], w: 7.1, set: { lanes: 2, deckRef: [[-753.8, 234.6], [-842.18, 185.71], [-858.94, 175.65], [-859.57, 175.27], [-932.35, 131.8], [-938.6, 130.19], [-948.47, 129.69], [-955.04, 130.39], [-964.15, 132.05], [-973.24, 135.98], [-980.1, 140.17], [-990.68, 149.55], [-1005.88, 165.0], [-1025.56, 183.86], [-1032.83, 190.42], [-1044.32, 199.73], [-1053.23, 204.81], [-1059.22, 207.82], [-1066.28, 210.34], [-1072.55, 212.4], [-1078.69, 212.89], [-1082.48, 212.53], [-1086.78, 211.88], [-1094.32, 208.97], [-1101.82, 205.26]] } },
  { ends: [[-986.97, 154.36], [-754.58, 242.73]], pts: [[-936.43, 135.63], [-932.15, 137.31], [-926.53, 139.6], [-920.99, 142.01], [-915.77, 144.98], [-910.65, 148.09], [-905.53, 151.21], [-900.41, 154.32], [-895.28, 157.44], [-890.17, 160.57], [-885.06, 163.7], [-879.95, 166.84], [-874.85, 169.99], [-869.74, 173.14], [-864.64, 176.28], [-859.54, 179.43], [-854.43, 182.57], [-849.27, 185.62], [-843.94, 188.39]], w: 9.9, set: { lanes: 3 } },
  { add: { t: 'residential', name: '청량리역고가도로교', oneway: 1, br: 1, w: 7.4, lanes: 2, pts: [[-843.94, 188.39], [-838.48, 191.04], [-833.33, 194.02], [-828.24, 197.11], [-823.16, 200.21], [-818.07, 203.31], [-812.99, 206.42], [-807.92, 209.53], [-802.83, 212.64], [-797.75, 215.73], [-792.66, 218.82], [-787.56, 221.89], [-782.46, 224.97], [-777.37, 228.05], [-772.28, 231.13], [-767.17, 234.19], [-762.33, 237.73], [-754.58, 242.73]] } },
  { ends: [[-1105.25, 210.57], [-986.97, 154.36]], pts: [[-1105.25, 210.57], [-1099.48, 213.96], [-1093.66, 217.12], [-1086.49, 219.49], [-1080.17, 220.33], [-1072.92, 220.03], [-1065.46, 218.02], [-1059.65, 215.99], [-1053.36, 213.23], [-1047.84, 210.11], [-1042.73, 207.03], [-1037.04, 202.81], [-1032.51, 198.93], [-1027.73, 194.81], [-1023.41, 190.7], [-1018.98, 186.43], [-1014.71, 182.27], [-1010.43, 178.13], [-1006.14, 174.0], [-1001.82, 169.89], [-997.43, 165.59], [-993.14, 161.46], [-988.85, 157.31], [-984.87, 153.53], [-980.39, 149.61], [-975.98, 145.59], [-971.95, 143.07], [-967.53, 140.71], [-962.16, 138.13], [-957.77, 137.08], [-952.37, 135.86], [-947.31, 134.99], [-941.34, 134.82], [-936.43, 135.63]], w: 6.6, set: { lanes: 2 } },
  { ends: [[-842.18, 185.71], [-879.55, 251.4]], pts: [[-839.92, 181.62], [-843.94, 188.39], [-867.1, 226.98], [-878.69, 250.06], [-879.09, 250.68], [-879.55, 251.4]] },
  // 망우로14가길 비스듬한 토막 (회기역 길 망우로14가길 꺾이는 곳에서 북북서로 57m, OSM residential): V-World 항공사진에서 아스팔트가 아니라
  // 가로 줄무늬와 층참이 이어진 폭 4m 남짓 보행 통로 (계단길로 보인다). 바로 옆 같은 이름 골목(50.7,-501.9 → 67.4,-553.3)은 짙은 아스팔트에 차가 서 있다.
  // 게임 땅 기울기는 57m 에 2m 라 계단으로 세우지는 않고, 차가 다니지 않는 보행로로만
  { ends: [[33.4, -509.6], [12.9, -456.5]], t: 'footway', w: 3.8 },
  // 청량리역 고가 밑을 남북으로 지나는 service 길 (x -805 ~ -812): 판 위가 아니라 땅으로 (paths.js offDeck). 항공사진 판 위에는 이 길이 없다
  { ends: [[-790.42, 151.63], [-804.25, 379.77]], set: { under: true } },
];
// 주차장 칸 밖 길가에 세운 차: 전농관 동쪽 골목 (항공사진의 차 세 대, 남북으로 나란히 동쪽 가에 붙여)
const STREET_PARK = [[-223.6, -64.6], [-223.6, -58.2], [-223.6, -52.0]].map(([x, z]) => ({ x, z, ax: 0, az: 1, nx: 0, nz: 1 }))
  .concat([{ x: -38.2, z: 31.75, ax: 0.08, az: -1, nx: 0.997, nz: 0.079 }]); // 대강당–21세기관 광장 남쪽 순환로 북쪽 가 (항공사진 흰 차, lots.js)
// OSM 에 없는 포장 광장 (화강석 판석). 길과 건물 바닥보다 아래에 깔리고, 나무와 잔디는 비킨다
const PLAZA_ADD = [
  // 회기역 2번 출구 앞 갈림목: 위키미디어 2019 사진(2번 출구 아치를 마주 본 사진)에서 아치 앞 갈림목과 역 벽 쪽 마당이 경계석 없이 한 판의
  // 회색 블록 포장이고, 서쪽으로 차가 선 망우로21길부터 초록·붉은 칠 아스팔트. 차는 그대로 지난다 (overRoad: 차도 위에 깐다).
  // 자리: 출구 벽선 기준 바깥 3.5 ~ 11.5m (차도 건너편 가까지), 벽을 따라 갈림목 동쪽 12m ~ 서쪽 6m
  { overRoad: true, paving: 'grey', pts: [[-75.7, -740.6], [-71.4, -733.9], [-86.5, -724.1], [-90.8, -730.8]] },
  // 박물관 서쪽 현관 앞 벽돌 마당: 수치지형도 도로경계(서쪽 x -261.6, 북쪽 z -13.3, 북서 모서리 비스듬히)와 항공사진 붉은 벽돌 면.
  // 위키미디어 박물관 사진: 흰 박공 현관 앞 붉은 벽돌 마당, 서쪽과 북쪽 가장자리는 벽돌 계단 세 단(수치지형도 C039 ㄱ자)
  { paving: 'brick', pts: [[-250.3, -13.3], [-258.4, -13.3], [-261.5, -9.7], [-261.6, -0.4], [-256.35, 0.0], [-250.3, 0.1]] },
  // 전농관 서쪽 앞: 정문 로터리 동쪽에서 전농관 정면까지. 학교 캠퍼스맵 사진(정면 앞 판석 광장), Esri z19 항공사진의 밝은 포장 면 (사용자 2026-12)
  // 북쪽 가장자리는 진입로 남쪽 경계석에서 2.4m 띠(가로수, 화단)를 두고 (사진 '100주년기념관.jpg': 길과 광장 사이 느티나무 화단)
  // 남서쪽 가: V-World 항공사진 z19 (park/c_jn5.jpg) 은 판석이 정문 쪽 차도 동쪽 가(횡단보도 머리)까지 이어지고 그 위에 잔디 무늬 하나(rest.js JN_LAWNS)와 가로등.
  //   지금까지는 (-347.5,-28.5) ~ (-332,-16.5) 대각선 밖이 잔디에 나무였다 (항공사진엔 그 자리 나뭇가지 그림자가 없고, 나무는 z -20 남쪽에만)
  { pts: [[-351.5, -33.5], [-349.3, -39.3], [-342, -42.4], [-319.8, -53.9], [-314.9, -57.5], [-300, -64], [-288, -61.5], [-288, -26], [-296, -19], [-303, -12], [-318, -13.5], [-332, -16.5],
    [-345, -19.5], [-352.5, -23.5], [-355, -28.5], [-354, -33.5]] },
  // 전농관 안마당 (ㄷ자 안, 남쪽으로 열림): 수치지형도 도로경계(…7204, …7205, …7282)가 둘러싼 포장 마당. 항공사진은 나무 없는 밝은 맨바닥
  // (지금까지는 잔디와 숲). 남쪽 가는 보행로 북쪽 나무 띠(…7280) 앞, 동쪽 가는 동쪽 골목
  { pts: [[-278.4, -23.0], [-278.4, -30.6], [-272.0, -30.6], [-271.9, -53.2], [-264.9, -53.2], [-264.9, -51.5], [-244.8, -51.4], [-244.8, -54.2], [-238.6, -54.2], [-238.7, -43.1], [-228.4, -43.1], [-228.4, -23.0]] },
  // 자주터 동쪽 퍼걸러 마당: 수치지형도 도로경계(서쪽 가 x -34.7..-36.3, 동쪽 가 x -22..-21.4, 북쪽은 동서 길 북쪽 가 z -102.8)와
  // 항공사진의 붉은 갈색 포장. 북쪽 동서 길(서쪽 z -101.9, 동쪽 z -97.7)과 남북 길이 이 마당에서 만난다 (지금까지는 잔디 위를 벽돌길이 비스듬히 가로질렀다)
  { paving: 'brick', pts: [[-34.7, -102.8], [-23.7, -103.4], [-20.4, -103.4], [-20.4, -99.7], [-21.4, -96.0], [-22.0, -71.0], [-36.3, -70.5], [-35.6, -80.0], [-34.7, -99.9]] },
  // 동쪽 동 남쪽 끝 앞 붉은 벽돌 바닥 (항공사진 x -237..-230, 벽에서 z -36 까지)
  { paving: 'brick', pts: [[-237.6, -43.1], [-229.3, -43.1], [-229.3, -36.0], [-237.6, -36.0]] },
  // 건설공학관 별관 남쪽 앞: 항공사진에서 별관 남쪽 벽과 큰 보행로 사이 동쪽 절반(x -149 동쪽)이 밝은 포장, 서쪽은 잔디와 나무
  { pts: [[-149.58, -16.63], [-139.31, -15.86], [-136.95, -15.68], [-138.23, -8.74], [-149.5, -9.43]] },
  // 캠퍼스 대로(대학본부 앞 ~ 국제도시과학대학원 북쪽)는 BOULEVARD 가 한 장 띠로 깐다. 여기는 띠에 붙은 갈래 자리만
  // (수치지형도 도로경계: 숲 화단 사이 북쪽으로 들어간 곳, 남쪽 학생회관 서쪽 통로 입구, 분수대 계단 밑)
  { pts: [[12.0, -127.8], [25.5, -127.8], [25.7, -127.4], [26.7, -126.6], [27.5, -126.4], [27.5, -124.5], [10.7, -124.5], [10.7, -126.3], [11.3, -126.7], [11.7, -127.2]] },
  { pts: [[56.17, -127.44], [56.92, -127.92], [57.28, -128.2], [57.71, -128.8], [58.12, -130.43], [66.0, -130.89], [67.35, -128.99], [69.11, -127.79], [69.96, -127.56], [69.96, -125.0], [56.17, -125.0]] },
  { pts: [[93.21, -128.07], [95.49, -130.12], [95.5, -130.8], [102.45, -130.87], [102.51, -130.19], [104.69, -128.33], [104.69, -126.0], [93.21, -126.0]] },
  { pts: [[119.29, -128.65], [122.02, -131.1], [129.02, -131.13], [129.64, -130.08], [130.9, -129.2], [131.97, -128.76], [131.97, -126.5], [119.29, -126.5]] },
  { pts: [[86.29, -119.55], [89.3, -119.6], [90.97, -117.67], [91.38, -116.78], [97.71, -116.02], [98.57, -118.06], [99.88, -119.41], [100.78, -120.09], [100.78, -121.8], [86.29, -121.8]] },
  // 자연과학관 동쪽 콘크리트 통로 (위 길 보정과 같은 근거): 큰길 인도에서 남쪽 갈림까지 폭 6m
  { pts: [[25.3, 46.2], [31.3, 46.2], [31.1, 66], [29.5, 68.3], [26.5, 70.3], [23.8, 68], [25.3, 64]] },
  // 대강당과 21세기관 사이: 북쪽 길에서 두 건물 사이를 지나 남쪽까지. 항공사진에 포장 바닥과 나무 그림자 (사용자 2026-12)
  // 서쪽 가는 21세기관 동쪽 벽과 안뜰 입구 (수치지형도 건물 윤곽).
  // 학생회관 앞 공터 (사용자 2026-12: "길들이 삐죽빼죽하고 인도 타일이 비스듬하게 겹쳐진다"): 북쪽 가는 정원 블록 남쪽 선
  // (수치지형도 도로경계 …7268, …7285, 벽돌길 마당 남쪽 끝), 학생회관 앞은 건물 남쪽 벽 1.4m 앞(…7265, …7473)부터
  // 주차장 북쪽 선(…7611)과 대강당 북쪽 화단(…7199)까지 한 장. 항공사진도 공터와 학생회관 앞 띠가 한 바닥으로 이어진다.
  // 공터 몸통은 항공사진처럼 긴 네모 (사용자 2026-12: "항공사진을 봤을 때 직사각형"): 서쪽 가는 21세기관 앞 나무 화단 동쪽 선
  // (…7218, …7216, …7240: x -29.6 → -33.8, 3도 기운 곧은 선, 그 사이 안뜰 들머리만 열림), 동쪽 가는 대강당 북서 화단(…7198)과
  // 서쪽 벽돌 띠 서쪽 선 x -7.3, 남쪽 끝은 큰길 경계(…6379)까지 비스듬히, 대강당 남서 화단(…7197) 남쪽 샛길은 큰길로 열림.
  // 남서 끝 횡단보도 들머리 세모(…6379 대각선 남쪽, 서쪽 보도 …444 끝 x -33.8 ~ x -25, z 30.6 까지)도 포장 (잔디였다)
  { pts: [[-38.4, -42.8], [-26.6, -42.1], [-23.1, -42.3], [6.7, -40.4], [6.8, -40.0], [18.0, -40.0], [19.3, -39.4], [28.4, -38.9], [30.5, -38.8], [37.0, -38.3],
    [44.1, -37.9], [72.0, -36.1], [72.0, -28.6], [39.8, -30.4], [36.4, -30.3], [36.1, -26.2], [32.7, -25.4], [13.4, -26.6], [12.6, -20.9],
    [9.1, -17.9], [1.2, -17.8], [-5.1, -11.6], [-6.0, -7.8], [-7.3, -7.6], [-7.2, 14.4], [-7.3, 16.7], [-7.2, 17.5], [-1.8, 25.0], [6.1, 26.3], [9.7, 29.4],
    [9.3, 35.9], [2.7, 35.6], [3.0, 31.6], [-15.9, 30.3], [-16.5, 30.3], [-16.8, 34.4], [-25.0, 30.6], [-33.8, 30.6], [-33.8, 26.3], [-33.2, 18.6], [-32.7, 12.3], [-31.5, -5.8],
    [-36.9, -6.3], [-38.2, -15.7], [-30.7, -15.7], [-29.6, -31.6], [-38.4, -32.1]] },
  // 학생회관 서쪽 길 대로 쪽 끝 회색 콘크리트 마당과 두 계단 사이 층계참: 항공사진 회색 판, 서쪽 가 수치지형도 …7609,
  // 동쪽 가 화단 상자 둥근 모서리(…7474), 남쪽 가 위 계단(…161) 머리
  { pts: [[12.6, -117.85], [26.4, -118.0], [26.4, -115.8], [25.9, -115.2], [23.9, -113.8], [22.5, -113.2], [21.3, -112.8], [19.8, -112.6], [17.9, -112.5], [17.5, -103.7], [12.0, -103.7]] },
  { pts: [[11.9, -100.7], [17.4, -100.7], [18.5, -99.3], [11.9, -99.3]] },
  // 학생회관 서쪽 벽돌 마당: 항공사진은 공터 동쪽 길부터 학생회관 서쪽 벽까지(x 12.5~28) 한 장 붉은 벽돌, 가운데 나무 줄.
  // 북쪽 가 화단 상자 앞 선(수치지형도 G003 …424), 남쪽 가 나무 화단(…7265, 숲 면) 북쪽 끝, 서쪽 가 곧게 편 벽돌길 바깥 가
  { paving: 'brick', pts: [[12.4, -97.2], [18.4, -97.5], [27.8, -96.9], [28.2, -96.0], [26.8, -65.5], [11.35, -65.5]] },
  // 대강당 서쪽 현관 앞 붉은 벽돌 띠: 항공사진의 붉은 바닥, 북서 화단 남쪽 끝(…7198)에서 남서 화단(…7197)까지, 서쪽 가 x -7.3
  { paving: 'brick', pts: [[-7.3, -7.6], [-6.0, -7.8], [-0.35, -7.35], [-1.6, 14.9], [-7.2, 14.4]] },
  // 족구장(대운동장 서쪽, stadium.js) 북쪽과 서쪽 벽돌 마당: 수치지형도 도로경계 (서쪽 화단 둘은 빼고), 항공사진의 붉은 벽돌.
  // 게임에는 OSM 운동장 윤곽의 서쪽 혹이 잔디밭으로 덮고 있었다. 서쪽 계단 앞 굽은 옹벽 사이는 밝은 포장
  { paving: 'brick', pts: [[-297.37, -235.15], [-297.83, -238.09], [-315.75, -236.92], [-318.0, -234.35], [-317.55, -228.92], [-324.03, -227.49], [-323.01, -224.63], [-322.61, -225.13], [-317.3, -226.07], [-316.76, -218.21], [-322.91, -216.98], [-322.43, -214.38], [-319.75, -214.52], [-313.48, -215.61], [-314.73, -233.97]] },
  { pts: [[-313.48, -215.61], [-319.75, -214.52], [-318.87, -210.67], [-313.17, -211.11]] },
  { paving: 'brick', pts: [[-318.87, -210.67], [-321.75, -210.4], [-321.62, -206.94], [-320.52, -190.0], [-316.12, -190.32], [-311.81, -191.07], [-311.96, -193.24], [-314.14, -193.24], [-317.35, -193.09], [-318.19, -207.48]] },
  { paving: 'brick', pts: [[-315.03, -207.63], [-314.14, -193.24], [-311.96, -193.24], [-313.17, -211.11], [-318.87, -210.67], [-318.19, -207.48]] },
  // 창의혁신관 주출입구(남쪽 면 동쪽 끝) 앞에서 대로까지 벽돌길 (사용자 2026-12: "출입구 앞에서 대로로 오는 길에 인도가 또 있어").
  // 항공사진: 두 나무 숲 사이 붉은 벽돌 띠 x -28 ~ -20.5, 출입구 앞마당 남쪽 끝(z -146)부터 대로 판석 띠 북쪽 가(z -125.5)까지
  { paving: 'brick', pts: [[-28.3, -146.4], [-20.3, -146.9], [-19.5, -125.7], [-27.5, -125.1]] },
  // 과학기술관 곡면 남쪽 테라스 밑 (building_overrides eave 테라스, 캠퍼스맵 14번 사진: 벽돌 기둥 뒤 1층 그늘): 잔디가 기둥 사이로 벽까지 들어가지 않게 벽에서 3m 띠
  { pts: [[-184.8, -238.95], [-184.11, -237.39], [-183.67, -235.87], [-183.17, -234.36], [-182.21, -233.02], [-180.44, -231.15], [-178.29, -229.13], [-175.94, -227.51], [-173.14, -226.06], [-169.97, -224.91], [-167.36, -224.33], [-165.21, -224.01],
    [-165.64, -221.09], [-167.9, -221.43], [-170.8, -222.07], [-174.33, -223.36], [-177.46, -224.97], [-180.15, -226.83], [-182.52, -229.06], [-184.49, -231.13], [-185.82, -233.0], [-186.49, -234.99], [-186.89, -236.38], [-187.49, -237.76]] },
];
// 캠퍼스 대로: 대학본부 앞 동문탑 동쪽(x -181.5, 동문탑 받침을 덮지 않게)에서 국제도시과학대학원 북쪽 순환로(x 160.5)까지 폭 8.2m 한 장 판석 띠와 양쪽 경계석
// (사용자 2026-12: "실제로는 아주 매끈하게 일정한 폭으로 이어지고 인도 색도 한결같다", "좌우 연석도 없고"). 가운데 선은 수치지형도
// 도로경계 양쪽 가(북쪽 숲 화단 남쪽 가, 남쪽 잔디 가)의 가운데를 고르게 이은 것 (폭 중앙값 8.1m, 7.5~9.0). 항공사진도 띠 안은 한 가지
// 밝은 판석에 가장자리가 곧다. 전에는 조각 다섯 장 + 띠 남쪽 가를 따라가는 OSM 선(폭 5m)이 겹쳐 판이 삐져나왔다 → OSM 선은 그리지 않는다
const BOULEVARD = { w: 8.2, mid: [[-181.5, -129.6], [-172, -129.6], [-160, -129.5], [-140, -128.3], [-120, -126.4], [-100, -124.8], [-80, -123.3], [-60, -122.3],
  [-40, -121.7], [-20, -121.5], [0, -121.7], [20, -122.1], [40, -122.6], [60, -123.1], [80, -123.6], [100, -124.1], [120, -124.6], [140, -125.0], [160.5, -125.4]] };
function boulevardBand(B) {
  const M = B.mid, c = [];
  for (let i = 0; i < M.length - 1; i++) { // Catmull-Rom, 약 10m 마다 (가로수 edgeTrees 가 8m 넘는 변마다 심는다)
    const p0 = M[Math.max(0, i - 1)], p1 = M[i], p2 = M[i + 1], p3 = M[Math.min(M.length - 1, i + 2)];
    const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 10));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      c.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  c.push(M[M.length - 1].slice());
  const h = B.w / 2, Lf = [], Rt = [];
  c.forEach((p, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    Lf.push([p[0] - dz / l * h, p[1] + dx / l * h]); Rt.push([p[0] + dz / l * h, p[1] - dx / l * h]);
  });
  // 양 끝 변은 가운데 점으로 반씩 (8m 안 되게: 끝 너머 길 위에 가로수를 심지 않는다)
  const pts = [...Lf, c[c.length - 1], ...Rt.reverse(), c[0]].map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]);
  const zAt = (x) => { for (let i = 1; i < c.length; i++) if (x <= c[i][0]) return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (x - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); return c[c.length - 1][1]; };
  return { pts, zAt };
}
// 넓힌 지도(청량리역, 회기역)에서 처음 나오는 길 종류: 게임이 아는 종류로 맞추거나 뺀다
const ROAD_ALIAS = { primary: 'secondary', primary_link: 'secondary_link', trunk: 'secondary', trunk_link: 'secondary_link', busway: 'service' };
const ROAD_DROP = new Set(['platform', 'services', 'construction', 'proposed', 'raceway', 'bus_stop', 'corridor', 'elevator']);
// 나무 없는 열린 잔디 (OSM 공원·숲 면 전체에 나무를 흩뿌리면 안 되는 곳)
// 자주터 가운데: V-World 항공사진 z19 에서 나무 갓은 둘레 줄(북쪽 z -105 ~ -94, 남쪽 z -82 ~ -72, 서쪽 x -86 ~ -74)뿐이고
// x -73 ~ -37, z -95 ~ -82.5 는 맨 잔디. 수치지형도 도로경계 …7274 가 둘레 네모 (x -86 ~ -34.5, z -102 ~ -68.4). 둘레 나무 갓이 넘어오는 만큼 2 ~ 3m 넓게
// 자주터 남쪽 면 (OSM 둘째 '자주터', 21세기관 북쪽): 항공사진은 북쪽 가 나무 줄(z -72 ~ -66)과 북동쪽 나무 갓(x -46 ~ -33, z -66 ~ -59),
// 동쪽 끝 나무(x -33 ~ -26)뿐이고 x -86 ~ -34, z -65 ~ -51 은 맨 잔디. z -51 남쪽은 21세기관 그림자라 그대로 둔다
// OSM 숲 면 밖인데 항공사진은 빽빽한 숲인 곳 (natural=wood 로 더해 숲 밀도로 나무를 심는다)
// 정보기술관 동쪽 비닐온실 너머: OSM 배봉산 숲(natural=wood) 서쪽 가가 (170.1, 35.4) → (215.1, 66.7) 곧은 대각선이라 그 남서쪽부터
// 캠퍼스 남쪽 경계(z 78 ~ 94)까지가 잔디에 나무 몇 그루였다. V-World 항공사진은 가건물·창고(x ≤ 180) 동쪽이 모두 나무 갓
const EXTRA_WOODS = [[[181.0, 43.0], [215.1, 66.7], [214.7, 77.6], [208.6, 77.5], [192.7, 83.7], [187.8, 85.8], [173.2, 93.1], [169.8, 94.7], [168.5, 94.5], [168.5, 66.5], [181.0, 66.0]]];
// 나무를 두지 않는 자리: 하늘못 동쪽 정원 가운데 무벽 지붕(OSM, x 213 ~ 217, z -107 ~ -102) 둘레 — 항공사진은 지붕 네모가 그대로 보이고 나무 갓이 없다
const NO_TREES = [[[210.5, -109.7], [219.4, -109.7], [219.4, -99.8], [210.5, -99.8]],
  // 시대인재관 서쪽 끝 동 서쪽·북서쪽 잔디: 사진의 침엽수와 다듬은 관목만 (rest.js SIDAE_WEST_TREES)
  [[88.6, -199.2], [93.2, -198.0], [93.1, -202.7], [93.3, -204.6], [95.7, -209.0], [97.5, -210.1], [97.5, -212.8], [99.0, -213.0], [97.6, -215.6], [92.8, -216.6], [85.8, -209.6], [86.0, -204.6]]];
// 큰 나무만 두지 않는 자리 (관목은 선다): 전농관 북쪽 벽과 북쪽 길 사이 띠 (x -268.5 ~ -242.5). 캠퍼스맵 1번 사진 1 (길에서 동쪽 계단탑 쪽):
// 띠에는 떨기나무와 담쟁이, 가는 어린 나무뿐이고 큰 나무 갓은 길 건너 북쪽에만 있다. 게임은 띠에 큰 나무 셋이 서서 벽을 가렸다
const NO_BIG_TREES = [[[-268.5, -64.0], [-242.5, -64.0], [-242.5, -69.8], [-268.5, -69.8]]];
// 하늘못 동쪽 정원 길 사이 화단: 잔디가 아니라 검은 덮개 흙에 낮은 풀포기와 작은 향나무 (서울시 미디어허브 2026-04 사진: 징검돌 길 양옆,
// V-World 항공사진: 길 그물 안쪽이 모두 짙은 흙빛). 둘레는 바깥 길 선(큰 길 ROAD_FIX pts, 서쪽 고리, 징검돌 길 남쪽 토막) — 길 띠가 가장자리를 덮는다
const POND_GARDEN_BED = [[211.6, -68.0], [219.4, -67.4], [221.0, -69.8], [221.3, -73.5], [221.2, -76.7], [220.0, -79.6], [219.8, -83.0], [223.0, -87.6],
  [224.5, -92.8], [224.2, -96.3], [223.4, -98.4], [221.9, -100.2], [220.4, -102.0], [218.3, -109.2], [217.2, -109.2], [212.1, -109.0], [209.3, -108.5],
  [207.8, -107.7], [206.6, -106.4], [205.2, -104.0], [204.4, -101.5], [204.0, -98.4], [204.0, -93.5], [205.5, -90.5], [207.4, -87.1], [207.5, -85.2],
  [207.5, -82.2], [211.5, -79.6]];
// 그 정원 남쪽 길(211.6,-68 → 219.4,-67.4)과 음악관 잔디 계단 위 둘레길(OSM steps) 사이 띠도 덮개 흙 화단: V-World 항공사진은 정원 화단과 같은
// 짙은 흙빛 (x 210 ~ 219, z -68 ~ -62, 서쪽 가 x 207.5 에 흰 점 줄 = 낮은 등), 위키미디어 '서울시립대 음악관.jpg'(2026-05, 남서쪽 아래 잔디에서) 왼쪽:
// 둘레길 너머 흙 화단에 낮은 풀포기, 그 뒤(북쪽)로 노란 꽃 핀 개나리 덩어리가 길게. 둘레는 길 선 (길 띠가 가장자리를 덮는다)
const POND_SOUTH_BED = [[211.6, -68.0], [219.4, -67.4], [219.5, -61.5], [216.6, -61.4], [214.3, -61.1], [211.0, -59.0], [209.7, -60.6], [209.8, -67.9]];
const POND_SOUTH_FORSYTHIA = [];
for (let x = 210.9; x <= 218.3; x += 1.25) {
  POND_SOUTH_FORSYTHIA.push({ sp: 'forsythia', x, z: -66.3, s: 0.95 }, { sp: 'forsythia', x: x + 0.6, z: -65.0, s: 0.85 });
}
// 그 화단의 철망 공 화분 둘 (사진: 징검돌 길 굽이 옆 화단에 허리 높이 하나, 더 안쪽에 하나). 자리는 사진으로 어림 [x, z, 반지름]
const POND_GARDEN_BALLS = [[210.6, -84.5, 0.5], [214.5, -96.0, 0.42]];
// 정원 큰 길 동쪽 수양벚나무 둘: V-World 항공사진(봄)에 흰 꽃 갓 두 무더기 (x 228 ~ 237, z -108 ~ -103 / x 235 ~ 241, z -99 ~ -94),
// 미디어허브 2026-04 정원 사진 오른쪽(밝은 길 너머)에도 흰 꽃 핀 수양벚나무
const POND_GARDEN_CHERRIES = [{ sp: 'wcherry', x: 232.5, z: -105.5, s: 1.0 }, { sp: 'wcherry', x: 238.0, z: -96.5, s: 0.9 }];
// 줄무늬 천막 차양 (V-World 항공사진: 긴 변을 따라 주황·흰·노랑·흰 띠, 띠 하나 2.6m 남짓 / 연파랑 칸과 짙은 이음 띠). 색은 눈으로 고름.
// at: 그 차양 지붕 안의 한 점. 휘경초 차양 주차장 둘, 남쪽 학교 마당 연파랑 아치 지붕, 북쪽 작은 천막
const ORANGE_TENT = [['#df8a52', 2.6], ['#ecebe6', 2.6], ['#e3c160', 2.6], ['#ecebe6', 2.6]];
const STRIPED_CANOPIES = [
  { at: [-105, -249], bands: ORANGE_TENT }, { at: [-105, -237], bands: ORANGE_TENT }, { at: [-146, -350], bands: ORANGE_TENT },
  { at: [13, 124], bands: [['#c2d2e0', 3.6], ['#53585c', 1.0]] },
];
const OPEN_LAWNS = [[[-75.5, -97.5], [-36.5, -98.0], [-36.5, -80.5], [-75.5, -80.0]],
  [[-86.0, -65.3], [-47.0, -65.5], [-46.0, -58.8], [-34.5, -58.5], [-34.5, -50.5], [-86.0, -50.5]]];

function fixRoads(data) {
  data.roads = data.roads.filter((r) => !ROAD_DROP.has(r.t));
  for (const r of data.roads) if (ROAD_ALIAS[r.t]) { r.osmT = r.t; r.t = ROAD_ALIAS[r.t]; }
  const near = (p, q, d = 1.5) => Math.hypot(p[0] - q[0], p[1] - q[1]) < d;
  for (const f of ROAD_FIX) {
    if (f.drop) {
      data.roads = data.roads.filter((r) => { const a = r.pts[0], b = r.pts[r.pts.length - 1]; return !((near(a, f.drop[0]) && near(b, f.drop[1])) || (near(a, f.drop[1]) && near(b, f.drop[0]))); });
      continue;
    }
    if (f.add) { // OSM 에 없는 길을 새로 낸다
      data.roads.push({ ...f.add, synthetic: true, pts: f.add.pts.map((p) => p.slice()) }); // t, w 와 noCars (달리는 차가 들어오지 않는 막다른 골목) 등
      continue;
    }
    if (f.seg) { // 긴 길의 한 토막: 두 꼭짓점과 그 사이를 pts 로 바꾼다 (다른 길과 만나는 꼭짓점은 그대로 두고 쓴다)
      for (const r of data.roads) {
        if (r.area) continue;
        const i = r.pts.findIndex((p) => near(p, f.seg[0])), j = r.pts.findIndex((p) => near(p, f.seg[1]));
        if (i < 0 || j < 0 || i === j) continue;
        const P = f.pts.map((p) => p.slice());
        if (i > j) P.reverse();
        r.pts.splice(Math.min(i, j), Math.abs(j - i) + 1, ...P);
      }
      continue;
    }
    if (f.ends) { // 두 끝점으로 찾은 길의 선(pts)이나 종류(t)를 바꾼다
      for (const r of data.roads) {
        const a = r.pts[0], b = r.pts[r.pts.length - 1];
        if (r.area || !((near(a, f.ends[0]) && near(b, f.ends[1])) || (near(a, f.ends[1]) && near(b, f.ends[0])))) continue;
        if (f.pts) r.pts = f.pts.map((p) => p.slice());
        if (f.t) { r.t = f.t; delete r.w; }
        if (f.w) r.w = f.w;
        if (f.sv) r.sv = f.sv;
        if (f.set) Object.assign(r, f.set);
      }
      continue;
    }
    for (const r of data.roads) for (const p of r.pts) {
      if (!f.near.some((q) => near(p, q))) continue;
      const dx = p[0] - f.arc.x, dz = p[1] - f.arc.z, L = Math.hypot(dx, dz) || 1;
      p[0] = f.arc.x + dx / L * f.arc.r; p[1] = f.arc.z + dz / L * f.arc.r;
    }
  }
  const BAND = boulevardBand(BOULEVARD);
  data.roads.push({ t: 'pedestrian', area: true, plaza: true, curb: true, edgeTrees: 9.5, edgeBenches: 18, name: '캠퍼스 대로', pts: BAND.pts }); // edgeBenches: 중앙로 벤치 (landscape.js 6-1)
  { // OSM 대로 선: 띠 동쪽 끝(순환로)부터 (-176.3, -127.7)까지는 걷는 길 그물에만 둔다 (판은 띠가 깐다).
    // 띠 남쪽 가를 따라가던 꼭짓점은 띠 가운데로 옮기고, 거기 붙은 보행로 끝도 같이 옮긴다 (끝이 띠 밖으로 삐져나와 벽돌 조각이 남았다).
    // 계단과 차도는 끝을 두고 숨은 짧은 선으로 잇는다
    const E = [163.2, -119.1], W = [-176.3, -127.7];
    const bi = data.roads.findIndex((r) => !r.area && r.t === 'pedestrian' && r.pts.some((p) => near(p, E)) && r.pts.some((p) => near(p, W)));
    if (bi >= 0) {
      const r = data.roads[bi], i = r.pts.findIndex((p) => near(p, E)), k = r.pts.findIndex((p) => near(p, W)), lo = Math.min(i, k), hi = Math.max(i, k);
      const mid = r.pts.slice(lo, hi + 1).map((p) => p.slice()), links = [];
      for (let j = 1; j < mid.length - 1; j++) {
        const V = mid[j], V2 = [V[0], +BAND.zAt(V[0]).toFixed(2)];
        for (const o of data.roads) {
          if (o === r || o.area) continue;
          for (const e of [0, o.pts.length - 1]) {
            if (!near(o.pts[e], V, 0.3)) continue;
            if (o.t === 'steps' || ['service', 'living_street', 'unclassified', 'residential', 'tertiary', 'secondary_link', 'secondary'].includes(o.t)) links.push({ t: 'footway', pts: [V.slice(), V2.slice()], hidden: true, underBand: true });
            else o.pts[e] = V2.slice();
          }
        }
        mid[j] = V2;
      }
      const full = r.pts.map((p) => p.slice()), parts = [{ ...r, pts: mid, hidden: true, underBand: true }, ...links];
      if (lo > 0) parts.push({ ...r, pts: r.pts.slice(0, lo + 1), mainLine: full });
      if (hi < r.pts.length - 1) parts.push({ ...r, pts: r.pts.slice(hi), mainLine: full });
      data.roads.splice(bi, 1, ...parts);
    }
  }
  for (const a of PLAZA_ADD) data.roads.push({ t: 'pedestrian', area: true, plaza: true, ...(a.sidewalk && { sidewalk: true }), ...(a.overRoad && { overRoad: true }), ...(a.paving && { paving: a.paving }), ...(a.edgeTrees && { edgeTrees: a.edgeTrees }), pts: a.pts.map((p) => p.slice()) });
  // 수치지형도 인도 면 (보도블록): 광장보다 낮은 층에 깔아 겹치는 곳은 광장이 보인다
  for (const pts of data.sidewalks || []) data.roads.push({ t: 'pedestrian', area: true, sidewalk: true, ...(SIDEWALK_BRICK.some(([x, z]) => pointInPoly(x, z, pts)) && { paving: 'brick' }), pts: pts.map((p) => p.slice()) });
  trimStepsAtRoads(data);
}

// 붉은 벽돌 보도인 수치지형도 인도 면 (그 안의 점 하나로 고른다). 청량리역 고가 북쪽 보도 두 조각: V-World 항공사진을 고가 선을 따라 펴 보면
// 차도 북쪽 보도 띠가 끝까지 붉은 벽돌 (역 동쪽은 판 가운데선에서 +10 ~ +12, 역 앞 굽이 너머 서쪽 내리막은 +4 ~ +7.5). 다른 동네 인도는 회색 보도블록 그대로
const SIDEWALK_BRICK = [[-793.7, 203.4], [-879.1, 152.0]];

// 계단이 차도 위로 들어가지 않게 (사용자 2026-12: "테니스장 출입구 계단이 도로를 가로막고 있을 리가 없다").
// OSM 계단 선의 끝이 차도 가운데에 찍힌 곳(차도에서 보도로 오르는 계단)은 차도 가장자리 + 30cm 에서 자른다.
const CAR_T = new Set(['service', 'living_street', 'unclassified', 'residential', 'tertiary', 'secondary_link', 'secondary']);
function trimStepsAtRoads(data) {
  // 길마다 반폭(h)과 h 만큼 넓힌 bbox 를 미리: 그 밖 점은 토막 bbox 검사에서 어차피 다 빠진다 (결과 같음). 예전엔 물을 때마다
  // 차도 천여 개의 토막을 다 훑어 불러오기 0.4초 남짓
  const cars = data.roads.filter((r) => CAR_T.has(r.t) && !r.area && r.pts.length > 1).map((r) => {
    const h = (roadW(r) || 4.6) / 2 + 0.3, xs = r.pts.map((p) => p[0]), zs = r.pts.map((p) => p[1]);
    return { r, h, x0: Math.min(...xs) - h, x1: Math.max(...xs) + h, z0: Math.min(...zs) - h, z1: Math.max(...zs) + h };
  });
  const inCar = (x, z) => cars.some(({ r, h, x0, x1, z0, z1 }) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return false;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i];
      if (Math.min(ax, bx) - h > x || Math.max(ax, bx) + h < x || Math.min(az, bz) - h > z || Math.max(az, bz) + h < z) continue;
      const ex = bx - ax, ez = bz - az, LL = ex * ex + ez * ez || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / LL));
      if (Math.hypot(x - ax - ex * t, z - az - ez * t) < h) return true;
    }
    return false;
  });
  for (const r of data.roads) {
    if (r.t !== 'steps' || r.area || r.pts.length < 2) continue;
    for (const end of [0, 1]) {
      const P = end ? r.pts.slice().reverse() : r.pts.slice(), [a, b] = P;
      if (!inCar(...a)) continue;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let t = 0;
      while (t < L && inCar(a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L)) t += 0.1;
      if (t > L - 0.8) continue; // 거의 다 차도 위: 손대지 않는다
      P[0] = [a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L];
      r.pts = end ? P.reverse() : P;
    }
  }
}

// 촘촘한 바닥 그림을 쓸 캠퍼스 둘레 사각형: 캠퍼스 경계에서 75m 여유, 5m 격자에 맞춰 지형 안으로
export function coreRect(data, terrain) {
  const b = polyBounds(data.campus), pad = 75, st = terrain.step;
  const sn = (v, f) => terrain.x0 + f((v - terrain.x0) / st) * st, snz = (v, f) => terrain.z0 + f((v - terrain.z0) / st) * st;
  const x0 = Math.max(terrain.x0, sn(b.minx - pad, Math.floor)), x1 = Math.min(terrain.x0 + terrain.w, sn(b.maxx + pad, Math.ceil));
  const z0 = Math.max(terrain.z0, snz(b.minz - pad, Math.floor)), z1 = Math.min(terrain.z0 + terrain.d, snz(b.maxz + pad, Math.ceil));
  return { x0, z0, w: x1 - x0, d: z1 - z0 };
}

// ------------------------------------------------------------ 전체 조립
export async function buildWorld(data, opts, progress) {
  const RV = openRevisit(opts); // 다시 찾을 때 빠르게: 담아 둔 무거운 셈 결과 (revisit.js)
  const terrain = new Terrain(data.terrain);
  const scene = new THREE.Group();
  fixRoads(data);
  planLanes(data); // 큰길 차로: 오가는 차도를 따로 그린 짝, 차로 수와 폭, 우측통행 방향 (lanes.js)
  const GP = planGates(data); // 정문 진입로 (섬, 왕복 2차로) 와 차량 출입 통제기
  // 지하 차도 (OSM tunnel): 땅 위에 그리지 않고 달리는 차만 지나간다 (대운동장 밑 주차장 통로 등)
  data.tunnels = data.roads.filter((r) => r.tn && CAR_T.has(r.t));
  data.roads = data.roads.filter((r) => !(r.tn && CAR_T.has(r.t)));
  const BSP = planBusStops(data); // 버스 정류장 자리 (busstops.js, 차로 폭이 정해진 뒤)
  const PLP = planPoles(data); // 후문 골목 전신주 자리 (poles.js, 차로 폭이 정해진 뒤)
  const GAR = planGarage(data); // 지하 주차장 경사로 세 곳 (대운동장 밑 둘, 시대융합관 서쪽) (경사로로 들어가는 길 끝 모으기)
  addTowerIsland(data); // 시립대학교탑이 서는 진입로 가운데 섬
  planLots(data); // 캠퍼스 주차장 칸 줄과 통로 (항공사진에서 잰 줄, lots.js)
  // 덮인 선로(OSM covered=yes, cov)가 주차장 면 아래를 지나는 곳 (청량리역 차량기지 위 띠 주차장): 판 아래라 보이지 않으니 그 토막은 그리지 않는다
  {
    const parks = data.areas.filter((a) => a.t === 'amenity=parking');
    const inPark = (x, z) => parks.some((a) => pointInPoly(x, z, a.pts));
    data.rails = (data.rails || []).flatMap((r) => (r.cov ? runsOutside(r.pts, inPark).map((pts) => ({ ...r, pts })) : [r]));
  }
  planHqJunction(data); // 대학본부 남서쪽 갈림목: 쐐기 잔디 섬을 아스팔트 마당으로, 북쪽 끝 둥근 경계석 머리 (hqplaza.js)
  const MP = prepMusic(data); // 음악관: 아래층 윤곽(로비만큼 파냄)과 문 자리

  // 물(하늘못 등): 지형을 파고 수면을 놓는다
  const waters = [];
  for (const a of data.areas) {
    if (a.t !== 'natural=water') continue;
    const level = Math.min(...a.pts.map(([x, z]) => terrain.heightAt(x, z))) - 0.35;
    terrain.carve(a.pts, level);
    waters.push({ ...a, level });
  }
  // 건물 터와 대운동장: 바닥을 평평하게 다진다
  planCourts(data, terrain); // 테니스장 단 높이는 다지기 전 땅으로
  prepLevels(data); // 높은 마당 위 건물의 1층 바닥 (levels.js)
  const BG = gradeBaebong(terrain); // 배봉관 마당을 분수대 물길 높이 한 단으로 (fountain.js)
  gradeSites(data, terrain, waters);
  gradeBaebongEast(terrain, BG);
  gradeLots(terrain, data); // 건물 터 다지기가 올린 주차장 가 격자점, 주차장 면 안을 평면으로 (lots.js)
  for (const a of data.areas) if (a.level !== undefined) terrain.clampBelow(a.pts, a.level - 0.15);
  const MR = smoothMainRoad(data, terrain); // 정문 큰길 고르기
  gradeRoads(data, terrain); // 캠퍼스 차도 가로 기울기 없애기
  raiseLots(terrain); // 주차장 면 밖에 걸친 칸 뒤끝 격자점 (lots.js raise)
  cutRoads(terrain); // 법학관 구름다리 밑 깎인 길과 북쪽 잔디 비탈, 법학관 앞마당 (roadcut.js)
  gradeMiraePlaza(data, terrain); // 미래관 앞 세모 광장을 인도 높이로, 1층 바닥은 그 위 계단 높이
  const WLP = planWells(data, terrain); // 미래관 동쪽 선큰 마당과 남동 계단 (옆 격자점, 마당 바닥까지 내릴 건물 벽)
  const HQP = gradeHqPlaza(data, terrain); // 대학본부 앞 광장을 올리고 남쪽 큰 계단 자리 (hqplaza.js)
  const FTP = planFountain(data, terrain); // 배봉관 앞 분수대: 계단 밑 땅을 대로 높이로, 벽돌 광장 면
  for (const P of EXTRA_WOODS) data.areas.push({ t: 'natural=wood', pts: P.map((q) => q.slice()), synthetic: true });
  data.areas.push({ t: 'area:mulch', pts: POND_GARDEN_BED.map((q) => q.slice()), campus: true });
  data.areas.push({ t: 'area:mulch', pts: POND_SOUTH_BED.map((q) => q.slice()), campus: true });
  const RSP = planRest(data); // 자주터 퍼걸러(OSM 지붕을 판 대신), 학생회관 앞 공터 분수 자리 (rest.js)
  for (const G of RSP.grades || []) { const hs = G.pts.map(([x, z]) => terrain.heightAt(x, z)).sort((a, b) => a - b), n = hs.length; terrain.grade(G.pts, (hs[(n - 1) >> 1] + hs[n >> 1]) / 2, G.blend); } // 쉼터 데크 터 (rest.js): 모퉁이 높이 가운데 값
  progress(0.4); await tick(); // 진행 % 는 걸리는 시간에 맞춰 나눔 (2026-12-11 개발 서버에서 잰 것, 전체 22초 남짓)
  const LVP = gradeLevels(data, terrain); // 옹벽으로 나뉜 마당 높이와 그 사이 계단 (정보기술관 앞, 21세기관 안뜰)
  for (const w of waters) terrain.carve(w.pts, w.level); // 큰길 고르기가 못 서쪽 가를 다시 올리지 않게
  const ST = planStadium(data, terrain);
  siteHeights(data, terrain);
  planBridges(data, terrain, waters);
  const DKP = planDecks(data, terrain); // 차도 다리 (전농로 경원선 위 등): 보행 다리 대신 차도 판 (decks.js)
  const RP = planRails(data, terrain); // 선로 둘레 땅 고르기 (지형 메시 전에)
  const MLP = planMusicLawn(MP, terrain, waters.find((w) => w.name === '하늘못')?.level ?? null); // 음악관 앞 잔디 계단과 하늘못 물가 나무 데크 자리 (단·데크 밑 땅 낮추기)
  const SKP = planSunken(data, terrain); // 시대융합관 앞 선큰 광장, 잔디 단 (앞마당 기울이기, 옛 길 빼기)
  const TRP = planTerraces(data, terrain); // 수치지형도 광장 계단 (아래쪽 땅 낮추기)
  progress(0.47, '지형을 다지는 중…');
  await tick();

  // 지형 메시: 캠퍼스 둘레 사각형(core)은 촘촘한 바닥 그림, 나머지 넓힌 동네(outer)는 거친 그림.
  // 위치와 법선은 전체 격자 하나를 같이 써서 두 메시 경계에 이음매가 없다
  const { nx, nz, step, x0, z0 } = terrain;
  const core = coreRect(data, terrain);
  const ci0 = Math.round((core.x0 - x0) / step), ci1 = Math.round((core.x0 + core.w - x0) / step);
  const cj0 = Math.round((core.z0 - z0) / step), cj1 = Math.round((core.z0 + core.d - z0) / step);
  const pos = new Float32Array(nx * nz * 3), uvAll = new Float32Array(nx * nz * 2), uvCore = new Float32Array(nx * nz * 2);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    pos[k * 3] = x0 + i * step; pos[k * 3 + 1] = terrain.h[k]; pos[k * 3 + 2] = z0 + j * step;
    uvAll[k * 2] = i / (nx - 1); uvAll[k * 2 + 1] = 1 - j / (nz - 1);
    uvCore[k * 2] = (i - ci0) / (ci1 - ci0); uvCore[k * 2 + 1] = 1 - (j - cj0) / (cj1 - cj0);
  }
  const idxCore = [], idxOuter = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    (i >= ci0 && i < ci1 && j >= cj0 && j < cj1 ? idxCore : idxOuter).push(a, c, b, b, c, d);
  }
  const full = new THREE.BufferGeometry();
  full.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  full.setIndex(new THREE.BufferAttribute(new Uint32Array([...idxCore, ...idxOuter]), 1));
  full.computeVertexNormals();
  const terrainGeo = (uv, idx) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', full.attributes.position); g.setAttribute('normal', full.attributes.normal);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    return g;
  };
  const tgCore = terrainGeo(uvCore, idxCore), tgOuter = idxOuter.length ? terrainGeo(uvAll, idxOuter) : null;
  const groundHeights = terrain.h.slice(); // 그린 지형 높이 (바닥 겹침 검사가 쓴다)
  sunkenHeights(SKP, terrain); // 이제부터 선큰 광장 안 높이는 광장 바닥 (지형 메시는 그 자리를 그리지 않는다)
  garageHeights(GAR, terrain); // 지하 주차장 경사로 안 높이는 경사로 바닥 (지형 메시는 그 자리를 그리지 않는다)
  wellHeights(WLP, terrain); // 미래관 동쪽 선큰 마당 안 높이는 계단 단, 마당 바닥

  progress(0.48, '건물을 세우는 중…');
  await tick();
  const SGP = planSigns(data); // 동네 가게 간판 자리 (가게 든 건물은 1층을 상가 외관으로)
  const B = buildBuildings(data, terrain, opts);
  B.group.name = '건물'; scene.add(B.group);
  const SG = buildSigns(SGP, (b) => { const st = styleOf(b); return b.floor || (st === 'glass' ? 3.8 : FACADES[st].floor) || 3.8; }, opts);
  SG.group.name = '간판'; scene.add(SG.group);
  const MU = buildMusic(MP, terrain, opts); MU.name = '음악관'; scene.add(MU);
  const grid = new Grid(24);
  for (const c of B.colliders) grid.add(c, c);
  for (const w of waters) {
    const b = polyBounds(w.pts);
    const c = { pts: w.pts, ...b, top: w.level + 0.5, level: w.level, name: w.name, water: true };
    B.colliders.push(c); grid.add(c, b);
  }
  // 바깥 계단 (100주년기념관 동쪽): 위 끝은 건물 받침(OSM 원래 건물) 지붕 높이. 옆벽과 데크 난간은 얇은 충돌체
  const roofTop = (name) => { let t = Infinity; for (const c of B.colliders) if (c.name === name && c.id > 0) t = Math.min(t, c.top); return t; };
  const OSP = planOutStairs(data, terrain, roofTop);
  const OS = buildOutStairs(OSP, terrain, opts);
  OS.group.name = '바깥계단'; scene.add(OS.group);
  for (const c of OS.colliders) { B.colliders.push(c); grid.add(c, c); }
  // 회기역 1·2번 출구 에스컬레이터와 계단 (escalator.js)
  const ES = buildEscalators(terrain, opts);
  ES.group.name = '회기역 출구'; scene.add(ES.group);
  for (const c of ES.colliders) { B.colliders.push(c); grid.add(c, c); }
  // 회기역 파전골목 들머리 문 (alleygate.js)
  const AG = buildAlleyGates(terrain, opts);
  AG.group.name = '골목 문'; scene.add(AG.group);
  for (const c of AG.colliders) { B.colliders.push(c); grid.add(c, c); }
  const isBlocked = (x, z, pad = 0) => {
    for (const c of grid.query(x, z, pad)) {
      if (x < c.minx - pad || x > c.maxx + pad || z < c.minz - pad || z > c.maxz + pad) continue;
      if (pointInPoly(x, z, c.pts)) return c;
      if (pad > 0 && closestOnPoly(x, z, c.pts).d < pad) return c;
    }
    return null;
  };
  // 출입구 자리: 앞마당과 이어지는 보도를 길 목록에 더해 바닥 그림, 띠, 나무 자리에 함께 쓴다
  const EP = planEntrances(data, terrain, ((inC) => (x, z, r) => isBlocked(x, z, r) || inC(x, z))(courtAt(WLP))); // 웰니스센터 선큰 마당을 바라보는 벽에는 문을 두지 않는다
  const parkLots = data.areas.filter((a) => a.t === 'amenity=parking');
  data.roads.push(...entranceWalks(EP.list, EP.walk, isBlocked, (x, z) => parkLots.some((a) => pointInPoly(x, z, a.pts))));
  progress(0.58, '길을 까는 중…');
  await tick();

  const G = paintGround(data, core, opts.groundSize);
  const groundCanvas = G.canvas;
  const paver = new THREE.CanvasTexture(paverPattern());
  paver.wrapS = paver.wrapT = THREE.RepeatWrapping;
  paver.anisotropy = opts.anisotropy;
  const detail = new THREE.CanvasTexture(noiseCanvas(128, 3, 70));
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  // 지형을 그리지 않는 사각형 (선큰 광장, 지하 주차장 경사로, 옹벽 마당 가장자리): 원점, 방향, u0 u1 v0 v1. 셰이더는 NH 개까지
  const HOLES = [];
  if (SKP) { const h = sunkenHoleUniforms(SKP); HOLES.push({ o: [h.uHoleO.value.x, h.uHoleO.value.y], t: [h.uHoleT.value.x, h.uHoleT.value.y], r: h.uHoleR.value.toArray() }); }
  HOLES.push(...garageHoles(GAR));
  HOLES.push(...wellHoles(WLP)); // 미래관 동쪽 선큰 마당 (lightwell.js)
  HOLES.push(...LVP.holes); // 옹벽 마당에서 바깥이 더 높은 가장자리 띠 (levels.js)
  const NH = 48; // 2026-12-08 자주터 북서 계단 위 띠로 27개, 온실 세 단으로 40개 남짓. 구멍 하나에 vec4 둘이라 96 벡터 (전 32개 x 셋과 같다; WebGL2 는 조각 셰이더 uniform 벡터 224 넘게 보장)
  if (HOLES.length > NH) console.warn('지형 구멍이 셰이더 한도보다 많다', HOLES.length);
  const HOLE_U = { uHoleA: { value: [] }, uHoleR: { value: [] } }; // A: 원점 xy + 방향 zw (구멍 하나에 uniform 벡터 둘)
  for (let i = 0; i < NH; i++) {
    const h = HOLES[i] || { o: [0, 0], t: [1, 0], r: [1, 0, 1, 0] };
    HOLE_U.uHoleA.value.push(new THREE.Vector4(h.o[0], h.o[1], h.t[0], h.t[1])); HOLE_U.uHoleR.value.push(new THREE.Vector4(...h.r));
  }
  // noHoles: 지형 구멍을 뚫지 않는 땅 재질 (levels.js groundTop 마당 윗면: 구멍 띠 위를 덮는다). 바닥 그림 텍스처는 G 하나에 한 벌
  const groundMaterial = (G, noHoles = false) => {
  if (!G.tex) {
    G.tex = new THREE.CanvasTexture(G.canvas);
    G.tex.colorSpace = THREE.SRGBColorSpace;
    G.tex.anisotropy = opts.anisotropy;
    G.maskTex = new THREE.CanvasTexture(G.mask);
    G.texs.push(G.tex, G.maskTex);
  }
  const groundTex = G.tex, maskTex = G.maskTex;
  const groundMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.96, metalness: 0 });
  groundMat.customProgramCacheKey = () => (noHoles ? 'ground-noholes' : 'ground'); // 같은 onBeforeCompile 글이라 셰이더를 같이 쓰지 않게
  groundMat.onBeforeCompile = (sh) => {
    sh.uniforms.detailMap = { value: detail };
    sh.uniforms.maskMap = { value: maskTex };
    sh.uniforms.paverMap = { value: paver };
    sh.uniforms.uGrass = SEASON_U.uGrass;
    sh.uniforms.uSnow = SEASON_U.uSnow;
    Object.assign(sh.uniforms, HOLE_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDetailUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvDetailUv = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D detailMap; uniform sampler2D maskMap; uniform sampler2D paverMap; uniform vec3 uGrass; uniform float uSnow; varying vec2 vDetailUv; uniform vec4 uHoleA[' + NH + ']; uniform vec4 uHoleR[' + NH + '];')
      .replace('#include <map_fragment>', `for (int k = 0; k < ${noHoles ? 0 : NH}; k++) { vec2 hd = vDetailUv - uHoleA[k].xy; float hu = dot(hd, uHoleA[k].zw), hv = dot(hd, vec2(-uHoleA[k].w, uHoleA[k].z));
  if (hu > uHoleR[k].x && hu < uHoleR[k].y && hv > uHoleR[k].z && hv < uHoleR[k].w) discard; } // 선큰 광장, 지하 주차장 경사로 자리
#include <map_fragment>
vec3 mk = texture2D(maskMap, vMapUv).rgb;
vec3 pv = texture2D(paverMap, vDetailUv / 1.2).rgb;
float paved = clamp(mk.r + mk.g + mk.b, 0.0, 1.0);
float pat = mk.r * mix(1.0, pv.r / 0.5, 0.6) + mk.g * mix(1.0, pv.g / 0.5, 0.6) + mk.b * mix(1.0, pv.b / 0.44, 0.5) + (1.0 - paved);
float dn = texture2D(detailMap, vDetailUv * 0.35).r * 0.6 + texture2D(detailMap, vDetailUv * 0.08).r * 0.4;
float greenish = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * 9.0, 0.0, 1.0);
diffuseColor.rgb *= pat * mix(0.93 + dn * 0.14, 0.78 + dn * 0.44, greenish * (1.0 - paved));
diffuseColor.rgb *= mix(vec3(1.0), uGrass, greenish * (1.0 - paved));
float snowK = uSnow * (1.0 - paved * 0.75) * smoothstep(0.25, 0.75, dn + 0.35 * uSnow);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.92, 0.95) * (0.94 + dn * 0.1), snowK);`);
  };
  return groundMat;
  };
  const ground = new THREE.Mesh(tgCore, groundMaterial(G));
  ground.receiveShadow = opts.shadows; ground.userData.terrain = true;
  scene.add(ground);
  if (tgOuter) {
    const GO = paintGround(data, { x0, z0, w: terrain.w, d: terrain.d }, opts.groundSize / 2);
    const outer = new THREE.Mesh(tgOuter, groundMaterial(GO));
    outer.receiveShadow = opts.shadows; outer.userData.terrain = true;
    scene.add(outer);
  }
  scene.add(terrainSkirt(terrain));
  const inCampus = (pts) => { const m = pts[Math.floor(pts.length / 2)]; return pointInPoly(m[0], m[1], data.campus); };
  const lawnKeep = [...LVP.keep, ...(MLP ? [MLP.keep] : []), ...(MLP?.pond ? [MLP.pond.keep] : []), ...(SKP ? SKP.keep : []), ...(TRP ? TRP.map((t) => t.keep) : []), ...HQP.keep, ...GAR.keep, ...WLP.keep, ...(FTP ? FTP.keep : []), ...RSP.keep]; // 잔디 단, 선큰, 광장 계단, 지하 주차장 경사로 (틈 메우기가 건드리지 않는다)
  const keepOut = [...lawnKeep, ...(GP ? GP.keep : []), ...OSP.flatMap((t) => t.keep), ...rockBankKeep(data), ...OPEN_LAWNS, ...NO_TREES, ...STU_KEEP, ...MAP_BOARD_KEEP, ...BANNER_KEEP, ...BSP.keep, ...PLP.keep]; // 나무, 관목을 두지 않는 자리
  const DK = buildDecks(DKP, terrain, opts);
  DK.group.name = '차도 다리'; scene.add(DK.group);
  progress(0.66); await tick(); // 길 짓기(buildPaths)가 이 단계의 절반 넘게 걸린다
  for (const c of DK.walls) { B.colliders.push(c); grid.add(c, c); }
  const paths = buildPaths(data, terrain, opts, { paver, detail, inCampus, snowU: SEASON_U.uSnow, isBlocked, entrances: EP.list, keepOut: lawnKeep, holes: [...GAR.holes, ...LVP.pathHoles, ...WLP.holes, ...RSP.holes], deckAt: DK.at, revisit: RV });
  paths.group.name = '길'; scene.add(paths.group);
  progress(0.84); await tick();
  const TAC = buildTactile(paths.zebra || [], terrain, { walkOn: paths.walkOn, carOn: paths.carOn, snowU: SEASON_U.uSnow }, opts); // 횡단보도 진입부 점자블록
  TAC.group.name = '점자블록'; scene.add(TAC.group);
  const RBT = buildRoadBits(paths.zebra || [], data, terrain, { snowU: SEASON_U.uSnow }, opts); // 과속방지턱·볼라드 (OSM)
  RBT.group.name = '과속방지턱·볼라드'; scene.add(RBT.group);
  const FN = buildFences(terrain, opts); // 길가 울타리·난간 (카카오 로드뷰 2026-07), 얇은 벽 충돌체
  FN.group.name = '길가 울타리'; scene.add(FN.group);
  for (const c of FN.walls) { B.colliders.push(c); grid.add(c, c); }
  const MB = buildMapBoards(data, terrain, opts); // 캠퍼스 종합안내도 (정문, 후문)
  MB.group.name = '종합안내도'; scene.add(MB.group);
  const BS = buildBusStops(BSP, terrain, opts); // 버스 정류장 기둥, 벤치, 쉘터 (OSM)
  BS.group.name = '버스 정류장'; scene.add(BS.group);
  const PL = buildPoles(PLP, terrain, opts); // 후문 골목 전신주와 전선 (OSM)
  PL.group.name = '전신주'; scene.add(PL.group);
  paths.walkOn = paths.carOn = null; // 보도·차도 격자(합쳐 50MB 남짓)를 붙잡지 않게 (휴대폰 메모리)
  const K = buildCourts(data, terrain, opts);
  K.group.name = '코트'; scene.add(K.group);
  const SD = ST ? buildStadium(ST, terrain, opts) : { group: new THREE.Group(), colliders: [], surfaces: [] };
  SD.group.name = '운동장'; scene.add(SD.group);
  const V = buildCars([...paths.stalls, ...STREET_PARK, ...LOOSE_CARS], terrain, { ...opts, heightAt: ((M) => (x, z) => DK.at(x, z) ?? M(x, z))(meshHeight(terrain)) }); // 판 위 칸 (청량리역 동쪽 진입로)의 차가 판 밑 땅에 섰다
  V.group.name = '차'; scene.add(V.group);
  const BUS = buildDepotBuses(terrain, opts); // 버스 차고지의 버스 두 대 (buses.js)
  BUS.group.name = '버스'; scene.add(BUS.group);
  for (const c of BUS.colliders) { B.colliders.push(c); grid.add(c, c); }
  const E = buildEntrances(EP.list, terrain, opts);
  E.group.name = '출입구'; scene.add(E.group);
  const GT = buildGates(GP, terrain, opts);
  GT.group.name = '통제기'; scene.add(GT.group);
  // 보행 다리 (하늘못 나무 다리 등): 판은 걸을 수 있는 면, 난간은 얇은 충돌체
  const BR = buildBridges(data, terrain, waters, opts);
  BR.group.name = '다리'; scene.add(BR.group);
  for (const c of BR.walls) { B.colliders.push(c); grid.add(c, c); }
  // 철도: 선로, 승강장(단은 충돌체), 전차선
  const RL = buildRails(RP, data, terrain, { ...opts, deckBottom: DK.bottomAt });
  RL.group.name = '철도'; scene.add(RL.group);
  for (const c of RL.colliders) { B.colliders.push(c); grid.add(c, c); }
  // 음악관 앞 잔디 계단 (판은 걸을 수 있는 면)
  const ML = buildMusicLawn(MLP, terrain, { ...opts, grassU: SEASON_U.uGrass, snowU: SEASON_U.uSnow });
  ML.group.name = '음악관잔디'; scene.add(ML.group);
  // 시대융합관 앞 선큰 광장 (바닥, 계단, 잔디 단은 걸을 수 있는 면, 옹벽과 난간은 충돌체)
  const SK = buildSunken(SKP, terrain, { ...opts, grassU: SEASON_U.uGrass, snowU: SEASON_U.uSnow });
  SK.group.name = '선큰광장'; scene.add(SK.group);
  for (const c of SK.colliders) { B.colliders.push(c); grid.add(c, c); }
  // 광장 계단 (전농관 광장 남쪽 끝 등)
  const TR = buildTerraces(TRP, opts);
  TR.group.name = '광장계단'; scene.add(TR.group);
  // 대학본부 앞 큰 계단과 양옆 화단
  const HQ = buildHqPlaza(HQP, terrain, opts);
  HQ.group.name = '대학본부계단'; scene.add(HQ.group);
  for (const c of HQ.colliders) { B.colliders.push(c); grid.add(c, c); }
  // 옹벽 마당과 계단 (levels.js)
  const LV = buildLevels(LVP, terrain, opts);
  LV.group.name = '마당과계단'; scene.add(LV.group);
  progress(0.9); await tick();
  if (LV.groundSlabs?.length) { // 땅 그림 윗면 마당 (온실 단): 바닥 그림과 같은 uv (core 사각형), 지형 구멍 띠 위를 덮는다
    const g = mergeGeometries(LV.groundSlabs), P = g.attributes.position, uv = new Float32Array(P.count * 2);
    const ux = x0 + ci0 * step, uw = (ci1 - ci0) * step, vz = z0 + cj0 * step, vd = (cj1 - cj0) * step;
    for (let k = 0; k < P.count; k++) { uv[k * 2] = (P.getX(k) - ux) / uw; uv[k * 2 + 1] = 1 - (P.getZ(k) - vz) / vd; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, groundMaterial(G, true));
    m.name = '땅 윗면 마당'; m.receiveShadow = opts.shadows; LV.group.add(m);
  }
  for (const c of LV.colliders) { B.colliders.push(c); grid.add(c, c); }
  // 배봉관 앞 분수대 (물길, 수반, 떨어지는 물, 양옆 계단)
  const FT = buildFountain(FTP, terrain, opts);
  FT.group.name = '배봉관분수대'; scene.add(FT.group);
  for (const c of FT.colliders) { B.colliders.push(c); grid.add(c, c); }
  // 쉼터: 자주터 퍼걸러와 탁자, 학생회관 앞 공터 분수와 벤치
  const RS = buildRest(data, terrain, { ...opts, grassU: SEASON_U.uGrass, snowU: SEASON_U.uSnow }); // grassU: 광장 잔디 계절 색
  RS.group.name = '쉼터'; scene.add(RS.group);
  for (const c of RS.colliders) { B.colliders.push(c); grid.add(c, c); }
  // 학생회관 서쪽 정문 회랑 (기둥, 바닥 단, 계단, 경사로, 금색 글씨, 이루매 조각상)과 동쪽 카페 테라스, 옥상 나무 데크
  const SH = buildStuHall(terrain, EP.list, opts);
  SH.group.name = '학생회관 회랑'; scene.add(SH.group);
  for (const c of SH.colliders) { B.colliders.push(c); grid.add(c, c); }
  // 현수막 게시대와 광장 현수막 줄 (지어낸 학교 행사 현수막)
  const BN = buildBanners(data, terrain, opts);
  BN.group.name = '현수막'; scene.add(BN.group);
  // 대운동장 밑 지하 주차장 경사로 (바닥, 옹벽, 지붕, 지하 입구)
  const GA = buildGarage(GAR, opts);
  GA.group.name = '지하주차장경사로'; scene.add(GA.group);
  for (const c of GA.colliders) { B.colliders.push(c); grid.add(c, c); }
  const WL = buildWells(WLP, opts); // 미래관 동쪽 선큰 마당 (바닥, 계단, 옹벽, 쇠 난간)
  WL.group.name = '선큰마당'; scene.add(WL.group);
  for (const c of WL.colliders) { B.colliders.push(c); grid.add(c, c); }
  const EM = buildEmblems(terrain, opts); // 정문, 시대융합관 앞 교표 조형물
  scene.add(EM.group);
  for (const c of EM.colliders) { B.colliders.push(c); grid.add(c, c); }
  const HT = buildHaetae(terrain, opts); // 박물관 현관 앞 돌 해태 한 쌍
  scene.add(HT.group);
  for (const c of HT.colliders) { B.colliders.push(c); grid.add(c, c); }
  const PS = buildParasols(terrain, opts); // 중앙도서관 남서쪽 정원 파란 파라솔
  scene.add(PS.group);
  for (const c of PS.colliders) { B.colliders.push(c); grid.add(c, c); }
  const RB = buildRockBanks(data, terrain, opts); // 자동화온실 앞 길가 돌 비탈
  scene.add(RB.group);
  for (const c of RB.colliders) { B.colliders.push(c); grid.add(c, c); }
  // 걸을 수 있는 면 (출입구 단과 계단, 다리, 잔디 계단)
  const surf = new Grid(12);
  for (const sf of [...E.surfaces, ...SD.surfaces, ...BR.surfaces, ...DK.surfaces, ...K.surfaces, ...ML.surfaces, ...SK.surfaces, ...TR.surfaces, ...OS.surfaces, ...ES.surfaces, ...HQ.surfaces, ...FT.surfaces, ...LV.surfaces, ...SH.surfaces, ...RBT.surfaces, ...(RS.surfaces || [])]) surf.add(sf, sf);
  // yRef: 지금 발 높이 (플레이어). 밑으로 길이 지나는 다리 판(over)은 발보다 1m 넘게 위면 딛지 않는다 — 판 밑 길을 걷는다.
  // yRef 없이 부르면(차, 사람 무리, 소품) over 판은 보지 않는다
  const groundAt = (x, z, yRef) => {
    let y = terrain.heightAt(x, z);
    for (const sf of surf.query(x, z, 0)) {
      const h = surfaceHeight(sf, x, z);
      if (sf.over && (yRef === undefined || h > yRef + 1.0)) continue;
      y = Math.max(y, h);
    }
    return y;
  };
  // 큰길 횡단보도 신호등 (signals.js): 달리는 차가 빨간불에 정지선 앞에서 선다
  const SIG = buildSignals(paths.signals || [], groundAt, opts);
  SIG.group.name = '신호등'; scene.add(SIG.group);
  // 달리는 차 (차도 그물, 오른쪽 차로)
  const TF = buildTraffic(data, { groundAt: (x, z) => groundAt(x, z) - RBT.carDrop(x, z), visibleAt: garageVisible(GAR), signals: paths.signals || [] }, opts); // 과속방지턱 위: roadbits.js
  TF.group.name = '달리는 차'; scene.add(TF.group);
  progress(0.92, '나무를 심는 중…');
  await tick();

  await paths.gapsReady; // 틈 메움 칸 (길 깔기 일꾼이 셈하면 여기서 받는다)
  const L = buildLandscape(data, terrain, isBlocked, { ...opts, revisit: RV, snowU: SEASON_U.uSnow, entrances: EP.list, waters, keepOut, gapCells: paths.gapCells, fillets: paths.fillets, fixedTrees: [...RSP.trees, ...LOT_TREES, ...STREET_TREES, ...POND_GARDEN_CHERRIES, ...POND_SOUTH_FORSYTHIA], fixedLamps: RSP.lamps, beds: [POND_GARDEN_BED, POND_SOUTH_BED], wireBalls: POND_GARDEN_BALLS, noTree: [...(MLP ? [MLP.noTree] : []), ...NO_BIG_TREES, ...(RSP.noTree || [])], noBench: RSP.noBench, pondSkip: MLP?.pond ? [MLP.pond.keep] : [] });
  L.group.name = '조경'; scene.add(L.group);
  // 길, 광장 포장은 지형 그물 위 1~9cm 에 그린다 (paths.js LIFT). 그려진 그물은 5m 칸을 세모 둘로 나눈 면이라
  // 높이 함수(네 귀 쌍선형)보다 칸 가운데서 몇 cm 높을 수 있다. 자전거 바퀴가 묻히지 않게 그 차이와 포장 두께만큼 올린다
  // (계단, 단 위는 그 면 그대로, 경사로 구멍 안은 경사로 바닥 그대로)
  const MHg = meshHeight(terrain), holeG = ((a, b) => (x, z) => a(x, z) || b(x, z))(garageHoleAt(GAR), wellHoleAt(WLP));
  const paveLift = (x, z) => {
    if (groundAt(x, z) > terrain.heightAt(x, z) + 0.01) return 0.01;
    const d = holeG(x, z) ? 0 : Math.max(0, MHg(x, z) - terrain.heightAt(x, z));
    return d + (L.roadMask.on(x, z, 0, true) ? 0.08 : 0.05);
  };
  // 가로등, 안내판, 상징물은 작은 네모 충돌체: 부딪히되 낮으면 카메라를 당기지 않는다
  for (const p of [...L.colliders, ...E.colliders, ...K.colliders, ...V.colliders, ...SD.colliders, ...ML.colliders, ...(MU.userData.colliders || []), ...SK.props, ...GT.colliders, ...HQ.props, ...RS.props, ...SH.props, ...BN.props, ...SIG.colliders, ...RBT.props, ...MB.props, ...BS.props, ...PL.props]) {
    const r = p.r, pts = [[p.x - r, p.z - r], [p.x + r, p.z - r], [p.x + r, p.z + r], [p.x - r, p.z + r]];
    // noJump: 높이(h)를 안 적었거나(카메라를 당기지 않게 낮게 둔 가로등 등) 가는 기둥은 실제로 더 높아 점프로 넘지 못한다 (player.js jumpTop)
    const c = { pts, minx: p.x - r, maxx: p.x + r, minz: p.z - r, maxz: p.z + r, top: terrain.heightAt(p.x, p.z) + (p.h ?? 0.3), prop: true, noJump: p.h == null || r <= 0.2 };
    B.colliders.push(c); grid.add(c, c);
  }

  // 수면
  const waterMat = new THREE.MeshStandardMaterial({ color: '#3f5f55', roughness: 0.06, metalness: 0.3, transparent: true, opacity: 0.9 });
  for (const w of waters) {
    const shape = new THREE.Shape(w.pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, waterMat);
    m.position.y = w.level;
    m.receiveShadow = opts.shadows; m.name = '물'; m.userData.noGroundCheck = true; // 물가는 일부러 땅에 묻는다
    scene.add(m);
  }
  progress(0.97, '마무리하는 중…');

  // 장소 이름 (면)
  const areaLabels = [];
  for (const a of data.areas) {
    if (!a.name || !(a.campus || a.t === 'leisure=park')) continue;
    if (areaLabels.some((l) => l.name === a.name)) continue;
    areaLabels.push({ name: a.name, x: a.c[0], y: terrain.heightAt(a.c[0], a.c[1]) + 4, z: a.c[1], kind: 'area' });
  }

  await paintReady(); // 담쟁이·건물 외관·바닥 그림은 그림 일꾼이 그린다 (paintjobs.js)
  await paths.ready; // 길 세모는 길 깔기 일꾼이 그동안 쌓는다 (paths.js): 첫 화면 전에 다 받는다
  // 건물 묶음(물체 2,400여 개)은 지은 뒤 움직이지 않는다 (밖으로 내주는 것은 묶음·부딪힘 상자·이름표뿐, 이름으로 찾는 벽화도 보이기만 바꾼다).
  // 자리 행렬을 지금 한 번 셈해 두고 프레임마다 다시 셈하지 않는다. 세상 묶음과 장면은 늘 제자리(단위 행렬)라 지금 셈한 값이 프레임마다
  // 셈하던 값과 같다. 건물 안 것을 나중에 옮기려면 그 물체의 matrixAutoUpdate, matrixWorldAutoUpdate 를 다시 켜야 한다
  B.group.updateMatrixWorld(true);
  B.group.traverse((o) => { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; });
  // 그림자 그리기: 인스턴스 메시(나무, 차, 기둥 …)와 보통 메시가 three 의 깊이 재질 하나를 같이 쓰면, 장면 차례대로 그리다 둘이
  // 바뀔 때마다 셰이더를 다시 고른다 (프레임마다 40번 남짓). 인스턴스 메시에는 깊이 재질을 따로 준다: three 안의 것과 같은
  // new MeshDepthMaterial() 이고, 그릴 때마다 three 가 같은 값(면, 그림, 알파 기준 …)을 넣는다. three 가 재질마다 깊이 재질을
  // 따로 만드는 경우(그림·알파 기준, 변위, 잘라내기)는 재질마다 하나씩. 인스턴스 색이 있고 없음도 셰이더가 달라 따로
  const instDepth = new Map();
  scene.traverse((o) => {
    if (!o.isInstancedMesh || !o.castShadow || o.customDepthMaterial || Array.isArray(o.material)) return;
    const m = o.material, own = (m.clipShadows && m.clippingPlanes?.length) || (m.displacementMap && m.displacementScale !== 0) || (m.alphaMap && m.alphaTest > 0) || (m.map && m.alphaTest > 0) || m.alphaToCoverage;
    const k = (own ? m.uuid : '') + '|' + (o.instanceColor !== null) + (o.morphTexture != null);
    if (!instDepth.has(k)) instDepth.set(k, new THREE.MeshDepthMaterial());
    o.customDepthMaterial = instDepth.get(k);
  });
  let lastT = 0;
  return {
    scene, terrain, grid, colliders: B.colliders, isBlocked, waters, signSpots: SG.spots, // signSpots: 가게 간판 앞 자리 (game.js 장소)
    labels: [...B.labels, ...areaLabels], groundCanvas, treeCount: L.treeCount, lampCount: L.lampCount, carCount: V.count, courtCount: K.count,
    belt: ES.belt, // 에스컬레이터에 실려 가는 속도 (player.js)
    paved: (x, z) => L.roadMask.on(x, z, 0, true), // 발밑이 포장(길·광장)인가: 발소리 (sfx.js)
    update: (t, cam, who) => { L.update(t, cam); FT.update(t); RS.update(t); ES.update(t, who); const dt = lastT ? t - lastT : 0; lastT = t; SIG.update(t); TF.update(dt, who); GT.update(t, who, TF.cars); }, traffic: TF, signals: SIG, diamonds: paths.diamonds, decks: DK.decks, setNight: (win) => { setWallArtNight(win); L.setNight(win); FT.setNight(win); E.setNight(win); GT.setNight(win); TF.setNight(win); MU.userData.setNight?.(win); ML.setNight?.(win); SK.setNight(win); SG.setNight(win); SD.setNight?.(win); }, groundAt, paveLift, nearTree: L.nearTree, seats: [...(L.seats || []), ...(RS.seats || [])], entrances: EP.list, courts: K.frames, sports: [...(K.sports || []), ...(SD.soccer ? [SD.soccer] : [])],
    // 계절 바꾸기: 잎 그림, 잔디 색, 눈 덮임, 떨어지는 것
    setSeason: (season, { snow = 0, falling = null } = {}) => {
      L.setSeason(season, falling);
      setIvySeason(season);
      SEASON_U.uGrass.value.set(...grassTint(season));
      SEASON_U.uSnow.value = snow;
    },
    facadeMeshes: B.group.children.filter((m) => m.userData.facade),
    stalls: [...paths.stalls, ...STREET_PARK, ...LOOSE_CARS], // 주차 칸 (바닥 검사, 시험용)
    // 바닥 겹침 검사 (groundcheck.js): 그린 지형 높이와 지형을 그리지 않는 자리
    groundHeights, holeAt: ((ramp, well) => (x, z) => { if (well(x, z)) return true; if (ramp(x, z) || LVP.holes.some((h) => { const dx = x - h.o[0], dz = z - h.o[1], u = dx * h.t[0] + dz * h.t[1], v = -dx * h.t[1] + dz * h.t[0]; return u > h.r[0] && u < h.r[1] && v > h.r[2] && v < h.r[3]; })) return true; if (!SKP) return false; const [u, v] = SKP.local(x, z), [u0, u1, v0, v1] = SKP.hole; return u > u0 && u < u1 && v > v0 && v < v1; })(garageHoleAt(GAR), wellHoleAt(WLP)),
  };
}

function tick() { return new Promise((r) => setTimeout(r, 0)); }
