// 구간 열여섯 가지. 좌표는 구간 들머리의 바닥 가운데가 원점, +z가 앞.
// 하나하나를 세 단어로 설명할 수 있어야 한다: "가짜 벽 뚫기", "뿅망치 사이 빠져나가기" …
import { box, cyl, cap, ball } from './shapes.js';
import { Quaternion, Vector3, clamp } from '../../sim/mathx.js';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), TAU = Math.PI * 2, _q = new Quaternion();
const qx = (a) => new Quaternion().setFromAxisAngle(X, a), qz = (a) => new Quaternion().setFromAxisAngle(Z, a), qy = (a) => new Quaternion().setFromAxisAngle(Y, a);
const turnBy = (o, ax, a) => { o.q.multiply(_q.setFromAxisAngle(ax, a)); };
const frac = (x) => x - Math.floor(x), ease = (x) => x * x * (3 - 2 * x);
// 바닥 양옆의 통통한 난간
const rails = (s, z0, z1, w, o = {}) => { for (const e of [-1, 1]) { const l = z1 - z0, r = o.r ?? 0.3; s.add({ kind: 'rail', p: [e * (w / 2 - r * 0.2), (o.y ?? 0) + (o.h ?? 0.24), (z0 + z1) / 2], q: qx(Math.PI / 2 + (o.tilt || 0)), look: { r, l, c: o.c ?? (e > 0 ? 0 : 1) }, parts: [{ s: cap(r, l - r * 2), role: 'solid' }] }); } };

