// 快速檢測紀錄：正式模式存 Supabase perf_tests（客人看得到自己的），Demo 存 localStorage
import { DEMO } from '../config'
import { supabase } from './supabase'
import { demoList, demoSet } from './api'

const FIELDS = 'id, profile_id, test, view, opts, tested_on, box_cm, trials, best, info, note, created_at'
const byDate = (a, b) => a.tested_on.localeCompare(b.tested_on) || a.created_at.localeCompare(b.created_at)

/** 舊到新 */
export async function listPerf(profileId) {
  if (DEMO) return demoList(`perf:${profileId}`).sort(byDate)
  const { data, error } = await supabase.from('perf_tests').select(FIELDS)
    .eq('profile_id', profileId).order('tested_on').order('created_at')
  if (error) throw error
  return data
}

export async function savePerf(row) {
  const r = { ...row, box_cm: row.box_cm === '' || row.box_cm == null ? null : Number(row.box_cm), note: row.note?.trim() || null }
  if (DEMO) {
    const saved = { ...r, id: crypto.randomUUID(), created_at: new Date().toISOString() }
    demoSet(`perf:${r.profile_id}`, [...demoList(`perf:${r.profile_id}`), saved])
    return saved
  }
  const { data, error } = await supabase.from('perf_tests').insert(r).select(FIELDS).single()
  if (error) throw error
  return data
}

export async function deletePerf(profileId, id) {
  if (DEMO) return demoSet(`perf:${profileId}`, demoList(`perf:${profileId}`).filter((r) => r.id !== id))
  const { error } = await supabase.from('perf_tests').delete().eq('id', id)
  if (error) throw error
}
