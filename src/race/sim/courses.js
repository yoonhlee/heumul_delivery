// 판마다 달리는 지붕길. 같은 자리에 구간 후보를 여럿 두어서 할 때마다 조금씩 달라진다.
// goalAt 은 마지막 문 앞의 자리(세상 좌표). 구간이 바뀌어 길이가 달라져도 도착지는 늘 같다.
export const COURSES = {
  down: { id: 'down', name: '내리막 지붕길', rule: '문은 열두 개. 딱지 붙은 문은 말이 같아야 열려요', sky: 'day', pal: 0, doors: 12, goalAt: [112, 9.4, -13], yaw: 1.83,
    segs: [['start'], ['roofs', { dy: -0.75 }], ['pad', { turn: -0.24, drop: 1.4 }], ['boxes', { rows: 2 }], ['pad', { turn: 0.3, drop: 1.2 }], [['jars', 'signs']], ['pad', { turn: -0.26, drop: 0.8 }], ['slide', { drop: 11 }], ['pad', { turn: 0.2, drop: 1.0 }], [['laundry', 'signs']], ['pad', { turn: -0.12, drop: 0.7, last: 1 }], ['porch', { n: 12, order: 1, some: 7 }]] },
  wind: { id: 'wind', name: '바람골 빨랫길', rule: '문마다 주문이 달라요. 딱 맞는 딱지를 붙여요', sky: 'gold', pal: 1, doors: 6, goalAt: [-86, 17.6, -2], yaw: -1.62,
    segs: [['start'], ['laundry'], ['pad', { turn: 0.22, drop: 0.5 }], ['wind'], ['pad', { turn: -0.3, drop: 0.6 }], ['lines'], ['pad', { turn: 0.26, drop: 0.5 }], ['press'], ['pad', { turn: -0.28, drop: 0.6 }], [['slates', 'planks', 'drums']], ['pad', { turn: 0.14, drop: 0.4, last: 1 }], ['porch', { n: 6, order: 1 }]] },
  top: { id: 'top', name: '꼭대기집', rule: '문은 딱 하나. 마지막에 붙은 딱지가 정해요', sky: 'dusk', pal: 2, doors: 1, goalAt: [78, 39.2, 50], yaw: 1.2,
    segs: [['start'], [['lines', 'drums']], ['pad', { turn: 0.3 }], ['stairs'], ['pad', { turn: -0.34 }], ['lifts'], ['pad', { turn: 0.3 }], [['slates', 'mallets', 'wind']], ['pad', { turn: -0.2, last: 1 }], ['summit', { order: 1 }]] },
};
