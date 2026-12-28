// 배달 대회 진행: 소개 → 준비 → 달리기 → 마감 → 결과 → 다음 판 … → 배달왕
import RAPIER from '../../vendor/rapier.js';
import { Race, DT } from './sim/race.js';
import { Show } from './sim/show.js';
import { RaceWorld } from './view/raceWorld.js';
import { RaceUI } from './ui.js';
import { RaceSound } from './sound.js';
import * as T from '../../vendor/three.module.js';

const _a = {}, _h = new T.Vector3(), K = (s) => `<kbd>${s}</kbd>`;
export class RaceMode {
  constructor(app) { this.app = app; this.view = new RaceWorld(app.world); this.au = new RaceSound(app.snd); this.ui = new RaceUI(app.ui.root); this.state = 'off'; this.acc = 0; this.t = 0; this.water = 0; this.tags = []; const $ = (s) => this.ui.el.querySelector(s); $('#rGo').addEventListener('click', () => this.go()); $('#rEnd').addEventListener('click', () => this.end()); $('#wGo').addEventListener('click', () => this.go()); $('#wEnd').addEventListener('click', () => this.end()); this.ui.spec.addEventListener('click', () => { this.fast = this.fast > 1 ? 1 : 5; }); }
  // 첫 화면 뒤에서 경쟁자들끼리 달린다
  title(q = {}) { this.view.enter(); this.au.scene('home'); this.humans = 0; this.show = new Show({ seed: q.seed ?? (Math.random() * 1e9) | 0, humans: [] }); this.demo = true; this.ui.show(false); this.round(); this.race.setPhase('go'); this.state = 'demo'; this.view.rig.set('race', { who: this.pickLead() }); }
  begin(names, o = {}) { this.view.enter(); this.au.scene('race'); this.demo = false; this.humans = names.length; this.names = names; this.o = o; this.show = new Show({ seed: (o.seed ?? Math.random() * 4e9) >>> 0, humans: names, rounds: o.rounds, combos: o.combos }); this.ui.show(true); this.round(); this.intro(); }
  round() { this.race?.free(); const s = this.info = this.show.next(); this.race = new Race(RAPIER, { course: s.course, combo: s.combo, runners: s.runners, quota: s.quota, seed: s.seed, final: s.final, auto: this.demo || this.o?.auto }); this.entries = s.runners.map((r) => this.show.roster[r.id]); this.view.load(this.race, this.entries); this.me = this.race.runners.filter((r) => r.human >= 0); this.acc = 0; this.fast = 1; this.slow = 1; this.t = 0; this.done = false; this.looks = this.entries.map((e) => ({ hex: e.look[0], hex2: e.look[1], pat: e.look[2], name: e.name })); this.ui.setup(this.race, this.looks, this.me.map((r) => r.idx)); }
  pickLead() { const L = this.race.runners.filter((r) => !r.place); L.sort((a, b) => a.rank - b.rank); return (L[Math.min(3, L.length - 1)] || this.race.runners[0]).idx; }
  sfx(n, o) { this.au.cue(n, o); }

  intro() {
    const s = this.info, c = s.course.spec, ui = this.ui, w = [s.combo.adv.ko, s.combo.adj.ko, s.combo.noun.ko]; this.state = 'intro'; this.t = 0; this.view.rig.set('fly', { dur: 7.2, side: this.show.round % 2 ? -1 : 1, who: this.me[0]?.idx ?? 0 }); ui.hud(false); ui.watching(null); ui.intro({ round: this.show.round + 1, final: s.final, name: c.name, rule: c.rule, n: s.runners.length, quota: s.quota }); this.sfx('whoosh');
    w.forEach((x, i) => ui.after(2.0 + i * 0.34, () => { ui.words(i, x); this.sfx('stamp', { i }); })); ui.after(3.3, () => ui.line(this.race.item.line));
  }
  grid() { this.state = 'grid'; this.t = 0; this.au.say(this.info.combo); this.ui.introOff(); this.view.rig.set('grid'); }
  count() { this.state = 'count'; this.t = 0; this.cn = 4; this.race.setPhase('count'); this.view.rig.set('race', { who: this.me[0]?.idx ?? this.pickLead() }); this.ui.hud(true); }
  start() { this.state = 'race'; this.t = 0; this.race.setPhase('go'); this.ui.shout('출발!', 'go', 0.8); this.sfx('go'); }

