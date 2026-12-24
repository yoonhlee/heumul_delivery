// 단어의 물리 법칙. 부사는 성질의 세기(s), 명사는 무게(r)를 정하고, 모든 형용사가 이 둘을 같은 방식으로 섞는다.
//   약한 부사여도 성질은 분명히 나타나고, 부사가 셀수록 확실히 세진다.
//   무게는 진짜 물리처럼 듣는다: 같은 힘이면 무거울수록 덜 움직이고(∝ 1/질량), 무거울수록 손과 바닥에 더 큰 짐이 된다(∝ 질량).
// 숫자는 여기 한 곳에만 둔다. 물리·봇·화면·시험이 모두 이 값을 본다.
export const REF = 30; // 이 무게(kg)를 1로 본다. 유리잔 0.37, 케이크·물고기 0.67, 기린·나무늘보 1.4, 냉장고 2.8

export function laws(combo) {
  const { s, noun, adj } = combo, r = noun.mass / REF, k = (s - 0.5) / 2; // k: 살짝 0 … 미친 듯이 1
  const inert = (p) => Math.pow(r, -p), load = (p) => Math.pow(r, p); // 무거울수록 작아지는 것 / 커지는 것
  const L = { s, r, k, mass: noun.mass, frag: noun.frag, tough: noun.tough, mu: 0.62, rest: 0.06, rise: 0, tug: 0 };
  switch (adj.id) {
    case 'floaty': // 부력: 놓으면 부사만큼 빨리 오른다. 같은 부력이면 무거울수록 천천히 뜬다.
      L.rise = (0.42 + 0.76 * (s - 0.5)) * inert(0.6); // m/s
      L.tug = 0.12 + 0.3 * L.rise; // 든 사람 몸무게 대비 위로 끄는 힘
      break;
    case 'flopping': // 근육 한 번의 힘: 가벼우면 높이 튀고, 무거우면 낮게 튀는 대신 줄을 세게 당긴다. 덩치가 크면 박자도 느리다.
      L.flopV = (2.15 + 2.1 * k) * inert(0.25); L.flopT = 2.9 * Math.pow(0.52 / 2.9, Math.pow(k, 0.72)) * load(0.12); L.yank = (0.5 + 0.35 * s) * load(0.4); L.loosen = 0.2 * s * load(0.12);
      break;
    case 'slippery': // 마찰: 부사만큼 매끈하고, 빨판이 버텨야 할 짐은 무게만큼 늘어난다.
      L.mu = 0.17 / (1 + s * 1.7); L.leak = (0.1 + 0.36 * s) * load(0.3);
      break;
    case 'heavy': // 납덩이를 넣은 듯 부사만큼 무게가 는다. 가벼운 명사도 손에 확 느껴지게 똑같이 더해지는 몫이 있다.
      L.mass = noun.mass * (1 + 0.5 * s) + 11 * s;
      break;
    case 'bouncy': // 용수철: 부사만큼 무르고 높이 튄다. 무거우면 느리고 크게 출렁이고, 가벼우면 빠르게 통통 튄다.
      L.rest = Math.min(0.72, (0.32 + 0.13 * s) * inert(0.08)); L.bounceV = (2.2 + 2.6 * s) * inert(0.18); L.bounceK = (0.75 + s * 0.42) * inert(0.1);
      L.slW = (7.4 - 0.95 * s) * inert(0.18); L.slZ = 0.2 - 0.045 * s; L.slG = (0.36 + 0.34 * s) * load(0.1); L.frag = noun.frag * 0.4; L.tough = noun.tough + 0.4 * s;
      L.toss = (2.9 + 0.95 * s) * inert(0.16); L.kick = 0.62 * inert(0.4); // 튀어 오르는 빠르기, 옆으로 밀려나는 빠르기
      break;
    case 'fragile': // 부딪힘 에너지 ½mv²: 부사만큼 약해지고, 무거울수록 낮은 속도에서도 금이 간다.
      L.frag = noun.frag * (1 + 0.72 * s); L.tough = noun.tough - 0.22 * s * load(0.25); L.press = (0.5 + 0.4 * s) * load(0.35);
      break;
  }
  // 체감 세기 0…1: 배달원의 자세·높이·흔들림이 모두 이 하나를 본다. 부사가 크게 정하고, 무게는 형용사마다 도와주거나(짐이 되는 것) 덜어 낸다(가벼울수록 잘 뜨고 튀는 것)
  // 함께 들기: 걸을 때 기우는 빠르기, 혼자 들 때 넘어가는 빠르기 (1초에 얼마나), 쏟았을 때 깎이는 체력, 갑자기 움직이면 쏠리는 정도, 한 명만 끌 때 쏠리는 빠르기
  L.tip = load(0.14) / (3.25 - 1.6 * k) * ({ flopping: 0.8, bouncy: 0.8, slippery: 1.08 }[adj.id] ?? 1); L.lone = load(0.16) / (3.7 - 1.7 * k); L.spill = (14 + 8 * k) * load(0.12) * ({ fragile: 1.15, slippery: 0.9, heavy: 0.95, flopping: 0.85 }[adj.id] ?? 1); L.sway = 0.085 + 0.05 * k; L.drag = 0.42 + 0.2 * k;
  const light = Math.min(1, inert(0.6) / 1.83), hefty = Math.min(1, Math.pow(r / 2.8, 0.5)), w = adj.id === 'floaty' || adj.id === 'bouncy' ? light : hefty;
  L.feel = k * (0.56 + 0.38 * w) + 0.06 + (w === hefty ? 0.12 : 0.03) * w; L.feel = Math.min(1, L.feel);
  return L;
}
