// 배달 도구. 형용사가 정해지면 그 성질을 다룰 도구가 손에 쥐어진다. 단추는 그대로 하나, 잡는 방식만 다르다.
import { V, clamp, wrapPi } from './mathx.js';
import { P } from './player.js';
import { GRAV } from './cargoBody.js';
import { GR } from './groups.js';

export const TOOL = {
  floaty: { id: 'net', ko: '왕 잠자리채', reach: 2.75, up: 0.95, hit: 0.2, dur: 0.44, cd: 0.1 },
  flopping: { id: 'lasso', ko: '올가미', reach: 3.0, up: 0.1, hit: 0.3, dur: 0.56, cd: 0.2 },
  slippery: { id: 'plunger', ko: '뚫어뻥 두 개', grab: 0.24, arm: 0.2 },
  heavy: { id: 'strap', ko: '이삿짐 멜빵' },
  bouncy: { id: 'tray', ko: '은쟁반' },
  fragile: { id: 'gloves', ko: '뽁뽁이 장갑' },
};
const _a = V(), _b = V(), _f = V();
const SHOULDER = 0.28; // 몸 가운데에서 어깨까지

// 도구 상태. 사람마다 하나씩 새로 받는다.
export const freshTool = (adj) => ({ ...TOOL[adj], adj, cast: null, reel: null, misses: 0, sta: 1, squat: 0, spentT: 0, bub: 1, lower: 0, back: 0 });

// 어깨에서 가장 가까운 물건 겉면 (몸통을 더 좋아한다)
export function aimAt(p, game) {
  const cg = game.cargo; let best = null, bd = 1e9; _a.copy(p.pos); _a.y += SHOULDER;
  for (const [h, o] of cg.colOwner) {
    const pr = p.world.getCollider(h)?.projectPoint(_a, true); if (!pr) continue;
    const dx = pr.point.x - _a.x, dy = pr.point.y - _a.y, dz = pr.point.z - _a.z, d = Math.hypot(dx, dy, dz), w = d - (o.part === cg.root ? 0.3 : 0);
    if (w < bd) { bd = w; best = { o, d, x: pr.point.x, y: pr.point.y, z: pr.point.z, up: d > 1e-3 ? Math.max(0, dy / d) : 0 }; }
  }
  return best;
}
export const castReach = (t, a) => t.reach + (t.up + (t.tele || 0)) * a.up; // tele: 세게 뜨는 물건용 채는 대가 더 길게 뽑힌다
// 지금 던지거나 휘두르면 닿는지 (봇과 손짓 안내가 쓴다)
export function inReach(p, game, slack = 0) { const t = p.tool; if (!t?.reach || !game.cargo) return false; const a = aimAt(p, game); return !!a && a.d < castReach(t, a) - slack; }

