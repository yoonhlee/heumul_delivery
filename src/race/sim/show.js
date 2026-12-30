// 배달 대회 한 번: 스무 명이 세 판을 달린다. 문이 열두 개, 여섯 개, 한 개로 줄어든다
import { mulberry32 } from '../../sim/rng.js';
import { ADJ } from './item.js';
import { Course } from './course.js';
import { COURSES } from './courses.js';

export const ROUNDS = [{ id: 'down', q: 12 }, { id: 'wind', q: 6 }, { id: 'top', q: 1 }];
export const NOUNS = ['giraffe', 'cake', 'sloth', 'fridge', 'fish', 'glass'];
const NAMES = ['달려라두부', '1등아니면안가', '느긋한감자', '배고픈너구리', '새벽배송왕', '넘어져도웃음', '물만두두개', '초코우유', '번개보다느림', '구름빵집', '오늘은칼퇴', '삐약삐약', '문앞에두세요', '택배는사랑', '떡볶이국물', '하늘다람쥐', '귤까먹는중', '슬리퍼질주', '말랑콩떡', '고양이집사', '비오는날파전', '양말한짝', '졸린수달', '김밥꽁다리', '부재중입니다', '호떡뒤집기'];
// 몸 색: [바탕, 무늬, 무늬 번호]
const LOOKS = [['#ffb300', '#fff3cf', 1], ['#16b86a', '#ffe14d', 2], ['#8a4dff', '#ffffff', 5], ['#ff7a1a', '#7a2a00', 6], ['#00b3c7', '#ffffff', 4], ['#ff5fa8', '#fff0f6', 2], ['#c7d92a', '#2f6b1c', 1], ['#5a6cff', '#ffd23f', 3], ['#f4f1e6', '#262a33', 6], ['#b0672f', '#ffe3b8', 4], ['#efb48c', '#ffffff', 7], ['#2fd0a0', '#1b4d7a', 3], ['#e04bd8', '#ffe14d', 1], ['#7fc4ff', '#ffffff', 2], ['#3a4256', '#ff9a2e', 5], ['#ffd76b', '#d9480f', 7], ['#9be15d', '#ffffff', 5], ['#84305f', '#ffd9e6', 4], ['#a78bfa', '#3b1f7a', 2], ['#38bdf8', '#0b3b66', 1]];
export const MINE = [['#ff4b3e', '#ff4b3e', 0], ['#1f9bff', '#1f9bff', 0]];

// 판마다 [경쟁자 솜씨 곱, 걸음 곱]. 손이 굼뜬 사람 흉내로 재서 맞췄다: 첫판 9/12, 둘째 판 10/12, 결승 5/18이 넘어간다. 딱지를 한 번도 안 쓰면 2/6, 1/6, 0/7
const EASE = [[0.36, 0.862], [0.48, 0.884], [0.355, 0.785]];

export class Show {
  constructor(o) { // { seed, humans: ['이름', …], rounds, mine: [{ noun, adj }] }
    this.seed = o.seed >>> 0; const R = this.R = mulberry32(this.seed ^ 0x5bd1e995), pick = (l) => l.splice(Math.floor(R() * l.length), 1)[0], nm = [...NAMES], lk = [...LOOKS], no = Array.from({ length: 98 }, (_, i) => i + 1); this.humans = o.humans; this.round = -1; this.n = 20;
    this.roster = Array.from({ length: this.n }, (_, i) => { const h = i < o.humans.length ? i : -1; return { id: i, human: h, name: h >= 0 ? o.humans[h] : pick(nm), look: h >= 0 ? MINE[h] : pick(lk), no: pick(no), out: false, places: [] }; });
    // 실력: 느긋한 사람부터 선수까지 고르게. 가운데가 두툼하다
    const bots = this.roster.filter((r) => r.human < 0); bots.forEach((r, i) => { r.skill = 0.22 + 0.76 * Math.pow((i + 0.5) / bots.length, 0.85); r.spite = R(); }); for (let i = bots.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [bots[i].skill, bots[j].skill] = [bots[j].skill, bots[i].skill]; }
    this.rounds = o.rounds || ROUNDS;
    // 저마다 다른 물건을 이고, 물건마다 타고난 말이 하나 붙어 있다: 살짝 무거운 냉장고, 살짝 둥둥 뜨는 물고기 …
    const cyc = (l, n) => { const out = []; while (out.length < n) { const p = [...l]; while (p.length) out.push(pick(p)); } return out; }, ns = cyc(NOUNS, 24), as = cyc(ADJ, 24); this.roster.forEach((r, i) => { r.noun = ns[i]; r.adj = as[i]; }); if (o.mine) o.mine.forEach((m, i) => { if (m && this.roster[i]) Object.assign(this.roster[i], m); });
  }
  get cur() { return this.rounds[this.round]; }
  alive() { return this.roster.filter((r) => !r.out); }
  next() { // 다음 판에 필요한 것
    this.round++; const r = this.cur, L = this.alive(), final = this.round === this.rounds.length - 1; this.course = new Course(COURSES[r.id], (this.seed + this.round * 7919) >>> 0); return { course: this.course, quota: Math.min(r.q, L.length), final, seed: (this.seed * 3 + this.round * 101 + 1) >>> 0, runners: L.map((e) => ({ name: e.name, human: e.human, noun: e.noun, adj: e.adj, skill: (e.skill ?? 0.8) * EASE[Math.min(2, this.round + 3 - this.rounds.length)][0], pace: e.human >= 0 ? 1 : EASE[Math.min(2, this.round + 3 - this.rounds.length)][1] + 0.05 * (e.skill ?? 0.8), spite: e.spite, id: e.id })) };
  }
  end(race) { const res = race.runners.map((r) => ({ id: r.info.id, place: r.place, time: r.time, s: r.L.s, falls: r.falls, stats: r.stats })).sort((a, b) => (a.place || 99) - (b.place || 99) || b.s - a.s); res.forEach((q, i) => { q.rank = i + 1; const e = this.roster[q.id]; e.places.push(q.rank); if (!q.place) { e.out = true; e.outAt = this.round; e.rank = q.rank; } else if (this.round === this.rounds.length - 1) e.rank = 1; }); return res; }
}
