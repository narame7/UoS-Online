// 수강신청과 시간표
// 교과목(이름, 학점, 학년, 학기, 교과구분)은 2026 대학요람(data/courses.json) 그대로이고,
// 요일, 시각, 강의실은 교과번호로 정하는 가상 배정이다. 학점 제한은 학칙 제57조, 제67조를 따른다.
import { COLLEGES, deptOf } from './content.js';

export const WEEKDAYS = ['월', '화', '수', '목', '금'];
export const DAY0 = 9 * 60, DAY1 = 18 * 60; // 시간표 칸: 09~18시
export const EARLY = 10, LATE = 15; // 출석: 시작 10분 전부터 15분 뒤까지
// 이수 기준(출석·중간·기말고사 뒤 성적)은 exam.js
export const GRADE_SCALE = [[4.5, 'A+'], [4.0, 'A0'], [3.5, 'B+'], [3.0, 'B0'], [2.5, 'C+'], [2.0, 'C0'], [1.5, 'D+'], [1.0, 'D0'], [0, 'F']];
export const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

function h32(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}

// 퀴즈 과목: 교과목 이름의 낱말로 고르고, 모르면 학과의 주전공
const SUBJ_WORDS = [
  ['ai', /인공지능|머신러닝|딥러닝|AI|데이터과학|빅데이터|자연어|컴퓨터비전|신경망|강화학습|데이터분석/],
  ['cs', /프로그래밍|알고리즘|자료구조|컴퓨터|소프트웨어|운영체제|데이터베이스|코딩|네트워크|보안|시스템프로그|웹|SW|정보/],
  ['math', /수학|미적분|선형대수|해석학|대수|기하|위상|확률|통계|미분방정식|정수론|수치|회귀/],
  ['eng', /회로|전자|전기|신호|반도체|제어|기계|열역학|유체|재료|역학|공정|에너지|통신|로봇|설계|공학/],
  ['sci', /물리|화학|생물|생명|분자|세포|유전|미생물|생태|원예|식물|양자|광학|천문|지구|나노/],
  ['urban', /도시|건축|교통|조경|환경|토목|구조|측량|공간|지리|부동산|주택|GIS/],
  ['biz', /경영|회계|마케팅|재무|투자|인사|조직|전략|생산|경영과학|창업|금융|세무|조세|원가/],
  ['soc', /경제|정치|행정|정책|법|사회|국제|외교|복지|거버넌스|재정|세법/],
  ['art', /디자인|조각|조형|드로잉|미술|회화|색채|영상|사진|입체|평면|일러스트|브랜드|타이포/],
  ['music', /음악|합창|합주|화성|피아노|성악|작곡|관현악|대위법|오페라|실기|연주|국악/],
  ['sport', /스포츠|운동|체육|트레이닝|건강|코칭|구기|수영|무용|요가|레저|캠핑|웰니스/],
  ['hum', /문학|소설|시론|역사|사학|철학|윤리|논리|언어|국어|영어|영문|중국|한문|고전|문화|글쓰기|토론|사상|미학/],
];
export function subjOf(name, majors, area) {
  for (const [k, re] of SUBJ_WORDS) if (re.test(name)) return k;
  if (area) return { 수학: 'math', 'AI·SW': 'cs', 컴퓨터: 'cs', 학문기초: 'sci', 자연공학: 'sci', 공학소양: 'eng' }[area] || 'liberal';
  return majors?.[0] || 'liberal';
}

