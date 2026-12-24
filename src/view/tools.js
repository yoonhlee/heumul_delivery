// 형용사마다 손에 쥐는 배달 도구 여섯 가지. 규칙은 sim/tools.js에 있고, 여기서는 그 상태를 눈에 보이는 물건으로 옮긴다.
import * as T from '../../vendor/three.module.js';
import { propMaterial, mk } from './materials.js';
import { Geo } from './geo.js';
import { surf, V, clamp, sst, mix, basisQ, dynGeo, writeTube, writeRibbon, RIB, band, Hull, Rope, Bag, bagGeo, writeBag, curveAt } from './toolkit.js';
import { CARGO } from '../sim/cargo.js';
import { laws } from '../sim/laws.js';
import { cargoShape } from './cargoShapes.js';
import { Hat } from './hats.js';

export const ACCENT = ['#ff4b3e', '#1f9bff', '#ffb800', '#7c4dff'];
const UP = V(0, 1, 0), ONE = V(1, 1, 1), _a = V(), _b = V(), _c = V(), _d = V(), _q = new T.Quaternion(), _q2 = new T.Quaternion(), _m = new T.Matrix4(), PI2 = Math.PI * 2;
const lerpA = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= PI2; while (d < -Math.PI) d += PI2; return a + d * k; };

const ease = (o, k, v, a) => { o[k] += (v - o[k]) * a; };
// ── 공통 뼈대 ───────────────────────────
class Tool {
  constructor(scene, idx, combo) { this.scene = scene; this.idx = idx; this.noun = combo.noun.id; this.combo = combo; this.k01 = clamp((combo.s - 0.5) / 2, 0, 1); this.g = new T.Group(); scene.add(this.g); this.casters = []; this.pose = { lean: 0, squat: 0, roll: 0, up: 0, tip: 0, step: 0 }; this.feel = laws(combo).feel; this.ph0 = idx * 2.1; this.jerk = 0; this.jerkV = 0; this.h = [{ p: V(), k: 1, press: 0 }, { p: V(), k: 1, press: 0 }]; this.rig = []; this.pop = 0; this.accent = ACCENT[idx]; this.hull = new Hull(this.noun); this.t = 0; }
  mat(o) { return propMaterial({ def: { METAL: 1, NEARF: '1.3', ...(o?.def || {}) }, ...(o || {}), ...(o?.def ? { def: { METAL: 1, NEARF: '1.3', ...o.def } } : {}) }); }
  solid(o) { return (this._mat ||= this.mat()); }
  add(geo, mat, o = {}) { const m = new T.Mesh(geo, mat || this.solid()); if (!geo.attributes.uv) geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)); m.frustumCulled = false; m.renderOrder = o.order ?? 2.5; /* 투시 윤곽(2) 다음, 젤리 몸(3) 앞 */ if (o.depth) m.userData.depthMat = o.depth; this.g.add(m); if (o.cast !== false) this.casters.push(m); return m; }
  // 딱딱한 부품: 틱 사이를 이어 그린다
  part(geo, mat, o) { const m = this.add(geo, mat, o), r = { m, a: { p: V(), q: new T.Quaternion(), s: 1 }, b: { p: V(), q: new T.Quaternion(), s: 1 }, fresh: true, set(p, q, s = 1) { if (r.fresh) { r.a.p.copy(p); r.a.q.copy(q); r.a.s = s; r.fresh = false; } r.b.p.copy(p); r.b.q.copy(q); r.b.s = s; } }; this.rig.push(r); return r; }
  step() { for (const r of this.rig) { r.a.p.copy(r.b.p); r.a.q.copy(r.b.q); r.a.s = r.b.s; } }
  render(al) { for (const r of this.rig) { r.m.position.lerpVectors(r.a.p, r.b.p, al); r.m.quaternion.slerpQuaternions(r.a.q, r.b.q, al); r.m.scale.setScalar(Math.max(1e-3, mix(r.a.s, r.b.s, al))); } }
  hand(i, p, press = 0, k = 1) { const h = this.h[i]; h.p.copy(p); h.press = press; h.k = k; }
  event() {}
  dispose() { this.g.removeFromParent(); this.g.traverse((o) => { if (o.isMesh) { if (!o.userData.shared) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); } }); for (const m of new Set(this.g.children.flatMap((o) => (o.isMesh ? [o.material] : [])))) m.dispose(); }
}
// 물건의 몸 자세 (물리 몸 그대로)
const partPose = (cg, i, p, q) => { const b = cg.parts[i].body, t = b.translation(), r = b.rotation(); p.set(t.x, t.y, t.z); q.set(r.x, r.y, r.z, r.w); };

