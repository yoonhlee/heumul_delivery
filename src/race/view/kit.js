// 지붕길 위의 움직이는 물건들을 만드는 도구: 나무, 옹기, 방수포, 슬레이트, 수박, 맷돌, 이불, 도장, 골판지.
// 코스 전체가 두 덩어리(안 움직이는 것 / 움직이는 것)라서 그리기 명령이 두 번이면 끝난다. 무늬는 모두 물건 자신의 좌표로 그려서 굴러도 따라 돈다.
import * as T from '../../../vendor/three.module.js';
import { COMMON } from '../../view/glsl.js';
import { AMB, mk } from '../../view/materials.js';

export const M = { paint: 0, card: 1, quilt: 2, metal: 3, lamp: 4, text: 5, wood: 6, onggi: 7, tarp: 8, slate: 9, melon: 10, stone: 11, rubber: 12, fan: 13, plate: 14, stripe: 15, mat: 16 };
const _p = new T.Vector3(), _n = new T.Vector3(), _c = new T.Color(), TAU = Math.PI * 2;

export class Kit {
  constructor(dyn = false) { this.dyn = dyn; this.P = []; this.N = []; this.L = []; this.A = []; this.B = []; this.Q = []; this.D = []; this.I = []; this.M = new T.Matrix4(); this.S = []; this.id = 0; this.nm = new T.Matrix3(); this.pen(M.paint, '#ffffff'); }
  push(p = [0, 0, 0], e = [0, 0, 0], s = 1) { this.S.push(this.M.clone()); const m = new T.Matrix4().compose(new T.Vector3(...p), e.isQuaternion ? e : new T.Quaternion().setFromEuler(new T.Euler(...e, 'YXZ')), typeof s === 'number' ? new T.Vector3(s, s, s) : new T.Vector3(...s)); this.M.multiply(m); return this; }
  pop() { this.M = this.S.pop(); return this; }
  at(p, e, f, s) { this.push(p, e, s); f(this); return this.pop(); }
  // 붓: 재질, 색 둘, 무늬 번호, 무늬 값 둘
  pen(m, a, b = a, pat = 0, e = 0, s = 0) { this.m = m; this.a = _c.set(a).toArray(); this.b = _c.set(b).toArray(); this.q = [m, pat, e, s]; return this; }
  begin() { this.nm.getNormalMatrix(this.M); }
  v(x, y, z, nx, ny, nz, a = x, b = y, c = z) { _p.set(x, y, z).applyMatrix4(this.M); _n.set(nx, ny, nz).applyMatrix3(this.nm).normalize(); this.P.push(_p.x, _p.y, _p.z); this.N.push(_n.x, _n.y, _n.z); this.L.push(a, b, c); this.A.push(...this.a); this.B.push(...this.b); this.Q.push(...this.q); if (this.dyn) this.D.push(this.id); return this.P.length / 3 - 1; }
  // 격자 면: f(i, j) → [x,y,z, nx,ny,nz, a,b,c]
  grid(nu, nv, f, flip = false) { this.begin(); const b = this.P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) this.v(...f(i, j)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i, c = a + nu + 1; if (flip) this.I.push(a, c, a + 1, a + 1, c, c + 1); else this.I.push(a, a + 1, c + 1, a, c + 1, c); } return this; }
  // 돌림체 (y축): prof = [[r, y, nr, ny], …] 아래에서 위로
  // 드문드문 찍은 옆모습을 매끈한 곡선으로 잇는다
  soft(p, n = 4) { const o = [], N = p.length, c = (a, b, d, e, t) => 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); for (let i = 0; i < N - 1; i++) { const A = p[Math.max(0, i - 1)], B = p[i], C = p[i + 1], D = p[Math.min(N - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n; o.push([Math.max(0.001, c(A[0], B[0], C[0], D[0], t)), c(A[1], B[1], C[1], D[1], t)]); } } o.push(p[N - 1]); return o; }
  lathe(prof, seg = 20, a0 = 0, a1 = TAU, o = {}) { const N = prof.length, nr = prof.map((q, j) => { if (q.length > 2) return [q[2], q[3]]; const a = prof[Math.max(0, j - 1)], b = prof[Math.min(N - 1, j + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; }); return this.grid(seg, N - 1, (i, j) => { const t = a0 + (a1 - a0) * i / seg, c = Math.cos(t), s = Math.sin(t), [r, y] = prof[j]; return [c * r, y, s * r, c * nr[j][0], nr[j][1], s * nr[j][0], ...(o.uv ? [t * (o.uv === true ? r : o.uv), y, r] : [c * r, y, s * r])]; }, true); }
  // 모서리 둥근 상자
  box(w, h, l, r = 0.05, o = {}) {
    const H = [w / 2, h / 2, l / 2], I = H.map((x) => Math.max(0, x - r)), F = [[0, 2, 1, 1, -1], [0, 2, 1, -1, 1], [1, 0, 2, 1, -1], [1, 0, 2, -1, 1], [2, 0, 1, 1, 1], [2, 0, 1, -1, -1]], K = r > 0.06 ? [-1, -0.62, 0, 0.62, 1] : [-1, 0, 1]; void o;
    for (const [ax, ua, va, sg, us] of F) { const tk = (e) => { const a = []; for (const k of K) if (k <= 0) a.push([-I[e], k]); for (const k of K) if (k >= 0) a.push([I[e], k]); return a; }, U = tk(ua), W = tk(va); this.grid(U.length - 1, W.length - 1, (i, j) => { const n = [0, 0, 0], k = [0, 0, 0]; n[ax] = sg; k[ax] = sg * I[ax]; n[ua] = U[i][1] * us; k[ua] = U[i][0] * us; n[va] = W[j][1]; k[va] = W[j][0]; const e = Math.hypot(...n); for (let q = 0; q < 3; q++) n[q] /= e; const c = Math.max(Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])); void c; return [k[0] + n[0] * r, k[1] + n[1] * r, k[2] + n[2] * r, ...n]; }); } return this;
  }
  tube(pts, r, seg = 8, o = {}) { const V = pts.map((p) => (p.isVector3 ? p : new T.Vector3(...p))), N = V.length, X = [], t = new T.Vector3(); let up = new T.Vector3(0, 1, 0), len = 0; for (let i = 0; i < N; i++) { t.subVectors(V[Math.min(N - 1, i + 1)], V[Math.max(0, i - 1)]).normalize(); if (Math.abs(t.dot(up)) > 0.95) up = Math.abs(t.x) < 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1); const s = new T.Vector3().crossVectors(t, up).normalize(), u = new T.Vector3().crossVectors(s, t); up = u.clone(); if (i) len += V[i].distanceTo(V[i - 1]); X.push([V[i], s, u, typeof r === 'function' ? r(i / (N - 1), len) : r, len]); }
    return this.grid(seg, N - 1, (i, j) => { const a = i / seg * TAU, c = Math.cos(a), s = Math.sin(a), [p, sx, u, R, L] = X[j], nx = sx.x * c + u.x * s, ny = sx.y * c + u.y * s, nz = sx.z * c + u.z * s; return [p.x + nx * R, p.y + ny * R, p.z + nz * R, nx, ny, nz, a * R, 0, L]; }, o.flip ?? false); }
  // 네 점 판: uv는 무늬 좌표
  quad(a, b, c, d, uv = [0, 0, 1, 1], nu = 1, nv = 1, bulge = null) { const A = new T.Vector3(...a), B = new T.Vector3(...b), C = new T.Vector3(...c), D = new T.Vector3(...d), n = new T.Vector3().subVectors(B, A).cross(new T.Vector3().subVectors(D, A)).normalize(); return this.grid(nu, nv, (i, j) => { const u = i / nu, v = j / nv, p = A.clone().lerp(B, u).lerp(D.clone().lerp(C, u), v), m = bulge ? bulge(u, v) : 0; return [p.x + n.x * m, p.y + n.y * m, p.z + n.z * m, n.x, n.y, n.z, uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * v, 0]; }); }
  build() { const g = new T.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new T.Float32BufferAttribute(a, k)); f('position', this.P, 3); f('normal', this.N, 3); f('lp', this.L, 3); f('ca', this.A, 3); f('cb', this.B, 3); f('mp', this.Q, 4); if (this.dyn) f('bid', this.D, 1); g.setIndex(this.I); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e5); return g; }
}

