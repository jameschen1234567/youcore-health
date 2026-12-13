import { describe, expect, it } from 'vitest'
import { groupSessionsByMonth } from './sessionMonths'

describe('groupSessionsByMonth', () => {
  it('依年、月分組，新到舊', () => {
    const g = groupSessionsByMonth([
      { id: 1, session_date: '2025-12-30' },
      { id: 2, session_date: '2026-11-27' },
      { id: 3, session_date: '2026-12-13' },
      { id: 4, session_date: '2026-12-04' },
    ])
    expect(g.map((y) => y.year)).toEqual([2026, 2025])
    expect(g[0].months.map((m) => [m.key, m.month])).toEqual([['2026-12', 12], ['2026-11', 11]])
    expect(g[0].months[0].sessions.map((s) => s.id)).toEqual([3, 4])
    expect(g[1].months[0].sessions.map((s) => s.id)).toEqual([1])
  })
  it('空資料或缺日期不會壞', () => {
    expect(groupSessionsByMonth(null)).toEqual([])
    expect(groupSessionsByMonth([{ id: 1 }])).toEqual([])
  })
})
