// 날씨: 카메라를 따라다니는 상자 안에서 떨어지는 눈, 비, 흙먼지. 자리는 전부 그래픽카드가 셈한다.
import * as T from '../../vendor/three.module.js';
import { COMMON } from './glsl.js';
import { mk } from './materials.js';
const K = {
  snow: { n: 1500, box: [26, 15, 26], vel: [0.35, -1.05, 0.25] }, rain: { n: 1500, box: [22, 16, 22], vel: [-0.9, -13, 0.5] }, dust: { n: 420, box: [30, 12, 30], vel: [1.5, 0.12, 0.35] },
};
export class Weather {
  constructor(G, kind) {
    const k = K[kind], g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const s = new Float32Array(k.n * 4); let r = 12345; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < s.length; i++) s[i] = rnd(); g.setAttribute('sd', new T.InstancedBufferAttribute(s, 4)); g.instanceCount = k.n; this.k = k; this.kind = kind; this.off = new T.Vector3();
    this.u = { uBox: { value: new T.Vector3(...k.box) }, uOff: { value: this.off }, uVel: { value: new T.Vector3(...k.vel) } };
    this.m = new T.Mesh(g, mk({ transparent: true, depthWrite: false, uniforms: this.u, defines: { [kind.toUpperCase()]: 1 }, vertexShader: `attribute vec4 sd; uniform vec3 uBox, uOff, uVel, uEye; uniform float uTime; varying vec2 vU; varying float vA; varying vec3 vP;
      void main(){ vU = uv; vec3 v = uVel, p = sd.xyz * uBox + uOff * (0.8 + 0.4 * sd.w);
#ifdef SNOW
        p.xz += vec2(sin(uTime * (0.6 + sd.w) + sd.x * 40.0), cos(uTime * (0.5 + sd.z) + sd.y * 40.0)) * 0.35;
#endif
#ifdef DUST
        p += vec3(sin(uTime * 0.4 + sd.w * 40.0), sin(uTime * 0.5 + sd.x * 40.0), cos(uTime * 0.3 + sd.y * 40.0)) * 0.6;
#endif
        p = uEye + mod(p - uEye, uBox) - uBox * 0.5; float d = distance(p, uEye); vec3 e = normalize(uEye - p);
#ifdef RAIN
        vec3 up = normalize(v), sd2 = normalize(cross(up, e)); vec3 w = p + up * position.y * mix(0.35, 0.75, sd.w) + sd2 * position.x * max(0.007, d * 0.0011); vA = 0.5;
#else
        vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), e)), up = cross(e, rt);
#ifdef SNOW
        float s = mix(0.018, 0.045, sd.w * sd.w);
#else
        float s = mix(0.010, 0.026, sd.w);
#endif
        s = max(s, d * 0.0016); vec3 w = p + (rt * position.x + up * position.y) * s; vA = 0.85;
#endif
        vA *= smoothstep(0.7, 2.2, d) * smoothstep(uBox.x * 0.5, uBox.x * 0.3, d) * smoothstep(-0.6, -1.6, p.z); vP = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: COMMON + `varying vec2 vU; varying float vA; varying vec3 vP; void main(){
#ifdef RAIN
        float a = smoothstep(0.0, 0.3, vU.x) * smoothstep(1.0, 0.7, vU.x) * smoothstep(0.0, 0.3, vU.y) * smoothstep(1.0, 0.8, vU.y); vec3 c = vec3(0.10, 0.11, 0.15) + lvol(vP, vec3(0.0, 1.0, 0.0)) * 0.9; gl_FragColor = vec4(c, a * vA * 0.42);
#else
        float r = length(vU - 0.5) * 2.0, a = smoothstep(1.0, 0.25, r); if (a < 0.01) discard; vec3 l = uSunCol * shadowS(vP, vec3(0.0, 1.0, 0.0), 0.7, gl_FragCoord.xy);
#ifdef SNOW
        gl_FragColor = vec4(uAmbUp * 0.75 + l * 0.42, a * vA);
#else
        gl_FragColor = vec4(vec3(0.95, 0.66, 0.42) * (uAmbUp * 0.5 + l * 0.35), a * vA * 0.7);
#endif
#endif
      }` })); this.m.frustumCulled = false; this.m.renderOrder = 27; G.add(this.m);
  }
  // 바람이 불면 눈발도 함께 쏠린다
  render(t, dt, w, g) { const k = g?.wind ? g.wind.k : 0, v = this.k.vel; this.wk = (this.wk || 0) + (k - (this.wk || 0)) * Math.min(1, dt * 3); this.off.x += v[0] * dt; this.off.y += v[1] * dt; this.off.z += (v[2] + 9 * this.wk) * dt; }
}
