import { useMemo, useState } from 'react'
import { setBonusStats, setItem, setLevel } from '../board/actions'
import { sceneOf, type ChampionToken } from '../board/schema'
import { useBoard } from '../board/store'
import type { GameData } from '../data/load'
import { allSpells, STAT_KEYS, type ItemData, type SpellData, type StatKey } from '../data/schema'
import { compare } from '../engine/damage'
import { computeStats, type ComputedStats } from '../engine/stats'
import { SKILL_MIME } from '../canvas/BoardCanvas'
import { STAT_ICON } from './statIcons'

const STAT_LABEL: Record<StatKey, string> = {
  hp: '체력', mp: '마나', ad: '공격력', ap: '주문력', armor: '방어력', mr: '마법 저항력',
  attackSpeedPct: '공격 속도 %', critChance: '치명타 %', abilityHaste: '스킬 가속',
  moveSpeedFlat: '이동 속도', moveSpeedPct: '이동 속도 %', lethality: '물리 관통력', armorPenPct: '방어구 관통 %',
  magicPenFlat: '마법 관통력', magicPenPct: '마법 관통 %', attackRange: '사거리',
}

interface Tip {
  image: string
  name: string
  sub: string
  stats?: string
  body: string
  note?: string
  rect: DOMRect
}

const spellTip = (sp: SpellData): Omit<Tip, 'rect'> => ({
  image: sp.image,
  name: sp.nameKo,
  sub: sp.slot === 'P' ? '기본 지속 효과' : `${sp.slot} 스킬`,
  body: sp.descriptionKo,
  note: sp.variants && '클릭하면 이어지는 스킬을 고를 수 있습니다.',
})

const itemTip = (item: ItemData): Omit<Tip, 'rect'> => ({
  image: item.image,
  name: item.nameKo,
  sub: `${item.gold.toLocaleString('ko-KR')} 골드`,
  stats: STAT_KEYS.filter((k) => item.stats[k])
    .map((k) => `${STAT_LABEL[k].replace(' %', '')} +${k === 'critChance' ? item.stats[k]! * 100 : item.stats[k]}${k.endsWith('Pct') || k === 'critChance' ? '%' : ''}`)
    .join('\n'),
  body: item.descriptionKo,
  note: '우클릭: 비우기',
})

const ROLE_KO = { top: '탑', jungle: '정글', mid: '미드', bot: '원딜', support: '서폿' } as const
const fmt = (n: number, d = 0) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('ko-KR')

function statRows(s: ComputedStats): [string, string][] {
  return [
    ['체력', fmt(s.hp)],
    ['마나', fmt(s.mp)],
    ['공격력', fmt(s.ad)],
    ['주문력', fmt(s.ap)],
    ['방어력', fmt(s.armor)],
    ['마법 저항력', fmt(s.mr)],
    ['공격 속도', fmt(s.attackSpeed, 3)],
    ['사거리', fmt(s.attackRange)],
    ['이동 속도', fmt(s.moveSpeed)],
    ['스킬 가속', fmt(s.abilityHaste)],
    ['치명타', `${fmt(s.critChance * 100)}%`],
  ]
}

interface Props {
  token: ChampionToken
  data: GameData
  onChangeChampion(): void
  onPickItem(slot: number): void
}

