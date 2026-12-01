import type { BoardDoc } from '../board/schema'
import { serialize } from './serialize'

export function download(filename: string, data: Blob | string) {
  const url = typeof data === 'string' ? data : URL.createObjectURL(data)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  if (typeof data !== 'string') setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '_').trim() || '보드'

export const saveBoardFile = (doc: BoardDoc) =>
  download(`${safeName(doc.title)}.lolplants.json`, new Blob([serialize(doc)], { type: 'application/json' }))

export function saveBackupFile(boards: string[]) {
  download('lolplants-백업.json', new Blob([JSON.stringify({ lolplantsBackup: 1, boards })], { type: 'application/json' }))
}

// 백업 파일이면 보드 문자열 목록, 아니면 단일 보드 문자열 하나
export async function readBoardFile(file: File): Promise<string[]> {
  const text = await file.text()
  try {
    const json = JSON.parse(text)
    if (json?.lolplantsBackup === 1 && Array.isArray(json.boards)) return json.boards.filter((b: unknown) => typeof b === 'string')
  } catch {
    /* deserialize 에서 오류를 안내한다 */
  }
  return [text]
}
