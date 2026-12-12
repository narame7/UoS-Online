// 나무와 관목.
// 실제 캠퍼스 사진에서 자주 보이는 수종을 따로 만든다: 느티나무, 은행나무, 벚나무, 소나무, 메타세쿼이아,
// 배봉산의 참나무와 잣나무, 하늘못 수양버들과 수양벚나무, 건물 앞 둥근 회양목과 철쭉, 개나리, 구름 모양으로 다듬은 향나무.
// 나뭇잎은 코드로 그린 잎 묶음 그림을 여러 장의 판에 붙여 덩어리를 만들고(안쪽 판일수록 어둡게), 잎 그림은 계절마다 다시 그린다
// (초봄과 겨울엔 맨가지, 4월 초 벚꽃, 가을 단풍).
// 판의 법선을 수관 바깥쪽으로 맞춰 부드럽게 빛을 받게 한다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { Brush, drawBrush } from './brush.js';
import { paintJob } from './paintjobs.js';

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ---------------------------------------------------------------- 잎 그림 (4 x 3 칸, 계절마다 다시 그린다)
const CELL = 256, COLS = 4, ROWS = 3;
const CELLS = { zelkova: 0, ginkgo: 1, cherry: 2, oak: 3, pine: 4, meta: 5, boxwood: 6, azalea: 7, forsythia: 8, willow: 9, maple: 10 };

function hsl(h, s, l) { return `hsl(${h},${s}%,${l}%)`; }

