import type Konva from 'konva'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Arrow, Circle, Group, Image as KImage, Layer, Line, Rect, Stage, Text, Transformer, Wedge } from 'react-konva'
import { updateElement } from '../board/actions'
import type { BoardElement, ChampionToken, ElementOf } from '../board/schema'
import { useBoard } from '../board/store'
import type { GameData } from '../data/load'
import type { Vec2 } from '../data/schema'
import { computeStats } from '../engine/stats'
import { fitView, rootTransform, screenToUnit, zoomAt, type Viewport } from './coords'
import { dispatch, type Hit } from './tools'
import { PING_STYLE, ROLE_LABEL, TEAM_COLOR, WARD_COLOR } from './styles'
import { useImage } from './useImage'

const TOKEN_R = 380

interface Props {
  data: GameData
  onStage(stage: Konva.Stage | null, vp: Viewport | null): void
  openChampionPicker(tokenId: string): void
  openPingMenu(screen: Vec2, unit: Vec2): void
  onDropSkill(tokenId: string, slot: string, unit: Vec2): void
  onDropFiles(files: FileList): void
}

// 인게임 좌표(y 위)인 루트 안에서 글자·이미지를 바로 세우는 그룹
const Upright = (p: { x: number; y: number; children: React.ReactNode }) => (
  <Group x={p.x} y={p.y} scaleY={-1}>
    {p.children}
  </Group>
)

