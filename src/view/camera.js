// 카메라: 뒤에서 조금 위로 따라가며 물건과 동료를 늘 한 화면에 담는다.
import * as T from '../../vendor/three.module.js';

const V = (...a) => new T.Vector3(...a), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export class CameraRig {
  constructor(cam) { this.cam = cam; this.pos = V(0, 16, 13); this.look = V(0, 13, 2); this.pv = V(); this.lv = V(); this.fov = 44; this.trauma = 0; this.t = 0; this.dir = V(0, 0, -1); this.focus = V(); this.snap = true; this.side = 0; this.sideS = 1; this.sideT = 0; }
  punch(k) { this.pk = Math.max(this.pk || 0, k); } // 잡는 순간 화면이 살짝 당겨졌다 풀린다
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  _aim(o) { // 상황별 목표
    const { phase, cargo, players, aspect } = o, tall = aspect < 1 ? 1 : 0; let P = V(), A = V(), F = 44;
    if (phase === 'ready' && o.tut) { P.set(0.3, 17.9, 14.4); A.set(0.3, 12.7, 4.9); F = tall ? 82 : 64; if (tall) { P.set(0.3, 18.1, 14.4); A.set(0.3, 11.2, 4.4); } }
    else if (phase === 'ready' || phase === 'spin') { P.set(0.5, 15.6, 14.0 + tall * 0.6); A.set(0.5, 14.35 - tall * 2.2, 2.0); F = tall ? 82 : 50; if (phase === 'spin') { P.set(0.1, 16.0, 11.6 + tall * 3); A.set(0.05, 15.45 - tall * 3.0, 1.0); F = tall ? 82 : 46; } }
    else if (phase === 'reveal') { P.set(0.2 - (o.tall ? 1.8 : 0), 14.9, 14.3); /* 키 큰 기린이 간판 글자를 가리지 않게 비켜선다 */ A.set(0, 13.75 - tall * 1.7, 5.6); F = tall ? 80 : 50; }
    else {
      const c = cargo || o.lastCargo || players[0]?.pos || V(0, 12.9, 6), act = players.filter((p) => p.state !== 'gone'); const fo = c.clone().multiplyScalar(1.4); let w = 1.4; for (const p of act) { fo.addScaledVector(p.pos, 1); w += 1; } fo.divideScalar(w); let r = 0; for (const p of act) r = Math.max(r, Math.hypot(p.pos.x - fo.x, p.pos.z - fo.z)); r = Math.max(r, Math.hypot(c.x - fo.x, c.z - fo.z));
      const lv = o.lv, s = lv.project(fo.x, fo.z).s, a = lv.at(s - 1.2, {}), b = lv.at(s + 3.6, {}); const d = V(b.x - a.x, 0, b.z - a.z); if (d.lengthSq() > 0.01) d.normalize(); else d.copy(this.dir); if (!this.dirT) this.dirT = d.clone(); this.dirT.copy(d);
      const tallItem = o.tall || 0, D = clamp(7.4 + Math.max(0, r - 2) * 1.15 + tallItem * 0.55 + tall * 3.5, 7.4, 17), down = clamp((lv.at(s - 3.4, {}).y - lv.at(s + 1.6, {}).y) / 2.2, 0, 1) * sst(-1, -4, fo.z), H = 3.9 + Math.max(0, r - 2) * 0.55 + tallItem * 0.42 + 1.5 * (this.down = this.snap ? down : (this.down ?? 0) + (down - (this.down ?? 0)) * (1 - Math.exp(-o.dt * 1.6))); const inside = sst(-3.5, 1.5, fo.z); this.dir.lerp(this.dirT, this.snap ? 1 : 1 - Math.exp(-o.dt * 2.1)).normalize();
      // 배달원·도구·물건이 한 줄로 겹치면 겹침이 풀리는 쪽으로 비스듬히 돌아가 본다 (조작 방향은 그대로 길 방향)
      { const v = this.dir, dx = -v.z, dz = v.x, on = phase === 'carry' && !o.mode, amp = (act.length > 1 ? 0.60 : 0.25) * (tall ? 0.7 : 1), out = sst(3.4, -5, fo.z), room = lv.camRoom || (() => 2.8);
        const score = (f) => { const cs = Math.cos(f), sn = Math.sin(f), px = -D * (v.x * cs + dx * sn), pz = -D * (v.z * cs + dz * sn); let k = 0; const L = act.map((p) => { const rx = p.pos.x - c.x, rz = p.pos.z - c.z, e = (rx * dx + rz * dz) * cs - (rx * v.x + rz * v.z) * sn; k += Math.min(1.1, Math.abs(e)); return e; }); if (L.length > 1) k += 1.5 * Math.min(1.5, Math.abs(L[0] - L[1])); // 두 사람이 한 몸 너비보다 가깝게 겹치지 않는 쪽
          if (o.ray) for (const [ox, oz, w] of [[0, 0, 2.2], [dx * 1.3, dz * 1.3, 1.5], [-dx * 1.3, -dz * 1.3, 1.5]]) { const h = o.ray(fo.x + ox, fo.y + 0.5, fo.z + oz, px - ox * 0.4, H - 0.5, pz - oz * 0.4); if (h < 1) k -= w; } // 담장이 가리면 그쪽으로는 안 돈다
          const q = lv.project(fo.x + px, fo.z + pz), rm = room(fo.x + px, fo.z + pz); if (q.d > rm) k -= (q.d - rm) * 1.1; return k; };
        this.sideT -= o.dt; if (on && out > 0 && this.sideT <= 0) { this.sideT = 0.2; const now = score(this.sideS * amp); let b = this.sideS, bk = 0.4; this.flipT = Math.max(0, (this.flipT || 0) - 0.2); const lead = this.sideS || this.sideL || 1; for (const f of [1, 0.5, 0, -0.5, -1]) { const k = score(f * amp) - now - (f * lead < 0 ? (this.flipT > 0 ? 9 : 0.7) : 0); if (k > bk) { bk = k; b = f; } } if (b !== this.sideS) { if (b * lead < 0) this.flipT = 7; if (b) this.sideL = b; this.sideS = b; this.sideT = 0.6; } } // 반대편으로는 어쩌다 한 번만, 천천히 돈다
        const T = on ? this.sideS * amp * out : 0; if (this.snap) { this.side = T; this.sideV = 0; } else { this.sideV = (this.sideV || 0) + ((T - this.side) * 2.6 - (this.sideV || 0) * 3.2) * Math.min(0.05, o.dt); this.side += this.sideV * Math.min(0.05, o.dt); } }
      { const cs = Math.cos(this.side), sn = Math.sin(this.side), v = this.dir; P.copy(fo); P.x -= D * (v.x * cs - v.z * sn); P.z -= D * (v.z * cs + v.x * sn); } P.y = fo.y + H; A.copy(fo).addScaledVector(this.dir, 1.6 - Math.abs(this.side) * 0.9); A.y = fo.y + 0.25 + tallItem * 0.42 - tall * 1.5; F = tall ? 60 : 46;
      if (inside > 0) { P.z = Math.min(P.z, 14.4); P.y = Math.min(P.y, 18.6); P.x = clamp(P.x, -5.6, 5.6); }
      // 창고 문을 지날 때는 카메라도 문틀 아래로 몸을 낮춘다 (간판을 뚫고 지나가지 않게)
      const dk = sst(10.2, 6.2, P.z) * sst(-2.6, -0.9, P.z); if (Math.abs(fo.x) < 6 && dk > 0) { P.y += (Math.min(P.y, 14.2 + clamp(P.z - 4, 0, 6) * 0.14) - P.y) * dk; { const lim = 0.7 + 1.5 * sst(1.4, 4.2, P.z); P.x += (clamp(P.x, -lim, lim) - P.x) * dk; } A.y += (Math.max(A.y, 13.1) - A.y) * dk * 0.75; }
      if (o.mode && o.mode !== 'ok') { this.endP ??= P.clone(); P.copy(this.endP); } else this.endP = this.fallP = null; // 끝난 자리에서 지켜본다
      if (o.mode === 'fall') { const c2 = o.lastCargo; this.fallP ??= V(c2.x, 0, c2.z); A.lerp(c2, 0.86); const e = this.fallP; P.x += (e.x - this.dir.x * 3.4 - P.x) * 0.8; P.z += (e.z - this.dir.z * 3.4 - P.z) * 0.8; P.y += 1.4; F = 46 + tall * 12; } else this.fallP = null; // 난간 너머로 몸을 내밀어 내려다본다
      if (o.mode === 'ascend') { const c2 = o.lastCargo; A.lerp(c2, 0.85); F = 50; }
      if (o.mode === 'break') { A.lerp(o.lastCargo, 0.7); F = 42; }
      if (o.mode === 'ok') { const Q = lv.pad; P.set(Q.x - 6.1 - tall * 3.0, Q.y + 2.35 + tall * 0.5, Q.z + 0.9 * (1 - tall)); A.set(Q.x + 0.9, Q.y + 1.25 + (o.tall ? 0.7 : 0) - tall * 1.2, Q.z); F = tall ? 66 : 42 + (o.tall ? 6 : 0); }
    }
    return { P, A, F };
  }
  update(dt, o) {
    this.t += dt; const { P, A, F } = o.cine ? o.cine : this._aim({ ...o, dt }); if (this.snap) { this.pos.copy(P); this.look.copy(A); this.fov = F; this.pv.set(0, 0, 0); this.lv.set(0, 0, 0); this.snap = false; }
    const sp = (x, v, t, w) => { const e = x.clone().sub(t), n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n; for (let i = 0; i < n; i++) { v.addScaledVector(e, -w * w * h).multiplyScalar(1 / (1 + 2 * w * h)); e.addScaledVector(v, h); } x.copy(t).add(e); }; const k = o.phase === 'carry' ? 1 : 1.15;
    sp(this.pos, this.pv, P, (this.pos.z < -0.8 && this.pos.z > -9 && P.y > this.pos.y ? 5.4 : 3.6) * k); sp(this.look, this.lv, A, 5.2 * k); this.fov += (F - this.fov) * (1 - Math.exp(-dt * 3)); this.trauma = Math.max(0, this.trauma - dt * 1.5);
    { const k = this.pos.z > 0 ? sst(3.2, 1.2, this.pos.z) : sst(-1.4, -0.6, this.pos.z); if (k > 0 && Math.abs(this.pos.x) < 4) { this.pos.y += (Math.min(this.pos.y, 14.3) - this.pos.y) * k; this.pos.x += (clamp(this.pos.x, -1.0, 1.0) - this.pos.x) * k; } }
    const c = this.cam, q = this.trauma * this.trauma, n = (a, b) => Math.sin(this.t * a) * 0.6 + Math.sin(this.t * a * 1.73 + b) * 0.4; c.position.copy(this.pos); c.position.x += n(31, 1) * q * 0.22; c.position.y += n(37, 2) * q * 0.22; this.pk = (this.pk || 0) * Math.exp(-dt * 8); c.fov = this.fov - 2.6 * this.pk; c.updateProjectionMatrix(); c.up.set(0, 1, 0); c.lookAt(this.look.x, this.look.y, this.look.z); c.rotateZ(n(27, 3) * q * 0.03); c.updateMatrixWorld();
  }
}
