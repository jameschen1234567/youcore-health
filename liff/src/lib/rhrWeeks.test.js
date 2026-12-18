import { describe, expect, it } from 'vitest'
import { compareWeeks, meanSd, weekStart, weeklyRhr } from './rhrWeeks'
import { addDays } from './homework'

const week = (mon, xs) => xs.map((bpm, i) => ({ measured_on: addDays(mon, i), bpm }))

describe('weekStart', () => {
  it('星期一開始、星期日結束，跨年也對', () => {
    expect(weekStart('2026-12-14')).toBe('2026-12-14')
    expect(weekStart('2026-12-20')).toBe('2026-12-14')
    expect(weekStart('2027-01-01')).toBe('2026-12-28')
  })
})

describe('weeklyRhr', () => {
  it('平均與樣本標準差', () => {
    expect(meanSd([58, 60, 62, 64]).sd).toBeCloseTo(2.582, 3)
    const [w] = weeklyRhr(week('2026-12-07', [58, 60, 62, 64]), '2026-12-13')
    expect(w).toMatchObject({ start: '2026-12-07', end: '2026-12-13', n: 4, mean: 61, sd: 2.6, ok: true, current: true })
  })
  it('不滿 4 天不算；中間空的週保留；本週標進行中', () => {
    const ws = weeklyRhr([...week('2026-11-23', [60, 60, 60, 60]), ...week('2026-12-07', [60, 61, 62])], '2026-12-18')
    expect(ws.map((w) => [w.n, w.ok, w.current])).toEqual([[4, true, false], [0, false, false], [3, false, false], [0, false, true]])
    expect(ws[2].mean).toBeNull()
  })
  it('最多 12 週、開頭空週去掉、空資料不壞', () => {
    const rows = Array.from({ length: 20 }, (_, i) => week(addDays('2026-08-03', i * 7), [60, 60, 60, 60])).flat()
    expect(weeklyRhr(rows, '2026-12-18')).toHaveLength(12)
    expect(weeklyRhr([], '2026-12-18')).toEqual([])
    expect(weeklyRhr(week('2025-01-06', [60, 60, 60, 60]), '2026-12-18')).toEqual([])
  })
})

describe('compareWeeks', () => {
  const two = (a, b) => compareWeeks(weeklyRhr([...week('2026-12-07', a), ...week('2026-12-14', b)], '2026-12-18'))
  it('差 3 下為分界', () => {
    expect(two([60, 60, 60, 60], [62, 63, 63, 63])).toMatchObject({ kind: 'same', diff: 2.8 })
    expect(two([60, 60, 60, 60], [63, 63, 63, 63])).toMatchObject({ kind: 'up', diff: 3 })
    expect(two([60, 60, 60, 60], [56, 56, 56, 56])).toMatchObject({ kind: 'down', diff: -4 })
  })
  it('本週不足就用上一個足夠的週；前一週不足不比較', () => {
    expect(two([60, 60, 60, 60], [70]).week.start).toBe('2026-12-07')
    expect(two([60], [60, 60, 60, 60]).kind).toBe('noprev')
    expect(two([60], [60])).toBeNull()
  })
  it('標準差明顯比自己平常大才提示，且至少要有 3 週可比', () => {
    const base = ['2026-11-23', '2026-11-30', '2026-12-07'].map((m) => week(m, [59, 60, 61, 60]))
    const now = week('2026-12-14', [55, 65, 55, 65])
    expect(compareWeeks(weeklyRhr([...base.flat(), ...now], '2026-12-18')).wide).toBe(true)
    expect(compareWeeks(weeklyRhr([...base[2], ...now], '2026-12-18')).wide).toBe(false)
  })
})
