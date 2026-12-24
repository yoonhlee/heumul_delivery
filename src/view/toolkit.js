// 배달 도구를 그리는 부품: 물건에 밀착하는 끈, 출렁이는 밧줄, 물건을 덮는 그물 천.
import * as T from '../../vendor/three.module.js';
import { CARGO, GLASS_PROFILE } from '../sim/cargo.js';
import { cargoShape } from './cargoShapes.js';

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
const _a = V(), _b = V(), _c = V(), _t = V(), _n = V(), _s = V(), _u = V(), _q = new T.Quaternion(), UP = V(0, 1, 0);

// 두 방향으로 자세를 만든다: y축이 up, z축이 되도록 fwd 쪽
export const basisQ = (up, fwd, out = new T.Quaternion()) => { const y = _a.copy(up).normalize(), z = _b.copy(fwd).addScaledVector(y, -fwd.dot(y)); if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x); z.normalize(); const x = _c.crossVectors(y, z), M = basisQ.m ||= new T.Matrix4(); return out.setFromRotationMatrix(M.makeBasis(x, y, z)); };

// ── 정점을 매 프레임 다시 쓰는 관·띠 ───────────────
const dyn = (n, s) => new T.BufferAttribute(new Float32Array(n * s), s).setUsage(T.DynamicDrawUsage);
export function dynGeo(rows, cols, color, rough, o = {}) { // rows × (cols+1) 격자
  const n = rows * (cols + 1), g = new T.BufferGeometry(), c = new T.Color(color), C = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('position', dyn(n, 3)); g.setAttribute('normal', dyn(n, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setAttribute('mid', new T.BufferAttribute(new Float32Array(n).fill(rough), 1)); g.setAttribute('uv', dyn(n, 2));
  const I = []; for (let j = 0; j < rows - 1 + (o.closed ? 1 : 0); j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + 1, d = ((j + 1) % rows) * (cols + 1) + i, e = d + 1; I.push(a, d, b, b, d, e); } g.setIndex(I); g.boundingSphere = new T.Sphere(V(), 1e5); return g;
}
const at = (P, f, closed, out) => { // 점들을 부드럽게 잇는 곡선
  const n = P.length; let i = Math.floor(f), t = f - i; if (!closed) { if (i >= n - 1) { i = n - 2; t = 1; } } const w = (k) => (closed ? P[(k % n + n) % n] : P[clamp(k, 0, n - 1)]), p0 = w(i - 1), p1 = w(i), p2 = w(i + 1), p3 = w(i + 2), t2 = t * t, t3 = t2 * t;
  for (const k of ['x', 'y', 'z']) out[k] = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3); return out; };
export const curveAt = at;
// 둥근 관: P를 따라 반지름 r(또는 r(u))
export function writeTube(g, P, r, o = {}) {
  const pos = g.attributes.position.array, nor = g.attributes.normal.array, uv = g.attributes.uv.array, cols = o.cols ?? 8, rows = pos.length / 3 / (cols + 1), closed = !!o.closed, n = P.length, C = writeTube.C ||= []; while (C.length < rows) C.push(V());
  for (let j = 0; j < rows; j++) { if (closed) at(P, j / rows * n, true, C[j]); else at(P, j / (rows - 1) * (n - 1), false, C[j]); }
  let k = 0, m = 0, len = 0; _s.set(0, 0, 0);
  for (let j = 0; j < rows; j++) {
    const a = closed ? C[(j + rows - 1) % rows] : C[Math.max(0, j - 1)], b = closed ? C[(j + 1) % rows] : C[Math.min(rows - 1, j + 1)]; _t.subVectors(b, a); if (_t.lengthSq() < 1e-12) _t.set(0, 1, 0); _t.normalize();
    if (o.up) _n.copy(o.up).addScaledVector(_t, -o.up.dot(_t)); else if (j) _n.copy(_s).addScaledVector(_t, -_s.dot(_t)); else _n.set(0.3, 1, 0.2).addScaledVector(_t, -(_t.x * 0.3 + _t.y + _t.z * 0.2)); if (_n.lengthSq() < 1e-6) _n.set(1, 0, 0).addScaledVector(_t, -_t.x); _n.normalize(); _s.copy(_n); _u.crossVectors(_t, _n);
    if (j) len += C[j].distanceTo(C[j - 1]); const R = typeof r === 'function' ? r(j / (rows - 1)) : r;
    for (let i = 0; i <= cols; i++) { const q = i / cols * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), x = _n.x * c + _u.x * s, y = _n.y * c + _u.y * s, z = _n.z * c + _u.z * s; pos[k] = C[j].x + x * R; pos[k + 1] = C[j].y + y * R; pos[k + 2] = C[j].z + z * R; nor[k] = x; nor[k + 1] = y; nor[k + 2] = z; k += 3; uv[m++] = i / cols; uv[m++] = len * (o.v ?? 1); }
  }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.uv.needsUpdate = true;
}
// 납작한 띠: P를 따라 폭 방향 S(점마다), 두께가 있는 네모 단면
const BOX = [[-1, 1, 0, 1], [1, 1, 0, 1], [1, 1, 1, 0], [1, -1, 1, 0], [1, -1, 0, -1], [-1, -1, 0, -1], [-1, -1, -1, 0], [-1, 1, -1, 0]];
export const RIB = BOX.length - 1;
export function writeRibbon(g, P, S, w, th, o = {}) {
  const pos = g.attributes.position.array, nor = g.attributes.normal.array, uv = g.attributes.uv.array, rows = pos.length / 3 / BOX.length, closed = !!o.closed, n = P.length, C = writeRibbon.C ||= []; while (C.length < rows) C.push(V()); let k = 0, m = 0, len = 0;
  for (let j = 0; j < rows; j++) { if (closed) at(P, j / rows * n, true, C[j]); else at(P, j / (rows - 1) * (n - 1), false, C[j]); }
  for (let j = 0; j < rows; j++) {
    const a = closed ? C[(j + rows - 1) % rows] : C[Math.max(0, j - 1)], b = closed ? C[(j + 1) % rows] : C[Math.min(rows - 1, j + 1)]; _t.subVectors(b, a).normalize(); if (S.length > 1) at(S, closed ? j / rows * n : j / (rows - 1) * (S.length - 1), closed, _s); else _s.copy(S[0]); _s.addScaledVector(_t, -_s.dot(_t)).normalize(); _n.crossVectors(_t, _s); if (o.flip) _n.negate();
    if (j) len += C[j].distanceTo(C[j - 1]);
    BOX.forEach(([x, y, nx, ny], i) => { pos[k] = C[j].x + _s.x * x * w + _n.x * y * th; pos[k + 1] = C[j].y + _s.y * x * w + _n.y * y * th; pos[k + 2] = C[j].z + _s.z * x * w + _n.z * y * th; nor[k] = _s.x * nx + _n.x * ny; nor[k + 1] = _s.y * nx + _n.y * ny; nor[k + 2] = _s.z * nx + _n.z * ny; k += 3; uv[m++] = x * 0.5 + 0.5; uv[m++] = len; void i; });
  }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.uv.needsUpdate = true;
}

