// 흐물이 스물넷을 한 번에 그린다. 뼈와 팔의 자리를 텍스처 한 장에 적어 두고 정점 셰이더가 읽어 간다.
import * as T from '../../../vendor/three.module.js';
import { bodyGeometry } from '../../view/character.js';
import { jellyMaterial, mk } from '../../view/materials.js';
import { nearify, nearVert, nearOn, meAt } from './kit.js';
import { meshSDF, smin, ell, cone } from '../../view/sdf.js';

export const MAX = 26, TX = 40; // 한 사람당 텍셀 수
const REST = [[0, 0.46, 0], [0, 0.72, 0], [0, 1.06, 0.01], [0.15, 0.44, 0], [0.155, 0.075, 0.03], [-0.15, 0.44, 0], [-0.155, 0.075, 0.03]];
const INV = REST.map((r) => new T.Matrix4().makeTranslation(-r[0], -r[1], -r[2]));

// 몸 + 팔 대롱 둘 + 장갑 둘을 한 덩어리로. part: 0 몸, 1·2 팔, 3·4 장갑
function geometry() {
  const b = bodyGeometry(), bp = b.attributes.position, P = [...bp.array], N = [...b.attributes.normal.array], SI = [...b.attributes.skinIndex.array], SW = [...b.attributes.skinWeight.array], PT = new Array(bp.count).fill(0), I = [...b.index.array];
  const RING = 9, SEG = 15, tube = (side) => { const base = P.length / 3; for (let j = 0; j <= SEG; j++) for (let i = 0; i <= RING; i++) { const a = i / RING * Math.PI * 2; P.push(j / SEG, Math.cos(a), Math.sin(a)); N.push(0, Math.cos(a), Math.sin(a)); SI.push(0, 0, 0, 0); SW.push(1, 0, 0, 0); PT.push(side); } for (let j = 0; j < SEG; j++) for (let i = 0; i < RING; i++) { const a = base + j * (RING + 1) + i, c = a + RING + 1; I.push(a, c + 1, a + 1, a, c, c + 1); } };
  tube(1); tube(2);
  const f = (x, y, z) => { let d = ell(x, y, z, 0, 0.055, 0.0, 0.104, 0.135, 0.066); d = smin(d, ell(x, y, z, 0.004, 0.11, -0.004, 0.096, 0.092, 0.056), 0.05); d = smin(d, cone(x, y, z, 0.055, -0.005, 0, 0.142, 0.062, -0.01, 0.05, 0.041), 0.045); return smin(d, cone(x, y, z, 0, -0.03, 0, 0, -0.10, 0, 0.07, 0.07), 0.06); };
  const m = meshSDF(f, [-0.16, -0.22, -0.13, 0.24, 0.26, 0.13], 0.031), mp = m.attributes.position.array, mn = m.attributes.normal.array, mi = m.index.array;
  for (const side of [3, 4]) { const base = P.length / 3, s = side === 3 ? 1 : -1; for (let i = 0; i < mp.length; i += 3) { P.push(mp[i] * s, mp[i + 1], mp[i + 2]); N.push(mn[i] * s, mn[i + 1], mn[i + 2]); SI.push(0, 0, 0, 0); SW.push(1, 0, 0, 0); PT.push(side); } for (let i = 0; i < mi.length; i += 3) { const a = base + mi[i], b2 = base + mi[i + 1], c = base + mi[i + 2]; if (s > 0) I.push(a, b2, c); else I.push(a, c, b2); } }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('bi', new T.Float32BufferAttribute(SI, 4)); g.setAttribute('bw', new T.Float32BufferAttribute(SW, 4)); g.setAttribute('part', new T.Float32BufferAttribute(PT, 1)); g.setIndex(I); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e5); return g;
}

