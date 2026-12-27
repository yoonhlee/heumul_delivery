// 대회의 소리. 내 몸과 가까운 것은 크게, 나머지 열아홉은 뭉뚱그려 작게.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), R = (a, b) => a + (b - a) * Math.random();
const HIT = { giraffe: 'hit_porc', sloth: 'hit_porc', cake: 'hit_soft', fridge: 'hit_metal', fish: 'hit_wet', glass: 'hit_glass' };

export class RaceSound {
  constructor(snd) { this.s = snd; this.mode = 'home'; this.beltT = 0; this.gold = 0; }
  // 모습마다 음악과 관중의 크기 [음악, 음색, 관중]
  scene(m) { this.mode = m; this.s.band('music_race'); this.s.crowdOn = true; }
  off() { this.s.band(null); this.s.crowdOn = false; if (this.s.crowd) this.s.crowd.gain.setTargetAtTime(0, this.s.ctx.currentTime, 0.2); }
  say(c) { this.s.announce(c); }
  vo(k, e, o = {}) { const S = this.s; if (S.gate('rv' + e.p, 0.35) && S.gate('rvo', 0.07)) S.shot(k + (e.p & 1), { g: 0.6, r: R(0.94, 1.08) * (1 + ((e.p * 7) % 5 - 2) * 0.045), v: true, ...o }); }
  event(e, race, who) {
    const S = this.s, r = e.p !== undefined ? race.runners[e.p] : null, me = e.p === who || (r && r.human >= 0), a = S.at(e.pos || r?.pos), d = me ? 1 : cl(a.k * 0.62 - 0.12), p = me ? a.p * 0.3 : a.p; if (d <= 0.05) return;
    const sh = (n, g, o = {}) => S.shot(n, { g: g * d, p, ...o }), gate = (k, t) => S.gate(k + (me ? '!' : ''), t);
    switch (e.t) {
      case 'step': if (gate('st', me ? 0.09 : 0.07)) sh('step' + ((Math.random() * 4) | 0), me ? 0.36 : 0.2, { r: R(0.95, 1.12) }); break;
      case 'jump': if (gate('ju', 0.08)) sh('jump', 0.34, { r: R(0.98, 1.08) * (r?.parcel ? 0.88 : 1) }); break;
      case 'dive': if (gate('dv', 0.08)) { sh('r_dive', 0.6, { r: R(0.94, 1.08) }); if (me) this.vo('yay', e, { g: 0.28, r: 1.12 }); } break;
      case 'land': if (e.v > 2.5 && gate('la', 0.06)) sh('land', cl(e.v * 0.06, 0.1, 0.6), { r: R(0.94, 1.1) }); break;
      case 'boing': if (gate('bo', 0.1)) sh('boing', 0.7, { r: R(0.95, 1.1) }); break;
      case 'bump': if (gate('bu', 0.08)) sh('boing', 0.62, { r: R(1.2, 1.4) }); break;
      case 'knock': if (gate('kn', 0.07)) { sh('r_knock', 0.85, { r: R(0.92, 1.1) }); this.vo('oof', e, { g: 0.6 * d, p, d: 0.03 }); } break;
      case 'whack': if (gate('wh', 0.09)) sh(e.kind === 'hammer' ? 'r_squeak' : 'swinghit', 0.7, { r: R(0.95, 1.12) }); break;
      case 'flat': if (gate('fl', 0.1)) { sh('r_squeak', 0.95, { r: R(0.94, 1.02) }); sh('flat', 0.7, { d: 0.05 }); } break;
      case 'unflat': if (gate('uf', 0.1)) sh('unflat', 0.55, { r: R(0.95, 1.1) }); break;
      case 'tackle': case 'beaned': if (gate('ta', 0.08)) { sh('r_knock', 0.7, { r: R(1.1, 1.25) }); sh('splat', 0.4); } break;
      case 'bonk': if (gate('bk', 0.08)) { sh('bonk', 0.7, { r: R(0.94, 1.08) }); sh('splat', 0.36, { d: 0.08 }); this.vo('oof', e, { g: 0.5 * d, p }); } break;
      case 'crash': if (S.gate('cr', 0.05)) S.shot('r_door', { g: 0.85 * Math.max(d, 0.25), p, r: R(0.94, 1.08) }); break;
      case 'thud': { const n = HIT[race.item.id]; if (n && e.v > 2 && S.gate('th', 0.09)) S.shot(n, { g: cl(e.v * 0.05, 0.08, 0.55) * d, p, r: R(0.95, 1.12) }); break; }
      case 'flop': if (gate('fp', 0.12)) sh('flop', 0.36, { r: R(0.95, 1.1) }); break;
      case 'throw': if (gate('tw', 0.1)) sh('r_dive', 0.5, { r: 1.25 }); break;
      case 'drop': if (gate('dr', 0.1)) sh('pop', me ? 0.5 : 0.24, { r: R(0.86, 1) }); break;
      case 'pick': if (gate('pk', 0.1)) sh('grab', 0.55, { r: R(0.96, 1.08) }); break;
      case 'reach': if (!e.ok && me) sh('r_dive', 0.22, { r: 1.5 }); break;
      case 'steal': { const v = race.runners[e.from]?.human >= 0; if (v || me) S.shot('r_steal', { g: 0.8, r: v ? 0.8 : 1.05 }); else sh('r_steal', 0.4); break; }
      case 'dispense': sh('r_dispense', me ? 0.7 : 0.3, { r: me ? 1 : R(0.95, 1.08) }); break;
      case 'splash': sh('splash', me ? 0.7 : 0.42, { r: R(1.05, 1.3) }); if (me) { this.vo('scream', e, { g: 0.4, r: 1.1 }); S.shot('r_oooh', { g: 0.4, d: 0.15 }); } break;
      case 'dip': if (S.gate('di', 0.2)) sh('splash', 0.2, { r: 1.7 }); break;
      case 'back': sh('respawn', me ? 0.5 : 0.18); break;
      case 'cp': if (me) S.shot('pad' + Math.min(2, (e.i / 4) | 0), { g: 0.3 }); break;
      case 'finish': S.shot('doorbell', { g: me ? 0.8 : 0.32, r: me ? 1 : R(0.98, 1.05) }); S.shot('r_flutter', { g: me ? 0.7 : 0.3, d: 0.05 }); if (me) { S.shot('r_pass', { g: 0.8, d: 0.15 }); S.shot('r_cheer', { g: 0.75, d: 0.1 }); } else if (e.place === 1) S.shot('r_cheer', { g: 0.4, d: 0.1, r: 0.96 }); { const left = race.quota - e.place; if (left === 3 && race.quota > 4 && race.runners.some((q) => q.human >= 0 && !q.place)) S.shot('r_three', { g: 0.8, d: 0.35 }); } break;
      default:
    }
  }
  cue(n, o = {}) {
    const S = this.s; if (n === 'count') { S.shot('r_count', { g: 0.8 }); return; } if (n === 'go') { S.shot('r_go', { g: 0.95 }); S.shot('r_cheer', { g: 0.65, d: 0.12 }); return; }
    if (n === 'over') { S.shot('r_whistle', { g: 0.75 }); if (o.ok) S.shot('r_cheer', { g: 0.6, d: 0.7 }); else { S.shot('r_oooh', { g: 0.6, d: 0.5 }); if (o.mine) S.shot('r_out', { g: 0.7, d: 0.9 }); } return; }
    if (n === 'crown') { S.shot('fanfare', { g: 0.8, d: 0.2 }); S.shot('r_cheer', { g: 0.8, d: 0.35 }); S.shot('r_cheer', { g: 0.5, d: 2.3, r: 0.93 }); return; } if (n === 'stamp') { S.play('stamp', o); return; } if (n === 'whoosh') { S.shot('whoosh', { g: 0.6 }); S.shot('r_cheer', { g: 0.3, d: 0.5, r: 0.95 }); }
  }
  firework(t) { const S = this.s; S.shot('r_launch', { g: 0.22, p: R(-0.6, 0.6), r: R(0.9, 1.15) }); S.shot('r_boom', { g: 0.5, d: (t || 1) + 0.12, p: R(-0.6, 0.6), r: R(0.85, 1.12) }); }
  update(rdt, M) {
    const S = this.s, c = S.ctx, race = M.race; S.clock = (S.clock || 0) + rdt; S.slow = 0.5 + 0.5 * (M.slow ?? 1); S.sayT -= rdt; S.cam = M.view?.stage?.cam || S.cam; if (!c || c.state !== 'running') return; const t = c.currentTime, st = M.state;
    const V = { demo: [0.2, 1300, 0.08], intro: [0.28, 2600, 0.24], grid: [0.1, 900, 0.26], count: [0.06, 700, 0.2], race: [0.33, 9000, 0.17], over: [0.08, 1200, 0.3], result: [0.22, 2000, 0.2], crown: [0.27, 9000, 0.3] }[st] || [0.2, 1500, 0.1], talk = S.sayT > 0 ? 0.45 : 1; if (S.ducked) return;
    let near = 0, hot = 1; if (st === 'race' && race) { const who = race.runners[M.view.rig.who], L = race.course.length || 1; near = who?.L ? cl((who.L.s / L - 0.72) / 0.25) : 0; const left = race.quota - race.done.length; if (race.final ? near > 0 : left <= 3) hot = 1.06; }
    S.mus.gain.setTargetAtTime(V[0] * talk, t, 0.15); S.mlp.frequency.setTargetAtTime(V[1], t, 0.15); if (S.on?.music) S.on.music.s.playbackRate.setTargetAtTime(st === 'race' ? hot : 1, t, 0.5); S.crowd.gain.setTargetAtTime(V[2] + near * 0.24, t, 0.4); S.amb.gain.setTargetAtTime(st === 'race' ? 0.1 : 0.22, t, 0.4); S.str.gain.setTargetAtTime(0, t, 0.05);
  }
}
