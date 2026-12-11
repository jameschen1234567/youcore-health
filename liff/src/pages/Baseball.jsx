// 客人：棒球員身體檢測結果 /baseball（教練到店檢測後記錄；只能看）
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { listBaseball } from '../lib/baseballApi'
import BaseballReport from '../components/BaseballReport'

export default function Baseball() {
  const { profile } = useAuth()
  const [rows, setRows] = useState(null)
  const [pick, setPick] = useState(null)
  useEffect(() => {
    listBaseball(profile.id).then((r) => { setRows(r); setPick(r.at(-1)?.id ?? null) }).catch(() => setRows(false))
  }, [profile.id])
  const idx = rows ? rows.findIndex((r) => r.id === pick) : -1
  return (
    <main className="page">
      <Link className="link-btn" to="/training">‹ 回訓練</Link>
      <h1>棒球員身體檢測</h1>
      {rows === null && <p className="muted">載入中…</p>}
      {rows === false && <p className="error">資料載入失敗，請稍後再試</p>}
      {rows?.length === 0 && <section className="card"><p>到店做完檢測後，教練會把結果記錄在這裡。</p></section>}
      {rows?.length > 1 && (
        <section className="card">
          <label className="small">選擇檢測日期
            <select className="search" value={pick ?? ''} onChange={(e) => setPick(e.target.value)} aria-label="選擇檢測日期">
              {[...rows].reverse().map((r) => <option key={r.id} value={r.id}>{r.tested_on}</option>)}
            </select>
          </label>
        </section>
      )}
      {idx >= 0 && <BaseballReport row={rows[idx]} prev={idx > 0 ? rows[idx - 1] : null} />}
    </main>
  )
}
