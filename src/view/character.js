// 흐물이의 몸: 젤리 배 모양 몸통, 짧고 믿음직한 다리, 고무줄 팔.
import * as T from '../../vendor/three.module.js';
import { meshSDF, skinGeo, smin, ell, cone } from './sdf.js';
import { jellyMaterial, ghostMaterial } from './materials.js';

export const COLORS = ['#ff4b3e', '#1f9bff', '#ffb800', '#7c4dff'];
const BONES = { hip: 0, chest: 1, head: 2, legL: 3, footL: 4, legR: 5, footR: 6 }, PARENT = [-1, 0, 1, 0, 3, 0, 5];
const REST = [[0, 0.46, 0], [0, 0.72, 0], [0, 1.06, 0.01], [0.15, 0.44, 0], [0.155, 0.075, 0.03], [-0.15, 0.44, 0], [-0.155, 0.075, 0.03]];
const NOPOSE = { lean: 0, squat: 0, roll: 0, up: 0, tip: 0, step: 0 };
export const SHOULDER = [0.31, 0.93, 0.02], ARM = 0.72, NODES = 9;

let bodyGeo = null, armGeo = null;
export const bodyGeometry = () => (bodyGeo ||= makeBody());
function makeBody() {
  const f = (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(x, y, z, 0, 0.64, 0, 0.335, 0.33, 0.30);
    d = smin(d, ell(x, y, z, 0, 0.93, 0.0, 0.29, 0.27, 0.265), 0.16);
    d = smin(d, ell(x, y, z, 0, 1.26, 0.02, 0.325, 0.30, 0.305), 0.17);
    d = smin(d, cone(ax, y, z, 0.15, 0.42, 0, 0.158, 0.13, 0.01, 0.135, 0.105), 0.13);
    d = smin(d, ell(ax, y, z, 0.165, 0.085, 0.05, 0.125, 0.085, 0.165), 0.07);
    return smin(d, ell(ax, y, z, 0.29, 0.93, 0.02, 0.10, 0.11, 0.10), 0.1);
  };
  const g = meshSDF(f, [-0.5, -0.03, -0.42, 0.5, 1.62, 0.42], 0.03);
  const seg = (x, y, z, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t); };
  skinGeo(g, (x, y, z) => [
    seg(x, y, z, [0, 0.52, 0], [0, 0.62, 0]) * 0.8, seg(x, y, z, [0, 0.8, 0], [0, 0.95, 0]) * 0.8, seg(x, y, z, [0, 1.16, 0], [0, 1.4, 0]) * 0.8,
    seg(x, y, z, [0.15, 0.32, 0], [0.155, 0.16, 0]) + (x > 0 ? 0 : 0.5) + Math.max(0, y - 0.32) * 1.4, seg(x, y, z, [0.16, 0.07, -0.05], [0.16, 0.07, 0.14]) + (x > 0 ? 0 : 0.5),
    seg(x, y, z, [-0.15, 0.32, 0], [-0.155, 0.16, 0]) + (x < 0 ? 0 : 0.5) + Math.max(0, y - 0.32) * 1.4, seg(x, y, z, [-0.16, 0.07, -0.05], [-0.16, 0.07, 0.14]) + (x < 0 ? 0 : 0.5),
  ], PARENT, 0.07);
  const n = g.attributes.position.count; g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('mid', new T.Float32BufferAttribute(new Float32Array(n), 1));
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.8, 0), 3); return g;
}
// 팔: 길이 방향 u, 둘레 v만 담고 정점 셰이더 대신 CPU에서 관절 점을 따라 편다
const RING = 12, SEGS = 26;
function makeArmGeo() { const g = new T.BufferGeometry(), n = (SEGS + 1) * (RING + 1); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('mid', new T.Float32BufferAttribute(new Float32Array(n).fill(-1), 1));
  const I = []; for (let j = 0; j < SEGS; j++) for (let i = 0; i < RING; i++) { const a = j * (RING + 1) + i, b = a + 1, c = a + RING + 1, d = c + 1; I.push(a, b, d, a, d, c); } g.setIndex(I); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e4); return g; }

const _v = new T.Vector3(), _v2 = new T.Vector3(), _v3 = new T.Vector3(), _q = new T.Quaternion(), _q2 = new T.Quaternion(), _m = new T.Matrix4(), _m2 = new T.Matrix4(), UP = new T.Vector3(0, 1, 0), _e = new T.Euler();
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrapPi = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

