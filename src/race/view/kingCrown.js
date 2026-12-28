// 배달왕의 왕관: 시상식에서 하늘에서 떨어져 우승자 머리에 얹힌다
import * as T from '../../../vendor/three.module.js';
import { Kit, kitMaterial, M } from './kit.js';

const TAU = Math.PI * 2, N = 5;
export function kingCrown() {
  const k = new Kit(false), gold = ['#ffc21a', '#ffc21a', 0, 0.22, 0.72], R = 0.215;
  // 테: 봉우리 다섯 개가 바깥으로 살짝 벌어진다
  const top = (a) => { const f = Math.abs(((a / TAU * N) % 1 + 1) % 1 - 0.5) * 2; return 0.085 + 0.135 * Math.pow(f, 1.35); }, rad = (h) => R + 0.10 * h + 0.55 * h * h;
  const wall = (d, flip) => k.grid(100, 7, (i, j) => { const a = i / 100 * TAU, h = top(a) * j / 7, r = rad(h) + d, c = Math.cos(a), s = Math.sin(a), sl = 0.10 + 1.1 * h, l = Math.hypot(1, sl), e = d > 0 ? 1 : -1; return [c * r, h, s * r, c / l * e, -sl / l * e, s / l * e]; }, flip);
  k.pen(M.metal, ...gold); wall(0.011, true); wall(-0.011, false);
  k.grid(100, 3, (i, j) => { const a = i / 100 * TAU, h = top(a), t = Math.PI * j / 3, r = rad(h) + 0.011 * Math.cos(t), c = Math.cos(a), s = Math.sin(a); return [c * r, h + 0.011 * Math.sin(t), s * r, c * Math.cos(t), Math.sin(t), s * Math.cos(t)]; }, true); // 두께가 보이는 윗모서리
  const ball = (r, y = 1) => k.lathe(Array.from({ length: 9 }, (_, i) => { const t = -Math.PI / 2 + Math.PI * i / 8; return [Math.max(0.0005, r * Math.cos(t)), r * y * Math.sin(t), Math.cos(t), Math.sin(t)]; }), 14);
  for (const [y, r] of [[0.004, 0.017], [0.066, 0.012]]) { const q = rad(y) + 0.004; k.grid(72, 8, (i, j) => { const a = i / 72 * TAU, t = TAU * j / 8, c = Math.cos(a), s = Math.sin(a), w = q + r * Math.cos(t); return [c * w, y + r * Math.sin(t), s * w, c * Math.cos(t), Math.sin(t), s * Math.cos(t)]; }, true); } // 위아래 테두리
  for (let i = 0; i < N; i++) { const a = i / N * TAU, h = top(a), r = rad(h); k.at([Math.cos(a) * r, h + 0.026, Math.sin(a) * r], [0, 0, 0], () => ball(0.030)); }
  for (let i = 0; i < N * 2; i++) { const a = i / (N * 2) * TAU, r = rad(0.036) + 0.014, red = i % 2 === 0; k.pen(M.metal, red ? '#e0142c' : '#1c6cff', '#fff', 0, 0.10, 0.10); k.at([Math.cos(a) * r, 0.036, Math.sin(a) * r], [0, 0, 0], () => ball(red ? 0.023 : 0.017)); } // 보석
  k.pen(M.foam, '#b3122b', '#b3122b'); k.lathe(Array.from({ length: 8 }, (_, i) => { const t = Math.PI / 2 * i / 7; return [Math.max(0.0005, 0.205 * Math.cos(t)), 0.02 + 0.115 * Math.sin(t), Math.cos(t) * 0.6, Math.sin(t)]; }), 32); // 속에 댄 붉은 천
  const m = kitMaterial({}), fix = (q) => { q.vertexShader = q.vertexShader.replace('vP = p; vN = n;', 'p = (modelMatrix * vec4(p, 1.0)).xyz; n = normalize(mat3(modelMatrix) * n); vP = p; vN = n;'); }; fix(m); fix(m.userData.depth);
  const mesh = new T.Mesh(k.build(), m); mesh.frustumCulled = false; mesh.visible = false; mesh.name = 'king'; mesh.userData.depthMat = m.userData.depth; return mesh;
}
// t: 시상식이 시작되고 지난 시간. 떨어져서 두 번 통통 튀고 앉는다 → [머리 위 높이, 눌린 정도]
export function crownDrop(t) {
  const T0 = 0.55, F = 0.42, g = 2 * 2.4 / (F * F); if (t < T0) return [2.4, 0, 0]; let u = t - T0; if (u < F) return [2.4 - g * u * u / 2, 0, 1]; u -= F; for (const h of [0.20, 0.06]) { const d = 2 * Math.sqrt(2 * h / 14); if (u < d) return [Math.sqrt(2 * h * 14) * u - 7 * u * u, 0, 1]; u -= d; } return [0, 0, 1];
}
