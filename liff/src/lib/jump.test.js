import { describe, expect, it } from 'vitest'
import { analyzeTest, com, eurOf, vsBaseline } from './jump'

// 模擬側拍骨架：身高 170 cm、每像素 0.25 cm；u＝髖以上往下沉（cm），L＝整個人離地（cm）
const SC = 0.25, FLOOR = 1100, HPX = 170 / SC
const FR = { toe: 0, heel: 0, ankle: 0.039, knee: 0.285, hip: 0.53, wrist: 0.485, elbow: 0.63, sh: 0.818, ear: 0.92, nose: 0.919 }
function pose(u, L) {
  const y = (f, part) => FLOOR - f * HPX + (part === 'up' ? u / SC : part === 'knee' ? u / SC / 2 : 0) - L / SC
  const P = (fx, f, part) => ({ x: 500 + fx, y: y(f, part), v: 1 })
  const p = Array.from({ length: 33 }, () => P(0, FR.hip, 'up'))
  p[0] = P(20, FR.nose, 'up'); p[7] = P(0, FR.ear, 'up'); p[8] = P(0, FR.ear, 'up')
  for (const s of [0, 1]) {
    p[11 + s] = P(0, FR.sh, 'up'); p[13 + s] = P(5, FR.elbow, 'up'); p[15 + s] = P(10, FR.wrist, 'up')
    p[23 + s] = P(0, FR.hip, 'up'); p[25 + s] = P(u * 1.5, FR.knee, 'knee'); p[27 + s] = P(0, FR.ankle, 'foot')
    p[29 + s] = P(-10, FR.heel, 'foot'); p[31 + s] = P(40, FR.toe, 'foot')
  }
  return p
}
const ease = (a, b, f) => a + (b - a) * (1 - Math.cos(Math.PI * f)) / 2

/** phases: [秒, (τ 0..1, 秒) => [u, L]]；fps 是真實格數，slow 是慢動作倍率（影片時間＝真實×slow） */
function build(phases, fps = 240, slow = 1) {
  const frames = []
  let T = 0
  for (const [dur, fn] of phases) {
    const n = Math.round(dur * fps)
    for (let i = 0; i < n; i++) { const [u, L] = fn(i / n, i / fps); frames.push({ t: (T + i / fps) * slow, lm: pose(u, L) }) }
    T += n / fps
  }
  return frames
}
const flight = (tf) => [tf, (_, s) => [0, Math.max(0, (9.81 * tf / 2) * s - 9.81 * s * s / 2) * 100]]
const stand = (d) => [d, () => [0, 0]]
const cmjPhases = (tf = 0.5) => [stand(0.8), [0.35, (f) => [ease(0, 30, f), 0]], [0.25, (f) => [ease(30, 0, f), 0]], flight(tf), stand(0.8)]

describe('com', () => {
  it('站直時質心大約在身高 55% 左右', () => {
    const c = com(pose(0, 0))
    const frac = (FLOOR - c.y) / HPX
    expect(frac).toBeGreaterThan(0.5)
    expect(frac).toBeLessThan(0.6)
  })
})

describe('CMJ', () => {
  it('240 fps：騰空 0.5 秒 → 約 30.7 cm，有離心與向心速度', () => {
    const r = analyzeTest(build(cmjPhases()), { test: 'cmj', heightCm: 170 })
    expect(r.trials).toHaveLength(1)
    expect(r.info.k).toBe(1)
    expect(r.best.height_cm).toBeGreaterThan(29.5)
    expect(r.best.height_cm).toBeLessThan(32)
    expect(r.best.depth_cm).toBeGreaterThan(20)
    expect(r.best.depth_cm).toBeLessThan(32)
    expect(r.best.ecc_peak_v).toBeGreaterThan(0.5)
    expect(r.best.con_peak_v).toBeGreaterThan(r.best.con_mean_v)
    expect(r.best.rsimod).toBeGreaterThan(0.3)
    expect(r.info.g_est).toBeGreaterThan(9)
    expect(r.info.g_est).toBeLessThan(10.6)
  })
  it('慢動作 8 倍：自動推回時間倍率，高度一樣', () => {
    const r = analyzeTest(build(cmjPhases(), 240, 8), { test: 'cmj', heightCm: 170 })
    expect(r.info.k).toBe(8)
    expect(r.best.height_cm).toBeGreaterThan(29.5)
    expect(r.best.height_cm).toBeLessThan(32)
  })
  it('30 fps 也算得出來，但會提醒格數不夠', () => {
    const r = analyzeTest(build(cmjPhases(), 30), { test: 'cmj', heightCm: 170 })
    expect(Math.abs(r.best.height_cm - 30.7)).toBeLessThan(6)
    expect(r.info.warnings.join()).toContain('慢動作')
  })
  it('沒填身高 → 回報錯誤', () => {
    expect(analyzeTest(build(cmjPhases()), { test: 'cmj' }).info.error).toBeTruthy()
  })
})