// ── 던지는 도구 (잠자리채, 올가미) ──────────────
export function startCast(p, game) {
  const t = p.tool; if (t.cast || p.grabCd > 0) return false;
  const a = aimAt(p, game); t.cast = { t: 0, done: false, ok: false, aim: V(a.x, a.y, a.z), d: a.d }; game.emit({ t: 'cast', p: p.idx, tool: t.id }); return true;
}
export function stepCast(p, dt, game) {
  const t = p.tool, c = t.cast; if (!c) return; c.t += dt;
  if (p.state !== 'walk') { t.cast = null; return; }
  if (!c.done) {
    const a = aimAt(p, game); if (!a) { t.cast = null; return; } // 닿는 순간까지 물건을 따라간다
    c.aim.set(a.x, a.y, a.z); c.d = a.d; c.ok = a.d < castReach(t, a);
    const yaw = Math.atan2(a.x - p.pos.x, a.z - p.pos.z); if (Math.hypot(a.x - p.pos.x, a.z - p.pos.z) > 0.25) p.yaw += clamp(wrapPi(yaw - p.yaw), -11 * dt, 11 * dt);
    if (c.t >= t.hit) {
      c.done = true;
      if (c.ok && p.input.grab) { t.cast = null; t.misses = 0; hook(p, game, a); return; }
      c.ok = false; t.misses++; game.emit({ t: 'castMiss', p: p.idx, tool: t.id, near: a.d < castReach(t, a) + 0.8, tap: !p.input.grab, pos: c.aim.clone() });
    }
  }
  if (c.t >= t.dur) { t.cast = null; p.grabCd = Math.max(p.grabCd, t.cd); }
}
// 걸렸다: 물건을 몸 앞으로 끌어온 다음 제대로 쥔다
function hook(p, game, a) {
  const cg = game.cargo, c = cg.center(V()), dx = c.x - p.pos.x, dz = c.z - p.pos.z; let yaw = p.yaw; if (Math.hypot(dx, dz) > 0.35) yaw = Math.atan2(dx, dz);
  p.holdYaw = p.yaw; const R = cg.root, _g = (side) => ({ side, owner: { part: R, grip: 1, door: null }, local: V(R.com.x, R.com.y, R.com.z), world: c.clone(), f: 0 });
  p.grips = [_g(1), _g(-1)]; p.gripCenter = c.clone(); p.gripQ = 1; p.liftH = 1; p.liftK = 1; p.stretch = p.stretchT = p.wet = p.loose = 0;
  const heavy = Math.pow(cg.law.r, 0.22); p.tool.reel = { t: 0, dur: clamp(a.d / 6.5, 0.16, 0.6) * heavy, yaw, from: c.clone().sub(p.pos), at: { o: a.o, x: a.x, y: a.y, z: a.z } };
  p.col.setCollisionGroups(GR.playerGhost); // 끌어내리는 동안엔 머리 위를 스쳐 지나간다
  game.emit({ t: 'hook', p: p.idx, tool: p.tool.id, pos: V(a.x, a.y, a.z), d: a.d }); game.emit({ t: 'grab', p: p.idx, pos: V(a.x, a.y, a.z) });
}
// 끌어오는 동안: 물건 한가운데를 몸 앞까지 데려온다
export function stepReel(p, dt, game) {
  const t = p.tool, q = t.reel, cg = game.cargo, n = Math.max(1, game.holders); q.t += dt; const e = clamp(q.t / q.dur, 0, 1), k = e * e * (3 - 2 * e);
  p.yaw += clamp(wrapPi(q.yaw - p.yaw), -9 * dt, 9 * dt); p.holdYaw = p.yaw; _f.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
  const feet = p.pos.y - (P.half + P.r + P.ride), c = cg.center(_a), low = cg.lowY(); // 물건의 가장 아래가 바닥 바로 위로 오게
  const ext = cg.extent(_f, c);
  _b.copy(p.pos).add(q.from); const T = V(p.pos.x + _f.x * (P.reach + ext), feet + (cg.lift > 0 ? 0.06 : 0.3) + (c.y - low), p.pos.z + _f.z * (P.reach + ext)); T.lerpVectors(_b, T, k);
  const vT = V().copy(p.vel); vT.y *= 0.5; const lim = { up: P.cap / n, down: P.mass * GRAV * 1.6, h: P.cap * 1.1 }, j = V();
  let m = 0; for (const b of cg.parts) m += b.m;
  // 온몸을 함께 끌어야 가지가 덜렁거리며 뒤처지지 않는다
  for (const b of cg.parts) { const v = b.body.linvel(), W = 11, x = (T.x - c.x) * W * W * 0.5 + (vT.x - v.x) * W, y = (T.y - c.y) * W * W * 0.5 + (vT.y - v.y) * W, z = (T.z - c.z) * W * W * 0.5 + (vT.z - v.z) * W, f = b.m / m; j.set(clamp(x * b.m, -lim.h * f, lim.h * f), clamp((y + (cg.lift > 0 ? 0 : GRAV)) * b.m, -lim.down * f, lim.up * f), clamp(z * b.m, -lim.h * f, lim.h * f)).multiplyScalar(dt); b.body.applyImpulse(j, true); p.body.applyImpulse({ x: -j.x * 0.35, y: Math.max(0, -j.y), z: -j.z * 0.35 }, true); }
  cg.calm = Math.max(cg.calm, 0.15); cg.reeling = dt * 1.5; p.gripCenter.copy(c); for (const g of p.grips) g.world.copy(c); cg.handY = 1e9;
  if (e >= 1 && (c.distanceTo(T) < 0.45 || q.t > q.dur + 0.45)) { t.reel = null; p.col.setCollisionGroups(GR.player); const pc = p.gripCenter.clone(); p.grips = null; p.grabCd = 0; if (!p.clutch(game, 0.95)) { p.gripCenter = pc; p.grips = [1, -1].map((side) => ({ side, owner: { part: cg.root, grip: 1, door: null }, local: V(0, 0, 0), world: pc.clone(), f: 0 })); game.release(p, 'slip'); } }
}

