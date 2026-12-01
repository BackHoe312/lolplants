import { useEffect, useState } from 'react'
import type { GameData } from '../data/load'
import { decodeLink, linkHash } from '../storage/link'
import { findBySource } from '../storage/local'
import { importCopy } from './boards'

// 링크로 연 보드는 내 보드에 복사본으로 넣고 편집 화면으로 이동한다
export function LinkOpen({ encoded, data }: { encoded: string; data: GameData }) {
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const source = await linkHash(encoded)
      const existing = await findBySource(source)
      if (cancelled) return
      if (existing && confirm(`이미 가져온 보드가 있습니다 ("${existing.title}"). 그 보드를 열까요?\n취소를 누르면 복사본을 하나 더 만듭니다.`)) {
        return location.replace(`#/edit/${existing.id}`)
      }
      const copy = await importCopy(decodeLink(encoded), data, { source })
      if (!cancelled) location.replace(`#/edit/${copy.id}`)
    })().catch((e: Error) => setError(e.message))
    return () => void (cancelled = true)
  }, [encoded, data])

  return error ? (
    <p className="center error">
      {error} <a href="#/">내 보드로</a>
    </p>
  ) : (
    <p className="center muted">보드를 가져오는 중…</p>
  )
}
