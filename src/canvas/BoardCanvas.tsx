import type Konva from 'konva'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Arrow, Circle, Group, Image as KImage, Layer, Line, Rect, Stage, Text } from 'react-konva'
import { sceneOf, type BoardElement, type ChampionToken, type ElementOf } from '../board/schema'
import { useBoard } from '../board/store'
import type { GameData } from '../data/load'
import { allSpells, type Vec2 } from '../data/schema'
import { fitView, rootTransform, screenToUnit, zoomAt, type Viewport } from './coords'
import { dispatch, type Hit } from './tools'
import { PING_STYLE, ROLE_LABEL, TEAM_COLOR, WARD_COLOR } from './styles'
import { useImage } from './useImage'

export const SKILL_MIME = 'application/x-lolplants-skill'

const TOKEN_R = 380
// 페이지와 같은 글꼴 (캔버스 기본 Arial 대신)
const FONT = getComputedStyle(document.documentElement).fontFamily
// 맵 이미지 아이콘 크기에 맞춘 클릭 반경 (인게임 유닛)
const STRUCTURE_R = { turret: 165, inhibitor: 165, nexus: 260 } as const

interface Props {
  data: GameData
  onStage(stage: Konva.Stage | null, vp: Viewport | null): void
  openChampionPicker(tokenId: string): void
  openPingMenu(screen: Vec2, unit: Vec2): void
  openTextInput(screen: Vec2, unit: Vec2, editId?: string): void
  onDropSkill(tokenId: string, slot: string, variant: string | undefined, unit: Vec2): void
  onDropFiles(files: FileList): void
}

