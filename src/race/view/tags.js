// 말딱지: 종이 두 장을 엇갈려 접은 네모 딱지에 낱말 하나. 지붕에 깔린 것, 손에 쥔 것, 날아가는 것, 등에 붙은 것, 문 위의 주문까지 모두 같은 딱지다.
import * as T from '../../../vendor/three.module.js';
import { COMMON } from '../../view/glsl.js';
import { AMB, mk } from '../../view/materials.js';
import { atlas, TAG } from './atlas.js';
import { SHORT, ADJ } from '../sim/item.js';
import { nearify, nearOn, meAt } from './kit.js';

export const WI = Object.fromEntries(ADJ.map((a, i) => [a, i]));
const CAP = 200, V = (...a) => new T.Vector3(...a);
const VERT = /* glsl */`attribute vec4 iP, iQ, iW; attribute vec2 fl; varying vec3 vP, vN, vL; varying vec2 vF; flat varying vec4 vW; varying float vNk; uniform float uNearOn;
vec3 rq(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){ vL = position; vF = fl; vW = iW; vec3 p = position; float c = iW.z; p.z += c * (p.x * p.x + p.y * p.y) * 0.9; vN = rq(iQ, normalize(normal - vec3(p.x, p.y, 0.0) * c * 1.8)); p = rq(iQ, p * iP.w) + iP.xyz; vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); vNk = uNearOn > 0.5 && iW.w < 1.5 ? smoothstep(1.3, 3.1, length(p - cameraPosition)) * (1.0 - fract(iW.y + 0.001) / 0.9) : 1.0; }`;
const FRAG = COMMON + AMB + /* glsl */`varying vec3 vP, vN, vL; varying vec2 vF; flat varying vec4 vW; varying float vNk; uniform sampler2D uAtlas; uniform vec4 uUv[6]; uniform vec3 uA[6], uB[6], uK[6]; uniform float uRa[6], uLamp;
float st(float e, float x){ float w = fwidth(x) * 0.7 + 1e-4; return smoothstep(e - w, e + w, x); }
void main(){ int w = int(vW.x + 0.5); float lv = floor(vW.y + 0.01), kind = vW.w; vec3 N = normalize(vN), V = normalize(uEye - vP); if (!gl_FrontFacing) N = -N; vec3 a, b, ink; vec4 uv; float ra; a = uA[w]; b = uB[w]; ink = uK[w]; uv = uUv[w]; ra = uRa[w]; vec2 q = vL.xy; float alpha = 1.0; vec3 em = vec3(0.0);
  if (kind > 0.5 && kind < 1.5) { // 바닥의 분필 자국: 딱지가 깔리는 자리
    vec2 e = abs(q); float m = max(e.x, e.y), n = texture2D(uNoise, q * 3.1 + vW.x * 0.17).g, n2 = texture2D(uNoise, q * 9.0).r; float l = 1.0 - st(0.022, abs(m - 0.46)); l = max(l, (1.0 - st(0.014, abs(abs(q.x) - abs(q.y)))) * step(m, 0.46) * 0.75); alpha = l * smoothstep(0.30, 0.55, n * 0.7 + n2 * 0.5) * 0.85; if (alpha < 0.04) discard; vec3 c = vec3(0.93, 0.92, 0.87) * (ambAt(vP, N) + uSunCol * sat(dot(N, uSunDir)) * min(shadowS(vP, N, sat(dot(N, uSunDir)), gl_FragCoord.xy), shadowD(vP, N, sat(dot(N, uSunDir)), gl_FragCoord.xy, 0.04)) * 0.55); gl_FragColor = vec4(fogged(c, vP), alpha); return; }
  vec3 alb = vF.x < 0.5 ? a : b; float fib = texture2D(uNoise, q * 5.0 + vF.x * 0.3).g, fold = texture2D(uNoise, q * vec2(1.3, 1.1) + 0.3).r; alb *= 0.93 + 0.12 * fib; float cr = vF.y; alb *= mix(0.62, 1.0, smoothstep(0.0, 0.045, cr)); alb = mix(alb, alb * 1.12, smoothstep(0.045, 0.06, cr) * (1.0 - smoothstep(0.06, 0.09, cr))); alb *= 0.96 + 0.08 * fold; // 접힌 자리의 그늘과 닳은 모서리
  if (vL.z > 0.0 && abs(vF.y) < 9.0) { float m = max(abs(q.x), abs(q.y)); alb = mix(alb, ink, (1.0 - st(0.010, abs(m - 0.445))) * 0.8);
    float hh = min(0.60, 0.86 / ra), ww = hh * ra; vec2 u = vec2(q.x / ww, (q.y - (lv > 0.5 ? 0.045 : 0.0)) / hh) + 0.5; if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) { vec2 g = texture2D(uAtlas, mix(uv.xy, uv.zw, u)).rg; vec3 halo = dot(ink, vec3(0.3, 0.6, 0.1)) > 0.5 ? a * 0.45 : vec3(0.99, 0.97, 0.91); alb = mix(alb, halo, g.g); alb = mix(alb, ink, g.r); }
    if (lv > 0.5) for (int i = 0; i < 3; i++) { float d = length(q - vec2((float(i) - 1.0) * 0.135, -0.335)); float on = step(float(i) + 0.5, lv); alb = mix(alb, ink, 1.0 - st(0.047, d)); alb = mix(alb, on > 0.5 ? vec3(1.0, 0.80, 0.20) : alb * 0.0 + a * 0.55, 1.0 - st(0.031, d)); } } // 아래 점 셋: 세기
  if ((lv > 2.5 || kind > 2.5) && vL.z > 0.0) { float m = max(abs(q.x), abs(q.y)); alb = mix(alb, vec3(1.0, 0.74, 0.18), st(0.455, m)); em += vec3(1.0, 0.6, 0.12) * st(0.455, m) * (0.25 + 0.2 * sin(uTime * 7.0)); }
  float nl = sat(dot(N, uSunDir)), sh = min(shadowS(vP, N, nl, gl_FragCoord.xy), shadowD(vP, N, nl, gl_FragCoord.xy, 0.05)); vec3 am = ambAt(vP, N); vec3 c = alb * (am + uSunCol * nl * sh * 0.55); if (kind > 1.5) c = max(c, alb * (0.42 + 0.30 * uLamp)); // 주문 딱지는 처마 등이 비춘다
  c += sunSpec(N, V, 0.42, vec3(0.04)) * uSunCol * sh * 0.5 + em * alb; gl_FragColor = vec4(fogged(c, vP), 1.0); if (vNk < 0.99) { float bn = texture2D(uNoise, gl_FragCoord.xy / 128.0).b; if (vNk < bn) discard; } }`;

