// 快速檢測分析：CMJ／SJ／Drop Jump／坐到站（單次、連續）／連續登階
// 輸入 MediaPipe 逐格骨架（像素座標），輸出質心速度、跳躍高度、RSI 等。定義見 docs/readiness_test_criteria_draft.md
import { cmPerPx, median } from './motion'
import { FRONT_KEYS, FRONT_METRIC, SLS_KEYS, SLS_METRIC, analyzeSls, frontAnalysis } from './asym'

const G = 9.81

export const TESTS = {
  cmj: { label: 'CMJ 反向動作跳', short: 'CMJ', main: 'height_cm', jump: true },
  sj: { label: 'SJ 蹲踞跳', short: 'SJ', main: 'height_cm', jump: true },
  dj: { label: 'Drop Jump', short: 'DJ', main: 'rsi', jump: true, box: '跳台高度' },
  sts: { label: '坐到站（單次）', short: '坐到站', main: 'con_peak_v' },
  sts_rep: { label: '連續坐到站（耐力）', short: '連續坐站', main: 'vloss_pct', reps: true },
  stepup: { label: '連續登階', short: '登階', main: 'vloss_pct', reps: true, box: '台階高度' },
  sls: { label: '單腳站', short: '單腳站', main: 'hold_s' },
}

/** 正面拍時的主指標（左右差或側傾，看「離 0 多遠」） */
const FRONT_MAIN = { cmj: 'fppa_diff_land', sj: 'fppa_diff_land', dj: 'fppa_diff_land', sts: 'trunk_max', sts_rep: 'trunk_max', stepup: 'fppa_diff', sls: 'hold_s' }
export const mainKey = (test, view = 'side') => (view === 'front' ? FRONT_MAIN[test] : TESTS[test].main)

/** dir：up＝越大越好、down＝越小越好、null＝看情況 */
export const METRIC_BASE = {
  height_cm: { label: '跳躍高度', unit: 'cm', dir: 'up' },
  height_com_cm: { label: '跳躍高度（質心位移法，參考）', unit: 'cm', dir: 'up' },
  ecc_peak_v: { label: '離心峰值速度', unit: 'm/s', dir: null },
  ecc_mean_v: { label: '離心平均速度', unit: 'm/s', dir: null },
  depth_cm: { label: '下蹲深度', unit: 'cm', dir: null },
  ecc_s: { label: '離心時間', unit: '秒', dir: null },
  con_mean_v: { label: '向心平均速度', unit: 'm/s', dir: 'up' },
  con_peak_v: { label: '向心峰值速度', unit: 'm/s', dir: 'up' },
  con_s: { label: '向心時間', unit: '秒', dir: 'down' },
  ttt_s: { label: '起跳前總時間', unit: '秒', dir: 'down' },
  rsimod: { label: 'RSImod', unit: '', dir: 'up' },
  ct_s: { label: '觸地時間', unit: '秒', dir: 'down' },
  rsi: { label: 'RSI', unit: '', dir: 'up' },
  land_v: { label: '落地速度', unit: 'm/s', dir: null },
  rise_s: { label: '起立時間', unit: '秒', dir: 'down' },
  rise_cm: { label: '質心上升', unit: 'cm', dir: null },
  fwd_cm: { label: '質心前移', unit: 'cm', dir: null },
  reps: { label: '次數', unit: '下', dir: null },
  best_v: { label: '最快一下（平均速度）', unit: 'm/s', dir: 'up' },
  last_v: { label: '最後一下（平均速度）', unit: 'm/s', dir: 'up' },
  vloss_pct: { label: '掉速（最後一下）', unit: '%', dir: 'down' },
  loss_pct: { label: '掉速', unit: '%', dir: 'down' },
  total_s: { label: '總時間', unit: '秒', dir: 'down' },
}

