import * as T from '../../vendor/three.module.js';
import { U, COMMON, CUTAWAY } from './glsl.js';

const mk = (o) => { const m = new T.ShaderMaterial({ ...o, uniforms: { ...U, ...(o.uniforms || {}) } }); return m; };

// ── 마을 (안 움직이는 것 전부) ──────────────────────────
export const STATIC_V = /* glsl */`
attribute vec3 color; attribute float mid; 
#ifdef BAKED
attribute vec4 bake; varying vec4 vB;
#endif
varying vec3 vP, vN, vC; varying float vM;
#ifdef FLAP
uniform float uTime; attribute vec2 flap;
#endif
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vC = color; vM = mid;
#ifdef FLAP
  float ph = flap.y; float k = flap.x; w.z += k * (sin(uTime * 2.1 + ph + w.y * 1.5) * 0.09 + sin(uTime * 3.7 + ph * 2.0 + w.x * 2.0) * 0.04 + 0.05); w.x += k * sin(uTime * 1.7 + ph) * 0.05; vN = normalize(vN + vec3(0.0, 0.0, 0.0) + k * vec3(sin(uTime * 2.1 + ph + w.y * 1.5) * 0.25, 0.0, 0.0));
#endif
#ifdef BAKED
  vB = bake * bake * 4.0;
#endif
  vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const STATIC_F = /* glsl */`
varying vec3 vP, vN, vC; varying float vM;
#ifdef BAKED
varying vec4 vB;
#endif
vec4 tex3(vec3 p, vec3 n, float s){ vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; vec4 r = vec4(0.0);
  if (w.x > 0.02) r += texture2D(uNoise, p.zy * s) * w.x; if (w.y > 0.02) r += texture2D(uNoise, p.xz * s) * w.y; if (w.z > 0.02) r += texture2D(uNoise, p.xy * s) * w.z; return r; }
// 요철: 잡음의 기울기(uGrad)를 세계 좌표 기울기로 바꿔 법선을 눕힌다
const float KR = 256.0 / 20.0 * 255.0 / 127.0, KG = 256.0 / 4.0 * 255.0 / 127.0;
vec4 gtex(vec2 uv){ return (texture2D(uGrad, uv) - 0.50196) * vec4(KR, KR, KG, KG); }
void tex3g(vec3 p, vec3 n, float s, out vec3 gr, out vec3 gg){ vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; gr = gg = vec3(0.0); vec4 t;
  if (w.x > 0.02) { t = gtex(p.zy * s) * w.x * s; gr += vec3(0.0, t.y, t.x); gg += vec3(0.0, t.w, t.z); } if (w.y > 0.02) { t = gtex(p.xz * s) * w.y * s; gr += vec3(t.x, 0.0, t.y); gg += vec3(t.z, 0.0, t.w); } if (w.z > 0.02) { t = gtex(p.xy * s) * w.z * s; gr += vec3(t.xy, 0.0); gg += vec3(t.zw, 0.0); } }
vec3 bump(vec3 N, vec3 g, float k){ g *= k; return normalize(N - (g - N * dot(g, N))); }
// 흙: 자잘한 알갱이와 박힌 잔돌. 풀밭과 바위 비탈이 같은 흙을 쓰므로 경계가 이어진다
vec3 soil(vec2 g, float lo1, out vec2 gd){ mat2 m1 = mat2(0.8, -0.6, 0.6, 0.8), m2 = mat2(0.6, 0.8, -0.8, 0.6); vec2 u1 = m1 * g * 1.35, u2 = m2 * g * 3.7; float a = texture2D(uNoise, g * 0.31 + 0.4).r, b = texture2D(uNoise, u1).g, c = texture2D(uNoise, u2).g, p = texture2D(uNoise, u1 * 0.8 + 0.17).b, pk = smoothstep(0.30, 0.44, p) * smoothstep(0.58, 0.74, a) * 0.8;
  gd = (gtex(u1).zw * 1.35) * m1 * 0.5 + (gtex(u2).zw * 3.7) * m2 * 0.34 + (gtex(u1 * 0.8 + 0.17).xy * 0.0); vec3 k = mix(vec3(0.33, 0.245, 0.155), vec3(0.47, 0.37, 0.25), smoothstep(0.3, 0.7, a * 0.6 + lo1 * 0.4)); k *= 0.62 + 0.42 * b + 0.34 * c; return mix(k, vec3(0.52, 0.47, 0.40) * (0.7 + 0.5 * c), pk * 0.75); }
//EXTRA_LIB
float dss(float a, float b, float x){ float t = clamp((x - a) / (b - a), 0.0, 1.0); return 6.0 * t * (1.0 - t) / (b - a); }
void main(){
  cutaway(vP, gl_FragCoord.xy);
#ifdef NEARF
  { float b = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); if (smoothstep(float(NEARF) - 0.9, float(NEARF), length(uEye - vP)) < b * 0.98 + 0.01) discard; } // 카메라 코앞의 줄과 기둥은 녹아 없어진다
