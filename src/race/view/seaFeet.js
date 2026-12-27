// 부표가 물에 닿는 자리: 찰랑이는 거품 고리와 물그늘. 바다 위에 얇은 판을 한 장씩 깐다.
import * as T from '../../../vendor/three.module.js';
import { COMMON } from '../../view/glsl.js';
import { mk } from '../../view/materials.js';

export class SeaFeet {
  // feet: [[x, z, 부표 바깥 반지름], …]
  constructor(parent, feet) {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.setAttribute('foot', new T.InstancedBufferAttribute(new Float32Array(feet.flat()), 3)); g.instanceCount = feet.length; g.boundingSphere = new T.Sphere(new T.Vector3(), 1e5);
    this.m = new T.Mesh(g, mk({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'attribute vec3 foot; varying vec3 vP; varying vec3 vF; void main(){ float R = foot.z + 2.4; vP = vec3(foot.x, 0.02, foot.y) + position * R; vF = vec3((position * R).xz, foot.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }',
      fragmentShader: COMMON + /* glsl */`varying vec3 vP, vF; void main(){ if (uMirPass > 0.5) discard; float an = atan(vF.y, vF.x); vec2 c = vF.xy - vec2(0.24, 0.13); // 물살이 살짝 한쪽으로 흐른다
        float R = vF.z, d = length(c), d0 = length(vF.xy), wob = (texture2D(uNoise, vP.xz * 0.16 + uTime * 0.006).r - 0.5) * 1.5 + 0.10 * sin(uTime * 1.25 + an * 2.0 + vP.x) + 0.05 * sin(uTime * 2.1 - an * 3.0);
        vec2 p = vP.xz + 0.10 * vec2(sin(uTime * 0.7 + vP.z), cos(uTime * 0.6 + vP.x)); vec4 a = texture2D(uNoise, p * 0.27 + 0.13), b = texture2D(uNoise, p * 0.71 - uTime * 0.004); float web = (1.0 - mix(a.b, b.b, 0.45)) * 0.80 + b.g * 0.2;
        float den = smoothstep(R + 1.0 + wob, R + 0.02, d) * 0.55 + 0.50 * exp(-pow((d - R - 0.95 - 0.30 * sin(uTime * 0.8 + vP.x * 0.4) - wob * 0.6) / 0.16, 2.0)) * (0.35 + 0.65 * smoothstep(0.35, 0.6, a.r)); den = max(den, 0.66 * smoothstep(R + 0.30 + wob * 0.55, R - 0.05, d0)); den *= smoothstep(R + 2.3, R + 1.7, d0);
        float fw = 0.08 + min(fwidth(web) * 1.2, 0.3), foam = smoothstep(1.0 - den - fw, 1.0 - den + fw, web) * smoothstep(0.02, 0.2, den) * 0.92; float sun = min(shadowS(vP, vec3(0.0, 1.0, 0.0), 0.7, gl_FragCoord.xy), 1.0);
        float dark = 0.42 * exp(-max(d0 - R + 0.1, 0.0) * 1.9) * (1.0 - foam); vec3 fc = (uSunCol * 0.27 * sun + uAmbUp * 0.62) * vec3(0.98, 1.02, 1.03); float al = foam + dark * (1.0 - foam); if (al < 0.004) discard; vec3 col = mix(vec3(0.004, 0.035, 0.05), fc, foam / al); { float L = length(uEye - vP), f = 1.0 - exp(-pow(L * 0.0032, 1.35)); al *= 1.0 - f * 0.6; } gl_FragColor = vec4(col, al); }` })); this.m.frustumCulled = false; this.m.renderOrder = 6; this.m.name = 'seaFeet'; parent.add(this.m);
  }
  dispose() { this.m.geometry.dispose(); this.m.material.dispose(); this.m.removeFromParent(); }
}
