// 지붕길의 구간들. 좌표는 구간 들머리의 바닥 가운데가 원점, +z가 앞.
// 하나하나를 세 단어로 설명할 수 있어야 하고, 어떤 낱말에게는 지름길이고 어떤 낱말에게는 고역이어야 한다.
import { box, cyl, cap, ball } from './shapes.js';
import { Quaternion, Vector3, clamp } from '../../sim/mathx.js';
import { ADJ } from './item.js';
import { DEP } from './land.js';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), TAU = Math.PI * 2, _q = new Quaternion();
const qx = (a) => new Quaternion().setFromAxisAngle(X, a), qz = (a) => new Quaternion().setFromAxisAngle(Z, a), qy = (a) => new Quaternion().setFromAxisAngle(Y, a);
const turnBy = (o, ax, a) => { o.q.multiply(_q.setFromAxisAngle(ax, a)); };
const frac = (x) => x - Math.floor(x), ease = (x) => x * x * (3 - 2 * x);
export const PAR = 0.62, PT = 0.26; // 옥상 난간의 높이와 두께
// 지붕 하나: 골목 바닥까지 꽉 찬 집이라 옆으로 떨어지면 벽을 타고 골목으로 미끄러진다
const roof = (s, x, y, z, w, l, o = {}) => s.floor(x, y, z, w, l, { h: DEP + 1.6, ry: o.ry, look: { roof: 1, ...o } });
// 양옆 난간. e: 어느 쪽(-1, 1), 없으면 둘 다
const wall = (s, x, y, z, l, ry = 0, o = {}) => s.add({ kind: 'rail', p: [x, y + PAR / 2, z], ry, look: { l, h: PAR, t: PT, ...o }, parts: [{ s: box(PT, PAR, l), role: 'solid' }] });
const rails = (s, z0, z1, w, o = {}) => { for (const e of o.e ? [o.e] : [-1, 1]) wall(s, e * (w / 2 - PT / 2), o.y || 0, (z0 + z1) / 2, z1 - z0); };
// 딱지 줄: 낱말은 다음 구간에 쓸모 있는 것과 골탕 먹일 것을 섞는다
const tiles = (s, list) => { s.tiles = [...(s.tiles || []), ...list.map(([x, z, adj, along]) => ({ x, z, adj, along, on: true, t: 0 }))]; };