function makeAtlas() {
  const c = document.createElement('canvas'); c.width = CELL * COLS; c.height = CELL * ROWS;
  const ctx = c.getContext('2d');
  let g = ctx; // 붓: 처음 그림은 Brush 에 적어 그림 일꾼이 그린다 (brush.js). 놀이 중 계절을 바꿀 때는 바로 그린다
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const cellXY = (k) => [(k % COLS) * CELL, Math.floor(k / COLS) * CELL];

  const paint = (season, viaWorker = false) => {
    g = viaWorker ? new Brush() : ctx;
    g.clearRect(0, 0, c.width, c.height);
    const r = rng(77);
    const pick = (list) => list[Math.floor(r() * list.length)];
    const within = (k, fn) => { const [x0, y0] = cellXY(k); g.save(); g.beginPath(); g.rect(x0 + 3, y0 + 3, CELL - 6, CELL - 6); g.clip(); fn(x0, y0); g.restore(); };
    // 둥근 잎 묶음: 가장자리로 갈수록 성기게. density 는 잎 양 (계절)
    const cluster = (k, n, drawLeaf, edge = 0.78, density = 1) => within(k, (x0, y0) => {
      const cx = x0 + CELL / 2, cy = y0 + CELL / 2, R = CELL / 2 - 14;
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, d = R * Math.sqrt(r());
        if (d > R * edge && r() < 0.55) continue;
        if (r() > density) continue;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        const lit = 1 - ((y - cy) / R) * 0.18 - ((x - cx) / R) * 0.06; // 위쪽이 밝다
        g.save(); g.translate(x, y); g.rotate(r() * Math.PI * 2);
        drawLeaf(lit);
        g.restore();
      }
    });
    // 맨가지: 칸 가장자리에서 안쪽으로 갈라지는 잔가지 (겨울, 초봄, 잎이 덜 난 때)
    const twigs = (k, [h, s, l], { n = 12, w = 4.4, tip = null } = {}) => within(k, (x0, y0) => {
      const cx = x0 + CELL / 2, cy = y0 + CELL / 2, R = CELL / 2 - 12;
      g.lineCap = 'round';
      const branch = (x, y, a, len, wd, depth) => {
        const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
        if (Math.hypot(x2 - cx, y2 - cy) > R) { if (tip) tip(x, y); return; }
        const mx = (x + x2) / 2 + (r() - 0.5) * len * 0.3, my = (y + y2) / 2 + (r() - 0.5) * len * 0.3;
        g.strokeStyle = hsl(h + (r() - 0.5) * 8, s, l * (0.8 + r() * 0.4) * (1 - (y2 - cy) / R * 0.12));
        g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, x2, y2); g.stroke();
        if (depth >= 5 || len < 7) { if (tip) tip(x2, y2); return; }
        const kids = 2 + (r() < 0.35 ? 1 : 0);
        for (let i = 0; i < kids; i++) branch(x2, y2, a + (r() - 0.5) * 1.5, len * (0.58 + r() * 0.18), Math.max(0.9, wd * 0.62), depth + 1);
      };
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2;
        branch(cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92, a + Math.PI + (r() - 0.5) * 1.0, R * 0.42, w, 0);
      }
    });
    const dot = (col, rad) => (x, y) => { g.fillStyle = typeof col === 'function' ? col() : col; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); };
    // 불투명 관목 칸: 바탕을 칠하고 잎이나 꽃을 흩뿌린다
    const filled = (k, base, n, drawLeaf) => within(k, (x0, y0) => {
      g.fillStyle = base; g.fillRect(x0, y0, CELL, CELL);
      for (let i = 0; i < n; i++) { g.save(); g.translate(x0 + r() * CELL, y0 + r() * CELL); g.rotate(r() * 6.28); drawLeaf(); g.restore(); }
    });
    const ell = (rx, ry) => { g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
    const S = season;
    const bare = S === 'winter' || S === 'early';

    // 느티나무: 작고 끝이 뾰족한 잎. 가을엔 적갈색과 주황
    {
      const k = CELLS.zelkova;
      const col = {
        blossom: () => hsl(70 + r() * 15, 60 + r() * 10, 44 + r() * 8),
        spring: (lit) => hsl(76 + r() * 16, 50 + r() * 12, (32 + r() * 12) * lit),
        summer: (lit) => hsl(78 + r() * 18, 38 + r() * 18, (26 + r() * 14) * lit),
        autumn: (lit) => (r() < 0.28 ? hsl(38 + r() * 12, 60, 42 * lit) : hsl(78 + r() * 18, 38 + r() * 14, (27 + r() * 12) * lit)),
        foliage: (lit) => (r() < 0.2 ? hsl(5 + r() * 8, 55, 34 * lit) : hsl(16 + r() * 22, 55 + r() * 15, (32 + r() * 13) * lit)),
        late: () => hsl(24 + r() * 10, 38, 28 + r() * 8),
      }[S];
      if (bare || S === 'blossom' || S === 'late') twigs(k, [28, 10, 42], { tip: S === 'early' ? dot(() => hsl(70, 35, 45), 1.6) : null });
      if (col) cluster(k, 1400, (lit) => { g.fillStyle = col(lit); ell((7 + r() * 3) * (S === 'blossom' ? 0.7 : 1), 3.2); }, 0.78, { blossom: 0.4, late: 0.28 }[S] ?? 1);
    }
    // 은행나무: 부채꼴 잎. 가을엔 샛노랗게
    {
      const k = CELLS.ginkgo;
      const col = {
        blossom: () => hsl(72 + r() * 10, 60, 48 + r() * 6),
        spring: (lit) => hsl(70 + r() * 12, 55 + r() * 10, (38 + r() * 10) * lit),
        summer: (lit) => hsl(74 + r() * 12, 45 + r() * 15, (32 + r() * 12) * lit),
        autumn: (lit) => (r() < 0.4 ? hsl(55 + r() * 8, 65, 46 * lit) : hsl(74 + r() * 12, 45 + r() * 12, (33 + r() * 10) * lit)),
        foliage: (lit) => hsl(46 + r() * 8, 85 + r() * 10, (50 + r() * 10) * Math.min(1.05, lit)),
        late: () => hsl(47 + r() * 6, 85, 52 + r() * 8),
      }[S];
      if (bare || S === 'blossom' || S === 'late') twigs(k, [30, 8, 44], { n: 10 });
      if (col) cluster(k, 1050, (lit) => { g.fillStyle = col(lit); g.beginPath(); g.moveTo(0, 4); g.arc(0, 4, (9 + r() * 3) * (S === 'blossom' ? 0.6 : 1), -2.4, -0.75); g.closePath(); g.fill(); }, 0.78, { blossom: 0.3, late: 0.22 }[S] ?? 1);
    }
    // 벚나무: 4월 초 연분홍 꽃, 여름 짙은 잎, 가을 붉은 잎
    {
      const k = CELLS.cherry;
      if (bare || S === 'late') twigs(k, [10, 14, 26], { tip: S === 'early' ? dot(() => hsl(352, 28, 44), 1.4) : null });
      if (S === 'blossom') {
        cluster(k, 1500, (lit) => {
          if (r() < 0.15) { g.fillStyle = hsl(90, 40, 34 * lit); ell(6, 2.6); return; }
          g.fillStyle = hsl(345 + r() * 10, 60 + r() * 20, (84 + r() * 8) * Math.min(1.02, lit));
          for (let p = 0; p < 5; p++) { const a = p * 1.2566; g.beginPath(); g.arc(Math.cos(a) * 3, Math.sin(a) * 3, 2.6, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = '#e9b8a0'; g.beginPath(); g.arc(0, 0, 1.2, 0, Math.PI * 2); g.fill();
        });
      } else {
        const col = {
          spring: (lit) => (r() < 0.05 ? hsl(350, 60, 85) : hsl(84 + r() * 14, 42 + r() * 10, (30 + r() * 10) * lit)),
          summer: (lit) => hsl(90 + r() * 14, 36 + r() * 10, (24 + r() * 10) * lit),
          autumn: (lit) => (r() < 0.5 ? hsl(10 + r() * 22, 62 + r() * 12, (40 + r() * 10) * lit) : hsl(88 + r() * 14, 36, (25 + r() * 9) * lit)),
          foliage: (lit) => hsl(r() * 40, 65 + r() * 15, (38 + r() * 14) * lit),
          late: () => hsl(8 + r() * 14, 50, 32 + r() * 8),
        }[S];
        if (col) cluster(k, 1200, (lit) => { g.fillStyle = col(lit); ell(7 + r() * 2, 3.4); }, 0.78, { foliage: 0.75, late: 0.2 }[S] ?? 1);
      }
    }
    // 참나무: 크고 짙은 잎. 가을엔 황갈색, 마른 잎이 겨울까지 조금 남는다
    {
      const k = CELLS.oak;
      const col = {
        blossom: () => hsl(68 + r() * 10, 50, 46),
        spring: (lit) => hsl(78 + r() * 14, 45 + r() * 10, (30 + r() * 10) * lit),
        summer: (lit) => hsl(84 + r() * 16, 32 + r() * 14, (22 + r() * 12) * lit),
        autumn: (lit) => hsl(78 + r() * 16, 32 + r() * 12, (24 + r() * 11) * lit),
        foliage: (lit) => hsl(28 + r() * 14, 48 + r() * 14, (30 + r() * 11) * lit),
        late: () => hsl(26 + r() * 8, 38 + r() * 8, 26 + r() * 7),
        winter: () => hsl(26 + r() * 6, 32, 26 + r() * 6),
      }[S];
      if (bare || S === 'blossom' || S === 'late') twigs(k, [26, 10, 30]);
      if (col) cluster(k, 950, (lit) => { g.fillStyle = col(lit); ell(10 + r() * 3, 4.5); g.beginPath(); g.ellipse(4, 2, 4, 3, 0, 0, Math.PI * 2); g.fill(); }, 0.78, { blossom: 0.15, late: 0.55, winter: 0.16 }[S] ?? 1);
    }
    // 소나무, 잣나무: 늘 푸르다 (겨울엔 조금 칙칙하게)
    cluster(CELLS.pine, 340, (lit) => {
      g.lineWidth = 1.6; g.lineCap = 'round';
      for (let q = 0; q < 14; q++) {
        const a = (q / 14) * Math.PI * 2 + r() * 0.3, L = 10 + r() * 9;
        g.strokeStyle = bare ? hsl(85 + r() * 25, 22 + r() * 12, (19 + r() * 9) * lit) : hsl(100 + r() * 30, 30 + r() * 15, (20 + r() * 10) * lit);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * L, Math.sin(a) * L); g.stroke();
      }
    }, 0.85);
    // 메타세쿼이아: 깃털 모양 잎. 가을엔 적갈색
    {
      const k = CELLS.meta;
      const hue = { blossom: [78, 55, 46], spring: [82, 48, 38], summer: [82, 42, 32], autumn: [76, 42, 34], foliage: [22, 58, 40], late: [20, 45, 32] }[S];
      if (bare || S === 'blossom' || S === 'late') twigs(k, [16, 18, 34], { n: 14, w: 3 });
      // 깃털 잎을 굵고 빽빽하게: 가는 선만 있으면 멀리서 밉맵에 묻혀 판이 점점이 성겨 보인다
      if (hue) cluster(k, 420, (lit) => {
        const L = 17 + r() * 9;
        g.strokeStyle = hsl(hue[0] + r() * 10, hue[1] - 5, hue[2] * 0.8 * lit); g.lineWidth = 1.6; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke();
        g.strokeStyle = hsl(hue[0] - 4 + r() * 14, hue[1] + r() * 12, (hue[2] + r() * 10) * lit); g.lineWidth = 2.4;
        for (let t = -L + 2; t < L; t += 2.3) { const w = 6.5 * (1 - Math.abs(t) / L) + 2; g.beginPath(); g.moveTo(t, -w); g.lineTo(t + 1.2, w); g.stroke(); }
      }, 0.88, { blossom: 0.35, late: 0.4 }[S] ?? 1);
    }
    // 회양목 (꽉 찬 칸: 관목은 불투명). 겨울엔 구릿빛이 돈다
    filled(CELLS.boxwood, hsl(95, 35, 17), 2600, () => { g.fillStyle = bare && r() < 0.4 ? hsl(45 + r() * 20, 30, 20 + r() * 10) : hsl(85 + r() * 25, 35 + r() * 15, 16 + r() * 16); ell(3.5, 2); });
    // 철쭉: 4월 말~5월 꽃, 가을 붉은 잎, 겨울 갈색
    {
      const k = CELLS.azalea;
      // 캠퍼스 철쭉은 진분홍과 보랏빛이 많고, 흰 꽃과 다홍은 드물다
      const flowers = ['#d8409a', '#c94fb0', '#e0457f', '#b455c4', '#f28cb6', '#d8409a', '#c94fb0', '#f3eef2', '#d63a4a'];
      const leaf = {
        early: () => hsl(25 + r() * 10, 22, 18 + r() * 10), winter: () => hsl(30 + r() * 30, 25, 16 + r() * 10),
        foliage: () => (r() < 0.7 ? hsl(r() * 25, 55 + r() * 10, 26 + r() * 14) : hsl(85, 30, 20)), late: () => hsl(5 + r() * 15, 40, 20 + r() * 8),
      }[S] || (() => hsl(85 + r() * 25, 35, 16 + r() * 14));
      filled(k, S === 'early' || S === 'winter' ? hsl(25, 20, 15) : hsl(95, 35, 18), 1600, () => { g.fillStyle = leaf(); ell(3.5, 2); });
      const nf = { blossom: 70, spring: 700 }[S] || 0;
      within(k, (x0, y0) => {
        for (let i = 0; i < nf; i++) {
          g.fillStyle = pick(flowers);
          const x = x0 + r() * CELL, y = y0 + r() * CELL;
          for (let p = 0; p < 5; p++) { const a = p * 1.2566; g.beginPath(); g.arc(x + Math.cos(a) * 2.4, y + Math.sin(a) * 2.4, 2.2, 0, Math.PI * 2); g.fill(); }
        }
      });
    }
    // 개나리: 3월 말~4월 초 노란 꽃, 여름 연두 잎
    {
      const k = CELLS.forsythia;
      const brown = S === 'winter' || S === 'late', bloom = S === 'early' || S === 'blossom';
      // 꽃 필 때는 잎보다 꽃이 먼저라 가지 사이도 누르스름하게 보인다
      filled(k, brown ? hsl(28, 22, 18) : bloom ? hsl(46, 48, 37) : hsl(90, 35, 20), 1500, () => {
        if (brown || bloom) {
          g.strokeStyle = bloom ? hsl(44 + r() * 10, 50, 40 + r() * 12) : hsl(28 + r() * 8, 22, 22 + r() * 12);
          g.lineWidth = 1.4; g.beginPath(); g.moveTo(-8, 0); g.lineTo(8, 0); g.stroke(); return;
        }
        g.fillStyle = S === 'foliage' ? (r() < 0.5 ? hsl(330 + r() * 30, 30, 28) : hsl(50, 50, 36)) : hsl(80 + r() * 20, 40 + r() * 10, 24 + r() * 14);
        ell(4.5, 1.8);
      });
      const nf = { early: 1100, blossom: 1500, spring: 40 }[S] || 0;
      within(k, (x0, y0) => {
        for (let i = 0; i < nf; i++) {
          g.fillStyle = hsl(48 + r() * 8, 90, 52 + r() * 10);
          const x = x0 + r() * CELL, y = y0 + r() * CELL;
          for (let p = 0; p < 4; p++) { const a = p * 1.5708 + r(); g.beginPath(); g.ellipse(x + Math.cos(a) * 2.4, y + Math.sin(a) * 2.4, 2.6, 1.3, a, 0, Math.PI * 2); g.fill(); }
        }
      });
    }
    // 수양버들: 위에서 늘어지는 가는 가지와 좁은 잎 (판을 세워 붙이므로 칸 위쪽이 하늘 쪽).
    // 3월 말 가장 먼저 연두 잎이 나고, 가을엔 노랗게, 겨울엔 누런 맨가지만
    within(CELLS.willow, (x0, y0) => {
      const leaf = {
        early: [72, 60, 52, 0.45], blossom: [76, 58, 48, 0.8], spring: [82, 50, 40, 1], summer: [86, 40, 32, 1],
        autumn: [70, 42, 36, 1], foliage: [52, 62, 48, 0.85], late: [48, 50, 44, 0.3],
      }[S];
      g.lineCap = 'round';
      for (let i = 0; i < 46; i++) {
        const x = x0 + 8 + r() * (CELL - 16), top = y0 + r() * 30, len = CELL * (0.55 + r() * 0.42), bend = (r() - 0.5) * 18;
        const px = (t) => x + bend * t * t, py = (t) => top + len * t;
        g.strokeStyle = leaf ? hsl(60, 30, 30) : hsl(46 + r() * 8, 38, 42 + r() * 10);
        g.lineWidth = leaf ? 1.1 : 1.5;
        g.beginPath(); g.moveTo(px(0), py(0)); g.quadraticCurveTo(x + bend * 0.25, top + len * 0.5, px(1), py(1)); g.stroke();
        if (!leaf) continue;
        for (let t = 0.04; t < 1; t += 0.035) {
          if (r() > leaf[3]) continue;
          const lit = 1.08 - t * 0.25;
          g.fillStyle = hsl(leaf[0] + (r() - 0.5) * 14, leaf[1] + (r() - 0.5) * 12, (leaf[2] + (r() - 0.5) * 12) * lit);
          for (const sd of [-1, 1]) {
            g.save(); g.translate(px(t), py(t)); g.rotate(sd * (0.25 + r() * 0.25));
            g.beginPath(); g.ellipse(sd * 2.2, 5, 1.5, 6 + r() * 2.5, 0, 0, Math.PI * 2); g.fill(); g.restore();
          }
        }
      }
    });
    // 단풍나무 (대학본부 계단 둘레, 동대문구청 VR 투어 2023 가을 360도 사진): 손바닥 잎. 벚꽃 무렵 붉은 새잎이 성기게, 봄·여름 초록, 가을 진홍.
    // (난수 순서를 지키려고 맨 끝에 칠한다: 앞 칸 그림이 바뀌지 않게)
    {
      const k = CELLS.maple;
      if (bare || S === 'late') twigs(k, [14, 12, 24], { n: 11 });
      const col = {
        blossom: (lit) => hsl(352 + r() * 16, 42 + r() * 12, (34 + r() * 8) * lit),
        spring: (lit) => hsl(82 + r() * 14, 48 + r() * 10, (36 + r() * 10) * lit),
        summer: (lit) => hsl(96 + r() * 12, 38 + r() * 10, (26 + r() * 10) * lit),
        autumn: (lit) => (r() < 0.6 ? hsl(354 + r() * 18, 58 + r() * 10, (29 + r() * 9) * lit) : hsl(22 + r() * 14, 60, (36 + r() * 8) * lit)),
        foliage: (lit) => hsl(350 + r() * 14, 60 + r() * 12, (27 + r() * 10) * lit),
        late: () => hsl(356 + r() * 14, 48, 28 + r() * 8),
      }[S];
      const palm = (R) => { g.beginPath(); for (let p = 0; p < 10; p++) { const a = -Math.PI / 2 + p * Math.PI / 5, q = p % 2 ? R * 0.42 : R; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); };
      if (col) cluster(k, 1250, (lit) => { g.fillStyle = col(lit); palm(6 + r() * 2.5); }, 0.78, { late: 0.25, blossom: 0.55 }[S] ?? 1);
    }
    if (g !== ctx) { // 빈 캔버스에 받는다 (처음 그림만 일꾼에게: 이미 그린 캔버스에 받으면 옛 그림 위에 겹친다)
      const job = { b: [g.pack()] }; g = ctx;
      paintJob('brush', job, [c], [tex], () => drawBrush(ctx, job.b[0], (w, h) => { const t = document.createElement('canvas'); t.width = w; t.height = h; return t; }));
    }
    tex.needsUpdate = true;
  };
  return { tex, paint };
}