#endif
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(uEye - vP); float dist = length(uEye - vP), fade = (1.0 - smoothstep(18.0, 60.0, dist)) * smoothstep(0.5, 3.0, dist);
  vec3 alb = vC; float rough = 0.82, f0 = 0.035, spec = 1.0; vec3 emit = vec3(0.0); float wrp = 0.0, mid = floor(vM + 0.5); float wallU = abs(N.x) > abs(N.z) ? vP.z : vP.x;
  vec4 lo = tex3(vP, N, 0.11), hi = tex3(vP, N, 0.9); vec3 Ng = N; if (vM > 7.02 && vM < 7.98) mid = 7.0 + step(0.5, vM - 7.0 + (lo.r - 0.5) * 1.5 + (hi.g - 0.5) * 0.7);
  vec3 gr = vec3(0.0), gg = vec3(0.0), wa = abs(N.x) > abs(N.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); if (fade > 0.0 && (mid < 3.5 || (mid > 4.5 && mid < 5.5) || (mid > 7.5 && mid < 8.5))) tex3g(vP, N, 0.9, gr, gg);
  if (mid < 0.5) { // 회벽
    float st = texture2D(uNoise, vec2(wallU * 0.21, vP.y * 0.018)).g; float dirt = smoothstep(0.52, 0.78, st) * (1.0 - abs(N.y));
    alb *= 0.93 + 0.14 * lo.r; alb = mix(alb, alb * vec3(0.80, 0.76, 0.70), dirt * 0.42); alb *= 0.97 + 0.06 * hi.g; N = bump(N, gg, 0.012 * fade); rough = 0.88;
  } else if (mid < 1.5) { // 콘크리트
    alb *= 0.84 + 0.28 * lo.r; alb *= 0.95 + 0.09 * hi.g; float st = texture2D(uNoise, vec2(wallU * 0.33, vP.y * 0.03)).g; alb = mix(alb, alb * 0.74, smoothstep(0.5, 0.75, st) * (1.0 - abs(N.y)) * 0.6); N = bump(N, gg * 0.5 + gr * 0.6, 0.009 * fade); rough = 0.9;
  } else if (mid < 2.5) { // 나무
    vec2 g = abs(N.y) > 0.6 ? vP.xz : vec2(wallU, vP.y).yx; float gn = texture2D(uNoise, g * vec2(0.35, 3.2)).g; alb *= 0.72 + 0.52 * gn; vec2 wg = gtex(g * vec2(0.35, 3.2)).zw * vec2(0.35, 3.2); N = bump(N, abs(Ng.y) > 0.6 ? vec3(wg.x, 0.0, wg.y) : vec3(0.0, wg.x, 0.0) + wa * wg.y, 0.007 * fade); rough = 0.7;
  } else if (mid < 3.5) { // 돌축대
    vec2 q = abs(N.y) > 0.6 ? vP.xz : vec2(wallU, vP.y * 1.25); vec4 c = texture2D(uNoise, q * 0.30); float e = smoothstep(0.03, 0.22, c.b); vec4 id = texture2D(uNoise, floor(q * 2.4) * 0.137 + 0.31);
    alb *= 0.72 + 0.42 * lo.r + 0.20 * (hi.g - 0.5); alb = mix(alb * vec3(0.52, 0.50, 0.47), alb, e); float ep = 0.012 + dist * 0.0015; vec2 ge = vec2(smoothstep(0.03, 0.22, texture2D(uNoise, (q + vec2(ep, 0.0)) * 0.30).b), smoothstep(0.03, 0.22, texture2D(uNoise, (q + vec2(0.0, ep)) * 0.30).b)) - e; ge /= ep; N = bump(N, (abs(Ng.y) > 0.6 ? vec3(ge.x, 0.0, ge.y) : wa * ge.x + vec3(0.0, ge.y * 1.25, 0.0)) * 0.7 + gg * 0.22, 0.045 * fade); rough = 0.92;
    float moss = smoothstep(0.55, 0.75, lo.r + N.y * 0.2) * 0.5; alb = mix(alb, vec3(0.20, 0.27, 0.10), moss * 0.55);
  } else if (mid < 4.5) { // 옥상 방수칠
    alb *= 0.80 + 0.34 * lo.r; float puddle = smoothstep(0.55, 0.72, texture2D(uNoise, vP.xz * 0.07).r); alb = mix(alb, alb * 0.80, puddle * 0.40); rough = mix(0.62, 0.30, puddle); vec2 rq = mat2(0.83, -0.56, 0.56, 0.83) * vP.xz; float wr = texture2D(uNoise, rq * 0.163 + 0.13).r * 0.62 + texture2D(uNoise, rq.yx * 0.437 + 0.57).r * 0.26 + texture2D(uNoise, vP.xz * 1.31).g * 0.12; alb = mix(alb, mix(alb * 1.35, vec3(0.50, 0.49, 0.45), 0.45), smoothstep(0.50, 0.76, wr) * 0.30); alb *= 0.95 + 0.08 * texture2D(uNoise, vec2(vP.x * 0.35, vP.z * 3.1)).g; /* 볕에 바랜 자리와 롤러 자국 */
  } else if (mid < 5.5) { // 시멘트 길
    alb *= 0.84 + 0.28 * lo.r; alb *= 0.92 + 0.15 * hi.g; if (abs(N.y) > 0.6) { vec2 j = abs(fract(vP.xz / 1.65 + 0.5) - 0.5) * 1.65; float ln = 1.0 - smoothstep(0.012, 0.03 + dist * 0.0012, min(j.x, j.y)); alb *= 1.0 - 0.34 * ln * fade; vec2 js = (fract(vP.xz / 1.65 + 0.5) - 0.5) * 1.65; float dl = dss(0.012, 0.03 + dist * 0.0012, min(j.x, j.y)); vec3 gl = j.x < j.y ? vec3(sign(js.x) * dl, 0.0, 0.0) : vec3(0.0, 0.0, sign(js.y) * dl); N = bump(N, gg * 0.6 + gr * 0.5 + gl * 0.35, 0.014 * fade);
      float cr = texture2D(uNoise, vP.xz * 0.19 + 0.37).b; alb *= 1.0 - 0.26 * (1.0 - smoothstep(0.0, 0.035, cr)) * smoothstep(0.5, 0.62, lo.r) * fade; } rough = 0.86;
  } else if (mid < 6.5) { // 골함석
    float w = sin(wallU * 26.0); alb *= 0.88 + 0.12 * w; alb = mix(alb, vec3(0.36, 0.19, 0.10), smoothstep(0.66, 0.84, lo.r) * 0.55); N = bump(N, wa * cos(wallU * 26.0) * 13.0, 0.03 * fade); rough = 0.48; f0 = 0.09;
  } else if (mid < 7.5) { // 풀밭 비탈
    float a = lo.r, b = texture2D(uNoise, vP.xz * 0.031).r; vec3 g1 = vec3(0.19, 0.27, 0.075), g2 = vec3(0.36, 0.40, 0.13), g3 = vec3(0.11, 0.18, 0.065); alb = mix(g1, g2, smoothstep(0.35, 0.68, a)); alb = mix(alb, g3, smoothstep(0.5, 0.68, b) * 0.7);
    vec2 gp = vP.xz; float t0 = texture2D(uNoise, gp * 0.47).g, t1 = texture2D(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * gp * vec2(1.7, 2.6)).g, t2 = texture2D(uNoise, mat2(0.6, 0.8, -0.8, 0.6) * gp * vec2(5.1, 3.4)).g; float bl = t0 * 0.3 + t1 * 0.42 + t2 * 0.38; float sand = smoothstep(2.3, 1.2, vP.y + (a - 0.5) * 1.6);
    alb *= mix(0.86, 0.34 + 1.22 * bl, fade); alb = mix(alb, alb * vec3(1.28, 1.12, 0.78), smoothstep(0.52, 0.72, t0) * 0.55); float dirt = smoothstep(0.80, 0.62, N.y + (a - 0.5) * 0.3); vec2 sg; vec3 so = soil(gp, a, sg); alb = mix(alb, so, dirt); { mat2 m1 = mat2(0.8, -0.6, 0.6, 0.8), m2 = mat2(0.6, 0.8, -0.8, 0.6); vec2 d0 = gtex(gp * 0.47).zw * 0.47, d1 = (gtex(m1 * gp * vec2(1.7, 2.6)).zw * vec2(1.7, 2.6)) * m1, d2 = (gtex(m2 * gp * vec2(5.1, 3.4)).zw * vec2(5.1, 3.4)) * m2; vec2 gd = d0 * 0.3 + d1 * 0.42 + d2 * 0.22; N = bump(N, mix(vec3(gd.x, 0.0, gd.y), vec3(sg.x, 0.0, sg.y), dirt), mix(0.045, 0.008, sand) * fade); } rough = 0.96;
    float wet = 1.0 - smoothstep(0.25, 1.15, vP.y); alb = mix(alb, vec3(0.56, 0.48, 0.37) * (0.80 + 0.16 * lo.g + 0.22 * (t2 - 0.5) + 0.12 * a), sand); alb *= 1.0 - 0.48 * wet; rough = mix(rough, 0.45, wet);
  } else if (mid < 8.5) { // 바위
    vec4 wp = tex3(vP, N, 0.017); vec3 wv = (wp.rgr - 0.5) * 2.4; vec4 r1 = tex3(vP * vec3(1.0, 1.6, 1.0) + wv, N, 0.16); float along = dot(vP.xz, normalize(vec2(-vN.z, vN.x) + 1e-4)); float str = texture2D(uNoise, vec2(along * 0.035, vP.y * 0.30 + wv.x * 0.3)).g, st2 = texture2D(uNoise, vec2(along * 0.21 + 0.3, vP.y * 0.62 + wv.y * 0.3)).g; float e = mix(1.0, smoothstep(0.0, 0.10, r1.b), smoothstep(0.50, 0.66, r1.r) * 0.8); alb *= 0.56 + 0.40 * lo.r + 0.36 * hi.r; float cl = smoothstep(0.56, 0.34, Ng.y); alb *= mix(0.98, 0.82 + 0.22 * str + 0.14 * st2, cl); alb = mix(alb, alb * vec3(1.16, 1.02, 0.84), smoothstep(0.45, 0.7, str) * 0.6 * cl); alb *= 0.80 + 0.20 * e; { vec3 a3, b3; tex3g(vP * vec3(1.0, 1.6, 1.0) + wv, N, 0.16, a3, b3); vec3 al = normalize(vec3(-vN.z, 0.0, vN.x) + 1e-4); vec2 s1 = gtex(vec2(along * 0.035, vP.y * 0.30 + wv.x * 0.3)).zw * vec2(0.035, 0.30), s2 = gtex(vec2(along * 0.21 + 0.3, vP.y * 0.62 + wv.y * 0.3)).zw * vec2(0.21, 0.62); N = bump(N, a3 * vec3(1.0, 1.6, 1.0) * 1.5 + (al * s1.x + vec3(0.0, s1.y, 0.0)) * 0.35 * cl + (al * s2.x + vec3(0.0, s2.y, 0.0)) * 0.4 * cl + gg * 0.16, 0.13 * fade * cl); if (cl < 1.0) { vec2 sg; vec3 so = soil(vP.xz, lo.r, sg); float sd = smoothstep(2.3, 1.2, vP.y + (lo.r - 0.5) * 1.6), t2 = texture2D(uNoise, mat2(0.6, 0.8, -0.8, 0.6) * vP.xz * vec2(5.1, 3.4)).g; so = mix(so, vec3(0.56, 0.48, 0.37) * (0.80 + 0.16 * lo.g + 0.22 * (t2 - 0.5) + 0.12 * lo.r), sd); sg *= 1.0 - 0.82 * sd; alb = mix(so, alb, cl); N = bump(N, vec3(sg.x, 0.0, sg.y), 0.045 * fade * (1.0 - cl)); } } rough = 0.9; float wet = mix(1.0 - smoothstep(0.25, 1.15, vP.y), 1.0 - smoothstep(0.3, 1.3, vP.y + (lo.r - 0.5)), cl); alb *= 1.0 - mix(0.48, 0.55, cl) * wet; rough = mix(rough, mix(0.45, 0.32, cl), wet); alb = mix(alb, vec3(0.20, 0.27, 0.10), smoothstep(0.72, 0.9, N.y + (lo.r - 0.5) * 0.5) * 0.55 * (1.0 - wet) * step(1.5, vP.y));
  } else if (mid < 9.5) { // 기와
    alb *= 0.76 + 0.45 * lo.r + 0.12 * hi.g; rough = 0.66;
  } else if (mid < 10.5) { // 유리창
    vec3 r = reflect(-V, N); float nv = sat(dot(N, V)); vec3 e = skyRefl(r, 0.08); float fr = 0.05 + 0.95 * pow(1.0 - nv, 5.0); alb *= 0.6; rough = 0.08; emit = e * (fr + 0.16); spec = 0.0;
    if (insideWh(vP) > 0.5) { vec3 d = -V; float az = atan(d.z, d.x), hl = -0.01 + 0.07 * texture2D(uNoise, vec2(az * 0.9, 0.3)).r + 0.03 * texture2D(uNoise, vec2(az * 6.0, 0.7)).g; vec3 sk = textureLod(uSky, skyUV(normalize(vec3(d.x, max(d.y, 0.02), d.z))), 1.0).rgb * 1.15; float dn = smoothstep(-0.02, -0.42, d.y), bk = texture2D(uNoise, vec2(az * 1.7, d.y * 1.5)).r; vec3 tr = uWinA * (0.8 + 0.6 * texture2D(uNoise, vec2(az * 14.0, d.y * 9.0)).g * (1.0 - dn)); tr = mix(tr, mix(uWinB, uWinC, smoothstep(0.36, 0.66, bk)), dn * 0.86); // 내려다보면 햇빛에 번진 마당
      emit = mix(sk, tr, smoothstep(0.012, -0.006, d.y - hl) * 0.9); float gl = fract((wallU * 0.8 + vP.y) * 0.42); emit += vec3(0.10) * smoothstep(0.0, 0.02, gl) * smoothstep(0.34, 0.32, gl); emit *= mix(0.25, 1.0, uIndoor); alb = vec3(0.0); } // 창고 안에서 내다본 바깥
  } else if (mid < 11.5) { rough = 0.5; alb *= 0.93 + 0.12 * lo.r; alb = mix(alb, alb * 0.6, smoothstep(0.70, 0.82, hi.r) * 0.35); f0 = 0.045; // 칠한 것
  } else if (mid < 12.5) { emit = alb * 2.2; alb *= 0.4; // 불 켜진 것
  } else if (mid < 13.5) { rough = 0.95; float we = texture2D(uNoise, vP.xy * vec2(7.0, 7.0)).g; alb *= 0.9 + 0.16 * we; // 천
  } else if (mid < 14.5) { // 창고 바닥
    alb *= 0.82 + 0.3 * lo.r; alb *= 0.95 + 0.1 * hi.g; rough = 0.34 + 0.35 * lo.r; vec2 j = abs(fract(vP.xz / 3.25 + 0.5) - 0.5) * 3.25; alb *= 1.0 - 0.3 * (1.0 - smoothstep(0.01, 0.028, min(j.x, j.y)));
  } else if (mid < 15.5) { alb *= 0.75 + 0.5 * hi.g; rough = 0.9; // 잎
  } else if (mid < 16.5) { // 위험 줄무늬
    float s = fract((abs(N.y) > 0.6 ? vP.x + vP.z : wallU + vP.y) * 1.55); float k = smoothstep(0.0, 0.03, s) * (1.0 - smoothstep(0.5, 0.53, s)); alb = mix(vec3(0.045, 0.045, 0.05), vec3(0.93, 0.60, 0.045), k); alb *= 0.82 + 0.25 * lo.r; alb = mix(alb, vec3(0.45, 0.43, 0.4), smoothstep(0.72, 0.84, hi.r) * 0.4); rough = 0.6; }
