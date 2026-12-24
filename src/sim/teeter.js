// 함께 들기. 물건은 받치지 않은 쪽으로 넘어간다. 둘이 박자를 맞춰 "영—차!" 해야 다시 똑바로 선다.
// 기울기 L은 길이 0(똑바로)…1(쏟아짐)인 수평 화살표 하나다. 도구가 달라도, 몇 명이 들어도 같은 식을 쓴다.
import { clamp, V } from './mathx.js';
import { mulberry32 } from './rng.js';
import { P } from './player.js';
import { GRAV } from './cargoBody.js';
import { fling } from './tools.js';

export const YO = { win: 0.6, leash: 1.3, tilt: 0.52 }; // 대답을 기다리는 시간, 혼자 끌 수 있는 거리(m), 다 기울었을 때의 각도(rad)
const _c = V();
export const newTeeter = (seed) => ({ x: 0, z: 0, m: 0, ox: 0, oz: 0, ph: 0, hop: 0, hopT: 9, bias: 0, sx: 0, sz: 0, wa: 0, steady: 0, call: null, miss: null, loneN: 0, loneT: 0, since: 0, pairS: null, spill: null, both: false, n2: 0, topples: 0, yos: 0, misses: 0, rand: mulberry32(seed) });
const turnWander = (T, at) => { T.wa = Math.atan2(-at.tz, at.tx) + (T.rand() < 0.5 ? 0 : Math.PI) + (T.rand() - 0.5) * 1.5; }; // 주로 길 옆으로 기운다 (화면에서도 잘 보인다)
const _at = {};

export function stepTeeter(game, dt) {
  const T = game.tt, cg = game.cargo, H = game.players.filter((p) => p.grips && !p.tool?.reel), c = cg.center(_c), n = H.length;
  T.hopT += dt; T.hop = T.hopT < 0.34 ? 0.15 * Math.sin(T.hopT / 0.34 * Math.PI) : 0; if (game.phase !== 'carry') { T.x = T.z = T.m = T.ox = T.oz = 0; return; }
  const s = game.lv.project(c.x, c.z).s; game.lv.at(s, _at); T.pairS ??= s; T.steady = Math.max(0, T.steady - dt);
  if (T.call && game.time - T.call.t > YO.win) missed(game, T, H, c);
  if (T.spill) { const v = cg.root.body.linvel(), t = game.time - T.spill.t; if (n) { T.spill = null; game.emit({ t: 'phew', p: H[0].idx, pos: c.clone() }); /* 바닥에 닿기 전에 받아 냈다 */ } else if (cg.lift > 0 ? t > 6 : t > 2.2 || (t > 0.7 && Math.hypot(v.x, v.y, v.z) < 0.5)) game.spilt(c); }
  if (!n) { const k = Math.exp(-dt * 5); T.x *= k; T.z *= k; T.m *= k; T.bias = 0; T.both = false; T.call = null; T._ax = undefined; T.sx = T.sz = 0; T.ox = T.x; T.oz = T.z; return leash(game, cg, s, dt); }
  // 받침: 든 사람들을 잇는 선에서 물건 가운데가 얼마나 벗어났나. 마주 서면 0, 혼자거나 한쪽에 몰리면 1
  let ux = 0, uz = 0, vx = 0, vz = 0, walk = 0; { const [p, q] = H; ux = p.pos.x - c.x; uz = p.pos.z - c.z; if (q) { const ex = q.pos.x - p.pos.x, ez = q.pos.z - p.pos.z, k = clamp(-(ux * ex + uz * ez) / (ex * ex + ez * ez || 1), 0, 1); ux += ex * k; uz += ez * k; } } for (const p of H) { vx += p.vel.x / n; vz += p.vel.z / n; walk += Math.hypot(p.vel.x - p.groundVel.x, p.vel.z - p.groundVel.z) / n / 2.4; }
  const ul = Math.hypot(ux, uz), b = n > 1 ? clamp((ul - 0.45) / 0.55, 0, 1) : 1, both = n > 1 && b < 0.5, L = cg.law; T.bias = b; walk = Math.min(1.3, walk);
  if (both && !T.both) { T.n2++; T.loneN = 0; if (T.n2 === 1 || T.m < 0.1) turnWander(T, _at); game.emit({ t: 'pair', first: T.n2 === 1, pos: c.clone() }); }
  T.both = both; T.loneT = both ? 0 : T.loneT + dt; const go = both && H.every((p) => p.wish > 0.2); if (go) T.pairS = Math.max(T.pairS, s); /* 둘 다 제 발로 걸을 때만 앞으로 나아간 것으로 친다 */ { const k = both || (n > 1 && b < 1) ? Math.min(0.6, 0.32 / (ul || 1)) : 0; T.sx = ux * k; T.sz = uz * k; } /* 둘이 들면 짐이 둘 사이로 모인다 */
  // 1) 걸을수록 조금씩 기운다. 기울수록 더 빨리 기운다
  const m0 = Math.hypot(T.x, T.z), hold = T.steady > 0 ? 0 : 1, drag = game.dragging && n > 1 ? 0.62 : 1; let dx = Math.sin(T.wa), dz = Math.cos(T.wa); if (m0 > 0.03) { const k = Math.min(1, m0 * 5); dx = dx * (1 - k) + T.x / m0 * k; dz = dz * (1 - k) + T.z / m0 * k; }
  T.since += dt * Math.min(1, walk); const stray = 1 + 0.9 * clamp((T.since - 5) / 6, 0, 1); // 영차로 발을 맞춘 지 오래되면 걸음이 점점 엇갈린다
  const grow = L.tip * drag * hold * stray * (0.1 + 0.9 * walk) * (0.55 + 0.9 * m0) * dt; T.x += dx * grow; T.z += dz * grow;
  // 2) 받치지 않은 쪽으로 넘어간다
  if (b > 0) { const k = L.lone * b * (0.7 + 0.6 * m0) * dt / (ul || 1); T.x -= ux * k; T.z -= uz * k; }
  // 발이 안 맞으면(한 명만 끌면) 끄는 쪽으로 쏠린다
  if (n > 1) { const [p, q] = H, wx = p.wishX - q.wishX, wz = p.wishZ - q.wishZ, w = Math.hypot(wx, wz), a = p.wish > q.wish ? p : q, k = L.drag * Math.max(0, w - 0.4) * hold * dt; T.odd = w; if (k > 0 && a.wish > 0.1) { T.x += a.wishX / a.wish * k; T.z += a.wishZ / a.wish * k; } }
  // 3) 급출발·급정거하면 뒤로·앞으로 쏠린다
  T._ax ??= vx; T._az ??= vz; const f = Math.min(1, dt * 12); T._ax += (vx - T._ax) * f; T._az += (vz - T._az) * f; { let ax = (vx - T._ax) * 12, az = (vz - T._az) * 12; const a = Math.hypot(ax, az), k = (a > 14 ? 14 / a : 1) * L.sway * drag * hold * dt; T.x -= ax * k; T.z -= az * k; }
  // 4) 기우는 쪽으로 같이 옆걸음하면 발이 밑으로 들어가 바로 선다
  if (n > 1) { const along = vx * _at.tx + vz * _at.tz, lx = vx - along * _at.tx, lz = vz - along * _at.tz, m = Math.hypot(T.x, T.z); if (m > 0.05) { const q = clamp((lx * T.x + lz * T.z) / m, 0, 1.6) * 0.34 * dt, k = Math.max(0, m - q) / m; T.x *= k; T.z *= k; } }
  T.m = Math.hypot(T.x, T.z); if (!go) leash(game, cg, s, dt);
  // 눈에 보이는 기울기는 건들건들 흔들린다. 기울수록 크고 빠르게, 짝이 없으면 더
  T.ph += dt * (4.6 + 7.5 * T.m); { const a = (0.05 + 0.15 * T.m) * Math.min(1, T.m * 5) * (1 + 0.6 * b), u = T.m || 1, r = 1 + a * 1.2 * Math.sin(T.ph) / u * Math.min(1, u * 3), q = a * Math.sin(T.ph * 0.73 + 1) / u; T.ox = T.x * r - T.z * q; T.oz = T.z * r + T.x * q; }
  if (T.m >= 1) topple(game, H, c);
}

