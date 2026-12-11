// 틈 메우기 2) 메움 셈 (paths.js gapRaster 가 칠한 격자 T 로): 포장 면 사이 폭 1.6m 이하 잔디 띠를 옆 포장으로 메운다.
// 숫자 격자만 쓰니 길 깔기 일꾼(pathworker.js)에서도 돈다. 칸 값: 0 잔디, K.* 포장 종류, GAP_FIELD 운동장·코트, GAP_KEEP 지킬 곳(꽃밭, 물, 캠퍼스 밖)
export const GAP_R = 0.25, GAP_MAXW = 1.6, GAP_KEEP = 15, GAP_FIELD = 9;

export function gapsFrom({ T, NX, NZ, bx0, bz0, K }) {
  const R = GAP_R, MAXW = GAP_MAXW, KEEP = GAP_KEEP;
  const cx = (i) => bx0 + (i + 0.5) * R, cz = (j) => bz0 + (j + 0.5) * R;
  const hard = (v) => v > 0 && v < KEEP;
  const lim = Math.round(MAXW / R), F = new Uint8Array(NX * NZ);
  const pref = [K.apron, K.slab, K.white, K.brick, K.walk, K.lot, K.island];
  // 네 방향마다 잔디 칸이 이어진 토막을 찾는다. 격자를 행 차례로 한 번 훑어, 칸마다 네 방향 각각 토막 첫 칸(그 방향 바로 앞 칸이
  // 잔디가 아닌 칸)이면 앞으로 L + 1 칸까지 걸어 본다. 토막은 한 방향 안에서 겹치지 않는다. 방향 차례(앞 방향 메움이 이긴다)는
  // 칸에 방향 번호를 위 4비트로 같이 적어 지킨다 (메움 값은 8 이하): 번호가 더 작은 방향만 덮어쓰고, 다 훑은 뒤 번호를 지운다.
  // 예전엔 방향마다 격자 전체를 따로 훑었다 (결과 같음). 격자 밖 앞 칸은 KEEP 로 친다
  {
    const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]].map(([di, dj], d) => ({ di, dj, d, L: di && dj ? Math.floor(lim / Math.SQRT2) : lim, diag: di && dj ? Math.SQRT2 : 1, dq: dj * NX + di }));
    for (let j = 0; j < NZ; j++) {
      for (let i = 0, q = j * NX; i < NX; i++, q++) {
        if (T[q]) continue;
        for (const { di, dj, d, L, diag, dq } of DIRS) {
          const pi = i - di, pj = j - dj, prev = pj >= 0 && pj < NZ && pi >= 0 && pi < NX ? T[q - dq] : KEEP;
          if (!prev) continue; // 토막 가운데
          if (!hard(prev)) continue; // 앞이 KEEP·운동장이면 이 토막은 안 메운다
          let run = 1, ii = i + di, jj = j + dj, v = 0;
          while (ii >= 0 && jj >= 0 && ii < NX && jj < NZ) { v = T[jj * NX + ii]; if (v) break; if (++run > L) break; ii += di; jj += dj; }
          if (!v || run > L || !hard(v)) continue;
          let f = 0;
          if (prev === K.car && v === K.car) f = run * R * diag <= 0.75 ? K.car : 0;
          else f = pref.find((p) => p === prev || p === v);
          if (!f) continue;
          const tag = f | (d << 4);
          for (let k = 0, qq = q; k < run; k++, qq += dq) { const o = F[qq]; if (!o || o >> 4 > d) F[qq] = tag; }
        }
      }
    }
    for (let q = 0; q < F.length; q++) F[q] &= 15;
  }
  // 쐐기 끝 톱니 없애기: 네 방향으로만 재면 비스듬한 쐐기(ㄱ자 갈림 안쪽, 비스듬히 만나는 보도 사이)에서 메움 끝이 줄마다 달라
  // 0.5 ~ 1m 계단(톱니)이 된다. 지름 MAXW 원이 통째로 들어가는 잔디(꽃밭 · 물 · 캠퍼스 밖도 원이 들어갈 수 있는 곳으로 친다)는
  // 메우지 않고, 원이 안 들어가는 얇은 잔디는 이웃 메움 색으로 이어 메운다 (4칸 = 1m 까지). 메움 끝이 원호가 된다.
  // 거리는 5-7 챔퍼 (한 칸 5, 대각 7)
  const F0 = F.slice(); // 네 방향 메움 (조경이 나무를 두지 않는 칸은 이것도 그대로 둔다: 이 다듬기로 나무 자리가 바뀌지 않게)
  {
    const N = NX * NZ, INF = 60000, D = new Uint16Array(N), RR = Math.round((MAXW / 2 / R) * 5);
    const chamfer = () => {
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const q = j * NX + i; let v = D[q]; if (!v) continue;
        if (i > 0) v = Math.min(v, D[q - 1] + 5);
        if (j > 0) { v = Math.min(v, D[q - NX] + 5); if (i > 0) v = Math.min(v, D[q - NX - 1] + 7); if (i + 1 < NX) v = Math.min(v, D[q - NX + 1] + 7); }
        D[q] = Math.min(v, INF);
      }
      for (let j = NZ - 1; j >= 0; j--) for (let i = NX - 1; i >= 0; i--) {
        const q = j * NX + i; let v = D[q]; if (!v) continue;
        if (i + 1 < NX) v = Math.min(v, D[q + 1] + 5);
        if (j + 1 < NZ) { v = Math.min(v, D[q + NX] + 5); if (i + 1 < NX) v = Math.min(v, D[q + NX + 1] + 7); if (i > 0) v = Math.min(v, D[q + NX - 1] + 7); }
        D[q] = Math.min(v, INF);
      }
    };
    for (let q = 0; q < N; q++) D[q] = hard(T[q]) ? 0 : INF; // 포장에서 떨어진 거리
    chamfer();
    for (let q = 0; q < N; q++) D[q] = D[q] > RR ? 0 : INF;  // 원 가운데가 될 수 있는 칸에서 떨어진 거리
    chamfer();
    const thin = (q) => !T[q] && D[q] > RR; // 어떤 원에도 들지 않는 잔디
    let left = [];
    for (let q = NX; q < N - NX; q++) {
      if (!thin(q)) { F[q] = 0; continue; }
      if (!F[q]) left.push(q);
    }
    for (let it = 0; it < 4 && left.length; it++) {
      const add = [], rest = [];
      for (const q of left) { const v = F[q - 1] || F[q + 1] || F[q - NX] || F[q + NX]; if (v) add.push(q, v); else rest.push(q); }
      if (!add.length) break;
      for (let k = 0; k < add.length; k += 2) F[add[k]] = add[k + 1];
      left = rest;
    }
  }
  // 포장 쪽으로 한 칸 더
  const G = F.slice();
  for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const v = F[j * NX + i]; if (!v) continue;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const q = (j + dj) * NX + i + di; if (!G[q] && hard(T[q])) G[q] = v; }
  }
  // 줄마다 같은 종류가 이어지는 칸을 한 직사각형으로
  const rects = [], cells = [];
  for (let j = 0; j < NZ; j++) {
    for (let i = 0; i < NX;) {
      const v = G[j * NX + i]; if (!v) { i++; continue; }
      let e = i; while (e + 1 < NX && G[j * NX + e + 1] === v) e++;
      rects.push([bx0 + i * R, bz0 + j * R, bx0 + (e + 1) * R, bz0 + (j + 1) * R, v]);
      i = e + 1;
    }
  }
  for (let q = 0; q < NX * NZ; q++) if (F[q] || F0[q]) cells.push(cx(q % NX), cz(Math.floor(q / NX)));
  // 메움 가장자리 계단을 비스듬히: 잔디 칸의 이웃 두 칸(가로 하나, 세로 하나)이 같은 메움이면 그 모서리 쪽 반 칸(세모)도 깐다
  const tris = [];
  for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const q = j * NX + i; if (G[q] || T[q]) continue;
    const l = G[q - 1], r = G[q + 1], u = G[q - NX], d = G[q + NX];
    const x0 = bx0 + i * R, z0 = bz0 + j * R, x1 = x0 + R, z1 = z0 + R;
    if (l && l === u) tris.push([[x0, z0], [x1, z0], [x0, z1]], l);
    if (r && r === u) tris.push([[x0, z0], [x1, z0], [x1, z1]], r);
    if (l && l === d) tris.push([[x0, z0], [x1, z1], [x0, z1]], l);
    if (r && r === d) tris.push([[x1, z0], [x1, z1], [x0, z1]], r);
  }
  return { rects, cells, tris };
}

