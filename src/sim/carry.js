// 들기. 손에 든 물건은 반듯하게 고정되지 않는다.
//  기울기 L : 수평 화살표 하나. 길이 0 = 똑바로, 1 = 손에서 쏟아짐. 걸으면 자라고, 기우는 쪽으로 발을 옮기면 줄고, 멈추면 천천히 가라앉는다.
//  손힘 power : 잡고 있는 동안 줄고 놓으면 돌아온다. 다 쓰면 손이 풀린다.
// 그래서 잡기에는 세 가지 판단이 붙는다: 어디를 잡나, 언제 옮기나, 언제 내려놓나.
import { clamp, V, Quaternion } from './mathx.js';
import { mulberry32 } from './rng.js';
import { P } from './player.js';
import { GRAV } from './cargoBody.js';
import { GR } from './groups.js';

export const C = {
  tilt: 0.6,            // L = 1일 때 물건 각도 (rad)
  tow: 0.2,             // 끌 때 내 쪽으로 눕히는 각도 (rad)
  damp: 1.7,            // 흔들림이 잦아드는 빠르기
  settle: 2.6,          // 가만히 서 있을 때 바로 서려는 힘
  step: 3.1,            // 기우는 쪽으로 발을 옮길 때 받쳐 주는 힘
  away: 0.08,            // 반대쪽으로 걸으면 더 기운다
  inertia: 0.085,       // 급출발·급정거가 기울기에 주는 몫
  rest: 2.2,            // 평평한 데 내려놓고 쉴 때 손힘이 0에서 다 찰 때까지 (초)
  poor: 0.45,           // 비탈·계단·얼음·흔들리는 데·칼바람 속에서는 이만큼 더디게 찬다
  numb: 0.6,            // 손이 풀린 뒤에는 이만큼 돌아와야 다시 잡힌다
  weak: 0.3,            // 이 아래면 손이 떨리고 물건이 처진다
};
// 명사마다 다른 넘어지는 성질. tip: 걸을 때 기울기가 자라는 정도, slow: 흔들리는 박자
export const FEEL = {
  giraffe: { tip: 1.55, sway: 1.15, half: 0.55 }, cake: { tip: 1.35, sway: 1.0, half: 0.95 }, sloth: { tip: 1.45, sway: 0.95, half: 0.6 },
  fridge: { tip: 1.6, sway: 0.95, half: 0.75 }, fish: { tip: 1.4, sway: 1.0, half: 0.6 }, glass: { tip: 1.8, sway: 1.2, half: 0.5 },
};
const _c = V(), _u = V(), _g = V(), _q = new Quaternion();
export const newLean = (seed) => ({ x: 0, z: 0, vx: 0, vz: 0, m: 0, px: 0, pz: 0, nx: 0, nz: 0, walk: 0, bias: 0, bx: 0, bz: 0, ox: 0, oz: 0, up: V(0, 1, 0), righting: 0, ax: undefined, spills: 0, spillT: -9, t: 0, rand: mulberry32((seed ^ 0x5eed) >>> 0) });

// 잡는 순간: 물건의 어느 쪽이 위였는지 기억한다. 누워 있었으면 들어 올리며 일으킨다
export function begin(game, first) {
  const L = game.lean, r = game.cargo.root.body.rotation(); if (!first) return; _q.set(r.x, r.y, r.z, r.w); game.cargo.up(_u);
  L.x = L.z = L.vx = L.vz = L.m = L.ox = L.oz = L.tow = 0; L.ax = undefined; const a = Math.acos(clamp(_u.y, -1, 1)); L.t = 0;
  if (a < 0.3) { L.up.set(0, 1, 0); const h = Math.hypot(_u.x, _u.z); if (h > 1e-3) { const m = Math.min(0.5, a / C.tilt); L.x = _u.x / h * m; L.z = _u.z / h * m; } L.righting = 0; } else { L.up.set(0, 1, 0).applyQuaternion(_q.invert()); L.righting = 1; } // 살짝 기운 채로 잡으면 그 기울기부터 시작한다
}

