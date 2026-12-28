// 산동네 배달 대회 진행: 송장 → 준비 → 달리기 → 마감 → 배송 결과 → 다음 동네 … → 꼭대기집
import RAPIER from '../../vendor/rapier.js';
import { Race, DT } from './sim/race.js';
import { Show } from './sim/show.js';
import { words, SHORT, KO, GOOD, BAD } from './sim/item.js';
import { RaceWorld } from './view/raceWorld.js';
import { RaceUI } from './ui.js';
import { RaceSound } from './sound.js';
import { Stage } from './stage.js';
import * as T from '../../vendor/three.module.js';

const _a = {}, _h = new T.Vector3(), K = (s) => `<kbd>${s}</kbd>`, TALL = { giraffe: 2.1, cake: 1.5, sloth: 1.45, fridge: 1.55, fish: 1.1, glass: 1.5 }, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), beat = () => new Promise((r) => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(() => setTimeout(f)); setTimeout(f, 60); });
export class RaceMode {
  constructor(app) { this.app = app; this.view = new RaceWorld(app.world); this.au = new RaceSound(app.snd); this.ui = new RaceUI(app.ui.root); this.state = 'off'; this.acc = 0; this.t = 0; this.water = 0; this.gen = 0; const on = (s, f) => this.ui.el.querySelector(s).addEventListener('click', f); on('#rGo', () => this.go()); on('#rEnd', () => this.end()); on('#wGo', () => this.go()); on('#wEnd', () => this.end()); this.ui.spec.addEventListener('click', () => { this.fast = this.fast > 1 ? 1 : 5; }); }
  // 첫 화면 뒤에서 스무 명이 저희끼리 달린다
  async title(q = {}) { this.view.enter(); this.au.scene('home'); this.humans = 0; this.demo = true; this.o = {}; this.show = new Show({ seed: q.seed ?? (Math.random() * 1e9) | 0, humans: [] }); this.next = null; this.ui.show(false); if (!await this.round(q.say)) return; this.demo_(); }
  // 먼저 무대에서 딱지를 주고받는 모습을 보여 주고, 그다음 저희끼리 달린다
  demo_() { this.ui.show(true); this.state = 'demo'; this.stg = new Stage(this); this.view.load(this.race, this.entries); }
  async begin(names, o = {}) {
    this.view.enter(); this.au.scene('race'); const seed = (o.seed ?? (this.demo && this.show ? this.show.seed : Math.random() * 4e9)) >>> 0; /* 첫 화면에 보이던 그 동네에서 곧바로 시작한다 */ this.demo = false; this.humans = names.length; this.names = names; this.o = o; this.show = new Show({ seed, humans: names, rounds: o.rounds, mine: o.mine }); this.next = null; this.ui.show(true); if (await this.round()) this.intro();
  }
  // 다음 동네를 짓고 사람들을 세운다. 그사이 다른 화면으로 나갔으면 false
  async round(say) {
    const g = ++this.gen, s = this.next || this.show.next(); this.next = null; this.state = 'load'; if (!this.view.ready(s.course)) { if (!say) { this.ui.loading(true); await beat(); await beat(); if (g !== this.gen) return false; } await this.view.prepare(s.course, async (k) => { say?.(k); await beat(); }); } if (g !== this.gen) return false;
    this.race?.free(); this.info = s; this.race = new Race(RAPIER, { course: s.course, runners: s.runners, quota: s.quota, seed: s.seed, final: s.final, auto: this.demo || this.o?.auto }); this.entries = s.runners.map((r) => this.show.roster[r.id]); this.view.load(this.race, this.entries); this.me = this.race.runners.filter((r) => r.human >= 0); this.acc = 0; this.fast = 1; this.slow = 1; this.t = 0; this.done = false; this.seen = false; this.stg = null; this.ui.caps.forEach((_, i) => this.ui.cap(i)); this.wk = ''; this.looks = this.entries.map((e) => ({ hex: e.look[0], hex2: e.look[1], pat: e.look[2], name: e.name })); this.ui.setup(this.race, this.looks, this.me.map((r) => r.idx)); this.ui.loading(false); return true;
  }
  pickLead() { const L = this.race.runners.filter((r) => !r.place && !r.out); L.sort((a, b) => a.rank - b.rank); return (L[Math.min(3, L.length - 1)] || this.race.runners[0]).idx; }
  sfx(n, o) { this.au.cue(n, o); }

