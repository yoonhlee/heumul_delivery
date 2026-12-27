// 언덕 마을 배달길의 뼈대 치수. 물리와 화면이 같은 숫자를 쓴다.
// 좌표: +y 위, 창고는 z>0, 길은 -z로 내려가다가 골목에서 +x로 꺾인다. 바다는 y=0.
import { WH, DOOR, kit, warehouse, sm } from '../sim/kit.js';
import { Bridge } from '../sim/bridge.js';
import { Gate } from '../sim/gate.js';

export const L = {
  wh: WH, door: DOOR,
  top: { x0: -5, x1: 4.6, z0: -5.5, z1: 0, y: 12 },
  stairs: { x0: -4.2, x1: 1.7, z0: -14.5, z1: -5.5, n: 12, rise: 0.3, run: 0.75 },
  ramp: { x0: 1.7, x1: 4.4, z0: -14.5, z1: -5.5 },
  mid: { x0: -4.2, x1: 4.6, z0: -19, z1: -14.5, y: 8.4 },
  alley1: { x0: -1.65, x1: 1.65, z0: -30, z1: -19, y0: 7.2, y1: 8.4 },
  corner: { x0: -1.65, x1: 1.65, z0: -33.3, z1: -30, y: 7.2 },
  alley2: { x0: 1.65, x1: 16, z0: -33.3, z1: -30, y: 7.2 },
  gate: { x: 9, open: 3.5, warn: 1.0, close: 0.42, shut: 1.7, reopen: 0.55, h: 2.5 },
  plaza: { x0: 16, x1: 21, z0: -34.6, z1: -28.7, y: 7.2 },
  bridge: { x0: 21, x1: 35, z: -31.65, hw: 1.02, open: 1.46, n: 14, missing: [[], [7], [4, 10], [3, 7, 11]], y: 7.2 },
  far: { x0: 35, x1: 39, z0: -34.4, z1: -28.9, y: 7.2 },
  slope: { x0: 39, x1: 47, z0: -33.9, z1: -29.4, y0: 7.2, y1: 9.4 },
  porch: { x0: 47, x1: 51.6, z0: -34.4, z1: -28.9, y: 9.4 },
  pad: { x: 49.3, z: -31.65, r: 1.55, y: 9.4 },
  sea: 0,
};

// 언덕 지형 높이 (길 바깥). 떨어진 것들이 닿는 바닥이자 화면 속 산비탈.
function slope(x, z) {
  // 큰 비탈: 바다(-z)로 내려가고 산(+z)으로 올라간다
  let h = 13.2 + z * 0.42;
  if (z > 18) h += (z - 18) * 0.22;
  h += 2.2 * Math.sin(x * 0.055 + 0.6) + 1.2 * Math.sin(x * 0.13 + z * 0.05 + 2.0);
  // 서쪽 끝, 동쪽 끝은 조금 더 솟은 능선
  h += 9 * sm(55, 120, x) + 7 * sm(-45, -110, x);
  // 현관 쪽 언덕
  h += 5.6 * Math.exp(-((x - 52) ** 2) / 300 - ((z + 27) ** 2) / 260);
  // 해안선 완만하게
  if (h < 1.5) h = 1.5 + (h - 1.5) * 0.55;
  // 흔들다리 아래 골짜기: 바닷물이 들어온다
  const cx = 28 + 2.2 * Math.sin((z + 31) * 0.09), w = 5.4 + Math.max(0, -(z + 34)) * 0.28 - Math.max(0, z + 24) * 0.075;
  if (w > 0.5) {
    const d = Math.abs(x - cx);
    const floor = -2.2 + Math.max(0, z + 16) * 0.42;
    const t = 1 - sm(w * 0.55, w + 2.6, d);
    h = h * (1 - t) + Math.min(h, floor) * t;
  }
  return h;
}

// 먼발치에서 보이는 산의 생김새: 울룩불룩한 등성이, 양옆 바다로 흘러내리는 곶, 물이 깎은 골. 길이 있는 가까운 땅(-52 < x < 96, z < 34)은 건드리지 않는다
export function terrain(x, z) {
  let h = slope(x, z);
  if (z > 34) { const u = sm(34, 58, z), r = 45 + 12 * Math.sin(x * 0.029 + 0.9) + 6.5 * Math.sin(x * 0.067 + 2.2) + 2.4 * Math.sin(x * 0.151 + z * 0.02) + 60 * (1 - u) - Math.max(0, z - 96) * 0.42, k = 10, d = Math.max(k - Math.abs(h - r), 0) / k; for (const [gx, gw, gd] of [[-34, 7, 7], [44, 8, 8], [84, 6, 6]]) { const c = (x - gx - 7 * Math.sin(z * 0.06 + gx)) / gw; h -= gd * u * Math.exp(-c * c); } h = Math.min(h, r) - d * d * k * 0.25; }
  const l = -72 - 14 * Math.sin(z * 0.045 + 0.6) - 5 * Math.sin(z * 0.13), r = 118 + 13 * Math.sin(z * 0.05 + 2) + 6 * Math.sin(z * 0.11 + 1);
  if (x < l || x > r) { const e = x < l ? l - x : x - r, t = sm(0, 74, e); h = h * (1 - t) - 7 * t + (2.2 * Math.sin(x * 0.12 + z * 0.07) + 1.2 * Math.sin(x * 0.23 - z * 0.19)) * t * (1 - t) * 4; }
  return h;
}

