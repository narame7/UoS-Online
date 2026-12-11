// 캠퍼스 사람들: 가상의 학부생, 대학원생, 교수(강사), 교직원, 교환학생과 그들의 하루 일정.
// 이름, 학번, 나이, 국적은 모두 지어낸 것이다. 수업은 data/courses.json(2026 대학요람)의 교과목과
// timetable.js 의 가상 배정(요일, 시각, 건물, 호수)을 그대로 쓴다. 사람마다 이번 학기 시간표를 짜고,
// 그 시간표로 하루 일정(어느 건물에 언제부터 언제까지)을 만든다. npc.js 의 Crowd 가 이 일정대로 걷게 한다.
import { COLLEGES, NAMED_STUDENTS } from './content.js';
import { clash, hm, WEEKDAYS } from './timetable.js';
import { LOOKS, randomLook } from './figure.js';

// ------------------------------------------------ 난수
function h32(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}
function rand(seed) {
  let a = (typeof seed === 'number' ? seed : h32(String(seed))) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];
const wpick = (r, list) => { let s = 0; for (const [, w] of list) s += w; let x = r() * s; for (const [v, w] of list) { x -= w; if (x <= 0) return v; } return list[list.length - 1][0]; };
const between = (r, a, b) => a + (b - a) * r();
const ri = (r, a, b) => Math.floor(between(r, a, b + 1));

