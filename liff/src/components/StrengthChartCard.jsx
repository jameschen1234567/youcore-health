// 最大肌力推估（1RM）趨勢圖（客人端與後台共用）：可切換 kg／× 體重；有常模的動作在「× 體重」畫同齡百分位
import { useMemo, useState } from 'react'
import { fmtDay, toDate } from '../lib/training'
import { e1rmHistory } from '../lib/strength'
import { NORM_INFO, relativeHistory, strengthNorm, strengthTier, tierRows } from '../lib/strengthNorms'
import LineChart from './LineChart'

const WARN = new Set(['低於 P5', '很差', '差'])

export default function StrengthChartCard({ sessions, exercises, body, info, age }) {
  const history = useMemo(() => e1rmHistory(sessions), [sessions])
  const names = Object.fromEntries(exercises.map((e) => [e.id, e.name]))
  const options = Object.keys(history).filter((id) => names[id])
  const [ex, setEx] = useState(options[0] ?? '')
  const [mode, setMode] = useState('kg')
  if (options.length === 0) return null

  const cur = relativeHistory(history[ex] ?? [], body)
  const rel = mode === 'rel'
  const val = (p) => (rel ? p.ratio : p.e1rm)
  const shown = cur.filter((p) => val(p) != null)
  const last = shown.at(-1)
  const prev = shown.at(-2)
  const delta = last && prev ? Math.round((val(last) - val(prev)) * 100) / 100 : null
  const norm = strengthNorm(names[ex], { age, gender: info?.gender })
  const tier = rel && last ? strengthTier(last.ratio, norm) : null
  const unit = rel ? ' 倍' : ' kg'
  const noBw = rel && cur.length > 0 && shown.length < cur.length

  return (
    <section className="card">
      <h2>最大肌力推估（1RM）</h2>
      <div className="row spread">
        <select aria-label="選擇動作" value={ex} onChange={(e) => setEx(e.target.value)}>
          {options.map((id) => <option key={id} value={id}>{names[id]}</option>)}
        </select>
        <div className="chips">
          <button className={`chip ${!rel ? 'on' : ''}`} onClick={() => setMode('kg')}>kg</button>
          <button className={`chip ${rel ? 'on' : ''}`} onClick={() => setMode('rel')}>× 體重</button>
        </div>
      </div>
      {last ? (
        <p className="stat">
          <span className="big-num">{val(last)}<small>{unit}</small></span>
          {tier && <span className={`body-status ${WARN.has(tier.tier) ? 'warn' : 'ok'}`}>{tier.tier}（{tier.range}）</span>}
          {delta != null && delta !== 0 && <span className={`delta ${delta > 0 ? 'good' : 'bad'}`}>比上次 {delta > 0 ? '+' : ''}{delta}{unit}</span>}
          <span className="muted small">{fmtDay(last.date)}{rel && `｜體重 ${last.bw} kg（${fmtDay(last.bwOn)} 量）`}</span>
        </p>
      ) : rel && <p className="muted small">還沒有這次訓練當天或之前的店內體重，算不出相對肌力。</p>}
      {shown.length > 0 && (
        <LineChart auto unit={unit} label={`${names[ex]}最大肌力趨勢圖`} refs={rel && norm?.band ? norm : null}
          series={[{ key: ex, label: names[ex], color: 'var(--accent)', points: shown.map((p) => ({ x: toDate(p.date), y: val(p) })) }]} />
      )}
      {rel && norm?.band && <p className="muted small">淺綠色帶是{norm.scope}的 P40～P80（尚可～優秀），虛線是第 5 和第 95 百分位。</p>}
      {rel && norm?.missing && <p className="muted small">{norm.missing}，暫時不顯示常模。</p>}
      {rel && !norm && <p className="muted small">這個動作目前沒有可靠的年齡常模，只顯示相對肌力趨勢。</p>}
      {noBw && <p className="muted small">有 {cur.length - shown.length} 次訓練當天以前沒有店內體重，沒畫進相對肌力。</p>}
      <details className="toggle">
        <summary className="small">怎麼算的？</summary>
        <p className="small">依每組的重量、次數與 RPE 推估（NSCA 換算表），不是實際測驗的最大重量。沒記 RPE 的組（熱身）不列入；優先採用換算後 10 下以內的組，沒有才用 11～15 下的組。</p>
        <p className="small">「× 體重」＝推估 1RM ÷ 當天或之前最近一次店內量的體重，例如 1.2 倍代表能推起體重的 1.2 倍。不同體重的人比較肌力時用這個。</p>
        {norm?.band && (
          <>
            <table className="sets-table ref-table">
              <tbody>{tierRows(norm).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody>
            </table>
            <p className="muted small">常模：{NORM_INFO[norm.key].source}，{norm.scope}。這是和同齡比的位置，不是健康診斷；常模是實測 1RM，這裡是推估值，請當作參考。</p>
          </>
        )}
      </details>
    </section>
  )
}
