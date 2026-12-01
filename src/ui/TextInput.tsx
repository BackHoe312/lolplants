import { useState } from 'react'
import { addElement, removeElements, updateElement } from '../board/actions'
import { newId, sceneOf, type BoardElement } from '../board/schema'
import { useBoard } from '../board/store'
import type { Vec2 } from '../data/schema'

// 맵 위에서 바로 입력·수정. Enter 확정, Shift+Enter 줄바꿈, Esc 취소. 수정 중 내용을 비우면 삭제
export function TextInput({ screen, unit, editId, onClose }: { screen: Vec2; unit: Vec2; editId?: string; onClose(): void }) {
  const editing = useBoard((s) => sceneOf(s.doc!, s.view.scene).elements.find((e) => e.id === editId))
  const original = editing?.kind === 'text' ? editing : undefined
  const [value, setValue] = useState(original?.text ?? '')
  const penColor = useBoard((s) => s.view.penColor)
  const color = original?.color ?? penColor
  const commit = () => {
    const text = value.trim()
    if (original) {
      if (!text) removeElements([original.id])
      else if (text !== original.text) updateElement(original.id, { text } as Partial<BoardElement>)
    } else if (text) addElement({ id: newId(), kind: 'text', pos: unit, text, color, size: 400 })
    onClose()
  }
  return (
    <textarea
      autoFocus
      onFocus={(e) => e.target.select()}
      className="text-input"
      style={{ left: screen.x, top: screen.y, color, transform: original ? 'none' : undefined }}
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