// ── 왕 잠자리채 ──────────────────────────
// 자루가 물건 위쪽을 통째로 삼킨다. 테는 탄성 강선이라 물건 모양을 따라 벌어진다. 대는 안테나처럼 늘고 준다.
const NET_SPOT = {
  giraffe: [{ part: 3, at: [0, 0.66, 0.16], n: [0, 1, 0], r: [0.36, 0.50], e: 2.2, min: 0.12 }, { part: 0, at: [0, 0.6, 0], n: [0, -1, 0], r: [0.56, 0.80], e: 2.6 }, { part: 0, at: [0, 1.50, -0.28], n: [0, 0, -1], r: [0.54, 0.56], e: 2.1, mate: true }],
  cake: [{ part: 0, at: [0, 0.96, 0], n: [0, 1, 0], r: [0.82, 0.82], e: 2 }],
  sloth: [{ part: 0, at: [0, 1.38, 0.06], n: [0, 1, 0], r: [0.58, 0.58], e: 2 }],
  fridge: [{ part: 0, at: [0, 1.72, 0.0], n: [0, 1, 0], r: [0.86, 0.58], e: 5 }],
  fish: [{ part: 0, at: [0, 0.56, 0.52], n: [0, 0, 1], r: [0.56, 0.58], e: 2 }],
  glass: [{ part: 0, at: [0, 1.62, 0], n: [0, 1, 0], r: [0.70, 0.70], e: 2 }],
};
const sup = (th, rx, rz, e, o) => { const c = Math.cos(th), s = Math.sin(th), k = 2 / e; o.x = Math.sign(c) * Math.pow(Math.abs(c), k) * rx; o.y = 0; o.z = Math.sign(s) * Math.pow(Math.abs(s), k) * rz; return o; };
const HOOPN = 32;
class Net extends Tool {
  constructor(scene, idx, combo) {
    super(scene, idx, combo); const big = NET_SPOT[this.noun][0]; this.idle = { r: [Math.min(0.56, big.r[0] * 0.8), Math.min(0.56, big.r[1] * 0.8)], e: 2 };
    this.H = { p: V(), q: new T.Quaternion(), rx: 0.5, rz: 0.5, e: 2 }; this.v = V(); this.k = 0; this.spot = null; this.ring = Array.from({ length: HOOPN }, () => V()); this.ringP = this.ring.map(() => V()); this.S = V(); this.Sp = V(); this.R = V(); this.Rp = V(); this.B = V(); this.Bp = V(); this.sock = 0;
    this.hoop = this.add(dynGeo(72, 9, '#d9dde2', -0.22, { closed: true })); // 강선 테
    this.hem = this.add(dynGeo(72, 9, this.accent, 0.75, { closed: true })); // 테를 감싼 천 단
    // 늘고 주는 대: 줄마다 굵기와 색을 정해 둔다
    const G = '#2c3036', A = '#cfd5db', Y = '#f4c531', rows = this.rows = []; const add = (s, r, c, m) => rows.push({ s, r, c, m }); // s: L → 손에서부터의 거리
    add(() => -0.36, 0.0005, G, 0.7); add(() => -0.36, 0.021, G, 0.7); add(() => -0.35, 0.027, G, 0.7); add(() => -0.33, 0.028, G, 0.7);
    for (let i = 0; i <= 22; i++) add(() => -0.32 + i * 0.024, i % 2 ? 0.0265 : 0.0235, G, 0.78); // 고무 손잡이 골
    add(() => 0.215, 0.027, this.accent, 0.45); add(() => 0.25, 0.027, this.accent, 0.45); add(() => 0.252, 0.0215, A, -0.24); add(() => 0.5, 0.0215, A, -0.24); add(() => 0.502, 0.028, Y, 0.4); add(() => 0.56, 0.028, Y, 0.4); add(() => 0.562, 0.0175, A, -0.2);
    const m1 = (L) => 0.57 + Math.max(0, L - 0.64) * 0.5; add((L) => m1(L) - 0.004, 0.0175, A, -0.2); add((L) => m1(L), 0.0235, Y, 0.4); add((L) => m1(L) + 0.05, 0.0235, Y, 0.4); add((L) => m1(L) + 0.052, 0.0135, A, -0.18); for (let i = 1; i < 6; i++) add((L) => mix(m1(L) + 0.06, L - 0.06, i / 6), 0.0135, A, -0.18); add((L) => L - 0.055, 0.0135, A, -0.18); add((L) => L - 0.05, 0.021, G, 0.5); add((L) => L + 0.012, 0.021, G, 0.5); add((L) => L + 0.014, 0.0005, G, 0.5);
    const pg = dynGeo(rows.length, 9, A, 0.4), C = pg.attributes.color.array, M = pg.attributes.mid.array, col = new T.Color(); rows.forEach((r, j) => { col.set(r.c); for (let i = 0; i <= 9; i++) { C.set([col.r, col.g, col.b], (j * 10 + i) * 3); M[j * 10 + i] = r.m; } }); this.pole = this.add(pg);
    this.bag = new Bag(24, 11); this.bag.depth = this.noun === "giraffe" ? 1.02 : clamp(1.05 + (big.r[0] + big.r[1]) * 0.42, 1.25, 1.75);
    const nm = this.mat({ transparent: true, double: true, def: { NET: '30.0' } }); nm.depthWrite = false; this.cloth = this.add(bagGeo(this.bag), nm, { order: 24, depth: netDepth() });
  }
  hoopAt(H, u, o) { return sup(u * PI2, H.rx, H.rz, H.e, o).applyQuaternion(H.q).add(H.p); }
  tick(p, dt, g, ch, f) {
    const { W } = f, t = p.tool, cg = g.cargo && g.cargo.parts.length ? g.cargo : null, H = this.H, held = !!p.grips && !!cg, c = t?.cast; this.t += dt; this.hull.pose(cg); this.Sp.copy(this.S); this.Rp.copy(this.R); this.Bp.copy(this.B); this.ring.forEach((r, i) => this.ringP[i].copy(r));
    if ((c && !this.wasCast) || (held && !this.spot)) this.pick(cg, W, g, p); this.wasCast = !!c;
    // 쉬는 자세: 오른쪽 어깨에 비스듬히 메고 다닌다
    const rear = W(-0.27, 0.84, 0.2), fw = f.fwd, rt = f.right, bob = Math.sin(p.stepPhase * Math.PI) * 0.04;
    const dI = _a.set(0, 0, 0).addScaledVector(rt, -0.20 + bob).addScaledVector(UP, 0.90).addScaledVector(fw, -0.42).normalize().clone(), nI = V().copy(fw).multiplyScalar(-1).addScaledVector(UP, -0.3); nI.addScaledVector(dI, -nI.dot(dI)).normalize();
    const idle = { p: rear.clone().addScaledVector(dI, 0.86 + this.idle.r[1]), n: nI, d: dI, rx: this.idle.r[0], rz: this.idle.r[1], e: 2 }; let T1 = idle, rate = 13, sq = this.spot;
    let S = null; if (sq && cg) { S = this.spotPose(cg, sq); }
    if (c && S) { // 휘두르기: 어깨 너머에서 머리 위로 넘겨 물건 위로 덮친다
      const u = clamp(c.t / t.hit, 0, 1), e = u * u * (3 - 2 * u), over = S.p.clone().addScaledVector(S.n, 0.5 * (1 - 0) + 0.12), dT = over.clone().sub(rear), LT = Math.min(dT.length(), 3.9 + 0.95 * this.feel); dT.normalize(); const lI = 0.86 + this.idle.r[1], top = V().copy(UP).multiplyScalar(0.9).addScaledVector(fw, 0.25).normalize(), d = dI.clone().lerp(top, Math.min(1, e * 2)).lerp(dT, clamp(e * 2 - 1, 0, 1)).normalize();
      let P = rear.clone().addScaledVector(d, mix(lI, LT, e)), n = nI.clone().lerp(S.n, e).normalize(); if (c.done) { const v = clamp((c.t - t.hit) / (t.dur - t.hit), 0, 1); P = rear.clone().addScaledVector(fw, 1.5 - v * 0.3).addScaledVector(UP, mix(LT * 0.3, -0.25, Math.min(1, v * 1.6))); n = UP.clone().lerp(fw, -0.4).normalize(); }
      T1 = { p: P, n, rx: mix(idle.rx, S.rx * 1.04, e), rz: mix(idle.rz, S.rz * 1.04, e), e: mix(2, S.e, e) }; rate = c.done ? 20 : 60;
    }
    this.k = held && S ? Math.min(1, this.k + dt / 0.15) : 0; if (!held && !c && this.wasHeld) this.v.set(0, 0, 0); this.wasHeld = held; if (!held && !c) this.spot = null;
    const a = 1 - Math.exp(-rate * dt), first = this.fresh === undefined; if (first) this.fresh = 0; const m = first ? 1 : a;
    { const q = basisQ(T1.n, T1 === idle ? dI : S ? S.x : fw, _q); H.p.lerp(T1.p, m); H.q.slerp(q, m); H.rx = mix(H.rx, T1.rx, m); H.rz = mix(H.rz, T1.rz, m); H.e = mix(H.e, T1.e, m); }
    if (this.k > 0) { const e = sst(0, 1, this.k), up = S.p.clone().addScaledVector(S.n, 0.55 * (1 - e)); H.p.lerp(up, Math.max(e, 0.5)); H.q.slerp(basisQ(S.n, S.x, _q), Math.max(e, 0.5)); H.rx = mix(H.rx, S.rx, e); H.rz = mix(H.rz, S.rz, e); H.e = mix(H.e, S.e, e); }
    // 손: 뒤손은 허리께, 앞손은 대의 중간. 테의 목은 손 쪽을 본다
    const R = this.R.copy(held || c ? W(-0.27, 0.80, 0.24) : rear); if (held) { _a.subVectors(H.p, R).normalize(); R.addScaledVector(_a, 0.34 * clamp(p.stretch, 0, 1)); }
    const l = _b.copy(R).sub(H.p).applyQuaternion(_q.copy(H.q).invert()), th = Math.atan2(Math.sign(l.z) * Math.pow(Math.abs(l.z) / H.rz, H.e / 2), Math.sign(l.x) * Math.pow(Math.abs(l.x) / H.rx, H.e / 2)); this.sock = first ? th : lerpA(this.sock, th, 0.4);
    sup(this.sock, H.rx, H.rz, H.e, this.S).applyQuaternion(H.q).add(H.p); for (let i = 0; i < HOOPN; i++) this.hoopAt(H, i / HOOPN, this.ring[i]);
    // 당기는 만큼 대가 낚싯대처럼 휜다
    const F = this.feel, pull = held ? clamp(0.10 + 1.5 * F + p.stretch * 0.6 + 0.5 * this.pose.up, 0, 2.1) : 0, L = R.distanceTo(this.S), sag = (this.sag = mix(this.sag || 0, pull * 0.12 * L + (c ? -0.10 * L * Math.sin(clamp(c.t / t.dur, 0, 1) * Math.PI) : 0), 0.3)); this.B.copy(R).lerp(this.S, 0.55).addScaledVector(UP, -sag * 0.8);
    this.L = L; this.at(0, this.h[1].p); const fh = this.h[0]; if (held || c) this.at(clamp(L * 0.55, 0.22, 0.52), fh.p); this.h[1].k = 1; fh.k = 1; this.two = held || !!c;
    // 자루
    const per = this.per = PI2 * Math.sqrt((H.rx * H.rx + H.rz * H.rz) / 2) * (H.e > 3 ? 1.09 : 1), ax = _c.set(0, 1, 0).applyQuaternion(H.q).clone(); const push = held || (c && c.t > t.hit * 0.6) || (cg && cg.touched);
    if (held && this.heldT > 0.45 && sq) { // 자루가 벗겨져 빈 채로 늘어지면 다시 푹 씌운다
      const B = this.bag, m = _a.set(0, 0, 0); for (let i = 0; i < B.c; i++) m.addScaledVector(B.p[(B.r - 1) * B.c + i], 1 / B.c); if (m.sub(H.p).dot(ax) < (sq.min ?? 0.08)) this.heldT = 0; }
    // 씌운 자루는 물건을 따라 움직인다. 물건이 갑자기 솟거나 기울어도 천을 뚫고 나오지 않는다
    if (held && sq && cg) { const M = this.pm ||= { p: V(), q: new T.Quaternion(), k: -1 }, np = V(), nq = new T.Quaternion(); partPose(cg, sq.part, np, nq); if (M.k === sq.part && np.distanceTo(M.p) < 0.6) { const iq = M.q.clone().invert(), mv = (v) => { const w = _a.copy(v).sub(M.p).applyQuaternion(iq).applyQuaternion(nq).add(np); v.lerp(w, 0.94); }; for (const v of this.bag.p) mv(v); for (const v of this.bag.o) mv(v); } M.p.copy(np); M.q.copy(nq); M.k = sq.part; } else if (this.pm) this.pm.k = -1;
    this.bag.tick(dt, (u, o) => this.hoopAt(H, u, o), ax, per, { side: held ? { p: H.p, n: ax } : null, hull: push && cg ? this.hull : null, guide: held ? 0.30 * (1 - sst(0.1, 0.45, this.heldT = (this.heldT || 0) + dt)) : (this.heldT = 0), pad: 0.05 + (this.noun === 'cake' ? 0.03 : 0), g: held ? 6 : 8, floor: f.feet + 0.04, wind: { x: 0, z: 0 }, body: c || held ? { p: W(0, 0, 0.36), n: f.fwd, top: f.feet + 1.62 } : null });
    if (first) { this.Sp.copy(this.S); this.Rp.copy(this.R); this.Bp.copy(this.B); this.ring.forEach((r, i) => this.ringP[i].copy(r)); }
    // 물건이 위로 끄는 만큼 몸이 따라 뜬다: 살짝이면 발이 붙어 있고, 셀수록 까치발, 미친 듯이면 껑충껑충 끌려 올라간다
    { const o = this.pose, tow = held ? clamp((F - 0.42) / 0.58, 0, 1) : 0, room = held ? clamp((t.high ?? 0) / 0.35, 0.25, 1) : 0; this.hp = held ? (this.hp ?? this.ph0) + dt * (4.6 + 1.4 * tow) : this.ph0; const hop = Math.pow(Math.max(0, Math.sin(this.hp)), 0.8), a = Math.min(1, dt * 14); ease(o, 'up', (0.05 * clamp((F - 0.15) * 3, 0, 1) * (held ? 1 : 0) + 0.58 * tow * hop) * room, a); ease(o, 'tip', held ? clamp((F - 0.12) * 1.9, 0, 1) : 0, a); ease(o, 'roll', held ? 0.13 * F * Math.sin(this.hp * 0.5) : 0, a); ease(o, 'lean', held ? -0.04 - 0.16 * F : 0, a); }
    return [this.two ? this.h[0] : null, this.h[1]];
  }
  at(s, o) { const L = this.L, u = s / L, R = this.R, B = this.B, S = this.S, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; return o.set(R.x * a + B.x * b + S.x * c, R.y * a + B.y * b + S.y * c, R.z * a + B.z * b + S.z * c); }
  pick(cg, W, g, p) { if (!cg) return; const L = NET_SPOT[this.noun], from = W(-0.2, 1.0, 0.2); let best = null, bd = 1e9; this.second = g.players.some((q) => q !== p && q.grips); const M = L.find((s) => s.mate); if (M && this.mate?.spot && this.mate.spot !== M) { this.spot = M; this.second = false; return; } for (const s of L) { if (s.mate) continue; const P = this.spotPose(cg, s), d = P.p.distanceTo(from) - (s === L[0] ? 2.6 : 0); if (d < bd) { bd = d; best = s; } } this.spot = best; }
  spotPose(cg, s) { const p = V(), q = new T.Quaternion(); partPose(cg, s.part, p, q); const n = V(...s.n).applyQuaternion(q), k = this.second ? 1 : 0; return { p: V(...s.at).addScaledVector(V(...s.n), -0.12 * k).applyQuaternion(q).add(p), n, x: V(0, 0, 1).applyQuaternion(Math.abs(s.n[2]) > 0.5 ? _q.copy(q).multiply(_q2.setFromAxisAngle(V(1, 0, 0), Math.PI / 2)) : q), rx: s.r[0] + 0.05 * k, rz: s.r[1] + 0.05 * k, e: s.e }; }
  render(al, cv) {
    super.render(al); const P = this.vr ||= this.ring.map(() => V()); this.ring.forEach((r, i) => P[i].lerpVectors(this.ringP[i], r, al)); writeTube(this.hoop.geometry, P, 0.0145, { closed: true, cols: 9, up: _d.set(0, 1, 0).applyQuaternion(this.H.q) }); const nn = _d.clone(); this.hemP ||= P.map(() => V()); P.forEach((q, i) => this.hemP[i].copy(q).addScaledVector(nn, 0.012)); writeTube(this.hem.geometry, this.hemP, 0.024, { closed: true, cols: 9, up: nn });
    const R = _a.lerpVectors(this.Rp, this.R, al).clone(), S = _b.lerpVectors(this.Sp, this.S, al).clone(), B = _c.lerpVectors(this.Bp, this.B, al).clone(), L = R.distanceTo(S); writeRows(this.pole.geometry, this.rows, L, (s, o) => { const u = s / L, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; return o.set(R.x * a + B.x * b + S.x * c, R.y * a + B.y * b + S.y * c, R.z * a + B.z * b + S.z * c); });
    writeBag(this.cloth.geometry, this.bag, al, this.per || 3); void cv;
  }
}
function writeRows(g, rows, L, at) {
  const pos = g.attributes.position.array, nor = g.attributes.normal.array, cols = 9; let k = 0; const c = V(), e = V(), t = V(), n = V(), b = V(); n.set(0.1, 1, 0.2);
  rows.forEach((r, j) => { const s = r.s(L), s0 = j ? rows[j - 1].s(L) : s, s1 = j < rows.length - 1 ? rows[j + 1].s(L) : s, r0 = j ? rows[j - 1].r : r.r, r1 = j < rows.length - 1 ? rows[j + 1].r : r.r; at(s, c); at(s + 0.02, e); t.subVectors(e, c).normalize(); n.addScaledVector(t, -n.dot(t)).normalize(); b.crossVectors(t, n); const ds = Math.max(1e-4, s1 - s0), sl = clamp(-(r1 - r0) / ds, -3, 3), il = 1 / Math.hypot(1, sl);
    for (let i = 0; i <= cols; i++) { const q = i / cols * PI2, x = Math.cos(q), y = Math.sin(q), nx = n.x * x + b.x * y, ny = n.y * x + b.y * y, nz = n.z * x + b.z * y; pos[k] = c.x + nx * r.r; pos[k + 1] = c.y + ny * r.r; pos[k + 2] = c.z + nz * r.r; nor[k] = (nx + t.x * sl) * il; nor[k + 1] = (ny + t.y * sl) * il; nor[k + 2] = (nz + t.z * sl) * il; k += 3; } });
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
}
// 성긴 천의 그림자: 바둑판으로 절반만 막아 반그늘을 만든다
const netDepth = () => mk({ side: T.DoubleSide, colorWrite: false, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main(){ if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 3.0) > 0.5) discard; gl_FragColor = vec4(1.0); }' });

