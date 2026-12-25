// 잡기의 판단 세 가지를 세상 안에 그려 준다: 어디를 잡나(물건 위 손자국), 어디로 받치나(바닥 발자국).
// 손힘은 화면 글자 쪽(ui.js)의 주먹 고리가 맡는다.
import * as T from '../../vendor/three.module.js';
import { U } from './glsl.js';
import { mk } from './materials.js';

const V = (...a) => new T.Vector3(...a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const _a = V(), _b = V(), _n = V(), _x = V(), _y = V(), _z = V(0, 0, 1), UP = V(0, 1, 0);
// 겉면에 파묻히지 않게 보는 쪽으로 조금 당겨 그린다. 사람 뒤에 있으면 그대로 가려진다
const VERT = 'varying vec2 q; uniform float uPull; void main(){ q = uv * 2.0 - 1.0; vec4 v = modelViewMatrix * vec4(position, 1.0); v.xyz -= normalize(v.xyz) * uPull; gl_Position = projectionMatrix * v; }';
const SDF = `varying vec2 q; uniform float uK, uFlip, uTime, uHot; uniform vec3 uCol;
  float box(vec2 p, vec2 b, float r){ vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
  float sm(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
  float ell(vec2 p, vec2 r){ float k = length(p / r); return (k - 1.0) * min(r.x, r.y); }`;
const HAND = SDF + `void main(){ vec2 p = vec2(q.x * uFlip, q.y); float d = sm(box(p - vec2(0.06, 0.10), vec2(0.40, 0.50), 0.36), ell(mat2(0.80, -0.60, 0.60, 0.80) * (p - vec2(-0.45, -0.10)), vec2(0.17, 0.33)), 0.16); d = min(d, box(p - vec2(0.06, -0.60), vec2(0.34, 0.12), 0.08));
  float w = fwidth(d) + 1e-4, body = smoothstep(w, -w, d), edge = smoothstep(w, -w, d - 0.10), gap = smoothstep(0.02 + w, 0.02 - w, abs(p.y + 0.44)) * step(abs(p.x - 0.06), 0.36); vec3 c = mix(vec3(0.045, 0.022, 0.015), uCol, body * (1.0 - gap)); c += body * 0.10 * smoothstep(0.5, -0.2, length(p - vec2(-0.05, 0.32)));
  float a = edge * uK; if (a < 0.01) discard; gl_FragColor = vec4(c, a); }`;
const FOOT = SDF + `float sole(vec2 p){ return sm(ell(p - vec2(0.0, 0.26), vec2(0.21, 0.32)), ell(p - vec2(0.0, -0.34), vec2(0.17, 0.22)), 0.20); }
  void main(){ float s = q.x < 0.0 ? -1.0 : 1.0, ph = fract(uTime * 1.5), on = s * uFlip > 0.0 ? smoothstep(0.0, 0.10, ph) * smoothstep(1.0, 0.80, ph) : smoothstep(0.32, 0.42, ph) * smoothstep(1.0, 0.80, ph); vec2 p = vec2(q.x - s * 0.40, q.y - (s * uFlip > 0.0 ? -0.10 : 0.10)); float d = sole(p * mix(1.08, 1.0, on));
  float w = fwidth(d) + 1e-4, body = smoothstep(w, -w, d), edge = smoothstep(w, -w, d - 0.125), tr = smoothstep(0.35, 0.25, abs(fract(p.y * 7.0) - 0.5) * 1.6) * body; vec3 c = mix(vec3(0.045, 0.022, 0.015), uCol * (0.90 + 0.10 * tr) * mix(0.86, 1.10, on), body); // 번갈아 딛는 느낌은 밝기와 크기로만. 흐려지지는 않는다
  float a = edge * uK * mix(0.86, 1.0, on); if (a < 0.01) discard; gl_FragColor = vec4(c, a); }`;
const MINT = new T.Color('#7af0a8'), YELLOW = new T.Color('#ffd62e'), ORANGE = new T.Color('#ff9a2e'), RED = new T.Color('#ff4a36');

export class HoldView {
  constructor(scene, game) {
    this.g = new T.Group(); this.scene = scene; scene.add(this.g); this.P = game.players.map((p) => {
      const mat = (f, pull, flip = 1) => mk({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uK: { value: 0 }, uFlip: { value: flip }, uTime: U.uTime, uCol: { value: new T.Color() }, uHot: { value: 0 }, uPull: { value: pull } }, vertexShader: VERT, fragmentShader: f });
      const quad = (w, h, m, ro) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), m); o.frustumCulled = false; o.renderOrder = ro; o.visible = false; this.g.add(o); return o; };
      const hands = [1, -1].map((s) => ({ m: quad(0.36, 0.36, mat(HAND, 0.10, -s), 21), b: (() => { const m = mat(HAND, 0.10, -s); m.depthFunc = T.GreaterDepth; return quad(0.36, 0.36, m, 22); })(), p: V(), n: V(0, 0, 1), pp: V(), pn: V(0, 0, 1) }));
      return { idx: p.idx, hands, foot: { s: [0, 1, 2].map(() => ({ m: quad(0.96, 0.84, mat(FOOT, 0.05), 5), p: V(), n: V(0, 1, 0), k: 0, pk: 0, yaw: 0, dx: 0, dz: 0, hot: 0, hit: 0 })), cur: null, t: 0, x: 0, z: 0, hot: 0, on: false, blocked: false }, k: 0, pk: 0, bad: 0, first: true };
    });
  }
  // 지금 잡으면 치우치는 쪽과 크기 (-1 왼쪽 … 1 오른쪽). 잡을 수 없으면 null
  near(i) { const S = this.P.find((q) => q.idx === i); return S?.pv ? S.side : null; }
  // 물리 한 틱마다
  tick(game, dt, ground) {
    const L = game.lean, play = game.phase === 'carry';
    for (const S of this.P) {
      const p = game.players.find((q) => q.idx === S.idx); S.pk = S.k; for (const h of S.hands) { h.pp.copy(h.p); h.pn.copy(h.n); }
      const pv = p && play ? game.previewGrip(p) : null; S.pv = !!pv; S.side = pv ? clamp(pv.off * 1.6, 0, 1) * pv.sign : 0; S.k += ((pv ? (p.numb || p.power < 0.12 ? 0.32 : 1) : 0) - S.k) * (pv ? 0.22 : 0.4); if (S.k < 0.004) S.k = 0;
      if (pv) { const j = S.pk < 0.02 ? 1 : 0.4; S.hands.forEach((h, i) => { h.p.lerp(_a.copy(pv.pts[i].p), j); h.n.lerp(_b.copy(pv.pts[i].n), j).normalize(); if (j === 1) { h.pp.copy(h.p); h.pn.copy(h.n); } }); S.bad += (clamp(pv.off * 1.6, 0, 1) - S.bad) * (j === 1 ? 1 : 0.3); }
      this.feet(S.foot, game, p, play, dt, ground);
    }
  }
  // 발자국: 기우는 쪽에 한 발짝 앞서 찍히고, 찍힌 자리에 머문다. 밟으면 톡 사라지고 다음 발자국이 나온다.
  // 내 쪽으로 넘어오는 것은 가슴이 받치니 표시하지 않는다. 그쪽이 벽이면 찍지 않고 blocked로 알린다
  feet(F, game, p, play, dt, ground) {
    const L = game.lean; let want = 0, X = 0, Z = 0; F.t += dt; for (const s of F.s) s.pk = s.k; if (p?.grips && play && !game.dragging && p.grounded) {
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), f = Math.max(0, L.x * fx + L.z * fz) * (game.holders > 1 ? 0.3 : 1), s = L.x * fz - L.z * fx, m = Math.hypot(f, s);
      if (m > 0.02) { const j = F.on ? 0.16 : 1; F.x += ((fx * f + fz * s) / m - F.x) * j; F.z += ((fz * f - fx * s) / m - F.z) * j; } want = sst(F.on ? 0.17 : 0.26, 0.42, m); F.hot = sst(0.5, 0.85, m);
    }
    const c = F.cur; if (want > 0.02) {
      const l = Math.hypot(F.x, F.z) || 1, dx = F.x / l, dz = F.z / l; X = p.pos.x + (p.vel.x - p.groundVel.x) * 0.34 + dx * 0.74; Z = p.pos.z + (p.vel.z - p.groundVel.z) * 0.34 + dz * 0.74;
      if (c && !c.hit && Math.hypot(p.pos.x - c.p.x, p.pos.z - c.p.z) < 0.33) { c.hit = 1; F.cur = null; F.t = 0.3; }
      else if (!F.on || !c && F.t > 0.42 || c && (dx * c.dx + dz * c.dz < 0.45 || F.t > 0.6 && Math.hypot(X - c.p.x, Z - c.p.z) > 0.5)) {
        const wall = game.world.castRay(new game.R.Ray({ x: p.pos.x, y: p.pos.y - 0.2, z: p.pos.z }, { x: dx, y: 0, z: dz }), 0.95, true, game.R.QueryFilterFlags.EXCLUDE_DYNAMIC), h = wall ? null : ground(X, p.pos.y - 0.35, Z); F.blocked = !h || Math.abs(h.y - (p.pos.y - 0.9)) > 0.5;
        F.cur = null; F.t = 0; if (!F.blocked) { const n = F.s.reduce((a, b) => (b.k < a.k ? b : a)); n.p.set(X, h.y + 0.015, Z); n.n.set(h.n.x, h.n.y, h.n.z).normalize(); n.yaw = p.yaw; n.dx = dx; n.dz = dz; n.k = n.pk = 0; n.hit = 0; F.cur = n; }
      } F.on = true;
    } else { F.on = false; F.cur = null; F.blocked = false; }
    for (const s of F.s) { const on = s === F.cur; s.k += ((on ? want : 0) - s.k) * (on ? 0.3 : 0.16); if (s.k < 0.01) s.k = 0; if (on) s.hot = F.hot; }
  }
  // 기우는 쪽이 벽이라 받치러 갈 수 없나
  blocked(i) { return !!this.P.find((q) => q.idx === i)?.foot.blocked; }
  render(al, time, on = true) {
    this.g.visible = on; if (!on) return; for (const S of this.P) {
      const k = S.pk + (S.k - S.pk) * al; S.hands.forEach((h, i) => { const m = h.m; m.visible = k > 0.01; if (!m.visible) { h.b.visible = false; return; } const u = m.material.uniforms; _n.copy(h.pn).lerp(h.n, al).normalize(); _y.copy(UP).addScaledVector(_n, -_n.y); if (_y.lengthSq() < 0.02) _y.copy(_z); _y.normalize(); _x.crossVectors(_y, _n); m.matrixAutoUpdate = false; const s = 1 + 0.07 * Math.sin(time * 6 + i * 0.4); m.matrix.makeBasis(_x, _y, _n).scale(_a.set(s, s, 1)).setPosition(_b.copy(h.pp).lerp(h.p, al)); m.matrixWorldNeedsUpdate = true; u.uK.value = k * 0.94; u.uCol.value.copy(MINT).lerp(ORANGE, S.bad); /* 내 몸에 가린 자국은 몸 너머로 흐리게 비친다 */ h.b.visible = true; h.b.matrixAutoUpdate = false; h.b.matrix.copy(m.matrix); h.b.matrixWorldNeedsUpdate = true; h.b.material.uniforms.uK.value = k * 0.42; h.b.material.uniforms.uCol.value.copy(u.uCol.value); });
      for (const F of S.foot.s) { const fk = F.pk + (F.k - F.pk) * al; F.m.visible = fk > 0.01; if (!F.m.visible) continue; const u = F.m.material.uniforms; _n.copy(F.n); _y.set(Math.sin(F.yaw), 0, Math.cos(F.yaw)).addScaledVector(_n, -(Math.sin(F.yaw) * _n.x + Math.cos(F.yaw) * _n.z)).normalize(); _x.crossVectors(_y, _n).normalize(); const z = F.hit ? 1.28 - 0.28 * fk : 1; F.m.matrixAutoUpdate = false; F.m.matrix.makeBasis(_x, _y, _n).scale(_a.set(z, z, 1)).setPosition(F.p); F.m.matrixWorldNeedsUpdate = true; u.uK.value = Math.min(1, fk * 1.15); u.uCol.value.copy(F.hit ? MINT : YELLOW); if (!F.hit) u.uCol.value.lerp(ORANGE, clamp(F.hot * 2, 0, 1)).lerp(RED, clamp(F.hot * 2 - 1, 0, 1)); }
    }
  }
  dispose() { this.scene.remove(this.g); this.g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