// ------------------------------------------------ 이름 (흔한 성씨 비율, 나이대별 흔한 이름)
const SURNAME = [['김', 21.5], ['이', 14.7], ['박', 8.4], ['최', 4.7], ['정', 4.3], ['강', 2.4], ['조', 2.1], ['윤', 2.1], ['장', 2], ['임', 1.7], ['한', 1.5], ['오', 1.5], ['서', 1.5], ['신', 1.5], ['권', 1.4], ['황', 1.4], ['안', 1.4], ['송', 1.3], ['류', 1.2], ['전', 1.1], ['홍', 1.1], ['고', 0.9], ['문', 0.9], ['양', 0.9], ['손', 0.9], ['배', 0.8], ['백', 0.8], ['허', 0.7], ['유', 0.7], ['남', 0.6], ['심', 0.6], ['노', 0.6], ['하', 0.5], ['곽', 0.4], ['성', 0.4], ['차', 0.4], ['주', 0.4], ['우', 0.4], ['구', 0.4], ['민', 0.3], ['진', 0.3], ['나', 0.3], ['지', 0.3], ['엄', 0.3], ['채', 0.3], ['원', 0.3], ['천', 0.2], ['방', 0.2], ['공', 0.2], ['현', 0.2]];
const GIVEN = {
  m: ['민준', '서준', '도윤', '예준', '시우', '주원', '하준', '지호', '지후', '준서', '준우', '현우', '도현', '지훈', '건우', '우진', '선우', '서진', '민재', '현준', '연우', '유준', '정우', '승우', '승현', '시윤', '준혁', '은우', '지환', '승민', '유찬', '윤우', '민성', '준영', '시후', '진우', '지원', '수호', '재윤', '시현', '동현', '태윤', '민우', '재원', '한결', '지성', '성민', '태민', '경민', '상우'],
  f: ['서윤', '서연', '지우', '서현', '민서', '하은', '하윤', '윤서', '지유', '지민', '채원', '수아', '지아', '지윤', '은서', '다은', '예은', '수빈', '소율', '예린', '지안', '시은', '하린', '유나', '서아', '가은', '윤아', '민지', '수민', '예원', '채은', '소윤', '나연', '다인', '아린', '유진', '혜원', '주아', '세아', '연서'],
  // 1970~80년대생에 흔한 이름 (교수, 교직원)
  mOld: ['성호', '영수', '정훈', '상철', '동욱', '재훈', '성진', '준호', '영민', '태호', '경수', '병철', '승훈', '현철', '종민', '진혁', '상현', '용준', '기범', '창민', '형준', '대현', '석진', '광수'],
  fOld: ['미영', '은정', '지영', '현정', '수진', '혜진', '은영', '미정', '선영', '경희', '정희', '수경', '지현', '혜원', '윤희', '소영', '은주', '미경', '정아', '선희', '유경', '희정'],
};
// 교환학생 출신 나라와 이름 (성, 이름 순서는 그 나라 관습대로)
const ABROAD = [
  { c: '미국', w: 3, m: ['Liam', 'Noah', 'Ethan', 'Mason', 'Jacob', 'Ryan', 'Owen'], f: ['Emma', 'Olivia', 'Ava', 'Sophia', 'Grace', 'Chloe', 'Abigail'], s: ['Smith', 'Johnson', 'Brown', 'Miller', 'Davis', 'Wilson', 'Taylor', 'Anderson'], west: true },
  { c: '독일', w: 2, m: ['Leon', 'Paul', 'Felix', 'Jonas', 'Lukas', 'Elias'], f: ['Lena', 'Hannah', 'Mia', 'Emilia', 'Lea', 'Clara'], s: ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Wagner', 'Becker'], west: true },
  { c: '프랑스', w: 2, m: ['Hugo', 'Louis', 'Lucas', 'Arthur', 'Jules', 'Gabriel'], f: ['Léa', 'Camille', 'Manon', 'Chloé', 'Inès', 'Jade'], s: ['Martin', 'Bernard', 'Dubois', 'Moreau', 'Laurent', 'Lefèvre'], west: true },
  { c: '네덜란드', w: 1, m: ['Daan', 'Sem', 'Lars', 'Thijs'], f: ['Emma', 'Sanne', 'Fleur', 'Lotte'], s: ['de Jong', 'Jansen', 'de Vries', 'Bakker', 'Visser'], west: true },
  { c: '스페인', w: 1, m: ['Pablo', 'Daniel', 'Alejandro', 'Hugo'], f: ['Lucía', 'María', 'Sofía', 'Paula'], s: ['García', 'Fernández', 'López', 'Martínez', 'Sánchez'], west: true },
  { c: '일본', w: 3, m: ['Haruto', 'Sota', 'Ren', 'Riku', 'Yuto', 'Kaito'], f: ['Yui', 'Aoi', 'Hina', 'Mei', 'Sakura', 'Rin'], s: ['Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto'], east: true },
  { c: '중국', w: 3, m: ['Hao', 'Yu', 'Jie', 'Ming', 'Lei', 'Bo'], f: ['Xin', 'Ting', 'Yan', 'Jing', 'Yue', 'Lin'], s: ['Wang', 'Li', 'Zhang', 'Liu', 'Chen', 'Yang', 'Zhao'], east: true },
  { c: '대만', w: 1, m: ['Yu-Hsuan', 'Chia-Hao', 'Po-Wei'], f: ['Yi-Ting', 'Hsin-Yi', 'Pei-Shan'], s: ['Chen', 'Lin', 'Huang', 'Chang'], east: true },
  { c: '베트남', w: 2, m: ['Van Duc', 'Quang Huy', 'Minh Khoa', 'Duc Anh'], f: ['Thi Lan', 'Minh Anh', 'Thu Ha', 'Ngoc Mai'], s: ['Nguyen', 'Tran', 'Le', 'Pham', 'Hoang'], east: true, tan: true },
  { c: '인도네시아', w: 1, m: ['Rizky', 'Budi', 'Fajar'], f: ['Putri', 'Ayu', 'Dewi'], s: ['Santoso', 'Wijaya', 'Pratama'], tan: true },
  { c: '몽골', w: 1, m: ['Bat-Erdene', 'Temuujin', 'Ganbold'], f: ['Anujin', 'Nomin', 'Oyuna'], s: ['Bold', 'Ganbaatar', 'Dorj'], east: true },
];
function koreanName(r, g, old) {
  return wpick(r, SURNAME) + pick(r, GIVEN[old ? (g === '남' ? 'mOld' : 'fOld') : (g === '남' ? 'm' : 'f')]);
}

// ------------------------------------------------ 곳
export const FOOD = ['학생회관', '자연과학관', '100주년 기념관']; // 학생식당이 있는 건물
export const LIBRARY = '중앙도서관';
export const UNION = '학생회관';
const DORMS = { ug: '생활관', grad: '생활관', exch: ['국제학사(본관)', '국제학사(신관)'] };
// 교직원 부서와 일하는 건물 (단과대학 행정실은 그 대학 첫 학과의 건물)
const OFFICES = [
  ['학사과', '대학본부', 3], ['학생과', '대학본부', 2], ['기획과', '대학본부', 1.5], ['총무과', '대학본부', 1.5], ['재무과', '대학본부', 1.2],
  ['입학관리과', '대학본부', 1.2], ['국제교류과', '대학본부', 1.2], ['시설과', '대학본부', 1.5], ['학생지원센터', '학생회관', 1.5], ['생활협동조합', '학생회관', 1.5],
  ['학술정보원', '중앙도서관', 2.5], ['생활관 행정실', '생활관', 1], ['college', null, 6],
];
export const KIND_LABEL = { ug: '학부생', grad: '대학원생', prof: '교수', staff: '교직원', exch: '교환학생' };
const WHAT_LABEL = { home: '집', dorm: '기숙사', class: '수업', ta: '조교', lunch: '점심', dinner: '저녁', study: '공부', lab: '연구실', office: '사무실', club: '동아리', rest: '쉬는 시간', hang: '친구와 수다', out: '캠퍼스 밖' };

// ------------------------------------------------ 사람 만들기
// catalog: timetable.js Catalog, o.scale: 인원 배율 (1 = 학부생 900명쯤, 실제의 약 1/12)
// [항목, 키] 목록에서 키가 작은 항목부터 하나씩 꺼내는 함수 (다 꺼내면 undefined). 키가 같으면 목록 앞쪽 먼저: 안정 정렬과 같은 차례
function minHeapOf(L) {
  const H = L.map((_, i) => i), less = (i, j) => L[i][1] < L[j][1] || (L[i][1] === L[j][1] && i < j);
  const down = (k, n) => { for (;;) { let m = k; const a = 2 * k + 1, b = a + 1; if (a < n && less(H[a], H[m])) m = a; if (b < n && less(H[b], H[m])) m = b; if (m === k) return; [H[k], H[m]] = [H[m], H[k]]; k = m; } };
  for (let k = (H.length >> 1) - 1; k >= 0; k--) down(k, H.length);
  let n = H.length;
  return () => { if (!n) return undefined; const top = H[0]; H[0] = H[--n]; down(0, n); return L[top][0]; };
}

export class Population {
  constructor(catalog, o = {}) {
    this.catalog = catalog;
    this.scale = o.scale ?? 1;
    this.seed = o.seed ?? 2026;
    this.term = -1;
    this.people = [];
    this.days = new Map();
    this.makePeople();
  }
  get depts() {
    if (!this._depts) this._depts = COLLEGES.flatMap((c) => c.depts.map((d, k) => ({ name: d.name, college: c.id, collegeName: c.name, no: COLLEGES.indexOf(c) * 10 + k + 11, info: this.catalog.dept(d.name) })))
      .filter((d) => d.info);
    return this._depts;
  }

  makePeople() {
    const r = rand(this.seed), S = this.scale, P = [];
    const Y = 2026;
    const deptW = this.depts.map((d) => [d, Math.sqrt(d.info.courses.length)]);
    const look = (p, rr) => lookFor(p, rr);
    const add = (p) => { p.id = P.length; P.push(p); return p; };
    // 학부생 (셋 중 하나쯤은 같은 학과 같은 학년 친구와 같은 시간표로 붙어 다닌다)
    const nUG = Math.round(900 * S);
    const serial = new Map();
    const sid = (adm, track, d) => { const k = `${adm}${track}${d.no}`; const n = (serial.get(k) || 0) + 1; serial.set(k, n); return `${k}${String(n).padStart(3, '0')}`; };
    let nug = 0;
    while (nug < nUG) {
      const d = wpick(r, deptW), years = this.catalog.gradCredits({ dept: d.name }) > 140 ? 5 : 4;
      const yr = ri(r, 1, years);
      const mk = (lead) => {
        const g = lead ? (r() < 0.6 ? lead.gender : r() < 0.5 ? '남' : '여') : r() < 0.52 ? '남' : '여';
        const served = g === '남' && yr >= 2 && r() < 0.65 && (yr >= 3 || r() < 0.4); // 군 복무로 2년 늦게
        const repeat = r() < 0.2 ? 1 : 0; // 재수
        const adm = Y - (yr - 1) - (served ? 2 : 0);
        const p = add({ kind: 'ug', gender: g, dept: d.name, college: d.college, collegeName: d.collegeName, year: yr,
          age: 19 + (Y - adm) + repeat, sid: sid(adm, 1, d), served,
          dorm: lead ? lead.dorm : r() < 0.18 ? DORMS.ug : null, entry: lead ? lead.entry : r() < 0.6 ? 'gate' : 'exit',
          keen: lead ? lead.keen : r(), club: lead ? lead.club : r() < 0.3 ? pick(r, ['밴드', '사진', '축구', '농구', '봉사', '연극', '등산', '코딩', '댄스', '바둑']) : null,
          clubDays: lead ? lead.clubDays : [ri(r, 0, 4), ri(r, 0, 4)], food: lead ? lead.food : wpick(r, [['학생회관', 3], ['자연과학관', 1.5], ['100주년 기념관', 1.5]]),
          lead: lead ? lead.id : null });
        p.name = koreanName(r, g, false);
        p.look = look(p, r);
        nug++;
        return p;
      };
      const L = mk(null);
      if (r() < 0.32) { mk(L); if (r() < 0.25) mk(L); }
    }
    // 교수: 학과마다 개설 과목 수에 맞춰 2~6명. 강사는 시간표를 짤 때 모자라는 만큼 만든다
    for (const d of this.depts) {
      const n = Math.max(2, Math.min(6, Math.round(d.info.courses.length * S / 14)));
      for (let k = 0; k < n; k++) {
        const pos = wpick(r, [['교수', 55], ['부교수', 25], ['조교수', 20]]);
        const age = pos === '조교수' ? ri(r, 33, 42) : pos === '부교수' ? ri(r, 40, 51) : ri(r, 48, 64);
        const g = r() < 0.72 ? '남' : '여';
        const hire = Math.min(Y, Y - ri(r, 0, Math.max(0, age - 33)));
        const p = add({ kind: 'prof', pos, gender: g, age, dept: d.name, college: d.college, collegeName: d.collegeName, office: r() < 0.75 ? d.info.home : d.info.alt,
          sid: `${hire}${String(d.no).padStart(2, '0')}${String(k + 1).padStart(2, '0')}`, entry: r() < 0.7 ? 'gate' : 'exit', food: pick(r, FOOD), lab: `${pick(r, ['계산', '지능', '데이터', '구조', '시스템', '설계', '응용', '이론', '환경', '문화', '정책', '실험'])}연구실` });
        p.name = koreanName(r, g, age >= 44);
        p.look = look(p, r);
      }
    }
    // 대학원생: 지도교수 연구실(학과 건물)에서 지낸다
    const profs = P.filter((p) => p.kind === 'prof');
    for (let k = 0; k < Math.round(140 * S); k++) {
      const adv = pick(r, profs), phd = r() < 0.3, sem = phd ? ri(r, 1, 8) : ri(r, 1, 4);
      const g = r() < 0.58 ? '남' : '여';
      const adm = Y - Math.floor((sem - 1) / 2);
      const d = this.depts.find((x) => x.name === adv.dept);
      const p = add({ kind: 'grad', gender: g, dept: adv.dept, college: adv.college, collegeName: adv.collegeName, phd, sem, advisor: adv.id, lab: adv.office,
        age: (phd ? 26 : 24) + Math.floor(sem / 2) + (g === '남' ? 2 : 0) + ri(r, 0, 2), sid: sid(adm, phd ? 3 : 2, d),
        dorm: r() < 0.25 ? DORMS.grad : null, entry: r() < 0.6 ? 'gate' : 'exit', food: pick(r, FOOD), owl: r() });
      p.name = koreanName(r, g, false);
      p.look = look(p, r);
    }
    // 교직원
    for (let k = 0; k < Math.round(60 * S); k++) {
      let [dep, b] = wpick(r, OFFICES.map((o) => [o, o[2]]));
      if (dep === 'college') { const c = pick(r, COLLEGES); const d0 = this.depts.find((x) => x.college === c.id); dep = `${c.name} 행정실`; b = d0?.info.home || '대학본부'; }
      const g = r() < 0.55 ? '여' : '남', age = ri(r, 26, 59), hire = Y - ri(r, 0, Math.max(0, age - 26));
      const p = add({ kind: 'staff', gender: g, age, dept: dep, office: b, sid: `${hire}${String(ri(r, 1, 999)).padStart(3, '0')}`, entry: r() < 0.7 ? 'gate' : 'exit', food: pick(r, FOOD), late: r() < 0.2 });
      p.name = koreanName(r, g, age >= 40);
      p.look = look(p, r);
    }
    // 교환학생: 국제학사에 살고 교양 위주로 듣는다
    for (let k = 0; k < Math.round(40 * S); k++) {
      const A = wpick(r, ABROAD.map((a) => [a, a.w])), g = r() < 0.5 ? '남' : '여', d = wpick(r, deptW);
      const first = pick(r, g === '남' ? A.m : A.f), last = pick(r, A.s);
      const p = add({ kind: 'exch', gender: g, age: ri(r, 20, 25), country: A.c, abroad: A, dept: d.name, college: d.college, collegeName: d.collegeName,
        sid: sid(Y, 5, d), dorm: pick(r, DORMS.exch), entry: 'gate', keen: r(), food: pick(r, FOOD), lead: null,
        name: A.east ? `${last} ${first}` : `${first} ${last}` });
      p.look = look(p, r);
    }
    // 등장인물 명단의 이름 있는 1학년 (content.js NAMED_STUDENTS): 혼자 다니는 1학년을 고르게 골라 이름을 붙인다.
    // 이름만으로 성별을 정하지 않는다: 남녀 모두 쓰는 머리 모양(0, 4)과 바지. 난수를 쓰지 않아 다른 사람들은 그대로
    const fresh = P.filter((p) => p.kind === 'ug' && p.year === 1 && p.lead == null);
    NAMED_STUDENTS.forEach((name, i) => {
      const p = fresh[Math.floor((i + 0.5) * fresh.length / NAMED_STUDENTS.length)];
      if (!p) return;
      p.name = name; p.named = true;
      p.look = { ...p.look, hairStyle: i % 2 ? 4 : 0, skirt: false, pants: LOOKS.bottom[i % LOOKS.bottom.length] };
    });
    this.people = P;
  }

  // ------------------------------------------------ 학기 시간표
  forTerm(term) {
    if (term === this.term) return;
    this.term = term;
    const C = this.catalog, P = this.people, r = rand(`${this.seed}:tt:${term}`);
    const offers = new Map();
    const offerOf = (p) => { const k = p.dept; if (!offers.has(k)) offers.set(k, C.offer({ dept: p.dept, college: p.college }, term)); return offers.get(k); };
    const fits = (list, s) => !list.some((x) => x.key === s.key || x.code === s.code || clash(x, s));
    const cr = (list) => list.reduce((a, s) => a + s.cr, 0);
    for (const p of P) { p.secs = []; p.teach = []; p.ta = null; }
    // 학부생, 교환학생
    for (const p of P) {
      if (p.kind !== 'ug' && p.kind !== 'exch') continue;
      if (p.lead !== null && p.lead !== undefined) { p.secs = P[p.lead].secs; continue; } // 친구는 같은 시간표
      const O = offerOf(p), list = p.secs;
      const target = p.kind === 'exch' ? ri(r, 12, 15) : ri(r, 15, 19);
      const maj = p.kind === 'exch' ? O.major.filter((s) => s.yr <= 2) : O.major.filter((s) => s.yr === p.year || (s.yr === p.year - 1 && r() < 0.15));
      maj.sort((a, b) => (a.kind === '전필' ? 0 : 1) - (b.kind === '전필' ? 0 : 1) || r() - 0.5);
      const nMaj = p.kind === 'exch' ? 1 : p.year === 1 ? 2 : ri(r, 3, 5);
      for (const s of maj) { if (list.length >= nMaj) break; if (fits(list, s)) list.push(s); }
      // 외국인을 위한 과목(한국어, 외국인을위한 글쓰기 등)은 교환학생만, 교환학생은 그런 과목을 먼저
      const forForeign = (s) => /외국인|한국어/.test(s.name);
      let gen = O.general.filter((s) => p.kind === 'exch' || !forForeign(s)).map((s) => [s, r()]);
      if (p.kind === 'exch') gen = gen.map(([s, k]) => [s, forForeign(s) ? k - 0.6 : k]);
      if (p.kind === 'ug' && p.year === 1) gen = gen.map(([s, k]) => [s, s.kind === '교필' ? k - 1 : k]);
      // 학점 합은 넣을 때마다 이어 더한다 (cr(list) 를 과목마다 처음부터 다시 더했다. 같은 차례로 더하니 값이 같다)
      let sum = cr(list);
      // 섞은 교양 목록은 앞 몇 과목만 쓰니 다 정렬하지 않고 작은 키부터 하나씩 꺼낸다 (이진 힙. 키가 같으면 앞 과목 먼저라
      // 안정 정렬 sort 와 같은 차례다). 학생마다 교양 수백 과목을 통째로 정렬했다
      const genNext = minHeapOf(gen);
      for (let s; (s = genNext()) !== undefined;) { if (sum >= target) break; if (fits(list, s)) { list.push(s); sum += s.cr; } }
      for (const s of O.other) { if (sum >= target - 1) break; if (r() < 0.3 && fits(list, s)) { list.push(s); sum += s.cr; } }
    }
    // 수강생이 있는 분반만 열린다고 보고, 학과 교수(3개까지)와 강사에게 나눈다
    const taken = new Map();
    for (const p of P) for (const s of p.secs || []) { if (!taken.has(s.key)) taken.set(s.key, { s, n: 0 }); taken.get(s.key).n++; }
    const profs = P.filter((p) => p.kind === 'prof' && p.pos !== '강사');
    const byDept = new Map();
    for (const p of profs) { if (!byDept.has(p.dept)) byDept.set(p.dept, []); byDept.get(p.dept).push(p); }
    const lecturers = P.filter((p) => p.kind === 'prof' && p.pos === '강사');
    const free = (p, s) => p.teach.length < (p.pos === '강사' ? 6 : 4) && fits(p.teach, s);
    const lecturerFor = (s) => {
      let L = lecturers.find((q) => free(q, s));
      if (!L) {
        const g = r() < 0.6 ? '남' : '여', age = ri(r, 32, 58);
        L = { id: P.length, kind: 'prof', pos: '강사', gender: g, age, dept: s.dept || '교양', college: null, collegeName: s.dept ? '' : '교양', office: null,
          sid: `${2026 - ri(r, 0, 8)}90${String(lecturers.length + 1).padStart(2, '0')}`, entry: r() < 0.7 ? 'gate' : 'exit', food: pick(r, FOOD), secs: [], teach: [], ta: null };
        L.name = koreanName(r, g, age >= 44);
        L.look = lookFor(L, r);
        P.push(L); lecturers.push(L);
      }
      return L;
    };
    for (const { s } of [...taken.values()].sort((a, b) => b.n - a.n)) {
      const D = s.cat === 'major' || s.cat === 'other' ? byDept.get(s.dept) || [] : [];
      const T = D.filter((q) => free(q, s)).sort((a, b) => a.teach.length - b.teach.length)[0] || lecturerFor(s);
      T.teach.push(s);
    }
    // 대학원생: 지도교수 수업 하나의 조교 (대학원 교과 자료가 없어 그렇게 둔다)
    for (const p of P) if (p.kind === 'grad') { const A = P[p.advisor]; if (A.teach.length && r() < 0.55) p.ta = pick(r, A.teach); }
    this.days = new Map();
  }

  // ------------------------------------------------ 하루 일정
  // [{ b: 건물 이름(null = 캠퍼스 밖), from, to (그날 분), what, sec }] 빈틈 없이 0~1440
  plan(p, day, wd) {
    const lead = p.lead !== null && p.lead !== undefined ? this.people[p.lead] : null;
    if (lead) return this.plan(lead, day, wd);
    const key = `${p.id}:${day}`;
    let pl = this.days.get(key);
    if (pl) return pl;
    if (this.days.size > 6000) this.days.clear();
    pl = makePlan(p, day, wd, this);
    this.days.set(key, pl);
    return pl;
  }
}

// 하루 일정 짜기
function makePlan(p, day, wd, pop) {
  const r = rand(`${pop.seed}:${p.id}:${day}`);
  const home = p.dorm || null;
  const out = [];
  let cur = home, t = 0, curWhat = home ? 'dorm' : 'home';
  const go = (b, at, what, sec = null) => { // at 분에 b 로 옮겨 what 을 한다
    at = Math.max(t + 1, Math.round(at));
    if (at >= 1440) return;
    out.push({ b: cur, from: t, to: at, what: curWhat, sec: out.secTmp || null });
    out.secTmp = sec; cur = b; t = at; curWhat = what;
  };
  const end = () => { out.push({ b: cur, from: t, to: 1440, what: curWhat, sec: out.secTmp || null }); delete out.secTmp; return merge(out); };
  const goHome = (at) => go(home, Math.min(1439, at), home ? 'dorm' : 'home');
  const classes = (list) => list.flatMap((s) => s.days.filter((d) => d.d === wd).map((d) => ({ s: d.s, e: d.s + d.dur, b: s.b, sec: s }))).sort((a, b) => a.s - b.s);
  const weekend = wd >= 5;

  if (p.kind === 'ug' || p.kind === 'exch') {
    const cl = weekend ? [] : classes(p.secs || []);
    if (!cl.length) {
      // 수업 없는 날: 기숙사생은 절반쯤, 통학생은 공부할 사람만 나온다. 기숙사생은 저녁에 밖에 나갔다 오기도
      const come = r() < (home ? 0.55 : weekend ? 0.08 : 0.3) * (0.5 + p.keen);
      if (come) {
        const a = between(r, 10 * 60, 14 * 60);
        go(LIBRARY, a, 'study');
        if (a < 12.5 * 60 && r() < 0.7) { go(p.food, between(r, 12 * 60, 12.8 * 60), 'lunch'); go(LIBRARY, t + between(r, 35, 55), 'study'); }
        if (r() < 0.5) go(UNION, t + between(r, 90, 200), 'hang');
        goHome(t + between(r, 60, 240));
      }
      if (home && r() < (weekend ? 0.45 : 0.25)) { go(null, Math.max(t + 30, between(r, 17 * 60, 19.5 * 60)), 'out'); goHome(t + between(r, 120, 240)); }
      return end();
    }
    // 첫 수업 전: 부지런하면 도서관에 먼저
    const first = cl[0];
    if (p.keen > 0.65 && r() < 0.45 && first.s >= 10 * 60) go(LIBRARY, first.s - between(r, 60, 100), 'study');
    let lunch = false;
    for (let i = 0; i < cl.length; i++) {
      const c = cl[i];
      go(c.b, c.s - between(r, 3, 12), 'class', c.sec);
      t = Math.max(t, c.e - 1);
      const next = cl[i + 1];
      if (!next) break;
      const gap = next.s - c.e;
      if (!lunch && gap >= 40 && c.e < 13.6 * 60 && next.s > 11.5 * 60) {
        lunch = true;
        // 점심은 11시 반 넘어서, 다음 수업 40분 전까지. 그 전에 빈 시간은 도서관이나 학생회관에서
        const ls = Math.min(next.s - 40, Math.max(c.e + between(r, 0, 8), between(r, 11.4 * 60, 12.4 * 60)));
        if (ls - c.e >= 35) go(r() < p.keen ? LIBRARY : UNION, c.e + between(r, 2, 8), r() < p.keen ? 'study' : 'rest');
        go(p.food, ls, 'lunch');
        if (next.s - t > 75) go(r() < p.keen ? LIBRARY : UNION, t + between(r, 35, 50), r() < 0.5 ? 'study' : 'hang');
      } else if (gap >= 60) {
        go(r() < p.keen ? LIBRARY : r() < 0.5 ? UNION : c.b, c.e + between(r, 0, 6), r() < p.keen ? 'study' : 'rest');
      }
    }
    const last = cl[cl.length - 1];
    t = Math.max(t, last.e);
    if (!lunch && last.e < 14 * 60 && r() < 0.75) {
      const ls = Math.max(last.e + between(r, 0, 10), between(r, 11.4 * 60, 12.3 * 60));
      if (ls - last.e >= 35) go(r() < p.keen ? LIBRARY : UNION, last.e + between(r, 2, 8), r() < p.keen ? 'study' : 'rest');
      go(p.food, ls, 'lunch');
    }
    if (p.club && p.clubDays.includes(wd) && r() < 0.8) {
      if (t < 17.5 * 60) go(r() < p.keen ? LIBRARY : UNION, t + between(r, 5, 20), 'study');
      go(p.food, Math.max(t + 10, 17.6 * 60 + between(r, 0, 40)), 'dinner');
      go(UNION, t + between(r, 30, 45), 'club');
      goHome(t + between(r, 120, 200));
    } else if (r() < 0.25 + p.keen * 0.4) {
      go(LIBRARY, t + between(r, 5, 25), 'study');
      const until = between(r, 18 * 60, 22.5 * 60);
      if (until > 19 * 60 && r() < 0.7) { go(p.food, between(r, 17.5 * 60, 18.5 * 60), 'dinner'); go(LIBRARY, t + between(r, 30, 50), 'study'); }
      goHome(Math.max(t + 30, until));
    } else if (r() < 0.3) {
      go(UNION, t + between(r, 5, 20), 'hang');
      goHome(t + between(r, 30, 120));
    } else goHome(t + between(r, 3, 20));
    if (home && r() < 0.2) { go(null, Math.max(t + 30, 19.5 * 60 + between(r, 0, 120)), 'out'); goHome(t + between(r, 60, 180)); }
    return end();
  }

  if (p.kind === 'grad') {
    if (weekend && r() > 0.45) return end();
    const lab = p.lab, a = weekend ? between(r, 11 * 60, 14 * 60) : between(r, 9.3 * 60, 11 * 60) + p.owl * 60;
    go(lab, a, 'lab');
    const ta = !weekend && p.ta ? classes([p.ta]) : [];
    const events = [];
    if (t < 12.3 * 60) events.push({ s: between(r, 11.6 * 60, 12.4 * 60), e: 0, b: p.food, what: 'lunch', len: between(r, 40, 60) });
    for (const c of ta) events.push({ s: c.s - between(r, 3, 10), e: c.e, b: c.b, what: 'ta', sec: c.sec });
    if (r() < 0.65) events.push({ s: between(r, 17.6 * 60, 18.6 * 60), b: p.food, what: 'dinner', len: between(r, 35, 55) });
    events.sort((x, y) => x.s - y.s);
    for (const ev of events) {
      if (ev.s <= t) continue;
      go(ev.b, ev.s, ev.what, ev.sec || null);
      go(lab, ev.e ? ev.e + between(r, 1, 8) : t + ev.len, 'lab');
    }
    goHome(Math.max(t + 20, between(r, 19 * 60, 22 * 60) + p.owl * 90));
    return end();
  }

  if (p.kind === 'prof') {
    const cl = weekend ? [] : classes(p.teach || []);
    if (p.pos === '강사') { // 강의가 있는 날만 와서 강의하고 간다
      if (!cl.length) return end();
      go(cl[0].b, cl[0].s - between(r, 10, 30), 'class', cl[0].sec);
      for (let i = 0; i < cl.length; i++) {
        const c = cl[i];
        if (i) go(c.b, c.s - between(r, 5, 12), 'class', c.sec);
        t = Math.max(t, c.e - 1);
        const next = cl[i + 1];
        if (next && next.s - c.e >= 60 && c.e < 13.5 * 60 && next.s > 11.8 * 60) go(p.food, c.e + between(r, 2, 10), 'lunch');
      }
      goHome(Math.max(t + 5, cl[cl.length - 1].e + between(r, 5, 25)));
      return end();
    }
    if (weekend ? r() > 0.1 : !cl.length && r() > 0.8) return end();
    const office = p.office;
    go(office, weekend ? between(r, 12 * 60, 14 * 60) : Math.min(between(r, 8.6 * 60, 10.5 * 60), cl.length ? cl[0].s - 20 : 1e9), 'office');
    const events = cl.map((c) => ({ s: c.s - between(r, 3, 10), e: c.e, b: c.b, what: 'class', sec: c.sec }));
    if (!weekend) events.push({ s: between(r, 11.8 * 60, 12.4 * 60), b: p.food, what: 'lunch', len: between(r, 45, 70) });
    events.sort((x, y) => x.s - y.s);
    for (const ev of events) {
      if (ev.s <= t) continue;
      if (ev.what === 'lunch' && events.some((x) => x.what === 'class' && x.s < ev.s + ev.len && x.e > ev.s)) continue;
      go(ev.b, ev.s, ev.what, ev.sec || null);
      go(office, ev.e ? ev.e + between(r, 2, 10) : t + ev.len, 'office');
    }
    goHome(Math.max(t + 20, weekend ? t + between(r, 120, 240) : between(r, 17.3 * 60, 20 * 60)));
    return end();
  }

  if (p.kind === 'staff') {
    if (weekend) return end();
    go(p.office, between(r, 8.4 * 60, 8.97 * 60), 'office');
    go(p.food, between(r, 11.8 * 60, 12.05 * 60), 'lunch');
    go(p.office, between(r, 12.75 * 60, 12.98 * 60), 'office');
    goHome(p.late && r() < 0.5 ? between(r, 19 * 60, 21 * 60) : between(r, 18 * 60, 18.6 * 60));
    return end();
  }
  return end();
}
// 같은 곳에 이어서 있으면 하나로
function merge(list) {
  const out = [];
  for (const s of list) {
    if (s.to <= s.from) continue;
    const L = out[out.length - 1];
    if (L && L.b === s.b && L.what === s.what && L.sec === s.sec) L.to = s.to;
    else out.push({ ...s });
  }
  if (out.length) { out[0].from = 0; out[out.length - 1].to = 1440; }
  for (let i = 1; i < out.length; i++) out[i].from = out[i - 1].to;
  return out;
}
export const stayAt = (plan, m) => plan.find((s) => m >= s.from && m < s.to) || plan[plan.length - 1];

// ------------------------------------------------ 모습: 성별, 나이, 신분에 맞게
function lookFor(p, r) {
  const L = randomLook(r);
  const male = p.gender === '남';
  if (male) {
    L.hairStyle = r() < 0.12 && p.kind !== 'prof' && p.kind !== 'staff' ? 4 : r() < 0.45 ? 5 : 0;
    if (L.skirt) { L.skirt = false; L.pants = pick(r, LOOKS.bottom); }
  } else {
    L.hairStyle = pick(r, [1, 1, 2, 3, 3, 1, 4, 0]);
    L.skirt = (L.hairStyle >= 1 && L.hairStyle <= 3) && r() < 0.32;
    L.pants = L.skirt ? pick(r, LOOKS.skirt) : pick(r, LOOKS.bottom);
  }
  if (p.kind === 'prof' || p.kind === 'staff') {
    if (L.hairStyle === 4) L.hairStyle = male ? 0 : 3;
    L.outer = r() < 0.75 ? 2 : 0; L.tee = false; L.shorts = false;
    L.shirt = pick(r, ['#2b2f36', '#1f2a44', '#5a5f66', '#3b3530', '#7a6a58', '#4a4f57', '#6b5b4b', '#d9d2c3']);
    L.inner = pick(r, ['#f2f2f0', '#d9e4ee', '#e8e4da', '#8fb8de']);
    L.pants = L.skirt ? pick(r, ['#1f1f22', '#3b4a6b', '#5a5f66']) : pick(r, ['#2d3440', '#1f1f22', '#3b3530', '#5a5f66', '#4a4f57']);
    L.shoe = pick(r, ['#1b1b1b', '#1b1b1b', '#3b2a20', '#5a3a28']);
    L.bag = p.kind === 'prof' && r() < 0.5 ? pick(r, ['#20262e', '#3b2a20', '#5a3a28']) : r() < 0.2 ? '#20262e' : null; L.sling = !!L.bag;
    if (p.age >= 52 && r() < 0.65) L.hair = pick(r, ['#8d8a86', '#a8a49e', '#6e6a66', '#c4c0ba']);
  }
  if (p.kind === 'grad' && r() < 0.5) { L.outer = r() < 0.6 ? 1 : 2; L.bag = L.bag || pick(r, LOOKS.bag); }
  if (p.kind === 'exch') {
    const A = p.abroad;
    if (A.west) { L.skin = pick(r, ['#f6dccb', '#f3cfae', '#efc4a0', '#e8b98f', '#8d5a3a']); L.hair = pick(r, ['#d9b77a', '#c9a060', '#b08860', '#8a5a3c', '#6b4a33', '#3a2a20', '#1d1a19']); }
    else if (A.tan) L.skin = pick(r, ['#dcaa80', '#c68c5f', '#b07a52']);
    L.bag = L.bag || pick(r, LOOKS.bag);
  }
  return L;
}

// ------------------------------------------------ 말 걸면 보여 줄 소개
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const where = (b) => (b ? esc(b) : '캠퍼스 밖');
// 받침에 맞춘 '로/으로' (마지막 한글 글자 기준, ㄹ 받침은 '로')
function ro(w) {
  const t = String(w ?? '');
  for (let i = t.length - 1; i >= 0; i--) {
    const c = t.charCodeAt(i);
    if (c >= 0xac00 && c <= 0xd7a3) { const j = (c - 0xac00) % 28; return esc(t) + (j === 0 || j === 8 ? '로' : '으로'); }
  }
  return esc(t) + '로';
}
// 걸어가는 중일 때: 어디로 무엇을 하러
function goingTo(s) {
  const b = esc(s.b);
  switch (s.what) {
    case 'class': return `${esc(s.sec?.name)} 수업 들으러 ${b} ${ro(s.sec?.room)} 가는 중`;
    case 'ta': return `${esc(s.sec?.name)} 조교 하러 ${b} ${ro(s.sec?.room)} 가는 중`;
    case 'lunch': return `${ro(s.b)} 점심 먹으러 가는 중`;
    case 'dinner': return `${ro(s.b)} 저녁 먹으러 가는 중`;
    case 'study': return `${ro(s.b)} 공부하러 가는 중`;
    case 'lab': return `연구실이 있는 ${ro(s.b)} 가는 중`;
    case 'office': return `${ro(s.b)} 일하러 가는 중`;
    case 'club': return `${ro(s.b)} 동아리 하러 가는 중`;
    case 'hang': return `${b} 앞에서 친구 만나러 가는 중`;
    case 'rest': return `${ro(s.b)} 쉬러 가는 중`;
    case 'dorm': return `${ro(s.b)} 돌아가는 중`;
    case 'out': return '캠퍼스 밖으로 나가는 중';
    default: return '집에 가는 중';
  }
}
export function title(p) {
  if (p.kind === 'prof') return `${p.name} ${p.pos === '강사' ? '강사' : p.pos}`;
  return p.name;
}
export function profile(p, pop, day, wd, m, walking) {
  const lines = [];
  const sexAge = `${p.gender} · ${p.age}세`;
  if (p.kind === 'ug') lines.push(`<b>${esc(p.collegeName)} ${esc(p.dept)} ${p.year}학년</b>`, `학번 ${p.sid} · ${sexAge}${p.served ? ' · 군필' : ''}`, `${p.dorm ? `${esc(p.dorm)}에 산다` : `통학 (${p.entry === 'gate' ? '정문' : '다른 쪽 출입구'}으로 다닌다)`}${p.club ? ` · ${esc(p.club)} 동아리` : ''}`);
  else if (p.kind === 'exch') lines.push(`<b>${esc(p.country)}에서 온 교환학생</b>`, `소속 ${esc(p.dept)} · 학번 ${p.sid} · ${sexAge}`, `${esc(p.dorm)}에 산다`);
  else if (p.kind === 'grad') { const A = pop.people[p.advisor]; lines.push(`<b>${esc(p.dept)} 대학원 ${p.phd ? '박사' : '석사'}과정 ${p.sem}학기</b>`, `학번 ${p.sid} · ${sexAge}`, `지도교수 ${esc(A.name)} · 연구실 ${esc(p.lab)}`); }
  else if (p.kind === 'prof') lines.push(p.pos === '강사' ? `<b>${esc(p.collegeName || p.dept)} 강의 담당 강사</b>` : `<b>${esc(p.collegeName)} ${esc(p.dept)} ${esc(p.pos)}</b>`, `${p.pos === '강사' ? '' : `${esc(p.lab)} · 연구실 ${esc(p.office)} · `}교원번호 ${p.sid} · ${sexAge}`);
  else if (p.kind === 'staff') lines.push(`<b>${esc(p.dept)} 직원</b>`, `일하는 곳 ${esc(p.office)} · 직원번호 ${p.sid} · ${sexAge}`);
  const pl = pop.plan(p, day, wd), now = stayAt(pl, m), i = pl.indexOf(now);
  const label = (s) => s.sec ? `${esc(s.sec.name)} ${s.what === 'ta' ? '조교' : '수업'} (${esc(s.b)} ${esc(s.sec.room)})` : `${WHAT_LABEL[s.what] || s.what}${s.b ? ` (${esc(s.b)})` : ''}`;
  lines.push(`<span class="muted">지금</span> ${walking ? goingTo(now) : label(now)}`);
  const next = pl[i + 1];
  if (next) lines.push(`<span class="muted">다음</span> ${hm(next.from)} ${label(next)}`);
  const list = (p.kind === 'prof' ? p.teach : p.kind === 'grad' ? (p.ta ? [p.ta] : []) : p.secs) || [];
  if (list.length) {
    const rows = list.map((s) => `<tr><td>${esc(s.name)}</td><td>${s.days.map((d) => `${WEEKDAYS[d.d]} ${hm(d.s)}`).join(', ')}</td><td>${esc(s.b)} ${esc(s.room)}</td></tr>`).join('');
    lines.push(`<details><summary>${p.kind === 'prof' ? '이번 학기 강의' : p.kind === 'grad' ? '조교 맡은 수업' : '이번 학기 시간표'} (${list.length}과목${p.kind === 'prof' || p.kind === 'grad' ? '' : `, ${list.reduce((a, s) => a + s.cr, 0)}학점`})</summary><table class="small">${rows}</table></details>`);
  }
  return lines.map((l) => `<p>${l}</p>`).join('');
}
