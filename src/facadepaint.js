// 건물 외관 붓질 (facades.js 가 쓰고, 그림 일꾼 paintworker.js 도 부른다: THREE 없이 캔버스 2D 붓질만).
// drawFacade(g, ge, spec, seed, scale): g 낮 그림, ge 밤 창문 불빛 그림(절반 크기) 캔버스의 2D 붓
export const BAY = 128, FLOOR = 128, PARA = 32;
export const FW = BAY * 4, FH = PARA + FLOOR * 6;
const Y = { para: 0, top: PARA, typ: PARA + FLOOR, ground: PARA + FLOOR * 5 }; // 캔버스 y (위가 0)

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}


// 색 밝히기·어둡게: THREE.Color 와 같은 셈 (sRGB 글 → 선형 → 흰색 쪽 섞기 또는 곱하기 → sRGB 글). 일꾼에서도 돌게 THREE 없이 적었다.
// '#rrggbb', '#rgb' 만 읽는다. 다른 꼴은 화면 쪽이 setShadeParse 로 준 THREE.Color 읽기를 쓴다 (일꾼에선 못 읽어 화면 쪽이 다시 그린다)
// 바탕 색은 한 번만 읽어 둔다 (벽돌 한 장마다 부른다)
const s2l = (c) => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4));
const l2s = (c) => (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055);
const to255 = (c) => Math.round(Math.max(0, Math.min(255, l2s(c) * 255)));
let parseOther = null;
export function setShadeParse(f) { parseOther = f; }
const SHADE_BASE = new Map();
function shadeBase(hex) {
  const m = /^\#([A-Fa-f\d]+)$/.exec(hex);
  if (m && m[1].length === 6) { const h = parseInt(m[1], 16); return [s2l((h >> 16 & 255) / 255), s2l((h >> 8 & 255) / 255), s2l((h & 255) / 255)]; }
  if (m && m[1].length === 3) return [0, 1, 2].map((i) => s2l(parseInt(m[1].charAt(i), 16) / 15));
  if (parseOther) return parseOther(hex);
  throw new Error('외관 색을 읽지 못함: ' + hex);
}
function shade(hex, k) {
  let b = SHADE_BASE.get(hex);
  if (!b) { b = shadeBase(hex); SHADE_BASE.set(hex, b); }
  let [r, g, bl] = b;
  if (k >= 0) { r += (1 - r) * k; g += (1 - g) * k; bl += (1 - bl) * k; } else { r *= 1 + k; g *= 1 + k; bl *= 1 + k; }
  return '#' + ('000000' + (to255(r) * 65536 + to255(g) * 256 + to255(bl)).toString(16)).slice(-6);
}

