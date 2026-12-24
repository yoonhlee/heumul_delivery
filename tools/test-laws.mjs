// 단어의 법칙 검사: 부사가 세질수록 형용사가 더 세지고, 명사가 무거울수록 그 무게만큼 달라지는지
// 실제 물리 세계에서 잰 값으로 확인한다.  node tools/test-laws.mjs [형용사...]
import RAPIER from '../vendor/rapier.js';
import { spawn } from 'node:child_process';
import { ADVERBS, ADJECTIVES, NOUNS } from '../src/sim/words.js';
import { measure } from './measure-laws.mjs';
const pick = process.argv.slice(2);
if (pick.length !== 1) { // 형용사마다 따로, 한 번에 셋씩
  const Q = ADJECTIVES.map((j) => j.id).filter((j) => !pick.length || pick.includes(j)); let bad = 0; const work = async () => { while (Q.length) { const j = Q.shift(); bad += await new Promise((r) => { const c = spawn(process.execPath, [import.meta.filename, j], { stdio: 'inherit' }); c.on('exit', (k) => r(k ? 1 : 0)); }); } };
  await Promise.all([work(), work(), work()]); console.log(bad ? `법칙 ${bad}가지 어긋남` : '법칙 모두 통과'); process.exit(bad ? 1 : 0);
}
await RAPIER.init(); const adj = ADJECTIVES.find((j) => j.id === pick[0]); let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', adj.ko, m); } };
const order = NOUNS.map((_, i) => i).sort((a, b) => NOUNS[a].mass - NOUNS[b].mass);
for (const [k, m] of Object.entries(await measure(adj.id))) {
  const all = m.v.flat(), span = Math.max(...all) - Math.min(...all), tol = Math.max(1e-6, span * 0.03); // 구르는 방향 같은 우연은 폭의 3%까지 봐준다
  ok(all.every(Number.isFinite), k + ': 모든 조합에서 잴 수 있다');
  m.v.forEach((r, i) => { for (let a = 1; a < r.length; a++) ok((r[a] - r[a - 1]) * m.byAdv > -tol, `${k}: ${NOUNS[i].ko} ${ADVERBS[a - 1].ko} ${r[a - 1].toFixed(2)} → ${ADVERBS[a].ko} ${r[a].toFixed(2)}`); ok((r.at(-1) - r[0]) * m.byAdv > 0 || r[0] === r.at(-1) && r[0] >= Math.max(...all) - 1e-6, `${k}: ${NOUNS[i].ko} 약한 부사와 강한 부사가 다르다 ${r[0].toFixed(2)} / ${r.at(-1).toFixed(2)}`); });
  if (m.byMass) ADVERBS.forEach((a, ai) => { for (let q = 1; q < order.length; q++) { const l = order[q - 1], h = order[q]; if (NOUNS[l].mass === NOUNS[h].mass) continue; const x = m.v[l][ai], y = m.v[h][ai]; ok((y - x) * m.byMass > -tol, `${k}: ${a.ko} ${NOUNS[l].ko} ${x.toFixed(2)} → ${NOUNS[h].ko} ${y.toFixed(2)}`); } const l = order[0], h = order.at(-1); ok((m.v[h][ai] - m.v[l][ai]) * m.byMass > 0 || m.v[h][ai] === m.v[l][ai] && m.v[h][ai] >= Math.max(...all) - 1e-6, `${k}: ${a.ko} 가벼운 것과 무거운 것이 다르다`); });
}
console.log(`${adj.ko}: ${n}개 ${bad ? '중 ' + bad + '개 어긋남' : '모두 통과'}`); process.exit(bad ? 1 : 0);
