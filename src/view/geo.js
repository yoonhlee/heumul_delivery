// 안 움직이는 세상을 한 덩어리로 쌓는 도구. 모서리를 살짝 굴려서 빛이 걸리게 한다.
import * as T from '../../vendor/three.module.js';

const _c = new T.Color(), _v = new T.Vector3(), _n = new T.Vector3(), _nm = new T.Matrix3();
export const MAT = { plaster: 0, concrete: 1, wood: 2, stone: 3, roof: 4, path: 5, metal: 6, grass: 7, rock: 8, tile: 9, glass: 10, paint: 11, glow: 12, cloth: 13, whfloor: 14, leafy: 15 };

export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.M = new T.Matrix4(); this.stack = []; this.seg = 1.3; }
  push(m) { this.stack.push(this.M.clone()); if (m) this.M.multiply(m); return this; }
  pop() { this.M = this.stack.pop(); return this; }
  at(x, y, z, ry = 0, f) { this.push(new T.Matrix4().makeRotationY(ry).setPosition(x, y, z)); f?.(this); if (f) this.pop(); return this; }
  tf(pos, euler, f, s = 1) { this.push(new T.Matrix4().compose(new T.Vector3(...pos), new T.Quaternion().setFromEuler(new T.Euler(...euler)), typeof s === 'number' ? new T.Vector3(s, s, s) : new T.Vector3(...s))); f(this); this.pop(); return this; }

  vert(x, y, z, nx, ny, nz, col, mat) {
    _v.set(x, y, z).applyMatrix4(this.M); this.p.push(_v.x, _v.y, _v.z);
    _n.set(nx, ny, nz).applyMatrix3(this.nm).normalize(); this.n.push(_n.x, _n.y, _n.z);
    this.c.push(col.r, col.g, col.b); this.m.push(mat); return this.p.length / 3 - 1;
  }
  begin() { this.nm = _nm.getNormalMatrix(this.M).clone(); }

  // 모서리 둥근 상자. 중심 기준. o.skip: 안 보이는 면('-y' 등)
  box(cx, cy, cz, w, h, d, col, mat = 0, o = {}) {
    this.begin(); const c = _c.set(col).clone(), r = this.flat || Math.max(w, h, d) < 0.2 || ((o.r ?? 0.035) < (this.fine || 0) && Math.max(w, h, d) < 1.7) ? 0 : Math.min(o.r ?? 0.035, w / 2.01, h / 2.01, d / 2.01), sg = o.seg ?? this.seg, skip = o.skip || '';
    const H = [w / 2, h / 2, d / 2], I = H.map((x) => x - r);
    const small = Math.max(w, h, d) < 0.6; const ticks = (half) => { const inner = half - r, n = small ? 1 : Math.max(1, Math.round(inner * 2 / sg)); const t = r > 0.001 ? [-half] : []; for (let i = 0; i <= n; i++) t.push(-inner + inner * 2 * i / n); if (r > 0.001) t.push(half); return t; };
    const F = [['+x', 0, 2, 1, 1, -1], ['-x', 0, 2, 1, -1, 1], ['+y', 1, 0, 2, 1, -1], ['-y', 1, 0, 2, -1, 1], ['+z', 2, 0, 1, 1, 1], ['-z', 2, 0, 1, -1, -1]];
    for (const [name, ax, ua, va, sgn, us] of F) {
      if (skip.includes(name)) continue;
      const tu = ticks(H[ua]), tv = ticks(H[va]), base = this.p.length / 3;
      for (const v of tv) for (const u of tu) {
        const q = [0, 0, 0]; q[ax] = sgn * H[ax]; q[ua] = u * us; q[va] = v;
        const k = q.map((x, i) => Math.max(-I[i], Math.min(I[i], x))), n = q.map((x, i) => x - k[i]);
        // 모서리 줄은 45도 방향으로 눌러 굴린다
        const e = [Math.abs(q[ua] - k[ua]) > 1e-6, Math.abs(q[va] - k[va]) > 1e-6]; let nn;
        if (r <= 0.001) nn = [0, 0, 0].map((_, i) => (i === ax ? sgn : 0));
        else { nn = [0, 0, 0]; nn[ax] = sgn; if (e[0]) nn[ua] = Math.sign(q[ua]); if (e[1]) nn[va] = Math.sign(q[va]); }
        const l = Math.hypot(...nn); nn = nn.map((x) => x / l);
        const pp = k.map((x, i) => x + nn[i] * r);
        this.vert(cx + pp[0], cy + pp[1], cz + pp[2], nn[0], nn[1], nn[2], c, mat); void n;
      }
      const U = tu.length;
      for (let j = 0; j < tv.length - 1; j++) for (let i = 0; i < U - 1; i++) { const a = base + j * U + i, b = a + 1, e2 = a + U, f = e2 + 1; this.i.push(a, b, f, a, f, e2); }
    }
    return this;
  }
  // 밑면이 y0에 놓인 상자
  slab(cx, y0, cz, w, h, d, col, mat, o) { return this.box(cx, y0 + h / 2, cz, w, h, d, col, mat, o); }

  // 돌림체: prof = [[r,y],...]
  lathe(cx, cy, cz, prof, col, mat = 0, seg = 14, o = {}) {
    this.begin(); const c = _c.set(col).clone(), base = this.p.length / 3, N = prof.length;
    for (let j = 0; j < N; j++) {
      const a = prof[Math.max(0, j - 1)], b = prof[Math.min(N - 1, j + 1)]; let dr = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dr, dy) || 1; const nr = dy / l, ny = -dr / l;
      for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, x = Math.cos(t), z = Math.sin(t); this.vert(cx + x * prof[j][0], cy + prof[j][1], cz + z * prof[j][0], x * nr, ny, z * nr, c, mat); }
    }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + 1, e = a + seg + 1, f = e + 1; this.i.push(a, e, f, a, f, b); }
    return this;
  }
  cyl(cx, y0, cz, r, h, col, mat = 0, seg = 12, o = {}) {
    const r1 = o.r1 ?? r, b = Math.min(0.03, r * 0.25, h * 0.25), n = Math.max(1, Math.round(h / (o.seg ?? 1.6))); const pr = o.open ? [] : [[0.001, 0], [r - b, 0]]; pr.push([r, b]);
    for (let i = 1; i < n; i++) { const t = i / n; pr.push([r + (r1 - r) * t, b + (h - 2 * b) * t]); }
    pr.push([r1, h - b]); if (!o.open) pr.push([r1 - b, h], [0.001, h]);
    // 뚜껑 가장자리 법선이 뭉개지지 않게 겹친 고리
    return this.lathe(cx, y0, cz, pr, col, mat, seg);
  }
  tube(pts, r, col, mat = 0, seg = 6, closed = false) {
    this.begin(); const c = _c.set(col).clone(), V = pts.map((p) => (p.isVector3 ? p : new T.Vector3(...p))), base = this.p.length / 3; let up = new T.Vector3(0, 1, 0);
    const N = V.length, rr = Array.isArray(r) ? r : null;
    for (let i = 0; i < N; i++) {
      const t = new T.Vector3().subVectors(V[Math.min(N - 1, i + 1)], V[Math.max(0, i - 1)]).normalize();
      if (Math.abs(t.dot(up)) > 0.95) up = Math.abs(t.x) < 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 0, 1);
      const s = new T.Vector3().crossVectors(t, up).normalize(), u2 = new T.Vector3().crossVectors(s, t); up = u2.clone(); const R = rr ? rr[i] : r;
      for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), n = new T.Vector3().addScaledVector(s, x).addScaledVector(u2, y); this.vert(V[i].x + n.x * R, V[i].y + n.y * R, V[i].z + n.z * R, n.x, n.y, n.z, c, mat); }
    }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + 1, e = a + seg + 1, f = e + 1; this.i.push(a, e, f, a, f, b); }
    return this;
  }
  // 바위: 여러 평면으로 깎고 모서리를 둥글린 덩어리
  rock(cx, cy, cz, rx, ry, rz, col, mat, R, seg = 18) {
    this.begin(); const c = _c.set(col).clone(), P = []; for (let i = 0; i < 13; i++) { const z = R() * 2 - 1, a = R() * 6.283, k = Math.sqrt(1 - z * z); P.push([Math.cos(a) * k, z, Math.sin(a) * k, 0.62 + R() * 0.3]); } P.push([0, 1, 0.12, 0.72]);
    const ph = R() * 9, f = (x, y, z) => { let s = 0; for (const q of P) { const d = (x * q[0] + y * q[1] + z * q[2]) / q[3]; if (d > 0) s += d ** 14; } s += 0.9 ** 14; return s ** (-1 / 14) * (1 + 0.035 * Math.sin(x * 7 + ph) * Math.sin(y * 8 + ph * 2) + 0.02 * Math.sin(z * 15 + x * 11 + ph)); };
    const at = (u, v) => { const a = u * 6.28318, e = v * Math.PI, x = Math.sin(e) * Math.cos(a), y = Math.cos(e), z = Math.sin(e) * Math.sin(a), r = f(x, y, z); return new T.Vector3(x * r * rx, y * r * ry, z * r * rz); }, sv = Math.max(6, Math.round(seg * 0.6)), base = this.p.length / 3, h = 0.012;
    for (let j = 0; j <= sv; j++) for (let i = 0; i <= seg; i++) { const u = i / seg, v = j / sv, p = at(u, v), vv = Math.min(0.985, Math.max(0.015, v)), n = at(u, vv + h).sub(at(u, vv - h)).cross(at(u + h, vv).sub(at(u - h, vv))).normalize(); if (n.dot(p) < 0) n.negate(); this.vert(cx + p.x, cy + p.y, cz + p.z, n.x, n.y, n.z, c, mat); }
    for (let j = 0; j < sv; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + 1, e = a + seg + 1, g = e + 1; this.i.push(a, b, g, a, g, e); } return this;
  }
  // 네 점 판 (반시계). n칸으로 나눈다
  quad(a, b, c2, d, col, mat = 0, nu = 1, nv = 1, col2 = null) {
    this.begin(); const c = _c.set(col).clone(), cc = col2 ? new T.Color(col2) : null, A = new T.Vector3(...a), B = new T.Vector3(...b), C = new T.Vector3(...c2), D = new T.Vector3(...d);
    const nn = new T.Vector3().crossVectors(new T.Vector3().subVectors(B, A), new T.Vector3().subVectors(D, A)).normalize(), base = this.p.length / 3, t = new T.Color();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; const x = A.clone().lerp(B, u).lerp(D.clone().lerp(C, u), v); t.copy(c); if (cc) t.lerp(cc, v); this.vert(x.x, x.y, x.z, nn.x, nn.y, nn.z, t, mat); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i; this.i.push(p, p + 1, p + nu + 2, p, p + nu + 2, p + nu + 1); }
    return this;
  }
  merge(o) { const b = this.p.length / 3; for (const k of ['p', 'n', 'c', 'm']) { const s = o[k], t = this[k]; for (let i = 0; i < s.length; i++) t.push(s[i]); } for (let i = 0; i < o.i.length; i++) this.i.push(o.i[i] + b); return this; }
  build() {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('mid', new T.Float32BufferAttribute(this.m, 1)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