// 길 구조물이 차지하는 땅은 지형을 그 아래로 눌러 준다
export function terrainCut(x, z) {
  let h = terrain(x, z);
  const press = (x0, x1, z0, z1, y, m = 1.4) => {
    const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1), d = Math.hypot(dx, dz);
    if (d < m) { const t = d / m; h = Math.min(h, (y - 0.5) * (1 - t) + h * t); }
  };
  press(-7, 7, 0, 15.6, 12); press(-5, 4.8, -5.5, 0, 12);
  for (let i = 0; i < 6; i++) press(-4.4, 4.6, -14.5 + i * 1.5, -13 + i * 1.5, 8.2 + i * 0.6);
  press(-4.4, 4.8, -19, -14.5, 8.4); press(-2, 2, -33.6, -19, 7.2); press(1.6, 21, -34.6, -28.7, 7.2);
  press(35, 39, -34.6, -28.7, 7.2);
  for (let i = 0; i < 4; i++) press(39 + i * 2, 41 + i * 2, -34.2, -29.1, 7.2 + i * 0.55);
  press(47, 57, -36, -27, 9.4);
  // 서쪽 낭떠러지: 계단과 길목 왼쪽은 확 꺼져 있다
  const d = Math.max(-4.3 - x, 0);
  if (x < -4.3 && z > -22 && z < 1.5) {
    const e = Math.min(1, Math.min(z + 22, 1.5 - z) / 3), t = sm(0, 0.6, d) * (1 - sm(9, 20, d)) * e;
    const y = z > -5.5 ? 12 : z > -14.5 ? 12 + (z + 5.5) * 0.4 : 8.4;
    h = h * (1 - t) + Math.min(h, y - 5.2) * t;
  }
  return h;
}

// 단단한 길 구조물 (물리 상자들): {c:[중심], h:[반크기], q?:기울기(축, 각)}
export function pathSolids() {
  const out = [];
  const { box, slopeBox } = kit(out);
  const T = 3;
  warehouse(box);
  // 위 마당
  const t = L.top;
  box(t.x0, t.x1, t.y - T, t.y, t.z0, -0.26, 'floor');
  box(t.x1, t.x1 + 0.4, t.y - T, t.y + 2.4, t.z0 - 9, 0, 'wall');
  box(t.x0 - 0.3, t.x0, t.y - T, t.y + 0.5, -3.6, 0, 'curb');
  // 계단
  const s = L.stairs;
  for (let i = 0; i < s.n; i++) {
    const y = 12 - s.rise * (i + 1), z1 = s.z1 - s.run * i;
    box(s.x0, s.x1, y - 2, y, z1 - s.run, z1, 'stair');
  }
  // 비탈길
  slopeBox('z', L.ramp.x0, L.ramp.x1 + 0.2, 8.4, 12, L.ramp.z0, L.ramp.z1, 'ramp');
  const m = L.mid;
  box(m.x0, m.x1, m.y - T, m.y, m.z0, m.z1, 'floor');
  box(m.x1, m.x1 + 0.4, m.y - T, m.y + 2.4, m.z0 - 0.4, m.z1, 'wall');
  // 길목에서 골목으로 좁아지는 담
  const a = L.alley1, W = 0.35;
  box(a.x1, m.x1 + 0.4, m.y - T, m.y + 2.1, m.z0 - W, m.z0, 'wall');
  box(m.x0, a.x0, m.y - T, m.y + 1.5, m.z0 - W, m.z0, 'wall');
  slopeBox('z', a.x0, a.x1, a.y0, a.y1, a.z0, a.z1, 'floor');
  box(a.x0 - W, a.x0, 5, 9.6, L.corner.z0 - W, a.z1, 'wall');
  box(a.x1, a.x1 + W, 5, 10.2, L.alley2.z1, a.z1, 'wall');
  const c = L.corner, b = L.alley2;
  box(c.x0, c.x1, c.y - T, c.y, c.z0, c.z1, 'floor');
  box(b.x0, b.x1, b.y - T, b.y, b.z0, b.z1, 'floor');
  box(c.x0 - W, b.x1, 5, 8.9, b.z0 - W, b.z0, 'wall');
  box(b.x0, b.x1, 5, 9.7, b.z1, b.z1 + W, 'wall');
  const p = L.plaza;
  box(p.x0, p.x1, p.y - T, p.y, p.z0, p.z1, 'floor');
  box(p.x0, p.x1 - 0.4, p.y, p.y + 0.85, p.z0 - W, p.z0, 'curb');
  box(p.x0, p.x1 - 0.4, p.y, p.y + 1.6, p.z1, p.z1 + W, 'curb');
  // 다리 입구 턱: 다리 폭만 뚫려 있다
  const br = L.bridge, posts = (x) => {
    box(x - 0.35, x + 0.0, 7.2, 8.25, br.z + br.open, p.z1, 'curb');
    box(x - 0.35, x + 0.0, 7.2, 8.25, p.z0, br.z - br.open, 'curb');
  };
  posts(p.x1); posts(L.far.x0 + 0.35);
  const f = L.far;
  box(f.x0, f.x1, f.y - T, f.y, f.z0, f.z1, 'floor');
  box(f.x0, f.x1, f.y, f.y + 0.85, f.z0 - W, f.z0, 'curb');
  box(f.x0, f.x1, f.y, f.y + 1.6, f.z1, f.z1 + W, 'curb');
  const sl = L.slope;
  slopeBox('x', sl.x0, sl.x1, sl.y0, sl.y1, sl.z0, sl.z1, 'slope');
  box(sl.x0, sl.x1 + 0.2, 6, 9.9, sl.z1, sl.z1 + W, 'curb');
  box(sl.x0, sl.x1 + 0.2, 6, 9.9, sl.z0 - W, sl.z0, 'curb');
  box(f.x1 - 0.2, f.x1 + W, 7.2, 8.8, sl.z1, f.z1, 'curb');
  box(f.x1 - 0.2, f.x1 + W, 7.2, 8.4, f.z0, sl.z0, 'curb');
  const o = L.porch;
  box(o.x0, o.x1 + 0.6, o.y - T, o.y, o.z0, o.z1, 'floor');
  box(o.x0, o.x1, o.y, o.y + 0.9, o.z0 - W, o.z0, 'curb');
  box(o.x0, o.x1, o.y, o.y + 1.4, o.z1, o.z1 + W, 'curb');
  box(o.x0 - 0.05, o.x0 + W, o.y, o.y + 0.9, o.z0, sl.z0, 'curb');
  box(o.x0 - 0.05, o.x0 + W, o.y, o.y + 0.9, sl.z1, o.z1, 'curb');
  box(o.x1, o.x1 + 0.6, o.y, o.y + 5, o.z0 - W, o.z1 + W, 'house');
  return out;
}

