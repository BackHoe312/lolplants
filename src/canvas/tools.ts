import { addElement, toggleStructure } from '../board/actions'
import { newId, type BoardDoc, type BoardElement } from '../board/schema'
import { useBoard, type Tool } from '../board/store'
import type { Vec2 } from '../data/schema'
import { pixelsToUnits, type Viewport } from './coords'
import { distToSegment, simplify } from './simplify'

export type Hit = { type: 'token' | 'element' | 'structure'; id: string } | null

export interface ToolCtx {
  p: Vec2 // 인게임 유닛
  screen: Vec2
  hit: Hit
  evt: PointerEvent
  vp: Viewport
  openChampionPicker(tokenId: string): void
  openPingMenu(screen: Vec2, unit: Vec2): void
}

export interface ToolHandler {
  down?(c: ToolCtx): void
  move?(c: ToolCtx): void
  up?(c: ToolCtx): void
}

const store = () => useBoard.getState()
const update = (recipe: (d: BoardDoc) => void) => store().updateTransient(recipe)

function moveElement(e: BoardElement, dx: number, dy: number) {
  if (e.kind === 'stroke') e.points = e.points.map((v, i) => v + (i % 2 ? dy : dx))
  else if (e.kind === 'arrow') {
    e.from = { x: e.from.x + dx, y: e.from.y + dy }
    e.to = { x: e.to.x + dx, y: e.to.y + dy }
  } else e.pos = { x: e.pos.x + dx, y: e.pos.y + dy }
}

let drag: { hit: NonNullable<Hit>; last: Vec2; start: Vec2; moved: boolean } | null = null

const select: ToolHandler = {
  down(c) {
    if (c.evt.altKey) return c.openPingMenu(c.screen, c.p)
    if (!c.hit) return store().setView({ selection: [] })
    if (c.hit.type === 'structure') return toggleStructure(c.hit.id)
    store().setView({ selection: [c.hit.id] })
    drag = { hit: c.hit, last: c.p, start: c.screen, moved: false }
    store().beginTransient()
  },
  move(c) {
    if (!drag) return
    if (!drag.moved && Math.hypot(c.screen.x - drag.start.x, c.screen.y - drag.start.y) < 4) return
    drag.moved = true
    const dx = c.p.x - drag.last.x
    const dy = c.p.y - drag.last.y
    drag.last = c.p
    const { hit } = drag
    update((d) => {
      if (hit.type === 'token') {
        const t = d.tokens.find((t) => t.id === hit.id)!
        t.pos = { x: t.pos.x + dx, y: t.pos.y + dy }
      } else {
        const e = d.elements.find((e) => e.id === hit.id)
        if (e) moveElement(e, dx, dy)
      }
    })
  },
  up(c) {
    if (!drag) return
    const { hit, moved } = drag
    drag = null
    store().commitTransient(hit.type === 'token' ? '토큰 이동' : '이동')
    // 끌지 않고 클릭만 한 빈 토큰 → 챔피언 검색
    if (!moved && hit.type === 'token' && !store().doc!.tokens.find((t) => t.id === hit.id)!.championId) {
      c.openChampionPicker(hit.id)
    }
  },
}

let drawingId: string | null = null
const pen: ToolHandler = {
  down(c) {
    const { penColor, penWidth } = store().view
    drawingId = newId()
    store().beginTransient()
    update((d) => void d.elements.push({ id: drawingId!, kind: 'stroke', points: [c.p.x, c.p.y], color: penColor, width: penWidth }))
  },
  move(c) {
    if (!drawingId) return
    const id = drawingId
    update((d) => {
      const e = d.elements.find((e) => e.id === id)
      if (e?.kind === 'stroke') e.points.push(c.p.x, c.p.y)
    })
  },
  up(c) {
    if (!drawingId) return
    const id = drawingId
    drawingId = null
    const tol = pixelsToUnits(1.5, c.vp)
    update((d) => {
      const e = d.elements.find((e) => e.id === id)
      if (e?.kind !== 'stroke') return
      if (e.points.length === 2) e.points.push(e.points[0] + 1, e.points[1]) // 점 하나도 보이게
      e.points = simplify(e.points, tol)
    })
    store().commitTransient('펜')
  },
}

let erasing = false
function eraseAt(c: ToolCtx) {
  const r = pixelsToUnits(8, c.vp)
  const doc = store().doc!
  const ids = doc.elements
    .filter((e) => {
      if (e.kind !== 'stroke') return false
      const p = e.points.length >= 4 ? e.points : [...e.points, ...e.points]
      for (let i = 0; i + 3 < p.length; i += 2) {
        if (distToSegment(c.p.x, c.p.y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= r + e.width / 2) return true
      }
      return false
    })
    .map((e) => e.id)
  if (ids.length) update((d) => void (d.elements = d.elements.filter((e) => !ids.includes(e.id))))
}
const eraser: ToolHandler = {
  down(c) {
    erasing = true
    store().beginTransient()
    eraseAt(c)
  },
  move(c) {
    if (erasing) eraseAt(c)
  },
  up() {
    if (!erasing) return
    erasing = false
    store().commitTransient('지우개')
  },
}

let arrowId: string | null = null
const arrow: ToolHandler = {
  down(c) {
    const { penColor, penWidth } = store().view
    arrowId = newId()
    store().beginTransient()
    update((d) => void d.elements.push({ id: arrowId!, kind: 'arrow', from: c.p, to: c.p, color: penColor, width: penWidth }))
  },
  move(c) {
    const id = arrowId
    if (!id) return
    update((d) => {
      const e = d.elements.find((e) => e.id === id)
      if (e?.kind === 'arrow') e.to = c.p
    })
  },
  up(c) {
    const id = arrowId
    if (!id) return
    arrowId = null
    const e = store().doc!.elements.find((e) => e.id === id)
    if (e?.kind === 'arrow' && Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y) < pixelsToUnits(6, c.vp)) store().cancelTransient()
    else store().commitTransient('화살표')
  },
}

const text: ToolHandler = {
  down(c) {
    const value = window.prompt('텍스트')?.trim()
    if (value) addElement({ id: newId(), kind: 'text', pos: c.p, text: value, color: store().view.penColor, size: 400 })
  },
}

const ward: ToolHandler = {
  down(c) {
    const { wardType, wardTeam } = store().view
    addElement({ id: newId(), kind: 'ward', wardType, team: wardTeam, pos: c.p })
  },
}

const ping: ToolHandler = { down: (c) => c.openPingMenu(c.screen, c.p) }

const handlers: Record<Tool, ToolHandler> = { select, pen, eraser, arrow, text, ward, ping }

export function dispatch(phase: 'down' | 'move' | 'up', c: ToolCtx) {
  // Alt+클릭은 어느 도구에서나 핑
  if (phase === 'down' && c.evt.altKey) return c.openPingMenu(c.screen, c.p)
  handlers[store().view.tool][phase]?.(c)
}
