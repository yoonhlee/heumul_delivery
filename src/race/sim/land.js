// 비탈 마을의 땅. 코스가 먼저 있고, 그 밑에 골목과 집터가 생긴다: 길 아래 땅은 언제나 지붕보다 DEP만큼 낮다.
// 물리(떨어진 사람이 닿는 골목 바닥)와 화면(산비탈)이 같은 높이를 쓴다.
export const DEP = 4.7; // 지붕에서 골목까지
export const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 코스가 없을 때의 산비탈: 바다(-z)로 내려가고 산(+z)으로 올라간다
// X0, X1: 마을 양 끝. 그 바깥은 곶이 되어 바다로 흘러내린다
export function hill(x, z, X0 = -92, X1 = 138) {
  let h = 13.2 + z * 0.42; if (z > 18) h += (z - 18) * 0.2; h += 2.0 * Math.sin(x * 0.055 + 0.6) + 1.1 * Math.sin(x * 0.13 + z * 0.05 + 2.0) + 5 * sm(X1 - 50, X1, x) + 5 * sm(X0 + 45, X0, x); if (h < 1.5) h = 1.5 + (h - 1.5) * 0.55;
  if (z > 34) { const u = sm(34, 62, z), r = 47 + 12 * Math.sin(x * 0.029 + 0.9) + 6.5 * Math.sin(x * 0.067 + 2.2) + 2.4 * Math.sin(x * 0.151 + z * 0.02) + 60 * (1 - u) - Math.max(0, z - 96) * 0.42, k = 10, d = Math.max(k - Math.abs(h - r), 0) / k; for (const [gx, gw, gd] of [[-34, 7, 7], [44, 8, 8], [84, 6, 6]]) { const c = (x - gx - 7 * Math.sin(z * 0.06 + gx)) / gw; h -= gd * u * Math.exp(-c * c); } h = Math.min(h, r) - d * d * k * 0.25; }
  const l = X0 - 14 * Math.sin(z * 0.045 + 0.6) - 5 * Math.sin(z * 0.13), r = X1 + 13 * Math.sin(z * 0.05 + 2) + 6 * Math.sin(z * 0.11 + 1); if (x < l || x > r) { const e = x < l ? l - x : x - r, t = sm(0, 74, e); h = h * (1 - t) - 7 * t + (2.2 * Math.sin(x * 0.12 + z * 0.07) + 1.2 * Math.sin(x * 0.23 - z * 0.19)) * t * (1 - t) * 4; }
  return h;
}

export function makeLand(course) {
  const G = 8, grid = new Map(), pts = [], out = { p: null, yaw: 0 }; for (let s = -6; s <= course.length + 6; s += 1.5) { const u = Math.max(0, Math.min(course.length, s)), a = course.at(u), seg = course.segs[course._i], y = a.p.y, e = s - u; pts.push({ x: a.p.x + Math.sin(a.yaw) * e, z: a.p.z + Math.cos(a.yaw) * e, y, hw: (seg.hwL ?? seg.W / 2) + 1.2, s: u, yaw: a.yaw }); } void out;
  let X0 = 1e9, X1 = -1e9, Z0 = 1e9, Z1 = -1e9; for (const p of pts) { X0 = Math.min(X0, p.x); X1 = Math.max(X1, p.x); Z0 = Math.min(Z0, p.z); Z1 = Math.max(Z1, p.z); } X0 -= 42; X1 += 46;
  for (const p of pts) { const k = (Math.floor(p.x / G) + 512) * 1024 + Math.floor(p.z / G) + 512; (grid.get(k) || grid.set(k, []).get(k)).push(p); }
  // 가까운 길 점들을 섞어서 길 아래 땅 높이와 길까지의 거리를 낸다
  const near = (x, z) => { const cx = Math.floor(x / G), cz = Math.floor(z / G); let w = 0, y = 0, d = 1e9, q = null; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const L = grid.get((cx + i + 512) * 1024 + cz + j + 512); if (L) for (const p of L) { const dx = x - p.x, dz = z - p.z, r2 = dx * dx + dz * dz, e = Math.sqrt(r2) - p.hw; if (e < d) { d = e; q = p; } const k = Math.exp(-r2 / 22); w += k; y += p.y * k; } } return { d, y: w > 1e-9 ? y / w : q ? q.y : 0, p: q }; };
  const far = (x, z) => x < X0 + 4 || x > X1 - 8 || z < Z0 - 38 || z > Z1 + 38;
  const at = (x, z) => { if (far(x, z)) return hill(x, z, X0, X1); const h = hill(x, z, X0, X1), n = near(x, z); if (n.d > 16) return h; const y = Math.max(n.y - DEP, 0.7), t = sm(0.4, 14, n.d); return y * (1 - t) + h * t; };
  return { at, near, pts, X0, X1, Z0, Z1 };
}
