// 도구마다 쓰는 모자. 플레이어는 늘 배달원의 뒷모습을 보므로, 뒤에서도 "무슨 도구인지" 한눈에 알아보게 한다.
//   잠자리채 = 밀짚모자, 올가미 = 카우보이 모자, 뚫어뻥 = 머리에 붙은 빨판, 멜빵 = 수건 머리띠, 쟁반 = 요리사 모자, 장갑 = 뽁뽁이 두건
// 실물 비율: 카우보이 모자는 높이 ≈ 챙 ≈ 머리 반지름보다 조금 크게, 요리사 모자는 머리띠 위로 부풀어 주름이 잡힌다.
import * as T from '../../vendor/three.module.js';
import { V, clamp, mix, sst } from './toolkit.js';

const PI2 = Math.PI * 2, _q = new T.Quaternion(), _p = V(), _s = V(), _m = new T.Matrix4(), _m2 = new T.Matrix4(), _e = new T.Euler();
// 쉬는 자세 머리의 겉면: 높이 y에서의 반지름과 가운데 z
const HEAD = [[1.20, 0.322, 0.02], [1.27, 0.325, 0.02], [1.35, 0.315, 0.02], [1.40, 0.290, 0.022], [1.45, 0.262, 0.018], [1.50, 0.222, 0.018], [1.55, 0.150, 0.020], [1.575, 0.075, 0.02], [1.585, 0, 0.02]];
const headR = (y) => { let i = 1; while (i < HEAD.length - 1 && HEAD[i][0] < y) i++; const a = HEAD[i - 1], b = HEAD[i], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); return mix(a[1], b[1], t); };
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// 점을 (줄, 칸) 격자로 받아 매끈한 법선까지 계산한다. f(j, i, o): 위치, c(j, i): [r, g, b], m(j): 거칠기
function sheet(R, C, f, c, m, closed = true) {
  const n = R * (C + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mid = new Float32Array(n), uv = new Float32Array(n * 2), idx = [], P = Array.from({ length: n }, () => V()), a = V(), b = V(), u = V();
  for (let j = 0; j < R; j++) for (let i = 0; i <= C; i++) f(j, closed ? i % C : i, P[j * (C + 1) + i]);
  for (let j = 0; j < R; j++) for (let i = 0; i <= C; i++) {
    const k = j * (C + 1) + i, at = (y, x) => P[clamp(y, 0, R - 1) * (C + 1) + (closed ? (x + C) % C : clamp(x, 0, C))];
    a.subVectors(at(j, i + 1), at(j, i - 1)); b.subVectors(at(j + 1, i), at(j - 1, i)); if (a.lengthSq() < 1e-10) a.subVectors(at(j + (j ? -1 : 1), i + 1), at(j + (j ? -1 : 1), i - 1)); u.crossVectors(b, a); if (u.lengthSq() < 1e-14) u.set(0, 1, 0); u.normalize();
    P[k].toArray(pos, k * 3); u.toArray(nor, k * 3); const q = c(j, closed ? i % C : i); col[k * 3] = q[0]; col[k * 3 + 1] = q[1]; col[k * 3 + 2] = q[2]; mid[k] = m(j); uv[k * 2] = i / C; uv[k * 2 + 1] = j / R;
    if (j < R - 1 && i < C) { const w = k + C + 1; idx.push(k, w, k + 1, k + 1, w, w + 1); }
  }
  return { pos, nor, col, mid, uv, idx };
}
function fuse(L) {
  let n = 0, k = 0; for (const s of L) { n += s.mid.length; k += s.idx.length; } const A = { position: [3, 'pos'], normal: [3, 'nor'], color: [3, 'col'], mid: [1, 'mid'], uv: [2, 'uv'] }, g = new T.BufferGeometry(), I = new Uint32Array(k);
  for (const [name, [w, key]] of Object.entries(A)) { const d = new Float32Array(n * w); let o = 0; for (const s of L) { d.set(s[key], o); o += s[key].length; } g.setAttribute(name, new T.BufferAttribute(d, w)); }
  let v = 0, o = 0; for (const s of L) { for (const x of s.idx) I[o++] = x + v; v += s.mid.length; } g.setIndex(new T.BufferAttribute(I, 1)); return g;
}
const rgb = (h) => { const c = new T.Color(h); return [c.r, c.g, c.b]; }, mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
// 돌려 만든 모양: P = [[반지름, 높이], …] (겉에서 안쪽 순서), bend: 모양을 휘는 함수
function lathe(P, C, col, mid, bend, cz = 0.02) { return sheet(P.length, C, (j, i, o) => { const th = i / C * PI2; o.set(Math.sin(th) * P[j][0], P[j][1], Math.cos(th) * P[j][0]); bend?.(o, th, j); o.z += cz; }, (j, i) => (typeof col === 'function' ? col(j, i, i / C * PI2) : col), typeof mid === 'function' ? mid : () => mid); }
function ball(x, y, z, rx, ry, rz, col, mid, tw = 0) { return sheet(9, 14, (j, i, o) => { const a = j / 8 * Math.PI, th = i / 14 * PI2; o.set(Math.sin(a) * Math.sin(th) * rx, Math.cos(a) * ry, Math.sin(a) * Math.cos(th) * rz); const c = Math.cos(tw), s = Math.sin(tw), u = o.x * c - o.y * s; o.y = o.x * s + o.y * c + y; o.x = u + x; o.z += z; }, () => col, () => mid); }
const spline = (K, n) => { const o = []; for (let i = 0; i < K.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, w = (q) => K[clamp(q, 0, K.length - 1)], a = w(i - 1), b = w(i), c = w(i + 1), d = w(i + 2); o.push([0, 1].map((x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t * t * t))); } o.push(K[K.length - 1]); return o; };

const MAKE = {
  // 밀짚을 땋은 끈을 정수리부터 빙빙 돌려 꿰맨 모자. 챙 끝은 올이 풀려 있다
  net(accent) {
    const B = 0.0205, path = spline([[0.004, 1.690], [0.10, 1.686], [0.185, 1.665], [0.232, 1.62], [0.250, 1.55], [0.262, 1.475], [0.285, 1.437], [0.36, 1.418], [0.45, 1.402], [0.535, 1.378]], 10), L = [0]; for (let i = 1; i < path.length; i++) L.push(L[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    const rows = path.map((q, i) => [q[0], q[1], L[i] / B]), S1 = rgb('#eccb80'), S2 = rgb('#c99a48'), brim = (o, th) => { const r = Math.hypot(o.x, o.z), t = clamp((r - 0.29) / 0.25, 0, 1); o.y += t * t * (0.030 * Math.sin(th * 2 + 0.6) + 0.014 * Math.sin(th * 5 + 1.3)); const e = clamp((r - 0.51) / 0.02, 0, 1); if (e > 0) { const f = (rnd(Math.round(th * 26.7)) * 0.016 - 0.004) * e; o.x += Math.sin(th) * f; o.z += Math.cos(th) * f; } };
    const under = [...rows].reverse().filter((_, i) => i % 5 === 0).filter((r) => r[0] > 0.22).map((r) => [r[0] - 0.002, r[1] - 0.009]);
    const rb = rgb(accent), top = lathe(rows, 168, S1, 0.72, brim); for (let k = 0; k < top.mid.length; k++) top.uv[k * 2 + 1] = rows[Math.floor(k / 169)][2]; return { main: [top], rest: [lathe(under, 60, mul(S2, 0.72), 0.85, brim), lathe([[0.2645, 1.462], [0.269, 1.468], [0.2585, 1.548], [0.253, 1.553]].reverse(), 60, rb, 0.62)] };
  },
  // 펠트를 눌러 만든 카우보이 모자: 가운데 골, 앞쪽 양옆 눌림, 옆이 말려 올라간 챙
  lasso(accent) {
    const F = rgb('#8a5427'), D = mul(F, 0.62), top = spline([[0.004, 1.735], [0.08, 1.738], [0.150, 1.728], [0.196, 1.695], [0.222, 1.63], [0.242, 1.55], [0.262, 1.475], [0.288, 1.440], [0.335, 1.429], [0.39, 1.424], [0.442, 1.424]], 6), edge = [[0.451, 1.420], [0.451, 1.411], [0.442, 1.407]], under = spline([[0.442, 1.407], [0.39, 1.408], [0.335, 1.412], [0.27, 1.42], [0.24, 1.44]], 4);
    const bend = (o, th) => { const r = Math.hypot(o.x, o.z), sx = Math.sin(th), cz = Math.cos(th); if (r < 0.265 && o.y > 1.5) { const h = clamp((o.y - 1.5) / 0.22, 0, 1), e = Math.exp(-Math.pow(o.x / 0.052, 2)); o.y -= h * h * 0.085 * e * (0.75 + 0.35 * clamp(o.z / 0.2, -1, 1)); const pin = h * Math.exp(-Math.pow((o.z - 0.12) / 0.09, 2)); o.x *= 1 - 0.34 * pin; o.z *= 1 + 0.12 * h; o.y -= 0.025 * h * clamp(-o.z / 0.2, -0.6, 1); } const t = clamp((r - 0.285) / 0.168, 0, 1); if (t > 0) { const s2 = sx * sx; o.y += t * t * (0.165 * s2 * s2 + 0.025 * s2 - 0.045 * cz * cz); o.x *= 1 - 0.18 * t * t * s2; o.z *= 1 + 0.06 * t; } };
    const felt = (j, i, th) => mul(F, 0.94 + 0.10 * rnd(Math.floor(th * 9) + j * 13)); return [lathe([...top, ...edge], 72, felt, 0.9, bend), lathe(under, 72, D, 0.92, bend), lathe([[0.2655, 1.468], [0.2705, 1.474], [0.2625, 1.512], [0.2565, 1.517]].reverse(), 48, rgb(accent), 0.5), ball(0.268, 1.493, 0.02, 0.012, 0.026, 0.026, rgb('#e6c25a'), -0.3)];
  },
  // 정수리에 뽁 붙은 뚫어뻥
  plunger() {
    const R = rgb('#ffbe1c'), W = rgb('#a9703a'); return [lathe(spline([[0.030, 1.700], [0.052, 1.696], [0.064, 1.678], [0.068, 1.655], [0.100, 1.646], [0.150, 1.622], [0.190, 1.580], [0.212, 1.535], [0.222, 1.495], [0.236, 1.478], [0.236, 1.466], [0.215, 1.462]], 4), 40, R, 0.34, null), lathe([[0.001, 2.075], [0.020, 2.073], [0.033, 2.060], [0.036, 2.035], [0.036, 1.955], [0.030, 1.945], [0.0285, 1.94], [0.027, 1.80], [0.029, 1.69]], 16, (j) => (j < 6 ? rgb('#e8412f') : W), (j) => (j < 6 ? 0.4 : 0.55), null)];
  },
  // 땀 닦는 수건을 꼬아 두른 머리띠, 매듭은 뒤통수에
  strap() {
    const A = rgb('#f3f1ea'), S = rgb('#2f6fd6'), C = 110, K = 16, tw = 9, L = [sheet(C, K, (j, i, o) => { const th = j / (C - 1) * PI2 + Math.PI, a = i / K * PI2 + tw / 2 * th, y0 = 1.385 + 0.035 * Math.cos(th), R = headR(y0) + 0.012, m = 0.040 * (1 + 0.17 * Math.cos(2 * a - tw * th)) * (0.82 + 0.18 * Math.cos(th)); o.set(Math.sin(th) * (R + Math.cos(a) * m), y0 + Math.sin(a) * m * 1.12, 0.02 + Math.cos(th) * (R + Math.cos(a) * m)); }, (j, i) => { const k = Math.cos(2 * i / K * PI2), s = i === 2 || i === 3; return mul(s ? S : A, 0.70 + 0.30 * clamp(k * 0.8 + 0.6, 0, 1)); }, () => 0.95)];
    const z = -0.315, y = 1.352; L.push(ball(0, y, z, 0.046, 0.054, 0.042, mul(A, 0.96), 0.95, 0.4)); for (const s of [-1, 1]) L.push(sheet(12, 10, (j, i, o) => { const t = j / 11, a = -i / 10 * PI2, w = 0.030 + 0.050 * t, th = 0.014 * (1 - t * 0.5); o.set(s * (0.02 + 0.13 * t + 0.02 * Math.sin(t * 5)) + Math.cos(a) * w * 0.75, y - 0.02 - 0.135 * t * t - 0.03 * t + s * Math.cos(a) * w * 0.55 * (1 - t * 0.4), z - 0.012 - 0.06 * Math.sin(t * 2.4) + Math.sin(a) * th); }, (j) => mul(j === 9 || j === 10 ? S : A, 0.94), () => 0.95)); return L;
  },
  // 빳빳한 띠 위로 부풀어 오른 요리사 모자. 주름은 띠에서 시작해 위로 가며 풀린다
  tray(accent) {
    const A = rgb('#f7f6f2'), C = 132, band = [[0.262, 1.565], [0.2785, 1.560], [0.2805, 1.50], [0.283, 1.425], [0.279, 1.415], [0.262, 1.413]], puff = spline([[0.004, 1.905], [0.12, 1.917], [0.235, 1.900], [0.318, 1.845], [0.345, 1.765], [0.325, 1.680], [0.288, 1.605], [0.268, 1.550]], 6), N = puff.length;
    return [lathe(puff, C, (j, i, th) => { const v = j / (N - 1); return mul(A, 1 - 0.30 * sst(0.12, 0.9, v) * (0.5 - 0.5 * Math.cos(th * 22))); }, 0.92, (o, th, j) => { const v = j / (N - 1), k = sst(0.05, 0.75, v), f = 1 - 0.055 * k * (0.5 - 0.5 * Math.cos(th * 22)) + 0.05 * (1 - k) * Math.sin(th * 3 + 0.7) + 0.022 * Math.sin(th * 7 + v * 5); o.x *= f; o.z *= f; const h = clamp((o.y - 1.6) / 0.3, 0, 1); o.y += 0.022 * h * Math.sin(th * 4 + 1); o.x += 0.075 * h * h; o.z -= 0.045 * h; }), lathe(band, 60, mul(A, 0.97), 0.8), lathe([[0.2825, 1.462], [0.2865, 1.458], [0.2875, 1.434], [0.284, 1.430]], 60, rgb(accent), 0.6)];
  },
  // 뽁뽁이를 뒤집어쓰고 테이프로 두른 두건
  gloves() {
    const F = rgb('#d5e9f2'), P = []; for (let y = 1.345; y < 1.575; y += 0.014) P.push([headR(y) + 0.020, y]); P.push([0.09, 1.602], [0.004, 1.612]); P.reverse(); P.push([headR(1.335) + 0.036, 1.328], [headR(1.33) + 0.012, 1.322]);
    const L = [lathe(P, 56, F, 0.16, (o, th, j) => { if (j >= P.length - 2) o.y += 0.010 * Math.sin(th * 13); })], B = []; for (const [y, n, o] of [[1.375, 25, 0], [1.4275, 23, 0.5], [1.476, 19, 0], [1.520, 14, 0.5], [1.556, 9, 0], [1.584, 4, 0.5], [1.594, 1, 0]]) for (let i = 0; i < n; i++) B.push([(i + o) / n * PI2, y]);
    for (const [th, y] of B) { const R = y > 1.59 ? 0 : headR(y) + 0.020, sl = clamp((headR(y - 0.02) - headR(y + 0.02)) / 0.04, 0, 6), n = V(Math.sin(th), sl, Math.cos(th)).normalize(), q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), n), r = 0.0305; L.push(sheet(5, 9, (j, i, o) => { const a = j / 4 * Math.PI / 2, t = i / 9 * PI2; o.set(Math.sin(a) * Math.sin(t) * r, Math.cos(a) * r * 0.80, Math.sin(a) * Math.cos(t) * r).applyQuaternion(q); o.x += Math.sin(th) * R; o.y += y; o.z += 0.02 + Math.cos(th) * R; }, () => [0.92, 0.92, 0.92], () => 0.10)); }
    return L;
  },
};
const TAPE = () => { const C = 60; return fuse([sheet(4, C, (j, i, o) => { const th = i / C * PI2, y = [1.3935, 1.395, 1.4085, 1.41][3 - j] + 0.012 * Math.cos(th), R = headR(y) + [0.020, 0.0295, 0.0295, 0.018][3 - j] + 0.004; o.set(Math.sin(th) * R, y, 0.02 + Math.cos(th) * R); }, () => rgb('#c79a5b'), () => 0.35)]); };
// 신입 표시: 모자 꼭대기에 돋은 새싹. 사람이 자리를 이어받으면 뽁 뽑혀 날아간다
const TOP = { net: 1.685, lasso: 1.650, plunger: 2.070, strap: 1.578, tray: 1.905, gloves: 1.606 };
const SPROUT = () => {
  const G = rgb('#5fbf3f'), D = rgb('#3f9a2e'), Y = rgb('#a8dd5e'), L = [sheet(8, 8, (j, i, o) => { const t = j / 7, a = -i / 8 * PI2, r = 0.017 - 0.005 * t; o.set(Math.cos(a) * r + 0.02 * Math.sin(t * 2.6), -0.02 + 0.17 * t, Math.sin(a) * r); }, () => D, () => 0.5)];
  for (const s of [-1, 1]) { const len = s > 0 ? 0.235 : 0.195, N = 15, M = 14; L.push(sheet(N, M, (j, i, o) => { const t = j / (N - 1), a = -i / M * PI2 * s, w = 0.088 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.85) + 0.004, c = Math.cos(a), x = len * (t - 0.16 * t * t * t), y = 0.145 + 0.115 * Math.sin(t * 2.2) - 0.055 * t * t; // 잎은 가운데 맥을 따라 살짝 접혀 있다
    o.set(0.012 + s * x, y + Math.abs(c) * w * 0.30 + Math.sin(a) * 0.011 * (1 - t * 0.6), c * w); }, (j, i) => { const c = Math.abs(Math.cos(i / M * PI2)); return c < 0.24 ? Y : lerp(G, D, 0.35 * (j / (N - 1)) * c); }, () => 0.38)); }
  return fuse(L);
};
const cache = {}; let sprout; const geos = (id, accent) => (cache[id + accent] ||= ((r) => (Array.isArray(r) ? [fuse(r)] : [fuse(r.main), fuse(r.rest)]))(MAKE[id](accent))); let tape;

