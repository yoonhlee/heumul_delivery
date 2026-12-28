// 코스 조립: 구간(segments.js)을 순서대로 이어 붙여 장애물 몸통과 길을 만든다.
// 장애물의 움직임은 거의 다 "시각 t의 자리"를 돌려주는 함수라서, 물리·그림·경쟁자의 예측이 늘 똑같은 것을 본다.
import { Vector3, Quaternion } from '../../sim/mathx.js';
import { mulberry32 } from '../../sim/rng.js';
import { rot, pose } from './shapes.js';
import { SEG } from './segments.js';
import { makeLand } from './land.js';

const Y = new Vector3(0, 1, 0), _v = { x: 0, y: 0, z: 0 };
export const qe = (x = 0, y = 0, z = 0) => { const q = new Quaternion(), a = new Quaternion(); q.setFromAxisAngle(Y, y); if (x) q.multiply(a.setFromAxisAngle(new Vector3(1, 0, 0), x)); if (z) q.multiply(a.setFromAxisAngle(new Vector3(0, 0, 1), z)); return q; };

class Seg {
  constructor(course, i, kind, o, yaw) { this.course = course; this.i = i; this.kind = kind; this.opt = o; this.o = new Vector3(); this.yaw = yaw; this.q = qe(0, yaw, 0); this.L = 20; this.W = 12; this.dy = 0; this.turn = 0; this.s0 = 0; this.bodies = []; this.m = o.mirror ? -1 : 1; this.t0 = 0; }
  // 구간 좌표 ↔ 세상 좌표
  toWorld(x, y, z, out = new Vector3()) { rot(this.q, x, y, z, _v); return out.set(_v.x + this.o.x, _v.y + this.o.y, _v.z + this.o.z); }
  toLocal(p, out) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), x = p.x - this.o.x, z = p.z - this.o.z; out.x = c * x - s * z; out.z = s * x + c * z; out.y = p.y - this.o.y; return out; }

  // 몸통 하나. parts: [{ s 모양, p 자리, q 회전, role, pow, look }]
  // role: floor 바닥 · solid 벽 · hit 맞으면 나자빠짐 · bump 튕김 · none 그림만
  add(d) {
    const P = d.p || [0, 0, 0], lp = new Vector3(P[0], P[1], P[2]), lq = d.q || qe(d.rx || 0, d.ry || 0, d.rz || 0), C = this.course, F = this;
    const b = { id: C.bodies.length, seg: this.i, kind: d.kind || 'part', look: d.look || {}, fixed: !d.move && !d.step, live: d.live, step: d.step, belt: d.belt || null, dead: false, st: d.st || {}, on: d.on, cur: pose(), prev: pose(), R: 0, parts: d.parts.map((a) => ({ s: a.s, p: a.p ? new Vector3(...a.p) : new Vector3(), q: a.q || new Quaternion(), role: a.role || 'solid', pow: a.pow ?? 1, look: a.look || {}, soft: a.soft || 0 })) };
    const wrap = (o) => { const p = o.p; rot(F.q, p.x, p.y, p.z, _v); o.p.set(_v.x + F.o.x, _v.y + F.o.y, _v.z + F.o.z); o.q.premultiply(F.q); };
    if (d.move) b.pose = (t, o) => { o.p.copy(lp); o.q.copy(lq); d.move(t, o, b); wrap(o); }; else if (d.step) b.pose = (t, o) => { o.p.copy(lp); o.q.copy(lq); d.place?.(o, b, t); wrap(o); }; else { const k = pose(); k.p.copy(lp); k.q.copy(lq); wrap(k); b.pose = (t, o) => { o.p.copy(k.p); o.q.copy(k.q); }; }
    b.pose(0, b.cur); b.prev.p.copy(b.cur.p); b.prev.q.copy(b.cur.q); for (const a of b.parts) b.R = Math.max(b.R, a.p.length() + a.s.R);
    b.beltW = null; if (b.belt) { rot(this.q, ...b.belt, _v); b.beltW = new Vector3(_v.x, _v.y, _v.z); }
    C.bodies.push(b); this.bodies.push(b); return b;
  }
  // 자주 쓰는 바닥판: 윗면이 y인 상자
  floor(x, y, z, w, l, o = {}) { const h = o.h ?? 0.9; return this.add({ kind: o.kind || 'floor', p: [x, y - h / 2, z], rx: o.rx, ry: o.ry, rz: o.rz, belt: o.belt, look: { w, h, l, ...o.look }, parts: [{ s: { k: 'box', h: [w / 2, h / 2, l / 2], R: Math.hypot(w, h, l) / 2 }, role: 'floor', look: o.look, soft: o.soft }] }); }
}

