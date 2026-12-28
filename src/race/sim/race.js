// 한 판의 경주. 정해진 60Hz로만 움직이고, 같은 씨앗이면 언제나 같은 결과가 나온다.
import { Vector3, Quaternion, V, clamp } from '../../sim/mathx.js';
import { mulberry32 } from '../../sim/rng.js';
import { groups } from '../../sim/groups.js';
import { collider, dist, topAt, rot, pose, box } from './shapes.js';
import { KO } from './item.js';
import { Runner } from './runner.js';
import { Brain } from './brain.js';

export const DT = 1 / 60;
const S = 1, M = 2, RN = 4, BX = 16, HM = 32, FL = 64, ALL = S | M; // HM 떡메 머리: 납작해진 사람(FL)은 그냥 지나간다
export const GR = { static: groups(S, RN | BX | FL), mover: groups(M, RN | BX | FL), head: groups(HM, RN | BX), runner: groups(RN, ALL | HM | RN | BX), melt: groups(FL, ALL), flat: groups(FL, ALL), ghost: groups(RN, ALL), box: groups(BX, ALL | HM | RN | BX), ground: groups(RN, ALL), wallray: groups(BX, S) };
const _n = { x: 0, y: 0, z: 0 }, _o = { x: 0, y: 0, z: 0 }, _p = pose(), _w = pose(), _loc = { x: 0, y: 0, z: 0, i: 0, s: 0 };

export class Race {
  // o: { course, runners: [{ name, noun, adj, human?, skill, … }], quota, seed }
  constructor(RP, o) {
    this.RP = RP; this.course = o.course; this.quota = Math.min(o.quota, o.course.goal.doors.length); this.land = o.course.land; this.doors = o.course.goal.doors; this.fliers = []; this.flyId = 0; this.seed = o.seed || 1; this.R = mulberry32(this.seed * 31 + 7); this.GR = GR; this.t = 0; this.frame = 0; this.phase = 'wait'; this.phaseT = 0; this.runT = 0; this.ev = []; this.done = []; this.final = !!o.final; this.limit = o.limit || 210;
    const w = this.world = new RP.World({ x: 0, y: -21, z: 0 }); w.timestep = DT; w.numSolverIterations = 4; this.owner = new Map(); this.moving = []; this.boxes = [];
    for (const b of this.course.bodies) this._body(b);
    this.runners = o.runners.map((info, i) => new Runner(this, i, info)); const n = this.runners.length, order = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    // 사람은 늘 둘째 줄 가운데쯤에서 출발한다: 앞뒤로 경쟁자가 다 보인다
    const pref = [7, 6, 8, 5], H = this.runners.filter((r) => r.human >= 0); H.forEach((r, k) => { const want = Math.min(pref[k], n - 1), at = order.indexOf(r.idx); [order[at], order[want]] = [order[want], order[at]]; });
    const st = this.course.start; order.forEach((ri, s) => { const [x, z] = st.slots[s % st.slots.length], r = this.runners[ri]; r.put(st.toWorld(x, 0, z), st.yaw); r.slot = s; this.course.locate(r.pos, 0, r.L); r.parcel.t = 9; r.safe = 0; });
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

  // 몸통 b 위의 한 점이 움직이는 빠르기
  surf(b, x, y, z, out) { if (b.fixed) { if (b.beltW) out.copy(b.beltW); else out.set(0, 0, 0); return out; } const v = b.body.linvel(), w = b.body.angvel(), t = b.cur.p, rx = x - t.x, ry = y - t.y, rz = z - t.z; out.set(v.x + w.y * rz - w.z * ry, v.y + w.z * rx - w.x * rz, v.z + w.x * ry - w.y * rx); if (b.beltW) out.add(b.beltW); return out; }
  groundBelow(x, y, z, max) { const h = this.world.castRay(new this.RP.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), max, true, undefined, GR.ground); if (!h) return null; const o = this.owner.get(h.collider.handle); if (!o) return { y: y - h.timeOfImpact, vx: 0, vz: 0, body: null }; const v = this.surf(o.b, x, y - h.timeOfImpact, z, this._gv ||= new Vector3()); return { y: y - h.timeOfImpact, vx: v.x, vz: v.z, body: o.b }; }

