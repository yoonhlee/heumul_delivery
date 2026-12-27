// 배달할 물건. 이고 있을 때는 흔들흔들 매달린 추, 놓치면 굴러다니는 진짜 물체.
import { Vector3, Quaternion, V, clamp } from '../../sim/mathx.js';
const _q = new Quaternion();
export class Parcel {
  constructor(race, id) { this.race = race; this.id = id; this.by = null; this.last = null; this.state = 'off'; this.pos = V(); this.q = new Quaternion(); this.vel = V(); this.body = null; this.t = 0; this.hp = 1; this.sway = V(); this.swayV = V(); this.flopT = 0; this.flopD = 0; this.slip = 0; this.hot = 0; }
  hold(r) { this._free(); this.state = 'held'; this.by = r; this.last = r; r.parcel = this; this.t = 0; this.slip = 0; this.flopT = this.race.item.flop ? this.race.item.flopT * (0.5 + 0.5 * this.race.R()) : 0; this.flopD = 0; }
  _free() { if (this.body) { this.race.world.removeRigidBody(this.body); this.body = null; } if (this.by) { this.by.parcel = null; this.by = null; } }
  // 손을 떠난다: 자리와 속도
  loose(pos, vel, spin, hot = 0) {
    const { RP, world, item } = this.race, h = item.size; const yaw = this.by?.yaw || 0; this._free(); this.state = 'loose'; this.t = 0; this.hot = hot; this.pos.copy(pos); this.vel.copy(vel);
    const d = RP.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setLinvel(vel.x, vel.y, vel.z).setAngvel(spin).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setLinearDamping(0.15).setAngularDamping(item.id === 'cake' ? 2.5 : 1.0).setGravityScale(item.grav).setCcdEnabled(true);
    this.body = world.createRigidBody(d); this.col = world.createCollider(RP.ColliderDesc.roundCuboid(h[0] - 0.08, h[1] - 0.08, h[2] - 0.08, 0.08).setMass(item.mass).setFriction(item.fric).setRestitution(item.rest).setRestitutionCombineRule(RP.CoefficientCombineRule.Max).setCollisionGroups(this.race.GR.parcel), this.body);
  }
  kill(why) { const by = this.last; this._free(); this.state = 'off'; this.race.emit({ t: 'parcelGone', why, pos: this.pos.clone(), id: this.id, p: by?.idx }); }
  step(dt) {
    this.t += dt; const it = this.race.item; if (this.state !== 'loose') return; const t = this.body.translation(), v = this.body.linvel(), r = this.body.rotation(), old = Math.hypot(this.vel.x, this.vel.y, this.vel.z), nv = Math.hypot(v.x, v.y, v.z), dv = Math.hypot(v.x - this.vel.x, v.y - this.vel.y + it.g * dt, v.z - this.vel.z);
    this.pos.set(t.x, t.y, t.z); this.q.set(r.x, r.y, r.z, r.w); this.vel.set(v.x, v.y, v.z); this.hot = Math.max(0, this.hot - dt); void old;
    if (dv > 2.2) { this.race.emit({ t: 'thud', pos: this.pos.clone(), v: dv, id: this.id }); if (it.fragile && dv > 5.4 - it.fragile * 1.7) { this.hp -= clamp((dv - 2) * 0.16 * it.fragile, 0.2, 1); if (this.hp <= 0) return this.kill('break'); this.race.emit({ t: 'crackP', pos: this.pos.clone(), hp: this.hp }); } }
    // 움직이는 바닥(컨베이어·회전판)에 실려 간다
    if (this.race.frame % 4 === this.id % 4 && nv < 7) { const g = this.race.groundBelow(this.pos.x, this.pos.y, this.pos.z, Math.max(...it.size) + 0.35); if (g && (g.vx || g.vz)) { this.body.setLinvel({ x: v.x + (g.vx - v.x) * 0.35, y: v.y, z: v.z + (g.vz - v.z) * 0.35 }, true); } }
    if (it.flop && nv < 3 && this.t > 1 && this.race.R() < 0.022) { const a = this.race.R() * 6.28, k = 1.4 + it.flop * 0.3; this.body.setLinvel({ x: Math.cos(a) * k, y: 3 + it.flop * 0.25, z: Math.sin(a) * k }, true); this.body.setAngvel({ x: Math.sin(a) * 6, y: 2, z: -Math.cos(a) * 6 }, true); this.race.emit({ t: 'flopP', pos: this.pos.clone() }); }
    if (this.pos.y < this.race.sea + 0.1) { this.race.emit({ t: 'dip', pos: this.pos.clone(), k: 0.4 }); this.kill('sea'); }
  }
  // 이고 있을 때: 몸의 빨라짐에 끌려 흔들린다 (화면용 흔들림이자, 미끄러운 물건은 진짜로 떨어진다)
  carry(r, ax, az, dt) {
    const it = this.race.item, s = this.sway, v = this.swayV, w = 8.5; v.x += (-ax * 0.055 * w - s.x * w * w - v.x * 3.4) * dt; v.z += (-az * 0.055 * w - s.z * w * w - v.z * 3.4) * dt; s.x += v.x * dt; s.z += v.z * dt; const m = Math.hypot(s.x, s.z); if (m > 0.9) { s.x *= 0.9 / m; s.z *= 0.9 / m; } void _q;
    if (it.slip) { const k = Math.hypot(ax, az); this.slip = clamp(this.slip + ((k > 26 ? (k - 26) * 0.045 * it.slip : 0) - 0.55) * dt, 0, 1); if (this.slip >= 1) { r.drop('slip', -ax * 0.05, -az * 0.05); return; } }
    if (it.flop) { this.flopT -= dt; if (this.flopT < 0.42 && !this.flopD) { this.flopD = this.race.R() < 0.5 ? -1 : 1; this.race.emit({ t: 'flopWind', p: r.idx, d: this.flopD }); } if (this.flopT < 0) { r.shove(this.flopD, it.flop); this.race.emit({ t: 'flop', p: r.idx, d: this.flopD, pos: r.pos.clone() }); this.flopT = it.flopT * (0.75 + 0.5 * this.race.R()); this.flopD = 0; } }
  }
}
void Vector3;
