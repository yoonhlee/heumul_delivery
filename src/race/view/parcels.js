// 머리에 인 물건 여섯 가지를 한꺼번에 그린다. 저마다 다른 물건에 저마다 다른 낱말이 붙는다.
// 가까운 몇은 원래 모양 그대로, 먼 것은 점을 솎은 모양으로.
import * as T from '../../../vendor/three.module.js';
import { cargoShape } from '../../view/cargoShapes.js';
import { cargoMaterial, glassMaterial, NSEED } from '../../view/materials.js';
import { nearify, nearVert, nearOn, meAt } from './kit.js';
import { mk } from '../../view/materials.js';

const V = (...a) => new T.Vector3(...a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), CAP = 24, WI = { heavy: 0, floaty: 1, slippery: 2, fragile: 3, flopping: 4, bouncy: 5 };
// k: 줄인 크기, at: 머리에 닿는 자리(모양 좌표), c: 굴러다닐 때의 가운데, lay: 눕는 물건
export const FIT = { giraffe: { k: 0.29, at: [0, 0, -0.05], c: [0, 2.2, 0.05], lay: 1 }, cake: { k: 0.42, at: [0, 0, 0], c: [0, 0.95, 0] }, sloth: { k: 0.41, at: [0, 0.02, 0.1], c: [0, 1.0, 0.1], back: 1 }, fridge: { k: 0.43, at: [0, 0, -0.06], c: [0, 1.13, -0.06] }, fish: { k: 0.42, at: [0, 0.03, -0.2], c: [0, 0.6, -0.2] }, glass: { k: 0.43, at: [0, 0, 0], c: [0, 1.05, 0] } };

