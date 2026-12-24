// 자동 배달원. 첫 화면 뒤에서 시범을 보이고, 180가지 조합이 전부 배달되는지 시험할 때도 쓴다. 영차는 사람만큼 늦게 대답한다.
// o.slow: 사람처럼 늦게 알아채고 가끔 대답을 놓친다.
// o.lone: 짝을 안 기다리고 혼자 끌고 간다 (혼자서는 못 깨는지 시험용). o.mute: 영차를 안 한다.
import { LEVER, DROP } from './game.js';
import { clamp, wrapPi } from './mathx.js';
import { inReach } from './tools.js';
import { mulberry32 } from './rng.js';

const DROPZ = DROP.z;
const cs0 = (g) => g.cargoS ?? 0;
const LONG = { cake: 1.3, giraffe: 1.2, fish: 1.15 }; // 앞뒤로 긴 물건
// 떨어질 자리를 빙 돌아서 간다. 밑으로 지나가다 머리에 맞지 않게
export function around(p, a, r, go) { const ca = Math.atan2(p.pos.x - DROP.x, p.pos.z - DROP.z), da = wrapPi(a - ca), R = Math.hypot(p.pos.x - DROP.x, p.pos.z - DROP.z), na = R < 4 && Math.abs(da) > 0.6 ? ca + clamp(da, -0.6, 0.6) : a, rr = Math.abs(da) > 0.6 ? r + 0.25 : r; go(DROP.x + Math.sin(na) * rr, DROP.z + Math.cos(na) * rr, 0.9, 0.3); }
export class Bot {
  constructor(game, idx, o = {}) { this.g = game; this.lv = game.lv; this.idx = idx; this.o = o; this.gates = game.hazards.flatMap((h) => h.gates?.() ?? []).filter((x) => x.group); this.jumps = game.hazards.flatMap((h) => h.jumps?.() ?? []); this.rnd = mulberry32((o.seed ?? 1) * 131 + idx * 17 + 5); this.call = 0.48 + 0.14 * this.rnd(); this.reset(); }
  reset() { this.angle = 0; this.stuckT = 0; this.bestS = -1; this.wait = 0; this.regrip = 0; this.settle = 0; this.jumpT = 0; this.tries = 0; this.t = 0; this.open = null; this.gw = 0; this.waitT = 0; }
  get me() { return this.g.players.find((p) => p.idx === this.idx); }

