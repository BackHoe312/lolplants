import { applyPatches, enablePatches, produce, produceWithPatches, type Patch } from 'immer'
import { create } from 'zustand'
import type { Team, Vec2, WardType } from '../data/schema'
import type { BoardDoc } from './schema'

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
}

interface HistoryEntry {
  label: string
  patches: Patch[]
  inverse: Patch[]
}

const MAX_HISTORY = 200

export interface BoardStore {
  doc: BoardDoc | null
  view: ViewState
  currentPatch: string
  past: HistoryEntry[]
  future: HistoryEntry[]
  transient: { patches: Patch[]; inverse: Patch[] } | null
  load(doc: BoardDoc, currentPatch: string): void
  apply(label: string, recipe: (draft: BoardDoc) => void): void
  undo(): void
  redo(): void
  beginTransient(): void
  updateTransient(recipe: (draft: BoardDoc) => void): void
  commitTransient(label: string): void
  cancelTransient(): void
  setView(partial: Partial<ViewState>): void
}

const initialView: ViewState = {
  tool: 'select', selection: [], zoom: 1, pan: { x: 0, y: 0 }, penColor: '#ffe14d', penWidth: 60, wardType: 'stealth', wardTeam: 'blue',
}

// 편집 메타(수정 시각, 마지막 편집 패치)는 히스토리 밖에서 갱신한다
const touch = (doc: BoardDoc, patch: string): BoardDoc => ({ ...doc, updatedAt: Date.now(), patch })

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
    const [next, patches, inverse] = produceWithPatches(doc, recipe)
    if (patches.length === 0) return
    set({ doc: touch(next, currentPatch), past: [...past, { label, patches, inverse }].slice(-MAX_HISTORY), future: [] })
  },

  undo() {
    const { doc, past, future, currentPatch } = get()
    const entry = past.at(-1)
    if (!doc || !entry) return
    set({ doc: touch(applyPatches(doc, entry.inverse), currentPatch), past: past.slice(0, -1), future: [entry, ...future] })
  },

  redo() {
    const { doc, past, future, currentPatch } = get()
    const entry = future[0]
    if (!doc || !entry) return
    set({ doc: touch(applyPatches(doc, entry.patches), currentPatch), past: [...past, entry], future: future.slice(1) })
  },

  beginTransient: () => set({ transient: { patches: [], inverse: [] } }),

  updateTransient(recipe) {
    const { doc, transient } = get()
    if (!doc || !transient) return
    const [next, patches, inverse] = produceWithPatches(doc, recipe)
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

  setView: (partial) => set((s) => ({ view: produce(s.view, (v) => void Object.assign(v, partial)) })),
}))
