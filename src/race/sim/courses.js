// 라운드마다 달리는 코스. 같은 자리에 구간 후보를 여럿 두어서 할 때마다 조금씩 달라진다.
export const COURSES = {
  wall: { id: 'wall', name: '상자벽 대소동', rule: '빈 상자벽을 뚫고 달려요', sky: 'day', pal: 0, origin: [6, 15.5, -262], yaw: -0.05,
    segs: [['start'], ['doors', { rows: [3, 2, 2] }], ['pad', { turn: 0.32 }], [['belts']], ['pad', { turn: -0.42 }], [['sweep', 'bumps']], ['pad', { turn: 0.3 }], ['slide', { drop: 11.5 }], ['finish']] },
  sway: { id: 'sway', name: '출렁출렁 항구', rule: '흔들리는 것들 사이로 건너요', sky: 'gold', pal: 1, origin: [-70, 6.5, -214], yaw: 0.62,
    segs: [['start'], ['discs'], ['pad', { turn: -0.3 }], ['pend'], ['pad', { turn: 0.36 }], [['seesaw', 'tiles']], ['pad', { turn: -0.4 }], ['hammers'], ['finish']] },
  bell: { id: 'bell', name: '띵동 언덕', rule: '꼭대기 초인종을 먼저 눌러요', sky: 'dusk', pal: 2, origin: [38, 4.6, -212], yaw: -0.1,
    segs: [['start'], ['drums'], ['pad', { turn: -0.3 }], ['balls'], ['pad', { turn: 0.42 }], [['lifts']], ['pad', { turn: -0.25 }], [['pend', 'hammers'], { n: 3 }], ['summit']] },
};