  think() {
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
    const c = cg.root.body.worldCom(), cs = L.project(c.x, c.z).s, other = g.players.find((q) => q !== p);
    const inR = (q) => !!q && cs0(g) > q[0] && cs0(g) < q[1], onBr = inR(B.slow);
    // 끌고 가야 하는 물건은 다리에서 앞에 서서 당긴다. 둘 다 뒤에 남았으면 같이 뒤에서 민다.
    let front = this.idx === (this.o.front ?? 0);
    if (front && onBr && !p.grips && L.project(p.pos.x, p.pos.z).s < cs0(g) - 0.3 && this.stuckT > 1.5) front = false;
    const at = L.at(cs, {}), my = L.project(p.pos.x, p.pos.z);
    const delicate = cg.frag > 1.6 || cg.combo.noun.id === 'glass' || (cg.combo.noun.id === 'cake');

    if (g.phase === 'reveal') { // 떨어질 자리에서 비켜서 기다린다
      around(p, front ? Math.PI : 0, 2.4, go); return out;
    }
    // 진행이 멈췄는지
    if (cs > this.bestS + 0.35) { this.bestS = cs; this.stuckT = 0; } else this.stuckT += 1 / 60;
    if (this.stuckT > (this.gateWait || onBr ? (this.gates.length ? 14 : 9) : 4.5)) { this.stuckT = 0; this.bestS = cs - 0.2; this.tries++; this.regrip = 0.5; this.angle = [0, 0.7, -0.7, 1.2, -1.2, 0.35, -0.35][this.tries % 7]; }

    if (!p.grips) {
      this.held = 0;
      if (this.regrip > 0) { this.regrip -= 1 / 60; go(p.pos.x - at.tx * 0.5 * (front ? -1 : 1), p.pos.z - at.tz * 0.5 * (front ? -1 : 1), 0.7); return out; }
      // 잡을 자리: 앞사람은 진행 방향 앞, 뒷사람(혼자)은 뒤
      const sd = front ? 1 : -1, a = Math.atan2(at.tx * sd, at.tz * sd) + this.angle;
      const n = g.nearCargo(p), ca = Math.atan2(p.pos.x - c.x, p.pos.z - c.z), da = wrapPi(a - ca), R = Math.max(1.35, Math.hypot(p.pos.x - c.x, p.pos.z - c.z));
      const T = p.tool, away = cg.lift > 0 && !cg.tied && !g.holders;
      if (away || (T?.id === 'tray' && cg.tossT > 0)) { // 떠오르거나 튀어 오른 물건: 밑으로 달려가 채를 휘두르고 쟁반을 댄다
        const v = cg.root.body.linvel(), d = go(c.x + v.x * 0.2 - Math.sin(p.yaw) * 0.6, c.z + v.z * 0.2 - Math.cos(p.yaw) * 0.6, 1, 0.3); out.grab = away ? inReach(p, g, 0.05) : true; if (away && cg.lowY() > p.pos.y + 3.4 && d < 1) out.jump = p.grounded && !p.lastJumpPress;
      } else if (Math.abs(da) > 0.5 && R < 4.5 && !(other.grips && Math.abs(wrapPi(ca - Math.atan2(other.pos.x - c.x, other.pos.z - c.z))) > (this.stuckT > 2 ? 1.4 : 2.1))) { // 물건을 빙 돌아간다. 짝의 맞은편이면 그 자리에서 잡는다
        const na = ca + clamp(da, -0.7, 0.7), rr = Math.max(1.75, Math.min(R, 2.4));
        let tx = c.x + Math.sin(na) * rr, tz = c.z + Math.cos(na) * rr; go(tx, tz, 1);
        // 좁은 데서는 옆으로 비비며 지난다
        if (this.stuckT > 1.8 && n && n.d < 0.6) { out.jump = Math.floor(this.t * 2) % 2 === 0; }
      } else {
        const d = go(c.x, c.z, 0.85, 0.2); out.grab = !!n && (T?.reach ? inReach(p, g, 0.3) : n.d < 0.62 + (T?.grab ?? 0)); if (n && !T?.reach && n.d > 1.6 && d > 3) out.grab = false;
        const f = Math.atan2(c.x - p.pos.x, c.z - p.pos.z); if (out.grab && !T?.reach && Math.abs(wrapPi(f - p.yaw)) > 0.7) out.grab = false;
      }
      this._hazard(p, out, false);
      return out;
    }
    // 든 다음
    out.grab = true; this.held += 1 / 60;
    if (this.regrip > 0) { out.grab = false; return out; }
    if (this.held < 0.45) return out;
    if (!other.grips && !this.o.lone) { const T = g.tt; if (T.m > 0.72 && T.loneN < 2 && !p.lastJumpPress) out.jump = true; return out; } // 혼자서는 버티면서 짝을 기다린다
    // 둘이 한쪽에 몰렸다: 자리가 틀린 쪽이 놓고 돌아간다
    this.biasT = g.tt.bias > 0.6 && other.grips ? (this.biasT || 0) + 1 / 60 : 0; if (this.biasT > 0.9 && (front ? my.s < cs + 0.1 : my.s > cs - 0.1)) { this.biasT = 0; this.angle = 0; out.grab = false; return out; }
    this._yo(p, other, out);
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
    if (cg.adj === 'slippery') sp *= cg.s > 1.6 ? 0.55 : 0.75;
    if (cg.adj !== 'fragile' && this.gates.some((w) => (w.rush || (g.diff.id > 0 && cg.adj === 'slippery' && this.o.dash)) && Math.max(my.s, cs) + 1.3 > w.s0 - 1.2 && Math.min(my.s, cs) - 1 < w.s1)) sp = Math.max(sp, 0.92); // 모래 폭포 밑은 단숨에
    this.spd = sp * (cg.adj === 'flopping' ? (cg.s > 1.2 ? 0.6 : 0.8) : 1);
    if (cg.adj === 'flopping') { sp *= 0.9; if (p.loose > 0.55) this.settle = 0.5; if ((this.settle -= 1 / 60) > 0 || (cg.s > 1.2 && cg._winding && cg.flopT - cg.flopClock < 0.12)) { if (blow) out.z = clamp(dz, -1, 1); return out; } }
    if (p.stretch > 0.35) { // 팔이 늘어나면 물건 쪽으로
      const gx = p.gripCenter.x - p.pos.x, gz = p.gripCenter.z - p.pos.z, gd = Math.hypot(gx, gz) || 1, k = clamp((p.stretch - 0.35) * 1.8, 0, 1.4); dx = dx * (1 - 0.6 * Math.min(1, k)) + gx / gd * k; dz = dz * (1 - 0.6 * Math.min(1, k)) + gz / gd * k;
    }
    if (other.grips && g.tt.bias > 0.25 && !g.dragging && !onBr) { const qx = c.x - other.pos.x, qz = c.z - other.pos.z, ql = Math.hypot(qx, qz) || 1, R = Math.max(0.8, Math.hypot(p.pos.x - c.x, p.pos.z - c.z)), ex = c.x + qx / ql * R - p.pos.x, ez = c.z + qz / ql * R - p.pos.z, el = Math.hypot(ex, ez) || 1, k = Math.min(0.9, (el - 0.2) * 1.2) * g.tt.bias / el; dx = dx * (1 - 0.5 * g.tt.bias) + ex * k; dz = dz * (1 - 0.5 * g.tt.bias) + ez * k; } // 맞은편으로 옆걸음
    if (other.grips) { const gap = Math.abs(my.s - L.project(other.pos.x, other.pos.z).s); if (front && other.stretch > 0.4) sp *= 0.45; if (!front && gap < 1.35 && !g.dragging) sp *= 0.6; }
    // 멜빵: 땀이 다 마를 때까지 쪼그려 쉰다. 쟁반: 많이 출렁이면 걸음을 늦춘다. 빨판: 하나가 떨어지면 붙을 때까지 살살
    { const T = p.tool; if (T?.id === 'strap') { const nearGate = (g.gate && Math.abs(g.gate.gates()[0].s - my.s) < 3.2) || this.gates.some((w) => w.s0 - my.s > -0.5 && w.s0 - my.s < 3.2); if (T.sta < (nearGate && this.gateWait ? 0.75 : nearGate ? 0.05 : 0.16)) this.rest = true; /* 문 앞에서 미리 쉬어 둔다 */ if (T.sta > 0.9) this.rest = false; const mate = other.tool?.squat > 0.3 && other.tool.sta < 0.85 && other.grips; if ((this.rest || mate) && !blow) { this.stuckT = Math.max(0, this.stuckT - 1 / 60); return out; } } if (T?.id === 'tray') sp *= clamp(1.35 - 0.8 * (g.tip ?? 0), 0.5, 1); if (T?.id === 'plunger' && p.grips.some((q) => q.off > 0)) sp *= 0.45; }
    const n2 = Math.hypot(dx, dz); if (n2 > 1) { dx /= n2; dz /= n2; }
    out.x = dx * sp; out.z = dz * sp;
    // 문틀에 걸리면 뒤로 살짝 뺐다가 다시
    if (this.stuckT > 2.2 && this.stuckT < 2.7) { out.x *= -0.7; out.z *= -0.7; }
    if (this.stuckT > 3.2 && this.stuckT < 3.3) out.jump = true;
    this._hazard(p, out, true);
    if (cg.adj === 'floaty' && g.combo.noun.id === 'fridge') { const m = Math.hypot(out.x, out.z); this.ramp = m < 0.05 ? 0 : Math.min(1, (this.ramp ?? 0) + 1 / 50); const k = Math.min(1, 0.35 + this.ramp * 0.65); out.x *= k; out.z *= k; } // 살살 출발해야 냉장고 문이 안 열린다
    if (cg.adj === 'slippery' || cg.adj === 'bouncy') { const o = this._sm ||= { x: 0, z: 0 }, dx = out.x - o.x, dz = out.z - o.z, l = Math.hypot(dx, dz), m = (cg.adj === 'bouncy' ? (cg.s > 2 ? 2.7 : 3.2) : cg.s > 1.6 ? 1.9 : 3) / 60, k = l > m ? m / l : 1; o.x += dx * k; o.z += dz * k; out.x = o.x; out.z = o.z; } else this._sm = null; // 미끄러운 것은 방향도 속도도 살살 바꾼다
    return out;
  }

