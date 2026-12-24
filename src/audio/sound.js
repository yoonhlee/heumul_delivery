// 소리 담당. 파일은 전부 assets/sound/이름.mp3 이고, 같은 이름으로 덮어쓰면 그대로 바뀐다.
// (예: 진짜 비명을 녹음하면 scream0.mp3 = 1번 사람, scream1.mp3 = 2번 사람)
const one = ['equip', 'swish', 'netcatch', 'whirl', 'cinch', 'cupon', 'cupoff', 'plop', 'setdown', 'toss', 'trayding', 'untie', 'jump', 'land', 'grab', 'splat', 'stretch', 'pop', 'slap', 'hit_porc', 'hit_soft', 'hit_metal', 'hit_wet', 'hit_glass', 'crack', 'shatter', 'boing', 'flop', 'flopwind', 'creak', 'doorslam', 'gatewarn', 'gateslam', 'splash', 'lever', 'reeltick', 'lightsout', 'gold', 'print', 'tear', 'seal', 'doorbell', 'fanfare', 'dooropen', 'respawn', 'ui', 'bonk', 'birds', 'steady', 'topple', 'sea', 'music'];
const many = { bub: 3, strap: 2, pant: 2, step: 4, shard: 4, reel: 3, stamp: 3, pad: 3, gasp: 2, scream: 2, oof: 2, strain: 2, yay: 2, yeong: 2, cha: 2 };
const words = ['slightly', 'quite', 'vigorously', 'very', 'crazy', 'fragile', 'slippery', 'flopping', 'floaty', 'heavy', 'bouncy', 'giraffe', 'cake', 'sloth', 'fridge', 'fish', 'glass'];
export const SOUND_NAMES = [...one, ...Object.entries(many).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => k + i)), ...words.map((w) => 'say_' + w)];
const BASE = new URL('../../assets/sound/', import.meta.url).href;
// 되풀이하는 소리는 뒤에 같은 내용이 조금 더 붙어 있다. [시작, 길이]
const LOOP = { stretch: [0.08, 1.0], sea: [0.12, 20], music: [0.25, 60] };
// 맵마다 [음악, 음악 크기, 바깥 소리, 바깥 크기, 가끔 들리는 소리]
const PLACE = { hill: ['music', 1, 'sea', 1, 'birds'] };
const HIT = { giraffe: 'hit_porc', sloth: 'hit_porc', cake: 'hit_soft', fridge: 'hit_metal', fish: 'hit_wet', glass: 'hit_glass' };
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), R = (a, b) => a + (b - a) * Math.random(), any = (k) => k + ((Math.random() * many[k]) | 0);

const heft = (g) => cl((g.cargo?.law?.r || 1) ** -0.22, 0.72, 1.3);