// ── 올가미 ─────────────────────────────
const LASSO = { giraffe: { bones: [1], at: [0, 0.40, 0], n: [0, 1, 0.12] }, cake: { bones: [0], at: [0, 0.40, 0], n: [0, 1, 0] }, sloth: { bones: [0], at: [0, 0.98, 0], n: [0, 1, 0], far: 0.72, gap: 0.098 }, fridge: { bones: [0], at: [0, 1.28, 0], n: [0, 1, 0] }, fish: { bones: [0], at: [0, 0.52, -0.42], n: [0, 0.1, 1], gap: 0.034 }, glass: { bones: [0], at: [0, 0.58, 0], n: [0, 1, 0] } };
const LN = 40, ROPE = '#f2d294', RR = 0.021;
class Lasso extends Tool {
  constructor(scene, idx, combo) {
    super(scene, idx, combo); const rm = this.mat({ rope: true, def: {} }); this.band = band(this.noun, { gap: RR * 1.05, hw: RR, ...LASSO[this.noun] }, LN);
    this.loop = Array.from({ length: LN }, () => V()); this.loopP = this.loop.map(() => V()); this.L = this.add(dynGeo(96, 7, ROPE, 0.88, { closed: true }), rm); this.main = new Rope(14, 1.4); this.M = this.add(dynGeo(56, 7, ROPE, 0.88), rm); this.tail = new Rope(9, 0.9); this.Tm = this.add(dynGeo(34, 7, ROPE, 0.88), rm);
    // 왼손에 감아쥔 타래: 크기가 조금씩 다른 고리 다섯 개
    const pts = []; for (let i = 0; i <= 150; i++) { const a = i / 30 * PI2, k = i / 30, r = 0.155 + 0.018 * Math.sin(k * 2.4), z = (k - 2.5) * 0.026; pts.push([Math.cos(a) * r * 0.92, Math.sin(a) * r * 1.18 - 0.15, z + 0.012 * Math.sin(a * 2)]); } this.coil = this.part(coilGeo(pts), rm);
    const hg = new Geo(); hg.lathe(0, -0.035, 0, [[0.001, 0], [0.036, 0.004], [0.042, 0.02], [0.04, 0.05], [0.036, 0.066], [0.001, 0.07]], this.accent, 0.6, 14); this.knot = this.part(hg.build()); this.C = { p: V(), q: new T.Quaternion(), r: 0.2, sq: 1 }; this.k = 0; this.ph = idx * 2; this.tw = 0;
  }
  tick(p, dt, g, ch, f) {
    const { W } = f, t = p.tool, cg = g.cargo && g.cargo.parts.length ? g.cargo : null, held = !!p.grips && !!cg, c = t?.cast, C = this.C; this.t += dt; this.step(); this.hull.pose(cg); this.loop.forEach((q, i) => this.loopP[i].copy(q));
    let bp = null; const B = this.band, S = LASSO[this.noun]; if (cg) { bp = { p: V(), q: new T.Quaternion() }; partPose(cg, S.bones[0], bp.p, bp.q); }
    const tgt = bp ? _a.copy(B.c).applyQuaternion(bp.q).add(bp.p).clone() : null, near = tgt && !held ? tgt.distanceTo(f.W(0, 1, 0)) : 99;
    // 던질 거리 안에 들어오면 머리 위에서 빙빙 돌린다
    this.tw += ((near < 5.2 && g.phase === 'carry' ? 1 : 0) - this.tw) * Math.min(1, dt * 5); this.ph += dt * (3 + 9 * this.tw + (c ? 8 : 0)); this.spinning = this.tw; this.spinA = this.ph;
    const RH = V(), LH = W(0.30, 0.74, 0.22), hon = V(); let ax = null;
    if (held) this.k = Math.min(1, this.k + dt / 0.26); else this.k = 0;
    if (c && tgt) { // 던지기
      const u = clamp(c.t / t.hit, 0, 1), over = tgt.clone().addScaledVector(V(...S.n).applyQuaternion(bp.q), 0.55 + (this.noun === 'glass' ? 1.4 : this.noun === 'giraffe' ? 0.5 : 0.7) * (Math.abs(S.n[1]) > 0.5 ? 1 : 0.6)); if (u < 0.3 && !this.from) this.from = C.p.clone(); const e = sst(0.12, 1, u), from = this.from || C.p.clone(), P = from.clone().lerp(over, e); P.y += Math.sin(e * Math.PI) * 0.75; P.addScaledVector(f.right, -Math.sin(e * Math.PI) * 0.28); if (c.done) { P.lerp(_b.copy(tgt).setY(f.feet + 0.06), clamp((c.t - t.hit) / 0.16, 0, 1)); }
      C.p.copy(P); C.q.slerp(basisQ(V(...S.n).applyQuaternion(bp.q).lerp(UP, 1 - e).normalize(), f.fwd, _q), 0.3); C.r = mix(0.50, Math.max(0.66, B.len / PI2 * 1.5), sst(0, 0.6, u)); C.sq = 1; RH.copy(W(-0.16, mix(1.62, 1.12, e), mix(0.1, 0.66, e)));
    } else if (held) { RH.copy(W(-0.14, 0.92 + 0.5 * Math.sin(this.k * Math.PI) * (1 - this.k), 0.52 - 0.30 * Math.sin(this.k * Math.PI))); LH.copy(W(0.20, 0.80, 0.40)); this.from = null; if (tgt) C.p.lerp(tgt, sst(0, 0.55, this.k) * 0.55); /* 활짝 편 고리가 먼저 내려앉고, 손을 뒤로 채어 조인다 */
    } else {
      this.from = null; const tw = this.tw, a = this.ph, top = W(-0.10 + 0.05 * Math.cos(a), 1.78, 0.12 + 0.05 * Math.sin(a)), low = W(-0.31, 0.72, 0.16 + 0.05 * Math.sin(p.stepPhase * Math.PI)); RH.lerpVectors(low, top, sst(0, 1, tw)); const hang = low.clone().add(V(0, -0.34, 0)), spin = W(0.0, 2.02, 0.05), e = sst(0, 1, tw), P = hang.lerp(spin, e); C.p.lerp(P, this.back ? 0.16 : 0.5); if (C.p.distanceTo(P) < 0.2) this.back = false;
      const n = f.right.clone().lerp(V(0.16 * Math.cos(a * 0.5), 1, 0.16 * Math.sin(a * 0.5)), e).normalize(); C.q.slerp(basisQ(n, f.fwd, _q), 0.35); C.r += (mix(0.22, 0.50, e) - C.r) * 0.2; C.sq = mix(1.5, 1, e);
    }
    // 고리: 원에서 물건 둘레로 조여든다. 튀는 순간 조금 헐거워진다
    const k = sst(0.30, 1, this.k), slack = held ? clamp((cg.slackT || 0) * 5, 0, 1) * 0.05 + clamp(p.loose, 0, 1) * 0.08 : 0; let hi = 0, hd = 1e9;
    for (let i = 0; i < LN; i++) { const a = i / LN * PI2 + (held ? 0 : this.ph * 0.0), L = this.loop[i]; _a.set(Math.cos(a) * C.r, Math.sin(a * 2 + this.ph) * 0.03 * this.tw, -Math.sin(a) * C.r * C.sq).applyQuaternion(C.q).add(C.p); if (held) { if (!i && this.k <= dt / 0.26 + 1e-6) { let bd = 1e9; for (let j = 0; j < LN; j++) { const d = _b.copy(B.p[j]).applyQuaternion(bp.q).add(bp.p).distanceToSquared(_a); if (d < bd) { bd = d; this.off = j; } } } const j = (i + this.off) % LN; _b.copy(B.p[j]).addScaledVector(B.n[j], slack + 0.02 * (1 - k)).applyQuaternion(bp.q).add(bp.p); L.copy(_a).lerp(_b, k); } else L.copy(_a); if ((held && k < 1) || (c && c.t > t.hit * 0.75)) { const d = (L.x - p.pos.x) * f.fwd.x + (L.z - p.pos.z) * f.fwd.z, h = L.y - f.feet; if (d < 0.40 && h < 1.75) L.addScaledVector(f.fwd, (0.40 - d) * sst(1.75, 1.45, h) * (1 - sst(0.75, 1, k))); } } // 고리가 던진 사람 목에 걸리지 않게
    for (let i = 0; i < LN; i++) { const d = this.loop[i].distanceToSquared(RH); if (d < hd) { hd = d; hi = i; } } if (this.hi === undefined) this.hi = hi; { let d = hi - this.hi; if (d > LN / 2) d -= LN; if (d < -LN / 2) d += LN; this.hi = (this.hi + clamp(d, -1.5, 1.5) * (held && k >= 1 ? 0.12 : 1) + LN) % LN; } curveAt(this.loop, this.hi, true, hon); this.hon = hon;
    ax = _c.copy(RH).sub(hon); const dist = ax.length(); if (dist > 1e-4) ax.multiplyScalar(1 / dist); this.knot.set(hon.clone().addScaledVector(ax, 0.02), basisQ(ax, UP, new T.Quaternion()));
    const M = this.main; if (M.fresh) M.lay(hon, RH); M.pin.set(0, hon.clone().addScaledVector(ax, 0.05)); M.pin.set(M.n - 1, RH); const want = held ? dist * (1.03 + 0.5 * clamp((cg.slackT || 0) * 6, 0, 1)) : c ? dist * 1.12 : Math.max(0.25, dist * mix(1.25, 1.04, this.tw)); M.len += (want - M.len) * 0.5; M.tick(dt, { hull: held ? this.hull : null, floor: f.feet + 0.03, g: 12 });
    const Q = this.tail; if (Q.fresh) Q.lay(RH, LH); Q.pin.set(0, RH); Q.pin.set(Q.n - 1, LH.clone().add(V(0, 0.02, 0))); Q.len = Math.max(0.62, RH.distanceTo(LH) * 1.35); Q.tick(dt, { g: 14, floor: f.feet + 0.03 });
    this.coil.set(LH, basisQ(UP, f.right, _q)); this.hand(0, LH); this.hand(1, RH); { const F = this.feel, o = this.pose, sl = held ? cg.slackT || 0 : 0; if (sl > (this.sl0 || 0) + 0.02) this.jerkV += 5.5 * (0.15 + F); this.sl0 = sl; this.jerkV += (-this.jerk * 190 - this.jerkV * 13) * dt; this.jerk += this.jerkV * dt; const j = clamp(this.jerk, -0.3, 0.6), a = Math.min(1, dt * 16), sh = held ? Math.sin(this.t * 31) * 0.012 * F : 0; ease(o, 'lean', held ? -0.05 - 0.30 * F - 0.08 * clamp(p.stretch, 0, 1) + j * 1.5 + sh : 0, a); ease(o, 'squat', held ? 0.03 + 0.10 * F : 0, a); ease(o, 'up', held ? Math.max(0, j) * 0.55 : 0, a); ease(o, 'roll', held ? 0.07 * F * Math.sin(this.t * 4.3 + this.ph0) : 0, a); } return this.h;
  }
  event(e) { if (e.t === 'release') { this.back = true; } }
  render(al, cv) {
    super.render(al); const P = this.vl ||= this.loop.map(() => V()); this.loop.forEach((r, i) => P[i].lerpVectors(this.loopP[i], r, al)); if (this.k > 0 && cv) for (const q of P) cv.squish(q); writeTube(this.L.geometry, P, RR, { closed: true, cols: 7, v: 2.3 }); writeTube(this.M.geometry, this.main.at(al), RR, { cols: 7, v: 2.3 }); writeTube(this.Tm.geometry, this.tail.at(al), RR, { cols: 7, v: 2.3 });
  }
}
function coilGeo(pts) { const N = pts.length, g = dynGeo(N, 7, ROPE, 0.88); writeTube(g, pts.map((q) => V(...q)), RR, { cols: 7, v: 2.3 }); return g; }

