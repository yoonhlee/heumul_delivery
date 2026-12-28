// 달리는 흐물이. 사람과 경쟁자가 똑같은 몸을 쓴다: 달리기, 점프, 녹기, 말딱지 던지기·붙이기·떼어 가기.
import { Vector3, Quaternion, clamp, wrapPi, V } from '../../sim/mathx.js';
import { tune, JOLT } from './item.js';

export const P = { mass: 50, r: 0.34, half: 0.26, ride: 0.3, run: 6.5, acc: 46, air: 17, wet: 7.5 };
export const STICK = 11, MELT = 0.42; // 딱지가 붙어 있는 시간, 녹은 몸의 키
const _q = new Quaternion();

export class Runner {
  constructor(race, idx, info) {
    this.race = race; this.idx = idx; this.info = info; this.human = info.human ?? -1; this.name = info.name;
    const { RP, world, GR } = race;
    this.body = world.createRigidBody(RP.RigidBodyDesc.dynamic().setTranslation(0, 5, 0).lockRotations().setCanSleep(false).setLinearDamping(0).setCcdEnabled(true));
    this.col = world.createCollider(RP.ColliderDesc.capsule(P.half, P.r).setMass(P.mass).setFriction(0).setRestitution(0).setFrictionCombineRule(RP.CoefficientCombineRule.Min).setCollisionGroups(GR.runner), this.body);
    this.input = { x: 0, z: 0, jump: false, melt: false, act: false, put: false }; this.pj = this.pa = this.pp = this.pm = false;
    this.pos = V(); this.vel = V(); this.pv = V(); this.yaw = 0; this.tilt = new Quaternion(); this.groundVel = V(); this.groundN = V(0, 1, 0); this.L = { x: 0, y: 0, z: 0, i: 0, s: 0 }; this.wind = V();
    this.noun = info.noun || 'cake'; this.base = { adj: info.adj || 'heavy', lv: 1 }; this.rank = idx + 1; this.tag = null; this.hand = null; this.parcel = { t: 9, hp: 1, sway: V(), swayV: V(), flopT: 2, flopD: 0, brokeT: 0 };
    this.reset(); this._word(); this.cp = 0; this.place = 0; this.out = false; this.falls = 0; this.hits = 0; this.best = 0; this.stepPhase = race.R() * 2; this.grounded = true; this.safe = 0; this.guard = 0; this.stats = { thrown: 0, hit: 0, self: 0, peel: 0, got: 0 };
  }
  reset() { this.state = 'run'; this.stateT = 0; this.air = 0; this.jumpBuf = 0; this.jumpCd = 0; this.actCd = 0; this.pickCd = 0; this.hitCd = 0; this.stun = 0; this.ground = null; this.shoveT = 0; this.melted = false; this.meltT = 0; this.meltCd = 0; this.slideK = 0; this.windT = 0; this.throwT = 0; this.slapT = 0; this.putT = 0; this.faceT = 0; this.oilT = 0; this.climbCd = 0; this.climbT = 0; this.clothT = -9; this.clothK = 1; this.splat = false; this.joT = 0; this.jo = null; this.hookCd = 0; this.line = null; }
  put(p, yaw) { const b = this.body; b.setTranslation({ x: p.x, y: p.y + 0.9, z: p.z }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); this._tall(true); this.col.setCollisionGroups(this.race.GR.runner); this.tilt.identity(); this.pos.set(p.x, p.y + 0.9, p.z); this.vel.set(0, 0, 0); this.pv.set(0, 0, 0); this.yaw = yaw; this.reset(); this.teleported = true; }
  // 키를 바꾼다: 서면 알약, 녹으면 납작한 덩어리. 몸의 중심은 늘 발밑에서 0.9 위라서 나머지 셈은 그대로다
  _tall(v) { if (v === this.tall) return; this.tall = v; const c = this.col; if (v) { c.setHalfHeight(P.half); c.setRadius(P.r); c.setTranslationWrtParent({ x: 0, y: 0, z: 0 }); } else { c.setHalfHeight(0.01); c.setRadius(0.17); c.setTranslationWrtParent({ x: 0, y: -0.70, z: 0 }); } }

