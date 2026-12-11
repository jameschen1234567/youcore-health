import { describe, expect, it } from 'vitest'
import { buildReport, cleanRow, deriveValues, lsi, normCdf, percentile, validate } from './baseball'
import { normFor } from './baseballNorms'

const base = { tested_on: '2026-12-10', position: 'pitcher', throw_hand: 'R', hip_method: 'supine90' }

describe('normCdf / percentile', () => {
  it('標準常態幾個點', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 6)
    expect(normCdf(1)).toBeCloseTo(0.8413, 4)
    expect(normCdf(-1.96)).toBeCloseTo(0.025, 3)
  })
  it('等於平均＝50；夾在 1–99；沒 SD 不算', () => {
    expect(percentile(132, { mean: 132, sd: 11 })).toBe(50)
    expect(percentile(143, { mean: 132, sd: 11 })).toBe(84)
    expect(percentile(500, { mean: 132, sd: 11 })).toBe(99)
    expect(percentile(0, { mean: 132, sd: 11 })).toBe(1)
    expect(percentile(184, { mean: 184, sd: null })).toBeNull()
  })
})

describe('normFor', () => {
  it('肩 ROM 只有投手', () => {
    expect(normFor('sh_er_t', base)).toMatchObject({ mean: 132, sd: 11, src: 'wilk2012' })
    expect(normFor('sh_er_t', { ...base, position: 'position' })).toBeNull()
  })
  it('髖：仰臥分位置；俯臥只有投手、軸心腳＝投球手同側', () => {
    expect(normFor('hip_ir_r', { ...base, position: 'position' })).toMatchObject({ mean: 38.92, sd: 11.08 })
    expect(normFor('hip_ir_r', { ...base, hip_method: 'prone' })).toMatchObject({ mean: 32.6 }) // 右投右腳＝軸心
    expect(normFor('hip_ir_r', { ...base, hip_method: 'prone', throw_hand: 'L' })).toMatchObject({ mean: 31.9 })
    expect(normFor('hip_ir_r', { ...base, hip_method: 'prone', position: 'catcher' })).toBeNull()
    expect(normFor('hip_ir_r', { ...base, hip_method: null })).toBeNull()
  })
  it('肩肌力：捕手用野手常模', () => {
    expect(normFor('er_nkg_t', { ...base, position: 'catcher' })).toMatchObject({ mean: 1.8, sd: 0.4 })
    expect(normFor('er_nkg_t', base)).toMatchObject({ mean: 1.5, sd: 0.4 })
  })
  it('沒常模的項目回 null', () => {
    for (const k of ['grip_r', 'cmj_cm', 'fat_pct', 'sit_reach_cm', 'mb_r']) expect(normFor(k, base)).toBeNull()
  })
})

describe('deriveValues', () => {
  it('總旋轉、髖總和、N/kg、外旋內旋比', () => {
    const v = deriveValues({ ...base, weight_kg: '100', sh_er_t: '130', sh_ir_t: '50', hip_ir_r: 30, hip_er_r: 40, str_er_t: '150', str_ir_t: '200' })
    expect(v.sh_trm_t).toBe(180)
    expect(v.hip_arc_r).toBe(70)
    expect(v.er_nkg_t).toBe(1.5)
    expect(v.ir_nkg_t).toBe(2)
    expect(v.er_ir_t).toBe(0.75)
    expect(v.sh_trm_n).toBeNull()
  })
  it('沒體重不算 N/kg', () => {
    expect(deriveValues({ str_er_t: 150 }).er_nkg_t).toBeNull()
  })
})

describe('lsi', () => {
  it('較小÷較大', () => {
    expect(lsi(45, 50)).toBe(90)
    expect(lsi(50, 45)).toBe(90)
    expect(lsi(null, 50)).toBeNull()
  })
})

describe('buildReport', () => {
  const row = {
    ...base, weight_kg: 100, sh_er_t: 132, sh_er_n: 127, sh_ir_t: 52, sh_ir_n: 63,
    str_er_t: 150, str_ir_t: 210, str_er_n: 150, str_ir_n: 200, grip_r: 60, grip_l: 54,
  }
  const r = buildReport(row)
  it('平均值剛好＝50 百分位', () => {
    expect(r.items.find((i) => i.key === 'sh_er_t').pct).toBe(50)
    expect(r.items.find((i) => i.key === 'er_nkg_t').pct).toBe(50)
  })
  it('沒常模的面向分數 null，不畫假分數', () => {
    expect(r.domains.find((d) => d.key === 'body').score).toBeNull()
    expect(r.domains.find((d) => d.key === 'power').score).toBeNull()
  })
  it('關節活動度＝有常模項目的平均；總旋轉不進雷達', () => {
    const rom = r.domains.find((d) => d.key === 'rom')
    expect(rom.n).toBe(4)
    expect(rom.score).toBe(50)
  })
  it('對稱性用 LSI 平均', () => {
    const sym = r.domains.find((d) => d.key === 'sym')
    // 握力 90、肩內旋 95.2、肩外旋 100 → 95
    expect(sym.score).toBe(95)
    expect(sym.kind).toBe('lsi')
  })
  it('肩左右差參考點', () => {
    const by = Object.fromEntries(r.shoulderRefs.map((x) => [x.key, x]))
    expect(by.trm_diff.value).toBe(6)
    expect(by.trm_diff.hit).toBe(true)
    expect(by.er_gain.value).toBe(5)
    expect(by.er_gain.hit).toBe(false)
    expect(by.gird.value).toBe(11)
    expect(by.gird.hit).toBe(false)
  })
  it('列出用到的文獻', () => {
    const keys = r.sources.map((s) => s.key)
    expect(keys).toContain('wilk2012')
    expect(keys).toContain('michener2021')
    expect(keys).not.toContain('li2015')
  })
})

describe('validate / cleanRow', () => {
  it('必填與範圍', () => {
    expect(validate({ ...base, position: '' })).toMatch('守備位置')
    expect(validate(base)).toMatch('至少填一個')
    expect(validate({ ...base, sh_er_t: '300' })).toMatch('30～200')
    expect(validate({ ...base, hip_method: '', hip_ir_r: '30' })).toMatch('量法')
    expect(validate({ ...base, grip_r: '50' })).toBeNull()
  })
  it('空字串存成 null', () => {
    const c = cleanRow({ ...base, grip_r: '50', grip_l: '', note: '  ' })
    expect(c.grip_r).toBe(50)
    expect(c.grip_l).toBeNull()
    expect(c.note).toBeNull()
  })
})