// ── 뚫어뻥 두 개 ──────────────────────────
// 양손에 하나씩. 빨판이 겉면에 붙고, 새면 뽁 떨어졌다가 다시 눌러 붙인다.
const cupGeo = (accent) => { const g = new Geo(), R = '#ffbe1c', D = '#c98508', O = [[0.026, 0.128], [0.040, 0.124], [0.047, 0.112], [0.050, 0.098], [0.066, 0.092], [0.094, 0.078], [0.114, 0.056], [0.124, 0.030], [0.129, 0.010], [0.134, 0.0], [0.133, -0.004]], I = [[0.128, -0.003], [0.118, 0.006], [0.110, 0.030], [0.095, 0.054], [0.066, 0.072], [0.030, 0.080], [0.001, 0.081]]; g.lathe(0, 0, 0, O.slice().reverse(), R, 0.36, 30); g.lathe(0, 0, 0, I.slice().reverse(), D, 0.5, 30); void accent; return g.build(); };
const stickGeo = (accent) => { const g = new Geo(), W = '#a9703a'; g.lathe(0, 0.10, 0, [[0.001, 0], [0.0165, 0], [0.0175, 0.02], [0.0165, 0.18], [0.0175, 0.34]], W, 0.5, 12); g.lathe(0, 0.44, 0, [[0.0185, 0], [0.0225, 0.004], [0.0225, 0.085], [0.0205, 0.10], [0.013, 0.108], [0.001, 0.110]], accent, 0.42, 12); return g.build(); };
class Plunger extends Tool {
  constructor(scene, idx, combo) { super(scene, idx, combo); this.cup = [0, 1].map(() => this.part(cupGeo(this.accent), this.solid2 ||= this.mat({ double: true }))); this.stick = [0, 1].map(() => this.part(stickGeo(this.accent))); this.st = [0, 1].map(() => ({ sq: 0, v: 0, n: V(0, 0, 1), axis: V(0, 1, 0), P: V(), on: 0, fresh: true })); this.sqP = [0, 0]; const rg = () => { const R = 0.166, g = new Geo(), L = Array.from({ length: 9 }, (_, i) => { const a = i / 8 * PI2; return [R + Math.cos(a) * 0.012, Math.sin(a) * 0.006]; }); g.lathe(0, 0, 0, L, '#dff3ff', 0.06, 36); return g.build(); }; this.ring = [0, 1].map(() => ({ r: this.part(rg(), null, { cast: false }), t: 9, L: V(), n: V(), b: 0 })); }
  // 잡은 자리를 보이는 겉면에 어깨 너비로 벌려 붙인다
  place(cg, p, f) {
    const L = p.grips.map((gr) => { const b = Math.max(0, cg.parts.indexOf(gr.owner.part)), pp = V(), q = new T.Quaternion(); partPose(cg, b, pp, q); return { b, p: V().copy(gr.world).sub(pp).applyQuaternion(q.clone().invert()), q, pp }; });
    if (this.noun === 'fridge' || this.noun === 'glass') return null; const W = 0.38, [A, B] = L, F = (o) => ({ b: o.b, ...surf(this.noun, o.b, o.p) }); if (!B || A.b !== B.b) return L.map(F);
    const c = V().addVectors(A.p, B.p).multiplyScalar(0.5), iq = A.q.clone().invert(), rt = f.right.clone().applyQuaternion(iq), up = UP.clone().applyQuaternion(iq); let best = null, bk = -1; if (A.p.distanceTo(B.p) >= W) return L.map(F);
    for (const [x, y] of [[1, 0], [0.8, 0.6], [0.8, -0.6], [0, 1]]) for (const w of [0.2, 0.28]) { const d = V().addScaledVector(rt, x * w).addScaledVector(up, y * w), a = surf(this.noun, A.b, V().copy(c).add(d)), b = surf(this.noun, A.b, V().copy(c).sub(d)); if (!a || !b) continue; const k = Math.min(W, a.p.distanceTo(b.p)) - Math.abs(y) * 0.06 - Math.max(0, a.d + b.d - 0.2) * 0.3; if (k > bk + 0.01) { bk = k; best = [{ b: A.b, ...a }, { b: A.b, ...b }]; } }
    return best || L.map(F);
  }
  normal(cg, gr, from, out) { // 잡은 자리의 겉면 방향
    out.copy(from).sub(gr.world).normalize(); const o = _c.copy(gr.world).addScaledVector(out, 0.16); let x = 0, y = 0, z = 0; for (const [dx, dy, dz] of [[0, 0, 0], [0.05, 0, 0], [-0.05, 0, 0], [0, 0.05, 0], [0, -0.05, 0]]) { const q = _d.set(o.x + dx, o.y + dy, o.z + dz); let b = null, bd = 1e9; for (const [h, w] of cg.colOwner) { if (w.part !== gr.owner.part) continue; const c = this.R3.getCollider(h)?.projectPoint(q, false); if (!c) continue; const d = Math.hypot(c.point.x - q.x, c.point.y - q.y, c.point.z - q.z) * (c.isInside ? -1 : 1); if (d < bd) { bd = d; b = c.point; } } if (b && bd > 1e-3) { x += (q.x - b.x) / bd; y += (q.y - b.y) / bd; z += (q.z - b.z) / bd; } }
    const l = Math.hypot(x, y, z); if (l > 0.5) out.set(x / l, y / l, z / l); return out;
  }
  tick(p, dt, g, ch, f) {
    const { W } = f, cg = g.cargo && g.cargo.parts.length ? g.cargo : null, held = !!p.grips && !!cg, reach = !held && p.input.grab && g.phase !== 'ready'; this.t += dt; this.step(); this.R3 = g.world; if (held && this.gref !== p.grips) { this.gref = p.grips; this.spots = this.place(cg, p, f); } if (!held) this.gref = null;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, S = this.st[i], sh = W(s * 0.24, 0.95, 0.05), gr = held ? p.grips.find((q) => q.side === s) || p.grips[0] : null; this.sqP[i] = S.sq; let P = V(), ax = V(), sq = 0;
      if (gr) {
        const sp = this.spots?.[p.grips.indexOf(gr)], R = this.ring[i]; S.n2 ||= V(); if (sp?.p) { const pp = V(), pq = new T.Quaternion(); partPose(cg, sp.b, pp, pq); S.n2.copy(sp.n).applyQuaternion(pq); P.copy(sp.p).applyQuaternion(pq).add(pp).addScaledVector(S.n2, this.noun === 'sloth' ? 0.045 : 0.004); } else { this.normal(cg, gr, sh, S.n2); P.copy(gr.world).addScaledVector(S.n2, 0.004); }
        S.n.lerp(S.n2, S.on ? 0.25 : 1).normalize(); ax.copy(sh).sub(P).normalize().multiplyScalar(0.65).addScaledVector(S.n, 0.75).normalize(); const pull = clamp(p.stretch, 0, 1), base = P.clone();
        if (gr.off > 0) { const u = clamp(1 - gr.off / 0.62, 0, 1), back = u < 0.16 ? Math.sin(u / 0.16 * Math.PI / 2) * 1.25 : u < 0.22 ? 1.25 - (u - 0.16) / 0.06 * 0.25 : u < 0.7 ? 1 - 0.25 * Math.sin((u - 0.22) / 0.48 * Math.PI) : 1 - sst(0.7, 1, u); if (!S.was) { R.t = 0; this.jerkV -= 3.4 * (0.4 + this.feel); } P.addScaledVector(S.n, back * 0.36); ax.addScaledVector(UP, back * 0.35).addScaledVector(f.right, -s * 0.2 * back).normalize(); sq = u < 0.2 ? 0.5 * Math.cos(u * 40) * (1 - u * 5) : 0; S.was = true; }
        else { if (S.was || !S.on) { S.v = -5.5; S.was = false; } const w = sst(0.45, 0, gr.seal); sq = pull * 0.55 + (1 - gr.seal) * (0.30 + 0.18 * Math.sin(this.t * 34 + i)) + w * 0.42; P.addScaledVector(S.n, w * 0.012 * Math.sin(this.t * 47 + i)); } S.on = 1; R.t += dt; R.q ||= new T.Quaternion(); basisQ(S.n2, f.fwd, R.q); R.r.set(base, R.q, R.t < 1.1 ? 1 : 0.001); R.k = R.t < 1.1 ? 1 - R.t / 1.1 : 0;
      } else { S.on = 0; S.was = false; const wob = Math.sin(this.t * 9 + s) * 0.03, sw = Math.sin(p.stepPhase * Math.PI + (i ? Math.PI : 0)) * 0.05 * Math.min(1, Math.hypot(p.vel.x, p.vel.z)); if (reach) { ax.copy(f.fwd).multiplyScalar(-1).addScaledVector(UP, 0.12).addScaledVector(f.right, -s * -0.05).normalize(); P.copy(W(s * 0.21, 0.94 + wob, 1.02)); } else { ax.copy(UP).multiplyScalar(-1).addScaledVector(f.fwd, -0.55).addScaledVector(f.right, s * 0.22).normalize(); P.copy(W(s * 0.36, 1.10 + sw, 0.44)); } }
      // 고무는 늦게 눌리고 늦게 펴진다
      S.v += ((sq - S.sq) * 900 - S.v * 17) * dt; S.sq = clamp(S.sq + S.v * dt, -0.55, 0.8);
      const a = held ? 1 : 1 - Math.exp(-16 * dt); if (S.fresh) { S.P.copy(P); S.axis.copy(ax); S.fresh = false; } S.P.lerp(P, a); S.axis.lerp(ax, held ? 0.35 : a).normalize(); const q = basisQ(S.axis, UP.clone().addScaledVector(f.fwd, 0.2), new T.Quaternion()), qc = held && !(gr.off > 0) ? basisQ(S.n, S.axis.clone().addScaledVector(UP, 0.3), new T.Quaternion()).slerp(q, 0.35) : q;
      const lift = 0.128 * (1 + S.sq * 0.8) - 0.128; this.cup[i].set(S.P, qc); this.stick[i].set(S.P.clone().addScaledVector(S.axis, lift), q); this.hand(i, _a.copy(S.P).addScaledVector(S.axis, 0.485 + lift));
    } { const F = this.feel, o = this.pose, a = Math.min(1, dt * 12), wk = Math.min(1, p.wish || 0); this.jerkV += (-this.jerk * 170 - this.jerkV * 11) * dt; this.jerk += this.jerkV * dt; ease(o, 'lean', held ? 0.02 - 0.27 * F - 0.08 * clamp(p.stretch, 0, 1) + 0.035 * F * Math.sin(this.t * 11.3 + this.ph0) + clamp(this.jerk, -0.3, 0.3) * 1.5 : 0, a); ease(o, 'roll', held ? F * (0.05 * Math.sin(this.t * 6.1 + this.ph0) + 0.12 * wk * Math.sin(p.stepPhase * Math.PI)) : 0, a); ease(o, 'squat', held ? 0.13 * F : 0, a); } return this.h;
  }
  render(al, cv) { super.render(al); this.cup.forEach((c, i) => { const q = mix(this.sqP[i], this.st[i].sq, al); c.m.scale.set((1 - q * 0.22) * 1.28, 1 + q * 0.8, (1 - q * 0.22) * 1.28); }); for (const R of this.ring) { const k = this.st[0].on ? R.k || 0 : 0; R.r.m.visible = k > 0.01; if (k > 0.01) { R.r.m.scale.set(1.12 - 0.12 * k, k, 1.12 - 0.12 * k); cv?.squish(R.r.m.position); } } if (cv && this.st[0].on) for (const r of [...this.cup, ...this.stick]) cv.squish(r.m.position); }
}

