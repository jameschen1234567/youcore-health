// 動作分析：把 MediaPipe Pose 每一格的關節點換成每一下的數字（純函式，可單元測試）
// 評分標準來源見 docs/motion_analysis_criteria_draft.md；門檻還沒定，這裡只算原始數字。
// frames: [{ t: 秒, lm: [{ x, y, v }] × 33 }]，x、y 是畫面像素（y 往下）

export const EXERCISES = { squat: '深蹲', press: '站姿肩推', deadlift: '硬舉' }
export const VIEWS = { side: '側面', front: '正面' }

/** 量不到、由教練勾選的項目 */
export const MANUAL_CHECKS = {
  squat: [{ key: 'S6', label: '背部維持中立、胸挺起' }],
  deadlift: [{ key: 'D6', label: '下放時維持脊椎中立，沒有軀幹前屈' }],
  press: [{ key: 'P10', label: '上推時下巴內收、槓過額頭後頭回到槓下方' }],
}

/** 各動作、各角度要顯示的數字（code 對照評分標準草稿） */
export const METRICS = {
  squat: {
    side: [
      { key: 'thigh_deg', code: 'S1', label: '最低點大腿角度', unit: '度', hint: '0 = 大腿與地面平行；正數 = 髖低於膝' },
      { key: 'trunk_range_deg', code: 'S2', label: '軀幹角度變化', unit: '度', hint: '整下動作軀幹前傾的最大與最小差' },
      { key: 'hip_knee_lag_s', code: 'S3', label: '上升時髖膝時間差', unit: '秒', hint: '正數 = 膝先伸直、髖後到（臀部先翹起）' },
      { key: 'heel_lift_cm', code: 'S4', label: '腳跟抬起', unit: '公分', est: true },
      { key: 'ecc_s', code: 'S7', label: '下蹲（離心）時間', unit: '秒' },
      { key: 'con_s', label: '站起（向心）時間', unit: '秒' },
    ],
    front: [
      { key: 'knee_ankle_ratio', code: 'S5', label: '膝距 ÷ 踝距（最小）', unit: '', hint: '小於 1 = 膝蓋比腳踝更靠內' },
      { key: 'valgus_l_cm', code: 'S5', label: '畫面左側膝內偏', unit: '公分', est: true, hint: '正數 = 膝在踝的內側' },
      { key: 'valgus_r_cm', code: 'S5', label: '畫面右側膝內偏', unit: '公分', est: true },
      { key: 'ecc_s', code: 'S7', label: '下蹲（離心）時間', unit: '秒' },
      { key: 'con_s', label: '站起（向心）時間', unit: '秒' },
    ],
  },
  deadlift: {
    side: [
      { key: 'hip_below_sh_cm', code: 'D1', label: '起始：髖低於肩', unit: '公分', est: true },
      { key: 'sh_ahead_cm', code: 'D1', label: '起始：肩在手腕前方', unit: '公分', est: true, hint: '0 = 肩在槓正上方' },
      { key: 'early_trunk_deg', code: 'D2', label: '離地到膝高：軀幹前傾增加', unit: '度', hint: '正數 = 髖比肩先起來' },
      { key: 'elbow_min_deg', code: 'D3', label: '手肘最小角度', unit: '度', hint: '180 = 完全伸直' },
      { key: 'bar_shin_cm', code: 'D4', label: '手腕離小腿最遠', unit: '公分', est: true, hint: '用手腕代替槓' },
      { key: 'lockout_deg', code: 'D5', label: '到頂：肩－髖－膝角度', unit: '度', hint: '180 = 一直線' },
      { key: 'con_s', label: '拉起（向心）時間', unit: '秒' },
      { key: 'ecc_s', label: '下放（離心）時間', unit: '秒' },
    ],
  },
  press: {
    side: [
      { key: 'rack_elbow_ahead_cm', code: 'P4', label: '起始：手肘在手腕前方', unit: '公分', est: true },
      { key: 'mid_elbow_ahead_cm', code: 'P7', label: '額頭高度：手肘在手腕前方', unit: '公分', est: true },
      { key: 'elbow_top_deg', code: 'P1', label: '到頂手肘角度', unit: '度', hint: '180 = 完全伸直' },
      { key: 'plumb_cm', code: 'P8', label: '到頂：腕、肩、髖離踝的最大水平距離', unit: '公分', est: true },
      { key: 'balance_cm', code: 'P6', label: '到頂：髖在踝前方', unit: '公分', est: true, hint: '估計重心；負數 = 在後方' },
      { key: 'lean_back_deg', code: 'P9', label: '到頂：軀幹後仰', unit: '度' },
      { key: 'ecc_s', code: 'P3', label: '下放（離心）時間', unit: '秒' },
      { key: 'con_s', label: '上推（向心）時間', unit: '秒' },
    ],
    front: [
      { key: 'elbow_top_l_deg', code: 'P1', label: '到頂手肘角度（畫面左）', unit: '度' },
      { key: 'elbow_top_r_deg', code: 'P1', label: '到頂手肘角度（畫面右）', unit: '度' },
      { key: 'forearm_l_deg', code: 'P2', label: '前臂外偏（畫面左，最大）', unit: '度', hint: '0 = 前臂垂直' },
      { key: 'forearm_r_deg', code: 'P2', label: '前臂外偏（畫面右，最大）', unit: '度' },
      { key: 'wrist_diff_cm', code: 'P11', label: '到頂左右手腕高低差', unit: '公分', est: true },
      { key: 'stance_sh', code: 'P5', label: '站距 ÷ 肩寬', unit: '' },
      { key: 'stance_hip', code: 'P5', label: '站距 ÷ 髖寬', unit: '' },
      { key: 'ecc_s', code: 'P3', label: '下放（離心）時間', unit: '秒' },
      { key: 'con_s', label: '上推（向心）時間', unit: '秒' },
    ],
  },
}