// 교양 강의 건물: 주관 학부·과의 건물, 없으면 영역별 (창공관에 교양컴퓨터, 글쓰기, 교양영어, 교양 실험실이 있다)
const OWNER_B = [
  [/의사소통|글쓰기|교양영어|외국어|교양컴퓨터|교양물리|교양화학|교양생물|국제교류/, ['창공관', '창공관', '전농관']],
  [/교양수학|수학/, ['자연과학관', '미래관']], [/통계/, ['미래관']], [/물리|신소재/, ['과학기술관']],
  [/철학|국어국문|국사|영어영문|영문|중국어|인문학/, ['인문학관', '전농관']], [/행정|국제관계|사회복지|세무|도시사회|도시행정|정치/, ['21세기관', '법학관']],
  [/경영|경제|창업/, ['미래관', '창공관']], [/법학/, ['법학관']], [/교육대학원|교양교육|인재개발|현장|사회공헌/, ['21세기관', '전농관', '법학관']],
  [/전전컴|인공지능|컴퓨터|빅데이터|공간/, ['정보기술관', '시대인재관']], [/환경|건축|도시공|도시과학|도시보건/, ['배봉관', '21세기관', '국제도시과학대학원']],
  [/생명|환경원예|화학/, ['시대융합관', '자연과학관']], [/디자인|조각/, ['조형관']], [/음악/, ['음악관']], [/체육|스포츠/, ['웰니스센터', '100주년 기념관']],
  [/공학교육|통신|차세대/, ['창의혁신관', '과학기술관']],
];
function generalBuilding(owner, area, r) {
  for (const [re, bs] of OWNER_B) if (re.test(owner)) return bs[r % bs.length];
  const byArea = { 자기계발: ['웰니스센터', '전농관'], 자연공학: ['자연과학관', '과학기술관'], 창의: ['21세기관', '법학관', '미래관'], 소통: ['21세기관', '법학관', '전농관'] }[area];
  return (byArea || ['21세기관', '법학관', '전농관'])[r % (byArea || [0, 0, 0]).length];
}

const STUDIO = /실험|실습|설계|스튜디오|실기|드로잉|디자인|조형|합주|합창|작품|프로젝트|캡스톤|워크숍|매체|조각|연주|오페라|구기|수영|캠핑/;
const START_PAIR = [9 * 60, 10 * 60 + 30, 12 * 60, 13 * 60 + 30, 15 * 60, 16 * 60 + 30];
const START_ONE = [9 * 60, 10 * 60, 11 * 60, 13 * 60, 14 * 60, 15 * 60, 16 * 60];

// 교과목 하나에 요일, 시각, 강의실을 정한다 (같은 교과번호면 같은 학기 종류에 늘 같은 자리)
function schedule(c, term, secNo) {
  const r = h32(`${c.code}:${term % 2}:${secNo}`);
  const studio = STUDIO.test(c.name) && c.cr >= 2;
  let days;
  if (studio) {
    const dur = c.cr >= 3 ? 180 : 120;
    const starts = START_ONE.filter((s) => s + dur <= DAY1);
    days = [{ d: r % 5, s: starts[(r >>> 3) % starts.length], dur }];
  } else if (c.cr >= 3) {
    const dur = c.cr >= 4 ? 100 : 75;
    const pair = (r & 1) ? [1, 3] : [0, 2];
    const starts = START_PAIR.filter((s) => s + dur <= DAY1);
    const s = starts[(r >>> 3) % starts.length];
    days = pair.map((d) => ({ d, s, dur }));
  } else {
    const dur = c.cr >= 2 ? 100 : c.cr >= 1.5 ? 75 : 50;
    const starts = START_ONE.filter((s) => s + dur <= DAY1);
    days = [{ d: r % 5, s: starts[(r >>> 3) % starts.length], dur }];
  }
  return { days, r };
}

export class Catalog {
  constructor(data) {
    this.ok = !!data?.depts;
    this.data = data || { depts: {}, general: [], rule: {}, grad: { default: 130 } };
    this.rule = this.data.rule;
  }
  gradCredits(s) { return this.data.grad?.[s.dept] || this.data.grad?.default || 130; }
  // 학년: 졸업최저이수학점의 4분의 1(5년제는 5분의 1)을 채울 때마다 한 학년 (학칙 제70조 수료학점)
  yearOf(s) {
    const g = this.gradCredits(s), n = g > 140 ? 5 : 4;
    return Math.min(n, 1 + Math.floor(s.credits / (g / n)));
  }
  dept(name) { return this.data.depts[name]; }

