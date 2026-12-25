// 장애물 모음. 모두 game.clock(판이 시작된 뒤 흐른 시간)만 보고 움직여서, 같은 때 같은 짓을 하면 늘 같은 결과가 난다.
// 세게 치는 것들(눈덩이, 오토바이, 간판, 쿵돌이, 회오리)은 물리 충돌 대신 game.smack / game.bop 으로 정해진 만큼만 밀친다.
import { GR, G, groups } from './groups.js';
import { clamp, smooth } from './mathx.js';

// ax 'x': 길이 +x로 간다. ax 'z': 길이 -z로 간다. u = 앞으로 간 거리, v = 오른쪽
const FR = { x: { f: [1, 0], r: [0, 1] }, z: { f: [0, -1], r: [1, 0] } };
export const frame = (ax, ox, oz) => { const { f, r } = FR[ax]; return { ax, f, r, at: (u, v = 0) => [ox + f[0] * u + r[0] * v, oz + f[1] * u + r[1] * v], uv: (x, z) => [(x - ox) * f[0] + (z - oz) * f[1], (x - ox) * r[0] + (z - oz) * r[1]] }; };
const mod = (a, n) => ((a % n) + n) % n;
// 켜졌다 꺼지는 박자. t=0부터 off초 쉬고 on초 분다. warn초 전부터 낌새가 보인다.
// 한 사람이 감당하는 무게. 무거운 물건일수록 바람과 모래에 덜 밀린다
const heft = (g) => { let k = 1; for (const p of g.players) if (p.grips) k = Math.min(k, p.speedK); return clamp(1.2 - g.cargo.mass / g.players.length / 75, g.dragging ? 0.16 : 0.3, 1.1) * clamp(k / 0.62, 0.4, 1); }; // 무거워서 느릿느릿 걸을수록 발을 땅에 박고 버틴다
const pulse = (t, c) => { const p = mod(t - (c.phase || 0), c.on + c.off); return p < c.off ? { k: 0, warn: clamp((p - (c.off - c.warn)) / c.warn, 0, 1), p } : { k: smooth(0, 0.28, p - c.off) * (1 - smooth(c.on - 0.25, c.on, p - c.off)), warn: 1, p }; };
const calm = (c, t0, t1) => { for (let t = t0; t <= t1; t += 0.1) if (pulse(t, c).k > 0.1) return false; return true; };

class Haz {
  constructor(game, id, c) { this.g = game; this.id = id; this.c = c; this.F = frame(c.ax || 'x', c.ox, c.oz); this.sOf = (u) => { const p = this.F.at(u, 0); return game.lv.project(p[0], p[1]).s; }; }
  reset() {}
  step() {}
}

// 바람: 구역 안의 모두를 한쪽으로 민다. 바위 뒤(shelter)는 안전하다.
export class Wind extends Haz {
  constructor(g, c) { super(g, 'wind', c); this.k = 0; this.warn = 0; }
  cover(x, z) { const [u, v] = this.F.uv(x, z); return this.c.shelters.some((s) => Math.abs(u - s.u) < s.w && v * this.c.dir < 1.15); }
  step(dt, g) {
    const c = this.c, b = pulse(g.now, c), was = this.k; this.k = b.k; this.warn = b.warn; if (b.warn > 0 && !this._w) { this._w = true; g.emit({ t: 'windWarn' }); } if (b.warn === 0) this._w = false; if (was === 0 && b.k > 0) g.emit({ t: 'windOn', dur: c.on });
    if (b.k <= 0) return; const a = c.acc * b.k * c.dir, R = this.F.r, inz = (x, y, z) => { const [u, v] = this.F.uv(x, z); return u > 0 && u < c.len && Math.abs(v) < c.hw + 1.2 && y > c.y - 0.5 && y < c.y + 5 && !this.cover(x, z); };
    for (const p of g.players) if (p.state !== 'gone' && inz(p.pos.x, p.pos.y, p.pos.z)) { p.body.applyImpulse({ x: R[0] * a * 50 * dt, y: 0, z: R[1] * a * 50 * dt }, true); p.blown = 0.2; }
    const cg = g.cargo; if (cg && g.phase === 'carry') { const q = cg.root.body.worldCom(), w = 0.62 * heft(g) * (cg.adj === 'slippery' || cg.adj === 'flopping' ? 1 - 0.22 * Math.min(1.6, cg.s) : 1); /* 미끄럽거나 팔딱이는 물건은 이미 버거우니 바람을 덜 탄다 */ if (inz(q.x, q.y, q.z)) for (const p of cg.parts) p.body.applyImpulse({ x: R[0] * a * w * p.m * dt, y: 0, z: R[1] * a * w * p.m * dt }, true); }
  }
  push(q) { const c = this.c, [u, v] = this.F.uv(q.x, q.z); if (u < 0 || u > c.len || Math.abs(v) > c.hw + 1.2 || q.y < c.y - 0.5 || q.y > c.y + 5 || this.cover(q.x, q.z)) return null; const k = 0.075 * c.acc * this.k * c.dir; return { x: this.F.r[0] * k, z: this.F.r[1] * k }; } // 들고 있는 물건이 바람에 휘청하는 만큼
  gates() { const c = this.c, L = [0, ...c.shelters.map((s) => s.u), c.len]; return L.slice(0, -1).map((u, i) => ({ s0: this.sOf(u + (i ? c.shelters[i - 1].w - 0.4 : 0)), s1: this.sOf(L[i + 1] - (i === L.length - 2 ? 0 : c.shelters[i].w - 0.5)), group: true, slack: 0.3, ok: (t0, t1) => calm(c, this.g.now, this.g.now + t1) })); }
}