export class CharacterView {
  constructor(idx, scene, ground) {
    bodyGeo ||= makeBody(); void armGeo;
    this.idx = idx; this.scene = scene; this.groundAt = ground; this.mat = jellyMaterial(COLORS[idx], { face: true }); this.armMat = jellyMaterial(COLORS[idx], { arm: true });
    this.bones = REST.map(() => new T.Bone()); this.bones.forEach((b) => { b.matrixAutoUpdate = false; });
    const inv = REST.map((r) => new T.Matrix4().makeTranslation(-r[0], -r[1], -r[2]));
    this.mesh = new T.SkinnedMesh(bodyGeo, this.mat); this.mesh.frustumCulled = false; this.mesh.bind(new T.Skeleton(this.bones, inv), new T.Matrix4()); this.mesh.matrixAutoUpdate = false; this.mesh.bindMode = 'detached';
    this.group = new T.Group(); this.group.add(this.mesh); this.bones.forEach((b) => this.group.add(b));
    this.arms = [1, -1].map((side) => { const geo = makeArmGeo(), m = new T.Mesh(geo, this.armMat); m.frustumCulled = false; this.group.add(m); return { side, geo, mesh: m, n: Array.from({ length: NODES }, () => V()), o: Array.from({ length: NODES }, () => V()), pn: Array.from({ length: NODES }, () => V()), slap: 0, press: 0, pp: 0, thick: 1, pThick: 1, sh: V(), psh: V() }; });
    // 가려졌을 때 비치는 실루엣: 칠(2) 먼저, 테두리(2.1) 나중
    const G = this.gm = [false, true].map((line) => ({ body: ghostMaterial(this.mat, idx + 1, line), arm: ghostMaterial(this.armMat, idx + 1, line), hat: ghostMaterial(this.mat, idx + 1, line, true) })); this.ghosts = []; G.forEach((g, k) => { const b = new T.SkinnedMesh(bodyGeo, g.body); b.bind(this.mesh.skeleton, new T.Matrix4()); b.matrixAutoUpdate = false; b.bindMode = 'detached'; for (const m of [b, ...this.arms.map((a) => new T.Mesh(a.geo, g.arm))]) { m.frustumCulled = false; m.renderOrder = 2 + k * 0.1; this.group.add(m); this.ghosts.push(m); } });
    for (const m of [this.mesh, ...this.arms.map((a) => a.mesh)]) m.renderOrder = 3;
    scene.add(this.group);
    this.st = { chest: V(), chestV: V(), head: V(), headV: V(), sq: 0, sqV: 0, yaw: 0, hyaw: 0, hyawV: 0, feet: [V(), V()], from: [V(), V()], swing: [1, 1], lift: 0 };
    this.prev = REST.map(() => ({ p: V(), q: new T.Quaternion(), s: V(1, 1, 1) })); this.cur = REST.map(() => ({ p: V(), q: new T.Quaternion(), s: V(1, 1, 1) }));
    this.face = { blink: 0, squint: 0, gasp: 0, look: [0, 0] }; this.blinkT = 1 + idx; this.fresh = true; this.t = 0; this.shock = 0; this.fl = { k: 0, v: 0, p: 0 };
  }
  get casters() { return [this.mesh, ...this.arms.map((a) => a.mesh)]; }
  get toolCasters() { return this.tool ? this.tool.casters.filter((m) => m.visible) : []; }
  recoil(k = 1) { for (const a of this.arms) { a.slap = 0.42; a.slapK = k; } }
  gasp(t = 0.8) { this.shock = Math.max(this.shock, t); }
  squashHit(v) { this.st.sqV -= v; }
  // 기우는 짐과 버티기: 온몸이 기우는 쪽 반대로 젖혀진다. 낮은 쪽은 쪼그려 밀어 올리고 높은 쪽은 발끝으로 서서 잡아당긴다
  _strain(o, p, game, dt) {
    const S = this.sp ||= { lean: 0, squat: 0, roll: 0, up: 0, tip: 0, step: 0 }, K = this.sk ||= { x: 0, z: 0, low: 0, m: 0 }, tt = game?.tt, cg = game?.cargo?.parts.length ? game.cargo : null, on = p.grips && cg && tt && game.phase === 'carry', m = on ? Math.min(1, Math.hypot(tt.ox, tt.oz)) : 0, a = Math.min(1, dt * 13), pw = on ? Math.pow(m, 1.25) / (m || 1) : 0;
    let lo = 0; if (on) { const b = cg.root.body.translation(), dx = p.pos.x - b.x, dz = p.pos.z - b.z, d = Math.hypot(dx, dz) || 1; lo = (dx * tt.ox + dz * tt.oz) / d; } K.x += (-(on ? tt.ox : 0) * pw - K.x) * a; K.z += (-(on ? tt.oz : 0) * pw - K.z) * a; K.low += (lo - K.low) * a; K.m += (m - K.m) * a;
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), q = Math.max(0, K.m - 0.4) / 0.6, sh = q * q, call = on && tt.call ? (tt.call.p === p.idx ? 1 : 0.7) : 0; this.wind = (this.wind || 0) + (call - (this.wind || 0)) * Math.min(1, dt * 18);
    S.lean = o.lean + clamp((K.x * sy + K.z * cy) * 0.5, -0.42, 0.42) + sh * 0.022 * Math.sin(this.t * 47); S.roll = o.roll - clamp((K.x * cy - K.z * sy) * 0.5, -0.42, 0.42) + sh * 0.026 * Math.sin(this.t * 53 + 1); S.squat = o.squat + 0.17 * clamp(K.low, 0, 1) + 0.2 * this.wind; S.tip = Math.max(o.tip, clamp(-K.low * 1.5, 0, 1)); S.up = o.up; S.step = o.step; return S;
  }

  // 물리 한 틱마다 (1/60초). 흔들림을 여기서만 계산하니 프레임 속도와 상관없이 같은 모양이다.
  tick(p, dt, game) {
    const s = this.st; this.t += dt; { const f = this.fl, on = p.state === 'flat'; f.p = f.k; if (on) { f.k += (1 - f.k) * 0.5; f.v = 0; } else if (f.k || f.v) { f.v += (-f.k * 420 - f.v * 13) * dt; f.k += f.v * dt; if (Math.abs(f.k) < 0.002 && Math.abs(f.v) < 0.05) f.k = f.v = 0; } f.x = p.pos.x; f.y = p.pos.y - 0.9; f.z = p.pos.z; f.up = on ? 0.3 : (f.up || 0) * 0.8; }
    for (let i = 0; i < REST.length; i++) { this.prev[i].p.copy(this.cur[i].p); this.prev[i].q.copy(this.cur[i].q); this.prev[i].s.copy(this.cur[i].s); }
    for (const a of this.arms) { a.pp = a.press; a.press += ((a.pr ?? 0) - a.press) * 0.3; a.pThick = a.thick; a.psh.copy(a.sh); for (let i = 0; i < NODES; i++) a.pn[i].copy(a.n[i]); }
    const fresh = this.fresh || p.teleported; p.teleported = false; this.fresh = false;
    const feetY = p.pos.y - 0.9, down = p.state === 'down', gone = p.state === 'gone', vx = p.vel.x, vz = p.vel.z, hv = Math.hypot(vx - p.groundVel.x, vz - p.groundVel.z);
    // 몸 기울기 틀
    const tilt = _q.copy(p.tilt).clone(), base = V(p.pos.x, feetY, p.pos.z), cen = V(p.pos.x, p.pos.y, p.pos.z);
    const yq = new T.Quaternion().setFromAxisAngle(UP, p.yaw), body = tilt.clone().multiply(yq), tool = this.tool && p.tool ? this.tool : null, on = tool && !down && !gone, ps = on ? this._strain(tool.pose, p, game, dt) : NOPOSE, cl = Math.cos(ps.lean), sl = Math.sin(ps.lean), cr = Math.cos(ps.roll), sr = Math.sin(ps.roll), sqt = ps.squat, upv = ps.up;
    // 도구 때문에 숙이거나 쪼그리면 발을 축으로 온몸이 기운다
    const W = (x, y, z) => { y -= sqt * clamp((y - 0.1) / 0.36, 0, 1); const Y = y * cl - z * sl; return V(x * cr - Y * sr, x * sr + Y * cr - 0.9 + upv, y * sl + z * cl).applyQuaternion(body).add(cen); };
    // 출렁이는 윗몸: 스프링에 매달린 점 두 개가 늦게 따라온다
    const cT = W(0, 1.0, 0.0), hT = W(0, 1.46, 0.02);
    if (fresh) { s.chest.copy(cT); s.head.copy(hT); s.chestV.set(0, 0, 0); s.headV.set(0, 0, 0); s.yaw = s.hyaw = p.yaw; s.feet.forEach((f, i) => { f.copy(W(i ? -0.16 : 0.16, 0.075, 0.03)); s.from[i].copy(f); s.swing[i] = 1; }); }
    const sp = (x, v, t, w, z, ff) => { v.addScaledVector(_v.subVectors(t, x), w * w * dt).addScaledVector(_v2.copy(v).sub(ff), -2 * z * w * dt); x.addScaledVector(v, dt); };
    const pv = V(vx, p.vel.y, vz).multiplyScalar(0.86);
    sp(s.chest, s.chestV, cT, 17, 0.3, pv); const lean = _v3.subVectors(s.chest, cT); if (lean.length() > 0.3) s.chest.copy(cT).add(lean.setLength(0.3));
    const hT2 = hT.clone().addScaledVector(_v3.subVectors(s.chest, cT), 1.25); sp(s.head, s.headV, hT2, 12.5, 0.2, pv); const hl = _v3.subVectors(s.head, hT2); if (hl.length() > 0.42) { s.head.copy(hT2).add(hl.setLength(0.42)); s.headV.multiplyScalar(0.8); }
    // 납작하게 눌려도 순서는 지킨다: 골반 < 가슴 < 머리. 거꾸로 되면 목이 뒤집힌다
    const upB = V(-cl * sr, cl * cr, sl).applyQuaternion(body), keep = (x, v, from, m) => { const d = _v.subVectors(x, from).dot(upB); if (d < m) { x.addScaledVector(upB, m - d); const w = v.dot(upB) - pv.dot(upB); if (w < 0) v.addScaledVector(upB, -w * 0.9); } };
    keep(s.chest, s.chestV, cT, -0.16); keep(s.head, s.headV, hT, -0.22);
    // 나르는 물건의 다리나 모서리가 얼굴·가슴을 뚫지 않게: 젤리라서 비켜 휜다
    if (on && p.grips && game?.cargo?.parts.length) { const H = tool.hull; if (tool.hullT !== this.t) { H.pose(game.cargo); tool.hullT = this.t; } for (const [x, t0, r0, m] of [[s.head, hT, 0.31, 0.46], [s.chest, cT, 0.27, 0.30]]) { _v3.copy(x); if (H.push(_v3, r0)) { _v3.sub(x); _v3.y *= 0.35; x.addScaledVector(_v3, 0.55); const d = _v2.subVectors(x, t0), l = d.length(); if (l > m) x.copy(t0).addScaledVector(d, m / l); } } }
    // 머리는 한 박자 늦게 돈다
    const dy = wrapPi(p.yaw - s.hyaw); s.hyawV += (dy * 95 - s.hyawV * 7.5) * dt; s.hyaw = wrapPi(s.hyaw + s.hyawV * dt); if (Math.abs(wrapPi(s.hyaw - p.yaw)) > 1.25) s.hyaw = p.yaw + Math.sign(wrapPi(s.hyaw - p.yaw)) * 1.25;
    // 위아래 찌부
    s.sqV += (-s.sq * 260 - s.sqV * 11) * dt; s.sq = clamp(s.sq + s.sqV * dt, -0.42, 0.35);
    const load = p.load * 0.06, bob = p.grounded && hv > 0.4 ? Math.abs(Math.sin(p.stepPhase * Math.PI)) * 0.045 - 0.02 : Math.sin(this.t * 2.1 + this.idx) * 0.006, hy = clamp(s.sq * 0.4 + bob - load, -0.2, 0.14);
    // 발: 디딘 발은 땅에 박혀 있고, 내딛는 발만 앞으로 간다
    const right = V(1, 0, 0).applyQuaternion(body), fwd = V(0, 0, 1).applyQuaternion(body), free = !p.grounded || down || gone || upv > 0.09, tip = clamp(ps.tip, 0, 1);
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, f = s.feet[i];
      if (free) { const k = down || gone ? 1 : 0.5, sw = Math.sin(this.t * (gone ? 17 : 11) + i * Math.PI) * 0.16 * k; const t = W(side * (0.17 + (down ? 0.06 : 0)), 0.09 + (p.grounded && upv < 0.09 ? 0 : -0.05), 0.02 + sw); f.lerp(t, fresh ? 1 : 0.38); s.swing[i] = 1; s.from[i].copy(f); continue; }
      const home = V(p.pos.x, 0, p.pos.z).addScaledVector(right, side * 0.165).addScaledVector(fwd, 0.03), moving = hv > 0.35, stepping = moving && (Math.floor(p.stepPhase) & 1) === i;
      if (stepping && s.last !== Math.floor(p.stepPhase) * 2 + i) { s.last = Math.floor(p.stepPhase) * 2 + i; s.from[i].copy(f); s.swing[i] = 0; }
      if (s.swing[i] < 1) {
        const fr = moving ? clamp((p.stepPhase % 1) * 1.12, 0, 1) : Math.min(1, s.swing[i] + dt * 6); s.swing[i] = Math.max(s.swing[i], fr); if (!stepping && moving) s.swing[i] = 1; const u = s.swing[i], e = u * u * (3 - 2 * u); const st = 0.46 / Math.max(hv, 0.6) * Math.min(1, hv / 1.4); const tx = home.x + (vx) * st * 0.52, tz = home.z + (vz) * st * 0.52;
        const gy = this.groundAt(tx, tz, feetY) ?? feetY; f.x = s.from[i].x + (tx - s.from[i].x) * e; f.z = s.from[i].z + (tz - s.from[i].z) * e; f.y = s.from[i].y + (gy + 0.075 - s.from[i].y) * e + Math.sin(u * Math.PI) * (0.17 + ps.step);
      } else {
        const d = Math.hypot(f.x - home.x, f.z - home.z); if (!moving && d > 0.1) { s.from[i].copy(f); s.swing[i] = s.swing[1 - i] < 1 ? 1 : 0; } if (d > 0.62) { f.x = home.x; f.z = home.z; } const gy = this.groundAt(f.x, f.z, feetY) ?? feetY; f.y += (gy + 0.075 - f.y) * 0.5; f.x += p.groundVel.x * dt; f.z += p.groundVel.z * dt;
      }
    }
    // 뼈
    const c = this.cur, fr = (a, b, upHint) => { const y = _v.subVectors(b, a).normalize(), z = _v2.copy(upHint).addScaledVector(y, -upHint.dot(y)).normalize(), x = _v3.crossVectors(y, z); return new T.Quaternion().setFromRotationMatrix(_m.makeBasis(x, y, z)); };
    const hip = W(0, 0.46 + hy, 0); c[0].p.copy(hip); c[0].q.copy(fr(hip, s.chest.clone().lerp(cT, 0.55), fwd)); const sx = 1 - s.sq * 0.45 + load * 0.5; c[0].s.set(sx, 1 + s.sq * 0.5, sx);
    const chB = hip.clone().add(V(0, 0.26 * (1 + s.sq * 0.55), 0).applyQuaternion(c[0].q)); c[1].p.copy(chB); const hfwd = V(Math.sin(s.hyaw), 0, Math.cos(s.hyaw)).applyQuaternion(tilt); c[1].q.copy(fr(chB, s.chest.clone().lerp(s.head, 0.35), fwd.clone().lerp(hfwd, 0.35))); c[1].s.set(1 - s.sq * 0.35, 1 + s.sq * 0.6, 1 - s.sq * 0.35);
    const hdB = chB.clone().add(V(0, 0.34 * (1 + s.sq * 0.65), 0.01).applyQuaternion(c[1].q)); const hd = s.head.clone(), hu = _v.subVectors(hd, hdB).dot(upB); if (hu < 0.17) hd.addScaledVector(upB, 0.17 - hu); c[2].p.copy(hdB); c[2].q.copy(fr(hdB, hd, hfwd)); const hs = 1 + clamp(_v.subVectors(hd, hdB).length() - 0.4, -0.22, 0.12) * 0.6; c[2].s.set(1 - s.sq * 0.2, hs + s.sq * 0.3, 1 - s.sq * 0.2);
    for (let i = 0; i < 2; i++) { const B = 3 + i * 2, side = i ? -1 : 1, top = V(side * 0.15, -0.02, 0).multiply(c[0].s).applyQuaternion(c[0].q).add(hip), ft = s.feet[i]; const d = _v.subVectors(top, ft).length(); c[B].p.copy(top); c[B].q.copy(fr(ft, top, fwd)); const k = d / 0.365; c[B].s.set(1 / Math.sqrt(Math.max(0.5, k)), k, 1 / Math.sqrt(Math.max(0.5, k))); c[B + 1].p.copy(ft); if (!free) c[B + 1].p.y += 0.05 * tip; const lift = (s.swing[i] < 1 ? Math.sin(s.swing[i] * Math.PI) : 0) + (free ? 0.6 * clamp(upv * 6, 0, 1) : 1.1 * tip); c[B + 1].q.copy(free ? body : new T.Quaternion().setFromAxisAngle(UP, p.yaw)).multiply(_q2.setFromAxisAngle(_v.set(1, 0, 0), lift * 0.5)); c[B + 1].s.set(1, 1 - (free ? 0 : 0.0), 1); }
    // 팔
    const holding = !!p.grips, reach = !holding && (p.input.grab || p.leverHold) && !down && !gone;
    const TH = tool ? tool.tick(p, dt, game, this, { W, fwd, right, bq: body, feet: feetY, q: (i) => c[i].q, B: (i, x, y, z) => V(x - REST[i][0], y - REST[i][1], z - REST[i][2]).multiply(c[i].s).applyQuaternion(c[i].q).add(c[i].p) }) : null;
    for (const a of this.arms) {
      const th = on ? TH?.[a.side > 0 ? 0 : 1] : null; const sh = V(a.side * (SHOULDER[0] - 0.12), SHOULDER[1] - 0.72, SHOULDER[2]).applyQuaternion(c[1].q).add(chB); a.sh.copy(sh); if (fresh) a.n.forEach((n, i) => { n.copy(sh).add(V(a.side * 0.05, -i * ARM / (NODES - 1), 0)); a.o[i].copy(n); a.pn[i].copy(n); });
      a.slap = Math.max(0, a.slap - dt); let hand = null, stiff = 0;
      if (th) { hand = th.p; stiff = 1; a.slap = 0; }
      else if (holding) { const g = p.grips.find((g2) => g2.side === a.side) || p.grips[0]; hand = g.world; stiff = 1; }
      else if (a.slap > 0.16) { hand = V(a.side * 0.1, 0.2, 0.33).applyQuaternion(c[2].q).add(hdB); stiff = 0.42; }
      else if (reach) { const wob = Math.sin(this.t * 9 + a.side) * 0.03; hand = p.leverHold ? V(3.7 + a.side * 0.05, 13.25 - (game?.phase === 'spin' ? 0.55 : 0), 0.95) : W(a.side * 0.2, 0.92 + wob, 0.74); stiff = 0.3; }
      else if (p.cheer && !down && !gone) { const k = Math.sin(this.t * 13 + a.side * 0.6 + this.idx * 1.7); hand = W(a.side * (0.40 + 0.07 * k), 1.80 + 0.05 * Math.cos(this.t * 13), 0.06); stiff = 0.34; }
      /* 젤리 팔은 가까운 것을 잡으면 짧아진다: 남는 길이가 접혀 살이 뒤집히지 않게 */ const L = stiff === 1 ? Math.max(ARM * 0.55, sh.distanceTo(hand) * 1.07) : ARM, seg = L / (NODES - 1); a.pr = th ? th.press : holding ? 1 : 0; a.thick += ((stiff === 1 ? clamp(Math.pow(ARM / L, L > ARM ? 0.62 : 0.3), 0.42, 1.14) : 1) - a.thick) * 0.35;
      for (let i = 1; i < NODES; i++) { const n = a.n[i], o = a.o[i], dx = (n.x - o.x) * 0.975, dy2 = (n.y - o.y) * 0.975, dz = (n.z - o.z) * 0.975; o.copy(n); const vm = Math.hypot(dx, dy2, dz), lim = 0.3, k = vm > lim ? lim / vm : 1; n.x += dx * k; n.y += dy2 * k - (holding ? 7 : 15) * dt * dt; n.z += dz * k; }
      a.n[0].copy(sh); if (hand) { const h = a.n[NODES - 1]; if (stiff === 1) h.copy(hand); else { h.lerp(hand, stiff); if (reach || p.cheer) for (let i = 1; i < NODES - 1; i++) a.n[i].lerp(_v.copy(sh).lerp(hand, i / (NODES - 1)), 0.22); } }
      for (let it = 0; it < 9; it++) {
        for (let i = 0; i < NODES - 1; i++) { const A = a.n[i], B = a.n[i + 1]; _v.subVectors(B, A); const d = _v.length() || 1e-6, e = (d - seg) / d; const wa = i === 0 ? 0 : 0.5, wb = i + 1 === NODES - 1 && stiff === 1 ? 0 : 0.5, w = wa + wb || 1; A.addScaledVector(_v, e * wa / w); B.addScaledVector(_v, -e * wb / w); }
        for (let i = 0; i < NODES - 2; i++) { const A = a.n[i], B = a.n[i + 2]; _v.subVectors(B, A); const d = _v.length() || 1e-6, m = seg * 1.55; if (d < m) { const e = (d - m) / d, wa = i === 0 ? 0 : 0.5, wb = i + 2 === NODES - 1 && stiff === 1 ? 0 : 0.5, w = wa + wb || 1; A.addScaledVector(_v, e * wa / w); B.addScaledVector(_v, -e * wb / w); } } // 급하게 꺾이지 않는다
        // 몸통 속으로 안 들어가게
        if (it % 3 === 2) for (let i = 2; i < NODES; i++) { if (i === NODES - 1 && stiff === 1) continue; const n = a.n[i]; for (const [y, r] of [[0.62, 0.42], [0.95, 0.36], [1.27, 0.36]]) { if (a.slap > 0 && y > 1.2) continue; const q = y < 0.7 ? hip : y < 1 ? chB : hdB; _v.set(0, y - (y < 0.7 ? 0.46 : y < 1 ? 0.72 : 1.06), 0).applyQuaternion(y < 0.7 ? c[0].q : y < 1 ? c[1].q : c[2].q).add(q); const d = n.distanceTo(_v); if (d < r) n.addScaledVector(_v2.subVectors(n, _v).normalize(), (r - d) * 0.8); } const g = feetY + 0.07; if (p.grounded && n.y < g) n.y = g; }
      }
    }
    tool?.after?.(this); tool?.hat?.tick(dt, this, p);
    if (fresh) { this.prev.forEach((b, i) => { b.p.copy(c[i].p); b.q.copy(c[i].q); b.s.copy(c[i].s); }); for (const a of this.arms) { a.psh.copy(a.sh); a.pn.forEach((n, i) => n.copy(a.n[i])); } }
    // 표정
    const F = this.face; this.blinkT -= dt; if (this.blinkT < 0) this.blinkT = 1.6 + ((this.t * 7.3) % 1) * 3; const bl = this.blinkT < 0.13 ? 1 : 0; F.blink += (bl - F.blink) * 0.6; this.shock = Math.max(0, this.shock - dt);
    const sq = p.state === 'flat' ? 1 : p.cheer ? (Math.sin(this.t * 2.6 + this.idx) > -0.35 ? 1 : 0) : holding ? Math.max(clamp((p.stretch - 0.35) * 1.7, 0, 1), clamp(((this.sk?.m || 0) - 0.34) * 2.6, 0, 1), this.wind || 0) : down ? 1 : this.arms[0].slap > 0 ? 1 : 0; F.squint += (sq - F.squint) * 0.3; F.gasp += ((this.shock > 0 || gone ? 1 : 0) - F.gasp) * 0.4; if (this.shock > 0) F.squint *= 0.6;
  }

  render(al, dt) {
    void dt; this.group.visible = true;
    for (let i = 0; i < REST.length; i++) { const a = this.prev[i], b = this.cur[i]; _v.copy(a.p).lerp(b.p, al); _q.copy(a.q).slerp(b.q, al); _v2.copy(a.s).lerp(b.s, al); this.bones[i].matrix.compose(_v, _q, _v2); this.bones[i].matrixWorldNeedsUpdate = true; }
    for (const a of this.arms) this._arm(a, al);
    this._flat(al); const u = this.mat.userData.u, F = this.face; u.uFace.value.set(F.blink, F.squint, F.gasp, 1); u.uYaw.value = this.st.yaw;
  }
  // 쿵돌이에게 밟히면: 뒤로 벌렁 누운 채 부침개가 됐다가, 풍선처럼 볼록 되살아난다 (정점 셰이더의 uDef로 누른다)
  _flat(al) {
    const f = this.fl, k = f.p + (f.k - f.p) * al, us = [this.mat.userData.u, this.armMat.userData.u]; if (!k) { if (this._fl) { this._fl = false; this.mesh.userData.depthMat = null; for (const u of us) { u.uDef.value.identity(); u.uOff.value.set(0, 0, 0); } } return; } this._fl = true; this.mesh.userData.depthMat = this.mat.userData.depth;
    const q = clamp(k, 0, 1), sy = k > 0 ? 1 - 0.875 * q : 1 - k * 0.55, sx = k > 0 ? 1 + 0.34 * q : 1 + k * 0.28, h = this.st.yaw, ax = _v.set(Math.cos(h), 0, -Math.sin(h)); _m.makeScale(sx, sy, sx).multiply(_m2.makeRotationAxis(ax, -Math.PI / 2 * Math.min(1, q * 1.15)));
    for (const u of us) { u.uDef.value.setFromMatrix4(_m); u.uDefO.value.set(f.x, f.y, f.z); u.uOff.value.set(Math.sin(h) * 0.86 * q, f.up * q + 0.045 * q + 0.30 * sy * q, Math.cos(h) * 0.86 * q); }
  }
  _arm(a, al) {
    const P = this._p ||= Array.from({ length: NODES }, () => V()); for (let i = 0; i < NODES; i++) P[i].copy(a.pn[i]).lerp(a.n[i], al); P[0].copy(a.psh).lerp(a.sh, al);
    const pos = a.geo.attributes.position.array, nor = a.geo.attributes.normal.array, th = a.pThick + (a.thick - a.pThick) * al; const at = (u, out) => { const f = u * (NODES - 1), i = Math.min(NODES - 2, Math.floor(f)), t = f - i, p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(NODES - 1, i + 2)], t2 = t * t, t3 = t2 * t; for (const k of ['x', 'y', 'z']) out[k] = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3); return out; };
    const C = this._c ||= Array.from({ length: SEGS + 1 }, () => V()), R = this._r ||= new Float32Array(SEGS + 1);
    // 끝쪽 30%는 손: 주먹 같은 벙어리장갑
    let len = 0; for (let i = 0; i < NODES - 1; i++) len += P[i].distanceTo(P[i + 1]); const press = a.pp + (a.press - a.pp) * al, hand = 0.105 * (1 + 0.24 * press), hu = Math.min(0.4, 0.105 * 2.0 * (1 - 0.42 * press) / len); // 잡은 손은 물건에 눌려 납작하게 퍼진다
    for (let j = 0; j <= SEGS; j++) { const wrist = SEGS - 11; let u, r; if (j <= wrist) { u = j / wrist * (1 - hu); const q = j / wrist; r = (0.078 + 0.04 * Math.pow(1 - q, 5) + 0.014 * (1 - q)) * th; r += (0.068 - r) * Math.max(0, q - 0.86) * 3 * (1 - th) * 0; } else { const q = (j - wrist) / 11, an = q * Math.PI; u = 1 - hu + hu * (1 - Math.cos(an)) / 2; const rr = Math.sin(an) * hand * 1.02; r = Math.max(rr, q < 0.5 ? 0.078 * th : 0.0004); } at(u, C[j]); R[j] = r; }
    let n0 = _v.set(0, 0, 1); const nrm = V(), bin = V(), tan = V(); let k = 0;
    for (let j = 0; j <= SEGS; j++) {
      tan.subVectors(C[Math.min(SEGS, j + 1)], C[Math.max(0, j - 1)]); if (tan.lengthSq() < 1e-10) tan.set(0, -1, 0); tan.normalize(); nrm.copy(n0).addScaledVector(tan, -n0.dot(tan)); if (nrm.lengthSq() < 1e-4) nrm.set(1, 0, 0).addScaledVector(tan, -tan.x); nrm.normalize(); bin.crossVectors(tan, nrm); n0 = _v.copy(nrm);
      const dr = (R[Math.min(SEGS, j + 1)] - R[Math.max(0, j - 1)]) / Math.max(1e-4, C[Math.min(SEGS, j + 1)].distanceTo(C[Math.max(0, j - 1)])), sl = clamp(-dr, -4, 4), il = 1 / Math.hypot(1, sl);
      for (let i = 0; i <= RING; i++) { const t = i / RING * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = nrm.x * c + bin.x * s, ny = nrm.y * c + bin.y * s, nz = nrm.z * c + bin.z * s; pos[k] = C[j].x + nx * R[j]; pos[k + 1] = C[j].y + ny * R[j]; pos[k + 2] = C[j].z + nz * R[j]; nor[k] = (nx + tan.x * sl) * il; nor[k + 1] = (ny + tan.y * sl) * il; nor[k + 2] = (nz + tan.z * sl) * il; k += 3; }
    }
    // 어깨: 팔 뿌리의 법선을 몸통 쪽으로 눕혀 이음매가 보이지 않게 녹인다
    { const ax = _v2.set(a.side, 0, 0).applyQuaternion(_q.copy(this.prev[1].q).slerp(this.cur[1].q, al)), cx = C[0].x - ax.x * 0.19, cy = C[0].y - ax.y * 0.19, cz = C[0].z - ax.z * 0.19; let d = 0; for (let j = 0; j <= SEGS; j++) { if (j) d += C[j].distanceTo(C[j - 1]); const t = clamp((d - 0.10) / 0.17, 0, 1), w = 1 - t * t * (3 - 2 * t); if (w <= 0) break; for (let i = 0; i <= RING; i++) { const q = (j * (RING + 1) + i) * 3; let bx = pos[q] - cx, by = pos[q + 1] - cy, bz = pos[q + 2] - cz; const l = Math.hypot(bx, by, bz) || 1; let nx = nor[q] * (1 - w) + bx / l * w, ny = nor[q + 1] * (1 - w) + by / l * w, nz = nor[q + 2] * (1 - w) + bz / l * w; const m = Math.hypot(nx, ny, nz) || 1; nor[q] = nx / m; nor[q + 1] = ny / m; nor[q + 2] = nz / m; } } }
    a.geo.attributes.position.needsUpdate = true; a.geo.attributes.normal.needsUpdate = true;
  }
  // 뼈에 붙은 것들(멜빵)이 쓰는 행렬: 쉬는 자세 좌표 → 세상
  boneMat(i, al, M) { const a = this.prev[i], b = this.cur[i], r = REST[i]; _v.copy(a.p).lerp(b.p, al); _q.copy(a.q).slerp(b.q, al); _v2.copy(a.s).lerp(b.s, al); return M.compose(_v, _q, _v2).multiply(_m2.makeTranslation(-r[0], -r[1], -r[2])); }
  equip(tool) { this.tool?.dispose(); this.tool = tool; this._hatGhost(); }
  // 모자도 실루엣에 넣는다. 행렬은 진짜 모자 것을 그대로 쓴다
  _hatGhost() { for (const m of this.hatGh || []) { m.removeFromParent(); } this.hatGh = []; const H = this.tool?.hat; if (!H) return; this.gm.forEach((g, k) => { for (const h of H.m) { const m = new T.Mesh(h.geometry, g.hat); m.matrix = h.matrix; m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 2 + k * 0.1; this.group.add(m); this.hatGh.push(m); } }); }
  headPos(al, out) { out.copy(this.prev[2].p).lerp(this.cur[2].p, al); out.y += 0.62; return out; }
  dispose() { this.equip(null); this.scene.remove(this.group); this.mesh.skeleton.dispose(); for (const a of this.arms) a.geo.dispose(); for (const m of [this.mat, this.armMat, ...this.gm.flatMap((g) => Object.values(g))]) { m.userData.depth?.dispose(); m.dispose(); } }
}
void _e;
