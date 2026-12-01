// 訓練負荷：教練課＋自主訓練合併，依日／週／月加總。
// 內在負荷 sRPE load = 分鐘 × session RPE（Foster et al., 2001），單位 AU；
// 外在負荷 Volume Load = Σ 重量 × 次數（kg），只算有記組數的重訓。
// 缺分鐘或 session RPE 的課，sRPE 記為 null（未填），不補數字。
import { DEMO } from '../config'
import { supabase } from './supabase'
import { demoGet, demoSet } from './api'
import { weekStart } from './selfTraining'

export const PERIODS = { day: { label: '日', n: 14 }, week: { label: '週', n: 8 }, month: { label: '月', n: 6 } }

const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10) }
const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return t.toISOString().slice(0, 7) }

/** Σ 重量 × 次數，四捨五入到整數 kg */
export function volumeLoad(sets) {
  return Math.round((sets ?? []).reduce((a, s) => a + Number(s.weight_kg || 0) * Number(s.reps || 0), 0))
}

const srpe = (min, rpe) => (min == null || rpe == null || min === '' || rpe === '' ? null : Number(min) * Number(rpe))

/** 教練課＋自主訓練 → 統一格式，舊的在前 */
export function loadEntries(sessions, selfWorkouts) {
  const coach = (sessions ?? []).map((s) => ({
    id: s.id, source: 'coach', date: s.session_date, minutes: s.duration_min ?? null, rpe: s.session_rpe ?? null,
    srpe: srpe(s.duration_min, s.session_rpe), volume: volumeLoad(s.sets), sets: s.sets?.length ?? 0,
  }))
  const self = (selfWorkouts ?? []).map((w) => ({
    id: w.id, source: 'self', kind: w.kind, date: w.done_on, minutes: w.duration_min ?? null, rpe: w.rpe ?? null,
    srpe: srpe(w.duration_min, w.rpe), volume: volumeLoad(w.sets), sets: w.sets?.length ?? 0,
  }))
  return [...coach, ...self].sort((a, b) => a.date.localeCompare(b.date) || (a.source === b.source ? 0 : a.source === 'coach' ? -1 : 1))
}

/** 日期所屬區間的起始鍵：day → YYYY-MM-DD、week → 該週週一、month → YYYY-MM */
export const bucketKey = (date, period) => (period === 'day' ? date : period === 'week' ? weekStart(date) : date.slice(0, 7))

/** 近 n 期（含本期），舊的在前 */
export function summarize(entries, period, today) {
  const n = PERIODS[period].n
  const cur = bucketKey(today, period)
  const keys = Array.from({ length: n }, (_, i) => {
    const back = n - 1 - i
    return period === 'day' ? addDays(cur, -back) : period === 'week' ? addDays(cur, -7 * back) : addMonths(cur, -back)
  })
  const out = keys.map((key) => ({
    key, entries: [], count: 0, minutes: 0, missingRpe: 0,
    coach: { srpe: 0, volume: 0, count: 0 }, self: { srpe: 0, volume: 0, count: 0 },
    srpe: 0, volume: 0, rpeAvg: null,
  }))
  const idx = Object.fromEntries(keys.map((k, i) => [k, i]))
  for (const e of entries ?? []) {
    const i = idx[bucketKey(e.date, period)]
    if (i == null || e.date > today) continue
    const b = out[i]
    b.entries.push(e)
    b.count += 1
    b.minutes += Number(e.minutes ?? 0)
    b[e.source].count += 1
    b[e.source].volume += e.volume
    b.volume += e.volume
    if (e.srpe == null) b.missingRpe += 1
    else { b[e.source].srpe += e.srpe; b.srpe += e.srpe }
  }
  for (const b of out) {
    const r = b.entries.filter((e) => e.rpe != null)
    b.rpeAvg = r.length ? Math.round((r.reduce((a, e) => a + Number(e.rpe), 0) / r.length) * 10) / 10 : null
  }
  return out
}

/** 區間標籤：11/30、11/24 起、11 月 */
export function periodLabel(key, period, short = false) {
  if (period === 'month') return `${Number(key.slice(5))} 月`
  const md = `${Number(key.slice(5, 7))}/${Number(key.slice(8))}`
  return period === 'week' && !short ? `${md} 起的一週` : md
}

// ── 分享開關（只有管理員能改） ─────────────────────────────────────────────

const unwrap = ({ data, error }) => { if (error) throw error; return data }

export async function getShareLoad(profileId) {
  if (DEMO) return !!demoGet(`share_load:${profileId}`)
  return unwrap(await supabase.from('profiles').select('share_load').eq('id', profileId).single()).share_load
}

export async function adminSetShareLoad(profileId, on) {
  if (DEMO) return demoSet(`share_load:${profileId}`, !!on)
  unwrap(await supabase.from('profiles').update({ share_load: !!on }).eq('id', profileId))
}

/** 客人端是否顯示：會員＋管理員已分享 */
export function isShareLoad(profile) {
  if (DEMO) return !!demoGet(`member_no:${profile.id}`) && !!demoGet(`share_load:${profile.id}`)
  return !!profile?.member_no && !!profile?.share_load
}