  // 영—차! 기울면 부르고, 짝이 부르면 사람처럼 조금 늦게 받는다
  _yo(p, other, out) {
    const T = this.g.tt, now = this.g.time; if (this.o.mute || !other.grips || p.lastJumpPress) return;
    if (T.call && T.call.p !== p.idx) { if (this.ansT !== T.call.t) { this.ansT = T.call.t; this.flub = !!this.o.rookie && !this.flub && T.yos > 2 && T.m < 0.66 && this.rnd() < 0.17; /* 신입은 가끔 멍하니 있다 놓친다. 처음 몇 번과 위험할 때는 안 그러고, 연달아 그러지도 않는다 */ if (this.flub) this.oops = now + 0.75; this.ans = this.flub ? 9 : this.o.slow ? 0.24 + 0.52 * this.rnd() : this.o.rookie ? 0.24 + 0.24 * this.rnd() : 0.2 + 0.26 * this.rnd(); } if (now - T.call.t > this.ans) out.jump = true; }
    else if (!T.call && T.m > this.call && now > (this.nextYo ?? 0)) { out.jump = true; this.nextYo = now + 1; this.call = this.o.slow ? 0.5 + 0.55 * this.rnd() : this.o.rookie ? 0.64 + 0.14 * this.rnd() : 0.48 + 0.14 * this.rnd(); }
  }

