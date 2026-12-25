// 흐물이. 다리는 믿을 수 있고 팔은 고무줄이다.
import { GR } from './groups.js';
import { Vector3, Quaternion, clamp, wrapPi, V } from './mathx.js';
import { GRAV } from './cargoBody.js';
import { begin, handDrop, gripOffset } from './carry.js';

export const P = {
  mass: 50, r: 0.34, half: 0.26, ride: 0.3,
  walk: 3.35, jumpV: 4.75, jumpCarryV: 3.75,
  cap: 62 * GRAV,           // 한 명이 들 수 있는 힘
  reach: 0.62,              // 잡은 손이 놓이는 앞쪽 거리
  armMax: 1.42, armSnap: 2.35, slipTime: 0.5,
};
const _a = V(), _b = V(), _c = V(), _t = V(), _f = V(), _s = V(), _vt = V(), _j = V(), _h = V(), _q = new Quaternion(), _q2 = new Quaternion();
const UP = V(0, 1, 0);

export class Player {
  constructor(R, world, idx, spawn) {
    this.R = R; this.world = world; this.idx = idx;
    this.body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(spawn.x, spawn.y + 0.9, spawn.z).lockRotations().setCanSleep(false).setLinearDamping(0).setAngularDamping(1.2).setCcdEnabled(true));
    this.col = world.createCollider(R.ColliderDesc.capsule(P.half, P.r).setMass(P.mass).setFriction(0).setRestitution(0).setFrictionCombineRule(R.CoefficientCombineRule.Min).setCollisionGroups(GR.player), this.body);
    this.yaw = spawn.yaw; this.input = { x: 0, z: 0, jump: false, grab: false };
    this.pos = V(spawn.x, spawn.y + 0.9, spawn.z); this.vel = V();
    this.grounded = true; this.groundY = spawn.y; this.groundN = V(0, 1, 0); this.air = 0; this.jumpBuf = 0; this.jumpCd = 0;
    this.state = 'walk'; this.stateT = 0;
    this.tilt = new Quaternion(); this.grips = null; this.grabCd = 0;
    this.stretch = 0; this.stretchT = 0; this.jamT = 0; this.heaveT = 0; this.heaveSide = 1; this.heave = 0; this.hangT = 0;
    this.checkpoint = 0; this.maxSection = 0; this.slips = 0; this.holdTime = 0; this.speedK = 1;
    this.groundVel = V(); this.leverHold = false; this.stepPhase = 0; this.lastJumpPress = false;
    this.load = 0; this.hoverK = 0; this.impactFall = 0; this.power = 1; this.weak = false; this.numb = false; this.restT = 9; this.lower = undefined;
  }

  get holding() { return !!this.grips; }

  teleport(sp) {
    this.body.setTranslation({ x: sp.x, y: sp.y + 0.9, z: sp.z }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); this.body.lockRotations(true, true);
    this.yaw = sp.yaw; this.pos.set(sp.x, sp.y + 0.9, sp.z); this.vel.set(0, 0, 0); this.state = 'walk'; this.stateT = 0; this.tilt.identity();
    this.grounded = true; this.stretch = 0; this.stretchT = 0; this.col.setCollisionGroups(GR.player); this.jumpBuf = 0; this.teleported = true;
  }

  knock(vx, vy, vz, game) {
    if (this.state !== 'walk') return false;
    game.release(this, 'fall');
    this.state = 'down'; this.stateT = 0;
    const b = this.body, v = b.linvel();
    b.lockRotations(false, true); b.setEnabledRotations(true, true, true, true);
    b.setLinvel({ x: v.x * 0.5 + vx, y: Math.max(v.y, 0) + vy, z: v.z * 0.5 + vz }, true);
    const h = Math.hypot(vx, vz), dx = h > 0.3 ? vx / h : Math.sin(this.yaw), dz = h > 0.3 ? vz / h : Math.cos(this.yaw);
    b.setAngvel({ x: dz * 7.5, y: 0, z: -dx * 7.5 }, true);
    this.col.setFriction(0.8);
    return true;
  }

  flatten(dur) { this.body.lockRotations(true, true); this.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); this.tilt.identity(); this.state = 'flat'; this.stateT = 0; this.flatT = dur; this.stretch = 0; this.jumpBuf = 0; this.col.setFriction(0); this.col.setCollisionGroups(GR.playerFlat); }

  _probeGround() {
    const { R, world } = this, y = this.pos.y, max = P.half + P.r + P.ride + 0.34;
    let best = 1e9, hit = null;
    const mode = this.holding ? 0.17 : 0.2;
    for (let i = 0; i < 5; i++) {
      const ox = i === 0 ? 0 : i === 1 ? mode : i === 2 ? -mode : 0, oz = i === 3 ? mode : i === 4 ? -mode : 0;
      const h = world.castRayAndGetNormal(new R.Ray({ x: this.pos.x + ox, y, z: this.pos.z + oz }, { x: 0, y: -1, z: 0 }), max, true, undefined, this.holding ? GR.groundRayHold : GR.groundRay, undefined, this.body);
      if (h && h.timeOfImpact < best && h.timeOfImpact > 0.05) { best = h.timeOfImpact; hit = h; }
    }
    return hit ? { d: best, n: hit.normal, col: hit.collider } : null;
  }

  update(dt, game) {
    const b = this.body, t = b.translation(), v = b.linvel(), inp = this.input;
    this.pos.set(t.x, t.y, t.z); this.vel.set(v.x, v.y, v.z);
    this.stateT += dt; this.grabCd = Math.max(0, this.grabCd - dt); this.jumpCd = Math.max(0, this.jumpCd - dt);
    if (this.state === 'gone') return;
    if (this.state === 'flat') { // 납작: 눌린 채로 있다가 볼록 되살아난다
      b.setLinvel({ x: v.x * 0.8, y: Math.min(v.y, 0), z: v.z * 0.8 }, true); if (this.stateT > this.flatT) { this.state = 'walk'; this.stateT = 0; this.col.setCollisionGroups(GR.player); b.setLinvel({ x: 0, y: 2.6, z: 0 }, true); game.emit({ t: 'unflat', p: this.idx }); } return;
    }
    if (this.state === 'down') {
      const r = b.rotation(); this.tilt.set(r.x, r.y, r.z, r.w);
      if (this.stateT > 1.05 && (Math.abs(v.y) < 1.5 || this.stateT > 2.2)) {
        b.lockRotations(true, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
        this.col.setFriction(0); this.state = 'walk'; this.stateT = 0; this.getUp = 1; game.emit({ t: 'getup', p: this.idx });
      } else return;
    }
    // 일어나는 동안 몸을 세운다
    if (this.tilt.w < 0.99999) this.tilt.slerp(_q.identity(), 1 - Math.exp(-dt * 11));

    // 발밑 살피기
    let under = null; // 지금 밟고 선 물건
    const g = this.jumpCd > 0 ? null : this._probeGround();
    const rest = P.half + P.r + P.ride;
    const wasAir = !this.grounded, vy0 = v.y;
    // 자기가 든 물건을 밟고 서 있으면 들어 올릴 수 없다 (제 발판을 제가 드는 꼴)
    this.groundCargo = this.holding && !!world_castDown(this, P.half + P.r + 0.1);
    if (g && g.d < rest + (this.grounded ? 0.3 : 0.02) && g.n.y > 0.5) {
      this.grounded = true; this.groundY = this.pos.y - g.d; this.groundN.set(g.n.x, g.n.y, g.n.z);
      const gb = g.col.parent();
      if (gb && !gb.isFixed()) {
        const gv = gb.linvel(); this.groundVel.set(gv.x, gv.y, gv.z);
        if (game.cargo?.colOwner.has(g.col.handle)) { this.groundCargo = true; under = gb; }
        game.hazOf.get(g.col.handle)?.stepOn?.(this, g.col.handle, wasAir ? Math.max(0, -vy0) : 0);
      } else this.groundVel.set(0, 0, 0); this.ice = game.iceCols.has(g.col.handle);
      if (wasAir) {
        game.emit({ t: 'land', p: this.idx, v: -vy0 }); if (this.holding) game.jolt(this, -vy0);
        if (vy0 < -9.5) { this.knock(this.vel.x * 0.3, 1.2, this.vel.z * 0.3, game); return; }
      }
      this.air = 0;
      // 다리 스프링
      const err = g.d - rest, w = 21, z = 0.72, ry = v.y - this.groundVel.y;
      let ay = GRAV - w * w * err - 2 * z * w * ry; ay = clamp(ay, -14, 95);
      const jy = ay * P.mass * dt; b.applyImpulse({ x: 0, y: jy, z: 0 }, true);
      if (this.groundCargo && !this.holding) gb_push(gb, jy, this.pos, dt);
    } else { this.grounded = false; this.air += dt; this.groundVel.multiplyScalar(Math.exp(-dt * 0.5)); }

    // 걷기
    const carry = this.holding, il = Math.hypot(inp.x, inp.z), k = il > 1 ? 1 / il : 1;
    let sp = P.walk * this.speedK;
    if (!this.grounded) sp = Math.max(sp, carry ? 2.75 : P.walk);
    const tx = inp.x * k * sp + this.groundVel.x, tz = inp.z * k * sp + this.groundVel.z;
    const acc = this.grounded ? (this.ice ? (carry ? 9.5 : 11) : carry ? 30 : 42) : 15;
    let dx = (tx - v.x) / 0.07, dz = (tz - v.z) / 0.07; const dl = Math.hypot(dx, dz);
    if (dl > acc) { dx *= acc / dl; dz *= acc / dl; }
    b.applyImpulse({ x: dx * P.mass * dt, y: 0, z: dz * P.mass * dt }, true);
    // 물건을 밟고 선 채로 그 물건을 밀면 제자리여야 한다 (발이 디디는 힘을 물건에 되돌려 준다. 안 그러면 둘이 서로를 밀며 끝없이 빨라진다)
    if (under?.isDynamic() && !carry) under.applyImpulse({ x: -dx * P.mass * dt, y: 0, z: -dz * P.mass * dt }, true);
    // 얼음 비탈은 가만히 서 있어도 주르륵 미끄러진다
    if (this.grounded && this.ice && this.groundN.y < 0.999) { const k2 = GRAV * 0.62 * P.mass * dt * this.groundN.y; b.applyImpulse({ x: this.groundN.x * k2, y: 0, z: this.groundN.z * k2 }, true); }
    this.wish = il * k; this.wishX = inp.x * k; this.wishZ = inp.z * k;

    // 방향
    const hv = Math.hypot(v.x - this.groundVel.x, v.z - this.groundVel.z);
    if (carry) {
      const c = this.gripCenter, toG = Math.atan2(c.x - this.pos.x, c.z - this.pos.z);
      let target = toG, top = 5;
      // 혼자 들고 걸으면 가는 쪽으로 물건을 돌려 앞세운다. 옆으로 잠깐 디디는 것은 옆걸음이라 몸을 돌리지 않는다 (기우는 물건을 받치는 걸음)
      if (game.holders === 1 && !game.dragging) {
        const off = this.wish > 0.2 ? wrapPi(Math.atan2(this.wishX, this.wishZ) - toG) : 0; this.turnT = Math.abs(off) > 0.3 ? Math.min(0.7, (this.turnT || 0) + dt) : Math.max(0, (this.turnT || 0) - dt * 3);
        const go = clamp((this.turnT - 0.22) / 0.35, 0, 1); target = toG + clamp(off, -0.75, 0.75) * go; top = 0.5 + (1.9 - 0.7 * clamp(this.load, 0, 1)) * go;
      }
      this.yaw += clamp(wrapPi(target - this.yaw), -top * dt, top * dt);
    } else if (this.wish > 0.1) {
      let m = Math.atan2(this.wishX, this.wishZ);
      if (inp.grab && game.cargo) { const n = game.nearCargo(this); if (n && n.d < 1.5 && Math.abs(wrapPi(n.a - m)) < 1.2) m = n.a; }
      this.yaw += clamp(wrapPi(m - this.yaw), -13 * dt, 13 * dt);
    } else if (inp.grab && game.cargo) { const n = game.nearCargo(this); if (n && n.d < 1.6) this.yaw += clamp(wrapPi(n.a - this.yaw), -8 * dt, 8 * dt); }
    this.yaw = wrapPi(this.yaw);
    if (this.grounded && hv > 0.4) {
      const before = Math.floor(this.stepPhase); this.stepPhase += hv * dt * 1.02 / 0.92 + dt * 0.35;
      if (Math.floor(this.stepPhase) !== before) game.emit({ t: 'step', p: this.idx, foot: before & 1, v: hv });
    }

    // 영차: 물건이 걸린 채로 계속 밀면 좌우로 들썩이며 빼낸다
    if (carry && this.wish > 0.5 && this.grounded) {
      const cv = game.cargo.root.body.linvel(), ux = this.wishX / this.wish, uz = this.wishZ / this.wish;
      const go = Math.max(cv.x * ux + cv.z * uz, (v.x - this.groundVel.x) * ux + (v.z - this.groundVel.z) * uz);
      this.jamT = go < 0.3 ? Math.min(1.3, this.jamT + dt) : Math.max(0, this.jamT - dt * (go > 0.8 ? 6 : 1.2));
    } else this.jamT = 0;
    if (this.heaveT > 0) this.heaveT -= dt;
    else if (this.jamT > 0.9) { this.heaveT = 0.8; this.heaveSide = -this.heaveSide; game.emit({ t: 'heave', p: this.idx, side: this.heaveSide }); }
    this.heave = this.heaveT > 0.45 ? Math.sin((0.8 - this.heaveT) / 0.35 * Math.PI) : 0;

    // 구멍에 끼어 매달렸을 때: 뛸 수 있고, 걸으려 하면 1초 뒤 스스로 버둥거려 나온다
    this.hangT = !this.grounded && Math.abs(v.y) < 0.6 ? this.hangT + dt : 0;
    if (this.hangT > 0.9 && this.wish > 0.3) { this.jumpBuf = 0.1; this.hangT = 0.5; }

    // 점프
    if (inp.jump && !this.lastJumpPress) this.jumpBuf = 0.13;
    this.lastJumpPress = inp.jump; this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    if (this.jumpBuf > 0 && (this.grounded || this.air < 0.09 || this.hangT > 0.35) && this.jumpCd <= 0) {
      const up = carry ? P.jumpCarryV : P.jumpV;
      // 다리는 믿을 만하다: 뭘 들고 있든 뛰면 가려던 쪽으로 제대로 뛴다
      let vx = v.x, vz = v.z; if (carry && this.wish > 0.15) { const ux = this.wishX / this.wish, uz = this.wishZ / this.wish, along = vx * ux + vz * uz, need = Math.max(0, 2.9 * Math.min(1, this.wish * 1.3) - along); vx += ux * need; vz += uz * need; }
      b.setLinvel({ x: vx, y: Math.max(0, this.groundVel.y) + up, z: vz }, true);
      this.jumpBuf = 0; this.jumpCd = 0.18; this.grounded = false; this.air = 0.2; game.emit({ t: 'jump', p: this.idx, carry });
    }
  }

  // 손 찾기: 가슴 앞을 더듬어 제일 가까운 겉면을 고른다 (잡기 전에 손자국을 미리 보여 줄 때도 쓴다)
  findGrip(cg) {
    _f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); _s.set(_f.z, 0, -_f.x);
    let best = null, bd = 0.56;
    for (const h of [-0.1, -0.5, 0.35]) {
      _a.copy(this.pos).addScaledVector(_f, 0.42); _a.y += h;
      for (const [handle, o] of cg.colOwner) {
        const col = this.world.getCollider(handle); if (!col) continue;
        const pr = col.projectPoint(_a, true); if (!pr) continue;
        const d = Math.hypot(pr.point.x - _a.x, pr.point.y - _a.y, pr.point.z - _a.z) + (h === -0.1 ? 0 : 0.08) - (o.grip - 1) * 0.1 - (cg.limbs.length && o.part === cg.root ? 0.35 : 0); // 흐물거리는 팔 끝보다 몸통부터 잡는다
        if (d < bd) { bd = d; best = { o, col, p: V(pr.point.x, pr.point.y, pr.point.z) }; }
      }
    }
    return best;
  }
  // 손 하나가 닿을 자리: 잡을 점에서 옆으로 한 뼘
  handAt(best, side) { _b.copy(best.p).addScaledVector(_s, side * 0.27); const pr = best.col.projectPoint(_b, false), p = V(pr.point.x, pr.point.y, pr.point.z); return p.distanceTo(best.p) > 0.5 ? p.copy(best.p) : p; }
  tryGrab(game) {
    const cg = game.cargo; if (!cg || this.grabCd > 0 || this.state !== 'walk' || this.numb || this.power < 0.12) return false; const best = this.findGrip(cg); if (!best) return false; const fresh = !game.players.some((q) => q !== this && q.grips);
    const feet = this.pos.y - (P.half + P.r + P.ride);
    this.grips = [1, -1].map((side) => { const p = this.handAt(best, side), n = game.surfaceAt(this, p), local = cg.toLocal(best.o, p, V()); return { side, owner: best.o, local, nl: cg.toLocal(best.o, V(p.x + n.x, p.y + n.y, p.z + n.z), V()), world: p.clone(), n: V(n.x, n.y, n.z), f: 0 }; });
    this.gripCenter = best.p.clone(); this.gripQ = best.o.grip;
    // 바닥에서 한 뼘 뜰 만큼 든다. 높은 데를 잡았으면 팔도 높이 올라간다.
    let low = best.p.y; for (const part of cg.parts) for (const { col } of part.cols) { const q = col.projectPoint({ x: best.p.x, y: feet - 4, z: best.p.z }, true); if (q) low = Math.min(low, q.point.y); }
    const hg = best.p.y - feet; this.liftH = clamp(best.p.y - Math.max(low, feet - 0.5) + (cg.lift > 0 ? 0.03 : 0.42), 1.0, 1.72); void hg;
    this.liftK = 0; // 들어 올리는 중
    const r = best.o.part.body.rotation(); _q.setFromAxisAngle(UP, this.yaw).invert();
    this.relQ = _q.clone().multiply(new Quaternion(r.x, r.y, r.z, r.w));
    this.stretch = 0; this.stretchT = 0; this.lower = undefined; this.sink = 0; this.gripAt = gripOffset(this.pos, best.p, cg.center(new Vector3())); begin(game, fresh);
    game.emit({ t: 'grab', p: this.idx, pos: best.p.clone() });
    return true;
  }

  // 손 힘 적용 (서브스텝마다)
  applyGrips(dt, game) {
    const cg = game.cargo, n = game.holders;
    if (this.lower !== undefined && n > 1 && this.lower + dt > 0.16 && game.players.some((q) => q !== this && q.grips && q.lower === undefined)) return game.release(this, 'release'); // 짝은 아직 들고 있다
    if (this.lower !== undefined) { this.lower += dt; this.sink = Math.min(1.6, (this.sink || 0) + dt * Math.min(1.7, 0.5 + this.lower * 6)); if (this.lower > 0.05 && (game.time - (cg.floorT ?? -9) < 0.05 || this.lower > 0.85)) return game.setDown(this); } else { this.sink = Math.max(0, (this.sink || 0) - dt * 2.5); this.liftK = Math.min(1, this.liftK + dt * (cg.lift > 0 ? 12 : 2.6)); } // 놓기 단추를 떼면 살며시 내려놓는다
    _f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); _s.set(_f.z, 0, -_f.x);
    const feet = this.pos.y - (P.half + P.r + P.ride), cMass = Math.max(cg.mass * cg.gScale, cg.mass * 0.35), share = Math.max(cMass / n / 2, cg.lift > 0 && !cg.tied ? cg.liftForce(n) / (n * 2 * 156 * 0.08) : 0);
    const c = this.gripCenter.set(0, 0, 0); let fx = 0, fy = 0, fz = 0, far = 0;
    const capUp = P.cap / 2, over = clamp(cg.mass * cg.gScale * GRAV / (P.cap * n), 0, 3);
    const cen = cg.center(new Vector3());
    const lim = { up: this.groundCargo ? 0 : capUp, down: P.mass * GRAV * 0.8, h: P.cap * 0.62 };
    for (const gr of this.grips) {
      const p = cg.toWorld(gr.owner, gr.local, gr.world); cg.toWorld(gr.owner, gr.nl, gr.n).sub(p);
      const e = this.liftK * this.liftK * (3 - 2 * this.liftK);
      _t.copy(this.pos).addScaledVector(_f, P.reach).addScaledVector(_s, gr.side * 0.27); _t.y = feet + this.liftH * e + (1 - e) * (p.y - feet); cg.handY = _t.y;
      if (over > 1.02) _t.y = Math.min(_t.y, feet + 0.75); else if (cg.lift <= 0) _t.y += handDrop(game, this, _t.x, _t.z, cen) * e; _t.y = Math.max(feet + 0.12, _t.y - (this.sink || 0));
      if (this.heave > 0) { _t.y += 0.3 * this.heave; _t.x += (this.wishX * 0.25 - this.wishZ * this.heaveSide * 0.3) * this.heave; _t.z += (this.wishZ * 0.25 + this.wishX * this.heaveSide * 0.3) * this.heave; }
      _vt.copy(this.vel); _vt.y *= 0.5;
      cg.pullPoint(gr.owner.part, p, _t, _vt, share, 12.5, 0.95, lim, dt, _j);
      fx -= _j.x; fy -= _j.y; fz -= _j.z; gr.f = _j.length() / dt;
      c.addScaledVector(p, 0.5);
      _a.copy(this.pos); _a.y += 0.22; far = Math.max(far, _a.distanceTo(p));
    }
    if (this.heave > 0 && !this.groundCargo) {
      const m = cg.mass * cg.gScale / n * this.heave * dt, ux = this.wishX, uz = this.wishZ, sd = this.heaveSide;
      cg.root.body.applyImpulseAtPoint({ x: (ux * 7 - uz * sd * 6) * m, y: (cg.lift > 0 ? 0 : over > 1.02 ? GRAV * 1.12 : 8) * m, z: (uz * 7 + ux * sd * 6) * m }, { x: c.x, y: c.y, z: c.z }, true);
    }
    // 반작용: 옆으로는 끌려가고, 아래로 눌리는 건 다리가 버틴다
    const lift = Math.max(0, fy);
    const rk = this.grounded ? 0.8 : 0.28; this.body.applyImpulse({ x: fx * rk, y: lift, z: fz * rk }, true);
    this.hoverK += (clamp(lift / dt / (P.mass * GRAV), 0, 1.4) - this.hoverK) * Math.min(1, dt * 8);
    this.load = clamp(-fy / dt / P.cap, 0, 1.2);
    // 손목 힘: 가는 쪽으로 물건을 돌려 앞세우는 힘만 있다. 수평은 잡아 주지 않는다 (기울기는 carry.js의 pose가 맡는다)
    const part = this.grips[0].owner.part;
    if (over < 1.02 && !this.groundCargo && n === 1) {
      const b = part.body, r = b.rotation(), w = b.angvel(); _q.setFromAxisAngle(UP, this.yaw).multiply(this.relQ);
      const er = new Quaternion(r.x, r.y, r.z, r.w).multiply(_q.invert()), y = 2 * (er.w < 0 ? -er.y : er.y), I = Math.max(cg.mass * 0.55, part.I.x * 1.2), W = 9;
      const m = Math.max(cg.mass * cg.gScale * GRAV, cg.lift > 0 ? cg.liftForce(n) : 0) * 0.6 + 12; b.applyTorqueImpulse({ x: 0, y: clamp(-(W * W * y * 0.5 + 1.2 * W * w.y) * I, -m, m) * dt, z: 0 }, true);
    }
    // 팔 늘어남과 미끄러짐
    const fr = this.gripQ, slippery = cg.adj === 'slippery' ? cg.s : 0;
    const armMax = P.armMax - (1 - fr) * 0.22 - slippery * 0.05;
    this.stretch = clamp((far - 0.95) / (armMax - 0.95), 0, 2);
    if (far > armMax) this.stretchT += dt; else this.stretchT = Math.max(0, this.stretchT - dt * 2);
    const limT = P.slipTime * (0.55 + 0.45 * fr);
    if (far > P.armSnap || this.stretchT > limT) return game.release(this, 'slip');
    // 미끄러운 것은 확 당기거나 방향을 꺾을 때마다 손힘이 한 움큼씩 샌다
    if (slippery) {
      const ax = this.vel.x - (this._pvx ?? this.vel.x), az = this.vel.z - (this._pvz ?? this.vel.z); this._pvx = (this._pvx ?? this.vel.x) + ax * Math.min(1, dt * 6); this._pvz = (this._pvz ?? this.vel.z) + az * Math.min(1, dt * 6);
      const j = Math.hypot(ax, az), lo = n > 1 ? 1.5 : 1.2; if (j > lo) this.power = Math.max(0, this.power - (j - lo) * (n > 1 ? 0.07 : 0.13) * slippery * dt); // 둘이 들면 짝이 당기는 몫이 섞이므로 봐준다
    } else this._pvx = this._pvz = undefined;
  }
}

function world_castDown(p, max) { return p.world.castRay(new p.R.Ray(p.pos, { x: 0, y: -1, z: 0 }), max, true, undefined, GR.cargoRay, undefined, p.body); }
function gb_push(gb, jy, pos) { if (gb.isDynamic()) gb.applyImpulseAtPoint({ x: 0, y: -Math.min(jy, 7), z: 0 }, pos, true); }
