// 영수증 글: 범인 이유와 한줄평
import { TOOL } from '../sim/tools.js';
const LOST = { net: '채를 놓쳤어', lasso: '줄을 놓쳤어', plunger: '빨판이 둘 다 떨어졌어', strap: '힘이 다 빠졌어', tray: '쟁반을 너무 흔들었어' }; // 도구마다 놓치는 까닭이 다르다
const recent = []; // 최근에 나온 말은 피한다
const pick = (l, r) => { const f = l.filter((x) => !recent.includes(x)), m = f.length ? f : [...l].sort((a, b) => recent.lastIndexOf(a) - recent.lastIndexOf(b)).slice(0, Math.ceil(l.length / 2)), v = m[Math.floor(r() * m.length) % m.length]; recent.push(v); if (recent.length > 8) recent.shift(); return v; };
const LINES = {
  break: ['고객님이 울고 계십니다', '조립식인 줄 알았습니다', '배송은 됐습니다. 여러 번에 나눠서요', '"파손 주의" 스티커도 깨졌습니다', '지금부터 퍼즐로 분류합니다', '포장지는 무사합니다. 없었으니까요'],
  fall: ['바다로 배달됐습니다', '받는 분: 물고기', '중력이 먼저 받아 갔습니다', '주소는 맞는데 높이가 틀렸습니다', '갈매기가 서명했습니다', '수심 배송은 추가 요금입니다'],
  ascend: ['하늘나라 배달은 추가 요금입니다', '우주에서 반송될 예정입니다', '위성이 수령했습니다', '배달지 고도를 확인해 주세요', '잡고 있으라고 했잖아요'],
  giveup: ['물건보다 사람이 먼저 지쳤습니다', '합의하에 없던 일로 합니다', '포기도 배송 상태의 하나입니다', '물건은 그 자리에서 잘 지낸답니다'],
};
// 동네마다 떨어진 곳이 다르다. wet: 물에 빠졌을 때
const FALL = {
  hill: ['옆집 옥상으로 오배송됐습니다', '지름길이라고 했습니다'],
  snow: ['눈 속에 보관 중입니다. 봄에 찾아가세요', '산 아래 지점으로 이관됐습니다', '냉동 보관 상태는 최상입니다', '눈사람이 대신 받았습니다', '썰매를 탄 건 물건뿐입니다'],
  neon: ['아랫길 포장마차로 오배송됐습니다', '택시 지붕에 배달됐습니다', '1층 손님이 먼저 받으셨습니다', '비보다 빨리 떨어졌습니다', '승강기보다 빨랐습니다'],
  canyon: ['천 년 뒤에 유물로 발굴됩니다', '독수리가 서명했습니다', '메아리만 돌아왔습니다', '협곡 바닥에 잘 보관 중입니다'],
  river: ['강물이 먼저 받아 갔습니다', '하류 지점으로 이관됐습니다', '래프팅은 추가 요금입니다'],
};
const SEA = /바다|물고기|갈매기|수심|귀가/;
const NOUN = {
  giraffe: { ok: ['현관문은 기린 키로 재지 않았습니다', '고객님 댁 천장이 걱정입니다'], break: ['목이 길어서 슬픈 조각들', '기린은 끝까지 평온했습니다'], fall: ['목만 먼저 도착했습니다'], ascend: ['키가 더 컸습니다'] },
  cake: { ok: ['촛불은 고객님이 끄시면 됩니다', '손가락 자국은 장식입니다'], break: ['생일이 없던 일이 됐습니다', '촛불보다 먼저 꺼졌습니다'], fall: ['갈매기의 생일을 축하합니다'] },
  sloth: { ok: ['본인은 아직 출발 전인 줄 압니다', '걸어왔으면 내년에 도착했습니다'], break: ['나무늘보는 아직 눈치채지 못했습니다'], fall: ['떨어지는 중에도 하품을 했습니다'], ascend: ['태어나서 제일 빨랐습니다'] },
  fridge: { ok: ['안에 있던 달걀까지 무사합니다', '설치는 셀프입니다'], break: ['반찬까지 전부 배달 완료'], fall: ['김치가 바다에 간을 했습니다'], ascend: ['냉장고가 구름을 얼리는 중입니다'] },
  fish: { ok: ['바다를 두고 굳이 배달시키셨습니다', '물은 별도 구매입니다'], break: ['회는 주문하신 적이 없습니다'], fall: ['물고기가 별점 다섯 개를 줬습니다', '사실상 귀가입니다'], ascend: ['날치였을지도 모릅니다'] },
  glass: { ok: ['심장은 저희가 졸였습니다', '설거지는 고객님 몫입니다'], break: ['건배!', '투명해서 더 안 보이게 됐습니다'], fall: ['바다에게 한 잔 권했습니다'] },
};
const OK = { 3: ['고객님이 의심하기 시작했습니다', '이게 되네', '누가 봐도 우연입니다', '흠집 하나 없음. 사람만 빼고', '이 영수증은 액자에 넣으세요'], 2: ['고객님이 금을 디자인으로 아십니다', '약간의 사용감이 있습니다', '테이프 값은 별도입니다', '살살 다루라고 전해 주세요'], 1: ['숨 쉬면 깨집니다', '도착은 했습니다. 도착만요', '고객님, 재채기 금지입니다', '문 닫는 소리에 조심하세요'] };
export function oneLiner(res, rnd) {
  const own = NOUN[res.combo.noun.id]; if (res.ok) { if (res.rescued && rnd() < 0.6) return '풍선값은 배달비에 포함됐습니다'; if (res.diff === 3 && rnd() < 0.5) return pick(['불맛인데 안 매우신가 봅니다', '손에서 연기가 납니다', '이 정도면 흐물이 아니라 단단입니다'], rnd); return pick(res.stars === 3 && rnd() < 0.4 ? own.ok : OK[res.stars], rnd); }
  const sea = res.map === 'hill' && res.wet, n = (own?.[res.kind] || []).filter((x) => sea || res.kind !== 'fall' || !SEA.test(x)); if (n.length && rnd() < 0.45) return pick(n, rnd);
  if (res.kind === 'fall' && !sea) return pick(LINES.fall.filter((x) => !SEA.test(x)).concat(res.wet ? FALL.river : FALL[res.map]), rnd); return pick(LINES[res.kind], rnd);
}
export function culpritText(res, names) {
  const c = res.culprit; if (c.why === 'giveup') return ['공동 포기', '']; if (c.why === 'gravity') return ['중력', '아무도 안 잡고 있었어'];
  const let_go = c.how === 'yo' ? '영차에 대답을 안 했어' : c.how === 'left' ? '혼자 두고 가 버렸어' : c.how === 'tip' ? '한쪽으로 쏟아졌어' : c.how === 'fall' ? '넘어지면서 놓쳤어' : c.how === 'slip' ? LOST[TOOL[res.combo?.adj.id]?.id] || '손에서 미끄러졌어' : '마지막으로 손을 놨어';
  const n = c.who.map((i) => names[i]).join(', ');
  if (c.why === 'slip') return c.who.length > 1 ? [n, c.how === 'tip' ? '영차가 늦었어' : '거의 동시에 손을 놨어'] : [n, let_go]; return [n, c.who.length > 1 ? '끝까지 들고 있었어' : '그때 혼자 들고 있었어'];
}
export const mmss = (t) => `${Math.floor(t / 60)}분 ${String(Math.floor(t % 60)).padStart(2, '0')}초`;