const VERT = /* glsl */`
uniform highp sampler2D uBone; uniform sampler2D uTint; attribute vec4 bi, bw; attribute float part, aid;
${nearVert}
varying vec3 vP, vN, vC, vO; varying float vM; flat varying vec4 vWd; flat varying vec3 uCol, vCol2; flat varying vec4 uFace; flat varying float uYaw, uR, uHit, vPat, vNum, vSty;
vec4 tx(int k){ return texelFetch(uBone, ivec2(k, int(aid + 0.5)), 0); }
float bell(float x){ return exp(-x * x); }
// 낱말이 몸을 바꾼다 (뼈에 붙이기 전, 서 있는 몸의 좌표에서). w: 낱말, s: 세기 0~2, f: 팔딱 방향, t: 시간
vec3 wdef(vec3 q, float w, float s, float f, float t){ float y = q.y, k = 1.0, e = smoothstep(1.25, 1.85, s); // e: '엄청'이면 실루엣이 한 번 더 달라진다
  if (w < 0.5) { k = 1.0 + s * (0.30 * bell((y - 0.42) / 0.27) - 0.05 * smoothstep(0.85, 1.2, y) + 0.03); k += e * (0.34 * bell((y - 0.34) / 0.26) + 0.10 * bell((y - 0.75) / 0.25)); q.y = y * (1.0 - 0.085 * s) * (1.0 - 0.10 * e) - 0.03 * s * bell((y - 0.9) / 0.3); } // 무거운: 아랫배가 축 처진다
  else if (w < 1.5) { k = 1.0 + s * (0.27 * bell((y - 0.98) / 0.36) - 0.13 * (1.0 - smoothstep(0.15, 0.62, y))); k += e * (0.20 * bell((y - 0.92) / 0.30) - 0.16 * bell((y - 0.10) / 0.16)); q.y += s * 0.060 * smoothstep(0.4, 1.4, y); } // 둥둥: 위가 풍선처럼 부푼다
  else if (w < 2.5) { float a = atan(q.x, q.z); k = 1.0 - 0.095 * s * smoothstep(0.3, 0.9, y) + 0.07 * s * bell((y - 0.16) / 0.16) + s * 0.024 * sin(y * 15.0 + t * 5.0 + sin(a * 3.0) * 1.4) * smoothstep(1.25, 0.95, y); k += e * (0.95 * bell((y - 0.02) / 0.085) + 0.16 * bell((y - 0.42) / 0.13) - 0.13 * bell((y - 0.80) / 0.17)); q.y += (s * 0.085 + e * 0.17) * smoothstep(0.4, 1.5, y); q.y *= 1.0 - 0.35 * e * bell(y / 0.10); } // 미끌: 물줄기가 흘러내린다
  else if (w < 3.5) { float a = atan(q.x, q.z), fy = y * 4.6, id = floor(fy), u = fract(a * 0.7958 + 0.5 * mod(id, 2.0)); k = 1.0 + e * (0.20 * abs(u - 0.5) * 2.0 - 0.07) * (0.55 + 0.45 * abs(fract(fy) - 0.5) * 2.0) * smoothstep(0.08, 0.25, y) * (1.0 - smoothstep(0.98, 1.12, y)); q += s * 0.006 * vec3(sin(t * 61.0 + y * 9.0), sin(t * 53.0), sin(t * 71.0 + y * 7.0)) * smoothstep(0.1, 0.6, y); } // 깨질라: 바들바들
  else if (w < 4.5) { q.x += (s * 0.085 + e * 0.05) * sin(y * 5.2 - t * 10.0) * smoothstep(0.1, 1.0, y) + f * 0.13 * sin(y * 2.1) * smoothstep(0.0, 1.4, y); k = 1.0 + s * 0.05 * bell((y - 0.75) / 0.25) + e * (0.16 * bell((y - 0.62) / 0.20) - 0.14 * bell((y - 0.28) / 0.12)); } // 팔딱: 물고기처럼 몸을 꼰다
  else { float rg = sin(y * 24.0); k = 1.0 + (s * 0.085 + e * 0.075) * rg * smoothstep(0.36, 0.50, y) * smoothstep(1.10, 0.98, y) + 0.03 * s; q.y += s * 0.055 * sin(t * 9.5) * y + e * 0.10 * smoothstep(0.35, 1.1, y); } // 출렁: 용수철 주름
  float r = length(q.xz); q.xz *= r > 0.25 && k > 1.0 && y > 0.6 ? (0.25 * k + (r - 0.25) * mix(1.0, 0.30, e)) / r : k; return q; } // 부푼 몸에서 팔이 돋은 혹까지 같이 늘어나지는 않게
void main(){
  vec3 p, n; vec4 inf = tx(31), a = tx(32), b = tx(33); uFace = vec4(inf.xyz, 1.0); uYaw = inf.w; uCol = a.rgb; vPat = a.a; vCol2 = b.rgb; uHit = b.a; vNum = tx(34).x; vSty = tx(34).z; vM = 0.0; vC = vec3(1.0); vO = position; uR = 0.31; vec4 mu = tx(36); vWd = tx(37);
  if (part < 0.5) {
    vec3 bp = position, bn = normal; if (vWd.y > 0.01) { bp = wdef(position, vWd.x, vWd.y, vWd.z, vWd.w); vec3 t1 = normalize(abs(normal.y) < 0.9 ? cross(normal, vec3(0.0, 1.0, 0.0)) : cross(normal, vec3(1.0, 0.0, 0.0))), t2 = cross(normal, t1); vec3 A = wdef(position + t1 * 0.012, vWd.x, vWd.y, vWd.z, vWd.w) - bp, B = wdef(position + t2 * 0.012, vWd.x, vWd.y, vWd.z, vWd.w) - bp; bn = cross(A, B); bn = normalize(bn) * sign(dot(bn, normal) + 1e-9); }
    p = vec3(0.0); n = vec3(0.0); for (int i = 0; i < 4; i++) { float w = i == 0 ? bw.x : i == 1 ? bw.y : i == 2 ? bw.z : bw.w; if (w <= 0.0) continue; int k = int((i == 0 ? bi.x : i == 1 ? bi.y : i == 2 ? bi.z : bi.w) + 0.5) * 3; vec4 r0 = tx(k), r1 = tx(k + 1), r2 = tx(k + 2), q = vec4(bp, 1.0); p += w * vec3(dot(r0, q), dot(r1, q), dot(r2, q)); n += w * vec3(dot(r0.xyz, bn), dot(r1.xyz, bn), dot(r2.xyz, bn)); }
    { float sy = tx(25).w, sx = 1.0 + 0.39 * (1.0 - sy); n /= vec3(sx * sx, sy * sy, sx * sx); } // 납작해진 몸의 법선
    n = normalize(n);
    if (mu.w > 0.001) { // 녹기: 머리는 웅덩이 한가운데로, 발은 가장자리로 흘러 퍼진다
      vec4 S = tx(38), G = tx(39); float h = clamp(position.y / 1.52, 0.0, 1.0), m = smoothstep(0.0, 1.0, clamp(mu.w * 1.55 - (1.0 - h) * 0.0 - h * 0.55, 0.0, 1.0)), u = 1.0 - h; float cy = cos(uYaw), sy = sin(uYaw), rr = length(position.xz), an = atan(position.x, position.z); vec2 o = rr > 1e-4 ? position.xz / rr : vec2(0.0, 1.0); float rf = mix(0.30, 0.19, smoothstep(0.88, 1.0, h)), in_ = min(1.0, rr / rf);
      float Rm = mix(0.70, 0.98, S.w), Hm = mix(0.30, 0.15, S.w), q = pow(u, 0.52) * in_, wob = 1.0 + 0.09 * sin(an * 3.0 + vWd.w * 3.1) + 0.06 * sin(an * 5.0 - vWd.w * 4.3 + 1.0) + S.w * 0.10 * sin(an * 9.0 + 2.0); float r = Rm * q * mix(1.0, wob, q); float y = Hm * (1.0 - pow(q, 2.8)) + 0.012 * sin(q * 14.0 - vWd.w * 11.0) * (1.0 - q);
      vec2 w = vec2(cy * o.x + sy * o.y, cy * o.y - sy * o.x) * r; float al = dot(w, S.xy); w += S.xy * al * S.z - S.xy * S.z * 0.10; float sl = -(G.x * w.x + G.z * w.y) / max(G.y, 0.5); vec3 pp = vec3(mu.x + w.x, mu.y + max(y, 0.0) + 0.008 + sl, mu.z + w.y); float dy = Hm * 2.8 * pow(max(q, 0.0), 1.8) / Rm; vec3 pn = normalize(vec3(w.x, 0.0, w.y) / max(length(w), 1e-3) * dy + vec3(G.x, G.y, G.z)); p = mix(p, pp, m); n = normalize(mix(n, pn, m)); }
  } else {
    int o = 21 + ((part < 1.5 || (part > 2.5 && part < 3.5)) ? 0 : 5); vec4 A = tx(o), B = tx(o + 1), C = tx(o + 2), D = tx(o + 3), E = tx(o + 4); uR = 0.085; vO = vec3(0.0, -9.0, -9.0); if (abs(vPat - 3.0) < 0.5 && o == 21) uCol = vCol2; /* 반반 무늬는 팔도 제 쪽 색 */
    if (part < 2.5) {
      float u = position.x, v = 1.0 - u; p = A.xyz * v * v * v + B.xyz * 3.0 * v * v * u + C.xyz * 3.0 * v * u * u + D.xyz * u * u * u; vec3 t = normalize((B.xyz - A.xyz) * v * v + (C.xyz - B.xyz) * 2.0 * v * u + (D.xyz - C.xyz) * u * u + 1e-5);
      vec3 s = normalize(cross(t, E.xyz)), w = cross(s, t); float th = A.w, r = (0.080 + 0.045 * pow(v, 5.0) + 0.014 * v) * th; if (u > 0.93) r *= sqrt(max(0.0, 1.0 - pow((u - 0.93) / 0.07, 2.0))) * 0.98 + 0.02;
      n = s * position.y + w * position.z; p += n * r; { vec3 c = B.w > 0.0 ? A.xyz : A.xyz; vec3 bc = vec3(dot(tx(3), vec4(0.0, 0.93, 0.0, 1.0)), dot(tx(4), vec4(0.0, 0.93, 0.0, 1.0)), dot(tx(5), vec4(0.0, 0.93, 0.0, 1.0))); float k = 1.0 - smoothstep(0.08, 0.34, u); n = normalize(mix(n, normalize(p - bc), k * 0.9)); }
    } else { vec3 f = normalize(D.xyz - C.xyz + 1e-5); vec3 z = normalize(E.xyz - f * dot(E.xyz, f)), x = cross(f, z); if (part > 3.5) x = x; float cv = C.w; vec3 q = position, m = normal; float h = max(0.0, q.y - 0.03), an = h * cv / 0.17; q.z -= h * an * 0.55; q.y -= h * an * an * 0.17; p = D.xyz + x * q.x + f * (q.y + 0.02) + z * q.z; n = normalize(x * m.x + f * m.y + z * m.z); }
  }
  { vec4 q = vec4(0.0, 0.55, 0.0, 1.0); vNk = uNearOn > 0.5 ? nearK(vec3(dot(tx(0), q), dot(tx(1), q), dot(tx(2), q)), 3.1, 1.3, 0.12) * (1.0 - tx(34).w) : 1.0; }
  vP = p; vN = n; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

export class Crowd {
  constructor(scene) {
    this.data = new Float32Array(MAX * TX * 4); this.tex = new T.DataTexture(this.data, TX, MAX, T.RGBAFormat, T.FloatType); this.tex.magFilter = this.tex.minFilter = T.NearestFilter; this.tex.needsUpdate = true;
    this.geo = geometry(); this.ids = new Float32Array(MAX).map((_, i) => i); this.idA = new T.InstancedBufferAttribute(this.ids, 1); this.geo.setAttribute('aid', this.idA); this.geo.instanceCount = 0;
    const j = jellyMaterial('#ffffff', { face: true }); let F = j.fragmentShader; const cut = (a, b) => { if (!F.includes(a)) throw new Error('젤리 셰이더가 바뀌었어요: ' + a); F = F.replace(a, b); };
    // 웃는 얼굴: ^ ^ 눈과 활짝 벌린 입 (uFace.y < 0)
    cut('float d = mix(dot_, sq, step(0.5, uFace.y));', 'if (uFace.y < -0.5) sq = min(seg2(p, c + vec2(0.042, -0.018), c + vec2(0.002, 0.024)), seg2(p, c + vec2(-0.040, -0.018), c + vec2(0.002, 0.024))) - 0.0125; float d = mix(dot_, sq, step(0.5, abs(uFace.y)));'); cut('(1.0 - step(0.5, uFace.y)) * (1.0 - uFace.x)', '(1.0 - step(0.5, abs(uFace.y))) * (1.0 - uFace.x)'); cut('smoothstep(0.1, 0.4, uFace.z); return', `smoothstep(0.1, 0.4, uFace.z); if (uFace.y < -0.5) { vec2 s = (q.xy - vec2(0.0, 1.168)) / vec2(0.050, 0.064); mk = (1.0 - smoothstep(1.0 - aa * 10.0, 1.0 + aa * 10.0, length(s))) * (1.0 - smoothstep(-aa, aa, q.y - 1.166)); }
      float pk = 0.0; if (uFace.y > -0.5) { float st = floor(vSty + 0.5), md = 1.0; vec2 m = q.xy - vec2(0.0, 1.160); float calm = (1.0 - smoothstep(0.05, 0.25, uFace.z)) * (1.0 - step(0.5, uFace.y));
        if (uFace.y > 0.5) md = arcD(m + vec2(0.0, 0.006), 0.030, -9.0) - 0.008; // 울상
        else if (st < 0.5) md = arcD(m, 0.034, 9.0) - 0.0078; // 빙그레
        else if (st < 1.5) { vec2 u = (m - vec2(0.0, 0.010)) / vec2(0.043, 0.046); float dd = max(length(u) - 1.0, u.y) * 0.043; md = dd; pk = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, (length((m - vec2(0.0, -0.032)) / vec2(0.030, 0.021)) - 1.0) * 0.021); pk *= 1.0 - smoothstep(-aa, 0.0, dd + 0.003); } // 활짝
        else if (st < 2.5) md = min(seg2(m, vec2(-0.024, 0.0), vec2(0.024, 0.0)) - 0.0075, seg2(p, c + vec2(-0.036, 0.074), c + vec2(0.036, 0.100)) - 0.0105); // 굳은 결심
        else if (st < 3.5) md = arcD(vec2(abs(m.x) - 0.0195, m.y), 0.0195, 26.0) - 0.0068; // 고양이 입
        else if (st < 4.5) { md = arcD(m, 0.036, 8.0) - 0.0078; float tg = (length((m - vec2(0.014, -0.016)) / vec2(0.014, 0.020)) - 1.0) * 0.014; pk = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, tg)) * step(m.y, -0.002); } // 메롱
        else md = min((length((m - vec2(0.0, -0.004)) / vec2(0.013, 0.016)) - 1.0) * 0.013, seg2(p, c + vec2(-0.034, 0.098), c + vec2(0.034, 0.084)) - 0.0095); // 멍한 얼굴
        float mm = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, md)) * max(calm, step(0.5, uFace.y)); mk = max(mk, mm); pk *= calm; if (st < 0.5 || (st > 2.5 && st < 3.5)) pk = max(pk, 0.42 * calm * smoothstep(1.0, 0.2, length((p - vec2(0.178, 1.176)) / vec2(0.034, 0.022)))); } if (uFace.y > -0.5) return vec3(max(k, mk), gl * k, pk); return`);
    cut('uniform vec3 uCol; uniform float uHit, uYaw, uR, uPz, uJrOn; uniform vec4 uFace;', 'flat varying vec4 vWd; flat varying vec3 uCol, vCol2; flat varying vec4 uFace; flat varying float uYaw, uR, uHit, vPat, vNum, vSty; uniform float uPz, uJrOn;');
    cut('float nv = sat(dot(N, V)), nl = dot(N, Lc);', SKIN_N + 'float nv = sat(dot(N, V)), nl = dot(N, Lc);'); cut('vec3 col = uCol,', PATTERN + 'vec3 col = base,'); cut('vec3 fc = face(vO);', SKIN + 'vec3 fc = face(vO);');
    cut('// 얼굴: 점 눈 두 개.', 'float arcD(vec2 p, float w, float k){ float x = clamp(p.x, -w, w); for (int i = 0; i < 3; i++) { float g = k * (x * x - w * w * 0.5) - p.y; x = clamp(x - ((x - p.x) + 2.0 * k * x * g) / (1.0 + 4.0 * k * k * x * x), -w, w); } return length(p - vec2(x, k * (x * x - w * w * 0.5))); }\n    // 얼굴: 점 눈 두 개.');
    cut('c = mix(c, vec3(1.35), fc.y);', 'c = mix(c, vec3(1.35), fc.y); c = mix(c, vec3(0.92, 0.22, 0.24) * (amb * 0.8 + uSunCol * 0.22 * mix(0.4, 1.0, sh)), fc.z);');
    cut('smoothstep(0.1, 0.9, len)); }', 'smoothstep(0.1, 0.9, len)); if (uR < 0.2) clr *= 0.7; }'); // 팔은 가늘어서 몸보다 너무 맑아 보이므로 속을 채운다
    F = nearify(F, 'obj');
    this.mat = mk({ uniforms: { uNearOn: nearOn, uMe: meAt, uBone: { value: this.tex }, uPz: j.uniforms.uPz, uJr: j.uniforms.uJr, uJrOn: j.uniforms.uJrOn }, alphaToCoverage: true, defines: { FACE: 1 }, vertexShader: VERT, fragmentShader: F }); this.mat.name = 'crowd';
    this.mesh = new T.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.name = 'crowd';
    this.mesh.userData.depthMat = mk({ uniforms: { uBone: { value: this.tex } }, vertexShader: VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', colorWrite: false, side: T.DoubleSide }); scene.add(this.mesh); j.dispose();
  }
  // 한 사람: M = 뼈 행렬 7개(세상 좌표), arms = [{ a, b, c, d, n, th, cv }] 둘, sy = 납작한 정도
  write(i, M, arms, sy, face, yaw, look, hit, ex) {
    const d = this.data, r0 = i * TX * 4; let o = r0; for (let k = 0; k < 7; k++) { const e = _m.multiplyMatrices(M[k], INV[k]).elements; for (let r = 0; r < 3; r++) { d[o++] = e[r]; d[o++] = e[4 + r]; d[o++] = e[8 + r]; d[o++] = e[12 + r]; } }
    const put = (v, w) => { d[o++] = v.x; d[o++] = v.y; d[o++] = v.z; d[o++] = w; }; for (const a of arms) { put(a.a, a.th); put(a.b, 1); put(a.c, a.cv); put(a.d, 0); put(a.n, sy); }
    d[o++] = face[0]; d[o++] = face[1]; d[o++] = face[2]; d[o++] = yaw; d[o++] = look.c[0]; d[o++] = look.c[1]; d[o++] = look.c[2]; d[o++] = look.pat; d[o++] = look.c2[0]; d[o++] = look.c2[1]; d[o++] = look.c2[2]; d[o++] = hit || 0; d[o++] = look.no; d[o++] = look.gear; d[o++] = look.sty || 0; d[o++] = look.hide || 0; d[o++] = look.c3[0]; d[o++] = look.c3[1]; d[o++] = look.c3[2]; d[o++] = 0; for (let k = 0; k < 16; k++) d[o++] = ex[k];
  }
  show(ids) { ids.forEach((v, i) => { this.ids[i] = v; }); this.idA.needsUpdate = true; this.geo.instanceCount = ids.length; this.onShow?.(ids.length); this.mesh.visible = ids.length > 0; this.tex.needsUpdate = true; }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.mesh.userData.depthMat.dispose(); this.tex.dispose(); this.mesh.removeFromParent(); }
}
const _m = new T.Matrix4();
// 몸 무늬: 0 민무늬, 1 가로줄, 2 물방울, 3 반반, 4 배만 다른 색, 5 어깨띠, 6 얼룩, 7 세로줄
const PATTERN = /* glsl */`vec3 base = uCol; if (vO.y > -1.0 && vPat > 0.5) { float m = 0.0, w = fwidth(vO.y) + 0.004; vec3 o = vO;
  if (vPat < 1.5) { float f = abs(fract(o.y * 3.6 + 0.15) - 0.5); m = smoothstep(0.25 - w * 3.6, 0.25 + w * 3.6, f) * step(o.y, 1.02) * step(0.25, o.y); }
  else if (vPat < 2.5) { float a = atan(o.x, o.z); vec2 q = vec2(a * 2.0, o.y * 5.4); q.x += mod(floor(q.y), 2.0) * 0.5; vec2 f = fract(q) - 0.5; m = 1.0 - smoothstep(0.26 - w * 6.0, 0.26 + w * 6.0, length(f)); m *= smoothstep(1.02, 0.98, o.y); }
  else if (vPat < 3.5) m = smoothstep(-w, w, o.x);
  else if (vPat < 4.5) m = 1.0 - smoothstep(1.0 - w * 4.0, 1.0 + w * 4.0, length(vec2(o.x / 0.21, (o.y - 0.68) / 0.27)) + step(o.z, 0.0) * 9.0);
  else if (vPat < 5.5) { float s = o.x * 0.75 * sign(o.z + 0.001) + o.y - 0.80; m = 1.0 - smoothstep(0.062 - w, 0.062 + w, abs(s)); }
  else if (vPat < 6.5) { float s = texture2D(uNoise, o.xy * 0.55 + o.z * 0.31 + 0.2).r; m = smoothstep(0.50 - w, 0.50 + w, s) ; if (o.z > 0.12 && o.y > 1.08 && o.y < 1.42) m = 0.0; }
  else { float a = atan(o.x, o.z) * 1.9099; m = smoothstep(0.24, 0.26, abs(fract(a) - 0.5)) * step(o.y, 1.0); }
  base = mix(uCol, vCol2, m); } `;
// 낱말의 살갗. 무거운 = 쇳빛, 둥둥 = 풍선 테두리빛, 미끌 = 흐르는 물막, 깨질라 = 잔금 간 도자기, 팔딱 = 비늘, 출렁 = 주름
const SKIN_N = /* glsl */`float cel = 0.0, crk = 0.0, scl = 0.0; if (vO.y > -1.0 && vWd.y > 0.02) { float s = min(vWd.y, 2.0), an = atan(vO.x, vO.z), fc_ = smoothstep(0.24, 0.15, length((vO.xy - vec2(0.0, 1.22)) * vec2(0.9, 1.0))) * step(0.0, vO.z);
  if (vWd.x > 1.5 && vWd.x < 2.5) { vec4 g = texture2D(uGrad, vec2(an * 0.32, vO.y * 0.30 + uTime * 0.16)) + texture2D(uGrad, vec2(an * 0.16 + 0.4, vO.y * 0.17 + uTime * 0.10)) - 1.00392; N = normalize(N + (vec3(g.x, 0.0, g.x) + vec3(0.0, g.y, 0.0)) * 0.55 * s); }
  else if (vWd.x > 2.5 && vWd.x < 3.5) { vec3 q = vO * 6.2, id = floor(q), b1 = vec3(0.0); float d1 = 9.0, d2 = 9.0; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) { vec3 c = id + vec3(float(i), float(j), float(k)), h = fract(sin(vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)))) * 43758.5453), e = c + h - q; float d = dot(e, e); if (d < d1) { d2 = d1; d1 = d; b1 = h; } else if (d < d2) d2 = d; } float e = sqrt(d2) - sqrt(d1), w = fwidth(vO.y) * 6.2 + 1e-3; crk = (1.0 - smoothstep(0.03 * s, 0.03 * s + w, e)) * (1.0 - fc_); cel = b1.x; N = normalize(N + (b1 - 0.5) * 0.42 * min(s, 1.3) * (1.0 - fc_)); }
  else if (vWd.x > 3.5 && vWd.x < 4.5) { vec2 q = vec2(an * 2.8648, vO.y * 9.5); float r = floor(q.y); q.x += mod(r, 2.0) * 0.5; vec2 f = vec2(fract(q.x) - 0.5, fract(q.y)); float d = length(vec2(f.x, f.y - 1.0) * vec2(1.0, 0.95)) - 0.62; scl = (1.0 - smoothstep(0.0, 0.14 + fwidth(q.y), abs(d))) * step(vO.y, 1.05) * step(0.3, vO.y) * (1.0 - fc_) * min(1.0, s); N = normalize(N + vec3(0.0, 0.5 - f.y, 0.0) * 0.35 * min(s, 1.0) * step(vO.y, 1.05)); } }
