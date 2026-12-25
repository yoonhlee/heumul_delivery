// 기획서 규칙이 코드에서도 지켜지는지 확인한다.  node tools/test-rules.mjs
import RAPIER from '../vendor/rapier.js';
import { Game } from '../src/sim/game.js';
import { Bot } from '../src/sim/bot.js';
import { allCombos, drawCombo, makeCombo, ADVERBS, ADJECTIVES, NOUNS } from '../src/sim/words.js';
import { findCulprit, GRADE } from '../src/sim/culprit.js';
const { stepCarry } = await import('../src/sim/carry.js'); await RAPIER.init(); let bad = 0, n = 0; const ok = (c, m, x = '') => { n++; if (!c) { bad++; console.log('  ✗', m, x); } else if (process.env.V) console.log('  ✓', m); };
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const NONE = { x: 0, z: 0, jump: false, grab: false };

// 단어
ok(allCombos().length === 180, '조합은 180가지'); ok(allCombos().filter((c) => c.rare).length === 17, '희귀 조합은 17가지');
{ const r = rng(5), cnt = {}, N = 36000; let prev = null, rep = 0; for (let i = 0; i < N; i++) { const c = drawCombo(r, prev); if (prev && (c.adj.id === prev.adj.id || c.noun.id === prev.noun.id)) rep++; for (const w of [c.adv.id, c.adj.id, c.noun.id]) cnt[w] = (cnt[w] || 0) + 1; prev = c; }
  ok(rep === 0, '직전 판의 형용사·명사는 바로 안 나온다', rep); for (const [L, k] of [[ADVERBS, 5], [ADJECTIVES, 6], [NOUNS, 6]]) for (const w of L) ok(Math.abs(cnt[w.id] / N - 1 / k) < 0.012, '확률이 고르다 ' + w.ko, cnt[w.id] / N); }
// 등급과 범인
ok(GRADE(70).label === '멀쩡함' && GRADE(69.9).label === '금 감' && GRADE(35).stars === 2 && GRADE(34.9).label === '박살 직전' && GRADE(1).stars === 1 && GRADE(0).label === '박살', '체력 등급 경계');
const C = (o) => findCulprit({ kind: 'break', failT: 10, slips: [], holding: [], ...o });
ok(C({ slips: [{ t: 8, p: 1 }], holding: [0] }).who.join() === '1', '2.5초 안에 마지막으로 놓친 사람'); ok(C({ slips: [{ t: 7, p: 1 }], holding: [0] }).who.join() === '0', '오래전에 놓쳤으면 들고 있던 사람');
ok(C({ slips: [{ t: 9.4, p: 1 }, { t: 9.6, p: 0 }] }).who.join() === '0,1', '거의 동시에 놓치면 공동 범인'); ok(C({}).why === 'gravity', '아무도 없으면 중력'); ok(C({ kind: 'giveup', holding: [0, 1] }).why === 'giveup', '포기는 공동 포기'); ok(C({ kind: 'ascend', slips: [{ t: 1, p: 0 }] }).who.join() === '0', '승천은 마지막으로 놓은 사람');

