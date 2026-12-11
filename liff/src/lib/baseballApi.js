// 棒球員身體檢測紀錄：正式模式存 Supabase baseball_tests（客人看得到自己的），Demo 存 localStorage
import { DEMO } from '../config'
import { supabase } from './supabase'
import { demoList, demoSet } from './api'
import { cleanRow, INPUT_KEYS } from './baseball'

const FIELDS = ['id', 'profile_id', 'tested_on', 'position', 'throw_hand', 'hip_method', ...INPUT_KEYS, 'note', 'created_at'].join(', ')
const byDate = (a, b) => a.tested_on.localeCompare(b.tested_on) || a.created_at.localeCompare(b.created_at)
const key = (profileId) => `baseball:${profileId}`
// numeric 欄位 Supabase 會回數字；保險起見轉一次
const norm = (r) => ({ ...r, ...Object.fromEntries(INPUT_KEYS.map((k) => [k, r[k] == null ? null : Number(r[k])])) })

/** 舊到新 */
export async function listBaseball(profileId) {
  if (DEMO) return demoList(key(profileId)).sort(byDate)
  const { data, error } = await supabase.from('baseball_tests').select(FIELDS)
    .eq('profile_id', profileId).order('tested_on').order('created_at')
  if (error) throw error
  return data.map(norm)
}

/** 新增或修改（有 id 就是修改） */
export async function saveBaseball(profileId, row) {
  const clean = cleanRow(row)
  if (DEMO) {
    const rows = demoList(key(profileId))
    const saved = row.id
      ? { ...rows.find((r) => r.id === row.id), ...clean }
      : { ...clean, id: crypto.randomUUID(), profile_id: profileId, created_at: new Date().toISOString() }
    demoSet(key(profileId), row.id ? rows.map((r) => (r.id === row.id ? saved : r)) : [...rows, saved])
    return saved
  }
  const q = row.id
    ? supabase.from('baseball_tests').update(clean).eq('id', row.id)
    : supabase.from('baseball_tests').insert({ profile_id: profileId, ...clean })
  const { data, error } = await q.select(FIELDS).single()
  if (error) throw error
  return norm(data)
}

export async function deleteBaseball(profileId, id) {
  if (DEMO) return demoSet(key(profileId), demoList(key(profileId)).filter((r) => r.id !== id))
  const { error } = await supabase.from('baseball_tests').delete().eq('id', id)
  if (error) throw error
}
