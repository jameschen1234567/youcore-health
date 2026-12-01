// 身體組成趨勢圖（客人端與後台共用）：每個指標有說明，並依年齡／性別／身高畫正常範圍與高低標
import { useState } from 'react'
import { fmtDay, toDate } from '../lib/training'
import { BODY_METRICS, latestDelta, metricValue } from '../lib/strength'
import { BODY_INFO, bodyRef, classify } from '../lib/bodyRef'
import LineChart from './LineChart'

const WARN = new Set(['過輕', '過重', '肥胖', '偏低', '偏高', '明顯偏低', '低於同齡 P5'])

export default function BodyChartCard({ rows, target = null, info, age, title = '身體組成' }) {
  const [metric, setMetric] = useState('weight_kg')
  const m = BODY_METRICS.find((x) => x.key === metric)
  const points = rows.map((r) => ({ x: toDate(r.measured_on), y: metricValue(r, metric) })).filter((p) => p.y != null)
  const last = [...rows].reverse().find((r) => metricValue(r, metric) != null)
  const delta = latestDelta(rows, metric)
  const ref = bodyRef(metric, { age, gender: info?.gender, height_cm: info?.height_cm })
  const lastV = last ? metricValue(last, metric) : null
  const status = classify(metric, lastV, ref)
  const about = BODY_INFO[metric]

  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="chips">
        {BODY_METRICS.map((x) => (
          <button key={x.key} className={`chip ${metric === x.key ? 'on' : ''}`} onClick={() => setMetric(x.key)}>{x.label}</button>
        ))}
      </div>
      {last ? (
        <p className="stat">
          <span className="big-num">{lastV}<small> {m.unit}</small></span>
          {status && <span className={`body-status ${WARN.has(status) ? 'warn' : 'ok'}`}>{status}</span>}
          {delta != null && delta !== 0 && <span className="delta neutral">比上次 {delta > 0 ? '+' : ''}{delta} {m.unit}</span>}
          {delta === 0 && <span className="delta neutral">與上次相同</span>}
          <span className="muted small">{fmtDay(last.measured_on)}</span>
        </p>
      ) : <p className="muted">還沒有{m.label}的紀錄</p>}
      {points.length > 0 && (
        <LineChart auto unit={m.unit} label={`${m.label}趨勢圖`} refs={ref?.band ? ref : null} series={[
          { key: metric, label: m.label, color: 'var(--brand)', points },
          ...(metric === 'weight_kg' && target != null && points.length > 0
            ? [{ key: 'target', label: `目標 ${Number(target)} kg`, color: 'var(--accent)', dashed: true, points: [{ x: points[0].x, y: Number(target) }, { x: points.at(-1).x, y: Number(target) }] }]
            : []),
        ]} />
      )}
      {ref?.band && (ref.pct
        ? <p className="muted small">淺綠色帶是{ref.scope}的人（第 25～75 百分位），虛線是第 5 和第 95 百分位。</p>
        : <p className="muted small">淺綠色帶是正常範圍（{ref.scope}），虛線是高低標。</p>)}
      {ref?.missing && <p className="muted small">{ref.missing}，暫時不顯示正常範圍。</p>}
      {about && (
        <details className="toggle">
          <summary className="small">{m.label}是什麼？</summary>
          <p className="small">{about.what}</p>
          <p className="small">{about.read}</p>
          {ref?.band && <RefTable metric={metric} ref_={ref} unit={m.unit} />}
          <p className="muted small">參考標準：{about.source}</p>
        </details>
      )}
    </section>
  )
}

function RefTable({ metric, ref_, unit: u }) {
  const unit = u === '%' ? '%' : ` ${u}`
  const [lo, hi] = ref_.band
  const L = ref_.lines
  const rows = metric === 'muscle_kg'
    ? [['低於 P5', `未滿 ${ref_.pct[0]}${unit}`], ['P5～P25（同齡偏少）', `${ref_.pct[0]}～${ref_.pct[1]}${unit}`], ['P25～P75（同齡中段）', `${ref_.pct[1]}～${ref_.pct[3]}${unit}`], ['P75～P95（同齡偏多）', `${ref_.pct[3]}～${ref_.pct[4]}${unit}`], ['高於 P95', `${ref_.pct[4]}${unit} 以上`]]
    : metric === 'muscle_pct'
    ? [['正常', `${lo}${unit} 以上`], ['偏低', `${L[1].y}～${L[0].y}${unit}`], ['明顯偏低', `未滿 ${L[1].y}${unit}`]]
    : metric === 'visceral_level'
      ? [['正常', `未滿 ${hi} 級`], ['偏高', `${hi} 級以上`]]
      : [[L[0].label, `未滿 ${lo}${unit}`], ['正常', `${lo}～${hi}${unit}`], [L[1].label, `${hi}～${L[2].y}${unit}`], [L[2].label, `${L[2].y}${unit} 以上`]]
  return (
    <table className="sets-table ref-table">
      <tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody>
    </table>
  )
}
