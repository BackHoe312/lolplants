import { current } from 'immer'
import type { MapData, PartialStats, Vec2 } from '../data/schema'
import { cloneScene, createEmptyScene, MAX_SCENES, type BoardDoc, type BoardElement, type Scene } from './schema'
import { useBoard } from './store'

const apply = (label: string, recipe: (d: BoardDoc, s: Scene) => void) => useBoard.getState().apply(label, recipe)
const token = (s: Scene, id: string) => s.tokens.find((t) => t.id === id)!

export const setTitle = (title: string) => apply('제목 변경', (d) => void (d.title = title))

export function setChampion(tokenId: string, championId: string | null, removeSkills: boolean) {
  apply('챔피언 지정', (_, s) => {
    token(s, tokenId).championId = championId
    if (removeSkills) s.elements = s.elements.filter((e) => !(e.kind === 'skill' && e.tokenId === tokenId))
  })
}
export const moveToken = (tokenId: string, pos: Vec2) => apply('토큰 이동', (_, s) => void (token(s, tokenId).pos = pos))
export const setLevel = (tokenId: string, level: number) => apply('레벨 변경', (_, s) => void (token(s, tokenId).level = level))
export const setItem = (tokenId: string, slot: number, itemId: number | null) =>
  apply('아이템 변경', (_, s) => void (token(s, tokenId).items[slot] = itemId))
export const setBonusStats = (tokenId: string, partial: PartialStats) =>
  apply('추가 스탯 변경', (_, s) => void Object.assign(token(s, tokenId).bonusStats, partial))
export const addElement = (el: BoardElement) => apply('추가', (_, s) => void s.elements.push(el))
export const updateElement = (id: string, partial: Partial<BoardElement>) =>
  apply('수정', (_, s) => void Object.assign(s.elements.find((e) => e.id === id)!, partial))
export function removeElements(ids: string[]) {
  if (ids.length) apply('삭제', (_, s) => void (s.elements = s.elements.filter((e) => !ids.includes(e.id))))
}

export function toggleStructure(structureId: string) {
  apply('구조물 파괴 토글', (_, s) => {
    const i = s.map.destroyed.indexOf(structureId)
    if (i >= 0) s.map.destroyed.splice(i, 1)
    else s.map.destroyed.push(structureId)
  })
}
export const toggleTurretRange = () => apply('포탑 사거리', (_, s) => void (s.map.showTurretRange = !s.map.showTurretRange))

// 제목·id 는 두고 장면을 빈 장면 하나로. 실행 취소 가능
export function resetBoard(map: MapData) {
  apply('보드 초기화', (d) => void (d.scenes = [createEmptyScene(map)]))
  useBoard.getState().showScene(0)
}

// 지금 보는 장면을 그대로 복제해 맨 뒤에 붙이고 그 장면으로 이동
export function addScene() {
  const { doc } = useBoard.getState()
  if (!doc || doc.scenes.length >= MAX_SCENES) return
  apply('장면 추가', (d, s) => void d.scenes.push(cloneScene(current(s))))
  useBoard.getState().showScene(doc.scenes.length)
}

export function removeScene() {
  const { doc, view } = useBoard.getState()
  if (!doc || doc.scenes.length <= 1) return
  apply('장면 삭제', (d) => void d.scenes.splice(Math.min(view.scene, d.scenes.length - 1), 1))
  useBoard.getState().showScene(view.scene - 1 < 0 ? 0 : view.scene - 1)
}
