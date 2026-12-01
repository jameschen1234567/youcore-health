// 訓練負荷（教練課＋自主訓練）：日／週／月切換，內在負荷 sRPE 與外在負荷 Volume Load
// 後台一定顯示；客人端要管理員打開「分享訓練負荷」才顯示。
import { useEffect, useState } from 'react'
import { listTrainingSessions, todayTaipei } from '../lib/training'
import { KINDS, listSelfWorkouts } from '../lib/selfTraining'
import { PERIODS, loadEntries, periodLabel, summarize } from '../lib/load'

const METRICS = { srpe: { label: 'sRPE（內在）', unit: 'AU' }, volume: { label: 'Volume（外在）', unit: 'kg' } }
const n = (v) => Number(v).toLocaleString()
const fmtDate = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`

export default function TrainingLoadCard({ profileId, admin = false, children }) {
  const [entries, setEntries] = useState(null)
  const [err, setErr] = useState('')
  const [period, setPeriod] = useState('week')
  const [metric, setMetric] = useState('srpe')
  const [sel, setSel] = useState(null)

  useEffect(() => {
    Promise.all([listTrainingSessions(profileId), listSelfWorkouts(profileId)])
      .then(([s, w]) => setEntries(loadEntries(s, w))).catch(() => setErr('訓練負荷載入失敗'))
  }, [profileId])

  const today = todayTaipei()
  const buckets = entries ? summarize(entries, period, today) : []
  const cur = buckets.find((b) => b.key === sel) ?? buckets.at(-1)
  const pick = (p) => { setPeriod(p); setSel(null) }

  return (
    <section className="card">
      <div className="row spread head-row">
        <h2>訓練負荷</h2>
        {admin && <span className="pill">教練課＋自主訓練</span>}
      </div>
      {children}
      {err && <p className="error small">{err}</p>}
      {entries && (
        <>
          <div className="chips">
            {Object.entries(PERIODS).map(([k, p]) => <button key={k} className={`chip ${period === k ? 'on' : ''}`} onClick={() => pick(k)}>{p.label}</button>)}
            <span className="chip-gap" />
            {Object.entries(METRICS).map(([k, m]) => <button key={k} className={`chip ${metric === k ? 'on' : ''}`} onClick={() => setMetric(k)}>{m.label}</button>)}
          </div>

          {cur && (
            <div className="load-sum">
              <p className="small"><b>{cur.key === buckets.at(-1).key ? { day: '今天', week: '本週', month: '本月' }[period] : periodLabel(cur.key, period)}</b>{' '}{cur.count} 次、{cur.minutes} 分鐘</p>
              <div className="energy-grid">
                <div><span className="muted small">sRPE 負荷</span><b>{n(cur.srpe)}</b><span className="muted small">AU</span></div>
                <div><span className="muted small">Volume Load</span><b>{n(cur.volume)}</b><span className="muted small">kg</span></div>
                <div><span className="muted small">平均整體 RPE</span><b>{cur.rpeAvg ?? '—'}</b><span className="muted small">0–10</span></div>
              </div>
              {cur.missingRpe > 0 && <p className="muted small">有 {cur.missingRpe} 筆沒填整體 RPE 或分鐘，沒算進 sRPE 負荷。</p>}
            </div>
          )}

          <LoadBars buckets={buckets} metric={metric} period={period} selKey={cur?.key} onPick={setSel} />

          {cur && cur.entries.length > 0 && (
            <ul className="history load-list">
              {[...cur.entries].reverse().map((e) => (
                <li key={`${e.source}-${e.id}`}>
                  <span>
                    <b>{fmtDate(e.date)} {e.source === 'coach' ? '教練課' : `自主｜${KINDS[e.kind] ?? '其他'}`}</b><br />
                    <span className="muted small">
                      {e.minutes ?? '—'} 分 × RPE {e.rpe ?? '未填'} = sRPE {e.srpe == null ? '—' : n(e.srpe)}
                      {e.sets > 0 && `｜${e.sets} 組 Volume ${n(e.volume)} kg`}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {cur && cur.entries.length === 0 && <p className="muted small">這段時間沒有訓練紀錄</p>}

          <details className="toggle">
            <summary className="small">怎麼算的？</summary>
            <ul className="small how-list">
              <li><b>sRPE 負荷（內在）</b>＝訓練分鐘 × 整體 RPE（0–10），單位 AU（Foster et al., 2001）。教練課的整體 RPE 是下課後問你「整堂課有多累」；自主訓練用你記的自覺強度。</li>
              <li><b>Volume Load（外在）</b>＝每組重量 × 次數加總（kg），只算有記組數的重訓，徒手動作記 0 kg。</li>
              <li>週從週一開始算。點長條可以看那一{PERIODS[period].label}的明細。</li>
            </ul>
          </details>
        </>
      )}
    </section>
  )
}

function LoadBars({ buckets, metric, period, selKey, onPick }) {
  const max = Math.max(1, ...buckets.map((b) => b[metric]))
  const W = 320; const H = 140
  const pad = { t: 16, b: 20 }
  const bw = W / buckets.length
  const ih = H - pad.t - pad.b
  const showTick = (i) => buckets.length <= 8 || (buckets.length - 1 - i) % 3 === 0
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`每${PERIODS[period].label}${METRICS[metric].label}`}>
        {buckets.map((b, i) => {
          const hc = (ih * b.coach[metric]) / max
          const hs = (ih * b.self[metric]) / max
          const x = i * bw + bw * 0.15
          const w = bw * 0.7
          const base = H - pad.b
          const on = b.key === selKey
          const last = i === buckets.length - 1
          return (
            <g key={b.key} onClick={() => onPick(b.key)} style={{ cursor: 'pointer' }}>
              <rect x={i * bw} y={0} width={bw} height={H} fill={on ? 'var(--line)' : 'transparent'} opacity={on ? 0.5 : 0} />
              {hs > 0 && <rect x={x} y={base - hc - hs} width={w} height={hs} rx="2" fill="var(--accent)" />}
              {hc > 0 && <rect x={x} y={base - hc} width={w} height={hc} rx="2" fill="var(--brand)" />}
              <title>{`${periodLabel(b.key, period)}：教練課 ${b.coach[metric]}、自主 ${b.self[metric]} ${METRICS[metric].unit}`}</title>
              {b[metric] > 0 && buckets.length <= 8 && <text x={x + w / 2} y={base - hc - hs - 3} className="tick" textAnchor="middle">{b[metric] >= 10000 ? `${Math.round(b[metric] / 1000)}k` : b[metric]}</text>}
              {(showTick(i) || on) && <text x={x + w / 2} y={H - 5} className="tick" textAnchor="middle" fontWeight={on ? 700 : 400}>
                {last ? { day: '今天', week: '本週', month: '本月' }[period] : periodLabel(b.key, period, true)}</text>}
            </g>
          )
        })}
      </svg>
      <figcaption className="legend"><span><i style={{ background: 'var(--brand)' }} />教練課</span><span><i style={{ background: 'var(--accent)' }} />自主訓練</span></figcaption>
    </figure>
  )
}
