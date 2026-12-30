// 경쟁자의 머리. 앞으로 1초 남짓을 여러 갈래로 미리 달려 보고 가장 나은 길을 고른다.
// 빨라지거나 느려지는 꼼수는 없다. 잘하고 못하고는 눈썰미(때를 잘못 재기), 망설임, 한눈팔기로만 갈린다.
import { Vector3, clamp, wrapPi } from '../../sim/mathx.js';
import { mulberry32 } from '../../sim/rng.js';
import { dist, topAt, rot, pose } from './shapes.js';
import { ADJ } from './item.js';

const N = 10, H = 0.115, _n = { x: 0, y: 0, z: 0 }, _o = { x: 0, y: 0, z: 0 };
const TURN = [0, 0.28, -0.28, 0.62, -0.62, 1.05, -1.05, 1.57, -1.57, 2.4, -2.4];
const Q = () => ({ P: new Vector3(), Q: pose().q });

export class Brain {
  constructor(race, r, info) { this.race = race; this.r = r; this.skill = info.skill ?? 0.6; this.R = mulberry32((race.seed * 131 + r.idx * 977 + 5) | 0); this.mem = {}; this.lane = (this.R() * 2 - 1); this.bumped = -1; this.next = this.R() * 0.3; this.go = [0, 0, 1]; this.err = 0; this.errT = 0; this.nap = 0; this.stuck = 0; this.lastS = 0; this.spite = info.spite ?? this.R(); this.hop = 1 + this.R() * 4; this.delay = 0.08 + this.R() * 0.42 * (1.25 - this.skill); this.jumpHold = 0; this.actPress = 0; this.think0 = 0; }

  think(I, live) {
    const r = this.r, race = this.race, dt = 1 / 60; I.act = I.put = false; if (this.jumpHold > 0) { this.jumpHold -= dt; I.jump = true; } else I.jump = false;
    if (!live) { this.hop -= dt; if (this.hop < 0) { this.hop = 1.2 + this.R() * 4; if (this.R() < 0.6) { this.jumpHold = 0.1; I.jump = true; } } I.x = I.z = 0; I.melt = false; return; }
    if (race.phase === 'go' && race.runT < this.delay) { I.x = I.z = 0; return; }
    if (r.state === 'splash') { this.next = 0; this.stuck = 0; I.x = I.z = 0; return; }
    if (r.state === 'hang') return this._ride(I);
    const sg = race.course.segs[r.L.i], nx = race.course.segs[r.L.i + 1]; { const d = !!sg.duck?.(this, r.L); if (this.dodgeT > 0) this.dodgeT -= dt; if (d && !this.duck) this.duckT = 0; this.duck = d; this.duckT = (this.duckT || 0) + dt; I.melt = d && this.duckT % 3 < 2 ? !(r.meltT > 1.5) : this.dodgeT > 0; } void nx;
    if (this.nap > 0) { this.nap -= dt; I.x *= 0.9; I.z *= 0.9; return; }
    this.next -= dt; if (this.next <= 0 && r.state === 'run') { this.next = 0.1 + this.R() * 0.06 + (1 - this.skill) * 0.05; this.plan(I); }
    // 막혀서 제자리면 딴 데로
    if (Math.abs(r.L.s - this.lastS) > 1.2) { this.lastS = r.L.s; this.stuck = 0; } else this.stuck += dt;
    // 실수의 근원: 눈대중 오차가 천천히 바뀌고, 가끔 한눈을 판다
    this.errT -= dt; if (this.errT < 0) { this.errT = 1.2 + this.R() * 2.5; const k = 1 - this.skill, lead = this._lead(); this.err = Math.round((this.R() * 2 - 1) * (0.6 + 3.2 * k) * lead); this.blind = this.R() < 0.05 + 0.26 * k * lead; if (this.R() < 0.02 + 0.12 * k * lead) this.nap = 0.15 + this.R() * 0.5 * lead; if (this.R() < 0.3) this.lane = clamp(this.lane + (this.R() - 0.5) * 0.9, -1, 1); }
    this._hands(I);
  }
  // 빨랫줄에 매달려서: 앞에 널린 빨래가 있거나 줄이 끊어질 것 같으면 옆줄로 갈아탄다
  _ride(I) { const r = this.r, B = r.line, s = this.race.course.segs[B.seg], Z = s.zip, L = r.L; this.stuck = 0; I.x = Math.sin(s.yaw); I.z = Math.cos(s.yaw); I.melt = false; I.jump = false; if (r.stateT < 0.2 || r.hookCd > 0) return; const k = 'h' + B.id + (B.st.cloth.findIndex((c) => c.z > L.z - 0.2)), c = B.st.cloth.find((q) => q.z > L.z && q.z - L.z < 3.4), risk = B.st.load > Z.MAX * 0.96 && Z.z1 - L.z > 4; if (!c && !risk) return; this.mem[k] ??= this.R() < 0.2 + 0.7 * this.skill; if (!this.mem[k] && !risk) return; if (Z.z1 - L.z < 3) return;
    let best = null, bs = 1e9; for (const b of Z.ropes) { const d = Math.abs(b.look.x - B.look.x); if (b === B || d > 3.2 || b.st.cut > 0) continue; const q = b.st.load + (b.st.cloth.some((e) => e.z > L.z && e.z - L.z < 5) ? 2 : 0); if (q < bs) { bs = q; best = b; } } if (!best || bs + r.it.load > Z.MAX) return; const e = Math.sign(best.look.x - B.look.x), cy = Math.cos(s.yaw), sy = Math.sin(s.yaw); I.x = cy * e; I.z = -sy * e; I.jump = true; }
  // 사람보다 한참 앞서면 방심하고, 뒤처지면 집중한다. 속도는 그대로다
  _lead() { const h = this.race.runners.find((q) => q.human >= 0 && !q.place && !q.out); if (!h) return 1; return clamp(1 + (this.r.L.s - h.L.s) / 26, 0.55, 2.3); }

