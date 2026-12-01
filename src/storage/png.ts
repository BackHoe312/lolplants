import type Konva from 'konva'
import { baseScale, unitToScreen, type Viewport } from '../canvas/coords'

// 현재 화면이 아니라 맵 전체를 그린다 (화면 밖 부분 포함)
export function mapImage(stage: Konva.Stage, vp: Viewport, outputPx: number, mime = 'image/png'): string {
  const topLeft = unitToScreen({ x: 0, y: vp.mapSize }, vp)
  const size = vp.mapSize * baseScale(vp) * vp.zoom
  return stage.toDataURL({ x: topLeft.x, y: topLeft.y, width: size, height: size, pixelRatio: outputPx / size, mimeType: mime, quality: 0.7 })
}
