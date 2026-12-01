import { expect, it } from 'vitest'
import champions from '../../public/data/champions.json'
import items from '../../public/data/items.json'
import mapJson from '../../public/data/map.json'
import rulesJson from '../../public/data/rules.json'
import { createEmptyBoard } from '../board/schema'
import type { GameData } from '../data/load'
import { Champions, Items, MapData, Rules } from '../data/schema'
import { compressToEncodedURIComponent } from 'lz-string'
import { decodeLink, encodeBoard } from './link'
import { deserialize, serialize } from './serialize'

const data = {
  champions: Champions.parse(champions), items: Items.parse(items), itemKeys: {},
  rules: Rules.parse(rulesJson), map: MapData.parse(mapJson),
} as GameData

it('직렬화 왕복, 좌표 반올림, 링크 압축', () => {
  const doc = createEmptyBoard(data.map, data.rules.patch)
  doc.tokens[0].pos = { x: 10.6, y: 3.2 }
  doc.elements.push({ id: 'a', kind: 'stroke', points: [1.4, 2.6], color: '#fff', width: 50.5 })
  const raw = serialize(doc)
  const { doc: back, patchNotice } = deserialize(decodeLink(compressToEncodedURIComponent(raw)), data)
  expect(patchNotice).toBeUndefined()
  expect(back.tokens[0].pos).toEqual({ x: 11, y: 3 })
  expect(back.elements[0]).toMatchObject({ points: [1, 3], width: 51 })
})

it('과거 패치: 없는 아이템·챔피언을 비우고 안내', () => {
  const doc = createEmptyBoard(data.map, '1.0.1')
  doc.tokens[0].items[0] = 999999
  doc.tokens[0].items[1] = 3071
  doc.tokens[1].championId = 'NotAChampion'
  const { doc: back, patchNotice } = deserialize(serialize(doc), data)
  expect(back.tokens[0].items.slice(0, 2)).toEqual([null, 3071])
  expect(back.tokens[1].championId).toBeNull()
  expect(patchNotice).toEqual({ from: '1.0.1', to: data.rules.patch, removedItems: [{ tokenId: 'blue-top', itemId: 999999 }], removedChampions: ['NotAChampion'] })
})

it('잘못된 데이터는 거부', () => {
  expect(() => deserialize('{"schemaVersion":1}', data)).toThrow()
  expect(() => deserialize('not json', data)).toThrow()
})

it('링크 압축 형식: 왕복, 기존 형식보다 훨씬 짧음', () => {
  const doc = createEmptyBoard(data.map, data.rules.patch, '한타')
  doc.tokens[0].championId = 'Malphite'
  doc.tokens[0].level = 9
  doc.tokens[0].items[2] = 3071
  doc.tokens[0].bonusStats = { ap: 10 }
  const pts = Array.from({ length: 60 }, (_, i) => [5000 + i * 37, 6000 + Math.round(Math.sin(i / 5) * 400)]).flat()
  doc.elements.push(
    { id: 'a', kind: 'stroke', points: pts, color: '#ffe14d', width: 60 },
    { id: 'b', kind: 'arrow', from: { x: 100, y: 200 }, to: { x: 3000, y: 4000 }, color: '#fff', width: 60 },
    { id: 'c', kind: 'text', pos: { x: 7000, y: 7000 }, text: '여기서 한타', color: '#fff', size: 400 },
    { id: 'd', kind: 'ward', wardType: 'control', team: 'red', pos: { x: 9000, y: 4000 } },
    { id: 'e', kind: 'ping', pingType: 'danger', pos: { x: 8000, y: 8000 } },
  )
  doc.map.destroyed = ['blue-top-t1']
  const link = encodeBoard(doc)
  const oldLength = compressToEncodedURIComponent(serialize(doc)).length
  expect(link.length).toBeLessThan(oldLength / 2)
  const { doc: back } = deserialize(decodeLink(link), data)
  expect(back.title).toBe('한타')
  expect(back.tokens[0]).toMatchObject({ championId: 'Malphite', level: 9, bonusStats: { ap: 10 } })
  expect(back.tokens[0].items[2]).toBe(3071)
  expect(back.elements.map((e) => e.kind)).toEqual(['stroke', 'arrow', 'text', 'ward', 'ping'])
  const stroke = back.elements[0] as { points: number[] }
  stroke.points.forEach((v, i) => expect(Math.abs(v - pts[i])).toBeLessThanOrEqual(5))
  expect(back.map.destroyed).toEqual(['blue-top-t1'])
  // 압축 형식 이전 링크도 열린다
  expect(deserialize(decodeLink(compressToEncodedURIComponent(serialize(doc))), data).doc.title).toBe('한타')
})
