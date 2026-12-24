// 눈에 보이는 세상 전체. 시뮬레이션의 사건을 받아 그림으로 바꾼다.
import * as T from '../../vendor/three.module.js';
import { U } from './glsl.js';
import { Stage } from './stage.js';
import { applyTheme } from './theme.js';
import { BridgeView, GateView, SlotView, BoardView, PadView, CustomerView } from './props.js';
import { CharacterView, bodyGeometry } from './character.js';
import { CargoView } from './cargoView.js';
import { makeTool, Tether, Tool } from './tools.js';
import { ToolBoard } from './toolboard.js';
import { Particles, Debris, Crown } from './fx.js';
import { Spot } from './spot.js';
import { CameraRig } from './camera.js';
import { GR } from '../sim/groups.js';
import { levelOf } from '../sim/level.js';
import { build as hill } from './maps/hill.js';

Tool.body = bodyGeometry;
const BUILD = { hill };
const V = (...a) => new T.Vector3(...a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), _v = V();
const drop = (g) => { g.removeFromParent(); g.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [o.material, o.userData.depthMat].flat()) if (m && !m.userData.keep) { for (const t of m.userData.own || []) t.dispose(); for (const u of Object.values(m.uniforms || {})) if (u.value?.userData?.draw) u.value.dispose(); m.dispose(); } }); };
export class World {
  constructor(canvas, o = {}) { this.o = o; this.stage = new Stage(canvas, o); this.rig = new CameraRig(this.stage.cam); this.chars = []; this.cargo = null; this.mode = null; this.light = 1; this.gold = 0; this.time = 0; this.cine = null; this.views = []; }
  // 어느 맵에서나 쓰는 것: 뽑기 기계, 기록판, 튀는 입자
  build() { const sc = this.stage.scene; this.slot = new SlotView(sc); this.board = new BoardView(sc); this.tboard = new ToolBoard(sc); this.fx = new Particles(sc); this.spot = new Spot(sc); this.crowns = [0, 1, 2].map((i) => new Crown(sc, i)); /* 물건, 사람 1, 사람 2 */ this.makeBeam(); this.debris = new Debris(sc, (x, y, z) => this.castDown(x, y, z)); }
  // 맵 갈아 끼우기: 이전 맵은 그래픽 메모리까지 비운다
  async setMap(id, onStep) {
    if (this.mapId === id) return; const st = this.stage, say = async (k) => { onStep?.(k); await new Promise((r) => setTimeout(r)); }; await say(0.02);
    this.dropGame(); if (this.mapG) { this.map.free?.(); drop(this.mapG); } this.mapId = id; const lv = this.lv = levelOf(id), th = this.theme = applyTheme(id, st), G = this.mapG = new T.Group(); st.bakeSky(th.sky); st.scene.add(G);
    U.uLv.value = 0; U.uMirOn.value = 0; st.mirror = null; this.map = await BUILD[id]({ stage: st, G, say, lv, theme: th });
    await say(0.8); st.bakeStaticShadow(this.map.statics, ...th.shadow); this.pad = new PadView(G, lv.pad); this.customer = new CustomerView(G, lv.house, this.map.customer); this.rig.snap = true; await say(0.95);
  }
  dropGame() { if (this.gameG) drop(this.gameG); this.gameG = null; this.views = []; this.viewKey = null; }
  makeBeam() { // 희귀 조합 금빛 조명 줄기
    const geo = new T.CylinderGeometry(0.28, 2.05, 7.2, 40, 1, true); const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { k: { value: 0 }, uTime: U.uTime },
      vertexShader: 'varying vec3 n, v; varying vec2 u; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); n = normalize(mat3(modelMatrix) * normal); v = normalize(cameraPosition - w.xyz); u = uv; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying vec3 n, v; varying vec2 u; uniform float k, uTime; void main(){ vec2 a = normalize(n.xz + 1e-5), b = normalize(v.xz + 1e-5); float f = abs(dot(a, b)); f = f * f * (3.0 - 2.0 * f); float s = 0.86 + 0.14 * sin(u.x * 50.26 + uTime * 0.7) * sin(u.x * 18.85 - uTime * 0.4); gl_FragColor = vec4(vec3(1.0, 0.70, 0.24) * f * s * k * mix(0.03, 0.34, u.y * u.y * u.y) * smoothstep(0.0, 0.06, u.y), 1.0); }' });
    const b = new T.Mesh(geo, m); b.position.set(0, 15.6, 6.2); b.visible = false; b.renderOrder = 6; this.beam = b; this.stage.scene.add(b);
  }
  castDown(x, y, z, max = 9) { const g = this.game; if (!g) return null; const h = g.world.castRay(new g.R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), max, true, undefined, GR.worldRay); return h ? y - h.timeOfImpact : null; }
  attach(game) {
    this.game = game; const key = `${game.lv.id}/${game.diff.id}`; if (this.viewKey !== key) { // 난이도마다 장애물 모양이 조금씩 다르다
      this.dropGame(); this.viewKey = key; const G = this.gameG = new T.Group(); this.stage.scene.add(G); if (game.gate) this.views.push(this.gate = new GateView(G, game.gate.c)); else this.gate = null; if (game.bridge) this.views.push(this.bridge = new BridgeView(G, game.bridge.c)); else this.bridge = null;
    }
    for (const c of this.chars) c.dispose(); this.chars = game.players.map((p) => new CharacterView(p.idx, this.stage.scene, (x, z, fy) => { const r = this.castDown(x, fy + 0.55, z, 1.3); return r; })); this.setCargo(null); this.debris.clear(); this.rig.snap = true; this.mode = null; }
  setCargo(c) { this.cargo?.dispose(); this.cargo = null; if (c) this.cargo = new CargoView(this.stage.scene, this.stage, this.game.combo, c); }
  // 형용사가 정해지는 순간 도구를 쥐여 준다
  equip(id) { for (const c of this.chars) c.equip(id ? makeTool(id, this.stage.scene, c.idx, this.game.combo) : null); if (this.chars.length > 1 && id) this.chars.forEach((c, i) => { c.tool.mate = this.chars[1 - i].tool; }); }
  setTether(on) { this.tether?.dispose(); this.tether = on ? new Tether(this.stage.scene, this.game.combo.noun.id) : null; }
  char(i) { return this.chars.find((c) => c.idx === i); }

  event(e, snd) {
    const g = this.game, cg = this.cargo;
    switch (e.t) {
      case 'equip': this.equip(e.tool); this.tboard.take(e.tool); for (const c of this.chars) { c.squashHit(-2.4); const h = c.cur?.[1]?.p; if (h) this.fx.spark(_v.copy(h).setY(h.y + 0.1), 8, [1, 0.92, 0.6]); } break;
      case 'ready': this.equip(null); this.tboard.take(null); this.setTether(false); this.setCargo(null); this.debris.clear(); this.mode = null; this.slot.idle(); this.customer.reset(); this.goldT = 0; this.board.set(g.streak, g.best); break;
      case 'lever': this.slot.lever(); break;
      case 'reel': this.slot.stop(e.i, e.combo); this.rig.shake(0.22); break;
      case 'reveal': this.debris.clear(); this.mode = null; this.customer.reset(); this.setCargo(g.cargo); this.setTether(g.combo.adj.id === 'floaty'); this.slot.show(e.combo); this.goldT = e.combo.rare ? 1 : 0; this.darkT = e.combo.rare ? 0.55 : 0; this.board.set(g.streak, g.best); break;
      case 'step': { const p = g.players.find((q) => q.idx === e.p); if (p) this.fx.drops(_v.set(p.pos.x, p.pos.y - 0.86, p.pos.z), 2, 0.55, this.dropCol(e.p)); break; }
      case 'jump': this.char(e.p)?.squashHit(-3.2); break;
      case 'land': { const p = g.players.find((q) => q.idx === e.p); this.char(e.p)?.squashHit(clamp(e.v * 0.75, 0.8, 7)); if (e.v > 2 && p) this.fx.dust(_v.set(p.pos.x, p.pos.y - 0.88, p.pos.z), 5, clamp(e.v / 6, 0.5, 1.3)); break; }
      case 'grab': this.fx.drops(e.pos, 4, 0.6, this.dropCol(e.p)); break;
      case 'release': if (e.why === 'slip') { this.char(e.p)?.recoil(); this.fx.drops(e.pos, 12, 1.1, this.dropCol(e.p)); } break;
      case 'hit': cg?.kick(clamp(e.v * (g.combo.adj.id === 'bouncy' ? 1.0 : 0.35), 0, 5), e.dir); if (e.v > 1.7) this.fx.dust(_v.copy(e.pos), 5, clamp(e.v / 5, 0.5, 1.4)); if (e.v > 3.4) this.rig.shake(clamp(e.v * 0.035, 0, 0.3)); break;
      case 'crack': cg?.setHp(e.hp, e.pos); this.rig.shake(clamp(0.28 + e.dmg * 0.012, 0, 0.7)); for (const c of this.chars) c.gasp(0.8); this.fx.dust(_v.copy(e.pos), 6, 0.8, [0.97, 0.95, 0.92]); this.chips(e.pos, clamp(e.dmg / 5, 2, 10)); break;
      case 'bounce': cg?.kick(clamp(e.v * 1.1, 1, 6), e.dir); break;
      case 'heave': this.char(e.p)?.squashHit(-2.6); { const p = g.players.find((q) => q.idx === e.p); if (p) this.fx.dust(_v.set(p.pos.x, p.pos.y - 0.86, p.pos.z), 3, 0.6); } break;
      // 함께 들기: 영— 하고 웅크렸다가 차! 하고 같이 솟는다
      case 'yo': this.char(e.p)?.squashHit(e.lone ? 1.5 : 2.6); break;
      case 'cha': for (const c of this.chars) { c.squashHit(-4.2 - 1.2 * e.k); const p = g.players.find((q) => q.idx === c.idx); if (p) this.fx.dust(_v.set(p.pos.x, p.pos.y - 0.86, p.pos.z), 5, 0.8); } cg?.kick(1.2 + e.k); { const n = 8 + Math.round(8 * e.k); for (let i = 0; i < n; i++) { const a = i / n * 6.283; this.fx.add({ p: V(e.pos.x + Math.cos(a) * 0.5, e.pos.y + 0.5, e.pos.z + Math.sin(a) * 0.5), v: V(Math.cos(a) * 2.6, 0.7, Math.sin(a) * 2.6), g: 0, drag: 3.4, life: 0.42, s0: 0.06, s1: 0.012, kind: 1, c: e.k > 0.5 ? [1.5, 1.15, 0.4] : [1, 0.96, 0.85] }); } } break;
      case 'yoVain': this.char(e.p)?.squashHit(-3); this.char(e.q)?.gasp(0.35); break;
      case 'yoMiss': this.char(e.p)?.gasp(0.5); break;
      case 'topple': for (const c of this.chars) c.gasp(1.3); this.rig.punch(1); this.fx.dust(_v.set(e.pos.x + e.dir.x * 0.7, e.pos.y - 0.2, e.pos.z + e.dir.z * 0.7), 12, 1.4); break;
      case 'join': { const p = g.players.find((q) => q.idx === e.p), c = this.char(e.p); c?.squashHit(-4); if (p) this.fx.spark(_v.set(p.pos.x, p.pos.y + 0.9, p.pos.z), 14, [0.6, 1, 0.5]); break; }
      case 'flop': this.fx.dust(_v.copy(cg.cur[0].p), 6, 1); break;
      case 'bonk': case 'doorHit': this.rig.shake(0.3); { const p = g.players.find((q) => q.idx === e.p); if (p) this.fx.spark(p.pos, 8, [1, 0.9, 0.5]); } break;
      case 'gateHit': case 'gateShut': this.gate.shake = e.t === 'gateHit' ? 1 : 0.4; if (e.t === 'gateHit') this.rig.shake(0.35); break;
      case 'playerFall': this.char(e.p)?.gasp(2); break;
      case 'respawn': { const p = g.players.find((q) => q.idx === e.p); this.fx.spark(p.pos, 14, [0.7, 0.9, 1]); break; }
      case 'late': this.char(e.p)?.gasp(1.1); this.fx.drops(e.pos, 16, 1.4, this.dropCol(e.p)); break;
      case 'pad': { const P = g.pad; this.fx.spark(_v.set(P.x, P.y + 0.4, P.z), 14); break; }
      // 도구가 하는 일
      case 'cast': this.char(e.p)?.squashHit(-1.6); break;
      case 'castMiss': if (e.pos) this.fx.dust(_v.copy(e.pos), 5, 0.7); break;
      case 'hook': this.fx.dust(_v.copy(e.pos), e.tool === 'net' ? 10 : 5, e.tool === 'net' ? 1.1 : 0.7, [0.98, 0.97, 0.94]); this.rig.shake(0.12); this.rig.punch(1); cg?.kick(clamp(3.2 / (g.cargo?.law?.r || 1), 0.8, 4)); this.char(e.p)?.squashHit(2.2); break;
      case 'untie': this.fx.spark(e.pos, 10, [1, 0.95, 0.75]); cg?.kick(1.6); break;
      case 'cupOff': this.fx.drops(e.pos, 9, 0.9, [0.8, 0.95, 1]); this.fx.dust(_v.copy(e.pos), 4, 0.5, [0.95, 0.98, 1]); this.char(e.p)?.squashHit(1.4); break;
      case 'cupOn': this.fx.drops(e.pos, 4, 0.5, [0.8, 0.95, 1]); break;
      case 'spent': this.sweat(e.p, 9); break;
      case 'plop': { const p = g.players.find((q) => q.idx === e.p); this.char(e.p)?.squashHit(5); if (p) this.fx.dust(_v.set(p.pos.x, p.pos.y - 0.86, p.pos.z), 9, 1.1); break; }
      case 'setDown': if (cg) { const b = cg.cur[0].p; this.fx.dust(_v.copy(b), 9, 1.1); this.rig.shake(clamp(0.05 * (g.cargo?.law?.r || 1), 0, 0.2)); } break;
      case 'toss': cg?.kick(4); this.fx.spark(e.pos, 6, [1, 1, 1]); for (const c of this.chars) c.gasp(0.6); break;
      case 'trayCatch': cg?.kick(5); this.rig.punch(1); this.fx.spark(e.pos, 12, [1, 0.98, 0.9]); this.char(e.p)?.squashHit(3); break;
      case 'bubble': for (let i = 0; i < Math.min(14, (e.n || 1) * 2); i++) this.fx.add({ p: V(e.pos.x, e.pos.y, e.pos.z), v: V((Math.random() - 0.5) * 2.6, 0.6 + Math.random() * 2, (Math.random() - 0.5) * 2.6), g: 5, drag: 2.4, life: 0.35 + Math.random() * 0.3, s0: 0.05, s1: 0.015, kind: 1, c: [0.92, 0.98, 1] }); break;
      case 'fail': this.mode = e.kind === 'fall' ? 'fall' : e.kind === 'ascend' ? 'ascend' : e.kind === 'break' ? 'break' : null; for (const c of this.chars) c.gasp(2.5); break;
      case 'shatter': if (cg) { const c = cg.cur[0].p.clone(), v = e.pose?.[0]?.v || [0, 0, 0]; const lo = _v.copy(c); lo.y += 0.8; this.lastCargo = lo.clone(); this.debris.burst(cg, lo.clone(), V(...v), this.stage.cam.position.clone(), (k, p) => snd?.('shard', { k, p })); this.setCargo(null); this.rig.shake(1); this.fx.dust(lo, 22, 2.2, [0.98, 0.96, 0.93]); this.chips(lo, 40, 2.4); } break;
      case 'dip': this.fx.splash(e.pos, 0.55); this.crowns[1 + (e.p % 2)].start(e.pos, 0.55); break;
      case 'splash': this.fx.splash(e.pos); this.crowns[0].start(e.pos); if (cg) cg.group.visible = false; break;
      case 'success': this.mode = 'ok'; this.customer.start(this.game.cargo.center(V())); { const P = g.pad; this.fx.confetti(V(P.x + 1.3, P.y + 2.1, P.z), P.y); } break;
      default:
    }
    if (e.p !== undefined) this.char(e.p)?.tool?.event(e, this, g); for (const v of this.views) v.event?.(e, this, g); this.map.event?.(e, this, g);
  }
  chips(p, n, k = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; this.fx.add({ p: V(p.x, p.y, p.z), v: V(Math.cos(a) * (0.8 + Math.random() * 2) * k, 1.2 + Math.random() * 2.4 * k, Math.sin(a) * (0.8 + Math.random() * 2) * k), g: 13, drag: 0.3, life: 0.7 + Math.random() * 0.7, s0: 0.035, s1: 0.03, kind: 3, c: [0.98, 0.95, 0.9], w: 14 }); } }
  sweat(i, n = 2) { const h = this.char(i)?.cur?.[0]?.p; if (!h) return; for (let k = 0; k < n; k++) { const a = Math.random() * 6.28; this.fx.add({ p: V(h.x + Math.cos(a) * 0.26, h.y + 0.22, h.z + Math.sin(a) * 0.26), v: V(Math.cos(a) * 1.3, 1.6 + Math.random(), Math.sin(a) * 1.3), g: 9, drag: 0.5, life: 0.55, s0: 0.034, s1: 0.018, kind: 1, c: [0.75, 0.93, 1] }); } }
  dropCol(i) { return i ? [0.35, 0.72, 1] : [1, 0.45, 0.4]; }

  tick(dt) { // 물리 한 틱마다
    const g = this.game; this.time += dt; for (const v of this.views) v.tick(v === this.bridge ? g.bridge : v === this.gate ? g.gate : g, dt, this); this.map.tick?.(g, dt, this); this.slot.tick(dt); this.tboard.tick(g, dt); if (this.customer.on && this.customer.t < 1.4 && g.cargo) g.cargo.center(this.customer.from); this.customer.tick(dt); this.fx.step(dt); for (const c of this.crowns) c.step(dt); this.debris.step(dt);
    for (const c of this.chars) { const p = g.players.find((q) => q.idx === c.idx); if (p) { c.rookie = g.solo && c.idx === 1; c.tick(p, dt, g); if (p.tool?.id === 'strap' && p.grips && p.tool.sta < 0.5 && g.frame % (p.tool.sta < 0.25 ? 11 : 22) === c.idx * 5) this.sweat(c.idx, 1); const m = p.grips ? g.tt.m : 0; if (m > 0.42 && g.frame % (m > 0.7 ? 9 : 20) === c.idx * 4) this.sweat(c.idx, 1); } }
    if (this.tether && !this.tether.tick(g.cargo?.parts.length ? g.cargo : null, dt)) this.setTether(false);
    if (this.cargo && g.cargo && g.cargo.parts.length) { this.cargo.tick(g.cargo, dt); this.lastCargo = this.cargo.cur[0].p.clone(); this.lastCargo.y += 0.7; const a = g.combo.adj.id, k = this.cargo.k; if (g.frame % 5 === 0) { const b = this.cargo.cur[0].p; if (a === 'slippery' && Math.random() < 0.5 + k) this.fx.drops(_v.set(b.x + (Math.random() - 0.5) * 0.9, b.y + 0.5 + Math.random() * 0.7, b.z + (Math.random() - 0.5) * 0.9), 1, 0.35, [0.8, 0.95, 1], 0.2); if (g.combo.rare && Math.random() < 0.6) this.fx.spark(_v.set(b.x, b.y + 0.9, b.z), 1, [1, 0.8, 0.3], 0.5); if (a === 'floaty') this.fx.add({ p: V(b.x + (Math.random() - 0.5) * 1.4, b.y, b.z + (Math.random() - 0.5) * 1.4), v: V(0, 0.7 + k, 0), drag: 0.2, life: 0.9, s0: 0.05, s1: 0.09, kind: 2, c: [0.5, 0.75, 1], a: 0.5 }); } }
    if (this.goldT && !(this.darkT > 0) && Math.random() < 0.3) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 1.7; this.fx.add({ p: V(Math.cos(a) * r, 12.3 + Math.random() * 5, 6.2 + Math.sin(a) * r), v: V(0, -0.25, 0), life: 1.6, s0: 0.045, s1: 0.02, kind: 1, c: [1.6, 1.15, 0.4], wob: 0.4, drag: 0.2 }); }
    // 창고 불: 희귀 조합이면 꺼졌다가 황금빛
    if (this.darkT > 0) this.darkT -= dt; const wantG = this.goldT && !(this.darkT > 0) ? 1 : 0, wantL = this.goldT ? 0 : 1; this.gold += (wantG - this.gold) * 0.07; this.light += ((this.darkT > 0 ? 0 : wantL) - this.light) * 0.35; if (g.phase === 'carry' && g.phaseT > 3 && this.goldT) this.goldT = 0;
  }
  names(i) { return this.char(i); }
  render(al, rdt, simDt, water) {
    const g = this.game, st = this.stage; U.uTime.value = water; U.uIndoor.value = this.light; U.uGold.value = this.gold; this.beam.visible = this.gold > 0.02; this.beam.material.uniforms.k.value = this.gold;
    for (const v of this.views) v.render(al, water, g, this); this.map.render?.(water, rdt, this, g); this.slot.render(this.gold > 0.5); this.tboard.render(); this.pad.render(g.phase === 'carry' ? g.padT / 3 : 0, water); this.customer.render(); for (const c of this.chars) c.render(al); this.debris.render(al);
    const cg = this.cargo; if (cg) { if (this.customer.on && this.customer.pull !== undefined) { const off = _v.copy(this.customer.item || this.customer.from).sub(this.customer.from); cg.u.uOff.value.copy(off); const s = 1 - 0.62 * clamp(this.customer.pull * 1.5 - 0.1, 0, 1); cg.group.visible = !this.customer.taken; cg.render(al); cg.u.uDef.value.multiplyScalar(s); } else cg.render(al); cg.u.uGlow.value = this.gold * (g.combo?.rare ? 0.22 : 0); }
    for (const c of this.chars) { c.tool?.render(al, cg, c); c.tool?.hat?.render(al, c); } this.tether?.render(al); if (this.quiet) this.spot.hide(); else this.spot.update(g, rdt, this.learned, (x, y, z) => this.castDown(x, y, z, 1.6));
    const P = g.players.map((p) => { const c = this.char(p.idx), a = c.prev[1].p, b = c.cur[1].p; return { idx: p.idx, state: p.state, pos: V(a.x + (b.x - a.x) * al, a.y + (b.y - a.y) * al, a.z + (b.z - a.z) * al) }; }); let cp = null; if (cg) { cp = V().copy(cg.prev[0].p).lerp(cg.cur[0].p, al); cp.y += 0.7; this.lastCargo = cp.clone(); }
    this.rig.update(rdt, { lv: g.lv, phase: g.phase === 'receipt' ? 'ending' : g.phase, cargo: cp, lastCargo: this.lastCargo || V(0, 13, 6), players: P, aspect: st.w / st.h, mode: this.mode, tall: g.combo?.noun.id === 'giraffe' ? 3 : 0, cine: this.cine, tut: this.board.floor[0].m.visible, ray: (this._ray ??= (x, y, z, a, b, c) => { const h = this.game.world.castRay(new this.game.R.Ray({ x, y, z }, { x: a, y: b, z: c }), 1, true, undefined, GR.worldRay); return h ? h.timeOfImpact ?? h.toi : 1; }) });
    const fo = this.focus = V(); if (cp) fo.copy(cp); else fo.copy(P[0].pos); if (this.debris.L.length && this.lastCargo) fo.copy(this.lastCargo); const cam = st.cam.position, d = fo.distanceTo(cam); U.uFocus.value.copy(cp || (this.debris.L.length && this.lastCargo) || P[0].pos); { const on = this.map.gateCut && !this.cine && cp && U.uFocus.value.x > 7.6 && cam.x < 10.8 && U.uFocus.value.z < -30; this.gateCut = clamp((this.gateCut || 0) + (on ? 1 : -1) * rdt / 0.22, 0, 1); U.uGateCut.value = this.gateCut; } { const on = !this.cine && (g.phase === 'carry' || g.phase === 'ending' || g.phase === 'receipt'), F = U.uFocus.value, door = st.cam.position.z > -0.8 && F.z < 4 && g.phase === 'carry', low = this.mode !== 'ok' && F.y < (g.lv.project(F.x, F.z)?.y ?? -99) - 0.45, sunk = (cg && !cg.group.visible && this.mode !== 'ok') || low || door; /* 창고 문을 지날 때는 벽을 뚫지 않는다. 가려진 배달원은 실루엣으로 보인다 */ this.cutK = on ? clamp((this.cutK ?? 1) + (sunk ? -rdt * 5 : rdt * 4), 0, 1) : 0; U.uCut.value = this.cutK; } if (d > 24) fo.lerp(cam, 0.3);
    st.ghost = clamp((st.ghost || 0) + (!this.cine && g.phase === 'carry' ? 1 : -1) * rdt * 5, 0, 1); const casters = [...this.views.flatMap((v) => v.casters || []), ...this.slot.casters, ...(g.phase === 'carry' && g.phaseT > 12 ? [] : this.tboard.casters), ...this.customer.casters, ...this.debris.casters]; for (const c of this.chars) casters.push(...c.casters, ...c.toolCasters); if (this.tether) casters.push(...this.tether.casters); if (cg && cg.group.visible) casters.push(...cg.casters, ...cg.eyes);
    { const J = []; for (const c of this.chars) { const p = P.find((q) => q.idx === c.idx), on = p && p.state !== 'gone' && c.group.visible; if (on) J.push(...c.casters); const A = U.uJA.value[c.idx], B = U.uJB.value[c.idx]; if (A) { const h = c.prev[0].p, h2 = c.cur[0].p, t = c.prev[2].p, t2 = c.cur[2].p; A.set(h.x + (h2.x - h.x) * al, h.y + (h2.y - h.y) * al - 0.12, h.z + (h2.z - h.z) * al, on ? 1 : 0); B.set(t.x + (t2.x - t.x) * al, t.y + (t2.y - t.y) * al + 0.2, t.z + (t2.z - t.z) * al); } } if (this.chars.length < 2) U.uJA.value[1].w = 0;
      { const O = U.uOc.value; for (const o of O) o.w = 0; [0, 1].forEach((i) => { const a = U.uJA.value[i]; if (a.w > 0) O[i].set(a.x, a.y + 0.1, a.z, 0.34); }); if (cg && cg.group.visible) cg.cur.slice(0, 3).forEach((c, i) => { const q = cg.prev[i], r = [{ giraffe: 0.42, cake: 0.72, sloth: 0.46, fridge: 0.74, fish: 0.6, glass: 0.4 }[cg.id], 0.2, 0.2][i]; O[2 + i].set(q.p.x + (c.p.x - q.p.x) * al, q.p.y + (c.p.y - q.p.y) * al + (i ? 0.1 : cg.id === 'giraffe' ? 1.1 : r * 0.8), q.p.z + (c.p.z - q.p.z) * al, r); }); } if (this.customer.jelly) J.push(...this.customer.jelly()); st.render(casters, fo, cg?.isGlass && cg.group.visible ? [cg.mesh] : null, J); } void simDt;
  }
  project(p, out) { _v.copy(p).project(this.stage.cam); out.x = (_v.x * 0.5 + 0.5) * this.stage.w; out.y = (-_v.y * 0.5 + 0.5) * this.stage.h; out.on = _v.z < 1 && _v.z > -1; return out; }
}