  step(inputs) {
    this.frame++; this.phaseT += DT; if (this.phase !== 'wait') this.t += DT; if (this.phase === 'go') this.runT += DT;
    for (const b of this.moving) { b.prev.p.copy(b.cur.p); b.prev.q.copy(b.cur.q); if (b.step) b.step(b, this, DT); b.pose(this.t, b.cur); b.body.setNextKinematicTranslation(b.cur.p); b.body.setNextKinematicRotation(b.cur.q); if (b.live && b.cols[0]) { const on = b.live(b); if (on !== b.isOn) { b.isOn = on; b.cols[0].setEnabled(on); } } }
    const live = this.phase === 'go' || this.phase === 'over'; for (const r of this.runners) { const br = this.brains[r.idx], I = r.input; if (r.state === 'done' || r.out) { if (!r.out) this._cheer(r); } else if (br) br.think(I, live); else { const q = inputs?.[r.human]; I.x = q?.x || 0; I.z = q?.z || 0; I.jump = !!q?.jump; I.act = !!q?.act; I.melt = !!q?.melt; I.put = !!q?.put; } if (this.phase === 'count' || this.phase === 'wait') { I.x = I.z = 0; I.jump = br ? I.jump : false; I.act = I.melt = I.put = false; if (this.stage) this.stage(r, I); /* 첫 화면의 무대 */ } }
    for (const r of this.runners) if (!r.out) r.step(DT); this.world.step(); this._fly(); this._boxes(); this._air(); for (const g of this.course.segs) if (g.press) for (const b of g.press) { const y = b.cur.p.y - g.o.y, on = y < b.look.h / 2 + 0.06; if (on && b.st.up) this.emit({ t: 'thud', b: b.id, pos: b.cur.p.clone() }); b.st.up = y > b.look.h / 2 + 0.4 || (b.st.up && !on); } /* 말도장이 바닥을 찍는 순간 */
    for (const r of this.runners) if (!r.out) { this._touch(r); this._rules(r); } if (this.phase === 'go') this._rank(); return this.ev;
  }

