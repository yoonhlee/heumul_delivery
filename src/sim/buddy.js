// 신입 배달원. 혼자 하기에서 둘째 자리에 앉는 짝이다. 규칙은 사람과 똑같고 머릿속만 다르다.
// 앞장서지 않는다: 사람이 잡아야 잡고, 가야 가고, 서면 선다. 사람처럼 조금 늦게 따라 하고, "영—"에는 "차!"로 받는다.
import { Bot, around } from './bot.js';
import { DROP } from './game.js';
import { inReach } from './tools.js';
import { clamp, wrapPi } from './mathx.js';

const L_s = (lv, p) => lv.project(p.x, p.z).s;
const LAG = 13; // 사람 걸음을 보고 따라 하기까지 (1/60초)
export class Buddy extends Bot {
  constructor(game, idx, o = {}) { super(game, idx, { rookie: true, ...o }); this.call = 0.7; this.log = []; this.sayT = {}; }
  reset() { super.reset(); this.log = []; this.side = null; this.ready = 0; }
  say(k, gap = 6) { const t = this.g.time; this.sayT ||= {}; if (t - (this.sayT[k] ?? -99) < gap || t - (this.lastSay ?? -99) < 1.6) return; this.sayT[k] = this.lastSay = t; this.g.emit({ t: 'say', p: this.idx, k }); }