#ifdef EXTRA
  extraMat(mid, vP, Ng, V, dist, fade, lo, hi, wallU, N, alb, rough, f0, emit, spec, wrp);
#endif

  float ndl = dot(N, uSunDir), nl = wrp > 0.0 ? pow(sat((ndl + wrp) / (1.0 + wrp)), 1.0 + wrp) : sat(ndl); float shS = nl > 0.0 ? shadowS(vP, Ng, sat(dot(Ng, uSunDir)), gl_FragCoord.xy) : 0.0, shD = nl > 0.0 ? shadowD(vP, Ng, nl, gl_FragCoord.xy, 0.0) : 1.0, sh = min(shS, shD);
#ifdef TSH
  { vec2 d = vP.xz - uTBox.xy, a = d * uTBox.z + 0.5, b = d * uTBox.w + 0.5; float e = max(abs(a.x - 0.5), abs(a.y - 0.5)), m = mix(texture2D(uTSh, a).r, texture2D(uTSh, b).g, smoothstep(0.44, 0.49, e)); m *= smoothstep(0.5, 0.47, max(abs(b.x - 0.5), abs(b.y - 0.5))); shS *= 1.0 - 0.92 * m; sh *= 1.0 - 0.92 * m; }
#endif
#ifdef BAKED
  vec3 amb = vB.rgb * (1.0 + 0.0 * N.y); amb *= mix(0.86, 1.14, sat(dot(N, Ng) * 0.5 + 0.5 * N.y + 0.2)); float lamp = vB.a;
#else
  vec3 amb = hemi(N) * 0.9; float ins = insideWh(vP); amb *= 1.0 - 0.8 * ins; float lamp = ins * (0.35 + 0.65 * sat(N.y * 0.5 + 0.6));
