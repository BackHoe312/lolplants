import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { BoardDoc } from '../board/schema'
import { serialize } from './serialize'

// ponytail: 기준값은 추정치. 설계서대로 디스코드·카톡에서 직접 테스트해 정할 것.
export const LINK_WARN_LENGTH = 4000

export function boardLink(doc: BoardDoc): string {
  return `${location.origin}${location.pathname}#/b/${compressToEncodedURIComponent(serialize(doc))}`
}

export function decodeLink(data: string): string {
  const raw = decompressFromEncodedURIComponent(data)
  if (!raw) throw new Error('링크가 손상되었습니다. 메신저에서 잘렸을 수 있습니다.')
  return raw
}

// 같은 링크를 두 번 가져오는지 판별하는 짧은 해시
export async function linkHash(data: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data))
  return [...new Uint8Array(buf).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