const step = (g, inp, sec, until) => { const ev = []; for (let i = 0; i < sec * 60; i++) { g.step(g.players.map((p, k) => (typeof inp === 'function' ? inp(p, k) : inp) || NONE)); ev.push(...g.drain().map((e) => ({ ...e, at: g.time }))); if (until?.(g, ev)) break; } return ev; };
const bots = (g) => { const b = g.players.map((p, i) => new Bot(g, i, { front: 0 })); return (p, k) => b[k].think(); };
// 흐름과 시간
{ const g = new Game(RAPIER, { players: 2, seed: 3 }); g.forced = makeCombo('slightly', 'heavy', 'fish'); g.startRound(); const p0 = g.puller; const B = bots(g); let ev = step(g, B, 30, (q) => q.phase === 'spin'); const t0 = g.time; ev = step(g, B, 12, (q) => q.phase === 'reveal'); const reels = ev.filter((e) => e.t === 'reel'); ok(reels.map((e) => e.i).join() === '0,1,2', '릴은 부사→형용사→명사 차례로 멈춘다'); ok(Math.abs(g.time - t0 - 3) < 0.6, '뽑기는 3초쯤', (g.time - t0).toFixed(2));
  const t1 = g.time; step(g, B, 6, (q) => q.phase === 'carry'); ok(Math.abs(g.time - t1 - 2) < 0.5, '등장은 2초쯤', (g.time - t1).toFixed(2)); ok(g.hp === 100, '떨어지며 등장해도 금이 안 간다');
  ev = step(g, B, 200, (q) => q.phase === 'receipt'); ok(g.result.ok, '배달 성공'); ok(g.streak === 1 && g.best === 1, '연속 기록 1'); ok(ev.some((e) => e.t === 'padTick'), '발판 위 3초를 센다');
  // 다시: 새 물건을 손에 쥘 때까지 10초 안
  const t2 = g.time; g.forced = null; const old = g.combo; g.startRound(false); ok(g.puller !== p0, '뽑는 사람은 번갈아'); const B2 = bots(g); step(g, B2, 30, (q) => q.players.some((p) => p.grips)); ok(g.time - t2 < 10, '실패·성공 뒤 10초 안에 다음 물건을 잡는다', (g.time - t2).toFixed(1)); ok(g.combo.noun.id !== old.noun.id && g.combo.adj.id !== old.adj.id, '새로 뽑으면 다른 물건');
  // 포기
  const st = g.streak; ev = step(g, { ...NONE, giveup: true }, 4, (q) => q.phase === 'ending'); ok(g.phase === 'ending' && g.result.kind === 'giveup', '모두 2초 누르면 공동 포기'); ok(g.streak === 0 && st === 1, '실패하면 연속 기록이 끊긴다'); const t3 = g.time; step(g, NONE, 6, (q) => q.phase === 'receipt'); ok(g.time - t3 < 1.5, '포기 뒤 바로 영수증');
  const same = g.combo.name; g.startRound(true); step(g, NONE, 12, (q) => q.phase === 'carry'); ok(g.combo.name === same, '같은 물건 다시', g.combo.name); g.world.free(); }
{ const g = new Game(RAPIER, { players: 2, seed: 3 }); g.forced = makeCombo('slightly', 'heavy', 'fish'); g.startRound(true); step(g, bots(g), 30, (q) => q.phase === 'carry'); const only = step(g, (p, k) => ({ ...NONE, giveup: k === 0 }), 4, (q) => q.phase === 'ending'); ok(g.phase === 'carry', '한 명만 눌러서는 포기되지 않는다'); void only;
  // 절벽에서 떨어진 사람은 2초 뒤 되돌아온다
  const p = g.players[0]; p.release?.(g); p.body.setTranslation({ x: 28, y: 3, z: -31.65 }, true); const ev = step(g, NONE, 6, (q, e) => e.some((x) => x.t === 'respawn')); const a = ev.find((e) => e.t === 'playerFall'), b = ev.find((e) => e.t === 'respawn'); ok(a && b, '떨어지면 되살아난다'); if (a && b) ok(Math.abs(b.at - a.at - 2) < 0.4, '되살아나기 2초', (b.at - a.at).toFixed(2)); ok(g.phase === 'carry', '사람이 떨어져도 판은 계속된다'); g.world.free(); }
