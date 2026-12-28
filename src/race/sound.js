// 산동네 배달의 소리. 내 몸과 가까운 것은 크게, 나머지 열아홉은 뭉뚱그려 작게.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), R = (a, b) => a + (b - a) * Math.random();

export class RaceSound {
  constructor(snd) { this.s = snd; this.mode = 'home'; this.beltT = 0; this.gold = 0; }
  // 모습마다 음악과 관중의 크기 [음악, 음색, 관중]
  scene(m) { this.mode = m; this.s.band('music_town'); this.s.crowdOn = true; }
  off() { this.s.band(null); this.s.crowdOn = false; if (this.s.crowd) this.s.crowd.gain.setTargetAtTime(0, this.s.ctx.currentTime, 0.2); }
  say(c) { this.s.announce(c); }
  vo(k, e, o = {}) { const S = this.s; if (S.gate('rv' + e.p, 0.35) && S.gate('rvo', 0.07)) S.shot(k + (e.p & 1), { g: 0.6, r: R(0.94, 1.08) * (1 + ((e.p * 7) % 5 - 2) * 0.045), v: true, ...o }); }
  event(e, race, who) {
    const S = this.s, r = e.p !== undefined ? race.runners[e.p] : null, me = e.p === who || (r && r.human >= 0), a = S.at(e.pos || r?.pos), d = me ? 1 : cl(a.k * 0.62 - 0.12), p = me ? a.p * 0.3 : a.p; if (d <= 0.05) return;
    const sh = (n, g, o = {}) => S.shot(n, { g: g * d, p, ...o }), gate = (k, t) => S.gate(k + (me ? '!' : ''), t);
    switch (e.t) {
      case 'step': if (gate('st', me ? 0.09 : 0.07)) sh('step' + ((Math.random() * 4) | 0), me ? 0.36 : 0.2, { r: R(0.95, 1.12) * (r.word.adj === 'heavy' ? 0.8 : 1) }); break;
      case 'jump': if (gate('ju', 0.08)) sh('jump', 0.34, { r: R(0.98, 1.08) * (r.word.adj === 'heavy' ? 0.8 : r.word.adj === 'floaty' ? 1.16 : 0.95) }); break;
      case 'climb': if (gate('cl', 0.2)) sh('grab', 0.4, { r: R(1.1, 1.25) }); break;
      case 'melt': if (gate('ml', 0.12)) { sh('splat', me ? 0.5 : 0.3, { r: R(1.15, 1.3) }); if (e.air && me) sh('r_dive', 0.3, { r: 0.9 }); } break;
      case 'rise': if (gate('ri', 0.12)) sh('unflat', me ? 0.36 : 0.18, { r: R(1.25, 1.4) }); break;
      case 'land': if (e.v > 2.5 && gate('la', 0.06)) sh('land', cl(e.v * 0.06, 0.1, 0.6), { r: R(0.94, 1.1) * (r.word.adj === 'heavy' ? 0.76 : 1) }); break;
      case 'boing': if (gate('bo', 0.1)) sh('boing', me ? 0.6 : 0.4, { r: R(0.95, 1.1) }); break;
      case 'bump': if (gate('bu', 0.08)) sh('boing', 0.62, { r: R(1.2, 1.4) }); break;
      case 'knock': if (gate('kn', 0.07)) { sh('r_knock', 0.8, { r: R(0.92, 1.1) }); this.vo('oof', e, { g: 0.55 * d, p, d: 0.03 }); } break;
      case 'splat': if (gate('sp', 0.09)) sh('splat', me ? 0.75 : 0.45, { r: R(0.85, 1.0) }); break;
      case 'whack': if (gate('wh', 0.09)) sh('swinghit', 0.7, { r: R(0.95, 1.12) }); break;
      case 'smash': if (S.gate('sm', 0.07)) S.shot(e.kind === 'melon' ? 'w_melon' : 'w_pot', { g: 0.8 * Math.max(d, 0.2), p, r: R(0.92, 1.1) }); break;
      case 'flat': if (gate('fl', 0.1)) { sh('r_squeak', 0.7, { r: R(0.94, 1.02) }); sh('flat', 0.7, { d: 0.05 }); } break;
      case 'unflat': if (gate('uf', 0.1)) sh('unflat', 0.55, { r: R(0.95, 1.1) }); break;
      case 'bonk': if (gate('bk', 0.08)) { sh('bonk', 0.7, { r: R(0.94, 1.08) }); this.vo('oof', e, { g: 0.45 * d, p }); } break;
      case 'crash': if (S.gate('cr', 0.05)) S.shot('r_door', { g: 0.75 * Math.max(d, 0.25), p, r: R(0.94, 1.08) }); break;
      case 'cloth': if (gate('ct', 0.2)) sh('r_flutter', 0.4, { r: R(0.95, 1.1) }); break;
      case 'flop': if (gate('fp', 0.12)) sh('flop', 0.36, { r: R(0.95, 1.1) }); break;
      case 'slapped': if (gate('sl', 0.1)) sh('flop', 0.6, { r: R(1.1, 1.25) }); break;
      case 'shoved': if (gate('sv', 0.1)) sh('r_knock', 0.45, { r: 1.2 }); break;
      case 'shatter': if (gate('sr', 0.15)) { sh('hit_glass', 0.9, { r: R(0.94, 1.05) }); sh('hit_porc', 0.6, { d: 0.04, r: 1.15 }); } break;
      case 'mend': if (me) sh('pop', 0.5, { r: 1.2 }); break;
      /* 말딱지: 줍기는 종이 소리, 던지기는 휙, 붙기는 딱! */
      case 'take': if (gate('tk', 0.07)) { sh('paper', me ? 0.6 : 0.22, { r: R(0.95, 1.12) }); if (me) S.shot('pad0', { g: 0.22, r: 1.15 }); } break;
      case 'fling': if (gate('tw', 0.08)) sh('whoosh', me ? 0.55 : 0.32, { r: R(1.35, 1.6) }); break;
      case 'stuck': if (gate('sk', 0.07)) { sh('ddak', me || (e.by >= 0 && race.runners[e.by].human >= 0) ? 0.95 : 0.4, { r: R(0.96, 1.05) * [1, 1, 0.94, 0.86][e.lv] }); if (me && e.how === 'throw') this.vo('oof', e, { g: 0.45 }); if (e.how === 'stamp') sh('stamp1', me ? 0.8 : 0.3); if (e.by >= 0 && race.runners[e.by].human >= 0) S.shot('pad1', { g: 0.32 }); } break;
      case 'jolt': if (gate('jo', 0.1)) { const a = e.adj, g = me ? 0.75 : 0.4; if (a === 'heavy') { sh('w_press', g, { r: 1.15 }); sh('flat', g * 0.7, { d: 0.04 }); } else if (a === 'floaty') sh('w_float', g, { d: 0.04, r: R(0.96, 1.05) }); else if (a === 'slippery') sh('r_squeak', g, { d: 0.03, r: 0.86 }); else if (a === 'flopping') for (let i = 0; i < 3; i++) sh('flop', g * (1 - i * 0.18), { d: 0.05 + i * 0.24, r: R(0.95, 1.12) }); else if (a === 'bouncy') for (let i = 0; i < 3; i++) sh('boing', g * (0.8 - i * 0.16), { d: 0.03 + i * 0.3, r: 1.1 + i * 0.12 }); } break;
      case 'hook': if (gate('hk', 0.08)) { sh('w_hook', me ? 0.7 : 0.3, { r: R(0.95, 1.07) }); sh('w_zip', me ? 0.6 : 0.2, { d: 0.06, r: R(0.94, 1.06) }); } break;
      case 'unhook': if (gate('uh', 0.08) && e.why !== 'snap') { sh('w_hook', me ? 0.35 : 0.14, { r: 1.25 }); if (e.why === 'hop') sh('jump', 0.3); } break;
      case 'snap': if (S.gate('sn', 0.1)) S.shot('w_snap', { g: 0.8 * Math.max(d, 0.3), p }); break;
      case 'tied': sh('grab', 0.25, { r: 0.8 }); break;
      case 'thud': if (S.gate('th', 0.06)) S.shot('w_press', { g: 0.55 * a.k * a.k, p: a.p, r: R(0.94, 1.05) }); break;
      case 'clang': if (gate('cg', 0.15)) sh('w_clang', me ? 0.8 : 0.45, { r: R(0.96, 1.04) }); break;
      case 'burst': if (S.gate('sm', 0.07)) S.shot('w_melon', { g: 0.5 * a.k, p: a.p, r: R(0.9, 1.05) }); break;
      case 'hop': if (S.gate('hp', 0.07)) S.shot('land', { g: 0.5 * a.k * a.k, p: a.p, r: R(0.62, 0.72) }); break;
      case 'peel': if (e.why !== 'time' && gate('pe', 0.08)) sh('rip', me ? 0.6 : 0.3, { r: R(0.95, 1.1) }); break;
      case 'dodge': if (me || race.runners[e.by]?.human >= 0) S.shot('pad2', { g: 0.35 }); break;
      case 'reach': if (!e.ok && me) sh('r_dive', 0.2, { r: 1.5 }); break;
      case 'wrong': if (me) { S.shot('ddak', { g: 0.6, r: 0.7 }); S.shot('r_squeak', { g: 0.5, r: 0.8, d: 0.06 }); } else sh('ddak', 0.3, { r: 0.7 }); break;
      case 'gust': if (me && S.gate('gu', 1.2)) S.shot('whoosh', { g: 0.35, r: 0.7 }); break;
      case 'splash': sh('land', me ? 0.7 : 0.35, { r: 0.7 }); if (me) { this.vo('scream', e, { g: 0.32, r: 1.1 }); S.shot('r_oooh', { g: 0.3, d: 0.15 }); } break;
      case 'back': sh('respawn', me ? 0.5 : 0.18); break;
      case 'cp': if (me) S.shot('pad' + Math.min(2, (e.i / 4) | 0), { g: 0.3 }); break;
      case 'finish': S.shot('doorbell', { g: me ? 0.85 : 0.34, r: me ? 1 : R(0.98, 1.05) }); if (me) { S.shot('stamp2', { g: 0.7, d: 0.05 }); S.shot('r_pass', { g: 0.8, d: 0.2 }); S.shot('r_cheer', { g: 0.6, d: 0.15 }); } else if (e.place === 1) S.shot('r_cheer', { g: 0.35, d: 0.1, r: 0.96 }); if (e.left === 3 && race.quota > 4 && race.runners.some((q) => q.human >= 0 && !q.place)) S.shot('r_three', { g: 0.8, d: 0.35 }); break;
      default:
    }
  }
  cue(n, o = {}) {
    const S = this.s; if (n === 'count') { S.shot('r_count', { g: 0.8 }); return; } if (n === 'go') { S.shot('r_go', { g: 0.95 }); S.shot('r_cheer', { g: 0.65, d: 0.12 }); return; }
    if (n === 'over') { S.shot('r_whistle', { g: 0.75 }); if (o.ok) S.shot('r_cheer', { g: 0.6, d: 0.7 }); else { S.shot('r_oooh', { g: 0.6, d: 0.5 }); if (o.mine) S.shot('r_out', { g: 0.7, d: 0.9 }); } return; }
    if (n === 'crown') { S.shot('fanfare', { g: 0.8, d: 0.2 }); S.shot('r_cheer', { g: 0.8, d: 0.35 }); S.shot('r_cheer', { g: 0.5, d: 2.3, r: 0.93 }); return; } if (n === 'stamp') { S.play('stamp', o); return; } if (n === 'tick') { if (S.gate('tick', 0.05)) S.shot('ddak', { g: o.ok ? 0.45 : 0.28, r: o.ok ? R(0.98, 1.06) : 0.78 }); return; } if (n === 'whoosh') { S.shot('whoosh', { g: 0.6 }); S.shot('r_cheer', { g: 0.3, d: 0.5, r: 0.95 }); }
  }
  firework(t) { const S = this.s; S.shot('r_launch', { g: 0.22, p: R(-0.6, 0.6), r: R(0.9, 1.15) }); S.shot('r_boom', { g: 0.5, d: (t || 1) + 0.12, p: R(-0.6, 0.6), r: R(0.85, 1.12) }); }
  update(rdt, M) {
    const S = this.s, c = S.ctx, race = M.race; S.clock = (S.clock || 0) + rdt; S.slow = 0.5 + 0.5 * (M.slow ?? 1); S.sayT -= rdt; S.cam = M.view?.stage?.cam || S.cam; if (!c || c.state !== 'running') return; const t = c.currentTime, st = M.state;
    const V = { demo: [0.2, 1300, 0.08], intro: [0.28, 2600, 0.24], grid: [0.1, 900, 0.26], count: [0.06, 700, 0.2], race: [0.33, 9000, 0.17], over: [0.08, 1200, 0.3], result: [0.22, 2000, 0.2], crown: [0.27, 9000, 0.3] }[st] || [0.2, 1500, 0.1], talk = S.sayT > 0 ? 0.45 : 1; if (S.ducked) return;
    let near = 0, hot = 1; if (st === 'race' && race) { const who = race.runners[M.view.rig.who], L = race.course.length || 1; near = who?.L ? cl((who.L.s / L - 0.72) / 0.25) : 0; const left = race.quota - race.done.length; if (race.final ? near > 0 : left <= 3) hot = 1.06; }
    S.mus.gain.setTargetAtTime(V[0] * talk, t, 0.15); S.mlp.frequency.setTargetAtTime(V[1], t, 0.15); if (S.on?.music) S.on.music.s.playbackRate.setTargetAtTime(st === 'race' ? hot : 1, t, 0.5); S.crowd.gain.setTargetAtTime(V[2] + near * 0.24, t, 0.4); S.amb.gain.setTargetAtTime(st === 'race' ? 0.1 : 0.22, t, 0.4); S.str.gain.setTargetAtTime(0, t, 0.05);
  }
}
