// 身體指標（快速檢測）趨勢：客人端訓練頁與後台客戶頁共用
import { useMemo, useState } from 'react'
import { fmtDay, toDate } from '../lib/training'
import { METRIC, TESTS, eurOf, fmtVal, keysFor, mainKey, trialKeysFor, vsBaseline } from '../lib/jump'
import LineChart from './LineChart'

const ABOUT = {
  cmj: '先往下蹲再用力往上跳，看下肢爆發力與「蹲下再彈起」的能力。',
  sj: '蹲著停住再往上跳（不能先往下沉），看純粹往上推的爆發力。',
  dj: '從跳台落下、一碰地馬上跳起，看腳踝和小腿的彈性（RSI 越高代表觸地越短、跳越高）。',
  sts: '從椅子用最快速度站起來一次，看起身的速度。',
  sts_rep: '連續快速坐到站，看後面幾下有沒有掉速。',
  stepup: '連續上下台階，看後面幾下有沒有掉速。',
  sls: '單腳站，看能站多久、身體晃動多少；左右腳一起比較。',
}
const FRONT_ABOUT = '正面拍看左右是否對稱：膝蓋有沒有往內夾、骨盆和軀幹有沒有歪一邊。數字越接近 0 越對稱。'
const kindOf = (r) => `${r.test}:${r.view ?? 'side'}`

export default function PerfCard({ rows, title = '身體指標', onDelete = null }) {
  const kinds = Object.keys(TESTS).flatMap((t) => ['side', 'front'].map((v) => `${t}:${v}`)).filter((k) => rows.some((r) => kindOf(r) === k))
  const [kind, setKind] = useState(null)
  const curKind = kind && kinds.includes(kind) ? kind : kinds[0]
  const [cur, view] = curKind ? curKind.split(':') : [null, 'side']
  const [metric, setMetric] = useState(null)
  const [eyes, setEyes] = useState('open')
  const keys = cur ? keysFor(cur, view) : []
  const mk = cur ? mainKey(cur, view) : null
  const key = metric && keys.includes(metric) ? metric : mk
  const list = useMemo(() => rows.filter((r) => kindOf(r) === curKind && (cur !== 'sls' || (r.opts?.eyes ?? 'open') === eyes)), [rows, curKind, cur, eyes])
  if (!kinds.length) return null

  const sls = cur === 'sls'
  const series = (sls ? [['L', '左腳', 'var(--brand)'], ['R', '右腳', 'var(--accent)']] : [[null, null, 'var(--brand)']]).map(([leg, label, color]) => ({
    key: `${key}${leg ?? ''}`, label: label ?? METRIC[key].label, color,
    points: list.filter((r) => (!leg || r.opts?.leg === leg) && r.best?.[key] != null).map((r) => ({ x: toDate(r.tested_on), y: Number(r.best[key]) })),
  })).filter((x) => x.points.length)
  const npts = Math.max(0, ...series.map((x) => x.points.length))
  const last = list.at(-1)
  const lastV = last?.best?.[key]
  const peers = sls ? list.filter((r) => r.opts?.leg === last?.opts?.leg) : list
  const cmp = key === mk && last ? vsBaseline(peers.slice(0, -1), cur, lastV, last.id, mk) : null
  const eur = view === 'side' && (cur === 'cmj' || cur === 'sj') ? eurOf(rows.filter((r) => (r.view ?? 'side') === 'side'), last?.tested_on) : null
  const m = METRIC[key]
  const label = (k) => { const [t, v] = k.split(':'); return `${TESTS[t].short}${v === 'front' ? '・正面' : ''}` }

  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="chips">{kinds.map((k) => <button key={k} className={`chip ${curKind === k ? 'on' : ''}`} onClick={() => { setKind(k); setMetric(null) }}>{label(k)}</button>)}</div>
      {sls && <div className="chips motion-gap">{[['open', '睜眼'], ['closed', '閉眼']].map(([k, l]) => <button key={k} className={`chip small ${eyes === k ? 'on' : ''}`} onClick={() => setEyes(k)}>{l}</button>)}</div>}
      <div className="chips motion-gap">{keys.map((k) => <button key={k} className={`chip small ${key === k ? 'on' : ''}`} onClick={() => setMetric(k)}>{METRIC[k].label}</button>)}</div>
      {last && (
        <p className="stat">
          <span className="big-num">{lastV ?? '—'}<small> {m.unit}</small></span>
          {sls && last && <span className="muted small">{last.opts?.leg === 'L' ? '左腳' : '右腳'}</span>}
          {view === 'front' && !sls
            ? cmp?.diff != null && <span className="delta neutral">比前 {cmp.n} 次中位數 {cmp.diff > 0 ? '+' : ''}{cmp.diff} {m.unit}</span>
            : cmp?.pct != null && <span className="delta neutral">比前 {cmp.n} 次中位數 {cmp.pct > 0 ? '+' : ''}{cmp.pct}%</span>}
          <span className="muted small">{fmtDay(last.tested_on)}</span>
        </p>
      )}
      {eur != null && <p className="small">EUR（CMJ ÷ SJ，同一天）：<b>{eur}</b></p>}
      {npts > 1 && <LineChart auto unit={m.unit} label={`${m.label}趨勢圖`} series={series} />}
      {!last && <p className="muted">還沒有這個條件的紀錄</p>}
      <p className="muted small">{view === 'front' && !sls ? FRONT_ABOUT : ABOUT[cur]}數字是影片估計值，同一個人前後比較最有意義。</p>
      {onDelete && (
        <details className="toggle">
          <summary className="small">歷次紀錄（{list.length}）</summary>
          {[...list].reverse().map((r) => (
            <details key={r.id} className="toggle motion-rec">
              <summary>{fmtDay(r.tested_on)} {label(kindOf(r))}{r.opts?.leg ? `・${r.opts.leg === 'L' ? '左' : '右'}腳` : ''}{r.box_cm != null ? `・${r.box_cm} cm` : ''}：{fmtVal(r.best?.[mainKey(r.test, r.view)], mainKey(r.test, r.view))}</summary>
              <div className="motion-scroll">
                <table className="motion-table small">
                  <thead><tr><th>#</th>{trialKeysFor(r.test, r.view).map((k) => <th key={k}>{METRIC[k].label}</th>)}</tr></thead>
                  <tbody>{r.trials.map((t, i) => <tr key={i}><td>{i + 1}{t.flag ? ' ⚠' : ''}</td>{trialKeysFor(r.test, r.view).map((k) => <td key={k}>{fmtVal(t[k], k)}</td>)}</tr>)}</tbody>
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