// 움직이는 몸통의 자리: 한 줄에 [자리+보임, 회전, 값 넷]
export class Bodies {
  constructor(n) { this.n = n; this.d = new Float32Array(n * 3 * 4); this.tex = new T.DataTexture(this.d, 3, n, T.RGBAFormat, T.FloatType); this.tex.magFilter = this.tex.minFilter = T.NearestFilter; for (let i = 0; i < n; i++) this.d[i * 12 + 7] = 1; this.tex.needsUpdate = true; }
  set(i, p, q, on = 1) { const d = this.d, o = i * 12; d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = on; d[o + 4] = q.x; d[o + 5] = q.y; d[o + 6] = q.z; d[o + 7] = q.w; }
  par(i, a = 0, b = 0, c = 0, e = 0) { const o = i * 12 + 8; this.d[o] = a; this.d[o + 1] = b; this.d[o + 2] = c; this.d[o + 3] = e; }
}

const VERT = /* glsl */`
attribute vec3 lp, ca, cb; attribute vec4 mp; varying vec3 vP, vN, vL, vA, vB, vT; flat varying vec4 vM; flat varying float vHit; varying vec4 vK;
#ifdef DYN
attribute float bid; uniform highp sampler2D uBody; vec3 rq(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
#endif
uniform float uTime;
// 이불 한 장의 불룩함: x 가로, v 줄에서 내려온 정도. k = [부딪힌 세기(앞뒤 부호), 부딪힌 자리, 바람, 위상]
float cl(float x, float v, vec4 k){ float t = uTime * 1.9 + k.w; float w = sin(t + x * 1.15) * 0.10 + sin(t * 1.7 - x * 2.3 + v * 1.5) * 0.045 + 0.05; float f = v * (w * (0.35 + v) * (1.0 + k.z)); float d = (x - k.y) / 0.85; f += k.x * exp(-d * d) * pow(v, 1.15) * 1.15 + k.x * 0.35 * v * v; return f + 0.018 * sin(x * 9.0 + k.w * 3.0) * (0.3 + v); }
void main(){ vec3 p = position, n = normal; vK = vec4(0.0); vHit = 0.0;
#ifdef DYN
  int b = int(bid + 0.5); vec4 a = texelFetch(uBody, ivec2(0, b), 0), q = texelFetch(uBody, ivec2(1, b), 0), k = texelFetch(uBody, ivec2(2, b), 0); vK = k; float m = mp.x;
  if (m > 1.5 && m < 2.5) { float x = p.x, v = lp.y, e = 0.05, f0 = cl(x, v, k), fx = cl(x + e, v, k), fy = cl(x, v + e, k); p.z += f0; p.y += 0.22 * f0 * f0; n = normalize(vec3(-(fx - f0) / e, (fy - f0) / e / 1.98, 1.0)) * sign(normal.z); }
  else { if ((m > 0.5 && m < 1.5) || (m > 4.5 && m < 5.5 && mp.y > 4.5)) { float h = (p.y + 1.5) * (p.y + 1.5) * 0.11; p.x += k.x * h; p.z += k.y * h; } // 상자벽: 빈 것은 바람에 살랑이고, 꽉 찬 것은 출렁하고 버틴다
    if (m > 4.5 && m < 5.5 && mp.y > 4.5) p.xy = mp.zw + (p.xy - mp.zw) * k.z; } // 들이받은 자리에 찍히는 글씨
  p = rq(q, p) * step(0.5, a.w) + a.xyz; n = rq(q, n); vHit = step(1.5, a.w);
#endif
  vP = p; vN = n; vL = lp; vA = ca; vB = cb; vM = mp; vT = normal; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;

// 카메라 코앞의 것은 점점이 사라져서 앞이 늘 보인다
export const nearOn = { value: 1 }, meAt = { value: new T.Vector4() }; // meAt: 내 가슴께(세상 좌표), w 켜짐. 나와 카메라 사이에 낀 사람은 비쳐 보인다
// 카메라와 가까운 것, 카메라와 나 사이를 가리는 것을 비쳐 보이게 한다. me === 'obj' 면 선수·물건 하나가 통째로 고르게 비친다(꼭짓점 셰이더가 vNk 를 준다)
const NEAR_K = /* glsl */`float nearK(vec3 w, float a, float b, float slack){ vec3 nq = w - cameraPosition; float k = clamp((length(nq) - a) / b, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k); if (uMe.w > 0.0) { vec3 na = uMe.xyz - cameraPosition; float nl = length(na), nt = dot(nq, na / nl), nr = length(nq - na / nl * nt); k = min(k, mix(1.0, mix(0.25, 1.0, max(smoothstep(0.75 + slack, 1.35 + slack, nr), smoothstep(nl - 1.7, nl - 0.95, nt))), uMe.w)); } return k; }`;
export const nearVert = 'uniform float uNearOn; uniform vec4 uMe; flat varying float vNk;\n' + NEAR_K;
export const nearify = (F, me) => { const i = F.lastIndexOf('}'), obj = me === 'obj'; return (F.slice(0, i) + ' gl_FragColor.a *= gNear; }').replace('void main(){', `uniform float uNearOn; uniform vec4 uMe; float gNear = 1.0; ${obj ? 'flat varying float vNk;' : NEAR_K}
void main(){ if (uNearOn > 0.5) { float nk = ${obj ? 'vNk' : 'vHit > 0.5 ? 1.0 - vK.w : nearK(vP, 3.3, 1.5, 0.0)'};
  if (nk < 0.999) { float ig = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (uMsN > 1.5) { gNear = floor(clamp(nk + (ig - 0.5) / uMsN * ${obj ? '0.0' : '(vHit > 0.5 ? 0.0 : 0.5)'}, 0.0, 1.0) * uMsN + 0.5) / uMsN; if (gNear < 0.5 / uMsN) discard; } else if (nk < ig * 0.985 + 0.01) discard; } }`); };
const FRAG = COMMON + AMB + /* glsl */`
varying vec3 vP, vN, vL, vA, vB, vT; flat varying vec4 vM; flat varying float vHit; varying vec4 vK; uniform sampler2D uAtlas; uniform float uT, uLamp;
float bx(float x, float a, float b){ float w = fwidth(x) * 0.7 + 1e-4; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
float st(float e, float x){ float w = fwidth(x) * 0.7 + 1e-4; return smoothstep(e - w, e + w, x); }
float rrect(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float h1(float x){ return fract(sin(x * 12.9898 + 4.1) * 43758.5453); }
vec4 gt(vec2 q){ return texture2D(uGrad, q) - 0.50196; }
void main(){ if (uMirPass > 0.5 && vP.y < 0.0) discard; if (vHit > 0.5 && !gl_FrontFacing && length(vP - cameraPosition) < 11.0) discard;
  vec3 N = normalize(vN), V = normalize(uEye - vP); if (!gl_FrontFacing) N = -N; float dist = length(uEye - vP), near = 1.0 - smoothstep(9.0, 34.0, dist), alpha = 1.0; int m = int(vM.x + 0.5), pt = int(vM.y + 0.5); vec3 alb = vA, em = vec3(0.0), a = abs(vT); float rough = 0.5, f0 = 0.04, tr = 0.0, wr = 0.12, ao = 1.0, sd = vM.w; vec3 Ng = N;
  if (m == 0) { // 칠한 쇠와 플라스틱: 긁힌 자국과 물때
    rough = vM.z > 0.0 ? vM.z : 0.42; float n = texture2D(uNoise, vL.xy * 0.31 + vL.z * 0.23 + sd).r, h = texture2D(uNoise, vL.xy * 1.7 + vL.z * 1.1 + sd).g; alb *= 0.90 + 0.18 * n; alb = mix(alb, alb * vec3(0.72, 0.66, 0.58), smoothstep(0.62, 0.80, n * 0.7 + h * 0.4) * 0.35);
    if (pt == 1) { float r = smoothstep(0.66, 0.78, n * 0.55 + h * 0.55); alb = mix(alb, vec3(0.30, 0.15, 0.075) * (0.7 + 0.6 * h), r); rough = mix(rough, 0.9, r); } // 녹
  } else if (m == 1) { // 골판지 상자
    vec2 q = a.y > 0.6 ? vL.xz : a.x > 0.6 ? vL.zy : vL.xy, h = a.y > 0.6 ? vec2(vB.x, vB.z) : a.x > 0.6 ? vec2(vB.z, vB.y) : vB.xy; h *= 0.5; float r1 = fract(sin(sd * 12.9898) * 43758.5453), r2 = fract(sin(sd * 78.233 + 1.7) * 24634.6345), r3 = fract(sin(sd * 39.425 + 4.1) * 13758.1);
    alb = mix(vec3(0.62, 0.40, 0.215), vec3(0.76, 0.54, 0.32), r1); if (r2 > 0.86) alb = vec3(0.86, 0.83, 0.77); float fl = texture2D(uNoise, vec2(q.x * 0.9, q.y * 0.12) + sd).g; alb *= 0.90 + 0.18 * fl; alb *= 1.0 + 0.05 * sin(q.x * 190.0) * near * (1.0 - smoothstep(4.0, 9.0, dist));
    float ed = min(h.x - abs(q.x), h.y - abs(q.y)); alb *= mix(0.74, 1.0, smoothstep(0.0, 0.05, ed)); alb = mix(alb, alb * 1.18, bx(ed, 0.004, 0.016) * 0.7);
    vec3 tape = r3 > 0.62 ? vec3(0.95, 0.36, 0.16) : r3 > 0.3 ? vec3(0.62, 0.46, 0.27) : vec3(0.20, 0.50, 0.86); float tw = 0.042; float tp = 0.0; if (a.y > 0.6) tp = 1.0 - st(tw, abs(q.y)); else if (a.x > 0.6) tp = (1.0 - st(tw, abs(q.x))) * st(h.y - 0.16, abs(q.y)); if (tp > 0.0) { alb = mix(alb, tape, tp * 0.92); rough = mix(0.78, 0.24, tp); } else rough = 0.80;
    if (a.z > 0.6) { vec2 u = q - vec2((r1 - 0.5) * 0.24, (r2 - 0.5) * 0.18); float lb = rrect(u, vec2(0.155, 0.105), 0.012), k = 1.0 - st(0.0, lb); vec3 pap = vec3(0.90, 0.89, 0.85); float bar = step(0.42, fract(sin(floor(u.x * 105.0) * 7.13 + sd) * 91.7)) * bx(u.y, -0.085, -0.028) * bx(abs(u.x), -1.0, 0.125), hd = bx(u.y, 0.058, 0.098), tx = bx(fract(u.y * 38.0), 0.15, 0.55) * bx(u.y, -0.012, 0.047) * bx(u.x, -0.135, 0.02 + 0.10 * fract(sin(floor(u.y * 38.0) * 3.7 + sd) * 57.0)); pap = mix(pap, tape * 0.9, hd); pap = mix(pap, vec3(0.06), max(bar, tx * 0.75) * near); alb = mix(alb, pap, k); rough = mix(rough, 0.5, k);
      vec2 w = q - vec2(h.x - 0.15, -h.y + 0.15); if (r3 < 0.55) { float ar = max(bx(abs(w.x + 0.04), -1.0, 0.012) * bx(w.y, -0.05, 0.03), step(abs(w.x + 0.04), 0.035 - (w.y - 0.02)) * bx(w.y, 0.02, 0.055)); float a2 = max(bx(abs(w.x - 0.05), -1.0, 0.012) * bx(w.y, -0.05, 0.03), step(abs(w.x - 0.05), 0.035 - (w.y - 0.02)) * bx(w.y, 0.02, 0.055)); alb = mix(alb, alb * 0.34, max(ar, a2) * 0.8); } }
    wr = 0.08; vec4 g = gt(q * 0.5 + sd); N = normalize(N + (a.y > 0.6 ? vec3(g.x, 0.0, g.y) : vec3(g.x, g.y, 0.0)) * 0.30 * near); f0 = 0.035;
  } else if (m == 2) { // 널어 둔 이불: 천은 해를 등지면 속에서 환해진다
    vec2 q = vec2(vL.x, vL.y * 1.98); rough = 0.95; tr = 1.0; wr = 0.55; float W = vM.z, ed = min(min(W * 0.5 - abs(q.x), q.y), 1.98 - q.y); vec3 A = vA, B = vB, C = vec3(0.95, 0.93, 0.88);
    if (pt == 0) { vec2 c = vec2(q.x + 0.29 * mod(floor(q.y / 0.5), 2.0), q.y) / vec2(0.58, 0.5), f = fract(c) - 0.5; f *= vec2(0.58, 0.5); float an = atan(f.y, f.x), r = length(f), pe = 0.095 + 0.030 * cos(an * 5.0 + h1(floor(c.x) + floor(c.y) * 7.0) * 6.28); alb = mix(A, B, 1.0 - st(0.0, r - pe)); alb = mix(alb, vec3(1.0, 0.80, 0.26), 1.0 - st(0.036, r)); float lf = rrect(mat2(0.8, -0.6, 0.6, 0.8) * (f - vec2(0.15, -0.12)), vec2(0.062, 0.024), 0.022); alb = mix(alb, vec3(0.30, 0.52, 0.30), 1.0 - st(0.0, lf)); } // 꽃무늬
    else if (pt == 1) { alb = mix(A, B, bx(fract(q.x / 0.62), 0.0, 0.42)); alb = mix(alb, C, bx(fract(q.x / 0.62), 0.42, 0.50)); } // 줄무늬
    else if (pt == 2) { vec2 c = q / 0.44; float f = floor(c.x) + floor(c.y) * 3.0, r = h1(f * 1.7 + sd); alb = r < 0.34 ? A : r < 0.67 ? B : C; vec2 e = abs(fract(c) - 0.5); alb *= 1.0 - 0.18 * st(0.475, max(e.x, e.y)); } // 조각보
    else if (pt == 3) { float d = rrect(vec2(q.x, q.y - 0.99), vec2(W * 0.5 - 0.42, 0.62), 0.05); alb = mix(B, A, st(0.0, d)); alb = mix(alb, C, bx(d, -0.07, -0.02)); vec2 f = fract(q / 0.22) - 0.5; alb = mix(alb, C, (1.0 - st(0.13, length(f))) * (1.0 - st(-0.10, d)) * 0.8); } // 솜이불: 붉은 깃에 초록
    else { alb = C; alb = mix(alb, A, bx(q.y, 1.70, 1.76) + bx(q.y, 1.80, 1.83)); } // 흰 호청
    alb = mix(alb, alb * 0.86, bx(ed, 0.030, 0.042) * near); vec2 qf = vec2(q.x, q.y); alb *= 0.93 + 0.11 * texture2D(uNoise, qf * 5.0).g; vec4 g = gt(qf * vec2(0.55, 0.16) + sd), g2 = gt(qf * vec2(1.3, 0.5) + sd); N = normalize(N + dFdx(vP) * 0.0 + vec3(g.x + g2.x * 0.4, 0.0, g.x * 0.4) * 1.0 * near); alb *= 1.0 - 0.10 * smoothstep(0.55, 0.75, texture2D(uNoise, qf * vec2(0.8, 0.18) + sd).r);
  } else if (m == 3) { rough = vM.z; f0 = vM.w; alb *= 0.94 + 0.10 * texture2D(uNoise, vL.xy * 0.7 + vL.z).g; }
  else if (m == 4) { float k = pt == 1 ? vK.x : 1.0; em = vA * vM.z * k * mix(0.42, 1.0, uLamp); alb = mix(vB, vA, k) * 0.7; rough = 0.2; }
  else if (m == 5) { vec4 t = texture2D(uAtlas, vL.xy); float ink = t.r; if (pt == 1 || pt == 5) { alpha = t.g; if (alpha < 0.05) discard; alb = mix(vB, vA, ink); } else if (pt == 3) { ink *= smoothstep(0.30, 0.42, texture2D(uNoise, vL.xy * 9.0 + sd).g + 0.12); alpha = ink; if (alpha < 0.05) discard; alb = vA; } /* 도장 찍은 글씨: 잉크가 듬성듬성 */ else alb = mix(vA, vB, ink); rough = 0.55; }
  else if (m == 6) { // 나무: 결 방향 pt(0 z, 1 x, 2 y), 판자 폭 e
    vec3 q = vL; float u = pt == 0 ? q.z : pt == 1 ? q.x : q.y; vec2 c = pt == 0 ? q.xy : pt == 1 ? q.zy : q.xz; float en = pt == 0 ? a.z : pt == 1 ? a.x : a.y; float v = pt == 0 ? (a.y > a.x ? c.x : c.y) : pt == 1 ? (a.y > a.z ? c.x : c.y) : atan(c.y, c.x) * 0.7, id = 0.0, W = vM.z, gap = 1.0;
    if (W > 0.0) { float t = v / W; id = floor(t); float f = fract(t); gap = smoothstep(0.012, 0.045, min(f, 1.0 - f) * W); u += h1(id + sd) * 5.0; }
    float g1 = texture2D(uNoise, vec2(u * 0.10, v * 0.9 + id * 0.37) + sd * 0.13).g, g2 = texture2D(uNoise, vec2(u * 0.35, v * 3.4 + id * 0.7) + sd * 0.31).g; float wv = sin((v * 26.0 + g1 * 9.0) + sin(u * 0.8 + id) * 1.2) * 0.5 + 0.5; alb = mix(vA, vB, smoothstep(0.25, 0.75, g1 * 0.6 + g2 * 0.4)); alb *= 0.80 + 0.20 * wv + 0.22 * (g2 - 0.5); alb *= 0.90 + 0.20 * h1(id * 3.1 + sd);
    if (en > 0.75) { float r = length(c - vec2(0.03, 0.02)) + 0.03 * texture2D(uNoise, c * 0.6).r; float ri = sin(r * 62.0 + 3.0 * g1) * 0.5 + 0.5; alb = mix(vA, vB, 0.35) * (0.72 + 0.26 * ri); float an = atan(c.y, c.x), ck = smoothstep(0.985, 1.0, cos(an * 3.0 + sd)) * smoothstep(0.15, 0.5, r); alb *= 1.0 - 0.55 * ck; gap = 1.0; }
    alb *= mix(0.35, 1.0, gap); vec4 g = gt(vec2(u * 0.35, v * 3.4 + id * 0.7) + sd * 0.31); N = normalize(N + (pt == 0 ? vec3(g.w, 0.0, 0.0) : pt == 1 ? vec3(0.0, 0.0, g.w) : vec3(g.w, 0.0, g.w)) * 0.5 * near); rough = 0.72; ao *= mix(0.6, 1.0, gap);
  } else if (m == 7) { // 옹기: 잿물 유약이 흐르고, 손가락으로 쓱 그은 무늬
    float an = vL.x, y = vL.y / vM.z; float n = texture2D(uNoise, vec2(an * 0.12 + sd, vL.y * 0.10)).r, d = texture2D(uNoise, vec2(an * 0.55 + sd, vL.y * 0.05)).g; alb = mix(vA, vB, smoothstep(0.35, 0.75, n * 0.7 + d * 0.45)); alb *= 0.82 + 0.30 * d; float wy = y - 0.10 + 0.045 * sin(an * 5.0 + sd) , fi = bx(abs(wy), -1.0, 0.030) + bx(abs(wy - 0.105), -1.0, 0.022); alb = mix(alb, vB * 1.35, sat(fi) * 0.55 * smoothstep(0.2, 0.5, d + 0.25)); alb *= 1.0 - 0.3 * bx(abs(y - 0.42), -1.0, 0.012); alb = mix(alb, vec3(0.40, 0.28, 0.19), smoothstep(-0.78, -0.98, y) * 0.7); rough = 0.22 + 0.25 * n; f0 = 0.05; vec4 g = gt(vec2(an * 0.3, vL.y * 0.4) + sd); N = normalize(N + vec3(g.x, g.y, g.x) * 0.16 * near);
  } else if (m == 8) { // 방수포 미끄럼: 짜임과 접힌 자국, 그 위로 비눗물이 흐른다
    vec2 q = vL.xz; vec2 wv = abs(fract(q * 9.0) - 0.5); float ck = step(0.5, fract(dot(floor(q * 9.0), vec2(0.5)))); alb = vA * mix(1.0, 0.86 + 0.22 * ck, near * (1.0 - smoothstep(5.0, 14.0, dist))); float cr = min(abs(fract(q.x / 1.9 + 0.5) - 0.5) * 1.9, abs(fract(q.y / 2.4 + 0.5) - 0.5) * 2.4); alb = mix(alb, vB, (1.0 - smoothstep(0.0, 0.05, cr)) * 0.35); alb = mix(alb, vec3(0.92, 0.72, 0.16), bx(abs(q.x), vM.z - 0.30, vM.z - 0.16)); { vec2 e = vec2(abs(q.x) - vM.z + 0.23, (fract(q.y / 0.9) - 0.5) * 0.9); alb = mix(alb, vec3(0.82), (1.0 - st(0.055, length(e)))); alb = mix(alb, vec3(0.04), 1.0 - st(0.028, length(e))); }
    vec4 fold = gt(vec2(q.x * 0.22, q.y * 0.05) + 0.3) + gt(vec2(q.x * 0.09, q.y * 0.13)); vec2 u = vec2(q.x * 0.55, q.y * 0.16 - uTime * 1.05), u2 = vec2(q.x * 0.9 + 0.3, q.y * 0.23 - uTime * 1.5); float s1 = texture2D(uNoise, u).r, s2 = texture2D(uNoise, u2).g; vec4 g = texture2D(uGrad, u) + texture2D(uGrad, u2) - 1.00392; N = normalize(N + vec3(fold.x, 0.0, fold.y * 0.4) * 0.65 + vec3(g.x * 0.8 + g.z * 0.5, 0.0, g.y * 0.35) * mix(0.15, 0.75, near));
    float fo = smoothstep(0.62, 0.80, s1 * 0.6 + s2 * 0.55); vec2 bq = q * 5.0 - vec2(0.0, uTime * 5.0); float bub = texture2D(uNoise, bq * 0.21).b; fo *= mix(0.75, smoothstep(0.02, 0.20, bub), near); fo = max(fo * 0.75, smoothstep(0.80, 1.0, abs(q.x) / vM.z) * smoothstep(0.40, 0.66, s2) * 0.6); alb = mix(alb, vec3(0.93, 0.97, 1.0), sat(fo)); rough = mix(0.08, 0.5, sat(fo)); tr = 0.15; f0 = 0.05;
  } else if (m == 9) { // 골슬레이트: 물결 골, 이끼와 빗물 자국
    vec3 q = vL; float ph = q.x * 6.2832 / 0.177; alb = vA; float n = texture2D(uNoise, q.xz * 0.21 + sd).r, d = texture2D(uNoise, vec2(q.x * 1.1, q.z * 0.10) + sd).g, hi = texture2D(uNoise, q.xz * 1.7 + sd).g; alb *= 0.72 + 0.40 * n; alb = mix(alb, alb * 0.62, smoothstep(0.52, 0.74, d) * 0.7); alb = mix(alb, vec3(0.30, 0.34, 0.17), smoothstep(0.60, 0.76, n * 0.6 + hi * 0.45) * 0.55); alb *= 0.86 + 0.14 * sin(ph); alb = mix(alb, vec3(0.94, 0.30, 0.20), vK.x * 0.35); rough = 0.86; if (a.y > 0.6) for (int i = 0; i < 4; i++) { vec2 c = vec2(i < 2 ? -0.8 : 0.8, (i == 0 || i == 2) ? -0.95 : 0.95); float r = length(q.xz - c); alb = mix(alb, vec3(0.45, 0.33, 0.26), (1.0 - st(0.045, r)) * near); alb = mix(alb, alb * 0.72, (1.0 - smoothstep(0.03, 0.22, abs(q.x - c.x))) * smoothstep(0.0, 0.5, q.z - c.y) * 0.3); }
  } else if (m == 10) { // 수박: 짙은 줄이 들쭉날쭉
    vec3 q = normalize(vL); float an = atan(q.z, q.x), y = q.y, sq = sqrt(max(0.0, 1.0 - y * y)); vec2 u = vec2(an * 1.5915, y * 1.6); float n1 = texture2D(uNoise, vec2(u.x * 0.42, u.y * 0.75) + sd * 0.13).r - 0.5, n2 = texture2D(uNoise, vec2(u.x * 1.6, u.y * 2.6) + sd * 0.3).g - 0.5, n3 = texture2D(uNoise, u * 3.1).g; float f = abs(fract(an * 1.7507 + n1 * 0.42 + n2 * 0.30 + 0.5) - 0.5) * 2.0, wd = 0.40 + 0.10 * n2 + 0.10 * (1.0 - sq); float dk = 1.0 - smoothstep(wd - 0.10, wd + 0.10, f); vec3 lt = mix(vA, vA * 1.22, n3); lt = mix(lt, vec3(0.55, 0.66, 0.26), smoothstep(0.55, 0.75, n3) * 0.5); alb = mix(lt, vB * (0.8 + 0.5 * n3), dk); alb = mix(alb, vec3(0.80, 0.74, 0.42), smoothstep(0.93, 0.97, dot(q, normalize(vec3(0.3, -0.35, 0.9)))) * 0.75); alb = mix(alb, vec3(0.36, 0.38, 0.16), smoothstep(0.985, 0.995, abs(y))); rough = 0.32; f0 = 0.045;
  } else if (m == 11) { // 화강암 맷돌: 점박이 돌에 판 골
    vec3 q = vL; float n = texture2D(uNoise, q.xz * 0.23 + q.y * 0.2 + sd).r, s1 = texture2D(uNoise, q.xz * 3.1 + q.y * 2.3).g, s2 = texture2D(uNoise, q.zx * 5.3 + q.y * 3.1 + 0.3).g; alb = vA * (0.80 + 0.30 * n); alb = mix(alb, vec3(0.20, 0.19, 0.19), smoothstep(0.62, 0.72, s1) * 0.55 * mix(0.4, 1.0, near)); alb = mix(alb, vec3(0.92, 0.89, 0.84), smoothstep(0.66, 0.76, s2) * 0.5 * mix(0.4, 1.0, near)); float gv = 0.0;
    if (pt == 1 && a.y > 0.6) { float r = length(q.xz), an = atan(q.z, q.x); float sc = floor((an + 3.14159) / 0.7854), l = (sc + 0.5) * 0.7854 - 3.14159; vec2 e = vec2(cos(l), sin(l)); float o = dot(q.xz, vec2(-e.y, e.x)) + 0.30; float g = abs(fract(o / 0.62) - 0.5) * 0.62; gv = (1.0 - smoothstep(0.05, 0.10, g)) * smoothstep(1.35, 1.6, r) * (1.0 - smoothstep(vM.z - 0.34, vM.z - 0.24, r)); float sg = sign(fract(o / 0.62) - 0.5); N = normalize(N + vec3(-e.y, 0.0, e.x) * sg * bx(g, 0.05, 0.10) * 0.5 * near); alb = mix(alb, vB, bx(r, vM.z - 0.22, vM.z - 0.06) * 0.85); }
    alb *= 1.0 - 0.48 * gv; ao *= 1.0 - 0.35 * gv; vec4 g = gt(q.xz * 0.9 + q.y * 0.7); N = normalize(N + vec3(g.z, 0.0, g.w) * 0.35 * near); rough = 0.88;
  } else if (m == 12) { rough = 0.46; f0 = 0.05; float n = texture2D(uNoise, vL.xz * 0.6 + vL.y * 0.4 + sd).r; alb *= 0.84 + 0.28 * n; alb = mix(alb, vec3(0.62, 0.56, 0.50), smoothstep(0.62, 0.8, n) * 0.25); } // 고무
  else if (m == 13) { // 실외기 앞면: 철망 뒤에서 날개가 돈다
    vec2 q = vL.xy; float r = length(q), an = atan(q.y, q.x) - vK.z, R = vM.z; vec3 dk = vec3(0.035, 0.04, 0.045); alb = dk; float sp = vK.x; float b = fract(an / 6.2832 * 3.0 + r * 0.28); float bl = smoothstep(0.0, 0.06, b) * (1.0 - smoothstep(0.52, 0.60, b)) * step(r, R * 0.93) * st(0.11, r); bl = mix(bl, 0.52 * step(r, R * 0.93), smoothstep(0.35, 0.95, sp)); alb = mix(alb, vec3(0.36, 0.39, 0.42) * (0.6 + 0.6 * b), bl * 0.85); alb = mix(alb, vec3(0.62, 0.64, 0.66), 1.0 - st(0.12, r)); float ri = abs(fract(r / 0.062) - 0.5) * 0.062, wi = 1.0 - smoothstep(0.007, 0.013 + fwidth(r), ri); wi = max(wi, 1.0 - smoothstep(0.010, 0.016 + fwidth(r), abs(sin(atan(q.y, q.x) * 3.0)) * r * 0.33)); wi *= mix(0.45, 1.0, near); alb = mix(alb, vec3(0.80, 0.80, 0.77), wi * step(r, R) ); if (r > R) alb = vA * (0.94 + 0.1 * texture2D(uNoise, q * 0.8).r); rough = 0.45;
  } else if (m == 14) { // 짐칸 철판: 미끄럼막이 무늬
    vec2 q = vL.xz; alb = vA; float n = texture2D(uNoise, q * 0.3 + sd).r; if (a.y > 0.6) { vec2 c = q / 0.19; float od = mod(floor(c.x) + floor(c.y), 2.0); vec2 f = fract(c) - 0.5; f = od > 0.5 ? vec2(f.x + f.y, f.y - f.x) : vec2(f.x - f.y, f.x + f.y); float d = length(f * vec2(1.0, 3.2)) - 0.42; float k = 1.0 - smoothstep(-0.06, 0.06, d); alb *= 0.88 + 0.20 * k * near; N = normalize(N + vec3(f.x, 0.0, f.y) * k * 0.25 * near * (1.0 - smoothstep(6.0, 16.0, dist))); vec2 e = vM.zw * 0.5 - abs(q); float ed = min(e.x, e.y); float s = bx(fract((q.x + q.y) * 1.3), 0.0, 0.5); alb = mix(alb, mix(vec3(0.05), vec3(0.95, 0.68, 0.06), s), 1.0 - st(0.26, ed)); } alb *= 0.86 + 0.22 * n; rough = 0.42; f0 = 0.10; }
  else if (m == 15) { float s = pt == 1 ? vL.y : pt == 2 ? vL.x + vL.y : vL.x; alb = mix(vA, vB, bx(fract(s / vM.z), 0.0, 0.5)); rough = 0.36; alb *= 0.92 + 0.12 * texture2D(uNoise, vL.xy * 0.4).r; } // 차단기 줄무늬
  else if (m == 16) { // 현관 매트: 불이 켜진 문이면 둘레가 은은하게 빛난다
    vec2 q = vL.xz, h = vM.zw; float d = rrect(q, h, 0.08); float n = texture2D(uNoise, q * 6.0).g; alb = vA * (0.72 + 0.5 * n); alb = mix(alb, vB, bx(d, -0.15, -0.07)); rough = 1.0; float pu = 0.75 + 0.25 * sin(uTime * 4.0); em = vec3(1.0, 0.62, 0.18) * vK.x * pu * bx(d, -0.15, -0.07) * 1.5 * mix(0.7, 1.0, uLamp); }
  float ndl = dot(N, uSunDir), nl = sat(ndl), nv = sat(dot(N, V)); float sh = min(shadowS(vP, Ng, sat(dot(Ng, uSunDir)), gl_FragCoord.xy), shadowD(vP, normalize(N + Ng), sat(dot(Ng, uSunDir)), gl_FragCoord.xy, 0.03 + 0.13 * (1.0 - sat(ndl * 2.0)))); vec2 bl = blobs(vP, Ng); ao *= ssao() * bl.x;
  vec3 amb = ambAt(vP, N) * ao; float w = sat((ndl + wr) / (1.0 + wr)); vec3 c = alb * (amb + uSunCol * mix(nl, w * w, 0.6) * mix(sh, max(sh, 0.18), tr) * 0.55);
  if (tr > 0.0) { float bk = pow(sat(dot(-V, normalize(uSunDir + N * 0.35))), 2.5) * 0.30 + sat(-ndl) * 0.34; c += alb * alb * uSunCol * bk * tr * mix(0.35, 1.0, sh); }
  c += jellyLight(vP) * uSunCol * 0.30 * nl; vec3 R = reflect(-V, N); if (rough < 0.75) c += skyRefl(R, rough) * envBRDF(vec3(f0), rough, nv) * (0.35 + 0.65 * sat(N.y * 0.5 + 0.6)) * ao; c += min(sunSpec(N, V, max(rough, 0.10), vec3(f0)), vec3(9.0)) * uSunCol * sh; c += em;
  gl_FragColor = vec4(fogged(c, vP), alpha);
}`;
export function kitMaterial(o = {}) {
  const u = { uNearOn: nearOn, uMe: meAt, uAtlas: { value: o.atlas || null }, uT: o.uT || { value: 0 }, uLamp: o.uLamp || { value: 0 }, ...(o.bodies ? { uBody: { value: o.bodies.tex } } : {}) }, defines = o.bodies ? { DYN: 1 } : {};
  const m = mk({ uniforms: u, defines, vertexShader: VERT, fragmentShader: nearify(FRAG, true), side: T.DoubleSide, alphaToCoverage: true }); m.userData.depth = mk({ uniforms: u, defines, vertexShader: VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', side: T.DoubleSide, colorWrite: false }); return m;
}