// ---------------------------------------------------------------- 벽 재료
function paintMaterial(g, r, o, mat, base, x, y, w, h) {
  g.fillStyle = base; g.fillRect(x, y, w, h);
  const jitter = (a) => `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * a})`;
  if (mat === 'brick') {
    const bw = 12, bh = 5;
    g.fillStyle = o.joint || 'rgba(220,210,200,.5)'; g.globalAlpha = 0.55; g.fillRect(x, y, w, h); g.globalAlpha = 1;
    for (let yy = y, row = 0; yy < y + h; yy += bh, row++) {
      for (let xx = x - (row % 2 ? bw / 2 : 0); xx < x + w; xx += bw) {
        const k = (r() - 0.5) * 0.16;
        g.fillStyle = shade(base, k);
        g.fillRect(Math.max(x, xx), yy, Math.min(bw - 1, x + w - xx, xx + bw - 1 - x), bh - 1);
      }
    }
  } else if (mat === 'tile' || mat === 'panel' || mat === 'stone') {
    const tw = o.tileW || 32, th = o.tileH || 24, va = mat === 'stone' ? 0.1 : mat === 'tile' ? 0.06 : 0.035;
    for (let yy = y, row = 0; yy < y + h; yy += th, row++) {
      const off = mat === 'stone' && row % 2 ? tw / 2 : 0;
      for (let xx = x - off; xx < x + w; xx += tw) {
        g.fillStyle = shade(base, (r() - 0.5) * va);
        g.fillRect(Math.max(x, xx), yy, Math.min(tw, x + w - xx), Math.min(th, y + h - yy));
      }
    }
    g.fillStyle = o.joint || shade(base, -0.12);
    for (let yy = y; yy < y + h; yy += th) g.fillRect(x, yy, w, 1);
    for (let yy = y, row = 0; yy < y + h; yy += th, row++) {
      const off = mat === 'stone' && row % 2 ? tw / 2 : 0;
      for (let xx = x - off; xx < x + w; xx += tw) if (xx >= x) g.fillRect(xx, yy, 1, Math.min(th, y + h - yy));
    }
  } else if (mat === 'concrete') {
    for (let i = 0; i < w * h / 60; i++) { g.fillStyle = jitter(0.07); g.fillRect(x + r() * w, y + r() * h, 2 + r() * 6, 1 + r() * 3); }
    g.fillStyle = 'rgba(0,0,0,.06)';
    for (let yy = y; yy < y + h; yy += 32) g.fillRect(x, yy, w, 1);
    for (let xx = x; xx < x + w; xx += 64) g.fillRect(xx, y, 1, h);
    g.fillStyle = 'rgba(0,0,0,.12)';
    for (let yy = y + 8; yy < y + h; yy += 16) for (let xx = x + 10; xx < x + w; xx += 21) g.fillRect(xx, yy, 1.5, 1.5);
    if (o.boards) for (let xx = x; xx < x + w; xx += 5) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.06})`; g.fillRect(xx, y, 2 + r() * 3, h); }
    // grooves: 거푸집 판 사이 세로 홈 (px 간격, 법학관 사진: 0.6m 쯤마다 또렷한 세로 줄)
    if (o.grooves) { g.fillStyle = 'rgba(0,0,0,.2)'; for (let xx = x + o.grooves / 2; xx < x + w; xx += o.grooves) g.fillRect(xx, y, 1.5, h); }
  } else if (mat === 'stucco') {
    for (let i = 0; i < w * h / 40; i++) { g.fillStyle = jitter(0.05); g.fillRect(x + r() * w, y + r() * h, 1 + r() * 3, 1 + r() * 2); }
  } else if (mat === 'metal') {
    for (let xx = x; xx < x + w; xx += 6) {
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(xx, y, 2, h);
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(xx + 3, y, 1, h);
    }
  }
  // 빗물 얼룩 약간
  if (mat !== 'plain') for (let i = 0; i < w / 40; i++) {
    const sx = x + r() * w, grd = g.createLinearGradient(0, y, 0, y + h);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.05)');
    g.fillStyle = grd; g.fillRect(sx, y, 3 + r() * 8, h);
  }
}

// ---------------------------------------------------------------- 유리
function glassRect(g, ge, r, o, x, y, w, h, litP, split = 1, frame = o.frame) {
  const grd = g.createLinearGradient(x, y, x + w * 0.3, y + h);
  grd.addColorStop(0, o.glass[1]); grd.addColorStop(0.55, o.glass[0]); grd.addColorStop(1, shade(o.glass[0], -0.15));
  g.fillStyle = grd; g.fillRect(x, y, w, h);
  // 하늘 반사
  g.fillStyle = 'rgba(255,255,255,.07)';
  g.beginPath(); g.moveTo(x + w * 0.15, y); g.lineTo(x + w * 0.45, y); g.lineTo(x + w * 0.2, y + h); g.lineTo(x, y + h); g.lineTo(x, y + h * 0.6); g.fill();
  const seg = w / split;
  for (let s = 0; s < split; s++) {
    const sx = x + s * seg;
    // 블라인드, 커튼
    if (r() < (o.blinds ?? 0.3)) { g.fillStyle = r() < 0.5 ? 'rgba(230,226,214,.55)' : 'rgba(200,205,210,.45)'; g.fillRect(sx + 1, y + 1, seg - 2, h * (0.2 + r() * 0.5)); }
    if (r() < litP) {
      ge.fillStyle = r() < 0.75 ? '#ffd9a0' : '#d6ebff';
      ge.fillRect(sx + 1, y + 1, seg - 2, h - 2);
    }
  }
  g.fillStyle = frame;
  for (let s = 1; s < split; s++) g.fillRect(x + s * seg - 1.5, y, 3, h);
  if (o.panes) { // panes { cols, rows, top, topCols, topRows }: 창살 격자 (top 위 칸 높이 비율, 그 밑 굵은 가로대)
    const P = o.panes, ht = h * (P.top || 0);
    const grid = (y0, hh, c, n) => { for (let k = 1; k < c; k++) g.fillRect(x + k * w / c - 1, y0, 2, hh); for (let k = 1; k < n; k++) g.fillRect(x, y0 + k * hh / n - 1, w, 2); };
    if (ht) { grid(y, ht, P.topCols || 2, P.topRows || 2); g.fillRect(x, y + ht - 3, w, 6); }
    grid(y + ht, h - ht, P.cols || 4, P.rows || 4);
  }
  g.strokeStyle = frame; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  // 안쪽 그림자(깊이)
  g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 3, y + 3, w - 6, 3); g.fillRect(x + 3, y + 3, 3, h - 6);
}

function archPath(g, x, y, w, h) {
  const rr = w / 2;
  g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + rr); g.arc(x + rr, y + rr, rr, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath();
}

function acUnit(g, x, y) {
  g.fillStyle = '#d5d6d2'; g.fillRect(x, y, 18, 12);
  g.fillStyle = '#9a9c98'; g.beginPath(); g.arc(x + 11, y + 6, 4, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + 12, 18, 2);
}

// ---------------------------------------------------------------- 층 하나
function paintFloor(g, ge, r, o, y0, kind) {
  const W = FW, F = FLOOR;
  const win = kind === 'top' && o.top && o.top !== 'same' ? o.top : o.win;
  if (kind === 'top' && win === 'glass') return paintGlassFloor(g, ge, r, o, y0, (o.fins ?? 5) > 0);
  if (win === 'none') return;
  const litP = 0.17; // 저녁에 불 켜진 창 비율 (사용자: 실제는 많이 안 켜져 있다)
  const wh = F * (o.winH ?? 0.5), wy = y0 + (F - wh) * 0.42;
  if (win === 'punched' || win === 'pair' || win === 'arch' || win === 'round' || win === 'slit') {
    const per = win === 'pair' ? 2 : win === 'slit' ? (o.split || 4) : 1;
    for (let b = 0; b < 4; b++) {
      const bx = b * BAY, cellW = BAY / per;
      if (o.accentBay === b && o.accent) paintMaterial(g, r, o, 'panel', o.accent, bx, y0, BAY, F);
      for (let k = 0; k < per; k++) {
        const ww = win === 'slit' ? cellW * 0.42 * (o.winW ?? 1) * 2 : cellW * (o.winW ?? 0.5) * (win === 'pair' ? 1.6 : 1);
        const wx = bx + k * cellW + (cellW - Math.min(ww, cellW - 4)) / 2, w2 = Math.min(ww, cellW - 4);
        if (win === 'round') {
          const rr = Math.min(w2, wh) / 2, cx = wx + w2 / 2, cy = wy + wh / 2;
          // 둘레 판(surround)은 네모 판에 둥근 창, 판 아래쪽에 환기구 (생활관 사진)
          if (o.surround) { const sq = rr + 11; g.fillStyle = o.surround; g.fillRect(cx - sq, cy - sq, sq * 2, sq * 2 + 12); }
          g.fillStyle = 'rgba(70,72,74,.7)'; g.fillRect(cx - rr * 0.7, cy + rr + 8, rr * 1.4, 6);
          g.fillStyle = o.frame; g.beginPath(); g.arc(cx, cy, rr + 3, 0, Math.PI * 2); g.fill();
          g.save(); g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.clip();
          glassRect(g, ge, r, o, cx - rr, cy - rr, rr * 2, rr * 2, litP, 1, 'rgba(0,0,0,0)'); g.restore();
          continue;
        }
        if (o.surround) { g.fillStyle = o.surround; g.fillRect(wx - 9, wy - 8, w2 + 18, wh + 16); }
        if (win === 'arch') {
          const ah = wh * 1.1;
          g.fillStyle = o.frame; archPath(g, wx - 3, wy - 3 - wh * 0.1, w2 + 6, ah + 6); g.fill();
          g.save(); archPath(g, wx, wy - wh * 0.1, w2, ah); g.clip();
          glassRect(g, ge, r, o, wx, wy - wh * 0.1, w2, ah, litP, o.split || 1); g.restore();
        } else {
          glassRect(g, ge, r, o, wx, wy, w2, wh, litP, win === 'slit' ? 1 : (o.split || 1));
        }
        if (o.apron) { g.fillStyle = o.apron; g.fillRect(wx, wy + wh, w2, wh * (o.apronH ?? 0.3)); }
        if (o.sill) { g.fillStyle = o.sill; g.fillRect(wx - 4, wy + wh, w2 + 8, 5); }
        // lintel: 창 위 돌 상인방 (창보다 조금 넓은 밝은 띠와 밑 그늘), vents: 칸 경계(창 사이)에 세로로 늘어선 작은 환기 구멍 두 줄
        if (o.lintel && win !== 'arch') { g.fillStyle = o.lintel; g.fillRect(wx - 5, wy - 11, w2 + 10, 8); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(wx - 5, wy - 3, w2 + 10, 2); }
        if (o.vents && k === 0) {
          g.fillStyle = o.vents;
          for (const vx of b === 0 ? [0, W] : [bx]) for (let yy = wy + 2; yy < wy + wh - 4; yy += 8) { g.fillRect(vx - 6, yy, 3, 5); g.fillRect(vx + 3, yy, 3, 5); }
        }
        if (o.awning) { // 창 위 천 차양 (정면에서 본 비스듬한 천: 위 밝은 선, 아래 그늘, 흰 글자 줄)
          const ax = wx - 8, aw = w2 + 16, ah = Math.min(30, wh * 0.48), ay = wy - ah * 0.4;
          g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(wx, ay + ah, w2, 7);
          g.fillStyle = o.awning; g.fillRect(ax, ay, aw, ah);
          g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(ax, ay, aw, 3);
          g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(ax, ay + ah - 3, aw, 3);
          g.fillStyle = 'rgba(240,240,240,.8)'; g.fillRect(ax + aw * 0.32, ay + ah * 0.45, aw * 0.36, 2);
        }
        if (o.ac && kind !== 'ground' && r() < o.ac) acUnit(g, wx + w2 / 2 - 9 + (r() - 0.5) * 20, wy + wh + 7);
      }
    }
  } else if (win === 'stagger') {
    // 정보기술관 (캠퍼스맵 19번 사진): 칸을 네 쪽으로 나눠 한두세 쪽을 이은 창, 층마다 자리가 엇갈린다. 쪽 경계마다 세로 골(ribs)
    const S4 = BAY / 4;
    if (o.ribs) for (let x = 0; x < W; x += S4) { g.fillStyle = o.ribs; g.fillRect(x - 1, y0, 3, F); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + 2, y0, 2, F); }
    for (let b = 0; b < 4; b++) {
      const n = r() < 0.55 ? 2 : r() < 0.78 ? 3 : 1, s0 = Math.floor(r() * (5 - n)), x = b * BAY + s0 * S4 + 3, w2 = n * S4 - 6;
      g.fillStyle = o.frame; g.fillRect(x - 3, wy - 3, w2 + 6, wh + 6);
      glassRect(g, ge, r, o, x, wy, w2, wh, litP, n);
    }
  } else if (win === 'ribbon') {
    if (o.spandrel) { g.fillStyle = o.spandrel; g.fillRect(0, y0, W, F); }
    glassRect(g, ge, r, o, 0, wy, W, wh, litP, (o.split || 3) * 4);
    if (o.sill) { g.fillStyle = o.sill; g.fillRect(0, wy + wh, W, 7); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, wy + wh + 7, W, 2); }
    if (o.lintel) { g.fillStyle = o.lintel; g.fillRect(0, wy - 6, W, 6); }
    if (o.ac && kind !== 'ground') for (let b = 0; b < 4; b++) if (r() < o.ac) acUnit(g, b * BAY + 20 + r() * 80, wy + wh + 12);
  } else if (win === 'curtain' || win === 'fins') {
    paintGlassFloor(g, ge, r, o, y0, win === 'fins');
  } else if (win === 'pv') { // 건물 일체형 태양광판: 아래 판 줄, 가운데 유리 띠, 위 판 줄 (칸마다 두 장, 밝은 회색 틀, 잔 셀 격자)
    const mw = BAY / 2, fc = o.pvFrame || '#8f9498';
    g.fillStyle = fc; g.fillRect(0, y0, W, F);
    const row = (ry, rh) => {
      for (let i = 0; i < 8; i++) {
        const x = i * mw;
        const grd = g.createLinearGradient(x, ry, x + mw * 0.5, ry + rh); grd.addColorStop(0, '#2e3c50'); grd.addColorStop(1, '#151d28');
        g.fillStyle = grd; g.fillRect(x + 3, ry + 3, mw - 6, rh - 6);
        g.fillStyle = 'rgba(150,170,195,.2)';
        for (let cx = x + 10; cx < x + mw - 4; cx += 8) g.fillRect(cx, ry + 3, 1, rh - 6);
        for (let cy = ry + 10; cy < ry + rh - 4; cy += 8) g.fillRect(x + 3, cy, mw - 6, 1);
      }
    };
    const hTop = Math.round(F * 0.33), hGlass = Math.round(F * 0.36);
    row(y0, hTop);
    glassRect(g, ge, r, o, 0, y0 + hTop, W, hGlass, litP, (o.split || 4) * 4, o.frame);
    row(y0 + hTop + hGlass, F - hTop - hGlass);
  } else if (win === 'grid') {
    // 기둥과 슬래브가 만드는 격자, 그 안에 깊이 들어간 창
    const pier = o.gridPier || 16, slab = 14;
    g.fillStyle = o.spandrel || shade(o.wall, -0.06);
    for (let b = 0; b < 4; b++) {
      const x = b * BAY + pier / 2, w = BAY - pier;
      g.fillRect(x, y0 + slab, w, F - slab * 2);
      const gw = w * (o.winW ?? 0.8), gh = (F - slab * 2) * (o.winH ?? 0.6);
      const gx = x + (w - gw) / 2, gy = y0 + slab + 4;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(gx - 4, gy - 4, gw + 8, gh + 8);
      glassRect(g, ge, r, o, gx, gy, gw, gh, litP, o.split || 2);
      if (o.ac && r() < o.ac) acUnit(g, gx + 6 + r() * (gw - 30), gy + gh + 6);
      // 기둥과 슬래브 그림자로 깊이 표현
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, y0 + slab, w, 6); g.fillRect(x, y0 + slab, 5, F - slab * 2);
    }
  }
  if (o.glassBay != null) {
    const bx = o.glassBay * BAY;
    g.fillStyle = o.frame; g.fillRect(bx, y0, BAY, F);
    glassRect(g, ge, r, { ...o, glass: o.bayGlass || o.glass }, bx + 6, y0, BAY - 12, F - 10, 0.45, 2);
  }
  if (o.band) { g.fillStyle = o.band; g.fillRect(0, y0 + F - 7, W, 7); }
  if (o.piers) paintPiers(g, o, y0, F);
}

function paintPiers(g, o, y0, h) {
  const w = o.pierW || 10;
  for (let b = 0; b < 4; b++) {
    const x = b * BAY + BAY - w / 2;
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + w, y0, 4, h);
    g.fillStyle = o.piers; g.fillRect(x, y0, w, h);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y0, 2, h);
  }
}

function paintGlassFloor(g, ge, r, o, y0, fins) {
  const W = FW, F = FLOOR, band = 12;
  glassRect(g, ge, r, o, 0, y0, W, F - band, 0.45, (o.split || 3) * 4);
  g.fillStyle = o.band || o.frame; g.fillRect(0, y0 + F - band, W, band);
  g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, y0 + F - band - 3, W, 3);
  if (fins) {
    const n = (o.fins || 6) * 4, step = W / n;
    for (let i = 0; i < n; i++) {
      const x = i * step + step * 0.3;
      const fw = o.finW || 6;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + fw - 1, y0, 3, F);
      g.fillStyle = o.fin || '#eeeeea'; g.fillRect(x, y0, fw, F);
    }
  }
}

function paintGround(g, ge, r, o, y0) {
  paintGroundBody(g, ge, r, o, y0);
  if (o.piers && o.groundPiers) paintPiers(g, o, y0, FLOOR); // 세로 날개가 1층 유리 사이로도 땅까지 (배봉관 가운데 현관 사진)
  if (o.groundCap) { // 돌 난간: 위 손잡이, 동자 사이 틈, 아래 띠
    const h = FLOOR * 0.17;
    g.fillStyle = o.groundCap; g.fillRect(0, y0, FW, h);
    g.fillStyle = 'rgba(0,0,0,.38)'; for (let x = 2; x < FW; x += 9) g.fillRect(x, y0 + 5, 4, h - 9);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y0 + h, FW, 3);
  }
}
function paintGroundBody(g, ge, r, o, y0) {
  const W = FW, F = FLOOR, kind = o.ground || 'same';
  if (kind === 'same') return paintFloor(g, ge, r, o.groundWinH ? { ...o, winH: o.groundWinH, ac: 0 } : o, y0, 'ground'); // groundWinH: 1층만 키 큰 창
  if (kind === 'blank') return paintMaterial(g, r, o, o.groundMat || o.mat, o.groundWall || o.wall, 0, y0, W, F); // 창 없는 1층 (유리 로비 같은 것은 building_overrides windows 로)
  if (kind === 'solid') {
    paintMaterial(g, r, o, o.groundMat || o.mat, o.groundWall || o.wall, 0, y0, W, F);
    const oo = { ...o, winW: 0.5, winH: 0.42, sill: null, ac: 0 };
    paintFloor(g, ge, r, { ...oo, win: 'punched' }, y0, 'ground');
    return;
  }
  const frame = o.groundFrame || o.frame;
  if (kind === 'glass' || kind === 'shop') {
    const gy = y0 + F * 0.16, gh = F * 0.84 - 4;
    if (kind === 'shop') { // 간판 띠
      for (let b = 0; b < 4; b++) {
        const cols = ['#c8463c', '#2f6db3', '#f0b429', '#3d9a5b', '#e0e0e0', '#8a3fa0'];
        g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(b * BAY + 4, y0 + 4, BAY - 8, F * 0.13);
        ge.fillStyle = 'rgba(255,240,200,.8)'; ge.fillRect(b * BAY + 4, y0 + 4, BAY - 8, F * 0.13);
      }
    } else { g.fillStyle = frame; g.fillRect(0, y0 + F * 0.08, W, F * 0.08); }
    glassRect(g, ge, r, o, 0, gy, W, gh, kind === 'shop' ? 0.9 : 0.7, 12, frame);
    // 문
    const dx = BAY * 1 + 34; g.fillStyle = 'rgba(20,25,30,.55)'; g.fillRect(dx, gy + gh * 0.3, 60, gh * 0.7);
    g.fillStyle = frame; g.fillRect(dx + 29, gy + gh * 0.3, 2, gh * 0.7);
  } else if (kind === 'pilotis' || kind === 'arcade') {
    const grd = g.createLinearGradient(0, y0, 0, y0 + F);
    grd.addColorStop(0, '#1f2226'); grd.addColorStop(1, '#3a3d40');
    g.fillStyle = grd; g.fillRect(0, y0, W, F);
    if (kind === 'arcade') glassRect(g, ge, r, { ...o, glass: [shade(o.glass[0], -0.3), shade(o.glass[1], -0.35)] }, 0, y0 + F * 0.22, W, F * 0.72, 0.6, 12, frame);
    else paintPilotiBays(g, ge, r, y0, F);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y0, W, 8);
    for (let b = 0; b <= 4; b++) { // 기둥
      const x = b * BAY - 9;
      paintMaterial(g, r, o, o.mat === 'brick' ? 'brick' : 'plain', o.wall, Math.max(0, x), y0, 18, F);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 15, y0, 3, F);
    }
  }
}

// 다세대 빌라 1층 필로티 주차장 (길에서 들여다본 모습): 형광등 달린 천장, 어두운 안쪽 벽, 바닥 주차선,
// 칸마다 코를 안쪽으로 넣고 선 차의 뒷모습(뒷유리, 빨간 미등, 흰 번호판, 바퀴) 또는 공동현관 유리문.
// 예전엔 검은 면에 색 네모 둘(차 옆모습)이라 가까이서 보면 무엇인지 알 수 없었다. 칸(BAY 128px) = 3.4m, 층(128px) = 3m 남짓
function paintPilotiBays(g, ge, r, y0, F) {
  const W = FW, px = BAY / 3.4, py = F / 3.0; // m 당 px
  g.fillStyle = '#6a6d70'; g.fillRect(0, y0, W, F * 0.13); // 천장 (형광등 빛)
  g.fillStyle = '#3c3f43'; g.fillRect(0, y0 + F * 0.13, W, F * 0.75); // 안쪽 벽
  g.fillStyle = 'rgba(255,255,255,.05)'; for (let x = 0; x < W; x += 32) g.fillRect(x, y0 + F * 0.13, 1, F * 0.75); // 벽 판 이음
  g.fillStyle = '#56585b'; g.fillRect(0, y0 + F * 0.88, W, F * 0.12); // 바닥
  let door = Math.floor(r() * 4);
  for (let b = 0; b < 4; b++) {
    const bx = b * BAY;
    g.fillStyle = '#eef0f0'; g.fillRect(bx + BAY * 0.3, y0 + F * 0.045, BAY * 0.4, 3); // 천장 형광등
    ge.fillStyle = 'rgba(235,245,255,.9)'; ge.fillRect(bx + BAY * 0.3, y0 + F * 0.045, BAY * 0.4, 3);
    g.fillStyle = 'rgba(240,240,230,.55)'; g.fillRect(bx + 4, y0 + F * 0.93, 3, F * 0.07); // 주차선 끝
    if (b === door) { // 공동현관: 유리문 두 짝, 안은 밝은 계단실
      const dw = 1.6 * px, dh = 2.2 * py, dx = bx + (BAY - dw) / 2, dy = y0 + F * 0.88 - dh;
      g.fillStyle = '#6f6a60'; g.fillRect(dx - 4, dy - 4, dw + 8, dh + 4);
      g.fillStyle = '#9fb0b8'; g.fillRect(dx, dy, dw, dh);
      ge.fillStyle = 'rgba(255,236,190,.7)'; ge.fillRect(dx, dy, dw, dh);
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(dx + 3, dy + 3, dw * 0.18, dh - 6);
      g.fillStyle = '#3d4246'; g.fillRect(dx + dw / 2 - 1, dy, 2, dh); g.fillRect(dx, dy + dh * 0.45, dw, 2);
      g.fillStyle = '#b8b2a4'; g.fillRect(dx + dw + 8, dy + dh * 0.35, 0.5 * px, 0.6 * py); // 우편함
      door = -1; continue;
    }
    if (r() < 0.25) continue; // 빈 칸
    const cw = (1.75 + r() * 0.1) * px, ch = (1.45 + r() * 0.25) * py, cx = bx + (BAY - cw) / 2 + (r() - 0.5) * 10, fy = y0 + F * 0.97;
    const cc = ['#e9eaea', '#e9eaea', '#1d2023', '#8e9398', '#5d6266', '#2f4a6e', '#9b2c26'][Math.floor(r() * 7)];
    g.fillStyle = '#141516'; g.fillRect(cx + cw * 0.06, fy - 0.35 * py, cw * 0.2, 0.35 * py); g.fillRect(cx + cw * 0.74, fy - 0.35 * py, cw * 0.2, 0.35 * py); // 바퀴
    const by = fy - ch, bodyTop = by + ch * 0.42;
    g.fillStyle = cc; // 몸통 (위는 좁은 지붕)
    g.beginPath(); g.moveTo(cx, fy - 0.25 * py); g.lineTo(cx, bodyTop + 4); g.lineTo(cx + cw * 0.14, by + 3); g.lineTo(cx + cw * 0.86, by + 3); g.lineTo(cx + cw, bodyTop + 4); g.lineTo(cx + cw, fy - 0.25 * py); g.closePath(); g.fill();
    g.fillStyle = '#1b2228'; g.fillRect(cx + cw * 0.17, by + ch * 0.1, cw * 0.66, ch * 0.28); // 뒷유리
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(cx + cw * 0.2, by + ch * 0.12, cw * 0.2, ch * 0.08);
    g.fillStyle = '#c21f1f'; g.fillRect(cx + 2, bodyTop + 6, cw * 0.17, ch * 0.1); g.fillRect(cx + cw * 0.83 - 2, bodyTop + 6, cw * 0.17, ch * 0.1); // 미등
    g.fillStyle = '#f2f2ee'; g.fillRect(cx + cw * 0.38, bodyTop + ch * 0.2, cw * 0.24, ch * 0.09); // 번호판
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(cx, fy - 0.3 * py, cw, 0.08 * py); // 범퍼 그늘
  }
}

// ---------------------------------------------------------------- 외관 한 장
export function drawFacade(g, ge, spec, seed, scale = 1) {
  const o = spec;
  g.setTransform(scale, 0, 0, scale, 0, 0); ge.setTransform(scale / 2, 0, 0, scale / 2, 0, 0);
  const r = rng(seed);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, FW, FH);
  paintMaterial(g, r, o, o.mat || 'plain', o.wall, 0, 0, FW, FH);
  // 옥상 난간
  if (o.parapet) paintMaterial(g, r, o, o.parapetMat || (o.mat === 'brick' ? 'brick' : 'plain'), o.parapet, 0, Y.para, FW, PARA);
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, 0, FW, 4);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, PARA - 3, FW, 3);
  if (o.coping) { g.fillStyle = o.coping; g.fillRect(0, 0, FW, 6); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 6, FW, 2); }
  if (o.piers && o.piersTop) paintPiers(g, o, 0, PARA);
  // 맨 위층만 다른 벽과 창 (topFloor), ledge: 창 밑 내민 선반
  const ot = o.topFloor ? { ...o, ...o.topFloor } : o;
  if (o.topFloor?.wall) paintMaterial(g, r, ot, ot.mat || 'plain', ot.wall, 0, Y.top, FW, FLOOR);
  if (ot.ledge) {
    const ly = Y.top + (FLOOR - FLOOR * (ot.winH ?? 0.5)) * 0.42 + FLOOR * (ot.winH ?? 0.5);
    g.fillStyle = ot.ledge; g.fillRect(0, ly, FW, 9); g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(0, ly + 9, FW, 4);
  }
  paintFloor(g, ge, r, ot, Y.top, 'top');
  for (let f = 0; f < 4; f++) {
    const y = Y.typ + f * FLOOR;
    if (f === 3 && o.ground2) { // 맨 아래 보통 층 줄 = 둘째 층 (world.js 가 따로 붙인다)
      paintMaterial(g, r, o, o.groundMat || o.mat, o.groundWall || o.wall, 0, y, FW, FLOOR);
      paintFloor(g, ge, r, { ...o, win: o.ground2, surround: null, ac: 0 }, y, 'typ');
      continue;
    }
    paintFloor(g, ge, r, o, y, 'typ');
  }
  paintGround(g, ge, r, o, Y.ground);
}