// 나무껍질: 세로로 갈라진 결 (회색조, 줄기 색과 곱한다)
function paintBark() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d'), r = rng(5);
  g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 260; i++) {
    const x = r() * 64, y = r() * 256, L = 10 + r() * 50, v = 120 + r() * 110;
    g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1 + r() * 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y + L); g.stroke();
    if (x < 6) { g.beginPath(); g.moveTo(x + 64, y); g.lineTo(x + 64 + (r() - 0.5) * 6, y + L); g.stroke(); }
  }
  for (let i = 0; i < 90; i++) { // 깊게 갈라진 골
    const x = r() * 64, y = r() * 256, L = 20 + r() * 70;
    g.strokeStyle = 'rgba(40,40,40,.7)'; g.lineWidth = 1 + r() * 1.5;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 8, y + L / 2, x + (r() - 0.5) * 4, y + L); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cellUV(k, inset = 6 / CELL) {
  const u0 = (k % COLS) / COLS, v1 = 1 - Math.floor(k / COLS) / ROWS;
  return [u0 + inset / COLS, v1 - 1 / ROWS + inset / ROWS, u0 + 1 / COLS - inset / COLS, v1 - inset / ROWS];
}

// ---------------------------------------------------------------- 수관 (잎판 묶음)
// blobs: [{ c: [x,y,z], r: [rx,ry,rz], n: 판 수, s: [최소, 최대] 판 크기, flat: 수평 경향 }]
function crownGeometry(cellKey, blobs, seed) {
  const r = rng(seed);
  const pos = [], nor = [], uv = [], col = [];
  const [u0, v0, u1, v1] = cellUV(CELLS[cellKey]);
  const v = new THREE.Vector3(), n = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  // 전체 수관 중심 (법선 기준)
  let cy = 0, cn = 0;
  for (const b of blobs) { cy += b.c[1] * b.n; cn += b.n; }
  cy /= cn;
  for (const b of blobs) {
    for (let i = 0; i < b.n; i++) {
      // 겉면 쪽으로 몰리게
      const a = r() * Math.PI * 2, z = b.hang ? (r() * 2 - 1) * 0.55 : r() * 2 - 1, rad = b.hang ? 0.72 + 0.28 * r() : 0.35 + 0.65 * Math.sqrt(r());
      const s2 = b.hang ? 1 : Math.sqrt(1 - z * z);
      v.set(Math.cos(a) * s2 * rad * b.r[0], z * rad * b.r[1], Math.sin(a) * s2 * rad * b.r[2]);
      const p = new THREE.Vector3(b.c[0] + v.x, b.c[1] + v.y, b.c[2] + v.z);
      if (b.hang) {
        // 늘어진 가지 발: 판을 세우고 그림 위쪽이 하늘을 보게, 바깥쪽을 향해 조금 비틀어
        const w = b.s[0] + r() * (b.s[1] - b.s[0]), h = w * b.hang;
        const tw = a + Math.PI / 2 + (r() - 0.5) * 0.9;
        const e1 = new THREE.Vector3(Math.cos(tw) * w / 2, 0, Math.sin(tw) * w / 2), e2 = new THREE.Vector3((r() - 0.5) * 0.15, h / 2, (r() - 0.5) * 0.15);
        const ln = new THREE.Vector3(Math.cos(a), 0.6, Math.sin(a)).normalize();
        const shade = 0.55 + 0.4 * (rad - 0.72) / 0.28 + 0.15 * (z + 0.55) / 1.1;
        const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a1, a2]) => p.clone().addScaledVector(e1, a1).addScaledVector(e2, a2));
        const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
        for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(quad[k].x, quad[k].y, quad[k].z); nor.push(ln.x, ln.y, ln.z); uv.push(...uvs[k]); col.push(shade, shade, shade); }
        continue;
      }
      // 판 방향: 바깥쪽 + 무작위, flat 이면 수평
      n.set(v.x / b.r[0], v.y / b.r[1], v.z / b.r[2]).normalize();
      n.x += (r() - 0.5) * 1.2; n.y += (r() - 0.5) * 1.2 + (b.flat || 0) * 2; n.z += (r() - 0.5) * 1.2; n.normalize();
      t1.crossVectors(n, Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize();
      t2.crossVectors(n, t1).normalize();
      const rot = r() * Math.PI * 2, cr = Math.cos(rot), sr = Math.sin(rot);
      const e1 = t1.clone().multiplyScalar(cr).addScaledVector(t2, sr), e2 = t1.clone().multiplyScalar(-sr).addScaledVector(t2, cr);
      const size = b.s[0] + r() * (b.s[1] - b.s[0]);
      e1.multiplyScalar(size / 2); e2.multiplyScalar(size / 2);
      // 빛 받는 법선: 수관 중심에서 바깥쪽 + 위쪽
      const ln = new THREE.Vector3(p.x, (p.y - cy) * 0.9 + 1.2, p.z).normalize();
      // 안쪽, 아래쪽은 어둡게 (그늘)
      const outward = Math.min(1, rad), hgt = THREE.MathUtils.clamp((p.y - (cy - b.r[1])) / (b.r[1] * 2), 0, 1);
      const shade = 0.42 + 0.45 * (outward - 0.35) / 0.65 + 0.25 * hgt;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const quad = corners.map(([a1, a2]) => p.clone().addScaledVector(e1, a1).addScaledVector(e2, a2));
      const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(quad[k].x, quad[k].y, quad[k].z); nor.push(ln.x, ln.y, ln.z); uv.push(...uvs[k]);
        col.push(shade, shade, shade);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

// 울퉁불퉁한 타원체. 같은 자리 정점은 같은 높낮이를 갖도록 방향으로 잡음을 정하고, 법선은 타원체 법선을 쓴다
function bumpyBall(detail, cx, cy, cz, rx, ry, rz, amp, seed, floorY = -Infinity) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position, nrm = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const ux = p.getX(i), uy = p.getY(i), uz = p.getZ(i);
    const h = Math.sin(ux * 12.9898 + uy * 78.233 + uz * 37.719 + seed) * 43758.5453;
    const k = 1 - amp / 2 + amp * (h - Math.floor(h));
    p.setXYZ(i, ux * rx * k + cx, Math.max(floorY, uy * ry * k + cy), uz * rz * k + cz);
    const n = new THREE.Vector3(ux / rx, uy / ry, uz / rz).normalize();
    nrm.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

// 줄기와 가지: [아래점, 위점, 아래 반지름, 위 반지름]
function woodGeometry(limbs, bark) {
  const parts = [];
  const c = new THREE.Color(bark);
  for (const [a, b, ra, rb] of limbs) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const L = A.distanceTo(B);
    const g = new THREE.CylinderGeometry(rb, ra, L, 6, 1, true);
    g.translate(0, L / 2, 0);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * Math.max(1, Math.round(ra * 8)) / 2, uv.getY(k) * L / 2);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    g.applyQuaternion(q); g.translate(A.x, A.y, A.z);
    parts.push(g.toNonIndexed());
  }
  const geo = mergeGeometries(parts);
  const n = geo.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = 0.9 + 0.1 * Math.sin(geo.attributes.position.getY(i) * 3.1);
    col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// 줄기 위에서 갈라지는 가지들
