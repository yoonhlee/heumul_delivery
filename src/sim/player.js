// 흐물이. 다리는 믿을 수 있고 팔은 고무줄이다.
import { GR } from './groups.js';
import { Vector3, Quaternion, clamp, wrapPi, V } from './mathx.js';
import { GRAV } from './cargoBody.js';
import { startCast, stepReel, scoop } from './tools.js';
import { yo, drift, loneUp, YO } from './teeter.js';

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
    this.stretch = 0; this.stretchT = 0; this.wet = 0; this.jamT = 0; this.heaveT = 0; this.heaveSide = 1; this.heave = 0; this.hangT = 0; this.loose = 0;
    this.checkpoint = 0; this.maxSection = 0; this.slips = 0; this.holdTime = 0; this.speedK = 1;
    this.groundVel = V(); this.leverHold = false; this.stepPhase = 0; this.lastJumpPress = false;
    this.load = 0; this.hoverK = 0; this.impactFall = 0; this.tool = null; this.holdYaw = spawn.yaw;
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
        game.emit({ t: 'land', p: this.idx, v: -vy0 });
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
    const T0 = game.tt, dr = carry && this.grounded ? drift(T0) : 0; /* 기우는 짐에 끌려 비틀거린다 */ const tx = inp.x * k * sp + this.groundVel.x + T0.x * dr, tz = inp.z * k * sp + this.groundVel.z + T0.z * dr;
    const acc = this.grounded ? (this.ice ? (carry ? 9.5 : 11) : carry ? (this.tool?.id === 'tray' ? 13 : 30) : 42) : 15; // 쟁반을 들면 저절로 살살 걷는다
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
    if (carry && !this.tool?.reel) { // holdYaw: 물건 쪽 방향. 멜빵으로 끌 때만 몸은 등을 돌린다
      const c = this.gripCenter, toG = Math.atan2(c.x - this.pos.x, c.z - this.pos.z), m = Math.atan2(this.wishX, this.wishZ), T = this.tool, strap = T?.id === 'strap';
      let target = toG;
      if (strap && this.wish > 0.2) { const d = Math.cos(m - toG); if (d < -0.2) T.back = 1; else if (d > 0.35) T.back = 0; }
      const back = strap && T.back ? Math.PI : 0;
      // 혼자 들고 걸으면 가는 쪽으로 물건을 돌려 앞세운다 (등에 졌으면 뒤에 매단다)
      if (game.holders === 1 && this.wish > 0.2) target = toG + clamp(wrapPi(m + back - toG), -0.75, 0.75);
      this.holdYaw = wrapPi(this.holdYaw + clamp(wrapPi(target - this.holdYaw), -5 * dt, 5 * dt));
      this.yaw += clamp(wrapPi(this.holdYaw + back - this.yaw), -8 * dt, 8 * dt);
    } else if (carry) { /* 끌어오는 동안은 tools.js가 몸을 돌린다 */
    } else if (this.wish > 0.1) {
      let m = Math.atan2(this.wishX, this.wishZ);
      if (inp.grab && game.cargo) { const n = game.nearCargo(this); if (n && n.d < (this.tool?.reach ? 3 : 1.5) && Math.abs(wrapPi(n.a - m)) < 1.2) m = n.a; }
      this.yaw += clamp(wrapPi(m - this.yaw), -13 * dt, 13 * dt);
    } else if (inp.grab && game.cargo) { const n = game.nearCargo(this); if (n && n.d < (this.tool?.reach ? 3.4 : 1.6)) this.yaw += clamp(wrapPi(n.a - this.yaw), -8 * dt, 8 * dt); }
    this.yaw = wrapPi(this.yaw);
    if (this.grounded && hv > 0.4) {
      const before = Math.floor(this.stepPhase); this.stepPhase += hv * dt * 1.02 / 0.92 + dt * 0.35;
      if (Math.floor(this.stepPhase) !== before) { game.emit({ t: 'step', p: this.idx, foot: before & 1, v: hv }); if (carry && this.tool?.id === 'gloves') game.popBubbles(this, 0.0065 * game.cargo.law.press * clamp(hv / 2.4, 0, 1.4) ** 2); }
    }

    // 영차: 물건이 걸린 채로 계속 밀면 좌우로 들썩이며 빼낸다
    if (carry && this.wish > 0.5 && this.grounded) {
      const cv = game.cargo.root.body.linvel(), ux = this.wishX / this.wish, uz = this.wishZ / this.wish;
      const go = Math.max(cv.x * ux + cv.z * uz, (v.x - this.groundVel.x) * ux + (v.z - this.groundVel.z) * uz);
      this.jamT = go < 0.3 ? Math.min(1.3, this.jamT + dt) : Math.max(0, this.jamT - dt * (go > 0.8 ? 6 : 1.2));
    } else this.jamT = 0;
    if (this.heaveT > 0) this.heaveT -= dt;
    else if (this.jamT > 0.9) { this.heaveT = 0.8; this.heaveSide = -this.heaveSide; game.emit({ t: 'heave', p: this.idx, side: this.heaveSide }); if (game.dragging) for (const q of game.players) if (q !== this && q.grips && q.heaveT <= 0) { q.heaveT = 0.8; q.heaveSide = this.heaveSide; game.emit({ t: 'heave', p: q.idx, side: q.heaveSide }); } /* 하나, 둘, 으쌰! 같이 든다 */ }
    this.heave = this.heaveT > 0.45 ? Math.sin((0.8 - this.heaveT) / 0.35 * Math.PI) : 0;

    // 구멍에 끼어 매달렸을 때: 뛸 수 있고, 걸으려 하면 1초 뒤 스스로 버둥거려 나온다
    this.hangT = !this.grounded && Math.abs(v.y) < 0.6 ? this.hangT + dt : 0;
    if (this.hangT > 0.9 && this.wish > 0.3) { this.jumpBuf = 0.1; this.hangT = 0.5; }

    // 점프
    if (inp.jump && !this.lastJumpPress) { this.jumpBuf = 0.13; if (carry) yo(game, this); }
    this.lastJumpPress = inp.jump; this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    if (this.jumpBuf > 0 && (this.grounded || this.air < 0.09 || this.hangT > 0.35) && this.jumpCd <= 0) {
      const up = carry ? P.jumpCarryV : P.jumpV;
      // 다리는 믿을 만하다: 뭘 들고 있든 뛰면 가려던 쪽으로 제대로 뛴다
      let vx = v.x, vz = v.z; if (carry && this.wish > 0.15) { const ux = this.wishX / this.wish, uz = this.wishZ / this.wish, along = vx * ux + vz * uz, need = Math.max(0, 2.9 * Math.min(1, this.wish * 1.3) - along); vx += ux * need; vz += uz * need; }
      b.setLinvel({ x: vx, y: Math.max(0, this.groundVel.y) + up, z: vz }, true);
      this.jumpBuf = 0; this.jumpCd = 0.18; this.grounded = false; this.air = 0.2; game.emit({ t: 'jump', p: this.idx, carry });
    }
  }

  // 도구마다 잡는 방식이 다르다
  tryGrab(game) {
    const cg = game.cargo, T = this.tool; if (!cg || this.grabCd > 0 || this.state !== 'walk') return false;
    if (T?.reach) { if (!T.cast) startCast(this, game); return false; } // 채와 올가미는 닿는 순간 tools.js가 쥐여 준다
    if (T?.id === 'tray' && cg.tossT > 0) return scoop(this, game);
    return this.clutch(game, 0.56 + (T?.grab ?? 0));
  }
  // 손 찾기: 가슴 앞을 더듬어 제일 가까운 겉면을 잡는다
  clutch(game, bd, silent) {
    const cg = game.cargo, tray = this.tool?.id === 'tray';
    _f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); _s.set(_f.z, 0, -_f.x);
    let best = null;
    for (const h of [-0.1, -0.5, 0.35]) {
      _a.copy(this.pos).addScaledVector(_f, 0.42); _a.y += h;
      for (const [handle, o] of cg.colOwner) {
        if (tray && o.part !== cg.root) continue; // 쟁반은 팔다리가 아니라 밑동을 받친다
        const col = this.world.getCollider(handle); if (!col) continue;
        const pr = col.projectPoint(_a, true); if (!pr) continue;
        const d = Math.hypot(pr.point.x - _a.x, pr.point.y - _a.y, pr.point.z - _a.z) + (h === -0.1 ? 0 : 0.08) - (o.grip - 1) * 0.1 - (cg.lift > 0 && cg.limbs.length && o.part === cg.root ? 0.35 : 0); // 뜨는 물건은 팔 끝보다 몸통부터 잡는다
        if (d < bd) { bd = d; best = { o, col, p: V(pr.point.x, pr.point.y, pr.point.z) }; }
      }
    }
    if (!best) return false;
    const feet = this.pos.y - (P.half + P.r + P.ride);
    this.grips = [1, -1].map((side) => {
      _b.copy(best.p).addScaledVector(_s, side * 0.27);
      const pr = best.col.projectPoint(_b, false); const p = V(pr.point.x, pr.point.y, pr.point.z);
      if (p.distanceTo(best.p) > 0.5) p.copy(best.p);
      return { side, owner: best.o, local: cg.toLocal(best.o, p, V()), world: p.clone(), f: 0, seal: 1, off: 0 };
    });
    this.gripCenter = best.p.clone(); this.gripQ = best.o.grip;
    // 바닥에서 한 뼘 뜰 만큼 든다. 높은 데를 잡았으면 팔도 높이 올라간다.
    let low = best.p.y; for (const part of cg.parts) for (const { col } of part.cols) { const q = col.projectPoint({ x: best.p.x, y: feet - 4, z: best.p.z }, true); if (q) low = Math.min(low, q.point.y); }
    const hg = best.p.y - feet; this.liftH = clamp(best.p.y - Math.max(low, feet - 0.5) + (cg.lift > 0 ? 0.03 : 0.42), 1.0, 1.72); void hg;
    this.liftK = 0; // 들어 올리는 중
    const r = best.o.part.body.rotation(); _q.setFromAxisAngle(UP, this.yaw).invert();
    this.relQ = _q.clone().multiply(new Quaternion(r.x, r.y, r.z, r.w));
    if (tray) { this.relQ.x = this.relQ.z = 0; if (Math.hypot(this.relQ.y, this.relQ.w) < 1e-3) this.relQ.w = 1; this.relQ.normalize(); this.liftH = Math.min(1.72, this.liftH + 0.14); } // 쟁반은 언제나 수평으로 받친다
    this.stretch = 0; this.stretchT = 0; this.wet = 0; this.loose = 0; this.holdYaw = this.yaw; this._wx = this._wz = this._pvx = this._pvz = undefined; if (this.tool) { this.tool.lower = 0; this.tool.back = 0; this.tool.squat = 0; }
    if (!silent) game.emit({ t: 'grab', p: this.idx, pos: best.p.clone() });
    return true;
  }

  // 손 힘 적용 (서브스텝마다)
  applyGrips(dt, game) {
    const cg = game.cargo, n = game.holders, T = this.tool, tt = game.tt; if (T?.reel) return stepReel(this, dt, game);
    this.liftK = Math.min(1, this.liftK + dt * (cg.lift > 0 ? 12 : 2.6));
    _f.set(Math.sin(this.holdYaw), 0, Math.cos(this.holdYaw)); _s.set(_f.z, 0, -_f.x);
    const feet = this.pos.y - (P.half + P.r + P.ride), cMass = Math.max(cg.mass * cg.gScale, cg.mass * 0.35), share = Math.max(cMass / n / 2, cg.lift > 0 && !cg.tied ? cg.liftForce(n) / (n * 2 * 156 * 0.08) : 0);
    const c = this.gripCenter.set(0, 0, 0); let fx = 0, fy = 0, fz = 0, far = 0;
    const capUp = n > 1 ? P.cap / 2 : loneUp(cg), over = clamp(cg.mass * cg.gScale * GRAV / (P.cap * n), 0, 3);
    const lim = { up: this.groundCargo ? 0 : capUp, down: P.mass * GRAV * 0.8, h: P.cap * 0.62 };
    const off = this.grips.filter((q) => q.off > 0).length, sh = share * (off ? 1.7 : 1), sl = cg.slosh, reach = P.reach + (T?.arm ?? 0) + (T?.id === 'lasso' ? 0.16 : 0);
    if (cg.slackT > 0) { lim.h *= 0.18; lim.up *= 0.35; } // 팔딱: 튀어 오르는 순간 밧줄이 느슨해졌다가 다시 팽팽해진다
    if (n === 1 && cg.lift > 0) cg.hang = this.grounded ? 0 : feet - (this.groundY ?? feet);
    const tx0 = cg.center(_h).x, tz0 = _h.z, TL = YO.tilt * (T?.id === 'tray' ? 0 : 1); // 기울기
    const sink = T ? 0.5 * T.squat + (T.lower > 0 ? 0.55 * clamp(1 - T.lower / 0.5, 0, 1) : 0) : 0; // 쪼그려 앉아 내려놓는 만큼
    // 쟁반은 받침대다: 물건 가운데를 밑에서 받치고, 손은 옆으로 끄는 힘만 낸다
    const tray = T?.id === 'tray';
    if (tray && !this.groundCargo && (!cg.trayBy || cg.trayBy === this || !cg.trayBy.grips)) {
      cg.trayBy = this; const e = this.liftK * this.liftK * (3 - 2 * this.liftK), b = cg.root.body, bt = b.translation(), br = b.rotation(); _a.set(0, 0, 0).applyQuaternion(_q.set(br.x, br.y, br.z, br.w)); const base = bt.y + _a.y, gy = game.lv?.project(bt.x, bt.z)?.y ?? feet;
      if (!((this._dk = (this._dk ?? 0) + 1) % 5)) T.room = Math.min(0, headroom(this, cg, feet)); T.high = (T.high ?? 0) + clamp((T.room ?? 0) - (T.high ?? 0), -1.6 * dt, 0.7 * dt); // 낮은 문 앞에서는 쟁반을 미리 낮춘다
      const low = cg.lowY(), want = Math.max(feet + 0.40 * e - sink + T.high, Math.min(gy, feet + 0.8) + 0.16 * e) + sl.y, off = Math.min(base, low + 0.12); let m = 0, vy = 0; for (const q of cg.parts) { m += q.m; vy += q.m * q.body.linvel().y; } vy /= m;
      const W = 13, ay = GRAV * cg.gScale + clamp(W * W * (want - off), -40, 40) + 1.7 * W * (this.vel.y * 0.5 - vy), j = clamp(ay * m, 0, P.cap * Math.min(n, 2) * 1.15) * dt; for (const q of cg.parts) q.body.applyImpulse({ x: 0, y: j * q.m / m, z: 0 }, true); fy -= j / n; lim.up = lim.down = 0;
      cg.trayF = j;
    } else if (tray) { fy -= (cg.trayF || 0) / n; lim.up = lim.down = 0; }
    // 둥둥 뜨는 물건은 긴 채 끝에서 풍선처럼 머리 위에 떠 있다. 앞에 낮은 문틀이 있으면 미리 채를 낮춘다
    let high = 0; if (T?.id === 'net') { if (!((this._dk = (this._dk ?? 0) + 1) % 5)) T.room = headroom(this, cg, feet); T.high = (T.high ?? 0) + clamp((T.room ?? 0) - (T.high ?? 0), -3.2 * dt, 0.9 * dt); high = T.high; }
    if (tt.both && !tray && !(cg.lift > 0) && this.grips[0].owner.part === cg.root && cg.standY) { const [a, b] = this.grips; _q2.setFromAxisAngle(UP, this.holdYaw).multiply(this.relQ); const ya = _a.copy(a.local).applyQuaternion(_q2).y, yb = _a.copy(b.local).applyQuaternion(_q2).y, k = clamp((_a.set(0, 1, 0).applyQuaternion(_q2).y - 0.6) / 0.35, 0, 1), want = clamp(cg.standY + (ya + yb) / 2 + 0.3, 1.0, 1.72); this.liftH += clamp(want - this.liftH, -1.2 * dt, 1.4 * dt) * k; } // 물건이 일어서면 발이 끌리지 않을 만큼 손을 올린다. 두 사람이 똑같이 '똑바로 선 모양'을 기준으로 삼는다
    for (const gr of this.grips) {
      const p = cg.toWorld(gr.owner, gr.local, gr.world); c.addScaledVector(p, 0.5); if (gr.off > 0) continue; // 빨판이 떨어진 손
      const e = this.liftK * this.liftK * (3 - 2 * this.liftK);
      _t.copy(this.pos).addScaledVector(_f, reach).addScaledVector(_s, gr.side * 0.27); _t.x += sl.x * 0.6; _t.z += sl.z * 0.6; _t.y = feet + sl.y - sink + high + this.liftH * e + (1 - e) * (p.y - feet); cg.handY = _t.y;
      _t.y += tt.hop - (tt.call?.p === this.idx ? 0.07 : 0) - TL * (tt.ox * (p.x - tx0) + tt.oz * (p.z - tz0)); _t.x += tt.ox * 0.16 + tt.sx; _t.z += tt.oz * 0.16 + tt.sz; // 기우는 쪽 손은 내려가고 반대쪽 손은 딸려 올라간다
      if (over > 1.02) _t.y = Math.min(_t.y, feet + 0.75);
      if (this.heave > 0) { _t.y += 0.3 * this.heave; _t.x += (this.wishX * 0.25 - this.wishZ * this.heaveSide * 0.3) * this.heave; _t.z += (this.wishZ * 0.25 + this.wishX * this.heaveSide * 0.3) * this.heave; }
      _vt.copy(this.vel); _vt.y *= 0.5; if (tray) { _t.y = p.y; const v = gr.owner.part.body.linvel(); _vt.y = v.y; }
      cg.pullPoint(gr.owner.part, p, _t, _vt, sh, 12.5, 0.95, lim, dt, _j);
      fx -= _j.x; fy -= _j.y; fz -= _j.z; gr.f = _j.length() / dt;
      _a.copy(this.pos); _a.y += 0.22 + Math.max(0, high - 0.35); far = Math.max(far, _a.distanceTo(p));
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
    // 손목 힘: 혼자면 물건을 거의 수평으로, 둘이면 살짝만
    const part = this.grips[0].owner.part, cen = cg.center(_a), arm = Math.hypot(cen.x - c.x, cen.z - c.z);
    const up = tt.both && tt.hopT < 0.8 ? 1 : 0; // “차!” 하는 순간에는 누운 물건도 벌떡 일으켜 세운다
    if ((over < 1.02 || tt.both) && !this.groundCargo) {
      const b = part.body, r = b.rotation(), w = b.angvel();
      const root = cg.root.body.rotation();
      _q.setFromAxisAngle(UP, this.holdYaw).multiply(this.relQ); // 목표
      let lay = 0; if (tt.both) { _h.set(0, 1, 0).applyQuaternion(_q); const a = Math.acos(clamp(_h.y, -1, 1)); lay = Math.min(1, a / 1.2); if (a > 0.03) { const l = Math.hypot(_h.x, _h.z), ax = l > 1e-3 ? -_h.z / l : _f.x, az = l > 1e-3 ? _h.x / l : _f.z; _q.premultiply(_q2.setFromAxisAngle(_h.set(ax, 0, az), Math.min(a, (up ? 4.5 : over > 1.02 ? 0 : 0.3) * dt))); this.relQ.copy(_q2.setFromAxisAngle(UP, -this.holdYaw).multiply(_q)); } } // 둘이 들면 조금씩, 영차에는 한 번에 똑바로 세운다
      { const m = Math.hypot(sl.x, sl.z); if (m > 1e-3) { _h.set(sl.z / m, 0, -sl.x / m); _q.premultiply(_q2.setFromAxisAngle(_h, Math.min(0.5, m * 0.95))); } } // 출렁이면 기운다
      { const m = Math.hypot(tt.ox, tt.oz); if (m > 1e-3 && TL) { _h.set(tt.oz / m, 0, -tt.ox / m); _q.premultiply(_q2.setFromAxisAngle(_h, TL * m)); } }
      if (this.heave > 0) { _h.set(-this.wishZ, 0, this.wishX).normalize(); _q.premultiply(_q2.setFromAxisAngle(_h, 0.32 * this.heave)).premultiply(_q2.setFromAxisAngle(UP, 0.35 * this.heave * this.heaveSide)); } // 앞쪽을 들어 올리며 비튼다
      const cur = new Quaternion(r.x, r.y, r.z, r.w); const er = cur.multiply(_q.invert());
      let { x, y, z } = er; if (er.w < 0) { x = -x; y = -y; z = -z; } x *= 2; y *= 2; z *= 2;
      const pullF = cg.lift > 0 && !cg.tied ? cg.liftForce(n) : 0; const maxT = Math.max(cg.mass * cg.gScale * GRAV, pullF) * (T?.id === 'tray' ? (n === 1 ? 0.8 : 0.55 + 0.6 * tt.m) : n === 1 ? 0.2 : 0.16 + 0.5 * tt.m + 0.8 * up + 0.4 * lay) * (1 + this.heave) + 12; /* 쟁반은 바닥이 있어서 물건이 눕지 않는다 */
      const I = Math.max(cg.mass * 0.55, Math.min(pullF * 0.027, part.I.x * 3.4)) / n, W = n === 1 || up ? 9 : 6;
      let tx = -(W * W * x + 1.6 * W * w.x) * I, ty = -(W * W * y * 0.5 + 1.2 * W * w.y) * I, tz = -(W * W * z + 1.6 * W * w.z) * I;
      const tl = Math.hypot(tx, ty, tz); if (tl > maxT) { const s = maxT / tl; tx *= s; ty *= s; tz *= s; }
      const lim2 = part.I.x * 60; const tl2 = Math.hypot(tx, ty, tz); if (tl2 > lim2 && part !== cg.root) { const s = lim2 / tl2; tx *= s; ty *= s; tz *= s; }
      b.applyTorqueImpulse({ x: tx * dt, y: ty * dt, z: tz * dt }, true);
      if (tt.both && part !== cg.root) { // 목이나 다리를 잡았어도 몸통이 바로 서게 거든다
        const B = cg.root.body, v = B.angvel(), m = Math.hypot(tt.ox, tt.oz), sn = m > 1e-3 ? Math.sin(TL * m) / m : 0, gx = tt.ox * sn, gz = tt.oz * sn, gy = Math.sqrt(Math.max(0, 1 - gx * gx - gz * gz)); _h.set(0, 1, 0).applyQuaternion(_q2.set(root.x, root.y, root.z, root.w)); const tip = Math.acos(clamp(_h.x * gx + _h.y * gy + _h.z * gz, -1, 1)); _h.cross(_a.set(gx, gy, gz)); const l = _h.length(); if (l > 1e-3) _h.multiplyScalar(tip / l); else _h.set(tip, 0, 0);
        const K = W * W * I, C = 1.6 * W * I; let x = K * _h.x - C * v.x, z = K * _h.z - C * v.z; const M = Math.hypot(x, z), top = cg.mass * cg.gScale * GRAV * (0.14 + 0.3 * Math.min(1, tip) + 0.7 * up); if (M > top) { x *= top / M; z *= top / M; } B.applyTorqueImpulse({ x: x * dt, y: 0, z: z * dt }, true);
      }
    }
    // 팔 늘어남과 미끄러짐
    const fr = this.gripQ, slippery = cg.adj === 'slippery';
    const rope = T?.id === 'lasso' ? 0.75 : T?.id === 'net' ? 0.5 : (T?.arm ?? 0), armMax = P.armMax + rope - (1 - fr) * 0.22; // 도구가 길면 그만큼 더 버틴다
    this.stretch = clamp((far - 0.95) / (armMax - 0.95), 0, 2);
    if (far > armMax) this.stretchT += dt; else this.stretchT = Math.max(0, this.stretchT - dt * 2);
    // 팔딱거리는 물건: 튀는 순간 걷고 있으면 손이 헐거워진다. 멈추면 다시 고쳐 쥔다.
    if (this.loose > 0) {
      this.loose = Math.max(0, this.loose - dt * (this.wish > 0.35 ? 0.22 : 1.3)); this.stretch = Math.max(this.stretch, this.loose);
      if (this.loose >= 1) { this.loose = 0; return game.release(this, 'slip'); }
    }
    const limT = P.slipTime * (0.55 + 0.45 * fr);
    if (far > P.armSnap + rope || this.stretchT > limT) return game.release(this, 'slip');
    if (slippery || fr < 1) {
      // 급하게 당기거나 방향을 확 틀면 미끄러진다
      const ax = (this.vel.x - (this._pvx ?? this.vel.x)), az = (this.vel.z - (this._pvz ?? this.vel.z));
      this._pvx = (this._pvx ?? this.vel.x) + ax * Math.min(1, dt * 6); this._pvz = (this._pvz ?? this.vel.z) + az * Math.min(1, dt * 6);
      const jerk = Math.hypot(ax, az), pull = Math.hypot(fx, fz) / dt / (cMass * GRAV + 60);
      if (T?.id === 'plunger') { // 빨판 두 개: 거칠게 움직이거나 짐이 무거우면 공기가 샌다. 하나가 떨어져도 다른 하나가 버티는 동안 다시 붙인다
        const L = cg.law, wx = this.wishX * P.walk, wz = this.wishZ * P.walk; this._wx = (this._wx ?? wx) + (wx - (this._wx ?? wx)) * Math.min(1, dt * 6); this._wz = (this._wz ?? wz) + (wz - (this._wz ?? wz)) * Math.min(1, dt * 6);
        // 걸음을 갑자기 바꿀수록 많이, 살살 바꾸면 거의 안 샌다. 남에게 떠밀려도 샌다
        const J = Math.hypot(wx - this._wx, wz - this._wz), walk = Math.min(1.2, Math.hypot(this.vel.x - this.groundVel.x, this.vel.z - this.groundVel.z) / 3), slick = L.leak * (fr < 1 ? 1.2 : 1);
        const bad = slick * (0.9 * Math.pow(Math.max(0, J - 0.25), 1.45) + (J < 0.6 ? Math.max(0, jerk / 2 - 1) * 1.6 : 0) + Math.max(0, pull - 1.5)) * (this.grounded ? 1 : 0.45), base = 0.075 * slick * walk;
        for (const g of this.grips) {
          if (g.off > 0) { g.off -= dt * (1 - 0.45 * Math.min(1, walk)); if (g.off <= 0) { g.off = 0; g.seal = 1; game.emit({ t: 'cupOn', p: this.idx, side: g.side, pos: g.world.clone() }); } continue; }
          const other = this.grips[g.side > 0 ? 1 : 0], rate = bad + base; g.seal = clamp(g.seal - (walk < 0.12 && bad < 0.02 ? -0.55 : rate * (g.side > 0 ? 1 : 0.7) * (other.off > 0 ? 1.6 : 1)) * dt, 0, 1);
          if (g.seal <= 0) { g.off = 0.62; game.emit({ t: 'cupOff', p: this.idx, side: g.side, pos: g.world.clone() }); }
        }
        this.wet = 1 - Math.max(...this.grips.map((g) => (g.off > 0 ? 0 : g.seal))); if (this.grips.every((g) => g.off > 0)) return game.release(this, 'slip');
        return;
      }
      const rate = (jerk / 2.7 - 1) * 2.6 + Math.max(0, pull - 1.5) * 1.3;
      this.wet = clamp(this.wet + (rate > 0 ? rate * dt * (this.grounded ? 1 : 0.45) : -dt * 0.9), 0, 1);
      if (this.wet >= 1) return game.release(this, 'slip');
    }
    if (T?.id === 'strap') return this._strap(dt, game, over);
  }

  // 멜빵: 걸으면 땀이 나고, 멈추면 쪼그려 앉아 물건을 내려놓고 쉰다. 무거울수록 빨리 지친다.
  _strap(dt, game, over) {
    const T = this.tool, move = this.wish > 0.15; this.still = move || !this.grounded ? 0 : (this.still ?? 0) + dt;
    T.squat = clamp(T.squat + clamp((this.still > 0.2 ? 1 : 0) - T.squat, -4 * dt, 3.2 * dt), 0, 1);
    if (T.squat > 0.5) T.sta = Math.min(1, T.sta + 0.8 * dt); else if (move) T.sta = Math.max(0, T.sta - (0.008 + 0.040 * over) * dt);
    if (T.sta <= 0) { if (!T.spentT) game.emit({ t: 'spent', p: this.idx }); T.spentT += dt; if (T.spentT > 1.5) { T.spentT = 0; T.sta = 0.35; this.grabCd = 0; game.release(this, 'slip'); this.grabCd = 1; game.emit({ t: 'plop', p: this.idx }); this.plopT = 1; } } else T.spentT = 0;
  }
}