// ── 이삿짐 멜빵 ──────────────────────────
// 몸에는 X자 멜빵, 물건에는 허리띠. 둘을 잇는 끈을 어깨로 끈다.
const WEB = '#f07a1e', BELT = {
  giraffe: { belt: { at: [0, 1.42, 0], n: [0, 0.15, 1] }, more: [{ at: [0, 1.42, -0.34], n: [0, 0, 1] }], y: 1.5 },
  cake: { belt: { at: [0, 0.30, 0], n: [0, 1, 0] }, more: [{ at: [0, 0.52, 0], n: [0, 1, 0] }] },
  sloth: { belt: { at: [0, 0.92, 0], n: [0, 1, 0], far: 0.72, gap: 0.075 }, more: [{ at: [0, 1.36, 0], n: [0, 1, 0], far: 0.66, gap: 0.07 }] },
  fridge: { belt: { at: [0, 1.02, 0], n: [0, 1, 0] }, more: [{ at: [0, 1.72, 0], n: [0, 1, 0] }] },
  fish: { belt: { at: [0, 0.52, -0.36], n: [0, 0, 1] }, more: [] },
  glass: { belt: { at: [0, 1.30, 0], n: [0, 1, 0] }, more: [{ at: [0, 0.60, 0], n: [0, 1, 0] }] },
};
class Strap extends Tool {
  constructor(scene, idx, combo, ch) {
    super(scene, idx, combo); const wm = this.wm = this.mat({ def: { WEB: 1 } }), B = BELT[this.noun]; this.w = 0.042; this.belts = [B.belt, ...B.more].map((s) => ({ b: band(this.noun, { gap: 0.013, hw: this.w * 1.05, ...s }, 44), m: this.add(dynGeo(88, RIB, WEB, 0.62, { closed: true }), wm) })); this.k = 0;
    // 몸에 두른 X자 멜빵과 허리띠: 몸통 단면을 따라간다
    this.vest = [1, -1].map((s) => ({ b: bodyBand([0, 0.98, 0], [s * 0.72, 0.66, 0.05]), bone: 1 })).concat([{ b: bodyBand([0, 0.66, 0], [0, 1, 0]), bone: 0 }]).map((v) => ({ ...v, m: this.add(dynGeo(64, RIB, WEB, 0.62, { closed: true }), wm) }));
    this.str = [0, 1].map(() => ({ m: this.add(dynGeo(26, RIB, WEB, 0.62), wm), P: Array.from({ length: 7 }, () => V()), Q: Array.from({ length: 7 }, () => V()), S: [V()], S0: [V()] })); const bg = () => { const g = new Geo(); for (const [x, y, w, h] of [[0, 0.036, 0.11, 0.016], [0, -0.036, 0.11, 0.016], [0.047, 0, 0.016, 0.07], [-0.047, 0, 0.016, 0.07], [0, 0, 0.012, 0.07]]) g.box(x, y, 0, w, h, 0.016, '#c9cdd2', -0.25, { r: 0.004 }); return g.build(); }; this.buck = [this.part(bg()), this.part(bg()), this.part(bg())]; void ch;
  }
  tick(p, dt, g, ch, f) {
    const { W } = f, t = p.tool, cg = g.cargo && g.cargo.parts.length ? g.cargo : null, held = !!p.grips && !!cg; this.t += dt; this.step(); this.k = held ? Math.min(1, this.k + dt / 0.18) : 0; const back = held && t.back, load = held ? clamp(cg.mass * 18 / (62 * 18), 0, 2) : 0, mv = Math.min(1, p.wish || 0) * (held ? 1 : 0), sq = t?.squat || 0;
    // 등지고 끌 때는 앞으로 확 숙이고, 마주 보고 들 때는 뒤로 버틴다
    const F = this.feel, tremble = held && t.sta < 0.25 + 0.2 * F ? Math.sin(this.t * 43) * 0.02 * (1 - t.sta / (0.25 + 0.2 * F)) : 0, L = held ? (back ? mix(0.04 + 0.14 * F, 0.20 + 0.50 * F, mv) : mix(-0.02 - 0.10 * F, -0.08 - 0.34 * F, mv)) * (1 - sq) : 0; this.pose.lean += (L - this.pose.lean) * Math.min(1, dt * 7); ease(this.pose, 'roll', held ? 0.17 * F * mv * Math.sin(p.stepPhase * Math.PI) : 0, Math.min(1, dt * 12)); /* 뒤뚱뒤뚱 */ this.pose.squat += ((held ? 0.02 + 0.13 * F : 0) + sq * 0.22 - this.pose.squat) * Math.min(1, dt * 9); this.pose.lean += tremble;
    const pp = V(), pq = new T.Quaternion(); if (cg) partPose(cg, 0, pp, pq); this.pp = pp; this.pq = pq; this.held = held; const b0 = this.belts[0].b;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, S = this.str[i]; S.P.forEach((q, j) => S.Q[j].copy(q)); S.S0[0].copy(S.S[0]); const top = f.B(1, s * 0.175, 1.135, back ? -0.03 : 0.05), hand = back ? W(s * 0.17, 0.80, 0.27) : null;
      if (held) { // 허리띠에서 내 쪽을 보는 두 점
        const want = _a.copy(top).sub(pp).applyQuaternion(_q.copy(pq).invert()).clone(); let bi = 0, bd = 1e9; b0.p.forEach((q, j) => { const d = q.distanceTo(want) - 0.0; if (d < bd) { bd = d; bi = j; } }); const o = 44 * 0.26 / b0.len, dir = (() => { const u = _b.copy(b0.p[(bi + 1) % 44]).sub(b0.p[bi]).applyQuaternion(pq); return u.dot(f.right) > 0 ? 1 : -1; })(); S.bi = lerpI(S.bi, (bi + (s > 0 ? -1 : 1) * dir * o + 44) % 44, S.on ? 0.15 : 1, 44); const E = curveAt(b0.p, S.bi, true, V()).applyQuaternion(pq).add(pp), nn = curveAt(b0.n, S.bi, true, V()).applyQuaternion(pq).normalize(); E.addScaledVector(nn, 0.018); S.on = true;
        const tens = clamp(0.5 + mv * 0.5 + p.stretch - sq, 0.1, 1), len = top.distanceTo(E), P = S.P; for (let j = 0; j < 7; j++) { const u = j / 6; P[j].lerpVectors(top, E, u); P[j].y -= Math.sin(u * Math.PI) * (1 - tens) * 0.22 * Math.min(1, len); } if (!back) P[1].addScaledVector(f.fwd, 0.05).y += 0.03; else { P[1].addScaledVector(f.fwd, -0.03).y += 0.05; }
        S.S[0].copy(f.right).lerp(_b.set(0, 1, 0), 0.0).normalize(); this.buck[i].set(E.clone().addScaledVector(nn, 0.012), basisQ(_c.copy(top).sub(E), nn, new T.Quaternion()), 1);
        if (back) this.hand(i, hand); else this.hand(i, _a.lerpVectors(top, E, 0.52).clone().addScaledVector(UP, -Math.sin(0.52 * Math.PI) * (1 - tens) * 0.22 * Math.min(1, len)));
      } else { S.on = false; // 안 잡았을 때: 끈 끝이 가슴 앞으로 늘어지고 손은 끈을 쥔다
        const sw = Math.sin(this.t * 2.3 + i) * 0.015 + Math.sin(p.stepPhase * Math.PI) * 0.03; const out = p.input.grab && g.phase === 'carry' ? 1 : 0; this.ro = mix(this.ro || 0, out, 0.2); const a = [top, f.B(1, s * 0.185, 1.03, 0.27), W(s * 0.19, 0.86, 0.33 + this.ro * 0.1), W(s * 0.20, 0.70, 0.35 + sw + this.ro * 0.24), W(s * 0.205, 0.56, 0.36 + sw * 1.6 + this.ro * 0.3), W(s * 0.21, 0.42, 0.355 + sw * 2 + this.ro * 0.3), W(s * 0.212, 0.31, 0.35 + sw * 2.4 + this.ro * 0.28)]; a.forEach((q, j) => S.P[j].copy(q)); S.S[0].copy(f.right); this.buck[i].set(a[6], basisQ(_c.copy(a[5]).sub(a[6]), f.fwd, new T.Quaternion()), 1); this.hand(i, a[3]); }
      if (S.fresh === undefined) { S.fresh = 0; S.P.forEach((q, j) => S.Q[j].copy(q)); S.S0[0].copy(S.S[0]); }
    }
    this.buck[2].set(f.B(0, 0, 0.66, 0.345), basisQ(_a.copy(UP).applyQuaternion(f.q(0)).clone(), f.fwd, new T.Quaternion()), 1);
    return this.h;
  }
  render(al, cv, ch) {
    super.render(al); for (const v of this.vest) { const M = ch.boneMat(v.bone, al, _m), P = v.P ||= v.b.p.map(() => V()), S = v.S ||= [V()]; v.b.p.forEach((q, i) => P[i].copy(q).applyMatrix4(M)); S[0].copy(v.b.axis).transformDirection(M); writeRibbon(v.m.geometry, P, S, this.w * 0.92, 0.007, { closed: true, flip: true }); }
    for (const S of this.str) { const P = S.vp ||= S.P.map(() => V()); S.P.forEach((q, i) => P[i].lerpVectors(S.Q[i], q, al)); S.vs ||= [V()]; S.vs[0].lerpVectors(S.S0[0], S.S[0], al).normalize(); writeRibbon(S.m.geometry, P, S.vs, this.w, 0.006); }
    const on = this.held && cv; for (const { b, m } of this.belts) { m.visible = !!on; if (!on) continue; const M = cv.M[0], P = m.userData.P ||= b.p.map(() => V()), S = m.userData.S ||= [V()], k = 1 + 0.10 * (1 - sst(0, 1, this.k)); b.p.forEach((q, i) => cv.squish(P[i].copy(q).addScaledVector(b.n[i], (k - 1) * 0.8).applyMatrix4(M))); S[0].copy(b.axis).transformDirection(M); writeRibbon(m.geometry, P, S, this.w * 1.05, 0.008, { closed: true, flip: true }); }
  }
}
const lerpI = (a, b, k, n) => { if (a === undefined) return b; let d = b - a; if (d > n / 2) d -= n; if (d < -n / 2) d += n; return (a + d * k + n) % n; };
const bb = new Map();
// 사람 몸통 단면을 따라가는 띠 (쉬는 자세 좌표)
function bodyBand(at, n) { const key = String([at, n]); if (bb.has(key)) return bb.get(key); const g = Tool.body(), P = g.attributes.position, N = V(...n).normalize(), o = V(...at), ex = V(0, 0, 1).addScaledVector(N, -N.z).normalize(), ey = V().crossVectors(N, ex), pts = []; for (let i = 0; i < P.count; i++) { _a.fromBufferAttribute(P, i).sub(o); if (Math.abs(_a.dot(N)) > 0.02) continue; const x = _a.dot(ex), y = _a.dot(ey), r = Math.hypot(x, y); if (r > 0.6) continue; pts.push([Math.atan2(y, x), r]); }
  const K = 32, R = new Float32Array(K); for (const [a, r] of pts) { const i = Math.round((a / PI2 + 1) * K) % K; R[i] = Math.max(R[i], r); } for (let k = 0; k < 4; k++) for (let i = 0; i < K; i++) if (!R[i]) R[i] = Math.max(R[(i + 1) % K], R[(i + K - 1) % K]); const R2 = R.map((r, i) => Math.max(r, (R[(i + 1) % K] + R[(i + K - 1) % K]) / 2)); const out = { p: [], n: [], axis: N, len: 1.9 }; for (let i = 0; i < K; i++) { const a = i / K * PI2, d = V().addScaledVector(ex, Math.cos(a)).addScaledVector(ey, Math.sin(a)); out.p.push(V().copy(o).addScaledVector(d, R2[i] + 0.010)); out.n.push(d); } bb.set(key, out); return out; }

