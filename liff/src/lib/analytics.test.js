import { describe, expect, it } from 'vitest'
import { normPath } from './analytics'
import { fmtMs, heatOf, summarize } from './analyticsAdmin'

describe('路徑正規化', () => {
  it('id 換成 :id，量表名稱保留', () => {
    expect(normPath('/content/abc-123')).toEqual({ path: '/content/:id', id: 'abc-123' })
    expect(normPath('/training/5f3c')).toEqual({ path: '/training/:id', id: '5f3c' })
    expect(normPath('/scales/odi')).toEqual({ path: '/scales/odi', id: null })
    expect(normPath('/')).toEqual({ path: '/', id: null })
    expect(normPath('')).toEqual({ path: '/', id: null })
  })
})

const E = (o) => ({ day: '2026-12-01', seg: 'member', device: 'a', ...o })
const events = [
  E({ kind: 'view', path: '/training' }), E({ kind: 'leave', path: '/training', ms: 30000 }),
  E({ kind: 'view', path: '/training', device: 'b', seg: 'client' }), E({ kind: 'leave', path: '/training', ms: 90000, device: 'b', seg: 'client' }),
  E({ kind: 'view', path: '/training' }),
  E({ kind: 'section', path: '/training', target: '訓練負荷', label: '訓練負荷' }),
  E({ kind: 'section', path: '/training', target: '訓練負荷', label: '訓練負荷', device: 'b', seg: 'client' }),
  E({ kind: 'click', path: '/training', target: '訓練負荷｜月', label: '訓練負荷', x: 0.2, y: 0.4 }),
  E({ kind: 'click', path: '/training', target: '訓練負荷｜月', label: '訓練負荷', x: 0.21, y: 0.41 }),
  E({ kind: 'view', path: '/', device: 'c', seg: 'guest', day: '2026-10-01' }),
]

describe('統計', () => {
  it('頁面：瀏覽數、人數、平均停留', () => {
    const s = summarize(events, { days: 30, today: '2026-12-01' })
    expect(s.since).toBe('2026-11-02')
    expect(s.totals).toEqual({ people: 2, views: 3, clicks: 2 })
    expect(s.pages).toEqual([{ path: '/training', views: 3, people: 2, avg_ms: 60000 }])
  })
  it('區塊：看過與點擊分開算，人數去重', () => {
    const s = summarize(events, { days: 30, today: '2026-12-01' })
    expect(s.items.find((i) => i.target === '訓練負荷')).toMatchObject({ seen: 2, seen_people: 2, clicks: 0 })
    expect(s.items[0]).toMatchObject({ target: '訓練負荷｜月', clicks: 2, click_people: 1 })
  })
  it('身分篩選、期間', () => {
    expect(summarize(events, { seg: 'client', today: '2026-12-01' }).totals).toEqual({ people: 1, views: 1, clicks: 0 })
    expect(summarize(events, { days: 90, seg: 'guest', today: '2026-12-01' }).pages[0]).toMatchObject({ path: '/', views: 1 })
  })
  it('熱區', () => {
    expect(heatOf(events, '/training', { today: '2026-12-01' })).toEqual({ points: [[0.2, 0.4], [0.21, 0.41]], targets: { '訓練負荷｜月': 2 } })
  })
  it('時間格式', () => {
    expect(fmtMs(45000)).toBe('45 秒')
    expect(fmtMs(125000)).toBe('2 分 5 秒')
    expect(fmtMs(null)).toBe('—')
  })
})