// 같은 행동 → 같은 결과
{ const one = () => { const g = new Game(RAPIER, { players: 2, seed: 11 }); g.forced = makeCombo('very', 'bouncy', 'sloth'); g.startRound(); step(g, bots(g), 45); const c = g.cargo?.root?.body.translation(); const r = [g.phase, g.hp.toFixed(6), c && [c.x, c.y, c.z].map((x) => x.toFixed(6)).join(), g.players.map((p) => p.pos.x.toFixed(6)).join()].join('|'); g.world.free(); return r; }; const a = one(), b = one(); ok(a === b, '같은 입력이면 끝까지 똑같이 움직인다', a + ' / ' + b); }
// 가만히 둔 물건은 저절로 떨거나 깨지지 않는다 (팔딱·둥둥 제외)
for (const j of ['fragile', 'slippery', 'heavy', 'bouncy']) for (const no of NOUNS) { const g = new Game(RAPIER, { players: 1, seed: 2 }); g.forced = makeCombo('crazy', j, no.id); g.startRound(); step(g, bots(g), 20, (q) => q.phase === 'spin'); step(g, NONE, 12, (q) => q.phase === 'carry'); step(g, NONE, 3); if (!g.cargo) { ok(false, `가만히 두면 얌전하다: ${j} ${no.id}`, '혼자 ' + g.result?.kind); g.world.free(); continue; } const q0 = g.cargo.root.body.translation(), x0 = q0.x, y0 = q0.y, z0 = q0.z; let mx = 0; step(g, NONE, 3, (q) => { mx = Math.max(mx, Math.hypot(...['x', 'y', 'z'].map((k) => q.cargo.root.body.linvel()[k]))); }); ok(g.hp === 100 && mx < 0.12, `가만히 두면 얌전하다: ${j} ${no.id}`, `hp ${g.hp} v ${mx.toFixed(3)} ${x0.toFixed(1)},${y0.toFixed(1)},${z0.toFixed(1)}`); g.world.free(); }
// 맵과 난이도
{ const { MAPS, levelOf, DIFFS } = await import('../src/sim/level.js'); const ids = MAPS.map((m) => m.id); ok(ids.length === 4 && DIFFS.length === 4, '맵 넷, 난이도 넷');
  for (const id of ids) { const L = levelOf(id); ok(L.sections.length >= 5 && new Set(L.sections).size === L.sections.length, id + ': 구간 이름이 서로 다르다');
    // 가만히 선 장애물 앞에서 같은 입력 → 같은 결과, 난이도마다 만들어진다
    for (let d = 0; d < 4; d++) { const one = () => { const g = new Game(RAPIER, { players: 1, seed: 9, map: id, diff: d }); g.forced = makeCombo('quite', 'fragile', 'cake'); g.startRound(true); step(g, bots(g), 32); const c = g.cargo?.root?.body.translation(); const r = JSON.stringify([g.phase, g.hp.toFixed(5), c && [c.x, c.y, c.z].map((v) => v.toFixed(5)), g.players[0].pos.x.toFixed(5)]); g.world.free(); return r; }; const a = one(); ok(a === one(), `${id} ${DIFFS[d].name}: 같은 행동이면 같은 결과`, a); } }
  // 지나가는 것(눈덩이·오토바이)은 매번 끝까지 가고, 올 때마다 다시 부딪힌다
  for (const id of ['snow', 'neon']) { const g = new Game(RAPIER, { players: 1, seed: 1, map: id, diff: 1 }); g.forced = makeCombo('slightly', 'heavy', 'fish'); g.startRound(true); step(g, bots(g), 20, (q) => q.phase === 'carry'); const near = new Set();
    for (let i = 0; i < 60 * 24; i++) { g.step([NONE]); for (const e of g.drain()) if (e.t === 'crossStart') near.add(e.kind + Math.round(g.time * 10)); }
    ok(near.size >= 8, id + ': 지나가는 것이 되풀이해서 온다', near.size); g.world.free(); }
  // 순한맛: 난간과 구조 풍선, 다른 맛에는 없다
  { const drop = (d) => { const g = new Game(RAPIER, { players: 1, seed: 1, map: 'canyon', diff: d }); g.forced = makeCombo('slightly', 'heavy', 'fish'); g.startRound(true); step(g, bots(g), 20, (q) => q.phase === 'carry'); step(g, bots(g), 6); g.players[0].release?.(g); g.cargo.root.body.setTranslation({ x: 60, y: -30, z: 60 }, true); const ev = step(g, NONE, 3); const r = [ev.some((e) => e.t === 'rescue'), ev.some((e) => e.t === 'fail')]; g.world.free(); return r; }; const a = drop(0), b = drop(1); ok(a[0] && !a[1], '순한맛은 떨어진 물건을 한 번 건져 준다', a); ok(!b[0] && b[1], '보통맛은 떨어지면 끝', b); }
  // 순한맛 차단봉: 곤돌라·승강기가 가 버린 정류장 끝으로 계속 밀어도 떨어지지 않는다
  for (const [id, z] of [['snow', 0], ['neon', 0]]) { void z; const push = (d) => { const g = new Game(RAPIER, { players: 1, seed: 1, map: id, diff: d }); g.forced = makeCombo('slightly', 'heavy', 'fish'); g.startRound(true); step(g, bots(g), 20, (q) => q.phase === 'carry'); const r = g.ride, p = g.players[0], [hu] = r.c.half; r.st = 'go'; r.t = 0; for (let i = 0; i < 30; i++) g.step([NONE]); p.release?.(g); p.body.setTranslation({ x: r.c.a[0] - hu - 1.2, y: r.c.a[1] + 1, z: r.c.a[2] }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); let fell = false; for (let i = 0; i < 90; i++) { r.st = 'B'; g.step([{ ...NONE, x: 1, z: 0 }]); for (const e of g.drain()) if (e.t === 'playerFall') fell = true; if (p.pos.y < r.c.a[1] - 1) fell = true; } const n = r.bars.length; g.world.free(); return [fell, n]; };
    const a = push(0), b = push(1); ok(!a[0] && a[1] === 4 && b[0] && b[1] === 0, id + ': 순한맛만 차단봉이 막아 준다', [a, b].join(' / ')); }
  // 난이도가 오를수록 물건이 더 다친다
  { let last = 0; for (let d = 0; d < 4; d++) { ok(DIFFS[d].dmg > last, DIFFS[d].name + ': 충격이 더 세다'); last = DIFFS[d].dmg; } }
  // 무너지는 돌판: 머리 위로 들고 지나가는 물건 때문에는 금이 가지 않는다
  { const g = new Game(RAPIER, { players: 1, seed: 1, map: 'canyon', diff: 1 }); g.forced = makeCombo('slightly', 'heavy', 'fish'); g.startRound(true); step(g, bots(g), 20, (q) => q.phase === 'carry'); const c = g.crumble, it = c.items.find((i) => !i.solid); g.holders = 1; g.dragging = false; const q = g.cargo.root.body; q.setTranslation({ x: it.x, y: c.c.y + 1.2, z: it.z }, true); c.step(1 / 60, g); ok(it.st === 'ok', '들고 지나가면 돌판이 멀쩡하다'); g.dragging = true; c.step(1 / 60, g); ok(it.st === 'crack', '끌고 지나가면 금이 간다'); g.world.free(); } }