#endif
  vec2 bo = blobs(vP, Ng); amb *= ssao() * bo.x; lamp *= mix(1.0, ssao(), 0.85) * bo.y * mix(1.0, bo.x, 0.6);
  amb += lamp * mix(vec3(1.05, 0.90, 0.70) * uIndoor * 1.25, goldAt(vP), uGold); amb += lvol(vP, N) * ssao() * bo.x * (1.0 - insideWh(vP));
  vec3 c = alb * (amb + uSunCol * nl * sh * 0.55); if (shD < 0.99) c += alb * uSunCol * nl * max(shS - sh, 0.0) * jellyLight(vP) * 0.42;
  if (spec > 0.0) { float nv = max(dot(N, V), 1e-3); c += sunSpec(N, V, rough, vec3(f0)) * uSunCol * sh; float oc = sat(dot(amb, vec3(0.45))); if (rough < 0.6) c += skyRefl(reflect(-V, N), rough) * envBRDF(vec3(f0), rough, nv) * oc; }
  c += emit * (mid > 11.5 && mid < 19.5 ? mix(0.25, 1.0, uIndoor) : 1.0);
  gl_FragColor = vec4(mix(fogged(c, vP), vec3(1.0, 0.95, 0.86), gRim), 1.0);
}`;

export function staticMaterial(o = {}) {
  const defines = { ...(o.def || {}) }; if (o.baked) defines.BAKED = 1; if (o.flap) defines.FLAP = 1; if (o.lib) defines.EXTRA = 1;
  return mk({ defines, uniforms: o.uniforms || {}, vertexShader: STATIC_V, fragmentShader: COMMON + CUTAWAY + (o.lib ? STATIC_F.replace('//EXTRA_LIB', o.lib) : STATIC_F), side: o.double ? T.DoubleSide : T.FrontSide, name: 'static' });
}

// ── 움직이는 것 공통 정점 셰이더 (뼈대 지원) ──────────────
const DYN_V = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute vec3 color; attribute float mid; varying vec3 vP, vN, vC, vO; varying float vM; 
#ifdef SHARD
attribute vec3 bind;
#endif
#ifdef FUR
attribute vec4 fur; varying vec3 vOn; varying vec2 vF; // fur = 빗질 방향(xyz), 털 길이(w)
#endif
#ifdef WOB
uniform mat3 uDef; uniform vec3 uDefO, uOff; uniform vec2 uBend; uniform float uRip, uRipT;
#endif
#if defined(USE_SKINNING) && defined(DQ)
// 이중 사원수로 살을 붙인다: 비틀려도 굵기가 줄지 않는다
vec4 m2q(mat4 m){ float t = m[0][0] + m[1][1] + m[2][2], s; if (t > 0.0) { s = sqrt(t + 1.0) * 2.0; return vec4((m[1][2] - m[2][1]) / s, (m[2][0] - m[0][2]) / s, (m[0][1] - m[1][0]) / s, 0.25 * s); }
  if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { s = sqrt(1.0 + m[0][0] - m[1][1] - m[2][2]) * 2.0; return vec4(0.25 * s, (m[1][0] + m[0][1]) / s, (m[2][0] + m[0][2]) / s, (m[1][2] - m[2][1]) / s); }
  if (m[1][1] > m[2][2]) { s = sqrt(1.0 + m[1][1] - m[0][0] - m[2][2]) * 2.0; return vec4((m[1][0] + m[0][1]) / s, 0.25 * s, (m[2][1] + m[1][2]) / s, (m[2][0] - m[0][2]) / s); }
  s = sqrt(1.0 + m[2][2] - m[0][0] - m[1][1]) * 2.0; return vec4((m[2][0] + m[0][2]) / s, (m[2][1] + m[1][2]) / s, 0.25 * s, (m[0][1] - m[1][0]) / s); }
vec4 qm(vec4 a, vec4 b){ return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
void dqAdd(float i, float w, inout vec4 r, inout vec4 d, vec4 ref){ if (w <= 0.0) return; mat4 m = getBoneMatrix(i); vec4 q = m2q(m); vec4 e = 0.5 * qm(vec4(m[3].xyz, 0.0), q); float s = dot(q, ref) < 0.0 ? -w : w; r += q * s; d += e * s; }
#endif
void main(){
  vec3 transformed = position; vec3 objectNormal = normal; vO = position; vC = color; vM = mid;
#ifdef FUR
  vec3 cmb = fur.xyz; vOn = normal; vF = vec2((float(gl_InstanceID) + 0.6) / float(FUR), fur.w);
#endif
#ifdef SHARD
  vO = bind;
#endif
#if defined(USE_SKINNING) && defined(DQ)
  { vec4 ref = m2q(getBoneMatrix(skinIndex.x)), r = vec4(0.0), d = vec4(0.0); dqAdd(skinIndex.x, skinWeight.x, r, d, ref); dqAdd(skinIndex.y, skinWeight.y, r, d, ref); dqAdd(skinIndex.z, skinWeight.z, r, d, ref); dqAdd(skinIndex.w, skinWeight.w, r, d, ref);
    float l = length(r); r /= l; d /= l; transformed += 2.0 * cross(r.xyz, cross(r.xyz, transformed) + r.w * transformed); transformed += 2.0 * (r.w * d.xyz - d.w * r.xyz + cross(r.xyz, d.xyz)); objectNormal += 2.0 * cross(r.xyz, cross(r.xyz, objectNormal) + r.w * objectNormal);
#ifdef FUR
    cmb += 2.0 * cross(r.xyz, cross(r.xyz, cmb) + r.w * cmb);
#endif
  }
#else
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
#endif
  vec4 w = modelMatrix * vec4(transformed, 1.0); vec3 n = normalize(mat3(modelMatrix) * objectNormal);
#ifdef WOB
  vec3 d = w.xyz - uDefO; w.xyz = uDefO + uDef * d; n = normalize(transpose(inverse(uDef)) * n);
  { float h = max(0.0, w.y - uDefO.y); w.xz += uBend * h * h; n.y -= dot(n.xz, uBend) * 2.0 * h; n = normalize(n); } // 밑동은 쟁반에 붙은 채 위로 갈수록 크게 휘청인다
  if (uRip > 0.001) { float a = sin(position.y * 5.0 - uRipT * 11.0) + 0.7 * sin(position.x * 6.0 + position.z * 5.0 + uRipT * 13.0); w.xyz += n * a * uRip; }
  w.xyz += uOff;
#endif
#ifdef FUR
  { vec3 cw = normalize(cmb + vec3(0.0, -0.45, 0.0)); cw = normalize(cw - n * dot(cw, n) * 0.7); w.xyz += (n * vF.x * (1.0 - 0.35 * vF.x) + cw * vF.x * vF.x * 0.95) * fur.w; }
#endif
  vP = w.xyz; vN = n; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const DEPTH_F = 'void main(){ gl_FragColor = vec4(1.0); }';

const AMB = /* glsl */`
// 희귀 조합 조명을 받는 물건: 제 색이 읽히게 은은히 채우고, 위쪽과 테두리만 금빛으로 친다
vec3 goldObj(vec3 p, vec3 n){ float m = smoothstep(2.9, 1.2, length(p.xz - uSpot.xz)), rim = pow(1.0 - sat(dot(n, normalize(uEye - p))), 3.0), up = sat(n.y * 0.5 + 0.5); return vec3(0.36, 0.33, 0.44) * mix(0.75, 1.15, m) + m * (vec3(1.55, 1.12, 0.56) * (0.16 + 0.62 * up * up) + vec3(2.6, 1.6, 0.42) * rim); }
vec3 ambAt(vec3 p, vec3 n){ float ins = insideWh(p); vec3 a = hemi(n) * mix(0.92, 0.26, ins); vec3 L0 = (0.42 + 0.58 * sat(n.y * 0.5 + 0.55)) * vec3(1.05, 0.90, 0.70) * uIndoor * 1.2; if (uGold > 0.001) L0 = mix(L0, goldObj(p, n), uGold); vec3 lv = lvol(p, n) * 1.25; { float lm = dot(lv, vec3(0.30, 0.55, 0.15)); lv *= 1.0 / (1.0 + max(0.0, lm - 0.30) * 1.5); } if (uLv > 0.5) { vec3 vd = normalize(uEye - p); lv += vec3(0.30, 0.27, 0.30) * (0.45 + 0.55 * sat(dot(n, vd))) + vec3(0.42, 0.34, 0.50) * pow(1.0 - sat(dot(n, vd)), 3.0) * sat(n.y + 0.5); } return a + ins * L0 + lv * (1.0 - ins); }
`;

// ── 젤리 몸 ─────────────────────────────────────────────
export function jellyMaterial(color, o = {}) {
  const uniforms = { uR: { value: o.arm ? 0.085 : 0.31 }, uCol: { value: new T.Color(color) }, uHit: { value: 0 }, uFace: { value: new T.Vector4(0, 0, 0, 1) }, uYaw: { value: 0 }, uDef: { value: new T.Matrix3() }, uDefO: { value: new T.Vector3() }, uOff: { value: new T.Vector3() }, uBend: { value: new T.Vector2() }, uRip: { value: 0 }, uRipT: { value: 0 } };
  const m = mk({ uniforms, defines: o.face ? { FACE: 1, WOB: 1 } : { WOB: 1 }, vertexShader: DYN_V, fragmentShader: COMMON + AMB + /* glsl */`
    varying vec3 vP, vN, vC, vO; varying float vM; uniform vec3 uCol; uniform float uHit, uYaw, uR, uPz, uJrOn; uniform vec4 uFace; uniform sampler2D uJr;
    float seg2(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * sat(dot(pa, ba) / dot(ba, ba))); }
    // 얼굴: 점 눈 두 개. 힘들면 > < , 놀라면 커지고 입이 벌어진다. 반환: x=검은 정도, y=눈빛
    vec3 face(vec3 q){ if (q.z < 0.05) return vec3(0.0); vec2 p = vec2(abs(q.x), q.y); float aa = fwidth(q.x) + fwidth(q.y) + 1e-5; float big = 1.0 + 0.32 * uFace.z; vec2 c = vec2(0.122, 1.245);
      float h = mix(0.056, 0.006, uFace.x) * big; vec2 e = (p - c) / vec2(0.036 * big, h); float dot_ = (length(e) - 1.0) * min(0.036, h);
      float sq = min(seg2(p, c + vec2(0.045, 0.036), c + vec2(-0.032, 0.0)), seg2(p, c + vec2(0.045, -0.036), c + vec2(-0.032, 0.0))) - 0.0125; float d = mix(dot_, sq, step(0.5, uFace.y));
      float k = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d); vec2 g = vec2(q.x, q.y) - vec2(sign(q.x) * c.x - 0.012, c.y + 0.024 * big); float gl = (1.0 - smoothstep(0.009 * big, 0.009 * big + aa, length(g))) * (1.0 - step(0.5, uFace.y)) * (1.0 - uFace.x);
      vec2 mo = (q.xy - vec2(0.0, 1.135)) / (vec2(0.03, 0.044) * max(uFace.z, 0.02)); float mk = (1.0 - smoothstep(1.0 - aa * 14.0, 1.0 + aa * 14.0, length(mo))) * smoothstep(0.1, 0.4, uFace.z); return vec3(max(k, mk), gl * k, 0.0); }
    void main(){
      vec3 N = normalize(vN), V = normalize(uEye - vP), Lc = uSunDir; float nv = sat(dot(N, V)), nl = dot(N, Lc);
      float sh = min(shadowS(vP, N, sat(nl), gl_FragCoord.xy), mix(1.0, shadowD(vP, N, sat(nl), gl_FragCoord.xy, 0.05), 0.75));
      // 젤리: 두꺼운 곳은 진하고 얇은 가장자리는 맑다. 빛은 몸속에서 꺾여 해의 반대쪽 아랫배에 맺힌다
      vec3 col = uCol, ab = -log(clamp(col, 0.02, 0.97)); vec3 rf = refract(-V, N, 0.735); float len = max(dot(-N, rf), 0.0);
      vec3 T1 = exp(-ab * (0.22 + 1.15 * len)), T2 = exp(-ab * 0.42);
      float wrap = sat((nl + 0.6) / 1.6); wrap *= wrap; vec3 amb = ambAt(vP, N);
      vec3 body = mix(T1, col, 0.42);
      // 렌즈처럼 뒤집혀 비치는 뒤 풍경: 얇은 가장자리일수록 맑고, 속은 뿌옇게 흐려진다
      vec3 bg = vec3(0.0); float clr = 0.0; if (uJrOn > 0.5) { vec3 vn = normalize((viewMatrix * vec4(N, 0.0)).xyz); float hr = uR * uPz * gl_FragCoord.w * 0.5; vec2 as = vec2(uRes.y / uRes.x, 1.0), uv = gl_FragCoord.xy / uRes - vn.xy * hr * 1.5 * as; float bl = hr * (0.10 + 0.16 * len), ld = clamp(log2(max(bl * uRes.y * 0.5, 1.0)), 0.0, 5.0);
        for (int i = 0; i < 6; i++) bg += min(textureLod(uJr, clamp(uv + PD[i] * bl * as, 0.003, 0.997), ld).rgb, vec3(3.0)); bg /= 6.0; clr = mix(0.78, 0.50, smoothstep(0.1, 0.9, len)); }
      vec3 c = body * (amb * 0.62 + uSunCol * wrap * mix(0.12, 0.36, sh)) * (1.0 - clr * 0.62) + bg * exp(-ab * (0.10 + 0.62 * len)) * clr;
      vec3 ex = normalize(rf + N * 0.35); c += T1 * (ambAt(vP + rf * 0.5, ex) * 0.34 + skyRefl(ex, 0.45) * 0.10) * (1.0 - clr * 0.8); // 뒤쪽에서 스며드는 빛
      float inner = pow(sat(dot(rf, Lc) * 0.5 + 0.5), 7.0), back = pow(sat(dot(-V, normalize(Lc + N * 0.32))), 3.0);
      float glow = pow(sat(-dot(N, normalize(Lc - V * 0.55))), 1.6); // 아랫배 빛
      c += T2 * uSunCol * (inner * 0.20 + back * 0.55 * (1.0 - nv * 0.6) + glow * 0.42 * nv) * mix(0.22, 1.0, sh);
      c += mix(col, vec3(1.0), 0.35) * pow(1.0 - nv, 2.6) * (amb * 0.30 + uSunCol * 0.10 * sh);
#ifdef FACE
      { float cy = cos(uYaw), sy = sin(uYaw); vec3 d = vec3(cy * rf.x - sy * rf.z, rf.y, sy * rf.x + cy * rf.z); float bb = 0.0, hl = 0.0; for (int i = 0; i < 3; i++) { vec3 q = (vO + d * (0.05 + 0.075 * float(i))) * 6.5 + float(i) * 7.3, id = floor(q), f = fract(q) - 0.5; vec3 h = fract(sin(vec3(dot(id, vec3(127.1, 311.7, 74.7)), dot(id, vec3(269.5, 183.3, 246.1)), dot(id, vec3(113.5, 271.9, 124.6)))) * 43758.5453); float rr = mix(0.05, 0.13, h.x) * step(0.62, h.z), l = length(f - (h - 0.5) * 0.6); float e = fwidth(q.x) + fwidth(q.y) + 0.004, m = (1.0 - smoothstep(rr - e, rr + e, l)) * step(0.001, rr) * (1.0 - 0.25 * float(i)); bb += m * smoothstep(rr * 0.35, rr, l); hl += m * (1.0 - smoothstep(rr * 0.2, rr * 0.5, length(f - (h - 0.5) * 0.6 - vec3(-0.35, 0.4, 0.0) * rr))); }
        bb *= smoothstep(0.25, 0.6, nv); c += T2 * (amb * 0.35 + uSunCol * 0.16 * mix(0.3, 1.0, sh)) * bb + hl * nv * 0.35 * (amb + uSunCol * 0.3 * sh); }
#endif
      vec3 r = reflect(-V, N); float ao = 0.35 + 0.65 * sat(N.y * 0.5 + 0.6);
      c += lampSpec(vP, N, V, 0.16, 0.045); c += skyRefl(r, 0.16) * envBRDF(vec3(0.042), 0.18, nv) * ao * mix(1.0, 0.4, insideWh(vP)); c += sunSpec(N, V, 0.21, vec3(0.045)) * uSunCol * sh * 1.1;
#ifdef FACE
      vec3 fc = face(vO); c = mix(c, vec3(0.018, 0.014, 0.016) + sunSpec(N, V, 0.12, vec3(0.05)) * uSunCol * sh + skyRefl(r, 0.1) * 0.03, fc.x); c = mix(c, vec3(1.35), fc.y);
#endif
      c = mix(c, vec3(1.6, 1.4, 1.2), uHit * 0.5);
      gl_FragColor = vec4(fogged(c, vP), 1.0);
    }` });
  m.userData.u = uniforms; m.userData.depth = mk({ defines: { WOB: 1 }, uniforms, side: T.DoubleSide, vertexShader: DYN_V, fragmentShader: DEPTH_F, colorWrite: false }); return m;
}

// 다른 것에 가려진 몸을 그 사람 색으로 비춰 준다. 먼저 그려진 것보다 뒤에 있는 부분만 그린다 (젤리 몸은 이보다 나중에 그린다).
// 몸·팔·모자가 한 덩어리로 보이게: 스텐실로 화소마다 한 번만 칠하고(line=false), 그 덩어리 바깥에만 테두리를 두른다(line=true)
export function ghostMaterial(jm, ref, line, hat) {
  const push = `w.xyz += normalize(cameraPosition - w.xyz) * 0.38;${line ? ' w.xyz += normalize(vN) * (0.008 + 0.0022 * distance(cameraPosition, w.xyz));' : ''} gl_Position = projectionMatrix * viewMatrix * w;`;
  const m = mk({ uniforms: jm.userData.u, side: line ? T.DoubleSide : T.FrontSide, defines: hat ? {} : { WOB: 1 }, vertexShader: DYN_V.replace('gl_Position = projectionMatrix * viewMatrix * w;', push), fragmentShader: COMMON + `varying vec3 vP, vN; uniform vec3 uCol; uniform float uGhost; void main(){ if (uGhost < 0.01) discard; gl_FragColor = ${line ? 'vec4(uCol * 0.35 + vec3(0.92), 0.92 * uGhost)' : 'vec4(uCol * 1.05 + 0.03, 0.62 * uGhost)'}; }` });
  m.depthFunc = T.GreaterDepth; m.depthWrite = false; m.blending = T.CustomBlending; m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneMinusSrcAlphaFactor; m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor;
  m.stencilWrite = true; m.stencilRef = ref; m.stencilFunc = T.NotEqualStencilFunc; m.stencilZPass = T.ReplaceStencilOp; return m;
}

// ── 배달 물건 ───────────────────────────────────────────
export const NSEED = 30;
// 물건마다 겉면 무늬. m = 거칠기 + 2×무늬 세기
const PAINT = /* glsl */`
#ifdef K_GIRAFFE
#define rough0 0.6
#endif
#ifdef K_SLOTH
#define rough0 0.92
#endif
#ifdef K_FISH
#define rough0 0.34
#endif
void paintKind(vec3 q, float m, vec3 N, inout vec3 alb, inout float rough){
#if defined(K_GIRAFFE) || defined(K_SLOTH) || defined(K_FISH)
  float mask = m > 1.0 ? sat((m - rough0) * 0.5) : 0.0; rough = rough0;
#endif
#ifdef K_GIRAFFE
  { // 그물무늬: 갈색 다각형 사이로 크림색 금
    float gs = mix(3.3, 4.7, smoothstep(1.35, 2.5, q.y)); vec3 p = vec3(q.x * gs, q.y * 2.75 + max(q.y - 1.75, 0.0) * 0.55, (q.z - 0.4) * gs); p += (texture2D(uNoise, q.yz * 0.35 + q.x * 0.21).rgb - 0.5) * 0.5; vec3 c = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0, id = 0.0; vec3 b1 = vec3(0.0);
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) { vec3 g = vec3(float(i), float(j), float(k)); vec3 h = hash33(c + g); vec3 r = g + 0.15 + 0.7 * h - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = h.x; } else if (d < d2) d2 = d; }
    float e = sqrt(d2) - sqrt(d1), w = fwidth(e) + 0.004; float k = smoothstep(0.13 - w, 0.13 + w, e) * smoothstep(0.35, 0.6, mask); vec3 br = mix(vec3(0.46, 0.195, 0.055), vec3(0.60, 0.29, 0.09), id); br *= 0.82 + 0.35 * smoothstep(0.12, 0.6, e); alb = mix(alb, br, k); alb *= 0.93 + 0.14 * texture2D(uNoise, q.xy * 5.0 + q.z).g; }
