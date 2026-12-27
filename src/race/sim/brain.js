// 경쟁자의 머리. 앞으로 1초 남짓을 여러 갈래로 미리 달려 보고 가장 나은 길을 고른다.
// 빨라지거나 느려지는 꼼수는 없다. 잘하고 못하고는 눈썰미(때를 잘못 재기), 망설임, 한눈팔기로만 갈린다.
import { Vector3, clamp, wrapPi } from '../../sim/mathx.js';
import { mulberry32 } from '../../sim/rng.js';
import { dist, topAt, rot, pose } from './shapes.js';

const N = 10, H = 0.115, _n = { x: 0, y: 0, z: 0 }, _o = { x: 0, y: 0, z: 0 };
const TURN = [0, 0.28, -0.28, 0.62, -0.62, 1.05, -1.05, 1.57, -1.57, 2.4, -2.4];
const Q = () => ({ P: new Vector3(), Q: pose().q });

export class Brain {
  constructor(race, r, info) { this.race = race; this.r = r; this.skill = info.skill ?? 0.6; this.R = mulberry32((race.seed * 131 + r.idx * 977 + 5) | 0); this.mem = {}; this.lane = (this.R() * 2 - 1); this.bumped = -1; this.next = this.R() * 0.3; this.go = [0, 0, 1]; this.err = 0; this.errT = 0; this.nap = 0; this.stuck = 0; this.lastS = 0; this.spite = info.spite ?? this.R(); this.hop = 1 + this.R() * 4; this.delay = 0.08 + this.R() * 0.42 * (1.25 - this.skill); this.jumpHold = 0; this.actPress = 0; this.think0 = 0; }

  think(I, live) {
    const r = this.r, race = this.race, dt = 1 / 60; I.act = false; if (this.jumpHold > 0) { this.jumpHold -= dt; I.jump = true; } else I.jump = false;
    if (!live) { this.hop -= dt; if (this.hop < 0) { this.hop = 1.2 + this.R() * 4; if (this.R() < 0.6) { this.jumpHold = 0.1; I.jump = true; } } I.x = I.z = 0; return; }
    if (race.phase === 'go' && race.runT < this.delay) { I.x = I.z = 0; return; }
    if (r.state === 'splash') { this.next = 0; this.stuck = 0; I.x = I.z = 0; return; }
    if (this.nap > 0) { this.nap -= dt; I.x *= 0.9; I.z *= 0.9; return; }
    this.next -= dt; if (this.next <= 0 && r.state === 'run') { this.next = 0.1 + this.R() * 0.06 + (1 - this.skill) * 0.05; this.plan(I); }
    // 막혀서 제자리면 딴 데로
    if (Math.abs(r.L.s - this.lastS) > 1.2) { this.lastS = r.L.s; this.stuck = 0; } else this.stuck += dt;
    // 실수의 근원: 눈대중 오차가 천천히 바뀌고, 가끔 한눈을 판다
    this.errT -= dt; if (this.errT < 0) { this.errT = 1.2 + this.R() * 2.5; const k = 1 - this.skill, lead = this._lead(); this.err = Math.round((this.R() * 2 - 1) * (0.6 + 3.2 * k) * lead); this.blind = this.R() < 0.05 + 0.26 * k * lead; if (this.R() < 0.02 + 0.12 * k * lead) this.nap = 0.15 + this.R() * 0.5 * lead; if (this.R() < 0.3) this.lane = clamp(this.lane + (this.R() - 0.5) * 0.9, -1, 1); }
    this._hands(I);
  }
  // 사람보다 한참 앞서면 방심하고, 뒤처지면 집중한다. 속도는 그대로다
  _lead() { const h = this.race.runners.find((q) => q.human >= 0 && !q.place && !q.out); if (!h) return 1; return clamp(1 + (this.r.L.s - h.L.s) / 34, 0.55, 1.7); }

