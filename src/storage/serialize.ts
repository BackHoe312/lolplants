import { BoardDoc, type BoardElement } from '../board/schema'
import type { GameData } from '../data/load'
import type { Vec2 } from '../data/schema'
import { migrate } from './migrate'

export interface PatchNotice {
  from: string
  to: string
  removedItems: { tokenId: string; itemId: number }[]
  removedChampions: string[]
}
export interface LoadResult {
  doc: BoardDoc
  patchNotice?: PatchNotice
}

const r = Math.round
const rv = (v: Vec2): Vec2 => ({ x: r(v.x), y: r(v.y) })

function roundElement(e: BoardElement): BoardElement {
  switch (e.kind) {
    case 'skill': {
      const shape = e.shape && Object.fromEntries(Object.entries(e.shape).map(([k, v]) => [k, typeof v === 'number' ? r(v) : v]))
      return { ...e, pos: rv(e.pos), rotation: r(e.rotation), shape: shape as typeof e.shape }
    }
    case 'stroke':
      return { ...e, points: e.points.map(r), width: r(e.width) }
    case 'arrow':
      return { ...e, from: rv(e.from), to: rv(e.to), width: r(e.width) }
    case 'text':
      return { ...e, pos: rv(e.pos), size: r(e.size) }
    default:
      return { ...e, pos: rv(e.pos) }
  }
}

// 좌표는 정수로 반올림한다 (링크 길이 절약)
export function serialize(doc: BoardDoc): string {
  return JSON.stringify({
    ...doc,
    scenes: doc.scenes.map((sc) => ({ ...sc, tokens: sc.tokens.map((t) => ({ ...t, pos: rv(t.pos) })), elements: sc.elements.map(roundElement) })),
  })
}

// 어디서 왔든 검증 → 마이그레이션 → 패치 확인
export function deserialize(raw: string, data: GameData): LoadResult {
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    throw new Error('보드 파일 형식이 아닙니다')
  }
  const parsed = BoardDoc.safeParse(migrate(json))
  if (!parsed.success) throw new Error('보드 데이터가 올바르지 않습니다')
  const doc = parsed.data
  const removedItems: PatchNotice['removedItems'] = []
  const removedChampions: string[] = []
  for (const t of doc.scenes.flatMap((sc) => sc.tokens)) {
    if (t.championId && !data.champions[t.championId]) {
      if (!removedChampions.includes(t.championId)) removedChampions.push(t.championId)
      t.championId = null
    }
    t.items = t.items.map((id) => {
      if (id != null && !data.items[id]) {
        if (!removedItems.some((r) => r.tokenId === t.id && r.itemId === id)) removedItems.push({ tokenId: t.id, itemId: id })
        return null
      }
      return id
    })
  }
  for (const sc of doc.scenes) sc.elements = sc.elements.filter((e) => e.kind !== 'skill' || data.champions[e.championId])
  const to = data.rules.patch
  return doc.patch === to && !removedItems.length && !removedChampions.length
    ? { doc }
    : { doc, patchNotice: { from: doc.patch, to, removedItems, removedChampions } }
}
