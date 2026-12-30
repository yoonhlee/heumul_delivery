// 모든 재질이 함께 쓰는 빛, 하늘, 그림자, 안개.
import * as T from '../../vendor/three.module.js';

const SUN_DIR = new T.Vector3(-0.62, 0.66, -0.52).normalize();
const vol0 = () => { const t = new T.Data3DTexture(new Uint8Array(4), 1, 1, 1); t.format = T.RGBAFormat; t.needsUpdate = true; return t; };

export const U = {
  uTime: { value: 0 },
  uSunDir: { value: SUN_DIR.clone() },
  uSunCol: { value: new T.Color(3.35, 2.72, 2.02) },
  uAmbUp: { value: new T.Color(0.62, 0.76, 1.02) },
  uAmbDn: { value: new T.Color(0.52, 0.44, 0.38) },
  uFogCol: { value: new T.Color(0.68, 0.81, 0.97) },
  uFogK: { value: 0.0036 }, uFogSun: { value: new T.Color(1.12, 0.95, 0.76) }, uFogH: { value: 0.55 }, uSunDisc: { value: new T.Color(9.0, 7.4, 5.2) },
  uWinA: { value: new T.Color(0.24, 0.36, 0.20) }, uWinB: { value: new T.Color(0.52, 0.68, 0.50) }, uWinC: { value: new T.Color(0.93, 0.97, 0.90) }, // 창고 창문 너머로 보이는 색
  uLv: { value: 0 }, uLvA: { value: vol0() }, uLvB: { value: vol0() }, uLvBox: { value: new T.Vector3() }, uLvInv: { value: new T.Vector3(1, 1, 1) }, // 밤 맵: 간판 불빛을 공간에 구워 둔 상자
  uMir: { value: null }, uMirY: { value: 0 }, uMirOn: { value: 0 }, uMirM: { value: new T.Matrix4() }, uMirPass: { value: 0 }, uGhost: { value: 0 }, uCove: { value: 0 }, // 젖은 바닥 거울, 쌓인 눈
  uSky: { value: null }, uSkyMip: { value: 7 },
  uNoise: { value: null }, uGrad: { value: null },
  uShS: { value: null }, uShSM: { value: new T.Matrix4() }, uShSTexel: { value: 1 / 4096 },
  uShD: { value: null }, uShDM: { value: new T.Matrix4() }, uShDTexel: { value: 1 / 1024 },
  uEye: { value: new T.Vector3() }, uFocus: { value: new T.Vector3() }, uCut: { value: 0 }, uGateCut: { value: 0 }, uMsN: { value: 0 }, uNearK: { value: 1 }, uGateBox: { value: new T.Vector4(9, 10.02, -31.65, 3.3) },
  uWh: { value: 1 }, // 협동 마을의 창고가 있는 세상인가. 경주 마을에는 창고가 없다
  uIndoor: { value: 0 }, // 창고 불: 1 = 켜짐
  uSplash: { value: [new T.Vector4(0, 0, 99, 0), new T.Vector4(0, 0, 99, 0), new T.Vector4(0, 0, 99, 0)] }, uGold: { value: 0 }, uSpot: { value: new T.Vector3(0, 12, 6.2) }, // 희귀 조합: 어두운 창고에 금빛 조명 하나
  uRes: { value: new T.Vector2(1, 1) }, uPz: { value: 2 },
  uAo: { value: null }, uAoOn: { value: 0 }, uOc: { value: Array.from({ length: 5 }, () => new T.Vector4()) }, // 구석 그늘, 움직이는 것들의 발밑 그늘(공 다섯 개)
  uJr: { value: null }, uJrOn: { value: 0 }, // 젤리 너머로 보이는 풍경
  uJA: { value: [new T.Vector4(), new T.Vector4()] }, uJB: { value: [new T.Vector3(), new T.Vector3()] }, uJC: { value: [new T.Color(1.0, 0.20, 0.13), new T.Color(0.10, 0.48, 1.0)] }, // 젤리 두 덩이: 색 그림자
};