// 길을 가로지르는 것: 눈덩이, 배달 오토바이
export class Crosser extends Haz {
  constructor(g, c) {
    super(g, c.kind, c); const pr = c.prof; let d = 0; this.P = pr.map((p, i) => { if (i) d += Math.hypot(p[0] - pr[i - 1][0], p[1] - pr[i - 1][1]); return { v: p[0], y: p[1], d }; }); this.len = d; this.T = d / c.speed;
    // 한 줄에 여럿이 앞뒤로 따라온다: 앞의 것이 끝까지 굴러간 뒤에야 처음으로 돌아가도록 나눠 맡는다
    this.items = c.lanes.flatMap((l) => { const n = Math.ceil(this.T / l.period + 0.02); return Array.from({ length: n }, (_, k) => ({ ...l, period: l.period * n, phase: l.phase + l.period * k })); }).map((l) => ({ l, v: 0, y: -40, d: 0, on: false, hit: 0, x: 0, z: 0, hop: 0 })); const tv = (v) => { for (let i = 1; i < this.P.length; i++) { const a = this.P[i - 1], b = this.P[i]; if ((v - a.v) * (v - b.v) <= 0) return (a.d + (b.d - a.d) * (v - a.v) / (b.v - a.v || 1)) / c.speed; } return 0; };
    const w = c.hw + c.r, s = Math.sign(pr[0][0]); this.tin = tv(s * w); this.tout = tv(-s * w);
  }
  phase(it, t) { return mod(t - it.l.phase, it.l.period); }
  step(dt, g) {
    const c = this.c;
    for (const it of this.items) {
      const t = this.phase(it, g.now), was = it.on; it.on = t < this.T; if (!it.on) { it.y = -40; it.hit = 0; it.hop = 0; it.near = false; continue; } if (!was) { const q = this.F.at(it.l.u, 0); g.emit({ t: 'crossStart', kind: c.kind, tin: this.tin, pos: { x: q[0], y: it.l.y ?? c.y ?? 0, z: q[1] } }); }
      it.d = t * c.speed; let i = 1; while (i < this.P.length - 1 && this.P[i].d < it.d) i++; const a = this.P[i - 1], b = this.P[i], k = (it.d - a.d) / (b.d - a.d || 1), sg = it.l.dir ?? 1;
      it.v = (a.v + (b.v - a.v) * k) * sg; it.y = a.y + (b.y - a.y) * k; it.dir = Math.sign(b.v - a.v) * sg; if (it.hop > 0) { it.hop = Math.max(0, it.hop - dt / 0.8); } it.y0 = it.y; it.y += Math.sin(it.hop * Math.PI) * 1.9;
      const p = this.F.at(it.l.u, it.v); it.x = p[0]; it.z = p[1]; if (!it.near && t > this.tin - 0.5) { it.near = true; g.emit({ t: 'crossNear', kind: c.kind, pos: { x: it.x, y: it.y, z: it.z } }); }
      if (it.hit) continue; const R = this.F.r, dir = { x: R[0] * it.dir, y: 0, z: R[1] * it.dir }, at = { x: it.x, y: it.y + c.r * 0.9, z: it.z }; let h = false;
      for (const pl of g.players) if (pl.state === 'walk' && Math.hypot(pl.pos.x - it.x, pl.pos.z - it.z) < c.r + 0.3 && Math.abs(pl.pos.y - 0.4 - at.y) < c.r + 0.6) { h = true; g.bop(pl, dir.x * c.kp, 2.6, dir.z * c.kp); }
      if (g.smack(at, c.r, dir, c.kc, c.dv, 1.4)) h = true;
      if (h) { it.hit = 1; it.hop = c.kind === 'ball' ? 0 : 1; g.emit({ t: 'crossHit', kind: c.kind, pos: { ...at } }); if (c.kind === 'ball') it.gone = this.phase(it, g.now); }
    }
  }
  gates() { const c = this.c, by = new Map(); for (const it of this.items) by.set(it.l.u, [...(by.get(it.l.u) || []), it]); return [...by].map(([u, its]) => ({ s0: this.sOf(u - c.r - 0.35), s1: this.sOf(u + c.r + 0.25), group: true, ok: (t0, t1) => { for (let t = t0; t <= t1 + 0.1; t += 0.08) for (const it of its) { const p = this.phase(it, this.g.now + t); if (p > this.tin - 0.12 && p < this.tout + 0.08) return false; } return true; } })); }
}

