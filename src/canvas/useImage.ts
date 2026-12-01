import { useEffect, useState } from 'react'

const cache = new Map<string, HTMLImageElement>()

// CDN 이미지도 PNG 저장이 되도록 crossOrigin 을 켠다
export function useImage(src: string | undefined): HTMLImageElement | undefined {
  const [, rerender] = useState(0)
  useEffect(() => {
    if (!src || cache.has(src)) return
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      cache.set(src, img)
      rerender((n) => n + 1)
    }
    img.src = src
  }, [src])
  return src ? cache.get(src) : undefined
}