export const SEG = {
  // 출발: 스무 자리. 신호가 울리면 앞의 막대가 솟는다
  start(s) {
    s.L = 19; s.W = 16; s.floor(0, 0, 9.5, 16, 19, { look: { pat: 'start' } }); rails(s, 0, 19, 16);
    s.add({ kind: 'wall', p: [0, 1.3, 0.3], look: { w: 16, h: 2.6, l: 0.8, pat: 'back' }, parts: [{ s: box(16, 2.6, 0.8), role: 'solid' }] });
    s.add({ kind: 'gate', p: [0, 0.85, 14.6], look: { w: 15 }, parts: [{ s: cap(0.34, 14.6), q: qz(Math.PI / 2), role: 'solid' }], st: { k: 0 }, step(b, r, dt) { if (r.phase === 'go' && b.st.k < 1) b.st.k = Math.min(1, b.st.k + dt * 2.6); }, place(o, b) { o.p.y += ease(b.st.k) * 5.2; } });
    s.slots = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) s.slots.push([(c - 2) * 2.7 + (r % 2 ? 0.6 : -0.6), 12.6 - r * 2.5]);
    s.arch = 14.6;
  },
  // 쉬는 자리: 여기를 지나면 다시 떨어져도 여기서 시작한다. 양옆 상자에서 새 물건을 꺼낼 수 있다
  // 앞뒤 구간의 폭에 맞춘 널찍한 광장 둘을 꺾어 붙이고 가에 난간을 둘렀다: 쉬는 자리에서는 그냥 달리다가 빠질 일이 없다
  pad(s, o) {
    s.L = 11; s.turn = o.turn || 0; const c = s.L / 2; s.W = 12; s.cp = { z: c }; s.course.cps.push(s); s.arch = c;
    s.seal = (wi, wo, ni, no) => { // wi·wo: 들머리와 날머리 폭, ni·no: 이웃 구간 입구의 폭
      const t = s.turn, W = Math.min(wi, wo), D = Math.max(wi, wo) / 2 * Math.tan(Math.abs(t) / 2) + 0.05, S = Math.sin(t), K = Math.cos(t), out = (x, z) => [x * K + z * S, c - x * S + z * K]; s.W = W; s.hw = [wi, wo];
      s.floor(0, 0, (c + D) / 2, wi, c + D, { look: { apron: 1 } }); { const [x, z] = out(0, (c - D) / 2); s.floor(x, -0.012, z, wo, c + D, { ry: t, look: { apron: 1 } }); }
      s.add({ kind: 'pad', p: [0, 0.03 - 0.17, c], look: { r: 4.3, h: 0.34 }, parts: [{ s: cyl(4.3, 0.34), role: 'floor' }] });
      const bar = (a, b, kind = 'rail', col = 0) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.5) return; s.add({ kind, p: [(a[0] + b[0]) / 2, 0.24, (a[1] + b[1]) / 2], q: qy(Math.atan2(dx, dz)).multiply(qx(Math.PI / 2)), look: { r: 0.3, l: l + 0.3, c: col }, parts: [{ s: cap(0.3, l - 0.3), role: 'solid' }] }); };
      for (const e of [-1, 1]) { const g = e * Math.sign(t) >= 0 ? 1 : -1, x0 = e * (wi / 2 - 0.06), x1 = e * (wo / 2 - 0.06), P2 = [x0, c - g * D - 0.7], P3 = out(x1, g * D + 0.7), C1 = e > 0 ? 0 : 1; bar([x0, 0], P2, 'rail', C1); bar(P2, P3, 'rail', C1); bar(P3, out(x1, c), 'rail', C1);
        // 다음 구간의 입구가 좁으면 그만큼 앞을 막아 준다
        if (wo - no > 1) bar(out(e * (no / 2 + 0.32), c - 0.36), out(e * (wo / 2 - 0.36), c - 0.36), 'guard', 1 - C1); if (wi - ni > 1) bar([e * (ni / 2 + 0.32), 0.36], [e * (wi / 2 - 0.36), 0.36], 'guard', 1 - C1); }
      const bx = W / 2 - 1.5; s.boxes = [-1, 1].map((e) => { const x = e * bx; s.add({ kind: 'dispenser', p: [x, 0.95, c], ry: -e * 0.5, look: { e }, parts: [{ s: box(1.5, 1.9, 1.3), role: 'solid' }] }); return [x - e * 1.0, c - 0.7]; });
    };
  },
  // 1. 가짜 벽 뚫기: 상자 벽 다섯 칸 가운데 빈 상자로 쌓은 것만 무너진다
  doors(s, o, R) {
    const n = 5, w = 3, H = 3, rows = o.rows || [3, 2, 2]; s.L = rows.length * 9 + 4; s.W = n * w; s.floor(0, 0, s.L / 2, s.W, s.L); rails(s, 0, s.L, s.W); s.rows = [];
    rows.forEach((fakes, r) => {
      const z = 8 + r * 9, idx = [...Array(n).keys()], F = []; while (F.length < fakes) F.push(idx.splice(Math.floor(R() * idx.length), 1)[0]);
      for (let i = 0; i <= n; i++) s.add({ kind: 'post', p: [(i - n / 2) * w, H / 2 + 0.1, z], look: { h: H + 0.2, r: 0.26 }, parts: [{ s: cap(0.26, H - 0.3), role: 'solid' }] });
      const row = { z, doors: [] }; for (let i = 0; i < n; i++) { const x = (i - n / 2 + 0.5) * w, fake = F.includes(i); const b = s.add({ kind: 'stack', p: [x, H / 2, z], look: { w: w - 0.5, h: H, l: 0.86, fake, seed: Math.floor(R() * 1e6) }, st: { fake, broken: false }, parts: [{ s: box(w - 0.48, H, 0.86), role: 'solid' }] }); row.doors.push({ x, fake, b }); } s.rows.push(row);
    });
    // 미리 문 하나를 점찍고 달린다. 막히면(bumped) 뚫린 곳이나 다른 문으로 간다. 앞사람이 뚫은 문을 따라가는 이는 일부뿐
    s.guide = (bot, L) => {
      const r = s.rows.find((q) => q.z > L.z - 0.9); if (!r) return null; const k = s.i * 10 + s.rows.indexOf(r), M = bot.mem, D = r.doors, no = (M['n' + k] ||= []); let c = M['d' + k];
      const open = () => { let b = -1, best = 1e9; D.forEach((q, i) => { const e = Math.abs(q.x - L.x); if (q.b.dead && e < best) { best = e; b = i; } }); return [b, best]; };
      if (c !== undefined && bot.bumped === D[c].b.id) { if (!no.includes(c)) no.push(c); bot.bumped = -1; const [b] = open(); if (b >= 0 && bot.R() < 0.8) c = b; else { const A = D.map((_, i) => i).filter((i) => !no.includes(i)); A.sort((a, b) => Math.abs(D[a].x - L.x) - Math.abs(D[b].x - L.x)); c = A[Math.floor(bot.R() * Math.min(2, A.length))] ?? Math.max(0, b); } M['d' + k] = c; }
      if (c === undefined) { const [b, best] = open(); if (b >= 0 && bot.R() < (best < 2.4 ? 0.7 : 0.28)) c = b; else { const A = D.map((_, i) => i); A.sort((a, b) => Math.abs(D[a].x - L.x) - Math.abs(D[b].x - L.x)); c = A[Math.floor(bot.R() * bot.R() * 4)]; } M['d' + k] = c; }
      const d = D[c], off = Math.abs(L.x - d.x) > 0.95; return [d.x + bot.lane * 0.45, off ? (L.z > r.z - 2.1 ? r.z - 1.9 : Math.max(L.z + 1.5, r.z - 2.2)) : r.z + 2.5];
    };
  },
  // 2. 컨베이어 거슬러 오르기: 상자가 마주 떠내려온다
  belts(s, o, R) {
    s.L = 32; s.W = 14.4; const w = 4.6, half = [[3, 14.4], [17.6, 29]]; s.floor(0, 0, 1.5, s.W, 3); s.floor(0, 0, 16, s.W, 3.2); s.floor(0, 0, 30.5, s.W, 3); rails(s, 0, s.L, s.W); s.lanes = [];
    half.forEach(([a, b], h) => {
      const fast = (Math.floor(R() * 2) * 2 + h) % 3; const row = []; for (let i = 0; i < 3; i++) { const v = i === fast ? 3.4 : -(2.6 + R() * 0.9), x = (i - 1) * (w + 0.15); s.floor(x, 0, (a + b) / 2, w, b - a, { kind: 'belt', belt: [0, 0, v], look: { v, pat: 'belt' } }); row.push({ x, v });
        if (v < 0) { const gap = 5.8, len = b - a + 2.6, N = Math.max(1, Math.floor(len / gap)), g = len / N, off = R() * g; for (let k = 0; k < N; k++) { const sz = 1.25 + R() * 0.35, dx = (R() - 0.5) * (w - sz - 0.5), ry = (R() - 0.5) * 0.5; s.add({ kind: 'crate', p: [x + dx, 0, 0], ry, look: { w: sz, h: sz * 0.86, l: sz, seed: Math.floor(R() * 1e6) }, parts: [{ s: box(sz, sz * 0.86, sz), role: 'hit', pow: 0.85, soft: 5.2 }], move: (t, q) => { const u = frac((v * t + off + k * g) / len) * len, z = a - 1.3 + u, zi = a + 0.55, zo = b - 0.55, e = clamp(1 - (z - zi) / 1.05, 0, 1.6), f = clamp(1 - (zo - z) / 1.05, 0, 1.6), h = Math.max(e, f), n = Math.min(1, h); q.p.z = clamp(z, zi, zo); q.p.y = sz * 0.43 + 0.01 - n * n * sz * 1.05 - Math.max(0, h - 1) * 4; turnBy(q, X, (f > e ? 1 : -1) * n * 1.15); /* 끝에서 고꾸라지며 투입구 솔 사이로 빠지고, 처음에 솔을 비집고 올라온다 */ } }); } }
      } s.lanes.push({ a, b, row });
    });
    s.guide = (bot, L) => { const h = L.z < 15.8 ? s.lanes[0] : s.lanes[1], k = 'b' + s.i + (h === s.lanes[0] ? 0 : 1); const f = h.row.findIndex((q) => q.v > 0); bot.mem[k] ??= bot.R() < 0.35 + 0.5 * bot.skill ? f : Math.floor(bot.R() * 3); return [h.row[bot.mem[k]].x + bot.lane * 1.3, L.z + 5]; };
  },
  // 3. 돌아가는 봉 넘기
  sweep(s, o, R) {
    const r = 8.6, w = (o.w ?? 0.92) * s.m, arms = o.arms || 2, a0 = R() * TAU, up = o.grow ?? 0.012; s.L = r * 2; s.W = 14; s.in = 11.6; for (const z of [1.7, s.L - 1.7]) s.floor(0, -0.03, z, s.in, 3.4); s.add({ kind: 'round', p: [0, -0.45, r], look: { r, pat: 'round' }, parts: [{ s: cyl(r, 0.9), role: 'floor' }] });
    s.add({ kind: 'hub', p: [0, 0.7, r], look: { r: 1.15, h: 1.4 }, parts: [{ s: cyl(1.15, 1.4), role: 'solid' }] });
    const len = r - 1.5; s.add({ kind: 'sweeper', p: [0, 0.45, r], look: { len, r: 0.27, arms, r0: 1.15 }, parts: Array.from({ length: arms }, (_, i) => { const a = i / arms * TAU, d = 1.15 + len / 2; return { s: cap(0.27, len - 0.54), p: [Math.sin(a) * d, 0, Math.cos(a) * d], q: qy(a).multiply(qx(Math.PI / 2)), role: 'hit', pow: 0.8 }; }), move: (t, q) => turnBy(q, Y, a0 + w * t * (1 + up * Math.min(t, 60) * 0.5)) });
    s.guide = (bot, L) => { const e = bot.lane < 0 ? -1 : 1; return L.z < r + 1 ? [e * (2.6 + Math.abs(bot.lane) * 2.6), r + 0.5] : [bot.lane * 3, s.L + 4]; };
  },
  // 4. 흔들리는 도장 피하기: 좁은 다리 위로 커다란 도장이 오간다
  pend(s, o, R) {
    const n = o.n || 4, gap = 6.2, T = o.T || 3.3, H = 7.7, Lr = 6.35, a0 = R() * TAU, W = o.W || 5.6; s.L = n * gap + 5; s.W = W; s.floor(0, 0, s.L / 2, W, s.L, { look: { pat: 'bridge' } }); s.pend = [];
    for (let i = 0; i < n; i++) { const z = 4.4 + i * gap, ph = a0 + i * 1.9 * s.m; s.pend.push(z); s.add({ kind: 'stamp', p: [0, H, z], look: { len: Lr, r: 1.02, h: 1.5, i, H }, parts: [{ s: cyl(1.02, 1.5), p: [0, -Lr, 0], role: 'hit', pow: 1.0 }], move: (t, q) => turnBy(q, Z, Math.sin(t / T * TAU + ph) * 1.02) }); }
    s.frames = s.pend.map((z) => ({ z, H, w: W / 2 + 6.2 }));
  },
  // 5. 구르는 통 건너기
  drums(s, o, R) {
    const n = o.n || 5, r = 1.95, gap = 4.32, W = 9.6; s.L = n * gap + 2.75; s.W = W; s.floor(0, 0, 0.6, W, 1.2); s.floor(0, 0, s.L - 0.6, W, 1.2); const e0 = R() < 0.5 ? 1 : -1;
    for (let i = 0; i < n; i++) { const v = (i % 2 ? -1 : 1) * e0 * (1.3 + R() * 1.0 + (o.k || 0) * 0.4), z = 1.2 + 0.32 + r + i * gap; s.add({ kind: 'drum', p: [0, -r + 0.05, z], q: qz(Math.PI / 2), look: { r, w: W, v, i }, parts: [{ s: cyl(r, W), role: 'floor' }], move: (t, q) => { q.q.premultiply(_q.setFromAxisAngle(X, v / r * t)); } }); }
    // 통 사이 골에 깔린 긴 베개: 골이 깊어 갇히는 일이 없게
    for (let i = 0; i <= n; i++) { const end = i === 0 || i === n, z = i === n ? s.L - 1.42 : i ? 1.2 + 0.32 + r + (i - 0.5) * gap : 1.42, q = end ? 0.36 : 0.42; s.add({ kind: 'rail', p: [0, end ? -0.86 : -1.12, z], q: qz(Math.PI / 2), look: { r: q, l: W - 1.2, c: 2 }, parts: [{ s: cap(q, W / 2 - 0.6), role: 'floor' }] }); }
  },
  // 6. 회전판 갈아타기
  discs(s, o, R) {
    const r = 5.1, g = 11.3, n = o.n || 3; s.L = n * g + 2.4; s.W = 11; s.floor(0, 0, 0.45, 11, 0.9); s.floor(0, 0, s.L - 0.45, 11, 0.9);
    for (let i = 0; i < n; i++) { const z = 1.2 + g / 2 + i * g, w = (i % 2 ? -1 : 1) * s.m * (0.72 + i * 0.1 + (o.k || 0) * 0.2), a0 = R() * TAU, m = i === 1 ? 3 : 4; const parts = [{ s: cyl(r, 0.7), p: [0, -0.35, 0], role: 'floor' }, { s: cyl(0.95, 0.9), p: [0, 0.45, 0], role: 'solid', look: { hub: 1 } }]; for (let k = 0; k < m; k++) { const a = k / m * TAU, d = 3.15; parts.push({ s: cap(0.42, 0.75), p: [Math.sin(a) * d, 0.72, Math.cos(a) * d], role: 'bump', pow: 0.55 }); } s.add({ kind: 'disc', p: [0, 0, z], look: { r, w, i, m }, parts, move: (t, q) => turnBy(q, Y, a0 + w * t) }); }
  },
  // 7. 시소: 먼저 간 사람들이 기울여 놓는다
  seesaw(s, o) {
    const n = 3, w = 3.5, gx = 4.15, len = 10.6, rows = [7.1, 20.1]; s.L = 27.2; s.W = 12; s.floor(0, 0, 0.8, 12, 1.6); s.floor(0, 0, 13.6, 12, 2.0); s.floor(0, 0, s.L - 0.8, 12, 1.6); const MAX = 0.175; void o;
    rows.forEach((z, r) => { for (let i = 0; i < n; i++) s.add({ kind: 'seesaw', p: [(i - 1) * gx, -0.2, z], look: { w, len, i, r }, st: { a: (i % 2 ? 1 : -1) * MAX * s.m, w: 0, load: 0 }, parts: [{ s: box(w, 0.36, len), p: [0, 0.02, 0], role: 'floor' }],
      step(b, race, dt) { const S = b.st; let T = 0; for (const p of race.runners) if (p.ground === b) { const L = p.L, dz = L.i === s.i ? L.z - z : 0; T += dz; } S.w += (T * 0.2 - S.a * 2.6 - S.w * 1.9) * dt; S.a += S.w * dt; if (S.a > MAX) { S.a = MAX; if (S.w > 0) S.w *= -0.15; } if (S.a < -MAX) { S.a = -MAX; if (S.w < 0) S.w *= -0.15; } }, place(q, b) { turnBy(q, X, b.st.a); } }); });
    s.guide = (bot, L) => { const k = 'w' + s.i + (L.z > 13 ? 1 : 0), z = L.z > 13 ? rows[1] : rows[0]; bot.mem[k] ??= Math.floor(bot.R() * n); return [(bot.mem[k] - 1) * gx + bot.lane * 0.9, Math.max(L.z + 5, L.z < z - 6 ? z : 0)]; };
  },
  // 8. 밟으면 꺼지는 뽁뽁이
  tiles(s, o, R) {
    const g = 2.75, nx = 5, nz = o.n || 8, w = 2.42; s.L = nz * g + 3; s.W = nx * g; s.floor(0, 0, 0.75, s.W, 1.5); s.floor(0, 0, s.L - 0.75, s.W, 1.5); const gone = new Set(); for (let j = 1; j < nz - 1; j++) if (R() < 0.45) gone.add(j * nx + Math.floor(R() * nx));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (gone.has(j * nx + i)) continue; s.add({ kind: 'tile', p: [(i - 2) * g, -0.25, 1.5 + g / 2 + j * g], look: { w, i, j }, st: { t: -1, y: 0, v: 0 }, parts: [{ s: box(w, 0.5, w), role: 'floor' }],
      step(b, race, dt) { const S = b.st; if (S.t < 0) { if (race.phase !== 'count') for (const p of race.runners) if (p.ground === b) { S.t = 0; race.emit({ t: 'tileOn', b: b.id }); break; } S.y += (0 - S.y) * Math.min(1, dt * 9); } else { S.t += dt; if (S.t < 0.85) S.y = -0.05 - 0.04 * Math.sin(S.t * 60); else if (S.t < 2.45) { if (S.t - dt < 0.85) race.emit({ t: 'tileOff', b: b.id }); S.v = Math.max(-9, S.v - 22 * dt); S.y = Math.max(-5, S.y + S.v * dt); } else { S.v = 0; S.y += (0 - S.y) * Math.min(1, dt * 5); if (S.y > -0.06) S.t = -1; } } }, place(q, b) { q.p.y += b.st.y; }, live: (b) => b.st.y > -0.4 }); }
  },
  // 9. 굴러오는 귤 거슬러 오르기
  balls(s, o, R) {
    const L = 38, rise = 9.2, a = Math.atan2(rise, L - 4), W = 13.4, r = 1.08, v = 5.5 + (o.k || 0), sl = (L - 4) / Math.cos(a); s.L = L; s.W = W; s.dy = rise; s.floor(0, 0, 1, W, 2); s.floor(0, rise, L - 1, W, 2); s.floor(0, rise / 2, L / 2, W, sl + 0.1, { rx: -a, look: { pat: 'ramp' } });
    const yAt = (z) => clamp((z - 2) / (L - 4), 0, 1) * rise; s.rise = yAt; const lanes = [-4.95, -1.65, 1.65, 4.95], per = 5.8 - (o.k || 0) * 0.5; s.pipes = lanes;
    for (const e of [-1, 1]) s.add({ kind: 'rail', p: [e * (W / 2 - 0.05), rise / 2 + 0.25, L / 2], q: qx(Math.PI / 2 - a), look: { r: 0.32, l: sl, c: e > 0 ? 0 : 1 }, parts: [{ s: cap(0.32, sl - 0.64), role: 'solid' }] });
    lanes.forEach((x, i) => { const off = (i * 0.37 + R() * 0.12) * per; const T = (L + 5) / v + 0.62, N = Math.ceil(T / per); for (let k = 0; k < N; k++) s.add({ kind: 'orange', p: [x, 0, 0], look: { r, seed: i * 10 + k }, parts: [{ s: ball(r), role: 'hit', pow: 0.85 }], move: (t, q) => { const u = (frac((t + off) / (per * N) + k / N)) * per * N, F = 0.62, d = Math.max(0, u - F) * v, z = L - 0.6 - d; q.p.z = z; const over = Math.max(0, 0.4 - z); q.p.y = yAt(z) + r / Math.cos(a) * 1.0 - 0.02 - over * over * 1.6 - (d > L + 4.6 ? 30 : 0) + (u < F ? 4.0 * (1 - (u / F) * (u / F)) : 0); q.q.setFromAxisAngle(X, -d / r); q.p.x += Math.sin(d * 0.21 + i) * 0.12; } }); });
    rails(s, 0, 2.5, W); rails(s, L - 2.5, L, W, { y: rise }); // 비탈 위아래 끝까지 난간을 잇는다
    s.blocks = []; for (const [z, xs] of [[10, [-3.3, 3.3]], [18.5, [0]], [27, [-3.3, 3.3]]]) for (const x of xs) { s.blocks.push([x, z]); s.add({ kind: 'block', p: [x, yAt(z) + 0.6, z], rx: -a, look: { w: 1.05, h: 1.35, l: 0.8 }, parts: [{ s: box(1.05, 1.35, 0.8), role: 'solid' }] }); }
  },
  // 10. 뿅망치 사이 빠져나가기
  hammers(s, o, R) {
    const n = o.n || 4, gap = 6.0, W = 7.6, T = 3.5 - (o.k || 0) * 0.35, a0 = R(), r = 1.48, h = 2.5, len = 2.95; s.L = n * gap + 4; s.W = W; s.floor(0, 0, s.L / 2, W, s.L);
    // 한 바퀴: 들고 있기 → 움찔(예고) → 내려치기 → 눌러 두기 → 천천히 들기
    const ang = (u) => { u *= T; const up = 1.45; if (u < 0.75) return up; if (u < 1.15) return up + 0.16 * Math.sin((u - 0.75) / 0.4 * Math.PI * 0.5); if (u < 1.29) { const k = (u - 1.15) / 0.14; return (up + 0.16) * (1 - k * k); } if (u < 1.75) return 0.035 * Math.exp(-(u - 1.29) * 9) * Math.abs(Math.sin((u - 1.29) * 26)); const k = Math.min(1, (u - 1.75) / Math.max(0.4, T - 1.95)); return up * ease(k); };
    for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const z = 4.6 + i * gap, ph = a0 + i * 0.31 + (e > 0 ? 0.5 : 0), px = e * (len + 1.85); s.add({ kind: 'hammer', p: [px, h / 2, z], look: { e, r, h, len, i, z }, st: { ph, T }, parts: [{ s: cyl(r, h), p: [-e * len, 0, 0], role: 'hit', pow: 1.0, look: { head: 1 } }, { s: cap(0.17, len - r - 0.1), p: [-e * (len - r) / 2, 0, 0], q: qz(Math.PI / 2), role: 'hit', pow: 0.6 }], move: (t, q) => turnBy(q, Z, -e * ang(frac(t / T + ph))) }); }
    s.hamT = T; s.hamAt = (t, b) => frac(t / T + b.st.ph) * T; s.sides = n;
  },
  // 11. 물미끄럼틀
  slide(s, o, R) {
    const drop = o.drop ?? 12, L = o.L ?? 44, W = 9.4, flat = 5, run = L - 2 - flat, a = Math.atan2(drop, run), sl = run / Math.cos(a); s.L = L; s.W = W; s.dy = -drop; s.wet = true; const yAt = (z) => -clamp((z - 2) / run, 0, 1) * drop; s.rise = yAt;
    s.floor(0, 0, 1, W, 2); s.floor(0, -drop, L - flat / 2, W, flat, { look: { pat: 'pool' } }); s.add({ kind: 'chute', p: [0, -drop / 2 - 0.45 / Math.cos(a), 2 + run / 2], rx: a, look: { w: W, l: sl, h: 0.9 }, parts: [{ s: box(W, 0.9, sl + 0.16), role: 'floor', look: { wet: 1 } }] });
    for (const e of [-1, 1]) s.add({ kind: 'rail', p: [e * (W / 2 + 0.2), -drop / 2 + 0.42, 2 + run / 2], q: qx(Math.PI / 2 + a), look: { r: 0.62, l: sl + 1.2, c: 2 }, parts: [{ s: cap(0.62, sl), role: 'solid' }] });
    s.posts = []; const rows = [10, 17.5, 25, 32]; rows.forEach((z, i) => { const xs = i % 2 ? [-2.9, 0, 2.9] : [-1.45, 1.45]; for (const x of xs) { if (R() < 0.12) continue; s.posts.push([x, z]); s.add({ kind: 'bollard', p: [x, yAt(z) + 0.75, z], look: { r: 0.48, h: 1.7, i }, parts: [{ s: cap(0.48, 0.75), role: 'bump', pow: 0.8 }] }); } });
  },
  // 12. 오르락내리락 상자 타기
  lifts(s, o, R) {
    const n = o.n || 3, up = 2.25, d = 4.4, led = 2.5, wi = 3.5, gx = 4.0, T = 4.4 - (o.k || 0) * 0.5; s.L = 2.4 + n * (d + led + 0.3); s.W = 12; s.dy = up * n; s.floor(0, 0, 1.2, 12, 2.4); const lv = [];
    for (let r = 0; r < n; r++) { const z0 = 2.4 + r * (d + led + 0.3), y0 = r * up; lv.push([z0, y0]); s.floor(0, y0 + up, z0 + d + 0.2 + led / 2, 12, led + (r === n - 1 ? 0.1 : 0), { look: { ledge: 1 } }); const a0 = R(); for (let i = 0; i < 3; i++) { const ph = a0 + i * 0.36; s.add({ kind: 'lift', p: [(i - 1) * gx, y0 - 0.5, z0 + d / 2 + 0.06], look: { w: wi, l: d - 0.12, h: 1.0, r, i }, parts: [{ s: box(wi, 1.0, d - 0.12), role: 'floor' }], move: (t, q) => { const u = frac(t / T + ph); q.p.y += up * (u < 0.30 ? 0 : u < 0.52 ? ease((u - 0.30) / 0.22) : u < 0.80 ? 1 : 1 - ease((u - 0.80) / 0.20)); } }); } }
    s.rise = (z) => { let y = 0; for (const [a, b] of lv) if (z > a + d) y = b + up; else if (z > a) y = b + up * (z - a) / d; return y; };
    s.liftZ = lv.map(([z, y]) => [z, y, z + d]);
    s.guide = (bot, L) => { const r = lv.findIndex(([z]) => L.z < z + d + 0.15), t = bot.race.t; if (r < 0) return null; const [z0, y0] = lv[r]; const k = 'l' + s.i + r; if (L.z < z0 - 0.1) { let best = 1e9, bi = 1; for (let i = 0; i < 3; i++) { const b = s.bodies.find((q) => q.kind === 'lift' && q.look.r === r && q.look.i === i), low = b.cur.p.y - s.o.y + 0.5 - y0, sc = Math.abs((i - 1) * gx - L.x) * 0.35 + (low < 0.45 ? 0 : 3 + low) + (bot.mem[k] === i ? -0.8 : 0); if (sc < best) { best = sc; bi = i; } } bot.mem[k] = bi; const go = best < 3; return [(bi - 1) * gx + bot.lane * 0.8, go ? z0 + d * 0.55 : z0 - 0.75, go ? 0 : 1]; } const x = ((bot.mem[k] ?? 1) - 1) * gx, high = L.y - (y0 + up) > -0.42; void t; return high ? [x + bot.lane, z0 + d + 1.4] : [x + bot.lane * 0.8, z0 + d * 0.55, 1]; };
  },
  // 13. 풍선 기둥 숲
  bumps(s, o, R) {
    s.L = 27; s.W = 13; s.floor(0, 0, s.L / 2, s.W, s.L); rails(s, 0, s.L, s.W); const rows = [5, 10.3, 15.6, 20.9]; rows.forEach((z, j) => { const n = j % 2 ? 3 : 4, ph = R() * TAU, am = 1.35, T = 3.2 + R(); for (let i = 0; i < n; i++) s.add({ kind: 'bollard', p: [(i - (n - 1) / 2) * 3.35, 0.95, z], look: { r: 0.62, h: 1.9, i: i + j, move: 1 }, parts: [{ s: cap(0.62, 0.7), role: 'bump', pow: 1 }], move: (t, q) => { q.p.x += Math.sin(t / T * TAU + ph) * am * (j % 2 ? -1 : 1); } }); });
  },
  // 결승선: 받는 사람들이 기다리는 커다란 그물 주머니. 던져 넣어도 된다
  finish(s) {
    s.L = 24; s.W = 14; s.floor(0, 0, 12, 14, 24, { look: { pat: 'finish', line: 9.5 } }); rails(s, 0, 24, 14); for (const z of [3.0, 6.0]) s.add({ kind: 'hump', p: [0, -0.1, z], q: qz(Math.PI / 2), look: { r: 0.42, l: 13.2 }, parts: [{ s: cap(0.42, 12.4), role: 'solid' }] });
    s.goal = 9.5; s.arch = 9.5; s.add({ kind: 'wall', p: [0, 1.6, 23.6], look: { w: 14, h: 3.2, l: 0.8, pat: 'goal' }, parts: [{ s: box(14, 3.2, 0.8), role: 'solid' }] });
  },
  // 마지막: 상자 계단 꼭대기의 초인종을 먼저 누르기
  summit(s, o) {
    const n = o.n || 6, st = 0.84, d = 3.2, W = 9.6; s.L = 2 + n * d + 11; s.W = W; s.dy = n * st; s.floor(0, 0, 1, W, 2); for (let i = 0; i < n; i++) { const y = (i + 1) * st; s.floor(0, y, 2 + i * d + d / 2, W - i * 0.25, d + 0.02, { h: st + 0.9, kind: 'step', look: { i, n } }); }
    const y = n * st, z = 2 + n * d; s.floor(0, y, z + 5.5, W + 1.4, 11, { h: 1.3, look: { pat: 'summit' } }); s.rise = (q) => clamp(Math.ceil((q - 2) / d), 0, n) * st; s.goal = z + 5.8; s.goalR = [0, y, z + 7.6, 1.9]; s.add({ kind: 'house', p: [0, y + 1.9, z + 9.6], look: { w: 7.2, h: 3.8, l: 2.2 }, parts: [{ s: box(7.2, 3.8, 2.2), role: 'solid' }] }); s.house = [0, y, z + 8.5]; s.stand = [0, y, z + 5.2]; s.podium = s.add({ kind: 'podium', p: [0, y + 0.45, z + 5.2], look: { r: 1.0, h: 0.9 }, st: { on: 0 }, parts: [{ s: cyl(1.0, 0.9), role: 'floor' }], step() {}, place(q, b) { if (!b.st.on) q.p.y -= 60; } });
    s.guide = (bot, L) => (L.z > z - 1 ? [bot.lane * 0.4, z + 8] : null);
  },
};
void ball; void qy;
