// 게임 전체를 묶는 곳: 입력 → 물리(고정 60Hz) → 그림·소리·글자
import * as T from '../vendor/three.module.js';
import RAPIER from '../vendor/rapier.js';
import { Game, DT } from './sim/game.js';
import { Bot } from './sim/bot.js';
import { Buddy } from './sim/buddy.js';
import { YO } from './sim/teeter.js';
import { makeCombo } from './sim/words.js';
import { levelOf, MAP_IDS, diffOf } from './sim/level.js';
import { World } from './view/world.js';
import { UI } from './ui/ui.js';
import { Input } from './input.js';
import { Sound } from './audio/sound.js';

const q = new URLSearchParams(location.search), $ = (s) => document.querySelector(s);
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('hm.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('hm.' + k, JSON.stringify(v)); } catch { /* 저장 못 해도 게임은 된다 */ } } };
// 도구마다 [잡기 전, 잡은 뒤]
const TOOL_HINT = {
  net: ['{K} 꾹 눌러 잠자리채로 덮쳐요', '손을 떼면 하늘로 날아가요'], lasso: ['{K} 꾹 눌러 올가미를 던져요', '팔딱 튈 때는 잠깐 버텨요'], plunger: ['{K} 꾹 눌러 뚫어뻥을 붙여요', '뽁 떨어지면 잠깐 천천히 걸어요'],
  strap: ['{K} 꾹 눌러 멜빵을 걸어요', '힘이 빠지면 멈춰서 쉬어요'], tray: ['{K} 꾹 눌러 쟁반에 받쳐요', '출렁이면 살살 걸어요'], gloves: ['{K} 꾹 눌러 뽁뽁이 장갑으로 안아요', '알이 다 터지기 전에 배달해요'],
};
const NEWBIE = '신입', JOIN = 0.9; // 혼자 할 때 둘째 자리에 앉는 짝의 이름, 친구가 이어받을 때 누르고 있을 시간
// 신입이 하는 말
const SAY = { calm: '아직 괜찮아요!', here: '여기 잡을게요!', alone: '혼자선 못 들어요!', tilt: '기울어요!', oops: '앗, 네!', gate: '잠깐만요!' };
const isTouch = matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches;

class App {
  constructor() { this.ui = new UI($('#ui')); this.input = new Input(); this.snd = new Sound(q.get("map") || store.get("pick", {}).map); this.world = new World($('#game'), { msaa: +(q.get('msaa') ?? 4), preserve: q.has('test'), fancy: q.has('fancy') ? q.get('fancy') !== '0' : !isTouch, staticShadow: +(q.get('sh') ?? (isTouch ? 2048 : 4096)) }); this.names = store.get('names', ['윤형', '관우']); this.rec = store.get('rec', { no: 0, seen: false }); this.rec.m ||= this.rec.best ? { 'hill/1': { n: this.rec.best, best: this.rec.best, s: 1, t: 599 } } : {}; /* 동네·난이도마다 { n: 배달 수, best: 연속, s: 별, t: 가장 빠른 시간 } */ this.pick = store.get('pick', { map: 'hill', diff: 1 }); if (q.has('map')) this.pick.map = q.get('map'); if (q.has('diff')) this.pick.diff = +q.get('diff'); if (!MAP_IDS.includes(this.pick.map)) this.pick.map = 'hill'; this.pick.diff = diffOf(this.pick.diff).id; this.scene = 'load'; this.acc = 0; this.slow = 1; this.slowT = 0; this.water = 0; this.paused = false; this.fpsT = []; this.scale = 1; }
  async start() {
    const f = ['10px "Black Han Sans"', '10px "Do Hyeon"', '10px Galmuri11', '700 10px Galmuri11']; await Promise.race([Promise.all(f.map((x) => document.fonts.load(x, '흐물배달가나다'))), new Promise((r) => setTimeout(r, 4000))]);
    await RAPIER.init(); this.resize(); addEventListener('resize', () => this.resize()); this.world.build(); await this.world.setMap(this.pick.map, (k) => this.ui.progress(k * 0.95)); this.bind(); this.toTitle(); this.world.board.tutorial(false, ['W A S D', '스페이스', 'F', '스페이스']); this.ui.progress(1);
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
  newGame(n, bots) { this.game?.world?.free?.(); const solo = n === 1; this.game = new Game(RAPIER, { solo, map: this.pick.map, diff: this.pick.diff, seed: (q.has('seed') ? +q.get('seed') : (Math.random() * 1e9) | 0) }); this.bots = bots ? [new Bot(this.game, 0, { front: 0, leverDelay: 1.2 }), n === 1 ? new Buddy(this.game, 1) : new Bot(this.game, 1, { front: 0, leverDelay: 1.2 })] : null; this.buddy = solo && !bots ? new Buddy(this.game, 1) : null; this.input.main = this.input.join = null; this.joinT = 0; this.world.attach(this.game); this.game.best = this.recOf(this.pick.map, this.pick.diff)?.best || 0; this.world.board.set(0, this.game.best, this.game.diff.name); this.acc = 0; this.slow = 1; this.ui.setTags(this.nick()); this.ui.clearStamp(); this.ui.hideReceipt(); this.ui.setName(null); this.nameC = null; this.ui.setHp(100, false); this.ui.T.length = 0; }
  toTitle() { this.scene = 'title'; this.ui.say(''); this.ui.select(this.pick, this.recOf); this.newGame(2, true); this.world.board.tutorial(false); this.titleNext(); this.ui.title.classList.add('on'); this.ui.touch.classList.remove('on'); this.snd.music('title'); }
  nick() { return this.game?.solo ? [this.names[0], NEWBIE] : this.names; }
  // 혼자 하던 중에 친구가 오면 신입 자리를 그대로 이어받는다. 규칙이 하나라서 아무것도 바꿀 것이 없다
  joined(id) { this.input.join = id; this.buddy = null; this.game.solo = false; this.joinT = 0; this.ui.setTags(this.nick()); this.ui.bubble(1, '내가 할게!', 1.3, 'cha'); this.world.event({ t: 'join', p: 1 }, (n, o) => this.snd.play(n, o)); this.snd.play('respawn'); this.tip(`${this.names[1]} 합류! 이제 둘이 들어요`, 2.6); }
  // 첫 화면 뒤: 봇 둘이 흔들다리에서 낑낑댄다
  titleNext() { const l = [['slightly', 'floaty', 'giraffe'], ['slightly', 'bouncy', 'cake'], ['quite', 'flopping', 'fish'], ['slightly', 'heavy', 'sloth'], ['quite', 'slippery', 'glass'], ['slightly', 'fragile', 'giraffe']]; this.tc = ((this.tc ?? -1) + 1) % l.length; this.titleT = 0; this.titleEnd = 0; this.bots.forEach((b) => b.reset()); this.game.stage(makeCombo(...l[this.tc])); this.tcam = null; this.world.rig.snap = true; }
  async begin(n) { if (this.starting) return; this.starting = true; try { await this.swap(); } finally { this.starting = false; } this.scene = 'play'; document.activeElement?.blur?.(); this.ui.title.classList.remove('on'); this.newGame(n, q.has('bots')); if (q.has('combo')) this.game.forced = makeCombo(...q.get('combo').split(',')); this.world.cine = null; this.world.rig.snap = true; this.game.startRound(); this.first = !this.rec.seen; { const t = isTouch || this.input.last === 'touch'; this.world.board.tutorial(true, n > 1 ? ['WASD · 방향키', '스페이스 · 점(.)', 'F · 빗금(/)', '스페이스 · 점(.)'] : t ? ['', '', '', ''] : this.input.last === 'pad' ? ['왼쪽 스틱', 'A', 'X', 'A'] : ['W A S D', '스페이스', 'F', '스페이스'], innerWidth < innerHeight); } this.touchUI(); this.snd.music('play'); }
  touchUI() { this.ui.touch.classList.toggle('on', this.scene === 'play' && (isTouch || this.input.last === 'touch') && this.game.solo && this.game.phase !== 'receipt'); this.input.touch.on = this.ui.touch.classList.contains('on'); }
  again(same) { if (this.game.phase !== 'receipt') return; this.ui.hideReceipt(); this.ui.clearStamp(); this.ui.setName(null); this.nameC = null; this.world.rig.snap = true; this.game.startRound(same); this.world.board.tutorial(false); this.rec.seen = true; store.set('rec', this.rec); this.snd.music('play'); this.slow = 1; this.rcpT = 0; }
  pause(v) { if (this.scene !== 'play') return; this.paused = v; this.ui.pause.classList.toggle('on', v); this.snd.duck(v); if (v) $('#bGo').focus({ preventScroll: true }); }

  events() {
    const g = this.game, ui = this.ui, play = this.scene === 'play';
    for (const e of g.drain()) {
      this.world.event(e, (n, o) => play && this.snd.play(n, o)); if (this.scene === 'title') { if (e.t === 'yo' && !e.lone) ui.bubble(e.p, '영—', YO.win, 'yo'); if (e.t === 'cha') { ui.bubble(e.q, '영', 0.5, 'cha'); ui.bubble(e.p, '차!', 0.75, 'cha big'); } continue; }
      this.snd.event(e, g);
      if (e.t === 'reveal') { ui.clearStamp(); const c = e.combo, d = c.rare ? 620 : 60; [c.adv, c.adj, c.noun].forEach((w, i) => ui.after(d + i * 230, () => { ui.stampWord(i, w.ko, c.rare); this.world.rig.shake(0.3); this.snd.play('stamp', { i, rare: c.rare }); })); ui.after(d + 520, () => this.snd.announce(c)); ui.after(1700 + (c.rare ? 260 : 0), () => { ui.stampOut(); this.nameC = c; }); ui.say(''); }
      if (e.t === 'go') { this.goT = 0; this.grabbed = this.tipDone = false; this.tipHold = 0; this.tipNow = ''; } if (e.t === 'grab' || e.t === 'hook') this.grabbed = true;
      if (!this.bots) { const n = this.rec.seenTip ||= {}, once = (k, t, m = 2) => { if ((n[k] || 0) < m) { n[k] = (n[k] || 0) + 1; this.tip(t); store.set('rec', this.rec); } }; if (e.t === 'castMiss' && e.tap) once('tap', '꾹 누르고 있어야 걸려요'); if (e.t === 'toss') once('toss', '떨어지는 자리에서 받아요'); if (e.t === 'spent') once('spent', '멈춰 서면 힘이 돌아와요'); if (e.t === 'cupOff') once('cup', '하나 떨어졌어요! 잠깐 천천히'); }
      if (e.t === 'yo') { if (e.lone) ui.bubble(e.p, '으쌰…', 0.7, 'lone'); else ui.bubble(e.p, '영—', YO.win, 'yo'); } if (e.t === 'cha') { ui.bubble(e.q, '영', 0.5, 'cha'); ui.bubble(e.p, '차!', 0.75, 'cha big'); if (!this.bots) { this.rec.yo = (this.rec.yo || 0) + 1; store.set('rec', this.rec); } this.world.rig.shake(0.16 + 0.1 * e.k); this.beat = 0.03; this.buzz(0.5, 90); } if (e.t === 'yoMiss') ui.bubble(e.p, '…응?', 0.9, 'miss'); if (e.t === 'yoVain') { ui.bubble(e.p, e.n > 2 ? '으악' : '어어?', 0.7, 'miss'); this.world.rig.shake(0.2); if (!this.bots && (this.rec.vain || 0) < 3) { this.rec.vain = (this.rec.vain || 0) + 1; store.set('rec', this.rec); this.tip('똑바를 때 추켜올리면 휘청해요. 노래질 때까지 참아요', 3); } } if (e.t === 'phew') ui.bubble(e.p, '휴!', 0.8, 'say'); if (e.t === 'say') ui.bubble(e.p, SAY[e.k], 1.5, 'say'); if (e.t === 'topple') { ui.unbubble('yo'); this.buzz(1, 260); this.world.rig.shake(0.5); }
      if ((e.t === 'hook' || e.t === 'trayCatch') && this.scene === 'play') this.beat = 0.058;
      if (e.t === 'fail') { ui.setHp(g.hp, false); if (e.kind === 'fall' || e.kind === 'ascend') { this.slow = 0.32; this.slowT = 1.0; } if (e.kind === 'break') { this.slow = 0.45; this.slowT = 0.35; } }
      if (e.t === 'success') { ui.setHp(g.hp, false); { const k = `${g.lv.id}/${g.diff.id}`, r = this.rec.m[k] ||= { n: 0, best: 0, s: 0, t: 599 }; r.n++; r.best = Math.max(r.best, g.best); r.s = Math.max(r.s, e.stars ?? g.result?.stars ?? 1); r.t = Math.min(r.t, g.runTime); store.set('rec', this.rec); } this.world.board.set(g.streak, g.best); }
      if (e.t === 'receipt') { this.rec.no++; this.rec.seen = true; store.set('rec', this.rec); this.rcpT = 0; const pad = this.input.last === 'pad', tch = this.input.touch.on; const rnd = Math.random; ui.setName(null); this.nameC = null; ui.receipt(e.result, this.nick(), this.rec.no, rnd, (k) => this.snd.play(k > 1 ? 'seal' : 'print', { k }), tch ? ['', '', ''] : pad ? ['A', 'Y', 'B'] : ['점프', '잡기', 'Esc']); }
    }
  }
  // 도구마다 딱 한 줄. 손에 익을 때까지(도구마다 두 판)만 보여 준다
  toolHint(g, tch) {
    const id = g.players[0]?.tool?.id, H = TOOL_HINT[id]; if (!H) return ''; if (g.phase === 'spin' || g.phase === 'reveal') { this.tipT = 0; return ''; } if (g.phase !== 'carry') return ''; const n = this.rec.tool?.[id] || 0, K = tch ? '잡기를' : '잡기 키를', held = g.players.some((p) => p.grips); if (this.tipNow) { this.tipT -= this.fdt; if (this.tipT > 0) return this.tipNow; this.tipNow = ''; }
    if (n >= 2) return ''; if (!held && !this.grabbed) return g.phaseT > 0.9 ? H[0].replace('{K}', K) : ''; if (held && !this.tipDone) { this.tipHold = (this.tipHold || 0) + this.fdt; if (this.tipHold > 1.2) { if (this.tipHold > 5.2) { this.tipDone = true; (this.rec.tool ||= {})[id] = n + 1; store.set('rec', this.rec); } return H[1]; } } return '';
  }
  // 함께 들기 한 줄. 영차가 손에 익을 때까지만, 그 뒤로는 자리가 틀렸을 때만 알려 준다
  liftHint(g, tch) {
    if (g.phase !== 'carry') { this.sideT = 0; return ''; } const T = g.tt, me = g.players[0], n = this.rec.yo || 0, held = g.players.filter((p) => p.grips).length; this.sideT = held === 2 && T.bias > 0.6 ? (this.sideT || 0) + this.fdt : 0;
    if (this.sideT > 0.7) return '한쪽에 몰렸어요. 발자국 자리로 가서 들어요'; { const s = this.world.spot; if (held === 1 && s?.on && s.who >= 0) return g.solo ? '발자국 자리에서 맞은편을 들어요' : `${this.nick()[s.who]}, 발자국 자리에서 맞은편을 들어요`; } if (T.pull > 0.5 && held === 1) return me.grips ? '혼자서는 못 끌어요. 짝을 기다려요' : '같이 들어야 움직여요'; if (n >= 6 || held < 2 || this.tipNow) return ''; if (T.down) return '누웠어요! 영차로 일으켜 세워요'; return !T.call && T.m >= YO.ripe && T.m < 0.75 ? (n < 2 ? '노래지면 “영—”, 짝이 “차!”' : '참을수록 반듯하게 서요') : '';
  }
  // 이 사람이 점프할 때 누르는 것
  jumpKey(i) { const inp = this.input; if (inp.touch.on) return '점프'; const pads = inp.pads().filter(Boolean).length; if (this.game.solo ? inp.last === 'pad' : pads > 1 || (pads === 1 && i === 1)) return 'A'; return i ? '마침표 .' : '스페이스'; }
  // 영차가 손에 익을 때까지 누를 사람 머리 위에 키를 띄운다. 처음 두 번은 시간도 느려진다
  caps(TG, U, H) {
    const g = this.game, T = g.tt, ok = g.phase === 'carry' && T.both && (this.rec.yo || 0) < 8, L = [null, null]; if (ok) for (const o of TG) { const i = +o.el.dataset.i; if (g.solo && i === 1) continue; if (T.call) { if (T.call.p !== i) L[i] = ['차!', true]; } else if (T.m > 0.44 && !(this.ui.bubs[i].t > 0)) L[i] = [T.down ? '일으켜요' : '영차!', false]; if (L[i]) this.ui.cap(i, this.jumpKey(i), ...L[i], o.x, o.y - 4.6 * U, H, U); }
    for (const i of [0, 1]) if (!L[i]) this.ui.cap(i, '');
    if (T.call && !this.bots && (this.rec.yo || 0) < 2 && L.some((l) => l?.[1])) { this.slow = 0.38; this.slowT = 0.05; }
  }
  tip(t, sec = 2.4) { this.tipNow = t; this.tipT = sec; }
  hints() { this.touchUI(); const g = this.game, ui = this.ui, tch = this.input.touch.on, pad = this.input.last === 'pad'; let h = ''; if (this.first && g.phase === 'ready' && g.phaseT > 1.2) { const p = g.players[g.puller], k = tch ? '잡기 단추' : pad ? 'X 단추' : p.idx ? '/ 키' : 'F 키'; h = p.nearLever ? `${k}로 레버를 당겨요` : `${g.solo ? '' : this.names[p.idx] + ', '}오른쪽 레버로 가요`; } else h = this.liftHint(g, tch) || this.toolHint(g, tch); ui.say(h); ui.giving(g.phase === 'carry' ? (g.giveUp / 2 || (g.players.some((p) => p.input.giveup) ? 0.03 : 0)) : 0, g.players.every((p) => p.input.giveup)); }

  frame(rdt) {
    this.fdt = rdt;
    const g = this.game, inp = this.input, ui = this.ui; if (this.loading) { inp.end(); return; } if (this.scene === 'title' && !this.swapping) { const p = inp.padNav(rdt); if (p === 'ok') { const a = document.activeElement; if (a?.closest?.('.nav') && !a.classList.contains('stamp') && !a.classList.contains('heat')) a.click(); else ui.nav(0, 1); } else if (p) ui.nav(...p); } if (inp.hit('Escape')) { if (this.scene === 'play') { if (g.phase === 'receipt') { if (this.rcpT > 0.9) this.toTitle(); } else this.pause(!this.paused); } } if (inp.hit('KeyM')) { this.snd.toggle(); $('#bSnd').classList.toggle('off', this.snd.muted); }
    if (this.paused) { inp.end(); return; }
    this.cornerT = (this.cornerT ?? 0) - rdt; if (this.cornerT < 0) ui.corner.classList.remove('on'); ui.update(rdt); this.water += rdt * (0.35 + 0.65 * this.slow);
    if (this.slowT > 0) { this.slowT -= rdt; if (this.slowT <= 0) this.slowBack = 1; } if (this.slowT <= 0 && this.slow < 1) this.slow = Math.min(1, this.slow + rdt * 3.2);
    const padHit = inp.padHit(); if (g.phase === 'receipt' && this.scene === 'play') { this.rcpT += rdt; if (this.rcpT > 0.9) { if (inp.hit('Space', 'Period', 'KeyN', 'KeyK') || padHit) this.again(false); else if (inp.hit('KeyF', 'KeyE', 'Slash', 'KeyL', 'KeyB') || inp.padAlt) this.again(true); else if (inp.padB) this.toTitle(); } } if (this.game !== g) return;
    if (this.beat > 0) this.beat -= rdt; else this.acc = Math.min(this.acc + rdt * this.slow, 0.1); /* 잡는 순간 딱 한 박자 멈춘다 */ let n = 0;
    while (this.acc >= DT && n++ < 6) { this.acc -= DT; g.step(this.controls()); this.events(); this.world.tick(DT); if (this.game !== g) return; }
    if (this.scene === 'title') this.titleTick(rdt);
    this.world.learned = (this.rec.yo || 0) >= 8; this.world.quiet = this.scene !== 'play'; this.world.render(this.acc / DT, rdt, rdt * this.slow, this.water); this.hud(); this.snd.update(rdt, g, this.world, this.slow); if (this.scene === 'play') this.hints(); inp.end();
  }
  controls() { const g = this.game; if (this.bots) return this.bots.map((b) => b.think()); const solo = !!this.buddy || !!this.input.join, raw = this.input.read(solo), d = this.world.rig.dir, cut = g.phase === 'ready' || g.phase === 'spin' || g.phase === 'reveal'; const fx = cut ? 0 : d.x, fz = cut ? -1 : d.z; for (const o of raw) { let l = Math.hypot(o.x, o.z); if (l > 1) { o.x /= l; o.z /= l; } const x = -fz * o.x - fx * o.z, z = fx * o.x - fz * o.z; o.x = x; o.z = z; } if (this.input.any(['Backspace'])) for (const o of raw) o.giveup = true;
    if (this.buddy) { const id = g.phase === 'receipt' ? null : this.input.other(); this.joinT = id ? this.joinT + DT : 0; if (id && this.joinT > 0.12) this.tip(`친구가 왔나요? 꾹 누르고 있으면 신입 자리를 이어받아요`, 0.4); if (this.joinT > JOIN) this.joined(id); else raw.push(this.buddy.think()); }
    return raw; }
  // 패드와 휴대폰이 부르르 떤다
  buzz(k, ms) { if (this.input.last === 'pad') for (const p of this.input.pads()) p.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * 0.7 })?.catch?.(() => {}); else if (this.input.touch.on) navigator.vibrate?.(ms * 0.5); }
  hud() { const g = this.game, ui = this.ui, w = this.world, a = this._a ||= {}; if (this.scene !== 'play') { ui.setHp(100, false); ui.tagEls.forEach((t) => ui.place(t, 0, 0, false)); { const U = Math.min(w.stage.h, w.stage.w * (w.stage.w / w.stage.h <= 0.75 ? 1.75 : 1.35)) / 100, L = []; for (const p of this.game.players) if (this.scene === 'title' && w.char(p.idx)) { w.project(w.char(p.idx).headPos(this.acc / DT, new T.Vector3()), a); if (a.on) L.push([p.idx, a.x, a.y - 1.2 * U]); } ui.placeBubbles(L, [-999, 0], U); } return; }
    const cg = w.cargo, on = !!cg && g.phase === 'carry'; if (cg) { const p = cg.prev[0].p.clone().lerp(cg.cur[0].p, this.acc / DT); p.y += { giraffe: 2.4, cake: 2.35, sloth: 2.35, fridge: 2.55, fish: 1.6, glass: 2.45 }[cg.id]; w.project(p, a); const m = w.stage.h * 0.115; a.y = Math.max(a.y, m); this.hpAt = [a.x, a.y]; } ui.setHp(g.hp, on); if (this.nameC && w.stage.cam.position.z < 6.4) { ui.setName(this.nameC); this.nameC = null; ui.after(2600, () => ui.name.classList.add('sm')); } /* 창고 안에서는 큰 간판이 이름을 보여 주니, 간판이 화면 밖으로 나갈 때 이름표를 띄운다 */
    let lift = 0; const U1 = Math.min(w.stage.h, w.stage.w * (w.stage.w / w.stage.h <= 0.75 ? 1.75 : 1.35)) / 100, H = this.hpAt;
    const party = g.phase === 'ending' && g.result?.ok, TG = []; g.players.forEach((p) => { const el = ui.tagEls[p.idx], show = p.state !== 'gone' && (g.phase === 'carry' || g.phase === 'ready' || party); if (show) { w.project(w.char(p.idx).headPos(this.acc / DT, new T.Vector3()), a); if (a.on) TG.push({ el, x: a.x, y: a.y }); else ui.place(el, 0, 0, false); } else ui.place(el, 0, 0, false); });
    if (TG.length > 1) { const [p, q] = TG[0].y < TG[1].y ? TG : [TG[1], TG[0]], need = 3.3 * U1, over = Math.max(0, 1 - Math.abs(p.x - q.x) / (9 * U1)); if (over > 0 && q.y - p.y < need) p.y -= (need - (q.y - p.y)) * Math.min(1, over * 3); } // 두 이름이 겹치면 뒤쪽 이름이 위로 비킨다
    for (const o of TG) { ui.place(o.el, o.x, o.y, true); if (on && Math.abs(o.x - H[0]) < 11 * U1 && o.y > H[1] - 3.4 * U1 && o.y - 3.3 * U1 < H[1]) lift = Math.max(lift, H[1] - o.y + 3.6 * U1); }
    { const d = w.rig.look.clone().sub(w.rig.pos).setY(0).normalize(), L = g.tt; this.caps(TG, U1, cg ? [H[0], Math.max(H[1] - (this.lift || 0), w.stage.h * 0.112)] : null); ui.setLean(L.x * -d.z + L.z * d.x, -(L.x * d.x + L.z * d.z), L.m, on && g.holders > 0); ui.placeBubbles(TG.map((o) => [+o.el.dataset.i, o.x, o.y - 4.5 * U1]), cg ? [H[0], Math.max(H[1] - (this.lift || 0), w.stage.h * 0.112)] : [-999, 0], U1); }
    // 이름과 겹치면 체력 막대가 살짝 비켜 준다
    if (cg) { this.lift = (this.lift || 0) + (lift - (this.lift || 0)) * 0.22; ui.hp.style.transform = `translate(${H[0].toFixed(1)}px,${Math.max(H[1] - this.lift, w.stage.h * 0.112).toFixed(1)}px) translate(-50%,-100%)`; } }
  titleTick(dt) {
    const g = this.game, w = this.world, V = T.Vector3, t = g.lv.title; this.titleT += dt; const c = g.cargo && g.phase === 'carry' ? w.lastCargo : null, tall = innerWidth < innerHeight; if (c) (this.tcam ??= new V()).copy(c);
    if (g.phase !== 'carry' || this.titleT > 60 || (c && (t.done ? t.done(c) : c.x > t.end))) this.titleEnd += dt; if (this.titleEnd > (g.phase === 'carry' ? 0 : 1.6)) return this.titleNext();
    const x0 = t.x0 - (tall ? 2.8 : 0), x = Math.min(t.x1, Math.max(x0, this.tcam ? this.tcam.x : x0)), k = tall ? 0 : 1, y = t.y + (t.rise || 0) * Math.max(0, x - t.x0), f = t.far || 0; if (t.view) { const v = t.view(this.tcam, k, tall); w.cine = { P: new V(...v.P), A: new V(...v.A), F: v.F }; } else w.cine = { P: new V(x - 1.2 * k + 0.6, y + 1.8 + (tall ? 1.6 : 0), t.z + (tall ? 12.5 : 8.3) + f), A: new V(x - 1.95 * k, y + 1.55 - (tall ? 1.5 : 0), t.z), F: tall ? 58 : 42 }; { /* 키 큰 물건은 머리끝까지 담기게 조금 물러난다 */ const hi = w.cargo?.id === 'giraffe' ? 1 : 0; this.tBack = this.titleT < 0.1 ? hi : (this.tBack ?? hi) + (hi - (this.tBack ?? hi)) * Math.min(1, dt * 2); const b = this.tBack; if (!t.view && !tall) { w.cine.P.z += 3.1 * b; w.cine.P.y += 0.5 * b; w.cine.A.y += 0.75 * b; w.cine.P.x -= 0.5 * b; w.cine.A.x -= 0.75 * b; } }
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
