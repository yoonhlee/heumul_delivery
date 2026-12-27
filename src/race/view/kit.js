// 공기놀이터 만들기 도구: 빵빵한 비닐 튜브, 무늬 찍힌 매트, 택배 상자, 그물, 글씨 천.
// 코스 전체가 두 덩어리(안 움직이는 것 / 움직이는 것)라서 그리기 명령이 두 번이면 끝난다.
import * as T from '../../../vendor/three.module.js';
import { COMMON } from '../../view/glsl.js';
import { AMB, mk } from '../../view/materials.js';

export const M = { vinyl: 0, print: 1, card: 2, cloth: 3, metal: 4, lamp: 5, belt: 6, water: 7, foam: 8, text: 9, peel: 10, plain: 11 };
const _p = new T.Vector3(), _n = new T.Vector3(), _c = new T.Color(), TAU = Math.PI * 2;

export class Kit {
  constructor(dyn = false) { this.dyn = dyn; this.P = []; this.N = []; this.L = []; this.A = []; this.B = []; this.Q = []; this.D = []; this.I = []; this.M = new T.Matrix4(); this.S = []; this.id = 0; this.nm = new T.Matrix3(); this.pen(M.vinyl, '#ffffff'); }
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
  // 통통한 알약 (z축): 이음매마다 잘록하다
  capz(r, l, o = {}) {
    const S = o.seam ?? 1.15, n = Math.max(1, Math.round((l - r * 0.6) / S)), sg = l / n, seg = o.seg ?? 14, rows = [], pin = o.pin ?? 0.075; for (let k = 0; k <= 4; k++) { const a = Math.PI / 2 * k / 4; rows.push([r * Math.sin(a), -l / 2 + r * 0.9 * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a)]); }
    const f = (z) => { const t = ((z + l / 2) / sg) % 1, d = Math.min(t, 1 - t) * sg; const e = z < -l / 2 + sg * 0.5 || z > l / 2 - sg * 0.5 ? 1e9 : d; return r * (1 - pin * Math.exp(-Math.pow(e / 0.055, 1.2)) - pin * 0.35 * Math.exp(-e / 0.22)); };
    for (let k = 1; k < n; k++) { const z = -l / 2 + k * sg; for (const d of [-0.3, -0.13, -0.05, 0, 0.05, 0.13, 0.3]) { const q = z + d; if (q > rows[rows.length - 1][1] + 0.01 && q < l / 2 - r * 0.9) rows.push([f(q), q]); } }
    for (let k = 4; k >= 0; k--) { const a = Math.PI / 2 * k / 4; rows.push([r * Math.sin(a), l / 2 - r * 0.9 * (1 - Math.cos(a)), Math.sin(a), Math.cos(a)]); }
    this.q = [this.q[0], this.q[1], this.q[2], sg]; const N = rows.length; for (let j = 0; j < N; j++) if (rows[j].length < 4) { const a = rows[j - 1], b = rows[j + 1], dr = b[0] - a[0], dz = b[1] - a[1], q = Math.hypot(dr, dz); rows[j].push(dz / q, -dr / q); }
    return this.grid(seg, N - 1, (i, j) => { const t = i / seg * TAU, c = Math.cos(t), s = Math.sin(t), [q, z, nr, nz] = rows[j]; return [c * q, s * q, z, c * nr, s * nr, nz, t * r, 0, z + l / 2]; });
  }
  capy(r, h, o) { return this.at([0, 0, 0], [-Math.PI / 2, 0, 0], () => this.capz(r, h, o)); }
  capx(r, l, o) { return this.at([0, 0, 0], [0, Math.PI / 2, 0], () => this.capz(r, l, o)); }
  // 공기 매트: 위는 판판하고 옆은 튜브 두 줄이 겹쳐 있다. top/side = 붓 함수
  mat(w, h, l, top, side, o = {}) {
    const r = h / 4, ez = o.ez ?? 0.35, cr = Math.min(o.cr ?? 0.4, w / 3, l / 3), hw = w / 2, hl = l / 2, path = (ix, iz) => { const a = hw - ix, b = hl - iz, c = Math.max(0.02, cr - Math.min(ix, iz)), pts = []; const cz = 5; for (const [sx, sz, t0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= cz; k++) { const t = (t0 + k / cz) * Math.PI / 2; pts.push([sx * (a - c) + Math.cos(t) * c, sz * (b - c) + Math.sin(t) * c, Math.cos(t), Math.sin(t)]); } pts.push(pts[0]); return pts; };
    const prof = []; const T1 = [90, 60, 30, 0, -30, -62], T2 = [62, 30, 0, -30, -60, -90]; for (const d of T1) prof.push([d, h / 2 - r]); for (const d of T2) prof.push([d, -h / 2 + r]);
    const rings = prof.map(([d, y]) => { const c = Math.cos(d * Math.PI / 180), s = Math.sin(d * Math.PI / 180), ins = r - r * c; return { pts: path(ins, ins * ez), y: y + r * s, c, s }; }); const n = rings[0].pts.length - 1; let len = [0]; for (let i = 1; i <= n; i++) { const a = rings[3].pts[i - 1], b = rings[3].pts[i]; len.push(len[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); }
    side(this); this.grid(n, rings.length - 1, (i, j) => { const R = rings[j], q = R.pts[i]; return [q[0], R.y, q[1], q[2] * R.c, R.s, q[3] * R.c, len[i], R.y, len[i]]; });
    top(this); this.begin(); const cap = (y, ny, pts, flip) => { const b = this.P.length / 3; this.v(0, y, 0, 0, ny, 0); for (let i = 0; i < n; i++) this.v(pts[i][0], y, pts[i][1], 0, ny, 0); for (let i = 0; i < n; i++) { const a = b + 1 + i, c = b + 1 + (i + 1) % n; if (flip) this.I.push(b, a, c); else this.I.push(b, c, a); } }; cap(h / 2, 1, rings[0].pts, false); if (!o.noBottom) { side(this); cap(-h / 2, -1, rings[rings.length - 1].pts, true); } return this;
  }
  // 둥근 매트
  round(r, h, top, side, seg = 56) { const q = h / 4, pr = []; for (const [T1, y] of [[[-90, -60, -30, 0, 30, 62], -h / 2 + q], [[-62, -30, 0, 30, 60, 90], h / 2 - q]]) for (const d of T1) { const c = Math.cos(d * Math.PI / 180), s = Math.sin(d * Math.PI / 180); pr.push([r - q + q * c, y + q * s, c, s]); } side(this); this.lathe(pr, seg, 0, TAU, { uv: r }); top(this); const d = (y, ny, flip) => { this.begin(); const b = this.P.length / 3; this.v(0, y, 0, 0, ny, 0); for (let i = 0; i <= seg; i++) { const t = i / seg * TAU; this.v(Math.cos(t) * (r - q), y, Math.sin(t) * (r - q), 0, ny, 0); } for (let i = 1; i <= seg; i++) if (flip) this.I.push(b, b + i, b + i + 1); else this.I.push(b, b + i + 1, b + i); }; d(h / 2, 1, false); side(this); d(-h / 2, -1, true); return this; }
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
attribute vec3 lp, ca, cb; attribute vec4 mp; varying vec3 vP, vN, vL, vA, vB, vT; flat varying vec4 vM; flat varying float vHit; varying vec2 vF;
#ifdef DYN
attribute float bid; uniform highp sampler2D uBody; vec3 rq(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
#endif
uniform float uTime;
vec3 danceC(float h, float sd){ float t = uTime * 3.4 + sd, k = h * h * 0.036 / (1.0 + h * 0.03); vec2 o = vec2(sin(t - h * 0.75) * k + sin(t * 1.7 - h * 1.5) * k * 0.55, cos(t * 0.8 - h * 0.6) * k * 0.75); return vec3(o.x, h * (1.0 - 0.05 * (0.5 + 0.5 * sin(t * 2.0 - h))) - dot(o, o) * 0.17 / max(h, 0.6), o.y); }
void main(){ vec3 p = position, n = normal; vF = vec2(0.0); vHit = 0.0;
#ifdef DYN
  int b = int(bid + 0.5); vec4 a = texelFetch(uBody, ivec2(0, b), 0), q = texelFetch(uBody, ivec2(1, b), 0), k = texelFetch(uBody, ivec2(2, b), 0); vF = k.zw;
  if (k.x != 0.0 && p.y > -1.4) p.x += k.x * (p.y + 1.5) * (p.y + 1.5) * 0.11; // 빈 상자벽은 바람에 살랑인다
  if (k.w != 0.0 && a.w < 1.5) p.z += k.w * (p.y + 1.5) * (p.y + 1.5) * 0.11; // 꽉 찬 상자벽은 들이받으면 출렁하고 버틴다
  if (mp.x > 8.5 && mp.x < 9.5 && mp.y > 4.5 && mp.y < 5.5) p.xy = mp.zw + (p.xy - mp.zw) * k.z; // 들이받은 자리에 찍히는 도장
  if (k.y != 0.0) { float s = 1.0 - k.y; p.y *= s; n = normalize(n / vec3(1.0, s, 1.0)); } // 뿅망치 주름통이 눌린다
  p = rq(q, p) * step(0.5, a.w) + a.xyz; n = rq(q, n); vHit = step(1.5, a.w);
#endif
  if (mp.x > 2.5 && mp.x < 3.5 && mp.y > 1.5 && mp.y < 2.5) { float t = uTime * 3.1 + p.x * 0.9 + p.z * 0.7, w = mp.w * lp.y; p.z += sin(t) * 0.10 * w; p.x += cos(t * 0.8) * 0.07 * w; n = normalize(n + vec3(cos(t), 0.0, sin(t)) * 0.3 * w); } // 펄럭이는 깃발
  if (mp.x < 0.5 && mp.y > 8.5 && mp.y < 9.5) { // 춤추는 풍선 인형: 바람이 아래에서 위로 훑고 지나간다. 몸통을 따라 휜 자리의 방향으로 살을 돌려 붙인다
    float h = lp.y, by = mp.w - 100.0, sd = floor(mp.z) * 5.0; vec3 off = vec3(lp.x, p.y - by - h, lp.z); vec2 ax = p.xz - lp.xz; float fl = max(0.0, length(vec2(length(lp.xz), max(0.0, off.y))) - (h > 4.6 ? 0.06 : 0.36));
    vec3 A = danceC(h - 0.04, sd), B = danceC(h + 0.04, sd), Tn = normalize(B - A); if (h > 4.6) Tn = normalize(danceC(4.6, sd) - danceC(4.4, sd));
    float t = uTime * 7.4 + sd, sg = fract(mp.z) > 0.4 ? 1.0 : -1.0; off.y += sin(t - fl * 2.6 + sg * 1.1) * fl * fl * 0.30 + sin(t * 1.63 - fl * 4.0) * fl * 0.10; off += cross(vec3(0.0, 1.0, 0.0), off) * sin(t * 0.8 - fl * 3.0 + sg) * 0.20 * min(fl, 1.0);
    vec3 v = vec3(Tn.z, 0.0, -Tn.x); float c = Tn.y, kk = 1.0 / (1.0 + c); off = off * c + cross(v, off) + v * dot(v, off) * kk; n = n * c + cross(v, n) + v * dot(v, n) * kk; vec3 C = danceC(h, sd); p = vec3(ax.x, by, ax.y) + C + off; }
  vP = p; vN = n; vL = lp; vA = ca; vB = cb; vM = mp; vT = normal; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;

// 카메라 코앞의 것은 점점이 사라져서 앞이 늘 보인다
export const nearOn = { value: 1 }, meAt = { value: new T.Vector4() }; // meAt: 내 가슴께(세상 좌표), w 켜짐. 나와 카메라 사이에 낀 사람은 비쳐 보인다
// 카메라와 가까운 것, 카메라와 나 사이를 가리는 것을 비쳐 보이게 한다. me === 'obj' 면 선수·물건 하나가 통째로 고르게 비친다(꼭짓점 셰이더가 vNk 를 준다)
const NEAR_K = /* glsl */`float nearK(vec3 w, float a, float b, float slack){ vec3 nq = w - cameraPosition; float k = clamp((length(nq) - a) / b, 0.0, 1.0); k = k * k * (3.0 - 2.0 * k); if (uMe.w > 0.0) { vec3 na = uMe.xyz - cameraPosition; float nl = length(na), nt = dot(nq, na / nl), nr = length(nq - na / nl * nt); k = min(k, mix(1.0, mix(0.25, 1.0, max(smoothstep(0.75 + slack, 1.35 + slack, nr), smoothstep(nl - 1.7, nl - 0.95, nt))), uMe.w)); } return k; }`;
export const nearVert = 'uniform float uNearOn; uniform vec4 uMe; flat varying float vNk;\n' + NEAR_K;
export const nearify = (F, me) => { const i = F.lastIndexOf('}'), obj = me === 'obj'; return (F.slice(0, i) + ' gl_FragColor.a *= gNear; }').replace('void main(){', `uniform float uNearOn; uniform vec4 uMe; float gNear = 1.0; ${obj ? 'flat varying float vNk;' : NEAR_K}
void main(){ if (uNearOn > 0.5) { float nk = ${obj ? 'vNk' : 'vHit > 0.5 ? 1.0 - vF.y : nearK(vP, 3.3, 1.5, 0.0)'};
  if (nk < 0.999) { float ig = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (uMsN > 1.5) { gNear = floor(clamp(nk + (ig - 0.5) / uMsN * ${obj ? '0.0' : '(vHit > 0.5 ? 0.0 : 0.5)'}, 0.0, 1.0) * uMsN + 0.5) / uMsN; if (gNear < 0.5 / uMsN) discard; } else if (nk < ig * 0.985 + 0.01) discard; } }`); };
const FRAG = COMMON + AMB + /* glsl */`
varying vec3 vP, vN, vL, vA, vB, vT; flat varying vec4 vM; flat varying float vHit; varying vec2 vF; uniform sampler2D uAtlas; uniform float uT, uLamp;
float bx(float x, float a, float b){ float w = fwidth(x) * 0.7 + 1e-4; return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }
float st(float e, float x){ float w = fwidth(x) * 0.7 + 1e-4; return smoothstep(e - w, e + w, x); }
float chk(vec2 q){ vec2 w = fwidth(q) + 1e-4, t = abs(fract(q * 0.5) - 0.5), s = clamp((t - 0.25) / w * 2.0 + 0.5, 0.0, 1.0); return s.x * (1.0 - s.y) + s.y * (1.0 - s.x); }
float rrect(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float chev(vec2 q, float gap, float wd){ float z = q.y + abs(q.x) * 0.62, w = fwidth(z) + 1e-4, f = abs(fract(z / gap) - 0.5) * gap; return 1.0 - smoothstep(wd - w * 0.7, wd + w * 0.7, f); }
void main(){ if (uMirPass > 0.5 && vP.y < 0.0) discard; if (vHit > 0.5 && !gl_FrontFacing && length(vP - cameraPosition) < 11.0) discard;
  vec3 N = normalize(vN), V = normalize(uEye - vP); if (!gl_FrontFacing) N = -N; float dist = length(uEye - vP), near = 1.0 - smoothstep(9.0, 34.0, dist), alpha = 1.0; int m = int(vM.x + 0.5), pt = int(vM.y + 0.5); vec3 alb = vA, em = vec3(0.0); float rough = 0.32, f0 = 0.045, tr = 0.0, wr = 0.25, ao = 1.0; vec3 Ng = N;
  if (m == 0) { // 비닐 튜브: 이음매마다 잘록, 주름, 땜질한 띠
    float sg = max(vM.w, 0.4), z = vL.z / sg, c = floor(z), f = fract(z), d = min(f, 1.0 - f) * sg; if (pt == 1) alb = mod(c + vM.z, 2.0) < 0.5 ? vA : vB; else if (pt == 4) alb = mix(vA, vB, bx(fract(vL.x / vM.z), 0.0, 0.5)); else if (pt == 2) { float w = fwidth(vL.z) + 1e-4; alb = mix(vA, vB, bx(fract(vL.z / 1.3 + vL.x * 0.35), 0.0, 0.5)); }
    if (vM.w > 98.0) { d = 9.0; if (pt == 4) { float e = fract(vL.x / vM.z * 2.0); d = min(e, 1.0 - e) * vM.z * 0.5; } } // 이음매가 없는 돌림체. 두 색 조각이면 색이 바뀌는 자리가 이음매다
    float pk = exp(-d * d / 0.0022); vec2 q = vec2(vL.x * 2.4, vL.z * 0.35); vec4 g = texture2D(uGrad, q + 0.37 * c) - 0.50196; float wk = exp(-d / 0.17) * near; vec3 tz = normalize(dFdx(vP) * dFdy(vL.z) - dFdy(vP) * dFdx(vL.z) + 1e-6); N = normalize(N + cross(N, tz) * 0.0 + (g.x + g.z * 0.6) * wk * 1.5 * tz + (texture2D(uGrad, vP.xz * 0.21 + vP.y * 0.17).xyx - 0.50196) * 0.26 * near);
    if (pt != 3) { alb *= 1.0 - 0.30 * pk; ao *= 1.0 - 0.42 * exp(-d / 0.045); } alb *= 0.96 + 0.07 * texture2D(uNoise, vP.xz * 0.3 + vP.y * 0.2).r; rough = 0.24; tr = 0.55; wr = 0.42;
  } else if (m == 1) { // 무늬 찍힌 매트 윗면
    vec2 q = vL.xz; float e = vM.z, s = vM.w, ax = abs(q.x), r = length(q), an = atan(q.x, q.y); alb = vA; vec3 wh = vec3(0.93, 0.91, 0.86);
    if (pt <= 3 || pt == 5) { alb = mix(alb, vB, bx(ax, e - 1.05, e - 0.62)); float t = abs(fract(q.y / 2.4 + 0.5) - 0.5) * 2.4; float w = fwidth(q.y) + 1e-4; alb *= 1.0 - 0.10 * (1.0 - smoothstep(0.045, 0.045 + w, t)); alb = mix(alb, alb * 0.72, (1.0 - smoothstep(0.004, 0.004 + w, abs(t - 0.045))) * 0.6 * near); }
    if (pt == 1) { alb = mix(alb, mix(wh, vec3(0.05, 0.06, 0.09), chk(q / 0.62)), bx(q.y, s - 0.62, s + 0.62)); float l = abs(fract((q.x + 1.35) / 2.7) - 0.5) * 2.7; alb = mix(alb, vB, bx(l, -1.0, 0.045) * bx(q.y, -8.0, s - 0.62) * 0.8); }
    if (pt == 2) { float h = bx(fract((q.y + q.x * sign(q.x)) / 1.1), 0.0, 0.5); alb = mix(alb, mix(vB, vec3(0.93, 0.90, 0.84), h), st(e - 0.62, ax)); }
    if (pt == 3) { alb = mix(alb, vB, chev(vec2(q.x, -q.y), 3.4, 0.36) * (1.0 - st(e * 0.62, ax)) * 0.85); }
    if (pt == 4) { float c1 = texture2D(uNoise, q * 0.23 + uTime * 0.013).b, c2 = texture2D(uNoise, q * 0.31 - uTime * 0.017 + 0.4).b; float k = pow(1.0 - min(c1, c2), 4.0); alb = vA * (0.75 + 0.9 * k); rough = 0.06; vec4 g = texture2D(uGrad, q * 0.35 + uTime * 0.05) + texture2D(uGrad, q * 0.8 - uTime * 0.07) - 1.00392; N = normalize(N + vec3(g.x, 0.0, g.y) * 0.5); }
    if (pt == 5) { alb = mix(alb, vB, st(s + 0.9, q.y) * 0.9); alb = mix(alb, mix(wh, vec3(0.05, 0.06, 0.09), chk(q / 0.6)), bx(q.y, s - 0.9, s + 0.9)); float sr = length(vec2(mod(q.x + 1.6 * step(1.0, mod((q.y - s) / 2.6, 2.0)), 3.2) - 1.6, mod(q.y - s, 2.6) - 1.3)); alb = mix(alb, wh, (1.0 - st(0.22, sr)) * st(s + 1.4, q.y) * 0.8); }
    if (pt == 6) { float w = sin(an * s * 0.5), k = smoothstep(-1.0, 1.0, w / (fwidth(w) + 1e-4)); if (r < 0.6) k = 0.5; alb = mix(vA, vB, k); alb = mix(alb, wh, bx(r, e - 0.95, e - 0.55)); alb *= 1.0 - 0.10 * bx(fract(r / 1.9), 0.0, 0.03); }
    if (pt == 7) { alb = mix(vA, vB, chk(q / 1.35 + 0.5)); alb = mix(alb, wh, bx(max(ax - e, abs(q.y) - s), -0.75, -0.45)); }
    if (pt == 8) { float d = rrect(q, vec2(e), 0.32); alb = mix(vA, wh, bx(d, -0.30, -0.16)); alb = mix(alb, vB, (1.0 - st(0.42, r)) ); float hot = vF.x; alb = mix(alb, vec3(1.0, 0.16, 0.10), hot * 0.75); }
    if (pt == 9) { float sw = an * 1.0 + r * 0.16 * sign(s), w = sin(sw * abs(s)); float k = smoothstep(-1.0, 1.0, w / (fwidth(sw * abs(s)) * 1.2 + 1e-4)); if (r < 0.8) k = 0.5; alb = mix(vA, vB, k); alb = mix(alb, wh, bx(r, e - 0.72, e - 0.42)); }
    if (pt == 10) { alb = mix(vA, vB, bx(r, e - 1.25, e - 0.75)); alb = mix(alb, vB, bx(r, 2.35, 2.55)); float c = chev(vec2(q.x, -q.y), 1.5, 0.30) * (1.0 - st(0.95, ax)) * (1.0 - st(1.9, abs(q.y))); alb = mix(alb, vB, c); }
    if (pt == 11) { alb = mix(alb, mix(vB, wh, bx(fract((q.x + q.y) / 0.9), 0.0, 0.5)), bx(q.y, -s, -s + 0.42)); float t = abs(fract(q.x / 2.4) - 0.5) * 2.4; alb *= 1.0 - 0.09 * (1.0 - st(0.04, t)); }
    if (pt == 12) { alb = mix(vA, vB, chev(vec2(q.x, q.y > 0.0 ? -q.y : q.y), 1.9, 0.26) * (1.0 - st(e * 0.6, ax))); alb = mix(alb, wh, bx(ax, e - 0.34, e - 0.16)); }
    // 엠보싱 원단: 가까이에서만 보이는 짜임과 발자국 때
    { vec2 g = vP.xz * 7.0; float wv = (texture2D(uNoise, g).g - 0.5) * near; if (pt != 4) { alb *= 1.0 + wv * 0.10; float dirt = texture2D(uNoise, vP.xz * 0.13).r * 0.6 + texture2D(uNoise, vP.xz * 0.61 + 0.3).g * 0.4; alb = mix(alb, alb * vec3(0.86, 0.83, 0.78), smoothstep(0.46, 0.72, dirt) * 0.38); rough = 0.46 + 0.16 * dirt; vec4 gr = texture2D(uGrad, vP.xz * 0.16) - 0.50196; N = normalize(N + vec3(gr.x, 0.0, gr.y) * 0.16 * near); tr = 0.20; } }
  } else if (m == 2) { // 골판지 상자
    vec3 a = abs(vT); vec2 q = a.y > 0.6 ? vL.xz : a.x > 0.6 ? vL.zy : vL.xy, h = a.y > 0.6 ? vec2(vB.x, vB.z) : a.x > 0.6 ? vec2(vB.z, vB.y) : vB.xy; h *= 0.5; float sd = vM.w, h1 = fract(sin(sd * 12.9898) * 43758.5453), h2 = fract(sin(sd * 78.233 + 1.7) * 24634.6345), h3 = fract(sin(sd * 39.425 + 4.1) * 13758.1);
    alb = mix(vec3(0.62, 0.40, 0.215), vec3(0.76, 0.54, 0.32), h1); if (h2 > 0.86) alb = vec3(0.86, 0.83, 0.77); float fl = texture2D(uNoise, vec2(q.x * 0.9, q.y * 0.12) + sd).g; alb *= 0.90 + 0.18 * fl; alb *= 1.0 + 0.05 * sin(q.x * 190.0) * near * (1.0 - smoothstep(4.0, 9.0, dist));
    float ed = min(h.x - abs(q.x), h.y - abs(q.y)); alb *= mix(0.74, 1.0, smoothstep(0.0, 0.05, ed)); alb = mix(alb, alb * 1.18, bx(ed, 0.004, 0.016) * 0.7);
    vec3 tape = h3 > 0.62 ? vec3(0.95, 0.36, 0.16) : h3 > 0.3 ? vec3(0.62, 0.46, 0.27) : vec3(0.20, 0.50, 0.86); float tw = 0.042; float tp = 0.0; if (a.y > 0.6) tp = 1.0 - st(tw, abs(q.y)); else if (a.x > 0.6) tp = (1.0 - st(tw, abs(q.x))) * st(h.y - 0.16, abs(q.y)); if (tp > 0.0) { alb = mix(alb, tape, tp * 0.92); rough = mix(0.78, 0.24, tp); } else rough = 0.80;
    if (a.z > 0.6) { vec2 u = q - vec2((h1 - 0.5) * 0.24, (h2 - 0.5) * 0.18); float lb = rrect(u, vec2(0.155, 0.105), 0.012), k = 1.0 - st(0.0, lb); vec3 pap = vec3(0.90, 0.89, 0.85); float bar = step(0.42, fract(sin(floor(u.x * 105.0) * 7.13 + sd) * 91.7)) * bx(u.y, -0.085, -0.028) * bx(abs(u.x), -1.0, 0.125), hd = bx(u.y, 0.058, 0.098), tx = bx(fract(u.y * 38.0), 0.15, 0.55) * bx(u.y, -0.012, 0.047) * bx(u.x, -0.135, 0.02 + 0.10 * fract(sin(floor(u.y * 38.0) * 3.7 + sd) * 57.0)); pap = mix(pap, tape * 0.9, hd); pap = mix(pap, vec3(0.06), max(bar, tx * 0.75) * near); alb = mix(alb, pap, k); rough = mix(rough, 0.5, k);
      vec2 w = q - vec2(h.x - 0.15, -h.y + 0.15); if (h3 < 0.55) { float ar = max(bx(abs(w.x + 0.04), -1.0, 0.012) * bx(w.y, -0.05, 0.03), step(abs(w.x + 0.04), 0.035 - (w.y - 0.02)) * bx(w.y, 0.02, 0.055)); float a2 = max(bx(abs(w.x - 0.05), -1.0, 0.012) * bx(w.y, -0.05, 0.03), step(abs(w.x - 0.05), 0.035 - (w.y - 0.02)) * bx(w.y, 0.02, 0.055)); alb = mix(alb, alb * 0.34, max(ar, a2) * 0.8); } }
    wr = 0.08; vec4 g = texture2D(uGrad, q * 0.5 + sd) - 0.50196; N = normalize(N + (abs(vT.y) > 0.6 ? vec3(g.x, 0.0, g.y) : vec3(g.x, g.y, 0.0)) * 0.30 * near); f0 = 0.035;
  } else if (m == 3) { // 천: 그물, 깃발
    rough = 0.85; tr = 0.9; wr = 0.6; if (pt == 1) { vec2 q = vL.xy / vM.z; vec2 d = abs(fract(q) - 0.5), w = fwidth(q) + 1e-4; float k = max(1.0 - smoothstep(0.05, 0.05 + w.x, 0.5 - d.x), 1.0 - smoothstep(0.05, 0.05 + w.y, 0.5 - d.y)); float far = smoothstep(0.25, 0.9, max(w.x, w.y)); alpha = mix(k, 0.20, far); if (alpha < 0.03) discard; }
    if (pt == 3) { alb = mix(vA, vB, bx(fract(vL.x / vM.z), 0.0, 0.5)); }
  } else if (m == 4) { rough = vM.z; f0 = vM.w; alb *= 0.94 + 0.10 * texture2D(uNoise, vP.xy * 0.7 + vP.z).g; }
  else if (m == 5) { float ph = fract(sin(vM.w * 12.99) * 437.5), tw = 0.86 + 0.14 * sin(uTime * 2.0 + ph * 6.283); em = vA * vM.z * mix(0.25, 1.0, uLamp) * tw; alb = vA * 0.6; rough = 0.2; }
  else if (m == 6) { // 고무 컨베이어: 화살표가 흘러간다
    vec2 q = vL.xz; float v = vM.w, z = q.y - v * uT; alb = vA; float d = v > 0.0 ? 1.0 : -1.0; float c = chev(vec2(q.x, -z * d), 1.6, 0.20) * (1.0 - st(vM.z - 0.7, abs(q.x))); alb = mix(alb, vB, c * 0.92); float rb = abs(fract(z / 0.16) - 0.5); alb *= 0.90 + 0.13 * mix(smoothstep(0.1, 0.3, rb), 0.5, 1.0 - near); alb = mix(alb, vec3(0.92, 0.72, 0.10), st(vM.z - 0.24, abs(q.x))); rough = 0.52; N = normalize(N + vec3(0.0, 0.0, (rb - 0.25) * 0.5 * near)); }
  else if (m == 7) { // 물미끄럼틀: 매끈한 비닐 위로 물막이 흐른다
    vec2 q = vL.xz; vec2 u = vec2(q.x * 0.55, q.y * 0.16 - uTime * 1.05), u2 = vec2(q.x * 0.9 + 0.3, q.y * 0.23 - uTime * 1.5); float a = texture2D(uNoise, u).r, b = texture2D(uNoise, u2).g; float k = abs(fract((q.x / vM.z + 1.0) * 3.0) - 0.5); alb = mix(vA, vB, st(0.25, k)); vec4 g = texture2D(uGrad, u) + texture2D(uGrad, u2) - 1.00392; N = normalize(N + vec3(g.x * 0.8 + g.z * 0.5, 0.0, g.y * 0.35) * mix(0.25, 1.0, near)); float fo = smoothstep(0.60, 0.80, a * 0.6 + b * 0.55) * 0.65 + smoothstep(0.72, 1.0, abs(q.x) / vM.z) * smoothstep(0.35, 0.65, b) * 0.7; alb = mix(alb, vec3(0.92, 0.97, 1.0), sat(fo)); rough = mix(0.07, 0.4, sat(fo)); tr = 0.4; f0 = 0.05; }
  else if (m == 8) { float n = texture2D(uNoise, vL.xz * 1.9 + vL.y * 1.3).b; alb *= 0.80 + 0.30 * smoothstep(0.05, 0.35, n); rough = 0.95; wr = 0.3; }
  else if (m == 9) { vec4 t = texture2D(uAtlas, vL.xy); if (pt == 1 || pt == 5) { alpha = t.g; if (alpha < 0.05) discard; alb = mix(vB, vA, t.r); } else { alb = mix(vA, vB, t.r); if (pt == 2) em = vB * t.r * 1.6 * uLamp; } rough = 0.5; tr = 0.35; wr = 0.4; }
  else if (m == 10) { // 귤껍질
    vec3 q = vL; float s = vM.w; vec3 w = abs(normalize(q)); w = pow(w, vec3(4.0)); w /= w.x + w.y + w.z; vec3 g = (texture2D(uGrad, q.zy * 0.55).zwz * w.x + texture2D(uGrad, q.xz * 0.55).zwz * w.y + texture2D(uGrad, q.xy * 0.55).zwz * w.z) - 0.50196; float pore = texture2D(uNoise, q.zy * 0.9).g * w.x + texture2D(uNoise, q.xz * 0.9).g * w.y + texture2D(uNoise, q.xy * 0.9).g * w.z; alb = mix(vA, vB, smoothstep(0.35, 0.75, texture2D(uNoise, q.xy * 0.13 + s).r)); alb *= 0.80 + 0.32 * smoothstep(0.25, 0.55, pore); N = normalize(N + g * 0.85 * mix(0.3, 1.0, near)); rough = 0.36; tr = 0.25; wr = 0.3; float ta = length(q.xz); if (abs(q.y) > 0.7) { alb = mix(alb, vec3(0.42, 0.52, 0.16), (1.0 - st(0.10, ta)) * step(0.0, q.y)); alb *= 1.0 - 0.35 * bx(ta, 0.10, 0.16); } }
  float ndl = dot(N, uSunDir), nl = sat(ndl), nv = sat(dot(N, V)); float sh = min(shadowS(vP, Ng, sat(dot(Ng, uSunDir)), gl_FragCoord.xy), shadowD(vP, normalize(N + Ng), sat(dot(Ng, uSunDir)), gl_FragCoord.xy, 0.03 + 0.13 * (1.0 - sat(ndl * 2.0)))); vec2 bl = blobs(vP, Ng); ao *= ssao() * bl.x;
  vec3 amb = ambAt(vP, N) * ao; float w = sat((ndl + wr) / (1.0 + wr)); vec3 c = alb * (amb + uSunCol * mix(nl, w * w, 0.6) * mix(sh, max(sh, 0.18), tr) * 0.55);
  // 공기가 든 비닐은 해를 등지면 속에서부터 환해진다
  if (tr > 0.0) { float bk = pow(sat(dot(-V, normalize(uSunDir + N * 0.35))), 2.5) * 0.45 + sat(-ndl) * 0.16; c += alb * alb * uSunCol * bk * tr * mix(0.35, 1.0, sh); }
  c += jellyLight(vP) * uSunCol * 0.30 * nl; vec3 R = reflect(-V, N); c += skyRefl(R, rough) * envBRDF(vec3(f0), rough, nv) * (0.35 + 0.65 * sat(N.y * 0.5 + 0.6)) * ao; c += min(sunSpec(N, V, max(rough, 0.10), vec3(f0)), vec3(9.0)) * uSunCol * sh; c += em;
  gl_FragColor = vec4(fogged(c, vP), alpha);
}`;
export function kitMaterial(o = {}) {
  const u = { uNearOn: nearOn, uMe: meAt, uAtlas: { value: o.atlas || null }, uT: o.uT || { value: 0 }, uLamp: o.uLamp || { value: 0 }, ...(o.bodies ? { uBody: { value: o.bodies.tex } } : {}) }, defines = o.bodies ? { DYN: 1 } : {};
  const m = mk({ uniforms: u, defines, vertexShader: VERT, fragmentShader: nearify(FRAG, true), side: T.DoubleSide, alphaToCoverage: true }); m.userData.depth = mk({ uniforms: u, defines, vertexShader: VERT, fragmentShader: 'flat varying vec4 vM; void main(){ if (vM.x > 2.5 && vM.x < 3.5 && vM.y > 0.5 && vM.y < 1.5) discard; gl_FragColor = vec4(1.0); }', side: T.DoubleSide, colorWrite: false }); return m;
}