export class Sound {
  constructor(place) { this.muted = false; this.raw = new Map(); this.buf = new Map(); this.ctx = null; this.slow = 1; this.mode = null; this.tick = 0; this.last = {}; this.duckV = 1; this.sayT = 0; this.log = null; this.birdT = 6; this.pos = { x: 0, y: 0, z: 0 }; this.place = PLACE[place] ? place : 'hill'; this.load(); }
  async load() {
    const OC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; if (!OC) return; const oc = new OC(1, 1, 44100), inl = globalThis.__SOUNDS;
    const order = ['ui', PLACE[this.place][0], PLACE[this.place][2], 'lever', 'reeltick', 'reel0', 'reel1', 'reel2', 'stamp0', 'stamp1', 'stamp2', ...SOUND_NAMES]; let i = 0; const seen = new Set();
    const job = async () => { while (i < order.length) { const n = order[i++]; if (seen.has(n)) continue; seen.add(n); try { let a; if (inl) { const s = atob(inl[n]); a = new Uint8Array(s.length); for (let j = 0; j < s.length; j++) a[j] = s.charCodeAt(j); a = a.buffer; } else { const r = await fetch(BASE + n + '.mp3'); if (!r.ok) continue; a = await r.arrayBuffer(); } const b = await new Promise((ok, no) => { const p = oc.decodeAudioData(a, ok, no); p?.catch?.(no); }); this.buf.set(n, b); if (LOOP[n]) this.loops(); } catch { /* 하나가 없어도 게임은 계속된다 */ } } };
    await Promise.all([job(), job(), job(), job()]); this.ready = true;
  }
  unlock() {
    if (!this.ctx) { const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return; let c; try { c = new AC({ latencyHint: 'interactive' }); } catch { return; } this.ctx = c;
      const g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
      this.lim = c.createDynamicsCompressor(); this.lim.threshold.value = -9; this.lim.knee.value = 6; this.lim.ratio.value = 12; this.lim.attack.value = 0.002; this.lim.release.value = 0.16; this.lim.connect(c.destination);
      this.master = g(this.muted ? 0 : 0.9, this.lim); this.fx = g(1, this.master); this.vo = g(1, this.master);
      this.mus = g(0, this.master); this.mlp = c.createBiquadFilter(); this.mlp.type = 'lowpass'; this.mlp.frequency.value = 900; this.mlp.Q.value = 0.5; this.mlp.connect(this.mus); this.amb = g(0, this.master); this.str = g(0, this.master); this.loops(); }
    if (this.ctx.state === 'suspended') this.ctx.resume?.().catch?.(() => {});
  }
  // 맵이 바뀌면 음악과 바깥 소리를 서로 겹치며 갈아 끼운다
  setMap(id) { if (!PLACE[id] || id === this.place) return; this.place = id; this.birdT = R(5, 10); this.loops(); }
  loops() {
    const c = this.ctx; if (!c) return; const P = PLACE[this.place], on = (this.on ||= {}), t = c.currentTime;
    for (const [slot, n, v, to] of [['music', P[0], P[1], this.mlp], ['amb', P[2], P[3], this.amb], ['stretch', 'stretch', 1, this.str]]) {
      const o = on[slot]; if (o?.n === n || !this.buf.get(n)) continue; if (o) { o.g.gain.setTargetAtTime(0, t, 0.22); o.s.stop(t + 1.6); }
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf.get(n); s.loop = true; s.loopStart = LOOP[n][0]; s.loopEnd = LOOP[n][0] + LOOP[n][1]; g.gain.value = o ? 0 : v; if (o) g.gain.setTargetAtTime(v, t + 0.15, 0.3); s.connect(g); g.connect(to); s.start(0, LOOP[n][0]); s.onended = () => { s.disconnect(); g.disconnect(); }; on[slot] = { n, s, g };
    }
  }
  // 이름, { 크기 g, 높이 r, 좌우 p, 늦게 d, 목소리 v }
  shot(n, o = {}) {
    const { g = 1, r = 1, p = 0, d = 0, v = false } = o; if (this.log) this.log.push([this.clock || 0, n, g, r * (v ? 1 : this.rate()), p, d]); const c = this.ctx, b = this.buf.get(n); if (!c || !b || c.state !== 'running' || g < 0.004) return null;
    const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = r * (v ? 1 : this.rate()); const q = c.createGain(); q.gain.value = g; s.connect(q); let e = q; if (p && c.createStereoPanner) { const k = c.createStereoPanner(); k.pan.value = cl(p, -0.8, 0.8); q.connect(k); e = k; } e.connect(v ? this.vo : this.fx); s.start(c.currentTime + d); return s;
  }
  rate() { return 0.62 + 0.38 * this.slow; }
  // 같은 소리가 너무 다닥다닥 나지 않게
  gate(k, gap) { const t = this.clock || 0; if (t - (this.last[k] ?? -9) < gap) return false; this.last[k] = t; return true; }
  at(p) { const c = this.cam; if (!c || !p) return { p: 0, k: 1 }; const e = c.matrixWorld.elements, dx = p.x - e[12], dy = p.y - e[13], dz = p.z - e[14], L = Math.hypot(dx, dy, dz) || 1; return { p: (dx * e[0] + dy * e[1] + dz * e[2]) / L * 0.7, k: cl(9 / Math.max(L, 5), 0.15, 1.15) }; }

