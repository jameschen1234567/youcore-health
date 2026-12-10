import { describe, expect, it } from 'vitest'
import { analyzeMotion, angle, cmPerPx, facing, legTrust, median, pickSide, segmentReps } from './motion'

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

// ── 擴充包：臥推、划船、弓箭步 ──
const lerpP = (a, b, d) => ({ x: a.x + (b.x - a.x) * d, y: a.y + (b.y - a.y) * d })
function rig(points, frontPair = false) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0, y: 0, v: 0.1 }))
  for (const [i, p, q] of points) { lm[i] = { ...p, v: 0.9 }; lm[i + 1] = { ...(q ?? p), v: frontPair ? 0.9 : 0.5 } }
  return lm
}
const cyc = (fn, reps = 3, per = 3, fps = 30) => {
  const out = []
  for (let i = 0; i <= reps * per * fps; i++) { const t = i / fps; out.push({ t, lm: fn((1 - Math.cos((2 * Math.PI * t) / per)) / 2) }) }
  return out
}

describe('臥推側面', () => {
  const frame = (d) => {
    const lm = rig([[11, { x: 300, y: 500 }], [13, lerpP({ x: 305, y: 400 }, { x: 330, y: 560 }, d)], [15, lerpP({ x: 310, y: 300 }, { x: 330, y: 470 }, d)],
      [23, { x: 500, y: 500 }], [25, { x: 620, y: 420 }], [27, { x: 700, y: 560 }], [29, { x: 690, y: 570 }], [31, { x: 730, y: 570 }]])
    lm[0] = { x: 240, y: 480, v: 0.9 }
    return lm
  }
  const { reps, summary, info } = analyzeMotion(cyc(frame), { exercise: 'bench', view: 'side', heightCm: 170 })
  it('3 下、躺著改用軀幹長度當比例尺', () => {
    expect(reps).toHaveLength(3)
    expect(info.scale).toBe('trunk')
  })
  it('最低點前臂垂直、碰胸在肩膀往腳方向、上推略往頭', () => {
    expect(summary.forearm_bottom_deg).toBeLessThan(3)
    expect(summary.touch_from_sh_cm).toBeGreaterThan(5)
    expect(summary.path_back_cm).toBeGreaterThan(3)
    expect(summary.hip_lift_cm).toBe(0)
    expect(summary.elbow_top_deg).toBeGreaterThan(170)
  })
})

describe('坐姿划船側面', () => {
  const frame = (d) => {
    const lm = rig([[11, { x: 300, y: 400 }], [13, lerpP({ x: 390, y: 410 }, { x: 250, y: 480 }, d)], [15, lerpP({ x: 480, y: 420 }, { x: 320, y: 520 }, d)],
      [23, { x: 300, y: 600 }], [25, { x: 420, y: 520 }], [27, { x: 520, y: 600 }], [29, { x: 510, y: 610 }], [31, { x: 540, y: 600 }]])
    lm[0] = { x: 330, y: 340, v: 0.9 }
    return lm
  }
  const { reps, summary } = analyzeMotion(cyc(frame), { exercise: 'row', view: 'side', heightCm: 170 })
  it('3 下；先拉（向心）再放', () => {
    expect(reps).toHaveLength(3)
    expect(reps[0].con_s).toBeGreaterThan(0)
  })
  it('軀幹垂直不動、手肘拉過軀幹', () => {
    expect(summary.trunk_floor_deg).toBeGreaterThan(85)
    expect(summary.trunk_range_deg).toBeLessThan(1)
    expect(summary.elbow_past_cm).toBeGreaterThan(5)
    expect(summary.end_gap_cm).toBeGreaterThan(0)
  })
})

