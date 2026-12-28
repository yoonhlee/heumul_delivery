// 바다: 해가 비치는 남쪽 바닷가. 깊이에 따라 청록 → 짙은 파랑, 갯바위에 부서지는 거품, 잔물결 반짝임.
import * as T from '../../vendor/three.module.js';
import { U, COMMON } from './glsl.js';

// 위에서 내려다본 높이+색 지도. 물가 깊이, 거품, 절벽 반사에 같이 쓴다.
export const SHORE = { x0: -132, x1: 188, z0: -140, z1: 0 };
export function bakeShore(stage, meshes, box = SHORE) {
  const W = 2048, H = 896, r = stage.r, rt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, format: T.RGBAFormat, colorSpace: T.NoColorSpace, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  const S = box, cam = new T.OrthographicCamera(S.x0, S.x1, -S.z0, -S.z1, 1, 200); cam.position.set(0, 100, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const m = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: 'attribute vec3 color; attribute float mid; varying vec4 v; varying vec3 n; varying float vM; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); v = vec4(color, w.y); n = normal; vM = mid; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec4 v; varying vec3 n; varying float vM; void main(){ vec3 c = v.rgb; if (vM > 6.5 && vM < 8.5) c = mix(vec3(0.26, 0.22, 0.16), vec3(0.17, 0.22, 0.07), smoothstep(0.6, 0.85, n.y)); gl_FragColor = vec4(c, v.a); }' });
  const sc = new T.Scene(), keep = meshes.map((o) => o.parent); meshes.forEach((o) => sc.add(o)); sc.overrideMaterial = m;
  const cc = r.getClearColor(new T.Color()).clone(), ca = r.getClearAlpha(); r.setClearColor(0x000000, 0); r.setRenderTarget(rt); r.setClearColor(new T.Color(0, 0, 0), -4); r.clear(); r.render(sc, cam); r.setRenderTarget(null); r.setClearColor(cc, ca);
  meshes.forEach((o, i) => keep[i]?.add(o)); m.dispose();
  // 물가까지의 부드러운 거리 (크게 흐린 땅 가면)
  const FS = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const mk = () => new T.WebGLRenderTarget(W / 2, H / 2, { type: T.HalfFloatType, format: T.RGBAFormat, colorSpace: T.NoColorSpace, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  let a = mk(), b = mk();
  const pass = (frag, u, out) => { const q = new T.ShaderMaterial({ uniforms: u, vertexShader: FS, fragmentShader: frag, depthTest: false, depthWrite: false }); stage._fs(q, out); q.dispose(); };
  pass('varying vec2 vUv; uniform sampler2D t; void main(){ vec4 h = texture2D(t, vUv); float land = smoothstep(-0.3, 0.1, h.a); gl_FragColor = vec4(land, land, max(h.a, -4.0), 1.0); }', { t: { value: rt.texture } }, a);
  const blur = (n, rad, chan) => { for (let i = 0; i < n; i++) for (const d of [[1, 0], [0, 1]]) { pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec4 s = texture2D(t, vUv); vec4 c = vec4(0.0); float w = 0.0; for (int i = -6; i <= 6; i++) { float k = exp(-float(i * i) / 14.0); c += texture2D(t, vUv + d * float(i)) * k; w += k; } c /= w; gl_FragColor = vec4(${chan === 0 ? 'c.r, s.g, s.b, 1.0' : chan === 1 ? 's.r, c.g, s.b, 1.0' : 's.r, s.g, c.b, 1.0'}); }`, { t: { value: a.texture }, d: { value: new T.Vector2(d[0] * rad / (W / 2), d[1] * rad / (H / 2)) } }, b); [a, b] = [b, a]; } };
  blur(1, 0.6, 0); blur(2, 1.6, 1); blur(1, 0.8, 2);
  b.dispose(); stage.r.setRenderTarget(null);
  return { box, map: rt.texture, dist: a.texture, free() { rt.dispose(); a.dispose(); } };
}

// 타일되는 잔물결 기울기 텍스처. 바람 방향으로 쏠린 사인파를 잔뜩 더한다.
let WAVE = null; export const waveMap = () => (WAVE ||= waveTex());
function waveTex(size = 256) {
  let s = 777; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const W = []; for (let i = 0; i < 90; i++) { const k = 1.5 * Math.pow(24, Math.pow(rnd(), 0.8)), a = (rnd() + rnd() - 1) * 1.5; const kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k); if (!kx && !ky) continue; const q = Math.hypot(kx, ky); W.push([kx, ky, rnd() * 6.283, 1 / Math.pow(q, 1.25)]); }
  const h = new Float32Array(size * size), dx = new Float32Array(size * size), dy = new Float32Array(size * size); const TT = Math.PI * 2 / size;
  for (const [kx, ky, p, A] of W) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const t = (kx * i + ky * j) * TT + p, c = Math.cos(t), n = j * size + i; const sn = Math.sin(t), pk = Math.exp(sn * 1.1 - 1.1); h[n] += A * pk; const g = A * pk * 1.1 * c; dx[n] += g * kx; dy[n] += g * ky; }
  let m = 0, hm = 0, hx = -1e9; for (let i = 0; i < h.length; i++) { m += dx[i] * dx[i] + dy[i] * dy[i]; hm = Math.min(hm || 1e9, h[i]); hx = Math.max(hx, h[i]); } const rms = Math.sqrt(m / h.length);
  const d = new Uint8Array(size * size * 4); for (let i = 0; i < h.length; i++) { const a = dx[i] / rms * 0.2, b = dy[i] / rms * 0.2; d[i * 4] = 128 + Math.max(-1, Math.min(1, a)) * 127; d[i * 4 + 1] = 128 + Math.max(-1, Math.min(1, b)) * 127; d[i * 4 + 2] = (h[i] - hm) / (hx - hm) * 255; d[i * 4 + 3] = Math.min(255, (a * a + b * b) * 255 * 1.2); }
  const t = new T.DataTexture(d, size, size, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export function makeSea(shore, o = {}) {
  const S = shore.box || SHORE, uniforms = { ...U, uWave: { value: waveMap() }, uShore: { value: shore.map }, uDist: { value: shore.dist }, uBox: { value: new T.Vector4(S.x0, S.z0, 1 / (S.x1 - S.x0), 1 / (S.z1 - S.z0)) } };
  // 가운데가 촘촘한 부챗살 격자
  const p = [], ix = [], NR = 52, NA = 96, c = [24, -52]; for (let j = 0; j <= NR; j++) { const r = j === 0 ? 0 : 3 * Math.pow(1.128, j) - 2; for (let i = 0; i <= NA; i++) { const a = i / NA * Math.PI * 2; p.push(c[0] + Math.cos(a) * r, 0, c[1] + Math.sin(a) * r); } }
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  const m = new T.ShaderMaterial({ uniforms, defines: o.river ? { RIVER: 1 } : {}, side: T.DoubleSide, vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }',
    fragmentShader: COMMON + /* glsl */`
    varying vec3 vP; uniform sampler2D uWave, uShore, uDist, uMir; uniform mat4 uMirM; uniform float uMirOn; uniform vec4 uBox, uSplash[3];
    vec2 suv(vec2 p){ return vec2((p.x - uBox.x) * uBox.z, 1.0 - (p.y - uBox.y) * uBox.w); }
    vec3 wv(vec2 p, float s, vec2 v, float rot){ float c = cos(rot), n = sin(rot); mat2 R = mat2(c, n, -n, c); vec4 t = texture2D(uWave, R * p * s + v * uTime); return vec3((t.xy * 2.0 - 1.0) * R, t.w); }
    // 거품 무늬: 크기가 다른 거품 줄을 섞고 휘어서, 한 가지 그물로 보이지 않게 한다
    float web(vec2 q){ vec4 w = texture2D(uNoise, q * 0.05 + 0.13); q += (w.rg - 0.5) * 2.2; q += (texture2D(uNoise, q * 0.21).gg - 0.5) * vec2(0.22, -0.22); float n = smoothstep(0.42, 0.60, texture2D(uNoise, q * 0.043 + 0.5).r); float a = texture2D(uNoise, q * 0.115 + uTime * 0.0021).b, b = texture2D(uNoise, q * 0.34 - uTime * 0.0032).b, c = texture2D(uNoise, q * 0.93 + 0.7).b; return (1.0 - mix(a, b, 0.25 + 0.6 * n)) * 0.62 + (1.0 - mix(b, c, 0.6)) * 0.26 + texture2D(uNoise, q * 0.5).g * 0.14; }
    void main(){
      vec3 toE = uEye - vP; float L = length(toE); vec3 V = toE / L; vec2 p = vP.xz; vec2 uv = suv(p); float inB = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
      vec4 D = texture2D(uDist, uv); float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)); float k = inB * smoothstep(0.0, 0.05, edge);
      float shoreN = D.g * k; float depth = mix(9.0, clamp(-D.b, -1.0, 4.0) * 2.1, k); depth = max(depth, 0.0) + (1.0 - shoreN) * mix(0.0, 3.0, 1.0 - smoothstep(0.0, 0.35, shoreN));
      float deep = 1.0 - smoothstep(0.0, 0.06, shoreN);
#ifdef RIVER
      p.x -= uTime * 0.85; p.y += 0.5 * sin(vP.x * 0.12) - 0.25 * uTime * cos(vP.x * 0.07 + 0.5) * 0.28;
#endif
      // 큰 물결 + 잔물결 + 가장 작은 떨림
      vec3 a = wv(p, 0.021, vec2(0.006, 0.0045), 0.6), b = wv(p + 3.7, 0.067, vec2(-0.011, 0.013), -0.5), c = wv(p, 0.23, vec2(0.031, -0.022), 1.3), e = wv(p, 0.61, vec2(-0.05, 0.05), 2.4);
      float calm = mix(0.55, 1.0, deep);
#ifdef RIVER
      calm = 0.62;
#endif
 float gust = 0.6 + 0.8 * texture2D(uNoise, p * 0.0035 + uTime * 0.0012).r;
      vec2 sl = (a.xy * 0.36 + b.xy * 0.42 + c.xy * 0.34 * gust + e.xy * 0.22 * gust) * calm; float var = (a.z * 0.13 + b.z * 0.18 + c.z * 0.12 + e.z * 0.05) * calm * calm * gust;
      float fl = dot(sl, sl); float rough2 = clamp(0.0035 + max(var - fl, 0.0) * 0.42, 0.0035, 0.09);
      // 멀어질수록 물결 하나하나 대신 평균으로: 얼룩 없이 부드럽게 이어진다
      float farK = smoothstep(14.0, 95.0, L); rough2 = mix(rough2, rough2 + 0.022, farK); vec3 N = normalize(vec3(-sl.x, 1.0 / mix(0.58, 0.27, farK), -sl.y)); float nv = max(dot(N, V), 0.02);
      float nvF = max(mix(nv, V.y, 0.35 + 0.35 * farK), 0.02); float F = 0.02 + 0.98 * pow(1.0 - nvF, 5.0) / (1.0 + 14.0 * rough2);
      // 물속: 바닥 모래/돌이 물빛에 먹힌다
      float path = depth * (1.0 + 0.6 * (1.0 - V.y)); vec3 ab = exp(-vec3(0.62, 0.115, 0.095) * path);
      vec2 cp = p * 0.34 + sl * 0.5; float ca = texture2D(uNoise, cp + vec2(uTime * 0.021, uTime * 0.013)).b, cb = texture2D(uNoise, cp * 1.31 - vec2(uTime * 0.017, -uTime * 0.02) + 0.4).b; float cc = texture2D(uNoise, cp * 0.47 + 0.6 + uTime * 0.009).b; float cmix = smoothstep(0.40, 0.62, texture2D(uNoise, p * 0.037).r); float caus = pow(1.0 - mix(min(ca, cb), min(cb, cc), cmix), 3.0) * (0.35 + 0.9 * texture2D(uNoise, p * 0.09 - uTime * 0.01).r) * exp(-depth * 0.42);
      vec4 bn = texture2D(uNoise, p * 0.11); float rk = texture2D(uNoise, mat2(0.86, 0.5, -0.5, 0.86) * p * 0.023).r * 0.5 + texture2D(uNoise, mat2(0.6, -0.8, 0.8, 0.6) * p * 0.061 + 0.37).r * 0.34 + bn.r * 0.16; vec3 bed = mix(vec3(0.46, 0.41, 0.29), vec3(0.20, 0.20, 0.13), smoothstep(0.44, 0.60, rk)) * (0.75 + 0.5 * bn.g); bed *= 0.72 + caus * 2.0; float reef = smoothstep(0.46, 0.66, rk) * smoothstep(0.3, 1.6, depth) * exp(-depth * 0.10);
      vec3 scat = mix(vec3(0.008, 0.20, 0.215), vec3(0.006, 0.075, 0.145), smoothstep(1.2, 9.0, depth)); 
#ifdef RIVER
      scat = mix(vec3(0.235, 0.215, 0.115), vec3(0.052, 0.150, 0.108), smoothstep(0.3, 3.0, depth + (texture2D(uNoise, vec2(p.x * 0.010, vP.z * 0.035)).r - 0.5) * 3.2)); bed = bed.grb * vec3(1.5, 0.75, 0.55); ab = exp(-vec3(1.15, 0.80, 1.05) * path); // 흙탕물이 물가를 따라 풀린다
#endif
      float sunlit = 0.0; { vec2 w = sl * 2.2; for (int i = 0; i < 4; i++) { float a = float(i) * 1.571 + 0.4; sunlit += min(shadowS(vP + vec3(cos(a) * 0.75 + w.x, 0.0, sin(a) * 0.75 + w.y), vec3(0.0, 1.0, 0.0), 0.7, vec2(float(i) * 7.0, 3.0)), 1.0); } sunlit = mix(0.25 * sunlit, 1.0, 0.18); } // 물 위 그림자는 물결에 흩어져 가장자리가 무르다
      vec3 body = bed * ab * (0.55 + 0.75 * sunlit) + scat * (1.0 - ab) * (0.7 + 0.55 * sunlit);
      body *= 1.0 - 0.42 * reef; { vec2 sd2 = normalize(uSunDir.xz); float tilt = dot(a.xy * 0.45 + b.xy * 0.75 + c.xy * 0.55 * gust, sd2); body *= 1.0 + clamp(tilt * 0.85, -0.38, 0.62) * (1.0 - 0.7 * farK) * calm; } // 해 쪽으로 기운 물결은 밝고 반대쪽은 어둡다
      // 물결 등에 빛이 비쳐 초록이 도는 곳
      body += vec3(0.01, 0.10, 0.085) * max(0.0, sl.x * uSunDir.x + sl.y * uSunDir.z) * 1.1 * (1.0 - V.y) * calm;
      // 반사: 하늘, 그리고 물가의 절벽과 집
      vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.004; R = normalize(R); vec3 refl = skyRefl(R, clamp(sqrt(rough2) * 0.8 + 0.12, 0.0, 0.5)) * vec3(0.90, 0.98, 1.05);
      if (k > 0.0 && L < 170.0) { vec3 q = vP, lc = vec3(0.0); float st = 0.62, free = 1.0; for (int i = 0; i < 11; i++) { q += R * st; if (q.y > 24.0) break; vec4 h = textureLod(uShore, suv(q.xz), 0.0); float w = free * smoothstep(-0.35 * st, 0.65 * st, h.a - q.y); lc += h.rgb * w; free -= w; if (free < 0.03) break; st *= 1.36; } refl = refl * (1.0 - (1.0 - free) * 0.86 * k) + lc * (uAmbUp * 0.38 + uSunCol * 0.12) * 0.86 * k; } // 걸음마다 부드럽게 쌓는다: 점무늬가 생기지 않게 난수를 쓰지 않는다
      // 바다 위에 뜬 것(경주 코스)이 물결에 일그러져 비친다. 비스듬히 볼수록 세로로 길게 번진다
      if (uMirOn > 0.5 && abs(uMirY) < 0.01) { vec2 v2 = normalize(V.xz + 1e-4), dq = -sl * (1.5 + 0.03 * L), px[7]; float sp2 = (0.5 + 0.035 * L) * (0.6 + 0.8 * (1.0 - V.y)), w = 0.0; vec4 s = vec4(0.0); vec2 sz = vec2(textureSize(uMir, 0)); for (int i = 0; i < 7; i++) { float t = float(i) / 3.0 - 1.0; vec4 q = uMirM * vec4(vP.x + dq.x + v2.x * t * sp2, 0.0, vP.z + dq.y + v2.y * t * sp2, 1.0); px[i] = q.xy / q.w; } float lod = clamp(log2(length((px[6] - px[0]) * sz) / 6.0 + 0.5) + 0.4, 0.8, 4.0); // 견본 사이 간격만큼 뭉갠 그림을 읽어서 난수 없이도 끊기지 않는다
        for (int i = 0; i < 7; i++) { float t = float(i) / 3.0 - 1.0, g = exp(-t * t * 1.6); vec2 u = px[i]; if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) { vec4 c = textureLod(uMir, u, lod); s += vec4(min(c.rgb, vec3(4.0)), c.a) * g; } w += g; } s /= w; float ma = clamp(s.a, 0.0, 1.0) * (0.42 + 0.50 * (1.0 - V.y)); if (s.a > 0.003) { refl = mix(refl, s.rgb / s.a, ma); F += (1.0 - F) * 0.11 * ma; } }
      float a2 = rough2; vec3 H = normalize(V + uSunDir); float nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0); float nl = max(dot(N, uSunDir), 0.0); float Fs = 0.02 + 0.98 * pow(1.0 - vh, 5.0);
      float spec = Fs * D_GGX(a2, nh) * V_Smith(a2, nv, nl) * nl; 
      float sp = min(spec, 7.0);