  play(n, o = {}) {
    if (n === 'stamp') { this.shot('stamp' + o.i, { g: 0.95 }); if (o.rare) this.shot('shard' + (o.i + 1), { g: 0.35, r: 1.5 }); return; }
    if (n === 'print') { this.shot('print', { g: 0.4, r: R(0.95, 1.05) }); return; }
    if (n === 'seal') { this.shot('seal', { g: 0.95 }); return; }
    if (n === 'shard') { const a = this.at(o.p); if (this.gate('sh', 0.018)) this.shot(any('shard'), { g: 0.34 * a.k * cl(o.k ?? 1, 0.3, 1), r: R(0.85, 1.25), p: a.p }); return; }
    this.shot(n, { g: n === 'ui' ? 0.6 : 1, ...o });
  }
  event(e, g) {
    const S = this, pl = (i) => g.players.find((q) => q.idx === i)?.pos, vo = (k, i, o = {}) => { if (S.gate('vo' + i, 0.32)) S.shot(k + ((i || 0) % 2), { g: 0.7, r: R(0.97, 1.04), v: true, ...o }); }, a = S.at(e.pos || pl(e.p) || g.cargo?.parts?.length && g.cargo.center({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }));
    switch (e.t) {
      case 'ready': S.scene('ready'); break;
      case 'lever': S.shot('lever', { g: 0.9 }); S.spin = 1; S.spinT = 0.34; break;
      case 'reel': S.shot('reel' + e.i, { g: 0.85 }); if (e.i === 2) S.spin = 0; break;
      case 'reveal': S.spin = 0; S.scene('reveal'); if (e.combo.rare) { S.shot('lightsout', { g: 0.9 }); S.shot('gold', { g: 0.75, d: 0.52 }); } break;
      case 'go': S.scene('carry'); break;
      case 'step': S.shot(any('step'), { g: 0.46 * a.k * cl(0.5 + (e.v || 2) * 0.2, 0.4, 1.1), r: (e.p % 2 ? 0.9 : 1.04) * (e.foot ? 1.05 : 0.96) * R(0.95, 1.05), p: a.p }); break;
      case 'jump': S.shot('jump', { g: 0.32 * a.k, r: (e.carry ? 0.8 : 1) * (e.p % 2 ? 0.88 : 1) * R(0.96, 1.05), p: a.p }); break;
      case 'land': if (e.v > 1.2) S.shot('land', { g: cl(e.v * 0.075, 0.08, 0.6) * a.k, r: R(0.92, 1.08), p: a.p }); break;
      case 'getup': S.shot('jump', { g: 0.2 * a.k, r: 1.25, p: a.p }); break;
      case 'grab': S.shot('grab', { g: 0.5 * a.k, r: R(0.94, 1.08), p: a.p }); break;
      case 'release': if (e.why === 'slip') { S.shot('pop', { g: 0.95, p: a.p }); S.shot('slap', { g: 0.75, d: 0.17, p: a.p }); vo('oof', e.p, { d: 0.2 }); } else if (e.why !== 'end') S.shot('grab', { g: 0.2 * a.k, r: 0.72, p: a.p }); break;
      case 'hit': { const id = g.combo?.noun.id, k = cl((e.v - 0.5) / 7), n = HIT[id]; if (e.v > 0.8 && n && S.gate('hit', 0.07)) S.shot(n, { g: (0.12 + 0.8 * k) * a.k, r: R(0.93, 1.07) * (1.12 - 0.22 * k), p: a.p }); break; }
      case 'crack': S.shot('crack', { g: cl(0.5 + e.dmg * 0.014, 0.5, 0.95), r: R(0.94, 1.05), p: a.p }); if (S.gate('gasp', 1.1)) g.players.forEach((q, i) => S.shot('gasp' + (q.idx % 2), { g: 0.5, d: 0.09 + i * 0.045, r: R(0.96, 1.06), v: true })); break;
      case 'bounce': if (S.gate('bo', 0.12)) S.shot('boing', { g: cl(0.25 + e.v * 0.07, 0.25, 0.8) * a.k, r: cl(1.35 - e.v * 0.06, 0.75, 1.3) * R(0.95, 1.05), p: a.p }); break;
      case 'flopWind': S.shot('flopwind', { g: 0.55 * a.k }); break;
      case 'flop': S.shot('flop', { g: cl(0.4 + (e.v || 3) * 0.05, 0.4, 0.8) * a.k, r: R(0.9, 1.1), p: a.p }); break;
      case 'doorOpen': S.shot('creak', { g: 0.5 * a.k, p: a.p }); break;
      case 'doorSlam': S.shot('doorslam', { g: cl(0.25 + (e.v || 2) * 0.08, 0.25, 0.8) * a.k, r: R(0.95, 1.05), p: a.p }); break;
      case 'gateWarn': { const b = S.at({ x: 9, y: 9.2, z: -31.6 }); S.shot('gatewarn', { g: 0.35 * b.k, p: b.p }); break; }
      case 'gateOpen': S.shot('creak', { g: 0.3 * S.near(e, g), r: 0.8 }); break;
      case 'gateShut': S.shot('gateslam', { g: 0.45 * S.near(e, g) }); break;
      case 'gateHit': S.shot('gateslam', { g: 0.8, r: 1.1 }); break;
      case 'yo': S.shot((e.lone ? 'strain' : 'yeong') + (e.p % 2), { g: e.lone ? 0.4 : 0.62, r: R(0.98, 1.03), v: true }); break;
      case 'yoVain': S.shot('strain' + (e.p % 2), { g: 0.5, r: R(1.12, 1.2), v: true }); break;
      case 'cha': S.shot('cha' + (e.p % 2), { g: 0.72, r: R(0.98, 1.03), v: true }); S.shot('cha' + (e.q % 2), { g: 0.4, r: R(0.98, 1.03), d: 0.035, v: true }); S.shot('steady', { g: 0.45 + 0.2 * e.k, r: heft(g) * (0.94 + 0.12 * e.k) }); break;
      case 'phew': if (S.gate('ph', 1)) S.shot('pant' + (e.p % 2), { g: 0.5, r: 1.15, v: true }); break;
      case 'topple': S.shot('topple', { g: 0.7, r: heft(g) * R(0.96, 1.04) }); break;
      case 'heave': if (S.gate('hv' + e.p, 0.7)) S.shot('strain' + (e.p % 2), { g: 0.34, r: R(1.05, 1.2), v: true }); break;
      case 'bonk': case 'doorHit': S.shot('bonk', { g: 0.75, p: a.p }); S.shot('splat', { g: 0.45, d: 0.12, p: a.p }); vo('oof', e.p, { d: 0.02 }); break;
      case 'leave': S.shot('splat', { g: 0.4, p: a.p }); break;
      case 'playerFall': S.last['vo' + e.p] = -9; vo('scream', e.p, { g: 0.62 }); if (e.water) S.shot('splash', { g: 0.5, r: 1.2, d: 1.05 }); else S.shot('splat', { g: 0.6, d: 0.7 }); break;
      case 'respawn': S.shot('respawn', { g: 0.45 }); break;
      case 'pad': S.shot('pad0', { g: 0.6 }); break;
      case 'padTick': S.shot('pad' + e.k, { g: 0.6 }); break;
      case 'fail': S.scene(e.kind); if (e.kind === 'fall') g.players.forEach((q, i) => S.shot('scream' + (q.idx % 2), { g: 0.8, d: i * 0.07, r: R(0.98, 1.02), v: true })); if (e.kind === 'ascend') { g.players.forEach((q, i) => S.shot('scream' + (q.idx % 2), { g: 0.5, d: i * 0.09, r: 1.12, v: true })); S.shot('birds', { g: 0.8, d: 1.3 }); } if (e.kind === 'giveup') g.players.forEach((q, i) => S.shot('oof' + (q.idx % 2), { g: 0.6, r: 0.8, d: i * 0.12, v: true })); break;
      case 'shatter': S.shot('shatter', { g: 1 }); S.shot('birds', { g: 0.9, d: 1.35, v: true }); break;
      case 'splash': S.shot('splash', { g: 1 }); S.shot('birds', { g: 0.8, d: 2.1, v: true }); break;
      case 'success': S.scene('success'); S.shot('pad2', { g: 0.7 }); S.shot('dooropen', { g: 0.8, d: 0.05 }); S.shot('doorbell', { g: 0.75, d: 0.12 }); g.players.forEach((q, i) => S.shot('yay' + (q.idx % 2), { g: 0.5, d: 0.45 + i * 0.06, v: true })); S.shot('fanfare', { g: 0.8, d: 0.72 });  break;
      case 'receipt': S.scene('receipt'); break;
      // 배달 도구. 무거운 물건일수록 낮게 울린다
      case 'equip': S.shot('equip', { g: 0.55, d: 0.16 }); break;
      case 'cast': S.shot(e.tool === 'net' ? 'swish' : 'whirl', { g: e.tool === 'net' ? 0.6 * a.k : 0.7 * a.k, r: e.tool === 'net' ? R(0.94, 1.06) : 1.25, p: a.p }); break;
      case 'castMiss': if (e.tool === 'lasso') S.shot('slap', { g: 0.32 * a.k, r: 0.7, d: 0.1, p: a.p }); break;
      case 'hook': S.shot(e.tool === 'net' ? 'netcatch' : 'cinch', { g: 0.85 * a.k, r: heft(g) * R(0.96, 1.04), p: a.p }); break;
      case 'untie': S.shot('untie', { g: 0.7 * a.k, r: heft(g), p: a.p }); break;
      case 'cupOff': S.shot('cupoff', { g: 0.8 * a.k, r: (e.side > 0 ? 1 : 1.16) * R(0.95, 1.06), p: a.p }); break;
      case 'cupOn': S.shot('cupon', { g: 0.6 * a.k, r: (e.side > 0 ? 1 : 1.12) * R(0.95, 1.05), p: a.p }); break;
      case 'spent': S.last['vo' + e.p] = -9; vo('pant', e.p, { g: 0.7 }); break;
      case 'plop': S.shot('plop', { g: 0.75 * a.k, p: a.p }); break;
      case 'setDown': S.shot('setdown', { g: 0.7 * a.k, r: heft(g), p: a.p }); break;
      case 'toss': S.shot('toss', { g: 0.75 * a.k, r: heft(g) * R(0.95, 1.05), p: a.p }); break;
      case 'trayCatch': S.shot('trayding', { g: 0.7 * a.k, r: heft(g) * R(0.96, 1.04), p: a.p }); break;
      case 'bubble': { const n = Math.min(7, e.n || 1); for (let i = 0; i < n; i++) S.shot(any('bub'), { g: 0.5 * a.k * R(0.6, 1), r: R(0.88, 1.2), d: i * R(0.018, 0.05), p: a.p }); break; }
      case 'bubbleOut': S.shot('pop', { g: 0.5 * a.k, r: 0.8, p: a.p }); break;
      // 새 맵의 장애물: 멀리 있는 것은 들리지 않게, 다가갈수록 크게
      case 'windWarn': S.shot('gustwarn', { g: 0.75 * S.hz(g, 'wind') }); break;
      case 'windOn': S.shot('gust', { g: 0.85 * S.hz(g, 'wind'), r: 2.6 / Math.max(1.6, (e.dur || 2) + 0.7) }); break;
      case 'crossStart': if (/ball/.test(e.kind)) S.shot('snowball', { g: 0.9 * S.far(e.pos, g, 18), r: R(0.92, 1.04), p: a.p, d: Math.max(0, e.tin - 1.15) }); break;
      case 'crossNear': if (!/ball/.test(e.kind)) { const k = S.far(e.pos, g, 17); { S.shot('horn', { g: 0.5 * k, r: R(0.96, 1.04), p: a.p }); S.shot('scooter', { g: 0.7 * k, r: R(0.95, 1.08), p: a.p }); } } break;
      case 'crossHit': if (S.gate('xh', 0.25)) { S.shot('swinghit', { g: 0.85, r: /ball/.test(e.kind) ? 0.72 : 1.1, p: a.p }); if (/ball/.test(e.kind)) S.shot('splat', { g: 0.7, r: 0.8, p: a.p }); } break;
      case 'whoosh': S.shot('whoosh', { g: 0.6 * S.far(e.pos, g, 10), r: R(0.94, 1.06), p: a.p }); break;
      case 'swingHit': if (S.gate('sw', 0.25)) S.shot('swinghit', { g: 0.95, p: a.p }); break;
      case 'stompWarn': S.shot('stompwarn', { g: 0.6 * S.far(e.pos, g, 13), p: a.p }); break;
      case 'stomp': S.shot('stomp', { g: 0.95 * S.far(e.pos, g, 17), r: R(0.96, 1.04), p: a.p }); break;
      case 'pourWarn': S.shot('sandwarn', { g: 0.5 * S.far(e.pos, g, 12), p: a.p }); break;
      case 'pour': S.shot('sand', { g: 0.75 * S.far(e.pos, g, 14), r: 2.3 / Math.max(1.5, (e.dur || 1.6) + 0.6), p: a.p }); break;
      case 'crackle': if (S.gate('ck', 0.1)) S.shot('crackle', { g: 0.55, r: R(0.9, 1.15), p: a.p }); break;
      case 'crumble': S.shot('crumble', { g: 0.75, r: R(0.92, 1.08), p: a.p }); break;
      case 'stoneBack': S.shot('stoneback', { g: 0.4 * S.far(e.pos, g, 12), r: R(0.94, 1.08), p: a.p }); break;
      case 'spun': if (S.gate('sp', 0.6)) S.shot('spun', { g: 0.8, p: a.p }); break;
      case 'bell': S.shot('bell', { g: 0.6 }); break;
      case 'rideGo': S.shot('ride', { g: 0.5, r: e.kind === 'lift' ? 1.12 : 0.9 }); S.shot('clunk', { g: 0.5 }); break;
      case 'rideStop': S.shot('clunk', { g: 0.6, r: 0.92 }); S.shot('bell', { g: 0.25, r: 1.2 }); break;
      case 'flat': S.shot('flat', { g: 0.95, p: a.p }); vo('oof', e.p, { d: 0.05, r: 1.3 }); break;
      case 'unflat': S.shot('unflat', { g: 0.7, r: R(0.95, 1.1), p: a.p }); break;
      case 'rescue': S.shot('rescue', { g: 0.7 }); break;
      default:
    }
  }
  far(pos, g, r) { let d = 99; for (const p of g.players) if (p.state !== 'gone' && pos) d = Math.min(d, Math.hypot(p.pos.x - pos.x, (p.pos.y - pos.y) * 0.6, p.pos.z - pos.z)); return cl(1.35 * (1 - d / r)); }
  hz(g, k) { const h = g[k], p = g.players[0]?.pos; if (!h || !p) return 1; const u = h.F.uv(p.x, p.z)[0]; return cl(1 - Math.max(0, -u, u - h.c.len) / 13); }
  near(e, g) { const p = g.players[0]?.pos; return p ? cl(1.25 - Math.hypot(p.x - 9, p.z + 31.6) / 16) : 0; }

