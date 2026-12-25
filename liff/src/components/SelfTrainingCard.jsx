// 客戶端：自主訓練（會員限定）— 記一筆（類型／時間／RPE，重訓可加組數）、本週統計、近 8 週訓練量
import { useCallback, useEffect, useState } from 'react'
import {
  KINDS, MAX_BACK_DAYS, RPE_HINT, SET_RPE, deleteSelfWorkout, listSelfWorkouts, hrText, saveSelfWorkout, sessionLoad, todayTaipei,
  validateWorkout, weeklySummary,
} from '../lib/selfTraining'
import { listExercises, selfAddExercise } from '../lib/training'
import { isMember } from '../lib/homework'
import { HR_RANGE } from '../lib/heart'
import SelfSets from './SelfSets'
import WeeklyBars from './WeeklyBars'

const fmt = (d) => d.slice(5).replace('-', '/')
// 加一組只帶重量和次數；RPE、心跳要自己填，避免留下沒量過的數字
const newSet = (from) => ({ weight_kg: from?.weight_kg ?? '', reps: from?.reps ?? '', rpe: '', hr: '' })
const hasExtra = (b) => b.sets.some((s) => s.rpe !== '' || s.hr !== '')
const blank = () => ({ done_on: todayTaipei(), kind: 'run', duration_min: '', rpe: '', avg_hr: '', max_hr: '', note: '', blocks: [] })

export default function SelfTrainingCard({ profile }) {
  const member = isMember(profile)
  const [rows, setRows] = useState(null)
  const [exercises, setExercises] = useState([])
  const [editing, setEditing] = useState(null)
  const [showAll, setShowAll] = useState(false)
  const [err, setErr] = useState('')

  const reload = useCallback(() => Promise.all([listSelfWorkouts(profile.id), listExercises()])
    .then(([r, e]) => { setRows(r); setExercises(e) }).catch(() => setErr('自主訓練載入失敗')), [profile.id])
  useEffect(() => { if (member) reload() }, [member, reload])

  if (!member) return null
  const names = Object.fromEntries(exercises.map((e) => [e.id, e.name]))
  const weeks = weeklySummary(rows ?? [])
  const thisWeek = weeks.at(-1)
  const list = [...(rows ?? [])].reverse()
  const shown = showAll ? list : list.slice(0, 5)

  const startEdit = (w) => {
    const blocks = []
    for (const s of w.sets ?? []) {
      let b = blocks.at(-1)
      if (!b || b.exercise_id !== s.exercise_id) { b = { exercise_id: s.exercise_id, sets: [] }; blocks.push(b) }
      b.sets.push({ ...newSet(s), rpe: s.rpe != null ? Number(s.rpe) : '', hr: s.hr ?? '' })
    }
    for (const b of blocks) b.extra = hasExtra(b)
    setEditing({ id: w.id, done_on: w.done_on, kind: w.kind, duration_min: String(w.duration_min), rpe: String(w.rpe), avg_hr: w.avg_hr ?? '', max_hr: w.max_hr ?? '', note: w.note ?? '', blocks })
  }

  return (
    <section className="card">
      <div className="row spread head-row">
        <h2>自主訓練</h2>
        {!editing && <button className="btn primary" onClick={() => setEditing(blank())}>＋ 記一筆</button>}
      </div>
      {err && <p className="error small">{err}</p>}
      {editing && <WorkoutEditor value={editing} onChange={setEditing} exercises={exercises} profileId={profile.id}
        onExerciseAdded={(ex) => setExercises((l) => (l.some((e) => e.id === ex.id) ? l : [...l, ex]))}
        onCancel={() => setEditing(null)} onSaved={async () => { setEditing(null); await reload() }} />}

      {rows && (
        <>
          <p className="stat">
            <span className="big-num">{thisWeek.count}<small> 次</small></span>
            <span className="delta neutral">本週 {thisWeek.minutes} 分鐘｜訓練量 {thisWeek.load}</span>
          </p>
          <WeeklyBars weeks={weeks} />
          <p className="muted small note">訓練量＝時間（分）× 自覺強度 RPE（session-RPE 法）。每週穩定小幅增加比忽高忽低安全。</p>
        </>
      )}
      {rows && rows.length === 0 && !editing && <p className="muted small">還沒有自主訓練紀錄，自己去運動了就記一筆吧！</p>}
      {shown.length > 0 && (
        <ul className="history self-list">
          {shown.map((w) => (
            <li key={w.id}>
              <div>
                <b>{fmt(w.done_on)} {KINDS[w.kind]}</b> {w.duration_min} 分｜RPE {w.rpe}｜量 {sessionLoad(w)}{hrText(w)}
                <SelfSets sets={w.sets} names={names} />
                {w.note && <div className="muted small">{w.note}</div>}
              </div>
              {!editing && <button className="link-btn small" onClick={() => startEdit(w)}>修改</button>}
            </li>
          ))}
        </ul>
      )}
      {list.length > 5 && <button className="link-btn" onClick={() => setShowAll(!showAll)}>{showAll ? '收起' : `看全部（${list.length}）`}</button>}
    </section>
  )
}

