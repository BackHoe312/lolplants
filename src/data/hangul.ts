const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'

export function choseong(s: string): string {
  return [...s]
    .map((ch) => {
      const c = ch.charCodeAt(0) - 0xac00
      return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch
    })
    .join('')
}

export const normalize = (s: string) => s.replace(/\s+/g, '').toLowerCase()

// 한글 이름(띄어쓰기 제거), 초성, 영문 이름으로 검색할 키
export function searchKeysFor(...names: string[]): string[] {
  const keys = names.flatMap((n) => [normalize(n), normalize(choseong(n))])
  return [...new Set(keys)]
}

export function matches(keys: string[], query: string): boolean {
  const q = normalize(query)
  return q === '' || keys.some((k) => k.includes(q))
}
