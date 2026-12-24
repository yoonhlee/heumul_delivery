// 나무와 풀. 줄기는 빈 자리를 찾아 뻗는 방식(공간 식민)으로 길러 내고, 잎은 직접 그린 가지 그림을 카드로 붙인다.
import * as T from '../../vendor/three.module.js';
import { COMMON, CUTAWAY, U } from './glsl.js';
import { mk } from './materials.js';
import { mulberry32 } from '../sim/rng.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ── 잎 그림 네 칸: 넓은잎, 벚꽃, 솔잎, 풀 ─────────────────
const CELL = 512;
function paintAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = CELL * 2; const g = c.getContext('2d', { willReadFrequently: true }), R = mulberry32(77), rr = (a, b) => a + (b - a) * R();
  const hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`, cell = (i, j, f) => { g.save(); g.beginPath(); g.rect(i * CELL, j * CELL, CELL, CELL); g.clip(); g.translate(i * CELL + CELL / 2, j * CELL + CELL / 2); f(); g.restore(); };
  const leaf = (x, y, a, len, w, col, vein) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.25, -w, len * 0.7, -w * 0.85, len, 0); g.bezierCurveTo(len * 0.7, w * 0.85, len * 0.25, w, 0, 0); const gr = g.createLinearGradient(0, -w, 0, w); gr.addColorStop(0, col[0]); gr.addColorStop(0.5, col[1]); gr.addColorStop(1, col[2]); g.fillStyle = gr; g.fill(); g.strokeStyle = vein; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.92, 0); for (let i = 1; i < 5; i++) { const u = i / 5.5 * len; g.moveTo(u, 0); g.lineTo(u + len * 0.13, -w * 0.52); g.moveTo(u, 0); g.lineTo(u + len * 0.13, w * 0.52); } g.stroke(); g.restore(); };
  const twig = (pts, w, col) => { g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = w; g.beginPath(); g.moveTo(...pts[0]); g.quadraticCurveTo(...pts[1], ...pts[2]); g.stroke(); };
  // 넓은잎 가지
  cell(0, 0, () => { const L1 = []; for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * 0.42 + rr(-0.15, 0.15), l = rr(120, 215); const p0 = [0, 190 - Math.abs(k - 4) * 8], p2 = [Math.cos(a) * l * 1.02, 60 + Math.sin(a) * l], p1 = [p0[0] + (p2[0] - p0[0]) * 0.35, p0[1] + (p2[1] - p0[1]) * 0.65]; twig([p0, p1, p2], 4, '#5a4a30'); for (let i = 0; i < 11; i++) { const t = 0.2 + 0.8 * i / 10, x = (1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * p1[0] + t * t * p2[0], y = (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * p1[1] + t * t * p2[1]; L1.push([x, y, a + (i % 2 ? 1 : -1) * rr(0.5, 1.15) * (i === 10 ? 0.1 : 1), rr(46, 74)]); } }
    for (let i = L1.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [L1[i], L1[j]] = [L1[j], L1[i]]; } L1.forEach(([x, y, a, l], i) => { const d = 21 + 24 * (i / L1.length) + rr(-5, 5), h = rr(78, 100), s = rr(24, 36); leaf(clamp(x, -205, 205), clamp(y, -205, 215), a, l, l * 0.27, [hsl(h, s, d + 8), hsl(h, s, d), hsl(h, s - 4, d - 7)], hsl(h, s - 10, d + 13)); }); });
  // 벚꽃 덩어리
  cell(1, 0, () => { twig([[-20, 235], [10, 60], [-8, -120]], 9, '#3c2a26'); twig([[0, 120], [70, 40], [130, -40]], 6, '#3c2a26'); twig([[0, 60], [-80, 10], [-140, -70]], 6, '#3c2a26'); const F = []; const cl = [[0, -130, 95], [130, -50, 85], [-140, -78, 85], [0, 0, 100], [95, 70, 75], [-90, 60, 80], [-30, -60, 90], [70, -130, 60]]; for (const [x, y, r] of cl) for (let i = 0; i < 34; i++) { const a = R() * 6.28, q = Math.sqrt(R()) * r; F.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); }
    F.forEach(([x, y], i) => { const k = i / F.length, s = rr(14, 22), rot = R() * 6.28, sq = rr(0.62, 1), sh = 68 + 21 * Math.min(1, k * 1.15) + rr(-5, 4); g.save(); g.translate(clamp(x, -218, 218), clamp(y, -218, 218)); g.rotate(rot); g.scale(1, sq); for (let p = 0; p < 5; p++) { g.save(); g.rotate(p * 1.2566); const gr = g.createRadialGradient(0, 0, 2, 0, -s * 0.5, s); gr.addColorStop(0, hsl(344, 58, sh - 14)); gr.addColorStop(0.4, hsl(347, 44, sh)); gr.addColorStop(1, hsl(350, 40, sh + 3)); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-s * 0.62, -s * 0.35, -s * 0.5, -s * 1.02, -s * 0.1, -s * 0.98); g.lineTo(0, -s * 0.86); g.lineTo(s * 0.1, -s * 0.98); g.bezierCurveTo(s * 0.5, -s * 1.02, s * 0.62, -s * 0.35, 0, 0); g.fill(); g.restore(); } g.fillStyle = hsl(344, 48, 60); g.beginPath(); g.arc(0, 0, s * 0.1, 0, 7); g.fill(); g.strokeStyle = 'rgba(214,130,145,.45)'; g.lineWidth = 1; for (let p = 0; p < 7; p++) { const a = p * 0.9; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * s * 0.4, Math.sin(a) * s * 0.4); g.stroke(); } g.restore(); });
    for (let i = 0; i < 6; i++) leaf(rr(-150, 150), rr(-120, 120), R() * 6.28, rr(34, 50), 10, [hsl(28, 44, 42), hsl(40, 42, 38), hsl(60, 38, 32)], hsl(40, 40, 48)); });
  // 솔가지: 가지 끝마다 바늘잎이 사방으로 터져 나온 솔잎 뭉치. 멀어져도 삐죽삐죽함이 남도록 바늘을 가닥가닥 모아 그린다
  cell(0, 1, () => {
    const st = (P, w) => { g.strokeStyle = '#5e4028'; g.lineCap = 'round'; g.lineWidth = w; g.beginPath(); g.moveTo(P[0], P[1]); g.quadraticCurveTo(P[2], P[3], P[4], P[5]); g.stroke(); };
    const T0 = [[-6, -120, 1.0], [-128, -62, 0.92], [122, -74, 0.95], [-92, 62, 0.86], [86, 52, 0.88], [4, 14, 0.9]], Q = []; for (const [x, y] of T0) st([0, 250, x * 0.18, y * 0.35 + 120, x, y + 18], 6);
    T0.forEach(([x, y, k], ti) => { const ax = Math.atan2(y - 170, x * 1.15), n = 15; for (let i = 0; i < n; i++) { const e = (i + 0.5) / n * 2 - 1, a = ax + e * 2.25 + rr(-0.07, 0.07), L = (118 - 34 * Math.abs(e) ** 1.6) * k * rr(0.86, 1.1), bx = x - Math.cos(ax) * rr(0, 34), by = y - Math.sin(ax) * rr(0, 34); for (let j = 0; j < 13; j++) Q.push([bx + rr(-3, 3), by + rr(-3, 3), a + rr(-0.105, 0.105), L * rr(0.78, 1.05), Math.abs(e), ti * 0.01 + R()]); } });
    Q.sort((p, q) => q[4] * 0.6 + q[5] * 0.7 - p[4] * 0.6 - p[5] * 0.7); Q.forEach(([x, y, a, l, e], i) => { const k = i / Q.length, cv = rr(-0.10, 0.10), ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l, mx = x + Math.cos(a + cv) * l * 0.5, my = y + Math.sin(a + cv) * l * 0.5, h = rr(92, 122), sa = rr(20, 34), li = 10 + 21 * k * (1 - 0.35 * e) + rr(-2, 4), gr = g.createLinearGradient(x, y, ex, ey); gr.addColorStop(0, hsl(h - 34, sa, li * 0.62)); gr.addColorStop(0.3, hsl(h, sa, li * 0.85)); gr.addColorStop(1, hsl(h - 18, sa + 8, li + 13)); g.strokeStyle = gr; g.lineWidth = rr(1.8, 2.9); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, clamp(ex, -246, 246), clamp(ey, -246, 246)); g.stroke(); });
    for (const [x, y, k] of T0) { g.fillStyle = '#8a6a44'; g.beginPath(); g.ellipse(x, y, 5 * k, 9 * k, 0, 0, 7); g.fill(); } // 겨울눈
  });
  // 풀포기
  cell(1, 1, () => { for (let i = 0; i < 140; i++) { const x0 = rr(-90, 90), a = -Math.PI / 2 + x0 / 170 + rr(-0.28, 0.28), l = rr(210, 440), ex = clamp(x0 + Math.cos(a) * l * 0.8, -238, 238), ey = Math.max(-238, 250 + Math.sin(a) * l), w = rr(4.5, 8.5), k = i / 140; g.fillStyle = hsl(rr(70, 98), rr(24, 38), 15 + 22 * k + rr(-3, 4)); g.beginPath(); g.moveTo(x0 - w, 256); g.quadraticCurveTo(x0 + (ex - x0) * 0.25 - w, 256 - l * 0.55, ex, ey); g.quadraticCurveTo(x0 + (ex - x0) * 0.25 + w, 256 - l * 0.5, x0 + w, 256); g.fill(); } });
  return alphaMips(g, CELL * 2);
}
// 밉맵을 손수 만든다: 투명한 곳은 이웃 색으로 채우고, 멀어져도 잎의 넓이(알파)가 줄지 않게 (그림은 2×2칸)
export function alphaMips(g, N) {
  const CELL = N / 2, base = g.getImageData(0, 0, N, N).data; const avg = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([ci, cj]) => { let r = 0, gg = 0, b = 0, w = 0; for (let y = cj * CELL; y < (cj + 1) * CELL; y += 4) for (let x = ci * CELL; x < (ci + 1) * CELL; x += 4) { const k = (y * N + x) * 4, a = base[k + 3]; r += base[k] * a; gg += base[k + 1] * a; b += base[k + 2] * a; w += a; } return [r / w, gg / w, b / w]; });
  let cur = new Float32Array(N * N * 4); for (let i = 0; i < N * N; i++) { const a = base[i * 4 + 3] / 255; for (let k = 0; k < 3; k++) cur[i * 4 + k] = (base[i * 4 + k] / 255) ** 2.2 * a; cur[i * 4 + 3] = a; }
  const cov = (d, n, ci, cj, s) => { const h = n / 2; let c0 = 0; for (let y = cj * h; y < (cj + 1) * h; y++) for (let x = ci * h; x < (ci + 1) * h; x++) if (d[(y * n + x) * 4 + 3] * s > 0.5) c0++; return c0 / (h * h); };
  const mips = []; let n = N; const target = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => cov(cur, N, i, j, 1));
  while (true) {
    const out = new Uint8Array(n * n * 4), sc = n >= 8 ? [0, 1, 2, 3].map((q) => { const ci = q & 1, cj = q >> 1; if (n === N) return 1; let lo = 1, hi = 5; for (let it = 0; it < 9; it++) { const m = (lo + hi) / 2; if (cov(cur, n, ci, cj, m) < target[q]) lo = m; else hi = m; } return (lo + hi) / 2; }) : [1.6, 1.6, 1.6, 1.6];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = (y * n + x) * 4, q = (x >= n / 2 ? 1 : 0) + (y >= n / 2 ? 2 : 0), a = cur[k + 3], f = Math.min(1, a * 6); for (let c2 = 0; c2 < 3; c2++) { const col = a > 0.002 ? (cur[k + c2] / a) ** (1 / 2.2) * 255 : avg[q][c2]; out[k + c2] = clamp(col * f + avg[q][c2] * (1 - f), 0, 255); } out[k + 3] = clamp(a * sc[q], 0, 1) * 255; }
    mips.push({ data: out, width: n, height: n }); if (n === 1) break; const m = n / 2, nx = new Float32Array(m * m * 4); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let c2 = 0; c2 < 4; c2++) nx[(y * m + x) * 4 + c2] = (cur[(y * 2 * n + x * 2) * 4 + c2] + cur[(y * 2 * n + x * 2 + 1) * 4 + c2] + cur[((y * 2 + 1) * n + x * 2) * 4 + c2] + cur[((y * 2 + 1) * n + x * 2 + 1) * 4 + c2]) / 4; cur = nx; n = m;
  }
  const t = new T.DataTexture(mips[0].data, N, N, T.RGBAFormat); t.mipmaps = mips; t.generateMipmaps = false; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 8; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}

// ── 재질 ────────────────────────────────────────
export const LEAF_V = /* glsl */`
attribute vec4 tint; attribute vec2 wd;
varying vec3 vP, vN; varying vec4 vT; varying vec2 vU; varying float vK;
uniform float uTime;
void main(){
  mat4 M = modelMatrix * instanceMatrix; vec4 w = M * vec4(position, 1.0); vec3 o = M[3].xyz; float ph = o.x * 0.35 + o.z * 0.23;
  float gust = 0.55 + 0.45 * sin(uTime * 0.37 + ph * 0.4) * sin(uTime * 0.23 + 1.7); float t = uTime * 1.15 + ph;
  w.x += (sin(t) * 0.6 + sin(t * 2.3 + w.y) * 0.25) * 0.035 * wd.x * gust; w.z += (cos(t * 0.83) * 0.6 + sin(t * 1.9 + w.x) * 0.25) * 0.03 * wd.x * gust;
  if (wd.y >= 0.0) { float f = uTime * 3.4 + wd.y * 40.0; w.xyz += vec3(sin(f), sin(f * 1.31 + 1.0) * 0.7, cos(f * 0.87)) * 0.013 * gust * min(1.0, wd.x); }
  vP = w.xyz; vN = normalize(mat3(M) * normal); vT = tint; vK = wd.y;
#ifdef USE_INSTANCING_COLOR
  if (wd.y >= 0.0) vT.rgb *= instanceColor;
#endif
  vU = uv; gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const LEAF_F = /* glsl */`
varying vec3 vP, vN; varying vec4 vT; varying vec2 vU; varying float vK; uniform sampler2D uAtlas;
float bark(vec2 u){ return texture2D(uNoise, vec2(u.x * 0.9, u.y * 0.16)).b + texture2D(uNoise, u * vec2(1.5, 0.6)).g * 0.5; }
void main(){
  cutaway(vP, gl_FragCoord.xy); vec3 V = normalize(uEye - vP); vec3 N = normalize(vN), alb = vT.rgb; float a = 1.0, thin = 0.0;
  if (vK >= 0.0) { vec4 t = texture2D(uAtlas, vU); vec3 gn = normalize(cross(dFdx(vP), dFdy(vP)) + 1e-9); a = t.a * smoothstep(0.05, 0.26, abs(dot(gn, V))); alb *= t.rgb * t.rgb * 0.86; thin = vT.a >= 2.0 ? 0.0 : 1.0; }
  else { float b = texture2D(uNoise, vec2(vU.x * 0.9, vU.y * 0.16)).b, h = texture2D(uNoise, vU * vec2(1.5, 0.6)).g; alb *= 0.55 + 0.55 * smoothstep(0.02, 0.3, b) + 0.35 * (h - 0.5); vec3 dx = dFdx(vP), dy = dFdy(vP); float hh = b + h * 0.5; vec2 gu = (vec2(bark(vU + vec2(0.012, 0.0)), bark(vU + vec2(0.0, 0.03))) - hh) / vec2(0.012, 0.03); float hx = dot(gu, dFdx(vU)), hy = dot(gu, dFdy(vU)); vec3 r1 = cross(dy, N), r2 = cross(N, dx); float d = dot(dx, r1); N = normalize(abs(d) * N - 0.02 * sign(d) * (hx * r1 + hy * r2) + 1e-9 * N); if (!gl_FrontFacing) N = -N; }
#ifdef A2C
  if (vK >= 0.0) { a = clamp((a - 0.5) / max(fwidth(a), 0.02) + 0.5, 0.0, 1.0); if (a < 0.02) discard; }
#else
  if (a < 0.5) discard; a = 1.0;
#endif
  float ao = vT.a; float nl = dot(N, uSunDir), sh = shadowS(vP + uSunDir * (thin > 0.0 ? 0.10 : 0.03), N, 0.6, gl_FragCoord.xy) * shadowD(vP, N, 0.6, gl_FragCoord.xy, 0.03);
  float wrap = thin > 0.0 ? sat((nl + 0.45) / 1.45) : sat(nl); wrap = thin > 0.0 ? wrap * wrap * 1.15 : wrap;
  vec3 c = alb * ((hemi(N) + lvol(vP, N)) * ao * mix(1.0, ssao(), 0.7) * 0.92 + uSunCol * wrap * sh * mix(0.75, 1.0, ao));
  if (thin > 0.0) { float bk = pow(sat(dot(-V, uSunDir) * 0.5 + 0.5), 3.0); c += alb * mix(vec3(1.0), alb / max(max(alb.r, alb.g), max(alb.b, 0.05)), 0.5) * uSunCol * (0.05 + 0.60 * bk) * sh * (0.35 + 0.65 * ao); }
  gl_FragColor = vec4(fogged(c, vP), a);
}`;
let ATLAS = null;
export function leafMaterial(msaa) { ATLAS ||= paintAtlas(); const m = mk({ uniforms: { uAtlas: { value: ATLAS } }, defines: msaa ? { A2C: 1 } : {}, vertexShader: LEAF_V, fragmentShader: COMMON + CUTAWAY + LEAF_F, side: T.DoubleSide }); m.alphaToCoverage = !!msaa; return m; }
export function leafDepth() { return mk({ uniforms: { uAtlas: { value: ATLAS } }, vertexShader: LEAF_V, fragmentShader: 'varying vec3 vP, vN; varying vec4 vT; varying vec2 vU; varying float vK; uniform sampler2D uAtlas; void main(){ if (vK >= 0.0 && texture2D(uAtlas, vU).a < 0.42) discard; gl_FragColor = vec4(1.0); }', side: T.DoubleSide, colorWrite: false }); }

// ── 기르기 ───────────────────────────────────────
export class Buf { constructor() { this.p = []; this.n = []; this.u = []; this.t = []; this.w = []; this.i = []; } v(p, n, u, v, t, w) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.t.push(...t); this.w.push(...w); return this.p.length / 3 - 1; }
  geo() { const g = new T.BufferGeometry(), f = (a, k) => new T.Float32BufferAttribute(a, k); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('tint', f(this.t, 4)); g.setAttribute('wd', f(this.w, 2)); g.setIndex(this.i); return g; } }