export const COMMON = /* glsl */`
#define PI 3.14159265
uniform float uTime, uSkyMip, uShSTexel, uShDTexel, uCut, uIndoor, uGold, uGateCut, uMsN, uWh, uNearK; uniform vec4 uGateBox;
uniform vec3 uSpot;
vec3 goldAt(vec3 p) { float d = length(p.xz - uSpot.xz), h = clamp((p.y - 12.0) / 7.0, 0.0, 1.0); return vec3(0.17, 0.155, 0.26) + vec3(3.5, 2.35, 0.78) * smoothstep(2.7 - 1.5 * h, 0.9 - 0.6 * h, d) + vec3(0.42, 0.24, 0.05) * smoothstep(9.0, 2.0, d); }
uniform vec3 uSunDir, uSunCol, uAmbUp, uAmbDn, uFogCol, uEye, uFocus;
uniform vec2 uRes; uniform float uAoOn; uniform sampler2D uAo; uniform vec4 uOc[5]; uniform vec4 uJA[2]; uniform vec3 uJB[2], uJC[2];
uniform sampler2D uSky, uNoise, uGrad;
uniform float uFogK, uFogH, uLv, uMirPass, uMirY; uniform vec3 uFogSun, uWinA, uWinB, uWinC, uLvBox, uLvInv; uniform highp sampler3D uLvA, uLvB;
uniform highp sampler2DShadow uShS, uShD;
uniform mat4 uShSM, uShDM;

float sat(float x){ return clamp(x, 0.0, 1.0); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 hash33(vec3 p3){ p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }

vec2 skyUV(vec3 d){ return vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, sat(asin(clamp(d.y, -1.0, 1.0)) / (0.5 * PI) * 0.94 + 0.06)); }
// 거칠기에 따라 흐려지는 하늘 반사. 지평선 아래는 땅빛.
vec3 skyRefl(vec3 d, float rough){
  vec3 a = abs(d.y) > 0.999 ? normalize(d + vec3(0.02, 0.0, 0.0)) : d;
  vec3 up = textureLod(uSky, skyUV(vec3(a.x, abs(a.y), a.z)), rough * uSkyMip).rgb;
  vec3 dn = uAmbDn * 0.62;
  return mix(dn, up, smoothstep(-0.12 - rough * 0.5, 0.06 + rough * 0.4, d.y));
}

const vec2 PD[8] = vec2[8](vec2(-0.7071,0.7071), vec2(0.0,-0.875), vec2(0.5303,0.5303), vec2(-0.625,0.0), vec2(0.3536,-0.3536), vec2(0.0,0.375), vec2(-0.1768,-0.1768), vec2(0.125,0.0));
float insideWh(vec3 p){ return uWh * smoothstep(-0.2, 0.4, p.z) * step(p.z, 15.3) * step(abs(p.x), 6.8) * step(11.5, p.y) * step(p.y, 19.6); }
// 창고 왼쪽 벽 창문 셋으로 들어오는 볕: 벽에 진짜 구멍을 뚫는 대신 햇살이 창틀 안을 지나는지 셈한다
float winSun(vec3 p){ if (uWh < 0.5 || p.z < 0.3 || p.z > 15.2 || p.x < -6.45 || p.x > 6.6 || p.y > 17.4 || p.y < 11.5) return 0.0; float t = (-6.5 - p.x) / uSunDir.x; float y = p.y + uSunDir.y * t - 16.4, z = p.z + uSunDir.z * t, e = 0.018 + t * 0.006; float zc = z < 5.4 ? z - 3.2 : z < 9.8 ? z - 7.6 : z - 12.0; float w = smoothstep(1.08 + e, 1.08 - e, abs(zc)) * smoothstep(0.03 - e, 0.03 + e, abs(zc)) * smoothstep(0.68 + e, 0.68 - e, abs(y)); return w * mix(0.12, 0.85, uIndoor) * (1.0 - uGold); }
float shadowS(vec3 wp, vec3 n, float ndl, vec2 px){
  vec3 p = wp + n * (0.045 + 0.05 * (1.0 - ndl));
  vec4 c = uShSM * vec4(p, 1.0); vec3 q = c.xyz * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.002))) || any(greaterThan(q.xy, vec2(0.998))) || q.z > 0.999) return 1.0;
  float a = hash12(floor(px)) * 6.2831, s = sin(a), co = cos(a); mat2 R = mat2(co, s, -s, co);
  float v = 0.0; for (int i = 0; i < 8; i++) v += texture(uShS, vec3(q.xy + R * PD[i] * uShSTexel * 1.7, q.z - 0.00022));
  vec2 e = abs(q.xy - 0.5); return max(mix(v * 0.125, 1.0, smoothstep(0.455, 0.498, max(e.x, e.y))), winSun(wp)); /* 그림자 지도 끝은 뚝 끊지 않고 옅어진다 */
}
float shadowD(vec3 wp, vec3 n, float ndl, vec2 px, float bias){
  vec3 p = wp + n * (0.02 + bias);
  vec4 c = uShDM * vec4(p, 1.0); vec3 q = c.xyz * 0.5 + 0.5;
  if (any(lessThan(q.xy, vec2(0.004))) || any(greaterThan(q.xy, vec2(0.996))) || q.z > 0.999) return 1.0;
  float a = hash12(floor(px) + 7.0) * 6.2831, s = sin(a), co = cos(a); mat2 R = mat2(co, s, -s, co);
  float v = 0.0; for (int i = 0; i < 8; i++) v += texture(uShD, vec3(q.xy + R * PD[i] * uShDTexel * 1.8, q.z - 0.0009));
  vec2 e = abs(q.xy - 0.5); return mix(v * 0.125, 1.0, smoothstep(0.44, 0.494, max(e.x, e.y)));
}
// 구석 그늘 × 움직이는 것들이 드리우는 발밑 그늘. x: 하늘빛, y: 천장 등(위에서 곧장 내려오는 빛)
float ssao(){ return uAoOn > 0.5 ? textureLod(uAo, gl_FragCoord.xy / uRes, 0.0).r : 1.0; }
vec2 blobs(vec3 p, vec3 n){ vec2 o = vec2(1.0); for (int i = 0; i < 5; i++) if (uOc[i].w > 0.0) { vec3 d = uOc[i].xyz - p; float r = uOc[i].w, l2 = max(dot(d, d), r * r * 0.5), l = sqrt(l2); if (l > r * 5.0) continue; o.x *= 1.0 - 0.80 * sat(dot(n, d) / l * 0.75 + 0.25) * min(r * r / l2, 1.0); o.y *= 1.0 - 0.72 * smoothstep(r * 1.35, r * 0.25, length(d.xz)) * step(0.0, d.y) / (1.0 + 0.5 * d.y * d.y); } return o; }
// 창고 천장 등이 번들거리는 표면에 맺힌 점
vec3 lampSpec(vec3 p, vec3 N, vec3 V, float rough, float f0){ if (p.z < 0.2 || uIndoor < 0.02) return vec3(0.0); float s = 0.0; for (int i = 0; i < 4; i++) { vec3 l = vec3(i < 2 ? -3.6 : 3.6, 17.0, (i == 0 || i == 2) ? 3.4 : 9.4) - p; float d2 = dot(l, l); l /= sqrt(d2); vec3 H = normalize(l + V); float nh = sat(dot(N, H)), a = rough * rough + 0.03; float D = a * a / max(pow(nh * nh * (a * a - 1.0) + 1.0, 2.0), 1e-5); s += min(D, 60.0) * sat(dot(N, l) * 1.5) / d2; } return vec3(1.0, 0.86, 0.64) * s * uIndoor * f0 * 9.0 * insideWh(p); }
// 젤리를 지나온 햇빛: 그림자 한가운데가 몸 색으로 은은하게 밝다
vec3 jellyLight(vec3 p){ vec3 s = vec3(0.0); for (int i = 0; i < 2; i++) if (uJA[i].w > 0.0) { vec3 A = uJA[i].xyz, u = uJB[i] - A, w0 = p - A; float uu = dot(u, u), ul = dot(u, uSunDir), wu = dot(w0, u), wl = dot(w0, uSunDir); float k = sat((wu - ul * wl) / max(uu - ul * ul, 1e-4)); vec3 q = A + u * k - p; float t = dot(q, uSunDir); if (t > 0.0) { float d = length(q - uSunDir * t), g = smoothstep(0.36, 0.04, d); s += uJC[i] * g * g * uJA[i].w / (1.0 + 0.22 * t * t); } } return s; }
float D_GGX(float a2, float nh){ float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
float V_Smith(float a2, float nv, float nl){ float v = nl * sqrt(nv * nv * (1.0 - a2) + a2), l = nv * sqrt(nl * nl * (1.0 - a2) + a2); return 0.5 / max(v + l, 1e-4); }
vec3 envBRDF(vec3 f0, float rough, float nv){ vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float a004 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; vec2 ab = vec2(-1.04, 1.04) * a004 + r.zw; return f0 * ab.x + ab.y; }
vec3 sunSpec(vec3 N, vec3 V, float rough, vec3 f0){ vec3 H = normalize(V + uSunDir); float nl = sat(dot(N, uSunDir)), nv = max(dot(N, V), 1e-3), nh = sat(dot(N, H)), vh = sat(dot(V, H)); float a = max(rough * rough, 0.012), a2 = a * a; vec3 F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0); return F * D_GGX(a2, nh) * V_Smith(a2, nv, nl) * nl; }

// 수평선 바로 위 하늘빛과, 거기에 닿는 먼바다 빛 (하늘 돔과 바다가 같은 값을 쓴다)
vec3 horizonCol(vec3 d){ vec3 h = normalize(vec3(d.x, 0.0, d.z)); return mix(uFogCol, textureLod(uSky, skyUV(vec3(h.x, 0.03, h.z)), 2.0).rgb, 0.35); }
vec3 seaFar(vec3 d){ return horizonCol(d) * mix(vec3(0.60, 0.77, 0.90), vec3(0.90, 0.95, 0.985), 0.92 * exp(min(d.y, 0.0) * 46.0)); } // 수평선에 가까울수록 물안개에 잠겨 하늘빛이 된다
vec3 hemi(vec3 n){ return mix(uAmbDn, uAmbUp, n.y * 0.5 + 0.5); }
// 구워 둔 간판 불빛: 그 자리에 모이는 빛의 양과 대표 방향
vec3 lvDir(vec3 p){ return texture(uLvB, (p - uLvBox) * uLvInv).xyz; }
vec3 lvol(vec3 p, vec3 n){ if (uLv < 0.5) return vec3(0.0); vec3 q = (p + n * 0.35 - uLvBox) * uLvInv; if (any(lessThan(q, vec3(0.0))) || any(greaterThan(q, vec3(1.0)))) return vec3(0.0); vec3 k3 = smoothstep(vec3(0.0), vec3(0.09), min(q, 1.0 - q)); vec3 e = texture(uLvA, q).rgb * k3.x * k3.y * k3.z, d = texture(uLvB, q).xyz; float l = length(d); return e * max(0.0, mix(0.55, 0.30 + 0.95 * dot(n, d / max(l, 1e-3)), sat(l * 1.3))); }
vec3 lvSpec(vec3 p, vec3 N, vec3 V, float rough){ if (uLv < 0.5) return vec3(0.0); vec3 q = (p - uLvBox) * uLvInv; if (any(lessThan(q, vec3(0.0))) || any(greaterThan(q, vec3(1.0)))) return vec3(0.0); vec3 d = texture(uLvB, q).xyz; float l = length(d); if (l < 0.05) return vec3(0.0); vec3 H = normalize(d / l + V); float a = max(rough * rough, 0.03), nh = sat(dot(N, H)); return texture(uLvA, q).rgb * D_GGX(a * a, nh) * sat(dot(N, d / l) + 0.2) * 0.05 * l; }
vec3 fogged(vec3 c, vec3 wp){
  vec3 d = wp - uEye; float L = length(d); vec3 dir = d / L;
  float f = 1.0 - exp(-pow(L * uFogK, 1.35)); f *= mix(1.0, uFogH, sat(wp.y / 60.0));
  vec3 fc = mix(uFogCol, uFogSun, pow(sat(dot(dir, uSunDir)), 5.0) * 0.6);
  return mix(c, fc, f);
}
// 비치는 정도는 다중 표본의 덮는 비율(gCov)로 낸다: 점무늬 대신 매끈하게 비친다. 다중 표본이 없는 기기에서만 점무늬로 솎는다
float gCov = 1.0;
void melt(float k, float b){
#ifdef BLENDED
  gCov = min(gCov, 1.0 - k); if (gCov < 0.01) discard; return;
#endif
  if (uMsN > 1.5) { gCov = min(gCov, clamp(1.0 - k + (b - 0.5) / uMsN * smoothstep(0.0, 0.1, k), 0.0, 1.0)); if (gCov < 0.5 / uMsN) discard; } else if (k > b * 0.98 + 0.01) discard; }
// 창고 안: 하늘빛 대신 천장 등. 바깥 재질과 같은 식을 쓰되 z>0 안쪽만.
`;