// 새 잡기: 기울기 · 손힘 · 들고 있어도 깨짐
{ const start = (c, o = {}) => { const g = new Game(RAPIER, { players: o.n ?? 1, seed: 4, map: 'hill', diff: o.diff ?? 1 }); g.forced = makeCombo(...c); g.startRound(true); const B = bots(g); step(g, B, 30, (q) => q.phase === 'carry'); step(g, (p, k) => { const m = B(p, k); return p.grips ? { ...NONE, grab: true } : m; }, 8, (q) => q.players.every((p) => p.grips)); return g; }, HOLD = { ...NONE, grab: true };
  // 가만히 들고만 있어도 손힘이 다하면 손이 풀리고, 반쯤 차기 전에는 다시 못 잡는다
  { const g = start(['quite', 'heavy', 'sloth']), t0 = g.time; ok(!!g.players[0].grips, '잡았다'); const ev = step(g, HOLD, 40, (q, e) => e.some((x) => x.t === 'release')), r = ev.find((e) => e.t === 'release'), T = g.time - t0; ok(r && (r.why === 'tired' || r.why === 'spill'), '계속 들고 있으면 스스로 놓친다', r?.why); ok(T > 6 && T < 30, '버티는 시간', T.toFixed(1));
    if (r?.why === 'tired') { ok(ev.some((e) => e.t === 'weak'), '풀리기 전에 먼저 알려 준다'); ok(g.players[0].numb, '손이 저린다'); let bad2 = false; step(g, HOLD, 3, (q) => { if (q.players[0].grips && q.players[0].numb) bad2 = true; return false; }); ok(!bad2, '저린 동안엔 못 잡는다'); } g.world.free(); }
  // 손을 놓으면 손힘이 금세 돌아온다
  { const g = start(['quite', 'bouncy', 'fish']); step(g, HOLD, 5); const a = g.players[0].power; step(g, NONE, 3); ok(a < 0.9 && g.players[0].power > 0.97, '쉬면 3초 안에 다 찬다', a.toFixed(2) + '→' + g.players[0].power.toFixed(2)); g.world.free(); }
  // 멈춰 서서 놓으면 살며시: 깨지기 쉬운 물건도 멀쩡하고 똑바로 선다
  for (const no of NOUNS) for (const j of ['fragile', 'heavy']) { const g = start(['very', j, no.id]); step(g, HOLD, 0.8); const drag = g.dragging, h = g.hp, ev = step(g, NONE, 2.5); const V = { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }, applyQuaternion(q) { const { x, y, z } = this, ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z; this.y = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z; return this; } }; g.cargo.up(V); ok(h - g.hp < 0.5, `${no.id}/${j}: 살며시 내려놓으면 안 깨진다`, (h - g.hp).toFixed(1)); ok(V.y > 0.8, `${no.id}/${j}: 바로 선다`, V.y.toFixed(2)); ok(drag || ev.some((e) => e.t === 'setdown'), `${no.id}/${j}: 내려놓기 소리`); g.world.free(); }
  // 기우는 쪽으로 걸으면 줄고, 반대로 걸으면 커진다. 그냥 서 있으면 가라앉는다
  { const go = (dir) => { const g = start(['slightly', 'heavy', 'glass']); step(g, HOLD, 0.6); const L = g.lean, p = g.players[0], x = Math.cos(p.yaw), z = -Math.sin(p.yaw); L.x = x * 0.5; L.z = z * 0.5; L.vx = L.vz = 0; step(g, { ...HOLD, x: x * dir, z: z * dir }, 0.45); const m = L.x * x + L.z * z; g.world.free(); return m; }; const a = go(1), b = go(0), c = go(-1); ok(a < b && b < c, '받치는 걸음 < 멈춤 < 달아나는 걸음', [a, b, c].map((v) => v.toFixed(2)).join(' ')); ok(b < 0.5, '서 있으면 가라앉는다', b.toFixed(2)); }
  // 다 넘어가면 쏟는다
  { const g = start(['quite', 'heavy', 'cake']); step(g, HOLD, 0.6); g.lean.x = 1.05; const ev = step(g, HOLD, 0.5); ok(ev.some((e) => e.t === 'spill') && !g.players[0].grips, '끝까지 기울면 쏟는다'); g.world.free(); }
  // 들고 있어도 세게 부딪히면 금이 간다, 살살 닿으면 멀쩡하다
  { const hit = (v) => { const g = start(['quite', 'fragile', 'glass']); step(g, HOLD, 0.5); const x = g.players[0].pos.x > 0 ? 1 : 1; const ev = step(g, { ...HOLD, x: x * v }, 3.2, (q, e) => e.some((o) => o.t === 'crack')); const r = [ev.some((e) => e.t === 'crack' && e.held), g.hp]; g.world.free(); return r; }; const a = hit(1), b = hit(0.22); ok(a[0], '든 채로 벽에 박으면 금이 간다', a[1].toFixed(0)); ok(b[1] === 100, '살살 닿으면 멀쩡하다', b[1].toFixed(0)); }
  // 둘이 들면 오래 버틴다
  { const T = (n) => { const g = start(['very', 'heavy', 'sloth'], { n }); for (const p of g.players) p.power = 1; step(g, HOLD, 4); const r = Math.min(...g.players.map((p) => (p.grips ? p.power : 0))); g.world.free(); return r; }; const a = T(1), b = T(2); ok(b > a, '둘이 들면 손힘이 덜 준다', [a, b].map((v) => v.toFixed(2)).join(' ')); }
  // 둘이 같이 놓으면 같이 살며시, 한 사람만 놓으면 짝이 이어서 든다
  for (const gap of [0, 0.1]) { const g = start(['very', 'fragile', 'cake'], { n: 2 }); step(g, HOLD, 1); const h = g.hp, a = step(g, (p, k) => (k ? HOLD : NONE), gap), b = step(g, NONE, 2.5), ev = a.concat(b); ok(h - g.hp < 0.5 && ev.filter((e) => e.t === 'release').every((e) => e.why === 'down'), `둘이 ${gap}초 차이로 놓아도 살며시`, (h - g.hp).toFixed(1) + ev.filter((e) => e.t === 'release').map((e) => e.why)); g.world.free(); }
  { const g = start(['quite', 'heavy', 'cake'], { n: 2 }); step(g, HOLD, 1); const ev = step(g, (p, k) => (k ? HOLD : NONE), 0.5); ok(!g.players[0].grips && g.players[1].grips && ev.some((e) => e.t === 'release' && e.why === 'release'), '한 사람만 놓으면 짝이 이어서 든다'); g.world.free(); }
  // 한 사람이 지쳐서 놓치면 남은 짝도 휘청한다
  { const g = start(['quite', 'heavy', 'sloth'], { n: 2 }); for (const p of g.players) p.power = 0.8; g.players[0].power = 0.02; const ev = step(g, HOLD, 0.5); ok(ev.some((e) => e.t === 'release' && e.why === 'tired') && ev.some((e) => e.t === 'strain' && e.p === 1) && g.players[1].power < 0.5, '짝이 지쳐 떨어지면 내 손힘도 뚝', g.players[1].power.toFixed(2)); g.world.free(); }
  // 떨어뜨릴수록 다음번에 더 크게 깨진다
  { const g = start(['quite', 'heavy', 'cake']); g.drops = 1; const a = g._dropMin(); g.drops = 3; ok(g._dropMin() > a * 1.6, '금 간 물건은 더 크게 벌어진다'); g.world.free(); }
  // 평평한 데서 쉬어야 빨리 찬다
  { const g = start(['quite', 'heavy', 'cake']); step(g, NONE, 1); const p = g.players[0], F = (n) => { p.power = 0; p.restT = 1; const y = p.groundN.y; p.groundN.y = n; stepCarry(g, 0.5); p.groundN.y = y; return p.power; }; const a = F(1), b = F(0.94); ok(b > 0 && b < a * 0.6, '비탈에서는 더디게 찬다', [a, b].map((v) => v.toFixed(2)).join(' ')); g.world.free(); }
  // 잡지 않고 몸으로만 밀어도 깨질 수 있다
  { const g = new Game(RAPIER, { players: 1, seed: 4, map: 'hill', diff: 1 }); g.forced = makeCombo('quite', 'slippery', 'glass'); g.startRound(true); const B = bots(g); step(g, B, 30, (q) => q.phase === 'carry'); const p = g.players[0]; step(g, () => { const c = g.cargo.root.body.worldCom(), dx = c.x - p.pos.x, dz = c.z - p.pos.z, l = Math.hypot(dx, dz) || 1; return { ...NONE, x: dx / l, z: dz / l }; }, 5, () => g.cargo.touched); ok(g.cargo.touched && !p.grips, '밀어도 손댄 것이다'); g.world.free(); }
  // 못 드는 것은 내 쪽으로 눕혀서 끈다
  { const g = start(['very', 'heavy', 'fridge']); step(g, HOLD, 1.5); const r = g.cargo.root.body.rotation(), uy = 1 - 2 * (r.x * r.x + r.z * r.z), a = Math.acos(uy), p = g.players[0], c = g.cargo.root.body.worldCom(), ux = 2 * (r.x * r.y - r.w * r.z), uz = 2 * (r.y * r.z + r.w * r.x); ok(g.dragging && a > 0.08 && ux * (p.pos.x - c.x) + uz * (p.pos.z - c.z) > 0, '끌 때는 내 쪽으로 비스듬히', a.toFixed(2)); g.world.free(); }
  // 기린 목은 들고 있는 동안 몸통을 따라간다
  { const g = start(['quite', 'heavy', 'giraffe']); step(g, HOLD, 1); let mx = 0; step(g, { ...HOLD, z: -1 }, 3, () => { if (g.cargo.duck.a > 0.05) return false; const up = (b) => { const r = b.rotation(); return [2 * (r.x * r.y - r.w * r.z), 1 - 2 * (r.x * r.x + r.z * r.z), 2 * (r.y * r.z + r.w * r.x)]; }, a = up(g.cargo.root.body), b = up(g.cargo.limbs[2].body); mx = Math.max(mx, Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))); return false; }); ok(mx < 1.0, '기린 목이 꺾이지 않는다', mx.toFixed(2)); g.world.free(); }
  // 난이도가 오르면 더 흔들리고 더 빨리 지친다
  { const { DIFFS } = await import('../src/sim/level.js'); ok(DIFFS.every((d, i) => !i || (d.sway > DIFFS[i - 1].sway && d.tire > DIFFS[i - 1].tire)), '난이도마다 흔들림과 손힘이 다르다'); } }
console.log(bad ? `규칙 ${n}개 중 ${bad}개 어긋남` : `규칙 ${n}개 모두 통과`); process.exit(bad ? 1 : 0);
