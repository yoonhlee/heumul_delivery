// 경주에서 눈에 보이는 것 전부: 코스, 스무 명, 물건, 튀는 것, 카메라. 바다와 언덕 마을은 협동 배달과 같은 것을 쓴다.
import * as T from '../../../vendor/three.module.js';
import { U } from '../../view/glsl.js';
import { applyTheme, THEMES } from '../../view/theme.js';
import { Particles, Crown } from '../../view/fx.js';
import { Crowd, MAX } from './crowd.js';
import { Pose } from './pose.js';
import { Parcels } from './parcels.js';
import { CourseView, atlas } from './courseView.js';
import { Rig } from './rig.js';
import { mk } from '../../view/materials.js';
import { kingCrown, crownDrop } from './kingCrown.js';

const V = (...a) => new T.Vector3(...a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), _v = V(), _q = new T.Quaternion(), DAY = THEMES.hill;
Object.assign(THEMES, {
  raceDay: { ...DAY, fogK: 0.0022, sunCol: [3.45, 2.95, 2.35], sky: { ...DAY.sky }, grade: { sat: 1.05, vig: 0.7, exp: 0.86, bloom: 0.12 } },
  raceGold: { ...DAY, sun: [-0.80, 0.42, -0.42], sunCol: [4.3, 2.65, 1.35], up: [0.52, 0.58, 0.88], dn: [0.62, 0.44, 0.34], fog: [0.98, 0.80, 0.66], fogK: 0.0019, fogSun: [1.35, 0.92, 0.58], disc: [10, 7.0, 3.8], sky: { ...DAY.sky, zen: [0.13, 0.25, 0.54], mid: [0.46, 0.50, 0.68], hor: [1.02, 0.78, 0.58], warm: [1.5, 0.86, 0.42], glow: [1.35, 0.80, 0.42], cSun: [1.9, 1.25, 0.78], cLo: [0.50, 0.42, 0.50], cHi: [1.0, 0.78, 0.68] }, grade: { sat: 1.05, vig: 0.8, exp: 0.86, bloom: 0.15 } },
  raceDusk: { ...DAY, sun: [-0.74, 0.30, 0.42], sunCol: [2.3, 1.05, 0.72], up: [0.34, 0.36, 0.74], dn: [0.34, 0.24, 0.36], fog: [0.44, 0.36, 0.60], fogK: 0.0034, fogSun: [1.1, 0.52, 0.42], disc: [7, 3.4, 1.8], sky: { ...DAY.sky, zen: [0.045, 0.065, 0.24], mid: [0.20, 0.17, 0.42], hor: [0.86, 0.42, 0.40], warm: [1.5, 0.52, 0.30], glow: [1.3, 0.50, 0.32], cSun: [1.45, 0.62, 0.50], cLo: [0.16, 0.14, 0.32], cHi: [0.62, 0.38, 0.55] }, grade: { sat: 1.08, vig: 0.9, exp: 0.98, bloom: 0.20 } },
});
export const LAMP = { day: 0.12, gold: 0.45, dusk: 1 };