#endif
#ifdef K_SLOTH
  { float fz = texture2D(uNoise, vec2(q.x * 3.2 + q.z * 3.2, q.y * 0.55)).g, f2 = texture2D(uNoise, vec2(q.x * 9.0 - q.z * 8.0, q.y * 1.4)).g; float fur = fz * 0.6 + f2 * 0.4; vec3 a0 = alb * (0.62 + 0.8 * fur); a0 = mix(a0, a0 * vec3(0.86, 1.02, 0.72), smoothstep(0.45, 0.7, f2) * 0.5 * step(q.z, 0.1)); // 털 사이의 이끼
    { vec2 b = vec2(q.x, q.y - 1.06); float r = length(b / vec2(0.21, 0.27)) + (f2 - 0.5) * 0.5; float k = (1.0 - smoothstep(0.78, 1.05, r)) * step(q.z, -0.05); a0 = mix(a0, vec3(0.90, 0.53, 0.17) * (0.7 + 0.6 * fur), k); float sp = 1.0 - smoothstep(0.026, 0.05, abs(q.x + (f2 - 0.5) * 0.03)); a0 = mix(a0, vec3(0.10, 0.055, 0.03), sp * step(q.z, -0.05) * (1.0 - smoothstep(1.0, 1.25, r))); } // 등에 있는 주황 무늬와 검은 줄
    if (mask > 0.02) { // 창백한 얼굴 + 눈가 줄무늬 + 느긋한 미소
      vec2 p = vec2(abs(q.x), q.y); float dF = length((p - vec2(0.0, 1.71)) / vec2(0.335, 0.265)); float wob = (fur - 0.5) * 0.12; float fk = (1.0 - smoothstep(0.92 + wob, 1.0 + wob, dF)) * smoothstep(0.16, 0.26, q.z); vec3 cr = vec3(0.86, 0.72, 0.51) * (0.86 + 0.26 * fur); vec3 dk = vec3(0.17, 0.095, 0.055);
      vec2 e = p - vec2(0.175, 1.725); float ca = 0.88, sa = -0.47; e = vec2(ca * e.x - sa * e.y, sa * e.x + ca * e.y); float ey = length(e / vec2(0.155, 0.072)); float st = 1.0 - smoothstep(0.86, 1.0, ey + wob); cr = mix(cr, dk, st);
      cr = mix(cr, vec3(0.93, 0.82, 0.62), (1.0 - smoothstep(0.7, 1.0, length((p - vec2(0.0, 1.615)) / vec2(0.15, 0.10)))) * 0.7);
      vec2 s = q.xy - vec2(0.0, 1.70); float ar = abs(length(s) - 0.125); float sm = (1.0 - smoothstep(0.008, 0.013, ar)) * step(s.y, -0.06); cr = mix(cr, dk * 0.6, sm); alb = mix(a0, cr, fk); rough = mix(rough, 0.75, fk); } else alb = a0; }
