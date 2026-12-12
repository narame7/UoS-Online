// 그림 일꾼: 화면 쪽이 보낸 그림 일(담쟁이 잎 자리, 외관 항목, 현수막 글, 가게 간판 글)을 OffscreenCanvas 에 그려 그림(ImageBitmap)으로 돌려준다 (paintjobs.js).
// 담쟁이 잎 수만 개(0.3초 남짓), 건물 외관 70장을 그리는 동안 화면 쪽은 건물·길을 짓는다
import { paintIvy, ivyJobStrokes } from './ivypaint.js';
import { drawFacade } from './facadepaint.js';
import { drawBanners } from './bannerpaint.js';
import { drawSigns } from './signpaint.js';
import { drawWallText } from './walltextpaint.js';
import { drawBrush } from './brush.js';

self.onmessage = (e) => {
  const { id, kind, job, sizes } = e.data;
  try {
    const cs = sizes.map(([w, h]) => new OffscreenCanvas(w, h)), gs = cs.map((c) => c.getContext('2d'));
    if (kind === 'ivy') { const { S, L } = ivyJobStrokes(job); paintIvy(gs[1], gs[0], S, L); } // 캔버스 순서: 잎, 줄기. 줄기·잎 자리도 여기서 셈한다
    else if (kind === 'facade') drawFacade(gs[0], gs[1], job.spec, job.seed, job.scale); // 캔버스 순서: 낮, 밤 불빛
    else if (kind === 'banners') drawBanners(gs[0]); // 현수막 글 모음
    else if (kind === 'signs') drawSigns(gs[0], job); // 동네 가게 간판 글 모음
    else if (kind === 'walltext') drawWallText(gs[0], job.W, job.H, job.lines, job.align, job.color); // 벽 글자 (wallart.js)
    else if (kind === 'brush') job.b.forEach((B, i) => drawBrush(gs[i], B, (w, h) => new OffscreenCanvas(w, h))); // 적은 붓질: 캔버스마다 하나 (brush.js: 바닥 그림, 나무 잎 그림)
    else throw new Error('모르는 그림 ' + kind);
    const bitmaps = cs.map((c) => c.transferToImageBitmap());
    self.postMessage({ id, bitmaps }, bitmaps);
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