// ── 물건 둘레: 팽팽한 끈은 단면의 볼록 껍질을 따라간다 ───────────
// spec { bones: 감을 뼈 번호들, at, n: 끈이 놓이는 평면, far: 팔다리처럼 바깥 것 무시, gap: 겉면에서 띄울 거리 } → 뿌리(bones[0]) 기준 점과 바깥 방향
const bands = new Map();
export function band(noun, spec, N = 40) {
  const key = noun + JSON.stringify(spec) + N; if (bands.has(key)) return bands.get(key);
  const sh = cargoShape(noun), g = sh.geo, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, inv = sh.bones[spec.bones?.[0] ?? 0].clone().invert(), ok = new Set(spec.bones || [0]);
  const n = V(...(spec.n || [0, 1, 0])).normalize(), o = V(...spec.at), ex = Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0).addScaledVector(n, -n.y).normalize(); ex.addScaledVector(n, -ex.dot(n)).normalize(); const ey = V().crossVectors(n, ex), pts = [], v = V(), far = spec.far ?? 9, hw = spec.hw ?? 0.03;
  // 겉면을 평면으로 잘라 단면을 얻는다 (넓은 판은 가운데에 정점이 없으니 모서리마다 자른다)
  for (const geo of [g, ...(sh.doors || [])]) { const Q = geo.attributes.position, I = geo.index.array, D = new Float32Array(Q.count), X = new Float32Array(Q.count), Y = new Float32Array(Q.count), K = new Uint8Array(Q.count);
    for (let i = 0; i < Q.count; i++) { if (geo === g && SI) { let b = 0, w = -1; for (let k = 0; k < 4; k++) { const x = SW.getComponent(i, k); if (x > w) { w = x; b = SI.getComponent(i, k); } } if (!ok.has(b)) continue; } K[i] = 1; v.fromBufferAttribute(Q, i).applyMatrix4(inv).sub(o); D[i] = v.dot(n); X[i] = v.dot(ex); Y[i] = v.dot(ey); }
    for (const h of [-hw, -hw / 2, 0, hw / 2, hw]) for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3]; if (!K[a] || !K[b] || (D[a] < h) === (D[b] < h)) continue; const u = (D[a] - h) / (D[a] - D[b]), x = X[a] + (X[b] - X[a]) * u, y = Y[a] + (Y[b] - Y[a]) * u; if (Math.hypot(x, y) <= far) pts.push([x, y]); } }
  if (pts.length < 6) { const r = spec.r || 0.3; for (let i = 0; i < 24; i++) pts.push([Math.cos(i / 24 * 6.2832) * r, Math.sin(i / 24 * 6.2832) * r]); }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), half = (L) => { const h = []; for (const p of L) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, H = [...half(pts), ...half(pts.reverse())];
  // 둘레를 고르게 다시 나누고 바깥으로 gap만큼 띄운다
  const len = H.map((p, i) => { const q = H[(i + 1) % H.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }), tot = len.reduce((a, b) => a + b, 0), R = []; let i = 0, acc = 0; for (let k = 0; k < N; k++) { const s = k / N * tot; while (acc + len[i] < s) { acc += len[i]; i = (i + 1) % H.length; } const t = (s - acc) / (len[i] || 1), p = H[i], q = H[(i + 1) % H.length]; R.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  { const done = new Set(); H.forEach((p, i) => { const a = H[(i + H.length - 1) % H.length], b = H[(i + 1) % H.length], t = Math.abs(Math.atan2(cr(a, p, b), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]))); if (t < 0.3) return; let bi = 0, bd = 1e9; R.forEach((q, j) => { const d = done.has(j) ? 9 : Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; bi = j; } }); done.add(bi); R[bi] = [p[0], p[1]]; }); } // 각진 모서리는 그대로 짚고 돈다
  const gap = spec.gap ?? 0.02, out = { p: [], n: [], N, len: tot, axis: n, c: o }; for (let k = 0; k < N; k++) { const a = R[(k + N - 1) % N], b = R[(k + 1) % N], dx = b[1] - a[1], dy = -(b[0] - a[0]), l = Math.hypot(dx, dy) || 1, nx = dx / l, ny = dy / l, x = R[k][0] + nx * gap, y = R[k][1] + ny * gap; out.p.push(V().copy(o).addScaledVector(ex, x).addScaledVector(ey, y)); out.n.push(V().addScaledVector(ex, nx).addScaledVector(ey, ny)); }
  bands.set(key, out); return out;
}

