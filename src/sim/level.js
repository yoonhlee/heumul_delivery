// 맵 하나 = 길 가운데 선 + 구간 + 단단한 것들 + 땅 + 장애물. 물리·화면·봇이 모두 같은 Level을 본다.
import hill from '../maps/hill.js';

export class Level {
  constructor(def) {
    Object.assign(this, def); this.def = def; let s = 0; const R = def.raw;
    this.path = R.map((p, i) => { if (i) s += Math.hypot(p[0] - R[i - 1][0], p[2] - R[i - 1][2]); return { x: p[0], y: p[1], z: p[2], s }; });
    this.len = s; this.secS = [0, ...def.cuts.map(([x, z]) => this.project(x, z).s)];
  }
  at(s, out = {}) {
    const P = this.path; s = Math.min(this.len, Math.max(0, s)); let i = 1; while (i < P.length - 1 && P[i].s < s) i++;
    const a = P[i - 1], b = P[i], t = (s - a.s) / (b.s - a.s || 1); out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t;
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; out.tx = (b.x - a.x) / l; out.tz = (b.z - a.z) / l; return out;
  }
  project(x, z) {
    const P = this.path; let best = 1e9, bs = 0, by = 0, lat = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / l2)), px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz);
      if (d < best - 1e-6) { best = d; bs = a.s + (b.s - a.s) * t; by = a.y + (b.y - a.y) * t; lat = ((x - px) * -dz + (z - pz) * dx) / Math.sqrt(l2); }
    }
    return { s: bs, d: best, y: by, lat };
  }
  section(s) { let i = 0; while (i < this.secS.length - 1 && s >= this.secS[i + 1]) i++; return i; }
}
// 지금은 언덕 마을 하나만 쓴다. 눈 덮인 산길·네온 야시장·붉은 협곡은 shelf/ 에 있다 (꺼내는 법: shelf/README.md)
export const MAPS = [hill], MAP_IDS = MAPS.map((m) => m.id);
const cache = {}; export const levelOf = (id) => (cache[id] ||= new Level(MAPS.find((m) => m.id === id) || hill));

// 난이도: 지금은 보통맛 하나만 쓴다. 나머지 셋은 shelf/README.md 에 적어 두었다.
export const DIFFS = [
  { id: 1, name: '보통맛', dmg: 1, rails: false, rescue: 0, line: ['흐물 배달의 기본 맛이에요'] },
];
export const diffOf = (id) => DIFFS.find((d) => d.id === id) || DIFFS[0];
