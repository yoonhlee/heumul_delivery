// 달리는 흐물이. 사람과 경쟁자가 똑같은 몸을 쓴다: 달리기, 점프, 몸 날리기, 던지기, 가로채기.
import { Vector3, Quaternion, clamp, wrapPi, V } from '../../sim/mathx.js';

export const P = { mass: 50, r: 0.34, half: 0.26, ride: 0.3, run: 6.5, acc: 46, air: 17, wet: 7.5 };
const _q = new Quaternion(), UP = V(0, 1, 0);

export class Runner {
  constructor(race, idx, info) {
    this.race = race; this.idx = idx; this.info = info; this.human = info.human ?? -1; this.name = info.name;
    const { RP, world, GR } = race;
    this.body = world.createRigidBody(RP.RigidBodyDesc.dynamic().setTranslation(0, 5, 0).lockRotations().setCanSleep(false).setLinearDamping(0).setAngularDamping(1.1).setCcdEnabled(true));
    this.col = world.createCollider(RP.ColliderDesc.capsule(P.half, P.r).setMass(P.mass).setFriction(0).setRestitution(0).setFrictionCombineRule(RP.CoefficientCombineRule.Min).setCollisionGroups(GR.runner), this.body);
    this.input = { x: 0, z: 0, jump: false, act: false }; this.pj = false; this.pa = false;
    this.pos = V(); this.vel = V(); this.pv = V(); this.yaw = 0; this.tilt = new Quaternion(); this.groundVel = V(); this.groundN = V(0, 1, 0); this.L = { x: 0, y: 0, z: 0, i: 0, s: 0 };
    this.parcel = null; this.reset(); this.cp = 0; this.place = 0; this.doneT = 0; this.out = false; this.falls = 0; this.hits = 0; this.steals = 0; this.best = 0; this.load = 0; this.stepPhase = race.R() * 2; this.grounded = true; this.safe = 0;
  }
  reset() { this.state = 'run'; this.stateT = 0; this.air = 0; this.jumpBuf = 0; this.jumpCd = 0; this.actCd = 0; this.pickCd = 0; this.hitCd = 0; this.stun = 0; this.ground = null; this.guard = 0; this.shoveT = 0; this.flatT = 0; this.diving = false; this.bounced = 0; this.slideK = 0; }
  put(p, yaw) { const b = this.body; b.setTranslation({ x: p.x, y: p.y + 0.9, z: p.z }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); b.lockRotations(true, true); this.col.setFriction(0); this.col.setCollisionGroups(this.race.GR.runner); this.tilt.identity(); this.pos.set(p.x, p.y + 0.9, p.z); this.vel.set(0, 0, 0); this.pv.set(0, 0, 0); this.yaw = yaw; this.reset(); this.teleported = true; }

