// 붓질 적기 (바닥 그림 world.js paintGround, 나무 잎 그림 trees.js makeAtlas): 화면 쪽은 2D 붓 대신 Brush 에 붓질을 적기만 하고,
// 그림 일꾼(paintworker.js)이 drawBrush 로 적힌 차례 그대로 캔버스에 그린다 (일꾼을 못 쓰면 화면 쪽에서 같은 함수로).
// 수는 Float64 로 그대로 적어 2D 붓에 바로 주던 값과 같다. 두 곳이 쓰는 붓 기능만 있다: 길(beginPath, moveTo, lineTo, quadraticCurveTo,
// closePath, arc, ellipse, rect), fill, stroke, clip, fillRect, clearRect, setLineDash, setTransform, save, restore, translate, rotate,
// 붓 값(fillStyle, strokeStyle, lineWidth, lineJoin, lineCap, globalAlpha, globalCompositeOperation), createPattern(화소 { w, h, data }).
// 붓 값을 읽을 수는 없다 (적기만 한다)
const PROPS = ['fillStyle', 'strokeStyle', 'lineWidth', 'lineJoin', 'lineCap', 'globalAlpha', 'globalCompositeOperation'];
const NUM = new Set(['lineWidth', 'globalAlpha']); // 수 값 (나머지는 글)
const PAT = 17; // fillStyle = 무늬

export class Brush {
  constructor() { this.a = new Float64Array(1 << 16); this.n = 0; this.s = []; this.si = new Map(); this.pats = []; }
  room(k) {
    if (this.n + k <= this.a.length) return;
    const b = new Float64Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b;
  }
  str(s) { let i = this.si.get(s); if (i === undefined) { i = this.s.length; this.s.push(s); this.si.set(s, i); } return i; }
  beginPath() { this.room(1); this.a[this.n++] = 0; }
  moveTo(x, y) { this.room(3); const a = this.a; a[this.n++] = 1; a[this.n++] = x; a[this.n++] = y; }
  lineTo(x, y) { this.room(3); const a = this.a; a[this.n++] = 2; a[this.n++] = x; a[this.n++] = y; }
  closePath() { this.room(1); this.a[this.n++] = 3; }
  fill() { this.room(1); this.a[this.n++] = 4; }
  stroke() { this.room(1); this.a[this.n++] = 5; }
  fillRect(x, y, w, h) { this.room(5); const a = this.a; a[this.n++] = 6; a[this.n++] = x; a[this.n++] = y; a[this.n++] = w; a[this.n++] = h; }
  arc(x, y, r, a0, a1) { this.room(6); const a = this.a; a[this.n++] = 7; a[this.n++] = x; a[this.n++] = y; a[this.n++] = r; a[this.n++] = a0; a[this.n++] = a1; }
  setLineDash(d) { this.room(2 + d.length); const a = this.a; a[this.n++] = 8; a[this.n++] = d.length; for (const v of d) a[this.n++] = v; }
  setTransform(p, q, r, s, t, u) { this.room(7); const a = this.a; a[this.n++] = 9; a[this.n++] = p; a[this.n++] = q; a[this.n++] = r; a[this.n++] = s; a[this.n++] = t; a[this.n++] = u; }
  save() { this.room(1); this.a[this.n++] = 18; }
  restore() { this.room(1); this.a[this.n++] = 19; }
  translate(x, y) { this.room(3); const a = this.a; a[this.n++] = 20; a[this.n++] = x; a[this.n++] = y; }
  rotate(t) { this.room(2); const a = this.a; a[this.n++] = 21; a[this.n++] = t; }
  rect(x, y, w, h) { this.room(5); const a = this.a; a[this.n++] = 22; a[this.n++] = x; a[this.n++] = y; a[this.n++] = w; a[this.n++] = h; }
  clip() { this.room(1); this.a[this.n++] = 23; }
  clearRect(x, y, w, h) { this.room(5); const a = this.a; a[this.n++] = 24; a[this.n++] = x; a[this.n++] = y; a[this.n++] = w; a[this.n++] = h; }
  ellipse(x, y, rx, ry, t, a0, a1) { this.room(8); const a = this.a; a[this.n++] = 25; a[this.n++] = x; a[this.n++] = y; a[this.n++] = rx; a[this.n++] = ry; a[this.n++] = t; a[this.n++] = a0; a[this.n++] = a1; }
  quadraticCurveTo(cx, cy, x, y) { this.room(5); const a = this.a; a[this.n++] = 26; a[this.n++] = cx; a[this.n++] = cy; a[this.n++] = x; a[this.n++] = y; }
  createPattern(img, rep) { this.pats.push({ w: img.w, h: img.h, data: img.data, rep }); return { pat: this.pats.length - 1 }; }
  // 일꾼에게 보낼 값 (적은 만큼만 베낀다: 큰 버퍼째 옮기지 않게)
  pack() { return { a: this.a.slice(0, this.n), s: this.s, pats: this.pats }; }
}
PROPS.forEach((name, k) => Object.defineProperty(Brush.prototype, name, {
  set(v) {
    this.room(2);
    if (name === 'fillStyle' && typeof v === 'object') { this.a[this.n++] = PAT; this.a[this.n++] = v.pat; return; }
    this.a[this.n++] = 10 + k; this.a[this.n++] = NUM.has(name) ? v : this.str(v);
  },
}));