const KIND = {
  cherry: { bark: [0.17, 0.12, 0.105], cell: [1, 0], h: 5.4, trunk: 1.25, lean: 0.3, tip: 0.013, e: 2.35, tint: [1.08, 1.0, 1.02], card: 0.62, cards: 640,
    blobs: (R) => { const o = [[0, 4.1, 0, 1.75, 1.15, 1.75]]; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + R() * 0.5, q = 1.35 + R() * 0.5; o.push([Math.cos(a) * q, 3.3 + R() * 1.0, Math.sin(a) * q, 1.15 + R() * 0.3, 0.85 + R() * 0.2, 1.15 + R() * 0.3]); } return o; } },
  broad: { bark: [0.26, 0.21, 0.165], cell: [0, 0], h: 6.2, trunk: 1.7, lean: 0.16, tip: 0.013, e: 2.3, tint: [1.05, 1.08, 0.92], card: 0.78, cards: 620,
    blobs: (R) => { const o = [[0, 4.9, 0, 1.7, 1.5, 1.7]]; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + R() * 0.6, q = 1.15 + R() * 0.6; o.push([Math.cos(a) * q, 3.6 + R() * 1.7, Math.sin(a) * q, 1.1 + R() * 0.35, 0.95 + R() * 0.25, 1.1 + R() * 0.35]); } return o; } },
  pine: { bark: [0.40, 0.215, 0.13], cell: [0, 1], h: 7, trunk: 6.2, lean: 0.7, tip: 0.016, e: 2.3, tint: [0.60, 0.68, 0.70], card: 0.66, cards: 1450, flat: true,
    blobs: (R, top, at) => { const o = [], a0 = R() * 6.28; for (const [q0, q1, y0, y1, r0, r1] of [[0.0, 0.25, 6.6, 6.8, 0.75, 0.95], [0.7, 1.0, 6.2, 6.5, 0.65, 0.85], [0.8, 1.15, 6.0, 6.3, 0.65, 0.9], [1.25, 1.65, 5.5, 5.8, 0.7, 0.95], [1.3, 1.7, 5.25, 5.6, 0.65, 0.95], [1.7, 2.1, 4.85, 5.1, 0.75, 1.0], [1.5, 1.95, 4.5, 4.75, 0.6, 0.85], [1.9, 2.35, 4.05, 4.3, 0.65, 0.9], [1.5, 1.9, 3.55, 3.75, 0.45, 0.6]]) { const a = a0 + o.length * 2.4 + R() * 0.7, q = q0 + R() * (q1 - q0), r = r0 + R() * (r1 - r0); const y = y0 + R() * (y1 - y0), c = at(y - 0.3); const rr2 = r * (0.74 + R() * 0.3); o.push([c.x + Math.cos(a) * q, y, c.z + Math.sin(a) * q, rr2, 0.13 + R() * 0.08, rr2 * (0.62 + R() * 0.5)]); } return o; } },
};
function grow(kind, seed, lod) {
  const K = KIND[kind], R = mulberry32(seed), rr = (a, b) => a + (b - a) * R(); const la = R() * 6.28, nodes = [], D = 0.2; const bend = rr(0.5, 1) * (R() < 0.5 ? 1 : -1);
  const tp = (t) => { const y = K.trunk * t, s = K.lean; return V(Math.cos(la) * s * (Math.sin(t * 2.4 * bend) * 0.8), y, Math.sin(la) * s * Math.sin(t * 2.4 * bend + 0.4 * t)).add(K.flat ? V(0.2 * Math.sin(t * 7.5 + la * 3) * t ** 0.5, 0, 0.17 * Math.sin(t * 6.1 + la * 5 + 1) * t ** 0.5) : V()); }; const top = tp(1.15);
  const blobs = K.blobs(R, top, (y) => tp(clamp(y / K.trunk, 0, 1))); const nT = Math.ceil(K.trunk / D); for (let i = 0; i <= nT; i++) nodes.push({ p: tp(i / nT), par: i - 1, kids: 0 });
  if (K.flat) for (const b of blobs.slice(1)) { // 소나무: 줄기에서 층마다 가지를 내어 솔가지 받침에 잇는다
    const i0 = clamp(Math.round((b[1] - rr(0.35, 0.75)) / D), 8, nT - 1), p0 = nodes[i0].p, e = V(b[0], b[1] - 0.06, b[2]), h = e.clone().sub(p0).setY(0), L0 = h.length(); h.normalize(); e.addScaledVector(h, b[3] * 0.45); const sd = V(-h.z, 0, h.x), w = rr(-0.22, 0.22), dr = rr(-0.16, 0.05), n = Math.max(3, Math.ceil(e.distanceTo(p0) / D)); let par = i0;
    for (let k = 1; k <= n; k++) { const u = k / n; nodes.push({ p: p0.clone().lerp(e, u).addScaledVector(sd, Math.sin(u * 5.2) * w * L0 * 0.5).add(V(0, Math.sin(u * 3.14) * dr, 0)), par, kids: 0 }); par = nodes.length - 1; } }
  const A = []; const per = Math.round((K.flat ? 260 : 300) / blobs.length); for (const b of blobs) for (let i = 0; i < per; i++) { const d = V(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(Math.cbrt(R())); A.push({ p: V(b[0] + d.x * b[3], b[1] + d.y * b[4], b[2] + d.z * b[5]), n: -1, d: 1e9 }); }
  const DK = 0.36, upd = (from) => { for (const a of A) for (let i = from; i < nodes.length; i++) { const d = a.p.distanceTo(nodes[i].p); if (d < a.d) { a.d = d; a.n = i; } } }; upd(K.flat ? nT : Math.max(0, nT - 3)); 
  for (let it = 0; it < 80 && A.length; it++) { const dir = new Map(); for (const a of A) { const q = dir.get(a.n) || dir.set(a.n, V()).get(a.n); q.add(a.p.clone().sub(nodes[a.n].p).normalize()); } const from = nodes.length; for (const [i, d] of dir) { const par = nodes[i]; if (par.kids > 3) continue; const pd = par.par >= 0 ? par.p.clone().sub(nodes[par.par].p).normalize() : V(0, 1, 0); d.normalize().addScaledVector(pd, 0.55).add(V(rr(-0.22, 0.22), rr(-0.2, 0.2) + (K.flat ? 0 : 0.05), rr(-0.22, 0.22))).normalize(); nodes.push({ p: par.p.clone().addScaledVector(d, D), par: i, kids: 0 }); par.kids++; } if (from === nodes.length) break; upd(from); for (let k = A.length - 1; k >= 0; k--) if (A[k].d < DK) A.splice(k, 1); }
  // 굵기: 갈라진 가지들을 합치면 어미 가지가 된다
  const r = nodes.map(() => 0), best = nodes.map(() => -1); for (let i = nodes.length - 1; i > 0; i--) { r[i] = r[i] ? r[i] ** (1 / K.e) : K.tip; const p = nodes[i].par; r[p] += r[i] ** K.e; if (best[p] < 0 || r[i] > r[best[p]]) best[p] = i; } r[0] = r[0] ** (1 / K.e); for (let i = 0; i < nT; i++) r[i] *= 1 + 0.55 * Math.exp(-i * 0.9); 
  const scale = (kind === 'pine' ? 0.135 : kind === 'cherry' ? 0.15 : 0.17) / r[Math.min(3, nT)]; for (let i = 0; i < r.length; i++) r[i] = Math.max(0.008, r[i] * Math.pow(scale, clamp(r[i] / r[2], 0, 1)));
  const B = new Buf(); const cc = V(); let cy = 0; for (const b of blobs) { cc.add(V(b[0], b[1], b[2])); cy = Math.max(cy, b[1] + b[4]); } cc.divideScalar(blobs.length);
  const aoAt = (p) => { let q = 9, nb = null; for (const b of blobs) { const d = Math.hypot((p.x - b[0]) / b[3], (p.y - b[1]) / b[4], (p.z - b[2]) / b[5]); if (d < q) { q = d; nb = b; } } const f = clamp((q - 0.3) / 0.75, 0, 1), up = clamp((p.y - nb[1]) / nb[4] * 0.5 + 0.5, 0, 1); return { ao: K.flat ? 0.16 + 0.84 * clamp(up * 1.25 - 0.15, 0, 1) ** 1.3 : (0.42 + 0.58 * f * f * (3 - 2 * f)) * (0.55 + 0.45 * up), nb, q }; };
  // 가지 관
  const starts = [0]; nodes.forEach((n, i) => { if (i && best[n.par] !== i) starts.push(i); }); const minR = lod ? 0.03 : 0.0105;
  for (const s of starts) { let chain = s ? [nodes[s].par] : [], i = s; while (i >= 0) { chain.push(i); i = best[i]; } if (r[s] < minR || chain.length < 2) continue; const rad0 = s ? Math.min(r[nodes[s].par], r[s] * 1.15) : r[0]; const pts = chain.map((k) => nodes[k].p), sm = pts.map((p, k) => k === 0 || k === pts.length - 1 ? p.clone() : p.clone().multiplyScalar(0.5).addScaledVector(pts[k - 1], 0.25).addScaledVector(pts[k + 1], 0.25)); if (!s) sm[0].y -= 0.5; const seg = lod ? 4 : r[s] > 0.09 ? 10 : r[s] > 0.04 ? 6 : r[s] > 0.02 ? 4 : 3; let N0 = V(1, 0, 0.3), vlen = 0, prev = null;
    sm.forEach((p, k) => { if (lod && k % 2 && k < sm.length - 1) return; const t = sm[Math.min(sm.length - 1, k + 1)].clone().sub(sm[Math.max(0, k - 1)]).normalize(); N0.addScaledVector(t, -N0.dot(t)).normalize(); const b = t.clone().cross(N0), rad = k === 0 ? rad0 : k === sm.length - 1 ? r[chain[k]] * 0.5 : r[chain[k]]; if (k) vlen += p.distanceTo(sm[k - 1]); const sw = clamp((p.y - 0.6) / 3, 0, 1.6), ao = 0.55 + 0.45 * (p.y < K.trunk ? 1 : clamp(aoAt(p).ao, 0, 1)); const up = kind === 'pine' ? clamp((p.y - 1.2) / 2.5, 0, 1) : 0, bc = kind === 'pine' ? [0.2 + 0.26 * up, 0.155 + 0.075 * up, 0.12 + 0.005 * up] : K.bark; const ring = [];
      for (let j = 0; j <= seg; j++) { const a = j / seg * 6.2832, n = N0.clone().multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a)); const wob = s === 0 && !lod ? 1 + 0.12 * Math.sin(a * 3 + k * 0.5) + 0.07 * Math.sin(a * 5 - k * 0.8) : 1; ring.push(B.v(p.clone().addScaledVector(n, rad * wob), n, j / seg * Math.max(0.35, rad * 6), vlen, [...bc, ao], [sw, -1])); } if (prev) for (let j = 0; j < seg; j++) B.i.push(prev[j], prev[j + 1], ring[j], ring[j], prev[j + 1], ring[j + 1]); prev = ring; }); }
  // 잎 카드
  const tw = []; nodes.forEach((n, i) => { if (i > nT && r[i] < (kind === 'pine' ? 0.022 : 0.03) && (!K.flat || aoAt(n.p).q < 1.25)) tw.push(i); }); const nC = lod ? Math.round(K.cards * 0.27) : K.cards, [cu, cv] = K.cell, col = V();
  for (let c = 0; c < nC; c++) { const i = tw[Math.floor(R() * tw.length)], n = nodes[i], p = n.p.clone().add((K.flat ? V(rr(-0.24, 0.24), rr(-0.1, 0.14), rr(-0.24, 0.24)) : V(rr(-0.16, 0.16), rr(-0.12, 0.16), rr(-0.16, 0.16)))), { ao, nb } = aoAt(p); const out = V((p.x - nb[0]) / nb[3] ** 2, (p.y - nb[1]) / nb[4] ** 2, (p.z - nb[2]) / nb[5] ** 2).normalize(), gl = p.clone().sub(cc).normalize(), nrm = out.multiplyScalar(0.65).add(gl.multiplyScalar(0.5)).add(V(0, 0.32, 0)).normalize(); const sz = K.card * rr(0.72, 1.22) * (lod ? 1.75 : 1);
    let up, side; if (K.flat) { const a = R() * 6.28; const ox = (p.x - nb[0]) / nb[3], oz = (p.z - nb[2]) / nb[5]; const poke = R() < 0.3 ? 1 : 0; /* 가장자리로 삐죽 나온 새순 */ up = V(ox * (1.1 + poke) + Math.cos(a) * 0.6, 0.30 + R() * (poke ? 0.95 : 0.55), oz * (1.1 + poke) + Math.sin(a) * 0.6).normalize(); if (poke) p.addScaledVector(up, 0.16); } else { up = n.p.clone().sub(nodes[n.par].p).normalize().add(V(rr(-0.9, 0.9), rr(-0.7, 0.7), rr(-0.9, 0.9))).normalize(); } side = V(R() - 0.5, (R() - 0.5) * 0.6, R() - 0.5).cross(up).normalize(); const fn = side.clone().cross(up); if (fn.dot(nrm) < 0) { side.negate(); fn.negate(); }
    const br = rr(0.84, 1.16), hue = rr(-0.07, 0.07), sw = clamp((p.y - 0.6) / 3, 0, 1.6) + 0.35, ph = R(); col.set(K.tint[0] * br * (1 + hue), K.tint[1] * br, K.tint[2] * br * (1 - hue)); if (kind === 'broad' && R() < 0.16) col.multiply(V(1.25, 1.18, 0.8)); const pq = K.flat ? p.clone().addScaledVector(up, sz * 0.32) : p; const id = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = pq.clone().addScaledVector(side, a * sz / 2).addScaledVector(up, b * sz / 2); const nn = (K.flat ? nrm.clone().multiplyScalar(0.5).add(V(0, 0.3, 0)).addScaledVector(up, 0.38) : nrm.clone()).multiplyScalar(0.86).addScaledVector(side, a * 0.24).addScaledVector(up, b * 0.24).addScaledVector(fn, 0.12).normalize(); id.push(B.v(q, nn, (cu + 0.5 + a * 0.49) / 2, (cv + 0.5 - b * 0.49) / 2, [col.x, col.y, col.z, ao], [sw, ph])); } B.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); }
  return B.geo();
}
export function bush(seed, cell, o) { const R = mulberry32(seed), rr = (a, b) => a + (b - a) * R(), B = new Buf(), [cu, cv] = cell; for (let c = 0; c < o.n; c++) { const a = R() * 6.28, q = Math.sqrt(R()), e = Math.acos(R() * 0.95), d = V(Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)); let p, up, nrm = d.clone().add(V(0, 0.45, 0)).normalize(), sz = o.s * rr(0.75, 1.25), ao; if (o.grass) { p = V(Math.cos(a) * q * o.r, sz * 0.42, Math.sin(a) * q * o.r); up = V(Math.cos(a) * q * 0.4 + rr(-0.15, 0.15), 1, Math.sin(a) * q * 0.4 + rr(-0.15, 0.15)).normalize(); } else { const k = 0.62 + 0.38 * R(); p = V(d.x * o.r * k, d.y * o.h * k + 0.05, d.z * o.r * k); up = d.clone().add(V(rr(-0.8, 0.8), rr(-0.2, 0.9), rr(-0.8, 0.8))).normalize(); } ao = o.grass ? 0.75 : clamp(0.38 + 0.62 * (p.y / o.h), 0.35, 1); const side = V(R() - 0.5, (R() - 0.5) * (o.grass ? 0.1 : 0.7), R() - 0.5).cross(up).normalize(); const br = rr(0.82, 1.18), ph = R(), id = []; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) id.push(B.v(p.clone().addScaledVector(side, x * sz / 2).addScaledVector(up, y * sz / 2), nrm.clone().addScaledVector(side, x * 0.25).normalize(), (cu + 0.5 + x * 0.49) / 2, (cv + 0.5 - y * 0.49) / 2, [br * 1.05, br * 1.08, br * 0.9, ao * (y < 0 ? 0.6 : 1)], [clamp(p.y + y * sz * 0.4, 0, 1) * (o.grass ? 1.8 : 0.7), ph])); B.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); } return B.geo(); }