function forks(top, n, spread, rise, r0, seed) {
  const r = rng(seed), out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.8;
    const s = spread * (0.7 + r() * 0.5);
    out.push([top, [Math.cos(a) * s, top[1] + rise * (0.8 + r() * 0.4), Math.sin(a) * s], r0, r0 * 0.35]);
  }
  return out;
}

// ---------------------------------------------------------------- 수종 (크기는 미터, 배율 1 기준)
function makeSpecies(low) {
  const K = low ? 0.85 : 1.5; // 판 수 배율 (낮은 그래픽은 줄인다)
  const S = {};
  // 느티나무: 우산처럼 넓게 퍼지는 수관, 줄기가 낮게 여러 갈래
  {
    const blobs = [
      { c: [0, 6.6, 0], r: [4.2, 2.6, 4.2], n: 46 * K, s: [1.8, 2.8] },
      { c: [1.6, 7.6, 0.8], r: [2.6, 1.9, 2.6], n: 16 * K, s: [1.6, 2.4] },
      { c: [-1.5, 7.3, -1.0], r: [2.6, 1.8, 2.6], n: 16 * K, s: [1.6, 2.4] },
    ];
    S.zelkova = { cell: 'zelkova', blobs, bark: '#8a8174', wood: [[[0, 0, 0], [0, 3.0, 0], 0.32, 0.24], ...forks([0, 3.0, 0], 4, 2.4, 3.2, 0.16, 1)] };
  }
  // 은행나무: 곧은 줄기, 길쭉한 원뿔형 수관
  {
    const blobs = [
      { c: [0, 5.2, 0], r: [2.7, 2.2, 2.7], n: 26 * K, s: [1.5, 2.3] },
      { c: [0, 7.6, 0], r: [2.2, 2.2, 2.2], n: 22 * K, s: [1.4, 2.1] },
      { c: [0, 9.8, 0], r: [1.4, 1.8, 1.4], n: 14 * K, s: [1.2, 1.8] },
    ];
    S.ginkgo = { cell: 'ginkgo', blobs, bark: '#7c746a', wood: [[[0, 0, 0], [0, 10.5, 0], 0.26, 0.08], ...forks([0, 4, 0], 3, 1.6, 1.4, 0.07, 2), ...forks([0, 6.5, 0], 3, 1.3, 1.2, 0.06, 3)] };
  }
  // 벚나무: 낮게 갈라져 옆으로 퍼짐, 봄이라 꽃
  {
    const blobs = [
      { c: [0, 4.6, 0], r: [3.6, 1.9, 3.6], n: 40 * K, s: [1.5, 2.4] },
      { c: [1.4, 5.4, -0.8], r: [2.2, 1.4, 2.2], n: 14 * K, s: [1.3, 2.0] },
    ];
    S.cherry = { cell: 'cherry', blobs, bark: '#5a4a44', wood: [[[0, 0, 0], [0.2, 1.9, 0], 0.24, 0.2], ...forks([0.2, 1.9, 0], 4, 2.6, 2.2, 0.13, 4)] };
  }
  // 참나무 (배봉산 숲)
  {
    const blobs = [
      { c: [0, 7.4, 0], r: [3.4, 2.8, 3.4], n: 36 * K, s: [1.8, 2.8] },
      { c: [0.8, 9.2, 0.4], r: [2.2, 1.8, 2.2], n: 12 * K, s: [1.6, 2.4] },
    ];
    S.oak = { cell: 'oak', blobs, bark: '#6f675d', wood: [[[0, 0, 0], [0, 4.6, 0], 0.3, 0.2], ...forks([0, 4.6, 0], 3, 1.8, 2.4, 0.13, 5)] };
  }
  // 소나무: 붉은 갈색 줄기가 휘고, 위쪽에 납작한 잎 뭉치
  {
    const blobs = [
      { c: [0.6, 6.9, 0.2], r: [2.2, 0.9, 2.0], n: 20 * K, s: [1.4, 2.0], flat: 0.6 },
      { c: [-1.4, 5.8, 0.6], r: [1.6, 0.7, 1.4], n: 12 * K, s: [1.2, 1.8], flat: 0.6 },
      { c: [1.8, 5.2, -0.9], r: [1.5, 0.6, 1.3], n: 10 * K, s: [1.1, 1.6], flat: 0.6 },
      { c: [0.2, 7.9, -0.3], r: [1.3, 0.6, 1.2], n: 8 * K, s: [1.0, 1.5], flat: 0.6 },
    ];
    S.pine = {
      cell: 'pine', blobs, bark: '#8a5a3e',
      wood: [[[0, 0, 0], [0.5, 2.6, 0.1], 0.24, 0.2], [[0.5, 2.6, 0.1], [0.3, 5.0, 0.2], 0.2, 0.15], [[0.3, 5.0, 0.2], [0.6, 7.2, 0.1], 0.15, 0.08],
        [[0.4, 4.6, 0.2], [-1.4, 5.7, 0.6], 0.09, 0.04], [[0.4, 4.2, 0.1], [1.8, 5.1, -0.9], 0.08, 0.04]],
    };
  }
  // 메타세쿼이아: 곧고 높은 원뿔
  {
    const blobs = [];
    for (let i = 0; i < 6; i++) {
      const y = 3 + i * 2.1, rad = 2.6 * (1 - i / 6.5) + 0.3;
      blobs.push({ c: [0, y, 0], r: [rad, 1.4, rad], n: Math.round((14 - i) * K), s: [1.0, 1.7] });
    }
    S.meta = { cell: 'meta', blobs, bark: '#7a5644', wood: [[[0, 0, 0], [0, 15, 0], 0.32, 0.05]] };
  }
  // 잣나무 (숲의 상록수)
  {
    const blobs = [];
    for (let i = 0; i < 4; i++) {
      const y = 2.6 + i * 2.0, rad = 2.3 * (1 - i / 4.6) + 0.3;
      blobs.push({ c: [0, y, 0], r: [rad, 1.4, rad], n: Math.round((14 - i * 2) * K), s: [1.2, 1.9] });
    }
    S.conifer = { cell: 'pine', blobs, bark: '#5a4636', wood: [[[0, 0, 0], [0, 9.5, 0], 0.25, 0.05]] };
  }
  // 수양버들 (하늘못 물가): 굵은 줄기가 기울어 갈라지고, 둥근 수관 둘레로 가지가 땅 가까이까지 늘어진다
  {
    const blobs = [
      { c: [0.3, 7.2, 0], r: [3.8, 1.8, 3.8], n: 34 * K, s: [1.6, 2.4] },
      { c: [0.3, 5.0, 0], r: [4.6, 2.4, 4.6], n: 70 * K, s: [1.1, 1.6], hang: 2.4 },
      { c: [0.3, 5.6, 0], r: [3.2, 2.0, 3.2], n: 26 * K, s: [1.0, 1.4], hang: 2.2 },
    ];
    S.willow = {
      cell: 'willow', blobs, bark: '#6b5f52',
      wood: [[[0, 0, 0], [0.5, 3.0, 0.2], 0.42, 0.34], ...forks([0.5, 3.0, 0.2], 4, 2.8, 3.4, 0.2, 7), ...forks([0.5, 3.0, 0.2], 3, 1.2, 4.2, 0.14, 8)],
    };
  }
  // 수양벚나무 (하늘못 길가): 벚꽃 그림을 늘어지는 판에 붙여 가지가 아래로 처진다
  {
    const blobs = [
      { c: [0, 5.4, 0], r: [2.8, 1.3, 2.8], n: 24 * K, s: [1.4, 2.0] },
      { c: [0, 3.8, 0], r: [3.5, 1.7, 3.5], n: 48 * K, s: [1.0, 1.5], hang: 2.0 },
    ];
    S.wcherry = { cell: 'cherry', blobs, bark: '#4e403a', wood: [[[0, 0, 0], [0.15, 2.6, 0], 0.26, 0.2], ...forks([0.15, 2.6, 0], 5, 2.4, 2.6, 0.12, 9)] };
  }
  // 단풍나무: 낮게 여러 갈래로 갈라져 둥글고 넓게 퍼짐 (키 5m 남짓). 맨 끝에 두어 앞 수종의 수관 씨앗이 그대로
  {
    const blobs = [
      { c: [0, 4.0, 0], r: [2.8, 1.4, 2.8], n: 34 * K, s: [1.2, 2.0] },
      { c: [0.7, 4.8, -0.5], r: [1.8, 1.1, 1.8], n: 12 * K, s: [1.1, 1.7] },
    ];
    // (사진: 갓 밑은 2.5m 남짓까지 줄기·굵은 가지가 드러난다)
    S.maple = { cell: 'maple', blobs, bark: '#5b4d45', wood: [[[0, 0, 0], [0.1, 1.6, 0], 0.18, 0.14], ...forks([0.1, 1.6, 0], 4, 2.2, 1.9, 0.09, 11)] };
  }
  let seed = 100;
  for (const [k, sp] of Object.entries(S)) {
    sp.crown = crownGeometry(sp.cell, sp.blobs, seed++);
    sp.woodGeo = woodGeometry(sp.wood, sp.bark);
    sp.name = k;
  }
  return S;
}

