// 輕量趨勢折線圖（不引入圖表套件）。series: [{ key, label, color, points: [{x: Date, y: number|null}] }]
// series 可加 dashed: true 畫虛線（例如目標線，不畫點）
// auto=true 時依資料自動決定 Y 軸範圍（體重、1RM 等不從 0 開始的數值用）
// refs: { band: [lo, hi|null], lines: [{ y, label }] } 畫正常範圍色帶與高低標虛線（Y 軸會一併涵蓋）
// point 可加 sd（畫 ± 誤差線）、head／tip（自訂小框文字）；y 為 null 但有 tip 的點畫灰色空心點，也點得到
// 手機點圖上任一處 → 選到最近的那一次紀錄，顯示直線＋小框（日期與各線數值）；再點同一次或點圖外收起
import { useEffect, useRef, useState } from 'react'

export default function LineChart({ series, yMax: yMaxProp = 100, yMin: yMinProp = 0, auto = false, height = 180, label = '分數趨勢圖', unit = '', refs = null }) {
  const [sel, setSel] = useState(null) // 選到的日期（毫秒）
  const figRef = useRef(null)
  useEffect(() => {
    if (sel == null) return undefined
    const off = (e) => { if (figRef.current && !figRef.current.contains(e.target)) setSel(null) }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [sel])
  const all = series.flatMap((s) => s.points)
  if (all.length === 0) return null
  const refYs = refs ? [...(refs.lines ?? []).map((l) => l.y), ...(refs.band ?? []).filter((v) => v != null)] : []
  const [yMin, yMax] = auto ? autoRange([...all.filter((p) => p.y != null).flatMap((p) => (p.sd ? [p.y - p.sd, p.y + p.sd] : [p.y])), ...refYs]) : [yMinProp, yMaxProp]
  const W = 320
  const H = height
  const pad = { l: 30, r: refs?.lines?.length ? 58 : 12, t: 12, b: 26 }
  const xs = all.map((p) => +p.x)
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  const sx = (x) => (x1 === x0 ? (pad.l + W - pad.r) / 2 : pad.l + ((+x - x0) / (x1 - x0)) * (W - pad.l - pad.r))
  const sy = (y) => pad.t + (1 - (y - yMin) / (yMax - yMin)) * (H - pad.t - pad.b)
  const ticks = [yMin, (yMin + yMax) / 2, yMax]
  const fmtY = (t) => `${Math.round(t * 10) / 10}`
  const fmt = (d) => `${d.getMonth() + 1}/${d.getDate()}`
  const dates = [...new Set(series.filter((s) => !s.dashed).flatMap((s) => s.points.filter((p) => p.y != null || p.tip).map((p) => +p.x)))].sort((a, b) => a - b)

  const onTap = (e) => {
    if (dates.length === 0) return
    const box = e.currentTarget.getBoundingClientRect()
    const vx = ((e.clientX - box.left) / box.width) * W
    let best = dates[0]
    for (const d of dates) if (Math.abs(sx(d) - vx) < Math.abs(sx(best) - vx)) best = d
    setSel((cur) => (cur === best ? null : best))
  }
  const fmtV = (y) => `${Math.round(y * 10) / 10}${unit ? ` ${unit}` : ''}`
  const tip = (() => {
    if (sel == null || !dates.includes(sel)) return null
    const rows = series.filter((s) => !s.dashed).map((s) => {
      const p = s.points.find((q) => +q.x === sel && (q.y != null || q.tip))
      if (p?.tip) return { key: s.key, color: p.y == null ? 'var(--ink-soft)' : s.color, text: p.tip, head: p.head }
      return p ? { key: s.key, color: s.color, text: series.length > 1 ? `${s.label} ${fmtV(p.y)}` : fmtV(p.y) } : null
    }).filter(Boolean)
    const head = rows.find((r) => r.head)?.head ?? fmt(new Date(sel))
    const len = (t) => [...t].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 11 : 6), 0)
    const w = Math.max(len(head), ...rows.map((r) => len(r.text) + 12)) + 14
    const h = 18 + rows.length * 14
    const cx = sx(sel)
    const x = cx + 8 + w <= W - 2 ? cx + 8 : Math.max(2, cx - 8 - w)
    return { cx, x, y: pad.t, w, h, head, rows }
  })()

  return (
    <figure className="chart" ref={figRef}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onClick={onTap} style={{ cursor: 'pointer', touchAction: 'manipulation' }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} className="grid" />
            <text x={pad.l - 6} y={sy(t) + 4} className="tick" textAnchor="end">{fmtY(t)}</text>
          </g>
        ))}
        {refs?.band && (() => {
          const top = sy(Math.min(refs.band[1] ?? yMax, yMax))
          const bot = sy(Math.max(refs.band[0], yMin))
          return bot > top ? <rect x={pad.l} y={top} width={W - pad.l - pad.r} height={bot - top} className="ref-band" /> : null
        })()}
        {refs?.lines?.filter((l) => l.y >= yMin && l.y <= yMax).map((l) => (
          <g key={l.label}>
            <line x1={pad.l} x2={W - pad.r} y1={sy(l.y)} y2={sy(l.y)} className="ref-line" />
            <text x={W - pad.r + 4} y={sy(l.y) + 3} className="tick ref-label" textAnchor="start">{l.label} {l.y}</text>
          </g>
        ))}
        {[all[0], all[all.length - 1]].map((p, i) => (
          <text key={i} x={sx(p.x)} y={H - 6} className="tick" textAnchor={i === 0 && x1 !== x0 ? 'start' : 'end'}>{fmt(p.x)}</text>
        ))}
        {series.map((s) => {
          const pts = s.points.filter((p) => p.y != null)
          return (
            <g key={s.key}>
              {pts.length > 1 && (
                <polyline fill="none" stroke={s.color} strokeWidth={s.dashed ? 2 : 2.5} strokeLinejoin="round" strokeLinecap="round"
                  strokeDasharray={s.dashed ? '6 5' : undefined}
                  points={pts.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')} />
              )}
              {pts.filter((p) => p.sd).map((p) => (
                <path key={`sd${+p.x}`} className="sd-bar" stroke={s.color} fill="none"
                  d={`M${sx(p.x)} ${sy(p.y - p.sd)}V${sy(p.y + p.sd)}M${sx(p.x) - 4} ${sy(p.y - p.sd)}h8M${sx(p.x) - 4} ${sy(p.y + p.sd)}h8`} />
              ))}
              {s.points.filter((p) => p.y == null && p.tip).map((p) => (
                <circle key={`na${+p.x}`} cx={sx(p.x)} cy={H - pad.b} r={+p.x === sel ? 5 : 3} className="na-dot" />
              ))}
              {!s.dashed && pts.map((p, i) => (
                <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={+p.x === sel ? 6 : 4} fill={s.color} stroke="var(--surface)" strokeWidth="1.5" />
              ))}
            </g>
          )
        })}
        {tip && (
          <g className="chart-tip" pointerEvents="none">
            <line x1={tip.cx} x2={tip.cx} y1={pad.t} y2={H - pad.b} className="tip-line" />
            <rect x={tip.x} y={tip.y} width={tip.w} height={tip.h} rx="6" className="tip-box" />
            <text x={tip.x + 7} y={tip.y + 13} className="tip-head">{tip.head}</text>
            {tip.rows.map((r, i) => (
              <g key={r.key}>
                <circle cx={tip.x + 11} cy={tip.y + 24 + i * 14} r="3.5" fill={r.color} />
                <text x={tip.x + 19} y={tip.y + 28 + i * 14} className="tip-val">{r.text}</text>
              </g>
            ))}
          </g>
        )}
      </svg>
      {series.length > 1 && (
        <figcaption className="legend">
          {series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label}</span>)}
        </figcaption>
      )}
    </figure>
  )
}

/** 依資料決定 Y 軸範圍：上下留 10% 空間，取整數（小數值取到 0.1） */
export function autoRange(ys) {
  if (ys.length === 0) return [0, 100]
  let lo = Math.min(...ys)
  let hi = Math.max(...ys)
  const span = hi - lo || Math.max(Math.abs(hi) * 0.1, 1)
  // 數值跨度小（例如相對肌力 0.6～1.4 倍）時以 0.1 為單位，避免被取整數壓扁
  const step = hi - lo < 5 && hi < 10 ? 0.1 : 1
  lo = Math.floor((lo - span * 0.1) / step) * step
  hi = Math.ceil((hi + span * 0.1) / step) * step
  lo = Math.round(lo * 10) / 10
  hi = Math.round(hi * 10) / 10
  if (lo < 0 && Math.min(...ys) >= 0) lo = 0
  return [lo, hi]
}