// 잡은 자리가 물건 한가운데에서 옆으로(s) 앞뒤로(f) 얼마나 벗어났나. 잡는 순간 정해지고, 고쳐 잡기 전에는 바뀌지 않는다
export function gripOffset(p, at, c) { const nx = at.x - p.x, nz = at.z - p.z, l = Math.hypot(nx, nz) || 1, fx = nx / l, fz = nz / l, dx = c.x - at.x, dz = c.z - at.z, f = dx * fx + dz * fz, s = dx * fz - dz * fx; return { s, f, a: Math.atan2(dx, dz) - Math.atan2(fx, fz) }; }

// 한 사람이 받는 무게 (0…1, 1이 넘으면 끌어야 한다)
export function loadOf(cg, n) { return cg.lift > 0 ? 0.32 + 0.1 * Math.min(1.7, cg.lift) : cg.mass * cg.gScale * GRAV / (P.cap * n); }
// 이 무게를 몇 초나 들 수 있나: 무거울수록 급하게 짧아진다 (정적 악력 지구력 곡선의 모양)
export const endure = (load) => 12 + 9.5 * Math.pow(1 - clamp(load, 0, 1), 1.5);

export function stepCarry(game, dt) {
  const L = game.lean, cg = game.cargo, H = game.players.filter((p) => p.grips), n = H.length, D = game.diff, play = game.phase === 'carry';
  for (const p of game.players) if (!p.grips) { p.restT = (p.restT ?? 9) + dt; p.poor = !p.grounded || p.ice || p.groundN.y < 0.985 || Math.hypot(p.groundVel.x, p.groundVel.z) > 0.25 || (game.wind?.k > 0.3 && !!game.wind.push?.(p.pos)); if (p.restT > 0.12) p.power = Math.min(1, p.power + dt / C.rest * (p.poor ? C.poor : 1)); if (p.power >= C.numb) p.numb = false; p.weak = false; } else p.restT = 0;
  if (cg) { cg.lx = L.x; cg.lz = L.z; }
  if (!n || !cg) { const k = Math.exp(-dt * 6); L.x *= k; L.z *= k; L.vx = L.vz = 0; L.m *= k; L.walk = 0; L.ax = undefined; return; }
  L.t += dt; const F = FEEL[cg.combo.noun.id], s = cg.s, adj = cg.adj, drag = game.dragging, c = cg.center(_c);
  // 발이 얼마나 움직이나
  let vx = 0, vz = 0, w = 0, air = 0; for (const p of H) { vx += (p.vel.x - p.groundVel.x) / n; vz += (p.vel.z - p.groundVel.z) / n; w += Math.hypot(p.vel.x - p.groundVel.x, p.vel.z - p.groundVel.z) / n; if (!p.grounded) air += 1 / n; }
  const walk = clamp((w - 0.35) / 1.5, 0, 1.25); L.walk += (walk - L.walk) * Math.min(1, dt * 9);
  if (!drag && play) {
    const m = Math.hypot(L.x, L.z), go = L.walk * D.sway;
    const soft = adj === 'floaty' ? 1 - 0.2 * Math.min(1.8, s) : adj === 'heavy' ? 1 - 0.1 * s : 1;
    // 1) 걸으면 자라고, 멈추면 가라앉는다. 많이 기운 뒤에는 멈추기만 해서는 잘 안 돌아온다
    const hold = C.settle * clamp(1.25 - m * 1.15, 0.05, 1) * (1 - Math.min(1, L.walk * 1.6)), grow = game.time - (cg.wallT ?? -9) < 0.15 ? 0 : F.tip * soft * go, k = grow - hold;
    let ax = L.x * k - L.vx * C.damp, az = L.z * k - L.vz * C.damp;
    { const h = Math.hypot(vx, vz); if (h > 0.4) { const fx = vx / h, fz = vz / h, al = (L.x * fx + L.z * fz) * grow * 0.8; ax -= fx * al; az -= fz * al; } } // 앞뒤보다 옆으로 잘 넘어간다: 걸으면서 옆걸음으로 받칠 수 있게
    // 2) 기우는 쪽으로 발을 옮기면 물건 밑에 발이 들어간다
    //    앞뒤와 옆을 따로 센다: 앞으로 걸으면서 옆걸음을 섞어도 옆으로 기우는 것은 제대로 받쳐진다
    { let fx, fz; if (n > 1) { fx = H[0].pos.x - H[1].pos.x; fz = H[0].pos.z - H[1].pos.z; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; } else { fx = Math.sin(H[0].yaw); fz = Math.cos(H[0].yaw); }
      for (const [ux, uz] of [[fx, fz], [fz, -fx]]) { const l = L.x * ux + L.z * uz, v = (vx * ux + vz * uz) / 2, a = l * v > 0 ? -C.step * Math.min(1.15, Math.abs(v) * 1.25) : C.away * Math.abs(v), q = a * clamp(l / 0.16, -1, 1) - (ux === fx && uz === fz && (n > 1 || l < 0) ? l * (n > 1 ? 1.5 : 2.0) : 0); ax += ux * q; az += uz * q; } } // 내 쪽으로 넘어오는 것은 가슴이 받친다. 둘이 들면 앞뒤 다 받친다
    // 3) 걸음마다 뒤뚱거리고, 어느 쪽으로 쏠릴지는 그때그때 다르다
    { const f = Math.min(1, dt / 0.55), a = 0.62 * go * (adj === 'bouncy' ? 1 + 0.35 * s : 1); L.px += ((L.rand() - 0.5) * 9 - L.px) * f * 0.5; L.pz += ((L.rand() - 0.5) * 9 - L.pz) * f * 0.5; const l = Math.hypot(L.px, L.pz) || 1, u = Math.min(1, l) * a, h = Math.hypot(vx, vz); let qx = L.px / l, qz = L.pz / l; if (h > 0.4) { const fx = vx / h, fz = vz / h, al = (qx * fx + qz * fz) * 0.6; qx -= fx * al; qz -= fz * al; } ax += qx * u; az += qz * u; } // 주로 옆으로 흔들린다
    // 4) 급하게 출발하거나 멈추거나 꺾으면 물건은 제자리에 남으려 한다
    L.ax ??= vx; L.az = L.ax === vx && L.az === undefined ? vz : L.az ?? vz; { const f = Math.min(1, dt * 10), dx = vx - L.ax, dz = vz - L.az; L.ax += dx * f; L.az += dz * f; ax -= dx * 10 * C.inertia * F.sway * (1 + 0.5 * air); az -= dz * 10 * C.inertia * F.sway * (1 + 0.5 * air); }
    // 5) 비탈에서는 내리막 쪽으로
    for (const p of H) if (p.grounded && p.groundN.y < 0.998) { ax += p.groundN.x * 1.5 / n; az += p.groundN.z * 1.5 / n; }
    // 6) 가운데를 못 잡았으면 남는 쪽으로 처진다
    bias(game, H, c, F, dt); ax += L.bx * 1.7; az += L.bz * 1.7;
    // 7) 바람, 손떨림
    if (game.wind?.k > 0.05 && game.wind.push) { const g = game.wind.push(c); if (g) { ax += g.x; az += g.z; } }
    for (const p of H) if (p.power < C.weak) { const q = (1 - p.power / C.weak) * 1.5 / n, t = game.time; ax += Math.sin(t * 17 + p.idx) * q; az += Math.cos(t * 13.3 + p.idx * 2) * q; }
    L.vx += ax * dt; L.vz += az * dt; L.x += L.vx * dt; L.z += L.vz * dt; L.m = Math.hypot(L.x, L.z);
  } else { L.x = L.z = L.vx = L.vz = L.m = 0; L.bx = L.bz = 0; }
  if (play) for (const p of H) {
    const load = loadOf(cg, n), T = endure(load) / D.tire, slip = adj === 'slippery' ? s : 0;
    let use = 1 + 0.9 * L.m + (L.walk < 0.2 ? -0.3 : 0) + (p.grounded ? 0 : 0.3); if (slip) use += (0.13 * L.walk + 0.45 * L.m) * slip / (n > 1 ? 1.5 : 1); if (p.gripQ < 1) use += (1 - p.gripQ) * 0.5; use += Math.min(1, L.bias) * 0.5; if (drag) use *= 0.66; if (p.lower !== undefined) use = 0.4;
    p.power = Math.max(0, p.power - use * dt / T); if (p.power < C.weak && !p.weak) { p.weak = true; game.emit({ t: 'weak', p: p.idx }); }
    if (p.power <= 0) { game.release(p, 'tired'); p.numb = true; }
  }
  if (L.m >= 1) spill(game, H, c);
}