export default {
  id: 'hill', L, name: '언덕 마을', shop: '언덕마을점', line: '바닷바람 부는 계단 마을', sections: ['창고 문', '내리막 계단', '꺾인 골목', '흔들다리', '현관 비탈'],
  raw: [[0, 12, 11], [0, 12, 0], [-0.6, 12, -5.5], [-0.6, 8.4, -14.5], [0, 8.4, -19], [0, 7.2, -30], [0, 7.2, -31.65], [1.65, 7.2, -31.65], [16, 7.2, -31.65], [21, 7.2, -31.65], [35, 7.2, -31.65], [39, 7.2, -31.65], [47, 9.4, -31.65], [49.3, 9.4, -31.65]],
  cuts: [[0, -2.6], [0, -18.2], [18.6, -31.65], [36.4, -31.65]],
  respawn: [{ x: 0, y: 12, z: 6, yaw: Math.PI }, { x: -0.4, y: 12, z: -2.8, yaw: Math.PI }, { x: 0, y: 8.4, z: -17.6, yaw: Math.PI }, { x: 18.2, y: 7.2, z: -31.65, yaw: Math.PI / 2 }, { x: 36.8, y: 7.2, z: -31.65, yaw: Math.PI / 2 }],
  pad: L.pad, house: { x: 51.6, y: 9.4, z: -31.65 }, title: { x0: 25.6, x1: 32.5, y: 7.2, z: -31.65, end: 36.4 }, face: [1, 0], terrain, terrainCut, solids: pathSolids, box: [-40, 80, -70, 30, 110], demo: { x: 25.5, y: 7.2, z: -31.65, fall: 1.2 },
  water: (x) => (x > 21 && x < 36 ? 0 : null), killY: 0.2,
  rails: [[-4.32, -5.2, -4.32, -0.2, 12, 12], [-4.05, -14.5, -4.05, -5.5, 8.4, 12], [-4.05, -18.8, -4.05, -14.5, 8.4, 8.4]],
  hazards: (g) => { const n = g.diff.id, G = { ...L.gate, open: [4.6, 3.5, 3.0, 2.8][n], shut: [1.4, 1.7, 1.7, 1.7][n], hit: [3.4, 4.4, 6.4, 8.5][n], y: L.alley2.y, z0: L.alley2.z0, z1: L.alley2.z1 }; g.gate = new Gate(g, G); g.bridge = new Bridge(g, { ...L.bridge, missing: L.bridge.missing[n], wind: [0.12, 0.34, 0.62, 1.0][n] }); return [g.gate, g.bridge]; },
  bot: { lane: (g, p) => (g.dragging && p.pos.z < -0.8 && p.pos.z > -15 ? 3.05 : null), center: (g, p) => !g.dragging || p.pos.z < -15, pull: [57, 79], slow: [61.5, 79] },
};
