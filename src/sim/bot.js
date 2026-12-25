// 자동 배달원. 첫 화면 뒤에서 시범을 보이고, 180가지 조합이 전부 배달되는지 시험할 때도 쓴다.
import { LEVER, DROP } from './game.js';
import { clamp, wrapPi } from './mathx.js';
import { GR } from './groups.js';
import { endure, loadOf } from './carry.js';

const DROPZ = DROP.z;
const cs0 = (g) => g.cargoS ?? 0;
const LONG = { cake: 1.3, giraffe: 1.2, fish: 1.15 }; // 앞뒤로 긴 물건
export class Bot {
  constructor(game, idx, o = {}) { this.g = game; this.lv = game.lv; this.idx = idx; this.o = o; this.gates = game.hazards.flatMap((h) => h.gates?.() ?? []).filter((x) => x.group); this.jumps = game.hazards.flatMap((h) => h.jumps?.() ?? []); this.reset(); }
  reset() { this.angle = 0; this.stuckT = 0; this.bestS = -1; this.wait = 0; this.regrip = 0; this.settle = 0; this.jumpT = 0; this.tries = 0; this.t = 0; this.open = null; this.gw = 0; this.waitT = 0; this.rest = 0; this.hist = []; this.fix = false; this.mate = false; this.offT = 0; this.restS = undefined; }
  get me() { return this.g.players.find((p) => p.idx === this.idx); }

  think() {
    const out = this._think(), g = this.g, p = this.me, wd = g.wind; if (!p || p.state !== 'walk' || g.phase !== 'carry') return out;
    // 멈춰 있어도 바람에는 맞서 버틴다
    if (wd && wd.k > 0.05 && Math.hypot(out.x, out.z) < 0.35 && p.pos.y > wd.c.y - 0.5) { const m = this.lv.project(p.pos.x, p.pos.z); if (Math.abs(m.d) < 3 && m.s > wd.sOf(0) && m.s < wd.sOf(wd.c.len) && !wd.cover(p.pos.x, p.pos.z)) out.z = -wd.c.dir * wd.k * 0.75; }
    this._edge(p, out); return out;
  }
  // 옆이나 뒤로 갈 때 발밑이 끊기면 그쪽으로는 가지 않는다
  _edge(p, out) {
    const l = Math.hypot(out.x, out.z); if (l < 0.05 || out.jump || !p.grounded) return; const D = this.lv.project(p.pos.x, p.pos.z), at = this.lv.at(D.s, {}), f = (out.x * at.tx + out.z * at.tz) / l; if (f > 0.75 && D.d < 1.2) return; if (this.jumps.some((j) => p.pos.x > j.x0 - 1.3 && p.pos.x < j.x1 + 1.3 && Math.abs(p.pos.z - j.z) < 1.8)) return;
    const y = p.pos.y, ok = (dx, dz) => this._floor(p.pos.x + dx * 0.62, y, p.pos.z + dz * 0.62), x = out.x / l, z = out.z / l; if (ok(x, z)) return;
    const c = this.lv.at(D.s + 0.4, {}); let tx = c.x - p.pos.x, tz = c.z - p.pos.z; const t = Math.hypot(tx, tz) || 1; tx /= t; tz /= t; if (ok(tx, tz)) { out.x = tx * Math.min(0.7, l); out.z = tz * Math.min(0.7, l); } else out.x = out.z = 0; // 끊긴 쪽이면 길 가운데로
  }
  _think() {
    const g = this.g, L = this.lv, B = L.bot, p = this.me, out = { x: 0, z: 0, jump: false, grab: false, giveup: false };
    if (!p || p.state !== 'walk') return out;
    this.t += 1 / 60;
    const go = (tx, tz, sp = 1, stop = 0.12) => { const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz); if (d > stop) { const k = Math.min(1, d * 2.2) * sp / d; out.x = dx * k; out.z = dz * k; } return d; };
    if (g.phase === 'ready' && this.t < (this.o.lag ?? 0)) return out; // 뜸을 들이면 장애물 박자가 달라진다
    if (g.phase === 'ready') {
      this.reset();
      if (g.players[g.puller] === p) { const d = go(LEVER.x, LEVER.z + 1.1); if (d < 0.5 && g.phaseT > (this.o.leverDelay ?? 0.4)) out.grab = true; }
      return out;
    }
    if (g.phase === 'spin') return out;
    const cg = g.cargo; if (!cg || (g.phase !== 'carry' && g.phase !== 'reveal')) return out;
    const c = cg.root.body.worldCom(), cs = L.project(c.x, c.z).s, duo = g.players.length > 1;
    const other = duo ? g.players.find((q) => q !== p) : null;
    const inR = (q) => !!q && cs0(g) > q[0] && cs0(g) < q[1], onBr = inR(B.slow);
    // 끌고 가야 하는 물건은 다리에서 앞에 서서 당긴다. 둘 다 뒤에 남았으면 같이 뒤에서 민다.
    let front = duo ? this.idx === (this.o.front ?? 0) : g.dragging && inR(B.pull);
    if (duo && front && onBr && !p.grips && L.project(p.pos.x, p.pos.z).s < cs0(g) - 0.3 && this.stuckT > 1.5) front = false;
    const at = L.at(cs, {}), my = L.project(p.pos.x, p.pos.z);
    const delicate = cg.frag > 1.6 || cg.combo.noun.id === 'glass' || (cg.combo.noun.id === 'cake');

