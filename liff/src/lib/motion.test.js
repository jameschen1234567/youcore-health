import { describe, expect, it } from 'vitest'
import { analyzeMotion, angle, cmPerPx, facing, median, pickSide, segmentReps } from './motion'

// 假人：側面、面向畫面右邊；d = 0 站直、1 = 大腿平行
function squatFrame(d, t) {
  const pt = (x, y, v = 0.9) => ({ x, y, v })
  const hip = { x: 300 - 80 * d, y: 400 + 200 * d }
  const th = (40 * d * Math.PI) / 180
  const sh = { x: hip.x + Math.sin(th) * 200, y: hip.y - Math.cos(th) * 200 }
  const lm = Array.from({ length: 33 }, () => pt(0, 0, 0.1))
  lm[0] = pt(sh.x + 30, sh.y - 100)
  const both = (i, x, y) => { lm[i] = pt(x, y, 0.9); lm[i + 1] = pt(x, y, 0.5) }
  both(11, sh.x, sh.y); both(13, sh.x + 40, sh.y + 80); both(15, sh.x + 80, sh.y + 60)
  both(23, hip.x, hip.y); both(25, 310 + 60 * d, 600); both(27, 300, 800)
  both(29, 285, 810); both(31, 340, 810)
  return { t, lm }
}
const squatFrames = (reps = 3, per = 3, fps = 30) => {
  const out = []
  for (let i = 0; i <= reps * per * fps; i++) { const t = i / fps; out.push(squatFrame((1 - Math.cos((2 * Math.PI * t) / per)) / 2, t)) }
  return out
}

describe('基本工具', () => {
  it('角度與中位數', () => {
    expect(angle({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 })).toBeCloseTo(90)
    expect(median([3, 1, null, 2])).toBe(2)
    expect(median([1, 2, 3, 4])).toBe(2.5)
  })
  it('側別、面向、比例尺', () => {
    const f = squatFrames(1)
    expect(pickSide(f)).toBe(0)
    expect(facing(f, 0)).toBe(1)
    expect(cmPerPx(f, 170)).toBeCloseTo((0.88 * 170) / 700, 2) // 微蹲的格子也會算進去，誤差約 1%
    expect(cmPerPx(f, null)).toBeNull()
  })
})

describe('切出每一下', () => {
  it('深蹲 3 下：高 → 低 → 高', () => {
    const f = squatFrames(3)
    const reps = segmentReps(f.map((x) => x.lm[23].y), true, 0)
    expect(reps).toHaveLength(3)
    expect(f[reps[0].turn].t).toBeCloseTo(1.5, 0)
  })
  it('肩推方向相反（低 → 高 → 低）時，深蹲訊號只切得出 2 下', () => {
    const f = squatFrames(3)
    expect(segmentReps(f.map((x) => x.lm[23].y), false, 0)).toHaveLength(2)
  })
  it('動作太小不算', () => {
    const ys = Array.from({ length: 200 }, (_, i) => 500 + 3 * Math.sin(i / 10))
    expect(segmentReps(ys, true, 50)).toHaveLength(0)
  })
})

describe('深蹲側面數字', () => {
  const { reps, summary, info } = analyzeMotion(squatFrames(3), { exercise: 'squat', view: 'side', heightCm: 170 })
  it('3 下、比例尺來自身高', () => {
    expect(reps).toHaveLength(3)
    expect(info.scale).toBe('height')
  })
  it('最低點大腿接近平行、軀幹變化約 40 度', () => {
    expect(Math.abs(summary.thigh_deg)).toBeLessThan(5)
    expect(summary.trunk_range_deg).toBeGreaterThan(35)
    expect(summary.trunk_range_deg).toBeLessThan(42)
  })
  it('離心、向心時間約 1.5 秒，腳跟沒抬', () => {
    expect(summary.ecc_s).toBeGreaterThan(1)
    expect(summary.ecc_s).toBeLessThan(1.6)
    expect(summary.heel_lift_cm).toBe(0)
  })
  it('沒有身高 → 公分項目是 null，角度照算', () => {
    const r = analyzeMotion(squatFrames(2), { exercise: 'squat', view: 'side', heightCm: null })
    expect(r.summary.heel_lift_cm).toBeNull()
    expect(r.summary.thigh_deg).not.toBeNull()
  })
  it('沒有人 → NO_POSE', () => {
    expect(analyzeMotion([{ t: 0, lm: null }], { exercise: 'squat', view: 'side' }).info.error).toBe('NO_POSE')
  })
})
