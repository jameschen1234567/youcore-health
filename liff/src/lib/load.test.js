import { describe, expect, it } from 'vitest'
import { bucketKey, loadEntries, periodLabel, summarize, volumeLoad } from './load'

const sessions = [
  { id: 'c1', session_date: '2026-11-30', duration_min: 60, session_rpe: 7, sets: [{ weight_kg: '100', reps: 5 }, { weight_kg: 100, reps: 5 }, { weight_kg: 0, reps: 10 }] },
  { id: 'c2', session_date: '2026-11-25', duration_min: 60, session_rpe: null, sets: [{ weight_kg: 52.5, reps: 3 }] },
]
const selfW = [
  { id: 's1', done_on: '2026-12-01', kind: 'run', duration_min: 30, rpe: 5, sets: [] },
  { id: 's2', done_on: '2026-11-30', kind: 'strength', duration_min: 40, rpe: 6, sets: [{ weight_kg: 20, reps: 10 }] },
  { id: 's3', done_on: '2026-10-05', kind: 'walk', duration_min: 20, rpe: 2, sets: [] },
]

describe('訓練負荷', () => {
  it('Volume Load = Σ 重量 × 次數，徒手 0', () => {
    expect(volumeLoad(sessions[0].sets)).toBe(1000)
    expect(volumeLoad(sessions[1].sets)).toBe(158) // 157.5 → 158
    expect(volumeLoad([])).toBe(0)
    expect(volumeLoad(undefined)).toBe(0)
  })

  it('合併教練課與自主訓練；缺 session RPE 時 sRPE 為 null', () => {
    const e = loadEntries(sessions, selfW)
    expect(e.map((x) => x.id)).toEqual(['s3', 'c2', 'c1', 's2', 's1'])
    expect(e.find((x) => x.id === 'c1').srpe).toBe(420)
    expect(e.find((x) => x.id === 'c2').srpe).toBeNull()
    expect(e.find((x) => x.id === 's2')).toMatchObject({ srpe: 240, volume: 200 })
  })

  it('區間鍵：週一起算、月份', () => {
    expect(bucketKey('2026-12-01', 'week')).toBe('2026-11-30')
    expect(bucketKey('2026-11-29', 'week')).toBe('2026-11-23')
    expect(bucketKey('2026-12-01', 'month')).toBe('2026-12')
  })

  it('日：近 14 天，分教練課／自主', () => {
    const d = summarize(loadEntries(sessions, selfW), 'day', '2026-12-01')
    expect(d).toHaveLength(14)
    expect(d.at(-1).key).toBe('2026-12-01')
    const nov30 = d.find((b) => b.key === '2026-11-30')
    expect(nov30).toMatchObject({ count: 2, minutes: 100, srpe: 660, volume: 1200, rpeAvg: 6.5 })
    expect(nov30.coach).toMatchObject({ srpe: 420, volume: 1000, count: 1 })
    expect(nov30.self).toMatchObject({ srpe: 240, volume: 200, count: 1 })
  })

  it('週：未填 RPE 的課算進次數與 Volume，不算進 sRPE', () => {
    const w = summarize(loadEntries(sessions, selfW), 'week', '2026-12-01')
    expect(w).toHaveLength(8)
    const last = w.at(-1) // 11/30（週一）起：c1、s2、s1
    expect(last).toMatchObject({ key: '2026-11-30', count: 3, srpe: 810, volume: 1200, missingRpe: 0 })
    expect(last.entries.map((x) => x.id)).toEqual(['c1', 's2', 's1'])
    const prev = w.find((b) => b.key === '2026-11-23') // 只有沒填 RPE 的 c2
    expect(prev).toMatchObject({ count: 1, srpe: 0, volume: 158, missingRpe: 1, rpeAvg: null })
  })

  it('月：跨年回推、未來日期不算', () => {
    const m = summarize(loadEntries(sessions, [...selfW, { id: 'f', done_on: '2026-12-09', duration_min: 10, rpe: 5, sets: [] }]), 'month', '2026-12-01')
    expect(m.map((b) => b.key)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'])
    expect(m.at(-1)).toMatchObject({ count: 1, srpe: 150 })
    const nov = m.find((b) => b.key === '2026-11')
    expect(nov).toMatchObject({ count: 3, missingRpe: 1, srpe: 660, volume: 1358 })
    expect(summarize([], 'month', '2026-01-15')[0].key).toBe('2025-08')
  })

  it('標籤', () => {
    expect(periodLabel('2026-11-30', 'day')).toBe('11/30')
    expect(periodLabel('2026-11-30', 'week')).toBe('11/30 起的一週')
    expect(periodLabel('2026-11-30', 'week', true)).toBe('11/30')
    expect(periodLabel('2026-11', 'month')).toBe('11 月')
  })
})
