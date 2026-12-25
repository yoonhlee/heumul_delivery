// 한 판의 흐름과 물리 세계. 화면과 소리는 전혀 모른다 (node에서도 그대로 돈다).
import { levelOf, DIFFS } from './level.js';
import { GR } from './groups.js';
import { CargoBody, GRAV } from './cargoBody.js';
import { Player, P } from './player.js';
import { findCulprit, GRADE } from './culprit.js';
import { drawCombo, makeCombo } from './words.js';
import { mulberry32 } from './rng.js';
import { newLean, stepCarry, pose, duck, nudge, stand, gripOffset, FEEL, C } from './carry.js';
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
    this.R = R; this.lv = levelOf(opts.map || 'hill'); this.diff = DIFFS[opts.diff ?? 1]; this.pad = this.lv.pad; this.nPlayers = opts.players || 2; this.rand = mulberry32(opts.seed ?? 1);
    const w = this.world = new R.World({ x: 0, y: -GRAV, z: 0 });
    w.timestep = DT / SUB; w.numSolverIterations = 6;
    this.queue = new R.EventQueue(true);
    this.events = []; this.time = 0; this.frame = 0; this.clock = 0; this.subT = 0;
    this.offCols = new Set(); this.hazOf = new Map(); this.iceCols = new Set(); this.softCols = new Set(); this.gate = this.bridge = null; this.phase = 'ready';
    this._static();
    this.hazards = this.lv.hazards(this);
    this.players = [];
    for (let i = 0; i < this.nPlayers; i++) this.players.push(new Player(R, w, i, SPAWN[i]));
    this.soloRules = this.nPlayers === 1;
    this.phase = 'ready'; this.phaseT = 0; this.puller = 0; this.combo = null; this.prevCombo = null; this.cargo = null;
    this.streak = 0; this.best = 0; this.round = 0; this.hp = 100; this.lean = newLean(1);
    this.result = null; this.slips = []; this.giveUp = 0; this.holders = 0; this.dragging = false;
    this.impacts = [];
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
    this.impacts.length = 0; this.floatT = 0; this.rescueT = 0; this.stat = { section: 0, maxS: 0 }; this.clock = 0; this.rescues = this.diff.rescue; this.rescued = 0; this.lean = newLean(Math.floor(this.rand() * 1e9)); this.rests = 0; this.dropT = undefined; this.dropD = 0; this.drops = 0; for (const h of this.hazards) h.reset();
    if (!retry && this.round > 0) this.puller = (this.puller + 1) % this.players.length;
    this.round++;
    this.players.forEach((p, i) => {
      p.grips = null; p.power = 1; p.weak = p.numb = false; p.lower = undefined; p.restT = 9; p.slips = 0; p.holdTime = 0; p.maxSection = 0;
      const sp = retry ? { x: i ? -2.4 : 2.4, y: 12, z: 7, yaw: Math.PI + (i ? -0.6 : 0.6) } : SPAWN[this.players.length === 1 ? 0 : i === this.puller ? 0 : 1];
      p.teleport(sp); p.col.setFriction(0);
    });
    if (this.players.length === 1) this.puller = 0;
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

  _spawnCargo() {
    this._clearCargo();
    this.cargo = new CargoBody(this.R, this.world, this.combo, V(DROP.x, DROP.y + 5.2, DROP.z), FACE[this.combo.noun.id] ?? 0, this.players.length === 1 ? 0.5 : 1);
    this.cargo.active = false;
  }
  // 첫 화면 시범용: 뽑기를 건너뛰고 다리 앞에서 바로 시작한다
  stage(combo) {
    const { x, z } = this.lv.demo, fy = this.lv.demo.y, y = fy + (this.lv.demo.fall ?? 1.2), at = this.lv.at(this.lv.project(x, z).s, {});
    this.startRound(); this.combo = combo; this._reveal(); const cg = this.cargo, t0 = cg.root.body.translation();
    for (const p of cg.parts) { const t = p.body.translation(); p.body.setTranslation({ x: x + t.x - t0.x, y: t.y - t0.y + y, z: z + t.z - t0.z }, true); }
    this.players.forEach((p, i) => { const k = i ? -1.7 : 1.7, yaw = Math.atan2(at.tx, at.tz); p.teleport({ x: x + at.tx * k, y: fy + 0.1, z: z + at.tz * k + (i ? 0.2 : -0.2), yaw: i ? yaw : yaw + Math.PI }); });
    this.phase = 'carry'; this.phaseT = 0; this.runTime = 0; cg.active = true; cg.standY = 1; this.emit({ t: 'go' });
  }
  _clearCargo() { if (this.cargo) { this.cargo.removeFrom(this.world); this.cargo = null; } for (const p of this.players) p.grips = null; this.holders = 0; }

  removePlayer(i) { // 중간에 나가면 남은 사람 기준으로
    if (this.players.length < 2) return;
    const p = this.players[i]; this.release(p, 'leave'); this.world.removeRigidBody(p.body); this.players.splice(i, 1);
    this.soloRules = true; this.cargo?.setMassScale(0.5); if (this.puller >= this.players.length) this.puller = 0; this.emit({ t: 'leave', p: p.idx });
  }

  // ── 손 ───────────────────────────────────
  release(p, why) {
    if (!p.grips) return false;
    p.grips = null; p.grabCd = why === 'slip' || why === 'tired' ? 0.55 : 0.16; p.stretchT = 0; p.lower = undefined; p.sink = 0; p.lastSlip = this.time;
    this.holders = this.players.filter((q) => q.grips).length;
    if (this.holders && this.phase === 'carry' && why !== 'leave' && why !== 'end') { const c = this.cargo.center(_a), dx = p.gripCenter.x - c.x, dz = p.gripCenter.z - c.z, d = Math.hypot(dx, dz) || 1; nudge(this, dx / d, dz / d, why === 'release' ? 0.5 : 2.4); if (why === 'tired' || why === 'slip') for (const q of this.players) if (q.grips) { q.power = Math.max(0.04, q.power - 0.34); this.emit({ t: 'strain', p: q.idx }); } } // 짝이 손을 놓으면 그쪽이 푹 꺼진다. 말없이 놓치면 더 크게, 남은 사람 손힘도 뚝 떨어진다
    if (why === 'down') this.dropT = undefined; else if (!this.holders) { this.dropT = this.time; this.dropD = 0; this.dropBad = why === 'spill' || why === 'tired' || why === 'slip'; if (this.dropBad && this.phase === 'carry') this.drops++; if (this.cargo) this.cargo.freeT = this.dropBad ? Math.min(0.8, 0.22 * (this.drops - 1)) : 0; if (this.cargo?.lift > 0) for (const q of this.cargo.parts) { const v = q.body.linvel(); q.body.setLinvel({ x: v.x * 0.35, y: v.y * 0.5, z: v.z * 0.35 }, true); } }
    if (why !== 'leave' && why !== 'end' && why !== 'down' && !(why === 'release' && this.holders) && this.phase === 'carry') { this.slips.push({ t: this.time, p: p.idx, why }); p.slips++; }
    this.emit({ t: 'release', p: p.idx, why, stretch: p.stretch, pos: p.gripCenter.clone() });
    return true;
  }
  // 잡기 단추를 뗐다: 두 발로 서 있으면 살며시 내려놓고, 뛰는 중이거나 떠오르는 물건이면 바로 놓는다.
  // 둘이 들고 있으면 짝도 곧(0.16초 안) 떼는지 기다렸다가, 같이 뗐으면 같이 내려놓고 아니면 혼자 손을 뺀다
  letGo(p) { const cg = this.cargo; if (!p.grounded || cg.lift > 0 || this.phase !== 'carry') return this.release(p, 'release'); if (p.lower === undefined) { p.lower = 0; if (this.holders < 2) this.emit({ t: 'lower', p: p.idx }); } }
  setDown(p) { const cg = this.cargo; for (const q of cg.parts) { const v = q.body.linvel(), w = q.body.angvel(), k = Math.hypot(v.x, v.z) > 0.9 ? 0.6 : 0.25; q.body.setLinvel({ x: v.x * k, y: Math.min(0, v.y) * 0.3, z: v.z * k }, true); q.body.setAngvel({ x: w.x * 0.4, y: w.y * 0.3, z: w.z * 0.4 }, true); } this.rests++; this.plant = false; if (this.lean.m < 0.55) { this.softT = this.time; this.plant = true; if (cg.adj === 'bouncy') cg.bounceLeft = Math.min(cg.bounceLeft, 0.3); if (cg.adj === 'flopping') { cg.flopClock = Math.min(cg.flopClock, -1.5); cg._winding = false; } } /* 살며시 내려놓으면 팔딱이도 잠깐 얌전하다 */ const pos = p.gripCenter.clone(); this.release(p, 'down'); for (const q of this.players) if (q.grips && q.lower !== undefined) this.release(q, 'down'); this.emit({ t: 'setdown', p: p.idx, pos }); return true; }
  // 물건 겉면 q에서 바깥을 보는 방향 (사람 p 쪽에서 본 겉면)
  surfaceAt(p, q) { const cg = this.cargo, dx = p.pos.x - q.x, dy = p.pos.y - 0.1 - q.y, dz = p.pos.z - q.z, l = Math.hypot(dx, dy, dz) || 1, h = this.world.castRayAndGetNormal(new this.R.Ray({ x: q.x + dx / l * 0.12, y: q.y + dy / l * 0.12, z: q.z + dz / l * 0.12 }, { x: -dx / l, y: -dy / l, z: -dz / l }), 0.3, false, undefined, undefined, undefined, undefined, (col) => cg.colOwner.has(col.handle)); return h && Math.hypot(h.normal.x, h.normal.y, h.normal.z) > 0.5 ? h.normal : { x: dx / l, y: 0, z: dz / l }; }
  // 지금 잡으면 손이 어디에 닿고, 얼마나 치우치나 (화면의 손자국용, 물리는 건드리지 않는다)
  previewGrip(p) {
    const cg = this.cargo; if (!cg || p.grips || p.state !== 'walk' || this.phase !== 'carry') return null; const b = p.findGrip(cg); if (!b) return null; const c = cg.center(_a).clone();
    const pts = [1, -1].map((side) => { const q = p.handAt(b, side), n = this.surfaceAt(p, q), dx = p.pos.x - q.x, dy = p.pos.y - 0.1 - q.y, dz = p.pos.z - q.z, l = Math.hypot(dx, dy, dz) || 1; return { p: q, n: { x: n.x * 0.45 + dx / l * 0.6, y: n.y * 0.45 + 0.1, z: n.z * 0.45 + dz / l * 0.6 } }; }); // 둥근 밑면에서도 손바닥이 읽히게 사람 쪽으로 조금 세운다
    const o = this.players.find((q) => q !== p && q.grips), half = FEEL[cg.combo.noun.id].half; let off; if (o) off = Math.max(0, Math.hypot(c.x - (o.gripCenter.x + b.p.x) / 2, c.z - (o.gripCenter.z + b.p.z) / 2) - 0.35) / half; const G = gripOffset(p.pos, b.p, c); if (!o) off = Math.max(0, Math.abs(G.s) - 0.32) / half; return { pts, off, sign: G.s < 0 ? 1 : -1 };
  }
  // 쿵 내려서면 들고 있는 물건도 같이 덜컹한다
  jolt(p, v) {
    const cg = this.cargo; if (this.phase !== 'carry' || !cg || this.dragging || cg.lift > 0 || v < 1.2) return; const a = this.lean.rand() * 6.283, h = Math.hypot(p.vel.x, p.vel.z), k = Math.min(0.55, 0.1 + Math.max(0, v - 2.8) * 0.2); nudge(this, h > 0.5 ? p.vel.x / h : Math.sin(a), h > 0.5 ? p.vel.z / h : Math.cos(a), k); p.power = Math.max(0.02, p.power - clamp((v - 2.9) * 0.04, 0, 0.12));
    const dv = v * (v < 3.5 ? 0.42 : 0.56) / this.holders ** 0.5; if (dv > cg.tough) this._impact({ dv: Math.min(dv, cg.tough + 0.75), bc: null, dir: { x: 0, y: 1, z: 0 }, jolt: true }); else this.emit({ t: 'rattle', v });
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
        let k = 1; if (p.grips) { k = 0.9 - 0.34 * clamp(over, 0, 1); if (over > 1) k = clamp(0.52 - (over - 1) * 0.14, 0.37, 0.52); }
        if (p.lower !== undefined) k *= 0.3; p.speedK += (k - p.speedK) * 0.2;
      }
      const f = cg.friction * (this.holders && this.dragging ? 0.22 : this.holders ? 0.7 : 1);
      if (f !== this._cf) { this._cf = f; for (const [h] of cg.colOwner) this.world.getCollider(h)?.setFriction(f); }
    } else for (const p of this.players) p.speedK += (1 - p.speedK) * 0.2;

    for (let s = 0; s < SUB; s++) {
      const dt = DT / SUB, vb = cg ? cg.parts.map((q) => q.body.linvel()) : null;
      for (const p of this.players) p.update(dt, this);
      if (cg) {
        for (const p of this.players) {
          if (p.input.grab && !p.grips && !frozen && (this.phase === 'carry' || (this.phase === 'reveal' && this.phaseT > 0.9))) { if (p.tryGrab(this)) { this.holders++; cg.tied = false; cg.touched = true; } }
          else if (p.grips) { if (!p.input.grab) this.letGo(p); else p.lower = undefined; }
        }
        stepCarry(this, dt); this.holders = this.players.filter((p) => p.grips).length; for (const p of this.players) if (p.grips) p.applyGrips(dt, this);
        this.holders = this.players.filter((p) => p.grips).length; pose(this, dt); duck(this, dt); stand(this, dt);
        for (const d of cg.doors) d.gripped = this.players.some((p) => p.grips?.some((q) => q.owner.door === d));
        cg.substep(dt, this.holders, (e) => this.emit(e));
if (cg.flopKick) { cg.flopKick = 0; const a = cg.flopN * 2.399963, k = 0.3 + 0.34 * cg.s; nudge(this, Math.cos(a), Math.sin(a), k * (0.55 + 0.45 * Math.min(1, this.lean.walk))); for (const p of this.players) if (p.grips) p.power = Math.max(0, p.power - 0.024 * cg.s * Math.pow(clamp(cg.flopT, 0.4, 2), 0.7) * (0.35 + 0.65 * Math.min(1, this.lean.walk))); } // 팔딱: 들고 걷는 중이면 크게, 서 있으면 작게 휘청한다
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
  bop(p, vx, vy, vz) { if (p.state !== 'walk' || this.time - (p.lastKnock ?? -9) < 1.4) return false; p.lastKnock = this.time; if (!p.knock(vx, vy, vz, this)) return false; this.emit({ t: 'bonk', p: p.idx, v: Math.hypot(vx, vy, vz) }); return true; }
  // 사람을 납작하게 만든다
  flatten(p, dur) { if (p.state === 'gone' || p.state === 'flat') return; this.release(p, 'fall'); p.flatten(dur); this.emit({ t: 'flat', p: p.idx, pos: p.pos.clone() }); }
  // 공 모양 자리(at, r)에 물건이 닿아 있으면 dir 쪽으로 kc만큼 밀치고 dv만큼의 충격을 준다
  smack(at, r, dir, kc, dv, up, slab) {
    const cg = this.cargo; if (!cg || this.phase !== 'carry' || !cg.touched) return false; let near = null, nd = r;
    for (const [h, o] of cg.colOwner) { const col = this.world.getCollider(h), pr = col?.projectPoint(at, true); if (!pr) continue; if (slab && Math.abs(slab.F.uv(pr.point.x, pr.point.z)[0] - slab.u) > slab.hu + 0.12) continue; const d = pr.isInside ? 0 : Math.hypot(pr.point.x - at.x, pr.point.y - at.y, pr.point.z - at.z); if (d < nd) { nd = d; near = { o, x: pr.point.x, y: pr.point.y, z: pr.point.z }; } }
    if (!near) return false; const k = clamp(62 / cg.mass, 0.55, 1.15) * (this.holders ? 0.75 : 1);
    if (kc) for (const p of cg.parts) { const v = p.body.linvel(), al = v.x * dir.x + v.z * dir.z, j = Math.max(0, kc * k - al) * p.m; p.body.applyImpulse({ x: dir.x * j, y: up * k * p.m, z: dir.z * j }, true); }
    this._hitT = this.time; this._pend = null; this.impacts.length = 0; this._impact({ dv: dv * clamp(62 / cg.mass, 0.7, 1), bc: null, dir, at: near }); return true; // 아주 무거운 것은 부딪혀도 덜 튄다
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
        if (!cg.touched && !cg.tied && cg.active && this.phase === 'carry' && Math.hypot(cg.root.body.linvel().x, cg.root.body.linvel().z) > 0.5) cg.touched = true; // 잡지 않고 몸으로 밀어도 손댄 것이다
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
    if (!touch) { jx = jy = jz = 0; } else if (jy > cg.mass * GRAV * dt * 0.12) cg.floorT = this.time;
    if (touch && this.dropBad && !this.holders && !this.dropD && cg.lift <= 0 && this.phase === 'carry' && this.time - this.dropT > 0.12 && cg.floorT === this.time) { this.dropBad = false; const at = cg.center(V()); if (bc) { const a = this.world.getCollider(bc[0]), b = this.world.getCollider(bc[1]); if (a && b) this.world.contactPair(a, b, (m) => { if (m.numSolverContacts() > 0) { const c = m.solverContactPoint(0); if (c) at.set(c.x, c.y, c.z); } }); } this._damage(this._dropMin(), at, { x: 0, y: 1, z: 0 }); } // 손에서 놓쳐 떨어지면 아무리 낮아도 멀쩡할 수는 없다
    if (!this.cargo || this.phase !== 'carry' && !this.cargo.active) return;
    // 손으로 눌러 대는 힘은 부딪힘이 아니다: 손까지 합쳐서 실제로 속도가 바뀐 만큼만 센다
    const D = [0, 0, 0]; if (vb) cg.parts.forEach((q, i) => { const v = q.body.linvel(), a = vb[i]; D[0] += q.m * (v.x - a.x); D[1] += q.m * (v.y - a.y); D[2] += q.m * (v.z - a.z); });
    const tot = Math.hypot(jx, jy, jz), buf = this.impacts; buf.push([jx, jy, jz, ...D]); if (buf.length > 4) buf.shift();
    const J = [0, 1, 2, 3, 4, 5].map((k) => buf.reduce((a, b) => a + b[k], 0)), sum = Math.hypot(J[0], J[1], J[2]), dir = sum > 0 ? { x: J[0] / sum, y: J[1] / sum, z: J[2] / sum } : null;
    this.pressBase = (this.pressBase ?? 0) + (Math.min(tot, cg.mass * GRAV * dt * 3) - (this.pressBase ?? 0)) * 0.05;
    let dv = dir ? Math.min(sum - 4 * this.pressBase, J[3] * dir.x + J[4] * dir.y + J[5] * dir.z) / cg.mass : 0;
    // 들고 있는 물건은 실제로 움직이던 빠르기만큼만 깨진다: 벽에 끼어 비비적거리는 것은 부딪힘이 아니다
    { let x = 0, y = 0, z = 0; cg.parts.forEach((q, i) => { x += q.m * v0[i].x; y += q.m * v0[i].y; z += q.m * v0[i].z; }); const sp = Math.hypot(x, y, z) / cg.mass; this._spd = Math.max(sp, (this._spd ?? 0) - dt * 14);
      if (this.holders && !(bc && (this.hazOf.has(bc[0]) || this.hazOf.has(bc[1])))) dv = Math.min(dv, this._spd * 1.2); if (dir && Math.abs(dir.y) < 0.75 && tot > cg.mass * 0.02) cg.wallT = this.time; }
    if (soft) dv *= 0.4; if (hzDv) { dv = Math.max(dv, hzDv); this._hz = this.time; }
    if (dv > 0.9 && this.time - (this._hitT ?? -9) > 0.12) {
      this._pend = this._pend ? { dv: Math.max(dv, this._pend.dv), bc: this._pend.bc, dir: this._pend.dir, n: this._pend.n + 1 } : { dv, bc, dir, n: 1 };
    }
    if (this._pend && (dv < this._pend.dv * 0.98 || this._pend.n >= 4 || !(dv > 0.9))) {
      const h = this._pend; this._pend = null; this._hitT = this.time; buf.length = 0; this._impact(h);
    }
  }

  _impact({ dv, bc, dir, at, jolt }) {
    const cg = this.cargo, hz = !!at || this.time - (this._hz ?? -9) < 0.15; /* 장애물이 때렸나, 내가 갖다 박았나 */ let pos = cg.center(_a).clone();
    if (bc) { const a = this.world.getCollider(bc[0]), b = this.world.getCollider(bc[1]); if (a && b) this.world.contactPair(a, b, (m) => { if (m.numSolverContacts() > 0) { const c = m.solverContactPoint(0); if (c) pos.set(c.x, c.y, c.z); } }); }
    if (at) pos.set(at.x, at.y, at.z); if (pos.distanceTo(cg.center(_b)) > 5) pos.copy(_b);
    // 출렁: 부딪히면 튕겨 나간다
    if (cg.adj === 'bouncy' && dv > 1.6 && dir && this.phase === 'carry' && cg.touched) {
      const v = cg.root.body.linvel(), out = v.x * dir.x + v.y * dir.y + v.z * dir.z, want = Math.min(cg.bounceV, dv * (0.75 + cg.s * 0.42)) * cg.bounceLeft * (this.holders ? 0.55 : 1);
      if (want > out) for (const p of cg.parts) p.body.applyImpulse({ x: dir.x * (want - out) * p.m, y: dir.y * (want - out) * p.m, z: dir.z * (want - out) * p.m }, true);
      cg.bounceLeft = Math.max(0.12, cg.bounceLeft * (0.52 + cg.s * 0.1)); this.emit({ t: 'bounce', v: want, pos, dir });
    }
    const safe = this.phase !== 'carry' || !cg.active || !cg.touched; // 아무도 손대기 전에는 금이 안 간다
    let tough = cg.tough; if (cg.calm > 0) tough += cg.flopV + 1.1; if (cg.adj === 'bouncy') tough += 0.5;
    // 들고 있어도 부딪히면 깨진다. 말랑한 팔이 아주 조금 받아 줄 뿐이다
    const held = this.holders > 0; if (held && !jolt) tough += hz ? 0.75 : 0.4; if (held && dir) nudge(this, dir.x, dir.z, Math.min(0.9, dv * 0.16));
    const over = dv - tough, top = 52 + (cg.adj === 'fragile' ? 9 * cg.s : 0);
    const soft = !held && this.time - (this.softT ?? -9) < (cg.adj === 'bouncy' ? 1.4 : 0.7) && (dv < 3.6 || cg.adj === 'bouncy'); // 살며시 내려놓은 뒤 바닥에 자리 잡는 덜컹거림
    let dmg = 0; if (over > 0 && !safe && !soft) dmg = Math.min(17 * cg.frag * (held ? (hz ? 0.62 : 0.66) : 1) * Math.pow(over, 1.12) * this.diff.dmg, top);
    this.emit({ t: 'hit', v: dv, pos, dir, dmg, held, jolt });
    if (dmg > 0.8) this._damage(dmg, pos, dir);
  }
  // 놓쳐서 떨어뜨린 값. 한 번 금이 간 물건은 다음에 더 크게 벌어진다
  _worse() { return 1 + 0.35 * clamp((this.drops || 1) - 1, 0, 4); }
  _dropMin() { const c = this.cargo; return 18 * Math.sqrt(c.frag) * this.diff.dmg * (c.adj === 'floaty' ? 0.8 : c.adj === 'bouncy' ? 1.2 : 1) * this._worse(); }
  _damage(d, pos, dir) {
    if (this.dropT !== undefined && this.time - this.dropT < 2.4 && !this.holders) { const f = this.cargo.frag, lo = this._dropMin(), hi = (22 + 15 * Math.min(1.75, this.combo.noun.frag) + (this.cargo.adj === 'fragile' ? 11 * this.cargo.s : 0)) * Math.sqrt(this.diff.dmg) * this._worse(); if (!this.dropD) d = Math.max(d, lo); d = Math.min(d, hi - this.dropD); this.dropD += d; if (d < 0.5) return; } // 한 번 떨어뜨린 값은 정해진 폭 안에서: 여러 번 튀어도 한 번으로 친다
    const was = this.hp; this.hp = Math.max(0, this.hp - d);
    this.emit({ t: 'crack', held: this.holders > 0, dmg: d, hp: this.hp, was, pos, dir });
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
    if (this.players.length > 1) { const D = this.pad, [fx, fz] = this.lv.face, far = (p) => p.state === 'gone' || Math.hypot(p.pos.x - D.x, p.pos.z - D.z) > 5 || Math.abs(p.pos.y - 0.9 - D.y) > 2.5, [a, b] = this.players; if (far(a) || far(b)) { const q = far(a) ? b : a; q.spot = fx ? (q.pos.z - D.z) * fx < 0 ? -1 : 1 : (q.pos.x - D.x) * -fz < 0 ? -1 : 1; (q === a ? b : a).spot = -q.spot; for (const p of this.players) if (far(p)) { this.release(p, 'fall'); p.teleport({ x: D.x - fx * 0.75 - fz * p.spot * 1.95, y: D.y + 4.2, z: D.z - fz * 0.75 + fx * p.spot * 1.95, yaw: Math.atan2(-fx, -fz) }); p.late = true; this.emit({ t: 'late', p: p.idx, pos: p.pos.clone() }); } } }
  }
  // 배달 성공: 물건 양옆으로 비켜서서 화면을 보고 폴짝폴짝 뛴다
  _cheer() {
    const on = !!this.result?.ok && (this.phase === 'ending' || this.phase === 'receipt'); if (!on) { for (const p of this.players) p.cheer = 0; return; }
    const [fx, fz] = this.lv.face, yawF = Math.atan2(-fx, -fz); const cg = this.cargo; if (cg) { // 물건도 발판 위에 똑바로 서서 얼굴을 내민다
      cg.active = false; cg.tied = true; const b = cg.root.body, p = b.translation(), r = b.rotation(), v = b.linvel(), w = b.angvel(), k = Math.min(1, this.phaseT * 3), sp = (x, m) => clamp(x * 9, -m, m);
      const ty = this.pad.y + (cg.standY ?? 1) + 0.05 + 0.5 * Math.sin(Math.min(1, this.phaseT / 0.55) * Math.PI);
      _q.setFromAxisAngle(UPV, yawF + ({ cake: 0, glass: 0, fridge: 0.35 }[this.combo.noun.id] ?? 0.55)).multiply(_q2.set(r.x, r.y, r.z, r.w).invert()); quatToRotVec(_q, _b); if (_b.length() > 0.9) _b.setLength(0.9);
      b.setLinvel({ x: v.x + (sp(this.pad.x + 0.1 * fx - p.x, 4) - v.x) * k * 0.5, y: v.y + (sp(ty - p.y, 5) - v.y) * k * 0.5, z: v.z + (sp(this.pad.z + 0.1 * fz - p.z, 4) - v.z) * k * 0.5 }, true); b.setAngvel({ x: w.x + (_b.x * 9 - w.x) * k * 0.5, y: w.y + (_b.y * 9 - w.y) * k * 0.5, z: w.z + (_b.z * 9 - w.z) * k * 0.5 }, true);
    }
    const solo = this.players.length === 1, left = solo ? null : this.players[0].pos.z <= this.players[1].pos.z ? 0 : 1; const t = this.time;
    for (const p of this.players) {
      const inp = p.input; inp.grab = false; inp.jump = false; inp.x = inp.z = 0; if (p.state !== 'walk') { p.cheer = 0; continue; }
      p.spot ??= (solo ? (p.pos.z < this.pad.z ? -1 : 1) : this.players.indexOf(p) === left ? -1 : 1);
      const dx = this.pad.x - fx * 0.75 - fz * p.spot * 1.95 - p.pos.x, dz = this.pad.z - fz * 0.75 + fx * p.spot * 1.95 - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.22 && !p.there) { const k = Math.min(1, d * 1.6 + 0.25); inp.x = dx / d * k; inp.z = dz / d * k; if (this.phaseT > 1.6 && this.phase === 'ending') p.there = true; continue; }
      p.there = true; p.cheer = 1; p.yaw += clamp(wrapPi(yawF - p.spot * 0.42 - p.yaw), -9 * DT, 9 * DT);
      if (p.grounded && t > (p.hopT ?? 0)) { p.hopT = t + (this.phase === 'ending' ? 0.5 : 1.15) + p.idx * 0.07; p.body.applyImpulse({ x: 0, y: P.mass * 3.3, z: 0 }, true); p.jumpCd = 0.16; }
    }
  }
  _finish(r) {
    const mostN = Math.max(0, ...this.players.map((p) => p.slips));
    this.result = { ...r, combo: this.combo, time: this.runTime, section: this.lv.sections[this.stat.section], sectionIdx: this.stat.section, map: this.lv.id, diff: this.diff.id, wet: !!this.cargo && this.lv.water(this.cargo.center(_c).x, _c.z) !== null, rescued: this.rescued, puller: this.puller, hp: this.hp,
      most: mostN ? { who: this.players.filter((p) => p.slips === mostN).map((p) => p.idx), n: mostN } : null, streak: this.streak, best: this.best, solo: this.players.length === 1 };
  }

  _flow() {
    const t = this.phaseT;
    if (this.phase === 'ready') {
      const p = this.players[this.puller]; if (!p) return;
      const d = Math.hypot(p.pos.x - LEVER.x, p.pos.z - LEVER.z); p.nearLever = d < 2.5;
      if (p.nearLever && p.input.grab && t > 0.25) { p.leverHold = true; this.pullLever(this.forced); }
    } else if (this.phase === 'spin') {
      for (let i = 0; i < 3; i++) if (this._reel === i && t >= 1.15 + i * 0.75) { this._reel++; this.emit({ t: 'reel', i, combo: this.combo }); }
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
      if (p.state === 'gone') { if (p.stateT > 0) p.stateT += 0; p.goneT += DT; if (!p.dipped && t.y < 0.35 && p.goneWater) { p.dipped = true; this.emit({ t: 'dip', p: p.idx, pos: p.pos.clone() }); } if (p.goneT > 2) { p.teleport(this.lv.respawn[p.checkpoint]); if (this.players.some((q) => q !== p && q.pos.distanceTo(p.pos) < 0.9)) { const s = this.lv.respawn[p.checkpoint]; p.teleport({ ...s, x: s.x + 0.5, z: s.z + 0.8 }); } this.emit({ t: 'respawn', p: p.idx }); } continue; }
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
      if (cg.lift > 0 && !this.holders && !cg.tied) { this.floatT += DT; if (c.y > pr.y + 6.2 || (this.floatT > 5 && c.y > pr.y + 4)) return this._fail('ascend'); }
      // 추락
      if (c.y < pr.y - 1.7 || this.offroad) { this.offroad = false; if (this.rescues > 0) return this._rescue(); return this._fail('fall'); }
      if (this.rescueT > 0) this._float(cg);
      // 배달 발판
      const on = Math.hypot(c.x - this.pad.x, c.z - this.pad.z) < this.pad.r + 0.25 && c.y < this.pad.y + 3.4;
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
