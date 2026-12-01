import { z } from 'zod'
import { PartialStats, Role, SkillShape, SkillSlot, Team, Vec2, WardType, ROLES, TEAMS, type MapData } from '../data/schema'

export const SCHEMA_VERSION = 2
export const MAX_SCENES = 10

export const ChampionToken = z.object({
  id: z.string(),
  team: Team,
  role: Role,
  championId: z.string().nullable(),
  pos: Vec2,
  level: z.number().int().min(1).max(18),
  items: z.array(z.number().int().nullable()).length(6),
  bonusStats: PartialStats,
  showAttackRange: z.boolean(),
})
export type ChampionToken = z.infer<typeof ChampionToken>

const id = z.string().min(1)
export const SkillElement = z.object({
  id, kind: z.literal('skill'), tokenId: z.string(), championId: z.string(), slot: SkillSlot,
  variant: z.string().optional(), // 하위 스킬 키 (예: 'QW')
  shape: SkillShape.optional(), // 범위 표시는 당분간 쓰지 않음. 예전 보드 호환용
  pos: Vec2, rotation: z.number(),
})
export const WardElement = z.object({ id, kind: z.literal('ward'), wardType: WardType, team: Team, pos: Vec2 })
export const PingType = z.enum([
  'missing', 'danger', 'onMyWay', 'retreat', 'assist',
  'allIn', 'push', 'hold', 'bait', 'needVision', 'enemyVision', 'visionCleared',
])
export type PingType = z.infer<typeof PingType>
export const PingElement = z.object({ id, kind: z.literal('ping'), pingType: PingType, pos: Vec2 })
export const StrokeElement = z.object({ id, kind: z.literal('stroke'), points: z.array(z.number()), color: z.string(), width: z.number() })
export const ArrowElement = z.object({ id, kind: z.literal('arrow'), from: Vec2, to: Vec2, color: z.string(), width: z.number() })
export const TextElement = z.object({ id, kind: z.literal('text'), pos: Vec2, text: z.string(), color: z.string(), size: z.number() })

export const BoardElement = z.discriminatedUnion('kind', [SkillElement, WardElement, PingElement, StrokeElement, ArrowElement, TextElement])
export type BoardElement = z.infer<typeof BoardElement>
export type ElementOf<K extends BoardElement['kind']> = Extract<BoardElement, { kind: K }>

export const MapState = z.object({ destroyed: z.array(z.string()), showTurretRange: z.boolean() })

// 장면 하나 = 한 시점의 한타 구도. 장면끼리는 서로 독립이다
export const Scene = z.object({
  tokens: z.array(ChampionToken).length(10),
  elements: z.array(BoardElement),
  map: MapState,
})
export type Scene = z.infer<typeof Scene>

export const BoardDoc = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: z.string(),
  title: z.string(),
  patch: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
  scenes: z.array(Scene).min(1).max(MAX_SCENES),
})
export type BoardDoc = z.infer<typeof BoardDoc>

// 보고 있는 장면. 장면이 지워져 번호가 넘치면 마지막 장면을 쓴다
export const sceneIndex = (doc: BoardDoc, i: number) => Math.min(i, doc.scenes.length - 1)
export const sceneOf = (doc: BoardDoc, i: number) => doc.scenes[sceneIndex(doc, i)]

export const newId = () => crypto.randomUUID()

export function createEmptyBoard(map: MapData, patch: string, title = '새 보드'): BoardDoc {
  const now = Date.now()
  return { schemaVersion: SCHEMA_VERSION, id: newId(), title, patch, createdAt: now, updatedAt: now, scenes: [createEmptyScene(map)] }
}

export function createEmptyScene(map: MapData): Scene {
  return {
    tokens: TEAMS.flatMap((team) =>
      ROLES.map((role) => ({
        id: `${team}-${role}`,
        team,
        role,
        championId: null,
        pos: { ...map.defaultTokenPos[team][role] },
        level: 1,
        items: [null, null, null, null, null, null],
        bonusStats: {},
        showAttackRange: false,
      })),
    ),
    elements: [],
    map: { destroyed: [], showTurretRange: false },
  }
}

// 장면 복제. 요소 id 는 문서 전체에서 겹치지 않게 새로 만든다 (추후 공동 편집 대비)
export const cloneScene = (s: Scene): Scene => ({
  ...structuredClone(s),
  elements: s.elements.map((e) => ({ ...structuredClone(e), id: newId() })),
})