  // 이 낱말이 앞길에 약인가 독인가. 앞 두 구간을 내다본다
  _worth(adj, r = this.r) { const C = this.race.course; let v = 0; for (let k = 0; k < 2; k++) { const s = C.segs[Math.min(C.segs.length - 1, r.L.i + k)]; if (s.kind === 'pad') continue; if (s.want?.includes(adj)) v += 1; } if (adj === 'slippery' || adj === 'fragile') v += 0.35; if (adj === 'flopping' || adj === 'heavy') v -= 0.25; return v; }
  // 문이 바라는 말: 아직 불 켜진 문들의 주문
  _orders() { const C = this.race.course, g = C.goal; if (!g.orders) return null; const on = g.doors.filter((d) => d.on), l = on.map((d) => d.order).filter(Boolean); return l.length ? l : null; }
  _hands(I) {
    const r = this.r, race = this.race, C = race.course; if (r.stun > 0 || r.state !== 'run' || r.melted || race.phase !== 'go') return; const s = C.segs[r.L.i], near = C.segs.length - 1 - r.L.i <= 1, O = near ? this._orders() : null;
    this.handT = (this.handT ?? 0) - 1 / 60;
    // 날아오는 딱지를 보면 녹아서 피하기도 한다
    if (!(this.dodgeT > 0)) for (const f of race.fliers) if (f.to === r && !f.lie && !f.seen && f.t > 0.1) { f.seen = true; if (this.R() < 0.34 * this.skill && r.grounded) this.dodgeT = 0.42; }
    if (r.hand) {
      if (this.held !== r.hand) { this.held = r.hand; this.handT = 0.25 + this.R() * 0.7 * (1.4 - this.skill); this.plan2 = null; } if (this.handT > 0) return;
      { /* 코앞의 말벽에 이 말이 적혀 있으면 지금 붙인다 */ const W = s.rows?.find((q) => q.z > r.L.z); if (W && W.doors.some((d) => d.word === r.hand) && !W.doors.some((d) => d.b.dead || d.word === r.word.adj) && r.it.brk < 5) { I.put = true; return; } }
      if (O) { const ok = O.includes(r.word.adj) && r.word.lv > 1; if (!ok && O.includes(r.hand)) { I.put = true; return; } if (ok) { if (this.R() < 0.03) I.act = !!r.aim(); return; } }
      // 주문이 걸린 판에서는 맞는 말을 아껴 둔다. 아니면 앞길을 보고 정한다
      const w = this._worth(r.hand), cur = r.tag ? this._worth(r.word.adj) : 0; if (w > 0.9 && cur < w && this.R() < 0.10) { I.put = true; return; }
      if (r.actCd <= 0 && this.R() < 0.02 + 0.06 * this.spite) { const to = r.aim(); if (to && !(w > 0.9 && this.spite < 0.4) && (to.human < 0 || race.t > (race.humT ?? 0))) { if (to.human >= 0) race.humT = race.t + 6.5; /* 사람 하나가 줄곧 두들겨 맞지는 않게 */ I.act = true; } } return;
    } this.held = null;
    if (r.actCd <= 0 && r.pickCd <= 0 && this.R() < 0.02 + 0.05 * this.spite) for (const o of race.runners) { if (o === r || !o.tag || o.state !== 'run' || o.safe > 0) continue; const dx = o.pos.x - r.pos.x, dz = o.pos.z - r.pos.z, q = Math.hypot(dx, dz); if (q < 1.7 && (dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw)) / (q || 1) > 0.4 && (O ? O.includes(o.tag.adj) : this._worth(o.tag.adj) > 0.5)) { I.act = true; return; } }
    void s;
  }

  // 어디로 갈까 (세상 좌표의 목표)
  target() {
    const r = this.r, race = this.race, C = race.course, L = r.L, s = C.segs[L.i]; this.wait = 0;
    if (s.porch) { const g = this._door(s, L); if (g) return g; }
    // 딱지 밭: 빈손이면 쓸모 있는 딱지 쪽으로 살짝 돌아간다
    if (s.tiles && !r.hand && r.pickCd <= 0 && !s.porch) { const M = 't' + s.i, O = s.last ? this._orders() : null; this.mem[M] ??= this.R() < 0.5 + 0.5 * this.skill ? 1 : 0; if (this.mem[M]) { let b = null, bs = -1e9; for (const t of s.tiles) { if (!t.on || t.s - L.s < 0.5) continue; const v = (O ? (O.includes(t.adj) ? 2 : 0) : this._worth(t.adj)) - Math.hypot(t.w.x - r.pos.x, t.w.z - r.pos.z) * 0.16; if (v > bs) { bs = v; b = t; } } if (b) return [b.w.x, b.w.z]; } }
    const g = s.guide?.(this, L); if (g) { if (g[2]) this.wait = 1; const w = s.toWorld(g[0], 0, g[1]); if (g[1] <= s.L + 0.5 || L.i === C.segs.length - 1) return [w.x, w.z]; }
    // 길 가운데에서 제 자리만큼 비켜서
    const ah = L.z + 6.5; if (ah > s.L && L.i < C.segs.length - 1) { const n = C.segs[L.i + 1], w = n.toWorld(this.lane * (n.W / 2 - 1.3) * 0.6, 0, Math.max(0.8, ah - s.L)); return [w.x, w.z]; }
    const lim = s.goalR ? s.goalR[2] : s.goal ? s.goal + 4 : 1e9, w = s.toWorld(this.lane * (s.W / 2 - 1.2) * 0.8, 0, Math.min(ah, lim)); return [w.x, w.z];
  }

  // 문 고르기: 불 켜진 문 가운데 내 낱말을 받아 주는 문. 남이 먼저 들어가면 다시 고른다
  _door(s, L) {
    const r = this.r, w = r.word, can = (a) => !a || (w.adj === a && w.lv > 1), D = s.doors.filter((d) => d.on); if (!D.length || L.z < (s.goal ?? 0) - 9) return null; const M = this.mem; let d = s.doors[M.door ?? -1]; if (!d?.on || (d.order && !can(d.order))) { const ok = D.filter((q) => can(q.order)); if (ok.length) { ok.sort((a, b) => Math.hypot(a.x - L.x, a.z - L.z) - Math.hypot(b.x - L.x, b.z - L.z)); d = ok[Math.floor(this.R() * this.R() * Math.min(ok.length, 4))]; M.door = d.i; M.seeT = 0; } else d = null; }
    if (!d) { const O = new Set(D.map((q) => q.order)); if (r.hand && O.has(r.hand)) { const w2 = s.toWorld(L.x, 0, L.z + 0.6); return [w2.x, w2.z]; } /* 손에 든 것을 붙이면 된다 */ let b = null, bd = 1e9; for (const t of s.tiles || []) if (O.has(t.adj)) { const q = Math.hypot(t.x - L.x, t.z - L.z) + (t.on ? 0 : 1.5); if (q < bd) { bd = q; b = t; } } if (r.hand && !O.has(r.hand)) this.toss = true; if (b) { if (bd < 1 && !b.on) this.wait = 1; const p = s.toWorld(b.x, 0, b.z); return [p.x, p.z]; } return null; }
    const ix = d.x - Math.sin(d.ry) * 0.85, iz = d.z - Math.cos(d.ry) * 0.85, p = s.toWorld(ix, 0, iz); return [p.x, p.z];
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
    const r = this.r, race = this.race, [gx, gz] = this.target(), dx = gx - r.pos.x, dz = gz - r.pos.z, D = Math.hypot(dx, dz), base = Math.atan2(dx, dz), near = this._near(), it = r.it; this.gx = gx; this.gz = gz;
    const sp = 6.5 * it.speed * (r.info.pace || 1), vj = it.vJ, gr = it.g, canJ = r.grounded && r.jumpCd <= 0 && r.stun < 0.1 && !r.melted && !this.duck; const mob = []; for (const o of race.runners) if (o !== r && !o.out && o.state !== 'done') { const q = Math.hypot(o.pos.x - r.pos.x, o.pos.z - r.pos.z); if (q < 4) mob.push(o); }
    { const w = race.course.segs[r.L.i].dash?.(this, r.L); if (w != null) { I.x = Math.sin(w); I.z = Math.cos(w); return; } }
    let best = 1e9, bh = 0, bs = 0, bj = false; const jig = this.stuck > 2.2 ? (this.R() - 0.5) * 2.6 : 0;
    const test = (a, s, j) => { const c = this._roll(base + a + jig, sp * s, j, near, D, gx, gz, vj, gr, mob) + Math.abs(a) * 0.12 + (j ? 0.3 : 0) + this.R() * 0.12 * (1.3 - this.skill); if (c < best) { best = c; bh = base + a + jig; bs = s; bj = j === true; } };
    if (D > 0.5 && !(this.wait && D < 0.9)) for (const a of TURN) { test(a, 1, false); if (canJ && Math.abs(a) < 1.1) test(a, 1, true); if (r.grounded && !r.melted && Math.abs(a) < 0.8) test(a, 1, 2); } /* 2: 지붕 끝까지 달려가 거기서 뛴다. 지금은 달리기만 한다 */ test(0, 0, false); if (this.wait && D > 0.3) test(0, 0.4, false);
    // 간판 앞에서 녹을 마음이 없으면 뛰어올라 처마를 붙든다
    const seg = race.course.segs[r.L.i]; if (seg.low && !this.duck && r.grounded && this.stuck > 0.5) bj = true; if (this.stuck > 1.6 && r.grounded && this.R() < 0.25) { bj = true; if (!bs && !this.wait && D > 1) { bh = base; bs = 1; } } /* 골에 빠졌으면 제자리 뛰기 말고 앞으로 뛴다 */
    I.x = Math.sin(bh) * bs; I.z = Math.cos(bh) * bs; if (bj) { if (I.jump && r.grounded) { this.jumpHold = 0; this.next = 0; I.jump = false; } else { this.jumpHold = 0.3; I.jump = true; } } /* 누르고 있던 채로는 다시 못 뛴다. 한 틱 뗐다가 새로 누른다 */
  }
  _ground(near, q, x, y, z) { let g = -1e9; const race = this.race; for (const n of near) { if (n.a.role === 'hit' || n.a.role === 'bump' || n.off) continue; if (n.b.kind === 'stack' && (race.opens(n.b, this.r) || n.b.st.low)) continue; const f = n.b.fixed ? n.b.F[0][n.j] : n.b.F[Math.min(N + 5, q + 2)][n.j], dx = x - f.P.x, dz = z - f.P.z, R = n.a.s.R; if (dx * dx + dz * dz > R * R) continue; const h = topAt(n.a.s, f.P, f.Q, x, y, z); if (h > g) { g = h; this._gb = n; this._gf = f; } } return g; }

  _roll(yaw, sp, jump, near, D0, gx, gz, vj, gr, mob) {
    const r = this.r, wx = Math.sin(yaw) * sp, wz = Math.cos(yaw) * sp; let x = r.pos.x, z = r.pos.z, y = r.pos.y - 0.9, vx = r.vel.x, vz = r.vel.z, vy = r.vel.y, air = !r.grounded, cost = 0, hit = false, md = D0; const E = this.err; let edge = jump === 2; if (jump === true) { vy = vj; air = true; }
    let gvx = air ? 0 : r.groundVel.x, gvz = air ? 0 : r.groundVel.z; const bx = r.wind.x * r.it.wind, bz = r.wind.z * r.it.wind;
    for (let i = 0; i < N; i++) {
      const k = air ? 0.28 : r.wet ? 0.12 : 0.82; vx += (wx + gvx + bx - vx) * k; vz += (wz + gvz + bz - vz) * k; let nx = x + vx * H, nz = z + vz * H; const x0 = x, z0 = z;
      // 벽
      for (const n of near) { if (n.a.role !== 'solid' || n.b.kind === 'gate') continue; const f = n.b.fixed ? n.b.F[0][n.j] : n.b.F[i + 2][n.j], R = n.a.s.R + 0.6, ddx = nx - f.P.x, ddz = nz - f.P.z; if (ddx * ddx + ddz * ddz > R * R) continue; if (n.b.kind === 'stack' && (this.race.opens(n.b, r) || (this.duck && n.b.st.low))) continue; const d = dist(n.a.s, f.P, f.Q, nx, y + (this.duck ? 0.2 : 0.75), nz, _n); if (d < 0.34) { nx += _n.x * (0.34 - d); nz += _n.z * (0.34 - d); cost += 0.035; } }
      let g = this._ground(near, i, nx, y + (air ? 0.35 : 0.5), nz); if (g > 1e5) { cost += 0.05; vx *= 0.3; vz *= 0.3; g = this._ground(near, i, x, y + 0.5, z); if (g > 1e5) g = y; } else { x = nx; z = nz; }
      if (air) { const oy = y; y += vy * H - 0.5 * gr * H * H; vy -= gr * H; if (vy < 0 && g > y - 0.02 && g < oy + 0.4) { y = g; air = false; vy = 0; } }
      if (!air) { if (g > y - 0.5) y = g; else if (g < y - 0.5) { air = true; vy = 0; if (edge) { edge = false; x = x0; z = z0; vy = vj; } } }
      if (!air && this._gb && g > -1e8) { const n = this._gb; if (n.b.beltW) { gvx = n.b.beltW.x; gvz = n.b.beltW.z; } else if (n.b.fixed) gvx = gvz = 0; else { const a = n.b.F[Math.min(N + 4, i + 2)][n.j], b = n.b.F[Math.min(N + 5, i + 3)][n.j]; // 바닥이 실어 나르는 빠르기
          if (n.b.kind === 'drum') { gvx = this._sv(n.b, 'x'); gvz = this._sv(n.b, 'z'); } else { const lx = x - a.P.x, lz = z - a.P.z, dq = 2 * Math.atan2(b.Q.y * a.Q.w - b.Q.w * a.Q.y, b.Q.w * a.Q.w + b.Q.y * a.Q.y); gvx = (b.P.x - a.P.x + lz * dq) / H; gvz = (b.P.z - a.P.z - lx * dq) / H; } } }
      { const d = Math.hypot(gx - x, gz - z) + i * 0.10; if (d < md) md = d; if (!air && d < 0.75 + i * 0.10) return cost + (md - D0) * 0.62; } // 목표에 닿았으면 거기까지만 본다
      if (this.blind) continue;
      // 맞을 것 같으면
      for (const n of near) { if ((!n.hit && !n.bump) || n.off || ((n.b.kind === 'jar' || n.b.kind === 'melon') && r.it.brk > 5)) continue; const q = clamp(i + 2 + E, 0, N + 5), f = n.b.fixed ? n.b.F[0][n.j] : n.b.F[q][n.j], R = n.a.s.R + 1.2, ddx = x - f.P.x, ddz = z - f.P.z; if (ddx * ddx + ddz * ddz > R * R) continue; const d = Math.min(dist(n.a.s, f.P, f.Q, x, y + 0.45, z, null), dist(n.a.s, f.P, f.Q, x, y + 1.25, z, null)) - 0.34; const w = n.bump ? 0.35 : 1; if (d < 0.08) { if (!hit) cost += (7 - i * 0.35) * w; hit = hit || !n.bump; } else if (d < 0.75) cost += (0.75 - d) * 0.5 * w; }
      for (const o of mob) { if (i > 3) break; const ox = o.pos.x + (o.vel.x) * H * (i + 1) - x, oz = o.pos.z + (o.vel.z) * H * (i + 1) - z, q = ox * ox + oz * oz; if (q < 0.7) cost += 0.10; }
    }
    if (air) { // 어디에 떨어지나
      let land = false; for (let i = 0; i < 12 && !land; i++) { const oy = y; x += vx * H; z += vz * H; y += vy * H - 0.5 * gr * H * H; vy -= gr * H; vx += (wx - vx) * 0.28; vz += (wz - vz) * 0.28; const g = this._ground(near, N - 1, x, Math.max(oy, y) + 0.35, z); /* 한 걸음에 1m 가까이 떨어지므로 내려오기 전 높이에서 바닥을 찾는다 */ if (g > 1e5) { x -= vx * H; z -= vz * H; } else if (vy < 0 && g > y - 0.1) land = true; if (y < r.pos.y - 9) break; } if (!land) cost += 11; }
    return cost + (Math.min(md, Math.hypot(gx - x, gz - z) + 1) - D0) * 0.62;
  }
  _sv(b, k) { const w = b.body.angvel(), r = b.look.r; return k === 'x' ? -w.z * r : w.x * r; }
}
void ADJ;
