// 비탈에 다닥다닥 붙은 파스텔 집. 감천문화마을처럼 평평한 옥상, 초록 방수칠, 파란 물탱크.
import * as T from '../../vendor/three.module.js';
import { MAT } from './geo.js';

export const WALLS = ['#f2b3ad', '#f6c9a0', '#f5e09a', '#b4dcc3', '#a2cee6', '#c9bbe2', '#f4e8d2', '#ec9a86', '#8accc9', '#f3efe6', '#f4c4cf', '#cfe3a8', '#9fb9e4', '#f0d9b8'];
export const ROOFS = ['#4f9a6c', '#4f9a6c', '#5b9f7c', '#58a3cc', '#c4705a', '#8d938f', '#d98f63'];
export const TRIM = '#f6f3ea';
const DOORS = ['#3d7f8f', '#c8553d', '#44688e', '#7a5a3c', '#4f8a5b', '#d99a2b', '#8b3f4f'];
const tint = (hex, k) => { const c = new T.Color(hex); return k > 0 ? c.lerp(new T.Color('#ffffff'), k) : c.multiplyScalar(1 + k); };

export function windowUnit(g, w, h, R, det) {
  // 창 하나: +z를 보는 벽면(z=0) 위에 붙는다
  const fr = R() < 0.75 ? '#f7f5ef' : R() < 0.5 ? '#6b5a4a' : '#bfc7cc', t = 0.07;
  if (det < 1) { g.box(0, 0, 0.02, w, h, 0.06, fr, MAT.paint, { r: 0, skip: '-z' }); g.box(0, 0, 0.045, w - 0.16, h - 0.16, 0.05, '#26405a', MAT.glass, { r: 0, skip: '-z+x-x+y-y' }); return; }
  g.box(0, h / 2 - t / 2, 0.03, w, t, 0.12, fr, MAT.paint, { r: 0.012, skip: '-z' }); g.box(0, -h / 2 + t / 2, 0.03, w, t, 0.12, fr, MAT.paint, { r: 0.012, skip: '-z' });
  g.box(-w / 2 + t / 2, 0, 0.03, t, h, 0.12, fr, MAT.paint, { r: 0.012, skip: '-z+y-y' }); g.box(w / 2 - t / 2, 0, 0.03, t, h, 0.12, fr, MAT.paint, { r: 0.012, skip: '-z+y-y' });
  g.box(0, 0, 0.03, 0.05, h - t, 0.09, fr, MAT.paint, { r: 0, skip: '-z+y-y' });
  const cur = R();
  g.box(0, 0, 0.0, w - t, h - t, 0.05, '#1f3850', MAT.glass, { r: 0, skip: '-z+x-x+y-y' });
  if (cur < 0.45) { const cc = ['#e9d6c2', '#cfe0e6', '#f0c9c4', '#dfe6c6'][Math.floor(R() * 4)]; g.box(-w * 0.31, 0.02, 0.028, w * 0.26, h - t * 2.2, 0.01, cc, MAT.cloth, { r: 0, skip: '-z+x-x+y-y' }); if (cur < 0.28) g.box(w * 0.31, 0.02, 0.028, w * 0.26, h - t * 2.2, 0.01, cc, MAT.cloth, { r: 0, skip: '-z+x-x+y-y' }); }
  g.box(0, -h / 2 - 0.05, 0.09, w + 0.16, 0.08, 0.24, '#d9d4c8', MAT.concrete, { r: 0.02, skip: '-z' });
  if (det > 1 && R() < 0.25) { // 방범창
    for (let i = -3; i <= 3; i++) g.box(i * w / 7.5, 0, 0.2, 0.022, h + 0.06, 0.022, '#e8e8e6', MAT.paint, { r: 0 }); g.box(0, h / 2, 0.2, w + 0.04, 0.03, 0.03, '#e8e8e6', MAT.paint, { r: 0 }); g.box(0, -h / 2, 0.2, w + 0.04, 0.03, 0.03, '#e8e8e6', MAT.paint, { r: 0 }); for (const s of [-1, 1]) g.box(s * w / 2, -h / 2, 0.12, 0.03, 0.03, 0.18, '#e8e8e6', MAT.paint, { r: 0 });
  }
}

