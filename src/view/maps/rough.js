// 충돌 모양을 그대로 그리는 거친 화면. 새 맵을 만들 때와 ?solid 로 충돌을 확인할 때 쓴다.
import * as T from '../../../vendor/three.module.js';
import { Geo } from '../geo.js';
export function solidsGeo(lv, diff, col, g = new Geo()) {
  for (const s of lv.solids(diff)) { const q = s.q ? new T.Quaternion().setFromAxisAngle(new T.Vector3(...s.q[0]), s.q[1]) : new T.Quaternion(), c = col(s); if (!c) continue; g.push(new T.Matrix4().compose(new T.Vector3(...s.c), q, new T.Vector3(1, 1, 1))); g.box(0, 0, 0, s.h[0] * 2, s.h[1] * 2, s.h[2] * 2, c[0], c[1], { r: 0.03 }); g.pop(); }
  return g;
}