export function BoardCanvas({ data, onStage, openChampionPicker, openPingMenu, onDropSkill, onDropFiles }: Props) {
  const doc = useBoard((s) => s.doc)!
  const view = useBoard((s) => s.view)
  const setView = useBoard((s) => s.setView)
  const boxRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Konva.Stage>(null)
  const trRef = useRef<Konva.Transformer>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [space, setSpace] = useState(false)
  const panning = useRef<{ start: Vec2; pan: Vec2 } | null>(null)
  const mapImg = useImage(`${import.meta.env.BASE_URL}map/rift.svg`)
  const mapSize = data.rules.mapSize

  const vp: Viewport = useMemo(() => ({ ...size, mapSize, zoom: view.zoom, pan: view.pan }), [size, mapSize, view.zoom, view.pan])

  useEffect(() => {
    const el = boxRef.current!
    let fitted = false
    const ro = new ResizeObserver(([e]) => {
      const next = { width: e.contentRect.width, height: e.contentRect.height }
      if (!fitted && next.width > 0) {
        fitted = true
        setView(fitView({ ...next, mapSize }))
      }
      setSize(next)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [mapSize, setView])

  useEffect(() => onStage(stageRef.current, size.width ? vp : null), [onStage, vp, size.width])

  // Space 를 누르는 동안 맵 이동
  useEffect(() => {
    const typing = () => (document.activeElement as HTMLElement | null)?.matches('input, textarea, [contenteditable]')
    const down = (e: KeyboardEvent) => e.code === 'Space' && !typing() && (e.preventDefault(), setSpace(true))
    const up = (e: KeyboardEvent) => e.code === 'Space' && setSpace(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  // 선택된 스킬에 회전·크기 핸들
  const selectedSkill = doc.elements.find((e) => e.kind === 'skill' && view.selection.includes(e.id))
  useEffect(() => {
    const tr = trRef.current
    if (!tr) return
    const node = selectedSkill ? stageRef.current?.findOne((n: Konva.Node) => n.id() === selectedSkill.id) : undefined
    tr.nodes(node ? [node] : [])
  }, [selectedSkill, doc])

  const hitOf = (target: Konva.Node): Hit => {
    for (let n: Konva.Node | null = target; n; n = n.getParent()) {
      const hit = n.getAttr('hit') as Hit | undefined
      if (hit) return hit
    }
    return null
  }

  const handle = (phase: 'down' | 'move' | 'up') => (e: Konva.KonvaEventObject<PointerEvent>) => {
    const stage = stageRef.current!
    const screen = stage.getPointerPosition()
    if (!screen) return
    if (phase === 'down' && (space || e.evt.button === 1)) {
      panning.current = { start: screen, pan: view.pan }
      return
    }
    if (panning.current) {
      if (phase === 'up') panning.current = null
      else {
        const { start, pan } = panning.current
        setView({ pan: { x: pan.x + screen.x - start.x, y: pan.y + screen.y - start.y } })
      }
      return
    }
    if (phase === 'down' && e.evt.button !== 0) return
    if (phase === 'down' && e.target.getParent()?.className === 'Transformer') return
    dispatch(phase, {
      p: screenToUnit(screen, vp),
      screen,
      hit: hitOf(e.target),
      evt: e.evt,
      vp,
      openChampionPicker,
      openPingMenu,
    })
  }

  const onWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()
    const anchor = stageRef.current!.getPointerPosition()!
    setView(zoomAt(vp, anchor, view.zoom * (e.evt.deltaY < 0 ? 1.15 : 1 / 1.15)))
  }

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    if (e.dataTransfer.files.length) return onDropFiles(e.dataTransfer.files)
    const skill = e.dataTransfer.getData('application/x-lolplants-skill')
    if (!skill) return
    const { tokenId, slot } = JSON.parse(skill)
    const rect = boxRef.current!.getBoundingClientRect()
    onDropSkill(tokenId, slot, screenToUnit({ x: e.clientX - rect.left, y: e.clientY - rect.top }, vp))
  }

  const t = rootTransform(vp)
  const sel = new Set(view.selection)
  const destroyed = new Set(doc.map.destroyed)
  const cursor = space ? 'grab' : view.tool === 'select' ? 'default' : 'crosshair'

  return (
    <div ref={boxRef} className="canvas-box" style={{ cursor }} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      {size.width > 0 && (
        <Stage
          ref={stageRef}
          width={size.width}
          height={size.height}
          onPointerDown={handle('down')}
          onPointerMove={handle('move')}
          onPointerUp={handle('up')}
          onWheel={onWheel}
          onContextMenu={(e) => e.evt.preventDefault()}
        >
          {/* 1. map: 클릭을 받지 않는 배경 */}
          <Layer listening={false}>
            <Rect x={-10000} y={-10000} width={1e5} height={1e5} fill="#0b1210" />
            <Group {...t}>{mapImg && <KImage image={mapImg} x={0} y={mapSize} width={mapSize} height={mapSize} scaleY={-1} />}</Group>
          </Layer>
          <Layer>
            <Group {...t}>
              {/* 구조물·오브젝트 (선택 도구로 구조물 클릭 = 파괴 토글) */}
              {data.map.objectives.map((o) => (
                <Group key={o.id} listening={false}>
                  <Circle x={o.pos.x} y={o.pos.y} radius={o.type === 'camp' ? 160 : 420} fill={o.type === 'camp' ? '#4b5d4f' : '#5b4a8a'} opacity={0.8} />
                  {o.type !== 'camp' && o.id !== 'grubs' && (
                    <Upright x={o.pos.x} y={o.pos.y}>
                      <Text text={o.type === 'dragon' ? '용' : '바론·유충'} fontSize={260} fill="#fff" align="center" width={1600} offsetX={800} offsetY={130} />
                    </Upright>
                  )}
                </Group>
              ))}
              {data.map.structures.map((s) => {
                const dead = destroyed.has(s.id)
                const r = s.type === 'nexus' ? 520 : s.type === 'inhibitor' ? 300 : 230
                return (
                  <Rect
                    key={s.id}
                    hit={{ type: 'structure', id: s.id }}
                    x={s.pos.x}
                    y={s.pos.y}
                    width={r * 2}
                    height={r * 2}
                    offsetX={r}
                    offsetY={r}
                    rotation={s.type === 'turret' ? 45 : 0}
                    cornerRadius={s.type === 'turret' ? 0 : r}
                    fill={dead ? '#444' : TEAM_COLOR[s.team]}
                    stroke="#111"
                    strokeWidth={50}
                    opacity={dead ? 0.5 : 1}
                  />
                )
              })}
            </Group>
          </Layer>
          {/* 2. ranges */}
          <Layer listening={false}>
            <Group {...t}>
              {doc.map.showTurretRange &&
                data.map.structures
                  .filter((s) => s.type === 'turret' && !destroyed.has(s.id))
                  .map((s) => (
                    <Circle key={s.id} x={s.pos.x} y={s.pos.y} radius={data.rules.turretRange} stroke={TEAM_COLOR[s.team]} strokeWidth={30} dash={[120, 80]} fill={TEAM_COLOR[s.team]} opacity={0.35} />
                  ))}
              {doc.elements.map((e) =>
                e.kind === 'ward' ? (
                  <Circle key={e.id} x={e.pos.x} y={e.pos.y} radius={data.rules.wardRadius[e.wardType]} fill={WARD_COLOR[e.wardType]} opacity={0.12} stroke={WARD_COLOR[e.wardType]} strokeWidth={20} />
                ) : null,
              )}
              {doc.tokens.map((tk) => <AttackRange key={tk.id} token={tk} data={data} />)}
            </Group>
          </Layer>
          {/* 3. elements, 4. tokens, 5. overlay */}
          <Layer>
            <Group {...t}>
              {doc.elements.map((e) => (
                <ElementNode key={e.id} el={e} selected={sel.has(e.id)} data={data} />
              ))}
            </Group>
          </Layer>
          <Layer>
            <Group {...t}>
              {doc.tokens.map((tk) => (
                <TokenNode key={tk.id} token={tk} selected={sel.has(tk.id)} image={tk.championId ? data.champions[tk.championId]?.image : undefined} />
              ))}
              <Transformer
                ref={trRef}
                rotateEnabled
                keepRatio={selectedSkill?.kind === 'skill' && selectedSkill.shape.type !== 'line'}
                ignoreStroke
                onTransformEnd={(e) => selectedSkill?.kind === 'skill' && onSkillTransform(selectedSkill, e.target)}
              />
            </Group>
          </Layer>
        </Stage>
      )}
    </div>
  )
}

function onSkillTransform(el: ElementOf<'skill'>, node: Konva.Node) {
  const sx = Math.abs(node.scaleX())
  const sy = Math.abs(node.scaleY())
  node.scale({ x: 1, y: 1 })
  const s = el.shape
  const shape =
    s.type === 'circle'
      ? { ...s, radius: s.radius * Math.max(sx, sy) }
      : s.type === 'line'
        ? { ...s, length: s.length * sx, width: s.width * sy }
        : { ...s, length: s.length * Math.max(sx, sy) }
  updateElement(el.id, { shape, rotation: node.rotation(), pos: { x: node.x(), y: node.y() } } as Partial<BoardElement>)
}

function AttackRange({ token, data }: { token: ChampionToken; data: GameData }) {
  const champ = token.championId ? data.champions[token.championId] : undefined
  if (!champ || !token.showAttackRange) return null
  const range = computeStats(token, champ, data.items, data.rules).attackRange
  return <Circle x={token.pos.x} y={token.pos.y} radius={range} stroke={TEAM_COLOR[token.team]} strokeWidth={25} dash={[80, 60]} />
}

function TokenNode({ token, selected, image }: { token: ChampionToken; selected: boolean; image?: string }) {
  const img = useImage(image)
  return (
    <Group x={token.pos.x} y={token.pos.y} scaleY={-1} hit={{ type: 'token', id: token.id }}>
      <Circle radius={TOKEN_R} fill="#111827" />
      {img ? (
        <Group clipFunc={(ctx) => ctx.arc(0, 0, TOKEN_R, 0, Math.PI * 2)}>
          <KImage image={img} x={-TOKEN_R} y={-TOKEN_R} width={TOKEN_R * 2} height={TOKEN_R * 2} />
        </Group>
      ) : (
        <Text text={ROLE_LABEL[token.role]} fontSize={220} fontStyle="bold" fill="#e5e7eb" width={TOKEN_R * 2} offsetX={TOKEN_R} offsetY={110} align="center" />
      )}
      <Circle radius={TOKEN_R} stroke={selected ? '#fff' : TEAM_COLOR[token.team]} strokeWidth={selected ? 90 : 70} />
    </Group>
  )
}

function ElementNode({ el, selected, data }: { el: BoardElement; selected: boolean; data: GameData }) {
  const hit = { type: 'element', id: el.id } as const
  const glow = selected ? { shadowColor: '#fff', shadowBlur: 12, shadowOpacity: 1 } : {}
  switch (el.kind) {
    case 'stroke':
      return <Line hit={hit} points={el.points} stroke={el.color} strokeWidth={el.width} lineCap="round" lineJoin="round" hitStrokeWidth={Math.max(el.width, 200)} {...glow} />
    case 'arrow':
      return (
        <Arrow hit={hit} points={[el.from.x, el.from.y, el.to.x, el.to.y]} stroke={el.color} fill={el.color} strokeWidth={el.width} pointerLength={el.width * 5} pointerWidth={el.width * 5} hitStrokeWidth={Math.max(el.width, 200)} {...glow} />
      )
    case 'text':
      return (
        <Group x={el.pos.x} y={el.pos.y} scaleY={-1} hit={hit}>
          <Text text={el.text} fontSize={el.size} fill={el.color} fontStyle="bold" stroke="#000" strokeWidth={el.size / 25} {...glow} />
        </Group>
      )
    case 'ward':
      return (
        <Group x={el.pos.x} y={el.pos.y} hit={hit}>
          <Circle radius={150} fill={WARD_COLOR[el.wardType]} stroke={selected ? '#fff' : TEAM_COLOR[el.team]} strokeWidth={50} />
        </Group>
      )
    case 'ping': {
      const st = PING_STYLE[el.pingType]
      return (
        <Group x={el.pos.x} y={el.pos.y} scaleY={-1} hit={hit}>
          <Circle radius={300} fill={st.color} opacity={0.9} stroke={selected ? '#fff' : '#000'} strokeWidth={40} />
          <Text text={st.glyph} fontSize={380} fontStyle="bold" fill="#111" width={600} offsetX={300} offsetY={190} align="center" />
        </Group>
      )
    }
    case 'skill':
      return <SkillNode el={el} selected={selected} data={data} />
  }
}

function SkillNode({ el, selected, data }: { el: ElementOf<'skill'>; selected: boolean; data: GameData }) {
  const spell = data.champions[el.championId]?.spells.find((s) => s.slot === el.slot)
  const img = useImage(spell?.image)
  const s = el.shape
  const style = { fill: '#f97316', opacity: 0.35, stroke: selected ? '#fff' : '#f97316', strokeWidth: 30 }
  return (
    <Group id={el.id} x={el.pos.x} y={el.pos.y} rotation={el.rotation} hit={{ type: 'element', id: el.id }}>
      {s.type === 'circle' && <Circle radius={s.radius} {...style} />}
      {s.type === 'line' && <Rect x={0} y={-s.width / 2} width={s.length} height={s.width} {...style} />}
      {s.type === 'cone' && <Wedge radius={s.length} angle={s.angle} rotation={-s.angle / 2} {...style} />}
      {img && <KImage image={img} x={-120} y={120} width={240} height={240} scaleY={-1} opacity={0.9} />}
    </Group>
  )
}