// ── 은쟁반 ─────────────────────────────
const TRAY_O = { sloth: [0, 0.40], fish: [0, 0.02] };
const TRAY = { giraffe: [0.72, 1.02, 3.2], cake: [1.34, 1.34, 2], sloth: [1.02, 1.16, 2.3], fridge: [1.04, 0.80, 3.6], fish: [0.84, 1.52, 2.4], glass: [0.82, 0.82, 2] };
function trayGeo(rx, rz, e) { // 바닥은 평평하고 가장자리는 부드럽게 말려 올라간다
  const pr = [[-1.0, 0.012], [-0.34, 0.012], [-0.335, 0.009], [-0.31, 0.009], [-0.305, 0.012], [-0.17, 0.012], [-0.13, 0.016], [-0.095, 0.034], [-0.06, 0.060], [-0.03, 0.070], [-0.008, 0.073], [0.004, 0.068], [0.004, 0.060], [-0.010, 0.056], [-0.035, 0.050], [-0.075, 0.022], [-0.115, 0.0], [-0.16, -0.004], [-1.0, -0.004]], S = 72, n = pr.length, g = new T.BufferGeometry(), P = [], C = [], M = [], I = [], c = new T.Color('#dfe2e6'), o = V();
  for (const [d, y] of pr) for (let i = 0; i <= S; i++) { const a = i / S * PI2; sup(a, 1, 1, e, o); const m = d <= -1 ? 0 : 1, bead = d > -0.02 && y > 0.05 ? 0.004 * Math.sin(a * 90) : 0; P.push(o.x * (rx + d + bead) * m, y, o.z * (rz + d + bead) * m); C.push(c.r, c.g, c.b); M.push(d < -0.3 && d > -0.34 ? -0.4 : -0.16); }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + 1, d = a + S + 1, f = d + 1; I.push(a, b, d, b, f, d); } g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('mid', new T.Float32BufferAttribute(M, 1)); g.setIndex(I); g.computeVertexNormals(); { const N = g.attributes.normal; for (let j = 0; j < n; j++) { const a = j * (S + 1), b = a + S; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } } return g;
}
class Tray extends Tool {
  constructor(scene, idx, combo) { super(scene, idx, combo); const [rx, rz, e] = this.r = TRAY[this.noun]; this.tray = this.part(trayGeo(rx, rz, e)); this.k = 0; this.kv = 0; this.nest = 0; this.P = V(); this.Q = new T.Quaternion(); this.sc = 0.47 / Math.max(rx, rz); }
  tick(p, dt, g, ch, f) {
    const { W } = f, cg = g.cargo && g.cargo.parts.length ? g.cargo : null, held = !!p.grips && !!cg; this.t += dt; if (this.ringT !== undefined) this.ringT += dt; this.step(); const first = held && g.players.find((q) => q.grips) === p, under = held && first, wait = !held && cg && cg.tossT > 0; this.kv += ((under ? 1 : 0) - this.k) * 420 * dt - this.kv * 26 * dt; this.k = clamp(this.k + this.kv * dt, 0, 1.12); const [rx, rz, e] = this.r;
    const s = mix(wait ? Math.min(0.85, this.sc * 2) : this.sc, 1, clamp(this.k, 0, 1.08)); let P, Q, nest = 0;
    if (under) { const pp = V(), q = new T.Quaternion(); partPose(cg, 0, pp, q); P = V(TRAY_O[this.noun]?.[0] || 0, -0.016, TRAY_O[this.noun]?.[1] || 0).applyQuaternion(q).add(pp); Q = q; }
    else if (held && this.mate?.under) { P = V(0, -0.05, 0).applyQuaternion(this.mate.Q).add(this.mate.P); Q = this.mate.Q; nest = 0.95 * Math.min(1, this.mate.k); } // 같이 받칠 때는 두 쟁반을 포개어 받친다
    else if (held) { P = W(0, 0.95, -0.36); Q = basisQ(f.fwd.clone().multiplyScalar(-1).addScaledVector(UP, 0.12), UP, new T.Quaternion()); } // 같이 받칠 때 남는 쟁반은 거북이 등딱지처럼 멘다
    else if (wait || (p.input.grab && g.phase === 'carry')) { P = W(0, 0.74, 0.66 + Math.max(rx, rz) * s * 0.3); Q = basisQ(V().copy(UP).applyQuaternion(f.bq), f.fwd, new T.Quaternion()); }
    else { const b = Math.sin(this.t * 2.2) * 0.02; P = W(-0.80, 1.36 + b, 0.10); Q = basisQ(V(0.05 * Math.sin(this.t * 1.7), 1, 0.05 * Math.cos(this.t * 1.3)).addScaledVector(f.fwd, 0.06), f.fwd, new T.Quaternion()); } // 웨이터처럼 한 손에 받쳐 든다
    const a = under ? sst(0, 0.75, this.k) : 1 - Math.exp(-15 * dt); if (this.fresh === undefined) { this.fresh = 0; this.P.copy(P); this.Q.copy(Q); } if (under) { this.P.lerp(P, Math.max(a, 0.35)); this.Q.slerp(Q, Math.max(a, 0.35)); if (this.k > 0.75) { this.P.copy(P); this.Q.copy(Q); } } else { this.P.lerp(P, a); this.Q.slerp(Q, a); } this.nest = nest > this.nest ? this.nest + (nest - this.nest) * Math.min(1, dt * 14) : nest; if (this.nest > 0.7) { this.P.copy(P); this.Q.copy(Q); } this.tray.set(this.P, this.Q, nest ? Math.max(s, this.nest) : s); this.under = under;
    // 손: 쟁반 테두리를 아래에서 받친다
    let T0 = this.P, Tq = this.Q, S0 = s; if (held && !under) { const o = this.mate; if (o?.under) { T0 = o.P; Tq = o.Q; S0 = 1; } }
    if (held || wait || p.input.grab) for (let i = 0; i < 2; i++) { const sd = i ? -1 : 1, l = _a.copy(W(sd * 0.27, 0.6, 0.35)).sub(T0).applyQuaternion(_q.copy(Tq).invert()), th = Math.atan2(l.z / rz, l.x / rx); sup(th, rx - 0.05, rz - 0.05, e, _b).multiplyScalar(S0); _b.y = -0.055; this.hand(i, _b.applyQuaternion(Tq).add(T0), 0.6); }
    else { this.hand(1, _b.copy(this.P).addScaledVector(f.right, -0.10).addScaledVector(UP, -0.10), 0.8); } { const F = this.feel, o = this.pose, a = Math.min(1, dt * 11), S = held ? cg.slosh : null, sx = S ? S.x * f.right.x + S.z * f.right.z : 0, sz = S ? S.x * f.fwd.x + S.z * f.fwd.z : 0; ease(o, 'roll', held ? clamp(sx * 1.5, -0.42, 0.42) + 0.10 * F * Math.sin(this.t * 3.1 + this.ph0) : 0, a); ease(o, 'lean', held ? -0.06 - 0.06 * F - clamp(sz * 0.9, -0.25, 0.30) : 0, a); ease(o, 'squat', held ? clamp(0.03 + 0.10 * F - (S.y || 0) * 0.8, 0, 0.26) : wait ? 0.10 : 0, a); }
    return [held || wait || p.input.grab ? this.h[0] : null, this.h[1]];
  }
  event(e) { if (e.t === 'trayCatch') this.ringT = 0; }
  render(al, cv) { super.render(al); void cv; const t = this.ringT; if (t !== undefined && t < 1.2) { const k = Math.exp(-t * 5.5), m = this.tray.m; m.position.y -= 0.05 * k * Math.cos(t * 21); m.quaternion.multiply(_q.setFromAxisAngle(_a.set(Math.cos(t * 9), 0, Math.sin(t * 9)), 0.075 * k * Math.sin(t * 74))); } }
}

