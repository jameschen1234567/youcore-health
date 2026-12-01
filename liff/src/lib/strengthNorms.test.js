import { describe, expect, it } from 'vitest'
import { relativeHistory, strengthNorm, strengthTier, weightOn } from './strengthNorms'

describe('Cooper 臥推常模', () => {
  it('依年齡層、性別取原表（P5…P95）', () => {
    expect(strengthNorm('槓鈴臥推', { age: 25, gender: 'male' })).toMatchObject({ pct: [0.72, 0.88, 0.99, 1.14, 1.32, 1.63], band: [0.99, 1.32], scope: '男性 20～29 歲' })
    expect(strengthNorm('槓鈴臥推', { age: 19, gender: 'male' }).pct).toEqual([0.76, 0.89, 1.06, 1.19, 1.34, 1.76])
    expect(strengthNorm('槓鈴臥推', { age: 36, gender: 'male' }).pct).toEqual([0.65, 0.78, 0.88, 0.98, 1.12, 1.35])
    expect(strengthNorm('槓鈴臥推', { age: 59, gender: 'female' }).pct).toEqual([0.31, 0.39, 0.44, 0.48, 0.55, 0.68])
    expect(strengthNorm('槓鈴臥推', { age: 75, gender: 'female' })).toMatchObject({ pct: [0.26, 0.38, 0.43, 0.47, 0.54, 0.72], scope: '女性 60 歲以上' })
    expect(strengthNorm('槓鈴臥推', { age: 16, gender: 'female' }).scope).toBe('女性 未滿 20 歲')
  })
  it('沒有常模的動作、缺資料', () => {
    expect(strengthNorm('背蹲舉', { age: 30, gender: 'male' })).toBeNull()
    expect(strengthNorm('槓鈴臥推', { age: 30 }).missing).toMatch('性別')
    expect(strengthNorm('槓鈴臥推', { gender: 'male' }).missing).toMatch('生日')
  })
  it('等級：剛好等於百分位值算進該級', () => {
    const n = strengthNorm('槓鈴臥推', { age: 25, gender: 'male' })
    expect([0.71, 0.72, 0.9, 0.99, 1.2, 1.32, 1.63].map((r) => strengthTier(r, n).tier))
      .toEqual(['低於 P5', '很差', '差', '尚可', '良好', '優秀', '極佳'])
    expect(strengthTier(1.2, n).range).toBe('P60～P80')
    expect(strengthTier(null, n)).toBeNull()
  })
})

describe('相對肌力', () => {
  const body = [{ measured_on: '2026-10-01', weight_kg: 86 }, { measured_on: '2026-11-20', weight_kg: 82 }, { measured_on: '2026-11-25', weight_kg: null }]
  it('用當天或之前最近一次體重，不用之後的', () => {
    expect(weightOn('2026-11-20', body)).toEqual({ kg: 82, on: '2026-11-20' })
    expect(weightOn('2026-11-19', body)).toEqual({ kg: 86, on: '2026-10-01' })
    expect(weightOn('2026-09-30', body)).toBeNull()
  })
  it('ratio 兩位小數；沒有體重為 null', () => {
    const h = relativeHistory([{ date: '2026-09-01', e1rm: 90 }, { date: '2026-11-21', e1rm: 100 }], body)
    expect(h[0].ratio).toBeNull()
    expect(h[1]).toMatchObject({ bw: 82, bwOn: '2026-11-20', ratio: 1.22 })
  })
})