// 흔들림: 머리가 움직이면 늦게 따라오고, 착지하면 들썩인다
const LOOK = { net: { w: 13, z: 0.16, k: 0.050, tilt: [-0.16, 0], hop: 1 }, lasso: { w: 14, z: 0.18, k: 0.045, tilt: [-0.14, 0], hop: 1 }, plunger: { w: 17, z: 0.07, k: 0.085, tilt: [-0.13, -0.10], hop: 0.15 }, strap: { w: 20, z: 0.3, k: 0.012, tilt: [0, 0], hop: 0 }, tray: { w: 11, z: 0.13, k: 0.060, tilt: [-0.10, 0.05], hop: 0.6 }, gloves: { w: 20, z: 0.3, k: 0.010, tilt: [0, 0], hop: 0 } };
export class Hat {
  constructor(tool, id, accent) {
    this.L = LOOK[id]; this.a = V(); this.v = V(); this.ap = V(); this.h = 0; this.hv = 0; this.hp = 0; this.pv = V(); this.pp = V(); this.t = 0; this.s = 0; this.sp = 0; this.fresh = true; const film = id === 'gloves';
    let m; if (film) { m = tool.mat({ transparent: true, def: { FILM: 1 } }); m.depthWrite = true; } else if (id === 'net') m = tool.mat({ def: { STRAW: 1 } }); this.m = geos(id, accent).map((g, i) => tool.add(g, i ? undefined : m, film ? { order: 5 } : {})); if (film) this.m.push(tool.add((tape ||= TAPE()))); this.top = TOP[id]; this.leaf = tool.add((sprout ||= SPROUT())); this.leaf.visible = false; this.k = this.kp = 0; this.off = -1; for (const x of [...this.m, this.leaf]) { x.userData.shared = true; x.matrixAutoUpdate = false; }
  }
  tick(dt, ch, p) {
    const c = ch.cur[2].p, L = this.L; this.ap.copy(this.a); this.hp = this.h; this.sp = this.s; this.t += dt; const u = clamp(this.t / 0.30, 0, 1); this.s = u < 1 ? 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2) : 1; if (this.fresh) { this.pp.copy(c); this.fresh = false; }
    _p.subVectors(c, this.pp).divideScalar(dt); if (_p.length() > 30) _p.set(0, 0, 0); this.pp.copy(c); _s.subVectors(_p, this.pv).divideScalar(dt).clampLength(0, 60); this.pv.copy(_p);
    const w2 = L.w * L.w, d = 2 * L.z * L.w; this.v.x += (-w2 * this.a.x - d * this.v.x - _s.z * L.k * 6) * dt; this.v.z += (-w2 * this.a.z - d * this.v.z + _s.x * L.k * 6) * dt; this.a.x = clamp(this.a.x + this.v.x * dt, -0.42, 0.42); this.a.z = clamp(this.a.z + this.v.z * dt, -0.42, 0.42);
    this.hv += (-_s.y * 0.55 * L.hop - 26 - this.h * 60) * dt; this.h += this.hv * dt; if (this.h < 0) { this.h = 0; this.hv = Math.max(0, -this.hv * 0.25); if (this.hv < 0.12) this.hv = 0; } this.h = Math.min(this.h, 0.07); void p;
    this.kp = this.k; if (ch.rookie) { this.off = -1; const q = clamp((this.t - 0.22) / 0.34, 0, 1); this.k = q < 1 ? q * (1 + 1.4 * Math.sin(q * Math.PI)) : 1; } else if (this.k > 0) { this.off = Math.max(0, this.off) + dt; this.k = this.off > 0.9 ? 0 : 1; }
  }
  render(al, ch) {
    ch.boneMat(2, al, _m); const y0 = 1.44, tx = mix(this.ap.x, this.a.x, al), tz = mix(this.ap.z, this.a.z, al), yaw = ch.st.yaw, c = Math.cos(yaw), s = Math.sin(yaw), lx = tx * c - tz * s, lz = tx * s + tz * c, k = Math.max(1e-3, mix(this.sp, this.s, al)); // 세상 기준 기울기를 머리 기준으로
    _p.set(0, y0 + mix(this.hp, this.h, al), 0.02); _q.setFromEuler(_e.set(this.L.tilt[0] + lx, 0, this.L.tilt[1] + lz)); _m.multiply(_m2.compose(_p, _q, _s.set(k, k, k))).multiply(_m2.makeTranslation(0, -y0, -0.02));
    const U = ch.mat.userData.u; if (ch._fl) { const O = U.uDefO.value, F = U.uOff.value, e = U.uDef.value.elements; _m2.set(e[0], e[3], e[6], 0, e[1], e[4], e[7], 0, e[2], e[5], e[8], 0, 0, 0, 0, 1); const A = new T.Matrix4().makeTranslation(O.x + F.x, O.y + F.y, O.z + F.z).multiply(_m2).multiply(new T.Matrix4().makeTranslation(-O.x, -O.y, -O.z)); _m.premultiply(A); }
    this.leaf.visible = this.k > 0; if (this.k > 0) { const f = Math.max(0, this.off), sz = Math.max(1e-3, mix(this.kp, this.k, al) * (f > 0.55 ? 1 - (f - 0.55) / 0.36 : 1)); _p.set(0, this.top, 0.02); _q.setFromEuler(_e.set(lx * 1.5, 0.5, lz * 1.5 + 0.06 * Math.sin(this.t * 2.3))); this.leaf.matrix.copy(_m).multiply(_m2.compose(_p, _q, _s.set(sz, sz, sz))); // 줄기 끝이 모자보다 더 까딱거린다
      if (f > 0) { const e = this.leaf.matrix.elements, x = e[12], y = e[13], z = e[14]; this.leaf.matrix.premultiply(_m2.makeTranslation(-x, -y, -z)).premultiply(new T.Matrix4().makeRotationZ(f * 9)).premultiply(_m2.makeTranslation(x + f * 0.7, y + 3.6 * f - 4.6 * f * f, z)); } this.leaf.matrixWorldNeedsUpdate = true; }
    for (const m of this.m) { m.matrix.copy(_m); m.matrixWorldNeedsUpdate = true; } if (ch.hatGh) for (const m of ch.hatGh) m.matrixWorldNeedsUpdate = true;
  }
}
