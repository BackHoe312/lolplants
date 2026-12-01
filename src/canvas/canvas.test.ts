import { expect, it } from 'vitest'
import { screenToUnit, unitToScreen, zoomAt, type Viewport } from './coords'
import { distToSegment, simplify } from './simplify'

const vp: Viewport = { width: 1000, height: 800, mapSize: 15000, zoom: 2, pan: { x: 30, y: -40 } }

it('좌표 변환 왕복, y 뒤집기', () => {
  const u = { x: 1234, y: 5678 }
  const s = unitToScreen(u, vp)
  expect(screenToUnit(s, vp).x).toBeCloseTo(u.x)
  expect(screenToUnit(s, vp).y).toBeCloseTo(u.y)
  expect(unitToScreen({ x: 0, y: 100 }, vp).y).toBeLessThan(unitToScreen({ x: 0, y: 0 }, vp).y)
})

it('확대 시 커서 아래 지점 고정', () => {
  const anchor = { x: 400, y: 300 }
  const before = screenToUnit(anchor, vp)
  const after = screenToUnit(anchor, { ...vp, ...zoomAt(vp, anchor, 3) })
  expect(after.x).toBeCloseTo(before.x)
  expect(after.y).toBeCloseTo(before.y)
})

it('점 간략화', () => {
  expect(simplify([0, 0, 1, 0.01, 2, 0, 3, 5], 0.5)).toEqual([0, 0, 2, 0, 3, 5])
  expect(distToSegment(5, 5, 0, 0, 10, 0)).toBe(5)
})