// 눈에 보이는 겉면에서 가장 가까운 자리 (부위 기준 좌표). 눈알은 피한다
const skins = new Map(), _e1 = V(), _e2 = V(), _ap = V();
function skin(noun, b) {
  const key = noun + b; if (skins.has(key)) return skins.get(key); const sh = cargoShape(noun), g = sh.geo, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, I = g.index.array, Q = g.attributes.position, inv = sh.bones[b].clone().invert(), P = new Float32Array(Q.count * 3), ok = new Uint8Array(Q.count), v = V(), T3 = [];
  const E = sh.eyes.filter((e) => e.bone === b && !e.dot).map((e) => { e.geo.computeBoundingSphere(); return { p: V(...e.at), r: e.geo.boundingSphere.radius + 0.13 }; });
  for (let i = 0; i < Q.count; i++) { if (SI) { let k = 0, w = -1; for (let j = 0; j < 4; j++) { const x = SW.getComponent(i, j); if (x > w) { w = x; k = SI.getComponent(i, j); } } if (k !== b) continue; } v.fromBufferAttribute(Q, i).applyMatrix4(inv); if (E.some((e) => e.p.distanceTo(v) < e.r)) continue; ok[i] = 1; v.toArray(P, i * 3); }
  for (let t = 0; t < I.length; t += 3) if (ok[I[t]] && ok[I[t + 1]] && ok[I[t + 2]]) T3.push(I[t], I[t + 1], I[t + 2]);
  const out = { P, T3 }; skins.set(key, out); return out;
}
export function surf(noun, b, p) { // → { p, n, d }
  const { P, T3 } = skin(noun, b), A = V(), B = V(), C = V(), q = V(); let bd = 1e9, bt = -1; const best = V();
  const near = (t) => { A.fromArray(P, T3[t] * 3); B.fromArray(P, T3[t + 1] * 3); C.fromArray(P, T3[t + 2] * 3); };
  for (let t = 0; t < T3.length; t += 3) { const i = T3[t] * 3, dx = P[i] - p.x, dy = P[i + 1] - p.y, dz = P[i + 2] - p.z, r = Math.sqrt(bd) + 0.35; if (dx * dx + dy * dy + dz * dz > r * r) continue; near(t); tri.set(A, B, C); tri.closestPointToPoint(p, q); const d = q.distanceToSquared(p); if (d < bd) { bd = d; bt = t; best.copy(q); } }
  if (bt < 0) return null; const n = V(); for (let t = 0; t < T3.length; t += 3) { const i = T3[t] * 3, dx = P[i] - best.x, dy = P[i + 1] - best.y, dz = P[i + 2] - best.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 0.0225) continue; near(t); _e1.subVectors(B, A); _e2.subVectors(C, A); n.add(_ap.crossVectors(_e1, _e2).multiplyScalar(1 - d2 / 0.0225)); } // 컵이 덮는 넓이의 평균 방향
  return { p: best, n: n.normalize(), d: Math.sqrt(bd) };
}
const tri = new T.Triangle();