  events() {
    const race = this.race, ui = this.ui, v = this.view; for (const e of race.drain()) {
      v.event(e); if (this.state === 'demo') continue; this.au.event(e, race, v.rig.who); const r = e.p !== undefined ? race.runners[e.p] : null, me = r && r.human >= 0, L = r && this.looks[r.idx];
      if (e.t === 'finish') { ui.count(e.place); if (me) { ui.shout(race.final ? '배달 성공!' : `${e.place}등 통과!`, 'ok sm', 1.8); this.doneT = this.t; } ui.say(race.final ? `${this.nm(r)} 초인종!` : `${this.nm(r)} ${e.place}등`, L.hex, me ? 'me' : ''); const left = race.quota - e.place; if (left === 3 && race.quota > 4 && this.me.some((m) => !m.place)) ui.say('딱 세 자리 남았어요!', null, 'warn'); }
      if (e.t === 'phase' && e.phase === 'over') this.over();
      if (e.t === 'steal') { const f = race.runners[e.from]; if (f.human >= 0) ui.say(`${this.nm(r)}에게 뺏겼어요!`, L.hex, 'warn'); else if (me) ui.say('가로채기 성공!', L.hex, 'me'); }
      if (e.t === 'empty' && me) ui.say('빈손은 통과 못 해요! 물건을 가져와요', null, 'warn');
    }
  }
  nm(r) { return this.looks[r.idx].name; }
  over() { this.state = 'over'; this.t = 0; this.fast = 1; const ok = this.me.some((m) => m.place), won = this.race.final && ok; this.ui.hint(''); this.ui.watching(null); this.slow = won ? 0.35 : 0.5; if (!this.race.final) this.ui.shout(ok ? '마감!' : '마감! 탈락', ok ? 'go' : 'bad', 1.7); else if (!won && this.me.length) this.ui.shout('아깝다!', 'bad', 1.6); this.sfx('over', { ok, mine: this.me.length > 0 }); }
  result() {
    this.state = 'result'; this.t = 0; const race = this.race, res = this.show.end(race), S = this.show, final = race.final, mine = S.roster.filter((e) => e.human >= 0), alive = mine.some((e) => !e.out); this.ui.hud(false); this.alive = alive; const list = res.map((q) => { const e = S.roster[q.id], i = this.entries.indexOf(e); return { ok: !!q.place, rank: q.rank, name: e.name, me: e.human >= 0, look: this.looks[i] }; }); this.res = res;
    if (final) return this.crownScene(); const n = race.quota, m0 = mine[0], line = alive ? `${mine.length > 1 ? '' : `<b>${m0.places.at(-1)}등</b>으로 통과! `}다음 판은 ${n}명이 달려요` : `${20 - 0}명 가운데 <b>${mine.map((e) => e.places.at(-1) + (S.round ? 0 : 0)).join('등, ')}등</b>`; this.view.rig.set('goal'); this.ui.result({ title: alive ? `${n}명 통과!` : '여기까지!', list, line, go: alive ? `다음 라운드 ${this.kb('go')}` : `새 대회 ${this.kb('go')}`, end: alive ? '' : `첫 화면으로 ${this.kb('esc')}` }); if (!alive) this.record();
  }
  kb(k) { const t = this.app.input.last; return t === 'touch' ? '' : t === 'pad' ? (k === 'go' ? '<kbd>A</kbd>' : '<kbd>B</kbd>') : k === 'go' ? '<kbd>스페이스</kbd>' : '<kbd>Esc</kbd>'; }
  crownScene() { this.state = 'crown'; this.sfx('crown'); this.t = 0; const race = this.race, w = race.done[0]; this.ui.hud(false); race.ceremony(); this.view.ceremony(race); this.fw = 0.2; this.fn = 0; this.view.rig.set('win', { who: w ? w.idx : 0, a0: 0.34 }); const e = w && this.entries[w.idx]; this.ui.crown({ name: e ? e.name : '아무도 없음', sub: e?.human >= 0 ? '스무 명을 제치고 끝까지 배달했어요' : e ? '가장 먼저 초인종을 눌렀어요' : '', mine: e?.human >= 0 || !this.me.length ? '' : `나 · ${this.res.find((q) => this.show.roster[q.id].human >= 0)?.rank ?? ''}등`, go: `새 대회 ${this.kb('go')}`, end: `첫 화면으로 ${this.kb('esc')}` }); this.record(); }
  record() { const R = this.app.rec.race ||= { n: 0, wins: 0, best: 99 }; R.n++; const m = this.show.roster.filter((e) => e.human >= 0), b = Math.min(...m.map((e) => e.places.at(-1) ?? 20)); R.best = Math.min(R.best, b); if (this.show.round === 2 && m.some((e) => e.rank === 1 && !e.out)) R.wins++; this.app.saveRec?.(); }
  go() { // 다음으로
    if (this.state === 'result') { this.ui.resultOff(); if (this.alive) { this.round(); this.intro(); } else this.begin(this.names, this.again()); } else if (this.state === 'crown' && this.t > 1.5) { this.ui.win.classList.remove('on'); this.begin(this.names, this.again()); }
  }
  again() { return { ...this.o, seed: undefined }; }
  end() { this.app.toTitle(); }
  off() { if (this.state !== 'off') this.au.off(); this.state = 'off'; this.ui.show(false); this.race?.free(); this.race = null; this.view.leave(); }

