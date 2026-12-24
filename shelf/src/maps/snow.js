// 눈꽃 산장: 얼음 비탈을 내려가 눈덩이가 구르는 길, 칼바람 능선을 지나 곤돌라를 타고 산장까지.
import { WH, DOOR, kit, warehouse, sm, presser } from '../sim/kit.js';
import { Wind, Crosser, Ride } from '../sim/hazards.js';
const Z = -25.4;
export const L = {
  wh: WH, door: DOOR,
  top: { x0: -5, x1: 4.6, z0: -5.5, z1: 0, y: 12 },
  ice: { x0: -2.5, x1: 2.5, z0: -20.5, z1: -5.5, y0: 7.8, y1: 12, gap: [-16.2, -12.2] },
  basin: { x0: -3.4, x1: 5.5, z0: -28.4, z1: -20.5, y: 7.8 },
  road: { x0: 5.5, x1: 21.5, z: Z, hw: 2.3, y0: 7.8, y1: 8.6, lanes: [9.2, 16.4] },
  ridge: { x0: 21.5, x1: 40, z: Z, hw: 1.4, y: 8.6, rocks: [27, 34.4] },
  dockA: { x0: 40, x1: 44, z0: Z - 2.6, z1: Z + 2.6, y: 8.6 }, ride: { a: [46.05, 8.6, Z], b: [59.95, 12.6, Z], half: [2.0, 1.6] },
  dockB: { x0: 62, x1: 64, z0: Z - 2.6, z1: Z + 2.6, y: 12.6 }, porch: { x0: 64, x1: 69.6, z0: Z - 3.2, z1: Z + 3.2, y: 12.6 }, pad: { x: 67, z: Z, r: 1.55, y: 12.6 },
};
// 땅: 북쪽(-z)은 골짜기로 떨어지고 남쪽(+z)은 설산으로 솟는다
export function terrain(x, z) {
  let h = 9.5 + (z + 14) * 0.5; if (z > 6) h += (z - 6) * 0.35; h += 2.0 * Math.sin(x * 0.06 + 1.1) + 1.1 * Math.sin(x * 0.15 + z * 0.07) + 0.5 * Math.sin(z * 0.31 + x * 0.11);
  h += 10 * sm(70, 125, x) + 8 * sm(-40, -100, x); h += 5 * Math.exp(-((x - 12) ** 2) / 140 - ((z + 9) ** 2) / 90); // 눈덩이가 굴러 내려오는 언덕
  h += 9.5 * Math.exp(-((x - 70) ** 2) / 170 - ((z + 21) ** 2) / 260); // 산장이 앉은 언덕
  if (h < -2) h = -2 + (h + 2) * 0.35;
  const g = Math.abs(x - 53 - 1.5 * Math.sin(z * 0.08)), t = 1 - sm(3.6, 8.2, g); h = h * (1 - t) + Math.min(h, -6 + Math.max(0, z + 18) * 0.5) * t; // 곤돌라 아래 골짜기
  return h;
}
export function terrainCut(x, z) {
  const o = presser(terrain(x, z), x, z), p = o.press; p(-7, 7, 0, 15.6, 12); p(-5, 4.8, -5.5, 0, 12); const I = L.ice; for (let i = 0; i < 8; i++) { const z1 = I.z1 - i * 15 / 8, y = I.y1 - (i + 1) * 4.2 / 8; p(-3, 3, z1 - 15 / 8, z1, y); }
  p(-3.6, 5.6, -28.8, -20.5, 7.8); for (let i = 0; i < 4; i++) p(5.5 + i * 4, 9.5 + i * 4, Z - 2.6, Z + 2.6, 7.8 + i * 0.2); p(21.5, 40, Z - 1.5, Z + 1.5, 8.6, 0.7); p(40, 44, Z - 2.8, Z + 2.8, 8.6); p(62, 76, Z - 4.4, Z + 4.4, 12.6);
  // 서쪽 낭떠러지(얼음 비탈 왼쪽), 눈길과 능선의 북쪽, 능선 남쪽
  const drop = (d, y, e) => { const t = sm(0, 0.7, d) * (1 - sm(10, 24, d)) * Math.min(1, Math.max(0, e)); o.h = o.h * (1 - t) + Math.min(o.h, y) * t; };
  if (x < -2.7) drop(-2.7 - x, 4, Math.min(z + 26, -6 - z) / 3); if (z < Z - 2.4 && x > 3) drop(Z - 2.4 - z, 2, Math.min(x - 3, 46 - x) / 3); if (z < Z - 1.4 && x > 21) drop(Z - 1.4 - z, 2.4, Math.min(x - 21, 41 - x) / 1.5); if (z > Z + 1.45 && x > 22) drop((z - Z - 1.45) * 0.9, 2.8, Math.min(x - 22, 41 - x) / 1.5);
  // 눈덩이 홈
  if (x > 5 && x < 22 && z > Z + 2.3 && z < Z + 20) for (const lx of L.road.lanes) { const d = Math.abs(x - lx); if (d < 1.9) { const y = chuteY(z - Z); o.h += (y - 0.05 - o.h) * (1 - sm(0.9, 1.9, d)); } }
  return o.h;
}
// 눈덩이 길의 높이: v = 길 가운데에서 언덕 쪽으로 간 거리
export const CHUTE = [[17, 15.6], [12, 13.4], [7, 10.9], [3.6, 8.9], [2.3, 8.25], [-2.3, 8.25], [-3.4, 7.6], [-5, 5.4], [-7, 1.0], [-8, -3]];
const chuteY = (v) => { const P = CHUTE; for (let i = 1; i < P.length; i++) if (v >= P[i][0]) { const a = P[i - 1], b = P[i], k = (v - b[0]) / (a[0] - b[0]); return b[1] + (a[1] - b[1]) * Math.min(1, Math.max(0, k)); } return -3; };
export function solids() {
  const out = [], { box, slopeBox } = kit(out), T = 3; warehouse(box); const t = L.top, I = L.ice, b = L.basin, r = L.road, g = L.ridge, A = L.dockA, B = L.dockB, P = L.porch;
  box(t.x0, t.x1, t.y - T, t.y, t.z0, -0.26, 'floor'); box(t.x1, t.x1 + 0.4, t.y - T, t.y + 1.1, t.z0, 0, 'bank'); box(t.x0 - 0.3, t.x0, t.y - T, t.y + 0.7, t.z0, 0, 'bank'); box(t.x0, I.x0 - 0.35, t.y - T, t.y + 0.7, t.z0 - 0.4, t.z0, 'bank'); box(I.x1 + 0.35, t.x1 + 0.4, t.y - T, t.y + 1.1, t.z0 - 0.4, t.z0, 'bank');
  slopeBox('z', I.x0, I.x1, I.y0, I.y1, I.z0, I.z1, 'ice', { f: 0.03 }); const y = (z) => I.y0 + (I.y1 - I.y0) * (z - I.z0) / (I.z1 - I.z0), bank = (x0, x1, z0, z1, h) => slopeBox('z', x0, x1, y(z0) + h, y(z1) + h, z0, z1, 'bank', { f: 0.15 });
  bank(I.x1, I.x1 + 0.7, I.z0, I.z1, 0.75); bank(I.x0 - 0.7, I.x0, I.gap[1], I.z1, 0.75); bank(I.x0 - 0.7, I.x0, I.z0, I.gap[0], 0.75);
  box(b.x0, b.x1, b.y - T, b.y, b.z0, b.z1, 'floor'); box(b.x0 - 0.5, b.x0, b.y - T, b.y + 0.9, b.z0 - 0.6, b.z1, 'bank'); out.push({ c: [(b.x0 + b.x1) / 2, b.y + 0.55, b.z0 - 0.3], h: [(b.x1 - b.x0) / 2, 0.75, 0.6], tag: 'cushion', soft: true }); box(I.x1 + 0.7, b.x1 + 0.5, b.y - T, b.y + 1.6, b.z1, b.z1 + 0.6, 'bank'); box(b.x0, I.x0 - 0.7, b.y - T, b.y + 0.9, b.z1, b.z1 + 0.6, 'bank'); box(b.x1, b.x1 + 0.5, b.y - T, b.y + 1.2, r.z + r.hw, b.z1 + 0.6, 'bank'); box(b.x1, b.x1 + 0.5, b.y - T, b.y + 0.8, b.z0 - 0.6, r.z - r.hw, 'bank');
  slopeBox('x', r.x0, r.x1, r.y0, r.y1, r.z - r.hw, r.z + r.hw, 'floor'); // 눈덩이 홈 사이의 눈 둑 (산 쪽)
  { const c = [r.x0, ...r.lanes.flatMap((l) => [l - 1.15, l + 1.15]), r.x1]; for (let i = 0; i < c.length; i += 2) box(c[i], c[i + 1], 6, r.y0 + 0.9 + (c[i] - r.x0) * 0.057, r.z + r.hw, r.z + r.hw + 0.6, 'bank'); }
  box(g.x0, g.x1, g.y - T, g.y, g.z - g.hw, g.z + g.hw, 'floor'); for (const x of g.rocks) box(x - 1.7, x + 1.7, g.y - 1, g.y + 2.1, g.z - g.hw - 0.75, g.z - g.hw + 0.05, 'rock');
  box(A.x0, A.x1, A.y - T, A.y, A.z0, A.z1, 'floor'); box(B.x0, B.x1, B.y - T, B.y, B.z0, B.z1, 'floor'); for (const D of [A, B]) for (const d of [-1, 1]) { const z = d < 0 ? D.z0 : D.z1; box(D.x0, D.x1, D.y, D.y + 0.95, z - 0.1, z + 0.1, 'rail'); const q = L.ride.half[1] + 0.1; box(D === A ? D.x1 - 0.2 : D.x0, D === A ? D.x1 : D.x0 + 0.2, D.y, D.y + 0.95, d < 0 ? D.z0 : Z + q, d < 0 ? Z - q : D.z1, 'rail'); if (D === A) box(D.x0, D.x0 + 0.2, D.y, D.y + 0.95, d < 0 ? D.z0 : Z + g.hw, d < 0 ? Z - g.hw : D.z1, 'rail'); }
  box(P.x0, P.x1 + 0.6, P.y - T, P.y, P.z0, P.z1, 'floor'); for (const d of [-1, 1]) box(P.x0, P.x1, P.y, P.y + 0.95, d < 0 ? P.z0 - 0.1 : P.z1 - 0.1, d < 0 ? P.z0 + 0.1 : P.z1 + 0.1, 'rail'); box(P.x1, P.x1 + 0.6, P.y, P.y + 5, P.z0 - 0.4, P.z1 + 0.4, 'house'); return out;
}
const cg = L.ride, W = Math.PI / 2;
export default {
  id: 'snow', L, name: '눈꽃 산장', shop: '눈꽃산장점', line: '미끄럽고 바람 부는 겨울 산', sections: ['창고 문', '얼음 비탈', '눈덩이 길', '칼바람 능선', '곤돌라'],
  raw: [[0, 12, 11], [0, 12, 0], [0, 12, -5.5], [0, 7.8, -20.5], [0, 7.8, Z], [5.5, 7.8, Z], [21.5, 8.6, Z], [40, 8.6, Z], [44, 8.6, Z], [46.05, 8.6, Z], [59.95, 12.6, Z], [64, 12.6, Z], [67, 12.6, Z]],
  cuts: [[0, -4.2], [3.6, Z], [20.4, Z], [40.6, Z]],
  respawn: [{ x: 0, y: 12, z: 6, yaw: Math.PI }, { x: 0, y: 12, z: -3.2, yaw: Math.PI }, { x: 1.2, y: 7.8, z: Z, yaw: W }, { x: 20.6, y: 8.62, z: Z, yaw: W }, { x: 41.4, y: 8.6, z: Z, yaw: W }],
  pad: L.pad, house: { x: 69.6, y: 12.6, z: Z }, title: { x0: 45.6, x1: 61.5, y: 8.6, z: Z, end: 63.2, rise: 0.29, far: 1.5 }, face: [1, 0], terrain, terrainCut, solids, box: [-40, 100, -80, 30, 124], demo: { x: 46.0, y: 8.6, z: Z, fall: 1.2 }, water: () => null, killY: -12, dry: 'snow',
  rails: [[-2.56, -16.2, -2.56, -12.2, 9.0, 10.12], [5.5, Z - 2.36, 21.5, Z - 2.36, 7.8, 8.6], [21.5, Z - 1.46, 40, Z - 1.46, 8.6, 8.6], [21.5, Z + 1.46, 40, Z + 1.46, 8.6, 8.6]],
  hazards: (g) => {
    const n = g.diff.id, r = L.road, q = L.ridge; g.wind = new Wind(g, { ax: 'x', ox: q.x0, oz: Z, len: q.x1 - q.x0, hw: q.hw, y: q.y, dir: 1, acc: [12, 16, 20, 23][n], on: [1.5, 1.8, 2.0, 2.1][n], off: [4.8, 3.9, 3.3, 3.1][n] + (n === 3 && g.nPlayers > 1 ? 0.5 : 0) /* 둘이 들면 행렬이 길어지는 만큼 잠잠한 틈도 조금 길다 */, warn: 1.1, phase: 0, shelters: q.rocks.map((x) => ({ u: x - q.x0, w: 2.0 })) });
    const T = [5.2, 4.2, 3.6, 3.15][n] + (g.nPlayers > 1 ? [0, 0, 0.3, 0.65][n] : 0); /* 둘이 들면 행렬이 길어지는 만큼 틈도 넓다 */ g.balls = new Crosser(g, { kind: 'ball', ax: 'x', ox: r.x0, oz: Z, hw: r.hw, r: 0.85, speed: [6, 7, 7.6, 8.4][n], kp: 3.6, kc: 4.2, dv: 4.0, prof: CHUTE, lanes: r.lanes.map((x, i) => ({ u: x - r.x0, period: T, phase: T * [0.1, 0.55][i] })) });
    g.ride = new Ride(g, { kind: 'gondola', ax: 'x', ox: cg.a[0], oz: Z, a: cg.a, b: cg.b, half: cg.half, mu: 0.4, side: n ? 0 : 0.9, time: [6.4, 6.2, 5.6, 5][n], tilt: [0.16, 0.26, 0.32, 0.38][n], max: [0.12, 0.2, 0.25, 0.29][n], sway: [0.01, 0.03, 0.06, 0.09][n] });
    return [g.wind, g.balls, g.ride];
  },
  bot: {},
};
