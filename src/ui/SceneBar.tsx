import { useEffect, useRef, useState } from 'react'
import { addScene, removeScene } from '../board/actions'
import { MAX_SCENES, sceneIndex } from '../board/schema'
import { useBoard } from '../board/store'

// 장면 1~10 탭. 칸이 모자라면 가로로 스크롤(터치 드래그·휠)하고, 잘린 쪽에 화살표를 띄운다
export function SceneBar() {
  const count = useBoard((s) => s.doc!.scenes.length)
  const active = useBoard((s) => sceneIndex(s.doc!, s.view.scene))
  const strip = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ left: false, right: false })

  useEffect(() => {
    const el = strip.current!
    const check = () => setEdge({ left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 })
    check()
    el.addEventListener('scroll', check)
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => (el.removeEventListener('scroll', check), ro.disconnect())
  }, [count])

  // 바뀐 장면 탭이 보이도록
  useEffect(() => {
    // 최근 브라우저는 scrollIntoView 가 Promise 를 돌려준다. effect 가 그걸 반환하면 안 되므로 블록으로 감싼다
    strip.current?.children[active]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, count])

  const scrollBy = (dir: number) => void strip.current?.scrollBy({ left: dir * 120, behavior: 'smooth' })

  return (
    <div className="scenes" role="tablist" aria-label="장면">
      {edge.left && (
        <button className="scene-arrow" onClick={() => scrollBy(-1)} aria-label="앞 장면 보기">
          ‹
        </button>
      )}
      <div className="scene-strip" ref={strip}>
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={i === active}
            className={i === active ? 'active' : ''}
            onClick={() => useBoard.getState().showScene(i)}
            title={`장면 ${i + 1}`}
          >
            {i + 1}
          </button>
        ))}
      </div>
      {edge.right && (
        <button className="scene-arrow" onClick={() => scrollBy(1)} aria-label="뒤 장면 보기">
          ›
        </button>
      )}
      <button onClick={addScene} disabled={count >= MAX_SCENES} title="지금 장면을 복제해 새 장면 추가">
        +
      </button>
      <button onClick={removeScene} disabled={count <= 1} title={`장면 ${active + 1} 삭제`}>
        −
      </button>
    </div>
  )
}
