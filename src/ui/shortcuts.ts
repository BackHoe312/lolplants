import { useEffect } from 'react'
import { removeElements } from '../board/actions'
import { useBoard, type Tool } from '../board/store'

export interface Shortcut {
  keys: string
  label: string
  match(e: KeyboardEvent, mod: boolean): boolean
  run(): void
}

const s = () => useBoard.getState()
const tool = (code: string, key: string, t: Tool, label: string): Shortcut => ({
  keys: key,
  label,
  match: (e, mod) => e.code === code && !mod && !e.altKey,
  run: () => s().setView({ tool: t }),
})

// 단축키 목록은 여기 한 곳. 도움말 팝업도 이 목록을 읽는다.
export const SHORTCUTS: Shortcut[] = [
  { keys: 'Ctrl/⌘+Z', label: '실행 취소', match: (e, mod) => mod && e.code === 'KeyZ' && !e.shiftKey, run: () => s().undo() },
  {
    keys: 'Ctrl/⌘+Shift+Z, Ctrl/⌘+Y',
    label: '다시 실행',
    match: (e, mod) => mod && ((e.code === 'KeyZ' && e.shiftKey) || e.code === 'KeyY'),
    run: () => s().redo(),
  },
  tool('KeyV', 'V', 'select', '선택/이동'),
  tool('KeyP', 'P', 'pen', '펜'),
  tool('KeyE', 'E', 'eraser', '지우개'),
  tool('KeyA', 'A', 'arrow', '화살표'),
  tool('KeyT', 'T', 'text', '텍스트'),
  tool('KeyW', 'W', 'ward', '와드'),
  tool('KeyG', 'G', 'ping', '핑'),
  {
    keys: 'Delete',
    label: '선택 요소 삭제',
    match: (e) => e.code === 'Delete' || e.code === 'Backspace',
    run: () => {
      removeElements(s().view.selection)
      s().setView({ selection: [] })
    },
  },
  { keys: 'Esc', label: '선택 해제', match: (e) => e.code === 'Escape', run: () => s().setView({ selection: [] }) },
]
export const EXTRA_HELP = [
  ['Space + 드래그', '맵 이동'],
  ['마우스 휠', '확대·축소'],
  ['Alt + 클릭', '핑 메뉴'],
  ['?', '단축키 도움말'],
]

export function useShortcuts(onHelp: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null
      if (e.isComposing || el?.matches('input, textarea, select, [contenteditable]') || document.querySelector('[data-modal]')) return
      if (e.key === '?') return onHelp()
      const mod = e.ctrlKey || e.metaKey
      const sc = SHORTCUTS.find((sc) => sc.match(e, mod))
      if (sc) {
        e.preventDefault()
        sc.run()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onHelp])
}
