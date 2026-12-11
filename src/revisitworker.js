// 다시 찾기 일꾼 (revisit.js): 열쇠(파일 내용 SHA-256)를 재고, IndexedDB 에 담아 둔 값을 읽어 보내고, 새 값을 담는다.
// 화면 쪽은 세상을 짓느라 바빠 파일 150개를 읽는 데 5초 넘게 걸렸다. 여기서는 그동안에도 바로 돈다
const DBN = 'uos-revisit', ST = 'kv';
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = (tx) => new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error); });
let db = null, key = null;

// head: 설정 글(주소 뒤 설정, 브라우저, 화면 설정, 파일 목록). urls: 내용을 열쇠에 넣을 파일들 (정렬됨)
async function makeKey(head, urls) {
  const bodies = await Promise.all(urls.map(async (u) => {
    const r = await fetch(u, { cache: 'force-cache' }); // 방금 받은 것: 보통 브라우저 캐시에서 바로 온다
    if (!r.ok) throw new Error(u + ' ' + r.status);
    return new Uint8Array(await r.arrayBuffer());
  }));
  const h0 = new TextEncoder().encode(head);
  let n = h0.length; for (const b of bodies) n += b.length + 8;
  const all = new Uint8Array(n), dv = new DataView(all.buffer); all.set(h0, 0); let o = h0.length;
  for (const b of bodies) { dv.setFloat64(o, b.length); o += 8; all.set(b, o); o += b.length; } // 길이를 끼워 파일 경계가 섞이지 않게
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', all));
  return [...h].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// 값 속 배열의 버퍼 (옮겨 보내기)
const buffers = (v, out = []) => {
  if (ArrayBuffer.isView(v)) out.push(v.buffer);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) buffers(x, out);
  return out;
};

self.onmessage = async (e) => {
  const m = e.data;
  if (m.op === 'open') {
    try {
      key = await makeKey(m.head, m.urls);
      const o = indexedDB.open(DBN, 1);
      o.onupgradeneeded = () => o.result.createObjectStore(ST);
      db = await req(o);
      const s = db.transaction(ST, 'readonly').objectStore(ST), range = IDBKeyRange.bound(key + '|', key + '|￿');
      const [ks, vs] = await Promise.all([req(s.getAllKeys(range)), req(s.getAll(range))]);
      const entries = ks.map((k, i) => [k.slice(key.length + 1), vs[i]]);
      self.postMessage({ op: 'opened', entries }, [...new Set(buffers(vs))]);
    } catch (err) {
      db = null; self.postMessage({ op: 'opened', entries: [], error: String(err) });
    }
  } else if (m.op === 'put') {
    try {
      if (!db || !key) throw new Error('저장소 없음');
      const old = await req(db.transaction(ST, 'readonly').objectStore(ST).getAllKeys());
      const tx = db.transaction(ST, 'readwrite'), s = tx.objectStore(ST);
      for (const k of old) if (!String(k).startsWith(key + '|')) s.delete(k); // 다른 열쇠(예전 코드, 다른 설정)로 담은 것은 지운다
      for (const [name, v] of m.entries) s.put(v, key + '|' + name);
      await done(tx);
      self.postMessage({ op: 'put', ok: true });
    } catch (err) { self.postMessage({ op: 'put', ok: false, error: String(err) }); }
  }
};
