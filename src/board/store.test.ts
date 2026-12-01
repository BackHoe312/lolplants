import { beforeEach, expect, it } from 'vitest'
import mapJson from '../../public/data/map.json'
import { MapData } from '../data/schema'
import { addElement, moveToken, resetBoard, setItem } from './actions'
import { createEmptyBoard } from './schema'
import { useBoard } from './store'

const s = () => useBoard.getState()
beforeEach(() => s().load(createEmptyBoard(MapData.parse(mapJson), '16.1.1'), '16.2.1'))

it('apply → undo → redo', () => {
  const start = s().doc!.tokens[0].pos
  moveToken('blue-top', { x: 1, y: 2 })
  setItem('blue-top', 0, 3071)
  expect(s().doc!.tokens[0].items[0]).toBe(3071)
  expect(s().doc!.patch).toBe('16.2.1') // 편집하면 현재 패치로 갱신
  s().undo()
  expect(s().doc!.tokens[0].items[0]).toBeNull()
  s().undo()
  expect(s().doc!.tokens[0].pos).toEqual(start)
  s().redo()
  expect(s().doc!.tokens[0].pos).toEqual({ x: 1, y: 2 })
  expect(s().future).toHaveLength(1)
  addElement({ id: 'w', kind: 'ward', wardType: 'stealth', team: 'blue', pos: { x: 0, y: 0 } })
  expect(s().future).toHaveLength(0) // 새 편집은 future 를 비운다
})

it('transient 여러 번 → 히스토리 1개', () => {
  const start = s().doc!.tokens[0].pos
  s().beginTransient()
  for (let i = 1; i <= 5; i++) s().updateTransient((d) => void (d.tokens[0].pos = { x: i, y: i }))
  s().commitTransient('드래그')
  expect(s().past).toHaveLength(1)
  expect(s().doc!.tokens[0].pos).toEqual({ x: 5, y: 5 })
  s().undo()
  expect(s().doc!.tokens[0].pos).toEqual(start)
  expect(s().past).toHaveLength(0)
})

it('transient 취소는 원상 복구', () => {
  const before = s().doc
  s().beginTransient()
  s().updateTransient((d) => void d.elements.push({ id: 's', kind: 'stroke', points: [0, 0, 1, 1], color: '#fff', width: 1 }))
  s().cancelTransient()
  expect(s().doc).toEqual(before)
})

it('변경 없는 apply 는 기록하지 않음', () => {
  s().apply('없음', () => {})
  expect(s().past).toHaveLength(0)
})

it('보드 초기화: 제목은 유지, 나머지는 처음으로, 실행 취소 가능', () => {
  const map = MapData.parse(mapJson)
  s().apply('제목', (d) => void (d.title = '한타'))
  moveToken('blue-top', { x: 1, y: 2 })
  setItem('blue-top', 0, 3071)
  addElement({ id: 'w', kind: 'ward', wardType: 'stealth', team: 'blue', pos: { x: 0, y: 0 } })
  s().apply('파괴', (d) => void d.map.destroyed.push('blue-top-t1'))
  const before = s().doc
  resetBoard(map)
  const fresh = createEmptyBoard(map, '16.2.1')
  expect(s().doc!.title).toBe('한타')
  expect(s().doc!.tokens).toEqual(fresh.tokens)
  expect(s().doc!.elements).toEqual([])
  expect(s().doc!.map).toEqual(fresh.map)
  s().undo()
  expect(s().doc!.tokens).toEqual(before!.tokens)
  expect(s().doc!.elements).toHaveLength(1)
})