  intro() {
    const s = this.info, c = s.course.spec, ui = this.ui, m = this.me[0] || this.race.runners[0], w = words(m.base, m.noun); this.state = 'intro'; this.t = 0; this.view.rig.set('fly', { dur: 5.4, side: this.show.round % 2 ? -1 : 1, who: m.idx }); ui.hud(false); ui.watching(null); this.sfx('whoosh');
    ui.intro({ round: this.show.round + 1, final: s.final, name: c.name, rule: c.rule, from: this.names?.[0] || m.name, item: [w.adv.ko, w.adj.ko, w.noun.ko], adj: m.base.adj, n: s.runners.length, quota: s.quota, seed: s.seed, stamp: c.stamp, skip: `${this.kb('go') || '<b>톡</b>'} 건너뛰기` }); [0, 1, 2].forEach((i) => ui.after(0.75 + i * 0.22, () => { ui.introWord(i); this.sfx('stamp', { i }); })); ui.after(1.7, () => { ui.introStamp(); this.sfx('stamp', { i: 2, rare: true }); });
  }
  grid() { this.state = 'grid'; this.t = 0; const m = this.me[0]; if (m) this.au.say(words(m.base, m.noun)); this.ui.introOff(); this.view.rig.set('grid'); }
  count() { this.state = 'count'; this.t = 0; this.cn = 4; this.race.setPhase('count'); this.view.rig.set('race', { who: this.me[0]?.idx ?? this.pickLead() }); this.ui.hud(true); }
  start() { this.state = 'race'; this.t = 0; this.race.setPhase('go'); this.ui.shout('출발!', 'go', 0.8); this.sfx('go'); }