export function doorUnit(g, R, det) {
  const c = DOORS[Math.floor(R() * DOORS.length)], w = 0.95, h = 2.05;
  g.box(0, h / 2, 0.02, w + 0.18, h + 0.12, 0.08, '#efe9dc', MAT.paint, { r: 0.015, skip: '-z-y' }); g.box(0, h / 2 - 0.02, 0.05, w, h - 0.04, 0.09, c, MAT.paint, { r: 0.02, skip: '-z-y' });
  if (det > 0) { g.box(0, h * 0.72, 0.1, w * 0.62, h * 0.3, 0.03, tint(c, 0.16), MAT.paint, { r: 0.012, skip: '-z' }); g.box(0, h * 0.28, 0.1, w * 0.62, h * 0.34, 0.03, tint(c, 0.16), MAT.paint, { r: 0.012, skip: '-z' }); g.box(w * 0.38, h * 0.49, 0.13, 0.05, 0.16, 0.07, '#d8c27a', MAT.paint, { r: 0.015 }); }
  const cn = ['#c8553d', '#4f8a7b', '#e0ac4a', '#5f86ad'][Math.floor(R() * 4)];
  g.tf([0, h + 0.36, 0.38], [0.32, 0, 0], () => { g.box(0, 0, 0, w + 0.6, 0.05, 0.85, cn, MAT.metal, { r: 0.015 }); }); if (det > 0) for (const s of [-1, 1]) g.tube([[s * (w / 2 + 0.16), h + 0.05, 0.02], [s * (w / 2 + 0.16), h + 0.24, 0.62]], 0.018, '#c9c9c4', MAT.paint, 5);
  g.box(0, 0.05, 0.3, w + 0.35, 0.1, 0.55, '#b9b3a6', MAT.concrete, { r: 0.02, skip: '-z-y' });
}