// 대문 지붕은 지나갈 때 통째로 사라진다. 그 밖에 물건을 정통으로 가리는 것만 화면에서 같은 크기로 작게 비운다.
export const CUTAWAY = /* glsl */`
void cutaway(vec3 wp, vec2 px){
  if (uMirPass > 0.5 && wp.y < uMirY + 0.03) discard;
  float bayer = fract(52.9829189 * fract(dot(floor(px), vec2(0.06711056, 0.00583715))));
  if (uGateCut > 0.0 && wp.y > uGateBox.y && abs(wp.x - uGateBox.x) < 1.7 && abs(wp.z - uGateBox.z) < uGateBox.w) melt(uGateCut, bayer);
  if (uCut < 0.01) return;
  vec3 a = uEye, d = uFocus - a; float L = length(d); d /= L; float t = dot(wp - a, d); if (t > L - 2.0 || t < 0.0) return;
  float r = length(wp - a - d * t) / max(t / L, 0.05);
  float k = smoothstep(1.25, 0.95, r) * smoothstep(L - 2.0, L - 2.6, t) * smoothstep(0.62, 0.32, (a + d * t).y - wp.y) * uCut;
  if (k > 0.0) melt(k, bayer);
}
`;

// 타일되는 잡음 텍스처: R=낮은 주파수 fbm, G=높은 주파수 fbm, B=세포 무늬, A=흰 잡음
export function makeNoise(size = 256) {
  let s = 1234567; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lat = {}; const grid = (n) => (lat[n] ||= Float32Array.from({ length: n * n }, rnd));
  const vn = (u, v, n) => { const g = grid(n), x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const w = (a, b) => g[((b + n) % n) * n + ((a + n) % n)]; return (w(xi, yi) * (1 - fx) + w(xi + 1, yi) * fx) * (1 - fy) + (w(xi, yi + 1) * (1 - fx) + w(xi + 1, yi + 1) * fx) * fy; };
  const pts = Array.from({ length: 64 }, (_, i) => [((i % 8) + rnd()) / 8, (Math.floor(i / 8) + rnd()) / 8]);
  const d = new Uint8Array(size * size * 4), L = new Float32Array(size * size), H = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size, v = j / size;
    const lo = vn(u, v, 4) * 0.5 + vn(u, v, 8) * 0.27 + vn(u, v, 16) * 0.15 + vn(u, v, 32) * 0.08;
    const hi = vn(u, v, 32) * 0.45 + vn(u, v, 64) * 0.35 + vn(u, v, 128) * 0.2;
    let f1 = 9, f2 = 9; const ci = Math.floor(u * 8), cj = Math.floor(v * 8);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const p = pts[((cj + b + 8) % 8) * 8 + ((ci + a + 8) % 8)]; let dx = Math.abs(p[0] - u), dy = Math.abs(p[1] - v); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const q = Math.hypot(dx, dy) * 8; if (q < f1) { f2 = f1; f1 = q; } else if (q < f2) f2 = q; }
    const k = (j * size + i) * 4; L[k / 4] = lo; H[k / 4] = hi; d[k] = lo * 255; d[k + 1] = hi * 255; d[k + 2] = Math.min(1, (f2 - f1) * 1.6) * 255; d[k + 3] = rnd() * 255;
  }
  // 요철용 기울기: RG = 낮은 주파수, BA = 높은 주파수. 멀어지면 밉맵이 알아서 평평하게 만든다
  const e = new Uint8Array(size * size * 4), at = (a, i, j) => a[((j + size) % size) * size + ((i + size) % size)], q = (x) => Math.max(0, Math.min(255, Math.round(128 + x * 127)));
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const k = (j * size + i) * 4; [[L, 20], [H, 4]].forEach(([a, gain], c) => { e[k + c * 2] = q((at(a, i + 1, j) - at(a, i - 1, j)) * 0.5 * gain); e[k + c * 2 + 1] = q((at(a, i, j + 1) - at(a, i, j - 1)) * 0.5 * gain); }); }
  return [d, e].map((x) => { const t = new T.DataTexture(x, size, size, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; });
}