export class Course {
  constructor(spec, seed = 1) {
    // 도착점이 정해진 코스는 한 번 헛돌려 보고 출발점을 거꾸로 구한다: 구간이 바뀌어 길이가 달라져도 결승선은 늘 같은 자리
    if (spec.goalAt) { const d = new Course({ ...spec, goalAt: null, dry: true, origin: [0, 0, 0] }, seed), g = spec.goalAt; spec = { ...spec, goalAt: null, origin: [g[0] - d.end.x, g[1] - d.end.y, g[2] - d.end.z] }; }
    this.spec = spec; this.seed = seed; this.R = mulberry32(seed * 7919 + 17); this.bodies = []; this.segs = []; this.cps = []; this.length = 0; this.low = 1e9; this.high = -1e9;
    const at = new Vector3(...spec.origin); let yaw = spec.yaw || 0;
    spec.segs.forEach((e, i) => {
      let [kind, o = {}] = e; if (Array.isArray(kind)) kind = kind[Math.floor(this.R() * kind.length)]; o = { ...o }; if (o.mirror === undefined) o.mirror = this.R() < 0.5;
      const s = new Seg(this, i, kind, o, yaw); s.o.copy(at); s.s0 = this.length; this.segs.push(s); SEG[kind](s, o, this.R, spec);
      // 다음 구간의 들머리
      if (s.turn) { const c = s.toWorld(0, s.dy, s.L / 2); yaw += s.turn; at.set(c.x + Math.sin(yaw) * s.L / 2, c.y, c.z + Math.cos(yaw) * s.L / 2); } else s.toWorld(0, s.dy, s.L, at);
      this.length += s.L; this.low = Math.min(this.low, s.o.y, at.y); this.high = Math.max(this.high, s.o.y, at.y);
    });
    for (let i = 0; i < this.segs.length; i++) this._seal(i); // 다음 구간의 주문과 쓸모를 알아야 딱지를 깔 수 있어서 맨 나중에 한다
    this.goal = this.segs[this.segs.length - 1]; this.start = this.segs[0]; this.end = at.clone(); for (const s of this.segs) s.bind?.(this);
    for (const s of this.segs) for (const t of s.tiles || []) { t.w = s.toWorld(t.x, t.y ?? (s.turn ? s.dy : 0), t.z); t.s = s.s0 + (t.along ?? t.z); }
    for (const s of this.segs) s.lo = s.o.y + Math.min(0, s.dy) - 1.2; // 이보다 아래면 지붕 위가 아니다
    if (!spec.dry) this.land = makeLand(this);
  }
  // 앞 구간의 끝을 이번 구간의 폭에 맞춰 마무리한다. 좁아지는 자리에는 난간을 둘러서 앞만 보고 달리다 빠지지 않게
  _seal(i) {
    const s = this.segs[i], n = this.segs[i + 1], p = this.segs[i - 1]; if (!s || !n) return; const w = (q) => Math.max(11.6, Math.min(15.4, q.in ?? q.W)); if (s.seal) return p ? s.seal(w(p), w(n), p.in ?? p.W, n.in ?? n.W) : s.seal();
  }
  // 어느 구간의 어디쯤인지. 가까운 구간만 차례로 넘겨 본다
  locate(p, i, out) {
    const S = this.segs; i = Math.max(0, Math.min(S.length - 1, i)); for (let k = 0; k < 4; k++) { const s = S[i]; s.toLocal(p, out); if (s.turn && out.z > s.L / 2 && i < S.length - 1) { const n = S[i + 1]; n.toLocal(p, out); if (out.z >= 0) { i++; continue; } out.z += s.L; out.y += s.dy; break; } if (out.z > s.L && i < S.length - 1) { i++; continue; } if (out.z < 0 && i > 0) { const q = S[i - 1]; q.toLocal(p, _t); if (_t.z < q.L || q.turn) { i--; continue; } } break; }
    out.i = i; out.s = S[i].s0 + Math.max(-2, Math.min(S[i].L, out.z)); return out;
  }
  // 길을 따라 s미터 지점 (카메라용): 자리와 방향
  at(s, out = { p: new Vector3(), yaw: 0 }) { const S = this.segs; let i = 0; while (i < S.length - 1 && s > S[i].s0 + S[i].L) i++; this._i = i; const g = S[i], z = Math.max(0, Math.min(g.L, s - g.s0)), k = z / g.L; g.toWorld(0, g.rise ? g.rise(z) : g.dy * k, z, out.p); const n = S[Math.min(S.length - 1, i + 1)]; out.yaw = g.yaw + (g.turn ? Math.max(0, Math.min(1, k * 1.6 - 0.3)) * g.turn : 0); void n; return out; }
}
const _t = { x: 0, y: 0, z: 0 };