// 받치는 자리와 물건 가운데가 얼마나 어긋났나 (앞뒤는 팔로 끌어안으니 봐주고, 옆으로 벗어난 만큼만)
function bias(game, H, c, F, dt) {
  const L = game.lean, n = H.length; let bx = 0, bz = 0;
  if (n === 1) { const p = H[0], dx = c.x - p.gripCenter.x, dz = c.z - p.gripCenter.z, d = Math.hypot(dx, dz) || 1, G = p.gripAt, cs = Math.cos(G.a), sn = Math.sin(G.a), fx = (dx * cs - dz * sn) / d, fz = (dx * sn + dz * cs) / d, far = Math.max(0, G.f - 1.05) * 0.8; bx = fz * G.s + fx * far; bz = -fx * G.s + fz * far; }
  else { let sx = 0, sz = 0, W = 0; for (const p of H) { const w = 0.35 + 0.65 * Math.min(1, p.power * 2); sx += p.gripCenter.x * w; sz += p.gripCenter.z * w; W += w; } bx = c.x - sx / W; bz = c.z - sz / W; }
 const f = Math.min(1, dt / 0.3); L.ox += (bx - L.ox) * f; L.oz += (bz - L.oz) * f; const l = Math.hypot(L.ox, L.oz), k = Math.max(0, l - (n === 1 ? 0.32 : 0.35)) / F.half; L.bias = Math.min(1.2, k); L.bx = l > 1e-4 ? L.ox / l * L.bias : 0; L.bz = l > 1e-4 ? L.oz / l * L.bias : 0;
}