// 짝 없이는 마지막으로 함께 든 자리에서 한 걸음 반을 못 넘는다: 끌리는 쪽 끝이 땅을 파고든다
function leash(game, cg, s, dt) {
  const T = game.tt, over = clamp((s - T.pairS - YO.leash) / 0.7, 0, 1); T.pull = over; if (over <= 0) return; const k = Math.min(1, over * 1.6), to = -0.8 * over * over;
  for (const p of cg.parts) { const v = p.body.linvel(), f = v.x * _at.tx + v.z * _at.tz - to; if (f > 0) p.body.applyImpulse({ x: -_at.tx * f * k * p.m, y: 0, z: -_at.tz * f * k * p.m }, true); }
}

// ── 영차 ──────────────────────────────────
export function yo(game, p) {
  const T = game.tt, cg = game.cargo; if (game.phase !== 'carry' || !cg || !p.grips || p.tool?.reel) return; const q = game.players.find((o) => o !== p && o.grips && !o.tool?.reel), now = game.time;
  if (!q) { // 혼자 추켜올리면 잠깐은 더 버틴다. 할수록 덜 듣는다
    const g = 0.34 * Math.pow(0.6, T.loneN++), k = Math.max(0, T.m - g) / (T.m || 1); T.x *= k; T.z *= k; T.m *= k; game.emit({ t: 'yo', p: p.idx, lone: true, pos: p.pos.clone() }); return;
  }
  if (T.call && T.call.p !== p.idx) { // 차!
    const late = now - T.call.t, k = clamp(1 - late / YO.win, 0, 1), left = 0.1 + 0.26 * (1 - k); T.x *= left; T.z *= left; T.m *= left; T.steady = 1.6 + 1.1 * k; T.call = null; T.miss = null; T.yos++; T.since = 0; game.lv.at(game.cargoS ?? 0, _at); turnWander(T, _at);
    T.hopT = 0; for (const h of [p, q]) refresh(h, cg, k); const S = cg.slosh; S.vx *= 0.2; S.vz *= 0.2; S.x *= 0.45; S.z *= 0.45; if (cg.adj === 'bouncy') S.vy = Math.min(S.vy, -0.6);
    if (game.dragging) { p.heaveSide = -p.heaveSide; for (const h of [p, q]) { h.heaveT = 0.8; h.heaveSide = p.heaveSide; } } // 끌던 물건은 으쌰, 앞으로 쑥 나간다
    game.emit({ t: 'cha', p: p.idx, q: q.idx, k, late, pos: cg.center(V()) }); return;
  }
  if (!T.call) { T.call = { p: p.idx, t: now }; game.emit({ t: 'yo', p: p.idx, pos: p.pos.clone() }); }
}
function missed(game, T, H, c) { // 대답이 없다: 추켜올린 쪽은 가벼워지고, 가만히 있던 짝 쪽으로 쏠린다
  const who = T.call.p, q = H.find((p) => p.idx !== who); T.call = null; if (!q || !H.some((p) => p.idx === who)) return; const dx = q.pos.x - c.x, dz = q.pos.z - c.z, d = Math.hypot(dx, dz) || 1;
  T.x += dx / d * 0.16; T.z += dz / d * 0.16; T.m = Math.hypot(T.x, T.z); T.miss = { p: q.idx, t: game.time }; T.misses++; game.emit({ t: 'yoMiss', p: who, q: q.idx });
}
// 영차는 도구에도 듣는다
function refresh(p, cg, k) {
  const t = p.tool; p.loose = 0; p.wet = 0; p.stretchT = 0; if (!t) return;
  if (t.id === 'plunger') for (const g of p.grips) { g.seal = 1; g.off = 0; } // 빨판을 다시 뽁
  if (t.id === 'strap') t.sta = Math.min(1, t.sta + 0.3 + 0.15 * k); // 멜빵을 추켜올린다
}