function WorkoutEditor({ value: v, onChange, exercises, profileId, onCancel, onSaved, onExerciseAdded }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [confirm, setConfirm] = useState(false)
  const set = (k) => (e) => onChange({ ...v, [k]: e.target.value })
  const updBlock = (i, fn) => onChange({ ...v, blocks: v.blocks.map((b, j) => (j === i ? fn(b) : b)) })
  const today = todayTaipei()
  const minDay = new Date(Date.parse(`${today}T00:00:00Z`) - MAX_BACK_DAYS * 864e5).toISOString().slice(0, 10)

  async function save() {
    const sets = v.kind === 'strength' ? v.blocks.flatMap((b) => b.sets.map((s) => ({ exercise_id: b.exercise_id, ...s }))) : []
    const e = validateWorkout({ ...v, sets })
    if (e) return setErr(e)
    setBusy(true); setErr('')
    try { await saveSelfWorkout(profileId, { ...v, sets }); await onSaved() }
    catch { setErr('儲存失敗，請稍後再試'); setBusy(false) }
  }

  return (
    <div className="session-editor">
      <div className="form-grid two-col">
        <label className="small">日期<input className="search" type="date" value={v.done_on} min={minDay} max={today} onChange={set('done_on')} /></label>
        <label className="small">類型
          <select className="search" value={v.kind} onChange={set('kind')}>
            {Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="small">時間（分鐘）<input className="search" type="number" inputMode="numeric" min="1" max="600" value={v.duration_min} onChange={set('duration_min')} placeholder="例如 40" /></label>
        <label className="small">自覺強度 RPE
          <select className="search" value={v.rpe} onChange={set('rpe')}>
            <option value="">選擇…</option>
            {Object.entries(RPE_HINT).map(([k, l]) => <option key={k} value={k}>{k}｜{l}</option>)}
          </select>
        </label>
        {v.kind !== 'strength' && (
          <>
            <label className="small">平均心跳（選填）<input className="search" type="number" inputMode="numeric" min={HR_RANGE[0]} max={HR_RANGE[1]} value={v.avg_hr} onChange={set('avg_hr')} placeholder="bpm" /></label>
            <label className="small">最高心跳（選填）<input className="search" type="number" inputMode="numeric" min={HR_RANGE[0]} max={HR_RANGE[1]} value={v.max_hr} onChange={set('max_hr')} placeholder="bpm" /></label>
          </>
        )}
      </div>
      {v.kind === 'strength' && (
        <div>
          {v.blocks.map((b, i) => (
            <div key={i} className="ex-block">
              <div className="row spread">
                <SelfExercisePicker value={b.exercise_id} exercises={exercises} profileId={profileId} onAdded={onExerciseAdded}
                  onChange={(id) => updBlock(i, (x) => ({ ...x, exercise_id: id }))} />
                <button className="link-btn danger-text" onClick={() => onChange({ ...v, blocks: v.blocks.filter((_, j) => j !== i) })}>移除</button>
              </div>
              <table className="sets-table edit">
                <thead><tr><th>組</th><th>重量 kg</th><th>次數</th>{b.extra && <><th>RPE</th><th>心跳</th></>}<th></th></tr></thead>
                <tbody>
                  {b.sets.map((s, si) => {
                    const f = (k) => (e) => updBlock(i, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === si ? { ...y, [k]: e.target.value } : y)) }))
                    return (
                      <tr key={si}>
                        <td>{si + 1}</td>
                        <td><input aria-label={`第 ${si + 1} 組重量`} type="number" inputMode="decimal" step="0.5" min="0" value={s.weight_kg} onChange={f('weight_kg')} /></td>
                        <td><input aria-label={`第 ${si + 1} 組次數`} type="number" inputMode="numeric" min="1" max="100" value={s.reps} onChange={f('reps')} /></td>
                        {b.extra && (
                          <>
                            <td>
                              <select aria-label={`第 ${si + 1} 組 RPE（選填）`} value={s.rpe} onChange={f('rpe')}>
                                <option value="">—</option>
                                {SET_RPE.map((r) => <option key={r} value={r}>{r}</option>)}
                              </select>
                            </td>
                            <td><input aria-label={`第 ${si + 1} 組心跳（選填）`} type="number" inputMode="numeric" min={HR_RANGE[0]} max={HR_RANGE[1]} value={s.hr} onChange={f('hr')} placeholder="bpm" /></td>
                          </>
                        )}
                        <td>{b.sets.length > 1 && <button className="link-btn danger-text" aria-label={`刪除第 ${si + 1} 組`} onClick={() => updBlock(i, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== si) }))}>✕</button>}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <button className="link-btn" onClick={() => updBlock(i, (x) => ({ ...x, sets: [...x.sets, newSet(x.sets.at(-1))] }))}>＋ 加一組</button>
              {!hasExtra(b) && (
                <button className="link-btn" onClick={() => updBlock(i, (x) => ({ ...x, extra: !x.extra }))}>
                  {b.extra ? '收起 RPE／心跳' : '＋ 填每組 RPE／心跳（選填）'}
                </button>
              )}
              {b.extra && <p className="muted small">RPE：10＝做不動了、9＝還能做 1 下、8＝還能做 2 下、7＝還能做 3 下，更輕鬆選 5～6。心跳填做完這組當下的數字。都可以留空。</p>}
            </div>
          ))}
          <button className="btn ghost block" onClick={() => onChange({ ...v, blocks: [...v.blocks, { exercise_id: '', sets: [newSet()], extra: v.blocks.at(-1)?.extra ?? false }] })}>＋ 加動作（選填）</button>
          <p className="muted small">自己記的組數不會算進教練的最大肌力推估。</p>
        </div>
      )}
      <label className="small">備註（選填）<input className="search" value={v.note} maxLength={200} onChange={set('note')} placeholder="例如：河濱跑 5 公里、膝蓋有點緊" /></label>
      {err && <p className="error small">{err}</p>}
      {confirm ? (
        <div className="row confirm-row">
          <span className="small">刪除這筆自主訓練？</span>
          <button className="btn ghost" disabled={busy} onClick={() => setConfirm(false)}>取消</button>
          <button className="btn danger" disabled={busy} onClick={async () => { setBusy(true); try { await deleteSelfWorkout(profileId, v.id); await onSaved() } catch { setErr('刪除失敗'); setBusy(false) } }}>確定刪除</button>
        </div>
      ) : (
        <div className="row">
          {v.id && <button className="btn ghost" disabled={busy} onClick={() => setConfirm(true)}>刪除</button>}
          <button className="btn ghost" disabled={busy} onClick={onCancel}>取消</button>
          <button className="btn primary" disabled={busy} onClick={save}>{busy ? '儲存中…' : '儲存'}</button>
        </div>
      )}
    </div>
  )
}

