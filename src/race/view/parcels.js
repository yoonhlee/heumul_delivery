// 머리에 인 물건 스무 개를 한 번에 그린다. 가까운 셋은 원래 모양 그대로, 먼 것은 점을 솎은 모양으로.
import * as T from '../../../vendor/three.module.js';
import { cargoShape } from '../../view/cargoShapes.js';
import { cargoMaterial, glassMaterial, NSEED } from '../../view/materials.js';
import { nearify, nearVert, nearOn, meAt } from './kit.js';
import { mk } from '../../view/materials.js';

const V = (...a) => new T.Vector3(...a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), CAP = 30;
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
attribute vec3 color; attribute float mid; attribute vec4 iP, iQ, iB; varying vec3 vP, vN, vC, vO; varying float vM; flat varying float vCrk; uniform float uTime, uWob;
vec3 rq(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){ vO = position; vC = color; vM = mid; vCrk = iB.z; vec3 p = position * iP.w, n = normal; float h = max(p.y, 0.0); vec2 b = iB.xy * h; p.xz += b * h * 0.9; p.y -= dot(b, b) * 0.45; n = normalize(n - vec3(0.0, dot(n.xz, iB.xy) * h * 1.6, 0.0));
  if (uWob > 0.0) { float s = sin(uTime * 9.0 + iB.w) * uWob; p *= vec3(1.0 + s, 1.0 - s * 1.6, 1.0 + s); }
  p = rq(iQ, p) + iP.xyz; vNk = uNearOn > 0.5 ? nearK(iP.xyz, 3.1, 1.3, 0.12) : 1.0; vP = p; vN = rq(iQ, n); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;

export class Parcels {
  constructor(scene, stage, combo) {
    const sh = cargoShape(combo.noun.id), f = this.fit = FIT[combo.noun.id]; this.combo = combo; this.g = new T.Group(); this.isGlass = !!sh.glass; const full = flat(sh), far = thin(full, 0.085), ey = eyes(sh), k = clamp((combo.s - 0.5) / 2, 0, 1), a = combo.adj.id;
    const mat = sh.glass ? glassMaterial(stage.refr.texture) : cargoMaterial({ inner: sh.inner, kind: sh.kind }), u = this.u = mat.userData.u; seeds(full, sh).forEach((s, i) => u.uSeed.value[i].copy(s)); if (a === 'slippery') u.uWet.value = 0.55 + 0.45 * k; if (a === 'floaty') u.uPuff.value = 0.5 + 0.7 * k; if (a === 'heavy') u.uIron.value = 0.4 + 0.6 * k; if (a === 'fragile') u.uFrag.value = 0.55 + 0.45 * k; if (a === 'bouncy') u.uJel.value = 0.4 + 0.45 * k;
    this.wob = { value: a === 'bouncy' ? 0.012 + 0.012 * k : 0 }; const conv = (m) => { m.vertexShader = VERT; m.fragmentShader = nearify(m.fragmentShader, 'obj').replace('uniform float uCrack, uWet', 'flat varying float vCrk; uniform float uWet').replace(/\buCrack\b/g, 'vCrk'); m.uniforms.uWob = this.wob; m.uniforms.uNearOn = nearOn; m.uniforms.uMe = meAt; if (!m.transparent) m.alphaToCoverage = true; m.defines = { ...m.defines }; delete m.defines.WOB; delete m.defines.DQ; m.needsUpdate = true; return m; }; conv(mat); mat.userData.depth?.dispose();
    const dep = this.dep = mk({ uniforms: { uWob: this.wob, uNearOn: nearOn, uMe: meAt }, vertexShader: VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', colorWrite: false, side: T.DoubleSide }); this.mat = mat; this.eyeMat = ey ? conv(cargoMaterial({ eye: true })) : null;
    const mesh = (s, m, cap) => { const g = new T.InstancedBufferGeometry(), F = (n, x, c) => g.setAttribute(n, new T.Float32BufferAttribute(x, c)); F('position', s.P, 3); F('normal', s.N, 3); F('color', s.C, 3); F('mid', s.M, 1); g.setIndex(s.I); const A = ['iP', 'iQ', 'iB'].map((n) => { const b = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4); b.setUsage(T.DynamicDrawUsage); g.setAttribute(n, b); return b; }); g.instanceCount = 0; g.boundingSphere = new T.Sphere(V(), 1e5); const M = new T.Mesh(g, m); M.frustumCulled = false; M.userData.depthMat = dep; M.userData.A = A; this.g.add(M); return M; };
    this.near = mesh(full, mat, 4); this.far = mesh(far, mat, CAP); this.eye = ey ? mesh(ey, this.eyeMat, CAP) : null; if (sh.glass) this.near.renderOrder = this.far.renderOrder = 20; this.stats = [full.P.length / 3, far.P.length / 3, far.I.length / 3]; this.list = Array.from({ length: CAP }, () => ({ p: V(), q: new T.Quaternion(), s: 1, bx: 0, bz: 0, cr: 0, w: 0, d: 0 })); this.n = 0; scene.add(this.g);
  }
  begin() { this.n = 0; }
  // p: 머리에 닿는 자리(이고 있을 때) 또는 물건의 한가운데(굴러다닐 때)
  put(p, q, o) { if (this.n >= CAP) return; const e = this.list[this.n++], f = this.fit, c = _v, u = o.loose || 0; c.set(f.at[0] + (f.c[0] - f.at[0]) * u, f.at[1] + (f.c[1] - f.at[1]) * u, f.at[2] + (f.c[2] - f.at[2]) * u).multiplyScalar(-f.k * (o.s ?? 1)); e.q.copy(q); if (f.back) e.q.multiply(_qb); /* 나무늘보는 업힌 아이처럼 뒤를 돌아본다 */ if (f.lay && u > 0) e.q.multiply(_q.setFromAxisAngle(_x, Math.PI / 2 * u)); e.p.copy(p).add(c.applyQuaternion(e.q)); e.s = f.k * (o.s ?? 1); e.bx = (o.bx || 0) * (f.back ? -1 : 1); e.bz = (o.bz || 0) * (f.back ? -1 : 1); e.cr = o.crack || 0; e.w = o.id || 0; }
  end(eye) {
    const L = this.list, S = this.order ||= []; S.length = this.n; for (let i = 0; i < this.n; i++) { S[i] = L[i]; L[i].d = L[i].p.distanceToSquared(eye); } S.sort((a, b) => a.d - b.d); const N = [0, 0, 0], w = (m, j, e) => { const [A, B, C] = m.userData.A, i = N[j]++; A.setXYZW(i, e.p.x, e.p.y, e.p.z, e.s); B.setXYZW(i, e.q.x, e.q.y, e.q.z, e.q.w); C.setXYZW(i, e.bx, e.bz, e.cr, e.w); }; S.forEach((e, i) => { if (i < 4 && e.d < 170) w(this.near, 0, e); else w(this.far, 1, e); if (this.eye && e.d < 3000) w(this.eye, 2, e); }); [this.near, this.far, this.eye].forEach((m, j) => { if (!m) return; m.geometry.instanceCount = N[j]; m.visible = N[j] > 0; for (const a of m.userData.A) a.needsUpdate = true; });
  }
  get casters() { return [this.near, this.far]; }
  dispose() { this.g.removeFromParent(); for (const m of [this.near, this.far, this.eye]) m?.geometry.dispose(); this.mat.dispose(); this.eyeMat?.dispose(); this.dep.dispose(); }
}
const _v = V(), _q = new T.Quaternion(), _x = V(1, 0, 0), _qb = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI);
function seeds(s, sh) { const out = [sh.face.clone()], n = s.P.length / 3, d = new Float32Array(n).fill(1e9); let r = 13; for (let k = 0; k < NSEED - 1; k++) { const c = out[out.length - 1]; let b = 0, bd = -1; for (let i = 0; i < n; i += 5) { const q = (s.P[i * 3] - c.x) ** 2 + (s.P[i * 3 + 1] - c.y) ** 2 + (s.P[i * 3 + 2] - c.z) ** 2; if (q < d[i]) d[i] = q; r = (r * 16807) % 2147483647; const w = d[i] * (0.55 + 0.45 * r / 2147483647); if (w > bd) { bd = w; b = i; } } out.push(V(s.P[b * 3], s.P[b * 3 + 1], s.P[b * 3 + 2])); } return out; }