  think() {
    const g = this.g, L = this.lv, p = this.me, h = g.players.find((q) => q !== p), out = { x: 0, z: 0, jump: false, grab: false, giveup: !!h.input.giveup }; // 포기도 사람을 따른다
    this.log.push({ x: h.wishX || 0, z: h.wishZ || 0 }); if (this.log.length > LAG) this.log.shift(); const w = this.log[0]; if (p.state !== 'walk') return out;
    const go = (tx, tz, sp = 1, stop = 0.15) => { const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz); if (d > stop) { const k = Math.min(1, d * 2) * sp / d; out.x = dx * k; out.z = dz * k; } return d; };
    if (g.phase === 'ready' || g.phase === 'spin') { this.reset(); if (g.phaseT > 0.5 && Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z) > 4.5) go(h.pos.x, h.pos.z, 0.7, 3.4); return out; }
    const cg = g.cargo; if (!cg || (g.phase !== 'carry' && g.phase !== 'reveal')) return out;
    const c = cg.root.body.worldCom(), cs = L.project(c.x, c.z).s, at = L.at(cs, {});
    if (g.phase === 'reveal') { around(p, h.pos.z < DROP.z ? 0 : Math.PI, 2.5, go); return out; } // 문 쪽과 안쪽 가운데 사람이 없는 쪽
    this.t += 1 / 60;
    if (!p.grips) { this._approach(p, h, cg, c, at, out, go); this._hazard(p, out, false); return this._safe(p, out); }

    // ── 들고 있을 때 ──
    out.grab = true; const T = g.tt, my = L.project(p.pos.x, p.pos.z), a = L.at(my.s, {}), hs = L.project(h.pos.x, h.pos.z), ha = L.at(hs.s, {});
    if (!h.grips) { // 짝이 놓쳤다: 버티며 기다린다
      this.alone = (this.alone ?? 0) + 1 / 60; if (T.m > 0.3) this.say('alone', 5); if (T.m > 0.72 && T.loneN < 2 && !p.lastJumpPress) out.jump = true; if (cg.adj === 'fragile' && this.alone > 1.3 && h.pos.distanceTo(p.pos) > 3.5) out.grab = false; return out;
    }
    this.alone = 0; this._yo(p, h, out);
    // 사람의 걸음을 길 앞뒤와 옆으로 나눠서, 내 자리의 길 방향으로 옮긴다 (모퉁이에서도 엇갈리지 않게)
    const f = w.x * ha.tx + w.z * ha.tz, lat = -w.x * ha.tz + w.z * ha.tx, front = my.s > hs.s, sgn = f < 0 ? -1 : 1, ld = L.at(clamp(my.s + sgn * 1.2, 0, L.len + 1.2), {}); let dx = ld.x - p.pos.x, dz = ld.z - p.pos.z; { const off = my.lat ?? 0; dx += -a.tz * off * 0.0; dz += a.tx * off * 0.0; }
    // 길 가운데가 아니라 물건을 사이에 두고 사람과 마주 보는 줄을 지킨다
    const straight = a.tx * ha.tx + a.tz * ha.tz > 0.8; if (straight) { dx = a.tx * sgn; dz = a.tz * sgn; } const dl = Math.hypot(dx, dz) || 1, mv = Math.abs(f); out.x = dx / dl * mv - a.tz * lat; out.z = dz / dl * mv + a.tx * lat;
    if (straight || T.bias > 0.25) { const qx = c.x - h.pos.x, qz = c.z - h.pos.z, ql = Math.hypot(qx, qz) || 1, R = Math.hypot(p.pos.x - c.x, p.pos.z - c.z), ex = c.x + qx / ql * R - p.pos.x, ez = c.z + qz / ql * R - p.pos.z, el = Math.hypot(ex, ez), k = el > 0.25 ? Math.min(0.55, (el - 0.25) * 0.9) * (mv > 0.15 || Math.abs(lat) > 0.15 || T.bias > 0.1 ? 1 : 0.3) / (el || 1) : 0; out.x += ex * k; out.z += ez * k; }
    if (p.stretch > 0.3) { const gx = p.gripCenter.x - p.pos.x, gz = p.gripCenter.z - p.pos.z, gd = Math.hypot(gx, gz) || 1, k = clamp((p.stretch - 0.3) * 1.8, 0, 1.3); out.x = out.x * (1 - 0.6 * Math.min(1, k)) + gx / gd * k; out.z = out.z * (1 - 0.6 * Math.min(1, k)) + gz / gd * k; }
    const m = Math.hypot(out.x, out.z), top = Math.max(0.35, Math.hypot(w.x, w.z)); if (m > top) { out.x *= top / m; out.z *= top / m; } void front;
    if (T.vain !== this.vn) { if (T.vain > (this.vn ?? 0)) this.say('calm', 4); this.vn = T.vain; } if (this.oops && g.time > this.oops) { this.oops = 0; this.lastSay = -99; this.say('oops', 0); } if (T.m > 0.55) this.say('tilt', 7); const x0 = out.x, z0 = out.z; this._hazard(p, out, true); if (this.gateWait && Math.hypot(x0, z0) > 0.3) this.say('gate', 5);
    return this._safe(p, out);
  }

  // 물건 반대쪽으로 돌아가서, 사람이 잡으면 따라 잡는다
  _approach(p, h, cg, c, at, out, go) {
    const g = this.g, T = p.tool, away = cg.lift > 0 && !cg.tied && !g.holders;
    if (away || (T?.id === 'tray' && cg.tossT > 0)) { const v = cg.root.body.linvel(), d = go(c.x + v.x * 0.2 - Math.sin(p.yaw) * 0.6, c.z + v.z * 0.2 - Math.cos(p.yaw) * 0.6, 1, 0.3); out.grab = away ? inReach(p, g, 0.05) : true; if (away && cg.lowY() > p.pos.y + 3.4 && d < 1) out.jump = p.grounded && !p.lastJumpPress; return; }
    const hx = h.pos.x - c.x, hz = h.pos.z - c.z, hd = Math.hypot(hx, hz), along = hx * at.tx + hz * at.tz, ca = Math.atan2(p.pos.x - c.x, p.pos.z - c.z), R = Math.hypot(p.pos.x - c.x, p.pos.z - c.z);
    // 사람이 잡았으면 정확히 반대쪽, 아직이면 길 앞뒤 가운데 사람이 없는 쪽
    let a = h.grips ? Math.atan2(-hx, -hz) : Math.atan2(-at.tx * Math.sign(along || -1), -at.tz * Math.sign(along || -1)); if (h.state !== 'walk' || hd > 9) a = Math.abs(wrapPi(Math.atan2(at.tx, at.tz) - ca)) < Math.PI / 2 ? Math.atan2(at.tx, at.tz) : Math.atan2(-at.tx, -at.tz);
    // 맞은편이 허공이면(좁은 다리) 길을 따라 사람이 없는 쪽에 선다
    if (h.grips && !this._floor(c.x + Math.sin(a) * 1.5, p.pos.y, c.z + Math.cos(a) * 1.5)) { const my = L_s(this.lv, p.pos), sg = Math.abs(along) > 0.5 ? -Math.sign(along) : my >= (g.cargoS ?? my) ? 1 : -1; a = Math.atan2(at.tx * sg, at.tz * sg); }
    const da = wrapPi(a - ca), n = g.nearCargo(p); this.stuckT = Math.abs(da) > 0.6 ? this.stuckT + 1 / 60 : Math.max(0, this.stuckT - 1 / 30);
    if (Math.abs(da) > (h.grips && this.stuckT > 1.6 ? 1.3 : 0.6) && R < 4.5) { const na = ca + clamp(da, -0.7, 0.7), rr = Math.max(1.75, Math.min(R, 2.4)); go(c.x + Math.sin(na) * rr, c.z + Math.cos(na) * rr, 1); if (this.stuckT > 1.8 && n && n.d < 0.6) out.jump = Math.floor(this.t * 2) % 2 === 0; this.ready = 0; return; }
    const reach = T?.reach ? inReach(p, g, 0.3) : !!n && n.d < 0.6 + (T?.grab ?? 0);
    if (!h.grips) { go(c.x + Math.sin(a) * 1.85, c.z + Math.cos(a) * 1.85, 0.8, 0.35); this.ready = 0; if (hd < 6) this.say('here', 9); return; } // 자리를 잡고 사람을 기다린다
    go(c.x, c.z, 0.9, 0.2); const f = Math.atan2(c.x - p.pos.x, c.z - p.pos.z); this.ready += 1 / 60; if (reach && this.ready > 0.2 && (T?.reach || Math.abs(wrapPi(f - p.yaw)) < 0.7)) out.grab = true;
  }

  _floor(x, y, z) { const g = this.g; return !!g.world.castRay(new g.R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), 2.6, true, undefined, undefined, undefined, this.me.body, (c) => !g.cargo?.colOwner.has(c.handle)); }
  // 낭떠러지로는 안 간다: 반 걸음 앞에 바닥이 없으면 길 가운데로 돌린다
  _safe(p, out) {
    const m = Math.hypot(out.x, out.z); if (m < 0.05 || !p.grounded || out.jump) return out; const g = this.g, L = this.lv, ux = out.x / m, uz = out.z / m;
    if (this.jumps.some((j) => Math.abs(p.pos.x - (j.x0 + j.x1) / 2) < 1.3 && Math.abs(p.pos.z - j.z) < 1.6)) return out;
    if (this._floor(p.pos.x + ux * 0.55, p.pos.y, p.pos.z + uz * 0.55)) return out;
    const my = L.project(p.pos.x, p.pos.z), a = L.at(my.s, {}), tx = a.x - p.pos.x, tz = a.z - p.pos.z, d = Math.hypot(tx, tz) || 1, k = Math.min(1, m); out.x = tx / d * k; out.z = tz / d * k; return out;
  }
}
