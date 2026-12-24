// 그림용 잡음: 언제나 같은 값이 나온다
export const h2 = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
export const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y); n += a; a *= 0.5; const t = x * 1.6 - y * 1.2 + 13.7; y = x * 1.2 + y * 1.6 + 7.3; x = t; } return s / n; };
// 산줄기: 날 선 능선과 갈라지는 골
export const ridged = (x, y, o = 5) => { let s = 0, a = 0.5, w = 1; for (let i = 0; i < o; i++) { let r = 1 - Math.abs(vn(x, y) * 2 - 1); r *= r; s += r * a * w; w = Math.min(1, r * 1.6); a *= 0.5; const t = x * 1.6 - y * 1.2 + 31.1; y = x * 1.2 + y * 1.6 + 17.9; x = t; } return s; };
