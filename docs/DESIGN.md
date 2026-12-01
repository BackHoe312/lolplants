# lolplants 설계서

Nov 28, 2026 · @이동훈

[lolplants 기획서](https://claude.ai/artifact/MgPxaqN65ZfgUMX7WvQntF)의 확정 내용을 구현 가능한 형태로 내린 설계입니다. 모든 기능이 **하나의 보드 문서(BoardDoc)** 위에서 동작하도록 하는 것이 핵심입니다.

## 아키텍처

&#91;embedded content: 아키텍처 · 빌드 시점 3단계, 브라우저 모듈 6개\]

빌드 시점에 패치 데이터를 정적 JSON으로 만들고, 브라우저에서는 보드 스토어가 유일한 상태입니다. UI는 액션만 보내고, 캔버스·계산·저장은 스토어를 읽기만 합니다.

## 좌표계와 단위

보드에 저장되는 모든 위치·길이는 **인게임 유닛**이고, 픽셀은 화면에 그릴 때만 계산합니다.

- 맵 크기는 `rules.json`의 `mapSize` 상수 하나로 둡니다 (약 15,000유닛, 맵 이미지가 0~mapSize 범위를 덮음).
- 인게임 좌표는 왼쪽 아래(블루 본진)가 원점이고 y가 위로 커지지만, 화면은 y가 아래로 커집니다. 저장은 인게임 기준으로 하고, 캔버스 루트에서만 y를 뒤집습니다.
- 캔버스 변환: `scale = 화면 크기 / mapSize × zoom`, 화면 좌표 ↔ 유닛 변환은 `canvas/coords.ts` 한 곳에서만 합니다.
- 각도는 도(degree), 시간은 저장하지 않습니다.
- 저장 시 좌표는 정수로 반올림합니다. 1유닛 차이는 화면에서 보이지 않고 링크 길이가 줄어듭니다.

```ts
type Unit = number;              // 인게임 유닛
interface Vec2 { x: Unit; y: Unit }
```

## 정적 데이터 스키마

`scripts/fetch-patch.ts`가 Data Dragon·Meraki 원본을 앱에 필요한 필드만 남긴 아래 형태로 바꾸고, `overrides/`를 덮어씁니다. 앱은 원본 형식을 전혀 모르므로 Riot 데이터 형식이 바뀌어도 변환 스크립트만 고치면 됩니다. 각 타입에는 같은 이름의 zod 스키마를 두고 빌드·로드 때 검증합니다.

```ts
// 스탯 한 묶음: 아이템, 추가 스탯, 계산 결과가 모두 이 모양을 씁니다
interface StatBlock {
  hp: number; mp: number;
  ad: number; ap: number;
  armor: number; mr: number;
  attackSpeedPct: number;      // 추가 공격 속도 %
  critChance: number;          // 0~1
  abilityHaste: number;
  moveSpeedFlat: number; moveSpeedPct: number;
  lethality: number; armorPenPct: number;
  magicPenFlat: number; magicPenPct: number;
  attackRange: number;
}

// public/data/champions.json : Record<ChampionId, ChampionData>
type ChampionId = string;      // Data Dragon id, 예: "Malphite"
interface ChampionData {
  id: ChampionId;
  nameKo: string;              // "말파이트"
  nameEn: string;              // "Malphite"
  searchKeys: string[];        // 초성·띄어쓰기 제거본 등, 빌드 때 미리 계산
  image: string;               // CDN 경로
  resource: 'mana' | 'energy' | 'none' | 'other';
  base: BaseStats;
  spells: [SpellData, SpellData, SpellData, SpellData]; // Q W E R
}
interface BaseStats {
  hp: number; hpPerLevel: number;
  mp: number; mpPerLevel: number;
  ad: number; adPerLevel: number;
  armor: number; armorPerLevel: number;
  mr: number; mrPerLevel: number;
  attackSpeed: number;         // 1레벨 공속
  attackSpeedRatio: number;    // 추가 공속에 곱하는 비율 (Meraki)
  attackSpeedPerLevel: number; // %
  attackRange: number;
  moveSpeed: number;
}
interface SpellData {
  slot: 'Q' | 'W' | 'E' | 'R';
  nameKo: string;
  image: string;
  range?: number;              // 있을 때만
  shape?: SkillShape;          // overrides/skills 에서 온 프리셋
}

// public/data/items.json : Record<ItemId, ItemData>
type ItemId = number;
interface ItemData {
  id: ItemId;
  nameKo: string;
  image: string;
  gold: number;
  stats: Partial<StatBlock>;
  descriptionKo: string;       // 패시브·액티브 설명 (표시만)
  tags: string[];              // 검색·필터용
}

// public/data/rules.json
interface Rules {
  patch: string;               // "16.23.1"
  mapSize: number;
  maxLevel: 18;
  xpToLevel: number[];         // index = 레벨, 필요 누적 경험치
  turretRange: number;
  wardRadius: Record<WardType, number>;
}

// public/data/map.json
interface MapData {
  structures: Structure[];
  objectives: { id: string; type: 'dragon' | 'baron' | 'grubs' | 'camp'; pos: Vec2 }[];
  defaultTokenPos: Record<Team, Record<Role, Vec2>>;
}
interface Structure {
  id: string;                  // "blue-mid-t1"
  type: 'turret' | 'inhibitor' | 'nexus';
  team: Team;
  lane?: 'top' | 'mid' | 'bot';
  pos: Vec2;
}
```

아이템은 구매 가능한 소환사의 협곡 아이템만 남기고(다른 모드 전용 제외), 스탯 필드에 없는 값은 `overrides/items/`로 채웁니다. `attackSpeedRatio`는 Data Dragon에 없어 Meraki 값을 쓰고, 없으면 `attackSpeed`와 같은 값으로 둡니다.

## 보드 데이터 모델

`BoardDoc`은 사용자가 만든 것만 담고, 스탯 같은 **계산 결과는 저장하지 않습니다**. 그래서 과거 패치 보드를 열면 자동으로 최신 수치로 다시 계산됩니다. 확대 배율, 선택 상태, 현재 도구 같은 화면 상태도 보드에 넣지 않고 별도 `ViewState`로 둡니다.

```ts
type Team = 'blue' | 'red';
type Role = 'top' | 'jungle' | 'mid' | 'bot' | 'support';

interface BoardDoc {
  schemaVersion: 2;              // v1(장면 없음)은 마이그레이션으로 장면 1개가 됨
  id: string;                    // uuid
  title: string;
  patch: string;                 // 마지막으로 편집한 패치
  createdAt: number;             // epoch ms
  updatedAt: number;
  scenes: Scene[];               // 1~10개. 한타의 시점별 상황
}

// 장면끼리는 독립. 새 장면은 보고 있던 장면을 복제(요소 id 는 새로)
interface Scene {
  tokens: ChampionToken[];       // 항상 10개 (팀 2 × 라인 5)
  elements: BoardElement[];      // 배열 순서 = 그리는 순서 (뒤가 위)
  map: MapState;
}

interface ChampionToken {
  id: string;                    // "blue-top" 처럼 팀+라인으로 고정
  team: Team;
  role: Role;
  championId: ChampionId | null; // null = 아직 선택 안 함, 중복 허용
  pos: Vec2;
  level: number;                 // 1~18
  items: (ItemId | null)[];      // 길이 6
  bonusStats: Partial<StatBlock>; // "추가 스탯" 칸
  showAttackRange: boolean;
}

interface MapState {
  destroyed: string[];           // 파괴된 Structure.id
  showTurretRange: boolean;
}

type BoardElement =
  | SkillElement | WardElement | PingElement
  | StrokeElement | ArrowElement | TextElement;

interface ElementBase { id: string }

type SkillShape =
  | { type: 'circle'; radius: Unit }
  | { type: 'line'; length: Unit; width: Unit }
  | { type: 'cone'; length: Unit; angle: number };

interface SkillElement extends ElementBase {
  kind: 'skill';
  tokenId: string;               // 어느 챔피언의 스킬인지
  championId: ChampionId;        // 챔피언을 바꿔도 아이콘이 유지되도록 복사
  slot: 'Q' | 'W' | 'E' | 'R';
  shape: SkillShape;
  pos: Vec2;                     // 원: 중심, 직선·부채꼴: 시작점
  rotation: number;              // 도
}

type WardType = 'stealth' | 'control' | 'farsight';
interface WardElement extends ElementBase {
  kind: 'ward'; wardType: WardType; team: Team; pos: Vec2;
}

type PingType = 'missing' | 'danger' | 'onMyWay' | 'retreat' | 'assist'
  | 'allIn' | 'push' | 'hold' | 'bait' | 'needVision' | 'enemyVision' | 'visionCleared';
interface PingElement extends ElementBase {
  kind: 'ping'; pingType: PingType; pos: Vec2;
}

interface StrokeElement extends ElementBase {
  kind: 'stroke';
  points: number[];              // [x1, y1, x2, y2, ...] 간략화된 점
  color: string; width: Unit;
}
interface ArrowElement extends ElementBase {
  kind: 'arrow'; from: Vec2; to: Vec2; color: string; width: Unit;
}
interface TextElement extends ElementBase {
  kind: 'text'; pos: Vec2; text: string; color: string; size: Unit;
}

// 저장하지 않는 화면 상태
interface ViewState {
  tool: Tool;
  selection: string[];           // token 또는 element id
  zoom: number; pan: Vec2;
  penColor: string; penWidth: Unit;
  scene: number;                 // 보고 있는 장면 (0부터). 저장하지 않음
}
type Tool = 'select' | 'pen' | 'eraser' | 'arrow' | 'text' | 'ward' | 'ping';
```

### 설계 결정

- **토큰은 10개 고정**: 라인 버튼 배치라는 기획에 맞춰 토큰을 추가·삭제하지 않고 `championId`만 비우거나 채웁니다. id를 "blue-top"처럼 고정하면 스킬이 어느 토큰 것인지 항상 찾을 수 있습니다.
- **나머지는 하나의 `elements` 배열**: 종류별 배열로 나누지 않아야 그리는 순서, 삭제, 선택, 실행 취소를 한 방식으로 처리합니다. 새 종류를 추가할 때는 `kind`만 늘리면 됩니다.
- **스킬에 championId 복사**: 토큰의 챔피언을 바꿨을 때 이미 놓인 스킬이 엉뚱한 아이콘으로 바뀌지 않게 합니다. 챔피언 교체 시 그 토큰의 스킬을 지울지 물어봅니다.
- **장면 번호는 화면 상태**: 장면 전환은 실행 취소 대상이 아닙니다. 편집 패치는 `scenes[i]` 경로로 기록되므로 다른 장면을 보다가 실행 취소해도 원래 장면이 되돌아가고, 화면이 그 장면으로 옮겨갑니다. 액션 레시피는 `(doc, scene)`을 받아 보고 있는 장면을 고칩니다.
- **추후 공동 편집 대비**: 모든 요소에 고유 id가 있고 값은 JSON으로만 이뤄져 있어, 나중에 Yjs 문서로 옮기기 쉽습니다.

## 상태 관리와 실행 취소

보드는 Zustand 스토어 하나가 갖고, **모든 변경은 Immer의 `produceWithPatches`를 거치는 액션 함수로만** 일어납니다. 그래서 모든 편집이 자동으로 실행 취소 대상이 되고, 저장도 같은 지점에서 감지합니다.

```ts
interface BoardStore {
  doc: BoardDoc;
  view: ViewState;
  past: HistoryEntry[];          // 최대 200개
  future: HistoryEntry[];
  // 단일 진입점
  apply(label: string, recipe: (draft: BoardDoc, scene: Scene) => void): void;
  undo(): void;
  redo(): void;
  // 드래그 같은 연속 변경
  beginTransient(): void;
  updateTransient(recipe: (draft: BoardDoc, scene: Scene) => void): void;
  commitTransient(label: string): void;
}
interface HistoryEntry { label: string; patches: Patch[]; inverse: Patch[] }
```

- `apply`는 패치를 `past`에 쌓고 `future`를 비웁니다. `undo`는 `inverse`를 적용하고 `future`로 옮깁니다.
- **드래그·펜 그리기는 한 번의 기록**: 토큰을 끌거나 선을 그리는 동안에는 히스토리에 쌓지 않고, 마우스를 놓을 때 시작 상태와의 차이를 한 항목으로 남깁니다. 그래야 Ctrl+Z 한 번에 한 동작이 되돌아갑니다.
- `ViewState`(도구, 선택, 확대)는 실행 취소 대상이 아닙니다.
- 히스토리는 저장하지 않습니다. 보드를 다시 열면 빈 상태로 시작합니다.
- `apply`가 끝나면 `doc.updatedAt`을 갱신하고 자동 저장을 예약합니다(저장·공유 참고).

액션 예시:

```ts
setChampion(tokenId, championId)  // 챔피언 지정·교체
moveToken(tokenId, pos)           // 드래그 끝에서 호출
setLevel(tokenId, level)
setItem(tokenId, slot, itemId | null)
setBonusStats(tokenId, partial)
addElement(element) / updateElement(id, partial) / removeElements(ids)
toggleStructure(structureId)
```

## 스탯 계산 엔진

`src/engine/`은 React·스토어를 모르는 순수 함수만 둡니다. 화면은 토큰이 바뀔 때마다 `computeStats`를 호출해 보여주고(메모이제이션), 결과는 저장하지 않습니다.

```ts
// src/engine/stats.ts
function growth(base: number, perLevel: number, level: number): number;
function computeStats(
  token: ChampionToken,
  champ: ChampionData,
  items: Record<ItemId, ItemData>,
): ComputedStats;

interface ComputedStats extends StatBlock {
  attackSpeed: number;           // 최종 초당 공격 횟수
  moveSpeed: number;             // 최종 이동 속도
}

// src/engine/damage.ts
function damageMultiplier(resist: number): number;
function effectiveResist(target: ComputedStats, attacker: ComputedStats, type: 'physical' | 'magic'): number;
function effectiveHp(stats: ComputedStats, type: 'physical' | 'magic'): number;
function compare(attacker: ComputedStats, target: ComputedStats): {
  physicalTakenPct: number; magicTakenPct: number;
};

// src/engine/xp.ts
function levelFromXp(xp: number, rules: Rules): number;
function xpForLevel(level: number, rules: Rules): number;
```

### 공식

레벨 성장 (체력·마나·공격력·방어력·마법 저항력):

```latex
\text{stat}(n) = \text{base} + \text{perLevel} \times (n-1) \times (0.7025 + 0.0175 \times (n-1))
```

공격 속도 (레벨 성장치도 "추가 공속 %"로 더함):

```latex
\text{AS} = \text{baseAS} + \text{ratio} \times \frac{\text{growth}(0, \text{asPerLevel}, n) + \text{bonusAS\%}}{100}
```

피해 배율 (방어력·마법 저항력 R 기준):

```latex
\text{multiplier} = \begin{cases} \dfrac{100}{100 + R} & R \ge 0 \\[6pt] 2 - \dfrac{100}{100 - R} & R < 0 \end{cases}
```

- 유효 방어력은 % 관통을 먼저, 고정 관통(물리 관통력·마법 관통력)을 나중에 적용하고 0 아래로는 내리지 않습니다. 에너지원 감소(방깍 등)는 범위 밖입니다.
- 유효 체력 = 체력 × (1 + R / 100).
- 이동 속도 = (기본 + 고정 추가) × (1 + % 추가) 후 고속·저속 구간 감쇠를 적용합니다. 감쇠 구간 값은 `rules.json`에 둡니다.
- **물리 관통력 환산, 이동 속도 감쇠 구간, 경험치표는 패치로 바뀐 적이 있으니 구현 시점에 리그 오브 레전드 위키로 다시 확인**하고, 확인한 값으로 테스트를 만듭니다.

### 테스트

- 챔피언 3\~5명(근거리·원거리·자원 없는 챔피언 포함)의 1·9·18레벨 스탯을 인게임에서 기록해 기대값으로 둡니다.
- 허용 오차는 인게임 표시처럼 정수 반올림 기준, 공격 속도만 소수 셋째 자리까지 비교합니다.

## 저장·공유

네 가지 저장 방식은 모두 `src/storage/serialize.ts`의 두 함수를 거칩니다. 들어오는 데이터는 어디서 왔든 **검증 → 마이그레이션 → 패치 확인** 순서를 동일하게 통과합니다.

```ts
function serialize(doc: BoardDoc): string;            // JSON, 좌표 정수 반올림
function deserialize(raw: string): LoadResult;         // zod 검증 + migrate + 패치 확인

interface LoadResult {
  doc: BoardDoc;
  patchNotice?: {
    from: string; to: string;
    removedItems: { tokenId: string; itemId: ItemId }[];
    removedChampions: ChampionId[];
  };
}

// src/storage/migrate.ts
const migrations: Record<number, (old: unknown) => unknown> = {
  // 1: (v1) => v2,  형식이 바뀔 때마다 하나씩 추가
};
```

| 방식 | 파일 | 동작 |
| --- | --- | --- |
| 브라우저 자동 저장 | `storage/local.ts` | IndexedDB(`idb` 라이브러리) 스토어 2개: `boards`(id → 직렬화된 보드), `meta`(id → 제목·수정일·썸네일). 마지막 편집 1초 후 저장(디바운스), 탭을 닫을 때 즉시 저장 |
| 파일 | `storage/file.ts` | `제목.lolplants.json` 다운로드. 불러오기는 파일 선택 또는 맵에 끌어다 놓기 |
| 링크 | `storage/link.ts` | `https://<아이디>.github.io/lolplants/#/b/<압축 문자열>`. lz-string `compressToEncodedURIComponent` |
| PNG | `storage/png.ts` | Konva `stage.toDataURL({ pixelRatio: 2 })`, 현재 화면이 아니라 맵 전체 또는 선택 영역 |

### 흐름 규칙

- **링크나 파일로 연 보드는 복사본**: 새 id를 부여해 내 보드 목록에 추가합니다. 친구 링크를 열고 고쳐도 친구의 보드는 바뀌지 않고, 같은 링크를 두 번 열면 "이미 가져온 보드가 있습니다"를 안내합니다.
- **링크 길이 경고**: 압축 후 길이가 기준값을 넘으면 "링크가 길어 메신저에서 잘릴 수 있습니다. 파일 저장을 권장합니다"를 띄웁니다. 기준값은 디스코드·카톡에서 직접 테스트해 정합니다.
- **링크 전용 압축 형식** (`storage/link.ts`): id·시각 제외, 기본값 생략, 좌표 10유닛 단위, 펜 점은 차이값. 장면마다 `[토큰, 요소, 파괴, 사거리]`를 담습니다(v2). 펼친 뒤 일반 보드처럼 `deserialize`로 검증합니다. 압축 형식 이전 링크와 장면 이전(v1) 링크도 열립니다.
- **점 간략화**: 펜 획은 그리기를 끝낼 때 Douglas–Peucker로 간략화해 저장합니다. 링크 길이에 가장 큰 영향을 줍니다.
- **패치 안내**: `doc.patch`가 현재 패치와 다르면 보드 위에 닫을 수 있는 안내 띠를 띄웁니다. 최신 데이터에 없는 아이템은 빈칸으로 바꾸고 목록을 함께 보여줍니다. 사용자가 처음 편집하는 순간 `doc.patch`를 현재 패치로 갱신합니다.
- **내 보드 전체 내보내기**: 목록 화면에서 모든 보드를 한 파일로 백업·복원합니다. 브라우저 데이터가 지워질 때의 대비책입니다.

## 화면 구성과 입력 처리

### 화면

| 화면 | 경로 | 구성 |
| --- | --- | --- |
| 내 보드 | `#/` | 새 보드, 보드 카드 목록(썸네일·제목·수정일, 삭제·복제), 파일 불러오기, 전체 백업·복원 |
| 보드 편집 | `#/edit/:id` | 상단 바(제목, 툴바·사이드 창 숨기기, 실행 취소·다시, 초기화, 장면 1~10 탭과 추가·삭제, 저장·공유 메뉴), 왼쪽 도구 모음, 가운데 맵, 오른쪽 챔피언 패널, 하단 Riot 고지 |
| 링크로 열기 | `#/b/:data` | 복원 후 내 보드에 복사본을 만들고 `#/edit/:id`로 이동 |

챔피언 패널은 위에서부터 초상화·이름(교체 버튼), 레벨 슬라이더, 아이템 6칸(클릭 → 아이템 검색), 추가 스탯, 스탯 표, 스킬 아이콘 4개(맵으로 드래그), 비교 대상 선택 순입니다. 챔피언 검색 팝업과 아이템 검색 팝업은 같은 `SearchPicker` 컴포넌트를 씁니다.

### 캔버스 레이어 (아래 → 위)

1. **map**: 미니맵 이미지(`public/map/map.jpg`). 클릭을 받지 않습니다. 그 위에 구조물 투명 버튼(파괴 토글).
2. **ranges**: 포탑 사거리, 와드 시야 원 (평타 사거리는 당분간 제외).
3. **elements**: 스킬, 와드, 핑, 화살표, 텍스트, 펜 획 (`doc.elements` 순서대로).
4. **tokens**: 챔피언 토큰 10개. 항상 그림 위에 보이게 합니다.
5. **overlay**: 선택 표시, 회전·크기 핸들(Konva Transformer), 그리는 중인 선.

### 도구와 단축키

- 도구마다 `onPointerDown / Move / Up` 핸들러를 갖는 객체를 두고, 캔버스는 현재 도구의 핸들러에 이벤트를 넘깁니다 (`canvas/tools/*.ts`).
- 단축키는 `window`의 `keydown` 하나에서 처리하고 `event.code`(KeyP 등)로 판별합니다. 다음 경우에는 무시합니다: 포커스가 input·textarea·contenteditable에 있음, `event.isComposing`(한글 조합 중), 팝업이 열려 있음.
- Space를 누르고 있는 동안에는 도구와 상관없이 맵 이동, 마우스 휠은 커서 위치 기준 확대·축소입니다.
- 핑은 Alt+클릭 또는 핑 도구(G)에서 클릭 → 휠 메뉴로 종류를 고릅니다.
- 단축키 목록은 `ui/shortcuts.ts` 한 곳에 정의하고, 도움말 팝업(?)이 같은 목록을 읽습니다.

## 구현 순서

각 항목은 Claude Code에 한 번에 맡길 수 있는 크기로 나눴고, 위에서부터 순서대로 진행합니다.

### 0단계: 데이터 기반

- [x] Vite + React + TypeScript 프로젝트, 해시 라우터, GitHub Pages 배포 워크플로
- [x] 정적 데이터 타입 + zod 스키마 (`src/data/schema.ts`)
- [x] `scripts/fetch-patch.ts`: Data Dragon ko\_KR → champions·items.json, 초성 searchKeys 생성, overrides 병합
- [x] 패치 감지 → 자동 PR GitHub Actions
- [ ] `rules.json` 작성 (위키에서 값 확인)
- [x] 맵 이미지 + `map.json` 구조물·오브젝트·기본 토큰 좌표

### 1단계: MVP 보드

- [x] `BoardDoc` 타입·zod 스키마, `createEmptyBoard()`
- [x] 보드 스토어 (`apply`, undo/redo, transient) + 단위 테스트
- [x] 캔버스: 맵 레이어, 좌표 변환, 줌·팬
- [x] 챔피언 토큰 10개, 드래그 이동, `SearchPicker`(이름·초성·영문 검색)
- [x] 포탑 사거리·파괴 토글, 와드, 핑(휠 메뉴)
- [x] 펜·지우개·화살표·텍스트, 선택·삭제, 단축키
- [x] 직렬화·마이그레이션, IndexedDB 자동 저장, 내 보드 목록
- [x] 파일 저장·불러오기, 링크 공유, PNG 저장
- [x] Riot 고지 하단 표시

**1단계 완료 기준**: 링크 하나로 다른 기기에서 같은 보드가 재현되고, 친구가 실제 한타 하나를 이걸로 설명할 수 있음.

### 2단계: 스펙·계산

- [ ] `src/engine` (stats, damage, xp) + 인게임 수치 테스트
- [x] 챔피언 패널: 레벨, 아이템 6칸(아이템 검색), 추가 스탯, 스탯 표, 비교
- [x] 스킬 아이콘 드래그 배치 (범위 없이 아이콘만, 흐웨이 하위 스킬 QQ·QW… 포함)
- [ ] 평타 사거리 원, 스킬 범위 도형 — 당분간 제외, 데이터 모델의 `shape`·`showAttackRange`는 유지
- [x] 패치 불일치 안내 띠
