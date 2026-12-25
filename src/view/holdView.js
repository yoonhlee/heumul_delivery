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
  float w = fwidth(d) + 1e-4, body = smoothstep(w, -w, d), edge = smoothstep(w, -w, d - 0.075), tr = smoothstep(0.35, 0.25, abs(fract(p.y * 7.0) - 0.5) * 1.6) * body; vec3 c = mix(vec3(0.045, 0.022, 0.015), uCol * (0.90 + 0.10 * tr) * mix(0.86, 1.10, on), body); // 번갈아 딛는 느낌은 밝기와 크기로만. 흐려지지는 않는다
  float a = edge * uK * mix(0.86, 1.0, on); if (a < 0.01) discard; gl_FragColor = vec4(c, a); }`;
const MINT = new T.Color('#7af0a8'), CREAM = new T.Color('#fff1cf'), ORANGE = new T.Color('#ff9a2e'), RED = new T.Color('#ff4a36');

export class HoldView {
  constructor(scene, game) {
    this.g = new T.Group(); this.scene = scene; scene.add(this.g); this.P = game.players.map((p) => {
      const mat = (f, pull, flip = 1) => mk({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uK: { value: 0 }, uFlip: { value: flip }, uTime: U.uTime, uCol: { value: new T.Color() }, uHot: { value: 0 }, uPull: { value: pull } }, vertexShader: VERT, fragmentShader: f });
      const quad = (w, h, m, ro) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), m); o.frustumCulled = false; o.renderOrder = ro; o.visible = false; this.g.add(o); return o; };
      const hands = [1, -1].map((s) => ({ m: quad(0.36, 0.36, mat(HAND, 0.10, s), 21), p: V(), n: V(0, 0, 1), pp: V(), pn: V(0, 0, 1) }));
      return { idx: p.idx, hands, foot: { m: quad(0.92, 0.80, mat(FOOT, 0.05), 5), p: V(), n: V(0, 1, 0), k: 0, pk: 0, x: 0, z: 0 }, k: 0, pk: 0, bad: 0, first: true };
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
      // 발자국: 기운 쪽. 내 쪽으로 넘어오는 것은 가슴이 받치니 표시하지 않는다
      const F = S.foot; F.pk = F.k; let want = 0; if (p?.grips && play && !game.dragging && p.grounded) { const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), f = Math.max(0, L.x * fx + L.z * fz) * (game.holders > 1 ? 0.3 : 1), s = L.x * fz - L.z * fx, m = Math.hypot(f, s); if (m > 0.02) { const j = F.k < 0.02 ? 1 : 0.16; F.x += ((fx * f + fz * s) / m - F.x) * j; F.z += ((fz * f - fx * s) / m - F.z) * j; } want = sst(0.24, 0.5, m) * (0.62 + 0.38 * sst(0.4, 0.8, m)); F.hot = sst(0.5, 0.85, m); F.yaw = p.yaw;
        const l = Math.hypot(F.x, F.z) || 1, r = 0.72, X = p.pos.x + F.x / l * r, Z = p.pos.z + F.z / l * r, h = ground(X, p.pos.y - 0.35, Z); if (h) { F.p.set(X, h.y + 0.015, Z); F.n.lerp(_n.set(h.n.x, h.n.y, h.n.z), 0.4).normalize(); } else want = 0; }
      F.k += (want - F.k) * 0.18; if (F.k < 0.004) F.k = 0; void dt;
    }
  }
  render(al, time, on = true) {
    this.g.visible = on; if (!on) return; for (const S of this.P) {
      const k = S.pk + (S.k - S.pk) * al; S.hands.forEach((h, i) => { const m = h.m; m.visible = k > 0.01; if (!m.visible) return; const u = m.material.uniforms; _n.copy(h.pn).lerp(h.n, al).normalize(); _y.copy(UP).addScaledVector(_n, -_n.y); if (_y.lengthSq() < 0.02) _y.copy(_z); _y.normalize(); _x.crossVectors(_y, _n); m.matrixAutoUpdate = false; const s = 1 + 0.07 * Math.sin(time * 6 + i * 0.4); m.matrix.makeBasis(_x, _y, _n).scale(_a.set(s, s, 1)).setPosition(_b.copy(h.pp).lerp(h.p, al)); m.matrixWorldNeedsUpdate = true; u.uK.value = k * 0.94; u.uCol.value.copy(MINT).lerp(ORANGE, S.bad); });
      const F = S.foot, fk = F.pk + (F.k - F.pk) * al; F.m.visible = fk > 0.01; if (F.m.visible) { const u = F.m.material.uniforms; _n.copy(F.n); _y.set(Math.sin(F.yaw), 0, Math.cos(F.yaw)).addScaledVector(_n, -(Math.sin(F.yaw) * _n.x + Math.cos(F.yaw) * _n.z)).normalize(); _x.crossVectors(_y, _n).normalize(); F.m.matrixAutoUpdate = false; F.m.matrix.makeBasis(_x, _y, _n).setPosition(F.p); F.m.matrixWorldNeedsUpdate = true; u.uK.value = fk; u.uCol.value.copy(CREAM).lerp(ORANGE, clamp(F.hot * 2, 0, 1)).lerp(RED, clamp(F.hot * 2 - 1, 0, 1)); }
    }
  }
  dispose() { this.scene.remove(this.g); this.g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