  events() {
    const race = this.race, ui = this.ui, v = this.view, S = this.app.rec.rm ||= {}, up = (k) => { S[k] = (S[k] || 0) + 1; }; for (const e of race.drain()) {
      v.event(e); if (this.state === 'demo') continue; this.au.event(e, race, v.rig.who); const r = e.p !== undefined ? race.runners[e.p] : null, me = r && r.human >= 0, L = r && this.looks[r.idx];
      if (e.t === 'finish') { ui.doors(race); if (me) { ui.stamp('배달완료', !e.left && !race.final ? '마지막 문! 턱걸이 배달' : `${e.place}번째`, 'ok', !e.left && !race.final ? 2.3 : 1.7); this.doneT = this.t; this.view.rig.set('door', { at: race.doors[e.door], who: r.idx }); } else { if (race.quota === 1) this.view.rig.set('door', { at: race.doors[e.door], who: r.idx }); ui.say(`<b>${this.nm(r)}</b> 배달완료`, L.hex); } if (e.left === 3 && race.quota > 4 && this.me.some((m) => !m.place)) ui.say('불 켜진 문이 셋 남았어요!', null, 'warn'); }
      if (e.t === 'phase' && e.phase === 'over') this.over();
      if (e.t === 'stuck' && me) { if (e.how === 'self') up('put'); if (e.how === 'throw') { const b = race.runners[e.by]; ui.say(`${b ? `<b>${this.nm(b)}</b>${jo(this.nm(b), '이', '가')} ` : ''}‘${SHORT[e.adj]}’ 딱지를 던졌어요!`, b && this.looks[b.idx].hex, 'warn'); } }
      if (e.t === 'stuck' && !me && e.by >= 0 && race.runners[e.by].human >= 0) { up('hit'); ui.say(`<b>${this.nm(r)}</b>에게 ‘${SHORT[e.adj]}’ 명중!`, L.hex, 'me'); }
      if (e.t === 'taken') { const f = race.runners[e.from]; if (f.human >= 0) ui.say(`<b>${this.nm(r)}</b>${jo(this.nm(r), '이', '가')} 딱지를 떼어 갔어요`, L.hex, 'warn'); else if (me) { up('peel'); ui.say(`‘${SHORT[e.adj]}’ 딱지를 떼어 냈어요!`, null, 'me'); } }
      if (e.t === 'stuck' && me && e.how === 'stamp') ui.say(`말도장 쾅! ‘${SHORT[e.adj]}’`, null, 'warn');
      if (e.t === 'stuck' && me && e.how === 'stamp') up('stamped'); if (e.t === 'unhook' && e.why === 'snap' && me) ui.say('무거워서 빨랫줄이 끊어졌어요!', null, 'warn'); if (e.t === 'clang' && me) { up('clang'); ui.say('무거워서 말도장을 막아 냈어요!', null, 'me'); } if (e.t === 'crash' && me) up('crash'); if (e.t === 'hook' && me) up('hook');
      if (e.t === 'dodge' && me) { up('dodge'); ui.say('녹아서 피했어요!', null, 'me'); }
      if (e.t === 'wrong' && me) { ui.stamp('반송', `주문은 ${KO[e.adj]} 물건`, 'bad'); up('wrong'); }
      if (e.t === 'shatter' && me) ui.say('와장창! 잠깐 이어 붙이는 중이에요', null, 'warn');
      if (me && (e.t === 'melt' || e.t === 'fling' || e.t === 'take' || e.t === 'jump')) up(e.t);
    }
  }
  nm(r) { return this.looks[r.idx].name; }
  over() { this.state = 'over'; this.t = 0; this.fast = 1; const ok = this.me.some((m) => m.place), won = this.race.final && ok; this.ui.hint(''); this.ui.watching(null); this.slow = won ? 0.35 : 0.5; if (!this.race.final) { if (ok) { if (!this.me.some((m) => m.place === this.race.quota)) this.ui.shout('마감!', 'go', 1.7); } else this.ui.stamp('반송', '문이 다 닫혔어요', 'bad', 1.9); } else if (!won && this.me.length) this.ui.stamp('반송', '한발 늦었어요', 'bad', 1.6); this.sfx('over', { ok, mine: this.me.length > 0 }); }
  result() {
    this.state = 'result'; this.t = 0; this.pre = false; const race = this.race, S = this.show, res = S.end(race), final = race.final, mine = S.roster.filter((e) => e.human >= 0), alive = mine.some((e) => !e.out); this.ui.hud(false); this.alive = alive || (!mine.length && !final); this.res = res; if (final) return this.winScene();
    const list = res.map((q) => { const e = S.roster[q.id], i = this.entries.indexOf(e), r = race.runners[i]; return { ok: !!q.place, rank: q.rank, name: e.name, me: e.human >= 0, look: this.looks[i], item: words(r.won || r.word, r.noun).name }; }), n = race.quota, a = this.alive, m0 = mine[0], st = m0 && race.runners[this.entries.indexOf(m0)].stats; this.view.rig.set('goal');
    this.ui.result({ title: a ? '배송 결과' : '여기까지예요', sub: `${this.info.course.spec.name} · ${n}집 배달 끝`, list, line: !mine.length ? '' : `${alive ? `<b>${m0.places.at(-1)}번째</b>로 배달했어요. 다음은 ${n}명이 달려요` : `<b>${m0.places.at(-1)}번째</b>로 왔어요. 문은 ${n}개뿐이었어요`}${st && (st.hit || st.peel) ? ` <i>붙인 딱지 ${st.hit} · 떼어 낸 딱지 ${st.peel}</i>` : ''}`, go: a ? `다음 동네로 ${this.kb('go')}` : `다시 나가기 ${this.kb('go')}`, end: a ? '' : `첫 화면으로 ${this.kb('esc')}` }, (i, ok) => this.sfx('tick', { i, ok })); if (!a) this.record();
  }
  kb(k) { const t = this.app.input.last; return t === 'touch' ? '' : t === 'pad' ? (k === 'go' ? '<kbd>A</kbd>' : '<kbd>B</kbd>') : k === 'go' ? '<kbd>스페이스</kbd>' : '<kbd>Esc</kbd>'; }
  winScene() {
    this.state = 'crown'; this.sfx('crown'); this.t = 0; const race = this.race, w = race.done[0], e = w && this.entries[w.idx], me = this.me[0], S = this.show; this.ui.hud(false); race.ceremony(); this.view.ceremony(race); this.fw = 0.2; this.fn = 0; this.view.rig.set('win', { who: w ? w.idx : 0, a0: 0.34 }); const mine = e?.human >= 0, r = mine ? w : me, me_ = r && S.roster[r.info.id];
    this.ui.receipt({ title: mine ? '꼭대기집 배달 완료!' : '꼭대기집 도착', name: e ? e.name : '아무도 없음', mine, item: w ? words(w.won || w.word, w.noun).name : '', time: w ? w.time : 0, rows: r ? [['내 순위', [...me_.places].map((p) => `${p}번째`).join(' → ')], ['붙인 딱지', `${r.stats.hit}장`], ['떼어 낸 딱지', `${r.stats.peel}장`], ['얻어맞은 딱지', `${r.stats.got}장`], ['골목 구경', `${r.falls}번`]] : [], stamp: mine ? '배달왕' : '배달완료', go: `다시 나가기 ${this.kb('go')}`, end: `첫 화면으로 ${this.kb('esc')}`, no: S.seed }); this.ui.after(1.5, () => this.sfx('stamp', { i: 2, rare: true })); this.record();
  }
  record() { const R = this.app.rec.race ||= { n: 0, wins: 0, best: 99 }; R.n++; const m = this.show.roster.filter((e) => e.human >= 0); if (!m.length) return; const b = Math.min(...m.map((e) => e.places.at(-1) ?? 20)); if (this.show.round === this.show.rounds.length - 1) R.best = Math.min(R.best, b); if (this.show.round === this.show.rounds.length - 1 && m.some((e) => e.rank === 1 && !e.out)) R.wins++; this.app.saveRec?.(); }
  async go() { // 다음으로
    if (this.state === 'result') { this.ui.resultOff(); if (this.alive) { if (await this.round()) this.intro(); } else this.begin(this.names, this.again()); } else if (this.state === 'crown' && this.t > 1.5) { this.ui.receiptOff(); this.begin(this.names, this.again()); }
  }
  again() { return { ...this.o, seed: undefined }; }
  end() { this.app.toTitle(); }
  off() { this.gen++; if (this.state !== 'off') this.au.off(); this.state = 'off'; this.ui.show(false); this.ui.loading(false); this.race?.free(); this.race = null; this.next = null; this.view.leave(); }

