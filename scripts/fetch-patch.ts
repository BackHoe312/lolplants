// Data Dragon(ko_KR) + Meraki → public/data/*.json. overrides/ 를 덮어쓰고 zod 로 검증한다.
// 사용법: node scripts/fetch-patch.ts [--force]
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { Champions, Items, MapData, Rules, type ChampionData, type ItemData, type PartialStats, type SpellData } from '../src/data/schema.ts'
import { searchKeysFor } from '../src/data/hangul.ts'

const DD = 'https://ddragon.leagueoflegends.com'
const MERAKI = 'https://cdn.merakianalytics.com/riot/lol/resources/latest/en-US/champions.json'
const OUT = 'public/data'

const getJson = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} → ${res.status}`)
  return res.json()
}
const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8'))
const plainText = (html: string) =>
  html.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim()
const stripNote = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== '_note'))

const [patch] = (await getJson(`${DD}/api/versions.json`)) as string[]
const current = await readJson(`${OUT}/rules.json`).then((r) => r.patch).catch(() => null)
if (current === patch && !process.argv.includes('--force')) {
  console.log(`이미 최신 패치(${patch})입니다.`)
  process.exit(0)
}
console.log(`패치 ${current ?? '(없음)'} → ${patch}`)

const base = `${DD}/cdn/${patch}`
const [champFull, itemJson, meraki] = await Promise.all([
  getJson(`${base}/data/ko_KR/championFull.json`),
  getJson(`${base}/data/ko_KR/item.json`),
  getJson(MERAKI),
])

// ---- 챔피언
const skillPresets = stripNote(await readJson('overrides/skills/presets.json')) as Record<string, Record<string, unknown>>
const champOverrides = await readJson('overrides/champions/overrides.json')
const skillVariants = stripNote(await readJson('overrides/skills/variants.json')) as Record<string, Record<string, any>>
const RESOURCE: Record<string, ChampionData['resource']> = { 마나: 'mana', 기력: 'energy', 없음: 'none', '': 'none' }
const SLOTS = ['Q', 'W', 'E', 'R'] as const

const champions: Record<string, ChampionData> = {}
for (const c of Object.values<any>(champFull.data)) {
  const s = c.stats
  const spells = c.spells.map((sp: any, i: number): SpellData => {
    const ranges: number[] = sp.range ?? []
    const r = ranges.length && ranges.every((x) => x === ranges[0]) && ranges[0] > 0 && ranges[0] < 25000 ? ranges[0] : undefined
    return {
      slot: SLOTS[i],
      nameKo: sp.name,
      image: `${base}/img/spell/${sp.image.full}`,
      descriptionKo: plainText(sp.description),
      ...(r ? { range: r } : {}),
      ...(skillPresets[c.id]?.[SLOTS[i]] ? { shape: skillPresets[c.id][SLOTS[i]] } : {}),
      ...(skillVariants[c.id]?.[SLOTS[i]]
        ? { variants: skillVariants[c.id][SLOTS[i]].map((key: string) => ({ key, image: `${skillVariants[c.id].iconBase}${key.toLowerCase()}.png` })) }
        : {}),
    } as SpellData
  })
  const champ: ChampionData = {
    id: c.id,
    nameKo: c.name,
    nameEn: c.id,
    searchKeys: searchKeysFor(c.name, c.id),
    image: `${base}/img/champion/${c.image.full}`,
    resource: RESOURCE[c.partype] ?? 'other',
    base: {
      hp: s.hp, hpPerLevel: s.hpperlevel,
      mp: s.mp, mpPerLevel: s.mpperlevel,
      ad: s.attackdamage, adPerLevel: s.attackdamageperlevel,
      armor: s.armor, armorPerLevel: s.armorperlevel,
      mr: s.spellblock, mrPerLevel: s.spellblockperlevel,
      attackSpeed: s.attackspeed,
      // Data Dragon 에 없어 Meraki 값을 쓰고, 없으면 기본 공속과 같게 둔다
      attackSpeedRatio: meraki[c.id]?.stats?.attackSpeedRatio?.flat || s.attackspeed,
      attackSpeedPerLevel: s.attackspeedperlevel,
      attackRange: s.attackrange,
      moveSpeed: s.movespeed,
    },
    passive: { slot: 'P', nameKo: c.passive.name, image: `${base}/img/passive/${c.passive.image.full}`, descriptionKo: plainText(c.passive.description) },
    spells: spells as ChampionData['spells'],
  }
  const o = champOverrides[c.id]
  champions[c.id] = o ? { ...champ, ...o, base: { ...champ.base, ...o.base } } : champ
}

// ---- 아이템: 설명의 <stats> 블록에서 스탯을 읽는다 (Data Dragon stats 필드엔 스킬 가속·관통 등이 빠져 있음)
const STAT_LABELS: Record<string, [keyof PartialStats, number]> = {
  '체력': ['hp', 1], '마나': ['mp', 1], '공격력': ['ad', 1], '주문력': ['ap', 1],
  '방어력': ['armor', 1], '마법 저항력': ['mr', 1], '공격 속도%': ['attackSpeedPct', 1],
  '치명타 확률%': ['critChance', 0.01], '스킬 가속': ['abilityHaste', 1],
  '이동 속도': ['moveSpeedFlat', 1], '이동 속도%': ['moveSpeedPct', 1],
  '물리 관통력': ['lethality', 1], '방어구 관통력%': ['armorPenPct', 1],
  '마법 관통력': ['magicPenFlat', 1], '마법 관통력%': ['magicPenPct', 1],
}
const itemOverrides = await readJson('overrides/items/overrides.json')
const items: Record<string, ItemData> = {}
for (const [id, it] of Object.entries<any>(itemJson.data)) {
  // 100000 이상 id 는 다른 모드(칼바람 등) 전용 변형
  if (Number(id) >= 100000 || !it.maps?.['11'] || !it.gold?.purchasable || it.inStore === false || it.requiredChampion || it.requiredAlly) continue
  const desc: string = it.description
  const stats: PartialStats = {}
  const block = desc.match(/<stats>(.*?)<\/stats>/s)?.[1] ?? ''
  for (const [, label, value, pct] of block.matchAll(/([^<>]+?)\s*<attention>\s*([\d.]+)(%?)\s*<\/attention>/g)) {
    const m = STAT_LABELS[label.trim() + pct]
    if (m) stats[m[0]] = (stats[m[0]] ?? 0) + Number(value) * m[1]
  }
  const descriptionKo = plainText(desc.replace(/<stats>.*?<\/stats>/s, ''))
  const item: ItemData = {
    id: Number(id), nameKo: it.name, image: `${base}/img/item/${it.image.full}`,
    gold: it.gold.total, stats, descriptionKo, tags: it.tags ?? [],
  }
  const o = itemOverrides[id]
  items[id] = o ? { ...item, ...o, stats: { ...item.stats, ...o.stats } } : item
}

// ---- 규칙·맵 (사람이 관리하는 overrides 를 검증해서 복사)
const rules = Rules.parse({ ...stripNote(await readJson('overrides/rules.json')), patch })
const map = MapData.parse(stripNote(await readJson('overrides/map.json')))

await mkdir(OUT, { recursive: true })
const write = (name: string, data: unknown) => writeFile(`${OUT}/${name}`, JSON.stringify(data))
await write('champions.json', Champions.parse(champions))
await write('items.json', Items.parse(items))
await write('rules.json', rules)
await write('map.json', map)
console.log(`챔피언 ${Object.keys(champions).length}, 아이템 ${Object.keys(items).length} 저장 완료`)
