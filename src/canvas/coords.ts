import type { Vec2 } from '../data/schema'

// 인게임 유닛 ↔ 화면 픽셀 변환은 여기에서만 한다. 인게임은 y 위쪽, 화면은 y 아래쪽.
export interface Viewport {
  width: number
  height: number
  mapSize: number
  zoom: number
  pan: Vec2 // 픽셀
}

export function baseScale(vp: Viewport): number {
  return Math.min(vp.width, vp.height) / vp.mapSize
}

// 캔버스 루트 그룹에 넣을 변환. y 뒤집기는 이 루트에서만 일어난다.
export function rootTransform(vp: Viewport) {
  const scale = baseScale(vp) * vp.zoom
  return { x: vp.pan.x, y: vp.pan.y + vp.mapSize * scale, scaleX: scale, scaleY: -scale }
}

export function unitToScreen(p: Vec2, vp: Viewport): Vec2 {
  const t = rootTransform(vp)
  return { x: t.x + p.x * t.scaleX, y: t.y + p.y * t.scaleY }
}

export function screenToUnit(p: Vec2, vp: Viewport): Vec2 {
  const t = rootTransform(vp)
  return { x: (p.x - t.x) / t.scaleX, y: (p.y - t.y) / t.scaleY }
}

// 화면 점 anchor 를 고정한 채 확대·축소
export function zoomAt(vp: Viewport, anchor: Vec2, nextZoom: number): { zoom: number; pan: Vec2 } {
  const zoom = Math.min(8, Math.max(0.5, nextZoom))
  const u = screenToUnit(anchor, vp)
  const scale = baseScale(vp) * zoom
  return { zoom, pan: { x: anchor.x - u.x * scale, y: anchor.y + u.y * scale - vp.mapSize * scale } }
}

// 화면 크기에 맞춰 맵을 가운데 둔다
export function fitView(vp: Omit<Viewport, 'zoom' | 'pan'>): { zoom: number; pan: Vec2 } {
  const size = Math.min(vp.width, vp.height)
  return { zoom: 1, pan: { x: (vp.width - size) / 2, y: (vp.height - size) / 2 } }
}

export const pixelsToUnits = (px: number, vp: Viewport) => px / (baseScale(vp) * vp.zoom)