export const metricsFor = (exercise, view) => METRICS[exercise]?.[view] ?? null

const IDX = { nose: 0, sh: [11, 12], el: [13, 14], wr: [15, 16], hip: [23, 24], kn: [25, 26], an: [27, 28], heel: [29, 30], ft: [31, 32] }

export const angle = (a, b, c) => {
  const v1 = [a.x - b.x, a.y - b.y], v2 = [c.x - b.x, c.y - b.y]
  const d = Math.hypot(...v1) * Math.hypot(...v2)
  if (!d) return null
  return Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / d))) * 180 / Math.PI
}
export const median = (a) => {
  const s = a.filter((v) => v != null && Number.isFinite(v)).sort((x, y) => x - y)
  if (!s.length) return null
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const round = (v, d = 1) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d)

/** 側面拍：用可見度挑比較清楚的那一側（整段固定一側），0 = 畫面左側的人體左側 */
export function pickSide(frames) {
  let l = 0, r = 0
  for (const f of frames) for (const k of ['sh', 'el', 'wr', 'hip', 'kn', 'an']) { l += f.lm[IDX[k][0]].v ?? 0; r += f.lm[IDX[k][1]].v ?? 0 }
  return l >= r ? 0 : 1
}

/** 側面拍：人面向畫面右邊 = 1，左邊 = -1（鼻子相對肩膀） */
export function facing(frames, s) {
  const d = median(frames.map((f) => f.lm[IDX.nose].x - f.lm[IDX.sh[s]].x))
  return d == null || d >= 0 ? 1 : -1
}

/** 比例尺：站直（膝角 > 165°）時鼻到踝 ≈ 身高 × 0.88（與 VBT 工具相同的估計） */
export function cmPerPx(frames, heightCm) {
  if (!heightCm) return null
  const spans = []
  for (const f of frames) {
    const p = f.lm
    for (const s of [0, 1]) {
      if ((p[IDX.an[s]].v ?? 0) < 0.5 || (p[IDX.nose].v ?? 0) < 0.5) continue
      const k = angle(p[IDX.hip[s]], p[IDX.kn[s]], p[IDX.an[s]])
      if (k != null && k > 165) spans.push(p[IDX.an[s]].y - p[IDX.nose].y)
    }
  }
  const span = median(spans)
  return span && span > 50 ? (0.88 * heightCm) / span : null
}

