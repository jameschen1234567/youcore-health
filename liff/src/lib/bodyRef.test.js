import { describe, expect, it } from 'vitest'
import { bodyRef, classify, musclePct } from './bodyRef'
import { metricValue } from './strength'

describe('體組成參考範圍', () => {
  it('體脂率：Gallagher Table 5 亞洲人，依年齡層', () => {
    expect(bodyRef('fat_pct', { age: 30, gender: 'male' })).toMatchObject({ band: [13, 23], scope: '男性 20～39 歲' })
    expect(bodyRef('fat_pct', { age: 40, gender: 'male' }).lines.map((l) => l.y)).toEqual([13, 24, 29])
    expect(bodyRef('fat_pct', { age: 79, gender: 'male' }).lines.map((l) => l.y)).toEqual([14, 24, 29])
    expect(bodyRef('fat_pct', { age: 39, gender: 'female' }).lines.map((l) => l.y)).toEqual([25, 35, 40])
    expect(bodyRef('fat_pct', { age: 59, gender: 'female' }).lines.map((l) => l.y)).toEqual([25, 35, 41])
    expect(bodyRef('fat_pct', { age: 60, gender: 'female' }).lines.map((l) => l.y)).toEqual([25, 36, 41])
  })

  it('體脂率：缺性別、缺生日、超出 20–79 歲不畫', () => {
    expect(bodyRef('fat_pct', { age: 30 }).missing).toMatch('性別')
    expect(bodyRef('fat_pct', { gender: 'male' }).missing).toMatch('生日')
    expect(bodyRef('fat_pct', { age: 18, gender: 'male' }).missing).toMatch('20～79')
    expect(bodyRef('fat_pct', { age: 80, gender: 'female' }).band).toBeUndefined()
  })

  it('體重：身高換算 BMI 18.5／24／27', () => {
    const r = bodyRef('weight_kg', { height_cm: 175 })
    expect(r.band).toEqual([56.7, 73.5])
    expect(r.lines.at(-1)).toEqual({ y: 82.7, label: '肥胖' })
    expect(bodyRef('weight_kg', {}).missing).toMatch('身高')
  })

  it('骨骼肌率：Janssen 男 37/31、女 28/22', () => {
    expect(bodyRef('muscle_pct', { gender: 'male' }).lines.map((l) => l.y)).toEqual([37, 31])
    expect(bodyRef('muscle_pct', { gender: 'female' }).lines.map((l) => l.y)).toEqual([28, 22])
    expect(musclePct({ weight_kg: 80, muscle_kg: 33.6 })).toBe(42)
    expect(musclePct({ weight_kg: 80 })).toBeNull()
    expect(metricValue({ weight_kg: 80, muscle_kg: 30 }, 'muscle_pct')).toBe(37.5)
  })

  it('沒有標準的指標回傳 null', () => {
    expect(bodyRef('fat_kg', {})).toBeNull()
  })

  it('判斷：邊界依原標準（< 下限、≥ 上限）', () => {
    const f = bodyRef('fat_pct', { age: 30, gender: 'male' })
    expect([12.9, 13, 22.9, 23, 27.9, 28].map((v) => classify('fat_pct', v, f))).toEqual(['偏低', '正常', '正常', '偏高', '偏高', '肥胖'])
    const m = bodyRef('muscle_pct', { gender: 'female' })
    expect([21.9, 22, 27.9, 28].map((v) => classify('muscle_pct', v, m))).toEqual(['明顯偏低', '偏低', '偏低', '正常'])
    const v = bodyRef('visceral_level', {})
    expect([9.5, 10].map((x) => classify('visceral_level', x, v))).toEqual(['正常', '偏高'])
    const w = bodyRef('weight_kg', { height_cm: 175 })
    expect([56.6, 60, 73.5, 82.7].map((x) => classify('weight_kg', x, w))).toEqual(['過輕', '正常', '過重', '肥胖'])
    expect(classify('fat_pct', 20, { missing: 'x' })).toBeNull()
  })
})

describe('骨骼肌重（Coelho-Júnior 2024 InBody 百分位）', () => {
  it('依年齡層、性別取表格值', () => {
    const m36 = bodyRef('muscle_kg', { age: 36, gender: 'male' })
    expect(m36).toMatchObject({ band: [33.5, 40.5], pct: [29.5, 33.5, 36.8, 40.5, 47.0], scope: '男性 30～39 歲中間 50%' })
    expect(m36.lines).toEqual([{ y: 29.5, label: 'P5' }, { y: 47.0, label: 'P95' }])
    expect(bodyRef('muscle_kg', { age: 18, gender: 'female' }).pct).toEqual([21.4, 23.1, 24.6, 26.9, 30.9])
    expect(bodyRef('muscle_kg', { age: 79, gender: 'female' }).pct).toEqual([20.4, 21.8, 23.0, 24.6, 29.0])
    expect(bodyRef('muscle_kg', { age: 92, gender: 'male' })).toMatchObject({ pct: [22.3, 25.0, 26.5, 30.0, 35.0], scope: '男性 80 歲以上中間 50%' })
  })
  it('缺資料或未滿 18 歲不畫', () => {
    expect(bodyRef('muscle_kg', { age: 30 }).missing).toMatch('性別')
    expect(bodyRef('muscle_kg', { gender: 'male' }).missing).toMatch('生日')
    expect(bodyRef('muscle_kg', { age: 17, gender: 'male' }).missing).toMatch('18 歲')
  })
  it('百分位位置', () => {
    const r = bodyRef('muscle_kg', { age: 36, gender: 'male' })
    expect([29.4, 29.5, 33.5, 40.5, 40.6, 47, 47.1].map((v) => classify('muscle_kg', v, r)))
      .toEqual(['低於同齡 P5', '同齡偏少', '同齡中段', '同齡中段', '同齡偏多', '同齡偏多', '高於同齡 P95'])
  })
})