function topple(game, H, c) {
  const T = game.tt, cg = game.cargo, ux = T.x / T.m, uz = T.z / T.m, lone = !T.both, miss = T.miss && game.time - T.miss.t < 2.6 ? T.miss.p : null; T.topples++;
  const gone = lone && H.length === 1 ? game.players.find((p) => p !== H[0]) : null; // 혼자 두고 간 짝이 범인이다
  for (const p of H) { game.release(p, 'tip', gone ? { p: gone.idx, why: 'left' } : miss !== null ? { p: miss, why: 'yo' } : null); p.grabCd = 0.75; }
  if (cg.adj === 'bouncy') { for (const p of H) p.grabCd = 0.4; fling(game, ux, uz, Math.min(3.2, 1.6 + 0.4 * T.topples)); } // 쟁반에서는 기운 쪽으로 통 튀어 나간다. 떨어지는 자리에서 다시 받을 수 있다
  else { const push = cg.lift > 0 ? 0.5 : 1.25; for (const b of cg.parts) b.body.applyImpulse({ x: ux * push * b.m, y: (cg.lift > 0 ? 0 : 1.0) * b.m, z: uz * push * b.m }, true);
  const I = cg.root.I; cg.root.body.applyTorqueImpulse({ x: uz * I.x * 3.1, y: 0, z: -ux * I.z * 3.1 }, true); } // 살짝 떴다가 기운 쪽으로 데굴 넘어간다
  if (cg.lift > 0) { const n = Math.min(4, T.topples - 1); cg.freeT = -0.9 + 0.3 * n; for (const b of cg.parts) b.body.applyImpulse({ x: 0, y: (0.5 + 0.5 * n) * Math.min(1.4, 0.5 + cg.lift * 0.5) * b.m, z: 0 }, true); } // 뜨는 물건은 잠깐 머뭇거린다. 그 틈에 다시 덮친다. 달아나는 맛을 들일수록 머뭇거림이 줄고 더 높이 솟는다
  T.x = T.z = T.m = 0; T.call = T.miss = null; T.loneN = 0; T.spill = { t: game.time, d: cg.lift > 0 ? 0 : cg.law.spill }; game.emit({ t: 'topple', lone, pos: c.clone(), dir: { x: ux, z: uz } });
}
// 기울어 끌려가는 빠르기 (m/s): 든 사람도 비틀비틀 딸려 간다
export const drift = (T) => (T.m > 0.25 ? 0.62 * (T.m - 0.25) ** 1.5 / (T.m || 1) : 0);
export const loneUp = (cg) => Math.min(P.cap / 2, 0.29 * cg.mass * cg.gScale * GRAV); // 혼자 들면 한쪽 끝만 들린다 (손 하나마다)