    if (g.phase === 'reveal') { // 떨어질 자리에서 비켜서 기다린다
      const side = duo ? (front ? -1 : 1) : 1; go(0, DROPZ + side * 2.4, 0.9, 0.3); return out;
    }
    // 진행이 멈췄는지
    if (cs > this.bestS + 0.35) { this.bestS = cs; this.stuckT = 0; } else this.stuckT += 1 / 60;
    if (this.stuckT > (this.gateWait || onBr ? (this.gates.length ? 14 : 9) : 4.5)) { this.stuckT = 0; this.bestS = cs - 0.2; this.tries++; this.regrip = 0.5; this.angle = [0, 0.7, -0.7, 1.2, -1.2, 0.35, -0.35][this.tries % 7]; }

    if (!p.grips) {
      this.held = 0; this.fix = false; this.hist.length = 0;
      this.calmT = 0; if (this.rest > 0) { // 쉬는 중: 둘 다 손힘이 돌아오면 다시 잡는다
        this.rest += 1 / 60; this.stuckT = 0; const fly = cg.lift > 0, full = fly ? this.rest > 0.5 : g.players.every((q) => q.state !== 'walk' || q.power > 0.93), v = cg.root.body.linvel(), calm = fly || Math.hypot(v.x, v.y, v.z) < 0.35; if (!(full && calm) && this.rest < (fly ? 0.9 : 4)) { this._hazard(p, out, false); return out; } this.rest = 0; if (full) this.restS = cs;
      }
      if (this.regrip > 0) { this.regrip -= 1 / 60; go(p.pos.x - at.tx * 0.5 * (front ? -1 : 1), p.pos.z - at.tz * 0.5 * (front ? -1 : 1), 0.7); return out; }
      // 잡을 자리: 앞사람은 진행 방향 앞, 뒷사람(혼자)은 뒤
      const sd = front ? 1 : -1, a = Math.atan2(at.tx * sd, at.tz * sd) + this.angle;
      this.offT = (this.offT || 0) + 1 / 60; const n = g.nearCargo(p), ca = Math.atan2(p.pos.x - c.x, p.pos.z - c.z), da = wrapPi(a - ca), R = Math.max(1.35, Math.hypot(p.pos.x - c.x, p.pos.z - c.z));
      const hid = R > 1.6 && g.world.castRay(new g.R.Ray({ x: p.pos.x, y: p.pos.y, z: p.pos.z }, { x: (c.x - p.pos.x) / R, y: 0, z: (c.z - p.pos.z) / R }), R - 0.6, true, undefined, GR.worldRay);
      if (hid && Math.abs(cs - my.s) > 0.8) { const q = L.at(my.s, {}), w = L.at(my.s + clamp(cs - my.s, -1.4, 1.4), {}), off = Math.abs(my.d) > 0.7; go(off ? q.x : w.x, off ? q.z : w.z, 1); } // 벽 너머에 있으면 길을 따라 돌아간다
      else if (Math.abs(da) > 0.5 && R < 4.5 && !(duo && this.offT > 3.5 && R < 2.4) && !(cg.lift > 0 && !cg.tied && R < 3.2)) { // 돌아갈 자리가 없으면 선 자리에서 잡는다 // 물건을 빙 돌아간다
        const na = ca + clamp(da, -0.7, 0.7), rr = Math.max(1.75, Math.min(R, 2.4));
        let tx = c.x + Math.sin(na) * rr, tz = c.z + Math.cos(na) * rr; go(tx, tz, 1);
        // 좁은 데서는 옆으로 비비며 지난다
        if (this.stuckT > 1.8 && n && n.d < 0.6) { out.jump = Math.floor(this.t * 2) % 2 === 0; }
      } else {
        const d = go(c.x, c.z, 0.85, 0.2); const fly = cg.lift > 0; out.grab = !!n && n.d < (fly ? 1.15 : 0.62); if (fly && n && d < 1.4 && c.y - p.pos.y > 1.25) out.jump = !p.lastJumpPress; // 떠오르기 시작했으면 뛰어서 잡는다
        const f = Math.atan2(c.x - p.pos.x, c.z - p.pos.z); if (out.grab && Math.abs(wrapPi(f - p.yaw)) > 0.7) out.grab = false;
      }
      this._hazard(p, out, false);
      return out;
    }
    // 든 다음
    out.grab = true; this.held += 1 / 60; this.offT = 0;
    if (this.regrip > 0) { out.grab = false; return out; }
    if (this.held < 0.45) { this.mate = false; return out; }
    if (duo && other.grips) this.mate = true; if (!this.o.never && this._tired(p, duo ? other : null, my.s, cs, duo ? L.project(other.pos.x, other.pos.z).s : my.s)) { this.rest = 0.01; out.grab = false; return out; }
    if (duo && !other.grips) { const bad = Math.max(this._risk(my.s, p), this._risk(cs, null)) > 1, far = Math.hypot(other.pos.x - p.pos.x, other.pos.z - p.pos.z) > 4; if (other.state !== 'gone' && this.held < 6 && !bad) { if (far && p.grounded && g.lean.m < 0.4 && !(cg.lift > 0)) out.grab = false; return out; } } // 짝을 기다린다. 멀리 있으면 내려놓고, 위험한 자리면 혼자서라도 빠져나온다
    // 도착: 발판 가운데에 물건을 둔다
    const goal = L.len - 0.05;
    if (cs > goal - 1.3) { const dx = L.pad.x - c.x, dz = L.pad.z - c.z, d = Math.hypot(dx, dz); if (d > 0.35) { out.x = dx / d * 0.6; out.z = dz / d * 0.6; } return out; }
    const lead = L.at(Math.min(L.len + 0, my.s + 1.3), {}); let lx = lead.x, lz = lead.z;
    if (my.s >= L.len - 1.3 && front) { lx += at.tx * 2; lz += at.tz * 2; }
    const lane = B.lane?.(g, p); if (lane != null) lx = lane; // 무거우면 비탈길로
    let lean = 0; for (const h of g.hazards) if (h.lean) lean = h.lean(p.pos.x, p.pos.z) || lean; { const o = this.open; if (o?.side && !(o.anchor && g.dragging) && my.s > o.s0 - 2.6 && Math.min(my.s, cs - 1) < o.s1 + 0.3) lean = o.side * 2.3; } if (lean) { lx += -at.tz * lean; lz += at.tx * lean; }
    let dx = lx - p.pos.x, dz = lz - p.pos.z; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    // 물건 가운데가 길 가운데에 오게
    if (!lean && (B.center?.(g, p) ?? true)) { const w = 0.35; dx += (at.x - c.x) * w * Math.abs(at.tz); dz += (at.z - c.z) * w * Math.abs(at.tx); }
    let blow = 0; { const wd = g.wind; if (wd && wd.k > 0.05 && Math.abs(my.d) < 3 && p.pos.y > wd.c.y - 0.5 && my.s > wd.sOf(0) && my.s < wd.sOf(wd.c.len) && !wd.cover(p.pos.x, p.pos.z)) { blow = wd.k; dz -= wd.c.dir * wd.k * 0.75; } } // 바람에 맞서 버틴다
    let sp = (delicate ? 0.72 : 0.95) * (this.o.speed ?? 1);
    if (cg.adj === 'slippery') sp *= (cg.s > 1.6 ? 0.55 : 0.75) + (duo ? 0.3 : 0);
    if (cg.adj !== 'fragile' && this.gates.some((w) => (w.rush || (g.diff.id > 0 && cg.adj === 'slippery' && this.o.dash)) && Math.max(my.s, cs) + 1.3 > w.s0 - 1.2 && Math.min(my.s, cs) - 1 < w.s1)) sp = Math.max(sp, 0.92); // 모래 폭포 밑은 단숨에
    this.spd = sp * (cg.adj === 'flopping' ? (cg.s > 1.2 ? 0.6 : 0.8) : 1);
    if (cg.adj === 'flopping') { sp *= 0.9; if ((this.settle -= 1 / 60) > 0 || (cg.s > 1.2 && cg._winding && cg.flopT - cg.flopClock < 0.12)) { if (blow) out.z = clamp(dz, -1, 1); return out; } }
    if (p.stretch > 0.35) { // 팔이 늘어나면 물건 쪽으로
      const gx = p.gripCenter.x - p.pos.x, gz = p.gripCenter.z - p.pos.z, gd = Math.hypot(gx, gz) || 1, k = clamp((p.stretch - 0.35) * 1.8, 0, 1.4); dx = dx * (1 - 0.6 * Math.min(1, k)) + gx / gd * k; dz = dz * (1 - 0.6 * Math.min(1, k)) + gz / gd * k;
    }
    if (!duo && front && my.s < cs - 0.4) { this.regrip = 0.3; out.grab = false; return out; }
    if (duo && other.grips) { const gap = Math.abs(my.s - L.project(other.pos.x, other.pos.z).s); if (front && other.stretch > 0.4) sp *= 0.45; if (!front && gap < 1.35 && !g.dragging) sp *= 0.6; }
    const n2 = Math.hypot(dx, dz); if (n2 > 1) { dx /= n2; dz /= n2; }
    out.x = dx * sp; out.z = dz * sp;
    // 문틀에 걸리면 뒤로 살짝 뺐다가 다시
    if (this.stuckT > 2.2 && this.stuckT < 2.7) { out.x *= -0.7; out.z *= -0.7; }
    if (this.stuckT > 3.2 && this.stuckT < 3.3) out.jump = true;
    this._hazard(p, out, true); if (!this.o.never) this._balance(p, out, at); if (this.gateWait !== true && !out.jump && !(this.pass > 0)) this._brake(out);
    if (cg.adj === 'floaty' && g.combo.noun.id === 'fridge') { const m = Math.hypot(out.x, out.z); this.ramp = m < 0.05 ? 0 : Math.min(1, (this.ramp ?? 0) + 1 / 50); const k = Math.min(1, 0.35 + this.ramp * 0.65); out.x *= k; out.z *= k; } // 살살 출발해야 냉장고 문이 안 열린다
    if (cg.adj === 'slippery') { const o = this._sm ||= { x: 0, z: 0 }, dx = out.x - o.x, dz = out.z - o.z, l = Math.hypot(dx, dz), m = (cg.s > 1.6 ? 1.9 : 3) / 60, k = l > m ? m / l : 1; o.x += dx * k; o.z += dz * k; out.x = o.x; out.z = o.z; } else this._sm = null; // 미끄러운 것은 방향도 속도도 살살 바꾼다
    return out;
  }

  // 물건이 벽으로 곧장 가고 있으면 벽 쪽 속도만 줄인다 (사람도 모퉁이 앞에서는 천천히 돈다)
  _brake(out) {
    const g = this.g, l = Math.hypot(out.x, out.z); if (l < 0.1 || g.dragging) return; const c = g.cargo.root.body.worldCom(), e = 0.78 * (LONG[g.combo.noun.id] ?? 0.95), dx = out.x / l, dz = out.z / l;
    for (const a of [0, 0.6, -0.6]) { const ca = Math.cos(a), sa = Math.sin(a), rx = dx * ca - dz * sa, rz = dx * sa + dz * ca, h = g.world.castRayAndGetNormal(new g.R.Ray({ x: c.x, y: c.y, z: c.z }, { x: rx, y: 0, z: rz }), 2.6, true, undefined, GR.worldRay); if (!h || Math.abs(h.normal.y) > 0.6) continue;
      const n = h.normal, nl = Math.hypot(n.x, n.z) || 1, nx = n.x / nl, nz = n.z / nl, gap = h.timeOfImpact * Math.max(0.2, -(rx * nx + rz * nz)) - e, vn = -(out.x * nx + out.z * nz), ok = Math.max(0.08, gap * 0.75); if (vn > ok) { out.x += nx * (vn - ok); out.z += nz * (vn - ok); } }
  }
  // 발밑이 있는 곳인지 (난간 없는 길에서 옆으로 받치다 떨어지지 않게)
  _floor(x, y, z) { const h = this.g.world.castRay(new this.g.R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), 1.9, true, undefined, GR.groundRay); return !!h; }
  // 기우는 쪽으로 발을 옮긴다. delay초 늦게 알아차린다 (사람 흉내)
  _balance(p, out, at) {
    const L = this.g.lean, H = this.hist; H.push([L.x + L.vx * 0.18, L.z + L.vz * 0.18]); const n = Math.round((this.o.delay ?? 0.12) * 60); if (H.length > n + 1) H.shift(); if (this.g.dragging) return;
    if (this.jumps.some((j) => p.pos.x > j.x0 - 1.3 && p.pos.x < j.x1 + 0.6 && Math.abs(p.pos.z - j.z) < 1.8)) return; // 구멍을 건너는 중에는 앞만 본다
    const sr = this.lv.project(p.pos.x, p.pos.z).s, rush = this.gates.some((w) => w.rush && sr > w.s0 - 0.6 && sr < w.s1 + 0.6) || (p.grounded && Math.hypot(p.groundVel.x, p.groundVel.z) > 0.25 && !(this.lv.bot.slow && sr > this.lv.bot.slow[0] - 1));
    const [x, z] = H[0], m = Math.hypot(x, z); if (m > (this.o.see ?? 0.26) * (rush ? 0.5 : 1)) this.fix = true; else if (m < 0.09) this.fix = false; if (!this.fix || m < 0.03) return;
    const ex = x / m, ez = z / m, w = Math.hypot(out.x, out.z), al = w > 0.05 ? (out.x * ex + out.z * ez) / w : 0, k = clamp((m - 0.08) / 0.3, 0.25, 1), r = 0.75, c = this.g.cargo.root.body.worldCom();
    const D = this.lv.project(c.x, c.z), lat = D.lat, side = -at.tz * ex + at.tx * ez, wall = this.g.world.castRay(new this.g.R.Ray({ x: c.x, y: c.y, z: c.z }, { x: ex, y: 0, z: ez }), 1.75, true, undefined, GR.worldRay);
    const free = !wall && !(Math.abs(lat) > (Math.abs(c.z) < 3 && Math.abs(c.x) < 4 ? 0.35 : this.lv.bot.slow && D.s > this.lv.bot.slow[0] && D.s < this.lv.bot.slow[1] ? 0.3 : 1.1) && Math.sign(lat) === Math.sign(side) && Math.abs(side) > 0.4) && this._floor(p.pos.x + ex * r, p.pos.y, p.pos.z + ez * r) && this._floor(c.x + ex * 0.8, p.pos.y + 0.3, c.z + ez * 0.8);
    this.stuckT = Math.max(0, this.stuckT - 1 / 60);
    if (rush) { if (free && !this.gateWait) { const s = ex * -at.tz + ez * at.tx, f = Math.max(0.55, out.x * at.tx + out.z * at.tz), q = Math.sign(lat) === Math.sign(s) && Math.abs(lat) > 0.8 ? 0.1 * s : (0.45 + 0.6 * k) * s; out.x = at.tx * f - at.tz * q; out.z = at.tz * f + at.tx * q; const l = Math.hypot(out.x, out.z); if (l > 1) { out.x /= l; out.z /= l; } } return; } // 멈출 수 없는 곳: 앞으로 가면서 옆걸음으로만 받친다
    if (this.pass > 0 && m < 0.7) return; // 문을 지나는 동안엔 멈칫하지 않는다
    if (this.gateWait) { if (free && m > 0.3) { out.x = ex * 0.6; out.z = ez * 0.6; } return; }
    if (!free) { if (m > 0.3 || this.calmT > 0) { this.calmT = m > 0.3 ? 0.9 : (this.calmT || 0) - 1 / 60; const f = al < 0.2 ? 0 : 0.6; out.x *= f; out.z *= f; } return; } // 받칠 자리가 없으면 멈춰서 가라앉힌다
    if (al < -0.3 && m > 0.42) { out.x = ex * 0.9; out.z = ez * 0.9; return; } // 내 쪽으로 넘어오면 한 발 물러선다
    const q = 0.35 + 0.75 * k; out.x += ex * q; out.z += ez * q; const l = Math.hypot(out.x, out.z); if (l > 1) { out.x /= l; out.z /= l; }
  }
  // 여기서 내려놓아도 되나. 0 괜찮다, 1 급하면 한다(다리 위, 계단), 2 절대 안 된다(장애물 앞, 구멍 옆, 얼음, 움직이는 바닥)
  _risk(s, p) {
    const g = this.g, B = this.lv.bot, slip = g.cargo.adj === 'slippery', a = this.lv.at(s, {}); for (const w of this.gates) if (s > w.s0 - 0.25 && s < w.s1 + 0.25) return 2; if (g.gate) { const [G] = this._gt ||= g.gate.gates(); if (Math.abs(s - G.s) < (g.combo.noun.id === 'giraffe' ? 2.1 : 1.3)) return 2; }
    if (this._icy(s)) return 2; for (const h of g.hazards) if (h.c?.kind === 'belt') for (const it of h.items) if (Math.abs(s - h.sOf(it.l.u)) < it.l.w / 2 + 1.1) return 2;
    if (this.jumps.some((j) => a.x > j.x0 - 1.5 && a.x < j.x1 + 1.5 && Math.abs(a.z - j.z) < 2)) return 2; const onB = B.slow && s > B.slow[0] - 0.6 && s < B.slow[1] + 0.6; if (p && !(p.grounded && !p.ice && (onB || Math.hypot(p.groundVel.x, p.groundVel.z) < 0.25))) return 2;
    const st = Math.abs(this.lv.at(s - 0.7, {}).y - this.lv.at(s + 0.7, {}).y) / 1.4; if (st > 0.33 || (slip && st > 0.08)) return slip ? 2 : 1; return onB ? 1 : 0;
  }
  // 얼음 비탈 위나 바로 앞에 내려놓으면 저 혼자 미끄러져 내려간다
  _icy(s) { const k = Math.round(s * 2), m = this._ic ||= new Map(); if (m.has(k)) return m.get(k); let r = false; if (this.g.iceCols.size) for (const d of [0, 0.7, 1.4]) { const a = this.lv.at(k / 2 + d, {}), h = this.g.world.castRay(new this.g.R.Ray({ x: a.x, y: a.y + 1.2, z: a.z }, { x: 0, y: -1, z: 0 }), 3, true, undefined, GR.worldRay); if (h && this.g.iceCols.has(h.collider.handle)) r = true; } m.set(k, r); return r; }
  _tired(p, q, s, cs, os) {
    const g = this.g, now = Math.max(this._risk(s, p), this._risk(cs, null), q ? this._risk(os, null) : 0), pw = Math.min(p.power, q?.grips ? q.power : 1); if (q && !q.grips && this.mate && now < 2) return true; if (this.held < 0.9) return false; if (g.lean.m > 0.6 && pw > 0.1) return false;
    if (g.cargo.lift > 0) return (now < 2 ? pw < 0.55 : pw < 0.32 && !(g.wind?.k > 0.2) && p.grounded) && (!q || q.power > 0.25 || pw < 0.2); // 뜨는 물건은 톡 놓았다가 달아나기 전에 다시 잡는다
    if (now === 0) { // 앞에 쉴 수 없는 구간이 있으면, 그 길이를 건널 만큼 손힘을 채우고 간다
      if (pw < (this.o.low ?? 0.28) || (this.gateWait && this.waitT > 0.4 && pw < 0.75)) return true; const at = (d) => Math.max(this._risk(s + d, null), this._risk(cs + d, null), q ? this._risk(os + d, null) : 0); let d = 0.6; while (d < 2.6 && at(d) < 1) d += 0.6; if (d >= 2.6 || (Math.abs(cs - (this.restS ?? -9)) < 2.8 && pw > 0.62)) return false; /* 방금 여기서 다 채웠으면 더 쉬어도 소용없다 */ const d0 = d; while (d < d0 + 20 && at(d) > 1) d += 0.8;
      return pw < clamp((d - d0 + 1.5) / 1.5 / (endure(loadOf(g.cargo, g.holders || 1)) / g.diff.tire) + 0.3, 0.6, 0.93); }
    return now === 1 ? pw < (this.o.low ?? 0.28) * 0.85 : false;
  }

  _hazard(p, out, carry) {
    const g = this.g, L = this.lv, my = L.project(p.pos.x, p.pos.z), gt = g.gate; this.gateWait = false;
    // 대문
    if (gt) {
      const [G] = this._gt ||= gt.gates(), toGate = G.s - my.s; let lo = my.s, hi = my.s; // 물건 끝이 어디까지 나가 있는지 보고 선다
      if (carry) { const cs = g.cargoS ?? my.s, e = LONG[g.combo.noun.id] ?? 0.95; lo = Math.min(lo, cs - e); hi = Math.max(hi, cs + e); for (const q of g.players) if (q.grips) { lo = Math.min(lo, q.s); hi = Math.max(hi, q.s); } }
      if (out.x > 0.05 && toGate > G.near && G.s - hi < (carry ? 0.75 : 1.6) && Math.abs(p.pos.z - gt.mid) < 2) { const v = !carry ? 3.4 : g.dragging ? 1.35 : clamp(2.75 * (this.spd ?? 0.9), 0.9, 2.6), ok = G.ok(Math.min((G.s + 0.25 - lo) / v, gt.c.open - 0.25)); if (!ok && !(this.pass > 0)) { out.x = 0; out.z = 0; this.gateWait = true; } else if (ok && !(this.pass > 0)) { if (carry && !g.dragging && !this.o.never && g.lean.m > (g.cargo.lift > 0 ? 0.5 : 0.2)) { out.x = 0; out.z = 0; this.gateWait = true; } else this.pass = 3; } }
    }
    this.pass = Math.max(0, (this.pass || 0) - 1 / 60);
    this._gates(p, out, carry, my);
    // 빠진 발판: 끝에서 뛴다
    const y = p.pos.y - 0.9;
    for (const j of this.jumps) {
      if (y < j.y && p.pos.x > j.x0 - 0.42 && p.pos.x < j.x0 + 0.2 && Math.abs(p.pos.z - j.z) < 1.4 && out.x > 0.05) { out.jump = !p.lastJumpPress; out.x = Math.max(out.x, 1); }
      if (y < j.y + 0.4 && !p.grounded && p.pos.x > j.x0 - 0.5 && p.pos.x < j.x1 + 0.3 && this.dirX) out.x = this.dirX; // 뛰는 동안엔 끝까지 민다
      if (y < j.y && p.pos.x < j.x1 + 0.42 && p.pos.x > j.x1 - 0.2 && Math.abs(p.pos.z - j.z) < 1.4 && out.x < -0.05) { out.jump = !p.lastJumpPress; out.x = -1; }
    }
    if (out.jump) this.dirX = Math.sign(out.x); else if (p.grounded) this.dirX = 0;
  }

  // 새 장애물: 일행(사람과 물건)이 다 지나갈 틈이 보일 때만 들어간다
  _gates(p, out, carry, my) {
    const g = this.g, L = this.lv, cs = g.cargoS ?? 0, at = L.at(my.s, {}), fwd = out.x * at.tx + out.z * at.tz; let lo = my.s, hi = my.s;
    if (carry) { const e = LONG[g.combo.noun.id] ?? 0.95; lo = Math.min(lo, cs - e); hi = Math.max(hi, cs + e); for (const q of g.players) if (q.grips) { lo = Math.min(lo, q.s); hi = Math.max(hi, q.s); } }
    // 탈것 위: 도착할 때까지 가운데서 얌전히
    for (const h of g.hazards) if (h.s1 !== undefined && h.on) {
      const c = h.pos, up = h.on(p.pos.x, p.pos.y - 0.9, p.pos.z, 0.2); if (!up) continue; if (h.st === 'B') continue; const u = cs - L.project(c[0], c[2]).s;
      if (h.st === 'A' && (!carry || u < -0.05) && this.g.cargoS < h.s0 + 3 && carry) { continue; } if (h.st !== 'A' || carry) { const w = Math.abs(p.pos.z - c[2]) > 0.8 ? Math.sign(c[2] - p.pos.z) * 0.4 : 0; out.x = 0; out.z = w; this.stuckT = 0; this.gateWait = true; return; }
    }
    if (fwd < 0.05) return; const v = !carry ? 3 : g.dragging ? 1.35 : Math.min(g.cargo.adj === 'heavy' ? 1.62 : 9, 2.45 * (this.spd ?? 0.9), Math.max(0.8, 2.7 * Math.hypot(out.x, out.z)));
    const lo0 = lo, hi0 = hi; for (const w of this.gates) {
      if (carry && g.dragging && w.solo) { lo = my.s - 0.15; hi = my.s + 0.15; } else { lo = lo0; hi = hi0; } // 질질 끄는 무거운 물건은 간판이 못 밀어낸다. 사람만 틈에 맞춰 지난다
      if (lo > w.s1 || (w.anchor && carry && g.dragging)) continue; const d = w.s0 - hi; if (d > (carry ? 1.1 : 0.8)) break; const sl = w.slack ?? 0.25; if (d < -sl) { if (hi > w.s0 + sl) continue; }
      const a = Math.max(0, d) / v, b = (w.s1 - lo) / v, ok = w.ok(a, a + (b - a) * clamp(1.2 - this.waitT / 9, 0.35, 1)); /* 오래 기다렸으면 조금 욕심을 낸다 */ if (this.open === w && this.gw > 0) { this.gw -= 1 / 60; continue; } if (ok && carry && !this.o.never && !g.dragging && g.lean.m > (g.cargo.lift > 0 ? 0.5 : 0.22) && d > -0.1) { out.x *= 0.1; out.z *= 0.1; this.gateWait = true; return; } if (ok) { this.open = w; this.gw = 1.2; this.waitT = 0; continue; } this.waitT += 1 / 60;
      if (d > 0.5) { out.x *= 0.5; out.z *= 0.5; } else { const k = d < 0 ? -0.5 : 0; out.x = at.tx * k; out.z = at.tz * k; } this.gateWait = true; this.stuckT = Math.max(0, this.stuckT - 1 / 60); return;
    }
  }
}