// 매달려 흔들리는 것: 고장 난 네온 간판
export class Swing extends Haz {
  constructor(g, c) { super(g, 'swing', c); this.items = c.items.map((l) => ({ l, a: 0, w: 0, hitT: -9 })); this.at0 = (it, t) => c.amp * Math.sin((t / c.period + it.l.phase) * Math.PI * 2); this.step(0, g); }
  step(dt, g) {
    const c = this.c; for (const it of this.items) {
      const t = g.now; it.a = this.at0(it, t); it.w = c.amp * Math.PI * 2 / c.period * Math.cos((t / c.period + it.l.phase) * Math.PI * 2); const v = c.len * Math.sin(it.a), y = c.py - c.len * Math.cos(it.a), p = this.F.at(it.l.u, v); it.x = p[0]; it.y = y; it.z = p[1]; it.v = v;
      if (Math.abs(it.a) < 0.12 && !it.sw) { it.sw = true; g.emit({ t: 'whoosh', pos: { x: it.x, y, z: it.z } }); } else if (Math.abs(it.a) > 0.3) it.sw = false;
      if (t - it.hitT < 0.9 || !dt) continue; const s = Math.sign(it.w), R = this.F.r, dir = { x: R[0] * s, y: 0, z: R[1] * s }; let h = false;
      for (const o of [-0.5, 0.5]) { const ca = Math.cos(it.a), at = { x: it.x + R[0] * o * c.half[1] * 1.3 * ca, y: y + o * c.half[1] * 1.3 * Math.sin(it.a), z: it.z + R[1] * o * c.half[1] * 1.3 * ca };
        for (const pl of g.players) { const [u] = this.F.uv(pl.pos.x, pl.pos.z), dv = (pl.pos.x - at.x) * R[0] + (pl.pos.z - at.z) * R[1]; if (pl.state === 'walk' && Math.abs(u - it.l.u) < c.half[0] + 0.3 && Math.abs(dv) < c.half[1] * 0.6 + 0.3 && Math.abs(pl.pos.y - at.y) < c.half[2] + 0.7) { h = true; g.bop(pl, dir.x * 4.2, 2.8, dir.z * 4.2); } }
        if (!h && g.smack(at, c.half[1] * 0.55, dir, c.kc, c.dv, 1.2, { u: it.l.u, F: this.F, hu: c.half[0] })) h = true; }
      if (h) { it.hitT = t; g.emit({ t: 'swingHit', pos: { x: it.x, y, z: it.z } }); }
    }
  }
  gates() { const c = this.c, lim = 0.75 + c.half[1]; return this.items.map((it) => ({ s0: this.sOf(it.l.u - c.half[0] - 0.35), s1: this.sOf(it.l.u + c.half[0] + 0.25), group: true, solo: true, ok: (t0, t1) => { for (let t = t0; t <= t1; t += 0.08) if (Math.abs(c.len * Math.sin(this.at0(it, this.g.now + t))) < lim) return false; return true; } })); }
}

