import { addElement } from '../board/actions'
import { newId, PingType } from '../board/schema'
import { PING_STYLE } from '../canvas/styles'
import type { Vec2 } from '../data/schema'

// 클릭 지점 둘레에 핑 종류를 고르는 휠 메뉴
export function PingMenu({ screen, unit, onClose }: { screen: Vec2; unit: Vec2; onClose(): void }) {
  const types = PingType.options
  return (
    <div className="ping-backdrop" data-modal onPointerDown={onClose} onContextMenu={(e) => e.preventDefault()}>
      {types.map((t, i) => {
        const a = (i / types.length) * Math.PI * 2 - Math.PI / 2
        const st = PING_STYLE[t]
        return (
          <button
            key={t}
            className="ping-btn"
            title={st.label}
            style={{ left: screen.x + Math.cos(a) * 105, top: screen.y + Math.sin(a) * 105 }}
            onPointerDown={(e) => {
              e.stopPropagation()
              addElement({ id: newId(), kind: 'ping', pingType: t, pos: unit })
              onClose()
            }}
          >
            <img src={st.icon} alt="" />
            <span>{st.label}</span>
          </button>
        )
      })}
    </div>
  )
}
