// 이동, 점프, 잡기. 키보드 두 명, 게임패드, 손가락.
const K = { 1: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], jump: ['Space'], grab: ['KeyF', 'KeyE', 'KeyG', 'KeyJ'], give: ['KeyR', 'Backspace'] }, 2: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['Period', 'KeyK', 'Numpad0', 'NumpadDecimal'], grab: ['Slash', 'KeyL', 'Enter', 'NumpadEnter', 'Numpad1'], give: ['KeyP', 'Backspace'] } };
export class Input {
  constructor() {
    this.down = new Set(); this.pressed = new Set(); this.mouse = false; this.touch = { x: 0, z: 0, jump: false, grab: false, give: false, on: false }; this.padUsed = [false, false]; this.last = 'key';
    addEventListener('keydown', (e) => { if (e.target?.tagName === 'INPUT') return; if (!e.repeat) this.pressed.add(e.code); this.down.add(e.code); this.last = 'key'; if (/^(Arrow|Space|Slash|Period|Tab|Backspace|Enter)/.test(e.code) && !(e.target?.tagName === 'BUTTON' && /Enter|Space/.test(e.code))) e.preventDefault(); });
    addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('blur', () => { this.down.clear(); this.mouse = false; });
    addEventListener('mousedown', (e) => { if (e.button === 0 && !e.target.closest?.('button,input,a,.ui-block')) this.mouse = true; }); addEventListener('mouseup', () => { this.mouse = false; });
  }
  any(l) { return l.some((k) => this.down.has(k)); }
  hit(...c) { return c.some((k) => this.pressed.has(k)); }
  pads() { const g = [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected && p.mapping === 'standard'); return g; }
  // solo: 두 벌의 키를 한 명이 다 쓸 수 있다
  read(n) {
    const out = [], g = this.pads();
    for (let i = 0; i < n; i++) { const o = { x: 0, z: 0, jump: false, grab: false, giveup: false }; const maps = n === 1 ? [K[1], K[2]] : [K[i + 1]]; for (const m of maps) { o.x += (this.any(m.right) ? 1 : 0) - (this.any(m.left) ? 1 : 0); o.z += (this.any(m.down) ? 1 : 0) - (this.any(m.up) ? 1 : 0); o.jump ||= this.any(m.jump); o.grab ||= this.any(m.grab); o.giveup ||= this.any(m.give); } if (i === 0 && this.mouse) o.grab = true;
      const p = n === 1 ? g[0] : g.length > 1 ? g[i] : i === 1 ? g[0] : null; if (p) { const ax = p.axes[0] || 0, ay = p.axes[1] || 0, l = Math.hypot(ax, ay); if (l > 0.2) { o.x += ax; o.z += ay; } const b = (k) => p.buttons[k]?.pressed; o.x += (b(15) ? 1 : 0) - (b(14) ? 1 : 0); o.z += (b(13) ? 1 : 0) - (b(12) ? 1 : 0); o.jump ||= b(0); o.grab ||= b(2) || b(1) || b(5) || b(7) || b(4) || b(6); o.giveup ||= b(8) || b(3); if (l > 0.3 || p.buttons.some((q) => q.pressed)) this.last = 'pad'; }
      if (i === 0 && this.touch.on) { o.x += this.touch.x; o.z += this.touch.z; o.jump ||= this.touch.jump; o.grab ||= this.touch.grab; o.giveup ||= this.touch.give; }
      out.push(o); }
    return out;
  }
  // 배달 대회: 달리기, 점프, 녹기, 손(던지기·떼기), 붙이기
  race() {
    const t = this.touch, p = this.pads()[0], o = { x: 0, z: 0, jump: this.any(['Space']), act: this.any(['KeyF', 'KeyJ', 'KeyZ']) || this.mouse, put: this.any(['KeyE', 'KeyL', 'KeyX']), melt: this.any(['KeyC', 'KeyK', 'ShiftLeft', 'ShiftRight']) }; for (const m of [K[1], K[2]]) { o.x += (this.any(m.right) ? 1 : 0) - (this.any(m.left) ? 1 : 0); o.z += (this.any(m.down) ? 1 : 0) - (this.any(m.up) ? 1 : 0); }
    if (p) { const ax = p.axes[0] || 0, ay = p.axes[1] || 0, l = Math.hypot(ax, ay), b = (k) => p.buttons[k]?.pressed; if (l > 0.2) { o.x += ax; o.z += ay; } o.x += (b(15) ? 1 : 0) - (b(14) ? 1 : 0); o.z += (b(13) ? 1 : 0) - (b(12) ? 1 : 0); o.jump ||= b(0); o.melt ||= b(1) || b(5) || b(7); o.act ||= b(2); o.put ||= b(3); if (l > 0.3 || p.buttons.some((q) => q.pressed)) this.last = 'pad'; }
    if (t.on) { o.x += t.x; o.z += t.z; o.jump ||= t.jump; o.act ||= t.grab; o.put ||= t.put; o.melt ||= t.melt; } return o;
  }
  padHit() { let r = false; const g = this.pads(); this._pb ||= {}; for (const p of g) { const b = p.buttons[0]?.pressed || p.buttons[9]?.pressed; if (b && !this._pb[p.index]) r = true; this._pb[p.index] = b; const x = p.buttons[3]?.pressed; if (x && !this._px) this.padAlt = true; this._px = x; const y = p.buttons[1]?.pressed; if (y && !this._py) this.padB = true; this._py = y; const z = p.buttons[9]?.pressed; if (z && !this._ps) this.padS = true; this._ps = z; } return r; }
  // 첫 화면에서 패드로 고르기: 방향은 누르고 있으면 되풀이된다
  padNav(dt) { const p = this.pads()[0]; if (!p) return null; const b = (k) => p.buttons[k]?.pressed, ax = p.axes[0] || 0, ay = p.axes[1] || 0, x = (b(15) || ax > 0.55 ? 1 : 0) - (b(14) || ax < -0.55 ? 1 : 0), y = (b(13) || ay > 0.55 ? 1 : 0) - (b(12) || ay < -0.55 ? 1 : 0), k = `${x},${y}`, ok = b(0) || b(9); if (ok && !this._no) { this._no = true; this.last = 'pad'; return 'ok'; } this._no = ok; if (!x && !y) { this._nk = ''; return null; } if (k !== this._nk) { this._nk = k; this._nt = 0.42; return x ? [x, 0] : [0, y]; } this._nt -= dt; if (this._nt < 0) { this._nt = 0.16; return x ? [x, 0] : [0, y]; } return null; }
  end() { this.pressed.clear(); this.padAlt = this.padB = this.padS = false; }
}
