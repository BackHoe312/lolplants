import { describe, expect, it } from 'vitest'
import rulesJson from '../../public/data/rules.json'
import { Rules, type ChampionData, type ItemData } from '../data/schema'
import { compare, damageMultiplier, effectiveHp, effectiveResist } from './damage'
import { applyMoveSpeedCaps, computeStats, growth } from './stats'
import { levelFromXp, xpForLevel } from './xp'

const rules = Rules.parse(rulesJson)

// ponytail: 기대값은 공식으로 손계산한 값이다. 설계서대로 인게임 1·9·18레벨 실측값으로 바꿀 것.
const malphite = {
  id: 'Malphite', nameKo: '말파이트', nameEn: 'Malphite', searchKeys: [], image: '', resource: 'mana',
  base: {
    hp: 665, hpPerLevel: 104, mp: 280, mpPerLevel: 60, ad: 62, adPerLevel: 4, armor: 40, armorPerLevel: 4.95,
    mr: 28, mrPerLevel: 2.05, attackSpeed: 0.736, attackSpeedRatio: 0.638, attackSpeedPerLevel: 3.4,
    attackRange: 125, moveSpeed: 335,
  },
  passive: { slot: 'P', nameKo: '', image: '', descriptionKo: '' },
  spells: [] as unknown as ChampionData['spells'],
} as ChampionData
const items: Record<string, ItemData> = {
  1: { id: 1, nameKo: '검', image: '', gold: 0, stats: { ad: 10, lethality: 10 }, descriptionKo: '', tags: [] },
  2: { id: 2, nameKo: '장화', image: '', gold: 0, stats: { moveSpeedFlat: 45 }, descriptionKo: '', tags: [] },
}

describe('stats', () => {
  it('레벨 성장: 18레벨에서 성장치 × 17 × 1.0', () => {
    expect(growth(665, 104, 1)).toBe(665)
    expect(growth(665, 104, 18)).toBeCloseTo(665 + 104 * 17, 6)
  })
  it('아이템·추가 스탯 합산, 공속, 이속', () => {
    const s = computeStats({ level: 1, items: [1, 2, null, null, null, null], bonusStats: { ap: 5 } }, malphite, items, rules)
    expect(s.ad).toBe(72)
    expect(s.ap).toBe(5)
    expect(s.lethality).toBe(10)
    expect(s.attackSpeed).toBeCloseTo(0.736, 3)
    expect(s.moveSpeed).toBe(380)
    const s18 = computeStats({ level: 18, items: [], bonusStats: {} }, malphite, items, rules)
    expect(s18.attackSpeed).toBeCloseTo(0.736 + 0.638 * 0.034 * 17, 3)
  })
  it('이동 속도 감쇠 구간이 연속', () => {
    const c = rules.moveSpeedCaps
    expect(applyMoveSpeedCaps(300, c)).toBe(300)
    expect(applyMoveSpeedCaps(490, c)).toBeCloseTo(475)
    expect(applyMoveSpeedCaps(500, c)).toBeCloseTo(480)
    expect(applyMoveSpeedCaps(200, c)).toBe(210)
  })
})

describe('damage', () => {
  it('피해 배율', () => {
    expect(damageMultiplier(100)).toBe(0.5)
    expect(damageMultiplier(0)).toBe(1)
    expect(damageMultiplier(-100)).toBe(1.5)
  })
  it('% 관통 후 고정 관통, 0 아래로 안 내림', () => {
    const t = { armor: 100, mr: 50, hp: 1000 } as never
    expect(effectiveResist(t, { armorPenPct: 30, lethality: 20 } as never, 'physical')).toBe(50)
    expect(effectiveResist(t, { magicPenPct: 0, magicPenFlat: 80 } as never, 'magic')).toBe(0)
    expect(effectiveHp(t, 'physical')).toBe(2000)
    expect(compare({ armorPenPct: 0, lethality: 0, magicPenPct: 0, magicPenFlat: 0 } as never, t).physicalTakenPct).toBe(50)
  })
})

describe('xp', () => {
  it('경험치 ↔ 레벨', () => {
    expect(levelFromXp(0, rules)).toBe(1)
    expect(levelFromXp(279, rules)).toBe(1)
    expect(levelFromXp(280, rules)).toBe(2)
    expect(levelFromXp(1e9, rules)).toBe(18)
    expect(xpForLevel(18, rules)).toBe(18360)
  })
})
