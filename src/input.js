// 이동, 점프, 잡기. 키보드 두 명, 게임패드, 손가락.
const K = { 1: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], jump: ['Space'], grab: ['KeyF', 'KeyE', 'KeyG', 'KeyJ'], give: ['KeyR', 'Backspace'] }, 2: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['Period', 'KeyK', 'Numpad0', 'NumpadDecimal'], grab: ['Slash', 'KeyL', 'Enter', 'NumpadEnter', 'Numpad1'], give: ['KeyP', 'Backspace'] } };
export class Input {
  constructor() {
    this.down = new Set(); this.pressed = new Set(); this.mouse = false; this.touch = { x: 0, z: 0, jump: false, grab: false, give: false, on: false }; this.last = 'key'; this.main = this.join = null;
    addEventListener('keydown', (e) => { if (e.target?.tagName === 'INPUT') return; if (!e.repeat) this.pressed.add(e.code); this.down.add(e.code); this.last = 'key'; if (/^(Arrow|Space|Slash|Period|Tab|Backspace|Enter)/.test(e.code) && !(e.target?.tagName === 'BUTTON' && /Enter|Space/.test(e.code))) e.preventDefault(); });
    addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('blur', () => { this.down.clear(); this.mouse = false; });
    addEventListener('mousedown', (e) => { if (e.button === 0 && !e.target.closest?.('button,input,a,.ui-block')) this.mouse = true; }); addEventListener('mouseup', () => { this.mouse = false; });
  }
  any(l) { return l.some((k) => this.down.has(k)); }
  hit(...c) { return c.some((k) => this.pressed.has(k)); }
  pads() { const g = [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected && p.mapping === 'standard'); return g; }
  // 손 하나(키보드 왼쪽 k1, 오른쪽 k2, 패드 pad0·pad1)가 지금 누르고 있는 것
  src(id) {
    const o = { x: 0, z: 0, jump: false, grab: false, giveup: false }, m = id === 'k1' ? K[1] : id === 'k2' ? K[2] : null;
    if (m) { o.x = (this.any(m.right) ? 1 : 0) - (this.any(m.left) ? 1 : 0); o.z = (this.any(m.down) ? 1 : 0) - (this.any(m.up) ? 1 : 0); o.jump = this.any(m.jump); o.grab = this.any(m.grab) || (id === 'k1' && this.mouse); o.giveup = this.any(m.give); return o; }
    const p = this.pads()[+id.slice(3)]; if (!p) return o; const ax = p.axes[0] || 0, ay = p.axes[1] || 0, l = Math.hypot(ax, ay), b = (k) => p.buttons[k]?.pressed; if (l > 0.2) { o.x += ax; o.z += ay; } o.x += (b(15) ? 1 : 0) - (b(14) ? 1 : 0); o.z += (b(13) ? 1 : 0) - (b(12) ? 1 : 0); o.jump = !!b(0); o.grab = !!(b(2) || b(1) || b(5) || b(7) || b(4) || b(6)); o.giveup = !!(b(8) || b(3)); if (l > 0.3 || p.buttons.some((q) => q.pressed)) this.last = 'pad'; return o;
  }
  // 자리마다 어떤 손을 쓰는지. 둘이면 패드가 하나일 때 둘째가 쓴다
  seats(solo) { if (!solo) return this.pads().length > 1 ? [['k1', 'pad0'], ['k2', 'pad1']] : [['k1'], ['k2', 'pad0']]; return this.join ? [['k1', 'k2', 'pad0', 'pad1'].filter((x) => x !== this.join), [this.join]] : [['k1', 'k2', 'pad0', 'pad1']]; }
  read(solo) {
    const out = this.seats(solo).map((ids) => { const o = { x: 0, z: 0, jump: false, grab: false, giveup: false }; for (const id of ids) { const q = this.src(id); o.x += q.x; o.z += q.z; o.jump ||= q.jump; o.grab ||= q.grab; o.giveup ||= q.giveup; if (solo && !this.main && (q.x || q.z || q.grab)) this.main = id; } return o; });
    if (this.touch.on) { const o = out[0], t = this.touch; o.x += t.x; o.z += t.z; o.jump ||= t.jump; o.grab ||= t.grab; o.giveup ||= t.give; } return out;
  }
  // 혼자 하던 중에 다른 손이 잡기를 꾹 누르고 있는지: 친구가 왔다
  other() { if (!this.main || this.join) return null; for (const id of ['k1', 'k2', 'pad0', 'pad1']) if (id !== this.main && !(this.main === 'k1' && id === 'k1') && this.src(id).grab) return id; return null; }
  padHit() { let r = false; const g = this.pads(); this._pb ||= {}; for (const p of g) { const b = p.buttons[0]?.pressed || p.buttons[9]?.pressed; if (b && !this._pb[p.index]) r = true; this._pb[p.index] = b; const x = p.buttons[3]?.pressed; if (x && !this._px) this.padAlt = true; this._px = x; const y = p.buttons[1]?.pressed; if (y && !this._py) this.padB = true; this._py = y; } return r; }
  // 첫 화면에서 패드로 고르기: 방향은 누르고 있으면 되풀이된다
  padNav(dt) { const p = this.pads()[0]; if (!p) return null; const b = (k) => p.buttons[k]?.pressed, ax = p.axes[0] || 0, ay = p.axes[1] || 0, x = (b(15) || ax > 0.55 ? 1 : 0) - (b(14) || ax < -0.55 ? 1 : 0), y = (b(13) || ay > 0.55 ? 1 : 0) - (b(12) || ay < -0.55 ? 1 : 0), k = `${x},${y}`, ok = b(0) || b(9); if (ok && !this._no) { this._no = true; this.last = 'pad'; return 'ok'; } this._no = ok; if (!x && !y) { this._nk = ''; return null; } if (k !== this._nk) { this._nk = k; this._nt = 0.42; return x ? [x, 0] : [0, y]; } this._nt -= dt; if (this._nt < 0) { this._nt = 0.16; return x ? [x, 0] : [0, y]; } return null; }
  end() { this.pressed.clear(); this.padAlt = this.padB = false; }
}