export function BoardCanvas({ data, onStage, openChampionPicker, openPingMenu, openTextInput, onDropSkill, onDropFiles }: Props) {
  const doc = useBoard((s) => s.doc)!
  const view = useBoard((s) => s.view)
  const scene = sceneOf(doc, view.scene)
  const setView = useBoard((s) => s.setView)
  const boxRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Konva.Stage>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [space, setSpace] = useState(false)
  const panning = useRef<{ start: Vec2; pan: Vec2 } | null>(null)
  const mapImg = useImage(`${import.meta.env.BASE_URL}map/map.jpg`)
  const mapSize = data.rules.mapSize

  const vp: Viewport = useMemo(() => ({ ...size, mapSize, zoom: view.zoom, pan: view.pan }), [size, mapSize, view.zoom, view.pan])

  useEffect(() => {
    const el = boxRef.current!
    let prev = { width: 0, height: 0 }
    const ro = new ResizeObserver(([e]) => {
      const next = { width: e.contentRect.width, height: e.contentRect.height }
      if (!prev.width && next.width > 0) setView(fitView({ ...next, mapSize }))
      else if (prev.width && next.width > 0) {
        // 툴바·사이드 창을 접고 펼 때 화면 중심이 같은 지점을 보도록 이동량의 절반만큼 민다
        const { pan } = useBoard.getState().view
        setView({ pan: { x: pan.x + (next.width - prev.width) / 2, y: pan.y + (next.height - prev.height) / 2 } })
      }
      if (next.width > 0) prev = next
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
    dispatch(phase, {
      p: screenToUnit(screen, vp),
      screen,
      hit: hitOf(e.target),
      evt: e.evt,
      vp,
      openChampionPicker,
      openPingMenu,
      openTextInput,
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
    const skill = e.dataTransfer.getData(SKILL_MIME)
    if (!skill || !size.width) return
    const { tokenId, slot, variant } = JSON.parse(skill)
    const rect = boxRef.current!.getBoundingClientRect()
    onDropSkill(tokenId, slot, variant, screenToUnit({ x: e.clientX - rect.left, y: e.clientY - rect.top }, vp))
  }

  const t = rootTransform(vp)
  const img = data.map.imageBounds
  const sel = new Set(view.selection)
  const destroyed = new Set(scene.map.destroyed)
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
            <Rect x={-10000} y={-10000} width={1e5} height={1e5} fill="#010a13" />
            <Group {...t}>{mapImg && <KImage image={mapImg} x={img.min.x} y={img.max.y} width={img.max.x - img.min.x} height={img.max.y - img.min.y} scaleY={-1} />}</Group>
          </Layer>
          <Layer>
            <Group {...t}>
              {/* 맵 이미지에 그려진 포탑·억제기·넥서스 위에 투명 버튼 (클릭 = 파괴 토글) */}
              {data.map.structures.map((s) => {
                const dead = destroyed.has(s.id)
                const r = STRUCTURE_R[s.type]
                return (
                  <Group key={s.id} x={s.pos.x} y={s.pos.y} hit={{ type: 'structure', id: s.id }}>
                    <Circle radius={r} fill={dead ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.001)'} stroke={dead ? '#9ca3af' : undefined} strokeWidth={20} />
                    {dead && <Line points={[-r * 0.6, -r * 0.6, r * 0.6, r * 0.6, 0, 0, -r * 0.6, r * 0.6, r * 0.6, -r * 0.6]} stroke="#e5e7eb" strokeWidth={30} />}
                  </Group>
                )
              })}
            </Group>
          </Layer>
          {/* 2. ranges */}
          <Layer listening={false}>
            <Group {...t}>
              {scene.map.showTurretRange &&
                data.map.structures
                  .filter((s) => s.type === 'turret' && !destroyed.has(s.id))
                  .map((s) => (
                    <Circle key={s.id} x={s.pos.x} y={s.pos.y} radius={data.rules.turretRange} stroke={TEAM_COLOR[s.team]} strokeWidth={30} dash={[120, 80]} fill={TEAM_COLOR[s.team]} opacity={0.35} />
                  ))}
              {scene.elements.map((e) =>
                e.kind === 'ward' ? (
                  <Circle key={e.id} x={e.pos.x} y={e.pos.y} radius={data.rules.wardRadius[e.wardType]} fill={WARD_COLOR[e.wardType]} opacity={0.12} stroke={WARD_COLOR[e.wardType]} strokeWidth={20} />
                ) : null,
              )}
            </Group>
          </Layer>
          {/* 3. elements, 4. tokens, 5. overlay */}
          <Layer>
            <Group {...t}>
              {scene.elements.map((e) => (
                <ElementNode key={e.id} el={e} selected={sel.has(e.id)} data={data} />
              ))}
            </Group>
          </Layer>
          <Layer>
            <Group {...t}>
              {scene.tokens.map((tk) => (
                <TokenNode key={tk.id} token={tk} selected={sel.has(tk.id)} image={tk.championId ? data.champions[tk.championId]?.image : undefined} />
              ))}
            </Group>
          </Layer>
        </Stage>
      )}
    </div>
  )
}

function TokenNode({ token, selected, image }: { token: ChampionToken; selected: boolean; image?: string }) {
  const img = useImage(image)
  return (
    <Group x={token.pos.x} y={token.pos.y} scaleY={-1} hit={{ type: 'token', id: token.id }}>
      <Circle radius={TOKEN_R} fill="#010a13" />
      {img ? (
        <Group clipFunc={(ctx) => ctx.arc(0, 0, TOKEN_R, 0, Math.PI * 2)}>
          <KImage image={img} x={-TOKEN_R} y={-TOKEN_R} width={TOKEN_R * 2} height={TOKEN_R * 2} />
        </Group>
      ) : (
        <Text text={ROLE_LABEL[token.role]} fontSize={220} fontFamily={FONT} fontStyle="bold" fill="#c8aa6e" width={TOKEN_R * 2} offsetX={TOKEN_R} offsetY={110} align="center" />
      )}
      <Circle radius={TOKEN_R} stroke={selected ? '#f0e6d2' : TEAM_COLOR[token.team]} strokeWidth={selected ? 90 : 70} />
      {/* 클라이언트 초상화처럼 바깥 금색 테두리 */}
      <Circle radius={TOKEN_R + 55} stroke={selected ? '#f0e6d2' : '#785a28'} strokeWidth={30} />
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
          <Text text={el.text} fontSize={el.size} fontFamily={FONT} fill={el.color} fontStyle="bold" lineHeight={1.2} shadowColor={el.color === '#000000' ? '#fff' : '#000'} shadowBlur={el.size / 6} shadowOpacity={0.9} {...glow} />
        </Group>
      )
    case 'ward':
      return (
        <Group x={el.pos.x} y={el.pos.y} hit={hit}>
          <Circle radius={150} fill={WARD_COLOR[el.wardType]} stroke={selected ? '#fff' : TEAM_COLOR[el.team]} strokeWidth={50} />
        </Group>
      )
    case 'ping':
      return <PingNode el={el} selected={selected} />
    case 'skill':
      return <SkillNode el={el} selected={selected} data={data} />
  }
}

const ICON = 520

function PingNode({ el, selected }: { el: ElementOf<'ping'>; selected: boolean }) {
  const img = useImage(PING_STYLE[el.pingType].icon)
  return (
    <Group x={el.pos.x} y={el.pos.y} scaleY={-1} hit={{ type: 'element', id: el.id }}>
      {selected && <Circle radius={ICON * 0.6} stroke="#fff" strokeWidth={30} />}
      {img ? <KImage image={img} x={-ICON / 2} y={-ICON / 2} width={ICON} height={ICON} /> : <Circle radius={ICON / 3} fill="#fff" />}
    </Group>
  )
}

// 스킬은 범위 없이 아이콘만 놓는다. 팀 색 테두리로 어느 쪽 스킬인지 구분
function SkillNode({ el, selected, data }: { el: ElementOf<'skill'>; selected: boolean; data: GameData }) {
  const champ = data.champions[el.championId]
  const spell = champ && allSpells(champ).find((s) => s.slot === el.slot)
  const image = (el.variant && spell?.variants?.find((v) => v.key === el.variant)?.image) || spell?.image
  const img = useImage(image)
  const team = el.tokenId.startsWith('red') ? 'red' : 'blue'
  const half = ICON / 2
  return (
    <Group x={el.pos.x} y={el.pos.y} scaleY={-1} hit={{ type: 'element', id: el.id }}>
      <Rect x={-half} y={-half} width={ICON} height={ICON} cornerRadius={60} fill="#111" />
      {img && (
        <Group clipFunc={(ctx) => ctx.roundRect(-half, -half, ICON, ICON, 60)}>
          <KImage image={img} x={-half} y={-half} width={ICON} height={ICON} />
        </Group>
      )}
      <Rect x={-half} y={-half} width={ICON} height={ICON} cornerRadius={60} stroke={selected ? '#fff' : TEAM_COLOR[team]} strokeWidth={selected ? 50 : 40} />
      {el.variant && <Text text={el.variant} fontFamily={FONT} fontSize={150} fontStyle="bold" fill="#fff" shadowColor="#000" shadowBlur={20} x={-half + 30} y={half - 170} />}
    </Group>
  )
}
