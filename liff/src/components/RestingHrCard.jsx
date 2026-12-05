// 客戶端：今日安靜心跳（自己看手錶／手機 App 填，一天一筆）＋ 趨勢圖
import { useState } from 'react'
import { REST_BACK_DAYS, REST_RANGE, deleteRestingHr, saveRestingHr } from '../lib/heart'
import { addDays } from '../lib/homework'
import { fmtDay, toDate, todayTaipei } from '../lib/training'
import LineChart from './LineChart'

export default function RestingHrCard({ profileId, rows, onSaved }) {
  const today = todayTaipei()
  const mine = rows.find((r) => r.measured_on === today)
  const [editing, setEditing] = useState(!mine)
  const [v, setV] = useState(mine?.bpm ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const recent = rows.slice(-30)
  const avg7 = (() => {
    const last = rows.slice(-7)
    return last.length >= 3 ? Math.round(last.reduce((a, r) => a + r.bpm, 0) / last.length) : null
  })()

  async function save() {
    const n = Number(v)
    if (!Number.isInteger(n) || n < REST_RANGE[0] || n > REST_RANGE[1]) return setErr(`請填 ${REST_RANGE[0]}～${REST_RANGE[1]} 的整數`)
    setBusy(true); setErr('')
    try { await saveRestingHr(profileId, today, n); await onSaved(); setEditing(false) }
    catch { setErr('儲存失敗，請稍後再試') }
    finally { setBusy(false) }
  }

  return (
    <section className="card">
      <h2>今日安靜心跳</h2>
      {editing || !mine ? (
        <>
          <div className="rhr-form">
            <input className="search" type="number" inputMode="numeric" min={REST_RANGE[0]} max={REST_RANGE[1]}
              value={v} onChange={(e) => setV(e.target.value)} placeholder="例如 62" aria-label="今日安靜心跳（bpm）" />
            <span className="muted">bpm</span>
            <button className="btn primary" disabled={busy || v === ''} onClick={save}>{busy ? '儲存中…' : '記錄'}</button>
            {mine && <button className="btn ghost" disabled={busy} onClick={() => { setEditing(false); setV(mine.bpm) }}>取消</button>}
          </div>
          {err && <p className="error small">{err}</p>}
        </>
      ) : (
        <p className="stat">
          <span className="big-num">{mine.bpm}<small> bpm</small></span>
          {mine.source === 'shortcut' && <span className="delta neutral">iPhone 自動</span>}
          {avg7 != null && <span className="delta neutral">近 7 筆平均 {avg7}</span>}
          <button className="link-btn" onClick={() => setEditing(true)}>修改</button>
        </p>
      )}
      {recent.length >= 2 && (
        <LineChart auto unit=" bpm" label="安靜心跳趨勢圖"
          series={[{ key: 'rhr', label: '安靜心跳', color: 'var(--brand)', points: recent.map((r) => ({ x: toDate(r.measured_on), y: r.bpm })) }]} />
      )}
      {recent.length >= 2 && <p className="muted small">最近 {recent.length} 筆（{fmtDay(recent[0].measured_on)} 起）。比平常高 5～10 下，常常是沒睡好、壓力大或還沒恢復，上課時跟教練說一聲。</p>}
      <BackfillForm profileId={profileId} rows={rows} today={today} onSaved={onSaved} />
      <details className="toggle">
        <summary className="small">安靜心跳在哪裡看？</summary>
        <ul className="small">
          <li><b>Apple Watch／iPhone</b>：「健康」App → 瀏覽 → 心臟 → 靜止心率</li>
          <li><b>Garmin</b>：Garmin Connect → 健康統計 → 心率 → 靜止心率</li>
          <li><b>小米／Zepp</b>：首頁 → 心率 → 靜息心率</li>
          <li><b>華為</b>：運動健康 → 心率 → 靜息心率</li>
          <li><b>沒有手錶</b>：早上起床前躺著，摸手腕脈搏數 30 秒 × 2</li>
        </ul>
        <p className="muted small">每天早上起床後看最準。填的數字會自動帶進當天的訓練紀錄，讓教練推估你上課的強度。</p>
      </details>
    </section>
  )
}

/** 補填／修改／刪除近 1 年的紀錄 */
function BackfillForm({ profileId, rows, today, onSaved }) {
  const min = addDays(today, -REST_BACK_DAYS)
  const [day, setDay] = useState(addDays(today, -1))
  const [v, setV] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [all, setAll] = useState(false)
  const has = rows.find((r) => r.measured_on === day)
  const list = [...rows].reverse()
  const shown = all ? list : list.slice(0, 10)

  function pick(d) { setDay(d); setV(rows.find((r) => r.measured_on === d)?.bpm ?? ''); setMsg('') }

  async function save() {
    const n = Number(v)
    if (!day || day > today || day < min) return setMsg(`日期要在 ${fmtDay(min)}～今天之間`)
    if (!Number.isInteger(n) || n < REST_RANGE[0] || n > REST_RANGE[1]) return setMsg(`請填 ${REST_RANGE[0]}～${REST_RANGE[1]} 的整數`)
    setBusy(true); setMsg('')
    try { await saveRestingHr(profileId, day, n); await onSaved(); setMsg(`已記錄 ${fmtDay(day)} ${n} bpm`) }
    catch { setMsg('儲存失敗，請稍後再試') }
    finally { setBusy(false) }
  }

  async function remove(d) {
    if (!window.confirm(`刪掉 ${fmtDay(d)} 的安靜心跳？`)) return
    setBusy(true); setMsg('')
    try { await deleteRestingHr(profileId, d); await onSaved(); if (d === day) setV(''); setMsg(`已刪除 ${fmtDay(d)}`) }
    catch { setMsg('刪除失敗，請稍後再試') }
    finally { setBusy(false) }
  }

  return (
    <details className="toggle rhr-back">
      <summary className="small">補填／修改以前的紀錄</summary>
      <div className="rhr-form wrap">
        <input className="search" type="date" min={min} max={today} value={day} onChange={(e) => e.target.value && pick(e.target.value)} aria-label="補填日期" />
        <input className="search" type="number" inputMode="numeric" min={REST_RANGE[0]} max={REST_RANGE[1]}
          value={v} onChange={(e) => setV(e.target.value)} placeholder="bpm" aria-label="補填安靜心跳（bpm）" />
        <button className="btn primary" disabled={busy || v === ''} onClick={save}>{busy ? '處理中…' : has ? '修改' : '補填'}</button>
      </div>
      <p className="muted small">可以補填近 1 年的紀錄。同一天再填會蓋掉原本的數字。</p>
      {msg && <p className="small">{msg}</p>}
      {list.length > 0 && (
        <ul className="rhr-list small">
          {shown.map((r) => (
            <li key={r.measured_on}>
              <button className="link-btn" onClick={() => pick(r.measured_on)}>{fmtDay(r.measured_on)}</button>
              <span>{r.bpm} bpm{r.source === 'shortcut' ? '（iPhone 自動）' : ''}</span>
              <button className="link-btn danger-text" disabled={busy} onClick={() => remove(r.measured_on)}>刪除</button>
            </li>
          ))}
        </ul>
      )}
      {list.length > 10 && <button className="link-btn small" onClick={() => setAll(!all)}>{all ? '收起' : `顯示全部 ${list.length} 筆`}</button>}
    </details>
  )
}
