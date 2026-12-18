// 安靜心跳趨勢：日（最近 30 筆）｜週（平均 ± 標準差，最近 12 週）＋ 描述性說明與文獻出處
import { useState } from 'react'
import { MIN_DAYS, DIFF_REF, RHR_SOURCES, RHR_TEXT, compareWeeks, weeklyRhr } from '../lib/rhrWeeks'
import { fmtDay, toDate, todayTaipei } from '../lib/training'
import LineChart from './LineChart'

const md = (d) => { const [, m, day] = d.split('-').map(Number); return `${m}/${day}` }
const span = (w) => `${md(w.start)}～${md(w.end)}`

export default function RhrTrend({ rows }) {
  const [mode, setMode] = useState('day')
  if (rows.length < 2) return null
  return (
    <div className="rhr-trend">
      <div className="chips" role="group" aria-label="安靜心跳顯示方式">
        <button className={`chip ${mode === 'day' ? 'on' : ''}`} aria-pressed={mode === 'day'} onClick={() => setMode('day')}>日</button>
        <button className={`chip ${mode === 'week' ? 'on' : ''}`} aria-pressed={mode === 'week'} onClick={() => setMode('week')}>週</button>
      </div>
      {mode === 'day' ? <DayView rows={rows} /> : <WeekView rows={rows} />}
    </div>
  )
}

function DayView({ rows }) {
  const recent = rows.slice(-30)
  return (
    <>
      <LineChart key="day" auto unit="bpm" label="安靜心跳趨勢圖"
        series={[{ key: 'rhr', label: '安靜心跳', color: 'var(--brand)', points: recent.map((r) => ({ x: toDate(r.measured_on), y: r.bpm })) }]} />
      <p className="muted small">最近 {recent.length} 筆（{fmtDay(recent[0].measured_on)} 起）。每天上下幾下很正常，點「週」可以看每週平均的變化。</p>
    </>
  )
}

function WeekView({ rows }) {
  const weeks = weeklyRhr(rows, todayTaipei())
  const c = compareWeeks(weeks)
  if (!c) return <p className="muted small">每週記錄滿 {MIN_DAYS} 天，才會算出那一週的平均。最近 12 週還沒有資料足夠的週。</p>
  const points = weeks.map((w) => ({
    x: toDate(w.start), y: w.mean, sd: w.sd,
    head: `${span(w)}${w.current ? '（進行中）' : ''}`,
    tip: w.ok ? `${w.mean.toFixed(1)} ± ${w.sd.toFixed(1)} bpm，${w.n} 天` : `${w.n} 天，資料不足`,
  }))
  return (
    <>
      <LineChart key="week" auto unit="bpm" label="每週安靜心跳平均與標準差"
        series={[{ key: 'rhrw', label: '每週平均', color: 'var(--brand)', points }]} />
      <p className="muted small">圓點是每週平均，上下線是標準差（線越長，那週每天的起伏越大）。灰色空心點是記錄不到 {MIN_DAYS} 天的週。日期是那週的星期一。</p>
      <p><b>{span(c.week)}{c.week.current ? '（進行中）' : ''}</b>：平均 {c.week.mean.toFixed(1)} ± {c.week.sd.toFixed(1)} bpm（{c.week.n} 天）
        {c.diff != null && <>，比前一週 <b>{c.diff > 0 ? '+' : c.diff < 0 ? '−' : ''}{Math.abs(c.diff).toFixed(1)}</b></>}</p>
      <p className="small">{RHR_TEXT[c.kind]}</p>
      {c.wide && <p className="small">{RHR_TEXT.wide}</p>}
      <p className="muted small">僅供參考，不是醫療診斷。如果心跳持續跟平常差很多，或有胸悶、頭暈、心悸，請就醫。</p>
      <details className="toggle">
        <summary className="small">這些說明的依據</summary>
        <ul className="small">
          {RHR_SOURCES.map((s) => <li key={s.key}>{s.text}。<a href={`https://doi.org/${s.doi}`} target="_blank" rel="noreferrer">看原文</a></li>)}
        </ul>
        <p className="muted small">「差 {DIFF_REF} 下」是參考分界，借用每日起伏的研究數字，不是判斷健康與否的標準。</p>
      </details>
    </>
  )
}