  // 과목 하나를 게임용 꼴로: { key, code, name, cr, yr, kind, cat, b, room, days, subj, sec }
  section(raw, cat, term, sec = 1, deptName = null, majors = null) {
    const [code, name, cr] = raw;
    const c = { code, name, cr };
    const { days, r } = schedule(c, term, sec);
    let b;
    if (cat === 'general') b = generalBuilding(raw[5], raw[3], r >>> 9);
    else {
      const D = this.dept(deptName);
      b = (r >>> 11) % 10 < 7 ? D.home : D.alt;
    }
    const room = `${1 + ((r >>> 16) % 4)}${String(1 + ((r >>> 19) % 18)).padStart(2, '0')}호`;
    return {
      key: `${code}-${sec}`, code, name, cr, sec, cat, b, room, days, dept: deptName,
      yr: cat === 'general' ? 0 : raw[3], kind: cat === 'general' ? (raw[6] ? '교필' : '교선') : raw[5], area: cat === 'general' ? raw[3] : null,
      subj: subjOf(name, majors, cat === 'general' ? raw[3] : null),
    };
  }

  // 이번 학기 수강 가능한 과목: 내 학과 전공, 교양, 같은 단과대학 다른 학과의 1·2학년 전공(일반선택)
  offer(s, term) {
    const semBit = term % 2 === 0 ? 1 : 2;
    const majors = deptOf(s).subjects;
    const out = { major: [], general: [], other: [] };
    const seen = new Set();
    const add = (list, raw, cat, dn, sec = 1) => {
      const sx = this.section(raw, cat, term, sec, dn, majors);
      if (seen.has(sx.key)) return;
      seen.add(sx.key); list.push(sx);
    };
    const me = this.dept(s.dept);
    if (me) for (const c of me.courses) if (c[4] & semBit) add(out.major, c, 'major', s.dept);
    // 자유전공학부는 진학할 수 있는 학부·과의 1학년 전공을 듣는다 (요람 자유융합대학 교과과정 유형)
    const col = COLLEGES.find((c) => c.id === s.college);
    const others = s.dept === '자유전공학부' ? COLLEGES.flatMap((c) => c.depts.map((d) => d.name)).filter((n) => n !== s.dept)
      : (col?.depts || []).map((d) => d.name).filter((n) => n !== s.dept);
    for (const dn of others) {
      const D = this.dept(dn);
      if (!D) continue;
      for (const c of D.courses) if ((c[4] & semBit) && c[3] <= (s.dept === '자유전공학부' ? 1 : 2) && !me?.courses.some((m) => m[0] === c[0])) add(out.other, c, 'other', dn);
    }
    // 교양: 학기마다 한 번 만들어 정렬해 둔 것(generalFor)을 새 꼴로 베낀다. 전공·다른 학과 과목과 분반 번호가 같으면 예전처럼 뺀다
    // (정렬은 안정 정렬이라 빼고 정렬하나 정렬하고 빼나 차례가 같다). 과목 갈래는 영역이 없을 때만 학과 주전공을 따르므로 그때만 다시 고른다
    for (const t of this.generalFor(term)) if (!seen.has(t.key)) out.general.push({ ...t, days: t.days.map((x) => ({ ...x })), subj: t.area ? t.subj : subjOf(t.name, majors, t.area) });
    out.major.sort((a, b) => a.yr - b.yr || (a.kind === '전필' ? -1 : 1) - (b.kind === '전필' ? -1 : 1));
    return out;
  }
  // 이번 학기 교양 분반 (학과와 상관없음). 예전엔 학과(39곳)마다 교양 300과목을 새로 만들고 정렬했다 (불러올 때 두 학기 78번)
  generalFor(term) {
    const G = (this.genTerm ||= new Map());
    if (!G.has(term)) {
      const semBit = term % 2 === 0 ? 1 : 2, list = [], seen = new Set();
      const add = (raw, sec) => { const sx = this.section(raw, 'general', term, sec, null, null); if (!seen.has(sx.key)) { seen.add(sx.key); list.push(sx); } };
      for (const g of this.data.general) {
        if (!(g[4] & semBit)) continue;
        add(g, 1);
        if (g[6]) add(g, 2); // 교양필수는 분반 둘
      }
      list.sort((a, b) => b.kind.localeCompare(a.kind) || a.area.localeCompare(b.area));
      G.set(term, list);
    }
    return G.get(term);
  }

