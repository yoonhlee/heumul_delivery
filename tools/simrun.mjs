// 봇으로 한 판을 끝까지 돌려 본다 (화면 없이).
import RAPIER from '../vendor/rapier.js';
import { Game } from '../src/sim/game.js';
import { Bot } from '../src/sim/bot.js';
let ready;
export async function run(combo, players, o = {}) {
  await (ready ||= RAPIER.init());
  const g = new Game(RAPIER, { players, seed: o.seed ?? 7, map: o.map, diff: o.diff }); g.forced = combo; g.startRound();
  const bots = g.players.map((p, i) => new Bot(g, i, { ...o, front: o.front ?? 0 }));
  // keys: 키보드처럼 여덟 방향, 0.12초마다 고쳐 누르고 늘 최고 속도
  const keys = (b) => { const h = b._k ||= { n: 0 }; const o = b.think(); if (g.phase !== 'carry') return o; if (h.n-- <= 0) { const m = Math.hypot(o.x, o.z), a = Math.round(Math.atan2(o.z, o.x) / (Math.PI / 4)) * Math.PI / 4; h.x = m > 0.2 ? Math.cos(a) : 0; h.z = m > 0.2 ? Math.sin(a) : 0; h.n = 7; } return { ...o, x: h.x, z: h.z }; };
  const log = []; let maxDv = 0; const stats = { cracks: [], slips: 0, falls: 0, knocks: 0 };
  for (let i = 0; i < 60 * (o.limit ?? 240); i++) {
    g.step(bots.map((b) => (o.keys ? keys(b) : b.think())));
    for (const e of g.drain()) {
      if (e.t === 'crack') stats.cracks.push([+(g.cargoS ?? 0).toFixed(1), +e.dmg.toFixed(0)]);
      if (e.t === 'release' && e.why === 'slip') stats.slips++;
      if (e.t === 'playerFall') stats.falls++;
      if (e.t === 'bonk' || e.t === 'doorHit') stats.knocks++;
      o.onEvent?.(e, g);
    }
    o.onStep?.(g, i);
    if (g.phase === 'receipt') break;
  }
  const r = g.result, c = g.cargo?.root.body.worldCom();
  const out = { name: combo.name, players, rescued: g.rescued, ok: !!r?.ok, kind: r?.kind ?? 'timeout', t: +(g.runTime ?? 0).toFixed(1), hp: +g.hp.toFixed(0), s: +(g.cargoS ?? 0).toFixed(1), sec: g.stat?.section, ...stats, res: r, pos: c && [c.x, c.y, c.z].map((x) => +x.toFixed(1)) };
  g.world.free(); return out;
}
