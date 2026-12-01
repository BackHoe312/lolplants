import { useMemo, useState } from 'react'
import { matches } from '../data/hangul'
import { Modal } from './Modal'

export interface PickerOption {
  key: string
  label: string
  image: string
  searchKeys: string[]
  hint?: string
}

const COLS = 8

// 챔피언·아이템 검색 공용 팝업
export function SearchPicker({ title, options, onPick, onClose }: { title: string; options: PickerOption[]; onPick(key: string): void; onClose(): void }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const filtered = useMemo(() => options.filter((o) => matches(o.searchKeys, query)), [options, query])
  const cur = Math.min(index, filtered.length - 1)

  const onKey = (e: React.KeyboardEvent) => {
    const move = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS }[e.key]
    if (move) {
      e.preventDefault()
      setIndex(Math.max(0, Math.min(filtered.length - 1, cur + move)))
    } else if (e.key === 'Enter' && filtered[cur]) onPick(filtered[cur].key)
  }

  return (
    <Modal title={title} onClose={onClose}>
      <input
        autoFocus
        className="search"
        placeholder="이름, 초성, 영문으로 검색"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setIndex(0)
        }}
        onKeyDown={onKey}
      />
      <div className="picker-grid" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}>
        {filtered.map((o, i) => (
          <button key={o.key} className={i === cur ? 'pick active' : 'pick'} title={o.hint ?? o.label} onClick={() => onPick(o.key)}>
            <img src={o.image} alt="" loading="lazy" />
            <span>{o.label}</span>
          </button>
        ))}
        {filtered.length === 0 && <p className="muted">검색 결과가 없습니다.</p>}
      </div>
    </Modal>
  )
}
