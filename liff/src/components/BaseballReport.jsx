// 棒球員身體檢測報告（客人 /baseball 與後台共用）：雷達圖＋常模比較＋左右對稱＋出處
// 百分位只代表在職棒常模族群中的位置，不代表好壞；不是醫療診斷。
import { baseballHeader, buildReport, DOMAINS } from '../lib/baseball'
import RadarChart from './RadarChart'

const fmt = (v, dp = 1) => (v == null || v === '' ? '—' : String(Number(Number(v).toFixed(dp))))
const fmtNorm = (n, dp) => (n ? `${fmt(n.mean, dp)}${n.sd != null ? ` ± ${fmt(n.sd, dp)}` : '（無 SD）'}` : '尚無常模')
const unitTxt = (u) => (!u ? '' : u === '°' ? u : ` ${u}`)


export default function BaseballReport({ row, prev }) {
  const r = buildReport(row)
  const p = prev ? buildReport(prev) : null
  const axes = r.domains.map((d) => ({ key: d.key, label: d.label, score: d.score }))
  const prevAxes = p?.domains.map((d) => ({ key: d.key, label: d.label, score: d.score }))
  return (
    <>
      <section className="card">
        <h2>綜合雷達圖</h2>
        <p className="muted small">{row.tested_on}｜{baseballHeader(row)}</p>
        <RadarChart axes={axes} prev={prevAxes} />
        <p className="small">金色虛線＝50（職棒常模平均）。{p && `灰色虛線＝上一次（${prev.tested_on}）。`}</p>
        <p className="muted small">各面向分數＝該面向「有常模的項目」換成百分位後的平均；身體對稱性是左右對稱指數（100＝左右一樣），不是百分位。百分位代表在職棒選手常模裡的位置，不代表好或不好。</p>
        <table className="foot-table small-table">
          <thead><tr><th>面向</th><th>分數</th><th>用到幾項</th>{p && <th>上次</th>}</tr></thead>
          <tbody>
            {r.domains.map((d, i) => (
              <tr key={d.key}>
                <th>{d.label}</th>
                <td>{d.score ?? <span className="muted small">尚無常模</span>}</td>
                <td>{d.n}</td>
                {p && <td>{p.domains[i].score ?? '—'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2>跟常模比較</h2>
        <p className="muted small">常模依守備位置自動切換；同一項目量法不同就不能比，所以只比對量法相同的研究。</p>
        {DOMAINS.filter(([k]) => k !== 'sym').map(([dk, dl]) => {
          const items = r.items.filter((i) => i.domain === dk && i.value != null)
          if (!items.length) return null
          return (
            <div key={dk} className="table-wrap">
              <h3 className="small">{dl}</h3>
              <table className="sets-table bb-table">
                <thead><tr><th>項目</th><th>你的</th><th>常模平均</th><th>百分位</th><th>出處</th></tr></thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.key}>
                      <th>{i.label}</th>
                      <td>{fmt(i.value, i.dp)}{unitTxt(i.unit)}</td>
                      <td>{fmtNorm(i.norm, i.dp)}</td>
                      <td>{i.pct ?? '—'}</td>
                      <td className="small">{i.norm ? srcShort(r, i.norm.src) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        })}
        {row.mb_kg !== '' && row.mb_kg != null && <p className="muted small">藥球重量 {fmt(row.mb_kg)} kg。</p>}
        <p className="muted small">外旋／內旋比、總旋轉、髖旋轉總和只列出來對照，不算進雷達圖（避免重複計算，或高低哪邊比較好文獻沒有定論）。</p>
      </section>

      <section className="card">
        <h2>左右對稱</h2>
        <div className="table-wrap">
          <table className="sets-table bb-table">
            <thead><tr><th>項目</th><th>右／投球側</th><th>左／非投球側</th><th>對稱指數</th></tr></thead>
            <tbody>
              {r.lsiRows.filter((x) => x.va != null || x.vb != null).map((x) => (
                <tr key={x.key}><th>{x.label}</th><td>{fmt(x.va)}</td><td>{fmt(x.vb)}</td><td>{x.lsi ?? '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">對稱指數＝較小 ÷ 較大 × 100。投手的投球手臂本來就會跟另一邊不一樣，所以肩關節角度另外看下面的文獻參考點。</p>
        {r.shoulderRefs.some((x) => x.value != null) && (
          <div className="table-wrap">
            <h3 className="small">肩關節角度左右差（文獻參考點）</h3>
            <table className="sets-table bb-table">
              <thead><tr><th>項目</th><th>你的</th><th>文獻提到</th><th></th></tr></thead>
              <tbody>
                {r.shoulderRefs.filter((x) => x.value != null).map((x) => (
                  <tr key={x.key}><th>{x.label}</th><td>{fmt(x.value)}°</td><td>{x.ref}</td><td>{x.hit ? <span className="pill">落在文獻提到的範圍</span> : ''}</td></tr>
                ))}
              </tbody>
            </table>
            {r.shoulderRefs.filter((x) => x.value != null).map((x) => <p key={x.key} className="muted small">・{x.note}</p>)}
            <p className="muted small">這些研究的對象是職棒投手，數字代表「群體的風險傾向」，不能用來判斷個人會不會受傷。</p>
          </div>
        )}
      </section>

      <section className="card">
        <h2>資料來源</h2>
        {r.sources.length === 0 && <p className="muted small">這次填的項目都還沒有可比較的職棒常模。</p>}
        {r.sources.map((s) => <p key={s.key} className="small">・{s.cite}；{s.pop}</p>)}
        <p className="muted small">這份是體能檢測結果，用來安排訓練與追蹤進步，不是醫療診斷。有疼痛或受傷請找醫師評估。</p>
      </section>
    </>
  )
}

const srcShort = (r, key) => r.sources.find((s) => s.key === key)?.short ?? key
