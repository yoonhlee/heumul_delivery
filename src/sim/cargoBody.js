// 뽑힌 물건의 몸을 물리 세계에 만들고, 형용사의 성질을 매 순간 적용한다.
import { CARGO, GLASS_PROFILE } from './cargo.js';
import { GR } from './groups.js';
import { laws } from './laws.js';
import { Vector3, Quaternion, Matrix3, clamp, quatToRotVec, V } from './mathx.js';

export const GRAV = 18;
const _q = new Quaternion(), _q2 = new Quaternion(), _qr = new Quaternion(), _v = V(), _v2 = V(), _v3 = V(), _u = V();

const eulerQ = (r) => {
  const q = new Quaternion(), a = new Quaternion();
  q.setFromAxisAngle(V(0, 0, 1), r[2]); a.setFromAxisAngle(V(0, 1, 0), r[1]); q.multiply(a);
  a.setFromAxisAngle(V(1, 0, 0), r[0]); return q.multiply(a);
};

export class CargoBody {
  constructor(R, world, combo, pos, yaw) {
    this.R = R; this.world = world; this.combo = combo;
    const def = this.def = CARGO[combo.noun.id];
    const L = this.law = laws(combo), s = combo.s, adj = combo.adj.id; // 모든 성질의 숫자는 laws.js에서 온다
    this.adj = adj; this.s = s;
    this.mass = L.mass;
    this.frag = L.frag; this.tough = L.tough; this.friction = L.mu; this.restitution = L.rest;
    // 둥둥: 뜬다. 부사가 약해도 반드시 하늘로 간다
    this.lift = L.rise; this.gScale = L.rise > 0 ? 0 : 1; this.freeT = 0; this.over = 0;
    // 팔딱: 주기와 튀는 힘
    if (adj === 'flopping') { this.flopT = L.flopT; this.flopV = L.flopV; this.flopWind = Math.min(0.4, this.flopT * 0.42); this.flopClock = 0; this.flopN = 0; this.slackT = 0; }
    this.bounceV = L.bounceV || 0; this.bounceLeft = 1; this.slosh = { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0 }; this.tossT = 0; // 출렁
    this.parts = []; this.colOwner = new Map();
    this.held = 0; this.calm = 0; this.tied = this.lift > 0; this.anchor = null; // 뜨는 물건은 처음 잡을 때까지 추에 묶여 있다
    this.squash = 0;
    this._build(pos, yaw);
  }

