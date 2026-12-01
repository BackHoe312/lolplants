import { applyPatches, enablePatches, produce, produceWithPatches, type Patch } from 'immer'
import { create } from 'zustand'
import type { Team, Vec2, WardType } from '../data/schema'
import { sceneIndex, sceneOf, type BoardDoc, type Scene } from './schema'

enablePatches()

export type Tool = 'select' | 'pen' | 'eraser' | 'arrow' | 'text' | 'ward' | 'ping'

// 저장하지 않는 화면 상태
export interface ViewState {
  tool: Tool
  selection: string[]
  zoom: number
  pan: Vec2
  penColor: string
  penWidth: number
  wardType: WardType
  wardTeam: Team
  scene: number // 보고 있는 장면 번호 (0부터)
}

interface HistoryEntry {
  label: string
  patches: Patch[]
  inverse: Patch[]
}

const MAX_HISTORY = 200

// 레시피는 문서 전체와, 지금 보고 있는 장면의 draft 를 받는다
type Recipe = (draft: BoardDoc, scene: Scene) => void

export interface BoardStore {
  doc: BoardDoc | null
  view: ViewState
  currentPatch: string
  past: HistoryEntry[]
  future: HistoryEntry[]
  transient: { patches: Patch[]; inverse: Patch[] } | null
  load(doc: BoardDoc, currentPatch: string): void
  apply(label: string, recipe: Recipe): void
  undo(): void
  redo(): void
  beginTransient(): void
  updateTransient(recipe: Recipe): void
  commitTransient(label: string): void
  cancelTransient(): void
  showScene(i: number): void
  setView(partial: Partial<ViewState>): void
}

const initialView: ViewState = {
  tool: 'select', selection: [], zoom: 1, pan: { x: 0, y: 0 }, penColor: '#ffe14d', penWidth: 60, wardType: 'stealth', wardTeam: 'blue', scene: 0,
}

// 편집 메타(수정 시각, 마지막 편집 패치)는 히스토리 밖에서 갱신한다
const touch = (doc: BoardDoc, patch: string): BoardDoc => ({ ...doc, updatedAt: Date.now(), patch })

// 실행 취소·다시 실행이 바꾼 장면으로 화면을 옮긴다. 안 보이는 장면이 조용히 바뀌지 않게
const sceneOfPatches = (patches: Patch[], view: ViewState): ViewState => {
  const [root, i] = patches[0]?.path ?? []
  return root === 'scenes' && typeof i === 'number' && patches[0].path.length > 2 ? { ...view, scene: i, selection: [] } : view
}

export const useBoard = create<BoardStore>()((set, get) => ({
  doc: null,
  view: initialView,
  currentPatch: '',
  past: [],
  future: [],
  transient: null,

  load: (doc, currentPatch) => set({ doc, currentPatch, past: [], future: [], transient: null, view: initialView }),

  apply(label, recipe) {
    const { doc, currentPatch, past } = get()
    if (!doc) return
    const scene = sceneIndex(doc, get().view.scene)
    const [next, patches, inverse] = produceWithPatches(doc, (d) => recipe(d, d.scenes[scene]))
    if (patches.length === 0) return
    set({ doc: touch(next, currentPatch), past: [...past, { label, patches, inverse }].slice(-MAX_HISTORY), future: [] })
  },

  undo() {
    const { doc, past, future, currentPatch, view } = get()
    const entry = past.at(-1)
    if (!doc || !entry) return
    set({ doc: touch(applyPatches(doc, entry.inverse), currentPatch), past: past.slice(0, -1), future: [entry, ...future], view: sceneOfPatches(entry.inverse, view) })
  },

  redo() {
    const { doc, past, future, currentPatch, view } = get()
    const entry = future[0]
    if (!doc || !entry) return
    set({ doc: touch(applyPatches(doc, entry.patches), currentPatch), past: [...past, entry], future: future.slice(1), view: sceneOfPatches(entry.patches, view) })
  },

  beginTransient: () => set({ transient: { patches: [], inverse: [] } }),

  updateTransient(recipe) {
    const { doc, transient, view } = get()
    if (!doc || !transient) return
    const scene = sceneIndex(doc, view.scene)
    const [next, patches, inverse] = produceWithPatches(doc, (d) => recipe(d, d.scenes[scene]))
    set({ doc: next, transient: { patches: [...transient.patches, ...patches], inverse: [...inverse, ...transient.inverse] } })
  },

  // 드래그·펜 그리기 전체를 히스토리 1개로 남긴다
  commitTransient(label) {
    const { doc, transient, past, currentPatch } = get()
    if (!doc || !transient) return
    if (transient.patches.length === 0) return set({ transient: null })
    set({
      doc: touch(doc, currentPatch),
      transient: null,
      past: [...past, { label, ...transient }].slice(-MAX_HISTORY),
      future: [],
    })
  },

  cancelTransient() {
    const { doc, transient } = get()
    if (!doc || !transient) return
    set({ doc: applyPatches(doc, transient.inverse), transient: null })
  },

  // 장면 전환은 화면 상태라 실행 취소 대상이 아니다. 토큰 선택은 모든 장면에 같은 id 가 있어 유지한다
  showScene(i) {
    const { doc, view } = get()
    if (!doc) return
    const scene = sceneOf(doc, i)
    set({ view: { ...view, scene: sceneIndex(doc, i), selection: view.selection.filter((id) => scene.tokens.some((t) => t.id === id)) } })
  },

  setView: (partial) => set((s) => ({ view: produce(s.view, (v) => void Object.assign(v, partial)) })),
}))