// 쿵돌이: 떨다가 쿵 내려찍는 돌머리. 사람은 납작해지고, 물건은 머리로 받친다.
// 발 밑에 물건 끄트머리가 끼어 있으면 돌발을 벽으로 만들지 않는다 (끼인 물건이 튕겨 나가 단번에 박살나지 않게)
const touchesCargo = (g, it, c) => { const cg = g.cargo; if (!cg || g.phase !== 'carry') return false; let hit = false; const [hu, hv] = c.half, sh = new g.R.Cuboid(...(c.ax === 'z' ? [hv + 0.06, 1.4, hu + 0.06] : [hu + 0.06, 1.4, hv + 0.06])); g.world.intersectionsWithShape({ x: it.x, y: it.floor + 1.4, z: it.z }, { x: 0, y: 0, z: 0, w: 1 }, sh, (col) => { if (cg.colOwner.has(col.handle)) hit = true; return !hit; }); return hit; };
export class Stomp extends Haz {
  constructor(g, c) {
    super(g, 'stomp', c); this.T = c.up + c.warn + c.fall + c.down + c.rise; const [hu, hv] = c.half, R = g.R;
    this.items = c.items.map((l) => { const p = this.F.at(l.u), h = c.ax === 'z' ? [hv, 1.4, hu] : [hu, 1.4, hv]; const body = g.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p[0], c.y + c.hi + 1.4, p[1])); const col = g.world.createCollider(R.ColliderDesc.cuboid(...h).setFriction(0.4).setCollisionGroups(GR.gate), body); g.own(col, this); col.setEnabled(false); return { l, x: p[0], z: p[1], y: c.y + c.hi, body, col, floor: c.y, st: 'up', shake: 0 }; });
  }
  reset() { for (const it of this.items) { it.st = 'up'; it.y = this.c.y + this.c.hi; it.col.setEnabled(false); } }
  prog(it, t) { return mod(t - it.l.phase, this.T); }
  step(dt, g) {
    const c = this.c; for (const it of this.items) {
      const t = this.prog(it, g.now), a = c.up, b = a + c.warn, d = b + c.fall, e = d + c.down, was = it.st, inU = (x, z, m) => { const [u, v] = this.F.uv(x, z); return Math.abs(u - it.l.u) < c.half[0] + m && Math.abs(v) < c.half[1] + m; };
      it.st = t < a ? 'up' : t < b ? 'warn' : t < d ? 'fall' : t < e ? 'down' : 'rise'; it.shake = it.st === 'warn' ? (t - a) / c.warn : 0; const top = c.y + c.hi;
      if (it.st === 'warn' && was !== 'warn') g.emit({ t: 'stompWarn', pos: { x: it.x, y: top, z: it.z } });
      if (it.st === 'fall' && was !== 'fall') { it.floor = c.y; it.sq = false; }
      if (it.st === 'up' || it.st === 'warn') { it.y = top; it.col.setEnabled(false); }
      else if (it.st === 'fall') { const k = (t - b) / c.fall, y = top - c.hi * k * k; if (!it.sq && y < c.y + 1.9) { it.sq = true; const cg = g.cargo, q = cg?.root.body.worldCom(); if (cg && g.phase === 'carry' && inU(q.x, q.z, 0.35)) { let tp = -9; for (const [h] of cg.colOwner) { const cl = g.world.getCollider(h), pr = cl?.projectPoint({ x: q.x, y: c.y + 9, z: q.z }, true); if (pr) tp = Math.max(tp, pr.point.y); } it.floor = clamp(tp, c.y + 0.35, c.y + 3); g.smack({ x: q.x, y: it.floor, z: q.z }, 3, { x: 0, y: -1, z: 0 }, 0, c.dv, 0); } for (const p of g.players) if (inU(p.pos.x, p.pos.z, 0.12) && p.state !== 'gone' && it.floor < c.y + 1.3) g.flatten(p, c.fall * (1 - k) + c.down + 0.5); } it.y = Math.max(y, it.floor); }
      else if (it.st === 'down') { it.y = it.floor; if (was === 'fall') { g.emit({ t: 'stomp', pos: { x: it.x, y: it.floor, z: it.z } }); it.block = it.floor < c.y + 0.1 && !touchesCargo(g, it, c) && !g.players.some((p) => p.state !== 'flat' && inU(p.pos.x, p.pos.z, 0.36)); it.col.setEnabled(it.block); } }
      else { const k = (t - e) / c.rise; it.y = it.floor + (top - it.floor) * smooth(0, 1, k); if (k > 0.35) it.col.setEnabled(false); }
      it.body.setNextKinematicTranslation({ x: it.x, y: it.y + 1.4, z: it.z });
    }
  }
  gates() { const c = this.c; return this.items.map((it) => ({ s0: this.sOf(it.l.u - c.half[0] - 0.4), s1: this.sOf(it.l.u + c.half[0] + 0.3), group: true, ok: (t0, t1) => { for (let t = t0; t <= t1 + 0.1; t += 0.08) { const p = this.prog(it, this.g.now + t); if (p > c.up + c.warn + c.fall * 0.5 && p < this.T - c.rise * 0.45) return false; } return true; } })); }
}

