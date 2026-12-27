// 장애물 조각 하나하나의 모양 계산: 가장 가까운 점, 위에서 내려다본 높이.
// 물리(부딪혀 나자빠지기)와 경쟁자의 눈(앞날 내다보기)이 같은 계산을 쓴다.
import { Vector3, Quaternion } from '../../sim/mathx.js';

// 회전 q의 반대로 돌린다
const inv = (q, x, y, z, o) => { const a = -q.x, b = -q.y, c = -q.z, w = q.w, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o.x = x + w * tx + b * tz - c * ty; o.y = y + w * ty + c * tx - a * tz; o.z = z + w * tz + a * ty - b * tx; return o; };
export const rot = (q, x, y, z, o) => { const a = q.x, b = q.y, c = q.z, w = q.w, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o.x = x + w * tx + b * tz - c * ty; o.y = y + w * ty + c * tx - a * tz; o.z = z + w * tz + a * ty - b * tx; return o; };
const L = { x: 0, y: 0, z: 0 }, D = { x: 0, y: 0, z: 0 };

// 겉면까지의 거리(안쪽은 음수). n에 바깥 방향을 적는다.
export function dist(s, P, Q, x, y, z, n) {
  inv(Q, x - P.x, y - P.y, z - P.z, L); let d, nx = 0, ny = 0, nz = 0;
  if (s.k === 'box') {
    const [hx, hy, hz] = s.h, ax = Math.abs(L.x) - hx, ay = Math.abs(L.y) - hy, az = Math.abs(L.z) - hz;
    if (ax <= 0 && ay <= 0 && az <= 0) { if (ax > ay && ax > az) { d = ax; nx = Math.sign(L.x) || 1; } else if (ay > az) { d = ay; ny = Math.sign(L.y) || 1; } else { d = az; nz = Math.sign(L.z) || 1; } }
    else { nx = ax > 0 ? ax * Math.sign(L.x) : 0; ny = ay > 0 ? ay * Math.sign(L.y) : 0; nz = az > 0 ? az * Math.sign(L.z) : 0; d = Math.hypot(nx, ny, nz); nx /= d; ny /= d; nz /= d; }
  } else if (s.k === 'cyl') { // 축 = y
    const r = Math.hypot(L.x, L.z) || 1e-6, ar = r - s.r, ay = Math.abs(L.y) - s.hh;
    if (ar <= 0 && ay <= 0) { if (ar > ay) { d = ar; nx = L.x / r; nz = L.z / r; } else { d = ay; ny = Math.sign(L.y) || 1; } }
    else { const u = Math.max(ar, 0), v = Math.max(ay, 0); d = Math.hypot(u, v); nx = L.x / r * u / d; nz = L.z / r * u / d; ny = Math.sign(L.y) * v / d; }
  } else if (s.k === 'cap') { const c = Math.max(-s.hh, Math.min(s.hh, L.y)), dy = L.y - c, r = Math.hypot(L.x, dy, L.z) || 1e-6; d = r - s.r; nx = L.x / r; ny = dy / r; nz = L.z / r; }
  else { const r = Math.hypot(L.x, L.y, L.z) || 1e-6; d = r - s.r; nx = L.x / r; ny = L.y / r; nz = L.z / r; }
  if (n) rot(Q, nx, ny, nz, n); return d;
}

// (x, z) 자리에서 y0부터 곧장 내려다볼 때 처음 닿는 높이. 없으면 -Infinity
export const IN = 1e6;
export function topAt(s, P, Q, x, y0, z) {
  inv(Q, x - P.x, y0 - P.y, z - P.z, L); inv(Q, 0, -1, 0, D);
  if (s.k === 'box') {
    let a = 0, b = 1e9; const H = s.h, l = [L.x, L.y, L.z], d = [D.x, D.y, D.z];
    for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-7) { if (Math.abs(l[i]) > H[i]) return -Infinity; continue; } let u = (-H[i] - l[i]) / d[i], v = (H[i] - l[i]) / d[i]; if (u > v) { const t = u; u = v; v = t; } if (u > a) a = u; if (v < b) b = v; if (a > b) return -Infinity; }
    return a > 0 ? y0 - a : IN; // IN: 처음부터 속에 있다 = 막혔다
  }
  if (s.k === 'cyl' || s.k === 'cap') {
    if (Math.abs(L.y) < s.hh && L.x * L.x + L.z * L.z < s.r * s.r) return IN; let best = 1e9; const A = D.x * D.x + D.z * D.z, B = L.x * D.x + L.z * D.z, C = L.x * L.x + L.z * L.z - s.r * s.r, hh = s.hh;
    if (A > 1e-7) { const k = B * B - A * C; if (k >= 0) { const t = (-B - Math.sqrt(k)) / A; if (t >= 0 && Math.abs(L.y + D.y * t) <= hh) best = t; } }
    if (s.k === 'cyl' && Math.abs(D.y) > 1e-7) for (const e of [-hh, hh]) { const t = (e - L.y) / D.y; if (t >= 0 && t < best) { const px = L.x + D.x * t, pz = L.z + D.z * t; if (px * px + pz * pz <= s.r * s.r) best = t; } }
    if (s.k === 'cap') for (const e of [-hh, hh]) { const oy = L.y - e, b = L.x * D.x + oy * D.y + L.z * D.z, c = L.x * L.x + oy * oy + L.z * L.z - s.r * s.r, k = b * b - c; if (k >= 0) { const t = -b - Math.sqrt(k); if (t >= 0 && t < best) best = t; } }
    return best < 1e8 ? y0 - best : -Infinity;
  }
  const b = L.x * D.x + L.y * D.y + L.z * D.z, c = L.x * L.x + L.y * L.y + L.z * L.z - s.r * s.r, k = b * b - c; if (c < 0) return IN; if (k < 0) return -Infinity; const t = -b - Math.sqrt(k); return t >= 0 ? y0 - t : -Infinity;
}

export const box = (w, h, l) => ({ k: 'box', h: [w / 2, h / 2, l / 2], R: Math.hypot(w, h, l) / 2 });
export const cyl = (r, h) => ({ k: 'cyl', r, hh: h / 2, R: Math.hypot(r, h / 2) });
export const cap = (r, h) => ({ k: 'cap', r, hh: h / 2, R: r + h / 2 }); // h = 둥근 끝을 뺀 길이
export const ball = (r) => ({ k: 'ball', r, R: r });
export const collider = (RP, s) => s.k === 'box' ? RP.ColliderDesc.cuboid(...s.h) : s.k === 'cyl' ? RP.ColliderDesc.cylinder(s.hh, s.r) : s.k === 'cap' ? RP.ColliderDesc.capsule(s.hh, s.r) : RP.ColliderDesc.ball(s.r);

export const pose = () => ({ p: new Vector3(), q: new Quaternion() });
