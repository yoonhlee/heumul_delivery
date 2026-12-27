// 한 판의 경주. 정해진 60Hz로만 움직이고, 같은 씨앗이면 언제나 같은 결과가 나온다.
import { Vector3, Quaternion, V, clamp } from '../../sim/mathx.js';
import { mulberry32 } from '../../sim/rng.js';
import { groups } from '../../sim/groups.js';
import { collider, dist, topAt, rot, pose, box } from './shapes.js';
import { tune } from './item.js';
import { Runner } from './runner.js';
import { Parcel } from './parcel.js';
import { Brain } from './brain.js';

export const DT = 1 / 60;
const S = 1, M = 2, RN = 4, PC = 8, BX = 16, HM = 32, FL = 64, ALL = S | M; // HM 망치 머리: 납작해진 사람(FL)은 그냥 지나간다
export const GR = { static: groups(S, RN | PC | BX | FL), mover: groups(M, RN | PC | BX | FL), head: groups(HM, RN | PC | BX), runner: groups(RN, ALL | HM | RN | BX), flat: groups(FL, ALL), ghost: groups(RN, ALL), parcel: groups(PC, ALL | HM | PC), box: groups(BX, ALL | HM | RN | BX), ground: groups(RN, ALL), wallray: groups(BX, S) };
const _n = { x: 0, y: 0, z: 0 }, _o = { x: 0, y: 0, z: 0 }, _p = pose(), _w = pose(), _loc = { x: 0, y: 0, z: 0, i: 0, s: 0 };

export class Race {
  // o: { course, combo, runners: [{ name, human?, skill, … }], quota, seed, humans }
  constructor(RP, o) {
    this.RP = RP; this.course = o.course; this.combo = o.combo; this.item = tune(o.combo); this.quota = o.quota; this.seed = o.seed || 1; this.R = mulberry32(this.seed * 31 + 7); this.GR = GR; this.sea = 0; this.t = 0; this.frame = 0; this.phase = 'wait'; this.phaseT = 0; this.runT = 0; this.ev = []; this.done = []; this.final = !!o.final; this.limit = o.limit || 210;
    const w = this.world = new RP.World({ x: 0, y: -21, z: 0 }); w.timestep = DT; w.numSolverIterations = 4; this.owner = new Map(); this.moving = []; this.boxes = [];
    for (const b of this.course.bodies) this._body(b);
    this.runners = o.runners.map((info, i) => new Runner(this, i, info)); this.parcels = []; const n = this.runners.length, order = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    // 사람은 늘 둘째 줄 가운데쯤에서 출발한다: 앞뒤로 경쟁자가 다 보인다
    const pref = [7, 6, 8, 5], H = this.runners.filter((r) => r.human >= 0); H.forEach((r, k) => { const want = Math.min(pref[k], n - 1), at = order.indexOf(r.idx); [order[at], order[want]] = [order[want], order[at]]; });
    const st = this.course.start; order.forEach((ri, s) => { const [x, z] = st.slots[s % st.slots.length], r = this.runners[ri]; r.put(st.toWorld(x, 0, z), st.yaw); r.slot = s; this.course.locate(r.pos, 0, r.L); this.give(r); r.safe = 0; });
    this.brains = this.runners.map((r) => (r.human >= 0 && !o.auto ? null : new Brain(this, r, r.info))); w.step();
  }
  free() { this.world.free(); }
  emit(e) { e.time = this.t; this.ev.push(e); }
  drain() { const e = this.ev; this.ev = []; return e; }
  setPhase(p) { this.phase = p; this.phaseT = 0; this.emit({ t: 'phase', phase: p }); }