// 모래 회오리: 길을 좌우로 쓸고 다닌다. 스치면 끌려가고, 가운데 들어가면 붕 떠서 빙글빙글
export class Twister extends Haz {
  constructor(g, c) { super(g, 'twister', c); this.items = c.items.map((l) => ({ l, x: 0, y: 0, z: 0, v: 0 })); this.vAt = (it, t) => c.amp * Math.sin((t / c.period + it.l.phase) * Math.PI * 2); this.step(0, g); }
  step(dt, g) {
    const c = this.c; for (const it of this.items) {
      it.v = this.vAt(it, g.now); const p = this.F.at(it.l.u, it.v); it.x = p[0]; it.z = p[1]; it.y = g.lv.project(p[0], p[1]).y; if (!dt) continue;
      for (const pl of g.players) { if (pl.state === 'gone') continue; const dx = pl.pos.x - it.x, dz = pl.pos.z - it.z, d = Math.hypot(dx, dz) || 1e-3; if (d > c.r * 1.7 || pl.pos.y > it.y + 4) continue; const k = 1 - smooth(c.r * 0.7, c.r * 1.7, d), held = pl.grips && g.dragging, a = 50 * dt * (held ? 0.35 : 1); /* 아주 무거운 것을 붙잡고 있으면 닻처럼 버틴다 */ pl.body.applyImpulse({ x: (-dz / d * 16 - dx / d * 9) * k * a, y: 0, z: (dx / d * 16 - dz / d * 9) * k * a }, true); if (!held && d < c.r * 0.72 && g.now - (pl.spunT ?? -9) > 2) { pl.spunT = g.now; g.bop(pl, -dz / d * 3.4, 6.4, dx / d * 3.4); g.emit({ t: 'spun', pos: { x: it.x, y: it.y, z: it.z } }); } }
      const cg = g.cargo; if (!cg || g.phase !== 'carry' || !cg.touched) continue; const q = cg.root.body.worldCom(), dx = q.x - it.x, dz = q.z - it.z, d = Math.hypot(dx, dz) || 1e-3; if (d > c.r * 1.6 || q.y > it.y + 3.6) continue;
      const k = 1 - smooth(c.r * 0.6, c.r * 1.6, d), m = clamp(45 / cg.mass, 0.3, 1.15), up = q.y - it.y < 2.2 ? 18 * cg.gScale * 0.55 + 12 * m : 6; for (const b of cg.parts) b.body.applyImpulse({ x: (-dz / d * 13 - dx / d * 7) * k * m * b.m * dt, y: up * k * b.m * dt, z: (dx / d * 13 - dz / d * 7) * k * m * b.m * dt }, true); cg.root.body.applyTorqueImpulse({ x: 0, y: cg.root.I.y * 9 * k * m * dt, z: 0 }, true); if (k > 0.5 && g.now - (it.sp ?? -9) > 1.5) { it.sp = g.now; g.emit({ t: 'spun', pos: { x: it.x, y: it.y, z: it.z } }); }
    }
  }
  gates() { const c = this.c; return this.items.map((it) => ({ s0: this.sOf(it.l.u - c.r - 0.5), s1: this.sOf(it.l.u + c.r + 0.2), group: true, anchor: true, side: 0, ok(t0, t1) { const n = this.now(); for (const sd of [1, -1]) { let good = true; for (let t = t0; t <= t1 && good; t += 0.1) if (this.vAt(it, n + t) * sd > 0.35) good = false; if (good) { this.side = sd; return true; } } return false; }, now: () => this.g.now, vAt: this.vAt })); } // 회오리가 저쪽에 가 있는 동안 반대쪽으로 돌아간다
}