// ── 물건 겉면: 천과 밧줄이 파고들지 않게 밀어낸다 ───────────────
// 물리에는 없지만 천이 걸려야 하는 장식
const EXTRA = { cake: { 0: [{ k: 'cap', c: [0, 1.86, 0], axis: 'y', half: 0.12, r: 0.13 }, { k: 'cyl', c: [0, 1.0, 0], half: 0.3, r: 0.80 }, { k: 'cyl', c: [0, 1.52, 0], half: 0.27, r: 0.54 }] }, giraffe: { 3: [{ k: 'cap', c: [0, 1.28, -0.02], axis: 'x', half: 0.13, r: 0.07 }, { k: 'cap', c: [0, 1.06, -0.1], axis: 'x', half: 0.3, r: 0.06 }] } };
export class Hull {
  constructor(noun) { const d = CARGO[noun]; this.parts = [d.root, ...d.limbs].map((p, k) => ({ cols: [...p.cols, ...(EXTRA[noun]?.[k] || [])], m: new T.Matrix4(), i: new T.Matrix4() })); this.noun = noun; }
  pose(cg) { this.on = !!cg && cg.parts.length === this.parts.length; if (!this.on) return; cg.parts.forEach((p, i) => { const t = p.body.translation(), r = p.body.rotation(), q = this.parts[i]; q.x = t.x; q.y = t.y; q.z = t.z; q.m.compose(_a.set(t.x, t.y, t.z), _q.set(r.x, r.y, r.z, r.w), _b.set(1, 1, 1)); q.i.copy(q.m).invert(); }); }
  // p를 겉면에서 pad만큼 바깥으로. 밀려났으면 참
  push(p, pad, only) {
    if (!this.on) return false; let hit = false;
    for (let k = 0; k < this.parts.length; k++) { if (only !== undefined && only !== k) continue; const q = this.parts[k]; if (Math.abs(p.x - q.x) + Math.abs(p.z - q.z) > 4 || Math.abs(p.y - q.y) > 4) continue; const l = _c.copy(p).applyMatrix4(q.i); for (const c of q.cols) if (shove(l, c, pad)) { p.copy(l).applyMatrix4(q.m); hit = true; } }
    return hit;
  }
}
function shove(p, c, pad) {
  const [cx, cy, cz] = c.c || [0, 0, 0]; let x = p.x - cx, y = p.y - cy, z = p.z - cz;
  if (c.k === 'ball' || c.k === 'cap') { const h = c.half || 0, ax = c.axis, t = c.k === 'ball' ? 0 : clamp(ax === 'x' ? x : ax === 'z' ? z : y, -h, h), ox = ax === 'x' ? t : 0, oy = ax === 'y' ? t : 0, oz = ax === 'z' ? t : 0, dx = x - ox, dy = y - oy, dz = z - oz, d = Math.hypot(dx, dy, dz), r = c.r + pad; if (d >= r || d < 1e-6) return false; const k = r / d; p.set(cx + ox + dx * k, cy + oy + dy * k, cz + oz + dz * k); return true; }
  if (c.k === 'box') { const hx = c.h[0] + pad, hy = c.h[1] + pad, hz = c.h[2] + pad; if (Math.abs(x) >= hx || Math.abs(y) >= hy || Math.abs(z) >= hz) return false; const ex = hx - Math.abs(x), ey = hy - Math.abs(y), ez = hz - Math.abs(z); if (ey <= ex && ey <= ez) y = Math.sign(y || 1) * hy; else if (ex <= ez) x = Math.sign(x || 1) * hx; else z = Math.sign(z || 1) * hz; p.set(cx + x, cy + y, cz + z); return true; }
  let R, top, bot, r = Math.hypot(x, z); if (c.k === 'cyl') { R = c.r; top = c.half; bot = -c.half; } else { const G = GLASS_PROFILE; bot = 0.98; top = 2.2; if (y < bot || y > top + pad) return false; let i = c.from; while (i < G.length - 2 && G[i + 1][1] < y) i++; const t = clamp((y - G[i][1]) / (G[i + 1][1] - G[i][1]), 0, 1); R = G[i][0] + (G[i + 1][0] - G[i][0]) * t; }
  if (y >= top + pad || y <= bot - pad || r >= R + pad) return false; const er = R + pad - r, et = top + pad - y, eb = y - (bot - pad); if (er <= et && er <= eb && r > 1e-6) { const k = (R + pad) / r; p.set(cx + x * k, p.y, cz + z * k); } else p.y = cy + (et <= eb ? top + pad : bot - pad); return true;
}

