import { expect, it } from 'vitest'
import { choseong, matches, searchKeysFor } from './hangul'

it('초성·부분·영문·띄어쓰기 검색', () => {
  expect(choseong('말파이트')).toBe('ㅁㅍㅇㅌ')
  const keys = searchKeysFor('리 신', 'LeeSin')
  expect(matches(keys, '리신')).toBe(true)
  expect(matches(keys, 'ㄹㅅ')).toBe(true)
  expect(matches(keys, 'lee')).toBe(true)
  expect(matches(keys, '말파')).toBe(false)
})
