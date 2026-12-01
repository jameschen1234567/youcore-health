// 後台：使用分析（匿名）— 頁面、區塊看過、點擊、內容排行；可進入熱區模式
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SEGS, fmtMs, getSummary, pageName } from '../../lib/analyticsAdmin'

const DAYS = [7, 30, 90]
const TABS = { pages: '頁面', sections: '區塊', clicks: '點擊', content: '內容' }

export default function AdminAnalytics() {
  const navigate = useNavigate()
  const [days, setDays] = useState(30)
  const [seg, setSeg] = useState('all')
  const [tab, setTab] = useState('pages')
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    setD(null); setErr('')
    getSummary(days, seg).then(setD).catch(() => setErr('載入失敗'))
  }, [days, seg])

  const items = d?.items ?? []
  const sections = items.filter((i) => i.seen > 0 && !i.target.startsWith('content:')).sort((a, b) => b.seen_people - a.seen_people)
  const clicks = items.filter((i) => i.clicks > 0).sort((a, b) => b.clicks - a.clicks)
  const content = items.filter((i) => i.target.startsWith('content:')).sort((a, b) => b.seen - a.seen)
  const heatable = (p) => !p.includes(':')
  const openHeat = (p) => navigate(`${p}?heat=1&days=${days}&seg=${seg}`)

  return (
    <main className="page">
      <Link className="back" to="/admin">‹ 後台</Link>
      <h1>使用分析</h1>
      <p className="muted small">匿名統計：只記隨機裝置碼與身分類別（會員／非會員／未登入），不記是誰。管理員與後台頁面不列入。資料保留 180 天。</p>
      <div className="chips">
        {DAYS.map((n) => <button key={n} className={`chip ${days === n ? 'on' : ''}`} onClick={() => setDays(n)}>近 {n} 天</button>)}
      </div>
      <div className="chips">
        {Object.entries(SEGS).map(([k, v]) => <button key={k} className={`chip ${seg === k ? 'on' : ''}`} onClick={() => setSeg(k)}>{v}</button>)}
      </div>
      {err && <p className="error">{err}</p>}
      {!d && !err && <p className="muted">載入中…</p>}
      {d && (
        <>
          <section className="card">
            <div className="energy-grid">
              <div><span className="muted small">使用人數</span><b>{d.totals.people}</b><span className="muted small">裝置</span></div>
              <div><span className="muted small">頁面瀏覽</span><b>{d.totals.views}</b><span className="muted small">次</span></div>
              <div><span className="muted small">點擊</span><b>{d.totals.clicks}</b><span className="muted small">次</span></div>
            </div>
            <p className="muted small center">{d.since.replaceAll('-', '/')} 起</p>
          </section>
          <div className="segmented" role="tablist">
            {Object.entries(TABS).map(([k, v]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{v}</button>)}
          </div>

          {tab === 'pages' && (
            <Table empty="還沒有資料" head={['頁面', '瀏覽', '人數', '平均停留', '']} rows={d.pages.map((p) => [
              pageName(p.path), p.views, p.people, fmtMs(p.avg_ms),
              heatable(p.path) ? <button className="link-btn" onClick={() => openHeat(p.path)}>熱區 ›</button> : '',
            ])} />
          )}
          {tab === 'sections' && (
            <>
              <p className="muted small">卡片出現在畫面上超過 1 秒算「看過」。人數比例＝看過這張卡的人 ÷ 開過這一頁的人。</p>
              <Table empty="還沒有資料" head={['區塊', '頁面', '看過人數', '比例']} rows={sections.map((s) => {
                const pv = d.pages.find((p) => p.path === s.path)?.people
                return [s.label ?? s.target, pageName(s.path), s.seen_people, pv ? `${Math.round((s.seen_people / pv) * 100)}%` : '—']
              })} />
            </>
          )}
          {tab === 'clicks' && (
            <Table empty="還沒有點擊資料" head={['點了什麼', '頁面', '次數', '人數']} rows={clicks.map((c) => [c.target, pageName(c.path), c.clicks, c.click_people])} />
          )}
          {tab === 'content' && (
            <Table empty="還沒有人看文章或影片" head={['文章／影片', '開啟次數', '人數']} rows={content.map((c) => [c.label || c.target.slice(8), c.seen, c.seen_people])} />
          )}
          <p className="muted small">熱區模式：在「頁面」分頁按「熱區 ›」，會打開那一頁並蓋上顏色，越紅代表越多人點，數字是點擊次數；小紅點是點擊位置（依頁面高度換算，畫面長度不同時會有偏差）。</p>
        </>
      )}
    </main>
  )
}

function Table({ head, rows, empty }) {
  if (rows.length === 0) return <p className="muted">{empty}</p>
  return (
    <div className="table-wrap">
      <table className="sets-table analytics-table">
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}
