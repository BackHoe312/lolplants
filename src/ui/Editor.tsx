import type Konva from 'konva'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { addElement, resetBoard, setChampion, setItem, setTitle } from '../board/actions'
import { newId } from '../board/schema'
import { useBoard } from '../board/store'
import { BoardCanvas } from '../canvas/BoardCanvas'
import type { Viewport } from '../canvas/coords'
import type { GameData } from '../data/load'
import { allSpells, type SkillSlot, type Vec2 } from '../data/schema'
import { readBoardFile, saveBoardFile, download } from '../storage/file'
import { boardLink, LINK_WARN_LENGTH } from '../storage/link'
import { loadBoardRaw, saveBoard } from '../storage/local'
import { mapImage } from '../storage/png'
import { deserialize, type PatchNotice } from '../storage/serialize'
import { navigate } from '../router'
import { importCopy } from './boards'
import { Toolbar } from './Toolbar'
import { ChampionPanel } from './ChampionPanel'
import { Modal } from './Modal'
import { PingMenu } from './PingMenu'
import { TextInput } from './TextInput'
import { SearchPicker, type PickerOption } from './SearchPicker'
import { EXTRA_HELP, SHORTCUTS, useShortcuts } from './shortcuts'

type Picker = { kind: 'champion'; tokenId: string } | { kind: 'item'; tokenId: string; slot: number } | null

export function Editor({ id, data }: { id: string; data: GameData }) {
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [notice, setNotice] = useState<PatchNotice>()

  useEffect(() => {
    loadBoardRaw(id).then((raw) => {
      if (!raw) return setState('missing')
      try {
        const res = deserialize(raw, data)
        useBoard.getState().load(res.doc, data.rules.patch)
        setNotice(res.patchNotice)
        setState('ready')
      } catch {
        setState('missing')
      }
    })
  }, [id, data])

  if (state === 'loading') return <p className="center muted">불러오는 중…</p>
  if (state === 'missing')
    return (
      <p className="center">
        보드를 찾을 수 없습니다. <a href="#/">내 보드로</a>
      </p>
    )
  return <EditorReady data={data} notice={notice} onCloseNotice={() => setNotice(undefined)} />
}

