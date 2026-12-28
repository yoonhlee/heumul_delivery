// 흐물이 스물넷을 한 번에 그린다. 뼈와 팔의 자리를 텍스처 한 장에 적어 두고 정점 셰이더가 읽어 간다.
import * as T from '../../../vendor/three.module.js';
import { bodyGeometry } from '../../view/character.js';
import { jellyMaterial, mk } from '../../view/materials.js';
import { nearify, nearVert, nearOn, meAt } from './kit.js';
import { meshSDF, smin, ell, cone } from '../../view/sdf.js';

export const MAX = 26, TX = 36; // 한 사람당 텍셀 수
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
varying vec3 vP, vN, vC, vO; varying float vM; flat varying vec3 uCol, vCol2; flat varying vec4 uFace; flat varying float uYaw, uR, uHit, vPat, vNum, vSty;
vec4 tx(int k){ return texelFetch(uBone, ivec2(k, int(aid + 0.5)), 0); }
void main(){
  vec3 p, n; vec4 inf = tx(31), a = tx(32), b = tx(33); uFace = vec4(inf.xyz, 1.0); uYaw = inf.w; uCol = a.rgb; vPat = a.a; vCol2 = b.rgb; uHit = b.a; vNum = tx(34).x; vSty = tx(34).z; vM = 0.0; vC = vec3(1.0); vO = position; uR = 0.31;
  if (part < 0.5) {
    p = vec3(0.0); n = vec3(0.0); for (int i = 0; i < 4; i++) { float w = i == 0 ? bw.x : i == 1 ? bw.y : i == 2 ? bw.z : bw.w; if (w <= 0.0) continue; int k = int((i == 0 ? bi.x : i == 1 ? bi.y : i == 2 ? bi.z : bi.w) + 0.5) * 3; vec4 r0 = tx(k), r1 = tx(k + 1), r2 = tx(k + 2), q = vec4(position, 1.0); p += w * vec3(dot(r0, q), dot(r1, q), dot(r2, q)); n += w * vec3(dot(r0.xyz, normal), dot(r1.xyz, normal), dot(r2.xyz, normal)); }
    { float sy = tx(25).w, sx = 1.0 + 0.39 * (1.0 - sy); n /= vec3(sx * sx, sy * sy, sx * sx); } // 납작해진 몸의 법선
    n = normalize(n);
  } else {
    int o = 21 + ((part < 1.5 || (part > 2.5 && part < 3.5)) ? 0 : 5); vec4 A = tx(o), B = tx(o + 1), C = tx(o + 2), D = tx(o + 3), E = tx(o + 4); uR = 0.085; vO = vec3(0.0, -9.0, -9.0); if (abs(vPat - 3.0) < 0.5 && o == 21) uCol = vCol2; /* 반반 무늬는 팔도 제 쪽 색 */
    if (part < 2.5) {
      float u = position.x, v = 1.0 - u; p = A.xyz * v * v * v + B.xyz * 3.0 * v * v * u + C.xyz * 3.0 * v * u * u + D.xyz * u * u * u; vec3 t = normalize((B.xyz - A.xyz) * v * v + (C.xyz - B.xyz) * 2.0 * v * u + (D.xyz - C.xyz) * u * u + 1e-5);
      vec3 s = normalize(cross(t, E.xyz)), w = cross(s, t); float th = A.w, r = (0.080 + 0.045 * pow(v, 5.0) + 0.014 * v) * th; if (u > 0.93) r *= sqrt(max(0.0, 1.0 - pow((u - 0.93) / 0.07, 2.0))) * 0.98 + 0.02;
      n = s * position.y + w * position.z; p += n * r; { vec3 c = B.w > 0.0 ? A.xyz : A.xyz; vec3 bc = vec3(dot(tx(3), vec4(0.0, 0.93, 0.0, 1.0)), dot(tx(4), vec4(0.0, 0.93, 0.0, 1.0)), dot(tx(5), vec4(0.0, 0.93, 0.0, 1.0))); float k = 1.0 - smoothstep(0.08, 0.34, u); n = normalize(mix(n, normalize(p - bc), k * 0.9)); }
    } else { vec3 f = normalize(D.xyz - C.xyz + 1e-5); vec3 z = normalize(E.xyz - f * dot(E.xyz, f)), x = cross(f, z); if (part > 3.5) x = x; float cv = C.w; vec3 q = position, m = normal; float h = max(0.0, q.y - 0.03), an = h * cv / 0.17; q.z -= h * an * 0.55; q.y -= h * an * an * 0.17; p = D.xyz + x * q.x + f * (q.y + 0.02) + z * q.z; n = normalize(x * m.x + f * m.y + z * m.z); }
  }
  { vec4 q = vec4(0.0, 0.55, 0.0, 1.0); vNk = uNearOn > 0.5 ? nearK(vec3(dot(tx(0), q), dot(tx(1), q), dot(tx(2), q)), 3.1, 1.3, 0.12) : 1.0; }
  vP = p; vN = n; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

export class Crowd {
  constructor(scene, num) {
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
    cut('uniform vec3 uCol; uniform float uHit, uYaw, uR, uPz, uJrOn; uniform vec4 uFace;', 'flat varying vec3 uCol, vCol2; flat varying vec4 uFace; flat varying float uYaw, uR, uHit, vPat, vNum, vSty; uniform float uPz, uJrOn; uniform sampler2D uNum;');
    cut('vec3 col = uCol,', PATTERN + 'vec3 col = base,'); cut('c = mix(c, vec3(1.6, 1.4, 1.2), uHit * 0.5);', VEST + 'c = mix(c, vec3(1.6, 1.4, 1.2), uHit * 0.5);');
    cut('// 얼굴: 점 눈 두 개.', 'float arcD(vec2 p, float w, float k){ float x = clamp(p.x, -w, w); for (int i = 0; i < 3; i++) { float g = k * (x * x - w * w * 0.5) - p.y; x = clamp(x - ((x - p.x) + 2.0 * k * x * g) / (1.0 + 4.0 * k * k * x * x), -w, w); } return length(p - vec2(x, k * (x * x - w * w * 0.5))); }\n    // 얼굴: 점 눈 두 개.');
    cut('c = mix(c, vec3(1.35), fc.y);', 'c = mix(c, vec3(1.35), fc.y); c = mix(c, vec3(0.92, 0.22, 0.24) * (amb * 0.8 + uSunCol * 0.22 * mix(0.4, 1.0, sh)), fc.z);');
    cut('smoothstep(0.1, 0.9, len)); }', 'smoothstep(0.1, 0.9, len)); if (uR < 0.2) clr *= 0.7; }'); // 팔은 가늘어서 몸보다 너무 맑아 보이므로 속을 채운다
    F = nearify(F, 'obj');
    this.mat = mk({ uniforms: { uNearOn: nearOn, uMe: meAt, uBone: { value: this.tex }, uNum: { value: num }, uPz: j.uniforms.uPz, uJr: j.uniforms.uJr, uJrOn: j.uniforms.uJrOn }, alphaToCoverage: true, defines: { FACE: 1 }, vertexShader: VERT, fragmentShader: F }); this.mat.name = 'crowd';
    this.mesh = new T.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.name = 'crowd';
    this.mesh.userData.depthMat = mk({ uniforms: { uBone: { value: this.tex } }, vertexShader: VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', colorWrite: false, side: T.DoubleSide }); scene.add(this.mesh); j.dispose();
  }
  // 한 사람: M = 뼈 행렬 7개(세상 좌표), arms = [{ a, b, c, d, n, th, cv }] 둘, sy = 납작한 정도
  write(i, M, arms, sy, face, yaw, look, hit) {
    const d = this.data, r0 = i * TX * 4; let o = r0; for (let k = 0; k < 7; k++) { const e = _m.multiplyMatrices(M[k], INV[k]).elements; for (let r = 0; r < 3; r++) { d[o++] = e[r]; d[o++] = e[4 + r]; d[o++] = e[8 + r]; d[o++] = e[12 + r]; } }
    const put = (v, w) => { d[o++] = v.x; d[o++] = v.y; d[o++] = v.z; d[o++] = w; }; for (const a of arms) { put(a.a, a.th); put(a.b, 1); put(a.c, a.cv); put(a.d, 0); put(a.n, sy); }
    d[o++] = face[0]; d[o++] = face[1]; d[o++] = face[2]; d[o++] = yaw; d[o++] = look.c[0]; d[o++] = look.c[1]; d[o++] = look.c[2]; d[o++] = look.pat; d[o++] = look.c2[0]; d[o++] = look.c2[1]; d[o++] = look.c2[2]; d[o++] = hit || 0; d[o++] = look.no; d[o++] = look.gear; d[o++] = look.sty || 0; d[o++] = 0; d[o++] = look.c3[0]; d[o++] = look.c3[1]; d[o++] = look.c3[2]; d[o++] = 0;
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
// 등번호 조끼: 앞뒤로 흰 천을 댄다. 젤리 위에 천을 얹은 것이라 비치지 않는다
const VEST = /* glsl */`if (vNum > -0.5 && vO.y > -1.0) { vec2 q = vec2(vO.z < 0.0 ? -vO.x : vO.x, vO.y - 0.735); vec2 h = vO.z < 0.0 ? vec2(0.205, 0.165) : vec2(0.15, 0.115); if (vO.z > 0.0) q.y += 0.0; vec2 dq = abs(q) - h + 0.045; float d = length(max(dq, 0.0)) + min(max(dq.x, dq.y), 0.0) - 0.045, w = fwidth(vO.y) + fwidth(vO.x) + 1e-4, k = (1.0 - smoothstep(-w * 0.5, w * 0.5, d)) * step(0.10, abs(vO.z)); if (k > 0.0) { vec2 u = q / h * 0.5 + 0.5; float t = floor(vNum / 10.0 + 0.01), o = mod(vNum + 0.01, 10.0); t = floor(t); o = floor(o); float a = 0.0; vec2 g = vec2(fract(u.x * 2.0 * 0.86 + 0.14), u.y); float cell = u.x < 0.5 ? t : o; g.x = u.x < 0.5 ? (u.x - 0.08) / 0.42 : (u.x - 0.5) / 0.42; g.y = (u.y - 0.12) / 0.76; if (g.x > 0.0 && g.x < 1.0 && g.y > 0.0 && g.y < 1.0) a = textureGrad(uNum, vec2((cell + g.x) * 0.1, g.y), dFdx(u) * vec2(0.24, 1.3), dFdy(u) * vec2(0.24, 1.3)).r;
      float hem = 1.0 - smoothstep(0.0065 - w * 0.4, 0.0065 + w * 0.4, abs(d + 0.0165)); vec3 fab = mix(vec3(0.93, 0.92, 0.88), uCol * 0.75, hem * 0.8); fab = mix(fab, vec3(0.075, 0.085, 0.14), a); vec3 cl = fab * (0.95 + 0.08 * texture2D(uNoise, vO.xy * 6.0).g) * (amb * 0.95 + uSunCol * sat(nl) * sh * 0.55); c = mix(c, cl, k); } }
`;