  _hands(I) {
    const r = this.r, race = this.race; if (r.actCd > 0 || r.stun > 0 || r.state !== 'run') return; const seg = race.course.segs[r.L.i], g = race.course.goal, d = g.s0 + g.goal - r.L.s;
    if (r.parcel) {
      if (seg.goal && !seg.goalR && d > 2.6 && d < 7.5 && this.mem.toss === undefined) this.mem.toss = this.R() < 0.04 + 0.12 * this.spite; if (this.mem.toss && d > 2.6 && d < 6.2 && Math.abs(wrapPi(r.yaw - g.yaw)) < 0.25 && r.grounded) { I.act = true; this.mem.toss = false; return; }
      // 심술: 바로 앞사람에게 던진다. 던지고 나면 주워야 하니 아무 때나 하지는 않는다
      if (this.spite > 0.7 && race.runT > 4 && this.R() < 0.0035 && d > 25) { for (const o of race.runners) { if (o === r || o.state !== 'run' || o.out) continue; const dx = o.pos.x - r.pos.x, dz = o.pos.z - r.pos.z, q = Math.hypot(dx, dz); if (q > 2.2 && q < 5 && (dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw)) / q > 0.96) { I.act = true; return; } } }
    } else if (r.pickCd <= 0 && this.R() < 0.12 + 0.2 * this.skill) { for (const o of race.runners) { if (o === r || !o.parcel || o.guard > 0 || o.state === 'done' || o.safe > 0) continue; const dx = o.pos.x - r.pos.x, dz = o.pos.z - r.pos.z, q = Math.hypot(dx, dz); if (q < 1.5 && (dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw)) / (q || 1) > 0.4) { I.act = true; return; } } }
  }

  // 어디로 갈까 (세상 좌표의 목표)
  target() {
    const r = this.r, race = this.race, C = race.course, L = r.L, s = C.segs[L.i]; this.wait = 0;
    if (!r.parcel) { // 빈손: 가까운 물건 → 상자 → 앞사람 것
      let best = null, bd = 1e9; for (const p of race.parcels) { if (p.state !== 'loose') continue; const d = Math.hypot(p.pos.x - r.pos.x, p.pos.z - r.pos.z) + Math.abs(p.pos.y - r.pos.y + 0.5) * 2; if (p.pos.y < r.pos.y - 2.2 || d > 13) continue; if (d < bd) { bd = d; best = p.pos; } }
      for (let i = Math.max(0, L.i - 2); i <= Math.min(C.segs.length - 1, L.i + 1); i++) { const q = C.segs[i]; if (!q.boxes) continue; for (const [x, z] of q.boxes) { const w = q.toWorld(x, 0, z), d = Math.abs(q.s0 + z - L.s) * (i < L.i ? 1.35 : 0.9) + Math.abs(x - L.x) * 0.4; if (d < bd) { bd = d; best = w; } } }
      if (this.spite > 0.35) for (const o of race.runners) if (o.parcel && o !== r && o.guard <= 0 && o.state === 'run') { const d = Math.hypot(o.pos.x - r.pos.x, o.pos.z - r.pos.z) * 1.5 + 1; if (d < bd && d < 8) { bd = d; best = o.pos; } }
      if (best) return [best.x, best.z];
    }
    const g = s.guide?.(this, L); if (g) { if (g[2]) this.wait = 1; const w = s.toWorld(g[0], 0, g[1]); if (g[1] <= s.L + 0.5 || L.i === C.segs.length - 1) return [w.x, w.z]; }
    // 길 가운데에서 제 자리만큼 비켜서
    const ah = L.z + 6.5; if (ah > s.L && L.i < C.segs.length - 1) { const n = C.segs[L.i + 1], w = n.toWorld(this.lane * (n.W / 2 - 1.3) * 0.6, 0, Math.max(0.8, ah - s.L)); return [w.x, w.z]; }
    const lim = s.goalR ? s.goalR[2] : s.goal ? s.goal + 4 : 1e9, w = s.toWorld(this.lane * (s.W / 2 - 1.2) * 0.8, 0, Math.min(ah, lim)); return [w.x, w.z];
  }

  // 근처 조각들의 앞날 자리. 같은 순간에는 모두가 함께 쓴다
  _near() {
    const race = this.race, r = this.r, C = race.course, i = r.L.i, t0 = race.t, out = []; for (let k = Math.max(0, i - 1); k <= Math.min(C.segs.length - 1, i + 1); k++) for (const b of C.segs[k].bodies) {
      if (b.dead || b.kind === 'rail') continue; const c = b.cur.p, dx = r.pos.x - c.x, dz = r.pos.z - c.z, rr = b.R + 9.5; if (dx * dx + dz * dz > rr * rr) continue;
      if (b.fT !== t0) { b.fT = t0; const K = b.fixed ? 1 : N + 6; b.F ||= Array.from({ length: K }, () => b.parts.map(Q)); const w = this._w ||= pose(); for (let q = 0; q < K; q++) { if (b.fixed && b.fOk) break; b.pose(t0 + (q - 2) * H, w); b.parts.forEach((a, j) => { rot(w.q, a.p.x, a.p.y, a.p.z, _o); const f = b.F[q][j]; f.P.set(_o.x + w.p.x, _o.y + w.p.y, _o.z + w.p.z); f.Q.multiplyQuaternions(w.q, a.q); }); } b.fOk = true; }
      b.parts.forEach((a, j) => { if (a.role !== 'none') out.push({ b, a, j, floor: a.role === 'floor', hit: a.role === 'hit' && !(a.soft > 7), bump: a.role === 'bump', off: b.live && !b.live(b) }); });
    } return out;
  }

  plan(I) {
    const r = this.r, race = this.race, [gx, gz] = this.target(), dx = gx - r.pos.x, dz = gz - r.pos.z, D = Math.hypot(dx, dz), base = Math.atan2(dx, dz), near = this._near(), it = race.item, held = !!r.parcel; this.gx = gx; this.gz = gz;
    const sp = (held ? 6.5 * it.speed : 6.95) * (r.info.pace || 1), vj = held ? it.vJ : 7.15, gr = held ? it.g : 21, canJ = r.grounded && r.jumpCd <= 0 && r.stun < 0.1; const mob = []; for (const o of race.runners) if (o !== r && !o.out && o.state !== 'done') { const q = Math.hypot(o.pos.x - r.pos.x, o.pos.z - r.pos.z); if (q < 4) mob.push(o); }
    let best = 1e9, bh = 0, bs = 0, bj = false, bd = false; const jig = this.stuck > 2.2 ? (this.R() - 0.5) * 2.6 : 0;
    const test = (a, s, j) => { const c = this._roll(base + a + jig, sp * s, j, near, D, gx, gz, vj, gr, mob) + Math.abs(a) * 0.12 + (j ? 0.3 : 0) + this.R() * 0.12 * (1.3 - this.skill); if (c < best) { best = c; bh = base + a + jig; bs = s; bj = j; } };
    if (D > 0.5 && !(this.wait && D < 0.9)) for (const a of TURN) { test(a, 1, false); if (canJ && Math.abs(a) < 1.1) test(a, 1, true); } test(0, 0, false); if (this.wait && D > 0.3) test(0, 0.4, false);
    if (!r.grounded && !r.diving && r.air > 0.3 && this.skill > 0.45 && r.vel.y < 0.5 && this._drop(near)) bd = true;
    // 떠 있는 김에 몸을 날린다 (미끄럼틀, 마지막 직선)
    const seg = race.course.segs[r.L.i]; if (seg.wet && r.L.z > 3 && r.grounded && !r.diving && this.R() < 0.02 * (0.5 + this.skill)) bj = true;
    I.x = Math.sin(bh) * bs; I.z = Math.cos(bh) * bs; if (bj) { this.jumpHold = 0.3; I.jump = true; } if (bd) { I.jump = false; r.pj = false; this.jumpHold = 0.1; I.jump = true; }
  }
  // 이대로 떨어지면 바다인가: 몸을 날려야 닿는 자리에 바닥이 있으면 날린다
  _drop(near) { const r = this.r, y = r.pos.y - 0.9, v = r.vel, at = (d) => { const x = r.pos.x + Math.sin(r.yaw) * d, z = r.pos.z + Math.cos(r.yaw) * d; const g = this._ground(near, 4, x, y + 1.2, z); return g > y - 2.6 && g < 1e5; }; const t = (v.y + Math.sqrt(v.y * v.y + 2 * 21 * 0.8)) / 21, h = Math.hypot(v.x, v.z); return !at(Math.max(0.2, h * t)) && at(h * t + 2.2); }

  _ground(near, q, x, y, z) { let g = -1e9; for (const n of near) { if (n.a.role === 'hit' || n.a.role === 'bump' || n.off) continue; const f = n.b.fixed ? n.b.F[0][n.j] : n.b.F[Math.min(N + 5, q + 2)][n.j], dx = x - f.P.x, dz = z - f.P.z, R = n.a.s.R; if (dx * dx + dz * dz > R * R) continue; const h = topAt(n.a.s, f.P, f.Q, x, y, z); if (h > g) { g = h; this._gb = n; this._gf = f; } } return g; }

  _roll(yaw, sp, jump, near, D0, gx, gz, vj, gr, mob) {
    const r = this.r, wx = Math.sin(yaw) * sp, wz = Math.cos(yaw) * sp; let x = r.pos.x, z = r.pos.z, y = r.pos.y - 0.9, vx = r.vel.x, vz = r.vel.z, vy = r.vel.y, air = !r.grounded, cost = 0, hit = false, md = D0; const E = this.err; if (jump) { vy = vj; air = true; }
    let gvx = air ? 0 : r.groundVel.x, gvz = air ? 0 : r.groundVel.z;
    for (let i = 0; i < N; i++) {
      const k = air ? 0.28 : r.wet ? 0.12 : 0.82; vx += (wx + gvx - vx) * k; vz += (wz + gvz - vz) * k; let nx = x + vx * H, nz = z + vz * H;
      // 벽
      for (const n of near) { if (n.a.role !== 'solid' || n.b.kind === 'gate') continue; const f = n.b.fixed ? n.b.F[0][n.j] : n.b.F[i + 2][n.j], R = n.a.s.R + 0.6, ddx = nx - f.P.x, ddz = nz - f.P.z; if (ddx * ddx + ddz * ddz > R * R) continue; if (n.b.kind === 'stack' && (n.b.st.fake || this.bumped !== n.b.id)) { if (n.b.st.fake) continue; if (this.bumped !== n.b.id) continue; } const d = dist(n.a.s, f.P, f.Q, nx, y + 0.75, nz, _n); if (d < 0.34) { nx += _n.x * (0.34 - d); nz += _n.z * (0.34 - d); cost += 0.035; } }
      let g = this._ground(near, i, nx, y + (air ? 0.35 : 0.5), nz); if (g > 1e5) { cost += 0.05; vx *= 0.3; vz *= 0.3; g = this._ground(near, i, x, y + 0.5, z); if (g > 1e5) g = y; } else { x = nx; z = nz; }
      if (air) { const oy = y; y += vy * H - 0.5 * gr * H * H; vy -= gr * H; if (vy < 0 && g > y - 0.02 && g < oy + 0.4) { y = g; air = false; vy = 0; } }
      if (!air) { if (g > y - 0.5) y = g; else if (g < y - 0.5) { air = true; vy = 0; } }
      if (!air && this._gb && g > -1e8) { const n = this._gb; if (n.b.beltW) { gvx = n.b.beltW.x; gvz = n.b.beltW.z; } else if (n.b.fixed) gvx = gvz = 0; else { const a = n.b.F[Math.min(N + 4, i + 2)][n.j], b = n.b.F[Math.min(N + 5, i + 3)][n.j]; // 바닥이 실어 나르는 빠르기
          if (n.b.kind === 'drum') { gvx = this._sv(n.b, 'x'); gvz = this._sv(n.b, 'z'); } else { const lx = x - a.P.x, lz = z - a.P.z, dq = 2 * Math.atan2(b.Q.y * a.Q.w - b.Q.w * a.Q.y, b.Q.w * a.Q.w + b.Q.y * a.Q.y); gvx = (b.P.x - a.P.x + lz * dq) / H; gvz = (b.P.z - a.P.z - lx * dq) / H; } } }
      { const d = Math.hypot(gx - x, gz - z) + i * 0.10; if (d < md) md = d; if (!air && d < 0.75 + i * 0.10) return cost + (md - D0) * 0.62; } // 목표에 닿았으면 거기까지만 본다
      if (this.blind) continue;
      // 맞을 것 같으면
      for (const n of near) { if (!n.hit && !n.bump) continue; const q = clamp(i + 2 + E, 0, N + 5), f = n.b.fixed ? n.b.F[0][n.j] : n.b.F[q][n.j], R = n.a.s.R + 1.2, ddx = x - f.P.x, ddz = z - f.P.z; if (ddx * ddx + ddz * ddz > R * R) continue; const d = Math.min(dist(n.a.s, f.P, f.Q, x, y + 0.45, z, null), dist(n.a.s, f.P, f.Q, x, y + 1.25, z, null)) - 0.34; const w = n.bump ? 0.35 : 1; if (d < 0.08) { if (!hit) cost += (7 - i * 0.35) * w; hit = hit || !n.bump; } else if (d < 0.75) cost += (0.75 - d) * 0.5 * w; }
      for (const o of mob) { if (i > 3) break; const ox = o.pos.x + (o.vel.x) * H * (i + 1) - x, oz = o.pos.z + (o.vel.z) * H * (i + 1) - z, q = ox * ox + oz * oz; if (q < 0.7) cost += 0.10; }
    }
    if (air) { // 어디에 떨어지나
      let land = false; for (let i = 0; i < 12 && !land; i++) { x += vx * H; z += vz * H; y += vy * H - 0.5 * gr * H * H; vy -= gr * H; vx += (wx - vx) * 0.28; vz += (wz - vz) * 0.28; const g = this._ground(near, N - 1, x, y + 0.6, z); if (g > 1e5) { x -= vx * H; z -= vz * H; } else if (vy < 0 && g > y - 0.1) land = true; if (y < r.pos.y - 9) break; } if (!land) cost += 11; }
    return cost + (Math.min(md, Math.hypot(gx - x, gz - z) + 1) - D0) * 0.62;
  }
  _sv(b, k) { const w = b.body.angvel(), r = b.look.r; return k === 'x' ? -w.z * r : w.x * r; }
}