  _collider(part, c, rel) {
    const { R, world } = this; let d;
    if (c.k === 'cap') { d = R.ColliderDesc.capsule(c.half, c.r); if (c.axis === 'z') d.setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }); if (c.axis === 'x') d.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }); }
    else if (c.k === 'ball') d = R.ColliderDesc.ball(c.r);
    else if (c.k === 'box') d = R.ColliderDesc.roundCuboid(c.h[0] - c.r, c.h[1] - c.r, c.h[2] - c.r, c.r);
    else if (c.k === 'cyl') d = R.ColliderDesc.cylinder(c.half, c.r);
    else if (c.k === 'hull') {
      const pts = [];
      for (let i = c.from; i < GLASS_PROFILE.length; i++) for (let a = 0; a < 14; a++) { const t = a / 14 * Math.PI * 2, [r, y] = GLASS_PROFILE[i]; pts.push(Math.cos(t) * r, y, Math.sin(t) * r); }
      d = R.ColliderDesc.convexHull(new Float32Array(pts));
    }
    const p = c.c || [0, 0, 0];
    d.setTranslation(p[0], p[1], p[2]).setDensity(0).setCollisionGroups(GR.cargo).setFriction(this.friction).setRestitution(this.restitution);
    d.setFrictionCombineRule(R.CoefficientCombineRule.Min).setRestitutionCombineRule(R.CoefficientCombineRule.Max);
    d.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(1);
    const col = world.createCollider(d, part.body);
    this.colOwner.set(col.handle, { part, grip: c.grip ?? 1, door: rel ?? null });
    part.cols.push({ col, grip: c.grip ?? 1, door: rel ?? null });
    return col;
  }

  _massProps(part, m) {
    const [bx, by, bz] = part.box;
    const k = 1.25 * m / 12;
    part.m = m;
    part.I = V(k * (by * by + bz * bz), k * (bx * bx + bz * bz), k * (bx * bx + by * by));
    // 관절이 안 떨리게 가는 가지의 관성은 조금 부풀린다
    const lo = Math.max(part.I.x, part.I.y, part.I.z) * 0.35;
    part.I.set(Math.max(part.I.x, lo), Math.max(part.I.y, lo), Math.max(part.I.z, lo));
    part.body.setAdditionalMassProperties(m, part.com, part.I, { x: 0, y: 0, z: 0, w: 1 }, true);
  }

  _build(pos, yaw) {
    const { R, world, def } = this;
    const mk = (p, q) => world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinearDamping(0.05).setAngularDamping(def === CARGO.glass ? 0.9 : 0.6).setCcdEnabled(true).setCanSleep(false).setGravityScale(this.gScale));
    const q0 = new Quaternion().setFromAxisAngle(V(0, 1, 0), yaw);
    const root = { body: mk(pos, q0), cols: [], com: V(...def.root.com), box: def.root.box, frac: def.root.m, name: 'root' };
    for (const c of def.root.cols) this._collider(root, c);
    this._massProps(root, this.mass * root.frac);
    this.root = root; this.parts.push(root);
    this.limbs = def.limbs.map((l) => {
      const parent = l.parent < 0 ? { part: root, p: pos.clone(), q: q0 } : this._tmp[l.parent];
      const q = parent.q.clone().multiply(eulerQ(l.rest));
      const p = V(...l.at).applyQuaternion(parent.q).add(parent.p);
      const along = l.dir === 'z-' ? V(0, 0, -l.len / 2) : V(0, l.len / 2, 0), th = 0.34;
      const box = l.dir === 'z-' ? [th, th, l.len] : [th, Math.abs(l.len), th];
      const part = { body: mk(p, q), cols: [], com: along, box, frac: l.m, name: l.name, def: l, rest: eulerQ(l.rest), parent: parent.part };
      for (const c of l.cols) this._collider(part, c);
      this._massProps(part, this.mass * l.m);
      const jd = R.JointData.spherical({ x: l.at[0], y: l.at[1], z: l.at[2] }, { x: 0, y: 0, z: 0 });
      part.joint = world.createImpulseJoint(jd, parent.part.body, part.body, true);
      part.joint.setContactsEnabled(false);
      this.parts.push(part);
      (this._tmp ||= []).push({ part, p, q });
      return part;
    });
    // 가지 끝까지의 관성 합 (관절 스프링용)
    for (let i = this.limbs.length - 1; i >= 0; i--) {
      const l = this.limbs[i]; let I = l.m * l.com.lengthSq() * 1.33 + 0.02 * l.m;
      this.limbs.forEach((k) => { if (k.parent === l) I += k.chainI + k.chainM * (l.def.len ** 2) * 1.6; });
      l.chainI = I; l.chainM = l.m + this.limbs.filter((k) => k.parent === l).reduce((a, k) => a + k.chainM, 0);
    }
    this._tmp = null;
    this.doors = (def.doors || []).map((d) => {
      const door = { ...d, a: 0, w: 0, blocked: 0, hitCd: 0 };
      door.collider = this._collider(root, { ...d.col, c: [0, 0, 0] }, door);
      this._placeDoor(door);
      return door;
    });
  }

  _placeDoor(d) {
    const ang = d.side * d.a, c = Math.cos(ang), s = Math.sin(ang), [x, y, z] = d.col.c;
    d.collider.setTranslationWrtParent({ x: d.hinge[0] + x * c + z * s, y, z: d.hinge[2] - x * s + z * c });
    d.collider.setRotationWrtParent({ x: 0, y: Math.sin(ang / 2), z: 0, w: Math.cos(ang / 2) });
  }

  // 잡은 자리의 기준 좌표계 (문짝이면 문짝을 따라간다)
  toLocal(owner, p, out) {
    const b = owner.part.body, t = b.translation(), r = b.rotation();
    out.set(p.x - t.x, p.y - t.y, p.z - t.z).applyQuaternion(_q.set(r.x, r.y, r.z, r.w).invert());
    if (owner.door) { const d = owner.door, a = -d.side * d.a, c = Math.cos(a), s = Math.sin(a), x = out.x - d.hinge[0], z = out.z - d.hinge[2]; out.x = x * c + z * s; out.z = -x * s + z * c; }
    return out;
  }
  toWorld(owner, l, out) {
    out.copy(l);
    if (owner.door) { const d = owner.door, a = d.side * d.a, c = Math.cos(a), s = Math.sin(a), { x, z } = out; out.x = d.hinge[0] + x * c + z * s; out.z = d.hinge[2] - x * s + z * c; }
    const b = owner.part.body, t = b.translation(), r = b.rotation();
    return out.applyQuaternion(_q.set(r.x, r.y, r.z, r.w)).add(t);
  }

  center(out) { const c = this.root.body.worldCom(); return out.set(c.x, c.y, c.z); }
  up(out) { const r = this.root.body.rotation(); return out.set(0, 1, 0).applyQuaternion(_q.set(r.x, r.y, r.z, r.w)); }

  // 가장 아래 점의 높이
  lowY() { let y = 1e9; for (const p of this.parts) for (const { col } of p.cols) { const a = col.translation(), q = col.projectPoint({ x: a.x, y: a.y - 60, z: a.z }, true); if (q) y = Math.min(y, q.point.y); } return y; }
  highY() { let y = -1e9; for (const p of this.parts) for (const { col } of p.cols) { const a = col.translation(), q = col.projectPoint({ x: a.x, y: a.y + 60, z: a.z }, true); if (q) y = Math.max(y, q.point.y); } return y; }
  // 가운데에서 dir 쪽 겉까지의 거리 (수평)
  extent(dir) { const r = this.root.body.rotation(), [hx, hz] = this.def.half; _v.set(dir.x, 0, dir.z).applyQuaternion(_q.set(r.x, r.y, r.z, r.w).invert()); const l = Math.hypot(_v.x, _v.z) || 1; return this.def === CARGO.cake || this.def === CARGO.glass ? hx : Math.min((Math.abs(_v.x) * hx + Math.abs(_v.z) * hz) / l, Math.hypot(hx, hz)); }

  substep(dt, nHeld, emit) {
    const { limbs } = this;
    this.held = nHeld;
    // 흐물 가지: 쉬는 자세로 돌아가려는 약한 스프링 (암시적 적분이라 안 튄다)
    for (const l of limbs) {
      const pr = l.parent.body.rotation(), cr = l.body.rotation();
      _q.set(pr.x, pr.y, pr.z, pr.w); _q2.set(cr.x, cr.y, cr.z, cr.w);
      _qr.copy(_q).multiply(l.rest);
      _qr.invert().premultiply(_q2); // child * target^-1 (월드 오차)
      quatToRotVec(_qr, _v);
      const wc = l.body.angvel(), wp = l.parent.body.angvel();
      const w = l.def.w, z = l.def.z, den = 1 / (1 + 2 * z * w * dt + w * w * dt * dt);
      _v2.set(
        -(w * w * _v.x + 2 * z * w * (wc.x - wp.x)) * dt * den,
        -(w * w * _v.y + 2 * z * w * (wc.y - wp.y)) * dt * den,
        -(w * w * _v.z + 2 * z * w * (wc.z - wp.z)) * dt * den,
      );
      // 비틀림(긴 축)과 꺾임은 관성이 크게 달라서 따로 준다
      if (l.def.dir === 'z-') _u.set(0, 0, 1); else _u.set(0, 1, 0);
      _u.applyQuaternion(_q2); const tw = _v2.dot(_u), It = l.def.dir === 'z-' ? l.I.z : l.I.y;
      _v2.multiplyScalar(l.chainI * 0.5).addScaledVector(_u, tw * (Math.min(It * 0.5, l.chainI * 0.5) - l.chainI * 0.5));
      const lim = l.chainI * 40 * dt * 6; if (_v2.length() > lim) _v2.setLength(lim);
      l.body.applyTorqueImpulse(_v2, true);
      _v2.negate(); l.parent.body.applyTorqueImpulse(_v2, true);
    }
    // 등장할 때는 똑바로, 너무 세지 않게 내려온다
    if (!this.active) {
      this.up(_u); const av = this.root.body.angvel();
      _v.set(0, 1, 0).cross(_u).multiplyScalar(-60 * dt); _v.x -= av.x * 9 * dt; _v.z -= av.z * 9 * dt; _v.y = -av.y * 3 * dt;
      const I = Math.max(this.root.I.x, this.root.I.z) * (this.limbs.length ? 2.2 : 1); this.root.body.applyTorqueImpulse(_v.multiplyScalar(I), true);
      for (const p of this.parts) { const v = p.body.linvel(); if (v.y < -8.5) p.body.applyImpulse({ x: 0, y: (-8.5 - v.y) * p.m * 0.4, z: 0 }, true); }
    }
    // 둥둥
    if (this.adj === 'floaty') {
      if (this.gust && (nHeld || (this.gust.t -= dt) <= 0)) this.gust = null;
      if (nHeld || this.tied) this.freeT = 0; else this.freeT += dt;
      // 놓치면 잠깐 머뭇거리다 제 속도로 오른다. 채가 닿지 않을 만큼 올라가면 훌쩍 가 버린다
      const vT = this.lift * (0.3 + 0.7 * clamp(this.freeT / 1.25, 0, 1)) + this.over * 3, reel = this.reeling > 0; this.reeling = Math.max(0, (this.reeling || 0) - dt); this.holdK = nHeld && !reel ? Math.min(1, (this.holdK || 0) + dt * 5) : 0; const hold = nHeld ? this.liftForce(nHeld) * this.holdK : 0;
      // 팔이나 꼬리를 잡힌 채 몸통이 머리 위로 떠오르면 풍선처럼 그 높이에 머문다 (손이 빠지지 않게)
      const ease = nHeld && this.limbs.length ? 1 - 1.3 * clamp((this.root.body.worldCom().y - (this.handY ?? 1e9) - 0.35) / 0.6, 0, 1) : 1;
      const A = this.anchor, rt = this.root.body.translation(), tether = this.tied && A && rt.y < A.y + A.len + 0.7;
      for (const p of this.parts) {
        const pv = p.body.linvel(); let ax = -pv.x * 0.25, az = -pv.z * 0.25, ay;
        if (tether) { ay = clamp((A.y + A.len - rt.y) * 26 - pv.y * 5.5, -20, 40); ax = (A.x - rt.x) * 5 - pv.x * 1.6; az = (A.z - rt.z) * 5 - pv.z * 1.6; } // 추에 묶인 풍선
        else if (this.tied) ay = clamp((-3.4 - pv.y) * 6, -14, 30); // 추에 끌려 둥실둥실 내려온다
        else if (nHeld) ay = hold * ease / this.mass - pv.y * 1.1;
        else { ay = clamp((vT - pv.y) * 2.6, -6, 9); ax = -pv.x * 0.7; az = -pv.z * 0.7; if (this.gust) { ax = (this.gust.x - pv.x) * 3; az = (this.gust.z - pv.z) * 3; } }
        p.body.applyImpulse({ x: ax * p.m * dt, y: ay * p.m * dt, z: az * p.m * dt }, true);
      }
      // 띄우는 힘이 머리 쪽에 걸린 풍선처럼 천천히 똑바로 서려고 한다
      this.up(_u); _v.set(0, 1, 0).cross(_u).multiplyScalar(-(this.root.I.x * 3.0 + (this.tied ? this.root.I.x * 9 : nHeld ? hold * 0.95 : this.mass * 2.4)) * dt);
      const w = this.root.body.angvel(), k = this.root.I.x * 2.5 * dt; _v.x -= w.x * k; _v.z -= w.z * k; if (!nHeld) _v.y -= w.y * k * 0.3;
      this.root.body.applyTorqueImpulse(_v, true);
    }
    // 팔딱
    if (this.adj === 'flopping' && this.active) {
      this.flopClock += dt;
      const t = this.flopClock, T = this.flopT, wind = this.flopWind;
      this.squash = t > T - wind ? (t - (T - wind)) / wind : Math.max(0, this.squash - dt * 9);
      if (t > T - wind && !this._winding) { this._winding = true; emit({ t: 'flopWind' }); }
      if (t >= T) {
        this.flopClock -= T; this._winding = false; this.flopN++;
        const n = this.flopN, v = this.flopV * (nHeld ? 0.92 : 1);
        const a = n * 2.399963, h = (nHeld ? 0.35 : 0.2) * v; // 같은 순서로 도는 방향. 놓쳤을 때는 거의 제자리에서 튀어 다시 잡을 틈을 준다
        for (const p of this.parts) p.body.applyImpulse({ x: Math.cos(a) * h * p.m, y: v * p.m, z: Math.sin(a) * h * p.m }, true);
        const I = this.root.I;
        this.root.body.applyTorqueImpulse({ x: Math.sin(a) * I.x * v * 0.32, y: (n % 2 ? 1 : -1) * I.y * v * 0.42, z: -Math.cos(a) * I.z * v * 0.32 }, true);
        this.calm = Math.min(0.7, T); this.flopKick = 1; this.slackT = nHeld ? 0.13 : 0; this.flopDir = { x: Math.cos(a), z: Math.sin(a) };
        emit({ t: 'flop', v });
      }
    }
    this.calm = Math.max(0, this.calm - dt); this.slackT = Math.max(0, (this.slackT || 0) - dt); this.tossT = Math.max(0, this.tossT - dt);
    // 냉장고 문
    for (const d of this.doors) this._door(d, dt, emit);
    // 놓아둔 물건이 혼자 까딱거리지 않게 잔움직임만 재운다
    if (!nHeld && this.adj !== 'flopping' && !this.lift) { const b = this.root.body, v = b.linvel(), w = b.angvel(); if (Math.hypot(v.x, v.y, v.z) < 0.5 && Math.hypot(w.x, w.y, w.z) < 1.1) { const k = Math.exp(-dt * 6); b.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true); } }
    // 너무 빨라지지 않게
    for (const p of this.parts) {
      const v = p.body.linvel(), sp = Math.hypot(v.x, v.y, v.z);
      if (sp > 16) p.body.setLinvel({ x: v.x * 16 / sp, y: v.y * 16 / sp, z: v.z * 16 / sp }, true);
      const w = p.body.angvel(), sw = Math.hypot(w.x, w.y, w.z);
      if (sw > 11) p.body.setAngvel({ x: w.x * 11 / sw, y: w.y * 11 / sw, z: w.z * 11 / sw }, true);
    }
  }

  // 든 손을 위로 끄는 힘(N): 든 사람 몸무게 기준. 둘이면 땅에 붙들 수 있지만 혼자면 발이 떠서 대롱대롱 매달린다 (hang: 매달린 높이)
  liftForce(nHeld) { const PW = 50 * GRAV; return nHeld > 1 ? Math.min(PW * this.law.tug * 1.5, 0.84 * PW * nHeld) : PW * (1.16 + 0.1 * this.law.feel - 0.32 * clamp((this.hang ?? 0) / (0.35 + 0.75 * this.law.feel), 0, 1.6)); }

  _door(d, dt, emit) {
    const r = this.root.body.rotation(); _q.set(r.x, r.y, r.z, r.w).invert();
    const v = this.root.body.linvel(), pv = d._pv || v;
    _v.set(-(v.x - pv.x) / dt, -(v.y - pv.y) / dt - GRAV, -(v.z - pv.z) / dt); d._pv = v;
    if (_v.length() > 60) _v.setLength(60);
    _v.applyQuaternion(_q);
    const c = Math.cos(d.a), s = Math.sin(d.a);
    d.hitCd = Math.max(0, d.hitCd - dt); d.blocked = Math.max(0, d.blocked - dt);
    d.g = (d.g ?? 0) + (_v.z - (d.g ?? 0)) * Math.min(1, dt * 22);
    if (this.bound && !d.gripped) { d.a = Math.max(0, d.a - dt * 7); d.w = 0; return; }
    if (d.a <= 0 && d.w <= 0) {
      if (d.g > GRAV * 0.42 && !d.blocked && this.touched && !d.gripped) { d.w = 1.2; emit({ t: 'doorOpen' }); } else { d.a = 0; d.w = 0; return; }
    }
    const acc = (_v.x * d.side * s + _v.z * c) * 1.5 / 0.74;
    d.w += acc * dt; d.w *= 1 - 1.1 * dt; d.w = clamp(d.w, -9, 9); if (d.gripped) { d.w -= d.a * 90 * dt; d.w *= 1 - Math.min(1, 9 * dt); } // 문짝을 쥔 손이 문을 눌러 닫는다
    if (d.blocked && d.w > 0) d.w = 0;
    d.a += d.w * dt;
    if (d.a > 1.95) { d.a = 1.95; d.w *= -0.3; }
    if (d.a <= 0) { d.a = 0; if (d.w < -1.5) emit({ t: 'doorSlam', v: -d.w }); d.w = d.w < -3 ? -d.w * 0.22 : 0; }
    this._placeDoor(d);
  }

  // 한 점에 스프링처럼 매달린 손. 암시적이라 가벼운 가지를 잡아도 안정적이다. 가한 충격량을 돌려준다.
  pullPoint(part, P, T, vT, mShare, w, z, lim, dt, out) {
    const b = part.body, m = part.m, com = b.worldCom(), lv = b.linvel(), av = b.angvel(), br = b.rotation();
    const q = _q.set(br.x, br.y, br.z, br.w), qi = _q2.copy(q).invert();
    const r = _v3.set(P.x - com.x, P.y - com.y, P.z - com.z);
    const k = mShare * w * w, c = 2 * mShare * z * w, g = 1 / (dt * (c + dt * k)), beta = dt * k * g;
    const M = pullPoint_M, e = M.elements;
    for (let i = 0; i < 3; i++) {
      _v.set(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
      _v2.copy(r).cross(_v).applyQuaternion(qi); _v2.x /= part.I.x; _v2.y /= part.I.y; _v2.z /= part.I.z;
      _v2.applyQuaternion(q).cross(r);
      e[i * 3] = _v2.x + (i === 0 ? 1 / m + g : 0); e[i * 3 + 1] = _v2.y + (i === 1 ? 1 / m + g : 0); e[i * 3 + 2] = _v2.z + (i === 2 ? 1 / m + g : 0);
    }
    M.invert();
    _v.set(av.x, av.y, av.z).cross(r);
    out.set(
      -(lv.x + _v.x - vT.x + (P.x - T.x) * beta), -(lv.y + _v.y - vT.y + (P.y - T.y) * beta), -(lv.z + _v.z - vT.z + (P.z - T.z) * beta),
    ).applyMatrix3(M);
    const h = Math.hypot(out.x, out.z), hm = lim.h * dt; if (h > hm) { out.x *= hm / h; out.z *= hm / h; }
    out.y = clamp(out.y, -lim.down * dt, lim.up * dt);
    b.applyImpulseAtPoint(out, P, true);
    return out;
  }

  removeFrom(world) { for (const p of this.parts) world.removeRigidBody(p.body); this.parts.length = 0; }
}
const pullPoint_M = new Matrix3();
