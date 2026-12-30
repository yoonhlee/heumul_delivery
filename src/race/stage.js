// 첫 화면의 무대. 넷이 나란히 서서 딱지를 주거니 받거니 한다: 낱말이 붙으면 몸이 바뀐다는 것을 설명 없이 보여 준다.
import * as T from '../../vendor/three.module.js';
import { words } from './sim/item.js';

const X = [-0.72, -2.08, -3.44, -4.78], Z = [8.2, 7.4, 8.2, 7.5], NOUN = ['glass', 'fish', 'cake', 'fridge'], T1 = 2.3, V = () => new T.Vector3(), _p = V(), _a = {}, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// [던지는 사람, 맞는 사람, 낱말]. 떠오르는 말은 제목에 가리지 않는 가운데 사람에게
const ACT = [[2, 1, 'heavy'], [1, 2, 'floaty'], [1, 3, 'bouncy'], [3, 0, 'slippery'], [3, 1, 'flopping'], [1, 0, 'fragile'], [0, 3, 'heavy'], [3, 2, 'floaty'], [2, 1, 'bouncy'], [1, 0, 'slippery']];
export class Stage {
  constructor(M) {
    this.M = M; const race = this.race = M.race, s = this.s = race.course.start; this.t = 0; this.n = -1; this.hot = -9; this.done = false; this.wd = []; s.tiles = []; for (const b of s.bodies) if (b.kind === 'gate') b.st.k = 1; // 차단기는 올려 둔다
    const L = this.A = NOUN.map((n) => race.runners.find((r) => r.noun === n)); this.B = race.runners.filter((r) => !L.includes(r)); this.home = new Map(); L.forEach((r, i) => this._put(r, X[i], Z[i])); this.B.forEach((r, i) => { const k = i % 8, j = (i / 8) | 0; this._put(r, (k - 3.5) * 1.75 + (j ? 0.8 : 0), 18.6 + j * 2.1 + ((i * 7) % 3) * 0.3); });
    this.cam = s.toWorld(-1.9, 2.35, 0.95, V()); L[3].stick('flopping', null, 'self'); race.stage = (r, I) => this._act(r, I); race.setPhase('count'); race.ev.length = 0;
  }
  _put(r, x, z) { const p = this.s.toWorld(x, 0, z, V()); r.put(p, this.s.yaw + Math.PI); r.guard = r.safe = 0; this.home.set(r, p); }
  _act(r, I) { // 제자리로 돌아와 이쪽을 본다
    const h = this.home.get(r), dx = h.x - r.pos.x, dz = h.z - r.pos.z, d = Math.hypot(dx, dz); I.jump = false; if (r.jolted) return; if (d > 0.12) { const k = Math.min(0.55, d * 1.2) / d; I.x = dx * k; I.z = dz * k; } if (r.faceT <= 0.05 || !this.A.includes(r)) { r.faceT = 0.05; r.face = Math.atan2(this.cam.x - r.pos.x, this.cam.z - r.pos.z); }
    if (this.B.includes(r)) { const u = this.t - this.hot; r.cheer = u > 0.1 && u < 1.2; if (r.cheer && r.grounded && Math.sin(this.t * 9 + r.idx * 2.3) > 0.96) I.jump = true; }
  }
  step(dt) { // 박자마다 한 장
    this.t += dt; const n = Math.floor((this.t - 0.9) / T1), u = this.t - 0.9 - n * T1; if (n < 0) return; if (n >= ACT.length) { this.done = true; return; } const [a, b, adj] = ACT[n], r = this.A[a], to = this.A[b];
    if (n !== this.n) { this.n = n; this.fl = false; r.hand = adj; this.race.emit({ t: 'take', p: r.idx, adj, pos: r.pos.clone() }); } if (!this.fl && u > 0.62) { this.fl = true; r.hand = null; r.throwT = 0.34; r.faceT = 0.42; r.face = Math.atan2(to.pos.x - r.pos.x, to.pos.z - r.pos.z); to.guard = to.safe = 0; const f = this.race.fling(r, adj, to); f.v.multiplyScalar(0.7); this.hot = this.t + 0.2; }
  }
  // 카메라는 살짝 숨만 쉰다. 세로 화면에서는 가운데 셋만 크게
  frame(v, ui, al) {
    const rig = v.rig, tall = v.stage.w < v.stage.h, s = this.s, q = Math.sin(this.t * 0.35) * 0.22; if (rig.mode !== 'free') rig.set('free'); rig.fP = tall ? s.toWorld(-2.76 + q, 3.1, 0.7, rig.fP || V()) : s.toWorld(-0.9 + q, 2.55, 0.95, rig.fP || V()); rig.fA = tall ? s.toWorld(-2.76, 0.85, 7.6, rig.fA || V()) : s.toWorld(-1.0, 1.42, 7.8, rig.fA || V()); rig.fF = tall ? 62 : 46; rig.fO = s.toWorld(-2.1, 0.9, 8, rig.fO || V());
    this.A.forEach((r, i) => { const w = words(r.word, r.noun), k = `${w.adv.ko}${r.word.adj}${r.noun}`; _p.copy(r.pos); const g = s.o.y; s.toWorld(X[i], 0, Z[i] - 0.95, _p); _p.y = g; v.project(_p, _a); ui.cap(i, k, `<i>${w.adv.ko}</i> <b class="${r.word.adj}">${w.adj.ko}</b> ${w.noun.ko}`, _a.x, _a.y, _a.on && (!tall || (i > 0 && i < 3)) ? 1 : 0); }); void al; void wrap;
  }
}