describe('SJ', () => {
  it('停住再跳 → 沒有反向動作標記；先往下掉 → 標記', () => {
    const hold = [stand(0.8), [0.4, (f) => [ease(0, 30, f), 0]], [0.8, () => [30, 0]], [0.25, (f) => [ease(30, 0, f), 0]], flight(0.45), stand(0.8)]
    const r = analyzeTest(build(hold), { test: 'sj', heightCm: 170 })
    expect(r.trials).toHaveLength(1)
    expect(r.trials[0].flag).toBeUndefined()
    const dip = [stand(0.8), [0.4, (f) => [ease(0, 30, f), 0]], [0.8, () => [30, 0]], [0.15, (f) => [ease(30, 36, f), 0]], [0.25, (f) => [ease(36, 0, f), 0]], flight(0.45), stand(0.8)]
    expect(analyzeTest(build(dip), { test: 'sj', heightCm: 170 }).trials[0].flag).toContain('反向動作')
  })
})

describe('Drop Jump', () => {
  it('30 cm 跳台、觸地 0.2 秒、騰空 0.5 秒 → RSI 約 1.5', () => {
    const fall = Math.sqrt(0.6 / 9.81)
    const ph = [[0.8, () => [0, 30]], [fall, (_, s) => [0, Math.max(0, 30 - 9.81 * s * s / 2 * 100)]], [0.2, (f) => [Math.sin(Math.PI * f) * 10, 0]], flight(0.5), stand(0.8)]
    const r = analyzeTest(build(ph), { test: 'dj', heightCm: 170, boxCm: 30 })
    expect(r.trials).toHaveLength(1)
    expect(r.best.ct_s).toBeGreaterThan(0.18)
    expect(r.best.ct_s).toBeLessThan(0.23)
    expect(r.best.rsi).toBeGreaterThan(1.3)
    expect(r.best.rsi).toBeLessThan(1.75)
  })
})

describe('連續坐到站', () => {
  it('5 下越來越慢 → 掉速約 40%', () => {
    const ph = [stand(1)]
    for (const up of [0.6, 0.7, 0.8, 0.9, 1.0]) ph.push([0.6, (f) => [ease(0, 45, f), 0]], [0.5, () => [45, 0]], [up, (f) => [ease(45, 0, f), 0]], stand(0.4))
    ph.push(stand(1))
    const r = analyzeTest(build(ph, 60), { test: 'sts_rep', heightCm: 170 })
    expect(r.best.reps).toBe(5)
    expect(r.best.vloss_pct).toBeGreaterThan(33)
    expect(r.best.vloss_pct).toBeLessThan(47)
    expect(r.trials[0].loss_pct).toBe(0)
  })
  it('單次坐到站：峰值速度 > 平均速度', () => {
    const ph = [stand(1), [0.8, (f) => [ease(0, 45, f), 0]], [0.8, () => [45, 0]], [0.7, (f) => [ease(45, 0, f), 0]], stand(1)]
    const r = analyzeTest(build(ph, 60), { test: 'sts', heightCm: 170 })
    expect(r.trials).toHaveLength(1)
    expect(r.best.con_peak_v).toBeGreaterThan(r.best.con_mean_v)
  })
})

describe('比較', () => {
  it('跟前 5 次中位數比；EUR＝CMJ ÷ SJ', () => {
    const rows = [30, 32, 31, 29, 33, 40].map((h, i) => ({ id: String(i), test: 'cmj', tested_on: `2026-12-0${i + 1}`, best: { height_cm: h } }))
    expect(vsBaseline(rows.slice(0, 5), 'cmj', 27.9)).toEqual({ base: 31, n: 5, pct: -10 })
    expect(eurOf([{ test: 'cmj', tested_on: 'd', best: { height_cm: 33 } }, { test: 'sj', tested_on: 'd', best: { height_cm: 30 } }], 'd')).toBe(1.1)
  })
})