// 저절로 흐르는 바닥: 시장 벨트(늘 흐름), 모래 폭포(박자 맞춰 쏟아짐)
export class Belt extends Haz {
  constructor(g, c) {
    super(g, c.kind || 'belt', c); const R = g.R; this.items = c.items.map((l) => {
      const p = this.F.at(l.u), hx = c.ax === 'z' ? c.hw : l.w / 2, hz = c.ax === 'z' ? l.w / 2 : c.hw, slope = c.slope || 0, y = c.y + (l.u) * slope, body = g.world.createRigidBody(R.RigidBodyDesc.kinematicVelocityBased().setTranslation(p[0], y, p[1])), a = Math.atan(slope);
      const d = R.ColliderDesc.cuboid(hx, 0.1, hz * (c.ax === 'z' ? 1 / Math.cos(a) : 1)).setTranslation(0, -0.1 + 0.012, 0).setFriction(c.mu ?? 0.7).setCollisionGroups(GR.static); if (c.ax === 'z') d.setRotation({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) });
      const col = g.world.createCollider(d, body); g.own(col, this); return { l, body, col, home: { x: p[0], y, z: p[1] }, k: c.on ? 0 : 1, warn: 0, hx, hz };
    });
  }
  step(dt, g) {
    const c = this.c, R = this.F.r; for (const it of this.items) {
      const q = g.dragging && g.phase === 'carry' ? g.cargo?.root.body.worldCom() : null, on = q && Math.abs(q.x - it.home.x) < it.hx + 0.6 && Math.abs(q.z - it.home.z) < it.hz + 0.6; it.hv = (it.hv ?? 1) + ((on ? c.on ? 0.4 : 0.5 : 1) - (it.hv ?? 1)) * 0.08; // 끌어야 할 만큼 무거운 것이 올라오면 벨트도 모래도 버거워서 느려진다
      if (c.on) { const b = pulse(g.now, { ...c, phase: it.l.phase }); if (b.k > 0 && it.k === 0) g.emit({ t: 'pour', pos: it.home, dur: c.on }); if (b.warn > 0 && !it.w) g.emit({ t: 'pourWarn', pos: it.home }); it.w = b.warn > 0; it.k = b.k; it.warn = b.warn; }
      else it.k = it.hv;
      it.body.setTranslation(it.home, false); const v = c.speed * it.l.dir * it.k * (c.on ? it.hv : 1); it.body.setLinvel({ x: R[0] * v, y: 0, z: R[1] * v }, true);
      if (c.push && it.k > 0) { // 쏟아지는 모래가 몸을 때린다
        for (const p of g.players) if (p.state === 'walk' && Math.abs(p.pos.x - it.home.x) < it.hx + 0.2 && Math.abs(p.pos.z - it.home.z) < it.hz && Math.abs(p.pos.y - it.home.y) < 3) p.body.applyImpulse({ x: R[0] * it.l.dir * c.push * 50 * it.k * dt * (p.grips ? heft(g) : 1), y: 0, z: R[1] * it.l.dir * c.push * 50 * it.k * dt * (p.grips ? heft(g) : 1) }, true);
        const cg = g.cargo; if (cg && g.phase === 'carry') { const q = cg.root.body.worldCom(), h = heft(g); if (Math.abs(q.x - it.home.x) < it.hx + 0.3 && Math.abs(q.z - it.home.z) < it.hz + 0.2 && Math.abs(q.y - it.home.y) < 3) for (const b of cg.parts) b.body.applyImpulse({ x: R[0] * it.l.dir * c.push * 0.8 * h * b.m * it.k * dt, y: cg.lift > 0 ? -9 * b.m * it.k * dt : 0, z: R[1] * it.l.dir * c.push * 0.8 * h * b.m * it.k * dt }, true); }
      }
    }
  }
  gates() { const c = this.c; return c.on ? this.items.map((it) => ({ s0: this.sOf(it.l.u - it.l.w / 2 - 0.3), s1: this.sOf(it.l.u + it.l.w / 2 + 0.2), group: true, rush: true, ok: (t0, t1) => calm({ ...c, phase: it.l.phase }, this.g.now + Math.max(0, t0 - 0.15), this.g.now + t1) })) : c.speed > 1.3 ? this.items.map((it) => ({ s0: this.sOf(it.l.u - it.l.w / 2), s1: this.sOf(it.l.u + it.l.w / 2), group: true, rush: true, ok: () => true })) : []; }
  // 봇: 벨트 위에서는 거슬러 올라가는 쪽으로 붙는다
  lean(x, z) { const [u] = this.F.uv(x, z); if (this.c.on) return 0; for (const it of this.items) if (Math.abs(u - it.l.u) < it.l.w / 2 + 0.9) return -it.l.dir * Math.min(1.5, 0.2 + 0.52 * this.c.speed); return 0; }
}

