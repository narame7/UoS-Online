// 담쟁이 그림 일꾼: 화면 쪽이 적어 보낸 붓질(ivypaint.js)을 OffscreenCanvas 에 그려 그림(ImageBitmap)으로 돌려준다.
// 잎 타원 수만 개를 그리는 데 화면 쪽에서 0.3초 남짓 걸렸다. 그동안 화면 쪽은 건물·길을 짓는다
import { paintIvy } from './ivypaint.js';

self.onmessage = (e) => {
  const { id, W, H, S, L } = e.data;
  try {
    const leaf = new OffscreenCanvas(W, H), stem = new OffscreenCanvas(W, H);
    paintIvy(stem.getContext('2d'), leaf.getContext('2d'), S, L);
    const a = leaf.transferToImageBitmap(), b = stem.transferToImageBitmap();
    self.postMessage({ id, leaf: a, stem: b }, [a, b]);
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
