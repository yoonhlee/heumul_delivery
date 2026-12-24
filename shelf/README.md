# 선반: 잠시 치워 둔 동네와 난이도

만드는 속도를 되찾으려고 **언덕 마을 · 보통맛** 하나만 남기고 나머지는 여기로 옮겼다. 게임은 이 폴더를 전혀 읽지 않는다.

| 치워 둔 것 | 어디에 |
|---|---|
| 눈 덮인 산길, 네온 야시장, 붉은 협곡 | `src/maps/`, `src/view/maps/`, 그 동네만 쓰는 재료들 `src/view/`, `src/view/mat/` |
| 장애물 (바람, 눈덩이, 오토바이, 간판, 벨트, 승강기, 쿵돌이, 회오리, 무너지는 다리) | `src/sim/hazards.js`, `src/view/hazards.js` |
| 그 동네의 소리와 그림 | `assets/sound/`, `assets/maps/` |
| 순한맛, 매운맛, 불맛 | 아래 표 |

모두 같이 돌아가던 마지막 모습은 커밋 `9a60c89`에 있다. 장애물 시험도 그 커밋의 `tools/test-rules.mjs`에 있다. `git show 9a60c89:src/sim/level.js`처럼 보면 된다.

## 다시 꺼내는 법

1. `shelf/` 안의 파일은 원래 자리와 똑같은 경로로 놓여 있다. 필요한 것을 저장소 뿌리의 같은 경로로 옮긴다.
2. `src/sim/level.js`의 `MAPS`에 동네를, `DIFFS`에 난이도를 넣는다. 둘 중 하나라도 두 개 이상이 되면 첫 화면에 고르기 메뉴가 저절로 나온다.
3. `src/view/world.js`의 `BUILD`에 동네 화면을 넣고, `attach()`에 `makeHazards`, `Rails`, `Balloon`을 다시 붙인다.
4. `src/audio/sound.js`의 이름 목록과 `LOOP`, `PLACE`에 소리를 넣고, `src/ui/style.css`에 동네 그림(`.m-snow` 등)을 넣는다.
5. 동네의 `camRoom(x, z)`는 카메라가 길 한가운데서 옆으로 얼마나 나가도 되는지(m)다. 트인 쪽은 크게, 벽이 높은 쪽은 작게 둔다. 안 적으면 2.8이다.
6. 잡기 규칙은 치워 둔 뒤에 바뀌었다. 동네마다 `node tools/test-delivery.mjs map=이름`으로 다시 맞춰 봐야 한다.

## 난이도 숫자

```js
{ id: 0, name: '순한맛', dmg: 0.6, rails: true, rescue: 1, line: ['난간이 있고, 한 번은 풍선이 건져 줘요'] },
{ id: 1, name: '보통맛', dmg: 1, rails: false, rescue: 0, line: ['흐물 배달의 기본 맛이에요'] },
{ id: 2, name: '매운맛', dmg: 1.3, rails: false, rescue: 0, line: ['장애물이 많고 물건이 더 잘 깨져요'] },
{ id: 3, name: '불맛', dmg: 1.65, rails: false, rescue: 0, line: ['쉴 틈이 거의 없어요'] },
```