  // ── 낱말 ──
  get word() { return this.tag || this.base; }
  _word() { const w = this.word; this.it = tune(w.adj, w.lv); if (!this.it.flop) this.parcel.flopD = 0; }
  // 말딱지가 붙는다: 같은 말이면 한 단계 세지고, 다른 말이면 갈아 끼운다
  stick(adj, by = null, how = 'self') { const w = this.word, lv = w.adj === adj ? Math.min(3, w.lv + 1) : 2, up = w.adj === adj && w.lv > 1; this.tag = { adj, lv, t: STICK, by: by?.idx ?? -1 }; this._word(); this.parcel.flopT = 0.9; if (this.parcel.hp < 1) this.parcel.hp = 1; this.race.emit({ t: 'stuck', p: this.idx, by: by?.idx ?? -1, adj, lv, up, how, pos: this.pos.clone() }); if (how === 'throw') this.jolt(adj); return lv; }
  // 던져 맞은 말은 확 밴다: 말마다 다른 꼴로 한숨 허우적댄다
  jolt(adj) {
    if (this.state === 'hang') { if (adj === 'slippery' || adj === 'flopping' || adj === 'bouncy') this.unhook('slip'); if (adj !== 'fragile') return; } if (this.state !== 'run' && this.state !== 'hang') return; this.jo = adj; this.joT = JOLT[adj]; this.joN = 0; this.joY = this.pos.y + 1.75; this.race.emit({ t: 'jolt', p: this.idx, adj, pos: this.pos.clone() });
    if (this.melted && this._room()) { this.melted = false; this._tall(true); this.col.setCollisionGroups(this.race.GR.runner); this.meltCd = 0.35; } if (adj === 'fragile') this.shatter(2.3);
  }
  get jolted() { return this.joT > 0 ? this.jo : null; }
  peel(why) { const t = this.tag; if (!t) return null; this.tag = null; this._word(); this.race.emit({ t: 'peel', p: this.idx, adj: t.adj, why, pos: this.pos.clone() }); return t.adj; }
  // 던질 상대: 앞쪽 부채꼴에서 가장 가깝고 가장 곧은 사람
  aim() {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); let best = null, bd = 1e9; for (const o of this.race.runners) { if (o === this || o.out || o.state === 'done' || o.state === 'splash' || o.safe > 0 || o.guard > 0) continue; const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, d = Math.hypot(dx, dz); if (d > 10.5 || Math.abs(o.pos.y - this.pos.y) > 4) continue; const k = (dx * s + dz * c) / (d || 1); if (k < (d < 1.8 ? 0.3 : 0.80)) continue; const q = d * (1 + (1 - k) * 5); if (q < bd) { bd = q; best = o; } } return best;
  }
  throwIt() { const a = this.hand, to = this.aim(); this.hand = null; this.pickCd = 0.35; this.actCd = 0.45; this.throwT = 0.34; this.stats.thrown++; this.race.fling(this, a, to); if (to) { const w = Math.atan2(to.pos.x - this.pos.x, to.pos.z - this.pos.z); this.faceT = 0.2; this.face = w; } }
  // 빈손: 코앞 사람의 딱지를 떼어 내 손에 쥔다
  near() {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw); let best = null, bd = 1.9; for (const o of this.race.runners) { if (o === this || !o.tag || o.state === 'done' || o.out || o.safe > 0) continue; const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, d = Math.hypot(dx, dz); if (d < bd && Math.abs(o.pos.y - this.pos.y) < 1.2 && (dx * s + dz * c) / (d || 1) > 0.2) { bd = d; best = o; } } return best;
  }
  snatch() {
    this.actCd = 0.5; this.slapT = 0.3; const best = this.near(); this.race.emit({ t: 'reach', p: this.idx, ok: !!best }); if (!best) return false; const a = best.peel('taken'); this.hand = a; this.pickCd = 0.3; this.stats.peel++; this.race.emit({ t: 'taken', p: this.idx, from: best.idx, adj: a, pos: best.pos.clone() }); return true;
  }

  // ── 맞기 ──
  // 철퍽: 날아가서 바닥에 퍼졌다가 다시 뭉친다
  knock(vx, vy, vz, why, by) {
    if (this.state !== 'run' || this.safe > 0) return false; const b = this.body, v = b.linvel(), p = Math.hypot(vx, vz); this.state = 'down'; this.stateT = 0; this.landT = 0; this.splat = false; this.hits++; this._tall(true); this.melted = false; b.setLinvel({ x: v.x * 0.25 + vx, y: Math.max(v.y * 0.3, 0) + vy, z: v.z * 0.25 + vz }, true); this.spinA = p > 0.3 ? Math.atan2(vx, vz) : this.yaw + Math.PI; this.race.emit({ t: 'knock', p: this.idx, why, by: by?.idx ?? -1, v: p, pos: this.pos.clone() }); if (this.it.frag > 1 || (this.it.frag && this.race.R() < 0.4)) this.shatter(); return true;
  }
  flatten() { if (this.state === 'flat' || this.state === 'done' || this.state === 'splash' || this.safe > 0) return false; this.state = 'flat'; this.stateT = 0; this.melted = false; this.hits++; this._tall(false); this.col.setCollisionGroups(this.race.GR.flat); const v = this.body.linvel(); this.body.setLinvel({ x: v.x * 0.1, y: Math.min(0, v.y), z: v.z * 0.1 }, true); this.race.emit({ t: 'flat', p: this.idx, pos: this.pos.clone() }); return true; }
  // 와장창: 물건이 깨져서 다시 꺼내 이는 동안 굼떠진다. 딱지도 같이 떨어진다
  shatter(T = 1.7) { if (this.parcel.brokeT > 0) return; this.parcel.brokeT = T; this.parcel.hp = 1; this.race.emit({ t: 'shatter', p: this.idx, noun: this.noun, pos: this.pos.clone() }); if (this.tag) this.peel('broke'); }
  shove(d, k) { const x = Math.cos(this.yaw) * d * k, z = -Math.sin(this.yaw) * d * k, v = this.body.linvel(); this.body.setLinvel({ x: v.x + x, y: this.grounded ? Math.max(v.y, 1.6) : v.y, z: v.z + z }, true); this.shoveT = 0.3; }
  stagger(t) { this.stun = Math.max(this.stun, t); }

  step(dt) {
    const b = this.body, r = this.race, it = this.it, t = b.translation(), v = b.linvel(), inp = this.input; this.pos.set(t.x, t.y, t.z); this.pv.copy(this.vel); this.vel.set(v.x, v.y, v.z); this.stateT += dt; const pc = this.parcel; pc.t += dt;
    for (const k of ['jumpCd', 'actCd', 'pickCd', 'hitCd', 'stun', 'guard', 'safe', 'shoveT', 'jumpBuf', 'throwT', 'slapT', 'meltCd', 'faceT', 'putT', 'oilT', 'climbCd', 'climbT', 'joT', 'hookCd']) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    if (pc.brokeT > 0) { pc.brokeT -= dt; if (pc.brokeT <= 0) { pc.brokeT = 0; pc.t = 0; r.emit({ t: 'mend', p: this.idx }); } }
    if (this.tag && this.state !== 'done') { this.tag.t -= dt; if (this.tag.t <= 0) this.peel('old'); }
    const jp = inp.jump && !this.pj, ap = inp.act && !this.pa, pp = inp.put && !this.pp, mp = inp.melt && !this.pm; this.pj = inp.jump; this.pa = inp.act; this.pp = inp.put; this.pm = inp.melt;
    if (this.state === 'splash') { this.grounded = false; b.setLinvel({ x: v.x * 0.86, y: clamp((this.fallY + 0.9 - t.y) * 14, -9, 4), z: v.z * 0.86 }, true); this.tilt.slerp(_q.identity(), 0.2); return; } // 골목 바닥에 철퍽
    if (this.state === 'hang') return this._hang(dt, inp, jp, ap, pp);
    const J = this.jolted; b.setGravityScale(J === 'floaty' ? 0 : it.g / 21, false);
    if (this.state === 'flat') { b.setLinvel({ x: v.x * 0.8 + this.groundVel.x * 0.2, y: Math.min(v.y, 0), z: v.z * 0.8 + this.groundVel.z * 0.2 }, true); this._probe(v, dt, true); if (this.stateT > 0.95 && this._room()) { this._up(); b.setLinvel({ x: 0, y: 3.2, z: 0 }, true); this.safe = 0.4; r.emit({ t: 'unflat', p: this.idx }); } return; }
    if (this.state === 'down') {
      const G = r.groundBelow(this.pos.x, this.pos.y, this.pos.z, 0.98); this.grounded = !!G && v.y < 2; this.groundVel.set(G?.vx || 0, 0, G?.vz || 0); if (G) { this.ground = G.body; this.groundY = G.y; }
      if (!this.splat) { const w = clamp(this.stateT * 8.5, 0, 3.0); this.tilt.setFromAxisAngle(_ax.set(Math.cos(this.spinA), 0, -Math.sin(this.spinA)), w * 0.55); if (this.grounded && this.stateT > 0.14) { this.splat = true; this.landT = 0; r.emit({ t: 'splat', p: this.idx, v: -v.y, pos: this.pos.clone() }); } }
      else { this.landT += dt; this.tilt.slerp(_q.identity(), 0.35); this._probe(v, dt, true); const f = Math.exp(-dt * 5.5); b.setLinvel({ x: this.groundVel.x + (v.x - this.groundVel.x) * f, y: v.y, z: this.groundVel.z + (v.z - this.groundVel.z) * f }, true); if (!this.grounded && this.landT > 0.1 && v.y < -4) this.splat = false; }
      if ((this.splat && this.landT > 0.62) || this.stateT > 2.8) { this.yaw = Math.hypot(inp.x, inp.z) > 0.2 ? Math.atan2(inp.x, inp.z) : this.yaw; this._up(); this.stun = 0.16; this.hitCd = 0.6; b.setLinvel({ x: v.x * 0.4, y: Math.max(v.y, 1.4), z: v.z * 0.4 }, true); r.emit({ t: 'getup', p: this.idx }); } return;
    }
    if (this.tilt.w < 0.99999) this.tilt.slerp(_q.identity(), 1 - Math.exp(-dt * 12));

    this._probe(v, dt, true); const wet = this.grounded && this.wet;
    // 틈에 낀 몸: 발밑 광선은 비었는데 떨어지지도 않는다. 무언가 받치고 있으니 뛸 수 있다
    this.propT = !this.grounded && Math.abs(v.y) < 1.4 && v.y - this.pv.y > -0.45 * it.g * dt ? (this.propT || 0) + dt : 0; const prop = this.propT > 0.1;
    let ix = inp.x, iz = inp.z; const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; } const wish = Math.min(1, il);

    // 녹기: 누르고 있는 동안 웅덩이가 되어 낮은 틈을 빠져나간다. 처음 한 번 쭉 미끄러지고, 오래 버티지는 못한다
    if (this.melted) { this.meltT += dt; if (((!inp.melt && this.meltT > 0.38) || this.meltT > 1.7) && this._room()) { this.melted = false; this._tall(true); this.col.setCollisionGroups(r.GR.runner); this.meltCd = 0.35; r.emit({ t: 'rise', p: this.idx, pos: this.pos.clone() }); } }
    else if (mp && this.meltCd <= 0 && this.stun <= 0.05) { this.melted = true; this.meltT = 0; this._tall(false); this.col.setCollisionGroups(r.GR.melt); const h = Math.hypot(v.x, v.z), f = Math.max(h + 1.4, wish > 0.2 ? 7.8 : h), s = Math.sin(this.yaw), c = Math.cos(this.yaw); b.setLinvel({ x: s * f, y: this.grounded ? v.y : Math.min(v.y, 0) - 5.5, z: c * f }, true); r.emit({ t: 'melt', p: this.idx, pos: this.pos.clone(), air: !this.grounded }); }

    // 달리기
    const m = this.melted; let sp = P.run * it.speed; if (m) sp *= 0.62 + 0.62 * Math.exp(-this.meltT * 2.6); if (this.stun > 0) sp *= 0.32; if (pc.brokeT > 0) sp *= 0.45; if (this.clothT > r.t - 0.05) sp *= this.clothK; if (this.info.pace) sp *= this.info.pace; if (J === 'heavy') sp *= 0.32; else if (J === 'floaty') sp *= 0.5; else if (J === 'bouncy') sp *= 0.38; else if (J === 'flopping') sp *= 0.45;
    const oil = this.oilT > 0 ? 0.22 : 1, acc = J === 'slippery' ? 2.5 : this.stun > 0 || this.shoveT > 0 ? 12 : wet ? P.wet : this.grounded ? P.acc * it.grip * oil * (m ? 0.45 : 1) : P.air, wx = this.wind.x * it.wind * (m ? 0.35 : 1), wz = this.wind.z * it.wind * (m ? 0.35 : 1), tx = ix * sp + this.groundVel.x + wx, tz = iz * sp + this.groundVel.z + wz; let dx = (tx - v.x) / 0.075, dz = (tz - v.z) / 0.075;
    if (wet) { const n = this.groundN, hs = Math.hypot(n.x, n.z) || 1, dnx = n.x / hs, dnz = n.z / hs, along = dx * dnx + dz * dnz; if (hs > 0.05 && along < 0 && (ix * dnx + iz * dnz) >= -0.1) { dx -= along * dnx; dz -= along * dnz; } this._slope(dt, m || it.adj === 'slippery' ? 0.95 : 0.82); const vv = Math.hypot(v.x, v.z), top = it.adj === 'slippery' ? 15.5 : 13.5; if (vv > top) b.setLinvel({ x: v.x * top / vv, y: v.y, z: v.z * top / vv }, true); }
    if (!this.grounded && this.shoveT <= 0) { const vv = Math.hypot(v.x, v.z); if (vv > sp + 0.3) { const ux = v.x / vv, uz = v.z / vv, al = dx * ux + dz * uz; if (al < 0 && ix * ux + iz * uz > 0.1) { dx -= al * ux * 0.92; dz -= al * uz * 0.92; } } } // 뜬 동안에는 달려온 기세가 남는다
    const dl = Math.hypot(dx, dz), ac = acc + Math.hypot(wx, wz) * 5; if (dl > ac) { dx *= ac / dl; dz *= ac / dl; } b.applyImpulse({ x: dx * P.mass * dt, y: 0, z: dz * P.mass * dt }, true);
    this.slideK += ((wet && Math.hypot(v.x, v.z) > 6 ? 1 : 0) - this.slideK) * Math.min(1, dt * 7);
    if (this.faceT > 0) this.yaw = wrapPi(this.yaw + clamp(wrapPi(this.face - this.yaw), -0.3, 0.3)); else if (wish > 0.12) { const w = Math.atan2(ix, iz), top = (m ? 6 : 13.5) * dt; this.yaw = wrapPi(this.yaw + clamp(wrapPi(w - this.yaw), -top, top)); }
    // 확 밴 말
    if (J === 'heavy') this.jumpBuf = 0; else if (J === 'floaty') { b.setLinvel({ x: v.x, y: clamp((this.joY + Math.sin(this.joT * 5) * 0.12 - t.y) * 3.4, -2, 3.4), z: v.z }, true); this.jumpBuf = 0; this.grounded = false; this.air = 0.2; }
    else if (J === 'bouncy') { if (this.grounded && this.jumpCd <= 0) { b.setLinvel({ x: v.x * 0.5, y: 6.4 - this.joN * 0.7, z: v.z * 0.5 }, true); this.joN++; this.grounded = false; this.air = 0.11; this.jumpCd = 0.2; r.emit({ t: 'boing', p: this.idx, pos: this.pos.clone(), v: 7 }); } this.jumpBuf = 0; }
    else if (J === 'flopping') { const k = Math.floor((JOLT.flopping - this.joT) / 0.45); if (k >= this.joN) { this.joN = k + 1; this.shove(k % 2 ? 1 : -1, 3.6); r.emit({ t: 'flop', p: this.idx, d: k % 2 ? 1 : -1, pos: this.pos.clone() }); r.flopHit(this); } }
    // 점프
    if (jp && !(J && J !== 'slippery')) this.jumpBuf = 0.15;
    if (this.jumpBuf > 0 && !m && (this.grounded || prop || this.air < 0.1) && this.jumpCd <= 0 && this.stun < 0.1) { b.setLinvel({ x: v.x, y: Math.max(v.y, 0) * 0.3 + it.vJ + Math.max(0, this.groundVel.y) * 0.6, z: v.z }, true); this.grounded = false; this.air = 0.11; this.jumpBuf = 0; this.jumpCd = 0.18; this.jumped = true; r.emit({ t: 'jump', p: this.idx, pos: this.pos.clone() }); }
    // 처마에 철퍽 매달렸다가 꿀럭 넘어간다: 벽에 닿았는데 턱이 가슴 높이보다 낮으면
    if (!this.grounded && !m && wish > 0.3 && this.climbCd <= 0 && v.y < 2.4 && v.y > -9 && this.stun < 0.05 && this.air > 0.12) { const L = Math.hypot(ix, iz), dx2 = ix / L, dz2 = iz / L, fy = this.pos.y - 0.9; const { world, RP, GR } = r, h = world.castRayAndGetNormal(new RP.Ray({ x: this.pos.x + dx2 * 0.62, y: fy + 1.12, z: this.pos.z + dz2 * 0.62 }, { x: 0, y: -1, z: 0 }), 1.0, true, undefined, GR.ground); if (h && h.timeOfImpact > 0.02 && h.normal.y > 0.7) { const up = 1.12 - h.timeOfImpact, own = r.owner.get(h.collider.handle); if (up > 0.12 && (!own || own.a.role === 'floor' || own.b.kind === 'sign' || own.b.kind === 'rail' || own.b.kind === 'block' || own.b.kind === 'yard')) { this.climbCd = 0.7; this.climbT = 0.3; b.setLinvel({ x: dx2 * 2.6 + (own ? 0 : 0), y: Math.sqrt(2 * it.g * (up + 0.28)), z: dz2 * 2.6 }, true); r.emit({ t: 'climb', p: this.idx, pos: this.pos.clone() }); } } }
    if (it.glide && inp.jump && !this.grounded && v.y < -it.glide && !m) { b.setLinvel({ x: v.x, y: -it.glide, z: v.z }, true); this.glideT = r.t; } // 떠다니는 몸은 뛰어서 꾹 누르고 있으면 둥실둥실 내려온다
    if (this.jumped && !inp.jump && v.y > 3.2 && !this.grounded) b.setLinvel({ x: v.x, y: v.y - 26 * dt, z: v.z }, true); // 살짝 누르면 낮게
    if (!m && this.stun <= 0) this._hands(ap, pp); if (!this.grounded && !m && this.hookCd <= 0 && this.state === 'run') this._hook();
    this._after(dt, v);
  }
  _hands(ap, pp) { if (this.race.phase !== 'go') return; if (pp && this.hand) { const a = this.hand; this.hand = null; this.putT = 0.32; this.pickCd = 0.3; this.stats.self++; this.stick(a, this, 'self'); } else if (ap && this.actCd <= 0) { if (this.hand) this.throwIt(); else this.snatch(); } }

  // ── 도르래 빨랫줄 ──
  // 인 물건을 줄에 턱 걸고 매달려 골목을 건넌다. 뜬 몸이 줄 가까이 오면 저절로 걸린다
  _hook() {
    const s = this.race.course.segs[this.L.i], Z = s.zip; if (!Z || this.vel.y > 3.5) return; const { x, y, z } = this.L; if (z < Z.z0 - 0.15 || z > Z.z1 - 1.2) return; let best = null, bd = 1.45; for (const b of Z.ropes) { if (b.st.cut > 0) continue; const h = Z.at(b, z) - Z.arm, d = Math.abs(x - b.look.x); if (d < bd && y > h - 1.0 && y < h + 1.7) { bd = d; best = b; } } if (!best) return;
    const v = this.body.linvel(); this.state = 'hang'; this.stateT = 0; this.line = best; this.zipV = Math.max(3, v.x * Math.sin(s.yaw) + v.z * Math.cos(s.yaw)); this.joT = 0; this.stun = 0; this.shoveT = 0; best.st.v += 1.6 * this.it.load; this.race.emit({ t: 'hook', p: this.idx, b: best.id, pos: this.pos.clone() });
  }
  unhook(why) { if (this.state !== 'hang') return; const s = this.race.course.segs[this.line.seg], v = this.body.linvel(); this.state = 'run'; this.stateT = 0; this.line.st.v -= 1.2; this.line = null; this.grounded = false; this.air = 0.2; this.hookCd = why === 'slip' || why === 'snap' ? 1.6 : why === 'end' ? 1 : 0.3; const f = why === 'end' ? 6.8 : this.zipV * 0.9; if (why !== 'hop') this.body.setLinvel({ x: Math.sin(s.yaw) * f, y: why === 'end' ? 2.2 : Math.min(v.y, 0), z: Math.cos(s.yaw) * f }, true); this.race.emit({ t: 'unhook', p: this.idx, why, pos: this.pos.clone() }); }
  _hang(dt, inp, jp, ap, pp) {
    const b = this.body, r = this.race, B = this.line, s = r.course.segs[B.seg], Z = s.zip, it = this.it, L = s.toLocal(this.pos, _hl), sy = Math.sin(s.yaw), cy = Math.cos(s.yaw); this.grounded = false; this.air = 0.2; this.wet = false; this.groundVel.set(0, 0, 0); b.setGravityScale(0, false); this.tilt.slerp(_q.identity(), 0.2);
    // 무거울수록 빨리 내려가고 줄은 더 처진다. 널린 빨래에 걸리면 허우적댄다
    let vt = 6.9 + 0.55 * Math.min(it.load, 4) + (it.adj === 'slippery' ? 1.6 : 0); for (const c of B.st.cloth) if (Math.abs(L.z - c.z) < 0.55) { if (this.clothT < r.t - 0.3) { this.wraps = (this.wraps || 0) + 1; r.emit({ t: 'cloth', p: this.idx, b: B.id, pos: this.pos.clone() }); } this.clothT = r.t + 0.3; c.k = 1; } if (this.clothT > r.t) vt *= 0.34; if (this.info.pace) vt *= this.info.pace;
    for (const o of r.runners) if (o !== this && o.state === 'hang' && o.line === B) { const d = o.L.z - L.z; if (d > 0 && d < 1.05) { vt = Math.min(vt, o.zipV * 0.92); o.zipV += 0.05; } }
    this.zipV += clamp(vt - this.zipV, -14 * dt, 9 * dt); const z = L.z + this.zipV * dt, gy = Z.at(B, z) - Z.arm, ex = B.look.x - L.x, ey = gy - L.y, kx = clamp(ex * 9, -6, 6), v = b.linvel(); b.setLinvel({ x: sy * this.zipV + cy * kx, y: clamp(ey * 14, -9, 9), z: cy * this.zipV - sy * kx }, true); void v; this.yaw = wrapPi(this.yaw + clamp(wrapPi(s.yaw - this.yaw), -0.2, 0.2));
    this._hands(ap, pp); if (this.state !== 'hang') return; if (z > Z.z1) { this.unhook('end'); return; }
    if (jp && this.stateT > 0.12) { const l = Math.hypot(inp.x, inp.z), side = l > 0.2 ? (inp.x * cy - inp.z * sy) / l : 0; this.unhook('hop'); const f = this.zipV * 0.95, q = Math.abs(side) > 0.35 ? Math.sign(side) * 5.6 : 0; b.setLinvel({ x: sy * f + cy * q, y: it.vJ * 0.62, z: cy * f - sy * q }, true); r.emit({ t: 'jump', p: this.idx, pos: this.pos.clone() }); }
    this._after(dt, this.body.linvel());
  }
  _up() { this.state = 'run'; this.stateT = 0; this.splat = false; this._tall(true); this.col.setCollisionGroups(this.race.GR.runner); }
  // 머리 위가 비었나
  _room() { const { world, RP, GR } = this.race; return !world.castRay(new RP.Ray({ x: this.pos.x, y: this.pos.y - 0.6, z: this.pos.z }, { x: 0, y: 1, z: 0 }), 1.15, true, undefined, GR.ground); }
  _slope(dt, k) { const n = this.groundN; if (n.y > 0.999) return; const f = 21 * k * P.mass * dt * n.y; this.body.applyImpulse({ x: n.x * f, y: 0, z: n.z * f }, true); }
  _after(dt, v) {
    const it = this.it, pc = this.parcel, hv = Math.hypot(v.x - this.groundVel.x, v.z - this.groundVel.z); if (this.grounded) { const o = this.stepPhase; this.stepPhase += (hv > 0.3 ? 1.1 + hv * 0.62 : 0) * dt; if (Math.floor(o) !== Math.floor(this.stepPhase) && hv > 1 && !this.melted && this.slideK < 0.5) this.race.emit({ t: 'step', p: this.idx, pos: this.pos, v: hv }); }
    // 인 물건은 흔들리는 추. 화면에만 쓴다
    const s = pc.sway, q = pc.swayV, w = 8.5, ax = clamp((v.x - this.pv.x) / dt, -60, 60), az = clamp((v.z - this.pv.z) / dt, -60, 60); q.x += (-ax * 0.055 * w - s.x * w * w - q.x * 3.4) * dt; q.z += (-az * 0.055 * w - s.z * w * w - q.z * 3.4) * dt; s.x += q.x * dt; s.z += q.z * dt; const m = Math.hypot(s.x, s.z); if (m > 0.9) { s.x *= 0.9 / m; s.z *= 0.9 / m; }
    // 팔딱: 움찔하고 나서 옆으로 튄다. 곁에 있던 사람도 같이 밀려난다
    if (it.flop && this.race.phase === 'go' && !this.melted) { pc.flopT -= dt; if (pc.flopT < 0.42 && !pc.flopD) { pc.flopD = this.race.R() < 0.5 ? -1 : 1; this.race.emit({ t: 'flopWind', p: this.idx, d: pc.flopD }); } if (pc.flopT < 0) { this.shove(pc.flopD, it.flop); { const v = this.body.linvel(), k = 1.1 + 0.9 * it.s; this.body.setLinvel({ x: v.x + Math.sin(this.yaw) * k, y: v.y, z: v.z + Math.cos(this.yaw) * k }, true); } this.race.flopHit(this); this.race.emit({ t: 'flop', p: this.idx, d: pc.flopD, pos: this.pos.clone() }); pc.flopT = it.flopT * (0.75 + 0.5 * this.race.R()); pc.flopD = 0; } }
  }
  // 발밑: 광선 다섯 가닥 + 다리 스프링. 녹았을 때는 낮은 데서 쏜다
  _probe(v, dt, legs) {
    const { world, RP, GR } = this.race, lift = this.tall ? 0 : 0.55, y = this.pos.y - lift, rest = P.half + P.r + P.ride - lift, max = rest + (this.air > 0.1 ? 0.95 : 0.36); let best = 1e9, hit = null; if (this.jumpCd <= 0.06) for (let i = 0; i < 5; i++) { const ox = i === 1 ? 0.2 : i === 2 ? -0.2 : 0, oz = i === 3 ? 0.2 : i === 4 ? -0.2 : 0, h = world.castRayAndGetNormal(new RP.Ray({ x: this.pos.x + ox, y, z: this.pos.z + oz }, { x: 0, y: -1, z: 0 }), max, true, undefined, GR.ground, undefined, this.body); if (h && h.timeOfImpact < best && h.timeOfImpact > 0.02) { best = h.timeOfImpact; hit = h; } }
    this.gap = hit ? best - rest : 9; const was = this.grounded, vy = v.y; if (hit && best < rest + (was ? 0.3 : 0.03) && hit.normal.y > 0.45) {
      const own = this.race.owner.get(hit.collider.handle), B = own?.b || null; this.ground = B; this.groundN.set(hit.normal.x, hit.normal.y, hit.normal.z); this.wet = !!own?.a.look.wet; this.groundY = y - best; if (B) this.race.surf(B, this.pos.x, y - best, this.pos.z, this.groundVel); else this.groundVel.set(0, 0, 0);
      if (B && !B.fixed && !B.belt && this.state === 'run') { const w = B.body.angvel(); if (Math.abs(w.y) > 0.01 && Math.abs(w.x) + Math.abs(w.z) < 0.1) this.yaw = wrapPi(this.yaw + w.y * dt); }
      this.grounded = true; this.jumped = false; if (!was) { this.landV = -vy; this.race.emit({ t: 'land', p: this.idx, v: -vy, pos: this.pos.clone() }); const it = this.it; if (this.state === 'run' && !this.melted) { if (it.frag > 2 && -vy > 8.2) this.shatter(); if (it.bounce && -vy > 2.6 && !this.wet) { this.body.setLinvel({ x: v.x, y: Math.min(-vy * it.bounce, 8.5), z: v.z }, true); this.grounded = false; this.air = 0; this.jumpCd = 0.12; this.race.emit({ t: 'boing', p: this.idx, pos: this.pos.clone(), v: -vy }); return; } if (vy < -17 && !this.wet) { this.knock(v.x * 0.3, 2, v.z * 0.3, 'fall'); return; } } }
      this.air = 0; if (legs) { const err = best - rest, w = 23, z = 0.75, gn = this.groundN, ry = v.y - this.groundVel.y + clamp(((v.x - this.groundVel.x) * gn.x + (v.z - this.groundVel.z) * gn.z) / Math.max(gn.y, 0.5), -5, 5); let a = 21 - w * w * err - 2 * z * w * ry; a = clamp(a, -16, 120); this.body.applyImpulse({ x: 0, y: a * P.mass * dt, z: 0 }, true); }
    } else { this.grounded = false; this.air += dt; this.ground = null; this.wet = false; this.groundVel.multiplyScalar(Math.exp(-dt * 0.4)); }
  }
}
const _ax = new Vector3(), _hl = { x: 0, y: 0, z: 0 };