#ifdef RIVER
      sp = min(spec, 2.2) * mix(0.75, 0.22, smoothstep(12.0, 55.0, L));
#endif
      vec3 col = body * (1.0 - F) + refl * F + uSunCol * sp * sunlit;
      // 물이 끝나는 곳: 얇아져서 젖은 땅이 비친다 (흰 종이띠로 끝나지 않게)
      vec4 LD = texture2D(uShore, uv); float film = k * smoothstep(0.34, 0.02, -LD.a + 0.10 * sin(uTime * 0.8 + p.x * 0.7 + p.y * 0.5) * 0.6); col = mix(col, LD.rgb * vec3(0.62, 0.56, 0.50) * (uAmbUp * 0.45 + uSunCol * 0.42 * sunlit) + refl * F * 0.6, film * 0.78);
      // 거품: 물가에서 밀려왔다 빠지는 띠
      float nz = texture2D(uNoise, p * 0.055 + 0.2).r, nz2 = texture2D(uNoise, p * 0.21 + vec2(uTime * 0.01, 0.0)).g; float ph = shoreN * 13.0 - uTime * 0.42 + nz * 5.0; float band = pow(0.5 + 0.5 * sin(ph), 5.0) * smoothstep(0.02, 0.12, shoreN) * (1.0 - smoothstep(0.40, 0.62, shoreN));
      float contact = smoothstep(0.27, 0.56, shoreN + (nz2 - 0.5) * 0.22 + 0.03 * sin(uTime * 0.9 + nz * 9.0)); float pat = L < 90.0 ? web(p + sl * 0.25) : 0.62;
      float cap = smoothstep(0.62, 0.9, a.z + b.z * 0.8 + c.z * 0.4) * deep * smoothstep(0.52, 0.72, gust * 0.7); float den = max(max(contact * (0.62 + 0.36 * smoothstep(0.45, 0.62, shoreN)), band * 0.52), cap * 0.40) * k; { float lee = smoothstep(16.0, 20.0, p.x) * (1.0 - smoothstep(37.0, 41.0, p.x)) * smoothstep(-39.0, -33.0, p.y); den *= 1.0 - 0.34 * lee; 
#ifdef RIVER
 den *= 0.34 + 0.55 * smoothstep(0.40, 0.62, shoreN); den = max(den, smoothstep(0.60, 0.74, texture2D(uNoise, vec2(p.x * 0.012, vP.z * 0.05)).r) * smoothstep(0.25, 0.45, shoreN) * 0.7 * k);
#endif
 den -= film * (0.10 + 0.95 * smoothstep(0.35, 0.68, texture2D(uNoise, p * 0.17 + 0.3).r + 0.12 * sin(uTime * 0.5 + p.x))); den = max(den, 0.0); }
      float aer = 0.0; for (int i = 0; i < 3; i++) if (uSplash[i].z < 9.0) { vec2 sd = vP.xz - uSplash[i].xy; float t = uSplash[i].z, R = (0.7 + 1.35 * pow(min(t, 6.0), 0.5)) * sqrt(uSplash[i].w), n0 = texture2D(uNoise, p * 0.13 + 0.1).r - 0.5, n1 = texture2D(uNoise, p * 0.31 + 0.6).r - 0.5; float r = length(sd) + n0 * 2.6 + n1 * 1.1; float disc = smoothstep(R, R * 0.30, r) * mix(0.74, 0.40, sat(t * 0.30)) * (0.80 + 0.55 * (texture2D(uNoise, p * 0.62 + vec2(t * 0.05, 0.2)).g - 0.35)); aer = max(aer, smoothstep(R * 1.15, 0.0, r) * smoothstep(7.0, 1.0, t)); float ring = exp(-pow((r - R * 1.25) / 0.30, 2.0)) * 0.55 * exp(-t * 0.7); den = max(den, max(disc, ring) * smoothstep(7.5, 2.0, t)); }
      { float bub = 0.55 + 0.75 * (texture2D(uNoise, p * 0.44 + 0.7).b - 0.2); col = mix(col, vec3(0.34, 0.80, 0.80) * (0.42 + 0.58 * sunlit), sat(aer * bub) * 0.72); } // 물속에 섞인 공기방울
      float fw = 0.10 + min(fwidth(pat) * 1.5, 0.3); float foam = smoothstep(1.0 - den - fw, 1.0 - den + fw + 0.06, pat) * smoothstep(0.03, 0.22, den);
      col = mix(col, mix(vec3(0.55, 0.68, 0.76), vec3(1.06, 1.10, 1.12), sunlit) * (0.90 + 0.22 * texture2D(uNoise, p * 0.9 + 0.4).g), sat(foam) * 0.93);
      { float f = 1.0 - exp(-pow(L * 0.0032, 1.35)); col = mix(col, horizonCol(-V) * vec3(0.86, 0.93, 1.0), f * 0.75); }
      // 수평선은 하늘에 녹는다
      // 먼바다에도 바람이 쓸고 간 길이 띠처럼 보인다
      { vec2 fp = vP.xz + uTime * vec2(0.5, 0.3); float ln = texture2D(uNoise, fp * vec2(0.0021, 0.0052)).r * 0.55 + texture2D(uNoise, fp.yx * vec2(0.0068, 0.0031) + 0.3).r * 0.30 + texture2D(uNoise, fp * 0.017).g * 0.15; ln = clamp((ln - 0.47) * 2.6, -0.5, 0.5) * (1.0 - smoothstep(420.0, 1300.0, L)); float f = smoothstep(170.0, 720.0, L); col = mix(col, seaFar(-V), f); col *= 1.0 + ln * mix(0.10, 0.17, f) * smoothstep(40.0, 130.0, L) * vec3(1.35, 1.0, 0.75); }
      gl_FragColor = vec4(col, 1.0);
    }` });
  const s = new T.Mesh(g, m); s.frustumCulled = false; s.name = 'sea'; s.renderOrder = 5; return s;
}