function EditorReady({ data, notice, onCloseNotice }: { data: GameData; notice?: PatchNotice; onCloseNotice(): void }) {
  const doc = useBoard((s) => s.doc)!
  const canUndo = useBoard((s) => s.past.length > 0)
  const canRedo = useBoard((s) => s.future.length > 0)
  const selection = useBoard((s) => s.view.selection)
  const [picker, setPicker] = useState<Picker>(null)
  const [ping, setPing] = useState<{ screen: Vec2; unit: Vec2 } | null>(null)
  const [textAt, setTextAt] = useState<{ screen: Vec2; unit: Vec2; editId?: string } | null>(null)
  const [help, setHelp] = useState(false)
  const [panelOpen, setPanelOpen] = useState(true)
  const [toolbarOpen, setToolbarOpen] = useState(true)
  const [menu, setMenu] = useState(false)
  const [toast, setToast] = useState('')
  const stage = useRef<{ stage: Konva.Stage | null; vp: Viewport | null }>({ stage: null, vp: null })

  useShortcuts(useCallback(() => setHelp(true), []))

  // 자동 저장: 마지막 편집 1초 후, 탭을 닫거나 숨길 때 즉시
  useEffect(() => {
    let timer: number | undefined
    const save = () => {
      clearTimeout(timer)
      timer = undefined
      const { doc, transient } = useBoard.getState()
      if (!doc || transient) return
      const { stage: st, vp } = stage.current
      saveBoard(doc, st && vp ? { thumbnail: mapImage(st, vp, 240, 'image/jpeg') } : {}).catch(() => setToast('브라우저 저장에 실패했습니다. 파일로 저장해 주세요.'))
    }
    const unsub = useBoard.subscribe((s, prev) => {
      if (s.doc !== prev.doc && s.doc && s.doc.updatedAt !== prev.doc?.updatedAt) {
        clearTimeout(timer)
        timer = window.setTimeout(save, 1000)
      }
    })
    const flush = () => timer !== undefined && save()
    const onHide = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      flush()
      unsub()
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(t)
  }, [toast])

  const championOptions: PickerOption[] = useMemo(
    () =>
      Object.values(data.champions)
        .sort((a, b) => a.nameKo.localeCompare(b.nameKo, 'ko'))
        .map((c) => ({ key: c.id, label: c.nameKo, image: c.image, searchKeys: c.searchKeys })),
    [data],
  )
  const itemOptions: PickerOption[] = useMemo(
    () =>
      Object.values(data.items)
        .sort((a, b) => b.gold - a.gold)
        .map((i) => ({ key: String(i.id), label: i.nameKo, image: i.image, searchKeys: data.itemKeys[i.id], hint: `${i.nameKo} (${i.gold}골드)\n${i.descriptionKo}` })),
    [data],
  )

  const pickChampion = (tokenId: string, championId: string) => {
    const hasSkills = doc.elements.some((e) => e.kind === 'skill' && e.tokenId === tokenId)
    const prev = doc.tokens.find((t) => t.id === tokenId)!.championId
    setChampion(tokenId, championId, hasSkills && prev !== championId && confirm('이 챔피언이 맵에 놓은 스킬도 지울까요?'))
    useBoard.getState().setView({ selection: [tokenId] })
    setPicker(null)
  }

  const onDropSkill = (tokenId: string, slot: string, variant: string | undefined, pos: Vec2) => {
    const token = doc.tokens.find((t) => t.id === tokenId)
    const champ = token?.championId ? data.champions[token.championId] : undefined
    if (!champ || !allSpells(champ).some((s) => s.slot === slot)) return
    const el = { id: newId(), kind: 'skill' as const, tokenId, championId: champ.id, slot: slot as SkillSlot, ...(variant ? { variant } : {}), pos, rotation: 0 }
    addElement(el)
    // 놓은 뒤에도 챔피언 패널이 그대로 보이도록 선택은 바꾸지 않는다
  }

  const onDropFiles = async (files: FileList) => {
    try {
      const raws = await readBoardFile(files[0])
      const copy = await importCopy(raws[0], data)
      navigate(`/edit/${copy.id}`)
    } catch (e) {
      setToast((e as Error).message)
    }
  }

  const copyLink = async () => {
    setMenu(false)
    const link = boardLink(doc)
    await navigator.clipboard.writeText(link)
    setToast(link.length > LINK_WARN_LENGTH ? '링크를 복사했습니다. 링크가 길어 메신저에서 잘릴 수 있습니다. 파일 저장을 권장합니다.' : '링크를 복사했습니다.')
  }
  const savePng = () => {
    setMenu(false)
    const { stage: st, vp } = stage.current
    if (st && vp) download(`${doc.title || '보드'}.png`, mapImage(st, vp, 2048))
  }

  const selectedToken = doc.tokens.find((t) => selection.length === 1 && t.id === selection[0] && t.championId && data.champions[t.championId])

  return (
    <div className="editor">
      <header className="topbar">
        <a href="#/" className="brand">
          lolplants
        </a>
        <input className="title" value={doc.title} onChange={(e) => setTitle(e.target.value)} aria-label="보드 제목" />
        <button disabled={!canUndo} onClick={() => useBoard.getState().undo()} title="실행 취소 (Ctrl/⌘+Z)">
          ↶
        </button>
        <button disabled={!canRedo} onClick={() => useBoard.getState().redo()} title="다시 실행 (Ctrl/⌘+Shift+Z)">
          ↷
        </button>
        <button
          onClick={() => {
            if (confirm('보드를 초기화할까요? 챔피언·아이템·그림·구조물 상태가 모두 처음으로 돌아갑니다.\n(실행 취소로 되돌릴 수 있습니다)')) {
              resetBoard(data.map)
              useBoard.getState().setView({ selection: [] })
            }
          }}
          title="보드 초기화"
        >
          초기화
        </button>
        <div className="menu-wrap">
          <button onClick={() => setMenu(!menu)}>저장·공유 ▾</button>
          {menu && (
            <div className="menu">
              <button onClick={copyLink}>링크 복사</button>
              <button onClick={() => (setMenu(false), saveBoardFile(doc))}>파일로 저장</button>
              <button onClick={savePng}>PNG 이미지 저장</button>
            </div>
          )}
        </div>
      </header>
      {notice && (
        <div className="banner">
          이 보드는 {notice.from} 패치에서 만들어졌습니다. 현재 패치({notice.to}) 기준으로 스탯을 다시 계산했습니다.
          {notice.removedItems.length > 0 && ` 없어진 아이템 ${notice.removedItems.length}개를 빈칸으로 바꿨습니다 (id: ${notice.removedItems.map((r) => r.itemId).join(', ')}).`}
          {notice.removedChampions.length > 0 && ` 없어진 챔피언: ${notice.removedChampions.join(', ')}.`}
          <button onClick={onCloseNotice} aria-label="닫기">
            ✕
          </button>
        </div>
      )}
      <div className="workspace">
        {toolbarOpen && <Toolbar onHelp={() => setHelp(true)} />}
        <div className="canvas-wrap">
          <BoardCanvas
            data={data}
            onStage={useCallback((st, vp) => void (stage.current = { stage: st, vp }), [])}
            openChampionPicker={useCallback((tokenId) => setPicker({ kind: 'champion', tokenId }), [])}
            openPingMenu={useCallback((screen, unit) => setPing({ screen, unit }), [])}
            openTextInput={useCallback((screen, unit, editId) => setTextAt({ screen, unit, editId }), [])}
            onDropSkill={onDropSkill}
            onDropFiles={onDropFiles}
          />
          {ping && <PingMenu {...ping} onClose={() => setPing(null)} />}
          <button
            className="panel-toggle left"
            onClick={() => setToolbarOpen(!toolbarOpen)}
            title={toolbarOpen ? '툴바 숨기기' : '툴바 보이기'}
            aria-label={toolbarOpen ? '툴바 숨기기' : '툴바 보이기'}
            aria-expanded={toolbarOpen}
          >
            {toolbarOpen ? '◀' : '▶'}
          </button>
          <button
            className="panel-toggle"
            onClick={() => setPanelOpen(!panelOpen)}
            title={panelOpen ? '사이드 창 숨기기' : '사이드 창 보이기'}
            aria-label={panelOpen ? '사이드 창 숨기기' : '사이드 창 보이기'}
            aria-expanded={panelOpen}
          >
            {panelOpen ? '▶' : '◀'}
          </button>
          {textAt && <TextInput key={textAt.editId ?? `${textAt.unit.x},${textAt.unit.y}`} {...textAt} onClose={() => setTextAt(null)} />}
        </div>
        {!panelOpen ? null : selectedToken ? (
          <ChampionPanel
            token={selectedToken}
            data={data}
            onChangeChampion={() => setPicker({ kind: 'champion', tokenId: selectedToken.id })}
            onPickItem={(slot) => setPicker({ kind: 'item', tokenId: selectedToken.id, slot })}
          />
        ) : (
          <aside className="panel muted">
            <p>빈 토큰을 클릭하면 챔피언을 고를 수 있습니다.</p>
            <p>챔피언이 있는 토큰을 클릭하면 레벨·아이템·스탯을 설정합니다.</p>
            <p>구조물을 클릭하면 파괴 여부가 바뀝니다.</p>
          </aside>
        )}
      </div>
      {toast && <div className="toast">{toast}</div>}
      {picker?.kind === 'champion' && (
        <SearchPicker title="챔피언 선택" options={championOptions} onPick={(id) => pickChampion(picker.tokenId, id)} onClose={() => setPicker(null)} />
      )}
      {picker?.kind === 'item' && (
        <SearchPicker
          title="아이템 선택"
          options={itemOptions}
          onPick={(id) => {
            setItem(picker.tokenId, picker.slot, Number(id))
            setPicker(null)
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {help && (
        <Modal title="단축키" onClose={() => setHelp(false)}>
          <table className="stats">
            <tbody>
              {[...SHORTCUTS.map((s) => [s.keys, s.label]), ...EXTRA_HELP].map(([k, l]) => (
                <tr key={k}>
                  <th>
                    <kbd>{k}</kbd>
                  </th>
                  <td>{l}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal>
      )}
    </div>
  )
}
