// 눈으로 빚는 것들: 지붕에 얹힌 두툼한 눈, 고드름, 눈에 반쯤 묻힌 것
import * as T from '../../vendor/three.module.js';
import { fbm, vn } from './noise.js';
export const SNOW = 20, ICE = 21, FROCK = 22, LIT = 23, LOG = 24;
const W0 = '#000000';
// 네 점(a→b: 가로, a→d: 세로) 위에 두께 t로 쌓인 눈. 가장자리는 둥글게 말리고 두께가 조금씩 다르다
export function snowSlab(g, a, b, d, t, o = {}) {
  const A = new T.Vector3(...a), U = new T.Vector3(...b).sub(A), Vv = new T.Vector3(...d).sub(A), lu = U.length(), lv = Vv.length(), up = o.up ? new T.Vector3(...o.up) : new T.Vector3(0, 1, 0), st = o.step || 0.16, r = Math.min(o.r || t * 1.05, lu / 2.05, lv / 2.05), sd = o.seed || 0;
  const tick = (l) => { const n = Math.max(3, Math.round((l - 2 * r) / st)), k = [0, 0.03, 0.12, 0.28, 0.55].map((x) => x * r), m = []; for (let i = 0; i <= n; i++) m.push(r * 0.9 + (l - 1.8 * r) * i / n); return [...k, ...m, ...k.map((x) => l - x).reverse()]; };
  const us = tick(lu), vs = tick(lv), P = [], q = new T.Vector3(); const hgt = (u, v) => { const e = (x, l) => { const k = Math.min(1, Math.min(x, l - x) / r); return Math.sqrt(Math.max(0, 1 - (1 - k) * (1 - k))); }; const n = 0.80 + 0.42 * (fbm(u * 0.9 + sd * 7.1, v * 0.9 + sd * 3.3, 3) - 0.5) * 2; return t * n * e(u, lu) * e(v, lv); };
  for (const v of vs) for (const u of us) { const wob = o.wob ?? 0.05, eu = (vn(v * 1.7 + sd, 3.1 + sd) - 0.5) * 2 * wob, ev = (vn(u * 1.7 + sd, 9.7 + sd) - 0.5) * 2 * wob, k1 = Math.abs(u / lu * 2 - 1) ** 6 * Math.sign(u / lu - 0.5), k2 = Math.abs(v / lv * 2 - 1) ** 6 * Math.sign(v / lv - 0.5); q.copy(A).addScaledVector(U, (u + eu * k1) / lu).addScaledVector(Vv, (v + ev * k2) / lv).addScaledVector(up, hgt(u, v)); P.push(q.clone()); }
  const X = us.length, Y = vs.length, n = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3(), c = new T.Color(W0), ids = []; g.begin(); const ref = U.clone().cross(Vv); const sg = ref.dot(up) < 0 ? -1 : 1;
  for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { e1.copy(P[j * X + Math.min(X - 1, i + 1)]).sub(P[j * X + Math.max(0, i - 1)]); e2.copy(P[Math.min(Y - 1, j + 1) * X + i]).sub(P[Math.max(0, j - 1) * X + i]); n.crossVectors(e1, e2).multiplyScalar(sg).normalize(); const p = P[j * X + i]; ids.push(g.vert(p.x, p.y, p.z, n.x, n.y, n.z, c, o.mat ?? SNOW)); }
  for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) { const a0 = ids[j * X + i], b0 = ids[j * X + i + 1], c0 = ids[(j + 1) * X + i], d0 = ids[(j + 1) * X + i + 1]; if (sg > 0) g.i.push(a0, b0, c0, b0, d0, c0); else g.i.push(a0, c0, b0, b0, c0, d0); } return g;
}
// 처마 끝에서 자란 고드름. a→b 선을 따라
export function icicles(g, a, b, R, o = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); let s = 0.1 + R() * 0.2; while (s < L - 0.05) { const k = s / L, big = R() < 0.2, l = (big ? 0.38 + R() * 0.45 : 0.08 + R() * 0.24) * (o.s || 1), r = 0.012 + l * 0.042, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k, w = (R() - 0.5) * 0.3; const pr = []; for (let i = 0; i <= 7; i++) { const u = i / 7; pr.push([Math.max(0.001, r * Math.pow(1 - u, 0.8) * (1 + 0.13 * Math.sin(u * 17 + w * 9))), -l * u]); } g.lathe(x, y + 0.03, z, pr.reverse(), '#e4f2f8', ICE + 4, o.seg || 7); s += 0.05 + R() * (big ? 0.24 : 0.17); } return g;
}
// 나무 기둥과 장대
export function log(g, a, b, r, col, seg = 10) { const LOG = Math.abs(b[1] - a[1]) > Math.hypot(b[0] - a[0], b[2] - a[2]) ? 27 : 24; g.tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], r, col, LOG, seg); for (const [p, s] of [[a, -1], [b, 1]]) { const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize().multiplyScalar(s); g.push(new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d), new T.Vector3(1, 1, 1))); g.lathe(0, 0, 0, [[r, 0], [r * 0.99, 0.004], [0.001, 0.006]], '#d9b27c', 2, seg); g.pop(); } return g; }