// 관목: 둥근 회양목, 납작한 철쭉, 구름 모양 향나무
function makeShrubs() {
  const ball = (cellKey, parts, seed) => {
    const r = rng(seed);
    const geos = parts.map(([x, y, z, rx, ry, rz], i) => bumpyBall(1, x, y, z, rx, ry, rz, 0.14, seed * 10 + i, -0.1));
    const merged = mergeGeometries(geos), geo = merged.index ? merged.toNonIndexed() : merged;
    const [u0, v0, u1, v1] = cellUV(CELLS[cellKey], 8 / CELL);
    const P = geo.attributes.position, N = geo.attributes.normal;
    const n = P.count, uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
    // 삼각형마다 가장 마주 보는 축으로 투영해 잎 그림을 붙인다 (1m 에 칸 0.75 장).
    // 한 삼각형 안에서는 칸 경계를 넘지 않게 자리를 잡는다: 소수 부분만 쓰면 넘어가는 곳에서 그림이 눌려 줄무늬가 진다
    const K = 0.75, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let t = 0; t + 2 < n; t += 3) {
      a.fromBufferAttribute(P, t); b.fromBufferAttribute(P, t + 1); c.fromBufferAttribute(P, t + 2);
      const fn = b.clone().sub(a).cross(c.clone().sub(a)), ax = Math.abs(fn.x), ay = Math.abs(fn.y), az = Math.abs(fn.z);
      const proj = (v) => (ay >= ax && ay >= az ? [v.x, v.z] : ax >= az ? [v.z, v.y] : [v.x, v.y]).map((q) => q * K);
      const Q = [proj(a), proj(b), proj(c)];
      const mp = Math.min(Q[0][0], Q[1][0], Q[2][0]), mq = Math.min(Q[0][1], Q[1][1], Q[2][1]);
      const rp = Math.max(Q[0][0], Q[1][0], Q[2][0]) - mp, rq = Math.max(Q[0][1], Q[1][1], Q[2][1]) - mq;
      const k = 1 / Math.max(1, rp, rq), op = r() * Math.max(0, 1 - rp * k), oq = r() * Math.max(0, 1 - rq * k);
      for (let j = 0; j < 3; j++) {
        const i = t + j;
        uv[i * 2] = u0 + ((Q[j][0] - mp) * k + op) * (u1 - u0);
        uv[i * 2 + 1] = v0 + ((Q[j][1] - mq) * k + oq) * (v1 - v0);
        const s = 0.62 + 0.38 * Math.max(0, N.getY(i));
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = s;
      }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  };
  return {
    boxwood: ball('boxwood', [[0, 0.45, 0, 0.75, 0.55, 0.75]], 1),
    azalea: ball('azalea', [[0, 0.3, 0, 1.1, 0.5, 0.9], [0.8, 0.25, 0.3, 0.7, 0.4, 0.6]], 2),
    // 가이즈카향나무: 위로 갈수록 작아지는 뭉치 몇 개
    // 개나리: 가지가 늘어지는 낮고 넓은 덤불
    forsythia: ball('forsythia', [[0, 0.6, 0, 1.25, 0.75, 1.0], [0.8, 0.45, 0.35, 0.85, 0.55, 0.7], [-0.75, 0.42, -0.3, 0.85, 0.5, 0.7]], 4),
    juniper: ball('boxwood', [[0, 0.7, 0, 0.9, 0.7, 0.9], [0.1, 1.8, 0.1, 0.75, 0.6, 0.75], [-0.1, 2.7, 0, 0.55, 0.5, 0.55], [0.6, 1.3, -0.3, 0.5, 0.4, 0.5], [0, 3.4, 0, 0.32, 0.4, 0.32]], 3),
  };
}

