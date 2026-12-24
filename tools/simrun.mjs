// 봇으로 한 판을 끝까지 돌려 본다 (화면 없이).
import RAPIER from '../vendor/rapier.js';
import { Game } from '../src/sim/game.js';
import { Bot } from '../src/sim/bot.js';
import { Buddy } from '../src/sim/buddy.js';
const NONE = { x: 0, z: 0, jump: false, grab: false, giveup: false };
// 사람 구실을 어떻게 나누는지. duo: 봇 둘, buddy: 봇과 신입, 나머지는 "혼자서는 못 깬다"를 확인하는 짝들
export const CREW = {
  duo: (g, o) => [new Bot(g, 0, o), new Bot(g, 1, o)],
  pals: (g, o) => [new Bot(g, 0, { ...o, slow: true }), new Bot(g, 1, { ...o, slow: true })], // 늦게 알아채고 가끔 대답을 놓치는, 사람 같은 짝
  solo: (g, o) => [new Bot(g, 0, { ...o, slow: true }), new Buddy(g, 1, o)], // 그런 사람 혼자와 신입
  buddy: (g, o) => [new Bot(g, 0, o), new Buddy(g, 1, o)],
  lone: (g, o) => [new Bot(g, 0, { ...o, lone: true }), { think: () => NONE }], // 짝은 자리에 없다
  idle: (g, o) => { const b = new Bot(g, 1, { ...o, mute: true }); return [new Bot(g, 0, { ...o, lone: true }), { think: () => { const i = b.think(); return g.players[1].grips ? { ...NONE, grab: true } : i; } }]; }, // 잡고만 있는 짝
  mute: (g, o) => [new Bot(g, 0, o), new Bot(g, 1, { ...o, mute: true })], // 따라 걷지만 영차에 대답을 안 하는 짝
  // 화면을 안 보고 정해진 박자로 점프만 누르는 사람과 신입. 보고 하는 사람보다 확실히 못해야 한다
  ...Object.fromEntries([1.2, 2, 3, 4].map((per) => ['blind' + per, (g, o) => { const a = new Bot(g, 0, o); a._yo = (p, h, out) => { if (h.grips && !p.lastJumpPress && g.time > (a.nx ?? 0)) { out.jump = true; a.nx = g.time + per; } }; return [a, new Buddy(g, 1, o)]; }])),
  shove: (g, o) => { const a = new Bot(g, 0, { ...o, lone: true }); return [{ think: () => { const i = a.think(), c = g.cargo?.root.body.worldCom(), p = g.players[0]; if (g.phase !== 'carry' || !c) return i; const at = g.lv.at(p.s, {}), bx = c.x - at.tx * 1.1, bz = c.z - at.tz * 1.1, back = (c.x - p.pos.x) * at.tx + (c.z - p.pos.z) * at.tz > 0.35, dx = back ? c.x - p.pos.x : bx - p.pos.x, dz = back ? c.z - p.pos.z : bz - p.pos.z, d = Math.hypot(dx, dz) || 1; return { ...NONE, x: dx / d, z: dz / d }; } }, { think: () => NONE }]; }, // 잡지 않고 몸으로 민다
  newbie: (g, o) => [{ think: () => { const p = g.players[0], q = g.phase === 'ready' ? new Bot(g, 0, o).think() : NONE; void p; return q; } }, new Buddy(g, 1, o)], // 사람은 레버만 당기고 신입만 남는다
};
let ready;
export async function run(combo, crew, o = {}) {
  await (ready ||= RAPIER.init());
  const g = new Game(RAPIER, { seed: 7, map: o.map, diff: o.diff, solo: crew === 'buddy' || crew === 'solo' }); g.forced = combo; g.startRound();
  const bots = CREW[crew](g, { ...o, front: o.front ?? 0 });
  const stats = { cracks: [], slips: 0, falls: 0, knocks: 0, topples: 0, yo: 0, miss: 0, peak: 0, lean: 0 }; let held = 0;
  for (let i = 0; i < 60 * (o.limit ?? 240); i++) {
    g.step(bots.map((b) => b.think()));
    for (const e of g.drain()) {
      if (e.t === 'crack') stats.cracks.push([+(g.cargoS ?? 0).toFixed(1), +e.dmg.toFixed(0)]);
      if (e.t === 'release' && e.why === 'slip') stats.slips++;
      if (e.t === 'playerFall') stats.falls++;
      if (e.t === 'topple' || e.t === 'toss') stats.topples++;
      if (e.t === 'cha') stats.yo++;
      if (e.t === 'yoMiss') stats.miss++;
      if (e.t === 'bonk' || e.t === 'doorHit') stats.knocks++;
      o.onEvent?.(e, g);
    }
    if (g.tt.both) { held++; stats.lean += g.tt.m; stats.peak = Math.max(stats.peak, g.tt.m); }
    o.onStep?.(g, i);
    if (g.phase === 'receipt') break;
  }
  const r = g.result, c = g.cargo?.root.body.worldCom(); stats.lean = +(stats.lean / (held || 1)).toFixed(2);
  const out = { name: combo.name, crew, rescued: g.rescued, ok: !!r?.ok, kind: r?.kind ?? 'timeout', t: +(g.runTime ?? 0).toFixed(1), hp: +g.hp.toFixed(0), s: +(g.cargoS ?? 0).toFixed(1), sec: g.stat?.section, ...stats, res: r, pos: c && [c.x, c.y, c.z].map((x) => +x.toFixed(1)) };
  g.world.free(); return out;
}
