// 클라이언트 팀 색 (블루 청록, 레드 진홍)
export const TEAM_COLOR = { blue: '#0bc6e3', red: '#e84057' } as const
export const ROLE_LABEL = { top: 'TOP', jungle: 'JG', mid: 'MID', bot: 'BOT', support: 'SUP' } as const
export const WARD_COLOR = { stealth: '#facc15', control: '#ec4899', farsight: '#60a5fa' } as const
// 인게임 핑 아이콘 (CommunityDragon 게임 파일). 순서 = 핑 휠 순서
const PING_BASE = 'https://raw.communitydragon.org/latest/game/assets/ux/minimap/pings/'
export const PING_STYLE = {
  missing: { label: '적 사라짐', icon: `${PING_BASE}mia_new.png` },
  danger: { label: '위험', icon: `${PING_BASE}caution.png` },
  onMyWay: { label: '가는 중', icon: `${PING_BASE}on_my_way_new.png` },
  retreat: { label: '후퇴', icon: `${PING_BASE}retreat.png` },
  assist: { label: '도움 요청', icon: `${PING_BASE}assist.png` },
  allIn: { label: '올인', icon: `${PING_BASE}all_in.png` },
  push: { label: '밀기', icon: `${PING_BASE}push.png` },
  hold: { label: '대기', icon: `${PING_BASE}hold.png` },
  bait: { label: '미끼', icon: `${PING_BASE}bait.png` },
  needVision: { label: '시야 필요', icon: `${PING_BASE}need_ward.png` },
  enemyVision: { label: '적 시야 있음', icon: `${PING_BASE}area_is_warded_small_red_new.png` },
  visionCleared: { label: '시야 정리됨', icon: `${PING_BASE}cleared.png` },
} as const
