// 시작점: 불러오기, 렌더러, 빛, 이름표, 타이틀, 루프
import * as THREE from 'three';
import { seasonState, seasonSetting, fallingOf, SUN_HEIGHT } from './season.js';
import { buildWorld, makeSky } from './world.js';
import { Input, Player, FollowCam } from './player.js';
import { Crowd, Cats, People } from './npc.js';
import { Sports } from './sports.js';
import { Tennis } from './tennis.js';
import { Population } from './population.js';
import { Game, hasSave } from './game.js';
import { COLLEGES, CATS, PEOPLE, addFoodPois } from './content.js';
import { MapMode } from './mapmode.js';
import { openChangelog, changelogBadge } from './changelog.js';
import { SeoulNight } from './seoulview.js';
import { Ducks } from './ducks.js';
import { Starlight } from './starlight.js';
import { Professors } from './professors.js';

const $ = (id) => document.getElementById(id);
window.__uosStarted = true; // 코드가 읽혔다 (index.html 의 멈춤 안내를 끈다)
const params = new URLSearchParams(location.search);
const isMobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
const low = params.get('gfx') === 'low' || (isMobile && params.get('gfx') !== 'high');

function progress(p, text) {
  $('loadbar').style.width = `${Math.round(p * 100)}%`;
  const pct = $('loadpct'); if (pct) pct.textContent = `${Math.round(p * 100)}%`; // 불러오기 몇 % (사용자 2026-12-11)
  if (text) $('loadtext').textContent = text;
}
// 캠퍼스 지도(campus.json, 2MB 남짓)를 받으며 받은 만큼 p0 → p1 로 막대를 채운다. 서버가 압축해 보내면 content-length 가 압축된 크기라
// 풀린 크기 어림(2MB)보다 작으면 어림을 쓴다. 스트림을 못 읽는 브라우저는 그냥 받는다
async function fetchJsonWithProgress(url, p0, p1, text) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url.split('/').pop()} ${res.status}`);
  if (!res.body || !res.body.getReader) return res.json();
  const total = Math.max(+res.headers.get('content-length') || 0, 2.0e6), reader = res.body.getReader(), chunks = [];
  let got = 0, last = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length;
    const now = performance.now();
    if (now - last > 60) { last = now; progress(p0 + (p1 - p0) * Math.min(0.99, got / total), text); }
  }
  const buf = new Uint8Array(got); let o = 0;
  for (const c of chunks) { buf.set(c, o); o += c.length; }
  return JSON.parse(new TextDecoder().decode(buf));
}

async function boot() {
  const canvas = $('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1.25 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const maxTex = renderer.capabilities.maxTextureSize;

  progress(0.08, '캠퍼스 지도를 받는 중…');
  // 식단표와 교과과정은 없어도 게임은 돈다
  const side = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [data, menus, courses] = await Promise.all([fetchJsonWithProgress('./data/campus.json', 0.08, 0.25, '캠퍼스 지도를 받는 중…'), side('./data/menus.json'), side('./data/courses.json')]);
  addFoodPois(data); // 지도에 간판이 없는 맛집 (content.js)
  progress(0.25, '지형을 다지는 중…');
  await new Promise((r) => setTimeout(r, 0)); // 25% 를 그릴 틈 (지형 다지기가 몇 초 걸린다)

  const opts = {
    low, shadows: !low, msaa: !low,
    groundSize: low || maxTex < 4096 ? 2048 : 4096,
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    // 처음 칠할 잎 그림 계절 (trees.js): 타이틀 화면은 저장을 불러오기 전이라 늘 벚꽃 철이다 (아래 applySeason).
    // 같은 계절로 지어 두면 첫 화면에서 잎 그림을 다시 칠하지 않는다 (예전엔 여름으로 칠한 뒤 첫 화면에서 벚꽃으로 다시 칠했다)
    season: 'blossom',
  };
  const world = await buildWorld(data, opts, progress);

  const scene = new THREE.Scene();
  scene.add(world.scene);
  const sky = makeSky();
  scene.add(sky);
  // 밤 풍경과 하늘못 오리: 배봉산에서 보는 서울 불빛(seoulview.js), 오리(ducks.js), 음악관 앞 모임·별빛 영화제(starlight.js)
  const seoul = new SeoulNight(world, scene), ducks = new Ducks(world), starlight = new Starlight(world, scene, { low });
  scene.add(ducks.group);
  scene.fog = new THREE.Fog('#cfe3f5', low ? 180 : 260, low ? 650 : 1100);

  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 4000);
  // 가까운 면: 높이 떠서 볼 때는 멀리 둬야 바닥의 얇은 층(길, 선)이 깊이 정밀도가 모자라 깨지지 않는다
  const setNear = (n) => { if (Math.abs(camera.near - n) > n * 0.1) { camera.near = n; camera.updateProjectionMatrix(); } };
  const hemi = new THREE.HemisphereLight('#cfe6ff', '#6b5d48', 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4dd', 2.4);
  sun.castShadow = !low;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  // 셰이더 만들기를 미리 맡긴다: 빛·안개까지 갖춘 지금 장면으로 재질마다 셰이더를 만들어 두면(gl 명령만 보내고 기다리지 않는다),
  // 아래 사람·게임 준비를 하는 동안 그래픽 쪽이 만들고 첫 화면은 다 된 것을 쓴다. 예전엔 첫 화면에서 한꺼번에 만들며 기다렸다
  renderer.compile(scene, camera);

  const input = new Input(canvas);
  if (input.isTouch) document.body.classList.add('touch');
  const player = new Player(world, { shirt: '#3f7fd6' }, opts);
  scene.add(player.obj);
  const cam = new FollowCam(camera, world);

  const game = new Game({ world, data, player, cam, input, scene, opts, menus, courses, renderer }); // renderer: 행인 프로필 카드 얼굴 그림 (portrait.js)
  game.starlight = starlight; // 별빛 영화제 서브 퀘스트 장면 (game.starlightScene)
  game.renderer = renderer; // 사진 찍기, 흐림 연출 (cine.js)
  // 인물과 고양이는 장소 위치가 정해진 뒤에
  const peopleDefs = PEOPLE.map((d, i) => {
    let at = d.at;
    const P = game.placeById[d.place];
    if ((!at || world.isBlocked(at[0], at[1], 0.8)) && P) at = game.offsetSpot(P, 6, 12, i * 1.7);
    return { ...d, at: at || [0, 0] };
  });
  const people = new People(world, peopleDefs);
  const spots = Object.fromEntries(game.places.map((p, i) => [p.id, game.offsetSpot(p, 10, 18, i * 2.3)]));
  const cats = new Cats(world, CATS, spots);
  // 캠퍼스 사람들: 가상의 학부생, 대학원생, 교수, 교직원, 교환학생 (보통 1300명쯤, 낮은 화질은 그 35%).
  // 저마다 시간표대로 건물을 오가고, 동시에 걷는 사람은 보통 300명, 낮은 화질 100명까지
  const population = new Population(game.catalog, { scale: low ? 0.35 : 1 });
  population.forTerm(1); population.forTerm(0); // 두 학기 강사까지 미리 만들어 둔다
  const crowd = new Crowd(world, data, { population, count: low ? 100 : 300, low, gate: game.placeById.gate?.point });
  const tennis = new Tennis(world, world.courts); // 캠퍼스 테니스장에서 랠리하는 학생들
  const sports = new Sports(world, world.sports); // 대운동장 축구, 족구장 족구, 농구장 농구하는 학생들
  scene.add(people.group, cats.group, crowd.group, tennis.group, sports.group, sports.statics);
  Object.assign(game, { people, cats, crowd, population, tennis, sports });
  world.traffic?.setPeds(() => crowd.leaders); // 달리는 차는 걷는 사람 앞에서 선다

  // ------------------------------------------------ 이름표
  const labelLayer = $('labels');
  const labels = [];
  const addLabel = (text, kind, getPos, maxD) => {
    const el = document.createElement('div');
    el.className = `lbl ${kind}`;
    el.textContent = text;
    el.style.display = 'none';
    labelLayer.appendChild(el);
    const L = { el, getPos, maxD, kind, shown: false };
    labels.push(L);
    return L;
  };
  for (const l of world.labels) addLabel(l.name, l.kind === 'area' ? 'area' : 'bld', () => [l.x, l.y, l.z], l.kind === 'area' ? 200 : 280);
  for (const p of people.list) addLabel(p.name, 'npc', () => [p.x, world.terrain.heightAt(p.x, p.z) + 2.25, p.z], 45);
  game.story.attach(people, addLabel); // 이야기 퀘스트 인물 (동기, 조원)과 이름표 (story.js)
  const profs = game.profs = new Professors(game, world, scene, addLabel, { low, shadows: opts.shadows }); // 학과 교수님 (professors.js)
  // 이름 있는 1학년 (content.js NAMED_STUDENTS): 길을 걷고 있을 때만 이름표
  const FAR = [1e9, 0, 1e9];
  for (const n of crowd.all) if (n.P.named) addLabel(n.P.name, 'crowd', () => (n.on ? [n.x, n.y + 2.05, n.z] : FAR), 22);
  for (const c of cats.list) addLabel(c.famous ? `⭐ ${c.name}` : c.name, c.famous ? 'cat star' : 'cat', () => [c.x, world.terrain.heightAt(c.x, c.z) + 0.85 * (c.scale || 1), c.z], c.famous ? 30 : 16);
  // 이루매(숨바꼭질이라 가까이 와야 이름이 보인다), 오늘 행사 (events.js)
  addLabel('이루매', 'cat', () => game.fun.irumaeLabelPos(), 12);
  const evLabel = addLabel('', 'shop', () => game.fun.eventLabelPos(), 70);
  game.fun.onEventLabel = (t) => { evLabel.el.textContent = t; };
  for (const st of game.stations) addLabel(`🚲 따릉이 ${st.name.replace('서울시립대 ', '')}`, 'bike', () => [st.x, st.y + 1.9, st.z], 55);
  for (const P of game.places.filter((p) => (p.poi || p.signAt) && p.point)) { // signAt: 간판 앞에서 F 하는 이야기 가게 (PC방·당구장 …)
    if (P.id === 'peak') { addLabel(`⛰️ 배봉산 정상`, 'area', () => [P.point[0], world.terrain.heightAt(P.point[0], P.point[1]) + 5, P.point[1]], 400); continue; }
    addLabel(`${P.icon} ${P.name}`, 'shop', () => [P.point[0], world.terrain.heightAt(P.point[0], P.point[1]) + 3, P.point[1]], 50);
  }
  const v = new THREE.Vector3();
  // 3D 지도에서는 바라보는 점을 기준으로, 멀리서 볼수록 넓게 보이고 인물, 고양이 이름은 뺀다
  const updateLabels = (map) => {
    const cp = map ? map.focus : camera.position, W = innerWidth, H = innerHeight, sc = map ? map.labelScale : 1;
    const q = game.s ? game.s.quest : -1;
    for (const L of labels) {
      const [x, y, z] = L.getPos();
      const d = Math.hypot(x - cp.x, z - cp.z), maxD = L.maxD * (L.kind === 'bld' || L.kind === 'area' ? sc : Math.min(sc, 1.4));
      let show = d < maxD && !(map && (map.hideLabels || L.kind === 'npc' || L.kind === 'crowd' || L.kind.startsWith('cat')));
      if (show) {
        v.set(x, y, z).project(camera);
        show = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      }
      if (show !== L.shown) { L.el.style.display = show ? '' : 'none'; L.shown = show; }
      if (!show) continue;
      const sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
      L.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      L.el.style.opacity = Math.min(1, (maxD - d) / (maxD * 0.35)).toFixed(2);
    }
    if (q !== updateLabels.q && !game.story.active()) { // 이야기 퀘스트 중엔 story.js 가 이름표 강조를 맡는다
      updateLabels.q = q;
      labels.filter((L) => L.kind === 'npc').forEach((L, i) => L.el.classList.toggle('quest', q === 0 && people.list[i].id === 'senior'));
    }
  };

  // ------------------------------------------------ 하루의 빛
  const C = (h) => new THREE.Color(h);
  const KEYS = [ // 시각, 하늘 위, 지평선, 햇빛, 햇빛 세기, 주변광, 창 불빛
    [0, C('#050b1f'), C('#16233f'), C('#9fb4e0'), 0.45, 0.55, 1],
    [5, C('#0b1630'), C('#2b3150'), C('#9fb4e0'), 0.45, 0.55, 1],
    [6.3, C('#3d5f99'), C('#f2b38a'), C('#ffb98a'), 1.2, 0.6, 0.6],
    [8, C('#2b78da'), C('#b6d6f5'), C('#fff1d6'), 2.3, 1.05, 0],
    [16, C('#2a76d6'), C('#bad7f3'), C('#fff1d6'), 2.4, 1.05, 0],
    [18.3, C('#4d6fae'), C('#f6b27a'), C('#ffae6b'), 1.5, 0.75, 0.3],
    [19.5, C('#1e2c5a'), C('#a5617a'), C('#ff9a6b'), 0.6, 0.55, 0.9],
    [21, C('#081230'), C('#1d2848'), C('#9fb4e0'), 0.45, 0.55, 1],
    [24, C('#050b1f'), C('#16233f'), C('#9fb4e0'), 0.45, 0.55, 1],
  ];
  const tmp = [new THREE.Color(), new THREE.Color(), new THREE.Color()];
  const sunDir = new THREE.Vector3();
  // 계절: 게임 날짜(또는 설정)로 정하고, 바뀔 때만 잎 그림과 바닥 색을 다시 칠한다
  let seasonKey = '', seasonNow = 'blossom', overcast = 0;
  const applySeason = (st) => {
    const k = `${st.season}|${st.snowing}|${st.raining}|${st.cover}`;
    if (k === seasonKey) return;
    seasonKey = k; seasonNow = st.season; overcast = st.raining ? 1 : 0;
    world.setSeason(st.season, { snow: st.cover, falling: fallingOf(st.season, st.snowing, st.raining) });
    sky.material.uniforms.cloud.value = st.snowing || st.raining ? 0.95 : 0.45; // 눈·비 오는 날은 흐리게
    crowd.setSeason(st.season);
  };
  // reach: 그림자를 그릴 반지름 (3D 지도에서 멀리 볼 때 넓힌다)
  const lighting = (hour, focus, reach = 70) => {
    if (sc.right !== reach) { sc.left = -reach; sc.right = reach; sc.top = reach; sc.bottom = -reach; sc.far = 260 + reach * 2; sc.updateProjectionMatrix(); }
    const sd = 80 + reach;
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1][0] <= hour) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = (hour - a[0]) / (b[0] - a[0]);
    tmp[0].copy(a[1]).lerp(b[1], t); tmp[1].copy(a[2]).lerp(b[2], t); tmp[2].copy(a[3]).lerp(b[3], t);
    const sunI = a[4] + (b[4] - a[4]) * t, amb = a[5] + (b[5] - a[5]) * t, win = a[6] + (b[6] - a[6]) * t;
    sky.material.uniforms.top.value.copy(tmp[0]);
    sky.material.uniforms.horizon.value.copy(tmp[1]);
    sky.material.uniforms.bottom.value.copy(tmp[1]).multiplyScalar(0.8);
    sky.material.uniforms.stars.value = win > 0.8 ? (win - 0.8) * 5 : 0;
    scene.fog.color.copy(tmp[1]);
    // 해: 6시에 동쪽, 12시 반에 남쪽 위, 19시에 서쪽. 밤에는 달처럼 위에서 약하게.
    const day = hour >= 6 && hour <= 19.5;
    const ang = day ? ((hour - 6) / 13.5) * Math.PI : ((hour < 6 ? hour + 24 : hour) - 19.5) / 10.5 * Math.PI;
    // 한낮 고도: 봄가을 약 55도, 여름은 높고 겨울은 낮다
    sunDir.set(Math.cos(ang), Math.max(0.12, Math.sin(ang)) * (day ? 0.85 * (SUN_HEIGHT[seasonNow] || 1) : 0.7), 0.6).normalize();
    sky.material.uniforms.sunDir.value.copy(day ? sunDir : sunDir.clone().set(0, -1, 0));
    sky.material.uniforms.sunColor.value.copy(tmp[2]);
    sun.color.copy(tmp[2]);
    sun.intensity = sunI * (1 - 0.6 * overcast); // 비 오는 날은 햇빛이 약하다 (그림자가 옅어진다)
    sun.position.set(focus.x + sunDir.x * sd, focus.y + sunDir.y * sd, focus.z + sunDir.z * sd);
    sun.target.position.set(focus.x, focus.y, focus.z);
    hemi.intensity = amb;
    hemi.color.copy(tmp[0]).lerp(C('#ffffff'), 0.55);
    for (const m of world.facadeMeshes) m.material.emissiveIntensity = win * 0.4;
    world.setNight?.(win);
    game.fun?.setNight(win);
    renderer.toneMappingExposure = 1.0 + (1 - Math.min(1, sunI / 2.3)) * 0.25;
  };

  // ------------------------------------------------ 타이틀
  const sel = $('in-college'), deptSel = $('in-dept');
  sel.innerHTML = COLLEGES.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
  const fillDepts = () => {
    const col = COLLEGES.find((c) => c.id === sel.value);
    deptSel.innerHTML = col.depts.map((d) => `<option>${d.name}</option>`).join('');
  };
  sel.onchange = fillDepts;
  fillDepts();
  const showSave = () => {
    const save = hasSave();
    if (!save?.name) return;
    $('btn-continue').classList.remove('hidden');
    $('save-info').textContent = `${save.name} · ${save.dept || ''} ${save.sid} · Lv.${save.lv} · ${save.credits}학점`;
  };
  showSave();
  $('btn-new').onclick = () => { $('title-main').classList.add('hidden'); $('title-new').classList.remove('hidden'); $('in-name').focus(); };
  $('btn-back').onclick = () => { $('title-new').classList.add('hidden'); $('title-main').classList.remove('hidden'); };
  $('btn-changelog').onclick = () => openChangelog();
  changelogBadge($('btn-changelog'));
  $('btn-credits').onclick = () => { $('title-main').classList.add('hidden'); $('title-credits').classList.remove('hidden'); };
  $('btn-credits-back').onclick = () => { $('title-credits').classList.add('hidden'); $('title-main').classList.remove('hidden'); };
  let mode = 'title';
  const begin = () => {
    $('title').classList.add('hidden');
    mode = 'play';
    scene.fog.near = low ? 180 : 260; scene.fog.far = low ? 650 : 1100;
    game.start();
  };
  $('btn-continue').onclick = () => { if (game.load()) begin(); };
  // 게임 ⚙️ 메뉴의 '처음 화면으로': 저장된 진행을 이어하기 단추에 보여 주고 타이틀 첫 화면으로
  game.onExit = () => {
    mode = 'title';
    scene.fog.near = 500; scene.fog.far = 2200;
    showSave();
    $('title-new').classList.add('hidden'); $('title-credits').classList.add('hidden'); $('title-main').classList.remove('hidden');
    $('title').classList.remove('hidden');
  };
  // 캠퍼스 3D 지도: 게임과 따로 둘러보기 (?mode=map 이나 #map=… 링크로 바로 열린다)
  const mapMode = new MapMode({ world, data, camera, canvas, places: game.places });
  const enterMap = () => {
    $('title').classList.add('hidden');
    mode = 'map';
    player.obj.visible = false; people.group.visible = false;
    mapMode.enter();
  };
  mapMode.onExit = () => {
    mode = 'title';
    player.obj.visible = true; people.group.visible = true; crowd.group.visible = true;
    scene.fog.near = 500; scene.fog.far = 2200;
    $('title').classList.remove('hidden');
  };
  $('btn-map').onclick = enterMap;
  // 단축키 줄 펼치기·접기 (기본은 접힘, 고른 상태를 기억). 누른 뒤 포커스를 빼서 Space(점프)가 단추를 다시 누르지 않게
  const hk = (open) => { $('hotkeys').classList.toggle('open', open); $('hk-toggle').textContent = open ? '⌨️ 접기' : '⌨️ 단축키 더 보기'; };
  try { hk(localStorage.getItem('uos.hotkeys') === '1'); } catch { hk(false); }
  $('hk-toggle').onclick = (e) => { const open = !$('hotkeys').classList.contains('open'); hk(open); try { localStorage.setItem('uos.hotkeys', open ? '1' : '0'); } catch { /* 저장 공간 없음 */ } e.currentTarget.blur(); };
  for (let i = 1; i <= 12; i++) $('in-bm').add(new Option(`${i}월`, i));
  for (let i = 1; i <= 31; i++) $('in-bd').add(new Option(`${i}일`, i));
  $('title-new').onsubmit = (e) => {
    e.preventDefault();
    const name = $('in-name').value.trim().slice(0, 10) || '새내기';
    game.newGame(name, sel.value, deptSel.value);
    if ($('in-bm').value && $('in-bd').value) game.s.birthday = { m: +$('in-bm').value, d: +$('in-bd').value }; // 생일 (구현계획: 새 게임에서 묻는다)
    begin();
  };

  // 타이틀 뒤에서 캠퍼스를 빙 도는 카메라
  const gate = game.placeById.gate;
  player.place(gate.anchor[0] + 18, gate.anchor[1] - 2, Math.PI / 2);
  const orbitCenter = new THREE.Vector3(-45, 22, -100);

  scene.fog.near = 500; scene.fog.far = 2200;
  progress(1, '준비 완료');
  $('loading').classList.add('hidden');
  if (params.get('mode') === 'map' || /^#map=/.test(location.hash)) enterMap();
  else $('title').classList.remove('hidden');

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // 디버그와 테스트용 손잡이
  window.__uos = { game, world, player, camera, scene, renderer, data, mapMode, starlight, seoul, ducks, profs,
    checkGround: async (o) => (await import('./groundcheck.js')).checkGround(world, o) }; // 바닥 겹침 검사 (tools/check_ground.py)

  // 휴대폰: 화면(GPU)에 올린 큰 도형은 자바스크립트 쪽 복사본을 버린다. 아이폰 사파리는 메모리가 넘치면 탭을 다시 띄운다 (게이지가 찼다가 처음부터).
  // 실행 중에 다시 쓰는 도형(입자, 인스턴스)은 빼고, 경계 구·상자는 미리 계산해 둔다. 바닥 검사 도구(gfx=high)는 그대로 둔다
  if (low) {
    const drop = function () { this.array = null; };
    const seen = new Set();
    world.scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry || seen.has(o.geometry)) return;
      const g = o.geometry; seen.add(g);
      const big = [...Object.values(g.attributes), g.index].filter((a) => a && a.isBufferAttribute && !a.isInstancedBufferAttribute
        && a.usage === THREE.StaticDrawUsage && a.array?.byteLength >= 256 * 1024);
      if (!big.length) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (!g.boundingBox) g.computeBoundingBox();
      for (const a of big) a.onUpload(drop);
    });
  }
  let last = performance.now();
  let titleT = 1.25, fpsAcc = 0, fpsN = 0; // 남동쪽에서 캠퍼스와 배봉산을 보며 시작
  const TITLE_HOUR = 10.6; // 시작 화면: 맑은 늦은 아침
  const TITLE_CLOCK = { hour: 12.2, wd: 1, t: -1e6 };
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (mode === 'title') {
      // 타이틀 화면은 자동일 때 벚꽃 철로 보여 준다
      applySeason(seasonSetting() === 'auto' || !game.s ? { season: 'blossom', snowing: false, cover: 0 } : seasonState(game.day));
    } else if (mode === 'map') applySeason(mapMode.seasonState());
    else applySeason(seasonState(game.day));
    world.update?.(now / 1000, camera.position, mode === 'play' ? player.pos : null); // 셋째: 차단봉이 플레이어를 보고 들린다
    if (mode === 'title') {
      if (window.__uos.titleT != null) { titleT = window.__uos.titleT; window.__uos.titleT = null; } // 시험용: 도는 각도 정하기
      titleT += dt * 0.04;
      camera.position.set(orbitCenter.x + Math.cos(titleT) * 285, 128, orbitCenter.z + Math.sin(titleT) * 285);
      camera.lookAt(orbitCenter);
      setNear(5);
      lighting(TITLE_HOUR, orbitCenter);
      crowd.update(dt, camera, TITLE_CLOCK);
      cats.update(dt, { x: 1e9, z: 1e9 });
      tennis.update(dt, camera.position, TITLE_HOUR);
      sports.update(dt, camera.position, TITLE_HOUR);
      input.endFrame();
    } else if (mode === 'map') {
      mapMode.frame(dt);
      const d = mapMode.cur.d;
      setNear(Math.min(12, Math.max(0.3, d * 0.012)));
      scene.fog.near = d * 0.8 + 300; scene.fog.far = d * 2 + 1600;
      lighting(mapMode.hour, mapMode.focus, mapMode.shadowReach);
      crowd.group.visible = mapMode.showPeople;
      if (mapMode.showPeople) crowd.update(dt, camera, { hour: mapMode.hour, wd: 1, t: -1e6, term: game.s ? game.term : 0 });
      tennis.group.visible = mapMode.showPeople;
      if (mapMode.showPeople) tennis.update(dt, camera.position, mapMode.hour);
      sports.group.visible = mapMode.showPeople;
      if (mapMode.showPeople) sports.update(dt, camera.position, mapMode.hour);
      cats.update(dt, { x: 1e9, z: 1e9 });
      input.endFrame();
    } else {
      setNear(0.3);
      player.update(dt, input, cam.moveYaw); // Alt 둘러보기 중이면 누를 때 방향 (FollowCam.moveYaw)
      cam.update(dt, input, player.pos, player.obj.position.y + 1.64); // 1인칭 눈높이: 따릉이·앉기도 몸 높이를 따른다 (머리 가운데 1.655)
      crowd.update(dt, camera, { hour: game.hour, wd: game.weekday, t: game.s.t, term: game.term });
      cats.update(dt, player.pos);
      people.update(dt, player.pos);
      tennis.update(dt, camera.position, game.hour);
      sports.update(dt, camera.position, game.hour);
      game.update(dt);
      profs.update(dt);
      lighting(game.viewHour ?? game.hour, game.lightFocus || player.pos); // viewHour: 배봉산 야경 연출 중 밤 (seoulview.js). lightFocus: 멀리 있는 곳을 찍는 동안 그림자 중심 (story_trace.js 단서 사진)
      input.endFrame();
    }
    const hourNow = mode === 'title' ? TITLE_HOUR : mode === 'map' ? mapMode.hour : (game.viewHour ?? game.hour);
    seoul.update(hourNow, camera); ducks.update(dt, camera); starlight.update(dt, hourNow, camera, renderer);
    profs.group.visible = mode === 'play';
    sky.position.copy(camera.position);
    sky.material.uniforms.time.value = now / 1000;
    updateLabels(mode === 'map' ? mapMode : null);
    // 1인칭(V): 카메라가 눈자리에 있을 때만 내 몸을 숨기고 그린다. 장면 연출이 카메라를 옮기면 그대로 보인다
    const fpHide = mode === 'play' && cam.fp && camera.position.distanceToSquared(cam.fpEye) < 1e-6, bodyWas = player.obj.visible;
    if (fpHide) player.obj.visible = false;
    renderer.render(scene, camera);
    if (fpHide) player.obj.visible = bodyWas;
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 1) { window.__uos.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  });
}

boot().catch((e) => {
  console.error(e);
  $('loadtext').textContent = `불러오지 못했어요: ${e.message}. 로컬 서버로 열었는지 확인해 주세요 (README 참고).`;
});