// ── 은쟁반: 물건이 쟁반 위에서 출렁인다 ───────────
export const RIM = 0.42; // 이만큼 쏠리면 쟁반 밖으로 튀어 오른다
export function stepSlosh(game, dt) {
  const cg = game.cargo, S = cg.slosh, L = cg.law, H = game.players.filter((p) => p.grips); let ax = 0, az = 0;
  if (H.length && game.phase === 'carry') { for (const p of H) { p._sx = (p._sx ?? p.vel.x) + (p.vel.x - (p._sx ?? p.vel.x)) * Math.min(1, dt * 16); p._sz = (p._sz ?? p.vel.z) + (p.vel.z - (p._sz ?? p.vel.z)) * Math.min(1, dt * 16); ax += (p.vel.x - p._sx) * 16 / H.length; az += (p.vel.z - p._sz) * 16 / H.length; } } else for (const p of game.players) p._sx = p._sz = undefined;
  const w = L.slW, c = 2 * L.slZ * w, a = Math.hypot(ax, az), lim = a > 30 ? 30 / a : 1, G = L.slG * (H.length > 1 ? 0.85 : 1) * (cg.slK = H.length ? Math.min(1, (cg.slK ?? 0) + dt * 0.7) : 0.2); // 막 받은 직후에는 두 손으로 다독인다
  const T = game.tt, ox = T.x * RIM * 0.9, oz = T.z * RIM * 0.9; /* 쟁반이 기운 만큼 한쪽으로 쏠려 있다 */ S.vx += (-w * w * (S.x - ox) - c * S.vx - ax * lim * G) * dt; S.vz += (-w * w * (S.z - oz) - c * S.vz - az * lim * G) * dt; S.x += S.vx * dt; S.z += S.vz * dt;
  S.vy += (-w * w * 2.2 * S.y - c * 1.4 * S.vy) * dt; S.y += S.vy * dt; // 걸음마다 위아래로도 통통
  const m = Math.hypot(S.x, S.z); game.tip = m / RIM;
  if (!H.length) { const k = Math.exp(-dt * 6); S.x *= k; S.z *= k; S.vx *= k; S.vz *= k; S.y *= k; S.vy *= k; return; }
  if (m > RIM && game.phase === 'carry') { // 휙! 쟁반에서 튀어 올랐다. 떨어지는 자리에 쟁반을 대면 다시 받는다
    const ux = S.x / m, uz = S.z / m; for (const p of H) game.release(p, 'slip'); for (const p of H) p.grabCd = 0.22; fling(game, ux, uz);
  }
}
export function fling(game, ux, uz, k = 1) {
  const cg = game.cargo, S = cg.slosh, L = cg.law; for (const b of cg.parts) { const v = b.body.linvel(); b.body.applyImpulse({ x: ux * L.kick * k * b.m, y: (L.toss - Math.min(0, v.y)) * b.m, z: uz * L.kick * k * b.m }, true); }
  cg.tossT = 1.6; cg.bounceLeft = 1; S.vx = S.vz = 0; game.emit({ t: 'toss', v: L.toss, pos: cg.center(V()) });
}
// 튀어 오른 물건 밑에 쟁반을 대서 받는다
export function scoop(p, game) {
  const cg = game.cargo, c = cg.center(_a), v = cg.root.body.linvel(); if (v.y > (cg.tossT > 0 ? -0.7 : 0.6)) return false; // 정점을 지나 떨어질 때 받는다
  _f.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); const feet = p.pos.y - (P.half + P.r + P.ride), low = cg.lowY(), ext = cg.extent(_f), dx = c.x - p.pos.x - _f.x * 0.7, dz = c.z - p.pos.z - _f.z * 0.7;
  if (Math.hypot(dx, dz) > 0.75 + ext || low > feet + 1.25 || low < feet - 0.4) return false;
  if (Math.hypot(c.x - p.pos.x, c.z - p.pos.z) > 0.3) p.yaw = Math.atan2(c.x - p.pos.x, c.z - p.pos.z);
  const air = low > feet + 0.12; if (!p.clutch(game, 1.1)) return false;
  for (const b of cg.parts) { const q = b.body.linvel(); b.body.setLinvel({ x: q.x * 0.5, y: Math.max(q.y * 0.25, -1), z: q.z * 0.5 }, true); }
  if (air) { const S = cg.slosh; S.x *= 0.22; S.z *= 0.22; S.vx = S.vz = 0; S.vy = -1.2; /* 가운데로 앉힌다 */ game.emit({ t: 'trayCatch', p: p.idx, pos: cg.center(V()) }); } cg.tossT = 0; cg.calm = 0.35; return true;
}