  get driving() { return this.state === 'grid' || this.state === 'count' || (this.state === 'race' && !this.seen); } // 손가락 단추를 띄울 때
  inputs() { const o = this.app.input.race(), y = this.view.rig.yaw, s = Math.sin(y), c = Math.cos(y), l = Math.hypot(o.x, o.z), k = l > 1 ? 1 / l : 1, rx = -o.x * k, f = -o.z * k; return [{ x: c * rx + s * f, z: -s * rx + c * f, jump: o.jump, act: o.act, put: o.put, melt: o.melt }]; }
  frame(rdt, inp) {
    if (this.state === 'off') return; this.ui.update(rdt); this.au.update(rdt, this); if (this.state === 'load') return; const ui = this.ui, race = this.race, rig = this.view.rig; this.t += rdt; this.water += rdt; const next = inp.hit('Space', 'Enter') || this.app.padOk;
    if (this.state === 'intro' && (this.t > 4.6 || (next && this.t > 0.5))) { ui.T.length = 0; this.grid(); } else if (this.state === 'grid' && (this.t > 1.7 || (next && this.t > 0.3))) this.count(); else if (this.state === 'count') { const n = 3 - Math.floor((this.t - 0.35) / 0.72); if (this.t > 0.35 && n < this.cn && n > 0) { this.cn = n; ui.shout(String(n), '', 0.6); this.sfx('count'); } if (n <= 0) this.start(); } else if (this.state === 'result' && next && this.t > 1.4) this.go(); else if (this.state === 'crown' && next && this.t > 2.5) this.go(); else if (this.state === 'over') { if (this.t > 0.7) this.slow = Math.min(1, this.slow + rdt * 2); if (this.t > 2.4) this.result(); }
    if (this.state === 'load' || this.race !== race) return; if (this.state === 'result' && this.alive && !this.pre && this.t > 1.6) { this.pre = true; this.next = this.show.next(); this.view.prepare(this.next.course, beat); } // 결과를 읽는 동안 다음 동네를 뒤에서 짓는다
    if (this.state === 'race' || this.state === 'demo') this.watch(rdt, inp);
    this.acc = Math.min(this.acc + rdt * this.slow * this.fast, 0.1 * Math.max(1, this.fast / 2)); let n = 0; const max = this.fast > 1 ? 10 : 6; let I = null; while (this.acc >= DT && n++ < max) { this.acc -= DT; I ||= this.demo ? null : this.inputs(); this.stg?.step(DT); race.step(I); this.view.tick(race, DT); this.events(); if (this.race !== race || this.state === 'load') return; } if (n >= max) this.acc = Math.min(this.acc, DT);
    if (this.state === 'demo' && (race.phase === 'over' ? (this.oT = (this.oT || 0) + rdt) > 3 : this.t > 70)) { this.oT = 0; this.again_(); return; }
    if (this.state === 'crown') this.party(rdt); this.draw(clamp(this.acc / DT, 0, 1), rdt);
  }
  // 첫 화면 뒤의 경주가 끝나면 같은 동네에서 처음부터 다시
  async again_() { const S = this.show; this.show = new Show({ seed: S.seed, humans: [] }); if (await this.round()) this.demo_(); }
  party(rdt) { this.fw -= rdt; if (this.fw > 0) return; this.fw = 0.45 + Math.random() * 0.7; const g = this.race.course.goal, st = g.stand || [0, 0, g.L - 5], p = g.toWorld((Math.random() - 0.5) * 52, 0, 46 + Math.random() * 26); p.y = g.o.y + 6; const t = this.view.firework(p, 15 + Math.random() * 12, 10 + Math.random() * 5); this.au.firework(t); if (this.fn++ % 5 === 0) for (const e of [-1, 1]) this.view.fx.confetti(g.toWorld(e * 3.4, st[1] + 1.2, st[2] - 1), g.o.y + st[1]); }
  // 아직 못 들어온 사람 가운데 맨 앞을 따라간다
  follow() { this.fT = 0; const L = this.race.runners.filter((r) => !r.place && !r.out).sort((a, b) => b.L.s - a.L.s); this.spec = L.length ? L[0].idx : -1; if (this.spec >= 0) this.view.rig.set('race', { who: this.spec }); else this.view.rig.set('goal'); }
  // 끝난 사람은 남은 사람들을 구경한다
  watch(rdt, inp) {
    const race = this.race, rig = this.view.rig; if (this.stg) { if (this.stg.done) { this.stg = race.stage = null; this.ui.caps.forEach((_, i) => this.ui.cap(i)); race.setPhase('go'); rig.set('race', { who: this.pickLead() }); } return; } if (this.state === 'demo') { const w0 = race.runners[rig.who]; if ((this.wT = (this.wT || 0) + rdt) > 11 || (w0.place && w0.stateT > 1.6) || (w0.state === 'splash' && w0.stateT > 0.8)) { this.wT = 0; const w = this.pickLead(); if (w !== rig.who) rig.set('race', { who: w }); } return; }
    const m = this.me[0]; if (!m) { this.ui.watching(null); return; } if (m.place && !this.seen) { if (this.t - this.doneT > 2.6) { this.seen = true; this.follow(); } } if (!m.place) { this.seen = false; return; } if (!this.seen) return;
    const L = race.runners.filter((r) => !r.place && !r.out); const d = (inp.hit('ArrowRight', 'KeyD') ? 1 : 0) - (inp.hit('ArrowLeft', 'KeyA') ? 1 : 0); if (d && L.length) { const i = L.findIndex((r) => r.idx === this.spec); const w = L[(i + d + L.length) % L.length]; this.spec = w.idx; rig.set('race', { who: w.idx }); } if (this.spec >= 0 && race.runners[this.spec].place) { if ((this.fT = (this.fT || 0) + rdt * this.fast) > 1.5) this.follow(); } else this.fT = 0;
    if (inp.hit('Space') || this.app.padOk) this.fast = this.fast > 1 ? 1 : 5; this.ui.watching(this.spec >= 0 ? this.nm(race.runners[this.spec]) : '문 앞', this.app.input.last === 'touch' ? `<b>${this.fast > 1 ? '▶ 천천히' : '▶▶ 빨리 감기'}</b>` : `${K('◀')}${K('▶')} 구경할 사람 &nbsp;${this.app.input.last === 'pad' ? K('A') : K('스페이스')} ${this.fast > 1 ? '천천히' : '빨리 감기'}`);
  }
  draw(al, rdt) { if (this.stg) this.stg.frame(this.view, this.ui, al); this.view.render(al, rdt, this.water); if (this.state === 'race' || this.state === 'count' || this.state === 'over') this.hud(al, rdt); else if (this.state !== 'demo') { this.ui.pool.forEach((_, i) => this.ui.tag(i, null)); this.ui.arrow(0, 0, false); this.ui.mark(); this.ui.warn(); } }
  hud(al, rdt) {
    const race = this.race, ui = this.ui, v = this.view, cam = v.stage.cam.position, m = this.me[0]; ui.el.classList.toggle('dlv', !!m?.place || this.state === 'over'); const mine = m && v.rig.who === m.idx && this.state === 'race' && !m.place; ui.progress(race);
    if (m && this.state === 'race') { const k = m.place || m.rank || 1; if (k !== this.rkW) { this.rkW = k; this.rkT = race.t; } if (m.place || race.runT < 0.5 || race.t - this.rkT > 0.4) this.rkS = k; /* 엎치락뒤치락할 때 숫자가 떨지 않게 잠깐 지켜보고 바꾼다 */ ui.rank(this.rkS || k, m.place || (this.rkS || k) <= race.quota); }
    const L = []; for (const r of race.runners) { if (r.out || r.state === 'splash') continue; v.headOf(r.idx, al, _h); const d = _h.distanceTo(cam), me = r.idx === m?.idx && v.rig.who === r.idx; if ((d > 22 || d < 6.2) && !me) continue; if (!me && v.hd?.[r.idx] > 0.3) continue; _h.y += r.parcel.brokeT > 0 || r.gave ? 0.72 : TALL[r.noun]; v.project(_h, _a); if (_a.on) L.push([me ? -1 : d, r.idx, _a.x, _a.y, me]); } L.sort((a, b) => a[0] - b[0]); let my = null; const N = []; for (const e of L) { if (e[4]) { my = e; continue; } if (N.length < 6 && !N.some((q) => Math.abs(q[2] - e[2]) < 0.075 * v.stage.h * 1.6 && Math.abs(q[3] - e[3]) < 0.034 * v.stage.h)) N.push(e); } /* 겹치는 이름표는 가까운 쪽만 */ for (let i = 0; i < 6; i++) { const e = N[i]; if (e) ui.tag(i, e[1], this.looks[e[1]].name, e[2], e[3], Math.min(1, Math.max(0, (22 - e[0]) / 6)), false); else ui.tag(i, null); } ui.tag(6, null); ui.arrow(my?.[2] ?? 0, my?.[3] ?? 0, !!my && this.state !== 'over');
    if (m) this.slip(m); if (mine) { this.aimAt(m, al); this.point(m, rdt); this.incoming(m, my); } else { ui.mark(); ui.source(); ui.warn(); } this.tip(m, rdt);
  }
  // 내 송장: 지금 붙은 말과 손에 쥔 말
  slip(m) {
    const w = m.word, t = m.tag, k = `${w.lv}${w.adj}${t ? 1 : 0}${m.parcel.brokeT > 0 ? 1 : 0}`; if (k !== this.wk) { this.wk = k; const x = words(w, m.noun); this.ui.item({ adv: x.adv.ko, adj: x.adj.ko, noun: x.noun.ko, id: w.adj, lv: w.lv, tag: !!t, good: GOOD[w.adj], bad: BAD[w.adj], broke: m.parcel.brokeT > 0 }); } this.ui.left(t ? t.t / 11 : 0);
    const h = m.hand || '', K2 = this.app.input.last, o = `${h}${K2}`; if (o !== this.hk) { this.hk = o; const pad = K2 === 'pad'; this.ui.hand(h, pad ? 'X' : 'F', pad ? 'Y' : 'E'); }
  }
  // 던질 상대, 떼어 낼 상대에게 표시
  aimAt(m, al) { const to = m.state !== 'run' ? null : m.hand ? m.aim() : m.near(); if (!to) return this.ui.mark(); this.view.headOf(to.idx, al, _h); this.view.project(_h, _a); this.ui.mark(_a.on ? _a.x : -999, _a.y, m.hand ? 'throw' : 'peel', m.hand || to.tag.adj); }
  // 나에게 날아오는 딱지
  incoming(m, my) { const f = this.race.fliers.find((q) => !q.lie && q.to === m && !q.dead && !q.miss); if (!f || !my) return this.ui.warn(); const d = Math.hypot(f.p.x - m.pos.x, f.p.z - m.pos.z); this.ui.warn(my[2], my[3], d < 6, this.app.input.last === 'touch' ? '녹기!' : this.app.input.last === 'pad' ? 'B 녹기!' : 'C 녹기!'); }
  // 갈 곳을 가리킨다: 주문에 맞는 딱지가 붙었으면 그 문, 아니면 가까운 그 딱지
  point(m, rdt) {
    const race = this.race, ui = this.ui, v = this.view, C = race.course, g = C.goal, left = g.s0 - m.L.s, w = m.word; if (left > 40 || m.state === 'splash') return ui.source(); let best = null, bd = 1e9, txt = ''; const see = (p, t, k = 1) => { const d = p.distanceTo(m.pos) * k; if (d < bd) { bd = d; best = (this._sp ||= new T.Vector3()).copy(p); txt = t; } };
    const on = race.doors.filter((d) => d.on), fit = on.filter((d) => !d.order || (d.order === w.adj && w.lv > 1)); if (fit.length) { if (left < 14) for (const d of fit) if (d.frame) see(_h.set(d.frame.p.x, d.frame.p.y + 2.7, d.frame.p.z), '여기!'); } else if (!m.hand || !on.some((d) => d.order === m.hand)) for (const s of C.segs) for (const t of s.tiles || []) if (t.on && t.w && on.some((d) => d.order === t.adj) && s.s0 + (t.along ?? t.z) > m.L.s - 9) see(_h.set(t.w.x, t.w.y + 1.3, t.w.z), `${SHORT[t.adj]} 딱지`);
    if (!best) return ui.source(); v.project(best, _a); const W = v.stage.w, H = v.stage.h, u = Math.min(W, H * 1.6) / 100; if (_a.on && _a.x > 6 * u && _a.x < W - 6 * u && _a.y > 10 * u && _a.y < H - 5 * u) return ui.source(_a.x, _a.y, 0, txt); void rdt;
    /* 화면 밖: 카메라에서 본 좌우와 앞뒤로 가장자리 자리를 정한다 */ const y = v.rig.yaw, dx = best.x - m.pos.x, dz = best.z - m.pos.z, f = dx * Math.sin(y) + dz * Math.cos(y), r = -dx * Math.cos(y) + dz * Math.sin(y), l = Math.hypot(f, r) || 1; ui.source(W / 2 + r / l * (W / 2 - 9 * u), H * 0.55 - f / l * (H * 0.27), Math.atan2(-r, -f), txt);
  }
  // 산동네 구간마다 낱말이 어떻게 통하는지 한 줄
  way(m, sg, n, k) {
    const z = m.L.z, w = m.word.adj, big = m.it.brk > 5; if (sg.rows && n('crash') < 3) { const W = sg.rows.find((q) => q.z > z - 0.3); if (!W || W.z - z > 9) return ''; const O = W.doors.map((d) => d.word).filter(Boolean); if (W.doors.some((d) => d.b.dead)) return ''; return big ? '무거우면 아무 칸이나 뚫려요. 들이받아요!' : O.includes(w) ? '금빛 칸은 내 낱말이에요. 들이받으면 뚫려요!' : m.hand && O.includes(m.hand) ? `${k.E} 벽에 적힌 낱말이에요. 붙이면 뚫려요` : `낱말이 같아야 뚫려요. 아니면 ${k.C} 개구멍`; }
    if (sg.zip && n('hook') < 3 && z < sg.zip.z0 + 0.5) return `빨랫줄 밑에서 ${k.J} 매달려 건너요`; if (sg.press && n('stamped') < 2 && z < 12) return big ? '무거우면 말도장도 막아 내요' : '말도장에 찍히면 그 낱말이 붙어요'; if (sg.flight && n('flight') < 420 && z < 14) { const S = this.app.rec.rm; S.flight = n('flight') + 1; return '수박이 튀어 오를 때 밑으로 지나가요'; } return '';
  }
  // 처음 몇 번만: 지금 할 수 있는 것 한 가지
  tip(m, rdt) {
    const S = this.app.rec.rm ||= {}, ui = this.ui, n = (k) => S[k] || 0; if (!m || this.state !== 'race' || m.place) return ui.hint(''); const i = this.app.input, tch = i.last === 'touch', pad = i.last === 'pad', B = (a, b, c) => (tch ? `<b>${a}</b>` : K(pad ? b : c)), J = B('점프', 'A', '스페이스'), F = B('던지기', 'X', 'F'), E = B('붙이기', 'Y', 'E'), C = B('녹기', 'B', 'C'), race = this.race, sg = race.course.segs[m.L.i], g = race.course.goal, left = g.s0 - m.L.s, w = m.word, O = race.doors.filter((d) => d.on && d.order).map((d) => d.order); let h = '';
    if (m.state === 'run') {
      if (O.length && left < 9 && !O.includes(w.adj) && !(m.hand && O.includes(m.hand)) && n('wrong') < 4) h = `문 위 주문: ${[...new Set(O)].slice(0, 3).map((a) => `<b>${SHORT[a]}</b>`).join(' · ')} 딱지가 있어야 받아 줘요`; else if (O.length && left < 30 && O.includes(m.hand) && !(O.includes(w.adj) && w.lv > 1)) h = `${E} 주문받은 딱지예요. 붙이면 문이 열려요`; else if ((h = this.way(m, sg, n, { J, C, E }))) { /* 이 구간을 지나는 법 */ }
      else if (m.hand && n('fling') < 3 && m.aim()) h = tch ? `${F} 앞사람 등에 딱!` : `${F} 앞사람에게 던지기`; else if (m.hand && n('put') < 2) h = tch ? `${E} 내 물건에 · ${F} 앞사람에게` : `${E} 내 물건에 붙이기 · ${F} 앞사람에게 던지기`; else if (!m.hand && n('peel') < 2 && m.near()) h = tch ? `<b>떼기</b> 앞사람 등에 붙은 딱지` : `${F} 앞사람 등에 붙은 딱지 떼기`; else if (sg.duck && n('melt') < 4 && !sg.low) h = `${C} 웅덩이로 녹으면 밑으로 지나가요`; else if (sg.low && n('melt') < 6) h = `${C} 낮은 간판은 녹아서 지나가요`;
      else if (race.runT < 5 && n('jump') < 3) h = tch ? `왼쪽을 밀어 달리기 · ${J}` : `${pad ? '왼쪽 스틱' : 'W A S D'} 달리기 · ${J} 점프 · ${C} 녹기`; else if (!O.length && left < 12 && left > -6 && n('fin') < 2) h = '불 켜진 문 앞에 서면 배달 끝!';
    } this.tT = h === this.tH ? (this.tT || 0) + (rdt || 0) : 0; this.tH = h; ui.hint(this.tT > 0.12 || !h ? h : ui._h || '');
    if (tch) { const t = m.hand ? '던지기' : '떼기'; if (t !== this._tg) { this._tg = t; this.app.ui.touch.querySelector('#tg').textContent = t; } this.app.ui.touch.classList.toggle('has', !!m.hand); }
  }
}
// 받침이 있으면 앞 토씨, 없으면 뒤 토씨
const jo = (s, a, b) => { const c = s.charCodeAt(s.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? a : b; };
