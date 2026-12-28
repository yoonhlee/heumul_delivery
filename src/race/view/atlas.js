// 글자 한 장: 딱지의 낱말, 옥상 간판, 도장, 문패. R = 글자, G = 덮는 넓이(테두리 포함)
import * as T from '../../../vendor/three.module.js';
import { SHORT, ADJ } from '../sim/item.js';

// 낱말마다 색 둘과 먹색: 딱지, 등짝, 문 앞 주문표, 화면 글씨가 모두 이 색을 쓴다
export const TAG = {
  heavy: { a: '#46566f', b: '#8296b3', ink: '#fff6df' }, floaty: { a: '#79cdf0', b: '#f2fbff', ink: '#17324a' }, slippery: { a: '#ffcf33', b: '#fff0a6', ink: '#4a2c08' },
  fragile: { a: '#e8432f', b: '#ffd9c9', ink: '#fffaf0' }, flopping: { a: '#12a08f', b: '#b6eedd', ink: '#fffdf2' }, bouncy: { a: '#ff7cab', b: '#ffd8e6', ink: '#5a1030' },
};
export const SIGNS = ['달동네이발관', '바다슈퍼', '별빛사진관', '꼭대기분식', '산복약국', '만물전파사', '햇살세탁소', '언덕목욕탕'];
const WORDS = [...ADJ.map((a) => SHORT[a]), ...SIGNS, '흐물택배 산동네영업소', '배달완료', '딴말!', '개구멍', '뛰어서 턱!', '꿀수박', '말도장', '안전제일', '당일배송', '주문', ...Array.from({ length: 12 }, (_, i) => String(i + 1))];
let A = null;
export function atlas() {
  if (A) return A; const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); const at = {}, rh = 170; let x = 0, y = 0; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const w of WORDS) { g.font = '128px "Black Han Sans", sans-serif'; const W = Math.ceil(g.measureText(w).width) + 56; if (x + W > S) { x = 0; y += rh; } g.strokeStyle = '#0f0'; g.lineWidth = 30; g.strokeText(w, x + W / 2, y + rh / 2 + 6); g.fillStyle = '#ff0'; g.fillText(w, x + W / 2, y + rh / 2 + 6); at[w] = { u: [x / S, 1 - (y + rh) / S, (x + W) / S, 1 - y / S], r: W / rh }; x += W + 4; }
  { // 도장 테두리: 모서리 둥근 네모 두 겹
    const W = 360, H = 330; if (x + W > S) { x = 0; y += rh; } const f = (d, r, w) => { g.lineWidth = w; g.strokeStyle = '#ff0'; g.beginPath(); g.roundRect(x + d, y + d, W - 2 * d, H - 2 * d, r); g.stroke(); }; f(16, 34, 18); f(40, 20, 6); at['#틀'] = { u: [x / S, 1 - (y + H) / S, (x + W) / S, 1 - y / S], r: W / H }; y += H - rh; }
  if (y + rh > S) console.error('글자판이 넘쳤다', y + rh);
  const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 8; return (A = { tex: t, at, rows: (y + rh) / S });
}