const smooth = (a, w = 2) => a.map((_, i) => {
  let s = 0, n = 0
  for (let j = Math.max(0, i - w); j <= Math.min(a.length - 1, i + w); j++) if (a[j] != null) { s += a[j]; n++ }
  return n ? s / n : null
})

/**
 * 切出每一下：訊號是追蹤點的 y（往下為正）
 * firstDown = true（深蹲）：每一下 = 高 → 低 → 高；false（肩推、硬舉）：低 → 高 → 低
 * 回傳 [{ start, turn, end }]（frame index）
 */
export function segmentReps(ys, firstDown, minAmp) {
  const y = smooth(ys)
  const valid = y.filter((v) => v != null)
  if (valid.length < 5) return []
  const sorted = [...valid].sort((a, b) => a - b)
  const range = sorted[Math.floor(sorted.length * 0.95)] - sorted[Math.floor(sorted.length * 0.05)]
  const H = Math.max(minAmp ?? 0, range * 0.35)
  if (!(H > 0)) return []
  // zigzag：找交替的極大（身體低處）與極小（身體高處）
  const ext = []
  let dir = 0, cand = -1, lo = -1, hi = -1
  for (let i = 0; i < y.length; i++) {
    if (y[i] == null) continue
    if (dir === 0) {
      if (lo < 0 || y[i] < y[lo]) lo = i
      if (hi < 0 || y[i] > y[hi]) hi = i
      if (y[i] - y[lo] > H) { ext.push({ i: lo, kind: 'min' }); dir = 1; cand = i }
      else if (y[hi] - y[i] > H) { ext.push({ i: hi, kind: 'max' }); dir = -1; cand = i }
    } else if (dir === 1) {
      if (y[i] >= y[cand]) cand = i
      else if (y[cand] - y[i] > H) { ext.push({ i: cand, kind: 'max' }); dir = -1; cand = i }
    } else {
      if (y[i] <= y[cand]) cand = i
      else if (y[i] - y[cand] > H) { ext.push({ i: cand, kind: 'min' }); dir = 1; cand = i }
    }
  }
  if (cand >= 0 && dir !== 0) ext.push({ i: cand, kind: dir === 1 ? 'max' : 'min' })
  const edge = firstDown ? 'min' : 'max'
  const reps = []
  for (let k = 0; k + 2 < ext.length; k++) {
    if (ext[k].kind === edge && ext[k + 2].kind === edge) { reps.push({ start: ext[k].i, turn: ext[k + 1].i, end: ext[k + 2].i }); k++ }
  }
  return reps
}

/** 一段（a → b）真正在動的時間：離開起點 5% 到距離終點 5% */
function phaseTime(frames, y, a, b) {
  const amp = y[b] - y[a]
  if (!amp) return null
  let s = a, e = b
  for (let i = a; i <= b; i++) if (y[i] != null && (y[i] - y[a]) / amp >= 0.05) { s = i; break }
  for (let i = a; i <= b; i++) if (y[i] != null && (y[i] - y[a]) / amp >= 0.95) { e = i; break }
  return frames[e].t - frames[s].t
}

/**
 * 主程式：回傳 { reps: [{ n, start_t, end_t, ...數字 }], summary: { 各項中位數 }, info }
 * 數字單位：公分（需要身高）、度、秒；量不到的給 null
 */
