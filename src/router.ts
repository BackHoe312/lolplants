import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'home' }
  | { name: 'edit'; id: string }
  | { name: 'link'; data: string }
  | { name: 'notFound' }

// 새로고침 404를 피하려고 해시 라우팅(#/...)만 쓴다.
export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  if (parts.length === 0) return { name: 'home' }
  if (parts.length === 2 && parts[0] === 'edit') return { name: 'edit', id: decodeURIComponent(parts[1]) }
  if (parts.length === 2 && parts[0] === 'b') return { name: 'link', data: parts[1] }
  return { name: 'notFound' }
}

export function navigate(path: string) {
  location.hash = path
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  return parseHash(hash)
}
