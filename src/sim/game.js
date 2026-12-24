// 한 판의 흐름과 물리 세계. 화면과 소리는 전혀 모른다 (node에서도 그대로 돈다).
import { laws } from './laws.js';
import { levelOf, diffOf } from './level.js';
import { GR } from './groups.js';
import { CargoBody, GRAV } from './cargoBody.js';
import { Player, P } from './player.js';
import { findCulprit, GRADE } from './culprit.js';
import { TOOL, freshTool, stepCast, stepSlosh } from './tools.js';
import { newTeeter, stepTeeter, hold, yo } from './teeter.js';
import { drawCombo, makeCombo } from './words.js';
import { mulberry32 } from './rng.js';
import { V, Quaternion, clamp, wrapPi, quatToRotVec } from './mathx.js';
const _q = new Quaternion(), _q2 = new Quaternion(), UPV = V(0, 1, 0);

export const DT = 1 / 60, SUB = 2;
export const LEVER = { x: 3.7, y: 13.1, z: 0.75 };
export const DROP = { x: 0, y: 12, z: 6.2 };
// 등장할 때 카메라(+z) 쪽으로 얼굴이 비스듬히 보이게
const FACE = { giraffe: 0.6, cake: 0, sloth: 0.35, fridge: 0.45, fish: 0.95, glass: 0 };
const SPAWN = [{ x: 3.7, y: 12, z: 3.0, yaw: Math.PI }, { x: -2.9, y: 12, z: 5.2, yaw: Math.PI * 0.8 }];
const _a = V(), _b = V(), _c = V();

export class Game {
  constructor(R, opts = {}) {
    this.R = R; this.lv = levelOf(opts.map || 'hill'); this.diff = diffOf(opts.diff ?? 1); this.pad = this.lv.pad; this.solo = !!opts.solo; /* 둘째 자리에 신입이 앉았는지. 규칙은 똑같고 영수증 글에만 쓴다 */ this.rand = mulberry32(opts.seed ?? 1);
    const w = this.world = new R.World({ x: 0, y: -GRAV, z: 0 });
    w.timestep = DT / SUB; w.numSolverIterations = 6;
    this.queue = new R.EventQueue(true);
    this.events = []; this.time = 0; this.frame = 0; this.clock = 0; this.subT = 0;
    this.offCols = new Set(); this.hazOf = new Map(); this.iceCols = new Set(); this.softCols = new Set(); this.gate = this.bridge = null; this.phase = 'ready';
    this._static();
    this.hazards = this.lv.hazards(this);
    this.players = [];
    for (let i = 0; i < 2; i++) this.players.push(new Player(R, w, i, SPAWN[i])); // 언제나 두 명이다
    this.phase = 'ready'; this.phaseT = 0; this.puller = 0; this.combo = null; this.prevCombo = null; this.cargo = null;
    this.streak = 0; this.best = 0; this.round = 0; this.hp = 100;
    this.result = null; this.slips = []; this.giveUp = 0; this.holders = 0; this.dragging = false;
    this.impacts = []; this.tt = newTeeter(1);
  }

  get now() { return this.clock + this.subT; } // 장애물 시계: 판마다 0에서 시작한다
  own(col, hz) { this.hazOf.set(col.handle, hz); }
  emit(e) { e.time = this.time; this.events.push(e); }

