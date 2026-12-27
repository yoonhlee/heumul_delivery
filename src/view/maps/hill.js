// 언덕 마을 전체를 쌓는다. node에서도 돌아서 빛 굽기에 같은 모양을 쓴다.
import * as T from '../../../vendor/three.module.js';
import { Geo, MAT } from '../geo.js';
import { staticMaterial } from '../materials.js';
import { buildPlants, buildCloths } from '../plants.js';
import { bakeShore, makeSea } from '../sea.js';
import { makeSkyDome } from '../sky.js';
import { house, pot, acUnit, waterTank, windowUnit, doorUnit, laundry, WALLS, ROOFS, TRIM } from '../houses.js';
import { L, terrain, terrainCut } from '../../maps/hill.js';
import { warehouse } from '../warehouse.js';
import { mulberry32 } from '../../sim/rng.js';

const HAZ = 16;
function buildTown() {
  const g = new Geo(), R = mulberry32(20261223);
  const cloths = [], leaves = [], trees = [], decals = [], lamps = [], wires = [];
  const q = new T.Quaternion(), e = new T.Euler();
  const yawOf = (M) => { q.setFromRotationMatrix(M); e.setFromQuaternion(q, 'YXZ'); return e.y; };
  const ctx = {
    cloth: (gg) => ({ push: (c) => { const p = new T.Vector3(c.x, c.y, c.z).applyMatrix4(gg.M); cloths.push({ ...c, x: p.x, y: p.y, z: p.z, ry: c.ry + yawOf(gg.M) }); } }),
    leaves: (gg) => ({ push: (c) => { const p = new T.Vector3(c.x, c.y, c.z).applyMatrix4(gg.M); leaves.push({ ...c, x: p.x, y: p.y, z: p.z }); } }),
  };

  // ── 지형 ──
  const tg = new Geo();
  { // 가까운 땅은 촘촘히
    const xs = [], zs = []; for (let x = -160; x <= 210;) { xs.push(x); x += x > 17 && x < 40 ? 0.5 : x > -30 && x < 62 ? 1 : x > -60 && x < 100 ? 2.5 : 5; } for (let z = -78; z <= 126;) { zs.push(z); z += z > -47 && z < -14 ? 0.6 : z > -60 && z < 18 ? 1.1 : 4; }
    tg.begin(); const c = new T.Color('#6f7f3c'), hh = (x, z) => terrainCut(x, z) + 0.22 * Math.sin(x * 1.1 + z * 0.7) * Math.sin(z * 0.9) + 0.07 * Math.sin(x * 2.9 + z * 1.3 + 1) * Math.sin(z * 2.6 - x * 0.8) + 0.035 * Math.sin(x * 5.3 - z * 3.1) * Math.sin(z * 4.7 + x * 2.2);
    for (const z of zs) for (const x of xs) { const e2 = 0.35, n = new T.Vector3(hh(x - e2, z) - hh(x + e2, z), 2 * e2, hh(x, z - e2) - hh(x, z + e2)).normalize(); const steep = n.y < 0.6 || (x > 18 && x < 38 && z < -22 && z > -46 && n.y < 0.86); tg.vert(x, hh(x, z), z, n.x, n.y, n.z, c, steep ? MAT.rock : MAT.grass); }
    const X = xs.length; for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < X - 1; i++) { const a = j * X + i, b = a + 1, d = a + X, f = d + 1; tg.i.push(a, d, b, b, d, f); }
    const rc = new T.Color('#a08c74'); for (let i = 0; i < tg.m.length; i++) if (tg.m[i] === MAT.rock) { tg.c[i * 3] = rc.r; tg.c[i * 3 + 1] = rc.g; tg.c[i * 3 + 2] = rc.b; }
  }

  warehouse(g, R, lamps);

  // 어느 쪽에서 봐도 떠 보이지 않게: 네모난 밑동 아래의 가장 낮은 땅
  const lowest = (x0, x1, z0, z1) => { let m = 1e9; const nx = Math.max(1, Math.ceil((x1 - x0) / 1.2)), nz = Math.max(1, Math.ceil((z1 - z0) / 1.2)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) m = Math.min(m, terrainCut(x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz)); return m - 0.45; };
  // y0에서 끊긴 담 밑에 돌축대를 땅속까지 받친다
  const footing = (x0, x1, z0, z1, y0, o = 0.05) => { const lo = lowest(x0 - 0.2, x1 + 0.2, z0 - 0.2, z1 + 0.2); if (lo < y0 - 0.05) g.box((x0 + x1) / 2, (lo + y0 + 0.02) / 2, (z0 + z1) / 2, x1 - x0 + o * 2, y0 + 0.02 - lo, z1 - z0 + o * 2, '#a59d90', MAT.stone, { r: 0.04, seg: 1.2, skip: '-y' }); };

  // ── 길 ──
  const pave = '#c9c1b2', edge = '#ddd6c8';
  const P = (x0, x1, y, z0, z1, c = pave, m = MAT.path, th = 0.5) => g.box((x0 + x1) / 2, y - th / 2, (z0 + z1) / 2, x1 - x0, th, z1 - z0, c, m, { r: 0.03, seg: 0.9, skip: '-y' });
  const t = L.top; P(t.x0, t.x1, t.y, t.z0, -0.25);
  // 축대 옹벽 (서쪽 낭떠러지)
  const ret = (x, y1, y0, z0, z1, n) => { y0 = Math.min(y0, lowest(x - 0.3, x + 0.3, z0, z1)); g.box(x, (y0 + y1) / 2, (z0 + z1) / 2, 0.5, y1 - y0, z1 - z0, '#a59d90', MAT.stone, { r: 0.05, seg: 1.1 }); };
  ret(t.x0 + 0.25, 11.75, 5, t.z0, 0.3); g.box(t.x0 - 0.15, 12.1, -1.8, 0.3, 0.8, 3.6, '#e8e2d4', MAT.plaster, { r: 0.04 }); g.box(0, 9, -0.1, 14, 5.4, 0.4, '#a59d90', MAT.stone, { r: 0.05 });
  g.box(t.x0 + 0.1, 12.004, -4.5, 0.2, 0.012, 1.9, '#fff', HAZ, { r: 0, skip: '-y' });
  // 계단: 챌면마다 무지개 파스텔
  const s = L.stairs, bow = ['#ef9f97', '#f4b98a', '#f3d982', '#bfdc9a', '#93d0b4', '#8ec6df', '#9fb2e2', '#c6aee0'];
  for (let i = 0; i < s.n; i++) {
    const y = 12 - s.rise * (i + 1), z1 = s.z1 - s.run * i, cx = (s.x0 + s.x1) / 2, w = s.x1 - s.x0;
    g.box(cx, y - 0.35, z1 - s.run / 2, w, 0.7, s.run + 0.02, pave, MAT.path, { r: 0.03, seg: 1.0, skip: '-y' });
    g.box(cx, y + s.rise / 2 + 0.0, z1 + 0.006, w - 0.1, s.rise - 0.07, 0.02, bow[i % 8], MAT.paint, { r: 0.004, skip: '-y+y+z', seg: 1.2 });
    g.box(cx, y + 0.004, z1 - s.run + 0.09, w - 0.06, 0.012, 0.09, '#efe9da', MAT.paint, { r: 0, skip: '-y', seg: 1.4 });
    g.box(s.x0 + 0.13, y + 0.006, z1 - s.run / 2, 0.24, 0.012, s.run - 0.1, '#fff', HAZ, { r: 0, skip: '-y' });
    ret(s.x0 + 0.25, y - 0.1, 3.4, z1 - s.run, z1);
  }
  { // 비탈길
    const a = L.ramp, ang = Math.atan2(3.6, 9), len = Math.hypot(3.6, 9); g.tf([(a.x0 + a.x1) / 2 + 0.1, 10.2 - 0.25 * Math.cos(ang), -10 + 0.25 * Math.sin(ang)], [-ang, 0, 0], () => { g.box(0, 0, 0, a.x1 - a.x0 + 0.2, 0.5, len, '#d3cab9', MAT.path, { r: 0.02, seg: 0.9, skip: '-y' }); for (let i = -8; i <= 8; i++) g.box(0, 0.253, i * 0.55, a.x1 - a.x0 - 0.5, 0.012, 0.07, '#b1a798', MAT.concrete, { r: 0, skip: '-y' }); });
    g.box(a.x0 + 0.02, 9.6, -10, 0.12, 1, 9, '#c4bcad', MAT.concrete, { r: 0.0 });
  }
  g.box(4.8, 10.9, -7, 0.4, 7, 14, '#b9ad9c', MAT.stone, { r: 0.05, seg: 1.1 }); g.box(4.8, 14.45, -7, 0.56, 0.14, 14.1, edge, MAT.concrete, { r: 0.03 }); g.box(4.8, 9.2, -16.7, 0.4, 3.6, 5.4, '#b9ad9c', MAT.stone, { r: 0.05, seg: 1.1 }); g.box(4.8, 11.0, -16.7, 0.56, 0.12, 5.5, edge, MAT.concrete, { r: 0.03 });
  const m = L.mid; P(m.x0, m.x1, m.y, m.z0, m.z1); ret(m.x0 + 0.25, m.y - 0.25, 2.6, m.z0, m.z1); g.box(m.x0 + 0.14, m.y + 0.004, (m.z0 + m.z1) / 2, 0.26, 0.012, m.z1 - m.z0 - 0.1, '#fff', HAZ, { r: 0, skip: '-y' });
  // 골목
  const a1 = L.alley1, wallCap = (x0, x1, y0, y1, z0, z1, c, m2 = MAT.plaster) => { footing(x0, x1, z0, z1, y0); g.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, m2, { r: 0.04, seg: 0.9 }); g.box((x0 + x1) / 2, y1 + 0.05, (z0 + z1) / 2, x1 - x0 + 0.14, 0.12, z1 - z0 + 0.14, edge, MAT.concrete, { r: 0.03, seg: 1.4 }); };
  wallCap(a1.x1, m.x1 + 0.4, 6.4, m.y + 2.0, m.z0 - 0.35, m.z0, '#f0cdb0'); wallCap(m.x0, a1.x0, 5, m.y + 1.4, m.z0 - 0.35, m.z0, '#bfe0d2');
  { const len = Math.hypot(11, 1.2), ang = Math.atan2(1.2, 11); g.tf([0, 7.8 - 0.25, -24.5], [-ang, 0, 0], () => { g.box(0, 0, 0, 3.3, 0.5, len, pave, MAT.path, { r: 0.0, seg: 0.8, skip: '-y' }); for (const sx of [-1.42, 1.42]) g.box(sx, 0.252, 0, 0.3, 0.01, len, '#a8a093', MAT.concrete, { r: 0, skip: '-y' }); }); }
  wallCap(a1.x0 - 0.35, a1.x0, 3.5, 9.5, L.corner.z0 - 0.35, a1.z1 - 0.3, '#a9d6d8'); wallCap(a1.x1, a1.x1 + 0.35, 5, 10.1, L.alley2.z1 + 0.1, a1.z1 - 0.3, '#f3c7c9');
  P(L.corner.x0, L.corner.x1, 7.2, L.corner.z0, L.corner.z1); P(L.alley2.x0, L.alley2.x1, 7.2, L.alley2.z0, L.alley2.z1); g.box(9, 7.204, L.alley2.z1 - 0.24, 14.4, 0.01, 0.34, '#a8a093', MAT.concrete, { r: 0, skip: '-y' });
  wallCap(L.corner.x0 - 0.0, L.alley2.x1, 3.5, 8.8, L.alley2.z0 - 0.35, L.alley2.z0, '#f3dfa6'); wallCap(L.alley2.x0 + 0.35, L.alley2.x1, 5, 9.6, L.alley2.z1, L.alley2.z1 + 0.35, '#cbbfe4');
  { // 대문 기둥과 지붕
    const G = L.gate, z0 = L.alley2.z0, z1 = L.alley2.z1; for (const z of [z0 - 0.35, z1 + 0.35]) { { const lo = z < L.bridge.z ? Math.min(2.6, lowest(G.x - 0.4, G.x + 0.4, z - 0.35, z + 0.35)) : 7.1; g.box(G.x, (lo + 10.4) / 2, z, 0.75, 10.4 - lo, 0.62, '#e8ddc8', MAT.plaster, { r: 0.05 }); } g.box(G.x, 7.45, z, 0.85, 0.5, 0.72, '#9d9486', MAT.stone, { r: 0.04 }); }
    for (const z of [z0 - 1.35, z1 + 1.35]) { const lo = z < L.bridge.z ? Math.min(2.6, lowest(G.x - 0.1, G.x + 0.1, z - 0.95, z + 0.95)) : 7.1; g.box(G.x, (lo + 9.7) / 2, z, 0.2, 9.7 - lo, 1.9, '#e8ddc8', MAT.plaster, { r: 0.04 }); } g.box(G.x, 10.5, (z0 + z1) / 2, 0.6, 0.42, z1 - z0 + 1.6, '#8c5a3c', MAT.wood, { r: 0.04 });
    for (const s2 of [-1, 1]) g.tf([G.x + s2 * 0.48, 10.92, (z0 + z1) / 2], [0, 0, -s2 * 0.42], () => { g.box(0, 0, 0, 1.16, 0.1, z1 - z0 + 2.2, '#4c5b66', MAT.tile, { r: 0.02 }); for (let i = 0; i <= 18; i++) g.tf([0, 0.05, -2.7 + i * 0.3], [0, 0, Math.PI / 2], () => { g.cyl(0, -0.58, 0, 0.06, 1.16, '#4c5b66', MAT.tile, 6, { open: true, seg: 3 }); }); }); g.box(G.x, 11.17, (z0 + z1) / 2, 0.22, 0.18, z1 - z0 + 2.3, '#3e4b55', MAT.tile, { r: 0.05 });
    for (const zz of [z0 - 0.02, z1 + 0.02]) g.box(G.x, 7.215, zz > -31 ? z1 - 0.02 : z0 + 0.02, 0.16, 0.02, 0.04, '#777', MAT.metal, { r: 0 }); g.box(G.x, 7.206, (z0 + z1) / 2, 0.2, 0.014, z1 - z0, '#6e6a64', MAT.metal, { r: 0, skip: '-y' });
    g.box(G.x - 0.75, 7.204, (z0 + z1) / 2, 0.35, 0.012, z1 - z0 - 0.1, '#fff', HAZ, { r: 0, skip: '-y' }); g.box(G.x + 0.75, 7.204, (z0 + z1) / 2, 0.35, 0.012, z1 - z0 - 0.1, '#fff', HAZ, { r: 0, skip: '-y' });
  }
  const rail = (x0, x1, z0, z1, y0, y1, c = '#e8e2d4', m2 = MAT.plaster) => wallCap(Math.min(x0, x1), Math.max(x0, x1), y0, y1, Math.min(z0, z1), Math.max(z0, z1), c, m2);
  const p = L.plaza; P(p.x0, p.x1, 7.2, p.z0, p.z1); rail(p.x0, p.x1 - 0.4, p.z0 - 0.35, p.z0, 1.4, 8.0); rail(p.x0, p.x1 - 0.4, p.z1, p.z1 + 0.35, 1.4, 8.75, '#f0b9a8'); g.box(p.x1 - 0.15, 3.3, -31.65, 0.7, 7.3, 6.6, '#9d9486', MAT.stone, { r: 0.06, seg: 1 }); footing(p.x1 - 0.5, p.x1 + 0.2, -34.95, -28.35, -0.35);
  const br = L.bridge, f = L.far; P(f.x0, f.x1, 7.2, f.z0, f.z1); rail(f.x0 + 0.35, f.x1, f.z0 - 0.35, f.z0, 1.4, 8.0); rail(f.x0 + 0.35, f.x1, f.z1, f.z1 + 0.35, 1.4, 8.75, '#b9d9e8'); g.box(f.x0 + 0.15, 3.3, -31.65, 0.7, 7.3, 6.4, '#9d9486', MAT.stone, { r: 0.06, seg: 1 }); footing(f.x0 - 0.2, f.x0 + 0.5, -34.85, -28.45, -0.35);
  for (const [x, z1x] of [[p.x1 - 0.18, p.z1], [f.x0 + 0.18, f.z1]]) for (const [za, zb] of [[br.z + br.open, z1x], [p.z0, br.z - br.open]]) g.box(x, 7.72, (za + zb) / 2, 0.36, 1.05, zb - za, '#fff', HAZ, { r: 0.04 });
  for (const x of [p.x1 - 0.18, f.x0 + 0.18]) for (const sz of [-1, 1]) { const z = br.z + sz * (br.open + 0.2); g.cyl(x, 7.1, z, 0.17, 2.7, '#8a5f3f', MAT.wood, 26, { r1: 0.14 }); g.lathe(x, 9.77, z, [[0.13, 0], [0.165, 0.004], [0.184, 0.02], [0.192, 0.045], [0.188, 0.075], [0.172, 0.11], [0.146, 0.145], [0.108, 0.175], [0.06, 0.194], [0.001, 0.2]], '#c9654d', MAT.paint, 36); for (let i = 0; i < 4; i++) g.lathe(x, 8.95 + i * 0.07, z, [[0.158, -0.002], [0.180, 0.006], [0.194, 0.022], [0.198, 0.036], [0.194, 0.050], [0.180, 0.066], [0.158, 0.074]], '#c8ad80', MAT.cloth, 30); }
  { // 현관 비탈
    const S = L.slope, len = Math.hypot(8, 2.2), ang = Math.atan2(2.2, 8); g.tf([43 + 0.3 * Math.sin(ang), 8.3 - 0.3 * Math.cos(ang), -31.65], [0, 0, ang], () => { g.box(0, 0, 0, len + 0.04, 0.6, S.z1 - S.z0, '#d6cbb8', MAT.path, { r: 0, seg: 0.8, skip: '-y' }); for (let i = -7; i <= 7; i++) g.box(i * 0.55, 0.303, 0, 0.07, 0.012, S.z1 - S.z0 - 0.5, '#b6ab9a', MAT.concrete, { r: 0, skip: '-y' }); });
    for (const z of [S.z0 - 0.175, S.z1 + 0.175]) for (let i = 0; i < 4; i++) { const x0 = S.x0 + i * 2.05, y1 = 8.05 + i * 0.55; footing(x0, x0 + 2.06, z - 0.18, z + 0.18, 5); g.box(x0 + 1.03, (y1 + 5) / 2, z, 2.06, y1 - 5, 0.35, i % 2 ? '#f4d9a0' : '#f0b9a8', MAT.plaster, { r: 0.04, seg: 1 }); g.box(x0 + 1.03, y1 + 0.04, z, 2.12, 0.1, 0.48, edge, MAT.concrete, { r: 0.03 }); }
    rail(f.x1 - 0.2, f.x1 + 0.35, S.z1 + 0.35, f.z1, 6.4, 8.75, '#b9d9e8'); rail(f.x1 - 0.2, f.x1 + 0.35, f.z0, S.z0 - 0.35, 6.4, 8.3);
    const O = L.porch; P(O.x0, O.x1 + 0.4, O.y, O.z0, O.z1, '#d9cfbd'); rail(O.x0 + 0.35, O.x1, O.z0 - 0.35, O.z0, 6, 10.2); rail(O.x0 + 0.35, O.x1, O.z1, O.z1 + 0.35, 7, 10.7, '#f0b9a8'); rail(O.x0 - 0.05, O.x0 + 0.35, O.z0, S.z0 - 0.35, 7, 10.2); rail(O.x0 - 0.05, O.x0 + 0.35, S.z1 + 0.35, O.z1, 7, 10.2);
  }

  // ── 손님 집 ──
  {
    const x0 = 51.6, y = 9.4, z = -31.65; { const C = '#f7d774', o = { r: 0, seg: 1.1 }; g.box(x0 + 4.2, y + 2.9, z, 3.6, 5.8, 7.4, C, MAT.plaster, { r: 0.06, seg: 1.1, skip: '-y' }); // 문 안쪽은 진짜 현관이 보이게 비워 둔다
      for (const s2 of [-1, 1]) { g.box(x0 + 1.25, y + 2.9, z + s2 * 2.75, 2.5, 5.8, 1.9, C, MAT.plaster, o); g.box(x0 + 0.15, y + 1.375, z + s2 * 1.525, 0.3, 2.75, 0.55, C, MAT.plaster, o); } g.box(x0 + 1.25, y + 4.275, z, 2.5, 3.05, 3.6, C, MAT.plaster, o); } g.box(x0 + 3, y - 1.5, z, 6.2, 3, 7.6, '#a59d90', MAT.stone, { r: 0.05, skip: '-y+y' }); footing(x0 - 0.05, x0 + 6.05, z - 3.75, z + 3.75, y - 2.98);
    const e2 = 0.6, rh = 2.0; for (const s2 of [-1, 1]) { const len = Math.hypot(3.7 + e2, rh), an = Math.atan2(rh, 3.7 + e2); g.tf([x0 + 3, y + 5.8 + rh / 2 + 0.06, z + s2 * (3.7 + e2) / 2], [s2 * an, 0, 0], () => { g.box(0, 0, 0, 6 + e2 * 2, 0.14, len, '#e06a52', MAT.tile, { r: 0.03, seg: 1.4 }); for (let i = 0; i <= 22; i++) g.tf([-3.5 + i * 0.32, 0.07, 0], [Math.PI / 2, 0, 0], () => { g.cyl(0, -len / 2, 0, 0.075, len, '#e06a52', MAT.tile, 7, { open: true, seg: 3 }); }); }); }
    g.tf([x0 - 0.7, y + 7.92, z], [0, 0, -Math.PI / 2], () => { g.cyl(0, 0, 0, 0.16, 7.4, '#c5543f', MAT.tile, 10, { seg: 2 }); }); g.begin(); g.quad([x0 + 0.02, y + 5.78, z - 3.7], [x0 + 0.02, y + 5.78, z + 3.7], [x0 + 0.02, y + 7.8, z], [x0 + 0.02, y + 7.8, z], '#f7d774', MAT.plaster, 1, 1); g.box(x0 - 0.02, y + 6.6, z, 0.12, 0.9, 0.9, '#f7f3e6', MAT.paint, { r: 0.03 }); g.box(x0 - 0.05, y + 6.6, z, 0.12, 0.66, 0.66, '#1f3850', MAT.glass, { r: 0 });
    g.push(new T.Matrix4().makeRotationY(-Math.PI / 2).setPosition(x0, y, z)); // 앞면
    // 문은 따로 움직이니 틀만
    const dw = 2.5, dh = 2.75; g.box(-dw / 2 - 0.14, dh / 2, 0.06, 0.28, dh + 0.1, 0.24, '#fbf7ea', MAT.paint, { r: 0.03, skip: '-y' }); g.box(dw / 2 + 0.14, dh / 2, 0.06, 0.28, dh + 0.1, 0.24, '#fbf7ea', MAT.paint, { r: 0.03, skip: '-y' }); g.box(0, dh + 0.14, 0.06, dw + 0.56, 0.28, 0.24, '#fbf7ea', MAT.paint, { r: 0.03 });
    for (const sx of [-2.55, 2.55]) { g.push(new T.Matrix4().makeTranslation(sx, 1.65, 0)); windowUnit(g, 1.2, 1.5, () => 0.3, 1); g.pop(); g.box(sx, 0.72, 0.24, 1.4, 0.3, 0.36, '#b56a46', MAT.paint, { r: 0.03 }); for (let i = -2; i <= 2; i++) ctx.leaves(g).push({ x: sx + i * 0.26, y: 0.88, z: 0.24, r: 0.2, k: 'flower' }); }
    for (const sx of [-2.1, 0, 2.1]) { g.push(new T.Matrix4().makeTranslation(sx, 4.4, 0)); windowUnit(g, 1.2, 1.3, () => 0.32, 1); g.pop(); }
    g.tf([0, 3.42, 0.95], [0.3, 0, 0], () => { g.box(0, 0, 0, 3.9, 0.09, 2.0, '#e06a52', MAT.metal, { r: 0.03 }); }); for (const sx of [-1.75, 1.75]) g.tube([[sx, 2.6, 0.05], [sx, 3.18, 1.6]], 0.035, '#f4efe2', MAT.paint, 6);
    g.box(1.72, 1.35, 0.13, 0.2, 0.32, 0.08, '#e9e9e6', MAT.paint, { r: 0.02 }); g.box(1.72, 1.4, 0.18, 0.09, 0.09, 0.03, '#d2452f', MAT.paint, { r: 0.02 }); g.box(-1.75, 1.45, 0.14, 0.5, 0.36, 0.2, '#d2452f', MAT.paint, { r: 0.04 }); g.box(-1.75, 1.54, 0.25, 0.34, 0.04, 0.02, '#4a1a14', MAT.paint, { r: 0 });
    for (const sx of [-1.62, 1.62]) { g.box(sx, 2.32, 0.14, 0.1, 0.1, 0.16, '#444', MAT.paint, { r: 0.01 }); g.lathe(sx, 2.18, 0.26, Array.from({ length: 11 }, (_, i) => { const a = i / 10 * Math.PI; return [Math.max(0.001, Math.sin(a) * 0.115), 0.1 - Math.cos(a) * 0.115]; }), '#ffe7b8', MAT.glow, 24); }
    g.pop();
    for (const [px, pz] of [[50.9, -34.0], [50.3, -34.05], [51.0, -29.3], [50.35, -29.35]]) pot(g, px, 9.4, pz, R, ctx.leaves(g), { s: 1.3 });
  }

  // ── 집들 ──
  const boxes = [[-9.5, 9.5, -1, 17.5], [-9, 5.4, -20, 1], [-2.6, 2.6, -36, -18], [-2, 22, -36.2, -28.2], [20, 36.5, -60, -8], [34, 41, -36, -27.4], [38, 58.5, -36.8, -27]];
  const free = (x, z, r) => boxes.every((b) => x + r < b[0] || x - r > b[1] || z + r < b[2] || z - r > b[3]);
  const placed = []; let lastWall = -1;
  const put = (o) => { placed.push(o); { const c = Math.abs(Math.cos(o.ry || 0)), n = Math.abs(Math.sin(o.ry || 0)), hx = (o.w * c + o.d * n) / 2, hz = (o.d * c + o.w * n) / 2; o.base = Math.max(o.base ?? 1.2, o.y - lowest(o.x - hx, o.x + hx, o.z - hz, o.z + hz)); } house(g, o, R, ctx); };
  const pickWall = () => { let i; do { i = Math.floor(R() * WALLS.length); } while (i === lastWall); lastWall = i; return WALLS[i]; };
  // 길가 집: 직접 놓는다
  const near = [
    { x: 8.6, z: -3.4, y: 13.2, w: 6.6, d: 6.2, floors: 2, wall: '#f2b3ad', roof: ROOFS[0], ry: 0.02, det: 2, base: 5 },
    { x: 8.4, z: -10.4, y: 11.2, w: 6.2, d: 6.4, floors: 2, wall: '#a2cee6', roof: ROOFS[1], ry: -0.03, det: 2, base: 5 },
    { x: 8.8, z: -17.0, y: 9.4, w: 6.6, d: 5.4, floors: 2, wall: '#f5e09a', roof: ROOFS[4], ry: 0.02, det: 2, base: 4 },
    { x: 5.4, z: -23.4, y: 8.0, w: 6.4, d: 6.0, floors: 2, wall: '#b4dcc3', roof: ROOFS[0], ry: 0, det: 2, base: 3, door: 1 },
    { x: 12.8, z: -24.6, y: 7.6, w: 6.6, d: 6.6, floors: 2, wall: '#f4e8d2', roof: ROOFS[3], ry: 0.03, det: 2, base: 3 },
    { x: 18.6, z: -24.4, y: 7.6, w: 4.4, d: 5.6, floors: 1, wall: '#ec9a86', roof: ROOFS[0], ry: -0.05, det: 2, base: 4, gable: '#5a6b78' },
    { x: -5.9, z: -25.2, y: 5.4, w: 5.6, d: 5.8, floors: 1, wall: '#c9bbe2', roof: ROOFS[0], ry: 0.04, det: 2, base: 4 },
    { x: -6.2, z: -32.6, y: 4.6, w: 6.0, d: 5.6, floors: 1, wall: '#f4c4cf', roof: ROOFS[3], ry: -0.04, det: 2, base: 4 },
    { x: -12.6, z: -12.4, y: 5.2, w: 6.2, d: 6.2, floors: 1, wall: '#8accc9', roof: ROOFS[0], ry: 0.1, det: 2, base: 3 }, { x: -12.0, z: -4.4, y: 6.4, w: 5.8, d: 6.0, floors: 1, wall: '#f6c9a0', roof: ROOFS[1], ry: -0.06, det: 2, base: 3 }, { x: -12.9, z: -20.0, y: 4.6, w: 6.4, d: 5.8, floors: 1, wall: '#f3efe6', ry: 0.05, det: 2, base: 3, gable: '#c4705a', roof: ROOFS[0] },
    { x: 40.0, z: -24.3, y: 8.4, w: 6.0, d: 5.4, floors: 2, wall: '#a2cee6', roof: ROOFS[0], ry: 0.0, det: 2, base: 4 }, { x: 46.8, z: -23.6, y: 9.8, w: 6.2, d: 5.8, floors: 2, wall: '#f4c4cf', roof: ROOFS[3], ry: 0.03, det: 2, base: 4 }, { x: 53.8, z: -22.8, y: 11, w: 6.2, d: 6, floors: 2, wall: '#b4dcc3', roof: ROOFS[0], ry: -0.03, det: 2, base: 4 },
    { x: 61.8, z: -28.6, y: 10.6, w: 6.6, d: 6.4, floors: 3, wall: '#f3efe6', roof: ROOFS[4], ry: 0.04, det: 1, base: 5 }, { x: 60.8, z: -36.6, y: 8.2, w: 6.4, d: 6, floors: 2, wall: '#f2b3ad', roof: ROOFS[0], ry: 0.02, det: 1, base: 5 },
  ];
  near.forEach(put);
  for (let row = -45; row < 82; row += 7.1 + (row > 20 ? 0.8 : 0)) {
    let x = -118 + R() * 5; while (x < 160) {
      const w = 5 + R() * 2.6, d = 5 + R() * 1.6, cx = x + w / 2, cz = row + (R() - 0.5) * 1.6; x += w + 0.7 + (R() < 0.13 ? 3.6 : R() * 0.7);
      if (!free(cx, cz, Math.max(w, d) / 2 + 0.4)) continue; if (placed.some((q2) => Math.abs(q2.x - cx) < (q2.w + w) / 2 + 0.35 && Math.abs(q2.z - cz) < (q2.d + d) / 2 + 0.35)) continue;
      const hs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => terrain(cx + a * w / 2, cz + b * d / 2)), lo = Math.min(...hs), hi = Math.max(...hs); if (lo < 2.0 || hi - lo > 7) { if (lo > 2 && R() < 0.8) trees.push({ x: cx, z: cz, k: 'pine', s: 1 + R() * 0.5 }); continue; }
      { // 집은 골목을 따라 뭉쳐 있고, 골짜기와 등성이는 솔숲이다
        const dn = Math.sin(cx * 0.055 + cz * 0.022 + 0.4) + 0.62 * Math.sin(cx * 0.121 - cz * 0.052 + 1.7); if (cz > 12 && (dn < -0.72 || lo > 36 + 5 * Math.sin(cx * 0.09 + 1))) { for (const [ox, oz] of [[-1.9, -1.2], [2.1, 1.4]]) if (R() < 0.86) trees.push({ x: cx + ox, z: cz + oz, k: R() < 0.82 ? 'pine' : 'broad', s: 0.95 + R() * 0.6 }); continue; } }
      const far = Math.hypot(cx - 18, cz + 20); if (far > 52 && R() < 0.12) { trees.push({ x: cx, z: cz, k: R() < 0.5 ? 'broad' : 'pine', s: 1 + R() * 0.4 }); continue; } if (R() < 0.055) { trees.push({ x: cx, z: cz, k: R() < 0.65 ? 'cherry' : 'broad', s: 0.95 + R() * 0.3 }); continue; }
      const camClear = cx < 2 && cx > -20 && cz < 0 && cz > -40, fl = camClear ? 1 : R() < 0.5 ? 2 : R() < 0.75 ? 1 : 3;
      put({ x: cx, z: cz, y: lo + (hi - lo) * 0.42, w, d, floors: fl, wall: pickWall(), roof: ROOFS[Math.floor(R() * ROOFS.length)], ry: (R() - 0.5) * 0.16, det: far < 34 ? 1 : 0, base: hi - lo + 1.6, gable: R() < 0.16 ? ['#5a6b78', '#c4705a', '#4c5b66'][Math.floor(R() * 3)] : null, door: 1 });
    }
  }

  // ── 전봇대와 전깃줄 ──
  const poles = [[5.9, -0.9, 13], [-5.4, -22.0, 5.2], [5.7, -20.3, 8.4], [16.2, -27.6, 7.2], [40.6, -28.2, 7.4], [57.6, -26.2, 11], [22, -20.5, 9.5], [-9.2, 1.6, 12.6], [14.6, -12.8, 12]].map(([x, z, y]) => ({ x, z, y: Math.min(y, terrainCut(x, z) + 1.5) - 0.4 }));
  for (const o of poles) { const dn = Math.max(0, o.y - terrainCut(o.x, o.z) + 0.7); g.cyl(o.x, o.y - dn, o.z, 0.17 + dn * 0.006, 8.2 + dn, '#b3ada1', MAT.concrete, 9, { r1: 0.12, seg: 2 }); for (const h of [7.3, 7.8]) { g.box(o.x, o.y + h, o.z, 1.5, 0.09, 0.09, '#8b8f8f', MAT.metal, { r: 0 }); for (const s2 of [-0.65, -0.25, 0.25, 0.65]) g.lathe(o.x + s2, o.y + h + 0.04, o.z, [[0.03, 0], [0.06, 0.04], [0.035, 0.08], [0.055, 0.12], [0.001, 0.16]], '#e9e4d8', MAT.paint, 7); } g.cyl(o.x + 0.36, o.y + 5.9, o.z, 0.26, 0.85, '#9aa1a3', MAT.metal, 12); g.tube([[o.x, o.y + 5.4, o.z], [o.x + 0.2, o.y + 5.5, o.z + 0.5], [o.x + 0.3, o.y + 5.45, o.z + 0.95]], 0.035, '#8b8f8f', MAT.metal, 6); g.tf([o.x + 0.32, o.y + 5.4, o.z + 1.1], [0.2, 0.3, 0], () => { g.box(0, 0, 0, 0.2, 0.1, 0.45, '#d9d9d2', MAT.paint, { r: 0.03 }); }); }
  const link = (a, b, h, off, sag = 0.7) => { const A = poles[a], B = poles[b], n = 12, pts = []; for (let i = 0; i <= n; i++) { const t2 = i / n; pts.push([A.x + (B.x - A.x) * t2 + off, A.y + h + (B.y - A.y) * t2 - sag * 4 * t2 * (1 - t2), A.z + (B.z - A.z) * t2]); } wires.push(pts); };
  for (const [a, b] of [[7, 0], [0, 2], [2, 3], [7, 1], [3, 6], [4, 5], [0, 8], [8, 6]]) { link(a, b, 7.95, -0.6, 0.6); link(a, b, 7.95, 0.62, 0.75); link(a, b, 7.45, 0.2, 0.9); link(a, b, 6.6, 0.05, 1.1); }
  wires.forEach((w) => g.tube(w, 0.017, '#23252a', MAT.paint, 4));

  // ── 길가 소품 ──
  const lv = ctx.leaves(g);
  for (const [x, z, y] of [[4.0, -1.1, 12], [3.45, -0.8, 12], [4.15, -2.0, 12], [-4.4, -0.8, 12], [4.1, -15.4, 8.4], [4.2, -16.2, 8.4], [3.5, -18.5, 8.4], [2.9, -18.45, 8.4], [16.5, -29.1, 7.2], [17.2, -29.05, 7.2], [18.1, -29.1, 7.2], [16.4, -34.2, 7.2], [38.4, -29.3, 7.2], [37.7, -29.25, 7.2], [38.5, -34.0, 7.2]]) pot(g, x, y, z, R, lv);
  for (const [x, z] of [[14.8, -30.32], [13.9, -30.3], [4.4, -30.3], [5.2, -30.32]]) pot(g, x, 7.2, z, R, lv, { s: 0.75 });
  { // LPG 통, 의자, 우편함
    for (const [x, z, y] of [[12.6, -30.25, 7.2], [4.2, -17.4, 8.4]]) g.lathe(x, y, z, [[0.001, 0.03], [0.16, 0.03], [0.17, 0.0], [0.17, 0.1], [0.19, 0.14], [0.19, 0.85], [0.15, 0.97], [0.07, 1.01], [0.07, 1.08], [0.12, 1.09], [0.12, 1.2], [0.1, 1.2], [0.1, 1.1], [0.001, 1.1]], '#9aa0a0', MAT.paint, 14);
    g.at(20.2, 7.2, -29.4, 0.4, () => { g.box(0, 0.42, 0, 1.3, 0.07, 0.42, '#d9574a', MAT.paint, { r: 0.03 }); for (const a of [-0.5, 0.5]) for (const b of [-0.14, 0.14]) g.box(a, 0.2, b, 0.05, 0.4, 0.05, '#777', MAT.metal, { r: 0, skip: '-y' }); });
  }
  // 전망 데크 난간 살(위 마당 서쪽 끝, 줄무늬 구간은 비워 둔다)
  // 등불 가로등
  for (const [x, z, y, r] of [[3.98, -18.78, 8.4, 0], [16.35, -30.05, 7.2, 1], [38.6, -29.25, 7.2, 1], [47.5, -34.1, 9.4, 1]]) { g.cyl(x, y, z, 0.07, 3.1, '#3e5a5e', MAT.paint, 16, { r1: 0.05, seg: 2 }); g.lathe(x, y, z, [[0.17, 0], [0.17, 0.10], [0.15, 0.13], [0.11, 0.17], [0.09, 0.30], [0.075, 0.33]], '#3e5a5e', MAT.paint, 22); g.lathe(x, y + 3.08, z, [[0.05, 0], [0.12, 0.05], [0.17, 0.32], [0.14, 0.34]], '#fff0cf', MAT.glow, 22); g.lathe(x, y + 3.4, z, [[0.12, 0.0], [0.23, 0.0], [0.235, 0.015], [0.2, 0.06], [0.12, 0.12], [0.06, 0.18], [0.03, 0.26], [0.001, 0.28]], '#3e5a5e', MAT.paint, 24); }
  laundry(g, ctx.cloth(g), 6.2, 10.9, -28.2, 11.6, -28.0, R); laundry(g, ctx.cloth(g), -4.6, 8.9, -29.0, -8.8, -28.8, R);

  // ── 바닷가: 방파제, 등대, 배 ──
  {
    const bw = (pts) => { for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az), a = Math.atan2(bx - ax, bz - az); g.at((ax + bx) / 2, 0, (az + bz) / 2, a, () => { g.box(0, 0.2, 0, 4.2, 2.6, len + 0.6, '#b7b1a4', MAT.concrete, { r: 0.06, seg: 2.4, skip: '-y' }); g.box(-1.75, 1.9, 0, 0.6, 1.0, len + 0.6, '#c7c1b4', MAT.concrete, { r: 0.05, seg: 2.4, skip: '-y' }); });
      const n = Math.round(len / 1.9); for (let k = 0; k < n * 2; k++) { const t2 = R(), sd = R() < 0.72 ? -1 : 1, off = sd * (2.6 + R() * 1.9), nx = Math.cos(a), nz = -Math.sin(a); g.tf([ax + (bx - ax) * t2 + nx * off, -0.35 + (4.4 - Math.abs(off)) * 0.55 + R() * 0.3, az + (bz - az) * t2 + nz * off], [R() * 6, R() * 6, R() * 6], () => { for (const d of [[0, 1, 0], [0.94, -0.33, 0], [-0.47, -0.33, 0.82], [-0.47, -0.33, -0.82]]) g.tube([[0, 0, 0], [d[0] * 0.62, d[1] * 0.62, d[2] * 0.62], [d[0] * 1.0, d[1] * 1.0, d[2] * 1.0], [d[0] * 1.02, d[1] * 1.02, d[2] * 1.02]], [0.36, 0.31, 0.25, 0.001], '#a9a496', MAT.concrete, 5); }); } } };
    bw([[-30, -58], [-26, -84], [-14, -97], [2, -101]]); bw([[52, -60], [50, -80], [40, -95], [27, -100]]);
    const light = (x, z, c) => { g.cyl(x, 1.2, z, 2.1, 0.9, '#d8d2c4', MAT.concrete, 20); g.lathe(x, 2.1, z, [[1.25, 0], [1.2, 0.5], [0.98, 3.2], [0.84, 5.6], [0.82, 5.7], [1.25, 5.9], [1.28, 6.05], [1.2, 6.08], [0.62, 6.1]], c, MAT.paint, 22); g.lathe(x, 8.2, z, [[0.56, 0], [0.56, 0.95]], '#cfe6ee', MAT.glass, 14); g.lathe(x, 9.1, z, [[0.7, 0], [0.62, 0.16], [0.25, 0.62], [0.08, 0.72], [0.05, 1.2], [0.001, 1.22]], c, MAT.paint, 16); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.cyl(x + Math.cos(a) * 1.18, 8.1, z + Math.sin(a) * 1.18, 0.025, 0.75, '#f3efe4', MAT.paint, 4, { seg: 3 }); } g.tube(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * 6.283; return [x + Math.cos(a) * 1.18, 8.85, z + Math.sin(a) * 1.18]; }), 0.03, '#f3efe4', MAT.paint, 5); g.box(x + 0.0, 2.9, z + 1.2, 0.6, 1.3, 0.1, '#f3efe4', MAT.paint, { r: 0.03 }); };
    light(3.6, -101.4, '#d8402f'); light(25.6, -100.6, '#f2efe6');
  }
  // ── 나무 ──
  for (const [x, z, k, s2] of [[-7.4, -15.8, 'cherry', 1.05], [14.9, -19.2, 'broad', 1.1], [3.4, -37.6, 'pine', 1.15], [19.0, -37.4, 'pine', 0.95], [21.6, -18.2, 'cherry', 1.15], [38.0, -38.0, 'pine', 1.2], [51.6, -39.2, 'pine', 1.0], [35.6, -23.0, 'pine', 1.0], [57.2, -31.4, 'broad', 1.0], [-8.4, 4.6, 'pine', 1.2], [9.4, 3.6, 'cherry', 1.2], [-9.8, -30.0, 'broad', 0.8], [28.5, -10, 'broad', 1.2], [36.8, -15, 'cherry', 1.2], [20.4, -13.6, 'pine', 1.1]]) trees.push({ x, z, k, s: s2, hand: 1 });
  for (let i = 0; i < 420; i++) { const x = -140 + R() * 330, z = -56 + R() * 165; if (!free(x, z, 1.8) || placed.some((h) => Math.abs(h.x - x) < h.w / 2 + 1.5 && Math.abs(h.z - z) < h.d / 2 + 1.5)) continue; const h = terrain(x, z); if (h < 2.2) continue; if (trees.some((q2) => Math.hypot(q2.x - x, q2.z - z) < 3.4)) continue; if (x > -12 && x < 0 && z < 0 && z > -34) continue; trees.push({ x, z, k: R() < 0.5 ? 'pine' : R() < 0.55 ? 'broad' : 'cherry', s: 0.8 + R() * 0.5 }); }
  { // 나무끼리 파고들지 않게: 손으로 심은 나무를 먼저 두고 겹치는 나무는 뺀다
    const hand = trees.filter((o) => o.hand), rest = trees.filter((o) => !o.hand), keep = []; for (const o of [...hand, ...rest]) if (!keep.some((q2) => Math.hypot(q2.x - o.x, q2.z - o.z) < 2.15 * (q2.s + o.s))) keep.push(o); trees.length = 0; trees.push(...keep); }
  for (const o of trees) { o.y = terrainCut(o.x, o.z) - 0.15; o.seed = Math.floor(R() * 1e6); }
  { // 물가 바위: 큰 것 하나에 작은 것들이 딸려 무리를 이룬다
    const RR = mulberry32(404), RC = ['#8d8579', '#7f7a72', '#978b7a', '#86817c']; const put1 = (x, z, r, sink = 0.35) => { const y = terrainCut(x, z); if (y < -1.4 || y > 3.2 || !free(x, z, r * 0.6) || placed.some((h) => Math.abs(h.x - x) < h.w / 2 + r && Math.abs(h.z - z) < h.d / 2 + r)) return false; tg.at(x, y + r * (0.5 - sink), z, RR() * 6.28, () => tg.rock(0, 0, 0, r * (0.9 + RR() * 0.5), r * (0.62 + RR() * 0.3), r * (0.8 + RR() * 0.4), RC[Math.floor(RR() * 4)], MAT.rock, RR, r > 0.7 ? 26 : r > 0.3 ? 16 : 10)); return true; };
    const group = (x, z, r) => { if (!put1(x, z, r)) return; for (let i = 0; i < 7; i++) { const a = RR() * 6.28, q = r * (1.0 + RR() * 1.3); put1(x + Math.cos(a) * q, z + Math.sin(a) * q, r * (0.16 + RR() * 0.42), 0.2); } };
    for (const o of trees) if (o.hand && o.y < 1.6) { for (let i = 0; i < 4; i++) { const a = i * 1.6 + RR(); put1(o.x + Math.cos(a) * 0.95, o.z + Math.sin(a) * 0.95, 0.42 + RR() * 0.4, 0.15); } }
    for (let i = 0; i < 2600; i++) { const x = -70 + RR() * 190, z = -70 + RR() * 62, y = terrainCut(x, z); if (y < -0.7 || y > 0.75) continue; if (Math.sin(x * 0.19 + 1.3) + Math.sin(x * 0.083 + z * 0.11) < 0.35 || RR() < 0.72) continue; group(x, z, 0.4 + RR() * RR() * 1.1); }
  }
  const bushes = []; for (let i = 0; i < 900; i++) { const x = -40 + R() * 112, z = -52 + R() * 62; if (!free(x, z, 0.4) || placed.some((h) => Math.abs(h.x - x) < h.w / 2 + 0.3 && Math.abs(h.z - z) < h.d / 2 + 0.3)) continue; const y = terrainCut(x, z); if (y < 1.8) continue; bushes.push({ x, y, z, s: 0.5 + R() * 0.9, k: R() }); }
  for (let i = 0; i < 260; i++) { const z = -46 + R() * 34, s2 = R() < 0.5 ? -1 : 1, x = 28 + 2.2 * Math.sin((z + 31) * 0.09) + s2 * (4.5 + R() * 5); if (x > 20.2 && x < 35.8 && Math.abs(z + 31.65) < 3.4 && terrainCut(x, z) > 5) continue; const y = terrainCut(x, z); if (y < 1.8 || !boxes.slice(0, 4).every((b) => x < b[0] || x > b[1] || z < b[2] || z > b[3])) continue; if (x > 34.5 && z > -36 && z < -27.4) continue; bushes.push({ x, y, z, s: 0.5 + R() * 0.8, k: R() }); }
  // 길가 풀포기
  for (let i = 0; i < 5200; i++) { const x = -22 + R() * 84, z = -46 + R() * 52; if (!free(x, z, 0.15)) continue; const y = terrainCut(x, z); if (y < 2.4) continue; const sl = Math.hypot(terrainCut(x + 0.3, z) - y, terrainCut(x, z + 0.3) - y) / 0.3; if (sl > 0.75 || placed.some((h) => Math.abs(h.x - x) < h.w / 2 + 0.1 && Math.abs(h.z - z) < h.d / 2 + 0.1)) continue; bushes.push({ x, y, z, s: 0.32 + R() * 0.42, k: 0.9 }); }
  return { g, tg, cloths, leaves, trees, decals, lamps, placed, bushes, poles };
}

export async function build({ stage, G, say }) {
  await say(0.05); const town = buildTown();
  await say(0.3); const mat = staticMaterial({}), town1 = new T.Mesh(town.g.build(), mat), ground = new T.Mesh(town.tg.build(), mat); G.add(town1, ground); const statics = [town1, ground];
  const cl = new T.Mesh(buildCloths(town.cloths, MAT.cloth), staticMaterial({ flap: true, double: true })); cl.frustumCulled = false; G.add(cl); statics.push(cl);
  await say(0.45); const pl = buildPlants(town, stage.o.msaa ?? 4); G.add(pl.group); statics.push(...pl.casters);
  await say(0.65); G.add(makeSkyDome(true)); const shore = bakeShore(stage, [town1, ground]); G.add(makeSea(shore));
  return { statics, gateCut: true, free: () => shore.free() };
}
