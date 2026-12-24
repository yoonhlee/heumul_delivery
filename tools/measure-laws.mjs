// 단어의 법칙이 실제로 그렇게 느껴지는지 잰다: 부사마다, 명사마다 물리 세계에서 직접 굴려 보고 숫자로 뽑는다.
// node tools/measure-laws.mjs [형용사]   (표를 보여 준다. test-rules.mjs가 이 값으로 규칙을 확인한다)
import RAPIER from '../vendor/rapier.js';
import { Game } from '../src/sim/game.js';
import { ADVERBS, ADJECTIVES, NOUNS, makeCombo } from '../src/sim/words.js';
import { laws } from '../src/sim/laws.js';
const DT = 1 / 60, NONE = { x: 0, z: 0, jump: false, grab: false };
// 창고 안에서 물건 하나와 사람 하나를 꺼내 놓는다
export function setup(a, j, n) {
  const g = new Game(RAPIER, { players: 1, seed: 1, map: 'hill', diff: 1 }); g.forced = makeCombo(a, j, n); g.combo = g.forced; g.startRound(true);
  for (let i = 0; i < 60 * 4 && g.phase !== 'carry'; i++) g.step([NONE]); g.drain(); return g;
}
const run = (g, inp, sec, f) => { for (let i = 0; i < sec * 60; i++) { g.step([typeof inp === 'function' ? inp(i / 60) : inp]); if (f?.(i / 60, g.drain()) === false) return; } };
export const free = (g) => { const p = g.players[0]; p.teleport({ x: -5, y: 12, z: 13, yaw: 0 }); };
// 물건을 쥐게 한다: 옆에 세우고 잡기를 누른다
function hold(g) { const p = g.players[0], c = g.cargo.root.body.worldCom(); p.teleport({ x: c.x, y: 12, z: c.z + 1.0 + g.cargo.extent({ x: 0, y: 0, z: 1 }), yaw: Math.PI }); for (let i = 0; i < 150 && !(p.grips && !p.tool.reel); i++) g.step([{ ...NONE, grab: true, z: p.grips ? 0 : -0.35 }]); for (let i = 0; i < 40; i++) g.step([{ ...NONE, grab: true }]); g.drain(); return !!p.grips; }

// 둘이 마주 서서 쥐게 한다
function hold2(g) { const c = g.cargo.root.body.worldCom(), r = 1.0 + g.cargo.extent({ x: 0, y: 0, z: 1 }), [p, q] = g.players; p.teleport({ x: c.x, y: 12, z: c.z + r, yaw: Math.PI }); q.teleport({ x: c.x, y: 12, z: c.z - r, yaw: 0 }); const ok = (p) => p.grips && !p.tool.reel; for (let i = 0; i < 200 && !(ok(p) && ok(q)); i++) g.step([{ ...NONE, grab: true, z: p.grips ? 0 : -0.35 }, { ...NONE, grab: true, z: q.grips ? 0 : 0.35 }]); return ok(p) && ok(q); }
const upright = (g) => { const T = g.tt; T.x = T.z = T.m = 0; }; // 기울기를 빼고 무게만 잰다