  // 학기당 최대 학점과 까닭
  limit(s) {
    const R = this.rule, prev = s.tt?.prev;
    const base = this.gradCredits(s) >= 140 ? R.max140 : R.max;
    if (prev && prev.cr > 0 && (prev.gpa < R.warnGpa || prev.f >= R.warnF)) return { max: R.warnMax, why: `학사경고(직전 학기 평점 ${prev.gpa.toFixed(2)}) → ${R.warnMax}학점 이하 (학칙 제67조 ②)` };
    if (prev && prev.cr >= R.bonusPrev && prev.gpa >= R.bonusGpa) return { max: base + R.bonus, why: `성적우수자(직전 학기 ${prev.cr}학점, 평점 ${prev.gpa.toFixed(2)}) → ${base}+${R.bonus}학점 (학칙 제57조 ①2)` };
    return { max: base, why: base > R.max ? `졸업 학점 140 이상 학부·과 → 최대 ${base}학점 (학칙 제57조 ①1)` : `학기당 최대 ${base}학점, 표준 ${R.std}학점 (학칙 제57조 ①)` };
  }
}

// 두 과목의 시간이 겹치는가
export function clash(a, b) {
  for (const x of a.days) for (const y of b.days) if (x.d === y.d && x.s < y.s + y.dur && y.s < x.s + x.dur) return true;
  return false;
}

// 시간표 격자 HTML (월~금, 09~18시를 10분 칸으로)
export const COLORS = ['#3f7fd6', '#e07b39', '#21a37a', '#8e5bd6', '#d0504a', '#12b5c9', '#d6569a', '#5a9b3c', '#e0b43c', '#7d8794'];
export function gridHTML(list, nowInfo) {
  const rows = (DAY1 - DAY0) / 10;
  let h = `<div class="tt-grid" style="grid-template-rows: 22px repeat(${rows}, minmax(3px, 1fr))"><div class="tt-corner"></div>`;
  WEEKDAYS.forEach((d, i) => { h += `<div class="tt-day ${nowInfo && nowInfo.wd === i ? 'today' : ''}" style="grid-column:${i + 2}">${d}</div>`; });
  for (let t = DAY0; t < DAY1; t += 60) h += `<div class="tt-hour" style="grid-row:${(t - DAY0) / 10 + 2} / span 6">${t / 60}</div>`;
  list.forEach((e, k) => {
    const col = COLORS[k % COLORS.length];
    for (const x of e.days) {
      const r0 = (x.s - DAY0) / 10 + 2, span = Math.max(3, Math.round(x.dur / 10));
      h += `<div class="tt-cls ${e.done ? 'done' : ''}" style="grid-column:${x.d + 2};grid-row:${r0} / span ${span};--c:${col}" title="${e.name}"><b>${e.name}</b><small>${e.b} ${e.room}</small></div>`;
    }
  });
  if (nowInfo && nowInfo.wd < 5 && nowInfo.m >= DAY0 && nowInfo.m < DAY1) {
    h += `<div class="tt-now" style="grid-column:${nowInfo.wd + 2};grid-row:${Math.floor((nowInfo.m - DAY0) / 10) + 2}"></div>`;
  }
  return h + '</div>';
}

export function gradeOf(avgPts) {
  for (const [p, g] of GRADE_SCALE) if (avgPts >= p - 1e-6) return [g, p];
  return ['F', 0];
}
