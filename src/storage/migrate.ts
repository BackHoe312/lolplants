import { SCHEMA_VERSION } from '../board/schema'

// 형식이 바뀔 때마다 하나씩 추가: { 1: (v1) => v2 }
const migrations: Record<number, (old: any) => unknown> = {
  // v1 → v2: 장면이 하나뿐이던 보드를 장면 목록으로
  1: ({ tokens, elements, map, ...rest }) => ({ ...rest, schemaVersion: 2, scenes: [{ tokens, elements, map }] }),
}

export function migrate(raw: unknown): unknown {
  let doc = raw as { schemaVersion?: unknown }
  while (typeof doc?.schemaVersion === 'number' && doc.schemaVersion < SCHEMA_VERSION) {
    const step = migrations[doc.schemaVersion]
    if (!step) throw new Error(`지원하지 않는 보드 형식입니다 (v${doc.schemaVersion})`)
    doc = step(doc) as typeof doc
  }
  return doc
}