export const SUMMARY_KEYS = {
  cmj: ['height_cm', 'rsimod', 'con_mean_v', 'con_peak_v', 'ecc_peak_v', 'ecc_mean_v', 'depth_cm', 'ecc_s', 'con_s', 'ttt_s', 'height_com_cm'],
  sj: ['height_cm', 'con_mean_v', 'con_peak_v', 'con_s', 'height_com_cm'],
  dj: ['rsi', 'height_cm', 'ct_s', 'land_v'],
  sts: ['con_peak_v', 'con_mean_v', 'rise_s', 'rise_cm', 'fwd_cm'],
  sts_rep: ['reps', 'best_v', 'last_v', 'vloss_pct', 'total_s'],
  stepup: ['reps', 'best_v', 'last_v', 'vloss_pct', 'total_s'],
}
export const TRIAL_KEYS = {
  cmj: ['height_cm', 'rsimod', 'con_mean_v', 'con_peak_v', 'ecc_peak_v', 'depth_cm'],
  sj: ['height_cm', 'con_mean_v', 'con_peak_v', 'con_s'],
  dj: ['rsi', 'height_cm', 'ct_s'],
  sts: ['con_peak_v', 'con_mean_v', 'rise_s', 'rise_cm'],
  sts_rep: ['con_mean_v', 'con_peak_v', 'rise_s', 'loss_pct'],
  stepup: ['con_mean_v', 'con_peak_v', 'rise_s', 'loss_pct'],
}
SUMMARY_KEYS.sls = SLS_KEYS
TRIAL_KEYS.sls = ['hold_s', 'sway_range_cm', 'sway_v']
export const METRIC = { ...METRIC_BASE, ...FRONT_METRIC, ...SLS_METRIC }

const FRONT_GROUP = { cmj: 'jump', sj: 'jump', dj: 'jump', sts: 'sts', sts_rep: 'stsRep', stepup: 'stepup' }
const FRONT_TRIAL = { cmj: 'jumpTrial', sj: 'jumpTrial', dj: 'jumpTrial', sts: 'stsTrial', sts_rep: 'stsTrial', stepup: 'stepupTrial' }
/** 正面拍：彙總看左右指標，但跳躍的高度、坐站的速度照樣算（正面也量得到） */
export const keysFor = (test, view = 'side') => (view === 'front' && FRONT_GROUP[test]
  ? [...FRONT_KEYS[FRONT_GROUP[test]], ...SUMMARY_KEYS[test].slice(0, 2)] : SUMMARY_KEYS[test])
export const trialKeysFor = (test, view = 'side') => (view === 'front' && FRONT_TRIAL[test] ? FRONT_KEYS[FRONT_TRIAL[test]] : TRIAL_KEYS[test])

const r2 = (v, d = 2) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d)

// ── 質心：Winter 肢段參數（質量比例、肢段質心距近端比例） ──
const lerp = (a, b, f) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f })
const mid = (a, b) => lerp(a, b, 0.5)

/** 一格的全身質心（像素）；肩、髖缺就回 null */
export function com(p) {
  if (!p || !p[11] || !p[23]) return null
  const head = p[7] && p[8] ? mid(p[7], p[8]) : p[0]
  const parts = [[head, 0.081], [mid(mid(p[11], p[12]), mid(p[23], p[24])), 0.497]]
  for (const s of [0, 1]) {
    const sh = p[11 + s], el = p[13 + s], wr = p[15 + s], hip = p[23 + s], kn = p[25 + s], an = p[27 + s]
    parts.push(
      [lerp(sh, el, 0.436), 0.028], [lerp(el, wr, 0.43), 0.016], [wr, 0.006],
      [lerp(hip, kn, 0.433), 0.1], [lerp(kn, an, 0.433), 0.0465], [mid(p[29 + s], p[31 + s]), 0.0145],
    )
  }
  let x = 0, y = 0, m = 0
  for (const [q, w] of parts) { x += q.x * w; y += q.y * w; m += w }
  return { x: x / m, y: y / m }
}