describe('弓箭步', () => {
  it('側面：左腳在前、前膝沒超過腳尖、後膝接近地面', () => {
    const frame = (d) => {
      const hip = { x: 340, y: 400 + 150 * d }
      const lm = rig([[11, { x: 340, y: hip.y - 200 }], [13, { x: 350, y: hip.y - 120 }], [15, { x: 355, y: hip.y - 40 }], [23, hip]])
      lm[0] = { x: 370, y: hip.y - 260, v: 0.9 }
      const L = (i, p) => { lm[i] = { ...p, v: 0.9 } }, R = (i, p) => { lm[i + 1] = { ...p, v: 0.5 } }
      L(25, lerpP({ x: 420, y: 620 }, { x: 460, y: 640 }, d)); L(27, { x: 450, y: 800 }); L(29, { x: 440, y: 810 }); L(31, { x: 500, y: 810 })
      R(25, lerpP({ x: 300, y: 640 }, { x: 300, y: 790 }, d)); R(27, { x: 220, y: 790 }); R(29, { x: 210, y: 770 }); R(31, { x: 250, y: 810 })
      return lm
    }
    const { reps, summary } = analyzeMotion(cyc(frame), { exercise: 'lunge', view: 'side', heightCm: 170 })
    expect(reps).toHaveLength(3)
    expect(summary.lead).toBe('左 3 下')
    expect(summary.knee_over_toe_cm).toBeLessThan(0)
    expect(summary.rear_knee_cm).toBeGreaterThan(0)
    expect(Math.abs(summary.trunk_bottom_deg)).toBeLessThan(2)
  })
  it('正面：左腳在前、左膝往內夾 → 前腳膝內夾 > 5 度', () => {
    const frame = (d) => {
      const hy = 450 + 120 * d
      const lm = rig([[11, { x: 570, y: hy - 200 }, { x: 430, y: hy - 200 }], [13, { x: 590, y: hy - 120 }, { x: 410, y: hy - 120 }], [15, { x: 595, y: hy - 40 }, { x: 405, y: hy - 40 }],
        [23, { x: 540, y: hy }, { x: 460, y: hy }],
        [25, { x: 540 - 35 * d, y: 650 }, { x: 460, y: 640 + 60 * d }], [27, { x: 540, y: 820 }, { x: 460, y: 780 }],
        [29, { x: 538, y: 830 }, { x: 462, y: 790 }], [31, { x: 545, y: 835 }, { x: 455, y: 795 }]], true)
      lm[0] = { x: 500, y: hy - 260, v: 0.9 }; lm[7] = { x: 525, y: hy - 255, v: 0.9 }; lm[8] = { x: 475, y: hy - 255, v: 0.9 }
      return lm
    }
    const { reps, summary } = analyzeMotion(cyc(frame), { exercise: 'bss', view: 'front', heightCm: 170 })
    expect(reps).toHaveLength(3)
    expect(summary.lead).toBe('左 3 下')
    expect(summary.fppa_lead_deg).toBeGreaterThan(5)
  })
})

describe('六角槓硬舉', () => {
  // 側面、面向右；d = 0 站直、1 = 起始（槓在地上）
  const frame = (d, hidden) => {
    const hip = { x: 300 - 60 * d, y: 400 + 120 * d }
    const th = (50 * d * Math.PI) / 180
    const sh = { x: hip.x + Math.sin(th) * 200, y: hip.y - Math.cos(th) * 200 }
    const wr = { x: sh.x, y: sh.y + 260 }
    // 起始時槓片擋住：膝點被模型猜到很前面（大腿變很長）
    const kn = hidden && d > 0.5 ? { x: hip.x + 330, y: 600 } : { x: 310 + 50 * d, y: 600 }
    const lm = rig([[11, sh], [13, { x: sh.x, y: sh.y + 130 }], [15, wr], [23, hip], [25, kn], [27, { x: 300, y: 800 }], [29, { x: 285, y: 810 }], [31, { x: 340, y: 810 }]])
    lm[0] = { x: sh.x + 30, y: sh.y - 100, v: 0.9 }
    return lm
  }
  const seq = (hidden) => { const out = []; for (let i = 0; i <= 270; i++) { const t = i / 30; out.push({ t, lm: frame((1 + Math.cos((2 * Math.PI * t) / 3)) / 2, hidden) }) } return out }
  it('膝點被擋住、亂飄 → 偵測得到，膝相關數字不給，軀幹數字照算', () => {
    const f = seq(true)
    expect(legTrust(f, 0).filter((x) => !x).length).toBeGreaterThan(50)
    const { reps, summary, info } = analyzeMotion(f, { exercise: 'hexbar', view: 'side', heightCm: 170 })
    expect(reps.length).toBeGreaterThanOrEqual(2)
    expect(info.legHidden).toBeGreaterThan(0.2)
    expect(summary.lockout_deg).toBeNull()
    expect(summary.start_trunk_deg).toBeGreaterThan(45)
    expect(Math.abs(summary.top_trunk_deg)).toBeLessThan(3)
    expect(summary.early_trunk_deg).toBeLessThan(0)
  })
  it('沒被擋住 → 到頂角度有值', () => {
    const { summary, info } = analyzeMotion(seq(false), { exercise: 'hexbar', view: 'side', heightCm: 170 })
    expect(info.legHidden).toBe(0)
    expect(summary.lockout_deg).toBeGreaterThan(165)
  })
})