export function analyzeMotion(frames, { exercise, view, heightCm }) {
  const list = metricsFor(exercise, view)
  if (!list) throw new Error('UNSUPPORTED')
  const good = frames.filter((f) => f.lm)
  if (good.length < 10) return { reps: [], summary: {}, info: { error: 'NO_POSE' } }
  const s = pickSide(good)
  const dir = facing(good, s)
  const cm = cmPerPx(good, heightCm)
  const P = (f, k, side = s) => f.lm[Array.isArray(IDX[k]) ? IDX[k][side] : IDX[k]]
  const C = (px) => (cm == null || px == null ? null : px * cm)
  // 軀幹前傾：肩－髖連線與垂直線夾角，往臉的方向為正
  const lean = (f) => { const sh = P(f, 'sh'), hp = P(f, 'hip'); return Math.atan2((sh.x - hp.x) * dir, hp.y - sh.y) * 180 / Math.PI }
  const midX = (f, k) => (P(f, k, 0).x + P(f, k, 1).x) / 2

  const track = exercise === 'squat' ? 'hip' : 'wr'
  const ys = good.map((f) => (view === 'front' ? (P(f, track, 0).y + P(f, track, 1).y) / 2 : P(f, track).y))
  const minAmp = cm ? 8 / cm : 0 // 至少動 8 公分才算一下
  const segs = segmentReps(ys, exercise === 'squat', minAmp)
  const y = smooth(ys)

  const reps = segs.map((g, n) => {
    const F = good.slice(g.start, g.end + 1)
    const top = good[g.turn], first = good[g.start]
    const r = { n: n + 1, start_t: round(first.t, 2), end_t: round(good[g.end].t, 2) }
    const [conA, conB, eccA, eccB] = exercise === 'squat' ? [g.turn, g.end, g.start, g.turn] : [g.start, g.turn, g.turn, g.end]
    r.ecc_s = round(phaseTime(good, y, eccA, eccB), 2)
    r.con_s = round(phaseTime(good, y, conA, conB), 2)
    const con = good.slice(conA, conB + 1)

    if (exercise === 'squat' && view === 'side') {
      const hp = P(top, 'hip'), kn = P(top, 'kn')
      r.thigh_deg = round(Math.atan2(hp.y - kn.y, Math.abs(hp.x - kn.x)) * 180 / Math.PI)
      const ls = F.map(lean)
      r.trunk_range_deg = round(Math.max(...ls) - Math.min(...ls))
      const half = (fn) => {
        const v = con.map(fn), lo = v[0], hi = Math.max(...v)
        const i = v.findIndex((x) => x != null && x - lo >= (hi - lo) / 2)
        return i < 0 ? null : con[i].t
      }
      const tk = half((f) => angle(P(f, 'hip'), P(f, 'kn'), P(f, 'an')))
      const th = half((f) => angle(P(f, 'sh'), P(f, 'hip'), P(f, 'kn')))
      r.hip_knee_lag_s = tk == null || th == null ? null : round(th - tk, 2)
      const base = P(first, 'heel').y
      r.heel_lift_cm = round(C(Math.max(0, ...F.map((f) => base - P(f, 'heel').y))))
    }
    if (exercise === 'squat' && view === 'front') {
      let best = null, vl = 0, vr = 0
      for (const f of F) {
        const ad = Math.abs(P(f, 'an', 0).x - P(f, 'an', 1).x)
        if (ad < 5) continue
        const ratio = Math.abs(P(f, 'kn', 0).x - P(f, 'kn', 1).x) / ad
        if (best == null || ratio < best) best = ratio
        const mid = midX(f, 'an')
        vl = Math.max(vl, Math.abs(P(f, 'an', 0).x - mid) - Math.abs(P(f, 'kn', 0).x - mid))
        vr = Math.max(vr, Math.abs(P(f, 'an', 1).x - mid) - Math.abs(P(f, 'kn', 1).x - mid))
      }
      r.knee_ankle_ratio = round(best, 2)
      r.valgus_l_cm = round(C(vl)); r.valgus_r_cm = round(C(vr))
    }
    if (exercise === 'deadlift') {
      r.hip_below_sh_cm = round(C(P(first, 'hip').y - P(first, 'sh').y))
      r.sh_ahead_cm = round(C((P(first, 'sh').x - P(first, 'wr').x) * dir))
      const kneeAt = con.find((f) => P(f, 'wr').y <= P(f, 'kn').y) ?? good[conB]
      r.early_trunk_deg = round(lean(kneeAt) - lean(first))
      r.elbow_min_deg = round(Math.min(...con.map((f) => angle(P(f, 'sh'), P(f, 'el'), P(f, 'wr')) ?? 180)))
      let far = 0
      for (const f of con) {
        const wr = P(f, 'wr'), kn = P(f, 'kn'), an = P(f, 'an')
        if (wr.y < kn.y || an.y === kn.y) continue
        const shinX = kn.x + (an.x - kn.x) * (wr.y - kn.y) / (an.y - kn.y)
        far = Math.max(far, Math.abs(wr.x - shinX))
      }
      r.bar_shin_cm = round(C(far))
      r.lockout_deg = round(angle(P(top, 'sh'), P(top, 'hip'), P(top, 'kn')))
    }
    if (exercise === 'press' && view === 'side') {
      r.rack_elbow_ahead_cm = round(C((P(first, 'el').x - P(first, 'wr').x) * dir))
      const noseY = (f) => f.lm[IDX.nose].y
      const mid = con.reduce((b, f) => (Math.abs(P(f, 'wr').y - noseY(f)) < Math.abs(P(b, 'wr').y - noseY(b)) ? f : b), con[0])
      r.mid_elbow_ahead_cm = round(C((P(mid, 'el').x - P(mid, 'wr').x) * dir))
      r.elbow_top_deg = round(angle(P(top, 'sh'), P(top, 'el'), P(top, 'wr')))
      const ax = P(top, 'an').x
      r.plumb_cm = round(C(Math.max(...['wr', 'sh', 'hip'].map((k) => Math.abs(P(top, k).x - ax)))))
      r.balance_cm = round(C((P(top, 'hip').x - ax) * dir))
      r.lean_back_deg = round(-lean(top))
    }
    if (exercise === 'press' && view === 'front') {
      r.elbow_top_l_deg = round(angle(P(top, 'sh', 0), P(top, 'el', 0), P(top, 'wr', 0)))
      r.elbow_top_r_deg = round(angle(P(top, 'sh', 1), P(top, 'el', 1), P(top, 'wr', 1)))
      const tilt = (f, side) => {
        const el = P(f, 'el', side), wr = P(f, 'wr', side), m = midX(f, 'sh')
        if (el.y - wr.y <= 0) return null
        const out = Math.abs(wr.x - m) - Math.abs(el.x - m)
        return Math.atan2(Math.abs(wr.x - el.x), el.y - wr.y) * 180 / Math.PI * Math.sign(out)
      }
      const mx = (side) => { const v = con.map((f) => tilt(f, side)).filter((x) => x != null); return v.length ? Math.max(...v) : null }
      r.forearm_l_deg = round(mx(0)); r.forearm_r_deg = round(mx(1))
      r.wrist_diff_cm = round(C(Math.abs(P(top, 'wr', 0).y - P(top, 'wr', 1).y)))
      const stance = Math.abs(P(first, 'an', 0).x - P(first, 'an', 1).x)
      const shw = Math.abs(P(first, 'sh', 0).x - P(first, 'sh', 1).x), hipw = Math.abs(P(first, 'hip', 0).x - P(first, 'hip', 1).x)
      r.stance_sh = shw ? round(stance / shw, 2) : null
      r.stance_hip = hipw ? round(stance / hipw, 2) : null
    }
    return r
  })

  const summary = {}
  for (const m of list) summary[m.key] = round(median(reps.map((r) => r[m.key])), m.unit === '' ? 2 : m.unit === '秒' ? 2 : 1)
  return { reps, summary, info: { side: view === 'side' ? (s === 0 ? 'left' : 'right') : null, facing: dir, scale: cm ? 'height' : null, frames: good.length } }
}

/** 數字顯示 */
export const fmtMetric = (v, m) => (v == null ? '—' : `${v}${m.unit ? ` ${m.unit}` : ''}`)
