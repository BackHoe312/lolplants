import { addElement, toggleStructure } from '../board/actions'
import { newId, sceneOf, type BoardElement, type Scene } from '../board/schema'
import { useBoard, type Tool } from '../board/store'
import type { Vec2 } from '../data/schema'
import { pixelsToUnits, unitToScreen, type Viewport } from './coords'
import { simplify } from './simplify'

export type Hit = { type: 'token' | 'element' | 'structure'; id: string } | null

export interface ToolCtx {
  p: Vec2 // 인게임 유닛
  screen: Vec2
  hit: Hit
  evt: PointerEvent
  vp: Viewport
  openChampionPicker(tokenId: string): void
  openPingMenu(screen: Vec2, unit: Vec2): void
  openTextInput(screen: Vec2, unit: Vec2, editId?: string): void
}

export interface ToolHandler {
  down?(c: ToolCtx): void
  move?(c: ToolCtx): void
  up?(c: ToolCtx): void
}

const store = () => useBoard.getState()
const update = (recipe: (s: Scene) => void) => store().updateTransient((_, s) => recipe(s))
const scene = () => sceneOf(store().doc!, store().view.scene)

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
    update((s) => {
      if (hit.type === 'token') {
        const t = s.tokens.find((t) => t.id === hit.id)!
        t.pos = { x: t.pos.x + dx, y: t.pos.y + dy }
      } else {
        const e = s.elements.find((e) => e.id === hit.id)
        if (e) moveElement(e, dx, dy)
      }
    })
  },
  up(c) {
    if (!drag) return
    const { hit, moved } = drag
    drag = null
    store().commitTransient(hit.type === 'token' ? '토큰 이동' : '이동')
    // 끌지 않고 클릭만 한 텍스트 → 바로 수정
    const el = hit.type === 'element' ? scene().elements.find((e) => e.id === hit.id) : undefined
    if (!moved && el?.kind === 'text') return c.openTextInput(unitToScreen(el.pos, c.vp), el.pos, el.id)
    // 끌지 않고 클릭만 한 빈 토큰 → 챔피언 검색
    if (!moved && hit.type === 'token' && !scene().tokens.find((t) => t.id === hit.id)!.championId) {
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
    update((s) => void s.elements.push({ id: drawingId!, kind: 'stroke', points: [c.p.x, c.p.y], color: penColor, width: penWidth }))
  },
  move(c) {
    if (!drawingId) return
    const id = drawingId
    update((s) => {
      const e = s.elements.find((e) => e.id === id)
      if (e?.kind === 'stroke') e.points.push(c.p.x, c.p.y)
    })
  },
  up(c) {
    if (!drawingId) return
    const id = drawingId
    drawingId = null
    const tol = pixelsToUnits(1.5, c.vp)
    update((s) => {
      const e = s.elements.find((e) => e.id === id)
      if (e?.kind !== 'stroke') return
      if (e.points.length === 2) e.points.push(e.points[0] + 1, e.points[1]) // 점 하나도 보이게
      e.points = simplify(e.points, tol)
    })
    store().commitTransient('펜')
  },
}

let erasing = false
// 펜 획뿐 아니라 화살표·텍스트·와드·핑 등 커서 아래 요소를 모두 지운다
function eraseAt(c: ToolCtx) {
  const hit = c.hit
  if (hit?.type !== 'element') return
  update((s) => void (s.elements = s.elements.filter((e) => e.id !== hit.id)))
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
    update((s) => void s.elements.push({ id: arrowId!, kind: 'arrow', from: c.p, to: c.p, color: penColor, width: penWidth }))
  },
  move(c) {
    const id = arrowId
    if (!id) return
    update((s) => {
      const e = s.elements.find((e) => e.id === id)
      if (e?.kind === 'arrow') e.to = c.p
    })
  },
  up(c) {
    const id = arrowId
    if (!id) return
    arrowId = null
    const e = scene().elements.find((e) => e.id === id)
    if (e?.kind === 'arrow' && Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y) < pixelsToUnits(6, c.vp)) store().cancelTransient()
    else store().commitTransient('화살표')
  },
}

// 누를 때 열면 이어지는 mousedown 이 포커스를 가져가 입력창이 바로 닫힌다
const text: ToolHandler = {
  up(c) {
    const el = c.hit?.type === 'element' ? scene().elements.find((e) => e.id === c.hit!.id) : undefined
    if (el?.kind === 'text') c.openTextInput(unitToScreen(el.pos, c.vp), el.pos, el.id)
    else c.openTextInput(c.screen, c.p)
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
