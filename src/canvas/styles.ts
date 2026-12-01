export const TEAM_COLOR = { blue: '#3b82f6', red: '#ef4444' } as const
export const ROLE_LABEL = { top: 'TOP', jungle: 'JG', mid: 'MID', bot: 'BOT', support: 'SUP' } as const
export const WARD_COLOR = { stealth: '#facc15', control: '#ec4899', farsight: '#60a5fa' } as const
export const PING_STYLE = {
  missing: { glyph: '?', color: '#facc15', label: '적 사라짐' },
  danger: { glyph: '!', color: '#ef4444', label: '위험' },
  onMyWay: { glyph: '➜', color: '#3b82f6', label: '지원 감' },
  retreat: { glyph: '↩', color: '#a855f7', label: '후퇴' },
  assist: { glyph: '✚', color: '#22c55e', label: '도움 필요' },
} as const
