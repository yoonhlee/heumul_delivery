// 아래 골목을 오가는 우산 쓴 행인과 오토바이. 놀이에는 끼어들지 않고 높이를 느끼게 하는 배경이다.
import * as T from '../../vendor/three.module.js';
import { Geo, MAT } from './geo.js';
import { mk } from './materials.js';
import { TUBE, parasol } from './neonkit.js';

// 우산 쓴 젤리 한 명. 발은 따로 만들어 걸을 때 번갈아 내민다
export function jelly2(mat, body, C) {
  const g = new Geo(); g.seg = 0.4; g.lathe(0, 0.16, 0, [[0.001, 0], [0.24, 0.03], [0.31, 0.16], [0.30, 0.36], [0.26, 0.54], [0.28, 0.74], [0.30, 0.90], [0.25, 1.06], [0.14, 1.16], [0.001, 1.19]], body, MAT.paint, 16); for (const s of [-1, 1]) g.lathe(0.26, 1.02, s * 0.10, [[0.001, -0.02], [0.028, 0], [0.001, 0.03]], '#17181c', MAT.paint, 8); g.tube([[0.10, 0.85, 0.27], [0.24, 0.95, 0.26], [0.26, 1.15, 0.2]], 0.055, body, MAT.paint, 7); parasol(g, 0.22, 0.95, 0.12, 0.74, C, 0.98, [0.05, -0.08]);
  const o = new T.Group(), b = new T.Mesh(g.build(), mat); o.add(b); const f = [-1, 1].map((s) => { const q = new Geo(); q.lathe(0, 0, 0, [[0.001, 0], [0.11, 0.01], [0.12, 0.06], [0.085, 0.16], [0.08, 0.26], [0.001, 0.27]], '#e8b32c', MAT.paint, 10); const m = new T.Mesh(q.build(), mat); m.position.z = s * 0.13; o.add(m); return m; }); o.userData = { b, f }; return o;
}
export function scooter(mat) {
  const g = new Geo(); g.seg = 0.4; for (const x of [-0.6, 0.6]) g.tf([x, 0.24, -0.06], [Math.PI / 2, 0, 0], () => g.cyl(0, 0, 0, 0.24, 0.12, '#17181b', MAT.paint, 16)); g.box(-0.35, 0.58, 0, 0.7, 0.4, 0.34, '#35c3b0', MAT.paint, { r: 0.1 }); g.box(0.42, 0.66, 0, 0.12, 0.72, 0.38, '#35c3b0', MAT.paint, { r: 0.05 }); g.box(0, 0.34, 0, 0.7, 0.1, 0.3, '#2a2c31', MAT.paint, { r: 0.03 }); g.box(-0.66, 1.08, 0, 0.5, 0.5, 0.52, '#e33a2c', MAT.paint, { r: 0.04 }); g.lathe(-0.12, 0.78, 0, [[0.001, 0], [0.22, 0.04], [0.22, 0.3], [0.16, 0.46], [0.001, 0.5]], '#ff9a3c', MAT.paint, 14); g.lathe(-0.08, 1.2, 0, [[0.001, 0], [0.2, 0.04], [0.245, 0.18], [0.18, 0.36], [0.001, 0.42]], '#f4f0e6', MAT.paint, 16); g.box(0.50, 1.0, 0, 0.04, 0.13, 0.16, '#fff3cf', TUBE, { r: 0 }); g.box(-0.92, 0.72, 0, 0.03, 0.07, 0.2, '#ff2a1c', TUBE, { r: 0 });
  const o = new T.Group(); o.add(new T.Mesh(g.build(), mat)); const p = pool(7.5, 3.0, [1.0, 0.84, 0.55], 0.55); p.position.set(4.3, 0.03, 0); o.add(p); return o;
}
// 바닥에 깔리는 전조등 빛: 앞으로 갈수록 넓게 퍼진다. +x가 앞
export function pool(l, w, c, k) {
  const g = new T.PlaneGeometry(l, w, 1, 1); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, mk({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uC: { value: new T.Vector3(...c) }, uKK: { value: k } }, vertexShader: 'varying vec2 u; varying vec3 vP; void main(){ u = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying vec2 u; varying vec3 vP; uniform vec3 uC; uniform float uKK; uniform sampler2D uNoise; void main(){ float x = u.x, y = (u.y - 0.5) * 2.0, wd = mix(0.16, 0.95, pow(x, 0.7)), e = exp(-y * y / (wd * wd) * 3.2) * smoothstep(0.0, 0.10, x) * smoothstep(1.0, 0.35, x); gl_FragColor = vec4(uC * e * uKK * (0.7 + 0.6 * texture2D(uNoise, vP.xz * 0.9).g), 1.0); }' })); m.renderOrder = 2; m.frustumCulled = false; return m;
}
// 가로등과 좌판 전구 아래 젖은 바닥에 고이는 둥근 빛. P: [x, y, z, 반지름, 색, 세기]
export function pools(P) {
  const pos = [], uv = [], col = [], ix = [], c = new T.Color(); P.forEach(([x, y, z, r, k, a], i) => { c.set(k).multiplyScalar(a); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x + u * r, y, z + v * r); uv.push(u, v); col.push(c.r, c.g, c.b); } ix.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2); });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(ix);
  const m = new T.Mesh(g, mk({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'attribute vec3 color; varying vec2 u; varying vec3 c, vP; void main(){ u = uv; c = color; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; varying vec3 c, vP; uniform sampler2D uNoise; void main(){ float r = length(u), a = exp(-r * r * 4.2) * smoothstep(1.0, 0.7, r), pn = texture2D(uNoise, vP.xz * 0.047 + 0.13).r * 0.72 + texture2D(uNoise, vP.xz * 0.19).g * 0.28, pud = smoothstep(0.50, 0.565, pn), core = exp(-r * r * 46.0) * pud; gl_FragColor = vec4(c * (a * mix(0.62, 0.34, pud) * (0.75 + 0.5 * texture2D(uNoise, vP.xz * 1.9).g) + core * 1.4), 1.0); }' })); m.frustumCulled = false; m.renderOrder = 2; return m;
}
export class StreetLife {
  constructor(G, mat, y, walkers, ride, lights = []) {
    if (lights.length) G.add(pools(lights));
    this.y = y; this.w = walkers.map((o, i) => { const m = jelly2(mat, ['#ff6a4a', '#3a9bff', '#ffc23a', '#8a62ff', '#46c98a', '#ff7ab0'][i % 6], [['#e8f2f6', '#b9d4e0'], ['#d8342a', '#f4ead6'], ['#2f62b8', '#f0c23a'], ['#1f8a78', '#f4ead6'], ['#f2b52c', '#f7ecd0'], ['#8a3fa8', '#f1d6ea']][(i * 5 + 1) % 6]); G.add(m); return { ...o, m }; }); this.r = ride; this.s = scooter(mat); G.add(this.s);
  }
  render(t) {
    for (const o of this.w) { // 끝까지 걸어갔다가 돌아온다
      const L = o.x1 - o.x0, T1 = L / o.v, p = ((t + o.p) % (2 * T1 + 2.4)), tw = 1.2; let x, yaw, mv = 1; if (p < T1) { x = o.x0 + p * o.v; yaw = 0; } else if (p < T1 + tw) { x = o.x1; yaw = Math.PI * ((p - T1) / tw); mv = 0.3; } else if (p < 2 * T1 + tw) { x = o.x1 - (p - T1 - tw) * o.v; yaw = Math.PI; } else { x = o.x0; yaw = Math.PI * (1 + (p - 2 * T1 - tw) / tw); mv = 0.3; }
      const ph = (t + o.p) * o.v * 4.2, { b, f } = o.m.userData; o.m.position.set(x, this.y, o.z); o.m.rotation.y = -yaw; b.position.y = Math.abs(Math.sin(ph)) * 0.05 * mv; b.rotation.x = Math.sin(ph) * 0.07 * mv; f.forEach((q, i) => { const s = Math.sin(ph + i * Math.PI); q.position.x = Math.cos(ph + i * Math.PI) * 0.16 * mv; q.position.y = Math.max(0, s) * 0.10 * mv; });
    }
    const r = this.r, T1 = (r.x1 - r.x0) / r.v, p = (t + 3) % (T1 + r.gap); this.s.visible = p < T1; this.s.position.set(r.x0 + p * r.v, this.y + Math.sin(t * 31) * 0.008, r.z);
  }
}
