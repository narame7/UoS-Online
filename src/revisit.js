// 다시 찾을 때 빠르게 (IndexedDB): 코드·자료·설정이 모두 같으면 무거운 셈의 결과도 같다. 그 결과를 브라우저에 담아 두고 다음 방문에 꺼내 쓴다.
// 열쇠: 이 페이지가 부른 .js 파일 전부(+ 일꾼들, index.html)와 캠퍼스 자료(campus.json) 내용, 주소 뒤 설정(?season=…),
// 화면 설정(opts), 브라우저 이름의 SHA-256. 하나라도 바뀌면(새 커밋, 다른 계절, 낮은 화질) 열쇠가 달라 예전 것은 지운다.
// 세상은 계절과 상관없이 짓고 계절은 나중에 색으로 입힌다 (world.js setSeason): 저장된 게임·설정(localStorage)은 지은 모양을 바꾸지 않는다.
// 담는 셈은 같은 입력에 늘 같은 값을 내야 하고(Math.random, 시각, 그림 파일을 쓰면 안 된다) 입력을 고치지 않아야 한다 (돌려받은 값만 쓴다).
// 열쇠 재기와 저장소 읽고 쓰기는 일꾼(revisitworker.js)이 한다
const SCHEMA = 1;

// opts: 화면 설정 (숫자·참거짓·글만 열쇠에 넣는다). 돌려주는 rv:
//   rv.ready: 담아 둔 값을 받으면 풀린다 (못 쓰면 빈 채로 풀린다: 그러면 늘 새로 셈)
//   rv.memo(name, compute, pack, unpack): 담아 둔 값이 있으면 unpack 해 주고, 없으면 compute() 를 돌려 주고 불러오기가 끝난 뒤 pack 해 담는다
export function openRevisit(opts = {}) {
  const mem = new Map(), pend = new Map(), rv = { hits: [], misses: [], ms: 0 };
  globalThis.__revisit = rv; // 살펴보기용 (몇 개를 꺼내 썼나)
  let W = null, timer = 0;
  rv.ready = new Promise((resolve) => {
    if (typeof Worker === 'undefined' || !globalThis.indexedDB || !globalThis.crypto?.subtle || globalThis.__noRevisit) return resolve();
    const plain = {};
    for (const [k, v] of Object.entries(opts)) if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') plain[k] = v;
    const own = (u) => u.startsWith(location.origin + '/');
    const urls = new Set(performance.getEntriesByType('resource').map((e) => e.name).filter((u) => own(u) && /\.js$/.test(u.split('?')[0])));
    for (const f of ['./pathworker.js', './revisitworker.js', './paintworker.js', '../data/campus.json']) urls.add(new URL(f, import.meta.url).href); // 일꾼 모듈은 페이지 목록에 늘 잡히지 않는다
    urls.add(location.href.split('#')[0]); // index.html (가져오기 지도, 첫 스크립트)
    const list = [...urls].sort(), t0 = performance.now();
    const head = JSON.stringify([SCHEMA, location.search, navigator.userAgent, plain, list.map((u) => u.replace(location.origin, ''))]);
    try { W = new Worker(new URL('./revisitworker.js', import.meta.url), { type: 'module' }); } catch (e) { return resolve(); }
    W.onerror = (e) => { e.preventDefault?.(); W = null; resolve(); };
    W.onmessage = (e) => {
      const m = e.data;
      if (m.op === 'opened') {
        if (m.error) { console.warn('다시 찾기 저장소를 못 쓴다:', m.error); W.terminate(); W = null; }
        for (const [k, v] of m.entries) mem.set(k, v);
        rv.ms = performance.now() - t0; resolve();
      } else if (m.op === 'put') { if (!m.ok) console.warn('다시 찾기 저장 실패:', m.error); W?.terminate(); W = null; }
    };
    W.postMessage({ op: 'open', head, urls: list });
  });
  const flush = async () => {
    await rv.ready;
    if (!W || !pend.size) { W?.terminate(); W = null; return; }
    const entries = [...pend].map(([name, f]) => [name, f()]);
    pend.clear();
    W.postMessage({ op: 'put', entries });
  };
  // take: 담아 둔 값이 있으면 unpack 해 준다 (없으면 undefined). put: 나중에 pack() 해 담는다 (셈이 일꾼에서 끝날 때)
  rv.take = (name, unpack = (v) => v) => {
    if (mem.has(name)) { rv.hits.push(name); return unpack(mem.get(name)); }
    rv.misses.push(name);
    return undefined;
  };
  rv.put = (name, pack) => {
    pend.set(name, pack);
    clearTimeout(timer);
    // 첫 화면이 뜬 뒤 한가할 때 담는다. 그리기가 쉬지 않고 돌면 한가한 틈이 오지 않아(머리 없는 크롬에서 60초 넘게) 영영 못 담았다:
    // 5초를 넘기면 바쁘더라도 담는다
    timer = setTimeout(() => (globalThis.requestIdleCallback ? requestIdleCallback(flush, { timeout: 5000 }) : flush()), 8000);
  };
  rv.memo = (name, compute, pack = (v) => v, unpack = (v) => v) => {
    const got = rv.take(name, unpack);
    if (got !== undefined) return got;
    const v = compute();
    rv.put(name, () => pack(v));
    return v;
  };
  // 이번에 담을 것이 없으면 일꾼을 닫는다 (불러오기가 끝난 뒤: memo 는 세상을 짓는 동안만 부른다)
  rv.ready.then(() => setTimeout(() => { if (!pend.size) { W?.terminate(); W = null; } }, 30000));
  return rv;
}
