import type { ComputedStats } from './stats'

export type DamageType = 'physical' | 'magic'

export function damageMultiplier(resist: number): number {
  return resist >= 0 ? 100 / (100 + resist) : 2 - 100 / (100 - resist)
}

// % 관통을 먼저, 고정 관통을 나중에 적용. 관통으로는 0 아래로 내리지 않는다.
export function effectiveResist(target: ComputedStats, attacker: ComputedStats, type: DamageType): number {
  const r = type === 'physical' ? target.armor : target.mr
  if (r <= 0) return r
  const pct = type === 'physical' ? attacker.armorPenPct : attacker.magicPenPct
  const flat = type === 'physical' ? attacker.lethality : attacker.magicPenFlat
  return Math.max(0, r * (1 - pct / 100) - flat)
}

export function effectiveHp(stats: ComputedStats, type: DamageType): number {
  return stats.hp / damageMultiplier(type === 'physical' ? stats.armor : stats.mr)
}

export function compare(attacker: ComputedStats, target: ComputedStats) {
  return {
    physicalTakenPct: damageMultiplier(effectiveResist(target, attacker, 'physical')) * 100,
    magicTakenPct: damageMultiplier(effectiveResist(target, attacker, 'magic')) * 100,
  }
}
