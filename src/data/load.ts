import { useEffect, useState } from 'react'
import { z } from 'zod'
import { searchKeysFor } from './hangul'
import { Champions, Items, MapData, Rules, type ChampionData, type ItemData } from './schema'

export interface GameData {
  champions: Record<string, ChampionData>
  items: Record<string, ItemData>
  itemKeys: Record<string, string[]>
  rules: Rules
  map: MapData
}

const fetchJson = async <T,>(name: string, schema: z.ZodType<T>): Promise<T> => {
  // GitHub Pages 는 JSON 을 10분 캐시한다. 배포 직후 새 코드 + 캐시된 옛 데이터로 검증이 깨지지 않게
  // 매번 서버에 최신인지 확인한다 (바뀌지 않았으면 304 라 비용은 작다)
  const res = await fetch(`${import.meta.env.BASE_URL}data/${name}`, { cache: 'no-cache' })
  if (!res.ok) throw new Error(`${name} 을(를) 불러오지 못했습니다 (${res.status})`)
  return schema.parse(await res.json())
}

let cache: Promise<GameData> | null = null
export function loadGameData(): Promise<GameData> {
  cache ??= Promise.all([
    fetchJson('champions.json', Champions),
    fetchJson('items.json', Items),
    fetchJson('rules.json', Rules),
    fetchJson('map.json', MapData),
  ]).then(([champions, items, rules, map]) => ({
    champions,
    items,
    itemKeys: Object.fromEntries(Object.values(items).map((i) => [i.id, searchKeysFor(i.nameKo)])),
    rules,
    map,
  }))
  cache.catch(() => (cache = null))
  return cache
}

export function useGameData(): { data?: GameData; error?: Error } {
  const [state, setState] = useState<{ data?: GameData; error?: Error }>({})
  useEffect(() => {
    loadGameData().then((data) => setState({ data }), (error) => setState({ error }))
  }, [])
  return state
}