export function ChampionPanel({ token, data, onChangeChampion, onPickItem }: Props) {
  const tokens = useBoard((s) => sceneOf(s.doc!, s.view.scene).tokens)
  const champ = data.champions[token.championId!]
  const stats = useMemo(() => computeStats(token, champ, data.items, data.rules), [token, champ, data])
  const others = tokens.filter((t) => t.id !== token.id && t.championId && data.champions[t.championId])
  const [targetId, setTargetId] = useState<string>('')
  const [open, setOpen] = useState<string | null>(null)
  const [tip, setTip] = useState<Tip | null>(null)
  const showTip = (e: React.MouseEvent, t: Omit<Tip, 'rect'>) => setTip({ ...t, rect: e.currentTarget.getBoundingClientRect() })
  const openSpell = allSpells(champ).find((s) => s.slot === open)
  const dragSkill = (e: React.DragEvent, slot: string, variant?: string) =>
    e.dataTransfer.setData(SKILL_MIME, JSON.stringify({ tokenId: token.id, slot, variant }))
  const target = others.find((t) => t.id === targetId)
  const vs = target && compare(stats, computeStats(target, data.champions[target.championId!], data.items, data.rules))

  return (
    <aside className="panel">
      <div className="panel-head">
        <img src={champ.image} alt="" className={`portrait ${token.team}`} />
        <div>
          <div className="champ-name">{champ.nameKo}</div>
          <div className="muted">
            {token.team === 'blue' ? '블루' : '레드'} · {ROLE_KO[token.role]}
          </div>
        </div>
        <button onClick={onChangeChampion}>교체</button>
      </div>

      <label className="row">
        레벨 <strong>{token.level}</strong>
        <input type="range" min={1} max={18} value={token.level} onChange={(e) => setLevel(token.id, Number(e.target.value))} />
      </label>

      <h4>아이템</h4>
      <div className="items">
        {token.items.map((id, slot) => {
          const item = id != null ? data.items[id] : undefined
          return (
            <button
              key={slot}
              className="item-slot"
              aria-label={item ? item.nameKo : '아이템 선택'}
              onMouseEnter={(e) => item && showTip(e, itemTip(item))}
              onMouseLeave={() => setTip(null)}
              onClick={() => {
                setTip(null)
                onPickItem(slot)
              }}
              onContextMenu={(e) => {
                e.preventDefault()
                if (item) setItem(token.id, slot, null)
              }}
            >
              {item ? <img src={item.image} alt={item.nameKo} /> : '+'}
            </button>
          )
        })}
      </div>

      <h4>스킬 (맵으로 끌어다 놓기)</h4>
      <div className="skills">
        {allSpells(champ).map((sp) => (
          <figure key={sp.slot} onMouseEnter={(e) => showTip(e, spellTip(sp))} onMouseLeave={() => setTip(null)}>
            <img
              src={sp.image}
              alt={sp.slot}
              className={open === sp.slot ? 'open' : ''}
              draggable
              onDragStart={(e) => {
                setTip(null)
                dragSkill(e, sp.slot)
              }}
              onClick={() => sp.variants && setOpen(open === sp.slot ? null : sp.slot)}
            />
            <figcaption>{sp.slot === 'P' ? '패시브' : sp.slot}</figcaption>
          </figure>
        ))}
      </div>
      {openSpell?.variants && (
        <div className="skills variants">
          {openSpell.variants.map((v) => (
            <figure key={v.key} draggable onDragStart={(e) => dragSkill(e, openSpell.slot, v.key)} title={`${v.key} (${openSpell.slot} 다음 ${v.key[1]})`}>
              <img src={v.image} alt={v.key} draggable={false} />
              <figcaption>{v.key}</figcaption>
            </figure>
          ))}
        </div>
      )}

      {tip && (
        // 패널 왼쪽에 띄우는 설명 (패널 스크롤에 잘리지 않게 fixed)
        <div className="skill-tip" style={{ right: window.innerWidth - tip.rect.left + 10, top: Math.max(8, Math.min(tip.rect.top, window.innerHeight - 360)) }}>
          <div className="skill-tip-head">
            <img src={tip.image} alt="" />
            <div>
              <strong>{tip.name}</strong>
              <span>{tip.sub}</span>
            </div>
          </div>
          {tip.stats && <p className="tip-stats">{tip.stats}</p>}
          <p>{tip.body}</p>
          {tip.note && <p className="muted small">{tip.note}</p>}
        </div>
      )}

      <h4>스탯</h4>
      <table className="stats">
        <tbody>
          {statRows(stats).map(([k, v]) => (
            <tr key={k}>
              <th>
                <i className="stat-icon" style={STAT_ICON[k]} />
                {k}
              </th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <details>
        <summary>추가 스탯 (룬·스택·버프)</summary>
        <div className="bonus">
          {STAT_KEYS.map((k) => {
            const pct = k === 'critChance' ? 100 : 1
            const value = (token.bonusStats[k] ?? 0) * pct
            return (
              <label key={`${token.id}-${k}-${value}`}>
                {STAT_LABEL[k]}
                <input
                  type="number"
                  defaultValue={value || ''}
                  onBlur={(e) => {
                    const v = Number(e.target.value) / pct
                    if (Number.isFinite(v) && v !== (token.bonusStats[k] ?? 0)) setBonusStats(token.id, { [k]: v })
                  }}
                />
              </label>
            )
          })}
        </div>
      </details>

      <h4>비교</h4>
      <select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
        <option value="">대상 챔피언 선택</option>
        {others.map((t) => (
          <option key={t.id} value={t.id}>
            {t.team === 'blue' ? '블루' : '레드'} {ROLE_KO[t.role]} · {data.champions[t.championId!].nameKo}
          </option>
        ))}
      </select>
      {vs && (
        <p className="compare">
          {champ.nameKo}의 물리 피해는 <strong>{fmt(vs.physicalTakenPct, 1)}%</strong>, 마법 피해는{' '}
          <strong>{fmt(vs.magicTakenPct, 1)}%</strong>가 {data.champions[target!.championId!].nameKo}에게 들어갑니다.
        </p>
      )}
    </aside>
  )
}
