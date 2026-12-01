import { describe, expect, it } from 'vitest'
import { parseHash } from './router'

describe('parseHash', () => {
  it.each([
    ['', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/edit/abc', { name: 'edit', id: 'abc' }],
    ['#/b/N4Ig-x$', { name: 'link', data: 'N4Ig-x$' }],
    ['#/edit', { name: 'notFound' }],
    ['#/nope/1/2', { name: 'notFound' }],
  ])('%s', (hash, route) => expect(parseHash(hash)).toEqual(route))
})
