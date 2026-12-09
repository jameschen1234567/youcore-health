// 動作分析紀錄（只有管理員）：正式模式存 Supabase motion_analyses，Demo 存 localStorage
import { DEMO } from '../config'
import { supabase } from './supabase'
import { demoList, demoSet } from './api'

const FIELDS = 'id, profile_id, exercise, view, equipment, recorded_on, load_kg, reps, summary, checks, note, created_at'

/** 新的在前 */
export async function listMotion(profileId) {
  if (DEMO) return demoList(`motion:${profileId}`).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const { data, error } = await supabase.from('motion_analyses').select(FIELDS)
    .eq('profile_id', profileId).order('recorded_on', { ascending: false }).order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function saveMotion(row) {
  const r = { ...row, load_kg: row.load_kg === '' || row.load_kg == null ? null : Number(row.load_kg), note: row.note?.trim() || null }
  if (DEMO) {
    const list = demoList(`motion:${r.profile_id}`)
    const saved = { ...r, id: crypto.randomUUID(), created_at: new Date().toISOString() }
    demoSet(`motion:${r.profile_id}`, [...list, saved])
    return saved
  }
  const { data, error } = await supabase.from('motion_analyses').insert(r).select(FIELDS).single()
  if (error) throw error
  return data
}

export async function deleteMotion(profileId, id) {
  if (DEMO) return demoSet(`motion:${profileId}`, demoList(`motion:${profileId}`).filter((r) => r.id !== id))
  const { error } = await supabase.from('motion_analyses').delete().eq('id', id)
  if (error) throw error
}