const HILL_NEAR = [[0, 0], [0, -20], [8, -32], [21, -32], [36, -32], [50, -32]];
export function buildPlants(town, msaa) {
  const group = new T.Group(), mat = leafMaterial(msaa), depth = leafDepth(), casters = [], m4 = new T.Matrix4(), q = new T.Quaternion(), UP = V(0, 1, 0), R = mulberry32(9); const add = (geo, list, cast) => { if (!list.length) return; const m = new T.InstancedMesh(geo, mat, list.length); list.forEach((o, i) => { m.setMatrixAt(i, m4.compose(V(o.x, o.y, o.z), q.setFromAxisAngle(UP, o.ry), V(o.s, o.s * (o.sy || 1), o.s))); m.setColorAt(i, o.c || new T.Color(1, 1, 1)); }); m.frustumCulled = false; m.userData.depthMat = depth; m.instanceMatrix.needsUpdate = true; group.add(m); if (cast) casters.push(m); return m; };
  const near = (o) => { const pts = town.near || HILL_NEAR; return Math.min(...pts.map(([x, z]) => Math.hypot(o.x - x, o.z - z))); };
  let seed = 11; for (const k of ['cherry', 'broad', 'pine']) { const L0 = town.trees.filter((t) => t.k === k), hi = L0.filter((t) => near(t) < 27), lo = L0.filter((t) => near(t) >= 27); const put = (list, nv, lod) => { for (let v = 0; v < nv; v++) add(grow(k, seed++ * 131, lod), list.filter((_, i) => i % nv === v).map((t) => { const w = R(); return { ...t, ry: R() * 6.28, sy: 0.92 + R() * 0.18, c: k === 'cherry' ? new T.Color(1, 0.9 + w * 0.12, 0.93 + w * 0.09) : new T.Color(0.86 + w * 0.3, 0.92 + R() * 0.16, 0.85 + R() * 0.2) }; }), true); }; put(hi, 3, false); put(lo, 2, true); }
  const bs = [bush(5, [0, 0], { n: 34, r: 0.62, h: 0.75, s: 0.62 }), bush(6, [0, 0], { n: 26, r: 0.45, h: 0.95, s: 0.56 })], gr = bush(7, [1, 1], { n: 7, r: 0.35, s: 0.62, grass: true }); const B = town.bushes; for (let v = 0; v < 2; v++) add(bs[v], B.filter((b, i) => b.k < 0.42 && i % 2 === v).map((b) => ({ x: b.x, y: b.y - 0.08, z: b.z, s: b.s * 1.15, ry: R() * 6.28, c: town.dry ? new T.Color(1.2 + R() * 0.35, 0.92 + R() * 0.18, 2.0 + R() * 0.8) : new T.Color(0.8 + R() * 0.35, 0.86 + R() * 0.22, 0.75 + R() * 0.3) })), true);
  add(gr, B.filter((b) => b.k >= 0.42).map((b) => ({ x: b.x, y: b.y - 0.05, z: b.z, s: b.s, ry: R() * 6.28, c: town.dry ? new T.Color(1.9 + R() * 0.6, 1.05 + R() * 0.22, 1.7 + R() * 0.6) : new T.Color(0.9 + R() * 0.35, 0.92 + R() * 0.2, 0.7 + R() * 0.25) })), false);
  // 화분
  const pot = bush(21, [0, 0], { n: 13, r: 0.17, h: 0.36, s: 0.3 }), fl = bush(22, [1, 0], { n: 8, r: 0.19, h: 0.24, s: 0.135 }); const P = town.leaves; const pt = (l, green) => l.map((b) => ({ x: b.x, y: b.y - 0.02, z: b.z, s: (b.r || 0.2) / 0.22, ry: R() * 6.28, c: b.k === 'flower' && !green ? [new T.Color(1.15, 0.16, 0.13), new T.Color(1.2, 0.95, 0.22), new T.Color(1.1, 0.42, 0.72)][Math.floor(R() * 3)] : new T.Color(0.95, 1, 0.9) })); add(pot, pt(P, true), false); add(fl, pt(P.filter((b) => b.k === 'flower')).map((b) => ({ ...b, y: b.y + 0.2 * b.s })), false);
  return { group, casters, mat };
}
void U;

