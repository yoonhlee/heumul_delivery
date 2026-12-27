// 경주 카메라: 달릴 때는 등 뒤에서, 소개할 때는 코스를 훑고, 끝나면 우승자를 돈다.
import * as T from '../../../vendor/three.module.js';
const V = (...a) => new T.Vector3(...a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, _a = V(), _b = V(), _at = { p: V(), yaw: 0 }, _h = V();
export class Rig {
  constructor(cam) { this.cam = cam; this.P = V(); this.A = V(); this.fov = 50; this.yaw = 0; this.who = -1; this.mode = 'race'; this.t = 0; this.snap = true; this.trauma = 0; this.focus = V(); this.shadow = V(); this.fy = 0; this.n = 0; this.look = 0; this.off = V(); }
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  set(mode, o = {}) { this.mode = mode; this.t = 0; Object.assign(this, o); if (o.cut !== false) this.snap = true; }
  update(dt, race, poses, al, aspect) {
    const C = this.course, tall = aspect < 1, c = this.cam; this.t += dt; this.n += dt; let F = 56, sm = 0; const P = _a, A = _b, who = this.who >= 0 ? this.who : 0;
    const chest = (i, o) => { const p = poses[i]; return o.copy(p.prev[1].p).lerp(p.cur[1].p, al); };
    if (this.mode === 'race') {
      const r = race.runners[who], h = chest(who, _h), feet = h.y - 0.75, want = C.at(clamp(r.L.s + 5, 0, C.length), _at).yaw; this.yaw = this.snap ? want : wrap(this.yaw + clamp(wrap(want - this.yaw) * (1 - Math.exp(-dt * 2.4)), -dt * 1.5, dt * 1.5)); this.fy = this.snap ? feet : this.fy + (feet - this.fy) * (1 - Math.exp(-dt * (feet < this.fy ? 7 : 4.5))); if (feet < 1.0) this.fy = Math.max(this.fy, 1.5);
      // 내리막에서는 앞이 보이게 조금 더 높이서 내려다본다
      const s1 = C.at(clamp(r.L.s + 9, 0, C.length), _at).p.y - C.at(r.L.s, _at).p.y, dn = clamp(-s1 / 9, 0, 0.5), up = clamp(s1 / 9, 0, 0.4); this.dn = this.snap ? dn : (this.dn || 0) + (dn - (this.dn || 0)) * (1 - Math.exp(-dt * 2)); this.up = this.snap ? up : (this.up || 0) + (up - (this.up || 0)) * (1 - Math.exp(-dt * 2)); const D = (tall ? 9.4 : 7.6) - this.dn * 1.2, H = (tall ? 6.2 : 4.7) + this.dn * 2.6 + this.up * 1.0, s = Math.sin(this.yaw), k = Math.cos(this.yaw); if (!this.fx || this.snap) this.fx = V(h.x, 0, h.z); this.fx.x += (h.x - this.fx.x) * (1 - Math.exp(-dt * 11)); this.fx.z += (h.z - this.fx.z) * (1 - Math.exp(-dt * 11));
      P.set(this.fx.x - s * D, this.fy + H, this.fx.z - k * D); A.set(this.fx.x + s * 3.4, this.fy + 1.15 - this.dn * 4.6 + this.up * 1.6, this.fx.z + k * 3.4); F = tall ? 66 : 55; this.focus.copy(h); this.shadow.set(this.fx.x + s * 9, this.fy, this.fx.z + k * 9); if (!this.snap && this.t < 1.1) sm = 1 - sst(0, 1.1, this.t);
    } else if (this.mode === 'fly') { // 코스 훑기: 도착점에서 출발점 쪽으로 되돌아 날아온다
      const T0 = this.dur || 6, u = clamp(this.t / T0, 0, 1), e = u * u * (3 - 2 * u) * 0.75 + u * 0.25, s = C.length * (1 - e) + 6, a = C.at(clamp(s, 0, C.length), _at), y = a.yaw; if (this.snap) this.yaw = y; this.yaw = wrap(this.yaw + wrap(y - this.yaw) * (1 - Math.exp(-dt * 1.6))); const sd = this.side || 1, H = 10.5 - 3 * e, D = 15, ya = this.yaw + Math.PI + 0.55 * sd; if (this.snap) this.fp = a.p.clone(); this.fp.lerp(a.p, 1 - Math.exp(-dt * 5)); P.set(this.fp.x - Math.sin(ya) * D, this.fp.y + H, this.fp.z - Math.cos(ya) * D); A.copy(this.fp); A.y += 0.5; F = tall ? 70 : 52; this.focus.copy(A); this.shadow.copy(A);
    } else if (this.mode === 'grid') { // 출발선 앞에서 선수들을 훑는다
      const s = C.start, u = this.t, x = -5.4 + u * 1.5; s.toWorld(x * 0.7, 2.0, 15.6 + u * 0.2, P); s.toWorld(x * 0.45, 1.25, 7.2, A); F = tall ? 62 : 40; this.focus.copy(A); this.shadow.copy(A);
    } else if (this.mode === 'goal') { // 통과한 사람들
      const g = C.goal, a = this.t * 0.10; if (g.goalR) { g.toWorld(Math.sin(a) * 7 - 3.5, g.goalR[1] + 3.6, g.goalR[2] - 9.5, P); g.toWorld(0, g.goalR[1] + 1.9, g.goalR[2], A); } else { g.toWorld(-7.5 + Math.sin(a) * 5 + (tall ? 5 : 0), 4.6, g.goal + 1.6, P); g.toWorld(0.4, 1.0, g.goal + 10.8, A); } F = tall ? 66 : 48; this.focus.copy(A); this.shadow.copy(A);
    } else if (this.mode === 'win') { const h = chest(who, _h), a = this.a0 ?? 0.5, y = C.goal.yaw + Math.PI + a * Math.cos(this.t * 0.22), D = tall ? 7.5 : 5.4 - 0.6 * sst(0, 3, this.t); P.set(h.x + Math.sin(y) * D, h.y + 0.9, h.z + Math.cos(y) * D); A.set(h.x, h.y + 0.62, h.z); F = tall ? 54 : 40; this.focus.copy(h); this.shadow.copy(h);
    } else if (this.mode === 'free') { P.copy(this.fP); A.copy(this.fA); F = this.fF || 50; this.focus.copy(this.fO || A); this.shadow.copy(this.fO || A); }
    if (this.snap) { this.P.copy(P); this.A.copy(A); this.fov = F; } else if (sm > 0) { const k = 1 - Math.exp(-dt * 5) ; this.P.lerp(P, Math.max(k, 1 - sm)); this.A.lerp(A, Math.max(k, 1 - sm)); this.fov += (F - this.fov) * Math.max(k, 1 - sm); } else { this.P.copy(P); this.A.copy(A); this.fov += (F - this.fov) * (1 - Math.exp(-dt * 4)); } this.snap = false;
    c.position.copy(this.P); c.up.set(0, 1, 0); c.lookAt(this.A); if (c.position.y < 0.9) c.position.y = 0.9; this.trauma = Math.max(0, this.trauma - dt * 1.7); const q = this.trauma * this.trauma; if (q > 0) { c.rotateX(Math.sin(this.n * 47) * 0.020 * q); c.rotateY(Math.sin(this.n * 39 + 2) * 0.018 * q); c.rotateZ(Math.sin(this.n * 53 + 1) * 0.025 * q); }
    if (Math.abs(c.fov - this.fov) > 0.01 || c.aspect !== aspect) { c.fov = this.fov; c.aspect = aspect; c.updateProjectionMatrix(); }
  }
}