export class RaceWorld {
  constructor(world) { this.w = world; this.stage = world.stage; this.rig = new Rig(this.stage.cam); this.poses = []; this.on = false; this.time = 0; this.hitT = new Float32Array(MAX); this.lt = {}; this.cg = { p: V(), q: new T.Quaternion(), bx: 0, bz: 0 }; this.loose = new Map(); }
  // 협동 배달의 것들을 감추고 경주 무대로 바꾼다
  enter() {
    if (this.on) return; this.on = true; this.stage.mirror = { y: 0, on: 1, layer: 6 }; const sc = this.stage.scene; this.hid = sc.children.filter((c) => c !== this.w.mapG && c.visible); for (const c of this.hid) c.visible = false; this.G = new T.Group(); sc.add(this.G); this.atlas = atlas(); this.crowd = new Crowd(this.G, this.atlas.num); this.fx = new Particles(this.G, 1400); this.crowns = [0, 1, 2].map((i) => new Crown(this.G, i)); this.cn = 0; this.ring = footRing(); this.G.add(this.ring); this.king = kingCrown(); this.G.add(this.king); this.stage.dynShadow(26, 2048); U.uCut.value = 0; U.uGateCut.value = 0; U.uIndoor.value = 1; U.uGold.value = 0; this.stage.ghost = 0;
  }
  leave() { if (!this.on) return; this.on = false; this.stage.mirror = null; U.uMirOn.value = 0; this.drop(); this.crowd.dispose(); this.G.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); this.G.removeFromParent(); for (const c of this.hid) c.visible = true; this.stage.dynShadow(); this.sky = null; for (const s of U.uSplash.value) s.set(0, 0, 9, 0); U.uJC.value[0].setRGB(1.0, 0.20, 0.13); U.uJC.value[1].setRGB(0.10, 0.48, 1.0); const th = applyTheme(this.w.mapId, this.stage); this.stage.bakeSky(th.sky); this.stage.bakeStaticShadow(this.w.map.statics, ...th.shadow); this.stage.cam.fov = 42; this.stage.cam.updateProjectionMatrix(); this.w.rig.snap = true; }
  drop() { this.kingT = -1; if (this.king) this.king.visible = false; this.cv?.dispose(); this.cv = null; this.pv?.dispose(); this.pv = null; this.poses = []; this.race = null; this.loose.clear(); }
  // 새 판: 코스와 물건을 만들고 해를 옮긴다
  load(race, roster) {
    this.drop(); this.race = race; const sp = race.course.spec, st = this.stage, k = { day: 'raceDay', gold: 'raceGold', dusk: 'raceDusk' }[sp.sky]; this.cv = new CourseView(this.G, race.course, sp.pal, { lamp: LAMP[sp.sky] }); this.pv = new Parcels(this.G, st, race.combo); const th = applyTheme(k, st); if (this.sky !== k) { this.sky = k; st.bakeSky(th.sky); }
    this.looks = roster.map((e) => { const c = new T.Color(e.look[0]), d = new T.Color(e.look[1]); return { c: c.toArray(), c2: d.toArray(), c3: d.toArray(), pat: e.look[2], no: e.no, gear: 0, sty: e.human >= 0 ? 0 : (e.id * 5 + 1) % 6, hex: e.look[0] }; }); this.poses = race.runners.map((r, i) => new Pose(i)); this.hitT.fill(0); st.grade.flash = 0;
    { // 정지 그림자: 코스와 마을이 한 장에
      const C = race.course, a = C.start.o, b = C.end, s = U.uSunDir.value, cx = (a.x + b.x) / 2, cz = (a.z + Math.max(b.z, -40)) / 2, len = Math.hypot(b.x - a.x, Math.max(b.z, -40) - a.z) / 2 + 26, sy = s.y, sh = Math.hypot(s.x, s.z), dx = (b.x - a.x), dz = (Math.max(b.z, -40) - a.z), dl = Math.hypot(dx, dz) || 1, along = Math.abs((dx * -s.z + dz * s.x) / sh) / dl, up = Math.sqrt(1 - along * along); st.bakeStaticShadow([...this.w.map.statics, this.cv.stat], [cx, 6, cz], [len * along + 24 * up + 14, (len * up + 24 * along) * sy + 22]); }
    this.rig.course = race.course; this.rig.snap = true; for (const r of race.runners) { this.poses[r.idx].tick(r, 1 / 60, { item: race.item }); } this.prev = race.moving; 
  }
  tick(race, dt) { // 물리 한 틱마다
    this.time += dt; if (this.kingT >= 0) { this.kingT += dt; { const g = this.stage.grade; g.exp += (1.26 - g.exp) * Math.min(1, dt * 1.6); } /* 조명이 켜진다 */ const [h, , on] = crownDrop(this.kingT); if (on && h < 0.02 && !this.kingHit) { this.kingHit = true; const P = this.poses[this.kingW]; if (P) { P.squash(3.2); const c = P.headAt(1, V()); this.fx.spark(_v.set(c.x, c.y + 0.4, c.z), 22, [1, 0.86, 0.35]); } } } for (const r of race.runners) { const P = this.poses[r.idx]; P.tick(r, dt, this.opt(r)); if (this.hitT[r.idx] > 0) this.hitT[r.idx] -= dt * 5; if (r.slideK > 0.5 && r.grounded && r.state === 'run' && Math.random() < 0.55) this.spray(r); if (r.state === 'down' && r.stateT > 0.3 && r.grounded && Math.random() < 0.10) this.star(r); }
    this.fx.step(dt); for (const c of this.crowns) c.step(dt); for (const p of race.parcels) { let L = this.loose.get(p.id); if (p.state === 'loose') { if (!L) this.loose.set(p.id, L = { p: V(), q: new T.Quaternion(), pp: V(), pq: new T.Quaternion(), u: 0 }); if (L.on) { L.pp.copy(L.p); L.pq.copy(L.q); L.u = Math.min(1, L.u + dt * 6); } else { const by = p.last && this.poses[p.last.idx]?.cargo; L.on = true; L.u = 0; L.pp.copy(p.pos); L.pq.copy(by ? by.q : p.q); } L.p.copy(p.pos); L.q.copy(p.q); } else if (L) L.on = false; }
  }
  ceremony(race) { this.loose.clear(); this.kingT = 0; this.kingW = race.done[0]?.idx ?? -1; this.kingHit = false; for (const r of race.runners) { if (r.out) continue; const P = this.poses[r.idx] = new Pose(r.idx); for (let i = 0; i < 30; i++) P.tick(r, 1 / 60, this.opt(r)); } }
  opt(r) { const o = this._o ||= {}; o.item = this.race.item; o.dance = r.settled && (!r.stand || r.place !== 1); o.cheer = !!r.cheer; o.sad = this.race.phase === 'over' && !r.place && !r.stand; o.clap = r.stand && r.place !== 1 && r.idx % 3 !== 0; o.wave = false; return o; }
  spray(r) { const s = Math.random() < 0.5 ? 1 : -1, c = Math.cos(r.yaw), n = Math.sin(r.yaw); this.fx.add({ p: V(r.pos.x + c * s * 0.24, r.pos.y - 0.86, r.pos.z - n * s * 0.24), v: V(r.vel.x * 0.55 + c * s * (0.8 + Math.random()), r.vel.y * 0.5 + 1.4 + Math.random() * 1.6, r.vel.z * 0.55 - n * s * (0.8 + Math.random())), g: 11, drag: 0.5, life: 0.5, s0: 0.03 + Math.random() * 0.05, s1: 0.02, kind: 4, c: [0.9, 0.97, 1], a: 0.9 }); }
  star(r) { const a = Math.random() * 6.28; this.fx.add({ p: V(r.pos.x + Math.cos(a) * 0.3, r.pos.y + 0.55, r.pos.z + Math.sin(a) * 0.3), v: V(Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5), drag: 1, life: 0.6, s0: 0.10, s1: 0.03, kind: 2, c: [1, 0.85, 0.3], w: 3 }); }
  tint(i, k = 1) { const c = this.looks[i].c; return [0.35 + c[0] * 0.65 * k, 0.35 + c[1] * 0.65 * k, 0.35 + c[2] * 0.65 * k]; }
  crown(p, k) { this.crowns[this.cn = (this.cn + 1) % 3].start(p, k); }
  // 불꽃: 언덕 위로 솟아올라 터진다
  firework(c, up, R) {
    const x = c.x, z = c.z, T0 = 0.9 + Math.random() * 0.3, hue = Math.random(), C = new T.Color().setHSL(hue, 0.95, 0.60), D = new T.Color().setHSL((hue + 0.12) % 1, 1, 0.72); for (let i = 0; i < 16; i++) this.fx.later(i * T0 / 16, { p: V(x + Math.sin(i * 0.8) * 0.15, c.y + up * (1 - Math.pow(1 - i / 16, 2)), z), v: V(0, -1.5, 0), drag: 1, life: 0.55, s0: 0.42, s1: 0.08, kind: 2, c: [1, 0.8, 0.5] });
    const N = 64, ring = Math.random() < 0.35; for (let i = 0; i < N; i++) { const y = ring ? 0.1 : 1 - 2 * (i + 0.5) / N, a = i * 2.39996, r = Math.sqrt(1 - y * y), q = i % 3 ? C : D, s = R * (ring ? 1 : 0.86 + 0.14 * Math.random()); this.fx.later(T0 + Math.random() * 0.03, { p: V(x, c.y + up, z), v: V(Math.cos(a) * r * s, y * s, Math.sin(a) * r * s), g: 2.4, drag: 1.25, life: 1.5 + Math.random() * 0.6, s0: 0.95, s1: 0.18, kind: 2, c: [q.r * 1.5, q.g * 1.5, q.b * 1.5], w: 2 }); }
    this.fx.later(T0, { p: V(x, c.y + up, z), drag: 1, life: 0.28, s0: 7, s1: 9, kind: 2, c: [C.r * 1.4, C.g * 1.4, C.b * 1.4] }); return T0;
  }
  far(p) { return !p || p.distanceToSquared(this.stage.cam.position) > 2600; }
  event(e) {
    const P = this.poses[e.p], fx = this.fx, me = this.rig.who === e.p, far = this.far(e.pos);
    switch (e.t) {
      case 'step': if (!far && e.v > 3 && Math.random() < 0.35) fx.dust(_v.set(e.pos.x, e.pos.y - 0.88, e.pos.z), 1, 0.55, [0.95, 0.93, 0.88]); break;
      case 'jump': P.squash(-3.0); break;
      case 'dive': P.squash(-2.2); if (!far) fx.dust(_v.set(e.pos.x, e.pos.y - 0.6, e.pos.z), 4, 0.8, [1, 1, 1]); break;
      case 'land': P.squash(clamp(e.v * 0.62, 0.6, 6.5)); if (e.v > 4 && !far) fx.dust(_v.set(e.pos.x, e.pos.y - 0.88, e.pos.z), 5, clamp(e.v / 8, 0.5, 1.3), [0.95, 0.92, 0.86]); if (me && e.v > 9) this.rig.shake(0.18); break;
      case 'boing': P.squash(4.5); if (!far) fx.dust(_v.set(e.pos.x, e.pos.y - 0.88, e.pos.z), 5, 1); break;
      case 'knock': P.squash(4); P.shock = 0.5; this.hitT[e.p] = 1; if (!far) { fx.spark(_v.set(e.pos.x, e.pos.y + 0.2, e.pos.z), 9, [1, 0.86, 0.4]); fx.drops(e.pos, 8, 1.2, this.tint(e.p)); } if (me) this.rig.shake(0.5); break;
      case 'whack': if (!far) this.pow(e.pos, 1); break;
      case 'flat': P.shock = 0.6; this.hitT[e.p] = 0.6; if (!far) { fx.dust(_v.set(e.pos.x, e.pos.y - 0.85, e.pos.z), 14, 1.7, [1, 0.97, 0.9]); this.pow(e.pos, 1.3); } if (me) this.rig.shake(0.8); break;
      case 'unflat': P.squash(-5); break;
      case 'bump': P.squash(2.4); if (!far) this.pow(e.pos, 0.6); if (me) this.rig.shake(0.25); break;
      case 'tackle': case 'beaned': if (!far) this.pow(e.pos, 0.9); break;
      case 'bonk': P.squash(3.5); P.shock = 0.4; if (!far) { this.pow(e.pos, 0.7); fx.dust(e.pos, 5, 1, [0.85, 0.72, 0.55]); } if (me) this.rig.shake(0.35); break;
      case 'crash': if (!far) { fx.dust(e.pos, 16, 1.9, [0.86, 0.72, 0.52]); for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28; fx.add({ p: V(e.pos.x, e.pos.y + Math.random() * 1.6, e.pos.z), v: V(Math.cos(a) * 3, 2 + Math.random() * 3, Math.sin(a) * 3), g: 6, drag: 1.2, life: 1.4, s0: 0.07, s1: 0.06, kind: 3, c: [0.78, 0.58, 0.36], w: 9 }); } } if (me) this.rig.shake(0.3); break;
      case 'splash': if (e.pos.distanceToSquared(this.stage.cam.position) < 9000) { fx.splash(e.pos, 0.6); this.crown(e.pos, 0.6); } if (me) this.rig.shake(0.3); break;
      case 'dip': if (!far) fx.splash(e.pos, e.k * 0.5); break;
      case 'back': if (e.p === this.rig.who && this.rig.mode === 'race') this.rig.snap = true; if (!far) fx.spark(e.pos, 14, [0.7, 0.9, 1]); break;
      case 'dispense': if (!far) fx.spark(_v.set(e.pos.x, e.pos.y + 1, e.pos.z), 10, [1, 0.9, 0.5]); P.squash(-2); break;
      case 'steal': if (!far) fx.spark(_v.set(e.pos.x, e.pos.y + 1, e.pos.z), 12, [1, 0.6, 0.8]); this.poses[e.from].shock = 0.8; P.squash(-2); break;
      case 'finish': fx.confetti(V(e.pos.x, e.pos.y + 1.2, e.pos.z), e.pos.y - 0.9); break;
      case 'parcelGone': if (e.why === 'break' && !far) { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28; fx.add({ p: V(e.pos.x, e.pos.y, e.pos.z), v: V(Math.cos(a) * (1 + Math.random() * 3), 2 + Math.random() * 3.4, Math.sin(a) * (1 + Math.random() * 3)), g: 13, drag: 0.3, life: 0.8 + Math.random() * 0.6, s0: 0.06, s1: 0.04, kind: 3, c: [0.98, 0.95, 0.9], w: 14 }); } fx.dust(e.pos, 10, 1.2, [1, 1, 1]); } break;
      case 'thud': if (!far && e.v > 4) fx.dust(_v.set(e.pos.x, e.pos.y - 0.2, e.pos.z), 4, 0.8); break;
      default:
    }
  }
  // 만화 같은 '퍽' 별 무늬
  pow(p, k) { for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + Math.random() * 0.5; this.fx.add({ p: V(p.x, p.y, p.z), v: V(Math.cos(a) * 3.4 * k, Math.sin(a) * 3.0 * k + 0.8, Math.sin(a * 2.3) * 2 * k), drag: 4.5, life: 0.34, s0: 0.20 * k, s1: 0.05, kind: 2, c: [1, 0.92, 0.55], w: 4 }); } }

  // al: 앞 틱과 지금 틱 사이, who: 카메라가 따라가는 사람
  render(al, rdt, water) {
    const race = this.race, st = this.stage, cam = st.cam; U.uTime.value = water; this.rig.update(rdt, race, this.poses, al, st.w / st.h); this.cv.update(race, al, rdt, cam); const eye = cam.position, ids = []; cam.updateMatrixWorld(); const near = this._near ||= []; near.length = 0; const F = this.rig.focus;
    for (const r of race.runners) { if (r.out) continue; const P = this.poses[r.idx], b = P.cur[1].p, d = b.distanceToSquared(eye); if (d > 32000) continue; P.render(al, this.crowd, r.idx, this.looks[r.idx], Math.max(0, this.hitT[r.idx])); ids.push(r.idx); near.push([b.distanceToSquared(F), r.idx]); }
    this.crowd.show(ids); const pv = this.pv; pv.begin(); for (const r of race.runners) if (r.parcel && ids.includes(r.idx)) { const c = this.poses[r.idx].cargoAt(al, this.cg), t = r.parcel.t; pv.put(c.p, c.q, { bx: c.bx, bz: c.bz, crack: r.parcel.hp < 1 ? 0.3 + 0.6 * (1 - r.parcel.hp) : 0, id: r.idx, s: t < 0.18 ? 0.6 + 0.4 * t / 0.18 : 1 }); }
    for (const p of race.parcels) if (p.state === 'loose') { const L = this.loose.get(p.id); if (L?.on) pv.put(_v.copy(L.pp).lerp(L.p, al), _q.copy(L.pq).slerp(L.q, al), { loose: L.u, crack: p.hp < 1 ? 0.3 + 0.6 * (1 - p.hp) : 0, id: p.id }); }
    if (this.kingT >= 0 && this.kingW >= 0) { // 시상식: 물건은 문 앞에, 왕관은 머리에
      const g = race.course.goal, P = this.poses[this.kingW], [h, , on] = crownDrop(this.kingT); if (g.house) { g.toWorld(1.45, g.house[1], g.house[2] - 0.75, _v); pv.put(_v, _q.setFromAxisAngle(_y, g.yaw + (pv.fit.back ? 0 : Math.PI)), { id: 5, s: 1.5 }); }
      const K = this.king, a = P.prev[2], b = P.cur[2]; K.visible = !!on; if (on) { const q = K.quaternion.copy(a.q).slerp(b.q, al); K.position.set(0.035, 0.375, -0.02).multiply(_s.copy(a.s).lerp(b.s, al)).applyQuaternion(q).add(_v.copy(a.p).lerp(b.p, al)); K.position.y += h; q.multiply(_q.setFromAxisAngle(_z, -0.16)); if (h > 0) q.multiply(_q.setFromAxisAngle(_y, h * 3)); K.scale.setScalar(1.12); }
    }
    // 받침대 위의 새 물건
    for (const s of race.course.segs) if (s.boxes) for (const [x, z] of s.boxes) { s.toWorld(x, 1.02 + 0.10 * Math.sin(this.time * 2.2 + x), z, _v); if (_v.distanceToSquared(eye) < 6400) pv.put(_v, _q.setFromAxisAngle(_y, this.time * 1.1 + x), { id: 9, s: 0.9 }); } pv.end(eye);
    this._ring(race, al, rdt);
    near.sort((a, b) => a[0] - b[0]); const O = U.uOc.value; for (let i = 0; i < 5; i++) { const n = near[i]; if (n && n[0] < 900) { const P = this.poses[n[1]], a = P.prev[0].p, b = P.cur[0].p; O[i].set(a.x + (b.x - a.x) * al, a.y + (b.y - a.y) * al, a.z + (b.z - a.z) * al, 0.34); } else O[i].w = 0; }
    for (let i = 0; i < 2; i++) { const A = U.uJA.value[i], B = U.uJB.value[i], n = near[i]; if (!n || n[0] > 400) { A.w = 0; continue; } const P = this.poses[n[1]], a = P.prev[0].p, b = P.cur[0].p, c = P.prev[2].p, d = P.cur[2].p; A.set(a.x + (b.x - a.x) * al, a.y + (b.y - a.y) * al - 0.12, a.z + (b.z - a.z) * al, 1); B.set(c.x + (d.x - c.x) * al, c.y + (d.y - c.y) * al + 0.2, c.z + (d.z - c.z) * al); U.uJC.value[i].setRGB(...this.looks[n[1]].c); }
    U.uFocus.value.copy(F); st.render([this.cv.dyn, this.crowd.mesh, ...(this.king.visible ? [this.king] : []), ...pv.casters], this.rig.shadow, pv.isGlass ? pv.casters : null, [this.crowd.mesh]);
  }
  // 내 발밑의 노란 고리: 스무 명 사이에서도 내가 보이고, 뛰었을 때는 어디에 떨어질지 알려 준다
  _ring(race, al, dt) {
    const m = this.ring, r = this.rig.mode === 'race' ? race.runners[this.rig.who] : null, on = r && !r.place && !r.out && r.state !== 'splash' && r.human >= 0, P = r && this.poses[r.idx]; let g = null; if (on) { _v.copy(P.prev[0].p).lerp(P.cur[0].p, al); g = race.groundBelow(_v.x, r.pos.y - 0.5, _v.z, 14); } const u = m.material.uniforms; u.a.value += ((g ? 1 : 0) - u.a.value) * (1 - Math.exp(-dt * 12)); m.visible = u.a.value > 0.02; if (!g) return; const h = clamp((r.pos.y - 0.9 - g.y) / 3, 0, 1), y = r.grounded ? this.rgy = (this.rgy ?? g.y) + clamp(g.y - (this.rgy ?? g.y), -1, 1) * (Math.abs(g.y - (this.rgy ?? g.y)) > 0.6 ? 1 : 0.5) : (this.rgy = g.y);
    m.position.set(_v.x, y + 0.035, _v.z); const n = r.grounded ? r.groundN : _y; (this.rn ||= V(0, 1, 0)).lerp(n, 0.3).normalize(); m.quaternion.setFromUnitVectors(_y, this.rn); m.scale.setScalar(1 + 0.25 * h); u.h.value = h;
  }
  headOf(i, al, out) { return this.poses[i].headAt(al, out); }
  project(p, out) { _v.copy(p).project(this.stage.cam); out.x = (_v.x * 0.5 + 0.5) * this.stage.w; out.y = (-_v.y * 0.5 + 0.5) * this.stage.h; out.on = _v.z < 1 && _v.z > -1; return out; }
}
const _y = V(0, 1, 0), _z = V(0, 0, 1), _s = V();
function footRing() {
  const g = new T.PlaneGeometry(2.2, 2.2); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, mk({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: { a: { value: 0 }, h: { value: 0 }, uTime: U.uTime }, vertexShader: 'varying vec2 vU; void main(){ vU = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; uniform float a, h, uTime; void main(){ float r = length(vU), w = fwidth(r) + 0.004, an = atan(vU.x, vU.y); float R = 0.66, k = 1.0 - smoothstep(0.052 - w, 0.052 + w, abs(r - R)), o = 1.0 - smoothstep(0.085 - w, 0.085 + w, abs(r - R)); float d = abs(fract(an / 6.28318 * 8.0 + uTime * 0.25) - 0.5), gap = smoothstep(0.10, 0.10 + w * 2.0, 0.5 - d); float al = max(o * 0.55 * gap, k * gap); vec3 c = mix(vec3(0.05, 0.045, 0.10), vec3(1.5, 1.05, 0.10), k * gap); float dot_ = (1.0 - smoothstep(0.10, 0.10 + w * 2.0, r)) * h; c = mix(c, vec3(1.5, 1.05, 0.10), dot_); al = max(al, dot_); gl_FragColor = vec4(c, al * a); }' }));
  m.renderOrder = 2; m.frustumCulled = false; m.visible = false; m.name = 'ring'; return m;
}