  drop(why, vx = 0, vz = 0) { // 물건을 놓친다
    const c = this.parcel; if (!c) return; const R = this.race.R, v = this.vel, s = Math.sin(this.yaw), k = Math.cos(this.yaw); c.loose(V(this.pos.x + s * 0.2, this.pos.y + 1.15, this.pos.z + k * 0.2), V(v.x * 0.55 + vx + (R() - 0.5) * 1.6, Math.max(0, v.y * 0.4) + 2.4, v.z * 0.55 + vz + (R() - 0.5) * 1.6), { x: (R() - 0.5) * 7, y: (R() - 0.5) * 5, z: (R() - 0.5) * 7 }, 0); this.pickCd = why === 'slip' ? 0.5 : 0.25; this.race.emit({ t: 'drop', p: this.idx, why, pos: this.pos.clone() });
  }
  // 맞아서 나자빠진다
  knock(vx, vy, vz, why, by) {
    if (this.state === 'down' || this.state === 'flat' || this.state === 'done' || this.state === 'splash' || this.safe > 0) return false;
    const b = this.body, v = b.linvel(), p = Math.hypot(vx, vz); if (this.parcel) this.drop('hit', vx * 0.3, vz * 0.3); this.state = 'down'; this.stateT = 0; this.diving = false; this.hits++;
    b.setLinvel({ x: v.x * 0.25 + vx, y: Math.max(v.y * 0.3, 0) + vy, z: v.z * 0.25 + vz }, true); b.lockRotations(false, true); b.setEnabledRotations(true, true, true, true);
    const h = p || 1, dx = p > 0.3 ? vx / h : -Math.sin(this.yaw), dz = p > 0.3 ? vz / h : -Math.cos(this.yaw), w = clamp(4 + p * 0.9, 5, 12); b.setAngvel({ x: dz * w, y: (this.race.R() - 0.5) * 5, z: -dx * w }, true); this.col.setFriction(0.75);
    this.race.emit({ t: 'knock', p: this.idx, why, by: by?.idx ?? -1, v: p, pos: this.pos.clone() }); return true;
  }
  flatten() { if (this.state === 'flat' || this.state === 'done' || this.safe > 0) return; if (this.state === 'down') { this.body.lockRotations(true, true); this.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); this.col.setFriction(0); this.tilt.identity(); } if (this.parcel) this.drop('hit', (this.race.R() - 0.5) * 3, -3); this.state = 'flat'; this.stateT = 0; this.diving = false; this.hits++; this.col.setCollisionGroups(this.race.GR.flat); const v = this.body.linvel(); this.body.setLinvel({ x: v.x * 0.1, y: Math.min(0, v.y), z: v.z * 0.1 }, true); this.race.emit({ t: 'flat', p: this.idx, pos: this.pos.clone() }); }
  shove(d, k) { const x = Math.cos(this.yaw) * d * k, z = -Math.sin(this.yaw) * d * k, v = this.body.linvel(); this.body.setLinvel({ x: v.x + x, y: this.grounded ? Math.max(v.y, 1.6) : v.y, z: v.z + z }, true); this.shoveT = 0.3; }
  stagger(t) { this.stun = Math.max(this.stun, t); }

  throwIt() {
    const c = this.parcel, it = this.race.item, s = Math.sin(this.yaw), k = Math.cos(this.yaw), f = 9.6 * it.throwK, u = 5.4 * Math.sqrt(it.grav) * (0.6 + 0.4 * it.throwK); c.loose(V(this.pos.x + s * 0.55, this.pos.y + 1.2, this.pos.z + k * 0.55), V(this.vel.x * 0.55 + s * f, u + Math.max(0, this.vel.y * 0.3), this.vel.z * 0.55 + k * f), { x: k * 5, y: 0, z: -s * 5 }, 0.9); this.pickCd = 0.55; this.actCd = 0.5; this.throwT = 0.3; this.race.emit({ t: 'throw', p: this.idx, pos: this.pos.clone() });
  }
  // 빈손일 때: 앞에 있는 사람의 물건을 가로챈다
  snatch() {
    this.actCd = 0.55; this.reachT = 0.32; const s = Math.sin(this.yaw), c = Math.cos(this.yaw); let best = null, bd = 1.65; for (const o of this.race.runners) { if (o === this || !o.parcel || o.guard > 0 || o.state === 'done' || o.safe > 0) continue; const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, d = Math.hypot(dx, dz); if (d < bd && Math.abs(o.pos.y - this.pos.y) < 1.1 && (dx * s + dz * c) / (d || 1) > 0.25) { bd = d; best = o; } }
    this.race.emit({ t: 'reach', p: this.idx, ok: !!best }); if (!best) return false; const p = best.parcel; p.hold(this); best.parcel = null; this.guard = 1.6; this.steals++; best.stagger(0.55); best.pickCd = 0.3; best.robbed = this.race.t; this.race.emit({ t: 'steal', p: this.idx, from: best.idx, pos: best.pos.clone() }); return true;
  }

  step(dt) {
    const b = this.body, r = this.race, it = r.item, t = b.translation(), v = b.linvel(), inp = this.input, held = !!this.parcel; this.pos.set(t.x, t.y, t.z); this.pv.copy(this.vel); this.vel.set(v.x, v.y, v.z); this.stateT += dt;
    for (const k of ['jumpCd', 'actCd', 'pickCd', 'hitCd', 'stun', 'guard', 'safe', 'shoveT', 'jumpBuf', 'throwT', 'reachT']) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    if (this.state === 'gone') return;
    if (this.state === 'splash') { const u = this.stateT, y = r.sea + (u < 0.22 ? -0.7 : 0.36 + 0.07 * Math.sin(u * 9)); this.grounded = false; b.setLinvel({ x: 0, y: clamp((y - t.y) * 11, -7, 6), z: 0 }, true); if (this.tilt.w < 0.99999) this.tilt.slerp(_q.identity(), 0.2); return; } // 퐁당 빠졌다가 떠올라 허우적거린다
    const g = held ? it.g : 21; b.setGravityScale(g / 21, false);
    const jp = inp.jump && !this.pj, ap = inp.act && !this.pa; this.pj = inp.jump; this.pa = inp.act;
    if (this.state === 'flat') { b.setLinvel({ x: v.x * 0.8 + this.groundVel.x * 0.2, y: Math.min(v.y, 0), z: v.z * 0.8 + this.groundVel.z * 0.2 }, true); if (this.stateT > 1.05) { this.state = 'run'; this.stateT = 0; this.safe = 0.5; this.col.setCollisionGroups(r.GR.runner); b.setLinvel({ x: 0, y: 3.4, z: 0 }, true); r.emit({ t: 'unflat', p: this.idx }); } this._probe(v, dt, false); return; }
    if (this.state === 'down') {
      const q = b.rotation(); this.tilt.set(q.x, q.y, q.z, q.w); const sp = Math.hypot(v.x, v.y, v.z), G = r.groundBelow(this.pos.x, this.pos.y, this.pos.z, 0.75), rel = G ? Math.hypot(v.x - G.vx, v.z - G.vz) : sp; this.grounded = !!G; this.floorY = G ? G.y : undefined; this.groundVel.set(G?.vx || 0, 0, G?.vz || 0); if (G) this.ground = G.body;
      if ((this.stateT > 0.62 && G && rel < 2.6) || (this.stateT > 1.25 && G) || this.stateT > 2.6) { this.yaw = Math.hypot(inp.x, inp.z) > 0.2 ? Math.atan2(inp.x, inp.z) : this.yaw; b.lockRotations(true, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); this.col.setFriction(0); this.state = 'run'; this.stateT = 0; this.stun = 0.22; this.hitCd = 0.55; this.upT = 0.3; b.setLinvel({ x: v.x * 0.4, y: Math.max(v.y, 1.2), z: v.z * 0.4 }, true); r.emit({ t: 'getup', p: this.idx }); } return;
    }
    if (this.tilt.w < 0.99999) this.tilt.slerp(_q.identity(), 1 - Math.exp(-dt * 12));

    this._probe(v, dt, true); const wet = this.grounded && this.wet;
    // 틈에 낀 몸: 발밑 광선은 비었는데 떨어지지도 않는다. 무언가 받치고 있으니 뛸 수 있다
    this.propT = !this.grounded && Math.abs(v.y) < 1.4 && v.y - this.pv.y > -0.45 * g * dt ? (this.propT || 0) + dt : 0; const prop = this.propT > 0.1;
    let ix = inp.x, iz = inp.z; const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; } const wish = Math.min(1, il);
    // 몸 날리기: 배로 미끄러지는 동안에는 방향만 조금 튼다
    if (this.diving && this.propT > 0.16) { this.diving = false; this.stun = 0.12; this.upT = 0.3; r.emit({ t: 'getup', p: this.idx }); }
    if (this.diving) {
      const h = Math.hypot(v.x - this.groundVel.x, v.z - this.groundVel.z); if (this.grounded && this.stateT > 0.08) { this.bellyT = (this.bellyT || 0) + dt; const f = wet ? 0 : 12 * dt / Math.max(h, 0.1), k = Math.max(0, 1 - f); b.setLinvel({ x: this.groundVel.x + (v.x - this.groundVel.x) * k, y: v.y, z: this.groundVel.z + (v.z - this.groundVel.z) * k }, true); if (this.bellyT > (wet ? 0.5 : 0.24) && (h < 3.2 || this.bellyT > 0.5) && !(wet && h > 5)) { this.diving = false; this.stun = 0.2; this.upT = 0.3; r.emit({ t: 'getup', p: this.idx }); } }
      const px = Math.cos(this.yaw), pz = -Math.sin(this.yaw), side = ix * px + iz * pz; b.applyImpulse({ x: px * side * 9 * P.mass * dt, y: 0, z: pz * side * 9 * P.mass * dt }, true); if (wet) this._slope(dt, 0.9); this._after(dt, v); return;
    }
    // 달리기
    let sp = P.run * it.speed * (held ? 1 : 1.05); /* 빈손이 조금 빠르지만, 버리고 달리는 게 이득일 만큼은 아니다 */ if (this.stun > 0) sp *= 0.32; if (this.info.pace) sp *= this.info.pace; const acc = this.stun > 0 || this.shoveT > 0 ? 12 : wet ? P.wet : this.grounded ? P.acc : P.air, tx = ix * sp + this.groundVel.x, tz = iz * sp + this.groundVel.z; let dx = (tx - v.x) / 0.075, dz = (tz - v.z) / 0.075;
    if (wet) { const n = this.groundN, hs = Math.hypot(n.x, n.z) || 1, dnx = n.x / hs, dnz = n.z / hs, along = dx * dnx + dz * dnz; if (hs > 0.05 && along < 0 && (ix * dnx + iz * dnz) >= -0.1) { dx -= along * dnx; dz -= along * dnz; } this._slope(dt, 0.82); const vv = Math.hypot(v.x, v.z); if (vv > 13.5) b.setLinvel({ x: v.x * 13.5 / vv, y: v.y, z: v.z * 13.5 / vv }, true); }
    if (!this.grounded && this.shoveT <= 0) { const vv = Math.hypot(v.x, v.z); if (vv > sp + 0.3) { const ux = v.x / vv, uz = v.z / vv, al = dx * ux + dz * uz; if (al < 0 && ix * ux + iz * uz > 0.1) { dx -= al * ux * 0.92; dz -= al * uz * 0.92; } } } // 뜬 동안에는 달려온 기세가 남는다
    const dl = Math.hypot(dx, dz); if (dl > acc) { dx *= acc / dl; dz *= acc / dl; } b.applyImpulse({ x: dx * P.mass * dt, y: 0, z: dz * P.mass * dt }, true);
    this.slideK += ((wet && Math.hypot(v.x, v.z) > 6 ? 1 : 0) - this.slideK) * Math.min(1, dt * 7);
    if (wish > 0.12) { const w = Math.atan2(ix, iz), k = wrapPi(w - this.yaw), top = 13.5 * dt; this.yaw = wrapPi(this.yaw + clamp(k, -top, top)); }
    // 점프, 공중에서 한 번 더 누르면 몸 날리기
    if (jp) { if (!this.grounded && !prop && this.air > 0.12 && this.stun <= 0 && !(v.y < -3 && this.gap < 0.8)) this.dive(); else this.jumpBuf = 0.15; } // 땅에 닿기 직전에 누른 것은 다음 점프로 받아 준다
    if (this.jumpBuf > 0 && (this.grounded || prop || this.air < 0.1) && this.jumpCd <= 0 && this.stun < 0.1) { const vj = held ? it.vJ : 7.15; b.setLinvel({ x: v.x, y: Math.max(v.y, 0) * 0.3 + vj + Math.max(0, this.groundVel.y) * 0.6, z: v.z }, true); this.grounded = false; this.air = 0.11; this.jumpBuf = 0; this.jumpCd = 0.18; this.jumped = true; r.emit({ t: 'jump', p: this.idx, pos: this.pos.clone() }); }
    // 살짝 누르면 낮게
    if (this.jumped && !inp.jump && v.y > 3.2 && !this.grounded) { b.setLinvel({ x: v.x, y: v.y - 26 * dt, z: v.z }, true); }
    if (ap && this.actCd <= 0 && this.stun <= 0) { if (held) this.throwIt(); else this.snatch(); }
    this._after(dt, v);
  }
  dive() { const b = this.body, v = b.linvel(), h = Math.hypot(v.x, v.z), f = Math.max(h + 1.6, 7.9), s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.diving = true; this.stateT = 0; this.bellyT = 0; this.jumped = false; b.setLinvel({ x: s * f, y: Math.max(v.y * 0.25, 0) + 2.6, z: c * f }, true); this.race.emit({ t: 'dive', p: this.idx, pos: this.pos.clone() }); }
  _slope(dt, k) { const n = this.groundN; if (n.y > 0.999) return; const f = 21 * k * P.mass * dt * n.y; this.body.applyImpulse({ x: n.x * f, y: 0, z: n.z * f }, true); }
  _after(dt, v) {
    const hv = Math.hypot(v.x - this.groundVel.x, v.z - this.groundVel.z); if (this.grounded) { const o = this.stepPhase; this.stepPhase += (hv > 0.3 ? 1.1 + hv * 0.62 : 0) * dt; if (Math.floor(o) !== Math.floor(this.stepPhase) && hv > 1 && !this.diving && this.slideK < 0.5) this.race.emit({ t: 'step', p: this.idx, pos: this.pos, v: hv }); }
    if (this.parcel) this.parcel.carry(this, clamp((v.x - this.pv.x) / dt, -60, 60), clamp((v.z - this.pv.z) / dt, -60, 60), dt);
  }
  // 발밑: 광선 다섯 가닥 + 다리 스프링
  _probe(v, dt, legs) {
    const { world, RP, GR } = this.race, y = this.pos.y, rest = P.half + P.r + P.ride, max = rest + (this.air > 0.1 ? 0.95 : 0.36); let best = 1e9, hit = null; if (this.jumpCd <= 0.06) for (let i = 0; i < 5; i++) { const ox = i === 1 ? 0.2 : i === 2 ? -0.2 : 0, oz = i === 3 ? 0.2 : i === 4 ? -0.2 : 0, h = world.castRayAndGetNormal(new RP.Ray({ x: this.pos.x + ox, y, z: this.pos.z + oz }, { x: 0, y: -1, z: 0 }), max, true, undefined, GR.ground, undefined, this.body); if (h && h.timeOfImpact < best && h.timeOfImpact > 0.05) { best = h.timeOfImpact; hit = h; } }
    this.gap = hit ? best - rest : 9; const was = this.grounded, vy = v.y; if (hit && best < rest + (was ? 0.3 : 0.03) && hit.normal.y > 0.45) {
      const own = this.race.owner.get(hit.collider.handle), B = own?.b || null; this.ground = B; this.groundN.set(hit.normal.x, hit.normal.y, hit.normal.z); this.wet = !!own?.a.look.wet; this.groundY = y - best; if (B) this.race.surf(B, this.pos.x, y - best, this.pos.z, this.groundVel); else this.groundVel.set(0, 0, 0);
      if (B && !B.fixed && !B.belt && this.state === 'run') { const w = B.body.angvel(); if (Math.abs(w.y) > 0.01 && Math.abs(w.x) + Math.abs(w.z) < 0.1) this.yaw = wrapPi(this.yaw + w.y * dt); }
      this.grounded = true; this.jumped = false; if (!was) { this.landV = -vy; this.race.emit({ t: 'land', p: this.idx, v: -vy, pos: this.pos.clone() }); if (this.parcel && legs) { const it = this.race.item; if (it.bounce && -vy > 2.6 && !this.diving && !this.wet) { this.body.setLinvel({ x: v.x, y: Math.min(-vy * it.bounce, 8.5), z: v.z }, true); this.grounded = false; this.air = 0; this.jumpCd = 0.12; this.race.emit({ t: 'boing', p: this.idx, pos: this.pos.clone(), v: -vy }); return; } } if (vy < -17 && !this.wet) { this.knock(v.x * 0.3, 2, v.z * 0.3, 'fall'); return; } }
      this.air = 0; if (legs) { const err = best - rest, w = 23, z = 0.75, gn = this.groundN, ry = v.y - this.groundVel.y + clamp(((v.x - this.groundVel.x) * gn.x + (v.z - this.groundVel.z) * gn.z) / Math.max(gn.y, 0.5), -5, 5); let a = 21 - w * w * err - 2 * z * w * ry; a = clamp(a, -16, 120); this.body.applyImpulse({ x: 0, y: a * P.mass * dt, z: 0 }, true); }
    } else { this.grounded = false; this.air += dt; this.ground = null; this.wet = false; this.groundVel.multiplyScalar(Math.exp(-dt * 0.4)); }
  }
}
void UP; void Vector3;