export const MEASURES = {
  floaty: { '3m 떠오르는 시간(초)': [-1, 1, (a, n) => { const g = setup(a, 'floaty', n), cg = g.cargo; free(g); cg.tied = false; cg.anchor = null; cg.touched = true; const y0 = cg.root.body.translation().y; let t = 0; for (; t < 40; t += DT) { g.step([NONE]); if (!g.cargo || g.cargo.root.body.translation().y > y0 + 3) break; } g.world.free(); return t; }],
    '든 사람이 가벼워지는 정도(%)': [1, -1, (a, n) => { const g = setup(a, 'floaty', n); const f = g.cargo.liftForce(1) / (50 * 18) * 100; g.world.free(); return f; }] },
  flopping: { '튀는 높이(cm)': [1, -1, (a, n) => { const g = setup(a, 'flopping', n), cg = g.cargo; free(g); cg.touched = true; const y0 = cg.root.body.worldCom().y; let mx = 0; run(g, NONE, cg.flopT * 1.95, () => { mx = Math.max(mx, cg.root.body.worldCom().y - y0); }); g.world.free(); return mx * 100; }],
    '1분에 튀는 횟수': [1, -1, (a, n) => { const g = setup(a, 'flopping', n); const k = 60 / g.cargo.flopT; g.world.free(); return k; }],
    '밧줄이 끄는 힘(kg·m/s)': [1, 1, (a, n) => { const g = setup(a, 'flopping', n); const k = g.cargo.law.yank * 50; g.world.free(); return k; }] },
  slippery: { '밀면 미끄러지는 거리(m)': [1, 0, (a, n) => { const g = setup(a, 'slippery', n), cg = g.cargo; free(g); const x0 = cg.root.body.worldCom(); for (const p of cg.parts) p.body.setLinvel({ x: 0, y: 0, z: 2.4 }, true); run(g, NONE, 3); const c = cg.root.body.worldCom(); const d = Math.hypot(c.x - x0.x, c.z - x0.z); g.world.free(); return d; }],
    '갈팡질팡할 때 버티는 시간(초)': [-1, -1, (a, n) => { const g = setup(a, 'slippery', n); if (!hold(g)) { g.world.free(); return NaN; } let t = 20; run(g, (s) => ({ ...NONE, grab: true, x: Math.floor(s / 0.45) % 2 ? 0.8 : -0.8 }), 20, (s) => { if (!g.players[0].grips) { t = s; return false; } }); g.world.free(); return t; }] },
  heavy: { '몸무게(kg)': [1, 1, (a, n) => { const g = setup(a, 'heavy', n); const m = g.cargo.law.mass; g.world.free(); return m; }],
    '둘이 들고 걷는 속도(m/s)': [-1, -1, (a, n) => { const g = setup(a, 'heavy', n); if (!hold2(g)) { g.world.free(); return NaN; } const at = () => g.cargo.root.body.worldCom().x, go = { ...NONE, grab: true, x: 0.9 }; for (let i = 0; i < 60; i++) { upright(g); g.step([go, go]); } const x0 = at(); let i = 0; for (; i < 110 && at() < 3; i++) { upright(g); g.step([go, go]); } /* 선반에 닿기 전까지만 */ const v = g.players.every((p) => p.grips) ? (at() - x0) / i * 60 : NaN; g.world.free(); return v; }],
    '쉬지 않고 버티는 시간(초)': [-1, -1, (a, n) => { const g = setup(a, 'heavy', n), L = g.cargo.mass * 18 / (62 * 18); g.world.free(); return 1 / (0.008 + 0.040 * L); }] },
  bouncy: { '1.2m에서 떨어뜨리면 튀는 높이(cm)': [1, -1, (a, n) => { const g = setup(a, 'bouncy', n), cg = g.cargo; free(g); let calm = 0; run(g, NONE, 6, () => { g.hp = 100; const v = cg.root.body.linvel(); calm = Math.hypot(v.x, v.y, v.z) < 0.08 ? calm + 1 : 0; return calm < 20; }); cg.touched = true; cg.bounceLeft = 1; for (const p of cg.parts) { const t = p.body.translation(); p.body.setTranslation({ x: t.x, y: t.y + 1.2, z: t.z }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true); } const y0 = cg.root.body.worldCom().y - 1.2; let down = false, mx = 0; run(g, NONE, 2, () => { g.hp = 100; if (!g.cargo) return false; const v = cg.root.body.linvel().y; if (v > 0.5) down = true; if (down) mx = Math.max(mx, cg.root.body.worldCom().y - y0); }); g.world.free(); return mx * 100; }],
    '출발할 때 쏠리는 정도(%)': [1, 1, (a, n) => { const g = setup(a, 'bouncy', n); if (!hold(g)) { g.world.free(); return NaN; } let mx = 0; run(g, { ...NONE, grab: true, z: 1 }, 1.1, () => { mx = Math.max(mx, g.tip); }); g.world.free(); return mx * 100; }] },
  fragile: { '25cm에서 놓치면 깎이는 체력': [1, 0, (a, n) => { const g = setup(a, 'fragile', n), cg = g.cargo; free(g); cg.touched = true; for (const p of cg.parts) { const t = p.body.translation(); p.body.setTranslation({ x: t.x, y: t.y + 0.25, z: t.z }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); } run(g, NONE, 1.5); const d = 100 - g.hp; g.world.free(); return d; }],
    '100걸음에 터지는 뽁뽁이(%)': [1, 1, (a, n) => { const g = setup(a, 'fragile', n); const v = Math.min(100, 0.65 * g.cargo.law.press * 100); g.world.free(); return v; }] },
};
// 배달원이 온몸으로 버티는 정도 (자세, 떠오르는 높이가 이 값을 따른다)
for (const j of ADJECTIVES) MEASURES[j.id]['배달원이 온몸으로 느끼는 세기'] = [1, j.id === 'floaty' || j.id === 'bouncy' ? -1 : 1, (a, n) => laws(makeCombo(a, j.id, n)).feel];
// 함께 들기는 어떤 물건이든 같은 식이다: 혼자서는 얼마 못 버티고, 둘이 들어도 부사가 셀수록·무거울수록 금세 기운다
for (const j of ADJECTIVES) MEASURES[j.id]['혼자 들고 버티는 시간(초)'] = [-1, -1, (a, n) => { const g = setup(a, j.id, n), p = g.players[0]; free(g); g.players[1].teleport({ x: -5, y: 12, z: 11, yaw: 0 }); const c = g.cargo.root.body.worldCom(); p.teleport({ x: c.x, y: 12, z: c.z + 1.0 + g.cargo.extent({ x: 0, y: 0, z: 1 }), yaw: Math.PI }); let t = 0, t0 = null; for (; t < 20; t += DT) { g.step([{ ...NONE, grab: true, z: p.grips ? 0 : -0.35 }]); if (t0 === null && p.grips && !p.tool.reel) t0 = t; if (g.tt.topples) break; } g.world.free(); return t0 === null ? NaN : t - t0; }];
for (const j of ADJECTIVES) MEASURES[j.id]['둘이 걸을 때 한 번 다 기우는 시간(초)'] = [-1, -1, (a, n) => { const L = laws(makeCombo(a, j.id, n)); let m = 0, t = 0; while (m < 1) { m += L.tip * (0.55 + 0.9 * m) * DT; t += DT; } return t; }];
export async function measure(adj) { const out = {}; for (const [k, [byAdv, byMass, f]] of Object.entries(MEASURES[adj])) out[k] = { byAdv, byMass, v: NOUNS.map((n) => ADVERBS.map((a) => f(a.id, n.id))) }; return out; }
if (process.argv[1]?.endsWith('measure-laws.mjs')) {
  await RAPIER.init(); const pick = process.argv[2]; const pad = (x, w) => { x = String(x); let l = 0; for (const c of x) l += c.charCodeAt(0) > 255 ? 2 : 1; return x + ' '.repeat(Math.max(0, w - l)); };
  for (const j of ADJECTIVES) if (!pick || pick === j.id) { console.log(`\n■ ${j.ko}`); for (const [k, m] of Object.entries(await measure(j.id))) { console.log('  ' + pad(k, 34) + ADVERBS.map((a) => pad(a.ko, 10)).join('')); m.v.map((r, i) => [NOUNS[i], r]).sort((a, b) => a[0].mass - b[0].mass).forEach(([n, r]) => console.log('    ' + pad(`${n.ko} (${n.mass}kg)`, 32) + r.map((x) => pad(x.toFixed(x < 10 ? 2 : 1), 10)).join(''))); } }
}
