import type { CSSProperties } from 'react'

// 인게임 아이콘 (CommunityDragon 게임 파일). 룬 능력치 파편 아이콘이 있는 스탯은 그것을 쓰고,
// 마나·사거리·치명타는 인게임 스탯 창 아틀라스에서 잘라 쓴다.
const CD = 'https://raw.communitydragon.org/latest/game/assets'
const shard = (name: string): CSSProperties => ({ backgroundImage: `url(${CD}/perks/statmods/${name}.png)`, backgroundSize: 'contain' })
// ponytail: 아틀라스 좌표는 latest 기준 실측. 패치로 배치가 바뀌면 다시 맞출 것
const ATLAS = `${CD}/ux/lol/statspanel_atlas.png`
const cell = (x: number, y: number): CSSProperties => ({
  backgroundImage: `url(${ATLAS})`,
  backgroundSize: `${512 * (18 / 26)}px`,
  backgroundPosition: `-${x * (18 / 26)}px -${y * (18 / 26)}px`,
})

export const STAT_ICON: Record<string, CSSProperties> = {
  체력: shard('statmodshealthplusicon'),
  마나: cell(256, 409),
  공격력: shard('statmodsattackdamageicon'),
  주문력: shard('statmodsabilitypowericon'),
  방어력: shard('statmodsarmoricon'),
  '마법 저항력': shard('statmodsmagicresicon'),
  '공격 속도': shard('statmodsattackspeedicon'),
  사거리: cell(310, 435),
  '이동 속도': shard('statmodsmovementspeedicon'),
  '스킬 가속': shard('statmodscdrscalingicon'),
  치명타: cell(229, 487),
}