  _hazard(p, out, carry) {
    const g = this.g, L = this.lv, my = L.project(p.pos.x, p.pos.z), gt = g.gate; this.gateWait = false;
    // 대문
    if (gt) {
      const [G] = this._gt ||= gt.gates(), toGate = G.s - my.s; let lo = my.s, hi = my.s; // 물건 끝이 어디까지 나가 있는지 보고 선다
      if (carry) { const cs = g.cargoS ?? my.s, e = LONG[g.combo.noun.id] ?? 0.95; lo = Math.min(lo, cs - e); hi = Math.max(hi, cs + e); for (const q of g.players) if (q.grips) { lo = Math.min(lo, q.s); hi = Math.max(hi, q.s); } }
      if (out.x > 0.05 && toGate > G.near && G.s - hi < (carry ? 0.75 : 1.6) && Math.abs(p.pos.z - gt.mid) < 2) { const v = !carry ? 3.4 : g.dragging ? Math.min(1.35, 3 * p.speedK) : clamp(2.75 * (this.spd ?? 0.9), 0.9, 2.6), ok = G.ok(Math.min((G.s + 0.25 - lo) / v, gt.c.open - 0.25)); if (!ok && !(this.pass > 0)) { out.x = 0; out.z = 0; this.gateWait = true; } else if (ok) this.pass = 3; }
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
      if (h.st === 'A' && carry && (u < -0.05 || (u < 0.8 && g.players.every((q) => !h.on(q.pos.x, q.pos.y - 0.9, q.pos.z, -0.2)))) && this.g.cargoS < h.s0 + 3) { continue; } /* 문턱에 걸쳤으면 한 걸음 더 들어간다 */ if (h.st !== 'A' || carry) { const w = Math.abs(p.pos.z - c[2]) > 0.8 ? Math.sign(c[2] - p.pos.z) * 0.4 : 0; out.x = 0; out.z = w; this.stuckT = 0; this.gateWait = true; return; }
    }
    if (fwd < 0.05) return; const v = !carry ? 3 : g.dragging ? Math.min(1.35, 3 * p.speedK) : Math.min(g.cargo.adj === 'heavy' ? 1.62 : 9, 2.45 * (this.spd ?? 0.9), Math.max(0.8, 2.7 * Math.hypot(out.x, out.z)));
    const lo0 = lo, hi0 = hi; for (const w of this.gates) {
      if (carry && g.dragging && w.solo) { lo = my.s - 0.15; hi = my.s + 0.15; } else { lo = lo0; hi = hi0; } // 질질 끄는 무거운 물건은 간판이 못 밀어낸다. 사람만 틈에 맞춰 지난다
      if (lo > w.s1 || (w.anchor && carry && g.dragging)) continue; const d = w.s0 - hi; if (d > (carry ? 1.1 : 0.8)) break; const sl = w.slack ?? 0.25; if (d < -sl) { if (hi > w.s0 + sl) continue; }
      const a = Math.max(0, d) / v, b = (w.s1 - lo) / v, ok = w.ok(a, a + (b - a) * clamp(1.2 - this.waitT / 9, 0.35, 1)); /* 오래 기다렸으면 조금 욕심을 낸다 */ if (this.open === w && this.gw > 0) { this.gw -= 1 / 60; continue; } if (ok) { this.open = w; this.gw = 1.2; this.waitT = 0; continue; } this.waitT += 1 / 60;
      if (d > 0.5) { out.x *= 0.5; out.z *= 0.5; } else { const k = d < 0 ? -0.5 : 0; out.x = at.tx * k; out.z = at.tz * k; } this.gateWait = true; this.stuckT = Math.max(0, this.stuckT - 1 / 60); return;
    }
  }
}
