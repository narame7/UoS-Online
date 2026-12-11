// 길 깔기 일꾼 (Web Worker): paths.js 가 적어 보낸 쌓기 줄(drape.js DrapeRec)을 진짜 Builder 에 같은 순서로 다시 불러 세모를 쌓고
// 다 쌓은 배열을 돌려보낸다. 그동안 화면 쪽은 나머지 세상(풀, 차, 가로등…)을 짓는다. 높이 셈(지형 메시, 고가 판)은 화면 쪽과 같은 함수다
import { Builder, replayDrape, pathHeights } from './drape.js';
import { makeDeckAt, decksFromState } from './deckmath.js';
import { gapsFrom, packGaps, gapDrapes } from './gapfill.js';

self.postMessage({ ready: true }); // 모듈을 다 불렀다: 이제 쌓기 줄을 옮겨(복사 없이) 보내도 된다
self.onmessage = (e) => {
  const { terrain, decks, stream, n, ids, gap } = e.data; // ids: 이 일꾼이 쌓을 쌓기 번호 (0 면, 1 보도, 2 차도, 3 선). gap: 틈 메우기 (면 일꾼)
  try {
    let gaps = null;
    if (gap) { // 메움 셈을 먼저 해 칸 목록을 돌려준다 (화면 쪽 나무 심기가 기다린다). 깔기는 면 쌓기 맨 끝에
      gaps = gapsFrom(gap);
      const P = packGaps(gaps);
      self.postMessage({ gaps: P }, [P.r.buffer, P.c.buffer, P.t.buffer]);
    }
    const deckAt = decks ? makeDeckAt(decksFromState(decks), terrain).at : null;
    const { H, H0 } = pathHeights(terrain, deckAt);
    const bs = [0, 1, 2, 3].map((id) => (ids.includes(id) ? new Builder(H, terrain) : null));
    replayDrape(new Float64Array(stream, 0, n), bs, [H, H0]);
    if (gap) gapDrapes(bs[gap.id], gaps, gap.look, gap.lift);
    const out = ids.map((id) => bs[id].arrays());
    self.postMessage({ out }, out.flatMap((o) => [o.pos.buffer, o.nor.buffer, o.col.buffer, o.pat.buffer]));
  } catch (err) {
    self.postMessage({ error: String((err && err.stack) || err), stream }, [stream]); // 줄을 돌려줘 화면 쪽이 쌓는다
  }
};