// ── 밧줄 ─────────────────────────────
export class Rope {
  constructor(n, len) { this.n = n; this.len = len; this.p = []; this.o = []; this.b = []; for (let i = 0; i < n; i++) { this.p.push(V()); this.o.push(V()); this.b.push(V()); } this.pin = new Map(); this.view = Array.from({ length: n }, () => V()); this.fresh = true; }
  lay(a, b) { for (let i = 0; i < this.n; i++) { this.p[i].lerpVectors(a, b, i / (this.n - 1)); this.o[i].copy(this.p[i]); this.b[i].copy(this.p[i]); } this.fresh = false; }
  tick(dt, o = {}) {
    const { p, o: O, n } = this, seg = this.len / (n - 1), g = (o.g ?? 14) * dt * dt, dmp = o.damp ?? 0.975; for (let i = 0; i < n; i++) this.b[i].copy(p[i]);
    for (let i = 0; i < n; i++) { if (this.pin.has(i)) continue; const x = p[i], q = O[i]; let dx = (x.x - q.x) * dmp, dy = (x.y - q.y) * dmp, dz = (x.z - q.z) * dmp; const m = Math.hypot(dx, dy, dz); if (m > 0.4) { dx *= 0.4 / m; dy *= 0.4 / m; dz *= 0.4 / m; } q.copy(x); x.x += dx; x.y += dy - g; x.z += dz; }
    for (const [i, v] of this.pin) { O[i].copy(p[i]); p[i].copy(v); }
    for (let it = 0; it < (o.it ?? 10); it++) { for (let i = 0; i < n - 1; i++) { const A = p[i], B = p[i + 1]; _a.subVectors(B, A); const d = _a.length() || 1e-6; if (d <= seg && !o.stiff) continue; const e = (d - seg) / d, wa = this.pin.has(i) ? 0 : 1, wb = this.pin.has(i + 1) ? 0 : 1, w = wa + wb; if (!w) continue; A.addScaledVector(_a, e * wa / w); B.addScaledVector(_a, -e * wb / w); }
      if (it % 4 === 3) for (let i = 0; i < n; i++) if (!this.pin.has(i)) { if (o.hull) o.hull.push(p[i], o.pad ?? 0.03); if (o.floor !== undefined && p[i].y < o.floor) p[i].y = o.floor; } }
  }
  at(al) { for (let i = 0; i < this.n; i++) this.view[i].lerpVectors(this.b[i], this.p[i], al); return this.view; }
}

