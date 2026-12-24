// 네온 야시장: 배달 오토바이가 쌩쌩 달리는 길을 건너 벨트 시장, 고장 난 간판 아래를 지나 승강기로 옥탑방까지.
import { WH, DOOR, kit, warehouse } from '../sim/kit.js';
import { Crosser, Belt, Swing, Ride } from '../sim/hazards.js';
const Z = -34.6;
export const L = {
  wh: WH, door: DOOR, top: { x0: -5, x1: 4.6, z0: -4.6, z1: 0, y: 12 },
  road: { z0: -17.4, z1: -4.6, y: 12, hw: 3.2, lanes: [{ z: -7.1, dir: 1 }, { z: -14.9, dir: -1 }], isl: [-13.1, -8.9] },
  market: { x0: -2.6, x1: 2.6, z0: -30.8, z1: -17.4, y: 12, belts: [{ z: -20.2, w: 2.7, dir: -1 }, { z: -24.2, w: 2.7, dir: 1 }, { z: -28.2, w: 2.7, dir: -1 }] },
  corner: { x0: -2.6, x1: 4.6, z0: -37.4, z1: -30.8, y: 12 }, deck: { x0: 4.6, x1: 20.4, z: Z, hw: 1.6, y: 12, signs: [8.6, 17] },
  dockA: { x0: 20.4, x1: 24.4, z0: Z - 2.5, z1: Z + 2.5, y: 12 }, ride: { a: [26.35, 12, Z], b: [35.35, 17.4, Z], half: [1.9, 1.55] },
  roofA: { x0: 37.3, x1: 41.4, z0: Z - 3, z1: Z + 3, y: 17.4 }, plank: { x0: 41.4, x1: 47.6, z: Z, hw: 0.72, y: 17.4 }, roofB: { x0: 47.6, x1: 54.2, z0: Z - 3.4, z1: Z + 3.4, y: 17.4 }, pad: { x: 51.6, z: Z, r: 1.55, y: 17.4 }, street: 3,
};
export const terrain = (x, z) => (z < -39 || (z < -18 && (x < -3 || x > 3) && z > -100) ? L.street : 3) + 0 * x;
export const terrainCut = (x, z) => terrain(x, z);
export function solids(n = 1) {
  const out = [], { box } = kit(out), T = 1.2; warehouse(box); const t = L.top, r = L.road, m = L.market, c = L.corner, d = L.deck, A = L.dockA, a = L.roofA, b = L.roofB, p = L.plank, y = 12;
  box(t.x0, t.x1, y - T, y, t.z0, -0.26, 'floor'); box(-34, 34, y - T, y, r.z0, r.z1, 'road'); // 큰길
  // 인도 담: 길 양옆은 막혀 있어 옆으로 새지 않는다
  for (const s of [-1, 1]) { box(s < 0 ? -7.2 : 4.6, s < 0 ? -5 : 7.2, y, y + 1.1, t.z0 - 0.1, t.z0 + 0.1, 'rail'); box(s < 0 ? -7.2 : 2.6, s < 0 ? -2.6 : 7.2, y, y + 1.1, r.z0 - 0.1, r.z0 + 0.1, 'rail'); }
  // 시장: 벨트 사이 바닥
  const Bz = m.belts.flatMap((q) => [q.z + q.w / 2, q.z - q.w / 2]), C = [m.z1, ...Bz, m.z0]; for (let i = 0; i < C.length; i += 2) box(m.x0, m.x1, y - T, y, C[i + 1], C[i], 'floor'); for (const q of m.belts) box(m.x0, m.x1, y - T, y - 0.24, q.z - q.w / 2, q.z + q.w / 2, 'under');
  for (const q of m.belts) { const s = -q.dir; box(s < 0 ? m.x0 - 0.3 : m.x1, s < 0 ? m.x0 : m.x1 + 0.3, y, y + 1.1, q.z - q.w / 2, q.z + q.w / 2, 'stall'); } // 벨트가 시작되는 쪽엔 좌판, 끝나는 쪽은 뻥 뚫렸다
  for (let i = 0; i < C.length; i += 2) for (const s of [-1, 1]) box(s < 0 ? m.x0 - 0.3 : m.x1, s < 0 ? m.x0 : m.x1 + 0.3, y, y + 1.1, C[i + 1], C[i], 'stall');
  box(c.x0, c.x1, y - T, y, c.z0, c.z1, 'floor'); box(c.x0 - 0.3, c.x0, y, y + 1.1, c.z0 - 0.3, c.z1, 'rail'); box(c.x0, c.x1, y, y + 1.1, c.z0 - 0.3, c.z0, 'rail'); box(m.x1, c.x1, y, y + 1.1, c.z1 - 0.1, c.z1 + 0.1, 'rail'); for (const s of [-1, 1]) box(c.x1 - 0.1, c.x1 + 0.1, y, y + 1.1, s < 0 ? c.z0 : Z + d.hw, s < 0 ? Z - d.hw : c.z1, 'rail');
  box(d.x0, d.x1, y - 0.5, y, Z - d.hw, Z + d.hw, 'deck'); box(A.x0, A.x1, y - T, y, A.z0, A.z1, 'floor'); box(a.x0, a.x1, a.y - T, a.y, a.z0, a.z1, 'roof'); { const hw = n ? p.hw : 1.2; box(p.x0, p.x1, p.y - 0.12, p.y, Z - hw, Z + hw, 'plank'); }; box(b.x0, b.x1 + 0.6, b.y - T, b.y, b.z0, b.z1, 'roof'); box(b.x1, b.x1 + 0.6, b.y, b.y + 4.6, b.z0, b.z1, 'house');
  const q = L.ride.half[1] + 0.1, w = 0.1; for (const s of [-1, 1]) { const side = (D, x0, x1) => box(x0, x1, D.y, D.y + 1.0, (s < 0 ? D.z0 : D.z1) - w, (s < 0 ? D.z0 : D.z1) + w, 'rail'), end = (D, x, h) => box(x - w, x + w, D.y, D.y + 1.0, s < 0 ? D.z0 : Z + h, s < 0 ? Z - h : D.z1, 'rail'); side(A, A.x0, A.x1); end(A, A.x0 + w, d.hw); end(A, A.x1 - w, q); side(a, a.x0, a.x1); end(a, a.x0 + w, q); end(a, a.x1 - w, 1.4); side(b, b.x0, b.x1); end(b, b.x0 + w, 1.4); }
  return out;
}
const W = Math.PI / 2;
export default { camRoom: () => 1.1,
  id: 'neon', L, name: '네온 야시장', shop: '네온야시장점', line: '비 오는 밤, 불빛 번지는 도시', sections: ['창고 문', '오토바이 길', '벨트 시장', '흔들 간판', '화물 승강기', '옥상 널빤지'],
  raw: [[0, 12, 11], [0, 12, 0], [0, 12, -17.4], [0, 12, -30.8], [0, 12, Z], [4.6, 12, Z], [20.4, 12, Z], [24.4, 12, Z], [26.35, 12, Z], [35.35, 17.4, Z], [41.4, 17.4, Z], [47.6, 17.4, Z], [51.6, 17.4, Z]],
  cuts: [[0, -3.0], [0, -17.6], [3.4, Z], [20.8, Z], [38.6, Z]],
  respawn: [{ x: 0, y: 12, z: 6, yaw: Math.PI }, { x: 0, y: 12, z: -2.4, yaw: Math.PI }, { x: 0, y: 12, z: -18.0, yaw: Math.PI }, { x: 1.2, y: 12, z: Z, yaw: W }, { x: 21.8, y: 12, z: Z, yaw: W }, { x: 39, y: 17.4, z: Z, yaw: W }],
  pad: L.pad, house: { x: 54.2, y: 17.4, z: Z }, title: { done: (c) => c.z < -18.6, view: (c, k, t) => { const z = Math.max(-17.4, Math.min(-5.4, c ? c.z : -5.4)); return { P: [t ? 9.6 : 7.9, t ? 14.6 : 13.8, z + 1.1 * k], A: [0, t ? 11.7 : 13.05, z + 3.1 * k], F: t ? 62 : 49 }; } }, face: [1, 0], terrain, terrainCut, solids, box: [-40, 80, -75, 30, 40], demo: { x: 0, y: 12, z: -5.5, fall: 1.2 }, water: () => null, killY: 2.4, dry: 'street',
  rails: [[-2.66, -21.6, -2.66, -18.8, 12, 12], [2.66, -25.6, 2.66, -22.8, 12, 12], [-2.66, -29.6, -2.66, -26.8, 12, 12], [4.6, Z - 1.66, 20.4, Z - 1.66, 12, 12], [4.6, Z + 1.66, 20.4, Z + 1.66, 12, 12], [41.4, Z - 1.34, 47.6, Z - 1.34, 17.4, 17.4], [41.4, Z + 1.34, 47.6, Z + 1.34, 17.4, 17.4]],
  hazards: (g) => {
    const n = g.diff.id, r = L.road, duo = g.nPlayers > 1, T = [5.4, 4.3, 3.4, 3.3][n] + (duo ? [0, 0, 0.3, 0.5][n] : 0); // 둘이 들면 행렬이 길어지는 만큼 틈도 넓힌다
    g.bikes = new Crosser(g, { kind: 'bike', ax: 'z', ox: 0, oz: r.z1, sig: r.z0 - 0.083, hw: r.hw, r: 0.6, speed: [8, 9.5, 10.5, 12][n], kp: 3.8, kc: [4.2, 4.8, 5.6, 6.4][n], dv: [4.2, 4.6, 6.0, 7.2][n], prof: [[-32, 12], [32, 12]], lanes: r.lanes.map((l, i) => ({ u: r.z1 - l.z, dir: l.dir, period: T, phase: T * [0.05, 0.45][i] })) });
    const m = L.market; g.belt = new Belt(g, { kind: 'belt', ax: 'z', ox: 0, oz: m.z1, y: 12, hw: 2.6, speed: [0.7, 1.1, 1.65, 1.9][n], items: m.belts.map((b) => ({ u: m.z1 - b.z, w: b.w, dir: b.dir })) });
    const d = L.deck; g.swing = new Swing(g, { ax: 'x', ox: d.x0, oz: Z, py: 18.6, len: 5.2, amp: 0.98, period: [6.8, 5.7, 5.4, 5.4][n] + (duo ? [0, 0, 0.2, 0.4][n] : 0), half: [0.2, 1.15, 0.75], hw: d.hw, kc: [4.0, 5.0, 6.2, 7.2][n], dv: [3.8, 4.3, 5.2, 6.2][n], items: d.signs.map((x, i) => ({ u: x - d.x0, phase: [0, 0.3][i] })) });
    g.ride = new Ride(g, { kind: 'lift', ax: 'x', ox: L.ride.a[0], oz: Z, ...L.ride, mu: 0.6, side: n ? 0 : 0.9, time: [5.6, 5.4, 4.8, 4.2][n], tilt: [0.03, 0.06, 0.28, 0.42][n], max: [0.03, 0.06, 0.20, 0.30][n], sway: [0, 0, 0.05, 0.09][n] });
    return [g.bikes, g.belt, g.swing, g.ride];
  },
  bot: {},
};
