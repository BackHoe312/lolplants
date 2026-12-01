import { useEffect, useRef, useState } from 'react'
import { createEmptyBoard } from '../board/schema'
import type { GameData } from '../data/load'
import { readBoardFile, saveBackupFile } from '../storage/file'
import { allBoardsRaw, deleteBoard, listBoards, loadBoardRaw, saveBoard, type BoardMeta } from '../storage/local'
import { navigate } from '../router'
import { importCopy } from './boards'

export function Home({ data }: { data: GameData }) {
  const [boards, setBoards] = useState<BoardMeta[] | null>(null)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const refresh = () => listBoards().then(setBoards, () => setError('브라우저 저장소를 열 수 없습니다.'))
  useEffect(() => void refresh(), [])

  const create = async () => {
    const doc = createEmptyBoard(data.map, data.rules.patch)
    await saveBoard(doc)
    navigate(`/edit/${doc.id}`)
  }
  const duplicate = async (m: BoardMeta) => {
    const raw = await loadBoardRaw(m.id)
    if (raw) await importCopy(raw, data, { title: `${m.title} (복사본)` })
    refresh()
  }
  const remove = async (m: BoardMeta) => {
    if (confirm(`"${m.title}" 보드를 삭제할까요? 되돌릴 수 없습니다.`)) await deleteBoard(m.id)
    refresh()
  }
  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setError('')
    let ok = 0
    let failed = 0
    for (const f of files) {
      for (const raw of await readBoardFile(f)) {
        try {
          await importCopy(raw, data)
          ok++
        } catch {
          failed++
        }
      }
    }
    if (failed) setError(`${failed}개 보드를 불러오지 못했습니다.`)
    if (ok === 1 && !failed && files.length === 1) {
      const [latest] = await listBoards()
      return navigate(`/edit/${latest.id}`)
    }
    refresh()
  }

  return (
    <div className="home">
      <header className="topbar">
        <span className="brand">lolplants</span>
        <span className="muted">패치 {data.rules.patch}</span>
      </header>
      <div className="home-actions">
        <button className="primary" onClick={create}>
          + 새 보드
        </button>
        <button onClick={() => fileRef.current?.click()}>파일 불러오기</button>
        <button disabled={!boards?.length} onClick={async () => saveBackupFile(await allBoardsRaw())}>
          전체 백업
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" multiple hidden onChange={(e) => (importFiles(e.target.files), (e.target.value = ''))} />
        <span className="muted small">파일 불러오기로 보드 파일과 백업 파일을 모두 열 수 있습니다.</span>
      </div>
      {error && <p className="error">{error}</p>}
      {boards?.length === 0 && <p className="muted center">아직 보드가 없습니다. 새 보드를 만들어 보세요.</p>}
      <ul className="cards">
        {boards?.map((m) => (
          <li key={m.id} className="card">
            <a href={`#/edit/${m.id}`}>
              {m.thumbnail ? <img src={m.thumbnail} alt="" /> : <div className="thumb-empty" />}
              <strong>{m.title}</strong>
              <span className="muted small">{new Date(m.updatedAt).toLocaleString('ko-KR')}</span>
            </a>
            <div className="card-actions">
              <button onClick={() => duplicate(m)}>복제</button>
              <button onClick={() => remove(m)}>삭제</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