  // 장애물에 맞았나
  _touch(r) {
    if (r.state === 'down' || r.state === 'flat' || r.state === 'done' || r.state === 'splash' || r.state === 'hang') { if (r.state === 'down') this._breakers(r); return; } const C = this.course, i = r.L.i, x = r.pos.x, z = r.pos.z, y0 = r.pos.y - 0.9;
    for (let k = Math.max(0, i - 1); k <= Math.min(C.segs.length - 1, i + 1); k++) for (const b of C.segs[k].bodies) {
      if (b.dead || b.kind === 'floor' || b.kind === 'rail' || b.st.gone > 0) continue; const c = b.cur.p, dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > (b.R + 1) * (b.R + 1)) continue;
      if (b.kind === 'cloth') { const a = b.look; if (Math.abs(dx * Math.cos(C.segs[k].yaw) - dz * Math.sin(C.segs[k].yaw)) < a.w / 2 + 0.12 && Math.abs(dx * Math.sin(C.segs[k].yaw) + dz * Math.cos(C.segs[k].yaw)) < 0.42) { const dir = Math.sign((r.pv.x * Math.sin(C.segs[k].yaw) + r.pv.z * Math.cos(C.segs[k].yaw))) || 1; if (r.melted) { if (this.t - b.st.hitT > 0.6) { b.st.hitT = this.t; b.st.k = 0.25; b.st.dir = dir; } continue; } if (this.t - (r.clothT ?? -9) > 0.25) { r.wraps = (r.wraps || 0) + 1; this.emit({ t: 'cloth', p: r.idx, b: b.id, pos: r.pos.clone() }); } r.clothK = r.it.load > 1.8 ? 0.8 : 0.3; r.clothT = this.t + 0.28; b.st.hitT = this.t; b.st.k = 1; b.st.dir = dir; b.st.hx = dx * Math.cos(C.segs[k].yaw) - dz * Math.sin(C.segs[k].yaw); } continue; }
      if (b.kind === 'stack') { if (r.melted && b.st.low) continue; if (this.opens(b, r)) this._stack(b, r); else if (this.phase === 'go' && r.hitCd <= 0) { const d = dist(b.parts[0].s, b.cur.p, b.cur.q, x, r.pos.y, z, _n); if (d < 0.40) { const v = -(r.pv.x * _n.x + r.pv.z * _n.z); if (v > 2.6) { r.hitCd = 0.5; b.st.hit = this.t; b.st.k = clamp(v / 6.5, 0.4, 1.2); const br = this.brains[r.idx]; if (br) br.bumped = b.id; { r.stagger(0.45); r.shoveT = 0.26; r.body.setLinvel({ x: _n.x * 3.4, y: 2.0, z: _n.z * 3.4 }, true); this.emit({ t: 'bonk', p: r.idx, pos: r.pos.clone(), v, b: b.id }); }return; } } } continue; }
      for (const a of b.parts) {
        if (a.role !== 'hit' && a.role !== 'bump') continue; rot(b.cur.q, a.p.x, a.p.y, a.p.z, _o); _w.p.set(_o.x + c.x, _o.y + c.y, _o.z + c.z); _w.q.multiplyQuaternions(b.cur.q, a.q);
        const rr = r.melted ? 0.17 : P_R; let best = 1e9, by = 0, nx = 0, ny = 0, nz = 0; for (const h of r.melted ? [0.3] : [0.45, 0.9, 1.32]) { const d = dist(a.s, _w.p, _w.q, x, y0 + h, z, _n) - rr; if (d < best) { best = d; by = y0 + h; nx = _n.x; ny = _n.y; nz = _n.z; } } if (best > 0.05) continue;
        // 닿은 자리에서 장애물이 움직이는 빠르기
        const cx = x - nx * P_R, cy = by - ny * P_R, cz = z - nz * P_R, v = b.body.linvel(), w = b.body.angvel(), qx = cx - c.x, qy = cy - c.y, qz = cz - c.z, vx = v.x + w.y * qz - w.z * qy, vy = v.y + w.z * qx - w.x * qz, vz = v.z + w.x * qy - w.y * qx; let hn = Math.hypot(nx, nz); const ux = hn > 0.05 ? nx / hn : 0, uz = hn > 0.05 ? nz / hn : 0;
        if (a.look.head && vy < -3 && c.y + _o.y > y0 + 0.4) { if (b.kind === 'press') { if (r.it.brk > 5) { if (this.t - b.st.stampT > 1) { b.st.stampT = this.t; this.emit({ t: 'clang', p: r.idx, b: b.id, pos: r.pos.clone() }); } return; } if (r.flatten()) { b.st.stampT = this.t; r.stick(b.st.word, null, 'stamp'); } return; } r.flatten(); return; }
        if (b.kind === 'press') continue; // 내려앉은 도장은 그냥 벽이다
        if ((b.kind === 'jar' || b.kind === 'melon') && r.it.brk > 5 && !r.melted) { this._smash(b, r); continue; } // 무거운 몸은 장독도 수박도 깨고 지나간다
        const rel = (vx - r.pv.x) * nx + (vy - r.pv.y) * ny + (vz - r.pv.z) * nz;
        if (a.role === 'bump') { if (r.hitCd > 0 || hn < 0.3) continue; r.hitCd = 0.35; const k = 6.2 * a.pow + Math.max(0, rel) * 0.28; if (r.wet && r.grounded) { const g = r.groundN, gh = Math.hypot(g.x, g.z) || 1, dn = clamp((r.pv.x * g.x + r.pv.z * g.z) / gh, 3.5, 11) * 0.82, q = ux * g.x / gh + uz * g.z / gh, sx = ux - g.x / gh * q, sz = uz - g.z / gh * q, sl = Math.hypot(sx, sz) || 1; r.shoveT = 0.16; r.body.setLinvel({ x: g.x / gh * dn + sx / sl * 4.4, y: 1.6, z: g.z / gh * dn + sz / sl * 4.4 }, true); this.emit({ t: 'bump', p: r.idx, b: b.id, pos: V(cx, cy, cz), n: [ux, uz] }); continue; } // 미끄럼틀에서는 핀볼처럼 옆으로 튕기며 계속 내려간다
          r.shoveT = 0.34; r.body.setLinvel({ x: ux * k + r.pv.x * 0.15, y: 2.6 * a.pow + 0.6, z: uz * k + r.pv.z * 0.15 }, true); b.st.hitT = this.t; this.emit({ t: 'bump', p: r.idx, b: b.id, kind: b.kind, pos: V(cx, cy, cz), n: [ux, uz] }); if (r.it.frag > 1 && rel > 5) r.shatter(); continue; }
        if (a.soft && rel < a.soft) continue; if (r.hitCd > 0 || rel < 1.2) continue;
        const sp = Math.hypot(vx, vz), k = clamp(3.2 + rel * 0.62, 4, 11.5) * a.pow, mx = ux * 0.55 + (sp > 0.5 ? vx / sp : 0) * 0.45, mz = uz * 0.55 + (sp > 0.5 ? vz / sp : 0) * 0.45; if (r.knock(mx * k, 2.8 + k * 0.26, mz * k, b.kind)) { this.emit({ t: 'whack', p: r.idx, b: b.id, kind: b.kind, v: rel, pos: V(cx, cy, cz) }); return; }
      }
    }
    // 사람끼리: 무거운 사람은 불도저다. 스치기만 해도 밀려난다
    const push = r.it.push; if (this.phase === 'go' && push > 1.5 && !r.melted) for (const o of this.runners) { if (o === r || o.out || o.hitCd > 0 || o.state !== 'run' || o.melted || o.it.push >= push) continue; const dx = o.pos.x - x, dz = o.pos.z - z, d = Math.hypot(dx, dz) || 1; if (d > 0.92 || Math.abs(o.pos.y - r.pos.y) > 1) continue; const v = ((r.pv.x - o.pv.x) * dx + (r.pv.z - o.pv.z) * dz) / d; if (v > 2.2) { o.hitCd = 0.6; o.shoveT = 0.34; o.body.setLinvel({ x: o.vel.x + dx / d * 2.1 * push, y: 1.6 + push * 0.4, z: o.vel.z + dz / d * 2.1 * push }, true); this.emit({ t: 'shoved', p: o.idx, by: r.idx, pos: o.pos.clone() }); } }
  }
  // 이 벽이 이 사람에게 무너지나: 말이 같거나, 꽤 무겁거나
  opens(b, r) { return r.it.brk > 5 || (b.st.word && b.st.word === r.word.adj); }
  _breakers(r) { for (let k = Math.max(0, r.L.i - 1); k <= Math.min(this.course.segs.length - 1, r.L.i); k++) if (this.course.segs[k].rows) for (const q of this.course.segs[k].rows) for (const d of q.doors) if (!d.b.dead && this.opens(d.b, r)) this._stack(d.b, r); }
  // 팔딱: 튀는 순간 곁에 있던 사람들을 꼬리로 쳐낸다
  flopHit(r) { for (const o of this.runners) { if (o === r || o.out || o.state !== 'run' || o.safe > 0 || o.melted || o.hitCd > 0) continue; const dx = o.pos.x - r.pos.x, dz = o.pos.z - r.pos.z, d = Math.hypot(dx, dz) || 1; if (d > 1.0 + r.it.s * 0.35 || Math.abs(o.pos.y - r.pos.y) > 1) continue; o.hitCd = 0.6; o.shoveT = 0.32; const k = 2.6 + r.it.flop; o.body.setLinvel({ x: dx / d * k, y: 2.4, z: dz / d * k }, true); this.emit({ t: 'slapped', p: o.idx, by: r.idx, pos: o.pos.clone() }); } }
  _smash(b, r) { if (this.t - (b.st.smT ?? -9) < 0.2) return; b.st.smT = this.t; if (b.kind === 'melon') b.st.gone = 2.4; else { b.dead = true; this.world.removeCollider(b.cols[0], true); this.owner.delete(b.cols[0].handle); } b.brokeT = this.t; this.emit({ t: 'smash', b: b.id, kind: b.kind, p: r.idx, pos: b.cur.p.clone(), v: r.pv.clone() }); }
  // 빈 상자 벽: 달려들면 와르르 무너진다
  _stack(b, r) {
    if (b.dead || this.phase !== 'go') return; const d = dist(b.parts[0].s, b.cur.p, b.cur.q, r.pos.x, r.pos.y, r.pos.z, _n); if (d > 0.42) return; const v = Math.max(-(r.pv.x * _n.x + r.pv.z * _n.z), 0); /* 바짝 붙어 있어도 그쪽으로 밀고 있으면 무너진다 */ if (v < 1.4 && r.state !== 'down' && !(r.grounded && -(r.input.x * _n.x + r.input.z * _n.z) > 0.45)) return;
    b.dead = true; this.world.removeCollider(b.cols[0], true); this.owner.delete(b.cols[0].handle); b.brokeT = this.t; const { w, h, l } = b.look, nx = 3, ny = 4, bw = w / nx, bh = h / ny, wall = this.boxes.length; const f = new Vector3(-_n.x, 0, -_n.z);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { rot(b.cur.q, (i - 1) * bw, (j + 0.5) * bh - h / 2, 0, _o); const p = V(b.cur.p.x + _o.x, b.cur.p.y + _o.y, b.cur.p.z + _o.z), near = Math.exp(-Math.hypot(p.x - r.pos.x, (p.y - r.pos.y) * 0.8, p.z - r.pos.z) * 0.8), k = (1.2 + v * 0.75 * near) * (0.75 + 0.5 * this.R()); const s = box(bw - 0.03, bh - 0.03, l - 0.02);
      const body = this.world.createRigidBody(this.RP.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(b.cur.q).setLinvel(f.x * k + (this.R() - 0.5) * 2, 1.2 + this.R() * 2.4 * near + j * 0.25, f.z * k + (this.R() - 0.5) * 2).setAngvel({ x: (this.R() - 0.5) * 6 + f.z * 3 * near, y: (this.R() - 0.5) * 4, z: (this.R() - 0.5) * 6 - f.x * 3 * near }).setLinearDamping(0.25).setAngularDamping(0.6)); this.world.createCollider(collider(this.RP, s).setMass(0.9).setFriction(0.55).setRestitution(0.18).setCollisionGroups(GR.box), body); const B = { id: b.id * 100 + j * nx + i, body, s, w: bw, h: bh, l, t: 0, wall, i, j, look: b.look.seed + j * 7 + i * 3, cur: pose(), prev: pose() }; B.cur.p.copy(p); B.cur.q.copy(b.cur.q); B.prev.p.copy(p); B.prev.q.copy(b.cur.q); this.boxes.push(B); }
    r.stagger(0.08); this.emit({ t: 'crash', b: b.id, p: r.idx, pos: r.pos.clone(), v, word: b.st.word === r.word.adj });
  }
  _boxes() { for (let i = this.boxes.length - 1; i >= 0; i--) { const b = this.boxes[i]; b.t += DT; const t = b.body.translation(), q = b.body.rotation(); b.prev.p.copy(b.cur.p); b.prev.q.copy(b.cur.q); b.cur.p.set(t.x, t.y, t.z); b.cur.q.set(q.x, q.y, q.z, q.w); if (!b.low && (this.frame + b.id) % 6 === 0 && t.y < this.floorY(t.x, t.z) + 0.05) { b.low = true; b.t = Math.max(b.t, 6.2); } if (b.t > 7) { this.world.removeRigidBody(b.body); this.boxes.splice(i, 1); } } }

  _rules(r) {
    const C = this.course; C.locate(r.pos, r.L.i, r.L); r.best = Math.max(r.best, r.L.s); const s = C.segs[r.L.i];
    if (r.state === 'splash') { if (r.stateT > 0.85) this._back(r); return; } if (r.state === 'done') return;
    if (s.cp && r.L.z > 0.4 && r.L.i > r.cp && r.grounded) { r.cp = r.L.i; r.mid = null; this.emit({ t: 'cp', p: r.idx, i: r.L.i }); }
    if (s.mid && r.grounded && r.ground?.fixed && r.L.i >= r.cp) for (const m of s.mid) if (Math.abs(r.L.z - m[2]) < 1.4 && Math.abs(r.L.x - m[0]) < 2.2 && (!r.mid || r.mid.i !== r.L.i || r.mid.m[2] < m[2] - 0.5)) r.mid = { i: r.L.i, m }; // 건너온 지붕까지는 다시 안 물린다
    if (r.pos.y - 0.9 < s.lo && r.pos.y - 0.9 < this.floorY(r.pos.x, r.pos.z) + 0.12) { r.falls++; r.state = 'splash'; r.stateT = 0; r.melted = false; r.fallY = this.floorY(r.pos.x, r.pos.z); this.emit({ t: 'splash', p: r.idx, pos: r.pos.clone() }); r.body.setLinvel({ x: 0, y: -3, z: 0 }, true); r.body.setGravityScale(0, true); r.col.setCollisionGroups(0); if (r.tag) r.peel('fall'); r.hand = null; return; }
    if (this.phase !== 'go') return;
    // 바닥에 깔린 말딱지 줍기
    if (!r.hand && r.pickCd <= 0 && r.state === 'run') { for (let k = Math.max(0, r.L.i - 1); k <= Math.min(C.segs.length - 1, r.L.i + 1); k++) { const q = C.segs[k]; if (!q.tiles) continue; for (const t of q.tiles) if (t.on && Math.hypot(r.pos.x - t.w.x, r.pos.z - t.w.z) < 0.98 && Math.abs(r.pos.y - 0.9 - t.w.y) < 1.3) { t.on = false; t.t = this.t + (this.runners.length > 14 ? 0.9 : this.runners.length > 8 ? 1.4 : 2.2); this._take(r, t.adj, 'tile', { seg: k, tile: q.tiles.indexOf(t) }); return; } }
      for (const f of this.fliers) if (f.lie && !f.dead && Math.hypot(f.p.x - r.pos.x, f.p.z - r.pos.z) < 0.85 && Math.abs(f.p.y - r.pos.y + 0.9) < 0.8) { f.dead = true; this._take(r, f.adj, 'loose', {}); return; } }
    // 문 앞에 서기
    if (s.porch && r.grounded && (r.state === 'run')) for (const d of s.doors) { if (!d.on) { if (d.by >= 0) continue; } const dx = r.L.x - (d.x - Math.sin(d.ry) * 1.0), dz = r.L.z - (d.z - Math.cos(d.ry) * 1.0); if (dx * dx + dz * dz > 1.05 * 1.05 || Math.abs(r.L.y - 0.9 - (d.y || 0)) > 0.8) continue; if (r.parcel.brokeT > 0) continue; const w = r.word; if (d.order && (w.adj !== d.order || w.lv < 2)) { if ((r.noT ?? -9) < this.t - 1.1) { r.noT = this.t; const b = Math.sin(d.ry + s.yaw), c = Math.cos(d.ry + s.yaw); r.shoveT = 0.25; r.body.setLinvel({ x: -b * 3.4, y: 2.4, z: -c * 3.4 }, true); d.noT = this.t; this.emit({ t: 'wrong', p: r.idx, door: d.i, adj: d.order, pos: r.pos.clone() }); } continue; } this.finish(r, d); return; }
  }
  floorY(x, z) { return this.land.at(x, z); }
  _take(r, adj, from, o) { r.hand = adj; r.pickCd = 0.3; r.stats.got++; this.emit({ t: 'take', p: r.idx, adj, from, pos: r.pos.clone(), ...o }); }

  // ── 말딱지 ──
  // 던지기: 노린 사람 쪽으로 휘어 날아간다. 녹아 있는 사람 위로는 그냥 지나간다
  fling(r, adj, to) { const s = Math.sin(r.yaw), c = Math.cos(r.yaw), p = V(r.pos.x + s * 0.5, r.pos.y + 0.35, r.pos.z + c * 0.5), v = to ? V(to.pos.x + to.vel.x * 0.25 - p.x, to.pos.y + 0.2 - p.y, to.pos.z + to.vel.z * 0.25 - p.z).normalize().multiplyScalar(16.5) : V(s * 15, 1.2, c * 15); if (to) { v.x += r.vel.x * 0.4; v.z += r.vel.z * 0.4; v.y += 0.8; } const f = { id: this.flyId++, adj, from: r, to, p, v, t: 0, lie: false, dead: false, spin: 0 }; this.fliers.push(f); this.emit({ t: 'fling', p: r.idx, to: to?.idx ?? -1, adj, id: f.id, pos: p.clone() }); return f; }
  _fly() {
    for (const s of this.course.segs) if (s.tiles) for (const t of s.tiles) if (!t.on && this.t > t.t) { t.on = true; t.born = this.t; }
    for (const f of this.fliers) {
      f.t += DT; if (f.lie) { if (f.t > 7) f.dead = true; continue; } f.spin += DT * 19;
      if (f.to && f.t < 0.9 && f.to.state !== 'done' && f.to.state !== 'splash') { const dx = f.to.pos.x + f.to.vel.x * 0.05 - f.p.x, dy = f.to.pos.y + 0.2 - f.p.y, dz = f.to.pos.z + f.to.vel.z * 0.05 - f.p.z, d = Math.hypot(dx, dy, dz) || 1, sp = 17.5, k = f.to.melted ? 0.0 : 0.16; f.v.x += (dx / d * sp - f.v.x) * k; f.v.y += (dy / d * sp - f.v.y) * k; f.v.z += (dz / d * sp - f.v.z) * k; } else f.v.y -= 13 * DT;
      const L = f.v.length(), h = this.world.castRay(new this.RP.Ray(f.p, { x: f.v.x / L, y: f.v.y / L, z: f.v.z / L }), L * DT + 0.12, true, undefined, GR.wallray); if (h) { f.v.set(-f.v.x * 0.12, 0, -f.v.z * 0.12); const g = this.groundBelow(f.p.x + f.v.x * 0.1, f.p.y + 0.3, f.p.z + f.v.z * 0.1, 6); if (g && f.p.y - g.y < 0.5) { f.p.y = g.y; f.lie = true; f.t = 0; this.emit({ t: 'drop', id: f.id, adj: f.adj, pos: f.p.clone() }); } else f.v.y = -4; f.to = null; continue; }
      f.p.addScaledVector(f.v, DT); if (f.t > 3 || f.p.y < this.floorY(f.p.x, f.p.z) - 1) { f.dead = true; continue; }
      for (const o of this.runners) { if (o === f.from || o.out || o.state === 'done' || o.state === 'splash' || o.safe > 0 || o.guard > 0) continue; const dx = o.pos.x - f.p.x, dz = o.pos.z - f.p.z; if (dx * dx + dz * dz > 0.5) continue; const dy = f.p.y - o.pos.y; if (o.melted || o.state === 'flat' ? dy > -0.45 : dy < -1 || dy > 1.0) { if (o === f.to && !f.miss) { f.miss = true; this.emit({ t: 'dodge', p: o.idx, by: f.from.idx, pos: o.pos.clone() }); } continue; }
        f.dead = true; f.from.stats.hit++; o.guard = 3.4; o.stick(f.adj, f.from, 'throw'); if (o.state === 'run') { o.stagger(0.2); o.shoveT = 0.16; const q = Math.hypot(f.v.x, f.v.z) || 1; o.body.setLinvel({ x: o.vel.x * 0.8 + f.v.x / q * 1.8, y: Math.max(o.vel.y, 2.0), z: o.vel.z * 0.8 + f.v.z / q * 1.8 }, true); } break; }
    }
    for (let i = this.fliers.length - 1; i >= 0; i--) if (this.fliers[i].dead) this.fliers.splice(i, 1);
  }
  // 바람: 실외기 앞에 서 있으면 난간 없는 쪽으로 밀린다
  _air() { for (const r of this.runners) { let wx = 0, wz = 0; if (!r.out && r.state !== 'done') for (let k = Math.max(0, r.L.i - 1); k <= Math.min(this.course.segs.length - 1, r.L.i + 1); k++) { const s = this.course.segs[k]; if (!s.fans) continue; for (const f of s.fans) { const on = f.b.st.on; if (on < 0.02) continue; s.toLocal(r.pos, _loc); const e = Math.abs(_loc.z - f.z); if (e > f.hl + 0.5 || _loc.y < -1.4) continue; const d = (f.e > 0 ? s.W / 2 - _loc.x : _loc.x + s.W / 2), shade = _loc.x * f.e < -0.5 && _loc.x * f.e > -4.2 && e < 0.7 ? 0.15 : 1, q = on * f.v * clamp(1.15 - d * 0.03, 0.6, 1.1) * clamp((f.hl + 0.5 - e) / 0.5, 0, 1) * shade; wx += -f.e * q * Math.cos(s.yaw); wz += f.e * q * Math.sin(s.yaw); } } r.wind.set(wx, 0, wz); const w = Math.hypot(wx, wz); if (w > 2 && !r.gusty && r.state === 'run') { r.gusty = true; this.emit({ t: 'gust', p: r.idx, pos: r.pos.clone() }); } if (w < 0.5) r.gusty = false; r.windT = w > 1 ? 0.6 : Math.max(0, (r.windT || 0) - DT); } }

  // 배달 끝: 그 문의 불이 꺼진다
  finish(r, d, how = 'door') {
    if (r.place || this.done.length >= this.quota) return; if (!d) d = this.doors.find((q) => q.on); if (!d) return; d.on = false; d.by = r.idx; d.t = this.t; r.door = d; r.place = this.done.length + 1; r.time = this.runT; r.how = how; r.won = { ...r.word }; this.done.push(r); this.emit({ t: 'finish', p: r.idx, place: r.place, time: r.time, how, door: d.i, left: this.quota - this.done.length, pos: r.pos.clone() }); if (r.state !== 'run') r._up(); r.tilt.identity(); r.state = 'done'; r.stateT = 0; r.melted = false; r._tall(true); r.hand = null; r.col.setCollisionGroups(GR.ghost); r.stun = 0; r.wind.set(0, 0, 0);
    if (this.done.length >= this.quota) this.setPhase('over');
  }
  // 시상식: 우승자는 문 앞 평상 위, 나머지는 옆에 둘러선다
  ceremony() {
    const g = this.course.goal, w = this.done[0]; if (!g.stand || !w) return null; g.podium.st.on = 1; this.fliers.length = 0; this.step([]); this.ev.length = 0; const L = this.runners.filter((r) => r !== w && !r.out).sort((a, b) => b.best - a.best), [x0, y0, z0] = g.stand; const seat = [[4.2, 0.4], [-1.9, 0.5], [5.2, -0.1], [-3.0, 0.1], [6.2, -0.8], [-4.1, -0.6]]; // 단상 옆 두 자리는 배달한 물건과 집주인 몫
    for (const r of [w, ...L]) { const k = L.indexOf(r); if (r.tag) r.peel('end'); if (k >= seat.length) { r.out = true; r.body.setTranslation({ x: 0, y: -50 - k * 3, z: 0 }, true); r.body.setGravityScale(0, true); r.body.setLinvel({ x: 0, y: 0, z: 0 }, true); continue; } const [x, y, z] = k < 0 ? [x0, y0 + 0.95, z0] : [x0 + seat[k][0], y0 + 0.05, z0 + seat[k][1]]; r.put(g.toWorld(x, y, z), g.yaw + Math.PI); r.body.setGravityScale(1, true); r.col.setCollisionGroups(GR.ghost); r.state = 'done'; r.stand = true; r.settled = true; r.cheer = true; r.hand = null; r.gave = true; /* 물건은 문 앞에 놓였다 */ } this.ev.length = 0; return w;
  }
  // 배달을 마친 사람은 제 문 옆에 비켜서서 응원한다
  _cheer(r) { const I = r.input, g = this.course.goal; I.act = I.melt = I.put = false; if (r.stand) { I.x = I.z = 0; r.yaw = g.yaw + Math.PI; I.jump = r.place !== 1 && Math.sin(this.t * 3.1 + r.idx * 2.1) > 0.9; return; } const d = r.door; I.x = I.z = 0; I.jump = false; if (!d) return; r.gave = r.stateT > 0.75; r.cheer = r.stateT > 1.1; if (r.stateT < 1.1) { const f = this.course.goal.toWorld(d.x - Math.sin(d.ry) * 1.32, d.y || 0, d.z - Math.cos(d.ry) * 1.32, r._ft ||= r.pos.clone()), dx = f.x - r.pos.x, dz = f.z - r.pos.z, l = Math.hypot(dx, dz); if (l > 0.12) { const k = Math.min(1, l * 1.6) / l; I.x = dx * k; I.z = dz * k; } /* 집주인과 겹치지 않게 문 앞 한 걸음에 선다 */ let e = d.ry + g.yaw - r.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); r.yaw += e * 0.2; return; }
    /* 건넨 뒤에는 도장 찍힌 문이 보이게 모서리 쪽(sd)으로 비켜서 기뻐한다 */ const tx = d.x - Math.sin(d.ry) * 1.2 - Math.cos(d.ry) * 1.45 * d.sd, tz = d.z - Math.cos(d.ry) * 1.2 + Math.sin(d.ry) * 1.45 * d.sd, dx = tx - r.L.x, dz = tz - r.L.z, q = Math.hypot(dx, dz); if (q > 0.3 && !r.settled) { const w = Math.min(0.75, q * 0.9) / q, c = Math.cos(g.yaw), s = Math.sin(g.yaw); I.x = (c * dx + s * dz) * w; I.z = (-s * dx + c * dz) * w; } else { r.settled = true; let e = d.ry + g.yaw + Math.PI - r.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); r.yaw += e * 0.12; I.jump = Math.sin(this.t * 3.4 + r.idx * 1.7) > 0.9; } }
  _back(r) { const s = this.course.segs[r.cp] || this.course.start, k = (r.idx * 7 + r.falls * 3) % 5 - 2; const q = r.mid && r.mid.i > r.cp ? this.course.segs[r.mid.i] : null, p = q ? q.toWorld(r.mid.m[0] + k * 0.4, r.mid.m[1], r.mid.m[2]) : s.cp ? s.toWorld(k * 1.1, 0, s.cp.z + (r.idx % 2 ? 0.6 : -0.6)) : s.toWorld(k * 2, 0, 17 + (r.idx % 3)); p.y += 2.2; r.body.setGravityScale(1, true); r.put(p, q ? q.yaw : s.yaw + (s.turn || 0)); r.safe = 0.9; this.course.locate(r.pos, q ? r.mid.i : r.cp, r.L); r.parcel.t = 0; this.emit({ t: 'back', p: r.idx, pos: p.clone() }); }

  _rank() { const L = this.runners.filter((r) => !r.out); L.sort((a, b) => (a.place || 99) - (b.place || 99) || b.L.s - a.L.s); L.forEach((r, i) => { r.rank = i + 1; }); this.leader = L.find((r) => !r.place) || L[0]; if (this.runT > this.limit) { this.emit({ t: 'timeup' }); for (const r of L) if (this.phase === 'go' && !r.place) this.finish(r, null, 'time'); } }
}
const P_R = 0.34; void Quaternion; void topAt; void _p; void KO;