`;
const SKIN = /* glsl */`if (vO.y > -1.0 && vWd.y > 0.02) { float s = min(vWd.y, 2.0), k = min(s, 1.4) / 1.4; vec3 lit = amb * 0.9 + uSunCol * sat(nl) * sh * 0.5;
  if (vWd.x < 0.5) { float l = dot(col, vec3(0.3, 0.6, 0.1)); vec3 ir = (col * 0.30 + vec3(0.10, 0.105, 0.12) * (0.6 + l)) * lit; c = mix(c, ir, 0.62 * k); c += skyRefl(reflect(-V, N), 0.38) * envBRDF(vec3(0.30), 0.38, nv) * 0.8 * k; c += sunSpec(N, V, 0.34, vec3(0.3)) * uSunCol * sh * 0.5 * k; }
  else if (vWd.x < 1.5) { c += pow(1.0 - nv, 1.8) * vec3(0.55, 0.80, 1.0) * 0.42 * k * (0.4 + 0.6 * sh); c = mix(c, c + vec3(0.06, 0.07, 0.08), k); float knot = smoothstep(0.03, 0.0, abs(vO.y - 0.47)); c *= 1.0 - 0.0 * knot; }
  else if (vWd.x < 2.5) { c += sunSpec(N, V, 0.09, vec3(0.06)) * uSunCol * sh * 0.9 * k + skyRefl(reflect(-V, N), 0.04) * envBRDF(vec3(0.06), 0.05, nv) * 1.1 * k; }
  else if (vWd.x < 3.5) { vec3 cr = mix(col, vec3(0.95, 0.93, 0.88), 0.30) * (0.86 + 0.22 * cel) * lit; c = mix(c, cr + sunSpec(N, V, 0.14, vec3(0.05)) * uSunCol * sh + skyRefl(reflect(-V, N), 0.12) * envBRDF(vec3(0.05), 0.12, nv), 0.72 * k); c = mix(c, vec3(0.10, 0.06, 0.05), crk * 0.85 * min(1.0, s)); }
  else if (vWd.x < 4.5) { c = mix(c, c * 0.52, scl * 0.75); c += scl * pow(1.0 - nv, 2.0) * vec3(0.5, 0.9, 0.8) * 0.3 * lit; }
  else { float rg = sin(vO.y * 27.0) * smoothstep(0.42, 0.55, vO.y) * smoothstep(1.10, 0.98, vO.y); c *= 1.0 + 0.24 * rg * k; } }
`;