// 빨래: 줄에 매달려 바람에 펄럭인다
export function buildCloths(cloths, matId) {
  const p = [], n = [], c = [], m = [], f = [], idx = [], col = new T.Color();
  for (const k of cloths) { const cs = Math.cos(k.ry), sn = Math.sin(k.ry); col.set(k.c); const put = (u, v) => { const x = u * k.w, y = -v * k.h; p.push(k.x + x * cs, k.y + y, k.z - x * sn); n.push(sn, 0, cs); const pin = Math.abs(u) > 0.42 && v < 0.06; const d = 1 - 0.12 * v; c.push(col.r * d, col.g * d, col.b * d); m.push(matId); f.push(pin ? 0 : 0.15 + v * 1.5, k.ph + u * 1.2); return p.length / 3 - 1; };
    const quad = (u0, u1, v0, v1, nu, nv) => { const b = p.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) put(u0 + (u1 - u0) * i / nu, v0 + (v1 - v0) * j / nv); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i; idx.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); } };
    if (k.shirt) { quad(-0.36, 0.36, 0.0, 1, 4, 6); for (const s of [-1, 1]) { const b = p.length / 3; put(s * 0.36, 0.0); put(s * 0.36, 0.3); put(s * 0.66, 0.2); put(s * 0.6, 0.42); idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } } else quad(-0.5, 0.5, 0, 1, 5, 6); }
  const g = new T.BufferGeometry(); const F = (a, s) => new T.Float32BufferAttribute(a, s); g.setAttribute('position', F(p, 3)); g.setAttribute('normal', F(n, 3)); g.setAttribute('color', F(c, 3)); g.setAttribute('mid', F(m, 1)); g.setAttribute('flap', F(f, 2)); g.setIndex(idx); return g;
}
