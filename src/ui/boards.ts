import { newId, type BoardDoc } from '../board/schema'
import type { GameData } from '../data/load'
import { saveBoard } from '../storage/local'
import { deserialize } from '../storage/serialize'

// 파일·링크·복제로 들어온 보드는 항상 새 id 의 복사본으로 저장한다
export async function importCopy(raw: string, data: GameData, extra: { title?: string; source?: string } = {}): Promise<BoardDoc> {
  const { doc } = deserialize(raw, data)
  const now = Date.now()
  const copy = { ...doc, id: newId(), createdAt: now, updatedAt: now, title: extra.title ?? doc.title }
  await saveBoard(copy, extra.source ? { source: extra.source } : {})
  return copy
}
