// 기획서 규칙이 코드에서도 지켜지는지 확인한다.  node tools/test-rules.mjs
import RAPIER from '../vendor/rapier.js';
import { Game } from '../src/sim/game.js';
import { Bot } from '../src/sim/bot.js';
import { allCombos, drawCombo, makeCombo, ADVERBS, ADJECTIVES, NOUNS } from '../src/sim/words.js';
import { findCulprit, GRADE } from '../src/sim/culprit.js';
await RAPIER.init(); let bad = 0, n = 0; const ok = (c, m, x = '') => { n++; if (!c) { bad++; console.log('  ✗', m, x); } else if (process.env.V) console.log('  ✓', m); };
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
// 함께 들기: 혼자서는 못 들고, 둘이 마주 들면 버티고, 영차를 주고받아야 바로 선다
{ const { YO } = await import('../src/sim/teeter.js'); const G = (a, j, n) => { const g = new Game(RAPIER, { seed: 4 }); g.forced = makeCombo(a, j, n); g.startRound(true); step(g, bots(g), 30, (q) => q.phase === 'carry'); const c = g.cargo.root.body.worldCom(), r = 1 + g.cargo.extent({ x: 1, y: 0, z: 0 }), [p, q] = g.players; p.teleport({ x: c.x + r, y: 12, z: c.z, yaw: -Math.PI / 2 }); q.teleport({ x: c.x - r, y: 12, z: c.z, yaw: Math.PI / 2 }); return g; };
  const GR = (x) => ({ ...NONE, grab: true, x }), both = (g) => step(g, (p, k) => GR(g.players[k].grips ? 0 : k ? 0.35 : -0.35), 4, (q) => q.players.every((p) => p.grips && !p.tool?.reel));
  for (const [j, n] of [['fragile', 'glass'], ['slippery', 'giraffe'], ['flopping', 'sloth'], ['floaty', 'fish'], ['heavy', 'fridge'], ['bouncy', 'cake']]) {
    const g = G('quite', j, n); g.players[1].teleport({ x: -5, y: 12, z: 12, yaw: 0 }); step(g, (p, k) => (k ? NONE : GR(p.grips ? 0 : -0.35)), 4, (q) => q.players[0].grips && !q.players[0].tool?.reel); const t0 = g.time, s0 = g.cargoS ?? 0; const ev = step(g, (p, k) => (k ? NONE : { ...GR(0), z: -0.9 }), 12, (q) => !q.players[0].grips); ok(ev.some((e) => e.t === 'topple' && e.lone || e.t === 'release' && e.why === 'slip') && g.time - t0 < 6, `혼자 들면 금세 쏟거나 놓친다 (${j})`, (g.time - t0).toFixed(1)); ok((g.cargoS ?? 0) - s0 < 3, `혼자서는 멀리 못 끈다 (${j})`, (g.cargoS - s0).toFixed(1)); g.world.free();
    const h = G('quite', j, n); both(h); const t1 = h.time; step(h, () => GR(0), 12, (q) => q.tt.topples > 0); ok(h.time - t1 > (g.time - t0) * 1.7, `둘이 마주 들면 훨씬 오래 버틴다 (${j})`, `${(h.time - t1).toFixed(1)} / ${(g.time - t0).toFixed(1)}`);
    const T = h.tt; if (!h.players.every((p) => p.grips)) both(h); T.x = 0.6; T.z = 0; T.m = 0.6; step(h, (p, k) => ({ ...GR(0), jump: k === 0 }), 0.1); ok(T.call?.p === 0, `부르면 짝의 대답을 기다린다 (${j})`); const m0 = T.m; const e2 = step(h, (p, k) => ({ ...GR(0), jump: k === 1 }), 0.05); ok(e2.some((e) => e.t === 'cha') && T.m < m0 * 0.4 && T.yos === 1, `대답하면 바로 선다 (${j})`, `${m0.toFixed(2)} → ${T.m.toFixed(2)}`);
    step(h, () => GR(0), 1.6); const q = h.players[1], c = h.cargo.center({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }), dx = Math.sign(q.pos.x - c.x); T.x = T.z = T.m = 0; const e3 = step(h, (p, k) => ({ ...GR(0), jump: k === 0 }), YO.win + 0.2); ok(e3.some((e) => e.t === 'yoMiss') && T.misses === 1 && T.x * dx > 0.08, `대답이 없으면 짝 쪽으로 쏠린다 (${j})`, T.x.toFixed(2)); h.world.free(); } }