/** 補洞（線性內插，頭尾延伸） */
function fill(a) {
  const out = [...a]
  const idx = out.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0)
  if (!idx.length) return out
  for (let i = 0; i < out.length; i++) {
    if (out[i] != null) continue
    const n = idx.find((j) => j > i), p = [...idx].reverse().find((j) => j < i)
    out[i] = p == null ? out[n] : n == null ? out[p] : out[p] + ((out[n] - out[p]) * (i - p)) / (n - p)
  }
  return out
}
const smooth = (a, w) => a.map((_, i) => {
  let s = 0, n = 0
  for (let j = Math.max(0, i - w); j <= Math.min(a.length - 1, i + w); j++) { s += a[j]; n++ }
  return s / n
})
const quantile = (a, q) => {
  const s = a.filter((v) => v != null).sort((x, y) => x - y)
  return s.length ? s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))] : null
}
const argBy = (a, i0, i1, better) => {
  let k = i0
  for (let i = i0; i <= i1; i++) if (better(a[i], a[k])) k = i
  return k
}
const idxAt = (t, time) => { let i = 0; while (i < t.length - 1 && t[i] < time) i++; return i }

/** 最小平方法擬合 y = a t² + b t + c，回傳 a */
function quadA(ts, ys) {
  const n = ts.length
  if (n < 5) return null
  const t0 = ts.reduce((s, v) => s + v, 0) / n
  let S = [0, 0, 0, 0, 0], T = [0, 0, 0]
  for (let i = 0; i < n; i++) {
    const t = ts[i] - t0, y = ys[i]
    S = [S[0] + 1, S[1] + t, S[2] + t * t, S[3] + t ** 3, S[4] + t ** 4]
    T = [T[0] + y, T[1] + y * t, T[2] + y * t * t]
  }
  const M = [[S[4], S[3], S[2]], [S[3], S[2], S[1]], [S[2], S[1], S[0]]]
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  const D = det(M)
  if (!D) return null
  const Ma = M.map((row, i) => [[T[2], T[1], T[0]][i], row[1], row[2]])
  return det(Ma) / D
}

/** 依 COM 高度做 zigzag，回傳 [{i0（谷）, i1（峰）}] 的上升段 */
function rises(y, amp) {
  const ext = []
  let dir = 0, k = 0
  for (let i = 1; i < y.length; i++) {
    if (dir >= 0 && y[i] > y[k]) { k = i; if (dir === 0 && y[i] - y[0] >= amp) dir = 1 }
    else if (dir <= 0 && y[i] < y[k]) { k = i; if (dir === 0 && y[0] - y[i] >= amp) dir = -1 }
    if (dir === 1 && y[k] - y[i] >= amp) { ext.push({ i: k, top: true }); dir = -1; k = i }
    else if (dir === -1 && y[i] - y[k] >= amp) { ext.push({ i: k, top: false }); dir = 1; k = i }
  }
  if (dir === 1) ext.push({ i: k, top: true })
  // 開頭如果一開始就往上（從坐姿開始），第 0 格當谷
  if (ext[0]?.top) {
    const lo = argBy(y, 0, ext[0].i, (a, b) => a < b)
    if (y[ext[0].i] - y[lo] >= amp) ext.unshift({ i: lo, top: false })
  }
  const out = []
  for (let j = 0; j + 1 < ext.length; j++) if (!ext[j].top && ext[j + 1].top) out.push({ i0: ext[j].i, i1: ext[j + 1].i })
  return out
}

/**
 * 主分析
 * @param frames [{ t, lm }]（影片時間、像素座標）
 * @param opts { test, heightCm, timeScale: 'auto' | number, boxCm }
 */