export const SEG = {
  // 출발: 택배 영업소 옥상. 신호가 울리면 차단기가 올라간다
  start(s) {
    s.L = 19; s.W = 16; roof(s, 0, 0, 9.5, 16, 19, { pat: 'start' }); rails(s, 0, 19, 16);
    s.add({ kind: 'wall', p: [0, 1.5, 0.2], look: { w: 16, h: 3.0, l: 0.6, pat: 'back' }, parts: [{ s: box(16, 3.0, 0.6), role: 'solid' }] });
    for (const e of [-1, 1]) s.add({ kind: 'gate', p: [e * 7.35, 0.95, 14.8], look: { e, l: 7.2 }, parts: [{ s: cap(0.13, 7.0), p: [-e * 3.62, 0, 0], q: qz(Math.PI / 2), role: 'solid' }], st: { k: 0 }, step(b, r, dt) { if (r.phase === 'go' && b.st.k < 1) b.st.k = Math.min(1, b.st.k + dt * 3.2); }, place(o, b) { const k = ease(b.st.k); turnBy(o, Z, -e * k * 1.42); o.p.y += k * 0.1; } });
    s.slots = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) s.slots.push([(c - 2) * 2.7 + (r % 2 ? 0.6 : -0.6), 12.6 - r * 2.5]);
  },
  // 이음 지붕: 여기를 지나면 떨어져도 여기서 다시 시작한다. 바닥에 말딱지가 네 장 깔려 있다
  pad(s, o, R) {
    s.L = 11.5; s.turn = o.turn || 0; const c = s.L / 2; s.W = 12; s.cp = { z: 3.0 }; s.course.cps.push(s); s.dy = -(o.drop || 0); s.last = !!o.last;
    s.seal = (wi, wo, ni, no) => { // wi·wo: 들머리와 날머리 폭, ni·no: 이웃 구간 입구의 폭
      const t = s.turn, D = Math.max(wi, wo) / 2 * Math.tan(Math.abs(t) / 2) + 0.05, S = Math.sin(t), K = Math.cos(t), out = (x, z) => [x * K + z * S, c - x * S + z * K], y1 = s.dy; s.W = Math.min(wi, wo); s.hwL = Math.max(wi, wo) / 2; s.edge = c + D;
      roof(s, 0, 0, (c + D) / 2, wi, c + D, { stair: 1 }); { const [x, z] = out(0, (c - D) / 2); roof(s, x, y1 - 0.006, z, wo, c + D, { ry: t, ledge: 1 }); }
      const bar = (a, b, y) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.5) return; wall(s, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, l + 0.1, Math.atan2(dx, dz)); };
      for (const e of [-1, 1]) { const g = e * Math.sign(t) >= 0 ? 1 : -1, x0 = e * (wi / 2 - PT / 2), x1 = e * (wo / 2 - PT / 2); bar([x0, 0], [x0, c + (g < 0 ? D : -D)], 0); bar(out(x1, g < 0 ? -D : D), out(x1, c), y1); if (g > 0 && s.dy < -0.3) bar([x0, c - D], [x0, c + D * 0.2], 0);
        if (wo - no > 1) { const a = out(e * (no / 2), c - PT / 2), b = out(e * (wo / 2), c - PT / 2); bar(a, b, y1); } if (wi - ni > 1) bar([e * ni / 2, PT / 2], [e * wi / 2, PT / 2], 0); }
      // 딱지 네 장: 낮은 쪽 지붕에 나란히
      const nx = s.course.segs[s.i + 1], want = nx?.want || [], pool = ADJ.filter((a) => !want.includes(a)), pick = (l) => l.splice(Math.floor(R() * l.length), 1)[0], need = s.last ? [...new Set(nx?.orders || [])] : [], list = need.length ? [] : [want[Math.floor(R() * want.length)] ?? pick(pool), pick(pool), pick(pool), want[Math.floor(R() * want.length)] ?? pick(pool)]; if (need.length) { while (list.length < 5) list.push(need[list.length % need.length]); } for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      const w = Math.min(wo, no + 1.2) - 2.6, m = list.length; const d = Math.min(c - 1.7, D + 1.9); tiles(s, list.map((a, i) => [...out((i / (m - 1) - 0.5) * w, d), a, c + d]));
    };
    s.rise = (z) => (z > (s.edge ?? c) ? s.dy : 0);
  },
  // 1. 지붕 건너뛰기: 골목을 사이에 둔 지붕들. 둥둥 뜨면 하나씩 건너뛴다
  roofs(s, o, R) {
    s.want = ['floaty', 'bouncy']; s.W = 13; const st = o.dy ?? -0.6; let z = 3.2, y = 0; const m = s.m; roof(s, 0, 0, 1.6, 13, 3.2); s.hop = [];
    const rows = [[2.7, [[-3.6 * m, 5.6, 6.2, 0.35], [3.3 * m, 5.8, 7.6, -0.2]]], [2.9, [[0.4 * m, 7.2, 5.6, 0]]], [3.0, [[3.9 * m, 5.0, 6.8, 0.1], [-3.2 * m, 6.0, 5.0, -0.35]]], [2.8, [[0, 11.5, 5.2, 0]]]];
    s.steps = [[0, 0]]; rows.forEach(([gap, L]) => { z += gap; y += st; let far = 0; for (const [x, w, l, dy] of L) { roof(s, x, y + dy, z + l / 2, w, l, { solo: 1 }); far = Math.max(far, l); s.hop.push([x, z + l / 2, w, l, y + dy]); } s.steps.push([z - gap / 2, y]); z += Math.min(...L.map((q) => q[2])); void far; });
    z += 2.8; y += st; s.steps.push([z - 1.4, y]); roof(s, 0, y, z + 1.6, 13, 3.2); s.L = z + 3.2; s.dy = y; s.rise = (q) => { let h = 0; for (const [a, b] of s.steps) if (q > a) h = b; return h; }; void R;
  },
  // 2. 택배 상자벽: 빈 상자로 쌓은 칸만 무너진다. 무거우면 아무 데나 뚫는다
  boxes(s, o, R) {
    s.want = ['heavy']; const n = 5, w = 3, H = 3, rows = o.rows || [3, 2, 2]; s.L = rows.length * 9 + 4; s.W = n * w; roof(s, 0, 0, s.L / 2, s.W, s.L); rails(s, 0, s.L, s.W); s.rows = [];
    rows.forEach((fakes, r) => {
      const z = 8 + r * 9, idx = [...Array(n).keys()], F = []; while (F.length < fakes) F.push(idx.splice(Math.floor(R() * idx.length), 1)[0]);
      for (let i = 0; i <= n; i++) s.add({ kind: 'post', p: [(i - n / 2) * w, H / 2 + 0.05, z], look: { h: H + 0.1, r: 0.14 }, parts: [{ s: box(0.3, H + 0.1, 0.5), role: 'solid' }] });
      const row = { z, doors: [] }; for (let i = 0; i < n; i++) { const x = (i - n / 2 + 0.5) * w, fake = F.includes(i); const b = s.add({ kind: 'stack', p: [x, H / 2, z], look: { w: w - 0.42, h: H, l: 0.86, fake, seed: Math.floor(R() * 1e6) }, st: { fake, broken: false }, parts: [{ s: box(w - 0.4, H, 0.86), role: 'solid' }] }); row.doors.push({ x, fake, b }); } s.rows.push(row);
    });
    // 미리 칸 하나를 점찍고 달린다. 막히면(bumped) 뚫린 곳이나 다른 칸으로 간다. 앞사람이 뚫은 칸을 따라가는 이는 일부뿐
    s.guide = (bot, L) => {
      const r = s.rows.find((q) => q.z > L.z - 0.9); if (!r) return null; const k = s.i * 10 + s.rows.indexOf(r), M = bot.mem, D = r.doors, no = (M['n' + k] ||= []); let c = M['d' + k]; if (bot.r.it.brk > 5) return [D.reduce((a, q) => (Math.abs(q.x - L.x) < Math.abs(a - L.x) ? q.x : a), 99), r.z + 2.5];
      const open = () => { let b = -1, best = 1e9; D.forEach((q, i) => { const e = Math.abs(q.x - L.x); if (q.b.dead && e < best) { best = e; b = i; } }); return [b, best]; };
      /* 살살 밀어 봐도 꿈쩍 않는 칸도 막힌 칸이다 */ if (c !== undefined && (bot.bumped === D[c].b.id || (bot.stuck > 1.6 && r.z - L.z < 1.5 && !D[c].b.dead && Math.abs(L.x - D[c].x) < 1.3))) { if (!no.includes(c)) no.push(c); bot.bumped = -1; bot.stuck = 0; const [b] = open(); if (b >= 0 && bot.R() < 0.8) c = b; else { const A = D.map((_, i) => i).filter((i) => !no.includes(i)); A.sort((a, b) => Math.abs(D[a].x - L.x) - Math.abs(D[b].x - L.x)); c = A[Math.floor(bot.R() * Math.min(2, A.length))] ?? Math.max(0, b); } M['d' + k] = c; }
      if (c === undefined) { const [b, best] = open(); if (b >= 0 && bot.R() < (best < 2.4 ? 0.7 : 0.28)) c = b; else { const A = D.map((_, i) => i); A.sort((a, b) => Math.abs(D[a].x - L.x) - Math.abs(D[b].x - L.x)); c = A[Math.floor(bot.R() * bot.R() * 4)]; } M['d' + k] = c; }
      const d = D[c], off = Math.abs(L.x - d.x) > 0.95; return [d.x + bot.lane * 0.45, off ? (L.z > r.z - 2.1 ? r.z - 1.9 : Math.max(L.z + 1.5, r.z - 2.2)) : r.z + 2.5];
    };
  },
  // 3. 빨래 숲: 이불 사이 빈틈으로 달리거나, 녹아서 밑으로 지나간다. 이불에 감기면 허우적댄다
  laundry(s, o, R) {
    s.want = ['heavy', 'slippery']; const n = o.n || 5, gap = 5.4, W = 12.6; s.L = n * gap + 4.6; s.W = W; roof(s, 0, 0, s.L / 2, W, s.L); rails(s, 0, s.L, W); s.cloths = []; s.lines = [];
    for (let j = 0; j < n; j++) { const z = 4.6 + j * gap, T = 5.2 + R() * 2.2, ph = R() * TAU, am = 1.5 + R() * 0.6, d = j % 2 ? -1 : 1, w = 3.5, hole = Math.floor(R() * 3); s.lines.push(z); for (let i = 0; i < 4; i++) { if (i === hole + (j % 2)) continue; const x0 = (i - 1.5) * (w + 0.12), b = s.add({ kind: 'cloth', p: [x0, 0, z], look: { w, y0: 0.52, y1: 2.5, i, j, seed: Math.floor(R() * 1e6) }, st: { hitT: -9, x: 0, dir: 1 }, parts: [{ s: box(w, 1.9, 0.05), p: [0, 1.5, 0], role: 'none' }], move: (t, q) => { q.p.x += Math.sin(t / T * TAU + ph) * am * d; } }); s.cloths.push(b); } }
    s.duck = (bot, L) => { for (const b of s.cloths) { const c = b.look, z = s.lines[c.j]; if (L.z > z - 1.9 && L.z < z + 0.3) { const x = s.toLocal(b.cur.p, _l).x; if (Math.abs(L.x - x) < c.w / 2 + 0.25) return (bot.mem['u' + s.i + c.j] ??= bot.R() < 0.3 + 0.6 * bot.skill); } } return false; };
  },
  // 4. 바람골: 실외기 무더기가 번갈아 바람을 뿜는다. 난간이 없는 쪽으로 날려 간다. 무거우면 그냥 걷는다
  wind(s, o, R) {
    s.want = ['heavy']; const n = o.n || 3, g = 7.6, W = 12; s.L = n * g + 5; s.W = W; roof(s, 0, 0, s.L / 2, W, s.L); s.fans = []; const a0 = R(), e0 = s.m;
    for (let i = 0; i < n; i++) { const e = i % 2 ? -e0 : e0, z = 5.6 + i * g, T = 3.4, ph = a0 + i * 0.37; const fan = s.add({ kind: 'fan', p: [e * (W / 2 + 0.6), 0, z], look: { e, l: 4.6, h: 2.5 }, st: { on: 0, T, ph }, parts: [{ s: box(1.5, 2.5, 4.6), p: [0, 1.25, 0], role: 'solid' }], step(b, race) { const u = frac(race.t / T + ph); b.st.on = u < 0.62 ? Math.min(1, u * 9, (0.62 - u) * 9) : 0; b.st.warn = u > 0.86 ? (u - 0.86) / 0.14 : 0; } }); s.fans.push({ z, e, hl: 2.3, b: fan, v: 6.2 });
      wall(s, e * (W / 2 - PT / 2), 0, z, 5.4); if (i) wall(s, -e * (W / 2 - PT / 2), 0, z - g / 2 - (i === 1 ? 0 : 0), 2.0); s.add({ kind: 'chim', p: [-e * 1.1, 0.8, z], look: { w: 1.1, h: 1.6, l: 1.3 }, parts: [{ s: box(1.1, 1.6, 1.3), role: 'solid' }] }); }
    wall(s, W / 2 - PT / 2, 0, 1.1, 2.2); wall(s, -W / 2 + PT / 2, 0, 1.1, 2.2); wall(s, W / 2 - PT / 2, 0, s.L - 1, 2); wall(s, -W / 2 + PT / 2, 0, s.L - 1, 2);
    s.guide = (bot, L) => { const f = s.fans.find((q) => q.z > L.z - 2.4); if (!f) return null; const heavy = bot.r.it.wind < 0.4; const x = heavy ? bot.lane * 3 : f.e * (3.4 + bot.lane * 1.1); return [x, L.z + 5]; };
  },
  // 5. 간판 밑: 옥상 간판이 길을 가로막는다. 녹아서 밑으로 쑥, 아니면 낑낑 넘어간다
  signs(s, o, R) {
    s.want = ['bouncy', 'slippery']; const n = o.n || 4, g = 6.4, W = 12.4; s.L = n * g + 5; s.W = W; roof(s, 0, 0, s.L / 2, W, s.L); rails(s, 0, s.L, W); s.boards = [];
    for (let i = 0; i < n; i++) { const z = 5.2 + i * g, hole = i % 2 ? 1 : -1, hw = 1.35, m = s.m, hx = hole * m * (i % 3 === 2 ? 0 : 3.4), segs = [[-W / 2 + PT, hx - hw], [hx + hw, W / 2 - PT]].filter(([a, b]) => b - a > 0.8); s.boards.push({ z, hx, segs }); for (const [a, b] of segs) s.add({ kind: 'sign', p: [(a + b) / 2, 1.32, z], look: { w: b - a, h: 1.5, l: 0.36, i, seed: Math.floor(R() * 1e6) }, parts: [{ s: box(b - a, 1.5, 0.36), role: 'solid' }] });
      // 빈틈 앞에는 물통이 돌아다녀서 그냥 달리면 막힌다
      s.add({ kind: 'cart', p: [hx, 0.72, z - 0.2], look: { r: 0.62, h: 1.44, i }, parts: [{ s: cyl(0.62, 1.44), role: 'bump', pow: 0.7 }], move: (t, q) => { q.p.x += Math.sin(t * (1.5 + i * 0.13) + i * 1.7) * 1.5; } }); }
    s.duck = (bot, L) => { const b = s.boards.find((q) => L.z > q.z - 2.0 && L.z < q.z + 0.45); return !!b && b.segs.some(([a, c]) => L.x > a - 0.3 && L.x < c + 0.3); }; s.low = true;
    s.guide = (bot, L) => { const b = s.boards.find((q) => q.z > L.z - 0.4); if (!b) return null; const k = 'g' + s.i + s.boards.indexOf(b); bot.mem[k] ??= bot.R() < 0.25 + 0.65 * bot.skill ? 0 : 1; return [bot.mem[k] ? b.hx : clamp(L.x + bot.lane * 0.4, -5, 5), L.z + 5]; };
  },
  // 6. 장독대: 부딪히면 댕 하고 튕긴다. 무거우면 깨고 지나간다
  jars(s, o, R) {
    s.want = ['heavy']; s.L = 25; s.W = 13; roof(s, 0, 0, s.L / 2, s.W, s.L); rails(s, 0, s.L, s.W); const rows = 6; for (let j = 0; j < rows; j++) { const z = 4.6 + j * 3.15, n = 5, off = (j % 2 ? 1.1 : 0) + (R() - 0.5) * 0.6, gone = Math.floor(R() * n); for (let i = 0; i < n; i++) { if (i === gone && R() < 0.75) continue; const r = 0.56 + R() * 0.2, h = r * 2.15, x = clamp((i - 2) * 2.35 + off - 0.55, -5.3, 5.3); s.add({ kind: 'jar', p: [x, h / 2, z + (R() - 0.5) * 0.7], look: { r, h, seed: Math.floor(R() * 1e6) }, st: { hitT: -9 }, parts: [{ s: cap(r, Math.max(0.05, h - r * 1.5)), role: 'bump', pow: 0.8 }] }); } }
  },
  // 7. 물 뿌린 방수포 미끄럼
  slide(s, o, R) {
    s.want = ['slippery', 'bouncy']; const drop = o.drop ?? 11, L = o.L ?? 42, W = 9.4, flat = 5, run = L - 2 - flat, a = Math.atan2(drop, run), sl = run / Math.cos(a); s.L = L; s.W = W; s.dy = -drop; s.wet = true; const yAt = (z) => -clamp((z - 2) / run, 0, 1) * drop; s.rise = yAt;
    roof(s, 0, 0, 1, W, 2); roof(s, 0, -drop, L - flat / 2, W, flat, { pat: 'pool' }); s.add({ kind: 'chute', p: [0, -drop / 2 - 0.45 / Math.cos(a), 2 + run / 2], rx: a, look: { w: W, l: sl, h: 0.9 }, parts: [{ s: box(W, 0.9, sl + 0.16), role: 'floor', look: { wet: 1 } }] });
    for (const e of [-1, 1]) s.add({ kind: 'bank', p: [e * (W / 2 + 0.15), -drop / 2 + 0.36, 2 + run / 2], rx: a, look: { w: 0.5, h: 0.95, l: sl + 0.4, e }, parts: [{ s: box(0.5, 0.95, sl + 0.4), role: 'solid' }] }); rails(s, L - flat, L, W, { y: -drop });
    s.posts = []; const rows = [10, 17.5, 25, 32]; rows.forEach((z, i) => { const xs = i % 2 ? [-2.9, 0, 2.9] : [-1.45, 1.45]; for (const x of xs) { if (R() < 0.12) continue; s.posts.push([x, z]); s.add({ kind: 'tub', p: [x, yAt(z) + 0.42, z], rx: a, look: { r: 0.62, h: 0.8, i }, parts: [{ s: cap(0.55, 0.4), role: 'bump', pow: 0.8 }] }); } });
  },
  // 8. 흔들리는 반송 도장: 좁은 지붕 위로 커다란 도장이 오간다
  pend(s, o, R) {
    s.want = ['slippery', 'fragile']; const n = o.n || 4, gap = 6.2, T = o.T || 3.3, H = 7.7, Lr = 6.35, a0 = R() * TAU, W = o.W || 5.6; s.L = n * gap + 5; s.W = W; roof(s, 0, 0, s.L / 2, W, s.L, { bare: 1 }); s.pend = [];
    for (let i = 0; i < n; i++) { const z = 4.4 + i * gap, ph = a0 + i * 1.9 * s.m; s.pend.push(z); s.add({ kind: 'stamp', p: [0, H, z], look: { len: Lr, r: 1.02, h: 1.5, i, H }, parts: [{ s: cyl(1.02, 1.5), p: [0, -Lr, 0], role: 'hit', pow: 1.0 }], move: (t, q) => turnBy(q, Z, Math.sin(t / T * TAU + ph) * 1.02) }); }
    s.frames = s.pend.map((z) => ({ z, H, w: W / 2 + 6.2 }));
  },
  // 9. 구르는 물탱크 건너기
  drums(s, o, R) {
    s.want = ['floaty', 'bouncy']; const n = o.n || 5, r = 1.95, gap = 4.32, W = 9.6; s.L = n * gap + 2.75; s.W = W; roof(s, 0, 0, 0.6, W, 1.2); roof(s, 0, 0, s.L - 0.6, W, 1.2); const e0 = R() < 0.5 ? 1 : -1;
    for (let i = 0; i < n; i++) { const v = (i % 2 ? -1 : 1) * e0 * (1.3 + R() * 1.0 + (o.k || 0) * 0.4), z = 1.2 + 0.32 + r + i * gap; s.add({ kind: 'drum', p: [0, -r + 0.05, z], q: qz(Math.PI / 2), look: { r, w: W, v, i }, parts: [{ s: cyl(r, W), role: 'floor' }], move: (t, q) => { q.q.premultiply(_q.setFromAxisAngle(X, v / r * t)); } }); }
    for (let i = 1; i < n; i++) s.add({ kind: 'cradle', p: [0, -1.12, 1.2 + 0.32 + r + (i - 0.5) * gap], q: qz(Math.PI / 2), look: { r: 0.42, l: W - 1.2 }, parts: [{ s: cap(0.42, W - 1.2), role: 'floor' }] });
    for (const z of [1.42, s.L - 1.42]) s.add({ kind: 'cradle', p: [0, -0.86, z], q: qz(Math.PI / 2), look: { r: 0.36, l: W - 1.2, end: 1 }, parts: [{ s: cap(0.36, W - 1.2), role: 'floor' }] });
  },
  // 10. 맷돌 갈아타기
  mills(s, o, R) {
    s.want = ['floaty', 'heavy']; const r = 5.1, g = 11.3, n = o.n || 3; s.L = n * g + 2.4; s.W = 11; roof(s, 0, 0, 0.45, 11, 0.9); roof(s, 0, 0, s.L - 0.45, 11, 0.9);
    for (let i = 0; i < n; i++) { const z = 1.2 + g / 2 + i * g, w = (i % 2 ? -1 : 1) * s.m * (0.72 + i * 0.1 + (o.k || 0) * 0.2), a0 = R() * TAU, m = i === 1 ? 3 : 4; const parts = [{ s: cyl(r, 0.7), p: [0, -0.35, 0], role: 'floor' }, { s: cyl(0.95, 0.9), p: [0, 0.45, 0], role: 'solid', look: { hub: 1 } }]; for (let k = 0; k < m; k++) { const a = k / m * TAU, d = 3.15; parts.push({ s: cap(0.34, 0.9), p: [Math.sin(a) * d, 0.72, Math.cos(a) * d], role: 'bump', pow: 0.55 }); } s.add({ kind: 'mill', p: [0, 0, z], look: { r, w, i, m }, parts, move: (t, q) => turnBy(q, Y, a0 + w * t) }); }
  },
  // 11. 널빤지 시소: 먼저 간 사람들이 기울여 놓는다. 무거우면 더 기운다
  planks(s, o) {
    s.want = ['floaty', 'fragile']; const n = 3, w = 3.5, gx = 4.15, len = 10.6, rows = [7.1, 20.1]; s.L = 27.2; s.W = 12; roof(s, 0, 0, 0.8, 12, 1.6); roof(s, 0, 0, 13.6, 12, 2.0); roof(s, 0, 0, s.L - 0.8, 12, 1.6); const MAX = 0.175; void o;
    rows.forEach((z, r) => { for (let i = 0; i < n; i++) s.add({ kind: 'plank', p: [(i - 1) * gx, -0.2, z], look: { w, len, i, r }, st: { a: (i % 2 ? 1 : -1) * MAX * s.m, w: 0, load: 0 }, parts: [{ s: box(w, 0.36, len), p: [0, 0.02, 0], role: 'floor' }],
      step(b, race, dt) { const S = b.st; let T = 0; for (const p of race.runners) if (p.ground === b) { const L = p.L, dz = L.i === s.i ? L.z - z : 0; T += dz * p.it.load; } S.w += (T * 0.2 - S.a * 2.6 - S.w * 1.9) * dt; S.a += S.w * dt; if (S.a > MAX) { S.a = MAX; if (S.w > 0) S.w *= -0.15; } if (S.a < -MAX) { S.a = -MAX; if (S.w < 0) S.w *= -0.15; } }, place(q, b) { turnBy(q, X, b.st.a); } }); });
    s.guide = (bot, L) => { const k = 'w' + s.i + (L.z > 13 ? 1 : 0), z = L.z > 13 ? rows[1] : rows[0]; bot.mem[k] ??= Math.floor(bot.R() * n); return [(bot.mem[k] - 1) * gx + bot.lane * 0.9, Math.max(L.z + 5, L.z < z - 6 ? z : 0)]; };
  },
  // 12. 삭은 슬레이트 지붕: 밟으면 내려앉는다. 무거우면 금방, 둥둥 뜨면 한참 버틴다
  slates(s, o, R) {
    s.want = ['floaty', 'fragile']; const g = 2.75, nx = 5, nz = o.n || 8, w = 2.5; s.L = nz * g + 3; s.W = nx * g; roof(s, 0, 0, 0.75, s.W, 1.5); roof(s, 0, 0, s.L - 0.75, s.W, 1.5); const gone = new Set(); for (let j = 1; j < nz - 1; j++) if (R() < 0.45) gone.add(j * nx + Math.floor(R() * nx));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (gone.has(j * nx + i)) continue; s.add({ kind: 'slate', p: [(i - 2) * g, -0.12, 1.5 + g / 2 + j * g], look: { w, i, j, seed: Math.floor(R() * 1e6) }, st: { t: -1, y: 0, v: 0, d: 0.85 }, parts: [{ s: box(w, 0.24, w), role: 'floor' }],
      step(b, race, dt) { const S = b.st; if (S.t < 0) { if (race.phase !== 'count') for (const p of race.runners) if (p.ground === b) { S.t = 0; S.d = clamp(0.85 / p.it.load, 0.3, 2.4); race.emit({ t: 'tileOn', b: b.id }); break; } S.y += (0 - S.y) * Math.min(1, dt * 9); } else { S.t += dt; if (S.t < S.d) S.y = -0.05 - 0.04 * Math.sin(S.t * 60); else if (S.t < S.d + 1.6) { if (S.t - dt < S.d) race.emit({ t: 'tileOff', b: b.id }); S.v = Math.max(-9, S.v - 22 * dt); S.y = Math.max(-DEP - 1, S.y + S.v * dt); } else { S.v = 0; S.y += (0 - S.y) * Math.min(1, dt * 5); if (S.y > -0.06) S.t = -1; } } }, place(q, b) { q.p.y += b.st.y; }, live: (b) => b.st.y > -0.4 }); }
  },
  // 13. 수박 비탈: 과일 트럭에서 굴러떨어지는 수박을 거슬러 오른다. 무거우면 박살 낸다
  melons(s, o, R) {
    s.want = ['heavy', 'fragile']; const L = 38, rise = 9.2, a = Math.atan2(rise, L - 4), W = 13.4, r = 1.08, v = 4.9 + (o.k || 0), sl = (L - 4) / Math.cos(a); s.L = L; s.W = W; s.dy = rise; roof(s, 0, 0, 1, W, 2); roof(s, 0, rise, L - 1, W, 2); s.add({ kind: 'ramp', p: [0, rise / 2 - 0.45 / Math.cos(a), L / 2], rx: -a, look: { w: W, h: 0.9, l: sl + 0.1 }, parts: [{ s: box(W, 0.9, sl + 0.1), role: 'floor' }] });
    const yAt = (z) => clamp((z - 2) / (L - 4), 0, 1) * rise; s.rise = yAt; const lanes = [-5.1, -1.7, 1.7, 5.1], per = 7.4 - (o.k || 0) * 0.5; s.pipes = lanes;
    for (const e of [-1, 1]) s.add({ kind: 'bank', p: [e * (W / 2 - 0.1), rise / 2 + 0.3, L / 2], rx: -a, look: { w: 0.3, h: 0.9, l: sl, e, wall: 1 }, parts: [{ s: box(0.3, 0.9, sl), role: 'solid' }] });
    lanes.forEach((x, i) => { const off = (i * 0.37 + R() * 0.12) * per; const T = (L + 5) / v + 0.62, N = Math.ceil(T / per); for (let k = 0; k < N; k++) s.add({ kind: 'melon', p: [x, 0, 0], look: { r, seed: i * 10 + k }, st: { gone: -9 }, parts: [{ s: ball(r), role: 'hit', pow: 0.85 }], live: (b) => b.st.gone < 0, step(b, race, dt) { if (b.st.gone > 0) b.st.gone -= dt; }, place: (q, b, t) => { const u = (frac((t + off) / (per * N) + k / N)) * per * N, F = 0.62, d = Math.max(0, u - F) * v, z = L - 0.6 - d; q.p.z = z; const over = Math.max(0, 0.4 - z); q.p.y = yAt(z) + r / Math.cos(a) * 1.0 - 0.02 - over * over * 1.6 - (d > L + 4.6 ? 30 : 0) + (u < F ? 4.0 * (1 - (u / F) * (u / F)) : 0); q.q.setFromAxisAngle(X, -d / r); q.p.x += Math.sin(d * 0.21 + i) * 0.12; } }); });
    s.blocks = []; for (const [z, xs] of [[10, [-3.4, 3.4]], [18.5, [0]], [27, [-3.4, 3.4]]]) for (const x of xs) { s.blocks.push([x, z]); s.add({ kind: 'block', p: [x, yAt(z) + 0.6, z], rx: -a, look: { w: 1.05, h: 1.35, l: 0.8 }, parts: [{ s: box(1.05, 1.35, 0.8), role: 'solid' }] }); }
  },
  // 14. 떡메 사이 빠져나가기: 맞으면 납작해진다
  mallets(s, o, R) {
    s.want = ['slippery', 'fragile']; const n = o.n || 4, gap = 6.0, W = 7.6, T = 3.5 - (o.k || 0) * 0.35, a0 = R(), r = 1.3, h = 2.5, len = 2.95; s.L = n * gap + 4; s.W = W; roof(s, 0, 0, s.L / 2, W, s.L, { bare: 1 });
    // 한 바퀴: 들고 있기 → 움찔(예고) → 내려치기 → 눌러 두기 → 천천히 들기
    const ang = (u) => { u *= T; const up = 1.45; if (u < 0.75) return up; if (u < 1.15) return up + 0.16 * Math.sin((u - 0.75) / 0.4 * Math.PI * 0.5); if (u < 1.29) { const k = (u - 1.15) / 0.14; return (up + 0.16) * (1 - k * k); } if (u < 1.75) return 0.035 * Math.exp(-(u - 1.29) * 9) * Math.abs(Math.sin((u - 1.29) * 26)); const k = Math.min(1, (u - 1.75) / Math.max(0.4, T - 1.95)); return up * ease(k); };
    for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const z = 4.6 + i * gap, ph = a0 + i * 0.31 + (e > 0 ? 0.5 : 0), px = e * (len + 1.85); s.add({ kind: 'mallet', p: [px, h / 2, z], look: { e, r, h, len, i, z }, st: { ph, T }, parts: [{ s: cyl(r, h), p: [-e * len, 0, 0], role: 'hit', pow: 1.0, look: { head: 1 } }, { s: cap(0.17, len - r - 0.1), p: [-e * (len - r) / 2, 0, 0], q: qz(Math.PI / 2), role: 'hit', pow: 0.6 }], move: (t, q) => turnBy(q, Z, -e * ang(frac(t / T + ph))) }); }
    s.hamT = T; s.hamAt = (t, b) => frac(t / T + b.st.ph) * T; s.sides = n; s.hwL = W / 2 + 1.5;
  },
  // 15. 사다리차 타고 오르기
  lifts(s, o, R) {
    s.want = ['bouncy', 'floaty']; const n = o.n || 3, up = 2.25, d = 4.4, led = 2.5, wi = 3.5, gx = 4.0, T = 4.4 - (o.k || 0) * 0.5; s.L = 2.4 + n * (d + led + 0.3); s.W = 12; s.dy = up * n; roof(s, 0, 0, 1.2, 12, 2.4); const lv = [];
    for (let r = 0; r < n; r++) { const z0 = 2.4 + r * (d + led + 0.3), y0 = r * up; lv.push([z0, y0]); roof(s, 0, y0 + up, z0 + d + 0.2 + led / 2, 12, led + (r === n - 1 ? 0.1 : 0), { ledge: 1 }); const a0 = R(); for (let i = 0; i < 3; i++) { const ph = a0 + i * 0.36; s.add({ kind: 'lift', p: [(i - 1) * gx, y0 - 0.5, z0 + d / 2 + 0.06], look: { w: wi, l: d - 0.12, h: 1.0, r, i, up }, parts: [{ s: box(wi, 1.0, d - 0.12), role: 'floor' }], move: (t, q) => { const u = frac(t / T + ph); q.p.y += up * (u < 0.30 ? 0 : u < 0.52 ? ease((u - 0.30) / 0.22) : u < 0.80 ? 1 : 1 - ease((u - 0.80) / 0.20)); } }); } }
    s.rise = (z) => { let y = 0; for (const [a, b] of lv) if (z > a + d) y = b + up; else if (z > a) y = b + up * (z - a) / d; return y; };
    s.liftZ = lv.map(([z, y]) => [z, y, z + d]);
    s.guide = (bot, L) => { const r = lv.findIndex(([z]) => L.z < z + d + 0.15); if (r < 0) return null; const [z0, y0] = lv[r]; const k = 'l' + s.i + r; if (L.z < z0 - 0.1) { let best = 1e9, bi = 1; for (let i = 0; i < 3; i++) { const b = s.bodies.find((q) => q.kind === 'lift' && q.look.r === r && q.look.i === i), low = b.cur.p.y - s.o.y + 0.5 - y0, sc = Math.abs((i - 1) * gx - L.x) * 0.35 + (low < 0.45 ? 0 : 3 + low) + (bot.mem[k] === i ? -0.8 : 0); if (sc < best) { best = sc; bi = i; } } bot.mem[k] = bi; const go = best < 3; return [(bi - 1) * gx + bot.lane * 0.8, go ? z0 + d * 0.55 : z0 - 0.75, go ? 0 : 1]; } const x = ((bot.mem[k] ?? 1) - 1) * gx, high = L.y - (y0 + up) > -0.42; return high ? [x + bot.lane, z0 + d + 1.4] : [x + bot.lane * 0.8, z0 + d * 0.55, 1]; };
  },
  // 문골목: 문이 딱 통과할 사람 수만큼 있다. 불 켜진 문 앞에 서면 배달 끝. 늦으면 남은 문을 찾아 뛰어야 한다
  porch(s, o, R, spec) {
    const n = o.n || 12, W = 25, side = n > 6 ? 3 : 1, back = n - side * 2, L = n > 6 ? 27 : 22; s.L = L; s.W = W; s.in = 12; s.porch = true; roof(s, 0, 0, L / 2, W, L, { pat: 'yard' }); s.doors = []; const H = 3.4; void spec;
    s.add({ kind: 'wall', p: [0, H / 2, L - 0.3], look: { w: W, h: H, l: 0.6, pat: 'porch', back: 1 }, parts: [{ s: box(W, H, 0.6), role: 'solid' }] }); for (const e of [-1, 1]) s.add({ kind: 'wall', p: [e * (W / 2 - 0.3), H / 2, L / 2 + 2.4], ry: Math.PI / 2, look: { w: L - 4.8, h: H, l: 0.6, pat: 'porch', e }, parts: [{ s: box(L - 4.8, H, 0.6), role: 'solid' }] });
    for (const e of [-1, 1]) { wall(s, e * (W / 2 - PT / 2), 0, 2.4, 4.8); wall(s, e * (6 + (W / 2 - 6) / 2), 0, PT / 2, W / 2 - 6, Math.PI / 2); }
    const put = (x, z, ry) => s.doors.push({ x, z, ry, sd: (-Math.cos(ry) * -x + Math.sin(ry) * (L / 2 - z)) >= 0 ? -1 : 1, on: true, by: -1, t: -1, order: null, i: s.doors.length }); for (let i = 0; i < back; i++) put((i - (back - 1) / 2) * (n > 6 ? 3.75 : 5.2), L - 0.6, 0); for (const e of [-1, 1]) for (let i = 0; i < side; i++) put(e * (W / 2 - 0.6), (n > 6 ? 9.5 : 12.5) + i * 5.2, e * Math.PI / 2); // ry: 문을 바라보고 서는 방향
    if (o.order) { const p = [...ADJ], A = []; while (A.length < 3) A.push(p.splice(Math.floor(R() * p.length), 1)[0]); s.orders = s.doors.map((_, i) => A[i % 3]); for (let i = n - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [s.orders[i], s.orders[j]] = [s.orders[j], s.orders[i]]; } s.doors.forEach((d, i) => { d.order = s.orders[i]; }); tiles(s, [-4.4, 0, 4.4].map((x, i) => [x, 5.2, A[i]])); }
    // 마당 살림: 길을 조금 돌아가게 만드는 것들
    for (const [x, z, k] of n > 6 ? [[-4.6, 11.5, 0], [4.6, 11.5, 1], [0, 16.5, 2]] : [[0, 11.5, 2]]) s.add({ kind: 'yard', p: [x, 0.42, z], look: { k, w: 2.6, h: 0.84, l: 1.8 }, parts: [{ s: box(2.6, 0.84, 1.8), role: 'solid' }] });
    s.goal = 6; s.goalZ = L - 3;
  },
  // 꼭대기집: 계단을 올라 하나뿐인 문으로
  summit(s, o, R) {
    const n = o.n || 6, st = 0.84, d = 3.2, W = 9.6; s.L = 2 + n * d + 13; s.W = W; s.dy = n * st; s.porch = true; roof(s, 0, 0, 1, W, 2); for (let i = 0; i < n; i++) { const y = (i + 1) * st; s.floor(0, y, 2 + i * d + d / 2, W - i * 0.25, d + 0.02, { h: DEP + 1.6, kind: 'step', look: { i, n } }); }
    const y = n * st, z = 2 + n * d; roof(s, 0, y, z + 6.5, W + 3, 13, { pat: 'top' }); rails(s, z, z + 13, W + 3, { y }); s.rise = (q) => clamp(Math.ceil((q - 2) / d), 0, n) * st; s.goal = z + 6; s.goalZ = z + 9; s.add({ kind: 'house', p: [0, y + 1.8, z + 11.9], look: { w: 8.4, h: 3.6, l: 2.2 }, parts: [{ s: box(8.4, 3.6, 2.2), role: 'solid' }] }); s.stand = [0, y, z + 6.4]; s.podium = s.add({ kind: 'podium', p: [0, y + 0.45, z + 6.4], look: { r: 1.0, h: 0.9 }, st: { on: 0 }, parts: [{ s: cyl(1.0, 0.9), role: 'floor' }], step() {}, place(q, b) { if (!b.st.on) q.p.y -= 60; } });
    const a = ADJ[Math.floor(R() * ADJ.length)], q = ADJ.filter((k) => k !== a), b = q[Math.floor(R() * q.length)]; s.orders = [a]; s.doors = [{ x: 0, y, z: z + 10.8, ry: 0, sd: -1, on: true, by: -1, t: -1, order: a, i: 0 }]; tiles(s, [[-3.6, z + 3.4, a], [3.6, z + 3.4, a], [0, z + 3.4, b]].map((t) => t)); s.tiles.forEach((t) => { t.y = y; });
  },
};
const _l = { x: 0, y: 0, z: 0 };
