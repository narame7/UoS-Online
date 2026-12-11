// 캔버스 붓질 적기: 2D 그리기 부름과 속성 바꾸기를 숫자 줄(Float64) + 글 목록에 적어 두었다가, 다른 캔버스(그림 일꾼의 OffscreenCanvas,
// 일꾼을 못 쓰면 화면 쪽 캔버스)에 같은 순서로 다시 부른다 (replayCanvas). 건물 외관 그림(facades.js)이 쓰는 것만 있다:
// 그림을 다시 읽거나(getImageData) 글자를 재는(measureText) 그림은 적을 수 없다
const OP = { fillRect: 1, strokeRect: 2, beginPath: 3, closePath: 4, moveTo: 5, lineTo: 6, arc: 7, fill: 8, clip: 9, save: 10, restore: 11, setTransform: 12,
  fillStyle: 13, fillGrad: 14, strokeStyle: 15, strokeGrad: 16, globalAlpha: 17, lineWidth: 18, grad: 19, stop: 20 };
const NARG = { 1: 4, 2: 4, 3: 0, 4: 0, 5: 2, 6: 2, 7: 6, 8: 0, 9: 0, 10: 0, 11: 0, 12: 6, 13: 1, 14: 1, 15: 1, 16: 1, 17: 1, 18: 1, 19: 5, 20: 3 };

export class CanvasRec {
  constructor() { this.a = new Float64Array(1 << 14); this.n = 0; this.strs = []; this.si = new Map(); this.ng = 0; this.st = {}; }
  room() { if (this.n + 8 > this.a.length) { const b = new Float64Array(this.a.length * 2); b.set(this.a); this.a = b; } return this.a; } // 한 부름은 7칸 이하
  op0(op) { const a = this.room(); a[this.n++] = op; }
  op1(op, x) { const a = this.room(); let n = this.n; a[n++] = op; a[n++] = x; this.n = n; }
  op2(op, x, y) { const a = this.room(); let n = this.n; a[n++] = op; a[n++] = x; a[n++] = y; this.n = n; }
  op4(op, x, y, z, w) { const a = this.room(); let n = this.n; a[n++] = op; a[n++] = x; a[n++] = y; a[n++] = z; a[n++] = w; this.n = n; }
  op6(op, p, q, r, s, t, u) { const a = this.room(); let n = this.n; a[n++] = op; a[n++] = p; a[n++] = q; a[n++] = r; a[n++] = s; a[n++] = t; a[n++] = u; this.n = n; }
  str(s) { if (typeof s !== 'string') s = String(s); let i = this.si.get(s); if (i === undefined) { i = this.strs.length; this.strs.push(s); this.si.set(s, i); } return i; }
  fillRect(x, y, w, h) { this.op4(1, x, y, w, h); }
  strokeRect(x, y, w, h) { this.op4(2, x, y, w, h); }
  beginPath() { this.op0(3); }
  closePath() { this.op0(4); }
  moveTo(x, y) { this.op2(5, x, y); }
  lineTo(x, y) { this.op2(6, x, y); }
  arc(x, y, r, a0, a1, ccw) { this.op6(7, x, y, r, a0, a1, ccw ? 1 : 0); }
  fill() { this.op0(8); }
  clip() { this.op0(9); }
  save() { this.op0(10); }
  restore() { this.op0(11); }
  setTransform(a, b, c, d, e, f) { this.op6(12, a, b, c, d, e, f); }
  createLinearGradient(x0, y0, x1, y1) {
    const id = this.ng++, me = this, a = this.room();
    a[this.n++] = 19; a[this.n++] = id; a[this.n++] = x0; a[this.n++] = y0; a[this.n++] = x1; a[this.n++] = y1;
    return { __grad: id, addColorStop(o, c) { const b = me.room(); b[me.n++] = 20; b[me.n++] = id; b[me.n++] = o; b[me.n++] = me.str(c); } };
  }
  set fillStyle(v) { this.st.fillStyle = v; if (typeof v !== 'string' && v && v.__grad !== undefined) this.op1(14, v.__grad); else this.op1(13, this.str(v)); }
  get fillStyle() { return this.st.fillStyle; }
  set strokeStyle(v) { this.st.strokeStyle = v; if (typeof v !== 'string' && v && v.__grad !== undefined) this.op1(16, v.__grad); else this.op1(15, this.str(v)); }
  get strokeStyle() { return this.st.strokeStyle; }
  set globalAlpha(v) { this.st.globalAlpha = v; this.op1(17, v); }
  get globalAlpha() { return this.st.globalAlpha; }
  set lineWidth(v) { this.st.lineWidth = v; this.op1(18, v); }
  get lineWidth() { return this.st.lineWidth; }
  take() { return { ops: this.a.slice(0, this.n), strs: this.strs }; }
}

// 적은 줄을 진짜 2D 맥락 g 에 다시 부른다
export function replayCanvas(g, { ops: a, strs }) {
  const G = [];
  for (let i = 0; i < a.length;) {
    const op = a[i++];
    switch (op) {
      case 1: g.fillRect(a[i], a[i + 1], a[i + 2], a[i + 3]); break;
      case 2: g.strokeRect(a[i], a[i + 1], a[i + 2], a[i + 3]); break;
      case 3: g.beginPath(); break;
      case 4: g.closePath(); break;
      case 5: g.moveTo(a[i], a[i + 1]); break;
      case 6: g.lineTo(a[i], a[i + 1]); break;
      case 7: g.arc(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], !!a[i + 5]); break;
      case 8: g.fill(); break;
      case 9: g.clip(); break;
      case 10: g.save(); break;
      case 11: g.restore(); break;
      case 12: g.setTransform(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]); break;
      case 13: g.fillStyle = strs[a[i]]; break;
      case 14: g.fillStyle = G[a[i]]; break;
      case 15: g.strokeStyle = strs[a[i]]; break;
      case 16: g.strokeStyle = G[a[i]]; break;
      case 17: g.globalAlpha = a[i]; break;
      case 18: g.lineWidth = a[i]; break;
      case 19: G[a[i]] = g.createLinearGradient(a[i + 1], a[i + 2], a[i + 3], a[i + 4]); break;
      case 20: G[a[i]].addColorStop(a[i + 1], strs[a[i + 2]]); break;
      default: throw new Error('replayCanvas: 모르는 부름 ' + op);
    }
    i += NARG[op];
  }
}
export { OP as CANVAS_OP };
