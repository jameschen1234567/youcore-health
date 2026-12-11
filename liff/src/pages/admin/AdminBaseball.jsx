// 棒球員身體檢測：客戶頁卡片＋輸入頁 /admin/client/:id/baseball
// 教練手填；體組成帶入最近一筆體組成紀錄、CMJ 可帶入快速檢測最近一次。結果客人在 /baseball 看得到。
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { baseballHeader, INPUTS, validate } from '../../lib/baseball'
import { HIP_METHODS, POSITIONS } from '../../lib/baseballNorms'
import { deleteBaseball, listBaseball, saveBaseball } from '../../lib/baseballApi'
import { listBodyComps } from '../../lib/training'
import { listPerf } from '../../lib/perfApi'
import { bodyFatPct } from '../../lib/strength'
import { todayTaipei } from '../../lib/homework'
import BaseballReport from '../../components/BaseballReport'

const GROUPS = [
  { title: '體組成', keys: ['weight_kg', 'fat_pct', 'muscle_kg'], how: '預設帶入最近一筆「身體組成」紀錄，可以改。肩肌力換算 N/kg 會用這裡的體重。' },
  { title: '柔軟度', keys: ['sit_reach_cm'], how: '坐姿體前彎；過腳底為正。職棒常模 ⬜。' },
  { title: '肌力', keys: ['grip_r', 'grip_l', 'str_ir_t', 'str_ir_n', 'str_er_t', 'str_er_n', 'nhe_r', 'nhe_l'], how: '肩內外旋：手持測力計＋固定架，坐姿、手臂貼身側（腋下夾毛巾捲）、肘屈 90°，等長用力 5 秒做 2 次，填平均（N）。北歐挺身要有測力設備才填。握力職棒常模 ⬜。' },
  { title: '爆發力', keys: ['cmj_cm', 'mb_kg', 'mb_r', 'mb_l'], how: 'CMJ 可帶入快速檢測最近一次。藥球側拋記得填球重。職棒常模都 ⬜。' },
  { title: '關節活動度', keys: ['sh_er_t', 'sh_er_n', 'sh_ir_t', 'sh_ir_n', 'hip_ir_r', 'hip_ir_l', 'hip_er_r', 'hip_er_l'], how: '肩：仰臥、肩胛面外展 90°、被動，量內旋時穩定肩胛骨（Wilk 量法，常模只有投手）。髖：選上面的量法，仰臥 90/90 可比投手／捕手／野手，俯臥只能比投手。' },
]

const blank = () => ({ tested_on: todayTaipei(), position: '', throw_hand: '', hip_method: 'supine90', note: '', ...Object.fromEntries(Object.keys(INPUTS).map((k) => [k, ''])) })
const toForm = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v ?? '']))

/** 客戶頁卡片 */
export default function AdminBaseball({ profileId }) {
  const navigate = useNavigate()
  const [rows, setRows] = useState(null)
  useEffect(() => { listBaseball(profileId).then(setRows).catch(() => setRows(false)) }, [profileId])
  const last = rows?.at?.(-1)
  return (
    <section className="card">
      <div className="row spread head-row">
        <h2>棒球員身體檢測</h2>
        <button className="btn primary" onClick={() => navigate(`/admin/client/${profileId}/baseball`)}>{rows?.length ? '查看／新增' : '＋ 新增'}</button>
      </div>
      {rows === false && <p className="error small">載入失敗</p>}
      {rows?.length === 0 && <p className="muted small">體組成、柔軟度、肌力、爆發力、對稱性、關節活動度，跟職棒常模比較並畫雷達圖；結果客人看得到。</p>}
      {last && <p className="muted small">共 {rows.length} 次，最近 {last.tested_on}（{baseballHeader(last)}）</p>}
    </section>
  )
}

