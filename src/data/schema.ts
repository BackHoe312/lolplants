import { z } from 'zod'

// 외부 정적 데이터(public/data/*.json)의 앱 스키마. scripts/fetch-patch.ts 와 앱 로더가 같이 쓴다.
export const Vec2 = z.object({ x: z.number(), y: z.number() })
export type Vec2 = z.infer<typeof Vec2>

export const Team = z.enum(['blue', 'red'])
export type Team = z.infer<typeof Team>
export const Role = z.enum(['top', 'jungle', 'mid', 'bot', 'support'])
export type Role = z.infer<typeof Role>
export const ROLES = Role.options
export const TEAMS = Team.options

export const WardType = z.enum(['stealth', 'control', 'farsight'])
export type WardType = z.infer<typeof WardType>

export const SkillSlot = z.enum(['P', 'Q', 'W', 'E', 'R']) // P = 패시브
export type SkillSlot = z.infer<typeof SkillSlot>

export const SkillShape = z.discriminatedUnion('type', [
  z.object({ type: z.literal('circle'), radius: z.number().positive() }),
  z.object({ type: z.literal('line'), length: z.number().positive(), width: z.number().positive() }),
  z.object({ type: z.literal('cone'), length: z.number().positive(), angle: z.number().positive().max(360) }),
])
export type SkillShape = z.infer<typeof SkillShape>

export const STAT_KEYS = [
  'hp', 'mp', 'ad', 'ap', 'armor', 'mr', 'attackSpeedPct', 'critChance', 'abilityHaste',
  'moveSpeedFlat', 'moveSpeedPct', 'lethality', 'armorPenPct', 'magicPenFlat', 'magicPenPct', 'attackRange',
] as const
export type StatKey = (typeof STAT_KEYS)[number]
export const StatBlock = z.object(Object.fromEntries(STAT_KEYS.map((k) => [k, z.number()])) as Record<StatKey, z.ZodNumber>)
export type StatBlock = z.infer<typeof StatBlock>
export const PartialStats = StatBlock.partial()
export type PartialStats = z.infer<typeof PartialStats>

export const BaseStats = z.object({
  hp: z.number(), hpPerLevel: z.number(),
  mp: z.number(), mpPerLevel: z.number(),
  ad: z.number(), adPerLevel: z.number(),
  armor: z.number(), armorPerLevel: z.number(),
  mr: z.number(), mrPerLevel: z.number(),
  attackSpeed: z.number(),
  attackSpeedRatio: z.number(),
  attackSpeedPerLevel: z.number(),
  attackRange: z.number(),
  moveSpeed: z.number(),
})
export type BaseStats = z.infer<typeof BaseStats>

export const SpellData = z.object({
  slot: SkillSlot,
  nameKo: z.string(),
  image: z.string(),
  descriptionKo: z.string(),
  range: z.number().positive().optional(),
  shape: SkillShape.optional(),
  // 흐웨이처럼 스킬 하나에서 다른 키로 갈라지는 하위 스킬 (예: Q → QQ·QW·QE)
  variants: z.array(z.object({ key: z.string(), image: z.string() })).optional(),
})
export type SpellData = z.infer<typeof SpellData>

export const ChampionData = z.object({
  id: z.string(),
  nameKo: z.string(),
  nameEn: z.string(),
  searchKeys: z.array(z.string()),
  image: z.string(),
  resource: z.enum(['mana', 'energy', 'none', 'other']),
  base: BaseStats,
  passive: SpellData,
  spells: z.tuple([SpellData, SpellData, SpellData, SpellData]),
})
export type ChampionData = z.infer<typeof ChampionData>

// 패시브 + Q·W·E·R, 패널·맵에서 같은 순서로 쓴다
export const allSpells = (c: ChampionData): SpellData[] => [c.passive, ...c.spells]
export const Champions = z.record(z.string(), ChampionData)

export const ItemData = z.object({
  id: z.number().int(),
  nameKo: z.string(),
  image: z.string(),
  gold: z.number(),
  stats: PartialStats,
  descriptionKo: z.string(),
  tags: z.array(z.string()),
})
export type ItemData = z.infer<typeof ItemData>
export const Items = z.record(z.string(), ItemData)

export const Rules = z.object({
  patch: z.string(),
  mapSize: z.number().positive(),
  maxLevel: z.literal(18),
  xpToLevel: z.array(z.number()).length(19), // index = 레벨, 필요 누적 경험치 (0번은 사용 안 함)
  turretRange: z.number(),
  wardRadius: z.record(WardType, z.number()),
  attackSpeedCap: z.number(),
  // 이동 속도 감쇠 구간: 각 구간 이상/이하에서 초과분에 곱하는 비율
  moveSpeedCaps: z.object({
    highThreshold: z.number(), highRatio: z.number(),
    midThreshold: z.number(), midRatio: z.number(),
    lowThreshold: z.number(), lowRatio: z.number(),
  }),
})
export type Rules = z.infer<typeof Rules>

export const Structure = z.object({
  id: z.string(),
  type: z.enum(['turret', 'inhibitor', 'nexus']),
  team: Team,
  lane: z.enum(['top', 'mid', 'bot']).optional(),
  pos: Vec2,
})
export type Structure = z.infer<typeof Structure>

export const MapData = z.object({
  imageBounds: z.object({ min: Vec2, max: Vec2 }), // 맵 이미지가 덮는 인게임 범위
  structures: z.array(Structure),
  objectives: z.array(z.object({ id: z.string(), type: z.enum(['dragon', 'baron', 'grubs', 'camp']), pos: Vec2 })),
  defaultTokenPos: z.record(Team, z.record(Role, Vec2)),
})
export type MapData = z.infer<typeof MapData>