// ── 뽁뽁이 장갑 ──────────────────────────
// 손을 겹겹이 감싼 에어캡. 충격을 받을 때마다 알이 터진다.
const BUB = (() => { const L = []; for (let j = 0; j < 7; j++) { const v = (j + 0.6) / 7.2, th = v * 2.05, n = Math.max(1, Math.round(Math.sin(th) * 11)); for (let i = 0; i < n; i++) L.push([th, (i + (j & 1) * 0.5) / n * PI2]); } return L; })();
class Gloves extends Tool {
  constructor(scene, idx, combo) {
    super(scene, idx, combo); const film = this.mat({ transparent: true, def: { FILM: 1 } }); film.depthWrite = true; const mit = () => { const g = new Geo(), pr = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 0.80; pr.push([Math.max(0.0005, Math.sin(a) * 0.150), Math.cos(a) * 0.165]); } pr.push([0.092, -0.150], [0.098, -0.172], [0.112, -0.20], [0.104, -0.204], [0.08, -0.17]); g.lathe(0, 0, 0, pr.reverse(), '#d5e9f2', 0.16, 24); return g.build(); }, tape = () => { const g = new Geo(); g.lathe(0, 0, 0, [[0.090, -0.166], [0.0985, -0.164], [0.0975, -0.132], [0.089, -0.130]], '#c79a5b', 0.35, 24); return g.build(); };
    this.mit = [0, 1].map(() => this.part(mit(), film, { order: 5 })); this.tape = [0, 1].map(() => this.part(tape())); const bg = new T.SphereGeometry(1, 10, 6, 0, PI2, 0, Math.PI / 2), n = bg.attributes.position.count; bg.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 3).fill(0.92), 3)); bg.setAttribute('mid', new T.Float32BufferAttribute(new Float32Array(n).fill(0.10), 1)); bg.setAttribute('icol', new T.InstancedBufferAttribute(new Float32Array(BUB.length * 2 * 3).fill(1), 3));
    const im = this.mat({ inst: true, transparent: true, def: { FILM: 1 } }); im.depthWrite = true; this.bub = new T.InstancedMesh(bg, im, BUB.length * 2); this.bub.frustumCulled = false; this.bub.renderOrder = 6; this.g.add(this.bub); this.flat = new Float32Array(BUB.length * 2); this.ord = [...this.flat.keys()].sort((a, b) => ((a * 7919) % 101) - ((b * 7919) % 101)); this.r = [0, 1].map(() => new T.Matrix4());
  }
  tick(p, dt) { this.t += dt; this.step(); const left = p.tool?.bub ?? 1, N = this.ord.length, pop = Math.round((1 - left) * N); for (let i = 0; i < N; i++) { const j = this.ord[i], w = i < pop ? 1 : 0; this.flat[j] += (w - this.flat[j]) * (w ? 0.6 : 0.12); } { const F = this.feel, o = this.pose, a = Math.min(1, dt * 12), held = !!p.grips; ease(o, 'tip', held ? 0.10 + 0.9 * F : 0, a); ease(o, 'step', held ? 0.02 + 0.17 * F : 0, a); ease(o, 'squat', held ? 0.02 + 0.09 * F : 0, a); ease(o, 'lean', held ? -0.02 - 0.09 * F : 0, a); ease(o, 'roll', held ? 0.10 * F * Math.min(1, p.wish || 0) * Math.sin(p.stepPhase * Math.PI) + 0.010 * F * Math.sin(this.t * 37) : 0, a); } return null; }
  // 팔이 다 정해진 다음 손끝에 씌운다
  after(ch) { ch.arms.forEach((a, i) => { const n = a.n, e = n[n.length - 1], d = _a.copy(e).sub(n[n.length - 2]).normalize(), q = basisQ(d, UP, new T.Quaternion()), P = V().copy(e).addScaledVector(d, -0.055); this.mit[i].set(P, q); this.tape[i].set(P, q); }); }
  render(al) { super.render(al); let k = 0; const M = _m, up = V(), q = new T.Quaternion(), P = V(); for (let h = 0; h < 2; h++) { const m = this.mit[h].m; for (const [th, ph] of BUB) { const f = this.flat[k], s = Math.sin(th), n = up.set(s * Math.cos(ph), Math.cos(th), s * Math.sin(ph)); P.set(n.x * 0.149, n.y * 0.164, n.z * 0.149).applyQuaternion(m.quaternion).add(m.position); q.setFromUnitVectors(UP, n).premultiply(m.quaternion); const r = 0.0275 * (1 + 0.12 * f); this.bub.setMatrixAt(k, M.compose(P, q, _b.set(r, r * mix(0.85, 0.10, f), r))); k++; } } this.bub.instanceMatrix.needsUpdate = true; }
}

