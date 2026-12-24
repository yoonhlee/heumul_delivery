// 화면 글자: 평소엔 셋만(이름, 체력, 동료 이름). 나머지는 필요할 때만 나온다.
import { oneLiner, culpritText, mmss } from './lines.js';
import { MAP_IDS, DIFFS, levelOf, diffOf } from '../sim/level.js';
import { TOOL } from '../sim/tools.js';
const $ = (s, r = document) => r.querySelector(s), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const CHILI = '<svg viewBox="0 0 20 20"><path class="c" d="M5 5.2c3.6-1.7 7 .2 7.6 4.2.4 3 1.700 5.300 4.900 6.900-5.800 1.500-11-1-12.900-5.900C3.900 8.300 3.900 6.200 5 5.200z"/><path class="s" d="M8.600 5.100C8.400 3 7 1.900 5 2.200"/></svg>';
const PICKER = () => MAP_IDS.length * DIFFS.length < 2 ? '' : `<div id="maps" class="nav" role="radiogroup" aria-label="배달할 동네">${MAP_IDS.map((id) => `<button class="stamp" role="radio" data-map="${id}"><span class="paper"><i class="pic m-${id}"></i><span class="nm">${levelOf(id).name}</span><span class="dots">${DIFFS.map((d) => `<i class="h${d.id}" title="${d.name}">${d.name[0]}</i>`).join('')}</span></span><span class="mark" aria-hidden="true"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="25"/><circle cx="30" cy="30" r="17"/><path d="M20 31l7 7 13-15"/></svg></span></button>`).join('')}</div>
<div id="diffs" class="nav" role="radiogroup" aria-label="난이도">${DIFFS.map((d) => `<button class="heat h${d.id}" role="radio" data-diff="${d.id}"><span class="ch">${d.id ? CHILI.repeat(d.id) : CHILI.replace('<svg', '<svg class="mild"')}</span>${d.name}</button>`).join('')}</div><div id="pline" class="out" aria-live="polite"></div>`;
const HTML = () => `<div id="veil"><i></i><div class="blob"></div></div>
<div id="name" class="disp" aria-live="polite"></div><div id="hp"><i></i><b></b><span id="dish"><u></u></span></div><div id="tags"></div><div id="bubs"><div class="bub"></div><div class="bub"></div></div>
<div id="stamp" class="disp"><span class="out"></span><span class="out"></span><span class="out"></span></div>
<div id="hint"></div><div id="give" class="out"><span>포기하는 중</span><div><b></b></div></div>
<div id="touch"><div id="stick"><i><b></b></i></div><button class="tb" id="tj">점프</button><button class="tb" id="tg">잡기</button></div>
<div id="rcp"><div id="paper" class="ui-block"></div><div id="btns"><button class="btn pri" id="bNew">새 물건 뽑기 <kbd></kbd></button><button class="btn" id="bSame">같은 물건 다시 <kbd></kbd></button><button class="btn" id="bMap">첫 화면으로 <kbd></kbd></button></div></div>
<div id="title"><div><div id="logo" class="disp out" role="heading" aria-label="흐물 배달"><span>흐</span><span>물</span><i></i><span>배</span><span>달</span></div><div id="tag" class="out">딱 봐도 어려워 보이는 물건을 흐물흐물 나르는 게임</div></div>
<div id="menu">${PICKER()}<div class="row nav"><button class="pick" id="p1"><div class="t">혼자 하기</div><div class="k" id="k1"></div></button><button class="pick" id="p2"><div class="t">둘이 하기</div><div class="k" id="k2"></div></button></div><div class="row"><div id="names"><span>배달원</span><input id="n0" maxlength="6" aria-label="첫째 배달원 이름" autocomplete="off" spellcheck="false"><input id="n1" maxlength="6" aria-label="둘째 배달원 이름" autocomplete="off" spellcheck="false"></div><div id="best" hidden></div></div></div></div>
<div id="corner"><button id="bSnd" aria-label="소리 켜고 끄기"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path class="w" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12"/><path class="x" d="M17 9l5 6M22 9l-5 6"/></svg></button><button id="bPause" aria-label="잠깐 멈추기"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg></button></div>
<div id="pause"><div class="box"><h2>잠깐 쉬는 중</h2><table><tr><th></th><th>왼쪽 배달원</th><th>오른쪽 배달원</th></tr><tr><th>걷기</th><td>W A S D</td><td>방향키</td></tr><tr><th>점프</th><td>스페이스</td><td>. 또는 K</td></tr><tr><th>잡기</th><td>F 또는 마우스</td><td>/ 또는 L</td></tr><tr><th>포기</th><td>R 2초</td><td>P 2초</td></tr></table><button class="btn pri" id="bGo">계속하기</button><button class="btn" id="bGive">이번 판 포기하기</button><button class="btn" id="bHome">첫 화면으로</button></div></div>
<div id="load"><div class="blob"></div><div>창고 문 여는 중</div><div class="bar"><b></b></div></div>`;
export class UI {
  constructor(root) {
    this.root = root; root.innerHTML = HTML(); for (const k of ['name', 'hp', 'tags', 'stamp', 'hint', 'give', 'rcp', 'paper', 'btns', 'title', 'corner', 'pause', 'load', 'touch', 'veil']) this[k] = $('#' + k, root); this.hpB = $('#hp b', root); this.hpI = $('#hp i', root); this.dish = $('#dish', root); this.ball = $('#dish u', root); this.bubs = [...$('#bubs', root).children].map((el) => ({ el, t: 0 })); this.lag = 1; this.words = [...this.stamp.children]; this.T = [];
    const tch = matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches;
    if (tch) { $('#k1').innerHTML = '왼쪽 <b>동그라미</b>로 걷기<br>오른쪽 <b>점프</b> · <b>잡기</b> 단추'; $('#k2').innerHTML = '한 화면에서 같이 해요<br><b>키보드</b>나 <b>패드</b>를 연결해 주세요'; }
    else $('#k1').innerHTML = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 걷기<br><kbd>스페이스</kbd> 점프 &nbsp;<kbd>F</kbd> 꾹 눌러 잡기', $('#k2').innerHTML = '둘째는 <kbd>방향키</kbd> 걷기<br><kbd>.</kbd> 점프 &nbsp;<kbd>/</kbd> 꾹 눌러 잡기';
  }
  $(s) { return $(s, this.root); }
  after(ms, f) { this.T.push([ms / 1000, f]); }
  update(dt) { for (const b of this.bubs) if (b.t > 0 && (b.t -= dt) <= 0) b.el.classList.remove('on'); const L = this.T; this.T = []; for (const e of L) { e[0] -= dt; if (e[0] <= 0) e[1](); else this.T.push(e); } }
  progress(k) { $('#load .bar b').style.width = `${Math.round(k * 100)}%`; if (k >= 1) this.load.classList.add('off'); }
  // 동네와 매운맛 고르기
  picker(on) { this.nr = MAP_IDS.length * DIFFS.length < 2 ? 0 : 2; this.nc = [0, 0, 0]; for (const b of this.root.querySelectorAll('.stamp')) b.addEventListener('click', () => on.map(b.dataset.map)); for (const b of this.root.querySelectorAll('.heat')) b.addEventListener('click', () => on.diff(+b.dataset.diff)); }
  select(pick, rec) {
    const lv = levelOf(pick.map), D = diffOf(pick.diff), r = rec(pick.map, pick.diff); this.cur = pick; for (const b of this.root.querySelectorAll('.stamp')) { const on = b.dataset.map === pick.map; b.classList.toggle('sel', on); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; b.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('done', (rec(b.dataset.map, i)?.n || 0) > 0)); }
    for (const b of this.root.querySelectorAll('.heat')) { const on = +b.dataset.diff === pick.diff; b.classList.toggle('sel', on); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }
    if ($('#pline')) $('#pline').innerHTML = `<span>${lv.line}</span><span>${D.line[0]}</span>`; const B = $('#best'); B.hidden = !r?.n; if (r?.n) B.innerHTML = `${D.name} 최고 <b>${'★'.repeat(r.s)}</b><u>${'★'.repeat(3 - r.s)}</u> ${mmss(r.t)}`;
  }
  // 화살표·패드로 줄과 칸을 옮긴다. 동네와 맛은 옮기는 대로 바로 골라진다
  nav(dx, dy) {
    const rows = [...this.title.querySelectorAll('.nav')], at = rows.findIndex((r) => r.contains(document.activeElement)); let r = at < 0 ? this.nr : at; const first = at < 0, kids = (i) => [...rows[i].children], live = (i) => rows[i].id !== ''; /* 동네·맛 줄은 옮기는 대로 골라진다 */ if (!first && dy) r = Math.max(0, Math.min(rows.length - 1, r + dy)); let c = kids(r).findIndex((b) => (live(r) ? b.classList.contains('sel') : b === document.activeElement)); if (c < 0) c = this.nc[r] || 0; if (!first && dx) c = Math.max(0, Math.min(kids(r).length - 1, c + dx)); this.nr = r; this.nc[r] = c; const b = kids(r)[c]; b.focus({ preventScroll: true }); this.title.classList.add('keys'); if (dx && !first && live(r) && !b.classList.contains('sel')) b.click(); }
  veilOn(id, on) { if (on) this.veil.firstChild.className = `m-${id}`; this.veil.classList.toggle('on', on); }
  setTags(names) { this.tags.innerHTML = names.map((n, i) => `<div class="tag out p${i}" data-i="${i}" style="opacity:0">${esc(n)}</div>`).join(''); this.tagEls = [...this.tags.children]; }
  // 머리 위 말풍선: 영— / 차!
  bubble(i, text, sec, cls = '') { const b = this.bubs[i]; if (!b) return; if (/say/.test(cls) && b.t > 0.2 && !/say/.test(b.cls)) return; b.t = sec; b.cls = cls; b.el.className = 'bub'; void b.el.offsetWidth; b.el.textContent = text; b.el.style.setProperty('--sec', sec + 's'); b.el.className = `bub on ${cls}`; }
  placeBubble(i, x, y) { const b = this.bubs[i]; if (b) b.el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; }
  // 기울기 접시: 구슬이 테두리에 닿으면 쏟아진다
  setLean(x, y, m, on) { this.dish.classList.toggle('on', on && m > 0.12); this.dish.classList.toggle('warn', m > 0.5); this.dish.classList.toggle('bad', m > 0.76); this.ball.style.transform = `translate(${(x * 100).toFixed(1)}%,${(y * 100).toFixed(1)}%)`; }
  place(el, x, y, on) { el.style.opacity = on ? '' : 0; if (on) el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; }
  setHp(hp, on) { this.hp.classList.toggle('on', on); const k = Math.max(0, hp / 100); this.lag += (k - this.lag) * 0.08; if (this.lag < k) this.lag = k; this.hpB.style.transform = `scaleX(${k})`; this.hpI.style.transform = `scaleX(${this.lag})`; this.hp.classList.toggle('mid', hp < 70 && hp >= 35); this.hp.classList.toggle('low', hp < 35); }
  setName(c) { if (c) { const w = c.adv.ko; this.name.innerHTML = c.name.startsWith(w) ? `<b class="ad a${Math.min(4, Math.round((c.s - 0.5) * 2.4))}">${esc(w)}</b>${esc(c.name.slice(w.length))}` : esc(c.name); } this.name.classList.toggle('on', !!c); this.name.classList.remove('sm'); if (c) this.name.classList.toggle('rare', !!c?.rare); }
  clearStamp() { this.stamp.classList.remove('out2', 'rare'); this.words.forEach((w) => { w.className = 'out'; w.textContent = ''; }); }
  stampWord(i, text, rare) { this.stamp.classList.toggle('rare', !!rare); const w = this.words[i]; w.textContent = text; void w.offsetWidth; w.classList.add('on'); }
  stampOut() { this.stamp.classList.add('out2'); }
  say(t) { if (t === this._h) return; this._h = t; if (t) this.hint.textContent = t; this.hint.classList.toggle('on', !!t); }
  giving(k, both) { this.give.classList.toggle('on', k > 0.02); this.give.firstChild.textContent = both ? '포기하는 중' : '둘 다 눌러야 포기돼요'; $('b', this.give).style.transform = `scaleX(${Math.min(1, k)})`; }
  receipt(res, names, no, rnd, onPrint, keys) {
    const [who, why] = res.ok ? [null, ''] : culpritText(res, names), nm = (l) => l.map((i) => names[i]).join(', '); const d = new Date(), z = (n) => String(n).padStart(2, '0');
    const row = (a, b) => `<dt>${a}</dt><dd>${esc(b)}</dd>`; const most = res.most ? `${nm(res.most.who)}, ${res.most.n}번` : '아무도 안 놓침';
    this.paper.innerHTML = `<h1>배달 영수증</h1><div class="sub"><span>흐물택배 ${levelOf(res.map).shop}</span><span>제 ${no}호 · ${z(d.getHours())}:${z(d.getMinutes())}</span></div><hr><dl>${row('품명', res.combo.name)}${row('도구', TOOL[res.combo.adj.id].ko)}${row('상태', res.state)}${row('버틴 시간', mmss(res.time))}${row('어디서', res.ok ? '고객님 댁 앞' : res.section)}${DIFFS.length > 1 ? row('난이도', diffOf(res.diff).name + (res.rescued ? ' (풍선 1개)' : '')) : ''}${row('뽑은 사람', names[res.puller])}${row('제일 많이 놓친 손', most)}</dl><hr>${res.ok ? `<div class="stars" aria-label="별 ${res.stars}개">${[1, 2, 3].map((i) => (i <= res.stars ? '<b>★</b>' : '★')).join('')}</div><div class="big"><span>제일 오래 든 사람</span><strong class="${nm(res.longest).length > 5 ? 'long' : ''}">${esc(nm(res.longest))}</strong></div>` : `<div class="big"><span>범인</span><strong class="${who.length > 5 ? 'long' : ''}">${esc(who)}</strong></div>${why ? `<div class="why">(${why})</div>` : ''}`}<hr><div class="say">"${esc(oneLiner(res, rnd))}"</div><div id="bar"></div><div id="seal" class="${res.ok ? 'ok' : ''}">${res.ok ? '배달 완료' : res.state}</div>`;
    const c = document.createElement('canvas'); c.width = 190; c.height = 1; const g = c.getContext('2d'); g.fillStyle = '#26221f'; let x = 0; while (x < 190) { const w = 1 + Math.floor(rnd() * 3); g.fillRect(x, 0, w, 1); x += w + 1 + Math.floor(rnd() * 3); } $('#bar').style.backgroundImage = `url(${c.toDataURL()})`;
    $('#bNew kbd').textContent = keys[0]; $('#bSame kbd').textContent = keys[1]; $('#bNew kbd').hidden = !keys[0]; $('#bSame kbd').hidden = !keys[1]; $('#bMap kbd').textContent = keys[2]; $('#bMap kbd').hidden = !keys[2];
    { const n = 25, a = []; for (let i = 0; i <= n * 2; i++) a.push(`${(i / (n * 2) * 100).toFixed(2)}% ${i % 2 ? '0px' : 'calc(var(--u)*1.1)'}`); for (let i = n * 2; i >= 0; i--) a.push(`${(i / (n * 2) * 100).toFixed(2)}% calc(100% - ${i % 2 ? '0px' : 'calc(var(--u)*1.1)'})`); this.paper.style.setProperty('--zig', `polygon(${a.join(',')})`); }
    this.rcp.classList.add('on'); this.btns.classList.remove('on'); const P = this.paper, N = 13; P.style.transition = 'none'; P.style.transform = 'translateY(120%)'; for (let i = 1; i <= N; i++) this.after(70 * i + (i > 9 ? 40 : 0), () => { P.style.transition = 'transform .055s linear'; P.style.transform = `translateY(${120 * (1 - i / N)}%)`; onPrint?.(i / N); }); this.after(70 * N + 260, () => { $('#seal').classList.add('on'); onPrint?.(2); this.btns.classList.add('on'); });
  }
  hideReceipt() { this.rcp.classList.remove('on'); this.btns.classList.remove('on'); }
}
