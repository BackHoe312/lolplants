import type { Rules } from '../data/schema'

export function xpForLevel(level: number, rules: Rules): number {
  return rules.xpToLevel[Math.max(1, Math.min(rules.maxLevel, level))]
}

export function levelFromXp(xp: number, rules: Rules): number {
  let level = 1
  while (level < rules.maxLevel && xp >= rules.xpToLevel[level + 1]) level++
  return level
}