export function waterTank(g, x, y, z, R, det = 2) {
  const c = R() < 0.62 ? '#2f7fc0' : R() < 0.6 ? '#e6b52e' : '#d9dcd8', r = 0.62 + R() * 0.16, h = 1.15 + R() * 0.35, b = 0.42;
  for (const [a, e] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + a * r * 0.62, y + b / 2, z + e * r * 0.62, 0.09, b, 0.09, '#8f8f8a', MAT.metal, { r: 0, skip: '-y' });
  g.box(x, y + b, z, r * 1.7, 0.08, r * 1.7, '#a39c8c', MAT.concrete, { r: 0.01 });
  const p = [[0.001, 0], [r * 0.96, 0], [r, 0.04]]; const n = det > 1 ? 4 : det ? 2 : 0; if (!n) p.push([r, 0.1]); for (let i = 0; i < n; i++) { const a = 0.08 + (h - 0.12) * i / n, e = (h - 0.12) / n; p.push([r, a], [r, a + e * 0.62], [r * 0.955, a + e * 0.74], [r * 0.955, a + e * 0.86]); }
  p.push([r, h - 0.03], [r * 0.93, h + 0.1], [r * 0.6, h + 0.24]); if (det) p.push([r * 0.3, h + 0.28], [r * 0.3, h + 0.36], [0.001, h + 0.37]); else p.push([0.001, h + 0.3]);
  g.lathe(x, y + b + 0.04, z, p, c, MAT.paint, det > 1 ? 18 : det ? 13 : 9);
}
export function acUnit(g, x, y, z, ry) {
  g.at(x, y, z, ry, () => { g.box(0, 0.31, 0.2, 0.86, 0.6, 0.34, '#eceae2', MAT.paint, { r: 0.03 }); g.tf([-0.12, 0.31, 0.375], [Math.PI / 2, 0, 0], () => { g.lathe(0, 0, 0, [[0.001, 0.0], [0.2, 0.0], [0.23, 0.012], [0.25, 0.0]], '#5a5f63', MAT.paint, 14); }); for (const s of [-0.3, 0.3]) g.box(s, -0.02, 0.2, 0.05, 0.06, 0.4, '#77736a', MAT.metal, { r: 0 }); g.tube([[0.38, 0.5, 0.1], [0.55, 0.55, 0.06], [0.58, 0.1, 0.05], [0.58, -1.0, 0.05]], 0.03, '#e2ddd0', MAT.paint, 6); });
}
export function pot(g, x, y, z, R, leaves, o = {}) {
  const k = R(), s = o.s ?? 0.8 + R() * 0.5;
  if (k < 0.45) { g.lathe(x, y, z, [[0.001, 0], [0.24 * s, 0], [0.33 * s, 0.26 * s], [0.36 * s, 0.27 * s], [0.36 * s, 0.31 * s], [0.31 * s, 0.31 * s], [0.30 * s, 0.25 * s]], '#7d2c25', MAT.paint, 26); g.lathe(x, y, z, [[0.302 * s, 0.258 * s], [0.2 * s, 0.275 * s], [0.001, 0.28 * s]], '#3a2a1e', MAT.rock, 14); leaves?.push({ x, y: y + 0.27 * s, z, r: 0.32 * s, k: 'herb' }); } // 고무대야 텃밭
  else { const c = ['#c4704a', '#e9e2d2', '#5d8fb0', '#d8a14a'][Math.floor(R() * 4)]; g.lathe(x, y, z, [[0.001, 0], [0.13 * s, 0], [0.19 * s, 0.3 * s], [0.22 * s, 0.31 * s], [0.22 * s, 0.37 * s], [0.18 * s, 0.37 * s], [0.17 * s, 0.31 * s]], c, MAT.paint, 22); g.lathe(x, y, z, [[0.178 * s, 0.318 * s], [0.12 * s, 0.335 * s], [0.001, 0.34 * s]], '#3a2a1e', MAT.rock, 12); leaves?.push({ x, y: y + 0.34 * s, z, r: 0.27 * s, k: R() < 0.55 ? 'flower' : 'herb' }); }
}

export function laundry(g, cl, x0, y, z0, x1, z1, R) {
  const n = 9, pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t, y - 0.16 * 4 * t * (1 - t), z0 + (z1 - z0) * t]); }
  g.tube(pts, 0.012, '#e8e4da', MAT.paint, 4); const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0); let s = 0.35;
  while (s < L - 0.7) { const w = 0.42 + R() * 0.42, h = 0.5 + R() * 0.5, t = (s + w / 2) / L, c = ['#f7f4ee', '#f7f4ee', '#e88f86', '#7fb2d9', '#f3d27a', '#9cc9a6', '#d9c3e6', '#3f5f86'][Math.floor(R() * 8)]; cl.push({ x: x0 + (x1 - x0) * t, y: y - 0.16 * 4 * t * (1 - t), z: z0 + (z1 - z0) * t, ry: a, w, h, c, ph: R() * 6, shirt: R() < 0.35 }); s += w + 0.12 + R() * 0.25; }
}