  _body(b) {
    const { RP, world } = this; b.pose(0, b.cur); const c = b.cur, D = b.fixed ? RP.RigidBodyDesc.fixed() : RP.RigidBodyDesc.kinematicPositionBased(); b.body = world.createRigidBody(D.setTranslation(c.p.x, c.p.y, c.p.z).setRotation(c.q)); b.dead = false; if (!b.fixed) this.moving.push(b);
    b.cols = b.parts.map((a) => { if (a.role === 'none') return null; const col = world.createCollider(collider(RP, a.s).setTranslation(a.p.x, a.p.y, a.p.z).setRotation(a.q).setFriction(a.role === 'floor' ? 0.8 : 0.3).setRestitution(0).setCollisionGroups(b.fixed ? GR.static : a.look.head ? GR.head : GR.mover), b.body); this.owner.set(col.handle, { b, a }); return col; });
  }
  give(r) { let p = this.parcels.find((q) => q.state === 'off'); if (!p) this.parcels.push(p = new Parcel(this, this.parcels.length)); p.hp = 1; p.hold(r); p.fresh = this.t; return p; }

  // 몸통 b 위의 한 점이 움직이는 빠르기
  surf(b, x, y, z, out) { if (b.fixed) { if (b.beltW) out.copy(b.beltW); else out.set(0, 0, 0); return out; } const v = b.body.linvel(), w = b.body.angvel(), t = b.cur.p, rx = x - t.x, ry = y - t.y, rz = z - t.z; out.set(v.x + w.y * rz - w.z * ry, v.y + w.z * rx - w.x * rz, v.z + w.x * ry - w.y * rx); if (b.beltW) out.add(b.beltW); return out; }
  groundBelow(x, y, z, max) { const h = this.world.castRay(new this.RP.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), max, true, undefined, GR.ground); if (!h) return null; const o = this.owner.get(h.collider.handle); if (!o) return { y: y - h.timeOfImpact, vx: 0, vz: 0, body: null }; const v = this.surf(o.b, x, y - h.timeOfImpact, z, this._gv ||= new Vector3()); return { y: y - h.timeOfImpact, vx: v.x, vz: v.z, body: o.b }; }

  step(inputs) {
    this.frame++; this.phaseT += DT; if (this.phase !== 'wait') this.t += DT; if (this.phase === 'go') this.runT += DT;
    for (const b of this.moving) { b.prev.p.copy(b.cur.p); b.prev.q.copy(b.cur.q); if (b.step) b.step(b, this, DT); b.pose(this.t, b.cur); b.body.setNextKinematicTranslation(b.cur.p); b.body.setNextKinematicRotation(b.cur.q); if (b.live && b.cols[0]) { const on = b.live(b); if (on !== b.isOn) { b.isOn = on; b.cols[0].setEnabled(on); } } }
    const live = this.phase === 'go' || this.phase === 'over'; for (const r of this.runners) { const br = this.brains[r.idx], I = r.input; if (r.state === 'done' || r.out) { if (!r.out) this._cheer(r); } else if (br) br.think(I, live); else { const q = inputs?.[r.human]; I.x = q?.x || 0; I.z = q?.z || 0; I.jump = !!q?.jump; I.act = !!q?.act; } if (this.phase === 'count' || this.phase === 'wait') { I.x = I.z = 0; I.jump = br ? I.jump : false; I.act = false; } }
    for (const r of this.runners) if (!r.out) r.step(DT); this.world.step(); for (const p of this.parcels) p.step(DT); this._boxes();
    for (const r of this.runners) if (!r.out) { this._touch(r); this._rules(r); } this._pick(); if (this.phase === 'go') this._rank(); return this.ev;
  }

  // 장애물에 맞았나
  _touch(r) {
    if (r.state === 'down' || r.state === 'flat' || r.state === 'done' || r.state === 'splash') { if (r.state === 'down') this._breakers(r); return; } const C = this.course, i = r.L.i, x = r.pos.x, z = r.pos.z, y0 = r.pos.y - 0.9;
    for (let k = Math.max(0, i - 1); k <= Math.min(C.segs.length - 1, i + 1); k++) for (const b of C.segs[k].bodies) {
      if (b.dead || b.kind === 'floor' || b.kind === 'rail' || b.kind === 'belt') continue; const c = b.cur.p, dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > (b.R + 1) * (b.R + 1)) continue;
      if (b.kind === 'stack') { if (b.st.fake) this._stack(b, r); else if (this.phase === 'go' && r.hitCd <= 0) { const d = dist(b.parts[0].s, b.cur.p, b.cur.q, x, r.pos.y, z, _n); if (d < 0.40) { const v = -(r.pv.x * _n.x + r.pv.z * _n.z); if (v > 2.6) { r.hitCd = 0.5; b.st.hit = this.t; b.st.k = clamp(v / 6.5, 0.4, 1.2); const br = this.brains[r.idx]; if (br) br.bumped = b.id; if (r.diving || v > 6.0) r.knock(_n.x * 3.2, 2.6, _n.z * 3.2, 'wall'); else { r.stagger(0.45); r.shoveT = 0.26; r.body.setLinvel({ x: _n.x * 3.4, y: 2.0, z: _n.z * 3.4 }, true); this.emit({ t: 'bonk', p: r.idx, pos: r.pos.clone(), v, b: b.id }); } if (r.state === 'down') this.emit({ t: 'bonk', p: r.idx, pos: r.pos.clone(), v, b: b.id }); return; } } } continue; }
      for (const a of b.parts) {
        if (a.role !== 'hit' && a.role !== 'bump') continue; rot(b.cur.q, a.p.x, a.p.y, a.p.z, _o); _w.p.set(_o.x + c.x, _o.y + c.y, _o.z + c.z); _w.q.multiplyQuaternions(b.cur.q, a.q);
        let best = 1e9, by = 0, nx = 0, ny = 0, nz = 0; for (const h of r.diving ? [0.5, 0.85] : [0.45, 0.9, 1.32]) { const d = dist(a.s, _w.p, _w.q, x, y0 + h, z, _n) - P_R; if (d < best) { best = d; by = y0 + h; nx = _n.x; ny = _n.y; nz = _n.z; } } if (best > 0.05) continue;
        // 닿은 자리에서 장애물이 움직이는 빠르기
        const cx = x - nx * P_R, cy = by - ny * P_R, cz = z - nz * P_R, v = b.body.linvel(), w = b.body.angvel(), qx = cx - c.x, qy = cy - c.y, qz = cz - c.z, vx = v.x + w.y * qz - w.z * qy, vy = v.y + w.z * qx - w.x * qz, vz = v.z + w.x * qy - w.y * qx; let hn = Math.hypot(nx, nz); const ux = hn > 0.05 ? nx / hn : 0, uz = hn > 0.05 ? nz / hn : 0;
        if (a.look.head && vy < -3 && c.y + _o.y > y0 + 0.4) { r.flatten(); return; }
        const rel = (vx - r.pv.x) * nx + (vy - r.pv.y) * ny + (vz - r.pv.z) * nz;
        if (a.role === 'bump') { if (r.hitCd > 0 || hn < 0.3) continue; r.hitCd = 0.35; const k = 6.2 * a.pow + Math.max(0, rel) * 0.28; if (r.wet && r.grounded) { const g = r.groundN, gh = Math.hypot(g.x, g.z) || 1, dn = clamp((r.pv.x * g.x + r.pv.z * g.z) / gh, 3.5, 11) * 0.82, q = ux * g.x / gh + uz * g.z / gh, sx = ux - g.x / gh * q, sz = uz - g.z / gh * q, sl = Math.hypot(sx, sz) || 1; r.shoveT = 0.16; r.body.setLinvel({ x: g.x / gh * dn + sx / sl * 4.4, y: 1.6, z: g.z / gh * dn + sz / sl * 4.4 }, true); this.emit({ t: 'bump', p: r.idx, b: b.id, pos: V(cx, cy, cz), n: [ux, uz] }); continue; } // 미끄럼틀에서는 핀볼처럼 옆으로 튕기며 계속 내려간다
          r.shoveT = 0.34; r.body.setLinvel({ x: ux * k + r.pv.x * 0.15, y: 2.6 * a.pow + 0.6, z: uz * k + r.pv.z * 0.15 }, true); this.emit({ t: 'bump', p: r.idx, b: b.id, pos: V(cx, cy, cz), n: [ux, uz] }); if (r.diving && rel > 7) r.knock(ux * 4, 3, uz * 4, 'bump'); continue; }
        if (a.soft && rel < a.soft) continue; if (r.hitCd > 0 || rel < 1.2) continue;
        const sp = Math.hypot(vx, vz), k = clamp(3.2 + rel * 0.62, 4, 11.5) * a.pow, mx = ux * 0.55 + (sp > 0.5 ? vx / sp : 0) * 0.45, mz = uz * 0.55 + (sp > 0.5 ? vz / sp : 0) * 0.45; if (r.knock(mx * k, 2.8 + k * 0.26, mz * k, b.kind)) { this.emit({ t: 'whack', p: r.idx, b: b.id, kind: b.kind, v: rel, pos: V(cx, cy, cz) }); return; }
      }
    }
    // 사람끼리: 몸을 날려 들이받으면 상대가 비틀거린다. 무거운 물건을 인 사람은 불도저다
    const push = r.parcel ? this.item.push : 1; if (this.phase === 'go' && (r.diving || push > 1.3)) for (const o of this.runners) { if (o === r || o.out || o.hitCd > 0 || o.state !== 'run' || o.diving) continue; const dx = o.pos.x - x, dz = o.pos.z - z, d = Math.hypot(dx, dz); if (d > 0.86 || Math.abs(o.pos.y - r.pos.y) > 1) continue; const v = ((r.pv.x - o.pv.x) * dx + (r.pv.z - o.pv.z) * dz) / (d || 1); if (r.diving && v > 5.2) { o.hitCd = 0.8; o.knock(dx / d * 4.4, 2.6, dz / d * 4.4, 'tackle', r); this.emit({ t: 'tackle', p: r.idx, to: o.idx, pos: o.pos.clone() }); } else if (!r.diving && v > 2.4 && (o.parcel ? this.item.push : 1) <= push) { o.hitCd = 0.5; o.shoveT = 0.3; o.body.setLinvel({ x: o.vel.x + dx / d * 2.2 * push * 0.7, y: 1.6, z: o.vel.z + dz / d * 2.2 * push * 0.7 }, true); this.emit({ t: 'shoved', p: o.idx, by: r.idx, pos: o.pos.clone() }); } }
  }
  _breakers(r) { for (let k = Math.max(0, r.L.i - 1); k <= Math.min(this.course.segs.length - 1, r.L.i); k++) if (this.course.segs[k].rows) for (const q of this.course.segs[k].rows) for (const d of q.doors) if (d.fake && !d.b.dead) this._stack(d.b, r); }
  // 빈 상자 벽: 달려들면 와르르 무너진다
  _stack(b, r) {
    if (b.dead || this.phase !== 'go') return; const d = dist(b.parts[0].s, b.cur.p, b.cur.q, r.pos.x, r.pos.y, r.pos.z, _n); if (d > 0.42) return; const v = Math.max(-(r.pv.x * _n.x + r.pv.z * _n.z), 0); if (v < 1.4 && r.state !== 'down') return;
    b.dead = true; this.world.removeCollider(b.cols[0], true); this.owner.delete(b.cols[0].handle); b.brokeT = this.t; const { w, h, l } = b.look, nx = 3, ny = 4, bw = w / nx, bh = h / ny, wall = this.boxes.length; const f = new Vector3(-_n.x, 0, -_n.z);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { rot(b.cur.q, (i - 1) * bw, (j + 0.5) * bh - h / 2, 0, _o); const p = V(b.cur.p.x + _o.x, b.cur.p.y + _o.y, b.cur.p.z + _o.z), near = Math.exp(-Math.hypot(p.x - r.pos.x, (p.y - r.pos.y) * 0.8, p.z - r.pos.z) * 0.8), k = (1.2 + v * 0.75 * near) * (0.75 + 0.5 * this.R()); const s = box(bw - 0.03, bh - 0.03, l - 0.02);
      const body = this.world.createRigidBody(this.RP.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(b.cur.q).setLinvel(f.x * k + (this.R() - 0.5) * 2, 1.2 + this.R() * 2.4 * near + j * 0.25, f.z * k + (this.R() - 0.5) * 2).setAngvel({ x: (this.R() - 0.5) * 6 + f.z * 3 * near, y: (this.R() - 0.5) * 4, z: (this.R() - 0.5) * 6 - f.x * 3 * near }).setLinearDamping(0.25).setAngularDamping(0.6)); this.world.createCollider(collider(this.RP, s).setMass(0.9).setFriction(0.55).setRestitution(0.18).setCollisionGroups(GR.box), body); const B = { id: b.id * 100 + j * nx + i, body, s, w: bw, h: bh, l, t: 0, wall, i, j, look: b.look.seed + j * 7 + i * 3, cur: pose(), prev: pose() }; B.cur.p.copy(p); B.cur.q.copy(b.cur.q); B.prev.p.copy(p); B.prev.q.copy(b.cur.q); this.boxes.push(B); }
    r.stagger(0.12); this.emit({ t: 'crash', b: b.id, p: r.idx, pos: r.pos.clone(), v });
  }
  _boxes() { for (let i = this.boxes.length - 1; i >= 0; i--) { const b = this.boxes[i]; b.t += DT; const t = b.body.translation(), q = b.body.rotation(); b.prev.p.copy(b.cur.p); b.prev.q.copy(b.cur.q); b.cur.p.set(t.x, t.y, t.z); b.cur.q.set(q.x, q.y, q.z, q.w); if (t.y < this.sea + 0.2 && !b.wet) { b.wet = true; b.t = Math.max(b.t, 6.2); this.emit({ t: 'dip', pos: b.cur.p.clone(), k: 0.22 }); } if (b.t > 7) { this.world.removeRigidBody(b.body); this.boxes.splice(i, 1); } } }

  _rules(r) {
    const C = this.course; C.locate(r.pos, r.L.i, r.L); r.best = Math.max(r.best, r.L.s); const s = C.segs[r.L.i];
    if (r.state === 'splash') { if (r.stateT > 1.15) this._back(r); return; } if (r.state === 'done') return;
    if (s.cp && r.L.z > 0.4 && r.L.i > r.cp && r.grounded) { r.cp = r.L.i; this.emit({ t: 'cp', p: r.idx, i: r.L.i }); }
    if (r.pos.y - 0.9 < this.sea + 0.1) { r.falls++; r.state = 'splash'; r.stateT = 0; r.diving = false; this.emit({ t: 'splash', p: r.idx, pos: r.pos.clone() }); if (r.parcel) r.parcel.kill('sea'); r.body.setLinvel({ x: 0, y: -3, z: 0 }, true); r.body.setGravityScale(0, true); r.col.setCollisionGroups(0); r.parcel = null; return; }
    // 상자에서 새 물건 꺼내기
    if (!r.parcel && s.boxes && (r.state === 'run') && r.pickCd <= 0 && this.phase === 'go') for (let k = 0; k < 2; k++) { const [x, z] = s.boxes[k]; if (Math.hypot(r.L.x - x, r.L.z - z) < 1.15 && Math.abs(r.L.y - 0.9) < 0.8) { this.give(r); r.pickCd = 0.3; this.emit({ t: 'dispense', p: r.idx, seg: s.i, k, pos: r.pos.clone() }); break; } }
    if (this.phase === 'go' && r.parcel && this._inGoal(s, r.L, r)) this.finish(r, 'run');
    else if (this.phase === 'go' && !r.parcel && this._inGoal(s, r.L, r) && !(r.empT > this.t)) { r.empT = this.t + 2.5; this.emit({ t: 'empty', p: r.idx }); }
  }
  _inGoal(s, L, r) { if (s.goal === undefined) return false; if (s.goalR) return Math.hypot(L.x - s.goalR[0], L.z - s.goalR[2]) < s.goalR[3] && L.y > s.goalR[1] - 0.2; return L.z > s.goal && L.y < 4 && (!r || r.pos.y < s.o.y + 5); }
  finish(r, how) {
    if (r.place || this.done.length >= this.quota) return; r.place = this.done.length + 1; r.time = this.runT; r.how = how; this.done.push(r); this.emit({ t: 'finish', p: r.idx, place: r.place, time: r.time, how, pos: r.pos.clone() }); if (r.state === 'down' || r.state === 'flat') { r.body.lockRotations(true, true); r.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); r.tilt.identity(); } r.state = 'done'; r.stateT = 0; r.diving = false; r.col.setFriction(0); r.col.setCollisionGroups(GR.ghost); r.stun = 0;
    if (this.done.length >= this.quota) this.setPhase('over');
  }
  // 통과한 사람은 결승선 뒤에서 자리를 잡고 구경한다
  // 시상식: 우승자는 단상 위, 나머지는 뒤에 둘러선다
  ceremony() {
    const g = this.course.goal, w = this.done[0]; if (!g.stand || !w) return null; g.podium.st.on = 1; for (const p of this.parcels) if (p.state === 'loose') p.kill('end'); this.step([]); this.ev.length = 0; const L = this.runners.filter((r) => r !== w && !r.out).sort((a, b) => b.best - a.best), [x0, y0, z0] = g.stand; const seat = [[-1.75, 0.8], [1.75, 0.8], [-2.9, 0.1], [2.9, 0.1], [-3.95, -0.8], [3.95, -0.8]];
    for (const r of [w, ...L]) { const k = L.indexOf(r); if (k >= seat.length) { r.out = true; r.body.setTranslation({ x: 0, y: -50 - k * 3, z: 0 }, true); r.body.setGravityScale(0, true); r.body.setLinvel({ x: 0, y: 0, z: 0 }, true); r.parcel?.kill('end'); r.parcel = null; continue; } const [x, y, z] = k < 0 ? [x0, y0 + 0.95, z0] : [x0 + seat[k][0], y0 + 0.05, z0 + seat[k][1]]; r.put(g.toWorld(x, y, z), g.yaw + Math.PI); r.body.setGravityScale(1, true); r.col.setCollisionGroups(GR.ghost); r.state = 'done'; r.stand = true; r.settled = true; r.cheer = true; if (k < 0) { if (!r.parcel) this.give(r); } else if (r.parcel) { r.parcel.kill('end'); r.parcel = null; } } this.ev.length = 0; return w;
  }
  _cheer(r) { if (r.stand) { const I = r.input, g = this.course.goal; I.x = I.z = 0; I.act = false; r.yaw = g.yaw + Math.PI; I.jump = r.place !== 1 && Math.sin(this.t * 3.1 + r.idx * 2.1) > 0.9; return; } const g = this.course.goal, k = r.place - 1; let x, z; if (g.goalR) { x = 0; z = g.goalR[2] - 0.4; } else { const per = 6; x = ((k % per) - (per - 1) / 2) * 2.1 + (Math.floor(k / per) % 2 ? 0.9 : 0); z = g.goal + 11.6 - Math.floor(k / per) * 2.1; } const dx = x - r.L.x, dz = z - r.L.z, d = Math.hypot(dx, dz), I = r.input; r.cheer = true; I.act = false; if (d > 0.45 && !r.settled) { const w = Math.min(1, d * 0.7) / d, c = Math.cos(g.yaw), s = Math.sin(g.yaw); I.x = (c * dx + s * dz) * w; I.z = (-s * dx + c * dz) * w; I.jump = false; } else { r.settled = true; I.x = I.z = 0; const a = g.yaw + Math.PI; let e = a - r.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); r.yaw += e * 0.12; I.jump = Math.sin(this.t * 3.4 + r.idx * 1.7) > 0.86; } }
  _back(r) { const s = this.course.segs[r.cp] || this.course.start, k = (r.idx * 7 + r.falls * 3) % 5 - 2; const p = s.cp ? s.toWorld(k * 1.1, 0, s.cp.z + (r.idx % 2 ? 0.6 : -0.6)) : s.toWorld(k * 2, 0, 8 + (r.idx % 3)); p.y += 2.6; r.body.setGravityScale(1, true); r.put(p, s.yaw + (s.turn || 0)); r.safe = 0.9; this.course.locate(r.pos, r.cp, r.L); this.give(r); this.emit({ t: 'back', p: r.idx, pos: p.clone() }); }

  // 굴러다니는 물건 줍기, 날아온 물건에 맞기, 결승선에 던져 넣기
  _pick() {
    for (const p of this.parcels) {
      if (p.state !== 'loose') continue; const x = p.pos; if (this.phase === 'go' && p.last && !p.last.place && p.last.state !== 'splash') { const g = this.course.goal; if (Math.hypot(x.x - g.o.x, x.z - g.o.z) < g.L + 8) { g.toLocal(x, _loc); if (this._inGoal(g, _loc) && _loc.z < g.L && Math.abs(_loc.x) < g.W / 2) { const r = p.last; this.finish(r, 'throw'); this.emit({ t: 'goalin', p: r.idx, pos: x.clone() }); if (!r.parcel) { p.hold(r); } continue; } } }
      const sp = Math.hypot(p.vel.x, p.vel.y, p.vel.z); let best = null, bd = 0.95; for (const r of this.runners) { if (r.out || r.state === 'splash' || r.state === 'done') continue; const dx = r.pos.x - x.x, dz = r.pos.z - x.z, dy = x.y - (r.pos.y - 0.1), d = Math.hypot(dx, dz); if (d > 1.1 || Math.abs(dy) > 1.25) continue;
        if (p.hot > 0 && sp > 5.5 && r !== p.last && d < 0.8 && r.state === 'run' && r.hitCd <= 0) { const k = clamp(sp * 0.42 * (this.item.mass / 6), 3, 7), h = Math.hypot(p.vel.x, p.vel.z) || 1; if (r.knock(p.vel.x / h * k, 2.6, p.vel.z / h * k, 'parcel', p.last)) { this.emit({ t: 'beaned', p: r.idx, by: p.last.idx, pos: x.clone() }); p.hot = 0; p.body.setLinvel({ x: p.vel.x * -0.2, y: 3, z: p.vel.z * -0.2 }, true); break; } }
        if (r.parcel || r.state !== 'run' || r.diving || r.pickCd > 0 || (r === p.last && p.t < 0.45) || sp > 12) continue; if (d < bd) { bd = d; best = r; } }
      if (best && this.phase === 'go') { const mine = p.last === best; p.hold(best); best.pickCd = 0.2; this.emit({ t: 'pick', p: best.idx, mine, pos: x.clone() }); }
    }
  }
  _rank() { const L = this.runners.filter((r) => !r.out); L.sort((a, b) => (a.place || 99) - (b.place || 99) || b.L.s - a.L.s); L.forEach((r, i) => { r.rank = i + 1; }); this.leader = L.find((r) => !r.place) || L[0]; if (this.runT > this.limit) { this.emit({ t: 'timeup' }); for (const r of L) if (this.phase === 'go' && !r.place) this.finish(r, 'time'); } }
}
const P_R = 0.34; void Quaternion; void topAt; void _p;
