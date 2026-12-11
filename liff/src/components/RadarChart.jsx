// 雷達圖（0–100）：axes [{ key, label, score|null }]，score null 的軸標「尚無常模」、不畫點。
// prev：上一次的 axes（同順序），畫虛線對照。mid：中間參考圈（預設 50＝常模平均）。
const W = 340, H = 300, CX = W / 2, CY = H / 2 + 4, R = 100

const pt = (i, n, v) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n
  return [CX + Math.cos(a) * R * (v / 100), CY + Math.sin(a) * R * (v / 100)]
}
const path = (axes) => {
  const pts = axes.map((a, i) => (a.score == null ? null : pt(i, axes.length, a.score))).filter(Boolean)
  return pts.length ? pts.map((p) => p.join(',')).join(' ') : null
}

export default function RadarChart({ axes, prev, mid = 50, ariaLabel }) {
  const n = axes.length
  const cur = path(axes)
  const old = prev ? path(prev) : null
  return (
    <svg className="radar" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel ?? axes.map((a) => `${a.label} ${a.score ?? '尚無常模'}`).join('、')}>
      {[25, 50, 75, 100].map((g) => (
        <polygon key={g} points={axes.map((_, i) => pt(i, n, g).join(',')).join(' ')}
          fill="none" stroke="var(--line)" strokeWidth={g === 100 ? 1.5 : 1} />
      ))}
      <polygon points={axes.map((_, i) => pt(i, n, mid).join(',')).join(' ')} fill="none" stroke="var(--accent)" strokeDasharray="4 3" strokeWidth="1.5" />
      {axes.map((_, i) => { const [x, y] = pt(i, n, 100); return <line key={i} x1={CX} y1={CY} x2={x} y2={y} stroke="var(--line)" /> })}
      {old && <polygon points={old} fill="none" stroke="var(--ink-soft)" strokeDasharray="3 3" strokeWidth="1.5" />}
      {cur && <polygon points={cur} fill="rgba(74,103,65,0.25)" stroke="var(--brand)" strokeWidth="2" />}
      {axes.map((a, i) => {
        if (a.score == null) return null
        const [x, y] = pt(i, n, a.score)
        return <circle key={a.key} cx={x} cy={y} r="4" fill="var(--brand)" />
      })}
      {axes.map((a, i) => {
        const [x, y] = pt(i, n, 122)
        const anchor = Math.abs(x - CX) < 8 ? 'middle' : x > CX ? 'start' : 'end'
        const none = a.score == null
        return (
          <text key={a.key} x={x} y={y} textAnchor={anchor} fontSize="12" fill={none ? 'var(--ink-soft)' : 'var(--ink)'} fontWeight="700">
            <tspan x={x} dy="-0.2em">{a.label}</tspan>
            <tspan x={x} dy="1.2em" fontWeight="400" fontSize="11">{none ? '尚無常模' : a.score}</tspan>
          </text>
        )
      })}
    </svg>
  )
}