// 무너지는 다리: 밟으면 금이 가고, 조금 뒤 통째로 꺼진다. 한참 지나면 돌이 다시 떠오른다.
export class Crumble extends Haz {
  constructor(g, c) {
    super(g, 'crumble', c); const R = g.R; this.byCol = new Map(); this.items = []; for (let i = 0; i < c.n; i++) {
      const u = (i + 0.5) * c.w, p = this.F.at(u), h = c.ax === 'z' ? [c.hw, 0.3, c.w / 2 - 0.004] : [c.w / 2 - 0.004, 0.3, c.hw], solid = c.solid.includes(i);
      const body = g.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p[0], c.y - 0.3, p[1])), col = g.world.createCollider(R.ColliderDesc.roundCuboid(h[0] - 0.02, h[1] - 0.02, h[2] - 0.02, 0.02).setFriction(0.7).setCollisionGroups(GR.static), body); /* 모서리를 둥글려 낮게 든 물건이 틈에 걸리지 않게 */ g.own(col, this); const it = { i, u, x: p[0], z: p[1], body, col, solid, st: 'ok', t: 0, y: c.y, vy: 0 }; this.byCol.set(col.handle, it); this.items.push(it);
    }
  }
  reset() { for (const it of this.items) { it.st = 'ok'; it.t = 0; it.y = this.c.y; it.vy = 0; it.col.setEnabled(true); it.body.setTranslation({ x: it.x, y: it.y - 0.3, z: it.z }, true); } }
  _press(it, g) { if (it.solid || it.st !== 'ok') return; it.st = 'crack'; it.t = 0; g.emit({ t: 'crackle', pos: { x: it.x, y: it.y, z: it.z } }); }
  stepOn(p, h) { this._press(this.byCol.get(h), this.g); }
  step(dt, g) {
    const c = this.c, cg = g.cargo; if (cg && g.phase === 'carry' && (g.dragging || !g.holders)) { const q = cg.root.body.worldCom(), [u, v] = this.F.uv(q.x, q.z), i = Math.floor(u / c.w); if (i >= 0 && i < c.n && Math.abs(v) < c.hw + 0.4 && q.y - c.y < 2.4 && q.y > c.y - 0.5 && (cg.gScale > 0.05)) this._press(this.items[i], g); }
    for (const it of this.items) {
      it.t += dt; if (it.st === 'crack' && it.t > c.hold * (g.dragging ? 3.6 : g.holders === 1 && g.combo?.noun.id === 'sloth' ? 1.6 : 1) /* 혼자 끌다시피 드는 것은 한참 뒤에 딸려 오므로 돌이 그만큼 더 버틴다 */) { it.st = 'fall'; it.t = 0; it.vy = 0; it.col.setEnabled(false); g.emit({ t: 'crumble', pos: { x: it.x, y: it.y, z: it.z } }); }
      else if (it.st === 'fall') { it.vy -= 20 * dt; it.y = Math.max(-6, it.y + it.vy * dt); if (it.t > c.back) { it.st = 'back'; it.t = 0; it.y = c.y - 5; g.emit({ t: 'stoneBack', pos: { x: it.x, y: c.y, z: it.z } }); } }
      else if (it.st === 'back') { const k = smooth(0, 1.1, it.t); it.y = c.y - 5 * (1 - k) * (1 - k); if (it.t > 1.1) { const on = (x, y, z) => Math.abs(x - it.x) < 1.6 && Math.abs(z - it.z) < c.hw + 0.4 && y < c.y + 0.75 && y > c.y - 3; const q = cg?.root.body.worldCom(); if (!g.players.some((p) => on(p.pos.x, p.pos.y - 0.6, p.pos.z)) && !(q && on(q.x, q.y - 0.5, q.z))) { it.st = 'ok'; it.y = c.y; it.col.setEnabled(true); } else it.t = 1.1; } }
      it.body.setNextKinematicTranslation({ x: it.x, y: it.y - 0.3, z: it.z });
    }
  }
  gates() { // 단단한 돌과 돌 사이가 한 구간
    if (this._gt) return this._gt; const G = [], c = this.c; for (let i = 0; i < c.n; i++) { if (this.items[i].solid) continue; let j = i; while (j + 1 < c.n && !this.items[j + 1].solid) j++; const run = this.items.slice(i, j + 1); G.push({ s0: this.sOf(i * c.w), s1: this.sOf((j + 1) * c.w), group: true, rush: true, slack: 0.4, ok: () => run.every((q) => q.st === 'ok') }); i = j; } return (this._gt = G);
  }
}