// o: {x,y,z(앞면 아님, 중심), ry, w, d, floors, wall, roof, det(0~2), base(밑으로 뻗는 축대)}
export function house(g, o, R, ctx) {
  const { w, d } = o, fh = 2.7, H = o.floors * fh + (o.extra ?? 0), det = o.det ?? 1, wall = o.wall, base = o.base ?? 1.2;
  const seg0 = g.seg; g.seg = o.fine ? 9 : det > 1 ? 1.3 : det > 0 ? 2.2 : 3.2; g.flat = det < 1; const fine0 = g.fine; g.fine = o.fine ? (det > 1 ? 0.016 : 1) : 0; /* fine: 멀리서 안 보일 잔 모서리는 굴리지 않는다 */
  g.at(o.x, o.y, o.z, o.ry || 0, () => {
    g.box(0, -base / 2 + 0.1, 0, w + 0.16, base + 0.2, d + 0.16, '#b3aa9b', base > 1.6 ? MAT.stone : MAT.concrete, { r: 0.03, skip: '-y' });
    g.box(0, H / 2, 0, w, H, d, wall, MAT.plaster, { r: 0.05, skip: '-y+y' });
    const roof = o.roof;
    if (o.gable) { // 기와지붕 집
      const e = 0.42, rh = w * 0.24, col = o.gable; const rows = det > 0 ? Math.round((d + e * 2) / 0.3) : 0;
      for (const s of [-1, 1]) {
        const len = Math.hypot(w / 2 + e, rh), an = Math.atan2(rh, w / 2 + e);
        g.tf([s * (w / 4 + e / 2), H + rh / 2 + 0.05, 0], [0, 0, -s * an], () => { g.box(0, 0, 0, len, 0.12, d + e * 2, col, MAT.tile, { r: 0.02, seg: 1.5 }); if (rows) for (let i = 0; i <= rows; i++) g.tf([0, 0.055, -d / 2 - e + i * (d + e * 2) / rows], [0, 0, Math.PI / 2], () => { g.cyl(0, -len / 2, 0, 0.062, len, col, MAT.tile, 6, { open: true, seg: 3 }); }); });
      }
      g.tf([0, H + rh + 0.12, 0], [Math.PI / 2, 0, 0], () => { g.cyl(0, -d / 2 - e, 0, 0.13, d + e * 2, tint(col, -0.15), MAT.tile, 8, { seg: 2 }); });
      for (const s of [-1, 1]) { g.begin(); g.quad([-w / 2 * s, H - 0.02, s * (d / 2 - 0.01)], [w / 2 * s, H - 0.02, s * (d / 2 - 0.01)], [0, H + rh, s * (d / 2 - 0.01)], [0, H + rh, s * (d / 2 - 0.01)], wall, MAT.plaster, 1, 1); }
    } else {
      const ph = o.parapet ?? 0.5, pt = 0.16;
      g.box(0, H + 0.02, 0, w - 0.05, 0.12, d - 0.05, roof, MAT.roof, { r: 0, skip: '-y+x-x+z-z' });
      g.box(0, H, 0, w - 0.05, 0.24, d - 0.05, wall, MAT.plaster, { r: 0, skip: '-y+y' }); // 벽과 난간 이음매 뒤를 막는다
      const pc = tint(wall, 0.3); for (const s of [-1, 1]) { g.box(0, H + ph / 2, s * (d / 2 - pt / 2), w, ph, pt, wall, MAT.plaster, { r: 0.02, skip: '-y' }); g.box(s * (w / 2 - pt / 2), H + ph / 2, 0, pt, ph, d - pt * 2, wall, MAT.plaster, { r: 0.02, skip: '-y+z-z' }); g.box(0, H + ph + 0.03, s * (d / 2 - pt / 2), w + 0.1, 0.07, pt + 0.1, pc, MAT.concrete, { r: 0.015 }); g.box(s * (w / 2 - pt / 2), H + ph + 0.03, 0, pt + 0.1, 0.07, d - pt * 2 - 0.1, pc, MAT.concrete, { r: 0.015, skip: '+z-z' }); }
      const ry = H + 0.08; let used = 0;
      if (R() < 0.62) { waterTank(g, (R() < 0.5 ? -1 : 1) * (w / 2 - 1.1), ry, (R() < 0.5 ? -1 : 1) * (d / 2 - 1.15), R, det); used = 1; }
      if (w > 5 && R() < 0.33) { const hw = 1.9 + R() * 0.7; g.box(w / 2 - hw / 2 - 0.3, ry + 1.05, 0, hw, 2.1, Math.min(2.4, d - 1.2), tint(wall, 0.12), MAT.plaster, { r: 0.04, skip: '-y' }); g.box(w / 2 - hw / 2 - 0.3, ry + 2.16, 0, hw + 0.4, 0.1, Math.min(2.4, d - 1.2) + 0.4, roof, MAT.roof, { r: 0.02 }); g.at(w / 2 - hw - 0.3, ry, 0, -Math.PI / 2, () => { g.box(0, 0.95, 0.03, 0.8, 1.8, 0.07, '#6f8fa5', MAT.paint, { r: 0.015 }); }); }
      else if (det > 0 && R() < 0.6 && w > 4) { const zz = (R() - 0.5) * (d - 2.4); for (const s of [-1, 1]) g.box(s * (w / 2 - 0.7), ry + 0.95, zz, 0.06, 1.9, 0.06, '#b9bdbd', MAT.metal, { r: 0 }); laundry(g, ctx.cloth(g), -w / 2 + 0.7, ry + 1.8, zz, w / 2 - 0.7, zz, R); }
      if (det > 0 && R() < 0.7) for (let i = 0; i < 2 + R() * 3; i++) pot(g, -w / 2 + 0.6 + i * 0.62, ry, -(d / 2 - 0.5) * (used ? -1 : 1), R, ctx.leaves(g));
      if (det > 0 && R() < 0.5) { const ax = (R() - 0.5) * w * 0.7, az = (R() - 0.5) * d * 0.7; g.cyl(ax, ry, az, 0.025, 1.9, '#aeb3b5', MAT.metal, 5, { seg: 3 }); for (let i = 0; i < 4; i++) g.box(ax, ry + 1.3 + i * 0.16, az, 0.8 - i * 0.14, 0.018, 0.018, '#aeb3b5', MAT.metal, { r: 0 }); }
    }
    // 창과 문
    const faces = [[0, d / 2, 0, w], [Math.PI, d / 2, 0, w], [Math.PI / 2, w / 2, 0, d], [-Math.PI / 2, w / 2, 0, d]];
    faces.forEach(([a, off, , len], fi) => {
      if (o.blind?.includes(fi)) return;
      g.push(new T.Matrix4().makeRotationY(a)); g.push(new T.Matrix4().makeTranslation(0, 0, off));
      const nW = Math.max(1, Math.floor((len - 0.6) / 2.05)), doorAt = o.door === fi ? Math.floor(R() * nW) : -1;
      for (let f = 0; f < o.floors; f++) {
        for (let i = 0; i < nW; i++) {
          const x = (i - (nW - 1) / 2) * (len - 0.5) / nW;
          if (f === 0 && i === doorAt) { g.push(new T.Matrix4().makeTranslation(x, 0, 0)); doorUnit(g, R, det); o.step?.(g); g.pop(); continue; }
          if (R() < 0.14) { if (det > 0 && f > 0 && R() < 0.8) acUnit(g, x, f * fh + 0.7, 0, 0); continue; }
          const ww = 1.0 + (R() < 0.4 ? 0.35 : 0), hh = R() < 0.2 ? 0.7 : 1.15; g.push(new T.Matrix4().makeTranslation(x, f * fh + 1.52 + (1.15 - hh) / 2, 0)); windowUnit(g, ww, hh, R, det); g.pop();
        }
        if (f > 0) g.box(0, f * fh, 0.02, len + 0.02, 0.12, 0.07, tint(wall, 0.35), MAT.plaster, { r: 0.015, skip: '-z+x-x' });
      }
      if (det > 0 && R() < 0.7) { const s = R() < 0.5 ? -1 : 1; g.cyl(s * (len / 2 - 0.2), -0.1, 0.07, 0.05, H + 0.1, tint(wall, -0.18), MAT.paint, 7, { seg: 3 }); }
      g.pop(); g.pop();
    });
  });
  g.seg = seg0; g.flat = false; g.fine = fine0;
}
