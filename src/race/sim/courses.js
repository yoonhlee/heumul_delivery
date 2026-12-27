// 라운드마다 달리는 코스. 같은 자리에 구간 후보를 여럿 두어서 할 때마다 조금씩 달라진다.
export const COURSES = {
  wall: { id: 'wall', name: '상자벽 대소동', rule: '빈 상자벽을 뚫고 달려요', sky: 'day', pal: 0, goalAt: [21, 4, -69], yaw: -0.17,
    segs: [['start'], ['doors', { rows: [3, 2, 2] }], ['pad', { turn: 0.32 }], ['belts'], ['pad', { turn: -0.34 }], ['bumps'], ['pad', { turn: 0.36 }], ['sweep'], ['pad', { turn: -0.02 }], ['slide', { drop: 11.5 }], ['finish']] },
  sway: { id: 'sway', name: '출렁출렁 항구', rule: '흔들리는 것들 사이로 건너요', sky: 'gold', pal: 1, goalAt: [16, 6.5, -45], yaw: 0.66,
    segs: [['start'], ['discs'], ['pad', { turn: -0.34 }], ['pend'], ['pad', { turn: 0.36 }], [['seesaw']], ['pad', { turn: -0.34 }], ['tiles'], ['pad', { turn: -0.06 }], ['hammers'], ['finish']] },
  bell: { id: 'bell', name: '띵동 언덕', rule: '꼭대기 초인종을 먼저 눌러요', sky: 'dusk', pal: 2, goalAt: [2, 25.6, -29], yaw: -0.1,
    segs: [['start'], ['drums'], ['pad', { turn: -0.3 }], ['balls'], ['pad', { turn: 0.42 }], [['lifts']], ['pad', { turn: -0.25 }], [['pend', 'hammers'], { n: 3 }], ['summit']] },
};
