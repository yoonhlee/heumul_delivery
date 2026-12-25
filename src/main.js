// 게임 전체를 묶는 곳: 입력 → 물리(고정 60Hz) → 그림·소리·글자
import * as T from '../vendor/three.module.js';
import RAPIER from '../vendor/rapier.js';
import { Game, DT } from './sim/game.js';
import { Bot } from './sim/bot.js';
import { makeCombo } from './sim/words.js';
import { levelOf, MAP_IDS, DIFFS } from './sim/level.js';
import { World } from './view/world.js';
import { UI } from './ui/ui.js';
import { Input } from './input.js';
import { Sound } from './audio/sound.js';

const q = new URLSearchParams(location.search), $ = (s) => document.querySelector(s);
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('hm.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('hm.' + k, JSON.stringify(v)); } catch { /* 저장 못 해도 게임은 된다 */ } } };
const isTouch = matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches;

class App {
  constructor() { this.ui = new UI($('#ui')); this.input = new Input(); this.snd = new Sound(q.get("map") || store.get("pick", {}).map); this.world = new World($('#game'), { msaa: +(q.get('msaa') ?? 4), preserve: q.has('test'), fancy: q.has('fancy') ? q.get('fancy') !== '0' : !isTouch, staticShadow: +(q.get('sh') ?? (isTouch ? 2048 : 4096)) }); this.names = store.get('names', ['윤형', '관우']); this.rec = store.get('rec', { no: 0, seen: false }); this.rec.m ||= this.rec.best ? { 'hill/1': { n: this.rec.best, best: this.rec.best, s: 1, t: 599 } } : {}; /* 동네·난이도마다 { n: 배달 수, best: 연속, s: 별, t: 가장 빠른 시간 } */ this.pick = store.get('pick', { map: 'hill', diff: 1 }); if (q.has('map')) this.pick.map = q.get('map'); if (q.has('diff')) this.pick.diff = +q.get('diff'); if (!MAP_IDS.includes(this.pick.map)) this.pick.map = 'hill'; if (!DIFFS[this.pick.diff]) this.pick.diff = 1; this.scene = 'load'; this.acc = 0; this.slow = 1; this.slowT = 0; this.water = 0; this.paused = false; this.fpsT = []; this.scale = 1; }
  async start() {
    const f = ['10px "Black Han Sans"', '10px "Do Hyeon"', '10px Galmuri11', '700 10px Galmuri11']; await Promise.race([Promise.all(f.map((x) => document.fonts.load(x, '흐물배달가나다'))), new Promise((r) => setTimeout(r, 4000))]);
    await RAPIER.init(); this.resize(); addEventListener('resize', () => this.resize()); this.world.build(); await this.world.setMap(this.pick.map, (k) => this.ui.progress(k * 0.95)); this.bind(); this.toTitle(); this.world.board.tutorial(false, ['W A S D', '스페이스', 'F']); this.ui.progress(1);
    if (!q.has('test')) requestAnimationFrame((t) => this.loop(t)); else this.testHooks(); if (q.has('peek')) window.app = this; window.ready = true;
  }
  resize() { const w = innerWidth, h = innerHeight, d = +(q.get('dpr') ?? Math.min(devicePixelRatio || 1, isTouch ? 1.6 : 2)); this.world.stage.scale = this.scale; this.world.stage.resize(w, h, d); }
  bind() {
    const ui = this.ui, on = (s, f) => $(s).addEventListener('click', (e) => { this.snd.unlock(); this.snd.play('ui'); f(e); e.currentTarget?.blur?.(); });
    ui.picker({ map: (m) => this.choose({ map: m }), diff: (d) => this.choose({ diff: d }) }); ui.select(this.pick, this.recOf); on('#bMap', () => this.toTitle()); addEventListener('keydown', (e) => { if (this.scene !== 'title' || e.target?.tagName === 'INPUT') return; const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] }[e.code]; if (d) { ui.nav(...d); e.preventDefault(); } });
    on('#p1', () => this.begin(1)); on('#p2', () => this.begin(2)); on('#bNew', () => this.again(false)); on('#bSame', () => this.again(true)); on('#bPause', () => this.pause(!this.paused)); on('#bGo', () => this.pause(false)); on('#bGive', () => { this.pause(false); if (this.game.phase === 'carry') this.game._fail('giveup'); }); on('#bHome', () => { this.pause(false); this.toTitle(); }); on('#bSnd', () => { this.snd.toggle(); $('#bSnd').classList.toggle('off', this.snd.muted); });
    [0, 1].forEach((i) => { const n = $('#n' + i); n.value = this.names[i]; n.addEventListener('input', () => { this.names[i] = n.value.trim() || ['윤형', '관우'][i]; store.set('names', this.names); }); n.addEventListener('keydown', (e) => { if (e.key === 'Enter') n.blur(); }); });
    addEventListener('pointerdown', (e) => { this.snd.unlock(); this.showCorner(); if (e.pointerType === 'touch') { this.input.last = 'touch'; } }, true); addEventListener('mousemove', () => this.showCorner()); addEventListener('keydown', () => this.snd.unlock(), true); document.addEventListener('visibilitychange', () => { if (document.hidden && this.scene === 'play') this.pause(true); });
    // 손가락 조작
    const t = this.input.touch, st = $('#stick'), ring = $('#stick i'), knob = $('#stick b'); let id = null, c = null; const mv = (e) => { const r = ring.offsetWidth / 2; let dx = e.clientX - c.x, dy = e.clientY - c.y; const l = Math.hypot(dx, dy); if (l > r) { dx *= r / l; dy *= r / l; } t.x = dx / r; t.z = dy / r; if (Math.hypot(t.x, t.z) < 0.18) t.x = t.z = 0; knob.style.transform = `translate(${dx}px,${dy}px)`; };
    st.addEventListener('pointerdown', (e) => { id = e.pointerId; st.setPointerCapture(id); const r = ring.offsetWidth / 2, b = st.getBoundingClientRect(); c = { x: e.clientX, y: e.clientY }; ring.style.left = `${e.clientX - b.left - r}px`; ring.style.bottom = `${b.bottom - e.clientY - r}px`; mv(e); }); st.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); }); const end = (e) => { if (e.pointerId !== id) return; id = null; t.x = t.z = 0; knob.style.transform = ''; ring.style.left = ring.style.bottom = ''; }; st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end); st.addEventListener('lostpointercapture', end);
    for (const [s, k] of [['#tj', 'jump'], ['#tg', 'grab']]) { const b = $(s); b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); t[k] = true; b.classList.add('hold'); e.preventDefault(); }); const u = () => { t[k] = false; b.classList.remove('hold'); }; b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); b.addEventListener('lostpointercapture', u); }
  }
  recOf = (m, d) => this.rec.m[`${m}/${d}`];
  choose(o) { Object.assign(this.pick, o); store.set('pick', this.pick); this.ui.select(this.pick, this.recOf); this.snd.play('ui'); clearTimeout(this.pickT); this.pickT = setTimeout(() => this.swap(), 180); }
  // 고른 동네로 갈아 끼운다. 여러 번 눌러도 마지막에 고른 것만 남는다
  swap() { clearTimeout(this.pickT); return (this.swapping ||= (async () => { await null; /* 바꿀 것이 없어 곧바로 끝나도 swapping이 비워지게 한 박자 쉰다 */ try { for (;;) { const { map, diff } = this.pick, g = this.game; if (g && g.lv.id === map && g.diff.id === diff && this.world.mapId === map) break; if (this.world.mapId !== map) { this.ui.veilOn(map, true); this.loading = true; await new Promise((r) => setTimeout(r, 260)); await this.world.setMap(map); this.snd.setMap(map); } this.loading = false; if (this.scene === 'title') { this.newGame(2, true); this.titleNext(); } } } finally { this.loading = false; this.swapping = null; this.lt = undefined; this.fpsT.length = 0; this.fpsS = 0; this.ui.veilOn(null, false); } })()); }
  showCorner() { this.cornerT = 2.6; this.ui.corner.classList.add('on'); }
  newGame(n, bots) { this.game?.world?.free?.(); this.game = new Game(RAPIER, { players: n, map: this.pick.map, diff: this.pick.diff, seed: (q.has('seed') ? +q.get('seed') : (Math.random() * 1e9) | 0) }); this.bots = bots ? [0, 1].slice(0, n).map((i) => new Bot(this.game, i, { front: 0, leverDelay: 1.2 })) : null; this.world.attach(this.game); this.game.best = this.recOf(this.pick.map, this.pick.diff)?.best || 0; this.world.board.set(0, this.game.best, this.game.diff.name); this.acc = 0; this.slow = 1; this.ui.setTags(this.names, n === 1); this.ui.clearStamp(); this.ui.hideReceipt(); this.ui.setName(null); this.nameC = null; this.ui.setHp(100, false); this.ui.T.length = 0; }
  toTitle() { this.scene = 'title'; this.ui.say(''); this.ui.select(this.pick, this.recOf); this.newGame(2, true); this.world.board.tutorial(false); this.titleNext(); this.ui.title.classList.add('on'); this.ui.touch.classList.remove('on'); this.snd.music('title'); }
  // 첫 화면 뒤: 봇 둘이 흔들다리에서 낑낑댄다
  titleNext() { const l = [['slightly', 'bouncy', 'cake'], ['slightly', 'heavy', 'giraffe'], ['quite', 'slippery', 'fish'], ['slightly', 'heavy', 'sloth']]; this.tc = ((this.tc ?? -1) + 1) % l.length; this.titleT = 0; this.titleEnd = 0; this.bots.forEach((b) => b.reset()); this.game.stage(makeCombo(...l[this.tc])); this.tcam = null; this.world.rig.snap = true; }
  async begin(n) { if (this.starting) return; this.starting = true; try { await this.swap(); } finally { this.starting = false; } this.scene = 'play'; document.activeElement?.blur?.(); this.ui.title.classList.remove('on'); this.newGame(n, q.has('bots')); if (q.has('combo')) this.game.forced = makeCombo(...q.get('combo').split(',')); this.world.cine = null; this.world.rig.snap = true; this.game.startRound(); this.first = !this.rec.seen; { const t = isTouch || this.input.last === 'touch'; this.world.board.tutorial(true, n > 1 ? ['WASD · 방향키', '스페이스 · 점(.)', 'F · 빗금(/)'] : t ? ['', '', ''] : this.input.last === 'pad' ? ['왼쪽 스틱', 'A', 'X'] : ['W A S D', '스페이스', 'F'], innerWidth < innerHeight); } this.touchUI(); this.snd.music('play'); }
  touchUI() { this.ui.touch.classList.toggle('on', this.scene === 'play' && (isTouch || this.input.last === 'touch') && this.game.nPlayers === 1 && this.game.phase !== 'receipt'); this.input.touch.on = this.ui.touch.classList.contains('on'); }
  again(same) { if (this.game.phase !== 'receipt') return; this.ui.hideReceipt(); this.ui.clearStamp(); this.ui.setName(null); this.nameC = null; this.world.rig.snap = true; this.game.startRound(same); this.world.board.tutorial(false); this.rec.seen = true; store.set('rec', this.rec); this.snd.music('play'); this.slow = 1; this.rcpT = 0; }
  pause(v) { if (this.scene !== 'play') return; this.paused = v; this.ui.pause.classList.toggle('on', v); this.snd.duck(v); if (v) $('#bGo').focus({ preventScroll: true }); }

  events() {
    const g = this.game, ui = this.ui, play = this.scene === 'play';
    for (const e of g.drain()) {
      this.world.event(e, (n, o) => play && this.snd.play(n, o)); if (this.scene === 'title') { if (e.t === 'reveal') { /* 조용히 */ } continue; }
      this.snd.event(e, g);
      if (e.t === 'reveal') { ui.clearStamp(); const c = e.combo, d = c.rare ? 620 : 60; [c.adv, c.adj, c.noun].forEach((w, i) => ui.after(d + i * 230, () => { ui.stampWord(i, w.ko, c.rare); this.world.rig.shake(0.3); this.snd.play('stamp', { i, rare: c.rare }); })); ui.after(d + 520, () => this.snd.announce(c)); ui.after(1700 + (c.rare ? 260 : 0), () => { ui.stampOut(); this.nameC = c; }); ui.say(''); }
      if (e.t === 'go') this.goT = 0; if (e.t === 'setdown' && this.rec.tips) { this.rec.tips.rest++; store.set('rec', this.rec); } if (e.t === 'grab') this.grabbed = true;
      if (e.t === 'fail') { ui.setHp(g.hp, false); if (e.kind === 'fall' || e.kind === 'ascend') { this.slow = 0.32; this.slowT = 1.0; } if (e.kind === 'break') { this.slow = 0.45; this.slowT = 0.35; } }
      if (e.t === 'success') { ui.setHp(g.hp, false); { const k = `${g.lv.id}/${g.diff.id}`, r = this.rec.m[k] ||= { n: 0, best: 0, s: 0, t: 599 }; r.n++; r.best = Math.max(r.best, g.best); r.s = Math.max(r.s, e.stars ?? g.result?.stars ?? 1); r.t = Math.min(r.t, g.runTime); store.set('rec', this.rec); } this.world.board.set(g.streak, g.best); }
      if (e.t === 'receipt') { this.rec.no++; this.rec.seen = true; store.set('rec', this.rec); this.rcpT = 0; const pad = this.input.last === 'pad', tch = this.input.touch.on; const rnd = Math.random; ui.setName(null); this.nameC = null; ui.receipt(e.result, this.names, this.rec.no, rnd, (k) => this.snd.play(k > 1 ? 'seal' : 'print', { k }), tch ? ['', '', ''] : pad ? ['A', 'Y', 'B'] : ['점프', '잡기', 'Esc']); }
    }
  }
  hints() { this.touchUI(); const g = this.game, ui = this.ui, tch = this.input.touch.on, pad = this.input.last === 'pad'; let h = ''; if (this.first && g.phase === 'ready' && g.phaseT > 1.2) { const p = g.players[g.puller], k = tch ? '잡기 단추' : pad ? 'X 단추' : p.idx ? '/ 키' : 'F 키'; h = p.nearLever ? `${k}로 레버를 당겨요` : `${g.nPlayers > 1 ? this.names[p.idx] + ', ' : ''}오른쪽 레버로 가요`; } else if (this.first && g.phase === 'carry' && !this.grabbed && g.phaseT > 1.5) h = tch ? '물건에 다가가 잡기를 꾹 눌러요' : '물건에 다가가 잡기 키를 꾹 눌러요'; if (!h && g.phase === 'carry' && this.scene === 'play') h = this.tip(this.rdt || 1 / 60); ui.say(h); ui.giving(g.phase === 'carry' ? (g.giveUp / 2 || (g.players.some((p) => p.input.giveup) ? 0.03 : 0)) : 0, g.players.every((p) => p.input.giveup)); }

  frame(rdt) {
    this.rdt = rdt; const g = this.game, inp = this.input, ui = this.ui; if (this.loading) { inp.end(); return; } if (this.scene === 'title' && !this.swapping) { const p = inp.padNav(rdt); if (p === 'ok') { const a = document.activeElement; if (a?.closest?.('.nav') && !a.classList.contains('stamp') && !a.classList.contains('heat')) a.click(); else ui.nav(0, 1); } else if (p) ui.nav(...p); } if (inp.hit('Escape')) { if (this.scene === 'play') { if (g.phase === 'receipt') { if (this.rcpT > 0.9) this.toTitle(); } else this.pause(!this.paused); } } if (inp.hit('KeyM')) { this.snd.toggle(); $('#bSnd').classList.toggle('off', this.snd.muted); }
    if (this.paused) { inp.end(); return; }
    this.cornerT = (this.cornerT ?? 0) - rdt; if (this.cornerT < 0) ui.corner.classList.remove('on'); ui.update(rdt); this.water += rdt * (0.35 + 0.65 * this.slow);
    if (this.slowT > 0) { this.slowT -= rdt; if (this.slowT <= 0) this.slowBack = 1; } if (this.slowT <= 0 && this.slow < 1) this.slow = Math.min(1, this.slow + rdt * 3.2);
    const padHit = inp.padHit(); if (g.phase === 'receipt' && this.scene === 'play') { this.rcpT += rdt; if (this.rcpT > 0.9) { if (inp.hit('Space', 'Period', 'KeyN', 'KeyK') || padHit) this.again(false); else if (inp.hit('KeyF', 'KeyE', 'Slash', 'KeyL', 'KeyB') || inp.padAlt) this.again(true); else if (inp.padB) this.toTitle(); } } if (this.game !== g) return;
    this.acc = Math.min(this.acc + rdt * this.slow, 0.1); let n = 0;
    while (this.acc >= DT && n++ < 6) { this.acc -= DT; g.step(this.controls()); this.events(); this.world.tick(DT); if (this.game !== g) return; }
    if (this.scene === 'title') this.titleTick(rdt);
    this.world.render(this.acc / DT, rdt, rdt * this.slow, this.water); this.hud(); this.snd.update(rdt, g, this.world, this.slow); if (this.scene === 'play') this.hints(); inp.end();
  }
  controls() { const g = this.game; if (this.bots) return this.bots.map((b) => b.think()); const raw = this.input.read(g.players.length), d = this.world.rig.dir, cut = g.phase === 'ready' || g.phase === 'spin' || g.phase === 'reveal'; const fx = cut ? 0 : d.x, fz = cut ? -1 : d.z; for (const o of raw) { let l = Math.hypot(o.x, o.z); if (l > 1) { o.x /= l; o.z /= l; } const x = -fz * o.x - fx * o.z, z = fx * o.x - fz * o.z; o.x = x; o.z = z; } if (this.input.any(['Backspace'])) for (const o of raw) o.giveup = true; return raw; }
  hud() { const g = this.game, ui = this.ui, w = this.world, a = this._a ||= {}; if (this.scene !== 'play') { ui.setHp(100, false); ui.tagEls.forEach((t) => ui.place(t, 0, 0, false)); [0, 1].forEach((i) => ui.setGrip(i, 1, 'rest', 0, 0, false, 1)); return; }
    const cg = w.cargo, on = !!cg && g.phase === 'carry'; if (cg) { const p = cg.prev[0].p.clone().lerp(cg.cur[0].p, this.acc / DT); const H = { giraffe: 2.4, cake: 2.35, sloth: 2.35, fridge: 2.55, fish: 1.6, glass: 2.45 }[cg.id], up = (this._up ||= new T.Vector3()).set(0, 1, 0).applyQuaternion(cg.cur[0].q), s = (this._us ||= new T.Vector3(0, 1, 0)); s.lerp(up, Math.min(1, (this.rdt || 1 / 60) * 7)); p.x += s.x * H * 0.72; p.z += s.z * H * 0.72; p.y += Math.max(1.1, s.y * H); /* 기울면 막대도 물건 머리를 따라간다 */ w.project(p, a); const m = w.stage.h * 0.115; a.y = Math.max(a.y, m); this.hpAt = [a.x, a.y]; } ui.setHp(g.hp, on); if (this.nameC && w.stage.cam.position.z < 6.4) { ui.setName(this.nameC); this.nameC = null; ui.after(2600, () => ui.name.classList.add('sm')); } /* 창고 안에서는 큰 간판이 이름을 보여 주니, 간판이 화면 밖으로 나갈 때 이름표를 띄운다 */
    this.grips(cg, on);
    let lift = 0; const U1 = Math.min(w.stage.h, w.stage.w * (w.stage.w / w.stage.h <= 0.75 ? 1.75 : 1.35)) / 100, H = this.hpAt;
    const party = g.phase === 'ending' && g.result?.ok, TG = []; g.players.forEach((p) => { const el = ui.tagEls[p.idx], show = g.players.length > 1 && p.state !== 'gone' && (g.phase === 'carry' || g.phase === 'ready' || party); if (show) { w.project(w.char(p.idx).headPos(this.acc / DT, new T.Vector3()), a); if (a.on) TG.push({ el, x: a.x, y: a.y }); else ui.place(el, 0, 0, false); } else ui.place(el, 0, 0, false); });
    if (TG.length > 1) { const [p, q] = TG[0].y < TG[1].y ? TG : [TG[1], TG[0]], need = 3.3 * U1, over = Math.max(0, 1 - Math.abs(p.x - q.x) / (9 * U1)); if (over > 0 && q.y - p.y < need) p.y -= (need - (q.y - p.y)) * Math.min(1, over * 3); } // 두 이름이 겹치면 뒤쪽 이름이 위로 비킨다
    for (const o of TG) { ui.place(o.el, o.x, o.y, true); if (on && Math.abs(o.x - H[0]) < 11 * U1 && o.y > H[1] - 3.4 * U1 && o.y - 3.3 * U1 < H[1]) lift = Math.max(lift, H[1] - o.y + 3.6 * U1); }
    // 이름과 겹치면 체력 막대가 살짝 비켜 준다
    if (cg) { this.lift = (this.lift || 0) + (lift - (this.lift || 0)) * 0.22; ui.hp.style.transform = `translate(${H[0].toFixed(1)}px,${Math.max(H[1] - this.lift, w.stage.h * 0.112).toFixed(1)}px) translate(-50%,-100%)`; } }
  // 손힘 고리는 배달원의 어깨 곁에. 물건이 있는 쪽을 피한다
  grips(cg, on) {
    const g = this.game, ui = this.ui, w = this.world, a = this._b ||= {}, u = Math.min(w.stage.h, w.stage.w * 1.35) / 100, dt = this.rdt || 1 / 60, al = this.acc / DT, R = this._gr ||= {}, duo = g.players.length > 1; if (this._duo !== duo) { this._duo = duo; ui.grips.classList.toggle('duo', duo); }
    // 둘이 화면에서 겹쳐 서면 고리를 양쪽으로 갈라 놓는다
    let near = false; if (duo) { const q = g.players.map((p) => { w.project(w.char(p.idx).headPos(al, this._v ||= new T.Vector3()), a); return [a.x, a.y]; }), dx = q[0][0] - q[1][0]; near = Math.abs(dx) < 17 * u && Math.abs(q[0][1] - q[1][1]) < 9.5 * u; if (!near) this._gs = 0; else if (!this._gs || Math.abs(dx) > 5 * u) this._gs = dx < 0 ? -1 : 1; }
    for (const p of g.players) { const c = w.char(p.idx), h = c.headPos(al, this._v ||= new T.Vector3()); h.y -= 0.42; w.project(h, a); const x = a.x, y = a.y, vis = a.on && on && p.state !== 'gone'; const r = R[p.idx] ||= { s: 1, k: 1 }; if (cg) { w.project(cg.cur[0].p, a); const d = a.x - x; if (near) r.s = p.idx ? -this._gs : this._gs; else if (Math.abs(d) > 4.5 * u) r.s = d > 0 ? -1 : 1; } r.k += (r.s - r.k) * Math.min(1, dt * 9); ui.setGrip(p.idx, p.power, p.grips ? 'hold' : p.numb ? 'numb' : 'rest', x + r.k * 7.6 * u, y, vis, dt, p.grips ? this.skew() : w.hold?.near(p.idx) ?? null); }
    for (let i = g.players.length; i < 2; i++) ui.setGrip(i, 1, 'rest', 0, 0, false, dt);
  }
  // 가운데를 못 잡아 처지는 정도(화면에서 오른쪽이 +)
  skew() { const L = this.game.lean, d = this.world.rig.dir; if (this.game.dragging || !(L.bias > 0.12)) return 0; const x = -d.z * L.bx + d.x * L.bz; return Math.max(-0.75, Math.min(0.75, x * 1.6)); }
  // 처음 몇 번만 나오는 요령. 한 번에 하나씩, 스스로 해내면 다시 나오지 않는다
  tip(dt) {
    const g = this.game, L = g.lean, T1 = this.rec.tips ||= { step: 0, rest: 0, mid: 0 }, S = this.tipS ||= { k: '', t: 0, hi: 0 }, H = g.players.filter((p) => p.grips), tch = this.input.touch.on, key = tch ? '잡기에서 손을' : g.players.length > 1 ? '잡기 키를' : this.input.last === 'pad' ? 'X 단추를' : 'F 키를', low = H.length ? Math.min(...H.map((p) => p.power)) : 1, numb = g.players.some((p) => p.numb && !p.grips);
    if (H.length && !g.dragging) { S.hi = Math.max(S.hi, L.m); if (S.hi > 0.42 && L.m < 0.16) { S.hi = 0; if (L.walk > 0.15 || S.k === 'step') T1.step++; } } else S.hi = 0;
    let k = ''; if (numb && T1.rest < 3) k = 'numb'; else if (H.length && low < 0.36 && T1.rest < 3) k = 'rest'; else if (H.length && L.m > 0.36 && L.bias > 0.3 && L.walk < 0.2 && T1.mid < 2) k = 'mid'; else if (H.length && L.m > 0.36 && T1.step < 3) k = 'step'; else if (H.length && low < 0.52 && T1.rest < 3) k = 'rest'; else if (H.length && L.bias > 0.3 && T1.mid < 2) k = 'mid'; else if (!H.length && g.rests && g.players.some((p) => p.power < 0.7) && T1.rest < 2) k = 'wait';
    S.t += dt; if (k !== S.k && (k ? S.t > 0.5 || !S.k : S.t > 1.8)) { if (S.k === 'mid' && S.t > 1.2) T1.mid++; S.k = k; S.t = 0; }
    return { '': '', step: '기우는 쪽으로 한 발! 발자국을 밟으면 바로 서요', rest: `손힘이 줄고 있어요. 멈춰서 ${key} 떼면 살며시 내려놔요`, numb: '손이 풀렸어요. 고리가 반쯤 차면 다시 잡혀요', mid: '끝을 잡아서 한쪽이 처져요. 가운데로 고쳐 잡아요', wait: '쉬는 동안 손힘이 금세 차요' }[S.k];
  }
  titleTick(dt) {
    const g = this.game, w = this.world, V = T.Vector3, t = g.lv.title; this.titleT += dt; const c = g.cargo && g.phase === 'carry' ? w.lastCargo : null, tall = innerWidth < innerHeight; if (c) (this.tcam ??= new V()).copy(c);
    if (g.phase !== 'carry' || this.titleT > 60 || (c && (t.done ? t.done(c) : c.x > t.end))) this.titleEnd += dt; if (this.titleEnd > (g.phase === 'carry' ? 0 : 1.6)) return this.titleNext();
    const x0 = t.x0 - (tall ? 2.8 : 0), x = Math.min(t.x1, Math.max(x0, this.tcam ? this.tcam.x : x0)), k = tall ? 0 : 1, y = t.y + (t.rise || 0) * Math.max(0, x - t.x0), f = t.far || 0; if (t.view) { const v = t.view(this.tcam, k, tall); w.cine = { P: new V(...v.P), A: new V(...v.A), F: v.F }; } else w.cine = { P: new V(x - 1.2 * k + 0.6, y + 1.8 + (tall ? 1.6 : 0), t.z + (tall ? 12.5 : 8.3) + f), A: new V(x - 1.95 * k, y + 1.55 - (tall ? 1.5 : 0), t.z), F: tall ? 58 : 42 };
  }
  loop(t) { requestAnimationFrame((x) => this.loop(x)); const d = Math.min(0.1, (t - (this.lt ?? t)) / 1000); this.lt = t; this.frame(d); this.perf(d); }
  // 느린 기기면 먼저 젤리 굴절·구석 그늘을 끄고 털을 솎은 다음, 그래도 느리면 해상도를 조금씩 낮춘다
  perf(d) {
    if (document.hidden) return; const L = this.fpsT; L.push(d); this.fpsS = (this.fpsS || 0) + d; if (L.length < 50 && (this.fpsS < 2 || L.length < 12)) return;
    const m = L.sort((a, b) => a - b)[Math.floor(L.length * 0.6)], st = this.world.stage, old = this.scale; L.length = 0; this.fpsS = 0;
    if (m > 1 / 47) { this.up = 0; if (st.fancy) { st.fancy = false; st.furN = 9; if (m > 1 / 28) this.scale = Math.max(0.5, this.scale * 0.8); } else if (this.scale > 0.5) this.scale = Math.max(0.5, this.scale * (m > 1 / 32 ? 0.8 : 0.9)); }
    else if (m < 1 / 58 && this.scale < 1 && (this.up = (this.up || 0) + 1) > 8) { this.scale = Math.min(1, this.scale * 1.08); this.up = 0; }
    if (old !== this.scale) this.resize();
  }
  testHooks() { window.app = this; window.adv = (sec, fps = 60, draw = true) => { const n = Math.round(sec * fps); for (let i = 0; i < n; i++) { if (!draw && i < n - 1) { const r = this.world.stage.render; this.world.stage.render = () => {}; this.frame(1 / fps); this.world.stage.render = r; } else this.frame(1 / fps); } return this.game.phase; }; window.until = (f, max = 240) => { const r = this.world.stage.render; this.world.stage.render = () => {}; let n = 0; try { while (!f(this.game, this) && n++ < max * 60) this.frame(1 / 60); } finally { this.world.stage.render = r; } this.frame(1e-4); return [this.game.phase, +(n / 60).toFixed(1)]; }; window.adv(1 / 60); }
}
const app = new App(); app.start().catch((e) => { console.error(e); $('#load').innerHTML = `<div class="blob"></div><div>이 기기에서는 화면을 열 수 없었어요.</div><div style="font-size:.7em;max-width:80vw;text-align:center">최신 크롬, 엣지, 사파리에서 다시 열어 보세요.</div>`; window.ready = 'err'; });
