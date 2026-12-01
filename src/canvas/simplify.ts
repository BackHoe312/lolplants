// Douglas–Peucker. points = [x1, y1, x2, y2, ...]
export function simplify(points: number[], tolerance: number): number[] {
  const n = points.length / 2
  if (n <= 2) return points
  const keep = new Uint8Array(n)
  keep[0] = keep[n - 1] = 1
  const stack: [number, number][] = [[0, n - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [ax, ay, bx, by] = [points[a * 2], points[a * 2 + 1], points[b * 2], points[b * 2 + 1]]
    const len = Math.hypot(bx - ax, by - ay)
    let maxD = 0
    let idx = -1
    for (let i = a + 1; i < b; i++) {
      const px = points[i * 2]
      const py = points[i * 2 + 1]
      const d = len === 0 ? Math.hypot(px - ax, py - ay) : Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len
      if (d > maxD) [maxD, idx] = [d, i]
    }
    if (maxD > tolerance) {
      keep[idx] = 1
      stack.push([a, idx], [idx, b])
    }
  }
  return points.filter((_, i) => keep[i >> 1])
}

// 점 p 와 선분 ab 사이 거리 (지우개 판정)
export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}