// 動作選單：正式動作＋自己新增的；最下面可以新增（只有自己看得到）
function SelfExercisePicker({ value, exercises, profileId, onChange, onAdded }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const official = exercises.filter((e) => !e.owner_id)
  const mine = exercises.filter((e) => e.owner_id)
  if (adding) {
    return (
      <span className="picker-add">
        <span className="row">
          <input className="search" autoFocus value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="例如：史密斯深蹲" aria-label="新動作名稱" />
          <button className="btn ghost" disabled={busy} onClick={() => { setAdding(false); setName(''); setMsg('') }}>取消</button>
          <button className="btn primary" disabled={busy || !name.trim()} onClick={async () => {
            setBusy(true); setMsg('')
            try {
              const ex = await selfAddExercise(profileId, name)
              onAdded(ex); onChange(ex.id); setAdding(false); setName('')
            } catch (e) {
              setMsg(e.message === 'TOO_MANY' ? '自訂動作最多 50 個' : e.message === 'BAD_NAME' ? '動作名稱請填 1～30 字' : '新增失敗，請稍後再試')
            } finally { setBusy(false) }
          }}>加入</button>
        </span>
        {msg && <span className="error small">{msg}</span>}
      </span>
    )
  }
  return (
    <select aria-label="選擇動作" value={value} onChange={(e) => (e.target.value === '__new' ? setAdding(true) : onChange(e.target.value))}>
      <option value="">選擇動作…</option>
      <optgroup label="常用動作">{official.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>
      {mine.length > 0 && <optgroup label="我新增的">{mine.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>}
      <option value="__new">＋ 新增其他動作…</option>
    </select>
  )
}
