import { toggleTurretRange, updateElement } from '../board/actions'
import type { BoardElement } from '../board/schema'
import { useBoard, type Tool } from '../board/store'
import type { SkillShape } from '../data/schema'

const TOOLS: [Tool, string, string][] = [
  ['select', '선택', 'V'],
  ['pen', '펜', 'P'],
  ['eraser', '지우개', 'E'],
  ['arrow', '화살표', 'A'],
  ['text', '텍스트', 'T'],
  ['ward', '와드', 'W'],
  ['ping', '핑', 'G'],
]
const COLORS = ['#ffe14d', '#ffffff', '#ef4444', '#3b82f6', '#22c55e', '#a855f7']

// 원·직선·부채꼴 전환 시 현재 크기를 최대한 유지한다
function reshape(s: SkillShape, type: SkillShape['type']): SkillShape {
  const size = s.type === 'circle' ? s.radius : s.length
  if (type === 'circle') return { type, radius: s.type === 'circle' ? s.radius : size / 2 }
  if (type === 'line') return { type, length: s.type === 'circle' ? size * 2 : size, width: 150 }
  return { type, length: s.type === 'circle' ? size * 2 : size, angle: 60 }
}

export function Toolbar({ onHelp }: { onHelp(): void }) {
  const view = useBoard((s) => s.view)
  const setView = useBoard((s) => s.setView)
  const showTurretRange = useBoard((s) => s.doc!.map.showTurretRange)
  const skill = useBoard((s) => s.doc!.elements.find((e) => e.kind === 'skill' && s.view.selection.includes(e.id)))

  return (
    <nav className="toolbar">
      {TOOLS.map(([t, label, key]) => (
        <button key={t} className={view.tool === t ? 'active' : ''} onClick={() => setView({ tool: t })} title={`${label} (${key})`}>
          {label}
          <kbd>{key}</kbd>
        </button>
      ))}
      <hr />
      {(view.tool === 'pen' || view.tool === 'arrow' || view.tool === 'text') && (
        <>
          <div className="swatches">
            {COLORS.map((c) => (
              <button key={c} aria-label={c} className={view.penColor === c ? 'swatch on' : 'swatch'} style={{ background: c }} onClick={() => setView({ penColor: c })} />
            ))}
          </div>
          <label className="small">
            굵기
            <input type="range" min={20} max={200} step={10} value={view.penWidth} onChange={(e) => setView({ penWidth: Number(e.target.value) })} />
          </label>
        </>
      )}
      {view.tool === 'ward' && (
        <>
          <select value={view.wardType} onChange={(e) => setView({ wardType: e.target.value as typeof view.wardType })}>
            <option value="stealth">투명 와드</option>
            <option value="control">제어 와드</option>
            <option value="farsight">망원 와드</option>
          </select>
          <select value={view.wardTeam} onChange={(e) => setView({ wardTeam: e.target.value as typeof view.wardTeam })}>
            <option value="blue">블루</option>
            <option value="red">레드</option>
          </select>
        </>
      )}
      {skill?.kind === 'skill' && (
        <div className="shape-box">
          <span className="small">스킬 모양</span>
          {(['circle', 'line', 'cone'] as const).map((type) => (
            <button
              key={type}
              className={skill.shape.type === type ? 'active' : ''}
              onClick={() => updateElement(skill.id, { shape: reshape(skill.shape, type) } as Partial<BoardElement>)}
            >
              {{ circle: '원', line: '직선', cone: '부채꼴' }[type]}
            </button>
          ))}
        </div>
      )}
      <label className="small">
        <input type="checkbox" checked={showTurretRange} onChange={toggleTurretRange} /> 포탑 사거리
      </label>
      <button onClick={onHelp} title="단축키 (?)">?</button>
    </nav>
  )
}
