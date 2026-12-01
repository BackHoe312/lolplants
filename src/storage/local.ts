import { openDB, type DBSchema } from 'idb'
import { z } from 'zod'
import type { BoardDoc } from '../board/schema'
import { serialize } from './serialize'

export const BoardMeta = z.object({
  id: z.string(),
  title: z.string(),
  updatedAt: z.number(),
  thumbnail: z.string().optional(),
  source: z.string().optional(), // 링크로 가져온 보드의 원본 링크 데이터 해시
})
export type BoardMeta = z.infer<typeof BoardMeta>

interface Schema extends DBSchema {
  boards: { key: string; value: string }
  meta: { key: string; value: BoardMeta }
}

const db = () =>
  openDB<Schema>('lolplants', 1, {
    upgrade(d) {
      d.createObjectStore('boards')
      d.createObjectStore('meta', { keyPath: 'id' })
    },
  })

export async function saveBoard(doc: BoardDoc, extra: Partial<BoardMeta> = {}) {
  const d = await db()
  const prev = await d.get('meta', doc.id)
  const meta = BoardMeta.parse({ ...prev, ...extra, id: doc.id, title: doc.title, updatedAt: doc.updatedAt })
  const tx = d.transaction(['boards', 'meta'], 'readwrite')
  await Promise.all([tx.objectStore('boards').put(serialize(doc), doc.id), tx.objectStore('meta').put(meta), tx.done])
}

export const loadBoardRaw = async (id: string) => (await db()).get('boards', id)

export async function listBoards(): Promise<BoardMeta[]> {
  const all = await (await db()).getAll('meta')
  return all.flatMap((m) => (BoardMeta.safeParse(m).success ? [m] : [])).sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function deleteBoard(id: string) {
  const tx = (await db()).transaction(['boards', 'meta'], 'readwrite')
  await Promise.all([tx.objectStore('boards').delete(id), tx.objectStore('meta').delete(id), tx.done])
}

export async function findBySource(source: string): Promise<BoardMeta | undefined> {
  return (await listBoards()).find((m) => m.source === source)
}

export async function allBoardsRaw(): Promise<string[]> {
  return (await db()).getAll('boards')
}
