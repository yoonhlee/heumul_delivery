// 맞은편 자리: 물건이 한쪽에만 받쳐져 있을 때, 짝이 설 곳을 바닥 발자국과 화살표로 알려 준다
import * as T from '../../vendor/three.module.js';
import { COLORS } from './character.js';
import { U } from './glsl.js';

const COL = COLORS.map((c) => new T.Color(c)), V3 = T.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const SDF = 'float ell(vec2 p, vec2 r){ float k = length(p / r); return (k - 1.0) * min(r.x, r.y); } float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }';
export class Spot {
  constructor(scene) {
    const u = { uCol: { value: new V3() }, uK: { value: 0 }, uTime: U.uTime }, mk = (o) => new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, ...o }); this.u = u; this.k = 0; this.who = -1; this.wait = 0; this.on = false; this.pos = new V3(); this.last = [0, 0];
    const g = new T.PlaneGeometry(1.7, 1.7); g.rotateX(-Math.PI / 2);
    // 바닥: 둥근 점선 안에 젤리 발자국 두 개 (물건 쪽을 본다)
    this.floor = new T.Mesh(g, mk({ polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'varying vec2 q; void main(){ q = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 q; uniform vec3 uCol; uniform float uK, uTime; ${SDF} void main(){ float w = fwidth(q.x) + fwidth(q.y), pulse = 0.5 + 0.5 * sin(uTime * 6.0), R = 0.66 + 0.05 * pulse; vec2 p = vec2(abs(q.x) - 0.19, q.y + 0.02); float foot = smin(ell(p - vec2(0.015, 0.11), vec2(0.115, 0.15)), ell(p - vec2(-0.01, -0.13), vec2(0.085, 0.10)), 0.10);
        float a = atan(q.y, q.x), dash = smoothstep(-0.25, 0.25, sin(a * 9.0 + uTime * 1.6)), ring = (1.0 - smoothstep(0.045, 0.045 + w, abs(length(q) - R))) * dash, edge = (1.0 - smoothstep(0.075, 0.075 + w, abs(length(q) - R))) * smoothstep(-0.55, -0.05, sin(a * 9.0 + uTime * 1.6));
        float f = 1.0 - smoothstep(0.0, w, foot), fe = 1.0 - smoothstep(0.035, 0.035 + w, foot), disc = 1.0 - smoothstep(R - 0.05, R, length(q)); vec3 c = uCol; float al = disc * (0.16 + 0.10 * pulse); vec3 white = vec3(1.0, 0.97, 0.90); float m = max(edge, fe); c = mix(c, white, m); al = max(al, m * 0.92); c = mix(c, uCol, max(ring, f)); gl_FragColor = vec4(c, al * uK); }` }));
    // 위: 통통 튀는 화살표. 물건 뒤에 있어도 보인다
    this.arrow = new T.Mesh(new T.PlaneGeometry(1, 1), mk({ depthTest: false, vertexShader: 'varying vec2 q; uniform float uK, uTime; void main(){ q = position.xy * 1.3; vec4 c = modelViewMatrix * vec4(0.0, 0.10 * abs(sin(uTime * 5.0)), 0.0, 1.0); float s = 0.62 * uK * (-c.z / 9.0 * 0.6 + 0.4); c.xy += position.xy * s; gl_Position = projectionMatrix * c; }',
      fragmentShader: `varying vec2 q; uniform vec3 uCol; uniform float uK; float seg(vec2 p, vec2 a, vec2 b){ vec2 d = p - a, e = b - a; return length(d - e * clamp(dot(d, e) / dot(e, e), 0.0, 1.0)); } void main(){ vec2 p = vec2(abs(q.x), q.y); float d = min(seg(p, vec2(0.0, 0.40), vec2(0.0, -0.26)), seg(p, vec2(0.0, -0.30), vec2(0.27, -0.03))) - 0.10, w = fwidth(q.x) * 1.2; float a = 1.0 - smoothstep(0.115, 0.115 + w, d); if (a < 0.01) discard; vec3 c = vec3(0.024, 0.010, 0.007); c = mix(c, vec3(1.0, 0.97, 0.90), 1.0 - smoothstep(0.055, 0.055 + w, d)); c = mix(c, uCol, 1.0 - smoothstep(0.0, w, d)); gl_FragColor = vec4(c, a * min(1.0, uK * 2.0)); }` }));
    this.floor.renderOrder = 7; this.arrow.renderOrder = 40; for (const m of [this.floor, this.arrow]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
  }
  // learned: 영차가 손에 익었으면 혼자 들고 있을 때의 안내는 접는다. 둘 다 한쪽에 몰렸을 때는 늘 알려 준다
  update(g, dt, learned, floorAt) {
    let who = -1, by = null, H2 = false; const c = g.cargo?.parts?.length ? g.cargo.root.body.worldCom() : null;
    if (c && g.phase === 'carry') {
      const P = g.players, H = P.filter((p) => p.grips && !p.tool?.reel); P.forEach((p, i) => { if (p.grips && !this.was?.[i]) this.last[i] = g.time; }); this.was = P.map((p) => !!p.grips);
      if (H.length === 1 && !learned) { by = H[0]; who = P.findIndex((p) => p !== by); } else if (H.length === 2 && g.tt.bias > 0.6) { H2 = true; who = this.last[0] > this.last[1] ? 0 : 1; if (g.solo) who = 0; by = P[1 - who]; } // 나중에 잡은 사람이 옮긴다
      if (who >= 0 && ((g.solo && who === 1) || P[who].state === 'gone')) who = -1; // 신입은 알아서 맞은편으로 간다
    }
    if (who < 0 || (this.who >= 0 && who !== this.who)) { this.on = false; this.wait = 0; } else { this.wait += dt; if (this.wait > (g.solo && H2 ? 1.8 : 0.7)) { if (!this.on) { this.on = true; this.fresh = true; } this.who = who; } }
    if (this.on && by) {
      const dx = by.pos.x - c.x, dz = by.pos.z - c.z, d = Math.hypot(dx, dz) || 1, R = clamp(d, 1.15, 2.1); let ux = -dx / d, uz = -dz / d, y = floorAt(c.x + ux * R, by.pos.y + 0.4, c.z + uz * R);
      if (y === null) { const at = g.lv.at(g.cargoS ?? 0, {}), s = dx * at.tx + dz * at.tz > 0 ? -1 : 1; ux = at.tx * s; uz = at.tz * s; y = floorAt(c.x + ux * R, by.pos.y + 0.4, c.z + uz * R); } // 맞은편이 허공이면 길을 따라 앞뒤로
      if (y === null) this.on = false; else { const q = 1 - Math.exp(-dt * 9), t = new V3(c.x + ux * R, y + 0.03, c.z + uz * R); if (this.fresh) this.pos.copy(t); else this.pos.lerp(t, q); this.fresh = false; this.yaw = Math.atan2(-ux, -uz); const me = g.players[this.who]; this.near = Math.hypot(me.pos.x - this.pos.x, me.pos.z - this.pos.z) < 0.55; }
    }
    this.k += ((this.on ? 1 : 0) - this.k) * (1 - Math.exp(-dt * 12)); const vis = this.k > 0.02; this.floor.visible = vis; this.arrow.visible = vis; if (!vis) { if (!this.on) this.who = -1; return; }
    this.u.uK.value = this.k; const C = COL[this.who < 0 ? 0 : this.who]; this.u.uCol.value.set(C.r, C.g, C.b); this.floor.position.copy(this.pos); this.floor.rotation.y = this.yaw || 0; this.arrow.position.copy(this.pos); this.arrow.position.y += 0.95; if (this.near) this.arrow.visible = false;
  }
  hide() { this.on = false; this.k = 0; this.wait = 0; this.who = -1; this.floor.visible = this.arrow.visible = false; }
}
