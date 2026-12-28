// 말딱지에 적힌 낱말이 몸을 어떻게 바꾸는가. 낱말마다 좋은 점과 나쁜 점이 하나씩 있어서, 같은 딱지가 길에 따라 약도 되고 독도 된다.
export const GRAV = 21;
export const ADJ = ['heavy', 'floaty', 'slippery', 'fragile', 'flopping', 'bouncy'];
export const KO = { heavy: '무거운', floaty: '둥둥 뜨는', slippery: '미끄러운', fragile: '깨지기 쉬운', flopping: '팔딱거리는', bouncy: '출렁이는' };
// 딱지에 크게 적는 짧은 말
export const SHORT = { heavy: '무거운', floaty: '둥둥', slippery: '미끌', fragile: '깨질라', flopping: '팔딱', bouncy: '출렁' };
// 세기 셋: 물건이 타고난 말은 '살짝', 딱지를 붙이면 '꽤', 같은 말을 또 붙이면 '엄청'
export const ADV = ['', '살짝', '꽤', '엄청'], ADVID = ['', 'slightly', 'quite', 'very'];
const S = [0, 0.5, 1.1, 2.0];
export const GOOD = { heavy: '바람에도 끄떡없고 다 부숴요', floaty: '한 번에 멀리 뛰어요', slippery: '빠르게 미끄러져요', fragile: '몸이 가벼워 빨라요', flopping: '옆 사람을 쳐내요', bouncy: '높이 튀어 올라요' };
export const BAD = { heavy: '느리고 낮게 뛰어요', floaty: '바람에 날아가요', slippery: '잘 못 꺾어요', fragile: '부딪히면 와장창', flopping: '제멋대로 튀어요', bouncy: '쉴 새 없이 튀어요' };

// 손에 든 딱지 옆에 적는 짧은 말: 내게 붙이면 / 앞사람에게 던지면
export const MINE = { heavy: '다 부숴요', floaty: '멀리 뛰어요', slippery: '빨라져요', fragile: '가볍고 빨라요', flopping: '옆을 쳐내요', bouncy: '높이 뛰어요' };
export const FOE = { heavy: '느려져요', floaty: '바람에 날려요', slippery: '못 꺾어요', fragile: '잘 깨져요', flopping: '멋대로 튀어요', bouncy: '계속 튀어요' };

const memo = {};
export function tune(adj, lv) {
  const k = adj + lv; if (memo[k]) return memo[k];
  const s = S[lv], o = { adj, lv, s, speed: 1, grip: 1, jump: 1, grav: 1, push: 1, wind: 1, brk: 1, frag: 0, flop: 0, flopT: 9, bounce: 0, load: 1 };
  if (adj === 'heavy') { o.speed = 1 - 0.07 * s; o.jump = 1 - 0.04 * s; o.push = 1 + 0.75 * s; o.wind = Math.max(0, 1 - 0.95 * s); o.brk = lv > 1 ? 9 : 2; o.load = 1 + 2 * s; }
  if (adj === 'floaty') { o.speed = 1 - 0.012 * s; o.grav = 1 - 0.2 * s; o.jump = 1 - 0.03 * s; o.wind = 1 + 0.75 * s; o.load = 1 - 0.45 * s; }
  if (adj === 'slippery') { o.speed = 1 + 0.05 * s; o.grip = 1 - 0.38 * s; }
  if (adj === 'fragile') { o.speed = 1 + 0.045 * s; o.frag = lv; o.load = 0.8; }
  if (adj === 'flopping') { o.flop = 1.2 + 1.15 * s; o.flopT = 3.7 - 0.95 * s; }
  if (adj === 'bouncy') { o.bounce = 0.3 + 0.17 * s; o.jump = 1 + 0.055 * s; }
  o.vJ = 7.15 * o.jump; o.g = GRAV * o.grav; return (memo[k] = o);
}
export const say = (w, noun = '') => `${ADV[w.lv]} ${KO[w.adj]}${noun ? ' ' + noun : ''}`;
export const THING = { giraffe: '기린', cake: '케이크', sloth: '나무늘보', fridge: '냉장고', fish: '물고기', glass: '유리잔' };
// 세 낱말로 나눈다: 부사, 형용사, 명사
export const words = (w, noun) => ({ adv: { id: ADVID[w.lv], ko: ADV[w.lv] }, adj: { id: w.adj, ko: KO[w.adj] }, noun: { id: noun, ko: THING[noun] }, name: say(w, THING[noun]) });