// 타고 가는 것: 곤돌라, 경사 승강기. 물건과 사람이 다 타면 종을 치고 떠난다. 한쪽에 몰리면 기운다.
export class Ride extends Haz {
  constructor(g, c) {
    super(g, c.kind, c); const R = g.R, [hu, hv] = c.half; this.L = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]); this.s0 = g.lv.project(c.a[0], c.a[2]).s; this.s1 = g.lv.project(c.b[0], c.b[2]).s;
    this.body = g.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(...c.a)); const add = (h, p) => { const col = g.world.createCollider(R.ColliderDesc.roundCuboid(h[0] - 0.03, h[1] - 0.03, h[2] - 0.03, 0.03).setTranslation(...p).setFriction(c.mu ?? 0.5).setCollisionGroups(GR.bridge), this.body); g.own(col, this); };
    add([hu, 0.1, hv], [0, -0.1, 0]); if (c.side) for (const d of [-1, 1]) add([hu, c.side / 2, 0.06], [0, c.side / 2, d * (hv - 0.06)]);
    // 순한맛 차단봉: 사람만 막는다(물건은 지나간다). 정류장에 붙어 있을 때만 그쪽이 열린다
    this.bars = []; if (g.diff.rails) { const bar = (body, p, h, at, ride) => { const col = g.world.createCollider(R.ColliderDesc.cuboid(...h).setTranslation(...p).setFriction(0).setCollisionGroups(groups(G.GATE, G.PLAYER)), body || undefined); this.bars.push({ col, at, p, ride, open: false }); };
      for (const [d, at] of [[-1, 'A'], [1, 'B']]) { bar(this.body, [d * (hu + 0.06), 0.8, 0], [0.05, 0.8, hv], at, true); const e = at === 'A' ? c.a : c.b; bar(null, [e[0] + d * (hu + 0.2), e[1] + 0.8, e[2]], [0.05, 0.8, hv + 0.12], at, false); } }
    this.reset();
  }
  reset() { this.st = 'A'; this.u = 0; this.t = 0; this.roll = this.pitch = this.vr = this.vp = 0; this.bell = 0; this._put(true); }
  get pos() { const { a, b } = this.c, k = this.u; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  _put(now) { for (const b of this.bars) { const o = b.at === this.st; if (o !== b.open) { b.open = o; b.col.setEnabled(!o); } } const p = this.pos, cr = Math.cos(this.roll / 2), sr = Math.sin(this.roll / 2), cp = Math.cos(this.pitch / 2), sp = Math.sin(this.pitch / 2); this.q = { x: sr * cp, y: sr * sp, z: cr * sp, w: cr * cp }; const t = { x: p[0], y: p[1], z: p[2] }; if (now) { this.body.setTranslation(t, true); this.body.setRotation(this.q, true); } else { this.body.setNextKinematicTranslation(t); this.body.setNextKinematicRotation(this.q); } }
  on(x, y, z, m = 0) { const p = this.pos, [hu, hv] = this.c.half; return Math.abs(x - p[0]) < hu + m && Math.abs(z - p[2]) < hv + 0.2 && y > p[1] - 0.6 && y < p[1] + 4; }
  step(dt, g) {
    const c = this.c, cg = g.cargo, q = cg?.root.body.worldCom(), P = g.players.filter((p) => p.state !== 'gone'), onP = P.filter((p) => this.on(p.pos.x, p.pos.y - 0.9, p.pos.z, -0.1)), cOn = !!q && g.phase === 'carry' && this.on(q.x, q.y - 0.4, q.z, -0.15), near = P.some((p) => p.s < this.s0 + 1 && !onP.includes(p)); this.t += dt;
    const all = onP.length === g.players.length, go = (st) => { this.st = st; this.t = 0; };
    if (this.st === 'A') { const ready = onP.length && (cOn || (q && g.cargoS > this.s1 - 1.5)); if (ready) { if (!this.bell) g.emit({ t: 'bell', pos: { x: this.pos[0], y: this.pos[1] + 2, z: this.pos[2] } }); this.bell += dt * (all ? 1 : 0.22); if (this.bell > 1) { this.bell = 0; go('go'); g.emit({ t: 'rideGo', kind: c.kind, dur: c.time }); } } else this.bell = Math.max(0, this.bell - dt * 3); }
    else if (this.st === 'go' || this.st === 'back') { const k = clamp(this.t / (this.st === 'go' ? c.time : c.time * 0.7), 0, 1), e = k * k * (3 - 2 * k); this.u = this.st === 'go' ? e : 1 - e; if (k >= 1) { go(this.st === 'go' ? 'B' : 'A'); g.emit({ t: 'rideStop', kind: c.kind, pos: { x: this.pos[0], y: this.pos[1], z: this.pos[2] } }); } }
    else if (this.st === 'B' && !onP.length && near && this.t > (cOn ? 1.4 : 0.8)) { go('back'); g.emit({ t: 'rideGo', kind: c.kind, dur: c.time * 0.7 }); }
    // 기울기: 무게가 몰린 쪽으로
    let mr = 0, mp = 0; const p0 = this.pos, add = (x, z, m) => { mr += m * (z - p0[2]); mp += m * (x - p0[0]); }; for (const p of onP) add(p.pos.x, p.pos.z, 50); if (cOn) add(q.x, q.z, Math.min(110, cg.mass * cg.gScale));
    const free = this.st === 'A' || this.st === 'B' ? 0.35 : 1, sway = this.st === 'go' ? Math.sin(this.t * 1.7) * (c.sway || 0) * Math.sin(Math.PI * this.u) : 0, tr = clamp(mr * c.tilt * free / 100, -c.max, c.max) + sway, tp = clamp(-mp * c.tilt * 0.4 * free / 100, -c.max, c.max) * 0.5;
    if (cOn && cg.adj === 'slippery' && g.holders) { const k = 1.1 + 1.3 * Math.min(1.6, cg.s), vx = this._px ? (p0[0] - this._px[0]) / dt : 0, vz = this._px ? (p0[2] - this._px[2]) / dt : 0; for (const p of cg.parts) { const v = p.body.linvel(); p.body.applyImpulse({ x: (vx - v.x) * k * p.m * dt, y: 0, z: (vz - v.z) * k * p.m * dt }, true); } } this._px = p0; // 붙들고 있으면 미끄러운 물건도 바닥을 따라온다
    this.vr += ((tr - this.roll) * 16 - this.vr * 3.2) * dt; this.vp += ((tp - this.pitch) * 16 - this.vp * 3.2) * dt; this.roll += this.vr * dt; this.pitch += this.vp * dt; this._put(false);
  }
  gates() { const h = this.c.half[0]; return [{ s0: this.s0 - h - 0.1, s1: this.s0 - h + 0.3, group: true, ok: () => this.st === 'A' && this.t > 0.2 || (this.st === 'B' && this.g.cargoS > this.s0 + h + 1) }]; }
}