// ── 그물 자루: 테에 걸린 고깔 모양 천 ──────────────────
// 줄 0은 테에 박혀 있고, 마지막 줄은 한 점으로 모인다. 천은 늘어나지 않지만 접히는 건 막지 않는다.
export class Bag {
  constructor(cols = 22, rows = 10) {
    this.c = cols; this.r = rows; const n = this.n = cols * rows; this.p = Array.from({ length: n }, () => V()); this.o = Array.from({ length: n }, () => V()); this.b = Array.from({ length: n }, () => V()); this.fresh = true; this.k = 1; this.depth = 1.35;
    this.w = Array.from({ length: rows }, (_, j) => { const t = j / (rows - 1); return Math.max(0.05, Math.pow(1 - Math.pow(t, 2.3), 0.62)); }); // 줄마다 둘레 비율
  }
  // hoop(i/cols, out): 테 위의 점, axis: 자루가 뻗는 방향, per: 테 둘레
  tick(dt, hoop, axis, per, o = {}) {
    const { c, r, p, o: O } = this, dv = this.depth / (r - 1);
    for (let i = 0; i < c; i++) hoop(i / c, this.top ||= V()), (this.H ||= Array.from({ length: c }, () => V()))[i].copy(this.top);
    if (this.fresh) { const m = _u.set(0, 0, 0); for (const h of this.H) m.addScaledVector(h, 1 / c); for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) { const q = p[j * c + i]; q.copy(this.H[i]).sub(m).multiplyScalar(this.w[j]).add(m).addScaledVector(axis, j * dv * 0.95); O[j * c + i].copy(q); this.b[j * c + i].copy(q); } this.fresh = false; }
    for (let i = 0; i < this.n; i++) this.b[i].copy(p[i]);
    const g = (o.g ?? 7) * dt * dt, dmp = o.damp ?? 0.955, wx = (o.wind?.x || 0) * dt * dt, wz = (o.wind?.z || 0) * dt * dt;
    for (let i = c; i < this.n; i++) { const x = p[i], q = O[i]; let dx = (x.x - q.x) * dmp, dy = (x.y - q.y) * dmp, dz = (x.z - q.z) * dmp; const m = Math.hypot(dx, dy, dz), L = 0.3; if (m > L) { dx *= L / m; dy *= L / m; dz *= L / m; } q.copy(x); x.x += dx + wx; x.y += dy - g; x.z += dz + wz; }
    for (let i = 0; i < c; i++) { O[i].copy(p[i]); p[i].copy(this.H[i]); }
    if (o.guide > 0) { const m = _u.set(0, 0, 0); for (const h of this.H) m.addScaledVector(h, 1 / c); for (let j = 1; j < r; j++) for (let i = 0; i < c; i++) { _a.copy(this.H[i]).sub(m).multiplyScalar(this.w[j]).add(m).addScaledVector(axis, j * dv * 0.92); p[j * c + i].lerp(_a, o.guide); O[j * c + i].lerp(_a, o.guide * 0.8); } } // 덮치는 순간에는 바람을 품고 부풀어 있다
    const seg = per / c, pull = (A, B, L, wa, wb, push) => { _a.subVectors(B, A); const d = _a.length() || 1e-6, e = (d - L) / d * (d > L ? 1 : push); if (!e) return; const w = wa + wb; A.addScaledVector(_a, e * wa / w); B.addScaledVector(_a, -e * wb / w); };
    for (let it = 0; it < 5; it++) {
      for (let j = 0; j < r - 1; j++) for (let i = 0; i < c; i++) { const a = j * c + i; pull(p[a], p[a + c], dv, j ? 0.5 : 0, 1, 0.12); if (it & 1) pull(p[a], p[(j + 1) * c + (i + 1) % c], Math.hypot(dv, seg * (this.w[j] + this.w[j + 1]) / 2) * 1.04, j ? 0.5 : 0, 1, 0); }
      for (let j = 1; j < r; j++) for (let i = 0; i < c; i++) pull(p[j * c + i], p[j * c + (i + 1) % c], seg * this.w[j], 0.5, 0.5, 0.18);
      if (it === 2 || it === 4) for (let i = c; i < this.n; i++) { if (o.body) { const B = o.body, x = p[i], dx = x.x - B.p.x, dz = x.z - B.p.z, f = dx * B.n.x + dz * B.n.z, l = Math.abs(dx * B.n.z - dz * B.n.x); if (f < 0 && f > -0.8 && l < 0.46 && x.y < B.top) { if (B.top - x.y < -f) x.y = B.top; else { x.x -= B.n.x * f; x.z -= B.n.z * f; } O[i].lerp(x, 0.5); } } if (o.hull?.push(p[i], o.pad ?? 0.05)) { const q = O[i]; q.lerp(p[i], 0.35); } if (o.side) { const S = o.side, x = p[i], d = (x.x - S.p.x) * S.n.x + (x.y - S.p.y) * S.n.y + (x.z - S.p.z) * S.n.z; if (d < -0.10) x.addScaledVector(S.n, -0.10 - d); } /* 테 아래로 뒤집혀 늘어지지 않는다 */ if (o.floor !== undefined && p[i].y < o.floor) { p[i].y = o.floor; } }
    }
  }
}
// 자루를 두 배로 촘촘하게 다듬어 그린다
export function bagGeo(bag, su = 2, sv = 2) { const C = bag.c * su, R = (bag.r - 1) * sv + 1, g = dynGeo(R, C, '#ffffff', 0.85); g.userData = { C, R, su, sv }; return g; }
export function writeBag(g, bag, al, per) {
  const { C, R, su, sv } = g.userData, { c, r } = bag, P = bag.v ||= Array.from({ length: bag.n }, () => V()), G = bag.g2 ||= Array.from({ length: R * (C + 1) }, () => V()), tmp = bag.t2 ||= Array.from({ length: r * (C + 1) }, () => V());
  for (let i = 0; i < bag.n; i++) P[i].lerpVectors(bag.b[i], bag.p[i], al);
  const cr = (a, b, d, e, t, o) => { const t2 = t * t, t3 = t2 * t; for (const k of ['x', 'y', 'z']) o[k] = 0.5 * (2 * b[k] + (d[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * t2 + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * t3); };
  for (let j = 0; j < r; j++) for (let i = 0; i <= C; i++) { const q = i % C, a = Math.floor(q / su), t = (q % su) / su, w = (k) => P[j * c + (k + c) % c]; cr(w(a - 1), w(a), w(a + 1), w(a + 2), t, tmp[j * (C + 1) + i]); }
  for (let j = 0; j < R; j++) { const a = Math.min(r - 2, Math.floor(j / sv)), t = (j - a * sv) / sv; for (let i = 0; i <= C; i++) { const w = (k) => tmp[clamp(k, 0, r - 1) * (C + 1) + i]; cr(w(a - 1), w(a), w(a + 1), w(a + 2), t, G[j * (C + 1) + i]); } }
  const pos = g.attributes.position.array, nor = g.attributes.normal.array, uv = g.attributes.uv.array; let k = 0, m = 0, dep = bag.depth;
  for (let j = 0; j < R; j++) for (let i = 0; i <= C; i++) { const q = i % C, x = G[j * (C + 1) + q], l = G[j * (C + 1) + (q + C - 1) % C], r2 = G[j * (C + 1) + (q + 1) % C], d = G[Math.min(R - 1, j + 1) * (C + 1) + q], u = G[Math.max(0, j - 1) * (C + 1) + q]; _a.subVectors(r2, l); _b.subVectors(d, u); _n.crossVectors(_b, _a).normalize(); pos[k] = x.x; pos[k + 1] = x.y; pos[k + 2] = x.z; nor[k] = _n.x; nor[k + 1] = _n.y; nor[k + 2] = _n.z; k += 3; uv[m++] = i / C * per; uv[m++] = j / (R - 1) * dep; }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.uv.needsUpdate = true;
}
export { UP };
