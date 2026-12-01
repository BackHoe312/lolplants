# lolplants

리그 오브 레전드 한타 구도를 그려서 친구들과 공유하는 **전략 보드** 웹사이트.
상세 내용은 `docs/PLAN.md`(기획서)와 `docs/DESIGN.md`(설계서)를 따른다. 두 문서와 충돌하는 구현은 하지 말고 먼저 물어볼 것.

## 절대 규칙
- 서버 없음. GitHub Pages(github.io)에 정적 사이트로만 배포한다. 백엔드·계정·DB를 추가하지 않는다.
- Riot API, op.gg 등 키가 필요하거나 이용이 제한된 데이터 소스를 쓰지 않는다. 데이터는 Data Dragon(ko_KR), Meraki, CommunityDragon 정적 파일만 사용한다.
- 최신 패치만 지원한다. UI는 한국어만.
- 보드의 모든 좌표·길이는 인게임 유닛으로 저장한다. 픽셀 변환은 `src/canvas/coords.ts`에서만 한다. 저장은 인게임 기준(y 위쪽)이고, y 뒤집기는 캔버스 루트에서만 한다.
- `BoardDoc`에는 사용자가 만든 것만 저장한다. 스탯 같은 계산 결과는 저장하지 않는다.
- 보드 변경은 반드시 스토어의 `apply`(Immer `produceWithPatches`)를 거친다. 드래그·펜 그리기는 transient로 처리하고, 끝날 때 히스토리 1개로 남긴다.
- `src/engine/`은 React와 스토어를 import하지 않는 순수 함수만 둔다. 공식을 바꾸면 테스트도 함께 고친다.
- `public/data/`는 스크립트가 생성하는 파일이라 직접 수정하지 않는다. 보정은 `overrides/`에서 한다.
- 외부에서 들어오는 데이터(파일, 링크, IndexedDB, 정적 JSON)는 모두 zod로 검증한 뒤 사용한다.

## 범위에서 제외 (구현하지 말 것)
커뮤니티·토론(게시판, 댓글), 챔피언 추천 아이템, 계정·서버 저장, 승패 시뮬레이션, 스킬 데미지·룬·아이템 패시브 계산, 과거 패치 지원, 다국어.
실시간 공동 편집은 추후 기능이다. 지금은 구현하지 말고, 데이터 모델이 이를 막지 않게만 유지한다.

## 기술 스택
Vite + React + TypeScript, react-konva, Zustand + Immer, zod, lz-string, idb, Vitest, GitHub Actions.

## 작업 방식
- `docs/DESIGN.md`의 "구현 순서" 체크리스트를 한 항목씩 진행하고, 끝난 항목은 체크한다.
- 새 의존성을 추가하기 전에 이유를 말한다.
- 사이트 하단에 Riot "Legal Jibber Jabber" 고지를 항상 표시한다.