// 물건 위쪽과 가는 길 머리 위에 남은 여유 (m). 모자라면 음수
function headroom(p, cg, feet) {
  const c = cg.center(V()), l = Math.hypot(p.vel.x, p.vel.z), ux = l > 0.4 ? p.vel.x / l : Math.sin(p.holdYaw), uz = l > 0.4 ? p.vel.z / l : Math.cos(p.holdYaw), e = cg.extent({ x: ux, y: 0, z: uz }, c), top = cg.highY() - (p.tool.high ?? 0); let m = 0.04 + 1.5 * cg.law.feel; /* 세게 뜰수록 높이 떠 있다 */
  const n = Math.ceil((2 * e + 2.35) / 0.3); /* 문틀(50cm)을 사이로 놓치지 않게 촘촘히 */ for (let i = 0; i <= n; i++) for (const s of [-0.45, 0.45]) { const f = -e - 0.25 + (2 * e + 2.35) * i / n; const h = p.world.castRay(new p.R.Ray({ x: c.x + ux * f - uz * s, y: feet + 1.35, z: c.z + uz * f + ux * s }, { x: 0, y: 1, z: 0 }), 5, true, undefined, GR.groundRayHold, undefined, p.body); if (h && h.timeOfImpact > 0.02) m = Math.min(m, feet + 1.35 + h.timeOfImpact - 0.22 - top); } // 벽 속에서 시작한 광선은 천장이 아니다
  if (m >= 0) return m; const low = cg.lowY() - (p.tool.high ?? 0) - feet - 0.16; // 낮은 문이면 평소보다도 더 내린다. 내려도 못 지나갈 키(기린)는 그대로 둔다
  return low > 0 && -m - 0.16 <= low ? Math.max(m, -low) : 0;
}
function world_castDown(p, max) { return p.world.castRay(new p.R.Ray(p.pos, { x: 0, y: -1, z: 0 }), max, true, undefined, GR.cargoRay, undefined, p.body); }
function gb_push(gb, jy, pos) { if (gb.isDynamic()) gb.applyImpulseAtPoint({ x: 0, y: -Math.min(jy, 7), z: 0 }, pos, true); }