// 부딪히거나 덜컹하면 기울기가 튄다
export function nudge(game, dx, dz, k) { const L = game.lean; if (!game.holders || game.dragging) return; L.vx += dx * k; L.vz += dz * k; }

// 물건의 진짜 몸을 기울기만큼 눕힌다. 벽에 걸리면 걸린 대로 두고, 그만큼을 기울기로 돌려받는다
export function pose(game, dt) {
  const L = game.lean, cg = game.cargo; if (!game.holders || !cg.touched) return; if (game.dragging) return tow(game, dt); const b = cg.root.body, w = b.angvel(), r = b.rotation(), root = game.players.every((p) => !p.grips || p.grips[0].owner.part === cg.root);
  if (L.righting) { _g.set(0, 1, 0); const a = Math.acos(clamp(L.up.dot(_g), -1, 1)); if (a < 0.03 || L.t > 2.4) { if (a < 0.6) L.up.copy(_g); L.righting = 0; } else if (L.t > 0.16) { if (a > 3.0) L.up.x += 0.02; L.up.lerp(_g, Math.min(1, dt * 3.4 / Math.max(0.35, a))).normalize(); } } // 누운 것은 들어 올리며 일으켜 세운다
  const a = C.tilt * Math.min(1.1, L.m), s = L.m > 1e-4 ? Math.sin(a) / L.m : 0; _g.set(L.x * s, Math.cos(a), L.z * s);
  _u.copy(L.up).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)); const ux = _u.x, uz = _u.z, e = Math.acos(clamp(_u.dot(_g), -1, 1)); _u.cross(_g); const l = _u.length(); if (l > 1e-4) _u.multiplyScalar(e / l); else _u.set(e > 1 ? e : 0, 0, 0);
  if (!L.righting && L.t > 0.5 && e > 0.16) { const k = Math.min(1, dt * 7 * (e - 0.16) / 0.2), q = C.tilt; const h = Math.hypot(ux, uz) / q || 1, u = Math.min(1, Math.max(0.5, L.m) / h) / q; L.x += (ux * u - L.x) * k; L.z += (uz * u - L.z) * k; L.vx *= 1 - k; L.vz *= 1 - k; }
  const K = 11, top = L.righting ? 3.2 : 4.2, sp = _u.length() * K, q = (sp > top ? top / sp : 1) * K, jam = game.time - (cg.wallT ?? -9) < 0.1 ? 0.2 : 1, f = 1 - Math.exp(-dt * jam * (cg.lift > 0 ? 30 : root ? 38 : 16)); /* 벽에 닿아 있으면 억지로 돌리지 않는다 */ b.setAngvel({ x: w.x + (_u.x * q - w.x) * f, y: w.y, z: w.z + (_u.z * q - w.z) * f }, true);
}
// 너무 무거워 못 드는 것은 손수레처럼 내 쪽으로 비스듬히 눕혀 아래 모서리로 끈다. 손이 풀리면 쿵 하고 도로 선다
function tow(game, dt) {
  const L = game.lean, cg = game.cargo, b = cg.root.body, w = b.angvel(), r = b.rotation(), c = b.worldCom(); let x = 0, z = 0; for (const p of game.players) if (p.grips) { const dx = p.pos.x - c.x, dz = p.pos.z - c.z, d = Math.hypot(dx, dz) || 1; x += dx / d; z += dz / d; } const l = Math.hypot(x, z); if (l < 0.3) return;
  L.tow = Math.min(1, (L.tow || 0) + dt * 2); const a = C.tow * L.tow; _g.set(x / l * Math.sin(a), Math.cos(a), z / l * Math.sin(a)); _u.copy(L.up).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)); const e = Math.acos(clamp(_u.dot(_g), -1, 1)); if (e > 1.1) return; _u.cross(_g); const n = _u.length(); if (n > 1e-4) _u.multiplyScalar(e / n);
  const K = 7, f = 1 - Math.exp(-dt * 20); b.setAngvel({ x: w.x + (_u.x * K - w.x) * f, y: w.y, z: w.z + (_u.z * K - w.z) * f }, true);
}
// 기린은 낮은 문이 다가오면 가는 쪽으로 머리를 숙여 먼저 들이민다. 이미 문에 바짝 붙어 있으면 뒤로 젖혀서 지나간다
const NECK = 2.75;
export function duck(game, dt) {
  const cg = game.cargo; if (cg.combo.noun.id !== 'giraffe') return; const D = cg.duck ||= { a: 0, w: 0, x: 0, z: -1, on: false, h: 0, t: 0 }, free = () => { if (D.on) { D.on = false; for (const l of cg.limbs) if (l.neck) for (const { col } of l.cols) col.setCollisionGroups(GR.cargo); } };
  if (!game.holders) { D.a = D.w = D.h = D.t = 0; free(); return; }
  let vx = 0, vz = 0; for (const p of game.players) if (p.grips) { vx += (p.vel.x - p.groundVel.x) / game.holders; vz += (p.vel.z - p.groundVel.z) / game.holders; } const v = Math.hypot(vx, vz), c = cg.root.body.worldCom(), n0 = cg.limbs[0].body.translation();
  const room = (x, z) => { const h = game.world.castRay(new game.R.Ray({ x, y: c.y, z }, { x: 0, y: 1, z: 0 }), 4.4, true, undefined, GR.worldRay); return h && h.timeOfImpact > 0.02 ? c.y + h.timeOfImpact - n0.y : 9; }; let low = 9;
  if (!D.h) { D.h = 1; const r = cg.limbs[0].body.rotation(); _u.set(0, 1, 0).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)); const l = Math.hypot(_u.x, _u.z), a = Math.atan2(l, _u.y); if (a > 0.45) for (let s = -0.8; s <= 3; s += 0.4) if (room(n0.x + _u.x / l * s, n0.z + _u.z / l * s) < NECK + 0.4) { D.a = Math.min(a, 1.6); D.x = _u.x / l; D.z = _u.z / l; break; } } // 문 밑에서 다시 잡으면 숙인 채로 이어 간다
  if (D.a < 0.12) { if (v > 0.35) { const x = vx / v, z = vz / v; let s = -0.4; for (; s <= 5.2; s += 0.4) { low = room(n0.x + x * s, n0.z + z * s); if (low < NECK + 0.4) break; } if (s <= 5.2) { const T = game.lv.at((game.cargoS ?? 0) + Math.max(0, s), {}), q = (x * T.tx + z * T.tz >= 0 ? 1 : -1) * (s > 2.7 ? 1 : -1); if (s > 2.7 || s < 1.5) { D.x = T.tx * q; D.z = T.tz * q; } else low = 9; } } else low = D.a > 0.02 ? 1 : 9; }
  else for (let s = -1.1; s <= 5.4; s += 0.4) low = Math.min(low, room(n0.x + D.x * s, n0.z + D.z * s));
  const rr = cg.root.body.rotation(), want = low > NECK + 0.4 || 1 - 2 * (rr.x * rr.x + rr.z * rr.z) < 0.4 ? 0 : /* 몸이 누웠으면 숙이지 않는다 */ Math.acos(clamp((low - 0.58) / NECK, -0.12, 1)), r = clamp((want - D.a) * 9, want > D.a ? 0 : -2.4, 5); D.w += (r - D.w) * Math.min(1, dt * 16); D.a = clamp(D.a + D.w * dt, 0, 1.75);
  { const r = cg.root.body.rotation(), tau = Math.PI * 2; _u.set(0, 0, 1).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)); let f = Math.atan2(D.x, D.z) - Math.atan2(_u.x, _u.z); f -= tau * Math.round((f - D.t) / tau); if (Math.abs(f) > 3.6) f -= tau * Math.sign(f); // 숙이기 전에 갈 쪽을 돌아본다: 얼굴이 아래, 갈기가 위로 간다
    D.t += clamp(clamp(f, -3, 3) * clamp((D.a - 0.03) * 2.5, 0, 1) - D.t, -5 * dt, 5 * dt); }
  if (D.a > 0.3 && !D.on) { D.on = true; for (const l of cg.limbs) if (l.neck) for (const { col } of l.cols) col.setCollisionGroups(GR.duck); } else if (D.a < 0.2) free(); // 숙이는 동안에는 문틀에 끼지 않는다
}
// 살며시 내려놓은 물건은 손을 떼면서 바로 세워 준다
export function stand(game, dt) {
  const cg = game.cargo, t = game.time - (game.softT ?? -9); if (!cg || game.holders || cg.lift > 0) return; if (t > 0.9 && (!game.plant || cg.adj === 'flopping')) return; const b = cg.root.body, w = b.angvel(), r = b.rotation(); _u.copy(game.lean.up).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)); const a = Math.acos(clamp(_u.y, -1, 1)); if (a > 0.75) { game.plant = false; return; } if (t > 0.9) { if (a < 0.03 || Math.hypot(w.x, w.z) > 2.2) return; _g.set(0, 1, 0); _u.cross(_g).multiplyScalar(3); const f = 1 - Math.exp(-dt * 9); b.setAngvel({ x: w.x + (_u.x - w.x) * f, y: w.y, z: w.z + (_u.z - w.z) * f }, true); return; } // 자리를 잡은 뒤에도 비탈에서 저 혼자 넘어가지는 않는다. 세게 치이면 넘어진다
  _g.set(0, 1, 0); _u.cross(_g).multiplyScalar(5); const f = 1 - Math.exp(-dt * 14 * (1 - t / 0.9)); b.setAngvel({ x: w.x + (_u.x - w.x) * f, y: w.y * (1 - f), z: w.z + (_u.z - w.z) * f }, true); const v = b.linvel(); b.setLinvel({ x: v.x * (1 - f * 0.5), y: v.y, z: v.z * (1 - f * 0.5) }, true);
}
// 손이 놓일 높이: 기우는 쪽 손은 내려가고 반대쪽 손은 올라간다. 힘이 빠지면 함께 처진다
export function handDrop(game, p, x, z, c) { const L = game.lean, a = C.tilt * L.m, k = L.m > 1e-4 ? Math.sin(a) / L.m : 0; return clamp(-((x - c.x) * L.x + (z - c.z) * L.z) * k, -0.5, 0.42) - 0.26 * clamp(1 - p.power / C.weak, 0, 1); }

function spill(game, H, c) {
  const L = game.lean, cg = game.cargo, ux = L.x / L.m, uz = L.z / L.m; L.spills++; L.spillT = game.time; const who = H.map((p) => p.idx);
  for (const p of H) { game.release(p, 'spill'); p.grabCd = 0.6; const dx = p.pos.x - c.x, dz = p.pos.z - c.z, d = Math.hypot(dx, dz) || 1; p.body.applyImpulse({ x: dx / d * 1.5 * P.mass, y: 0.6 * P.mass, z: dz / d * 1.5 * P.mass }, true); }
  const push = cg.lift > 0 ? 0.5 : 1.1; for (const b of cg.parts) b.body.applyImpulse({ x: ux * push * b.m, y: 0, z: uz * push * b.m }, true);
  const b = cg.root.body, w = b.angvel(); b.setAngvel({ x: uz * 2.4, y: w.y, z: -ux * 2.4 }, true); L.x = L.z = L.vx = L.vz = L.m = 0; game.emit({ t: 'spill', who, pos: c.clone(), dir: { x: ux, z: uz } });
}