function flat(shape) { // 문짝까지 한 덩어리로
  const L = [shape.geo, ...(shape.doors || [])], P = [], N = [], C = [], M = [], I = []; for (const g of L) { const b = P.length / 3, p = g.attributes; P.push(...p.position.array); N.push(...p.normal.array); C.push(...p.color.array); M.push(...p.mid.array); for (const i of g.index.array) I.push(i + b); } return { P, N, C, M, I };
}
function eyes(shape) { const P = [], N = [], C = [], M = [], I = []; for (const e of shape.eyes) { const p = e.geo.attributes, b = P.length / 3, B = new T.Matrix4().compose(V(...e.at), new T.Quaternion(), e.s ? V(...e.s) : V(1, 1, 1)).premultiply(shape.bones[e.bone]), n = new T.Matrix3().getNormalMatrix(B), v = V(); for (let i = 0; i < p.position.count; i++) { v.fromBufferAttribute(p.position, i).applyMatrix4(B); P.push(v.x, v.y, v.z); v.fromBufferAttribute(p.normal, i).applyMatrix3(n).normalize(); N.push(v.x, v.y, v.z); C.push(p.color.getX(i), p.color.getY(i), p.color.getZ(i)); M.push(p.mid.getX(i)); } if (e.geo.index) for (const i of e.geo.index.array) I.push(i + b); else for (let i = 0; i < p.position.count; i++) I.push(i + b); } return I.length ? { P, N, C, M, I } : null; }
// 점 솎기: 작은 칸마다 한 점만 남긴다. 색과 면 방향이 다르면 따로 둔다
function thin(s, h) {
  const map = new Map(), P = [], N = [], C = [], M = [], W = [], to = new Int32Array(s.P.length / 3), q = (x) => Math.round(x / h); for (let i = 0; i < to.length; i++) { const a = i * 3, n = [s.N[a], s.N[a + 1], s.N[a + 2]], ax = Math.abs(n[0]) > Math.abs(n[1]) && Math.abs(n[0]) > Math.abs(n[2]) ? 0 : Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2, k = `${q(s.P[a])},${q(s.P[a + 1])},${q(s.P[a + 2])},${ax}${n[ax] > 0 ? '+' : '-'},${(s.C[a] * 6) | 0}${(s.C[a + 1] * 6) | 0}${(s.C[a + 2] * 6) | 0},${s.M[i] < 0 ? 1 : 0}`; let j = map.get(k); if (j === undefined) { j = W.length; map.set(k, j); W.push(0); P.push(0, 0, 0); N.push(0, 0, 0); C.push(0, 0, 0); M.push(0); } to[i] = j; W[j]++; for (let d = 0; d < 3; d++) { P[j * 3 + d] += s.P[a + d]; N[j * 3 + d] += s.N[a + d]; C[j * 3 + d] += s.C[a + d]; } M[j] += s.M[i]; }
  for (let j = 0; j < W.length; j++) { const l = Math.hypot(N[j * 3], N[j * 3 + 1], N[j * 3 + 2]) || 1; for (let d = 0; d < 3; d++) { P[j * 3 + d] /= W[j]; C[j * 3 + d] /= W[j]; N[j * 3 + d] /= l; } M[j] /= W[j]; } const I = [], seen = new Set(); for (let t = 0; t < s.I.length; t += 3) { const a = to[s.I[t]], b = to[s.I[t + 1]], c = to[s.I[t + 2]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); I.push(a, b, c); } return { P, N, C, M, I };
}
const VERT = /* glsl */`${nearVert}
attribute vec3 color; attribute float mid; attribute vec4 iP, iQ, iB, iW; varying vec3 vP, vN, vC, vO; varying float vM; flat varying vec4 vE; flat varying vec2 vE2; uniform float uTime; uniform vec4 uC; // uC: 물건 한가운데와 높이
vec3 rq(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){ vO = position; vC = color; vM = mid; float s = iW.z, k = clamp((s - 0.3) / 1.5, 0.0, 1.0), w = iW.y, ph = iB.w * 1.7; vE = vec4(0.0); vE2 = vec2(0.0, iB.z); vec3 p = position, n = normal; float y = position.y / uC.w;
  if (s > 0.02) {
    if (w < 0.5) { vE.z = 0.35 + 0.65 * k; p.xz = uC.xz + (p.xz - uC.xz) * (1.0 + 0.07 * s * (1.0 - y)); p.y *= 1.0 - 0.04 * s; } // 무거운: 쇳덩이가 되어 내려앉는다
    else if (w < 1.5) { vE.y = 0.5 + 0.7 * k; vec3 d = p - uC.xyz; p += normal * 0.055 * s * uC.w * 0.5 + d * 0.03 * s; p.y += (0.05 * s + 0.03 * s * sin(uTime * 2.6 + ph)) * uC.w; } // 둥둥: 부풀어 둥실거린다
    else if (w < 2.5) { vE.x = 0.55 + 0.45 * k; p.x += 0.03 * s * uC.w * sin(uTime * 3.1 + ph) * y; }
    else if (w < 3.5) { vE.w = 0.55 + 0.45 * k; vE2.y = max(vE2.y, 0.22 + 0.30 * k); p += 0.006 * s * uC.w * vec3(sin(uTime * 63.0 + ph), sin(uTime * 57.0), sin(uTime * 71.0 + ph)) * y; }
    else if (w < 4.5) { float b = 0.07 * s * sin(uTime * 13.0 + ph) ; p.x += b * uC.w * (y - 0.25) * (y - 0.25) * 2.4; p.y += 0.035 * s * uC.w * abs(sin(uTime * 13.0 + ph)); }
    else { vE2.x = 0.35 + 0.45 * k; float e = (0.03 + 0.035 * s) * sin(uTime * 9.5 + ph); p.xz = uC.xz + (p.xz - uC.xz) * (1.0 + e); p.y *= 1.0 - e * 1.5; } }
  p.y *= iW.x; p.xz *= 1.0 + (1.0 - iW.x) * 0.42; p *= iP.w; float h = max(p.y, 0.0); vec2 b = iB.xy * h; p.xz += b * h * 0.9; p.y -= dot(b, b) * 0.45; n = normalize(n * vec3(iW.x, 1.0, iW.x) - vec3(0.0, dot(n.xz, iB.xy) * h * 1.6, 0.0));
  p = rq(iQ, p) + iP.xyz; vNk = uNearOn > 0.5 ? nearK(iP.xyz, 3.1, 1.3, 0.12) * (1.0 - iW.w) : 1.0; vP = p; vN = rq(iQ, n); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const NEAR = 4;

export const NOUNS = Object.keys(FIT);
export class Parcels {
  constructor(scene, stage) {
    this.g = new T.Group(); this.sets = {}; this.stats = []; for (const id of NOUNS) this.sets[id] = this._set(id, stage); this.list = Array.from({ length: CAP + 6 }, () => ({ p: V(), q: new T.Quaternion(), s: 1, bx: 0, bz: 0, cr: 0, w: 0, d: 0, sq: 1, wi: 0, ws: 0, f: null })); this.n = 0; scene.add(this.g);
  }
  _set(id, stage) {
    const sh = cargoShape(id), f = FIT[id], full = flat(sh), far = thin(full, 0.085), ey = eyes(sh); let y0 = 1e9, y1 = -1e9; for (let i = 1; i < full.P.length; i += 3) { y0 = Math.min(y0, full.P[i]); y1 = Math.max(y1, full.P[i]); }
    const uC = { value: new T.Vector4(f.c[0], f.c[1], f.c[2], y1 - Math.min(0, y0)) }, mat = sh.glass ? glassMaterial(stage.refr.texture) : cargoMaterial({ inner: sh.inner, kind: sh.kind }), u = mat.userData.u; seeds(full, sh).forEach((s, i) => u.uSeed.value[i].copy(s));
    const conv = (m) => { m.vertexShader = VERT; m.fragmentShader = nearify(m.fragmentShader, 'obj').replace('uniform float uCrack, uWet, uGlow, uIron, uFrag, uPuff, uJel, uFlash;', 'flat varying vec4 vE; flat varying vec2 vE2; uniform float uGlow, uFlash;').replace(/\buCrack\b/g, 'vE2.y').replace(/\buWet\b/g, 'vE.x').replace(/\buPuff\b/g, 'vE.y').replace(/\buIron\b/g, 'vE.z').replace(/\buFrag\b/g, 'vE.w').replace(/\buJel\b/g, 'vE2.x'); m.uniforms.uC = uC; m.uniforms.uNearOn = nearOn; m.uniforms.uMe = meAt; if (!m.transparent) m.alphaToCoverage = true; m.defines = { ...m.defines }; delete m.defines.WOB; delete m.defines.DQ; m.needsUpdate = true; return m; }; conv(mat); mat.userData.depth?.dispose();
    const dep = mk({ uniforms: { uC, uNearOn: nearOn, uMe: meAt }, vertexShader: VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', colorWrite: false, side: T.DoubleSide }), eyeMat = ey ? conv(cargoMaterial({ eye: true })) : null;
    const mesh = (s, m, cap) => { const g = new T.InstancedBufferGeometry(), F = (n, x, c) => g.setAttribute(n, new T.Float32BufferAttribute(x, c)); F('position', s.P, 3); F('normal', s.N, 3); F('color', s.C, 3); F('mid', s.M, 1); g.setIndex(s.I); const A = ['iP', 'iQ', 'iB', 'iW'].map((n) => { const b = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4); b.setUsage(T.DynamicDrawUsage); g.setAttribute(n, b); return b; }); g.instanceCount = 0; g.boundingSphere = new T.Sphere(V(), 1e5); const M = new T.Mesh(g, m); M.frustumCulled = false; M.visible = false; M.userData.depthMat = dep; M.userData.A = A; M.name = 'parcel_' + id; this.g.add(M); return M; };
    const o = { id, f, glass: !!sh.glass, near: mesh(full, mat, NEAR), far: mesh(far, mat, CAP), eye: ey ? mesh(ey, eyeMat, CAP) : null, mat, eyeMat, dep, N: [0, 0, 0] }; if (sh.glass) o.near.renderOrder = o.far.renderOrder = 20; this.stats.push(id + ':' + (full.I.length / 3000 | 0) + 'k/' + (far.I.length / 3000).toFixed(1) + 'k'); return o;
  }
  begin() { this.n = 0; }
  // noun: 물건, p: 머리에 닿는 자리(이고 있을 때) 또는 물건의 한가운데(굴러다닐 때), o.w/o.ws: 낱말 번호와 세기
  put(noun, p, q, o) { if (this.n >= this.list.length) return; const e = this.list[this.n++], f = FIT[noun], c = _v, u = o.loose || 0; e.set = this.sets[noun]; c.set(f.at[0] + (f.c[0] - f.at[0]) * u, f.at[1] + (f.c[1] - f.at[1]) * u, f.at[2] + (f.c[2] - f.at[2]) * u).multiplyScalar(-f.k * (o.s ?? 1)); e.q.copy(q); if (f.back) e.q.multiply(_qb); /* 나무늘보는 업힌 아이처럼 뒤를 돌아본다 */ if (f.lay && u > 0) e.q.multiply(_q.setFromAxisAngle(_x, Math.PI / 2 * u)); e.p.copy(p).add(c.applyQuaternion(e.q)); e.s = f.k * (o.s ?? 1); e.bx = (o.bx || 0) * (f.back ? -1 : 1); e.bz = (o.bz || 0) * (f.back ? -1 : 1); e.cr = o.crack || 0; e.w = o.id || 0; e.sq = o.sq ?? 1; e.wi = o.w ?? 0; e.ws = o.ws ?? 0; e.hd = o.hide ?? 0; }
  end(eye) {
    const L = this.list, S = this.order ||= []; S.length = this.n; for (let i = 0; i < this.n; i++) { S[i] = L[i]; L[i].d = L[i].p.distanceToSquared(eye); } S.sort((a, b) => a.d - b.d); for (const id of NOUNS) this.sets[id].N.fill(0);
    const w = (o, m, j, e) => { const [A, B, C, D] = m.userData.A, i = o.N[j]++; A.setXYZW(i, e.p.x, e.p.y, e.p.z, e.s); B.setXYZW(i, e.q.x, e.q.y, e.q.z, e.q.w); C.setXYZW(i, e.bx, e.bz, e.cr, e.w); D.setXYZW(i, e.sq, e.wi, e.ws, e.hd); }; S.forEach((e, i) => { const o = e.set; if (i < NEAR && e.d < 170) w(o, o.near, 0, e); else if (o.N[1] < CAP) w(o, o.far, 1, e); if (o.eye && e.d < 3000 && o.N[2] < CAP) w(o, o.eye, 2, e); }); const C = this.casters = [], G = this.glass = []; for (const id of NOUNS) { const o = this.sets[id]; [o.near, o.far, o.eye].forEach((m, j) => { if (!m) return; m.geometry.instanceCount = o.N[j]; m.visible = o.N[j] > 0; if (m.visible) { for (const a of m.userData.A) a.needsUpdate = true; if (j < 2) { C.push(m); if (o.glass) G.push(m); } } }); }
  }
  dispose() { this.g.removeFromParent(); for (const id of NOUNS) { const o = this.sets[id]; for (const m of [o.near, o.far, o.eye]) m?.geometry.dispose(); o.mat.dispose(); o.eyeMat?.dispose(); o.dep.dispose(); } }
}
const _v = V(), _q = new T.Quaternion(), _x = V(1, 0, 0), _qb = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI);
function seeds(s, sh) { const out = [sh.face.clone()], n = s.P.length / 3, d = new Float32Array(n).fill(1e9); let r = 13; for (let k = 0; k < NSEED - 1; k++) { const c = out[out.length - 1]; let b = 0, bd = -1; for (let i = 0; i < n; i += 5) { const q = (s.P[i * 3] - c.x) ** 2 + (s.P[i * 3 + 1] - c.y) ** 2 + (s.P[i * 3 + 2] - c.z) ** 2; if (q < d[i]) d[i] = q; r = (r * 16807) % 2147483647; const w = d[i] * (0.55 + 0.45 * r / 2147483647); if (w > bd) { bd = w; b = i; } } out.push(V(s.P[b * 3], s.P[b * 3 + 1], s.P[b * 3 + 2])); } return out; }
