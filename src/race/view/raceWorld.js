// 경주에서 눈에 보이는 것 전부: 마을, 지붕길, 스무 명, 여섯 가지 물건, 말딱지, 튀는 것, 카메라.
import * as T from '../../../vendor/three.module.js';
import { U } from '../../view/glsl.js';
import { applyTheme, THEMES } from '../../view/theme.js';
import { Particles } from '../../view/fx.js';
import { Crowd, MAX } from './crowd.js';
import { Pose } from './pose.js';
import { Parcels } from './parcels.js';
import { CourseView } from './courseView.js';
import { buildTown } from './town.js';
import { Tags, WI } from './tags.js';
import { TAG } from './atlas.js';
import { Rig } from './rig.js';
import { mk } from '../../view/materials.js';
import { meAt } from './kit.js';

const V = (...a) => new T.Vector3(...a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), _v = V(), _w = V(), _q = new T.Quaternion(), _e = new T.Euler(), DAY = THEMES.hill, rnd = Math.random, WS = [0, 0.5, 1.1, 1.9], TC = Object.fromEntries(Object.entries(TAG).map(([k, t]) => [k, [new T.Color(t.a), new T.Color(t.b)].map((c) => [c.r, c.g, c.b])]));
Object.assign(THEMES, {
  raceDay: { ...DAY, fogK: 0.0022, sunCol: [3.45, 2.95, 2.35], sky: { ...DAY.sky }, grade: { sat: 1.05, vig: 0.7, exp: 0.86, bloom: 0.12 } },
  raceGold: { ...DAY, sun: [-0.80, 0.42, -0.42], sunCol: [4.3, 2.65, 1.35], up: [0.52, 0.58, 0.88], dn: [0.62, 0.44, 0.34], fog: [0.98, 0.80, 0.66], fogK: 0.0019, fogSun: [1.35, 0.92, 0.58], disc: [10, 7.0, 3.8], sky: { ...DAY.sky, zen: [0.13, 0.25, 0.54], mid: [0.46, 0.50, 0.68], hor: [1.02, 0.78, 0.58], warm: [1.5, 0.86, 0.42], glow: [1.35, 0.80, 0.42], cSun: [1.9, 1.25, 0.78], cLo: [0.50, 0.42, 0.50], cHi: [1.0, 0.78, 0.68] }, grade: { sat: 1.05, vig: 0.8, exp: 0.86, bloom: 0.15 } },
  raceDusk: { ...DAY, sun: [-0.74, 0.30, 0.42], sunCol: [2.3, 1.05, 0.72], up: [0.34, 0.36, 0.74], dn: [0.34, 0.24, 0.36], fog: [0.44, 0.36, 0.60], fogK: 0.0034, fogSun: [1.1, 0.52, 0.42], disc: [7, 3.4, 1.8], sky: { ...DAY.sky, zen: [0.045, 0.065, 0.24], mid: [0.20, 0.17, 0.42], hor: [0.86, 0.42, 0.40], warm: [1.5, 0.52, 0.30], glow: [1.3, 0.50, 0.32], cSun: [1.45, 0.62, 0.50], cLo: [0.16, 0.14, 0.32], cHi: [0.62, 0.38, 0.55], cov: [0.60, 0.80], ci: [1.10, 0.50, 0.46, 0.55] }, grade: { sat: 1.08, vig: 0.9, exp: 0.98, bloom: 0.20 } },
});
export const LAMP = { day: 0.12, gold: 0.45, dusk: 1 };