// 적힌 붓질을 2D 붓 ctx 에 그린다. mk(w, h): 무늬 화소를 담을 캔버스 (화면 쪽 canvas 또는 일꾼 OffscreenCanvas)
export function drawBrush(ctx, { a: A, s: S, pats }, mk) {
  const P = pats.map(({ w, h, data, rep }) => {
    const c = mk(w, h); c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
    return ctx.createPattern(c, rep);
  });
  for (let i = 0; i < A.length;) {
    const op = A[i++];
    switch (op) {
      case 0: ctx.beginPath(); break;
      case 1: ctx.moveTo(A[i], A[i + 1]); i += 2; break;
      case 2: ctx.lineTo(A[i], A[i + 1]); i += 2; break;
      case 3: ctx.closePath(); break;
      case 4: ctx.fill(); break;
      case 5: ctx.stroke(); break;
      case 6: ctx.fillRect(A[i], A[i + 1], A[i + 2], A[i + 3]); i += 4; break;
      case 7: ctx.arc(A[i], A[i + 1], A[i + 2], A[i + 3], A[i + 4]); i += 5; break;
      case 8: { const n = A[i++], d = []; for (let k = 0; k < n; k++) d.push(A[i++]); ctx.setLineDash(d); break; }
      case 9: ctx.setTransform(A[i], A[i + 1], A[i + 2], A[i + 3], A[i + 4], A[i + 5]); i += 6; break;
      case PAT: ctx.fillStyle = P[A[i++]]; break;
      case 18: ctx.save(); break;
      case 19: ctx.restore(); break;
      case 20: ctx.translate(A[i], A[i + 1]); i += 2; break;
      case 21: ctx.rotate(A[i++]); break;
      case 22: ctx.rect(A[i], A[i + 1], A[i + 2], A[i + 3]); i += 4; break;
      case 23: ctx.clip(); break;
      case 24: ctx.clearRect(A[i], A[i + 1], A[i + 2], A[i + 3]); i += 4; break;
      case 25: ctx.ellipse(A[i], A[i + 1], A[i + 2], A[i + 3], A[i + 4], A[i + 5], A[i + 6]); i += 7; break;
      case 26: ctx.quadraticCurveTo(A[i], A[i + 1], A[i + 2], A[i + 3]); i += 4; break;
      default: {
        const name = op >= 10 && op < 10 + PROPS.length ? PROPS[op - 10] : null;
        if (!name) throw new Error('모르는 붓질 ' + op);
        ctx[name] = NUM.has(name) ? A[i] : S[A[i]]; i++;
      }
    }
  }
}