  _static() {
    const { R, world } = this, fixed = world.createRigidBody(R.RigidBodyDesc.fixed()), lv = this.lv;
    for (const s of lv.solids(this.diff.id)) {
      const e = /floor|deck|sand|ice/.test(s.tag || '') && lv.id !== 'hill' ? 0.025 : 0; /* 이어 붙인 바닥의 모서리를 살짝 둥글려, 낮게 든 물건이 보이지 않는 턱에 걸리지 않게 */
      const d = (e ? R.ColliderDesc.roundCuboid(s.h[0] - e, s.h[1] - e, s.h[2] - e, e) : R.ColliderDesc.cuboid(...s.h)).setTranslation(...s.c).setFriction(0.7).setCollisionGroups(GR.static);
      if (s.q) { const [ax, a] = s.q, k = Math.sin(a / 2); d.setRotation({ x: ax[0] * k, y: ax[1] * k, z: ax[2] * k, w: Math.cos(a / 2) }); }
      if (s.f !== undefined) d.setFriction(s.f).setFrictionCombineRule(R.CoefficientCombineRule.Min);
      const col = world.createCollider(d, fixed); if (s.f !== undefined && s.f < 0.2) this.iceCols.add(col.handle); if (s.soft) this.softCols.add(col.handle);
    }
    // 순한맛: 낭떠러지마다 난간
    if (this.diff.rails) for (const [xa, za, xb, zb, ya, yb] of lv.rails) { const len = Math.hypot(xb - xa, zb - za), yaw = Math.atan2(-(zb - za), xb - xa), pit = Math.atan2(yb - ya, len), q = new Quaternion().setFromAxisAngle(UPV, yaw).multiply(_q.setFromAxisAngle(_a.set(0, 0, 1), pit)); world.createCollider(R.ColliderDesc.cuboid(Math.hypot(len, yb - ya) / 2, 0.55, 0.06).setTranslation((xa + xb) / 2, (ya + yb) / 2 + 0.55, (za + zb) / 2).setRotation(q).setFriction(0.3).setCollisionGroups(GR.static), fixed); }
    // 길 밖 산비탈
    const [x0, x1, z0, z1, n] = lv.box, verts = [], idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * j / n; verts.push(x, lv.terrainCut(x, z), z); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const off = world.createCollider(R.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx)).setFriction(0.8).setCollisionGroups(GR.off), fixed);
    this.offCols.add(off.handle);
  }

  // ── 판 시작 ───────────────────────────────
  startRound(retry = false) {
    this._clearCargo();
    this.phase = 'ready'; this.phaseT = 0; this.hp = 100; this.slips = []; this.result = null; this.giveUp = 0; this.runTime = 0; this.padT = 0;
    this.impacts.length = 0; this.floatT = 0; this.rescueT = 0; this.stat = { section: 0, maxS: 0 }; this.clock = 0; this.rescues = this.diff.rescue; this.rescued = 0; for (const h of this.hazards) h.reset();
    if (!retry && this.round > 0) this.puller = this.solo ? 0 : 1 - this.puller;
    this.round++;
    this.players.forEach((p, i) => {
      this.grips = null; p.grips = null; p.tool = null; p.slips = 0; p.holdTime = 0; p.maxSection = 0;
      const sp = retry ? { x: i ? -2.4 : 2.4, y: 12, z: 7, yaw: Math.PI + (i ? -0.6 : 0.6) } : SPAWN[i === this.puller ? 0 : 1];
      p.teleport(sp); p.col.setFriction(0);
    });
    if (retry && this.combo) { this._reveal(); } else { this.combo = null; this.emit({ t: 'ready', puller: this.puller }); }
  }

  pullLever(combo) {
    if (this.phase !== 'ready') return;
    this.prevCombo = this.lastCombo; this.combo = combo || drawCombo(this.rand, this.lastCombo); this.lastCombo = this.combo;
    this.phase = 'spin'; this.phaseT = 0; this._reel = 0; this.emit({ t: 'lever', p: this.puller });
  }

  _reveal() {
    this.phase = 'reveal'; this.phaseT = 0; this.emit({ t: 'reveal', combo: this.combo });
    this._spawnCargo();
  }

  // 형용사가 정해지면 그에 맞는 도구가 손에 들어온다
  _equip() { if (!TOOL[this.combo?.adj.id]) return; const F = laws(this.combo).feel; for (const p of this.players) { p.tool = freshTool(this.combo.adj.id); if (p.tool.id === 'net') p.tool.tele = 0.95 * F; } this.emit({ t: 'equip', tool: TOOL[this.combo.adj.id].id }); }

  _spawnCargo() {
    this._clearCargo(); if (this.players[0].tool?.adj !== this.combo.adj.id) this._equip();
    this.cargo = new CargoBody(this.R, this.world, this.combo, V(DROP.x, DROP.y + 5.2, DROP.z), FACE[this.combo.noun.id] ?? 0); this.tt = newTeeter((this.round * 7919 + (this.rand() * 1e6 | 0)) | 0); /* 판마다 기우는 쪽이 다르다 */
    this.cargo.active = false; if (this.cargo.lift) this.cargo.anchor = { x: DROP.x, y: DROP.y, z: DROP.z, len: 0.34 };
  }
  // 첫 화면 시범용: 뽑기를 건너뛰고 다리 앞에서 바로 시작한다
  stage(combo) {
    const { x, z } = this.lv.demo, fy = this.lv.demo.y, y = fy + (this.lv.demo.fall ?? 1.2), at = this.lv.at(this.lv.project(x, z).s, {});
    this.startRound(); this.combo = combo; this._reveal(); const cg = this.cargo, t0 = cg.root.body.translation();
    for (const p of cg.parts) { const t = p.body.translation(); p.body.setTranslation({ x: x + t.x - t0.x, y: t.y - t0.y + y, z: z + t.z - t0.z }, true); }
    this.players.forEach((p, i) => { const k = i ? -1.7 : 1.7, yaw = Math.atan2(at.tx, at.tz); p.teleport({ x: x + at.tx * k, y: fy + 0.1, z: z + at.tz * k + (i ? 0.2 : -0.2), yaw: i ? yaw : yaw + Math.PI }); });
    if (cg.anchor) Object.assign(cg.anchor, { x, y: fy, z }); this.phase = 'carry'; this.phaseT = 0; this.runTime = 0; cg.active = true; cg.standY = 1; this.emit({ t: 'go' });
  }
  _clearCargo() { if (this.cargo) { this.cargo.removeFrom(this.world); this.cargo = null; } for (const p of this.players) { p.grips = null; if (p.tool) { if (p.tool.reel) p.col.setCollisionGroups(GR.player); p.tool.cast = p.tool.reel = null; } } this.holders = 0; }

  // ── 손 ───────────────────────────────────
  // blame: 놓친 까닭이 다른 사람에게 있을 때 { p, why }
  release(p, why, blame) {
    if (!p.grips) return false;
    const T = p.tool?.id; p.grips = null; p.grabCd = why === 'slip' || why === 'tip' ? { net: 0.12, lasso: 0.3 }[T] ?? 0.55 : 0.16; p.stretchT = 0; p.wet = 0; p.lastSlip = this.time; if (p.tool) { if (p.tool.reel) p.col.setCollisionGroups(GR.player); p.tool.reel = p.tool.cast = null; p.tool.lower = 0; } // 채는 놓치자마자 다시 휘두를 수 있다
    this.holders = this.players.filter((q) => q.grips).length;
    if (why === 'fall' && !this.holders && this.cargo) this.cargo.freeT = -1.7; // 넘어져서 놓치면 한동안은 느릿느릿 떠올라 되찾을 틈이 있다
    if (why !== 'leave' && why !== 'end' && this.phase === 'carry') { this.slips.push({ t: this.time, p: blame ? blame.p : p.idx, why: blame ? blame.why : why }); if (why !== 'tip' || blame?.p === undefined) p.slips++; else if (this.players[blame.p] !== p) this.players[blame.p].slips++; }
    this.emit({ t: 'release', p: p.idx, why, stretch: p.stretch, pos: p.gripCenter.clone() });
    return true;
  }
  nearCargo(p) {
    const cg = this.cargo; let bd = 1e9, bx = 0, bz = 0;
    _a.copy(p.pos); _a.y -= 0.15;
    for (const part of cg.parts) for (const { col } of part.cols) {
      const pr = col.projectPoint(_a, true); if (!pr) continue;
      const d = Math.hypot(pr.point.x - _a.x, pr.point.z - _a.z) + Math.abs(pr.point.y - _a.y) * 0.5;
      if (d < bd) { bd = d; bx = pr.point.x; bz = pr.point.z; }
    }
    return bd < 1e8 ? { d: bd, a: Math.atan2(bx - p.pos.x, bz - p.pos.z) } : null;
  }

  // ── 한 틱 (1/60초) ────────────────────────
  step(inputs) {
    this.time += DT; this.phaseT += DT; this.frame++; this.clock += DT;
    this.players.forEach((p, i) => { const s = inputs?.[p.idx] ?? inputs?.[i]; if (s) Object.assign(p.input, s); });
    this._flow(); this._cheer();
    const cg = this.cargo;
    const frozen = this.phase === 'receipt';
    this.holders = this.players.filter((p) => p.grips).length;
    // 드는 사람 수와 무게에 따른 걸음
    if (cg) {
      const eff = cg.mass * cg.gScale * GRAV, cap = P.cap * Math.max(1, this.holders), over = eff / cap;
      this.dragging = over > 1.02;
      for (const p of this.players) {
        let k = 1; if (p.grips && !p.tool?.reel && this.holders === 1) k = 0.34; /* 혼자서는 한쪽 끝을 질질 끈다 */ else if (p.grips && !p.tool?.reel) { k = 0.9 - 0.34 * clamp(over, 0, 1); if (over > 1) k = clamp(0.52 - (over - 1) * 0.14, 0.37, 0.52); if (cg.adj === 'heavy') k = over > 1 ? clamp(0.54 - (over - 1) * 0.1, 0.4, 0.54) : 0.94 - 0.4 * Math.pow(over, 0.7); }
        if (p.tool?.id === 'strap' && p.grips) k *= p.tool.sta <= 0 ? 0.5 : 1 - 0.18 * clamp(1 - p.tool.sta * 2.5, 0, 1); // 지치면 후들후들
        p.speedK += (k - p.speedK) * 0.2;
      }
      const f = cg.friction * (this.holders > 1 && this.dragging ? 0.22 : this.holders > 1 ? 0.7 : 1);
      if (f !== this._cf) { this._cf = f; for (const [h] of cg.colOwner) this.world.getCollider(h)?.setFriction(f); }
    } else for (const p of this.players) p.speedK += (1 - p.speedK) * 0.2;

    for (let s = 0; s < SUB; s++) {
      const dt = DT / SUB, vb = cg ? cg.parts.map((q) => q.body.linvel()) : null;
      for (const p of this.players) p.update(dt, this);
      if (cg) {
        for (const p of this.players) {
          const can = !frozen && (this.phase === 'carry' || (this.phase === 'reveal' && this.phaseT > 0.9)), T = p.tool, had = !!p.grips;
          if (T?.cast) { if (can) stepCast(p, dt, this); else T.cast = null; }
          if (p.input.grab && !p.grips && can) { p.tryGrab(this); if (T) T.lower = 0; }
          else if (!p.input.grab && p.grips) { // 장갑을 끼고 가만히 서서 놓으면 살포시 내려놓는다
            if (T?.id === 'gloves' && this.phase === 'carry' && p.grounded && !p.groundCargo && !this.dragging && p.wish < 0.3 && this.holders === 1) { if (!T.lower) { T.lower = 0.55; this.emit({ t: 'setDown', p: p.idx }); } T.lower -= dt; if (T.lower <= 0) this.release(p, 'release'); } else this.release(p, 'release');
          } else if (T && p.input.grab) T.lower = 0;
          if (p.grips && !had) { this.holders++; if (cg.tied) { cg.tied = false; cg.anchor = null; this.emit({ t: 'untie', pos: cg.center(V()) }); } cg.touched = true; }
          if (T && !p.grips) { T.sta = Math.min(1, T.sta + 0.4 * dt); T.bub = Math.min(1, T.bub + 0.3 * dt); T.squat = Math.max(0, T.squat - 4 * dt); }
        }
        stepTeeter(this, dt); for (const p of this.players) if (p.grips) p.applyGrips(dt, this);
        for (const d of cg.doors) d.gripped = this.players.some((p) => p.grips?.some((q) => q.owner.door === d));
        cg.bound = cg.slackT > 0 ? false : this.players.some((p) => p.grips && (p.tool?.id === 'strap' || (p.tool?.id === 'lasso' && !p.tool.reel))); if (cg.adj === 'bouncy') stepSlosh(this, dt); // 띠나 밧줄로 묶이면 문이 못 열린다
        cg.substep(dt, this.holders, (e) => this.emit(e)); hold(this, dt);
        if (cg.flopKick) { cg.flopKick = 0; for (const p of this.players) if (p.grips) { p.loose += cg.law.loosen * Math.min(1, Math.hypot(p.vel.x - p.groundVel.x, p.vel.z - p.groundVel.z) / 2); const y = cg.law.yank / this.holders; if (p.grounded) p.body.applyImpulse({ x: cg.flopDir.x * y * P.mass, y: 0, z: cg.flopDir.z * y * P.mass }, true); } } // 튀는 쪽으로 사람도 휙 끌려간다
      }
      this.subT = s * dt; for (const h of this.hazards) h.step(dt, this);
      const v0 = cg ? cg.parts.map((q) => q.body.linvel()) : null;
      this.world.step(this.queue);
      this._contacts(dt, v0, vb);
    }
    this._after();
  }

  // ── 장애물이 쓰는 도구 ─────────────────────
  // 사람을 툭 쳐서 넘어뜨린다
  // 떠오르는 물건을 놓친 채 떨어졌으면 물건 바로 뒤쪽 길에서 되살아나 채를 휘두를 기회를 준다
  // 짝이 물건을 지키고 있으면 비어 있는 쪽에서 되살아난다 (좁은 다리에서는 물건을 돌아갈 수 없으니까)
  _chaseSpot(p) {
    const cg = this.cargo; if (!cg || !cg.touched || this.phase !== 'carry') return null; const mate = this.players.find((q) => q !== p && q.state === 'walk'), b = cg.root.body.translation(), pr = this.lv.project(b.x, b.z), o = {}; if (!mate && (cg.adj !== 'floaty' || cg.tied)) return null;
    let sg = -1; if (mate) { if (mate.pos.distanceTo(b) > 5) return null; sg = this.lv.project(mate.pos.x, mate.pos.z).s > pr.s ? -1 : 1; }
    for (const back of [1.9, 2.5, 1.6, 3.2, 4.2, 5.4]) {
      const at = pr.s + sg * back; if (at < 1 || at > this.lv.len) continue; this.lv.at(at, o); let ok = true, y = -1e9; for (const [k, l] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) { const h = this.world.castRay(new this.R.Ray({ x: o.x + o.tx * k - o.tz * l, y: o.y + 0.9, z: o.z + o.tz * k + o.tx * l }, { x: 0, y: -1, z: 0 }), 1.6, true, undefined, GR.worldRay); if (!h) { ok = false; break; } y = Math.max(y, o.y + 0.9 - h.timeOfImpact); }
      if (ok) return { x: o.x, y, z: o.z, yaw: Math.atan2(-sg * o.tx, -sg * o.tz) }; } return null;
  }
  bop(p, vx, vy, vz) { if (p.state !== 'walk' || this.time - (p.lastKnock ?? -9) < 1.4) return false; p.lastKnock = this.time; if (!p.knock(vx, vy, vz, this)) return false; this.emit({ t: 'bonk', p: p.idx, v: Math.hypot(vx, vy, vz) }); return true; }
  // 사람을 납작하게 만든다
  flatten(p, dur) { if (p.state === 'gone' || p.state === 'flat') return; this.release(p, 'fall'); p.flatten(dur); this.emit({ t: 'flat', p: p.idx, pos: p.pos.clone() }); }
  // 공 모양 자리(at, r)에 물건이 닿아 있으면 dir 쪽으로 kc만큼 밀치고 dv만큼의 충격을 준다
  smack(at, r, dir, kc, dv, up, slab) {
    const cg = this.cargo; if (!cg || this.phase !== 'carry' || !cg.touched) return false; let near = null, nd = r;
    for (const [h, o] of cg.colOwner) { const col = this.world.getCollider(h), pr = col?.projectPoint(at, true); if (!pr) continue; if (slab && Math.abs(slab.F.uv(pr.point.x, pr.point.z)[0] - slab.u) > slab.hu + 0.12) continue; const d = pr.isInside ? 0 : Math.hypot(pr.point.x - at.x, pr.point.y - at.y, pr.point.z - at.z); if (d < nd) { nd = d; near = { o, x: pr.point.x, y: pr.point.y, z: pr.point.z }; } }
    if (!near) return false; const k = clamp(62 / cg.mass, 0.55, 1.15) * (this.holders ? 0.75 : 1);
    if (kc) for (const p of cg.parts) { const v = p.body.linvel(), al = v.x * dir.x + v.z * dir.z, j = Math.max(0, kc * k - al) * p.m; p.body.applyImpulse({ x: dir.x * j, y: up * k * p.m, z: dir.z * j }, true); }
    this._hitT = this.time; this._pend = null; this.impacts.length = 0; this._impact({ dv: dv * clamp(62 / cg.mass, 0.45, 1), bc: null, dir, at: near, cap: clamp(50 / cg.mass, 0.55, 1) }); return true; // 무거운 것일수록 부딪혀도 덜 흔들리고 덜 상한다 
  }
  _contacts(dt, v0, vb) {
    const cg = this.cargo; if (!cg) { this.queue.drainContactForceEvents(() => {}); return; }
    let best = 0, bc = null, hzDv = 0, touch = false, soft = false;
    this.queue.drainContactForceEvents((e) => {
      const h1 = e.collider1(), h2 = e.collider2(); const o1 = cg.colOwner.get(h1), o2 = cg.colOwner.get(h2);
      const f = e.totalForceMagnitude();
      if (!o1 && !o2) { // 사람이 문에 치임
        const hz = this.hazOf.get(h1) || this.hazOf.get(h2);
        if (hz?.hitPlayer) { const p = this.players.find((q) => q.col.handle === h1 || q.col.handle === h2); if (p) hz.hitPlayer(this, p); }
        return;
      }
      const o = o1 || o2, other = o1 ? h2 : h1;
      const pl = this.players.find((q) => q.col.handle === other);
      const d = e.maxForceDirection();
      if (pl) { // 물건에 세게 맞은 사람
        const j = f * dt / P.mass, cv = o.part.body.linvel(), rx = cv.x - pl.vel.x, ry = cv.y - pl.vel.y, rz = cv.z - pl.vel.z, sp = Math.hypot(rx, ry, rz);
        const lim = pl.grips ? 6.2 : 4.2;
        if (j > 1.5 && sp > lim && this.time - (pl.lastKnock ?? -9) > 1.6) { pl.lastKnock = this.time; if (pl.knock(rx * 0.45, 2.4, rz * 0.45, this)) this.emit({ t: 'bonk', p: pl.idx, v: sp }); }
        return;
      }
      if (o.door) o.door.blocked = 0.12;
      { const hz = this.hazOf.get(other); if (hz?.hitCargo) hzDv = Math.max(hzDv, hz.hitCargo(this)); }
      if (this.offCols.has(other) && o.part === cg.root) this.offroad = true; /* 목이나 꼬리가 길 밖에 걸친 건 괜찮다: 몸통이 떨어져야 추락 */ if (this.softCols.has(other)) soft = true;
      touch = true; if (f > best) { best = f; bc = [h1, h2]; }
    });
    // 충격량 = 온몸 운동량이 한 스텝에 바뀐 양 - 중력. 관절끼리 주고받는 힘은 합치면 0이라 바깥 충돌만 남는다.
    let jx = 0, jy = 0, jz = 0;
    cg.parts.forEach((q, i) => { const v = q.body.linvel(), a = v0[i]; jx += q.m * (v.x - a.x); jy += q.m * (v.y - a.y + GRAV * cg.gScale * dt); jz += q.m * (v.z - a.z); });
    if (!touch) { jx = jy = jz = 0; }
    // 손으로 눌러 대는 힘은 부딪힘이 아니다: 손까지 합쳐서 실제로 속도가 바뀐 만큼만 센다
    const D = [0, 0, 0]; if (vb) cg.parts.forEach((q, i) => { const v = q.body.linvel(), a = vb[i]; D[0] += q.m * (v.x - a.x); D[1] += q.m * (v.y - a.y); D[2] += q.m * (v.z - a.z); });
    const tot = Math.hypot(jx, jy, jz), buf = this.impacts; buf.push([jx, jy, jz, ...D]); if (buf.length > 4) buf.shift();
    const J = [0, 1, 2, 3, 4, 5].map((k) => buf.reduce((a, b) => a + b[k], 0)), sum = Math.hypot(J[0], J[1], J[2]), dir = sum > 0 ? { x: J[0] / sum, y: J[1] / sum, z: J[2] / sum } : null;
    this.pressBase = (this.pressBase ?? 0) + (Math.min(tot, cg.mass * GRAV * dt * 3) - (this.pressBase ?? 0)) * 0.05;
    let dv = dir ? Math.min(sum - 4 * this.pressBase, J[3] * dir.x + J[4] * dir.y + J[5] * dir.z) / cg.mass : 0;
    if (soft) dv *= 0.4; if (hzDv) dv = Math.max(dv, hzDv);
    if (dv > 0.9 && this.time - (this._hitT ?? -9) > 0.12) {
      this._pend = this._pend ? { dv: Math.max(dv, this._pend.dv), bc: this._pend.bc, dir: this._pend.dir, n: this._pend.n + 1 } : { dv, bc, dir, n: 1 };
    }
    if (this._pend && (dv < this._pend.dv * 0.98 || this._pend.n >= 4 || !(dv > 0.9))) {
      const h = this._pend; this._pend = null; this._hitT = this.time; buf.length = 0; this._impact(h);
    }
  }

  _impact({ dv, bc, dir, at, cap = 1 }) {
    const cg = this.cargo; let pos = cg.center(_a).clone();
    if (bc) { const a = this.world.getCollider(bc[0]), b = this.world.getCollider(bc[1]); if (a && b) this.world.contactPair(a, b, (m) => { if (m.numSolverContacts() > 0) { const c = m.solverContactPoint(0); if (c) pos.set(c.x, c.y, c.z); } }); }
    if (at) pos.set(at.x, at.y, at.z); if (pos.distanceTo(cg.center(_b)) > 5) pos.copy(_b);
    // 출렁: 부딪히면 튕겨 나간다
    if (cg.adj === 'bouncy' && dv > 1.6 && dir && this.phase === 'carry' && cg.touched) {
      const v = cg.root.body.linvel(), out = v.x * dir.x + v.y * dir.y + v.z * dir.z, want = Math.min(cg.bounceV, dv * cg.law.bounceK) * cg.bounceLeft * (this.holders ? 0.55 : 1);
      if (want > out) for (const p of cg.parts) p.body.applyImpulse({ x: dir.x * (want - out) * p.m, y: dir.y * (want - out) * p.m, z: dir.z * (want - out) * p.m }, true);
      if (dir.y > 0.6 && !this.holders) for (const p of cg.parts) { const u = p.body.linvel(); p.body.setLinvel({ x: u.x * 0.6, y: u.y, z: u.z * 0.6 }, true); } // 바닥에서 눌렸다 튈 때는 옆으로 덜 간다: 제자리에서 통통
      cg.bounceLeft = Math.max(0.12, cg.bounceLeft * (0.52 + cg.s * 0.1)); this.emit({ t: 'bounce', v: want, pos, dir });
    }
    const safe = this.phase !== 'carry' || !cg.active || !cg.touched; // 아무도 손대기 전에는 금이 안 간다
    let tough = cg.tough; if (cg.calm > 0) tough += (cg.flopV ?? 1.4) + 1.1; if (cg.adj === 'bouncy') tough += 0.5;
    // 손에 들려 있으면 말랑한 팔이 충격을 받아 준다. 놓쳐서 떨어뜨리면 그대로 다 맞는다.
    const held = this.holders > 0; if (held) tough += 0.75; if (this.tt.both && this.tt.hopT < 0.9 && dir?.y > 0.5) tough += 1.4; // “차!” 하고 솟았다 내려앉을 때는 둘이 받치고 있다
    const over = dv - tough, top = 52 * cap + (cg.adj === 'fragile' ? 9 * cg.s : 0);
    let dmg = 0; if (over > 0 && !safe) dmg = Math.min(17 * cg.frag * (held ? 0.62 : 1) * Math.pow(over, 1.12) * this.diff.dmg, top);
    if (held && cg.adj === 'fragile') dmg = Math.min(this._cushion(dmg / 0.62, pos), top * 0.62); // 뽁뽁이가 대신 터진다. 알이 다 터졌어도 들고 있는 동안 한 방에 박살 나지는 않는다
    if (this.tt.spill && !held && dir?.y > 0.4 && (cg.up(_b).y < 0.72 || this.time - this.tt.spill.t > 0.6)) { // 옆구리가 땅에 닿을 때
      const d = this.tt.spill.d; dmg = Math.min(Math.max(dmg, d), d * 2); this.tt.spill = null; } // 기울어 쏟아진 물건은 낮은 데서 떨어져도 크게 다친다
    this.emit({ t: 'hit', v: dv, pos, dir, dmg });
    if (dmg > 0.8) this._damage(dmg, pos, dir);
  }
  popBubbles(p, amt) { const T = p.tool, was = T.bub; T.bub = Math.max(0, T.bub - amt); const n = Math.round(was * 40) - Math.round(T.bub * 40); if (n > 0) this.emit({ t: 'bubble', p: p.idx, n, left: T.bub, pos: p.gripCenter?.clone() }); if (was > 0 && T.bub <= 0) this.emit({ t: 'bubbleOut', p: p.idx }); }
  _cushion(d, pos) { // 장갑이 남아 있으면 충격의 대부분을 받아 낸다
    const H = this.players.filter((p) => p.grips), CAP = 42; let left = d; void pos;
    for (const p of H) { const take = Math.min(d * 0.78 / H.length, p.tool.bub * CAP); left -= take; this.popBubbles(p, Math.max(take, 0.6) / CAP); } return left;
  }
  spilt(pos) { const d = this.tt.spill?.d; this.tt.spill = null; if (d > 0) this._damage(d, pos.clone(), { x: 0, y: 1, z: 0 }); }
  _damage(d, pos, dir) {
    const was = this.hp; this.hp = Math.max(0, this.hp - d);
    this.emit({ t: 'crack', dmg: d, hp: this.hp, was, pos, dir });
    if (this.hp <= 0) this._fail('break', pos);
  }

  _fail(kind, pos) {
    if (this.phase !== 'carry') return;
    const holding = this.players.filter((p) => p.grips).map((p) => p.idx);
    const c = findCulprit({ kind, failT: this.time, slips: this.slips, holding });
    this.phase = 'ending'; this.phaseT = 0; this.streakWas = this.streak; this.streak = 0;
    this._finish({ ok: false, kind, culprit: c, state: { break: '박살', fall: '추락', ascend: '승천', giveup: '포기' }[kind] });
    this.emit({ t: 'fail', kind, pos: pos || this.cargo?.center(V()) });
    if (kind === 'break') { this._clearCargoSoon = true; }
  }
  _succeed() {
    this.phase = 'ending'; this.phaseT = 0; for (const p of this.players) { p.spot = undefined; p.there = false; p.hopT = 0; } const g = GRADE(this.hp); this.streak++; this.newBest = this.streak > this.best; this.best = Math.max(this.best, this.streak);
    const mx = Math.max(...this.players.map((p) => p.holdTime)); const lead = this.players.filter((p) => p.holdTime > mx - 0.25).map((p) => p.idx);
    this._finish({ ok: true, kind: 'ok', state: g.label, stars: g.stars, longest: lead, holdTime: mx });
    this.emit({ t: 'success', stars: g.stars });
    // 길에서 떨어졌거나 한참 뒤처진 친구도 축하 자리에는 하늘에서 떨어져 끼어든다
    { const D = this.pad, [fx, fz] = this.lv.face, far = (p) => p.state === 'gone' || Math.hypot(p.pos.x - D.x, p.pos.z - D.z) > 5 || Math.abs(p.pos.y - 0.9 - D.y) > 2.5, [a, b] = this.players; if (far(a) || far(b)) { const q = far(a) ? b : a; q.spot = fx ? (q.pos.z - D.z) * fx < 0 ? -1 : 1 : (q.pos.x - D.x) * -fz < 0 ? -1 : 1; (q === a ? b : a).spot = -q.spot; for (const p of this.players) if (far(p)) { this.release(p, 'fall'); p.teleport({ x: D.x - fx * 0.75 - fz * p.spot * 1.95, y: D.y + 4.2, z: D.z - fz * 0.75 + fx * p.spot * 1.95, yaw: Math.atan2(-fx, -fz) }); p.late = true; this.emit({ t: 'late', p: p.idx, pos: p.pos.clone() }); } } }
  }
  // 배달 성공: 물건 양옆으로 비켜서서 화면을 보고 폴짝폴짝 뛴다
  _cheer() {
    const on = !!this.result?.ok && (this.phase === 'ending' || this.phase === 'receipt'); if (!on) { for (const p of this.players) p.cheer = 0; return; }
    const [fx, fz] = this.lv.face, yawF = Math.atan2(-fx, -fz); const cg = this.cargo; if (cg) { // 물건도 발판 위에 똑바로 서서 얼굴을 내민다
      cg.active = false; cg.tied = true; cg.anchor = null; const b = cg.root.body, p = b.translation(), r = b.rotation(), v = b.linvel(), w = b.angvel(), k = Math.min(1, this.phaseT * 3), sp = (x, m) => clamp(x * 9, -m, m);
      const ty = this.pad.y + (cg.standY ?? 1) + 0.05 + 0.5 * Math.sin(Math.min(1, this.phaseT / 0.55) * Math.PI);
      _q.setFromAxisAngle(UPV, yawF + ({ cake: 0, glass: 0, fridge: 0.35 }[this.combo.noun.id] ?? 0.55)).multiply(_q2.set(r.x, r.y, r.z, r.w).invert()); quatToRotVec(_q, _b); if (_b.length() > 0.9) _b.setLength(0.9);
      b.setLinvel({ x: v.x + (sp(this.pad.x + 0.1 * fx - p.x, 4) - v.x) * k * 0.5, y: v.y + (sp(ty - p.y, 5) - v.y) * k * 0.5, z: v.z + (sp(this.pad.z + 0.1 * fz - p.z, 4) - v.z) * k * 0.5 }, true); b.setAngvel({ x: w.x + (_b.x * 9 - w.x) * k * 0.5, y: w.y + (_b.y * 9 - w.y) * k * 0.5, z: w.z + (_b.z * 9 - w.z) * k * 0.5 }, true);
    }
    const left = this.players[0].pos.z <= this.players[1].pos.z ? 0 : 1; const t = this.time;
    for (const p of this.players) {
      const inp = p.input; inp.grab = false; inp.jump = false; inp.x = inp.z = 0; if (p.state !== 'walk') { p.cheer = 0; continue; }
      p.spot ??= (this.players.indexOf(p) === left ? -1 : 1);
      const dx = this.pad.x - fx * 0.75 - fz * p.spot * 1.95 - p.pos.x, dz = this.pad.z - fz * 0.75 + fx * p.spot * 1.95 - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.22 && !p.there) { const k = Math.min(1, d * 1.6 + 0.25); inp.x = dx / d * k; inp.z = dz / d * k; if (this.phaseT > 1.6 && this.phase === 'ending') p.there = true; continue; }
      p.there = true; p.cheer = 1; p.yaw += clamp(wrapPi(yawF - p.spot * 0.42 - p.yaw), -9 * DT, 9 * DT);
      if (p.grounded && t > (p.hopT ?? 0)) { p.hopT = t + (this.phase === 'ending' ? 0.5 : 1.15) + p.idx * 0.07; p.body.applyImpulse({ x: 0, y: P.mass * 3.3, z: 0 }, true); p.jumpCd = 0.16; }
    }
  }
  _finish(r) {
    const mostN = Math.max(0, ...this.players.map((p) => p.slips));
    this.result = { ...r, combo: this.combo, time: this.runTime, section: this.lv.sections[this.stat.section], sectionIdx: this.stat.section, map: this.lv.id, diff: this.diff.id, wet: !!this.cargo && this.lv.water(this.cargo.center(_c).x, _c.z) !== null, rescued: this.rescued, puller: this.puller, hp: this.hp,
      most: mostN ? { who: this.players.filter((p) => p.slips === mostN).map((p) => p.idx), n: mostN } : null, streak: this.streak, best: this.best, solo: this.solo, yo: this.tt?.yos || 0, yoMiss: this.tt?.misses || 0 };
  }

  _flow() {
    const t = this.phaseT;
    if (this.phase === 'ready') {
      const p = this.players[this.puller]; if (!p) return;
      const d = Math.hypot(p.pos.x - LEVER.x, p.pos.z - LEVER.z); p.nearLever = d < 2.5;
      if (p.nearLever && p.input.grab && t > 0.25) { p.leverHold = true; this.pullLever(this.forced); }
    } else if (this.phase === 'spin') {
      for (let i = 0; i < 3; i++) if (this._reel === i && t >= 1.15 + i * 0.75) { this._reel++; if (i === 1) this._equip(); this.emit({ t: 'reel', i, combo: this.combo }); }
      if (t > 0.6) for (const p of this.players) p.leverHold = false;
      if (t >= 2.95) this._reveal();
    } else if (this.phase === 'reveal') {
      if (t >= 2) { this.phase = 'carry'; this.phaseT = 0; this.runTime = 0; this.cargo.active = true; this.cargo.standY = this.cargo.root.body.translation().y - DROP.y; this.emit({ t: 'go' }); }
    } else if (this.phase === 'carry') {
      this.runTime += DT;
      for (const p of this.players) if (p.grips) p.holdTime += DT;
      // 다 같이 포기 2초
      if (this.players.every((p) => p.input.giveup)) { this.giveUp += DT; if (this.giveUp >= 2) this._fail('giveup'); } else this.giveUp = Math.max(0, this.giveUp - DT * 3);
    } else if (this.phase === 'ending') {
      if (t >= (this.result.ok ? 3.0 : this.result.kind === 'break' ? 1.9 : this.result.kind === 'giveup' ? 0.5 : 1.7)) { this.phase = 'receipt'; this.phaseT = 0; for (const p of this.players) this.release(p, 'end'); this.emit({ t: 'receipt', result: this.result }); }
    }
  }

  _after() {
    const cg = this.cargo;
    for (const p of this.players) {
      const t = p.body.translation(), v = p.body.linvel(); p.pos.set(t.x, t.y, t.z); p.vel.set(v.x, v.y, v.z);
      const pr = this.lv.project(t.x, t.z), wet = this.lv.water(t.x, t.z); p.s = pr.s;
      if (p.state === 'gone') { if (p.stateT > 0) p.stateT += 0; p.goneT += DT; if (!p.dipped && t.y < 0.35 && p.goneWater) { p.dipped = true; this.emit({ t: 'dip', p: p.idx, pos: p.pos.clone() }); } const chase = p.goneT > (this.players.some((q) => q !== p && q.state === 'walk') ? 1.5 : 1.1) && this._chaseSpot(p); if (chase) { p.teleport(chase); p.lastKnock = this.time; this.emit({ t: 'respawn', p: p.idx, chase: true }); continue; } if (p.goneT > 2) { p.teleport(this.lv.respawn[p.checkpoint]); if (this.players.some((q) => q !== p && q.pos.distanceTo(p.pos) < 0.9)) { const s = this.lv.respawn[p.checkpoint]; p.teleport({ ...s, x: s.x + 0.5, z: s.z + 0.8 }); } this.emit({ t: 'respawn', p: p.idx }); } continue; }
      if (p.grounded && pr.d < 3.4 && Math.abs(t.y - 0.9 - pr.y) < 1.6) p.checkpoint = Math.max(p.checkpoint, this.lv.section(pr.s));
      if (t.y < pr.y - 2.6 || t.y < this.lv.killY) {
        this.release(p, 'fall'); p.state = 'gone'; p.stateT = 0; p.goneT = 0; this.emit({ t: 'playerFall', p: p.idx, water: wet !== null });
        p.goneY = t.y; p.dipped = false; p.goneWater = wet !== null;
      }
    }
    // 사라지는 동안엔 계속 떨어지게 두고 물에 닿으면 멈춘다
    for (const p of this.players) if (p.state === 'gone' && p.pos.y < -3) { p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setTranslation({ x: p.pos.x, y: -3, z: p.pos.z }, true); }
    if (this._clearCargoSoon) { this._clearCargoSoon = false; this.brokenPose = this._pose(); this.emit({ t: 'shatter', pose: this.brokenPose }); this._clearCargo(); return; }
    if (!cg || !this.cargo) return;
    const c = cg.center(_a), pr = this.lv.project(c.x, c.z); this.cargoS = pr.s; cg.s0 = pr.s;
    if (this.phase === 'carry') {
      if (pr.d < 4) { this.stat.section = this.lv.section(pr.s); this.stat.maxS = Math.max(this.stat.maxS, pr.s); }
      if (!cg.touched && cg.adj === 'bouncy') for (const p of cg.parts) { const v = p.body.linvel(); if (v.y > 0) p.body.setLinvel({ x: v.x * 0.97, y: v.y * 0.94, z: v.z * 0.97 }, true); }
      if (this.holders) { this.floatT = 0; cg.bounceLeft = Math.min(1, cg.bounceLeft + DT * 0.6); }
      // 승천
      if (cg.lift > 0 && !this.holders && !cg.tied) { this.floatT += DT; const h = cg.lowY() - pr.y; cg.over = clamp((h - 5.2) / 1.5, 0, 1); /* 채가 닿는 높이를 넘어서면 훌쩍 */ if (h > 7.2) return this._fail('ascend'); } else cg.over = 0;
      // 추락
      if (c.y < pr.y - 1.7 || this.offroad) { this.offroad = false; if (this.rescues > 0) return this._rescue(); return this._fail('fall'); }
      if (this.rescueT > 0) this._float(cg);
      // 배달 발판
      const on = Math.hypot(c.x - this.pad.x, c.z - this.pad.z) < this.pad.r + 0.25 && c.y < this.pad.y + (this.holders ? 4.9 : 3.4); // 채에 걸려 높이 떠 있어도 들고 서 있으면 도착이다
      if (on) { if (!this.padT) this.emit({ t: 'pad' }); this.padT += DT; const k = Math.floor(this.padT); if (k > 0 && k < 3 && k !== Math.floor(this.padT - DT)) this.emit({ t: 'padTick', k }); } else this.padT = Math.max(0, this.padT - DT * 1.5);
      if (this.padT >= 3) this._succeed();
    } else if (this.phase === 'ending' && this.result && !this.result.ok) {
      if (this.offroad && !this._offHit && this.result.kind === 'fall') { this._offHit = true; const w = this.lv.water(c.x, c.z) !== null && c.y < 1.5; if (!w) { this.emit({ t: 'shatter', pose: this._pose() }); this._clearCargo(); } }
      if (this.cargo && this.result.kind === 'fall' && this.lv.water(c.x, c.z) !== null && c.y < 0.3 && !this._splashed) { this._splashed = true; this.emit({ t: 'splash', pos: c.clone() }); }
    }
    this.offroad = false;
    if (this.phase !== 'ending') { this._offHit = false; this._splashed = false; }
    // 문짝에 맞음
    if (this.cargo) for (const d of cg.doors) if (d.w > 2.4 && d.hitCd <= 0) {
      for (const p of this.players) {
        if (p.state !== 'walk' || (p.grips && d.w < 4.6)) continue; // 물건을 쥔 사람은 세게 열릴 때만 맞는다
        const b = cg.root.body, t = b.translation(), r = b.rotation(); const q = new Quaternion(r.x, r.y, r.z, r.w).invert();
        _b.copy(p.pos).sub(t).applyQuaternion(q); if (_b.y < -0.2 || _b.y > 2.4) continue;
        const x = (_b.x - d.hinge[0]) * -d.side, z = _b.z - d.hinge[2], rr = Math.hypot(x, z), a = Math.atan2(z, x);
        if (rr < 1.15 && rr > 0.2 && Math.abs(a - d.a) < 0.42) { d.hitCd = 1; d.w *= 0.4; _b.set(0, 0, 1).applyQuaternion(q.invert()); this.emit({ t: 'doorHit', p: p.idx }); p.knock(_b.x * 4.4, 2.6, _b.z * 4.4, this); }
      }
    }
  }

  // 순한맛: 떨어진 물건을 풍선이 한 번 건져 준다
  _rescue() {
    this.rescues--; this.rescued++; this.rescueT = 2.6; const cg = this.cargo, sp = this.lv.respawn[this.stat.section], t0 = cg.root.body.translation(), dx = sp.x - t0.x, dy = sp.y + 4.2 - t0.y, dz = sp.z - t0.z;
    for (const p of this.players) if (p.grips) this.release(p, 'fall'); for (const p of cg.parts) { const t = p.body.translation(); p.body.setTranslation({ x: t.x + dx, y: t.y + dy, z: t.z + dz }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
    this.impacts.length = 0; this._pend = null; this.emit({ t: 'rescue', pos: V(sp.x, sp.y + 4, sp.z), section: this.stat.section });
  }
  _float(cg) { this.rescueT -= DT; if (this.holders) this.rescueT = 0; this._hitT = this.time; this._pend = null; for (const p of cg.parts) { const v = p.body.linvel(), w = p.body.angvel(); p.body.setLinvel({ x: v.x * 0.9, y: Math.max(v.y, -1.9), z: v.z * 0.9 }, true); p.body.setAngvel({ x: w.x * 0.9, y: w.y * 0.9, z: w.z * 0.9 }, true); } cg.root.body.applyTorqueImpulse({ x: 0, y: 0, z: 0 }, true); }

  _pose() { return this.cargo.parts.map((p) => { const t = p.body.translation(), r = p.body.rotation(), v = p.body.linvel(), w = p.body.angvel(); return { name: p.name, p: [t.x, t.y, t.z], q: [r.x, r.y, r.z, r.w], v: [v.x, v.y, v.z], w: [w.x, w.y, w.z] }; }); }
  drain() { const e = this.events; this.events = []; return e; }
}
export { makeCombo };