#endif
#ifdef K_FISH
  { vec2 u = vec2(q.z * 7.6, atan(abs(q.x) * 1.05, q.y - 0.5) * 3.55); vec2 g = u; g.x += 0.5 * mod(floor(g.y), 2.0); float a = 0.0; vec2 f = fract(g) - vec2(0.5, 0.5); float r = length(vec2(f.x + 0.12, f.y) * vec2(1.0, 1.0)); float sc = smoothstep(0.32, 0.54, r) ; alb = mix(alb, alb * mix(vec3(1.18, 1.12, 1.05), vec3(0.60, 0.42, 0.40), sc), mask * 0.75); float fr = 0.5 + 0.5 * sin(atan(q.y - 0.52, -q.z - 0.55) * 46.0); float fin = max(max(smoothstep(0.455, 0.52, abs(q.x)) * step(q.z, 0.62), smoothstep(0.99, 1.07, q.y)), smoothstep(-0.92, -1.12, q.z)); if (fin > 0.0) { float ry = q.z < -0.9 ? sin(atan(q.y - 0.52, -q.z - 0.62) * 34.0) : q.y > 0.95 ? sin((q.z + (q.y - 1.0) * 0.55) * 58.0) : sin(atan(q.z - 0.44, abs(q.x) - 0.30) * 30.0); float tip = q.z < -0.9 ? smoothstep(-1.15, -1.6, q.z) : q.y > 0.95 ? smoothstep(1.0, 1.3, q.y) : smoothstep(0.44, 0.78, length(vec2(abs(q.x) - 0.30, q.z - 0.44)) + 0.1); vec3 fc = mix(vec3(0.95, 0.20, 0.05), vec3(1.0, 0.66, 0.30), tip); fc *= 0.72 + 0.40 * smoothstep(-0.6, 0.5, ry); alb = mix(alb, fc, fin); } float gill = abs(length((q.zy - vec2(0.42, 0.52)) * vec2(1.0, 0.72)) - 0.27); if (q.z > 0.5) alb *= 1.0 - 0.45 * (1.0 - smoothstep(0.006, 0.022, gill)); rough = mix(rough, 0.24, mask); }
#endif
#ifdef K_CAKE
  { float g = texture2D(uNoise, q.xz * 2.2 + q.y).g; alb *= 0.95 + 0.1 * g; }
#endif
}
`;
export function cargoMaterial(o = {}) {
  const uniforms = o.u || {
    uDef: { value: new T.Matrix3() }, uDefO: { value: new T.Vector3() }, uOff: { value: new T.Vector3() }, uBend: { value: new T.Vector2() }, uRip: { value: 0 }, uRipT: { value: 0 },
    uSeed: { value: Array.from({ length: NSEED }, () => new T.Vector3(0, -99, 0)) }, uCrack: { value: 0 }, uGone: { value: new Float32Array(NSEED) },
    uWet: { value: 0 }, uGlow: { value: 0 }, uTint: { value: new T.Color(1, 1, 1) }, uIron: { value: 0 }, uFrag: { value: 0 }, uPuff: { value: 0 }, uJel: { value: 0 }, uFlash: { value: 0 }, uFlashP: { value: new T.Vector3() }, uInner: { value: new T.Color(o.inner || '#f4efe6') },
  };
  const m = mk({ defines: { WOB: 1, DQ: 1, NS: NSEED, PUFF: o.fur ? '0.16' : '0.55', ...(o.kind ? { ['K_' + o.kind]: 1 } : {}), ...(o.shard ? { SHARD: 1 } : {}), ...(o.fur ? { FUR: o.fur, FURF: (o.furF || 46).toFixed(1) } : {}), ...(o.eye ? { EYE: 1 } : {}) }, uniforms, side: T.DoubleSide, vertexShader: DYN_V, fragmentShader: COMMON + AMB + PAINT + /* glsl */`
    varying vec3 vP, vN, vC, vO; varying float vM; uniform vec3 uSeed[NS]; uniform float uGone[NS]; uniform float uCrack, uWet, uGlow, uIron, uFrag, uPuff, uJel, uFlash; uniform vec3 uTint, uFlashP, uInner;
    float h2(float a, float b){ return fract(sin(min(a, b) * 12.99 + max(a, b) * 78.23) * 4375.85); }
#ifdef FUR
    varying vec3 vOn; varying vec2 vF;
