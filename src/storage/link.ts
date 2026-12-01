import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import { newId, SCHEMA_VERSION, type BoardDoc, type BoardElement, type Scene } from '../board/schema'
import { ROLES, TEAMS, type Vec2 } from '../data/schema'

// ponytail: 기준값은 추정치. 설계서대로 디스코드·카톡에서 직접 테스트해 정할 것.
export const LINK_WARN_LENGTH = 2000

// 링크 전용 압축 형식. id·시각은 빼고(가져올 때 새로 만든다), 기본값은 생략하고,
// 좌표는 10유닛 단위(화면에서 1픽셀 미만), 펜 점은 앞 점과의 차이로 적는다.
// v1: 장면 1개 [1, 제목, 패치, 토큰, 요소, 파괴, 사거리] / v2: [2, 제목, 패치, [[토큰, 요소, 파괴, 사거리], ...]]
const LINK_VERSION = 2
const Q = 10
const q = (n: number) => Math.round(n / Q)
const qv = (v: Vec2) => [q(v.x), q(v.y)]
const uv = (x: number, y: number): Vec2 => ({ x: x * Q, y: y * Q })

function packElement(e: BoardElement): unknown[] {
  switch (e.kind) {
    case 'stroke': {
      const pts = e.points.map(q)
      const delta = pts.map((v, i) => (i < 2 ? v : v - pts[i - 2]))
      return ['s', e.color, e.width, ...delta]
    }
    case 'arrow':
      return ['a', e.color, e.width, ...qv(e.from), ...qv(e.to)]
    case 'text':
      return ['t', e.color, e.size, ...qv(e.pos), e.text]
    case 'ward':
      return ['w', e.wardType, e.team, ...qv(e.pos)]
    case 'ping':
      return ['p', e.pingType, ...qv(e.pos)]
    case 'skill': {
      const { id: _, ...rest } = e
      return ['k', rest]
    }
  }
}

function unpackElement(a: any[]): BoardElement {
  const id = newId()
  switch (a[0]) {
    case 's': {
      const pts: number[] = a.slice(3)
      for (let i = 2; i < pts.length; i++) pts[i] += pts[i - 2]
      return { id, kind: 'stroke', color: a[1], width: a[2], points: pts.map((v) => v * Q) }
    }
    case 'a':
      return { id, kind: 'arrow', color: a[1], width: a[2], from: uv(a[3], a[4]), to: uv(a[5], a[6]) }
    case 't':
      return { id, kind: 'text', color: a[1], size: a[2], pos: uv(a[3], a[4]), text: a[5] }
    case 'w':
      return { id, kind: 'ward', wardType: a[1], team: a[2], pos: uv(a[3], a[4]) }
    case 'p':
      return { id, kind: 'ping', pingType: a[1], pos: uv(a[2], a[3]) }
    default:
      return { ...a[1], id }
  }
}

function packScene(sc: Scene): unknown[] {
  const tokens = sc.tokens.map((t) => {
    const extra: Record<string, unknown> = {}
    if (t.level !== 1) extra.l = t.level
    if (t.items.some((i) => i != null)) extra.i = t.items.map((i) => i ?? 0)
    if (Object.keys(t.bonusStats).length) extra.b = t.bonusStats
    if (t.showAttackRange) extra.r = 1
    const base = [t.championId ?? 0, ...qv(t.pos)]
    return Object.keys(extra).length ? [...base, extra] : base
  })
  return [tokens, sc.elements.map(packElement), sc.map.destroyed, sc.map.showTurretRange ? 1 : 0]
}

function unpackScene([tokens, elements, destroyed, turret]: any[]): Scene {
  const order = TEAMS.flatMap((team) => ROLES.map((role) => ({ team, role })))
  return {
    tokens: order.map(({ team, role }, i) => {
      const [champ, x, y, extra = {}] = tokens[i]
      return {
        id: `${team}-${role}`, team, role,
        championId: champ || null,
        pos: uv(x, y),
        level: extra.l ?? 1,
        items: extra.i ? extra.i.map((v: number) => v || null) : [null, null, null, null, null, null],
        bonusStats: extra.b ?? {},
        showAttackRange: !!extra.r,
      }
    }),
    elements: elements.map(unpackElement),
    map: { destroyed, showTurretRange: !!turret },
  }
}

export const packBoard = (doc: BoardDoc): unknown[] => [LINK_VERSION, doc.title, doc.patch, doc.scenes.map(packScene)]

// 결과는 일반 BoardDoc JSON. deserialize 가 zod 검증을 다시 한다.
export function unpackBoard(p: any[]): BoardDoc {
  const [version, title, patch, ...rest] = p
  const now = Date.now()
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId(),
    title,
    patch,
    createdAt: now,
    updatedAt: now,
    scenes: version === 1 ? [unpackScene(rest)] : rest[0].map(unpackScene),
  }
}

export const encodeBoard = (doc: BoardDoc) => compressToEncodedURIComponent(JSON.stringify(packBoard(doc)))

export const boardLink = (doc: BoardDoc) => `${location.origin}${location.pathname}#/b/${encodeBoard(doc)}`

// 보드 JSON 문자열을 돌려준다. 압축 형식 이전에 만든 링크(보드 JSON 그대로)도 연다.
export function decodeLink(data: string): string {
  const raw = decompressFromEncodedURIComponent(data)
  if (!raw) throw new Error('링크가 손상되었습니다. 메신저에서 잘렸을 수 있습니다.')
  try {
    const json = JSON.parse(raw)
    return Array.isArray(json) && (json[0] === 1 || json[0] === 2) ? JSON.stringify(unpackBoard(json)) : raw
  } catch {
    throw new Error('링크가 손상되었습니다. 메신저에서 잘렸을 수 있습니다.')
  }
}

// 같은 링크를 두 번 가져오는지 판별하는 짧은 해시
export async function linkHash(data: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data))
  return [...new Uint8Array(buf).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