export function analyzeTest(frames, { test, heightCm, timeScale = 'auto', boxCm = null, view = 'side', opts = {} }) {
  const warnings = []
  const scale = cmPerPx(frames.filter((f) => f.lm), heightCm)
  if (!scale) return { trials: [], best: {}, info: { error: '量不到比例尺：請確認有填身高，而且影片裡有全身站直、看得到腳踝的畫面。' } }
  const n = frames.length
  const tv = frames.map((f) => f.t)
  const dtv = median(tv.slice(1).map((t, i) => t - tv[i]).filter((d) => d > 0)) || 1 / 30
  const coms = frames.map((f) => com(f.lm))
  const yPx = fill(coms.map((c) => c?.y ?? null)), xPx = fill(coms.map((c) => c?.x ?? null))
  if (yPx.some((v) => v == null)) return { trials: [], best: {}, info: { error: '大部分畫面抓不到人，請確認全身入鏡。' } }
  if (test === 'sls') {
    const k1 = typeof timeScale === 'number' ? timeScale : 1
    const fps1 = r2(1 / (dtv / k1), 0)
    const r = analyzeSls({ frames, t: tv.map((x) => x / k1), comX: xPx, scale, fps: fps1 }, opts)
    return { ...r, info: { ...r.info, cm_per_px: r2(scale, 4), k: k1, fps: fps1, warnings: r.info.warnings ?? [] } }
  }
  // 腳最低點（像素 y 越大越低）
  const foot = fill(frames.map((f) => {
    const p = f.lm
    if (!p) return null
    // 不看可見度：被遮住的點 MediaPipe 仍會估位置；只挑看得到的點會讓「最低點」忽高忽低，誤判騰空
    return Math.max(...[29, 30, 31, 32].map((i) => p[i].y))
  }))

  // ── 地面與騰空 ──
  const thrPx = 2 / scale
  const p95 = quantile(foot, 0.95)
  const floor = median(foot.filter((v) => v >= p95 - 3 / scale))
  let air = foot.map((v) => floor - v > thrPx)
  air = air.map((a, i) => (i > 0 && i < n - 1 && air[i - 1] === air[i + 1] ? air[i - 1] : a)) // 單格雜訊
  const cross = (i) => { // i-1 → i 換狀態，內插出跨過門檻的影片時間
    const h0 = floor - foot[i - 1], h1 = floor - foot[i]
    const f = h1 === h0 ? 0.5 : Math.min(1, Math.max(0, (thrPx - h0) / (h1 - h0)))
    return tv[i - 1] + f * (tv[i] - tv[i - 1])
  }
  const segs = []
  let s0 = 0
  for (let i = 1; i <= n; i++) {
    if (i === n || air[i] !== air[s0]) {
      segs.push({ air: air[s0], i0: s0, i1: i - 1, t0: s0 === 0 ? null : cross(s0), t1: i === n ? null : cross(i) })
      s0 = i
    }
  }

  // ── 時間倍率（慢動作）：騰空時質心應以 9.81 m/s² 下墜 ──
  const yM = yPx.map((v) => (-v * scale) / 100) // 公尺、往上為正
  // 真的騰空（排除骨架飄移）：前後都有落地、至少 3 格、腳最高離地 ≥ 5 cm，
  // 而且整個人一起上去：質心上升高度要跟腳離地高度差不多（差 ≤ 3 cm 或 40%）
  const flightsRaw = segs.filter((s) => s.air && s.t0 != null && s.t1 != null && s.i1 - s.i0 >= 2).map((s) => {
    const footUp = (floor - Math.min(...foot.slice(s.i0, s.i1 + 1))) * scale
    const comUp = (Math.max(...yM.slice(s.i0, s.i1 + 1)) - (yM[s.i0] + yM[s.i1]) / 2) * 100 + 2
    const cut = Math.floor((s.i1 - s.i0) * 0.15)
    const ii = []
    for (let i = s.i0 + cut; i <= s.i1 - cut; i++) ii.push(i)
    const a = quadA(ii.map((i) => tv[i]), ii.map((i) => yM[i]))
    return { ...s, footUp, comUp, gv: a == null ? null : -2 * a }
  }).filter((s) => s.footUp >= 5 && Math.abs(s.comUp - s.footUp) <= Math.max(3, 0.4 * s.footUp) && s.gv > 0)
  // 自動判斷慢動作倍率只看「腳離地 ≥ 10 cm」的明確跳躍；小幅度的上下浮動在慢動作與原速之間分不出來
  const gVideo = median(flightsRaw.filter((s) => s.footUp >= 10).map((s) => s.gv))
  const kEst = gVideo ? Math.sqrt(G / gVideo) : null
  let k = 1
  if (typeof timeScale === 'number') k = timeScale
  else if (kEst && TESTS[test]?.jump) {
    const snap = [1, 2, 4, 8].find((c) => Math.abs(kEst / c - 1) < 0.3)
    if (snap) k = snap
    else warnings.push(`時間倍率估計為 ${r2(kEst, 1)}，不是常見的 1／2／4／8 倍，先用 1 倍；如果是慢動作請手動指定。`)
  }
  const t = tv.map((x) => x / k)
  const fps = r2(1 / (dtv / k), 0)
  const w = Math.max(1, Math.round(0.02 * fps))
  const y = smooth(yM, w), x = smooth(xPx.map((v) => (v * scale) / 100), w)
  const v = y.map((_, i) => {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1)
    return b > a ? (y[b] - y[a]) / (t[b] - t[a]) : 0
  })
  // 套用倍率後，騰空時的下墜加速度要接近重力（±35%）
  const flights = flightsRaw.map((s) => ({ ...s, t0: s.t0 / k, t1: s.t1 / k, dur: (s.t1 - s.t0) / k }))
    .filter((s) => s.dur >= 0.1 && Math.abs((s.gv * k * k) / G - 1) <= 0.35)
  if (fps < 100 && TESTS[test]?.jump) warnings.push(`這段影片每秒 ${fps} 格，跳躍高度與觸地時間誤差較大；建議用慢動作（120／240 fps）拍。`)

  // 腳離地超過門檻才算騰空 → 量到的是「門檻高度以上」的騰空時間；拋物線頂點高度＝g·t²/8＋門檻
  const THR = 0.02
  const hFlight = (dur) => ((G * dur * dur) / 8 + THR) * 100
  const win = (t0, sec) => idxAt(t, t0 - sec)
  const trials = []

  if (test === 'cmj' || test === 'sj') {
    for (const f of flights) {
      const iTo = f.i0, ws = win(f.t0, test === 'sj' ? 2.5 : 2)
      if (iTo - ws < 3) continue
      const height = hFlight(f.dur)
      const peakFlightY = Math.max(...y.slice(f.i0, f.i1 + 1))
      const tr = { t: r2(f.t0 * k, 2), height_cm: r2(height, 1), flight_s: r2(f.dur, 3), _iw0: ws, _iTo: iTo, _iLand: f.i1 + 1, _iEnd: Math.min(n - 1, idxAt(t, f.t1 + 0.4)) }
      if (test === 'cmj') {
        const ilow = argBy(y, ws, iTo, (a, b) => a < b)
        tr._iLow = ilow
        const iEcc = argBy(v, ws, ilow, (a, b) => a < b)
        let st = iEcc
        while (st > ws && v[st] < -0.05) st--
        const pre = y.slice(win(t[st], 0.3), st + 1)
        const y0 = median(pre.length ? pre : [y[st]])
        const depth = (y0 - y[ilow]) * 100
        const ttt = f.t0 - t[st]
        Object.assign(tr, {
          depth_cm: r2(depth, 1),
          ecc_peak_v: r2(-v[iEcc]), ecc_mean_v: r2(t[ilow] > t[st] ? (y0 - y[ilow]) / (t[ilow] - t[st]) : null),
          ecc_s: r2(t[ilow] - t[st]),
          con_mean_v: r2(f.t0 > t[ilow] ? (y[iTo] - y[ilow]) / (f.t0 - t[ilow]) : null),
          con_peak_v: r2(Math.max(...v.slice(ilow, iTo + 1))), con_s: r2(f.t0 - t[ilow]),
          ttt_s: r2(ttt), rsimod: r2(ttt > 0 ? height / 100 / ttt : null),
          height_com_cm: r2((peakFlightY - y0) * 100, 1),
        })
        if (depth < 5) tr.flag = '幾乎沒有下蹲，可能不是 CMJ'
      } else {
        const iPk = argBy(v, ws, iTo, (a, b) => a > b)
        let cs = iPk
        while (cs > ws && v[cs] > 0.05) cs--
        const hold = y.slice(win(t[cs], 0.5), cs + 1)
        const holdY = median(hold)
        const ilow = argBy(y, win(t[cs], 0.5), iTo, (a, b) => a < b)
        tr._iLow = ilow
        const dip = (holdY - y[ilow]) * 100
        const still = Math.max(...v.slice(win(t[cs], 0.5), Math.max(win(t[cs], 0.5), cs - 1) + 1).map(Math.abs))
        Object.assign(tr, {
          con_mean_v: r2(f.t0 > t[ilow] ? (y[iTo] - y[ilow]) / (f.t0 - t[ilow]) : null),
          con_peak_v: r2(v[iPk]), con_s: r2(f.t0 - t[ilow]),
        })
        if (dip > 2) tr.flag = `起跳前質心又往下掉 ${r2(dip, 1)} cm（有反向動作，這下不算 SJ）`
        else if (still > 0.15) tr.flag = '起跳前沒有停住'
      }
      trials.push(tr)
    }
  } else if (test === 'dj') {
    for (let j = 1; j + 1 < segs.length; j++) {
      const c = segs[j], fl = segs[j + 1]
      if (c.air || !segs[j - 1].air || c.t0 == null || c.t1 == null) continue
      const flight = flights.find((f) => f.i0 === fl.i0)
      if (!flight) continue
      const height = hFlight(flight.dur)
      // 觸地時間扣掉腳在門檻以下的時間：落地速度用跳台高度（沒填就用質心速度）、離地速度用騰空時間推
      const vLand = boxCm ? Math.sqrt(2 * G * boxCm / 100) : Math.max(0.5, -Math.min(...v.slice(Math.max(0, c.i0 - 2), c.i0 + 2)))
      const vTo = Math.sqrt(2 * G * height / 100)
      const ct = (c.t1 - c.t0) / k - THR / vLand - THR / vTo
      if (ct < 0.05 || ct > 1.2) continue
      const iL = c.i0
      trials.push({
        t: r2(c.t0, 2), ct_s: r2(ct, 3), height_cm: r2(height, 1), flight_s: r2(flight.dur, 3),
        rsi: r2(height / 100 / ct), land_v: r2(-Math.min(...v.slice(Math.max(0, iL - 2), iL + 2))),
        _iw0: c.i0, _iLow: argBy(y, c.i0, c.i1, (a, b) => a < b), _iTo: fl.i0, _iLand: c.i0, _iEnd: c.i1,
      })
    }
  } else {
    const amp = test === 'stepup' ? Math.max(0.05, ((boxCm || 20) / 100) * 0.5) : 0.1
    for (const r of rises(y, amp)) {
      const a = y[r.i1] - y[r.i0]
      let i3 = r.i0; while (i3 < r.i1 && y[i3] < y[r.i0] + 0.03 * a) i3++
      let i97 = i3; while (i97 < r.i1 && y[i97] < y[r.i1] - 0.03 * a) i97++
      const dt = t[i97] - t[i3]
      trials.push({
        t: r2(tv[r.i0], 2), t_end: r2(tv[r.i1], 2),
        con_mean_v: r2(dt > 0 ? (0.94 * a) / dt : null), con_peak_v: r2(Math.max(...v.slice(r.i0, r.i1 + 1))),
        rise_s: r2(dt), rise_cm: r2(a * 100, 1), fwd_cm: r2(Math.abs(x[r.i1] - x[r.i0]) * 100, 1),
        _t3: t[i3], _t97: t[i97], _i0: r.i0, _i1: r.i1,
      })
    }
  }

  // ── 最佳／彙總 ──
  let best = {}
  const ok = trials.filter((tr) => !tr.flag)
  const pick = (key) => (ok.length ? ok : trials).reduce((b, tr) => (tr[key] != null && (b == null || tr[key] > b[key]) ? tr : b), null)
  if (test === 'cmj' || test === 'sj') best = pick('height_cm') ?? {}
  else if (test === 'dj') best = pick('rsi') ?? {}
  else if (test === 'sts') best = pick('con_peak_v') ?? {}
  else if (trials.length) {
    const fast = Math.max(...trials.map((tr) => tr.con_mean_v ?? 0))
    trials.forEach((tr) => { tr.loss_pct = r2(fast ? ((fast - tr.con_mean_v) / fast) * 100 : null, 1) })
    const last = trials.at(-1)
    best = { reps: trials.length, best_v: r2(fast), last_v: last.con_mean_v, vloss_pct: last.loss_pct, total_s: r2(last._t97 - trials[0]._t3, 1) }
  }
  let front = null
  if (view === 'front' && trials.length) front = frontAnalysis({ frames, t, comX: xPx, fps, scale }, test, trials)
  trials.forEach((tr) => { for (const k2 of Object.keys(tr)) if (k2.startsWith('_')) delete tr[k2] })
  const bestClean = Object.fromEntries(Object.entries(best).filter(([k2]) => !['t', 'flight_s', 'flag', 't_end'].includes(k2) && !k2.startsWith('_') && !(k2 in FRONT_METRIC)))
  if (front) Object.assign(bestClean, front)
  if (!trials.length) warnings.push(TESTS[test]?.jump ? '找不到完整的起跳與落地：請確認腳底全程入鏡、鏡頭固定。' : '找不到起立／登階動作：請確認全身入鏡、鏡頭固定。')
  return {
    trials, best: bestClean,
    info: { flight_checks: flightsRaw.map((f) => ({ t: r2(f.t0, 2), foot_cm: r2(f.footUp, 1), com_cm: r2(f.comUp, 1), g: r2(f.gv * k * k, 1) })), cm_per_px: r2(scale, 4), k, k_est: r2(kEst, 2), g_est: gVideo && TESTS[test]?.jump ? r2(gVideo * k * k, 2) : null, fps, warnings },
  }
}

/** 跟前 5 次的中位數比（rows：同一項檢測、舊到新；排除 currentId） */
export function vsBaseline(rows, test, value, currentId = null, key = TESTS[test].main) {
  const prev = rows.filter((r) => r.id !== currentId && r.best?.[key] != null).slice(-5).map((r) => r.best[key])
  if (!prev.length || value == null) return null
  const base = median(prev)
  return { base: r2(base), n: prev.length, diff: r2(value - base), pct: base ? r2(((value - base) / Math.abs(base)) * 100, 1) : null }
}

/** EUR＝同一天 CMJ 最高 ÷ SJ 最高 */
export function eurOf(rows, day) {
  const top = (test) => Math.max(...rows.filter((r) => r.test === test && r.tested_on === day).map((r) => r.best?.height_cm ?? -1))
  const c = top('cmj'), s = top('sj')
  return c > 0 && s > 0 ? r2(c / s) : null
}

export const fmtVal = (v, key) => (v == null ? '—' : `${v}${METRIC[key]?.unit ? ` ${METRIC[key].unit}` : ''}`)