export class RaceWorld {
  constructor(world) { this.w = world; this.stage = world.stage; this.rig = new Rig(this.stage.cam); this.poses = []; this.on = false; this.time = 0; this.hitT = new Float32Array(MAX); this.cg = { p: V(), q: new T.Quaternion(), bx: 0, bz: 0, sq: 1 }; this.tg = { p: V(), q: new T.Quaternion() }; this.uLamp = { value: 0 }; this.packs = new Map(); }
  // 협동 배달의 것들을 감추고 산동네로 바꾼다
  enter() {
    if (this.on) return; this.on = true; this.stage.mirror = null; U.uMirOn.value = 0; U.uWh.value = 0; const sc = this.stage.scene; this.hid = sc.children.filter((c) => c.visible); for (const c of this.hid) c.visible = false; this.G = new T.Group(); sc.add(this.G); this.crowd = new Crowd(this.G); this.pv = new Parcels(this.G, this.stage); this.tags = new Tags(this.G, this.uLamp); this.fx = new Particles(this.G, 1400); this.ring = footRing(); this.G.add(this.ring); this.stage.dynShadow(26, 2048); U.uCut.value = 0; U.uGateCut.value = 0; U.uIndoor.value = 1; U.uGold.value = 0; this.stage.ghost = 0;
  }
  leave() { if (!this.on) return; this.on = false; U.uWh.value = 1; this.drop(); for (const k of [...this.packs.keys()]) this.free(k); this.crowd.dispose(); this.pv.dispose(); this.tags.dispose(); this.G.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); this.G.removeFromParent(); for (const c of this.hid) c.visible = true; this.stage.dynShadow(); this.sky = null; U.uJC.value[0].setRGB(1.0, 0.20, 0.13); U.uJC.value[1].setRGB(0.10, 0.48, 1.0); for (const o of U.uOc.value) o.w = 0; this.stage.mirror = null; if (this.w.map) { const th = applyTheme(this.w.mapId, this.stage); this.stage.bakeSky(th.sky); this.stage.bakeStaticShadow(this.w.map.statics, ...th.shadow); } this.stage.cam.fov = 42; this.stage.cam.updateProjectionMatrix(); this.w.rig.snap = true; }
  drop() { this.poses = []; this.cv?.dispose(); this.cv = null; this.race = null; this.town = null; }
  // 마을 한 채를 미리 지어 둔다. 앞 판의 결과를 읽는 동안 뒤에서 짓는다. 같은 길이면 다시 짓지 않는다
  key(c) { return `${c.spec.id}:${c.seed}`; }
  ready(c) { return !!this.packs.get(this.key(c))?.town; }
  prepare(course, say) { const id = this.key(course); let k = this.packs.get(id); if (!k) { k = {}; this.packs.set(id, k); k.ready = (async () => { const t = await buildTown(course, this.stage, say); if (this.packs.get(id) !== k || !this.on) { t.dispose(); return; } t.G.visible = false; this.G.add(t.G); k.town = t; })(); } return k.ready; }
  free(id) { const k = this.packs.get(id); if (!k) return; this.packs.delete(id); if (k.town) { k.town.dispose(); k.town.G.removeFromParent(); } }
  // 새 판: 지어 둔 마을을 꺼내고 해를 옮긴다. prepare() 가 끝난 다음에 부른다
  load(race, roster) {
    this.drop(); this.race = race; const C = race.course, sp = C.spec, st = this.stage, k = { day: 'raceDay', gold: 'raceGold', dusk: 'raceDusk' }[sp.sky], id = this.key(C); for (const q of [...this.packs.keys()]) if (q !== id) this.free(q); this.town = this.packs.get(id).town; this.town.G.visible = true; this.uLamp.value = LAMP[sp.sky]; const th = applyTheme(k, st); if (this.sky !== k) { this.sky = k; st.bakeSky(th.sky); } this.cv = new CourseView(this.G, C, { lamp: LAMP[sp.sky] }); st.mirror = { y: 0, on: 1, layer: 6 };
    this.looks = roster.map((e) => { const c = new T.Color(e.look[0]), d = new T.Color(e.look[1]); return { c: c.toArray(), c2: d.toArray(), c3: d.toArray(), pat: e.look[2], no: 0, gear: 0, sty: e.human >= 0 ? 0 : (e.id * 5 + 1) % 6, hex: e.look[0] }; }); this.poses = race.runners.map((r, i) => new Pose(i)); this.hitT.fill(0); st.grade.flash = 0; this._sun(C);
    this.rig.course = C; this.rig.snap = true; for (const r of race.runners) this.poses[r.idx].tick(r, 1 / 60, this.opt(r)); 
  }
  _sun(C) { // 정지 그림자 한 장에 코스와 둘레 마을을 꼭 맞게 담는다
    const s = U.uSunDir.value, r = _v.set(0, 1, 0).cross(s).normalize().clone(), u = s.clone().cross(r), B = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; for (const g of C.segs) for (const x of [-g.W / 2 - 13, g.W / 2 + 13]) for (const z of [-6, g.L + 6]) for (const y of [-7, 7]) { const p = g.toWorld(x, y, z, _w), a = p.dot(r), b = p.dot(u), c = p.dot(s); B[0] = Math.min(B[0], a); B[1] = Math.max(B[1], a); B[2] = Math.min(B[2], b); B[3] = Math.max(B[3], b); B[4] = Math.min(B[4], c); B[5] = Math.max(B[5], c); } const c = V().addScaledVector(r, (B[0] + B[1]) / 2).addScaledVector(u, (B[2] + B[3]) / 2).addScaledVector(s, (B[4] + B[5]) / 2);
    this.stage.bakeStaticShadow([...this.town.statics, this.cv.stat], c.toArray(), [(B[1] - B[0]) / 2, (B[3] - B[2]) / 2]);
  }
  tick(race, dt) { // 물리 한 틱마다
    this.time += dt; for (const r of race.runners) { if (r.out) continue; const P = this.poses[r.idx]; P.tick(r, dt, this.opt(r)); if (this.hitT[r.idx] > 0) this.hitT[r.idx] -= dt * 5; if ((r.slideK > 0.5 && r.grounded && r.state === 'run' && rnd() < 0.5) || (r.melted && r.slideK > 0.5 && rnd() < 0.5)) this.spray(r); else if (r.melted && r.grounded && Math.hypot(r.vel.x, r.vel.z) > 3 && rnd() < 0.16) this.blob(r); if (r.wind.x || r.wind.z) this.windy(r); }
    this.fx.step(dt); for (const f of race.fliers) if (!f.lie && rnd() < 0.8) { const c = TC[f.adj][0]; this.fx.add({ p: V(f.p.x, f.p.y, f.p.z), v: V((rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5), drag: 2, life: 0.32, s0: 0.13, s1: 0.03, kind: 0, c: [0.4 + c[0] * 0.6, 0.4 + c[1] * 0.6, 0.4 + c[2] * 0.6], a: 0.5 }); }
    for (const s of race.course.segs) if (s.fans) for (const f of s.fans) if (f.b.st.on > 0.3 && rnd() < 0.5 * f.b.st.on) this.gust(s, f);
  }
  // 실외기 바람: 비닐 조각과 먼지가 가로질러 날아간다
  gust(s, f) { const x = f.e * (s.W / 2 - 0.4), p = s.toWorld(x, 0.3 + rnd() * 1.9, f.z + (rnd() - 0.5) * f.hl * 1.8, V()); if (this.far(p)) return; const c = Math.cos(s.yaw), n = Math.sin(s.yaw), v = f.v * 1.5; this.fx.add({ p, v: V(-f.e * c * v, (rnd() - 0.4) * 0.8, f.e * n * v), drag: 0.35, life: 0.75 + rnd() * 0.3, s0: 0.05 + rnd() * 0.05, s1: 0.10, kind: rnd() < 0.18 ? 3 : 4, c: rnd() < 0.5 ? [0.95, 0.97, 1] : [0.86, 0.9, 0.95], a: 0.42, w: 6 }); }
  windy() {}
  ceremony(race) { const G = race.course.goal, S = G.stand; this.cv.party = S ? { p: G.toWorld(S[0] + 1.75, S[1], S[2] - 0.05, V()), yaw: G.yaw + Math.PI - 0.30 } : null; for (const r of race.runners) { if (r.out) continue; const P = this.poses[r.idx] = new Pose(r.idx); for (let i = 0; i < 30; i++) P.tick(r, 1 / 60, this.opt(r)); } }
  opt(r) { const o = this._o ||= {}; o.dance = r.settled && (!r.stand || r.place !== 1); o.cheer = !!r.cheer; o.sad = this.race.phase === 'over' && !r.place && !r.stand; o.clap = r.stand && r.place !== 1 && r.idx % 3 !== 0; o.wave = false; return o; }
  spray(r) { const s = rnd() < 0.5 ? 1 : -1, c = Math.cos(r.yaw), n = Math.sin(r.yaw); this.fx.add({ p: V(r.pos.x + c * s * 0.24, r.pos.y - 0.86, r.pos.z - n * s * 0.24), v: V(r.vel.x * 0.55 + c * s * (0.8 + rnd()), r.vel.y * 0.5 + 1.4 + rnd() * 1.6, r.vel.z * 0.55 - n * s * (0.8 + rnd())), g: 11, drag: 0.5, life: 0.5, s0: 0.03 + rnd() * 0.05, s1: 0.02, kind: 4, c: [0.9, 0.97, 1], a: 0.9 }); }
  blob(r) { const a = rnd() * 6.28; this.fx.add({ p: V(r.pos.x + Math.cos(a) * 0.4, r.pos.y - 0.82, r.pos.z + Math.sin(a) * 0.4), v: V(r.vel.x * 0.4 + Math.cos(a), 1.1 + rnd(), r.vel.z * 0.4 + Math.sin(a)), g: 10, drag: 0.4, life: 0.4, s0: 0.035, s1: 0.02, kind: 1, c: this.tint(r.idx) }); }
  tint(i, k = 1) { const c = this.looks[i].c; return [0.25 + c[0] * 0.75 * k, 0.25 + c[1] * 0.75 * k, 0.25 + c[2] * 0.75 * k]; }
  // 불꽃: 언덕 위로 솟아올라 터진다
  firework(c, up, R) {
    const x = c.x, z = c.z, T0 = 0.9 + Math.random() * 0.3, hue = Math.random(), C = new T.Color().setHSL(hue, 0.95, 0.60), D = new T.Color().setHSL((hue + 0.12) % 1, 1, 0.72); for (let i = 0; i < 16; i++) this.fx.later(i * T0 / 16, { p: V(x + Math.sin(i * 0.8) * 0.15, c.y + up * (1 - Math.pow(1 - i / 16, 2)), z), v: V(0, -1.5, 0), drag: 1, life: 0.55, s0: 0.42, s1: 0.08, kind: 2, c: [1, 0.8, 0.5] });
    const N = 64, ring = Math.random() < 0.35; for (let i = 0; i < N; i++) { const y = ring ? 0.1 : 1 - 2 * (i + 0.5) / N, a = i * 2.39996, r = Math.sqrt(1 - y * y), q = i % 3 ? C : D, s = R * (ring ? 1 : 0.86 + 0.14 * Math.random()); this.fx.later(T0 + Math.random() * 0.03, { p: V(x, c.y + up, z), v: V(Math.cos(a) * r * s, y * s, Math.sin(a) * r * s), g: 2.4, drag: 1.25, life: 1.5 + Math.random() * 0.6, s0: 0.95, s1: 0.18, kind: 2, c: [q.r * 1.5, q.g * 1.5, q.b * 1.5], w: 2 }); }
    this.fx.later(T0, { p: V(x, c.y + up, z), drag: 1, life: 0.28, s0: 7, s1: 9, kind: 2, c: [C.r * 1.4, C.g * 1.4, C.b * 1.4] }); return T0;
  }
  far(p) { return !p || p.distanceToSquared(this.stage.cam.position) > 2600; }
  // 종이 조각: 딱지가 붙거나 떨어질 때
  paper(p, adj, n, k = 1) { const C = TC[adj]; for (let i = 0; i < n; i++) { const a = rnd() * 6.28; this.fx.add({ p: V(p.x, p.y + 0.1, p.z), v: V(Math.cos(a) * (0.8 + rnd() * 2) * k, 1.4 + rnd() * 2.4 * k, Math.sin(a) * (0.8 + rnd() * 2) * k), g: 5.5, drag: 1.6, life: 0.9 + rnd() * 0.5, s0: 0.065, s1: 0.055, kind: 3, c: C[i % 2], w: 10, wob: 0.8 }); } }
  chunks(p, n, cs, k, s) { for (let i = 0; i < n; i++) { const a = rnd() * 6.28, q = rnd(); this.fx.add({ p: V(p.x + Math.cos(a) * 0.3, p.y - 0.4 + rnd() * 0.9, p.z + Math.sin(a) * 0.3), v: V(Math.cos(a) * (1 + q * 3) * k, 1.6 + rnd() * 3.4, Math.sin(a) * (1 + q * 3) * k), g: 13, drag: 0.35, life: 0.9 + rnd() * 0.7, s0: s * (0.5 + rnd()), s1: s * 0.4, kind: 5, c: cs[i % cs.length], w: 9, floor: p.y - 0.85 }); } }
  melon(p) { const fx = this.fx, e = { pos: p }; this.chunks(e.pos, 22, [[0.86, 0.10, 0.09], [0.95, 0.24, 0.18], [0.10, 0.28, 0.09], [0.86, 0.9, 0.72]], 1.3, 0.17); fx.drops(e.pos, 22, 1.7, [0.95, 0.30, 0.26]); for (let i = 0; i < 12; i++) fx.add({ p: V(e.pos.x, e.pos.y, e.pos.z), v: V((rnd() - 0.5) * 6, 2 + rnd() * 3, (rnd() - 0.5) * 6), g: 12, drag: 0.3, life: 0.9, s0: 0.025, s1: 0.025, kind: 5, c: [0.03, 0.02, 0.02], w: 5 }); }
  event(e) {
    const P = this.poses[e.p], fx = this.fx, me = this.rig.who === e.p, far = this.far(e.pos), R = e.p !== undefined ? this.race.runners[e.p] : null, foot = () => _v.set(e.pos.x, e.pos.y - 0.88, e.pos.z);
    switch (e.t) {
      case 'step': if (!far && e.v > 3 && rnd() < 0.3) fx.dust(foot(), 1, 0.5, [0.86, 0.85, 0.80]); break;
      case 'jump': P.squash(-3.0); break;
      case 'climb': P.squash(-4.5); if (!far) fx.drops(e.pos, 5, 0.8, this.tint(e.p)); break;
      case 'land': P.squash(clamp(e.v * 0.62, 0.6, 6.5)); if (e.v > 4 && !far) fx.dust(foot(), 5, clamp(e.v / 8, 0.5, 1.3), [0.88, 0.86, 0.80]); if (me && e.v > 9) this.rig.shake(0.18); if (R.word.adj === 'heavy' && R.word.lv > 1 && e.v > 5) { if (me) this.rig.shake(0.35); if (!far) fx.dust(foot(), 9, 1.4, [0.8, 0.78, 0.72]); } break;
      case 'boing': P.squash(5); if (!far) fx.dust(foot(), 5, 1); break;
      case 'melt': if (!far) fx.drops(foot().setY(e.pos.y - 0.6), 9, 1.1, this.tint(e.p)); break;
      case 'rise': P.squash(-4.5); break;
      case 'knock': P.squash(4); P.shock = 0.5; this.hitT[e.p] = 0.5; if (!far) fx.drops(e.pos, 12, 1.3, this.tint(e.p)); if (me) this.rig.shake(0.5); break;
      case 'splat': if (!far) { const c = this.tint(e.p); foot(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28 + rnd() * 0.3; fx.add({ p: V(_v.x + Math.cos(a) * 0.5, _v.y + 0.08, _v.z + Math.sin(a) * 0.5), v: V(Math.cos(a) * (1.6 + rnd() * 1.6), 1.2 + rnd() * 1.8, Math.sin(a) * (1.6 + rnd() * 1.6)), g: 12, drag: 0.4, life: 0.5, s0: 0.03 + rnd() * 0.035, s1: 0.02, kind: 1, c, floor: _v.y }); } } if (me) this.rig.shake(0.3); break;
      case 'getup': P.squash(-5); break;
      case 'whack': if (!far) this.pow(e.pos, 1); break;
      case 'flat': P.shock = 0.6; this.hitT[e.p] = 0.4; if (!far) { fx.dust(foot(), 16, 1.7, [0.95, 0.92, 0.86]); this.pow(e.pos, 1.3); } if (me) this.rig.shake(0.8); break;
      case 'unflat': P.squash(-5); break;
      case 'bump': P.squash(2.4); if (!far) this.pow(e.pos, 0.6); if (me) this.rig.shake(0.25); break;
      case 'bonk': P.squash(3.5); P.shock = 0.4; if (!far) { this.pow(e.pos, 0.7); fx.dust(e.pos, 5, 1, [0.85, 0.72, 0.55]); } if (me) this.rig.shake(0.35); break;
      case 'crash': if (!far) { fx.dust(e.pos, 16, 1.9, [0.86, 0.72, 0.52]); for (let i = 0; i < 14; i++) { const a = rnd() * 6.28; fx.add({ p: V(e.pos.x, e.pos.y + rnd() * 1.6, e.pos.z), v: V(Math.cos(a) * 3, 2 + rnd() * 3, Math.sin(a) * 3), g: 6, drag: 1.2, life: 1.4, s0: 0.07, s1: 0.06, kind: 3, c: [0.78, 0.58, 0.36], w: 9 }); } } if (me) this.rig.shake(0.3); break;
      case 'smash': if (!far) { if (e.kind === 'melon') this.melon(e.pos); else { this.chunks(e.pos, 26, [[0.20, 0.095, 0.055], [0.30, 0.15, 0.085], [0.42, 0.24, 0.15]], 1.2, 0.17); fx.dust(e.pos, 9, 1.4, [0.72, 0.58, 0.46]); } } if (me) this.rig.shake(0.35); break;
      case 'cloth': P.squash(1.2); break;
      case 'shatter': P.shock = 0.9; if (!far) { const g = [[0.97, 0.95, 0.90], [0.86, 0.92, 0.95], [0.92, 0.84, 0.72]]; _v.set(e.pos.x, e.pos.y + 1.2, e.pos.z); this.chunks(_v, 20, g, 1.1, 0.10); fx.dust(_v, 8, 1.1, [1, 1, 1]); } if (me) this.rig.shake(0.35); break;
      case 'mend': P.squash(-4); if (!far) { const b = P.cur[2].p; fx.drops(b, 8, 1, this.tint(e.p)); } break;
      case 'stuck': P.squash(3.2); if (!far) { this.paper(e.pos, e.adj, 10 + 4 * e.lv); fx.spark(_v.set(e.pos.x, e.pos.y + 0.2, e.pos.z), 5 + 3 * e.lv, [1, 0.86, 0.45]); } if (me) this.rig.shake(e.how === 'throw' ? 0.35 : 0.15); if (e.how === 'throw') { P.shock = 0.6; this.hitT[e.p] = 0.7; } break;
      case 'peel': if (!far) this.paper(e.pos, e.adj, e.why === 'taken' ? 6 : 9, 0.8); break;
      case 'take': if (!far) this.paper(_v.set(e.pos.x, e.pos.y - 0.3, e.pos.z), e.adj, 5, 0.7); P.squash(-1.5); break;
      case 'taken': P.squash(-2); this.poses[e.from].shock = 0.8; break;
      case 'dodge': if (!far) fx.spark(_v.set(e.pos.x, e.pos.y - 0.4, e.pos.z), 8, [0.7, 0.95, 1]); break;
      case 'flop': P.squash(3); break;
      case 'slapped': case 'shoved': P.squash(2.4); P.shock = 0.35; if (!far) this.pow(e.pos, 0.6); break;
      case 'splash': if (!far) { const c = this.tint(e.p); foot(); fx.dust(_v, 14, 1.6, [0.80, 0.77, 0.70]); fx.drops(_v, 18, 1.6, c); } P.squash(5); if (me) this.rig.shake(0.3); break;
      case 'back': if (me && this.rig.mode === 'race') this.rig.snap = true; if (!far) fx.spark(e.pos, 14, [0.7, 0.9, 1]); break;
      case 'finish': { const d = this.race.doors[e.door]; if (d) { const f = d.frame, z = 0.9; for (let i = 0; i < 26; i++) { const a = rnd() * 6.28; fx.add({ p: V(f.p.x + Math.sin(f.yaw) * z, f.p.y + 1.6, f.p.z + Math.cos(f.yaw) * z), v: V(Math.cos(a) * (0.6 + rnd() * 1.8) + Math.sin(f.yaw) * 1.6, 2.6 + rnd() * 2.6, Math.sin(a) * (0.6 + rnd() * 1.8) + Math.cos(f.yaw) * 1.6), g: 5, drag: 1.2, life: 1.6 + rnd(), s0: 0.07, s1: 0.06, kind: 3, c: [[0.98, 0.96, 0.9], [0.9, 0.2, 0.14], [1, 0.78, 0.22]][i % 3], w: 9, wob: 0.8, floor: f.p.y + 0.02 }); } } break; }
      case 'jolt': P.shock = 0.9; if (!far) { if (e.adj === 'heavy') { fx.dust(foot(), 14, 1.6, [0.85, 0.83, 0.78]); P.squash(3); } else if (e.adj === 'floaty') for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, q = 0.3 + rnd() * 0.5; fx.add({ p: V(e.pos.x + Math.cos(a) * q, e.pos.y - 0.8 + rnd() * 0.5, e.pos.z + Math.sin(a) * q), v: V(0, 2.2 + rnd() * 2, 0), drag: 0.8, life: 0.7 + rnd() * 0.4, s0: 0.10, s1: 0.03, kind: 0, c: [0.85, 0.96, 1], a: 0.7 }); } else this.pow(e.pos, 1.1); } if (me) this.rig.shake(0.55); break;
      case 'hook': P.squash(-4); if (!far) fx.spark(_v.set(e.pos.x, e.pos.y + 2.2, e.pos.z), 9, [1, 0.82, 0.4]); if (me) this.rig.shake(0.2); break;
      case 'unhook': P.squash(-2.5); break;
      case 'thud': if (!far) { const b = this.race.course.segs.flatMap((s) => s.press || []).find((q) => q.id === e.b), w = b.look.w / 2, l = b.look.l / 2, y = e.pos.y - b.look.h / 2 + 0.05, sg = this.race.course.segs[b.seg], c = Math.cos(sg.yaw), n = Math.sin(sg.yaw); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, u = Math.cos(a), v = Math.sin(a), m = Math.max(Math.abs(u), Math.abs(v)), x = u / m * w, z = v / m * l, wx = c * x + n * z, wz = -n * x + c * z, q = Math.hypot(wx, wz) || 1; fx.add({ p: V(e.pos.x + wx, y, e.pos.z + wz), v: V(wx / q * (2 + rnd() * 2), 0.4 + rnd() * 0.7, wz / q * (2 + rnd() * 2)), drag: 3, life: 0.55 + rnd() * 0.3, s0: 0.14, s1: 0.42, kind: 0, c: [0.90, 0.87, 0.81], a: 0.34 }); } const w0 = this.race.runners[this.rig.who]; if (w0 && w0.pos.distanceTo(e.pos) < 7) this.rig.shake(0.22); } break;
      case 'snap': if (!far) { this.pow(e.pos, 1.2); for (let i = 0; i < 16; i++) fx.add({ p: V(e.pos.x, e.pos.y, e.pos.z), v: V((rnd() - 0.5) * 4, rnd() * 3, (rnd() - 0.5) * 6), g: 7, drag: 0.8, life: 0.9, s0: 0.06, s1: 0.04, kind: 3, c: [0.96, 0.83, 0.37], w: 9 }); } break;
      case 'clang': if (!far) { fx.spark(_v.set(e.pos.x, e.pos.y + 0.8, e.pos.z), 18, [1, 0.8, 0.35]); this.pow(_v, 1); } P.squash(3); if (me) this.rig.shake(0.5); break;
      case 'burst': if (!far) this.melon(e.pos); break;
      case 'hop': if (!far) { const g = e.pos.y - 0.9; for (let i = 0; i < 7; i++) { const a = rnd() * 6.28; fx.add({ p: V(e.pos.x + Math.cos(a) * 0.4, g + 0.05, e.pos.z + Math.sin(a) * 0.4), v: V(Math.cos(a) * 1.8, 1.6 + rnd() * 1.6, Math.sin(a) * 1.8), g: 11, drag: 0.4, life: 0.5, s0: 0.045, s1: 0.02, kind: 1, c: [0.93, 0.30, 0.27], floor: g }); } } break;
      case 'wrong': P.squash(4); P.shock = 0.5; if (me) this.rig.shake(0.35); break;
      default:
    }
  }
  // 만화 같은 '퍽' 별 무늬
  pow(p, k) { for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + rnd() * 0.5; this.fx.add({ p: V(p.x, p.y, p.z), v: V(Math.cos(a) * 3.4 * k, Math.sin(a) * 3.0 * k + 0.8, Math.sin(a * 2.3) * 2 * k), drag: 4.5, life: 0.34, s0: 0.20 * k, s1: 0.05, kind: 2, c: [1, 0.92, 0.55], w: 4 }); } }

  // al: 앞 틱과 지금 틱 사이, who: 카메라가 따라가는 사람
  render(al, rdt, water) {
    const race = this.race, st = this.stage, cam = st.cam; U.uTime.value = water; this.rig.update(rdt, race, this.poses, al, st.w / st.h); cam.updateMatrixWorld(); this.cv.update(race, al, rdt, cam); const eye = cam.position, ids = [], near = this._near ||= [], tg = this.tags; near.length = 0; const F = this.rig.focus, O_ = this.tg;
    tg.begin(); this.pv.begin(); const HD = this._hide(race, al, rdt), fog = this.rig.mode === 'race' || this.rig.mode === 'door';
    for (const r of race.runners) { if (r.out || HD[r.idx] > 0.97) continue; const hide = HD[r.idx], P = this.poses[r.idx], b = P.cur[1].p, d = b.distanceToSquared(eye); if (d > 32000) continue; this.looks[r.idx].hide = hide; const pale = fog ? 1 - this._seeK(b) * (1 - hide) : 0; P.render(al, this.crowd, r.idx, this.looks[r.idx], Math.max(0, this.hitT[r.idx])); ids.push(r.idx); near.push([b.distanceToSquared(F), r.idx]); if (d > 14000) continue;
      const w = r.word, broke = r.parcel.brokeT > 0; if (!broke && !r.gave) { const c = P.cargoAt(al, this.cg), t = r.parcel.t; this.pv.put(r.noun, c.p, c.q, { bx: c.bx, bz: c.bz, id: r.idx, hide, sq: c.sq, w: WI[w.adj], ws: r.stand ? 0 : Math.max(0, P.pwk + (P.wk - P.pwk) * al), s: t < 0.22 ? 0.4 + 0.6 * Math.sin(Math.min(1, t / 0.22) * 1.9) / Math.sin(1.9) : 1 }); }
      else if (r.gave && r.door && !r.stand && !broke) { const u = race.t - (1 - al) / 60 - r.door.t, F = r.door.frame; if (u < 1.74) { const c = P.cargoAt(al, this.cg), k = ss(0.75, 0.93, u), z = -0.50 + 0.70 * ss(0.14, 0.40, u) - 0.70 * ss(1.42, 1.72, u) + 0.52; _v.set(F.p.x + Math.sin(F.yaw) * z, F.p.y + 1.18, F.p.z + Math.cos(F.yaw) * z).lerp(c.p, 1 - k); _v.y += Math.sin(k * Math.PI) * 0.22; _q.setFromAxisAngle(_y, F.yaw).slerp(c.q, 1 - k); this.pv.put(r.noun, _v, _q, { bx: 0, bz: 0, id: r.idx, sq: 1, ws: 0, s: 1 - 0.40 * k }); } } // 집주인이 받아 들고 들어간다
      if (r.tag && !r.stand) { P.tagAt(al, O_); const pop = Math.max(0, 1 - (11 - r.tag.t) / 0.22), old = r.tag.t < 1.6 ? 0.5 + 0.5 * Math.sin(this.time * 24) : 0; tg.put(r.tag.adj, O_.p, O_.q, (r.tag.lv > 2 ? 0.56 : 0.49) * (1 + pop * 1.1), r.tag.lv, 0, old * 0.55, pale); }
      { const h = P.hg || P.phg ? P.hookAt(al, O_) : null; if (h) this.cv.hook(h.p, h.q, h.len); }
      if (r.hand) { P.palmAt(al, O_); tg.put(r.hand, O_.p, O_.q, 0.44, 0, 0, 0, pale); } }
    this.crowd.show(ids); this._tiles(race, al, eye); tg.end();
    if (race.phase === 'over' && this.rig.mode === 'win' && race.course.goal.stand) { const g = race.course.goal, w = race.done[0], d = race.doors[0]; void d; if (w) { const [x0, y0, z0] = g.stand; g.toWorld(x0 + 2.95, y0, z0 - 0.1, _v); this.pv.put(w.noun, _v, _q.setFromAxisAngle(_y, g.yaw + Math.PI - 0.35), { id: 5, s: 1.5 }); } } this.pv.end(eye); this._ring(race, al, rdt);
    near.sort((a, b) => a[0] - b[0]); const O = U.uOc.value; for (let i = 0; i < 5; i++) { const n = near[i]; if (n && n[0] < 900) { const P = this.poses[n[1]], a = P.prev[0].p, b = P.cur[0].p, m = P.mt; O[i].set(a.x + (b.x - a.x) * al, a.y + (b.y - a.y) * al - m * 0.36, a.z + (b.z - a.z) * al, 0.34 + 0.1 * m); } else O[i].w = 0; }
    for (let i = 0; i < 2; i++) { const A = U.uJA.value[i], B = U.uJB.value[i], n = near[i]; if (!n || n[0] > 400) { A.w = 0; continue; } const P = this.poses[n[1]], a = P.prev[0].p, b = P.cur[0].p, c = P.prev[2].p, d = P.cur[2].p, m = Math.min(1, P.mt); A.set(a.x + (b.x - a.x) * al, a.y + (b.y - a.y) * al - 0.12 - 0.3 * m, a.z + (b.z - a.z) * al, 1); B.set(c.x + (d.x - c.x) * al, (c.y + (d.y - c.y) * al + 0.2) * (1 - m) + (A.y + 0.12) * m, c.z + (d.z - c.z) * al); U.uJC.value[i].setRGB(...this.looks[n[1]].c); }
    U.uFocus.value.copy(F); const gl = this.pv.glass; st.render([this.cv.dyn, this.crowd.mesh, ...(tg.mesh.visible ? [tg.mesh] : []), ...this.pv.casters], this.rig.shadow, gl.length ? gl : null, [this.crowd.mesh]);
  }
  // 지붕에 깔린 딱지, 날아가는 딱지, 문 위의 주문
  _tiles(race, al, eye) {
    const tg = this.tags, C = race.course, T_ = race.t, me = race.runners[this.rig.who], mine = me && me.human >= 0 && !me.place ? me.word.adj : null; if (this.cv.party) return; for (const s of C.segs) { if (s.tiles) for (const t of s.tiles) { if (!t.w) continue; const d = eye.distanceToSquared(_v.set(t.w.x, t.w.y, t.w.z)); if (d > 9000) continue; const yaw = s.yaw + (t.along > (s.edge ?? 1e9) - 6 && s.turn ? s.turn : 0); _q.setFromEuler(_e.set(-Math.PI / 2, 0, yaw, 'YXZ')); _q.setFromAxisAngle(_y, yaw + Math.PI).multiply(_q2.setFromAxisAngle(_x, -Math.PI / 2)); if (d < 3600) { _w.copy(_v); _w.y += 0.022; tg.put(t.adj, _w, _q, 1.24, 0, 1); }
        const u = t.on ? Math.min(1, (T_ - (t.born ?? -9)) / 0.35) : 0; if (u <= 0) continue; const k = 1 - Math.pow(1 - u, 3) * Math.cos(u * 7), a = -0.95 + 0.06 * Math.sin(T_ * 2.1 + t.w.x); _v.y += 0.44 + 0.07 * Math.sin(T_ * 2.6 + t.w.x * 1.3); _q.setFromAxisAngle(_y, yaw + Math.PI + 0.10 * Math.sin(T_ * 1.7 + t.w.z)).multiply(_q2.setFromAxisAngle(_x, a)); tg.put(t.adj, _v, _q, 1.02 * k); }
      if (s.rows) for (const r of s.rows) for (const d of r.doors) { const b = d.b; if (!d.word || b.dead) continue; const y = 0.16, k = b.view || 0, z = -b.look.l / 2 - 0.09 + k * (y + 1.5) * (y + 1.5) * 0.11; s.toWorld(d.x, 0, r.z, _v); if (eye.distanceToSquared(_v) > 6400) continue; _v.set(0, y, z).applyQuaternion(_q.set(b.cur.q.x, b.cur.q.y, b.cur.q.z, b.cur.q.w)); _v.x += b.cur.p.x; _v.y += b.cur.p.y; _v.z += b.cur.p.z; const hit = mine === d.word; _q.setFromAxisAngle(_y, s.yaw + Math.PI).multiply(_q2.setFromAxisAngle(_z, 0.05 * Math.sin(b.id * 7.3))); tg.put(d.word, _v, _q, 1.86 * (hit ? 1 + 0.045 * Math.sin(T_ * 8) : 1), 0, hit ? 3 : 0); } /* 말벽: 내 말과 같은 칸은 금빛으로 두근거린다 */
      if (s.doors) for (const d of s.doors) if (d.order && d.frame) { const f = d.frame, on = d.on, n = d.noT !== undefined ? Math.max(0, 1 - (T_ - d.noT) / 0.6) : 0; if (!on) continue; const oz = s.stand ? 1.42 : 0.55, oy = s.stand ? 3.42 : 3.55; /* 꼭대기집은 처마 앞으로 내건다 */ _v.set(f.p.x + Math.sin(f.yaw) * oz, f.p.y + oy + 0.05 * Math.sin(T_ * 2 + d.i), f.p.z + Math.cos(f.yaw) * oz); _q.setFromAxisAngle(_y, f.yaw + 0.10 * Math.sin(T_ * 1.3 + d.i * 2) + Math.sin(T_ * 50) * 0.25 * n).multiply(_q2.setFromAxisAngle(_x, 0.14)); tg.put(d.order, _v, _q, 1.45 * (1 + 0.2 * n) * (mine === d.order ? 1 + 0.05 * Math.sin(T_ * 8) : 1), 0, mine === d.order ? 3 : 2); } }
    for (const f of race.fliers) { const k = f.lie ? 0 : (al - 1) / 60; _v.set(f.p.x + f.v.x * k, f.p.y + f.v.y * k + (f.lie ? 0.05 : 0), f.p.z + f.v.z * k); if (f.lie) _q.setFromEuler(_e.set(-Math.PI / 2 + 0.12, 0, f.id * 1.7)); else { const y = Math.atan2(f.v.x, f.v.z); _q.setFromAxisAngle(_y, y).multiply(_q2.setFromAxisAngle(_x, -1.15)).multiply(_q3.setFromAxisAngle(_z, f.spin + k * 19)); } tg.put(f.adj, _v, _q, f.lie ? 0.62 : 0.58); }
  }
  // 내 발밑의 노란 고리: 스무 명 사이에서도 내가 보이고, 뛰었을 때는 어디에 떨어질지 알려 준다
  _ring(race, al, dt) {
    const m = this.ring, r = this.rig.mode === 'race' ? race.runners[this.rig.who] : null, on = r && !r.place && !r.out && r.state !== 'splash' && r.human >= 0, P = r && this.poses[r.idx]; let g = null; if (on) { _v.copy(P.prev[0].p).lerp(P.cur[0].p, al); g = race.groundBelow(_v.x, r.pos.y - 0.5, _v.z, 14); } const u = m.material.uniforms; u.a.value += ((g ? 1 : 0) - u.a.value) * (1 - Math.exp(-dt * 12)); m.visible = u.a.value > 0.02; if (!g) return; const h = clamp((r.pos.y - 0.9 - g.y) / 3, 0, 1), y = r.grounded ? this.rgy = (this.rgy ?? g.y) + clamp(g.y - (this.rgy ?? g.y), -1, 1) * (Math.abs(g.y - (this.rgy ?? g.y)) > 0.6 ? 1 : 0.5) : (this.rgy = g.y);
    m.position.set(_v.x, y + 0.035, _v.z); const n = r.grounded ? r.groundN : _y; (this.rn ||= V(0, 1, 0)).lerp(n, 0.3).normalize(); m.quaternion.setFromUnitVectors(_y, this.rn); m.scale.setScalar(1 + 0.25 * h); u.h.value = h;
  }
  // 배달하는 순간에는 문 앞을 비워 준다: 다른 사람은 비쳐 보이다가 사라진다
  _hide(race, al, dt) {
    const H = this.hd ||= new Float32Array(MAX), R = this.rig, f = R.mode === 'door' && R.at?.frame, c = this.stage.cam.position, cut = R.mode !== this.hm; this.hm = R.mode; const ax = f ? f.p.x + Math.sin(f.yaw) * 0.9 : 0, az = f ? f.p.z + Math.cos(f.yaw) * 0.9 : 0, l = f ? Math.hypot(ax - c.x, az - c.z) || 1 : 1;
    for (const r of race.runners) { let h = 0; if (f && r.idx !== R.who) { const dx = r.pos.x - c.x, dz = r.pos.z - c.z, t = (dx * (ax - c.x) + dz * (az - c.z)) / l, e = Math.abs(dx * (az - c.z) - dz * (ax - c.x)) / l; if ((t < l + 1 && e < 1.9) || Math.hypot(r.pos.x - ax, r.pos.z - az) < 3.6) h = 1; } H[r.idx] = cut ? h : H[r.idx] + clamp(h - H[r.idx], -dt * 3, dt * 4.5); } void al; return H;
  }
  // 카메라와 나 사이에 낀 사람이 얼마나 비치는가 (셰이더의 nearK 와 같은 셈). 등에 붙은 딱지도 함께 비치게 한다
  _seeK(p) { const m = meAt.value, c = this.stage.cam.position, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }; const x = p.x - c.x, y = p.y - c.y, z = p.z - c.z; let k = sm(3.1, 4.4, Math.hypot(x, y, z)); if (m.w > 0) { const ax = m.x - c.x, ay = m.y - c.y, az = m.z - c.z, n = Math.hypot(ax, ay, az), t = (x * ax + y * ay + z * az) / n, e = Math.hypot(x - ax / n * t, y - ay / n * t, z - az / n * t), q = Math.max(sm(0.87, 1.47, e), sm(n - 1.7, n - 0.95, t)); k = Math.min(k, 1 + (0.25 + 0.75 * q - 1) * m.w); } return k; }
  headOf(i, al, out) { return this.poses[i].headAt(al, out); }
  project(p, out) { _v.copy(p).project(this.stage.cam); out.x = (_v.x * 0.5 + 0.5) * this.stage.w; out.y = (-_v.y * 0.5 + 0.5) * this.stage.h; out.on = _v.z < 1 && _v.z > -1; return out; }
}
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const _y = V(0, 1, 0), _z = V(0, 0, 1), _x = V(1, 0, 0), _q2 = new T.Quaternion(), _q3 = new T.Quaternion();
function footRing() {
  const g = new T.PlaneGeometry(2.2, 2.2); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, mk({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: { a: { value: 0 }, h: { value: 0 }, uTime: U.uTime }, vertexShader: 'varying vec2 vU; void main(){ vU = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; uniform float a, h, uTime; void main(){ float r = length(vU), w = fwidth(r) + 0.004, an = atan(vU.x, vU.y); float R = 0.66, k = 1.0 - smoothstep(0.052 - w, 0.052 + w, abs(r - R)), o = 1.0 - smoothstep(0.085 - w, 0.085 + w, abs(r - R)); float d = abs(fract(an / 6.28318 * 8.0 + uTime * 0.25) - 0.5), gap = smoothstep(0.10, 0.10 + w * 2.0, 0.5 - d); float al = max(o * 0.55 * gap, k * gap); vec3 c = mix(vec3(0.05, 0.045, 0.10), vec3(1.5, 1.05, 0.10), k * gap); float dot_ = (1.0 - smoothstep(0.10, 0.10 + w * 2.0, r)) * h; c = mix(c, vec3(1.5, 1.05, 0.10), dot_); al = max(al, dot_); gl_FragColor = vec4(c, al * a); }' }));
  m.renderOrder = 2; m.frustumCulled = false; m.visible = false; m.name = 'ring'; return m;
}