  // 장면에 따라 음악을 조절한다. 떨어질 때와 박살 났을 때는 뚝 끊는다
  scene(s) { this.mode = s; if (this.log) this.log.push([this.clock || 0, '#' + s]); const cut = s === 'fall' || s === 'break' || s === 'ascend'; if (cut && this.ctx) { const t = this.ctx.currentTime; this.mus.gain.cancelScheduledValues(t); this.mus.gain.setTargetAtTime(0, t, 0.012); } }
  music(m) { this.scene(m === 'title' ? 'title' : 'ready'); }
  duck(v) { this.duckV = v ? 0.25 : 1; if (this.ctx && v) { const t = this.ctx.currentTime; this.str.gain.setTargetAtTime(0, t, 0.02); this.mus.gain.setTargetAtTime(0.12, t, 0.1); } }
  toggle() { this.muted = !this.muted; if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02); if (this.muted) try { speechSynthesis.cancel(); } catch { /* */ } }
  update(dt, game, world, slow) {
    this.clock = (this.clock || 0) + dt; this.slow = slow; this.cam = world?.stage?.cam || this.cam; const c = this.ctx; this.sayT -= dt;
    // 릴 도는 소리: 뒤로 갈수록 느려진다
    if (this.spin) { this.spinT -= dt; if (this.spinT <= 0) { const k = cl((game.phaseT || 0) / 2.6); this.spinT = 0.045 + 0.075 * k * k; this.shot('reeltick', { g: 0.3, r: R(0.94, 1.06) * (1 - 0.15 * k) }); } }
    if (game.phase === 'carry' && this.mode === 'carry') for (const c of world?.chars || []) { const tl = c.tool, p = game.players.find((q) => q.idx === c.idx); if (!tl || !p) continue; const a = this.at(p.pos);
      if (tl.spinning > 0.3) { const n = Math.floor(tl.spinA / 6.2832); if (n !== c._wn) { c._wn = n; this.shot('whirl', { g: 0.34 * a.k * tl.spinning, r: 0.92 + 0.3 * tl.spinning, p: a.p }); } }
      if (p.tool?.id === 'strap' && p.grips) { const f = Math.floor(p.stepPhase); if (f !== c._sf) { c._sf = f; if (p.wish > 0.2 && this.gate('sc' + c.idx, 0.42)) this.shot('strap' + (f & 1), { g: 0.34 * a.k, r: heft(game) * R(0.92, 1.08), p: a.p }); } if (p.tool.sta < 0.3 && this.gate('pn' + c.idx, 1.5)) this.shot('pant' + (c.idx % 2), { g: 0.4, r: R(0.95, 1.06), v: true }); } }
    let st = 0; { const m = game.phase === 'carry' && this.mode !== 'title' && game.holders ? game.tt.m : 0; if (m > 0.34) st = 0.22 + 0.62 * (m - 0.34) / 0.66; } /* 기울수록 삐걱거린다 */ if (game.phase === 'carry' && this.mode !== 'title') for (const p of game.players) { if (p.grips) st = Math.max(st, p.stretch); const w = p.grips && p.stretch > 0.72; if (w && !p._str && this.gate('st' + p.idx, 2.2)) this.shot('strain' + (p.idx % 2), { g: 0.42, r: R(0.95, 1.08), v: true }); p._str = w; }
    if (game.phase === 'carry' && this.mode === 'carry') { this.birdT -= dt; if (this.birdT < 0) { this.birdT = R(11, 24); const n = PLACE[this.place][4]; if (n) this.shot(n, { g: R(0.1, 0.2), r: R(0.9, 1.1), p: R(-0.7, 0.7) }); } }
    if (!c || c.state !== 'running') return; const t = c.currentTime, inside = game.phase === 'ready' || game.phase === 'spin' || game.phase === 'reveal';
    const M = { title: [0.3, 2400], ready: [0.34, 700], reveal: [0.12, 500], carry: [0.31, 9000], receipt: [0.24, 1500], success: [0.0, 9000], giveup: [0.05, 500], fall: [0, 9000], break: [0, 9000], ascend: [0, 9000] }[this.mode] || [0.3, 2000]; const talk = this.sayT > 0 ? 0.42 : 1;
    this.mus.gain.setTargetAtTime(M[0] * talk, t, this.mode === 'carry' ? 0.25 : 0.12); this.mlp.frequency.setTargetAtTime(M[1], t, 0.18); if (this.on?.music) this.on.music.s.playbackRate.setTargetAtTime(game.phase === 'carry' && game.hp < 35 ? 1.07 : 1, t, 0.4);
    const e = this.cam?.matrixWorld.elements, br = e ? cl(1 - Math.abs(e[12] - 28) / 22) : 0; this.amb.gain.setTargetAtTime(inside ? 0.05 : this.place === 'hill' ? 0.16 + 0.34 * br : 0.36, t, 0.4);
    // 고무 팔: 늘어날수록 높고 크게
    const s = cl((st - 0.22) / 0.78, 0, 1.15); this.str.gain.setTargetAtTime(s > 0 ? 0.04 + 0.42 * s * s : 0, t, 0.035); if (this.on?.stretch) this.on.stretch.s.playbackRate.setTargetAtTime(0.75 + 1.25 * s, t, 0.04);
  }
  // 물건 이름을 엄숙하게 부른다. 기기에 한국어 음성이 있으면 그걸 쓰고, 없으면 파일로
  announce(c) {
    if (this.log) this.log.push([this.clock || 0, 'say:' + c.name]); if (this.muted) return; this.sayT = 2.6; const f = [c.adv, c.adj, c.noun]; let v = null; try { v = speechSynthesis.getVoices().filter((x) => /^ko/i.test(x.lang)).sort((a, b) => /google|natural|yuna|siri/i.test(b.name) - /google|natural|yuna|siri/i.test(a.name))[0]; } catch { /* */ }
    if (v && !globalThis.__OWN_VOICE) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(f.map((w) => w.ko).join(', ') + '.'); u.voice = v; u.lang = v.lang; u.rate = 0.88; u.pitch = 0.35; u.volume = 1; speechSynthesis.speak(u); return; } catch { /* */ } }
    let d = 0; for (const w of f) { const b = this.buf.get('say_' + w.id); if (!b) continue; this.shot('say_' + w.id, { g: 0.85, d, v: true }); d += Math.max(0.35, b.duration - 0.86); }
  }
}