// 혼자 하기와 둘이 하기는 같은 게임이다: 같은 손놀림이면 처음부터 끝까지 똑같이 굴러간다
for (const [a, j, n] of [['very', 'slippery', 'giraffe'], ['quite', 'heavy', 'fridge'], ['crazy', 'floaty', 'cake']]) { const one = (solo) => { const g = new Game(RAPIER, { solo, seed: 21 }); g.forced = makeCombo(a, j, n); g.startRound(); const B = bots(g), tr = []; for (let i = 0; i < 60 * 40; i++) { g.step(g.players.map((p, k) => B(p, k))); g.drain(); if (i % 30 === 0 && g.cargo?.parts.length) { const c = g.cargo.root.body.translation(); tr.push(c.x.toFixed(5), c.y.toFixed(5), c.z.toFixed(5), g.tt.m.toFixed(5), g.hp.toFixed(3)); } } g.world.free(); return tr.join(); }; ok(one(true) === one(false), `혼자 하기와 둘이 하기의 규칙이 같다 (${j} ${n})`); }
// 가만히 둔 물건은 저절로 떨거나 깨지지 않는다 (팔딱·둥둥 제외)
for (const j of ['fragile', 'slippery', 'heavy', 'bouncy']) for (const no of NOUNS) { const g = new Game(RAPIER, { players: 1, seed: 2 }); g.forced = makeCombo('crazy', j, no.id); g.startRound(); step(g, bots(g), 20, (q) => q.phase === 'spin'); step(g, NONE, 12, (q) => q.phase === 'carry'); step(g, NONE, 3); if (!g.cargo) { ok(false, `가만히 두면 얌전하다: ${j} ${no.id}`, '혼자 ' + g.result?.kind); g.world.free(); continue; } const q0 = g.cargo.root.body.translation(), x0 = q0.x, y0 = q0.y, z0 = q0.z; let mx = 0; step(g, NONE, 3, (q) => { mx = Math.max(mx, Math.hypot(...['x', 'y', 'z'].map((k) => q.cargo.root.body.linvel()[k]))); }); ok(g.hp === 100 && mx < 0.12, `가만히 두면 얌전하다: ${j} ${no.id}`, `hp ${g.hp} v ${mx.toFixed(3)} ${x0.toFixed(1)},${y0.toFixed(1)},${z0.toFixed(1)}`); g.world.free(); }
// 맵과 난이도
// 동네와 난이도 (지금은 언덕 마을 보통맛 하나. 치워 둔 동네의 장애물 시험은 커밋 9a60c89의 이 파일에 있다)
{ const { MAPS, levelOf, DIFFS } = await import('../src/sim/level.js'); ok(MAPS.length >= 1 && DIFFS.length >= 1, '동네와 난이도가 있다');
  for (const { id } of MAPS) { const L = levelOf(id); ok(L.sections.length >= 5 && new Set(L.sections).size === L.sections.length, id + ': 구간 이름이 서로 다르다');
    for (const d of DIFFS) { const one = () => { const g = new Game(RAPIER, { players: 2, seed: 9, map: id, diff: d.id }); g.forced = makeCombo('quite', 'fragile', 'cake'); g.startRound(true); step(g, bots(g), 32); const c = g.cargo?.root?.body.translation(); const r = JSON.stringify([g.phase, g.hp.toFixed(5), c && [c.x, c.y, c.z].map((v) => v.toFixed(5)), g.players[0].pos.x.toFixed(5)]); g.world.free(); return r; }; const a = one(); ok(a === one(), `${id} ${d.name}: 같은 행동이면 같은 결과`, a); } } }
console.log(bad ? `규칙 ${n}개 중 ${bad}개 어긋남` : `규칙 ${n}개 모두 통과`); process.exit(bad ? 1 : 0);
