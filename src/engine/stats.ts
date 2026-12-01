import { STAT_KEYS, type ChampionData, type ItemData, type PartialStats, type Rules, type StatBlock } from '../data/schema'

export interface StatInput {
  level: number
  items: (number | null)[]
  bonusStats: PartialStats
}

export interface ComputedStats extends StatBlock {
  attackSpeed: number // 최종 초당 공격 횟수
  moveSpeed: number // 최종 이동 속도
}

export function growth(base: number, perLevel: number, level: number): number {
  const n = level - 1
  return base + perLevel * n * (0.7025 + 0.0175 * n)
}

export function sumStats(blocks: PartialStats[]): StatBlock {
  const out = Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as StatBlock
  for (const b of blocks) for (const k of STAT_KEYS) out[k] += b[k] ?? 0
  return out
}

export function applyMoveSpeedCaps(raw: number, c: Rules['moveSpeedCaps']): number {
  const atHigh = c.midThreshold + (c.highThreshold - c.midThreshold) * c.midRatio
  if (raw > c.highThreshold) return atHigh + (raw - c.highThreshold) * c.highRatio
  if (raw > c.midThreshold) return c.midThreshold + (raw - c.midThreshold) * c.midRatio
  if (raw < c.lowThreshold) return c.lowThreshold - (c.lowThreshold - raw) * c.lowRatio
  return raw
}

export function computeStats(
  input: StatInput,
  champ: ChampionData,
  items: Record<string, ItemData>,
  rules: Rules,
): ComputedStats {
  const b = champ.base
  const n = input.level
  const bonus = sumStats([
    ...input.items.flatMap((id) => (id != null && items[id] ? [items[id].stats] : [])),
    input.bonusStats,
  ])
  const bonusAsPct = growth(0, b.attackSpeedPerLevel, n) + bonus.attackSpeedPct
  return {
    ...bonus,
    hp: growth(b.hp, b.hpPerLevel, n) + bonus.hp,
    mp: growth(b.mp, b.mpPerLevel, n) + bonus.mp,
    ad: growth(b.ad, b.adPerLevel, n) + bonus.ad,
    armor: growth(b.armor, b.armorPerLevel, n) + bonus.armor,
    mr: growth(b.mr, b.mrPerLevel, n) + bonus.mr,
    attackSpeedPct: bonusAsPct,
    critChance: Math.min(1, bonus.critChance),
    attackRange: b.attackRange + bonus.attackRange,
    attackSpeed: Math.min(rules.attackSpeedCap, b.attackSpeed + (b.attackSpeedRatio * bonusAsPct) / 100),
    moveSpeed: applyMoveSpeedCaps((b.moveSpeed + bonus.moveSpeedFlat) * (1 + bonus.moveSpeedPct / 100), rules.moveSpeedCaps),
  }
}
