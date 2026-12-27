// 렌더러: 그림자 두 장(마을 한 번, 움직이는 것 매 프레임), 하늘 굽기, HDR → 번짐 → 색 보정
import * as T from '../../vendor/three.module.js';
import { U, COMMON, makeNoise } from './glsl.js';
import { SKY_BAKE } from './sky.js';

const tri = () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); return g; };
const FSQ_V = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Stage {
  constructor(canvas, o = {}) {
    this.canvas = canvas; this.o = o;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!o.preserve });
    r.outputColorSpace = T.LinearSRGBColorSpace; r.toneMapping = T.NoToneMapping; r.autoClear = false; r.info.autoReset = false;
    this.scene = new T.Scene(); this.scene.matrixWorldAutoUpdate = true;
    this.cam = new T.PerspectiveCamera(42, 1, 0.15, 900);
    this.quad = new T.Mesh(tri()); this.quad.frustumCulled = false; this.qs = new T.Scene(); this.qs.add(this.quad); this.qc = new T.Camera();
    [U.uNoise.value, U.uGrad.value] = makeNoise();
    this.scale = 1; this.grade = { flash: 0, vig: 1, sat: 1, dark: 0, gold: 0 };
    this._shadows(); this._post();
  }

  // ── 그림자 ──
  _depthRT(n) {
    const rt = new T.WebGLRenderTarget(n, n, { depthBuffer: true, colorSpace: T.NoColorSpace, format: T.RedFormat, type: T.UnsignedByteType, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    const d = new T.DepthTexture(n, n, T.UnsignedIntType); d.compareFunction = T.LessEqualCompare; d.minFilter = d.magFilter = T.LinearFilter; rt.depthTexture = d; return rt;
  }
  _shadows() {
    const nS = this.o.staticShadow || 4096, nD = 1536;
    this.rtS = this._depthRT(nS); this.rtD = this._depthRT(nD);
    U.uShS.value = this.rtS.depthTexture; U.uShD.value = this.rtD.depthTexture; U.uShSTexel.value = 1 / nS; U.uShDTexel.value = 1 / nD;
    this.camS = new T.OrthographicCamera(-72, 72, 58, -58, 1, 260); this.camD = new T.OrthographicCamera(-11, 11, 11, -11, 1, 90);
    this.depthMat = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide });
  }
  // 움직이는 그림자가 덮는 넓이: 협동은 좁고 선명하게, 경주는 넓게
  dynShadow(r = 11, n = 1536) { const c = this.camD; c.left = c.bottom = -r; c.right = c.top = r; if (this.rtD.width !== n) { this.rtD.depthTexture.dispose(); this.rtD.dispose(); this.rtD = this._depthRT(n); U.uShD.value = this.rtD.depthTexture; U.uShDTexel.value = 1 / n; } }
  _aim(cam, target, dist, U_, snap) {
    cam.position.copy(target).addScaledVector(U.uSunDir.value, dist); cam.up.set(0, 1, 0); cam.lookAt(target); cam.updateMatrixWorld();
    if (snap) { // 그림자가 기어가지 않게 텍셀 격자에 맞춘다
      const px = (cam.right - cam.left) * snap, q = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), w = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      const a = cam.position.dot(q), b = cam.position.dot(w); cam.position.addScaledVector(q, Math.round(a / px) * px - a).addScaledVector(w, Math.round(b / px) * px - b); cam.updateMatrixWorld();
    }
    cam.updateProjectionMatrix(); U_.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert());
  }
  _shadowPass(list, cam, rt) {
    const r = this.r, saved = [], sc = this._ss ||= new T.Scene(); void sc;
    const vis = []; this.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) vis.push([o, o.visible, o.material]); });
    const S = new Set(list);
    for (const [o] of vis) { if (S.has(o)) { o.material = o.userData.depthMat || this.depthMat; } else o.visible = o.children.length ? o.visible : false; }
    // 자식 있는 메쉬는 안 보이는 재질로
    for (const [o] of vis) if (!S.has(o) && o.visible) { o.material = this._nullMat ||= new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }); }
    r.setRenderTarget(rt); r.clear(true, true, false); r.render(this.scene, cam); r.setRenderTarget(null);
    for (const [o, v, m] of vis) { o.visible = v; o.material = m; } void saved;
  }
  bakeStaticShadow(list, c = [20, 6, -20], h = [72, 58]) { const k = this.camS; k.left = -h[0]; k.right = h[0]; k.top = h[1]; k.bottom = -h[1]; this._aim(k, new T.Vector3(...c), 130, U.uShSM, 0); this.scene.updateMatrixWorld(true); this._shadowPass(list, this.camS, this.rtS); }

  // ── 하늘 ──
  bakeSky(k) { // k: 맵마다 다른 하늘 색 (theme.js)
    const r = this.r, rt = this.skyRT ||= new T.WebGLRenderTarget(2048, 768, { type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping });
    const c = (a) => ({ value: new T.Vector3(...a) }), m = new T.ShaderMaterial({ uniforms: { uSunDir: U.uSunDir, uNoise: U.uNoise, sZen: c(k.zen), sMid: c(k.mid), sHor: c(k.hor), sWarm: c(k.warm), sGlow: c(k.glow), sCSun: c(k.cSun), sCLo: c(k.cLo), sCHi: c(k.cHi), sCov: { value: new T.Vector4(...k.cov, 0, 0) }, sCi: { value: new T.Vector4(...k.ci) }, sNight: { value: k.night ? 1 : 0 } }, vertexShader: FSQ_V, fragmentShader: SKY_BAKE, depthTest: false, depthWrite: false });
    this.quad.material = m; r.setRenderTarget(rt);
    // 약한 그래픽카드가 멈추지 않게 조각내서 굽는다
    const n = 8; r.setScissorTest(true); rt.scissorTest = true;
    for (let i = 0; i < n; i++) { rt.scissor.set(2048 / n * i, 0, 2048 / n, 768); r.setRenderTarget(rt); r.render(this.qs, this.qc); r.getContext().flush(); }
    r.setScissorTest(false); rt.scissorTest = false; r.setRenderTarget(null);
    U.uSky.value = rt.texture; U.uSkyMip.value = 7; m.dispose();
  }

  // ── 후처리 ──
  _post() {
    const O = { type: T.HalfFloatType, format: T.RGBAFormat, colorSpace: T.NoColorSpace, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    this.rt = new T.WebGLRenderTarget(4, 4, { ...O, samples: this.o.msaa ?? 4, depthBuffer: true });
    this.bl = Array.from({ length: 5 }, () => new T.WebGLRenderTarget(4, 4, { ...O, depthBuffer: false }));
    this.refr = new T.WebGLRenderTarget(4, 4, { ...O, depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    this.jr = this.refr.clone(); for (const t of [this.refr, this.jr]) { t.depthBuffer = true; t.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType); } U.uJr.value = this.jr.texture; this.fancy = this.o.fancy ?? true; this.furN = this.fancy ? 16 : 10;
    const sm = (f, u) => new T.ShaderMaterial({ uniforms: u, vertexShader: FSQ_V, fragmentShader: f, depthTest: false, depthWrite: false });
    // 구석 그늘(SSAO): 반 크기 깊이로 셈하고 깊이를 보며 흐린다
    const A = { type: T.UnsignedByteType, format: T.RGBAFormat, colorSpace: T.NoColorSpace, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }; this.ao = [new T.WebGLRenderTarget(4, 4, A), new T.WebGLRenderTarget(4, 4, A)]; U.uAo.value = this.ao[0].texture;
    const LIN = 'uniform highp sampler2D d; uniform vec4 pr; float lin(vec2 u){ return pr.z / (pr.w - texture2D(d, u).r); }'; // 카메라에서 잰 깊이(m)
    this.mAo = sm(`varying vec2 vUv; ${LIN} uniform vec2 px; vec3 P(vec2 u){ float z = lin(u); return vec3((u * 2.0 - 1.0) * z * pr.xy, -z); }
      void main(){ vec3 p = P(vUv); float z = -p.z; if (z > 90.0) { gl_FragColor = vec4(1.0); return; }
        vec3 a = P(vUv + vec2(px.x, 0.0)) - p, b = p - P(vUv - vec2(px.x, 0.0)), c = P(vUv + vec2(0.0, px.y)) - p, e = p - P(vUv - vec2(0.0, px.y)); vec3 dx = abs(a.z) < abs(b.z) ? a : b, dy = abs(c.z) < abs(e.z) ? c : e, n = normalize(cross(dx, dy));
        float R = 0.55, rs = clamp(R / (z * pr.y * 2.0), 2.0 * px.y, 0.16), j = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) * 6.2831, o = 0.0; const int N = 14;
        for (int i = 0; i < N; i++) { float f = (float(i) + 0.5) / float(N), g = j + float(i) * 2.39996; vec2 u = vUv + vec2(cos(g), sin(g)) * rs * f * vec2(pr.y / pr.x, 1.0); vec3 v = P(u) - p; float l = length(v); o += max(0.0, dot(v, n) - 0.012 - 0.0022 * z) / (l + 1e-3) * smoothstep(R * 1.5, R * 0.5, l); }
        float k = 1.0 - 1.9 * o / float(N); gl_FragColor = vec4(vec3(mix(clamp(k, 0.0, 1.0), 1.0, smoothstep(45.0, 90.0, z))), 1.0); }`, { d: { value: null }, pr: { value: new T.Vector4() }, px: { value: new T.Vector2() } });
    this.mAoB = sm(`varying vec2 vUv; ${LIN} uniform sampler2D t; uniform vec2 px; void main(){ float z = lin(vUv), s = 0.0, w = 0.0; for (int i = -3; i <= 3; i++) { vec2 u = vUv + px * float(i) * 1.25; float k = exp(-float(i * i) * 0.13) * exp(-abs(lin(u) - z) * 9.0 / (0.3 + 0.12 * z)); s += texture2D(t, u).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.0); }`, { d: { value: null }, t: { value: null }, pr: { value: new T.Vector4() }, px: { value: new T.Vector2() } });
    this.mDown = sm(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float thr; void main(){ vec3 c = vec3(0.0); 
      c += texture2D(t, vUv).rgb * 4.0; c += texture2D(t, vUv + px * vec2(1.0, 1.0)).rgb; c += texture2D(t, vUv + px * vec2(-1.0, 1.0)).rgb; c += texture2D(t, vUv + px * vec2(1.0, -1.0)).rgb; c += texture2D(t, vUv + px * vec2(-1.0, -1.0)).rgb; c /= 8.0;
      if (thr > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(thr, thr * 2.4, l); c = min(c, vec3(12.0)); } gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, px: { value: new T.Vector2() }, thr: { value: 0 } });
    this.mUp = sm(`varying vec2 vUv; uniform sampler2D t, b; uniform vec2 px; void main(){ vec3 c = texture2D(t, vUv).rgb * 4.0;
      c += texture2D(t, vUv + px * vec2(1.0, 0.0)).rgb * 2.0; c += texture2D(t, vUv - px * vec2(1.0, 0.0)).rgb * 2.0; c += texture2D(t, vUv + px * vec2(0.0, 1.0)).rgb * 2.0; c += texture2D(t, vUv - px * vec2(0.0, 1.0)).rgb * 2.0;
      c += texture2D(t, vUv + px).rgb + texture2D(t, vUv - px).rgb + texture2D(t, vUv + px * vec2(1.0, -1.0)).rgb + texture2D(t, vUv + px * vec2(-1.0, 1.0)).rgb; gl_FragColor = vec4(c / 16.0 + texture2D(b, vUv).rgb, 1.0); }`, { t: { value: null }, b: { value: null }, px: { value: new T.Vector2() } });
    this.mOut = sm(`varying vec2 vUv; uniform sampler2D t, b; uniform float flash, vig, satu, dark, uTime, gold, expo, blm; uniform vec2 res;
      vec3 neutral(vec3 c){ float s0 = 0.8 - 0.04, d = 0.15; float x = min(c.r, min(c.g, c.b)); float o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < s0) return c; float dd = 1.0 - s0; float np = 1.0 - dd * dd / (p + dd - s0); c *= np / p; float g = 1.0 - 1.0 / (d * (p - np) + 1.0); return mix(c, vec3(np), g); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec3 c = texture2D(t, vUv).rgb; vec3 bl = texture2D(b, vUv).rgb; c += bl * blm;
        c *= expo; c = neutral(c);
        vec3 s = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        float l = dot(s, vec3(0.3, 0.59, 0.11)); s = mix(vec3(l), s, satu); s = mix(s, s * s * (3.0 - 2.0 * s), 0.22);
        vec2 q = vUv - 0.5; q.x *= mix(1.0, res.x / res.y, 0.4); float v = smoothstep(0.35, 1.05, length(q)); s *= 1.0 - 0.26 * v * vig; s *= 1.0 - dark; s = mix(s, vec3(1.0, 0.97, 0.9), flash);
        s += (h(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0; gl_FragColor = vec4(s, 1.0); }`,
    { t: { value: null }, b: { value: null }, flash: { value: 0 }, vig: { value: 1 }, satu: { value: 1.06 }, dark: { value: 0 }, gold: { value: 0 }, expo: { value: 0.86 }, blm: { value: 0.13 }, uTime: U.uTime, res: { value: new T.Vector2(1, 1) } });
  }
  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr; const s = dpr * this.scale, W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
    this.r.setPixelRatio(1); this.r.setSize(Math.round(w * dpr), Math.round(h * dpr), false); this.rt.setSize(W, H); let a = W, b = H; for (const t of this.bl) { a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); t.setSize(a, b); }
    this.refr.setSize(Math.max(1, W >> 1), Math.max(1, H >> 1)); this.jr.setSize(Math.max(1, W >> 1), Math.max(1, H >> 1)); this.ao.forEach((t) => t.setSize(Math.max(1, W >> 1), Math.max(1, H >> 1))); U.uRes.value.set(W, H); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.mOut.uniforms.res.value.set(W, H);
  }
  _fs(mat, rt) { this.quad.material = mat; this.r.setRenderTarget(rt); this.r.render(this.qs, this.qc); }

  _ao(src) {
    const c = this.cam, n = c.near, f = c.far, e = c.projectionMatrix.elements, w = this.ao[0].width, h = this.ao[0].height; for (const m of [this.mAo, this.mAoB]) { m.uniforms.d.value = src.depthTexture; m.uniforms.pr.value.set(1 / e[0], 1 / e[5], n * f / (f - n), f / (f - n)); }
    this.mAo.uniforms.px.value.set(1 / w, 1 / h); this._fs(this.mAo, this.ao[0]); const b = this.mAoB.uniforms; b.t.value = this.ao[0].texture; b.px.value.set(1 / w, 0); this._fs(this.mAoB, this.ao[1]); b.t.value = this.ao[1].texture; b.px.value.set(0, 1 / h); this._fs(this.mAoB, this.ao[0]); U.uAoOn.value = 1;
  }
  // 젖은 바닥 거울: 바닥 아래에서 거꾸로 올려다본 장면을 반 크기로 한 번 더 그린다
  _mirror() {
    const r = this.r, m = this.mirror, rt = this.rtM ||= new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, format: T.RGBAFormat, colorSpace: T.NoColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: true }), W = Math.max(1, this.rt.width >> 1), H = Math.max(1, this.rt.height >> 1); if (rt.width !== W || rt.height !== H) rt.setSize(W, H);
    const c = this.cam, k = this.camM ||= new T.PerspectiveCamera(), P = c.position, f = new T.Vector3(0, 0, -1).applyQuaternion(c.quaternion), u = new T.Vector3(0, 1, 0).applyQuaternion(c.quaternion);
    k.position.set(P.x, 2 * m.y - P.y, P.z); k.up.set(u.x, -u.y, u.z); k.lookAt(P.x + f.x, 2 * m.y - (P.y + f.y), P.z + f.z); k.updateMatrixWorld(); k.matrixWorldInverse.copy(k.matrixWorld).invert(); k.projectionMatrix.copy(c.projectionMatrix); k.projectionMatrixInverse.copy(c.projectionMatrixInverse); k.layers.set(m.layer || 0); if (m.layer) { this._cc ||= new T.Color(); r.getClearColor(this._cc); this._ca = r.getClearAlpha(); r.setClearColor(0x000000, 0); } /* layer: 물에 비칠 것만 따로 고른다. 빈 곳은 투명 */
    U.uMirM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(k.projectionMatrix).multiply(k.matrixWorldInverse);
    // 바닥 아래쪽은 셰이더에서 버린다 (비스듬한 앞면 자르기는 깊이 정밀도를 망가뜨려 간판 앞뒤판이 깜빡였다)
    const res = U.uRes.value.clone(), cut = U.uCut.value, hid = (m.hide || []).map((o) => { const v = o.visible; o.visible = false; return [o, v]; }); U.uRes.value.set(W, H); U.uEye.value.copy(k.position); U.uCut.value = 0; U.uMirOn.value = 0; U.uMirPass.value = 1; U.uMirY.value = m.y; U.uMir.value = null; r.setRenderTarget(rt); r.clear(); r.render(this.scene, k); r.setRenderTarget(null); if (m.layer) r.setClearColor(this._cc, this._ca);
    for (const [o, v] of hid) o.visible = v; U.uRes.value.copy(res); U.uEye.value.copy(P); U.uCut.value = cut; U.uMir.value = rt.texture; U.uMirPass.value = 0; U.uMirY.value = m.y; U.uMirOn.value = m.on ?? 1;
  }
  render(dynCasters, focus, refractors, jelly) {
    const r = this.r; r.info.reset(); U.uGhost.value = 0; U.uEye.value.copy(this.cam.position); this.scene.updateMatrixWorld();
    this.scene.matrixWorldAutoUpdate = false;
    this._aim(this.camD, focus, 45, U.uShDM, U.uShDTexel.value); this._shadowPass(dynCasters, this.camD, this.rtD);
    // 투명한 것 뒤의 풍경을 반 크기로 먼저 그린다. 젤리는 젤리 없는 풍경을, 유리는 젤리까지 있는 풍경을 비춘다.
    const glass = refractors?.length ? refractors : null, jel = this.fancy && jelly?.length ? jelly : null; U.uPz.value = this.cam.projectionMatrix.elements[5]; U.uJrOn.value = 0; U.uAoOn.value = 0;
    if (this.mirror && this.fancy) this._mirror(); else U.uMirOn.value = 0;
    if (glass || this.fancy) {
      const res = U.uRes.value.clone(), hide = (l) => { const v = l.map((m) => m.visible); l.forEach((m) => { m.visible = false; }); return () => l.forEach((m, i) => { m.visible = v[i]; }); }; U.uRes.value.set(this.refr.width, this.refr.height);
      const g0 = glass && hide(glass), j0 = jel && hide(jel), one = glass ? this.refr : this.jr, jt = U.uJr.value; if (one === this.jr) U.uJr.value = null; r.setRenderTarget(one); r.clear(); r.render(this.scene, this.cam); U.uJr.value = jt; j0?.(); if (jel) U.uJrOn.value = 1; if (this.fancy) this._ao(one);
      if (glass && jel) { this.mCopy ||= new T.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: FSQ_V, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, vUv); }', depthTest: false, depthWrite: false }); this.mCopy.uniforms.t.value = this.refr.texture; this._fs(this.mCopy, this.jr);
        const S = new Set(jel), rest = []; this.scene.traverseVisible((o) => { if ((o.isMesh || o.isPoints) && !S.has(o)) rest.push(o); }); const lay = rest.map((o) => o.layers.mask); rest.forEach((o) => o.layers.set(5)); r.setRenderTarget(this.refr); r.render(this.scene, this.cam); rest.forEach((o, i) => { o.layers.mask = lay[i]; }); }
      g0?.(); U.uRes.value.copy(res);
    }
    U.uGhost.value = this.ghost || 0; U.uMsN.value = this.rt.samples || 0; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam); U.uMsN.value = 0; this.scene.matrixWorldAutoUpdate = true;
    // 번짐
    let src = this.rt.texture, sw = this.rt.width, sh = this.rt.height;
    this.bl.forEach((t, i) => { const u = this.mDown.uniforms; u.t.value = src; u.px.value.set(1 / sw, 1 / sh); u.thr.value = i ? 0 : 1.05; this._fs(this.mDown, t); src = t.texture; sw = t.width; sh = t.height; });
    this.up ||= this.bl.map((t) => t.clone());
    let acc = this.bl[4]; for (let i = 3; i >= 0; i--) { const d = this.up[i]; if (d.width !== this.bl[i].width || d.height !== this.bl[i].height) d.setSize(this.bl[i].width, this.bl[i].height); const u = this.mUp.uniforms; u.t.value = acc.texture; u.b.value = this.bl[i].texture; u.px.value.set(1 / acc.width, 1 / acc.height); this._fs(this.mUp, d); acc = d; }
    const o = this.mOut.uniforms, g = this.grade; o.t.value = this.rt.texture; o.b.value = acc.texture; o.flash.value = g.flash; o.vig.value = g.vig; o.satu.value = 1.06 * g.sat; o.dark.value = g.dark; o.gold.value = g.gold; o.expo.value = g.exp ?? 0.86; o.blm.value = g.bloom ?? 0.13;
    this._fs(this.mOut, null);
  }
}
export { COMMON };