#endif
    void main(){
#ifdef FUR
      float fa = 1.0, fh = vF.x; vec3 fr3; { if (vF.y < 0.006) discard; vec3 cl = texture2D(uNoise, vO.xy * 1.1 + vO.z * 0.7).rgb - 0.5; vec3 p = vO * FURF + cl * fh * 5.0, ce = floor(p), f = fract(p) - 0.5; fr3 = hash33(ce); f -= (fr3 - 0.5) * 0.5; vec3 on = normalize(vOn); f -= on * dot(f, on); float sh = 0.35 + 0.65 * fract(fr3.x * 7.31 + fr3.y), r = 0.62 * (1.0 - smoothstep(0.25, 1.0, fh / sh)) + 0.10, d = length(f); fa = clamp((r - d) / max(fwidth(d), 0.02) + 0.5, 0.0, 1.0) * step(fh, sh); if (fa < 0.4) discard; }
#endif
      vec3 N = normalize(vN), V = normalize(uEye - vP); bool backf = !gl_FrontFacing; if (backf) N = -N;
      bool inner = vM < -0.01; vec3 alb = vC * uTint; float f0 = 0.04; float rough = inner ? 0.7 : vM;
      if (!inner) paintKind(vO, vM, N, alb, rough);
#ifdef FUR
      if (backf) { backf = false; } alb *= mix(0.42, 1.28, fh) * (0.82 + 0.36 * fr3.z); N = normalize(N + (fr3 - 0.5) * 0.75); rough = 0.78;
#endif
      float line = 0.0, dark = 0.0;
      if (uCrack > 0.001 && !inner) {
        vec3 p = vO + (texture2D(uNoise, vO.xy * 0.55 + vO.z * 0.4).rgb - 0.5) * 0.16; float d1 = 1e9, d2 = 1e9; int a = 0, b = 0;
        for (int i = 0; i < NS; i++) { vec3 q = p - uSeed[i]; float d = dot(q, q); if (d < d1) { d2 = d1; b = a; d1 = d; a = i; } else if (d < d2) { d2 = d; b = i; } }
        if (uGone[a] > 0.5) discard;
        float e = (d2 - d1) / (2.0 * max(length(uSeed[a] - uSeed[b]), 1e-3)); float hh = h2(float(a), float(b));
        float on = smoothstep(hh * 0.92, hh * 0.92 + 0.10, uCrack); float wd = mix(0.004, 0.016, uCrack) * on; float aa = fwidth(e) + 1e-4;
        line = on * (1.0 - smoothstep(wd, wd + aa * 1.4, e)); dark = on * (1.0 - smoothstep(wd, wd + 0.05, e)) * 0.35;
      }
      if (backf) { alb = uInner * 0.8; rough = 0.8; }
      // 출렁: 푸딩처럼 속이 비친다
      float nv = sat(dot(N, V)), ndl = dot(N, uSunDir), nl = sat(ndl);
      float sh = min(shadowS(vP, N, nl, gl_FragCoord.xy), nl > 0.0 ? shadowD(vP, N, nl, gl_FragCoord.xy, 0.03) : 1.0);
      rough = mix(rough, 0.10, uWet); f0 = mix(f0, 0.055, uWet); alb = mix(alb, alb * alb * 0.82 + alb * 0.1, uWet * 0.55);
      if (uIron > 0.0) { float l = dot(alb, vec3(0.3, 0.6, 0.1)); vec3 ir = mix(vec3(0.17, 0.175, 0.19), vec3(0.36, 0.36, 0.38), l) * (0.8 + 0.4 * texture2D(uNoise, vO.xy * 0.6).r); alb = mix(alb, ir, uIron * 0.62); f0 = mix(f0, 0.34, uIron * 0.6); rough = mix(rough, 0.46, uIron * 0.8); }
      rough = mix(rough, 0.14, uFrag * 0.75);
      vec3 amb = ambAt(vP, N); float wrap = mix(nl, pow(sat((ndl + 0.5) / 1.5), 2.0), uJel);
      vec3 c = alb * (1.0 - f0) * (amb + uSunCol * wrap * mix(sh, mix(0.35, 1.0, sh), uJel) * 0.55);
      if (uJel > 0.0) { float back = pow(sat(dot(-V, normalize(uSunDir + N * 0.35))), 3.0); vec3 rf = refract(-V, N, 0.74); c += alb * uSunCol * uJel * (back * 0.5 + 0.22 * pow(sat(dot(rf, uSunDir) * 0.5 + 0.5), 5.0)) * mix(0.3, 1.0, sh); rough = mix(rough, 0.16, uJel); }
      float ao = 0.35 + 0.65 * sat(N.y * 0.5 + 0.62);
      c += skyRefl(reflect(-V, N), rough) * envBRDF(vec3(f0), rough, nv) * ao * mix(1.0, 0.45, insideWh(vP)) * (backf ? 0.2 : 1.0); c += sunSpec(N, V, max(rough, 0.09), vec3(f0)) * uSunCol * sh;
      if (!backf) c += lampSpec(vP, N, V, max(rough, 0.12), f0);
      if (uPuff > 0.0) c += pow(1.0 - nv, 2.5) * vec3(0.55, 0.78, 1.0) * uPuff * PUFF;
      c = mix(c, c * 0.55, dark); c = mix(c, vec3(0.035, 0.026, 0.022), line * (backf ? 0.5 : 0.94));
      c += vec3(1.5, 1.2, 0.9) * uFlash * exp(-dot(vP - uFlashP, vP - uFlashP) * 3.0);
      c += vec3(1.0, 0.72, 0.2) * uGlow * (pow(1.0 - nv, 2.0) * 1.4 + 0.08);
      gl_FragColor = vec4(fogged(c, vP), 1.0);
#ifdef FUR
      gl_FragColor.a = fa;
#endif
    }` }); if (o.fur) { m.side = T.FrontSide; m.alphaToCoverage = !!o.msaa; }
  m.userData.u = uniforms;
  m.userData.depth = mk({ defines: { WOB: 1, DQ: 1 }, uniforms, side: T.DoubleSide, vertexShader: DYN_V, fragmentShader: DEPTH_F, colorWrite: false });
  return m;
}

// 유리: 뒤 장면을 꺾어서 비춘다
export function glassMaterial(refrTex) {
  const uniforms = { uRefr: { value: refrTex }, uDef: { value: new T.Matrix3() }, uDefO: { value: new T.Vector3() }, uOff: { value: new T.Vector3() }, uBend: { value: new T.Vector2() }, uRip: { value: 0 }, uRipT: { value: 0 }, uSeed: { value: Array.from({ length: NSEED }, () => new T.Vector3(0, -99, 0)) }, uCrack: { value: 0 }, uGone: { value: new Float32Array(NSEED) },
    uWet: { value: 0 }, uGlow: { value: 0 }, uTint: { value: new T.Color(1, 1, 1) }, uIron: { value: 0 }, uFrag: { value: 0 }, uPuff: { value: 0 }, uJel: { value: 0 }, uFlash: { value: 0 }, uFlashP: { value: new T.Vector3() } };
  const m = mk({ defines: { WOB: 1, NS: NSEED }, uniforms, side: T.DoubleSide, transparent: true, depthWrite: true, vertexShader: DYN_V, fragmentShader: COMMON + AMB + /* glsl */`
    varying vec3 vP, vN, vC, vO; varying float vM; uniform sampler2D uRefr; uniform vec3 uSeed[NS]; uniform float uGone[NS]; uniform float uCrack, uWet, uGlow, uIron, uFrag, uPuff, uJel, uFlash; uniform vec3 uTint, uFlashP;
    float h2(float a, float b){ return fract(sin(min(a, b) * 12.99 + max(a, b) * 78.23) * 4375.85); }
    void main(){
      vec3 N = normalize(vN), V = normalize(uEye - vP); if (dot(N, V) < 0.0) N = -N; float nv = sat(dot(N, V)); float line = 0.0, frost = 0.0;
      if (uCrack > 0.001) {
        vec3 p = vO + (texture2D(uNoise, vO.xy * 0.55 + vO.z * 0.4).rgb - 0.5) * 0.16; float d1 = 1e9, d2 = 1e9; int a = 0, b = 0;
        for (int i = 0; i < NS; i++) { vec3 q = p - uSeed[i]; float d = dot(q, q); if (d < d1) { d2 = d1; b = a; d1 = d; a = i; } else if (d < d2) { d2 = d; b = i; } }
        if (uGone[a] > 0.5) discard; float e = (d2 - d1) / (2.0 * max(length(uSeed[a] - uSeed[b]), 1e-3)); float hh = h2(float(a), float(b)); float on = smoothstep(hh * 0.92, hh * 0.92 + 0.10, uCrack);
        float wd = mix(0.004, 0.013, uCrack); line = on * (1.0 - smoothstep(wd, wd + fwidth(e) * 1.4 + 1e-4, e)); frost = on * (1.0 - smoothstep(wd, wd + 0.10, e)) * 0.5;
      }
      vec2 suv = gl_FragCoord.xy / uRes; vec3 vn = normalize((viewMatrix * vec4(N, 0.0)).xyz); float ed = pow(1.0 - nv, 1.6);
      vec2 off = -vn.xy * (0.012 + 0.075 * ed) * vec2(uRes.y / uRes.x, 1.0); vec3 bg = textureLod(uRefr, clamp(suv + off, 0.002, 0.998), uFrag * 1.0 + frost * 3.0 + uJel * 1.6).rgb;
      vec3 tint = mix(vec3(0.86, 0.955, 0.955), vec3(0.10, 0.36, 0.40), pow(1.0 - nv, 2.0)) * uTint; // 두꺼운 가장자리는 물빛으로 짙어진다
      tint = mix(tint, tint * vec3(0.45, 0.46, 0.5), uIron * 0.8); tint = mix(tint, vec3(0.98, 0.62, 0.70) * (0.6 + 0.4 * nv), uJel * 0.75);
      float sh = shadowS(vP, N, 0.7, gl_FragCoord.xy); float fr = 0.045 + 0.955 * pow(1.0 - nv, 4.4); float rough = mix(0.05, 0.02, uWet);
      vec3 c = bg * tint * (1.0 - fr * 0.85); vec3 r = reflect(-V, N); float ins = insideWh(vP); c += skyRefl(r, 0.04) * fr * mix(0.95, 0.35, ins) * mix(1.0, 0.38, smoothstep(0.35, 0.0, nv)); c += sunSpec(N, V, 0.13, vec3(0.06)) * uSunCol * sh * 1.2;
      // 창틀 모양 반사 한 줄기: 유리라는 걸 읽게 해 준다
      float win = smoothstep(0.86, 0.90, dot(r, normalize(vec3(-0.45, 0.62, 0.64)))); c += win * vec3(0.75, 0.82, 0.92) * 0.55 * mix(1.0, 0.5, ins);
      // 밤거리: 양옆 네온이 유리 가장자리와 배에 세로줄로 맺힌다 (어두운 데서도 유리의 모양이 읽힌다)
      if (uLv > 0.5) { float o = 1.0 - ins, L = exp(-pow((vn.x + 0.66) / 0.055, 2.0)), Rr = exp(-pow((vn.x - 0.58) / 0.075, 2.0)), up = smoothstep(-0.75, 0.1, vn.y); vec3 cA = vec3(1.0, 0.34, 0.78), cB = vec3(0.30, 0.86, 1.0); c += o * up * (cA * L * 0.62 + cB * Rr * 0.46); c += o * pow(1.0 - nv, 2.6) * mix(cA, cB, smoothstep(-0.5, 0.5, vn.x)) * 0.55; }
      { float lip = smoothstep(2.115, 2.125, vO.y); vec3 gd = vec3(0.95, 0.60, 0.16); vec3 gc = gd * (ambAt(vP, N) * 0.55 + uSunCol * 0.10 * sh * sat(dot(N, uSunDir))) + gd * skyRefl(r, 0.2) * 0.65 + sunSpec(N, V, 0.2, gd) * uSunCol * sh; c = mix(c, gc, lip * (1.0 - uFrag * 0.4)); } // 금테
      c = mix(c, ambAt(vP, N) * 0.9 + uSunCol * 0.12 * sh, frost * 0.5); c = mix(c, vec3(1.35, 1.42, 1.45) * (0.45 + 0.4 * sh), line * 0.9);
      if (uPuff > 0.0) c += pow(1.0 - nv, 2.5) * vec3(0.55, 0.78, 1.0) * uPuff * 0.45; c += vec3(1.0, 0.72, 0.2) * uGlow * (pow(1.0 - nv, 2.0) * 1.2 + 0.05);
      c += vec3(1.5, 1.2, 0.9) * uFlash * exp(-dot(vP - uFlashP, vP - uFlashP) * 3.0) * 0.5;
      gl_FragColor = vec4(fogged(c, vP), 1.0);
    }` });
  m.userData.u = uniforms; m.userData.depth = mk({ defines: { WOB: 1, DQ: 1 }, uniforms, side: T.DoubleSide, vertexShader: DYN_V, fragmentShader: DEPTH_F, colorWrite: false });
  return m;
}

// 단순한 움직이는 소품 (발판, 대문, 조각, 문짝)
export function propMaterial(o = {}) {
  const uniforms = { uAdd: { value: new T.Color(0, 0, 0) }, uFade: { value: 1 }, uMap: { value: o.map || null }, uUV: { value: new T.Vector4(1, 1, 0, 0) }, uLit: { value: o.lit ?? 0 } };
  const m = mk({ uniforms, side: o.double ? T.DoubleSide : T.FrontSide, transparent: !!o.transparent, depthWrite: !o.transparent, polygonOffset: !!o.decal, polygonOffsetFactor: -2, polygonOffsetUnits: -2, defines: { ...(o.wood ? { WOOD: 1 } : {}), ...(o.rope ? { ROPE: 1 } : {}), ...(o.map ? { MAP: 1 } : {}), ...(o.haz ? { HAZ: 1 } : {}), ...(o.def || {}) }, vertexShader: 'varying vec2 vU;\n' + DYN_V.replace('void main(){', 'void main(){ vU = uv;').replace('#include <skinning_pars_vertex>', o.inst ? 'attribute vec3 icol;' : '#include <skinning_pars_vertex>').replace('vec4 w = modelMatrix * vec4(transformed, 1.0); vec3 n = normalize(mat3(modelMatrix) * objectNormal);', o.inst ? 'mat4 mm = modelMatrix * instanceMatrix; vU.y *= length(instanceMatrix[1].xyz); vec4 w = mm * vec4(transformed, 1.0); vec3 n = normalize(mat3(mm) * objectNormal); vC *= icol;' : 'vec4 w = modelMatrix * vec4(transformed, 1.0); vec3 n = normalize(mat3(modelMatrix) * objectNormal);'), fragmentShader: COMMON + AMB + CUTAWAY + (o.lib || '') + /* glsl */`
    varying vec3 vP, vN, vC, vO; varying float vM; varying vec2 vU; uniform vec3 uAdd; uniform float uFade, uLit; uniform sampler2D uMap; uniform vec4 uUV;
    void main(){ float alpha = uFade; if (uMirPass > 0.5 && vP.y < uMirY + 0.03) discard;
#ifdef NEARF
  { float b = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); if (uMirPass < 0.5 && smoothstep(float(NEARF) - 0.9, float(NEARF), length(uEye - vP)) < b * 0.98 + 0.01) discard; }