// ---------------------------------------------------------------- 재질
function foliageMaterial(map, opts, time) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.5 });
  if (opts.msaa) m.alphaToCoverage = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vFadeWP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 swayP = instanceMatrix[3].xz;
        #else
          vec2 swayP = vec2(0.0);
        #endif
        float swayK = max(0.0, transformed.y - 2.0) * 0.012;
        transformed.x += sin(uTime * 1.3 + swayP.x * 0.21 + transformed.y * 0.4) * swayK;
        transformed.z += cos(uTime * 1.1 + swayP.y * 0.17 + transformed.x * 0.4) * swayK;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 fadeWP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fadeWP = instanceMatrix * fadeWP;
        #endif
        vFadeWP = (modelMatrix * fadeWP).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFadeWP;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float fadeD = distance(vFadeWP, cameraPosition);
        vec2 fadeA = floor(gl_FragCoord.xy), fadeB = floor(fadeA * 0.5); float fadeN = fract(fadeB.x * 0.5 + fadeB.y * fadeB.y * 0.75) * 0.25 + fract(fadeA.x * 0.5 + fadeA.y * fadeA.y * 0.75);
        if (fadeD < 3.0 + fadeN * 1.5) discard; // 카메라 3m 안 잎은 지우고 3 ~ 4.5m 는 순서 무늬로 성기게 (예전 1.5 ~ 5.5m 무작위 점은 나무 속 카메라에서 화면 가득 검은 점)`)
      // 멀리서 밉맵 때문에 잎이 성겨지지 않게 알파를 키운다
      .replace('#include <alphatest_fragment>', `vec2 lodX = dFdx(vMapUv * vec2(1024.0, 768.0)), lodY = dFdy(vMapUv * vec2(1024.0, 768.0));
        float lodL = max(0.0, 0.5 * log2(max(dot(lodX, lodX), dot(lodY, lodY))));
        diffuseColor.a *= 1.0 + lodL * 0.28;
        #include <alphatest_fragment>`)
      // 양면 판의 뒷면도 바깥쪽 법선으로 빛을 받게
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;');
  };
  return m;
}