/** 輸入頁 */
export function BaseballTool() {
  const { id: profileId } = useParams()
  const navigate = useNavigate()
  const [rows, setRows] = useState(null)
  const [form, setForm] = useState(null)
  const [view, setView] = useState(null) // 正在看的那一筆 id
  const [body, setBody] = useState(null)
  const [cmj, setCmj] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDel, setConfirmDel] = useState(null)

  const reload = () => listBaseball(profileId).then((r) => { setRows(r); return r })
  useEffect(() => {
    reload().then((r) => setView(r.at(-1)?.id ?? null)).catch(() => setRows([]))
    listBodyComps(profileId).then((b) => setBody(b.at(-1) ?? null)).catch(() => setBody(null))
    listPerf(profileId).then((p) => {
      const c = p.filter((x) => x.test === 'cmj' && (x.view ?? 'side') === 'side' && x.best?.height_cm != null).at(-1)
      setCmj(c ? { cm: c.best.height_cm, on: c.tested_on } : null)
    }).catch(() => setCmj(null))
  }, [profileId]) // eslint-disable-line react-hooks/exhaustive-deps

  function startNew() {
    const f = blank()
    const last = rows?.at(-1)
    if (last) Object.assign(f, { position: last.position, throw_hand: last.throw_hand, hip_method: last.hip_method ?? 'supine90' })
    if (body) Object.assign(f, { weight_kg: body.weight_kg ?? '', fat_pct: bodyFatPct(body) ?? '', muscle_kg: body.muscle_kg ?? '' })
    setErr(''); setForm(f)
  }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function save() {
    const msg = validate(form)
    if (msg) return setErr(msg)
    setBusy(true); setErr('')
    try {
      const saved = await saveBaseball(profileId, form)
      await reload(); setView(saved.id); setForm(null)
    } catch { setErr('儲存失敗，請確認數值範圍') } finally { setBusy(false) }
  }
  async function remove(id) {
    setBusy(true)
    try {
      await deleteBaseball(profileId, id); setConfirmDel(null)
      const r = await reload(); setView(r.at(-1)?.id ?? null)
    } catch { setErr('刪除失敗') } finally { setBusy(false) }
  }

  const idx = rows?.findIndex((r) => r.id === view) ?? -1
  const shown = idx >= 0 ? rows[idx] : null
  const prevOf = (i) => (i > 0 ? rows[i - 1] : null)
  const previewPrev = form?.id ? prevOf(rows.findIndex((r) => r.id === form.id)) : rows?.at(-1)
  const formOk = form && form.position && form.throw_hand

  return (
    <main className="page">
      <button className="link-btn" onClick={() => navigate(`/admin/client/${profileId}`)}>‹ 回客戶頁</button>
      <h1>棒球員身體檢測</h1>
      {err && <p className="error small">{err}</p>}

      {!form && (
        <section className="card">
          <div className="row spread head-row">
            <h2>檢測紀錄（{rows?.length ?? '…'}）</h2>
            <button className="btn primary" onClick={startNew} disabled={!rows}>＋ 新增檢測</button>
          </div>
          {rows?.length === 0 && <p className="muted small">還沒有紀錄。每一項都可以不填，有填的才比較。</p>}
          {rows?.length > 0 && (
            <div className="table-wrap">
              <table className="sets-table">
                <tbody>
                  {[...rows].reverse().map((r) => (
                    <tr key={r.id} className={r.id === view ? 'on' : ''}>
                      <td><button className="link-btn" onClick={() => setView(r.id)}>{r.tested_on}</button></td>
                      <td className="small">{baseballHeader(r)}</td>
                      <td className="actions">
                        {confirmDel === r.id ? (
                          <>
                            <button className="link-btn danger-text" disabled={busy} onClick={() => remove(r.id)}>確定刪除</button>
                            <button className="link-btn" onClick={() => setConfirmDel(null)}>取消</button>
                          </>
                        ) : (
                          <>
                            <button className="link-btn" onClick={() => { setErr(''); setForm(toForm(r)) }}>改</button>
                            <button className="link-btn danger-text" onClick={() => setConfirmDel(r.id)}>刪</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {form && (
        <section className="card">
          <h2>{form.id ? `修改 ${form.tested_on} 的檢測` : '新增檢測'}</h2>
          <div className="form-grid two-col">
            <label className="small">檢測日期<input className="search" type="date" value={form.tested_on} onChange={set('tested_on')} /></label>
            <label className="small">守備位置
              <select className="search" value={form.position} onChange={set('position')} aria-label="守備位置">
                <option value="">請選擇</option>
                {Object.entries(POSITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="small">投球手
              <select className="search" value={form.throw_hand} onChange={set('throw_hand')} aria-label="投球手">
                <option value="">請選擇</option>
                <option value="R">右投</option>
                <option value="L">左投</option>
              </select>
            </label>
            <label className="small">髖關節量法
              <select className="search" value={form.hip_method} onChange={set('hip_method')} aria-label="髖關節量法">
                <option value="">沒量</option>
                {Object.entries(HIP_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          {GROUPS.map((g) => (
            <div key={g.title} className="bb-group">
              <h3 className="small">{g.title}</h3>
              <p className="muted small">{g.how}</p>
              {g.title === '體組成' && !body && <p className="muted small">這位客人還沒有身體組成紀錄，請手填。</p>}
              {g.title === '爆發力' && cmj && (
                <button className="link-btn" type="button" onClick={() => setForm((f) => ({ ...f, cmj_cm: cmj.cm }))}>帶入快速檢測 CMJ：{cmj.cm} cm（{cmj.on}）</button>
              )}
              <div className="form-grid two-col">
                {g.keys.map((k) => (
                  <label key={k} className="small">{INPUTS[k].label}（{INPUTS[k].unit}）
                    <input className="search" type="number" inputMode="decimal" step={INPUTS[k].step} min={INPUTS[k].min} max={INPUTS[k].max} value={form[k]} onChange={set(k)} />
                  </label>
                ))}
              </div>
            </div>
          ))}
          <div className="form-grid">
            <label className="small">備註<input className="search" value={form.note} maxLength={1000} onChange={set('note')} placeholder="選填，例如：賽季中、投球後第 2 天" /></label>
          </div>
          <div className="row">
            <button className="btn ghost" onClick={() => setForm(null)} disabled={busy}>取消</button>
            <button className="btn primary" onClick={save} disabled={busy}>{busy ? '儲存中…' : '儲存'}</button>
          </div>
        </section>
      )}

      {form && formOk && <p className="banner ok">下面是即時預覽（還沒存檔）</p>}
      {form && formOk && <BaseballReport row={form} prev={previewPrev} />}
      {!form && shown && <BaseballReport row={shown} prev={prevOf(idx)} />}
    </main>
  )
}