function geometry() { // 앞면은 바람개비처럼 서로 끼워 접은 세모 넷
  const P = [], N = [], F = [], I = [], h = 0.5, C = [[-h, -h], [h, -h], [h, h], [-h, h]], tri = (a, b, c, f, ea, eb, ec) => { const n = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(V(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize(), o = P.length / 3; for (const [v, e] of [[a, ea], [b, eb], [c, ec]]) { P.push(...v); N.push(n.x, n.y, n.z); F.push(f, e); } I.push(o, o + 1, o + 2); };
  for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4], hi = 0.052, lo = 0.030; tri([a[0], a[1], lo], [b[0], b[1], hi], [0, 0, 0.044], i % 2, 0, 0.35, 0); tri([a[0], a[1], -lo], [0, 0, -0.036], [b[0], b[1], -lo], (i + 1) % 2, 10, 10, 10); tri([a[0], a[1], -lo], [b[0], b[1], -lo], [b[0], b[1], hi], i % 2, 10, 10, 10); tri([a[0], a[1], -lo], [b[0], b[1], hi], [a[0], a[1], lo], i % 2, 10, 10, 10); }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('fl', new T.Float32BufferAttribute(F, 2)); g.setIndex(I); g.boundingSphere = new T.Sphere(V(), 1e5); return g;
}
export class Tags {
  constructor(scene, uLamp) {
    const A = atlas(), g = this.geo = geometry(), col = (k) => ({ value: ADJ.map((a) => new T.Color(TAG[a][k])) }); this.A = ['iP', 'iQ', 'iW'].map((n) => { const b = new T.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); b.setUsage(T.DynamicDrawUsage); g.setAttribute(n, b); return b; });
    const u = { uAtlas: { value: A.tex }, uUv: { value: ADJ.map((a) => new T.Vector4(...A.at[SHORT[a]].u)) }, uRa: { value: ADJ.map((a) => A.at[SHORT[a]].r) }, uA: col('a'), uB: col('b'), uK: col('ink'), uLamp, uNearOn: nearOn, uMe: meAt }; this.mat = mk({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: T.DoubleSide, alphaToCoverage: true }); this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.name = 'tags'; this.mesh.renderOrder = 4;
    this.mesh.userData.depthMat = this.dep = mk({ uniforms: u, vertexShader: VERT, fragmentShader: 'flat varying vec4 vW; void main(){ if (vW.w > 0.5 && vW.w < 1.5) discard; gl_FragColor = vec4(1.0); }', side: T.DoubleSide, colorWrite: false }); scene.add(this.mesh); this.n = 0;
  }
  begin() { this.n = 0; }
  // k: 0 딱지, 1 분필 자국, 2 문 위 주문
  put(adj, p, q, s, lv = 0, k = 0, curl = 0, hide = 0) { if (this.n >= CAP) return; const i = this.n++, [P, Q, W] = this.A; P.setXYZW(i, p.x, p.y, p.z, s); Q.setXYZW(i, q.x, q.y, q.z, q.w); W.setXYZW(i, WI[adj], lv + 0.9 * hide, curl, k); /* 소수 자리는 비치는 만큼 */ }
  end() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const a of this.A) a.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); this.dep.dispose(); }
}
void nearify;