function fadeOnly(m, snowU) {
  m.onBeforeCompile = (sh) => {
    if (snowU) {
      // 눈 오는 날 관목 윗면이 하얘진다
      sh.uniforms.uSnow = snowU;
      sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvSnowUp = normal.y;').replace('#include <common>', '#include <common>\nvarying float vSnowUp;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow; varying float vSnowUp;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.94, 0.97), uSnow * smoothstep(0.3, 0.7, vSnowUp));');
    }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFadeWP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 fadeWP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fadeWP = instanceMatrix * fadeWP;
        #endif
        vFadeWP = (modelMatrix * fadeWP).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFadeWP;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float fadeD = distance(vFadeWP, cameraPosition);
        vec2 fadeA = floor(gl_FragCoord.xy), fadeB = floor(fadeA * 0.5); float fadeN = fract(fadeB.x * 0.5 + fadeB.y * fadeB.y * 0.75) * 0.25 + fract(fadeA.x * 0.5 + fadeA.y * fadeA.y * 0.75);
        if (fadeD < 1.2 + fadeN * 2.5) discard;`);
  };
  return m;
}

// ---------------------------------------------------------------- 심기
// plan: [{ sp: 수종 이름, x, z, s: 배율, rot }]
export function buildTreeMeshes(plan, terrain, opts) {
  const time = { value: 0 };
  const atlasObj = makeAtlas();
  atlasObj.paint(opts.season || 'summer', true);
  const atlas = atlasObj.tex;
  const S = makeSpecies(opts.low);
  const SH = makeShrubs();
  const leafMat = foliageMaterial(atlas, opts, time);
  const woodMat = fadeOnly(new THREE.MeshLambertMaterial({ map: paintBark(), vertexColors: true }));
  const shrubMat = fadeOnly(new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true }), opts.snowU);
  const group = new THREE.Group();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  const bySp = {};
  for (const t of plan) (bySp[t.sp] ||= []).push(t);
  // 나무마다 돌림·키·잎 색: 그 나무 자리로 씨앗 (한 줄 난수면 나무 하나가 늘거나 줄 때 뒤 나무가 모두 바뀐다)
  const at = (t) => rng(((Math.round(t.x * 10) * 73856093) ^ (Math.round(t.z * 10) * 19349663) ^ 9) >>> 0);
  for (const [name, list] of Object.entries(bySp)) {
    const sp = S[name], shrub = SH[name];
    const meshes = sp
      ? [new THREE.InstancedMesh(sp.crown, leafMat, list.length), new THREE.InstancedMesh(sp.woodGeo, woodMat, list.length)]
      : [new THREE.InstancedMesh(shrub, shrubMat, list.length)];
    list.forEach((t, i) => {
      const r = at(t);
      q.setFromAxisAngle(up, t.rot ?? r() * Math.PI * 2);
      sc.set(t.s, t.s * (t.sy ?? (0.92 + r() * 0.16)), t.s);
      p.set(t.x, t.y ?? terrain.heightAt(t.x, t.z) - 0.15, t.z);
      m.compose(p, q, sc);
      // 나무마다 잎 색을 조금씩 다르게
      const k = 0.88 + r() * 0.22;
      col.setRGB(k * (0.96 + r() * 0.08), k, k * (0.92 + r() * 0.1));
      for (const mesh of meshes) { mesh.setMatrixAt(i, m); if (mesh.material !== woodMat) mesh.setColorAt(i, col); }
    });
    for (const mesh of meshes) {
      mesh.castShadow = opts.shadows && (mesh.material === leafMat || mesh.material === woodMat || (!sp && list[0].s > 0.8));
      mesh.receiveShadow = opts.shadows && mesh.material !== leafMat;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
  let current = opts.season || 'summer';
  const setSeason = (season) => { if (season !== current) { current = season; atlasObj.paint(season); } };
  return { group, time, count: plan.length, setSeason };
}

export const SPECIES_R = { maple: 2.9, willow: 4.4, wcherry: 3.4, zelkova: 4.2, ginkgo: 2.6, cherry: 3.6, oak: 3.4, pine: 2.4, meta: 2.6, conifer: 2.3, boxwood: 0.8, azalea: 1.1, forsythia: 1.3, juniper: 0.9 };