// ── 둥둥 뜨는 물건을 붙들어 둔 추와 끈 ──────────────────
export class Tether {
  constructor(scene, noun) { this.g = new T.Group(); this.scene = scene; scene.add(this.g); this.noun = noun; const g = new Geo(); g.lathe(0, 0, 0, [[0.001, 0], [0.19, 0], [0.205, 0.018], [0.205, 0.05], [0.17, 0.15], [0.10, 0.19], [0.075, 0.205], [0.075, 0.225], [0.055, 0.235], [0.001, 0.236]], '#3b4148', -0.55, 28); g.tf([0, 0.27, 0], [Math.PI / 2, 0, 0], () => { const P = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * PI2; P.push([Math.cos(a) * 0.052, 0, Math.sin(a) * 0.052]); } g.tube(P, 0.012, '#c9ced4', -0.25, 8); }); g.box(0, 0.11, 0.176, 0.10, 0.06, 0.01, '#f4c531', 0.4, { r: 0.004 }); const geo = g.build(); geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)); this.mat = propMaterial({ def: { METAL: 1 } }); this.w = new T.Mesh(geo, this.mat); this.w.frustumCulled = false; this.rm = propMaterial({ rope: true }); this.r = new T.Mesh(dynGeo(30, 6, '#f2efe6', 0.8), this.rm); this.r.frustumCulled = false; this.g.add(this.w, this.r); this.rope = new Rope(9, 0.4); this.casters = [this.w, this.r]; this.life = 1e9; }
  tick(cg, dt) { const A = cg?.anchor; if (A) { this.w.position.set(A.x, A.y, A.z); const p = V(), q = new T.Quaternion(); partPose(cg, 0, p, q); const bot = V(0, this.noun === 'giraffe' ? 0.98 : this.noun === 'fish' ? 0.04 : 0.02, 0).applyQuaternion(q).add(p), top = V(A.x, A.y + 0.31, A.z); if (this.rope.fresh) this.rope.lay(top, bot); this.rope.pin.set(0, top); this.rope.pin.set(8, bot); this.rope.len = Math.max(0.1, top.distanceTo(bot) * 1.02); this.fl = A.y; } else { this.rope.pin.delete(8); this.rope.len = Math.max(this.rope.len, 0.3); if (this.life > 9) this.life = 6; this.life -= dt; this.w.scale.setScalar(sst(0, 0.35, this.life) + 1e-3); } this.rope.tick(dt, { floor: (this.fl ?? 12) + 0.02 }); return this.life > 0; }
  render(al) { writeTube(this.r.geometry, this.rope.at(al), 0.011, { cols: 6, v: 4.3 }); }
  dispose() { this.g.removeFromParent(); this.w.geometry.dispose(); this.r.geometry.dispose(); this.mat.dispose(); this.rm.dispose(); }
}

void CARGO; void cargoShape; void ONE;
export const VIEW = { net: Net, lasso: Lasso, plunger: Plunger, strap: Strap, tray: Tray, gloves: Gloves };
export { Tool, partPose };
export const makeTool = (id, scene, idx, combo) => { const t = new VIEW[id](scene, idx, combo); t.hat = new Hat(t, id, t.accent); return t; };
