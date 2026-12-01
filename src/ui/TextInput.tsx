import { useState } from 'react'
import { addElement } from '../board/actions'
import { newId } from '../board/schema'
import { useBoard } from '../board/store'
import type { Vec2 } from '../data/schema'

// 맵 위 클릭한 자리에서 바로 입력. Enter 로 확정, Shift+Enter 줄바꿈, Esc 취소
export function TextInput({ screen, unit, onClose }: { screen: Vec2; unit: Vec2; onClose(): void }) {
  const [value, setValue] = useState('')
  const color = useBoard((s) => s.view.penColor)
  const commit = () => {
    const text = value.trim()
    if (text) addElement({ id: newId(), kind: 'text', pos: unit, text, color, size: 400 })
    onClose()
  }
  return (
    <textarea
      autoFocus
      className="text-input"
      style={{ left: screen.x, top: screen.y, color }}
      rows={Math.max(1, value.split('\n').length)}
      placeholder="텍스트 입력 후 Enter"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          commit()
        } else if (e.key === 'Escape') onClose()
      }}
    />
  )
}
