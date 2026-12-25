import { describe, expect, it } from 'vitest'
import { hrText, sessionLoad, validateWorkout, weekStart, weeklySummary, weightProgress } from './selfTraining'

describe('session-RPE 訓練量', () => {
  it('時間 × RPE', () => expect(sessionLoad({ duration_min: 45, rpe: 7 })).toBe(315))
  it('週一起算', () => {
    expect(weekStart('2026-11-28')).toBe('2026-11-23') // 週六 → 週一
    expect(weekStart('2026-11-23')).toBe('2026-11-23')
    expect(weekStart('2026-11-29')).toBe('2026-11-23') // 週日
  })
  it('近 8 週彙總', () => {
    const w = weeklySummary([
      { done_on: '2026-11-28', duration_min: 30, rpe: 5 },
      { done_on: '2026-11-24', duration_min: 60, rpe: 7 },
      { done_on: '2026-11-17', duration_min: 20, rpe: 3 },
      { done_on: '2026-08-01', duration_min: 99, rpe: 9 }, // 太舊，不列入
    ], '2026-11-28')
    expect(w).toHaveLength(8)
    expect(w.at(-1)).toEqual({ week: '2026-11-23', load: 570, minutes: 90, count: 2 })
    expect(w.at(-2)).toMatchObject({ week: '2026-11-16', load: 60 })
    expect(w[0].week).toBe('2026-10-05')
  })
})

describe('驗證', () => {
  const ok = { done_on: '2026-11-28', kind: 'run', duration_min: '30', rpe: '6', sets: [] }
  it('基本欄位', () => {
    expect(validateWorkout(ok, '2026-11-28')).toBeNull()
    expect(validateWorkout({ ...ok, done_on: '2026-11-29' }, '2026-11-28')).toMatch('未來')
    expect(validateWorkout({ ...ok, done_on: '2026-10-28' }, '2026-11-28')).toMatch('30 天')
    expect(validateWorkout({ ...ok, duration_min: '0' }, '2026-11-28')).toMatch('時間')
    expect(validateWorkout({ ...ok, rpe: '' }, '2026-11-28')).toMatch('強度')
  })
  it('重訓組數要完整', () => {
    const s = { ...ok, kind: 'strength' }
    expect(validateWorkout({ ...s, sets: [{ exercise_id: 'a', weight_kg: '40', reps: '' }] }, '2026-11-28')).toMatch('沒填完整')
    expect(validateWorkout({ ...s, sets: [{ exercise_id: 'a', weight_kg: '40', reps: '8' }] }, '2026-11-28')).toBeNull()
  })
})

describe('選填的 RPE／心跳', () => {
  const day = '2026-11-28'
  const st = (s) => validateWorkout({ done_on: day, kind: 'strength', duration_min: '30', rpe: '6', sets: [{ exercise_id: 'a', weight_kg: '40', reps: '8', rpe: '', hr: '', ...s }] }, day)
  const run = (s) => validateWorkout({ done_on: day, kind: 'run', duration_min: '30', rpe: '6', avg_hr: '', max_hr: '', ...s }, day)
  it('每組都留空、只填一欄都可以', () => {
    expect(st({})).toBeNull()
    expect(st({ rpe: '5' })).toBeNull()
    expect(st({ hr: '150' })).toBeNull()
  })
  it('範圍', () => {
    expect(st({ rpe: '4.5' })).toMatch('RPE')
    expect(st({ rpe: '7.3' })).toMatch('RPE')
    expect(st({ hr: '39' })).toMatch('心跳')
    expect(st({ hr: '231' })).toMatch('心跳')
  })
  it('只填 RPE、沒填重量次數或動作要提醒，不能默默丟掉', () => {
    expect(st({ weight_kg: '', reps: '', rpe: '8' })).toMatch('重量和次數')
    expect(st({ exercise_id: '', rpe: '8' })).toMatch('動作名稱')
  })
  it('其他類型的整次心跳', () => {
    expect(run({})).toBeNull()
    expect(run({ avg_hr: '142' })).toBeNull()
    expect(run({ avg_hr: '142', max_hr: '165' })).toBeNull()
    expect(run({ avg_hr: '165', max_hr: '142' })).toMatch('最高')
    expect(run({ avg_hr: '20' })).toMatch('心跳')
  })
  it('列表文字', () => {
    expect(hrText({ avg_hr: 142, max_hr: 165 })).toBe('｜心跳平均 142、最高 165 bpm')
    expect(hrText({ avg_hr: null, max_hr: 165 })).toBe('｜心跳最高 165 bpm')
    expect(hrText({})).toBe('')
  })
})

describe('目標體重進度', () => {
  const rows = [
    { measured_on: '2026-11-20', weight_kg: 82 },
    { measured_on: '2026-10-01', weight_kg: 86 },
    { measured_on: '2026-11-01', weight_kg: null },
  ]
  it('減重', () => {
    expect(weightProgress(rows, 75)).toEqual({ target: 75, start: 86, current: 82, remaining: 7, pct: 36, reached: false, measured_on: '2026-11-20' })
  })
  it('增重與達成', () => {
    expect(weightProgress(rows, 80)).toMatchObject({ remaining: 2, pct: 67 })
    expect(weightProgress([{ measured_on: '2026-01-01', weight_kg: 60 }, { measured_on: '2026-02-01', weight_kg: 63 }], 62)).toMatchObject({ reached: true, pct: 100 })
  })
  it('沒有目標或沒有量測', () => {
    expect(weightProgress(rows, null)).toBeNull()
    expect(weightProgress([], 70)).toEqual({ target: 70, current: null })
  })
})
