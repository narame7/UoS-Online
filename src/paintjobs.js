// 그림 일꾼 (paintworker.js) 맡기기: 화면 쪽은 붓질을 적어 보내고, 일꾼이 OffscreenCanvas 에 그린 그림(ImageBitmap)을 받아 제 캔버스에 옮긴다.
// 담쟁이(wallart.js)와 건물 외관(facades.js)이 쓴다. 일꾼은 이 모듈을 부를 때 미리 띄운다. 일꾼이나 OffscreenCanvas 를 못 쓰면 here() 로 바로 그린다
const P = { W: null, jobs: new Map(), id: 0, all: [] };
if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && !globalThis.__noPaintWorker) {
  try {
    P.W = new Worker(new URL('./paintworker.js', import.meta.url), { type: 'module' });
    P.W.onmessage = (e) => { const J = P.jobs.get(e.data.id); if (!J) return; P.jobs.delete(e.data.id); if (e.data.error) J.fail(e.data.error); else J.put(e.data.bitmaps); };
    P.W.onerror = (e) => { e.preventDefault?.(); P.W = null; for (const J of [...P.jobs.values()]) J.fail('worker error'); P.jobs.clear(); };
  } catch (e) { P.W = null; }
}

// kind: 'ivy' | 'facade' | 'banners' | 'signs' | 'walltext' | 'ground' (paintworker.js), job: 일꾼에게 보낼 그림 일, canvases: 그림을 받을 화면 쪽 캔버스(일꾼이 같은 크기로 그린다),
// texs: 다 받으면 다시 올릴 텍스처, here: 화면 쪽에서 바로 그리기
export function paintJob(kind, job, canvases, texs, here) {
  if (!P.W) { here(); return; }
  P.all.push(new Promise((resolve) => {
    const id = ++P.id;
    const fin = () => { for (const t of texs) t.needsUpdate = true; resolve(); };
    P.jobs.set(id, {
      put: (bms) => { bms.forEach((b, i) => { canvases[i].getContext('2d').drawImage(b, 0, 0); b.close(); }); fin(); },
      fail: (why) => { console.warn('그림 일꾼 실패, 화면 쪽에서 그린다:', why); here(); fin(); },
    });
    try { P.W.postMessage({ id, kind, job, sizes: canvases.map((c) => [c.width, c.height]) }); } catch (err) { P.jobs.get(id).fail(err); P.jobs.delete(id); } // 못 옮기는 값(함수 등)이 든 일
  }));
}
// 맡긴 그림을 다 받으면 풀린다 (world.js 가 첫 화면 전에 기다린다)
export function paintReady() { const L = P.all; P.all = []; return Promise.all(L); }
