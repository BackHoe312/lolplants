import type { PartialStats, Vec2 } from '../data/schema'
import type { BoardDoc, BoardElement } from './schema'
import { useBoard } from './store'

const apply = (label: string, recipe: (d: BoardDoc) => void) => useBoard.getState().apply(label, recipe)
const token = (d: BoardDoc, id: string) => d.tokens.find((t) => t.id === id)!

export const setTitle = (title: string) => apply('제목 변경', (d) => void (d.title = title))

export function setChampion(tokenId: string, championId: string | null, removeSkills: boolean) {
  apply('챔피언 지정', (d) => {
    token(d, tokenId).championId = championId
    if (removeSkills) d.elements = d.elements.filter((e) => !(e.kind === 'skill' && e.tokenId === tokenId))
  })
}
export const moveToken = (tokenId: string, pos: Vec2) => apply('토큰 이동', (d) => void (token(d, tokenId).pos = pos))
export const setLevel = (tokenId: string, level: number) => apply('레벨 변경', (d) => void (token(d, tokenId).level = level))
export const setItem = (tokenId: string, slot: number, itemId: number | null) =>
  apply('아이템 변경', (d) => void (token(d, tokenId).items[slot] = itemId))
export const setBonusStats = (tokenId: string, partial: PartialStats) =>
  apply('추가 스탯 변경', (d) => void Object.assign(token(d, tokenId).bonusStats, partial))
export const toggleAttackRange = (tokenId: string) =>
  apply('평타 사거리', (d) => void (token(d, tokenId).showAttackRange = !token(d, tokenId).showAttackRange))

export const addElement = (el: BoardElement) => apply('추가', (d) => void d.elements.push(el))
export const updateElement = (id: string, partial: Partial<BoardElement>) =>
  apply('수정', (d) => void Object.assign(d.elements.find((e) => e.id === id)!, partial))
export function removeElements(ids: string[]) {
  if (ids.length) apply('삭제', (d) => void (d.elements = d.elements.filter((e) => !ids.includes(e.id))))
}

export function toggleStructure(structureId: string) {
  apply('구조물 파괴 토글', (d) => {
    const i = d.map.destroyed.indexOf(structureId)
    if (i >= 0) d.map.destroyed.splice(i, 1)
    else d.map.destroyed.push(structureId)
  })
}
export const toggleTurretRange = () => apply('포탑 사거리', (d) => void (d.map.showTurretRange = !d.map.showTurretRange))