#endif
#ifdef DITHER
    { float b = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); if (uFade < b * 0.98 + 0.01) discard; alpha = 1.0; }
#endif
    vec3 N = normalize(vN), V = normalize(uEye - vP); if (!gl_FrontFacing) N = -N; vec3 alb = vC; float rough = vM, f0 = 0.04, em = 0.0; if (rough > 9.0) { em = rough - 9.0; rough = 0.5; }
    vec3 F0 = vec3(f0);
#ifdef METAL
      if (rough < 0.0) { rough = -rough; F0 = alb; alb *= 0.04; } // 음수 거칠기 = 금속
#endif
#ifdef NET
      { // 그물 천: 실 굵기만큼 가리고, 비스듬히 볼수록 촘촘해 보인다. 멀어서 실이 안 보이면 평균 농도로 흐린다
        vec2 g = vU * float(NET), w = max(fwidth(g), vec2(1e-4)), d = abs(fract(g) - 0.5), t = vec2(0.13), k = clamp((d - (0.5 - t) + w * 0.5) / w, 0.0, 1.0); k = mix(k, t * 2.0, smoothstep(0.35, 0.9, w)); float cv = 1.0 - (1.0 - k.x) * (1.0 - k.y), nv0 = max(abs(dot(N, V)), 0.16); cv = 1.0 - pow(1.0 - cv * 0.93, 1.0 / nv0); alpha *= cv; if (alpha < 0.01) discard; }
#endif
#ifdef WEB
      { // 나일론 띠: 가장자리 두 줄과 촘촘한 골
        float e = abs(vU.x - 0.5) * 2.0, aa = fwidth(vU.x) * 2.0 + 1e-4; alb = mix(alb, vec3(0.045, 0.045, 0.05), smoothstep(0.60 - aa, 0.60 + aa, e) * (1.0 - smoothstep(0.80 - aa, 0.80 + aa, e))); float s = vU.y * 95.0, kk = 1.0 - smoothstep(0.25, 0.8, fwidth(s)); alb *= 1.0 - 0.24 * kk * (0.5 + 0.5 * sin(s * 6.2832)); }
#endif
#ifdef STRAW
      { // 땋은 밀짚 끈을 빙빙 꿰맨 결. vU.y = 몇 번째 줄인지. 멀어지면 골이 사라져 어른거리지 않는다
        float q = fract(vU.y), row = floor(vU.y), R = length(vO.xz - vec2(0.0, 0.02)), k = 1.0 - smoothstep(0.16, 0.52, fwidth(vU.y)), st = vU.x * max(8.0, floor(R * 260.0)), dr = mod(row, 2.0) * 2.0 - 1.0, w = abs(fract(st + q * 0.9 * dr) * 2.0 - 1.0), kw = k * (1.0 - smoothstep(0.2, 0.7, fwidth(st))), pr = sqrt(max(0.0, 4.0 * q * (1.0 - q)));
        float nz = texture2D(uNoise, vec2(vU.x * 5.0, row * 0.137)).g; alb *= mix(0.84, 0.50 + 0.52 * pr, k) * mix(1.0, 0.74 + 0.42 * smoothstep(0.05, 0.6, w), kw) * (0.80 + 0.42 * nz);
        vec3 dx = dFdx(vP), dy = dFdy(vP), t = dx * dFdx(vU.y) + dy * dFdy(vU.y); t = normalize(t + 1e-9); N = normalize(N + t * (q * 2.0 - 1.0) * 0.62 * k); }
#endif
#ifdef FILM
      { float nv0 = abs(dot(N, V)); alpha *= mix(0.92, 0.42, smoothstep(0.1, 0.95, nv0)); }
#endif
#ifdef OSNOW
      snowObj(vO, N, V, alb, rough);
#endif
#ifdef OROCK
      rockObj(vO, N, alb, rough);
#endif
#ifdef MAP
      vec4 tx = texture2D(uMap, vU * uUV.xy + uUV.zw); alb *= pow(tx.rgb, vec3(2.2)); alpha *= tx.a; if (alpha < 0.01) discard;
#endif
#ifdef HAZ
      if (rough > 1.5) { rough = 0.55; float hs = fract((vO.y + vO.x) * 1.9); float hk = smoothstep(0.0, 0.03, hs) * (1.0 - smoothstep(0.5, 0.53, hs)); alb = mix(vec3(0.045, 0.045, 0.05), vec3(0.93, 0.60, 0.045), hk); }
#endif
#ifdef WOOD
      float gr = texture2D(uNoise, vec2(vO.x * 3.4, vO.z * 0.33) + vO.y).g; float g2 = texture2D(uNoise, vec2(vO.x * 0.8, vO.z * 0.12)).r; alb *= 0.55 + 0.62 * gr + 0.3 * (g2 - 0.5);
#endif
#ifdef ROPE
      { // 세 가닥을 꼰 밧줄
        float s = vU.x * 3.0 + vU.y * 9.0, k = 1.0 - smoothstep(0.25, 0.8, fwidth(vU.y * 9.0)), q = fract(s) * 2.0 - 1.0, fb = texture2D(uNoise, vec2(s * 0.9, vU.y * 1.3 - vU.x * 2.0)).g; vec3 dx = dFdx(vP), dy = dFdy(vP), t = dx * dFdx(vU.y) + dy * dFdy(vU.y); t = normalize(t + 1e-9);
        alb *= mix(0.86, (0.42 + 0.66 * sqrt(max(0.0, 1.0 - q * q))) * (0.78 + 0.44 * fb), k); alb *= 0.86 + 0.28 * texture2D(uNoise, vP.xz * 0.35).r; N = normalize(N + t * q * 0.75 * k); }
#endif
      float nl = sat(dot(N, uSunDir)), nv = max(dot(N, V), 1e-3); float sh = nl > 0.0 ? min(shadowS(vP, N, nl, gl_FragCoord.xy), shadowD(vP, N, nl, gl_FragCoord.xy, 0.02)) : 0.0;
      vec3 c = alb * (ambAt(vP, N) * ssao() * blobs(vP, N).x + uSunCol * nl * (sh * 0.55 + (1.0 - sh) * step(uJA[0].y - 1.6, vP.y) * jellyLight(vP) * 0.30)) + sunSpec(N, V, max(rough, 0.09), F0) * uSunCol * sh;
#ifdef METAL
      if (F0.r > 0.05) { vec3 R = reflect(-V, N); vec3 en = mix(skyRefl(R, rough), ambAt(vP + R, R) * 0.85, insideWh(vP)) * mix(0.35, 1.0, sat(R.y * 0.6 + 0.6)); float lo = sat(0.35 - R.y * 1.4) * step(abs(F0.r - F0.b), 0.16); /* 바닥을 비추는 은색은 바닥색에 물들지 않게 색을 덜고 밝힌다: 갈색 땅에서도 은은 은으로 보인다 */ en = mix(en, vec3(dot(en, vec3(0.25, 0.6, 0.15))) * vec3(1.42, 1.50, 1.60) + ambAt(vP, vec3(0.0, 1.0, 0.0)).g * 0.10, 0.72 * lo); { float az = atan(R.x, R.z) * 3.0 + R.y * 5.0 + 0.6, st = 0.5 + 0.5 * sin(az); en *= 1.0 + lo * (1.15 * smoothstep(0.55, 0.98, st) - 0.22 * smoothstep(0.45, 0.0, st)); } /* 창고 형광등이 비친 듯한 빛줄기 */ c += en * envBRDF(F0, rough, nv) * ssao(); c += lampSpec(vP, N, V, max(rough, 0.12), 1.0) * F0; } else
#endif
      if (rough < 0.6) c += skyRefl(reflect(-V, N), rough) * envBRDF(F0, rough, nv) * (0.35 + 0.65 * sat(N.y * 0.5 + 0.6));
      gl_FragColor = vec4(fogged(c + lvSpec(vP, N, V, max(rough, 0.2)) + uAdd + alb * (uLit + em * 3.0), vP), alpha); }` });
  m.userData.u = uniforms; return m;
}
export { mk, DYN_V, AMB };