// 틈 메우기 결과를 숫자 배열로 담고 (rects: 5개씩, cells: 2개씩, tris: 꼭짓점 셋 + 종류 7개씩) 그대로 되살린다
export function packGaps({ rects, cells, tris }) {
  const r = new Float64Array(rects.length * 5), t = new Float64Array(tris.length / 2 * 7);
  rects.forEach((q, i) => r.set(q, i * 5));
  for (let i = 0, o = 0; i < tris.length; i += 2, o += 7) { const [a, b, c] = tris[i]; t.set([a[0], a[1], b[0], b[1], c[0], c[1], tris[i + 1]], o); }
  return { r, c: Float64Array.from(cells), t };
}
export function unpackGaps({ r, c, t }) {
  const rects = [], tris = [];
  for (let o = 0; o < r.length; o += 5) rects.push([r[o], r[o + 1], r[o + 2], r[o + 3], r[o + 4]]);
  for (let o = 0; o < t.length; o += 7) tris.push([[t[o], t[o + 1]], [t[o + 2], t[o + 3]], [t[o + 4], t[o + 5]]], t[o + 6]);
  return { rects, cells: Array.from(c), tris };
}

// 메운 칸을 면(base) 쌓기에 깐다: 줄 직사각형 다음 비스듬한 반 칸. look[k] = [색 {r,g,b}, 무늬 [벽돌, 판석, 아스팔트]]
export function gapDrapes(B, { rects, tris }, look, lift) {
  for (const [x0, z0, x1, z1, k] of rects) B.drape([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], lift, ...look[k]);
  for (let t = 0; t < tris.length; t += 2) B.drape(tris[t], lift, ...look[tris[t + 1]]);
}