  get driving() { return this.state === 'grid' || this.state === 'count' || (this.state === 'race' && !this.seen); } // 손가락 단추를 띄울 때
  inputs() { const raw = this.app.input.read(Math.max(1, this.humans)), y = this.view.rig.yaw, s = Math.sin(y), c = Math.cos(y); return raw.map((o) => { let l = Math.hypot(o.x, o.z), k = l > 1 ? 1 / l : 1; const rx = -o.x * k, f = -o.z * k; return { x: c * rx + s * f, z: -s * rx + c * f, jump: o.jump, act: o.grab }; }); }
  frame(rdt, inp) {
    if (this.state === 'off') return; this.au.update(rdt, this); const ui = this.ui, race = this.race, rig = this.view.rig; this.t += rdt; ui.update(rdt); this.water += rdt; const next = inp.hit('Space', 'Enter') || this.app.padOk;
    if (this.state === 'intro' && (this.t > 7.0 || (next && this.t > 0.6))) { ui.T.length = 0; this.grid(); } else if (this.state === 'grid' && (this.t > 2.6 || (next && this.t > 0.3))) this.count(); else if (this.state === 'count') { const n = 3 - Math.floor((this.t - 0.5) / 0.8); if (this.t > 0.5 && n < this.cn && n > 0) { this.cn = n; ui.shout(String(n), '', 0.6); this.sfx('count'); } if (n <= 0) this.start(); } else if (this.state === 'result' && next && this.t > 1.4) this.go(); else if (this.state === 'crown' && next && this.t > 2.5) this.go(); else if (this.state === 'over') { if (this.t > 0.7) this.slow = Math.min(1, this.slow + rdt * 2); if (this.t > (race.final ? 1.4 : 2.4)) this.result(); }
    if (this.race !== race) return this.draw(0, rdt); if (this.state === 'race' || this.state === 'demo') this.watch(rdt, inp);
    this.acc = Math.min(this.acc + rdt * this.slow * this.fast, 0.1 * Math.max(1, this.fast / 2)); let n = 0; const max = this.fast > 1 ? 10 : 6; let I = null; while (this.acc >= DT && n++ < max) { this.acc -= DT; I ||= this.demo ? null : this.inputs(); race.step(I); this.view.tick(race, DT); this.events(); if (this.race !== race) break; } if (n >= max) this.acc = Math.min(this.acc, DT);
    if (this.state === 'demo' && (race.phase === 'over' ? (this.oT = (this.oT || 0) + rdt) > 3 : this.t > 70)) { this.oT = 0; this.title(); }
    if (this.state === 'crown') this.party(rdt); this.draw(this.acc / DT, rdt);
  }
  party(rdt) { this.fw -= rdt; if (this.fw > 0) return; this.fw = 0.45 + Math.random() * 0.7; const g = this.race.course.goal, st = g.stand || [0, 0, g.L - 5], p = g.toWorld((Math.random() - 0.5) * 52, 0, 46 + Math.random() * 26); p.y = g.o.y + 6; const t = this.view.firework(p, 15 + Math.random() * 12, 10 + Math.random() * 5); this.au.firework(t); if (this.fn++ % 5 === 0) for (const e of [-1, 1]) this.view.fx.confetti(g.toWorld(e * 3.4, st[1] + 1.2, st[2] - 1), g.o.y + st[1]); }
  // 아직 못 들어온 사람 가운데 맨 앞을 따라간다
  follow() { this.fT = 0; const L = this.race.runners.filter((r) => !r.place && !r.out).sort((a, b) => b.L.s - a.L.s); this.spec = L.length ? L[0].idx : -1; if (this.spec >= 0) this.view.rig.set('race', { who: this.spec }); else this.view.rig.set('goal'); }
  // 끝난 사람은 남은 사람들을 구경한다
  watch(rdt, inp) {
    const race = this.race, rig = this.view.rig; if (this.state === 'demo') { if ((this.wT = (this.wT || 0) + rdt) > 9 || race.runners[rig.who].place || race.runners[rig.who].state === 'splash') { this.wT = 0; const w = this.pickLead(); if (w !== rig.who) rig.set('race', { who: w }); } return; }
    const m = this.me[0]; if (!m) { this.ui.watching(null); return; } if (m.place && !this.seen) { if (this.t - this.doneT > 2.4) { this.seen = true; this.follow(); } } if (!m.place) { this.seen = false; return; } if (!this.seen) return;
    const L = race.runners.filter((r) => !r.place && !r.out); const d = (inp.hit('ArrowRight', 'KeyD') ? 1 : 0) - (inp.hit('ArrowLeft', 'KeyA') ? 1 : 0); if (d && L.length) { const i = L.findIndex((r) => r.idx === this.spec); const w = L[(i + d + L.length) % L.length]; this.spec = w.idx; rig.set('race', { who: w.idx }); } if (this.spec >= 0 && race.runners[this.spec].place) { if ((this.fT = (this.fT || 0) + rdt * this.fast) > 1.5) this.follow(); } else this.fT = 0;
    if (inp.hit('Space') || this.app.padOk) this.fast = this.fast > 1 ? 1 : 5; this.ui.watching(this.spec >= 0 ? this.nm(race.runners[this.spec]) : '결승선', this.app.input.last === 'touch' ? `<b>${this.fast > 1 ? '▶ 천천히' : '▶▶ 빨리 감기'}</b>` : `${K('◀')}${K('▶')} 구경할 사람 &nbsp;${this.app.input.last === 'pad' ? K('A') : K('스페이스')} ${this.fast > 1 ? '천천히' : '빨리 감기'}`);
  }
  draw(al, rdt) { this.view.render(al, rdt, this.water); if (this.state === 'race' || this.state === 'count' || this.state === 'over') this.hud(al); else if (this.state !== 'demo') { this.ui.pool.forEach((_, i) => this.ui.tag(i, null)); this.ui.arrow(0, 0, false); } }
  hud(al) {
    const race = this.race, ui = this.ui, v = this.view, cam = v.stage.cam.position; ui.progress(race); const m = this.me[0]; if (m && this.state === 'race') { const k = m.place || m.rank || 1; if (k !== this.rkW) { this.rkW = k; this.rkT = race.t; } if (m.place || race.runT < 0.5 || race.t - this.rkT > 0.4) this.rkS = k; /* 엎치락뒤치락할 때 숫자가 떨지 않게 잠깐 지켜보고 바꾼다 */ ui.rank(this.rkS || k, m.place || (this.rkS || k) <= race.quota); } const L = []; for (const r of race.runners) { if (r.out || r.state === 'splash') continue; v.headOf(r.idx, al, _h); const d = _h.distanceTo(cam), me = r.idx === m?.idx && v.rig.who === r.idx; if ((d > 22 || d < 6.2) && !me) continue; _h.y += r.parcel ? { giraffe: 2.1, cake: 1.5, sloth: 1.45, fridge: 1.55, fish: 1.1, glass: 1.5 }[race.item.id] : 0.72; v.project(_h, _a); if (_a.on) L.push([me ? -1 : d, r.idx, _a.x, _a.y, me]); } L.sort((a, b) => a[0] - b[0]); let mine = null; const T2 = []; for (const e of L) { if (e[4]) { mine = e; continue; } if (T2.length < 6 && !T2.some((q) => Math.abs(q[2] - e[2]) < 0.075 * v.stage.h * 1.6 && Math.abs(q[3] - e[3]) < 0.034 * v.stage.h)) T2.push(e); } /* 겹치는 이름표는 가까운 쪽만 */ for (let i = 0; i < 6; i++) { const e = T2[i]; if (e) ui.tag(i, e[1], this.looks[e[1]].name, e[2], e[3], Math.min(1, Math.max(0, (22 - e[0]) / 6)), false); else ui.tag(i, null); } ui.tag(6, null); ui.arrow(mine?.[2] ?? 0, mine?.[3] ?? 0, !!mine && this.state !== 'over'); this.source(m); this.tip(m);
  }
  // 빈손이면 가장 가까운 상자나 떨어진 물건을 가리킨다
  source(m) {
    const race = this.race, ui = this.ui, v = this.view; if (!m || m.parcel || m.place || m.state === 'splash' || m.out || this.state !== 'race' || this.bare < 0.9) return ui.source(); let best = null, bd = 1e9; const see = (p, t, w) => { const d = p.distanceTo(m.pos) * w; if (d < bd) { bd = d; best = [p.clone(), t]; } };
    for (const s of race.course.segs) if (s.boxes) for (const [x, z] of s.boxes) see(s.toWorld(x, 1.9, z, _h), '새 물건', s.i > m.L.i ? 0.7 : 1); for (const p of race.parcels) if (p.state === 'loose' && p.pos.y > 0.5) { _h.set(p.pos.x, p.pos.y + 0.8, p.pos.z); if (_h.distanceTo(m.pos) < 12) see(_h, '줍기', 0.8); } if (!best) return ui.source();
    v.project(best[0], _a); const W = v.stage.w, H = v.stage.h, u = Math.min(W, H * 1.6) / 100; if (_a.on && _a.x > 6 * u && _a.x < W - 6 * u && _a.y > 10 * u && _a.y < H - 5 * u) return ui.source(_a.x, _a.y, 0, best[1]);
    /* 화면 밖: 카메라에서 본 좌우와 앞뒤로 가장자리 자리를 정한다 */ const y = v.rig.yaw, dx = best[0].x - m.pos.x, dz = best[0].z - m.pos.z, f = dx * Math.sin(y) + dz * Math.cos(y), r = -dx * Math.cos(y) + dz * Math.sin(y), l = Math.hypot(f, r) || 1; ui.source(W / 2 + r / l * (W / 2 - 9 * u), H * 0.55 - f / l * (H * 0.27), Math.atan2(-r, -f), best[1]);
  }
  // 처음 몇 번만: 지금 할 수 있는 것 한 가지
  tip(m) { const S = this.app.rec.rt ||= { jump: 0, dive: 0, thr: 0 }, ui = this.ui; if (!m || this.state !== 'race' || m.place) return ui.hint(''); const tch = this.app.input.touch.on, pad = this.app.input.last === 'pad', J = tch ? '<b>점프</b>' : pad ? K('A') : K('스페이스'), F = tch ? '<b>던지기</b>' : pad ? K('X') : K('F'); if (m.diving && !this._d) S.dive++; this._d = m.diving; if (m.throwT > 0 && !this._t) S.thr++; this._t = m.throwT > 0; const seg = this.race.course.segs[m.L.i], left = this.race.course.goal.s0 + this.race.course.goal.goal - m.L.s; let h = ''; this.bare = m.parcel ? 0 : (this.bare || 0) + 1 / 60; /* 던진 물건이 날아가는 동안은 잠깐 기다린다 */ if (!m.parcel && this.bare > 0.9 && m.state === 'run' && this.race.runT > 1) h = tch ? '빈손! 물건을 줍거나 <b>뺏기</b>' : `빈손! 물건을 줍거나, 앞사람 곁에서 ${F} 뺏기`; else if (this.race.runT < 5 && S.dive < 2) h = `${tch ? J : J + ' 점프'} · 공중에서 한 번 더 누르면 몸 날리기`; else if (left < 13 && left > 2 && S.thr < 3) h = `${F} 결승선 너머로 물건을 던져도 통과!`; void seg; ui.hint(h); if (tch) { const t = m.parcel ? '던지기' : '뺏기'; if (t !== this._tg) { this._tg = t; this.app.ui.touch.querySelector('#tg').textContent = t; } } }
}
