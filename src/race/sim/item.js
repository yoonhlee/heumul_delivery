// 이번 판 물건이 달리기를 어떻게 바꾸는가. 모두가 똑같은 물건을 이고 달리니 공평하다.
export const GRAV = 21;
const SIZE = { giraffe: [0.36, 0.34, 0.62], cake: [0.5, 0.42, 0.5], sloth: [0.42, 0.42, 0.42], fridge: [0.36, 0.5, 0.26], fish: [0.3, 0.3, 0.6], glass: [0.3, 0.45, 0.3] }; // 바닥에 떨어졌을 때의 몸집(반)
const SPEED = { giraffe: 0.975, cake: 1, sloth: 0.975, fridge: 0.95, fish: 1, glass: 1.01 };
const LINE = { // 한 줄 설명: 무엇이 달라지는지만
  heavy: ['느려지지만 남을 밀어내요', '아주 느리지만 부딪히면 불도저'], floaty: ['점프가 둥실 길어져요', '한 번 뛰면 한참 떠 있어요'], slippery: ['급하게 꺾으면 미끄러져요', '살살 돌아야 안 떨어뜨려요'], fragile: ['떨어뜨리면 깨져요', '살짝만 떨어져도 산산조각'], flopping: ['가끔 옆으로 팔딱 떠밀어요', '쉴 새 없이 옆으로 밀쳐 내요'], bouncy: ['점프가 높고 착지하면 또 튀어요', '용수철처럼 튀어 올라요'],
};
export function tune(c) {
  const s = c.s, a = c.adj.id, o = { id: c.noun.id, adj: a, s, size: SIZE[c.noun.id], speed: SPEED[c.noun.id], jump: 1, grav: 1, push: 1, slip: 0, fragile: 0, flop: 0, bounce: 0, rest: 0.25, fric: 0.7, throwK: 1, mass: 6, line: LINE[a][s > 1.6 ? 1 : 0] };
  if (a === 'heavy') { o.speed *= 1 - 0.052 * s; o.jump = 1 - 0.034 * s; o.push = 1 + 0.75 * s; o.throwK = 1 - 0.1 * s; o.mass = 14; o.rest = 0.05; }
  if (a === 'floaty') { o.grav = 1 - 0.185 * s; o.jump = 1 - 0.05 * s; o.throwK = 1.05; o.mass = 3; }
  if (a === 'slippery') { o.slip = 0.45 + 0.42 * s; o.fric = 0.02; }
  if (a === 'fragile') o.fragile = 0.4 + 0.45 * s;
  if (a === 'flopping') { o.flop = 1.5 + 1.15 * s; o.flopT = 3.5 - 0.62 * s; }
  if (a === 'bouncy') { o.bounce = 0.3 + 0.17 * s; o.jump = 1 + 0.045 * s; o.rest = 0.82; }
  o.vJ = 7.15 * o.jump; o.g = GRAV * o.grav; return o;
}
