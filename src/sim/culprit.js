// 10번: 범인은 위에서부터 맞는 걸로 정한다.
// slips: [{ t, p, why }] 시간순, holding: 실패 순간 잡고 있던 사람 번호들
export function findCulprit({ kind, failT, slips, holding }) {
  if (kind === 'giveup') return { who: [], why: 'giveup' };
  const last = slips[slips.length - 1];
  if (last && (kind === 'ascend' || failT - last.t <= 2.5)) {
    const who = [last.p];
    // 거의 동시에 (0.25초 안) 놓쳤으면 공동 범인
    for (let i = slips.length - 2; i >= 0; i--) if (last.t - slips[i].t <= 0.25 && !who.includes(slips[i].p)) who.push(slips[i].p);
    return { who: who.sort(), why: 'slip', how: last.why };
  }
  if (holding.length) return { who: [...holding].sort(), why: 'holding' };
  if (last && failT - last.t <= 8) return { who: [last.p], why: 'slip', how: last.why }; // 놓친 물건이 굴러가 깨졌다. 그새 아무도 다시 안 잡았으면 놓친 사람 탓
  return { who: [], why: 'gravity' };
}

export const GRADE = (hp) => (hp >= 70 ? { stars: 3, label: '멀쩡함' } : hp >= 35 ? { stars: 2, label: '금 감' } : hp > 0 ? { stars: 1, label: '박살 직전' } : { stars: 0, label: '박살' });
