// 身體指標（快速檢測）趨勢：客人端訓練頁與後台客戶頁共用
import { useMemo, useState } from 'react'
import { fmtDay, toDate } from '../lib/training'
import { METRIC, SUMMARY_KEYS, TESTS, TRIAL_KEYS, eurOf, fmtVal, vsBaseline } from '../lib/jump'
import LineChart from './LineChart'

const ABOUT = {
  cmj: '先往下蹲再用力往上跳，看下肢爆發力與「蹲下再彈起」的能力。',
  sj: '蹲著停住再往上跳（不能先往下沉），看純粹往上推的爆發力。',
  dj: '從跳台落下、一碰地馬上跳起，看腳踝和小腿的彈性（RSI 越高代表觸地越短、跳越高）。',
  sts: '從椅子用最快速度站起來一次，看起身的速度。',
  sts_rep: '連續快速坐到站，看後面幾下有沒有掉速。',
  stepup: '連續上下台階，看後面幾下有沒有掉速。',
}

export default function PerfCard({ rows, title = '身體指標', onDelete = null }) {
  const tests = Object.keys(TESTS).filter((k) => rows.some((r) => r.test === k))
  const [test, setTest] = useState(null)
  const cur = test && tests.includes(test) ? test : tests[0]
  const [metric, setMetric] = useState(null)
  const keys = cur ? SUMMARY_KEYS[cur] : []
  const key = metric && keys.includes(metric) ? metric : cur ? TESTS[cur].main : null
  const list = useMemo(() => rows.filter((r) => r.test === cur), [rows, cur])
  if (!tests.length) return null

  const points = list.filter((r) => r.best?.[key] != null).map((r) => ({ x: toDate(r.tested_on), y: Number(r.best[key]) }))
  const last = list.at(-1)
  const lastV = last?.best?.[key]
  const cmp = key === TESTS[cur].main && last ? vsBaseline(list.slice(0, -1), cur, lastV) : null
  const eur = cur === 'cmj' || cur === 'sj' ? eurOf(rows, last?.tested_on) : null
  const m = METRIC[key]

  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="chips">{tests.map((k) => <button key={k} className={`chip ${cur === k ? 'on' : ''}`} onClick={() => { setTest(k); setMetric(null) }}>{TESTS[k].short}</button>)}</div>
      <div className="chips motion-gap">{keys.map((k) => <button key={k} className={`chip small ${key === k ? 'on' : ''}`} onClick={() => setMetric(k)}>{METRIC[k].label}</button>)}</div>
      {last && (
        <p className="stat">
          <span className="big-num">{lastV ?? '—'}<small> {m.unit}</small></span>
          {cmp?.pct != null && <span className="delta neutral">比前 {cmp.n} 次中位數 {cmp.pct > 0 ? '+' : ''}{cmp.pct}%</span>}
          <span className="muted small">{fmtDay(last.tested_on)}</span>
        </p>
      )}
      {eur != null && <p className="small">EUR（CMJ ÷ SJ，同一天）：<b>{eur}</b></p>}
      {points.length > 1 && <LineChart auto unit={m.unit} label={`${m.label}趨勢圖`} series={[{ key, label: m.label, color: 'var(--brand)', points }]} />}
      <p className="muted small">{ABOUT[cur]}數字是影片估計值，同一個人前後比較最有意義。</p>
      {onDelete && (
        <details className="toggle">
          <summary className="small">歷次紀錄（{list.length}）</summary>
          {[...list].reverse().map((r) => (
            <details key={r.id} className="toggle motion-rec">
              <summary>{fmtDay(r.tested_on)} {TESTS[r.test].short}{r.box_cm != null ? `・${r.box_cm} cm` : ''}：{fmtVal(r.best?.[TESTS[r.test].main], TESTS[r.test].main)}</summary>
              <div className="motion-scroll">
                <table className="motion-table small">
                  <thead><tr><th>#</th>{TRIAL_KEYS[r.test].map((k) => <th key={k}>{METRIC[k].label}</th>)}</tr></thead>
                  <tbody>{r.trials.map((t, i) => <tr key={i}><td>{i + 1}{t.flag ? ' ⚠' : ''}</td>{TRIAL_KEYS[r.test].map((k) => <td key={k}>{fmtVal(t[k], k)}</td>)}</tr>)}</tbody>
                </table>
              </div>
              {r.info?.fps && <p className="muted small">每秒 {r.info.fps} 格・時間倍率 {r.info.k}×</p>}
              {r.note && <p className="small">備註：{r.note}</p>}
              <button className="link-btn danger-text small" onClick={() => onDelete(r)}>刪除</button>
            </details>
          ))}
        </details>
      )}
    </section>
  )
}
