// 正面拍的左右不對稱（膝內夾 FPPA、骨盆傾斜、軀幹側傾、質心左右偏移、左右腳時間差）＋ 單腳站
// 2D 額狀面角度：適合篩檢與同一人追蹤，不等於 3D 膝外翻（見 docs/single_leg_stance_asymmetry_literature.md）
import { angle, median } from './motion'

const r2 = (v, d = 1) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d)
const DEG = 180 / Math.PI

/** 人體左側在畫面上的方向（+1＝畫面右邊）；正面拍時人的左邊通常在畫面右邊 */
export const leftDir = (p) => (p[23].x > p[24].x ? 1 : -1)

/** 膝額狀面投影角：＋＝膝往內（外翻／內夾）、－＝往外；s：0 左 1 右 */
export function fppa(p, s) {
  const H = p[23 + s], K = p[25 + s], A = p[27 + s]
  const a = angle(H, K, A)
  if (a == null || A.y === H.y) return null
  const lineX = H.x + ((A.x - H.x) * (K.y - H.y)) / (A.y - H.y)
  const medial = s === 0 ? -leftDir(p) : leftDir(p) // 左腳的內側＝往人的右邊
  return Math.sign((K.x - lineX) * medial || 1) * (180 - a)
}
/** 骨盆傾斜：＋＝左邊比較高 */
export const pelvis = (p) => Math.atan2(p[24].y - p[23].y, Math.abs(p[23].x - p[24].x)) * DEG
/** 軀幹側傾（肩中點相對髖中點）：＋＝往人的左邊 */
export function trunk(p) {
  const sx = (p[11].x + p[12].x) / 2, sy = (p[11].y + p[12].y) / 2, hx = (p[23].x + p[24].x) / 2, hy = (p[23].y + p[24].y) / 2
  return Math.atan2((sx - hx) * leftDir(p), hy - sy) * DEG
}
export const footY = (p, s) => Math.max(p[29 + s].y, p[31 + s].y)

const smooth = (a, w) => a.map((_, i) => {
  let s = 0, n = 0
  for (let j = Math.max(0, i - w); j <= Math.min(a.length - 1, i + w); j++) if (a[j] != null) { s += a[j]; n++ }
  return n ? s / n : null
})
const range = (a, i0, i1) => a.slice(Math.max(0, i0), Math.min(a.length, i1 + 1)).filter((v) => v != null)
const maxOf = (a, i0, i1) => { const r = range(a, i0, i1); return r.length ? Math.max(...r) : null }
const peakSigned = (a, i0, i1) => range(a, i0, i1).reduce((b, v) => (b == null || Math.abs(v) > Math.abs(b) ? v : b), null)
const quantile = (a, q) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))] : null }

/** 每一格的正面訊號（ctx 來自 analyzeTest） */
function signals(ctx) {
  const { frames, comX, fps, scale } = ctx
  const w = Math.max(1, Math.round(0.03 * fps))
  const on = (fn) => smooth(frames.map((f) => (f.lm ? fn(f.lm) : null)), w)
  return {
    fL: on((p) => fppa(p, 0)), fR: on((p) => fppa(p, 1)), pel: on(pelvis), tr: on(trunk),
    shift: smooth(frames.map((f, i) => (f.lm && comX[i] != null ? (comX[i] - (f.lm[27].x + f.lm[28].x) / 2) * leftDir(f.lm) * scale : null)), w),
    footL: frames.map((f) => (f.lm ? footY(f.lm, 0) : null)), footR: frames.map((f) => (f.lm ? footY(f.lm, 1) : null)),
  }
}

/** 某一腳在 [i0, i1] 之間第一次「離地」或「著地」的時間（真實秒） */
function footEvent(foot, floorPx, thrPx, t, i0, i1, toAir) {
  for (let i = Math.max(1, i0); i <= Math.min(foot.length - 1, i1); i++) {
    const a = floorPx - foot[i - 1] > thrPx, b = floorPx - foot[i] > thrPx
    if (toAir ? !a && b : a && !b) return t[i]
  }
  return null
}

export const FRONT_KEYS = {
  jump: ['fppa_diff_land', 'fppa_l_land', 'fppa_r_land', 'fppa_l_push', 'fppa_r_push', 'pelvis_land', 'trunk_land', 'shift_low', 'shift_land', 'to_diff_ms', 'land_diff_ms'],
  jumpTrial: ['fppa_l_land', 'fppa_r_land', 'pelvis_land', 'trunk_land', 'shift_land', 'land_diff_ms'],
  sts: ['trunk_max', 'shift_max', 'pelvis_max', 'fppa_l', 'fppa_r', 'fppa_diff'],
  stsRep: ['trunk_max', 'shift_max', 'pelvis_max', 'fppa_l', 'fppa_r', 'fppa_diff', 'trunk_drift', 'shift_drift'],
  stsTrial: ['trunk_max', 'shift_max', 'pelvis_max', 'fppa_l', 'fppa_r'],
  stepup: ['fppa_diff', 'fppa_lead_l', 'fppa_lead_r', 'pdrop_lead_l', 'pdrop_lead_r', 'trunk_lead_l', 'trunk_lead_r', 'n_lead_l', 'n_lead_r'],
  stepupTrial: ['lead', 'fppa_stance', 'pdrop', 'trunk_stance'],
}

export const FRONT_METRIC = {
  fppa_l_push: { label: '左膝內夾（推蹬）', unit: '度' }, fppa_r_push: { label: '右膝內夾（推蹬）', unit: '度' },
  fppa_l_land: { label: '左膝內夾（落地）', unit: '度' }, fppa_r_land: { label: '右膝內夾（落地）', unit: '度' },
  fppa_diff_land: { label: '左右膝內夾差（落地，左−右）', unit: '度' },
  pelvis_land: { label: '骨盆傾斜（落地，＋左高）', unit: '度' }, trunk_land: { label: '軀幹側傾（落地，＋向左）', unit: '度' },
  shift_low: { label: '質心左右偏移（最低點，＋偏左）', unit: 'cm' }, shift_land: { label: '質心左右偏移（落地，＋偏左）', unit: 'cm' },
  to_diff_ms: { label: '起跳左右腳時間差（＋右腳晚）', unit: 'ms' }, land_diff_ms: { label: '落地左右腳時間差（＋右腳晚）', unit: 'ms' },
  trunk_max: { label: '軀幹側傾（＋向左）', unit: '度' }, shift_max: { label: '質心左右偏移（＋偏左）', unit: 'cm' },
  pelvis_max: { label: '骨盆傾斜（＋左高）', unit: '度' },
  fppa_l: { label: '左膝內夾', unit: '度' }, fppa_r: { label: '右膝內夾', unit: '度' }, fppa_diff: { label: '左右膝內夾差（左−右）', unit: '度' },
  trunk_drift: { label: '軀幹側傾變化（最後−第一下）', unit: '度' }, shift_drift: { label: '質心偏移變化（最後−第一下）', unit: 'cm' },
  lead: { label: '上台腳', unit: '' }, fppa_stance: { label: '支撐腳膝內夾', unit: '度' },
  pdrop: { label: '對側骨盆下掉', unit: '度' }, trunk_stance: { label: '軀幹往支撐腳傾', unit: '度' },
  fppa_lead_l: { label: '左腳上台：左膝內夾', unit: '度' }, fppa_lead_r: { label: '右腳上台：右膝內夾', unit: '度' },
  pdrop_lead_l: { label: '左腳上台：右側骨盆下掉', unit: '度' }, pdrop_lead_r: { label: '右腳上台：左側骨盆下掉', unit: '度' },
  trunk_lead_l: { label: '左腳上台：軀幹往左傾', unit: '度' }, trunk_lead_r: { label: '右腳上台：軀幹往右傾', unit: '度' },
  n_lead_l: { label: '左腳上台次數', unit: '下' }, n_lead_r: { label: '右腳上台次數', unit: '下' },
}

const medKey = (rows, k) => r2(median(rows.map((r) => r[k]).filter((v) => v != null && typeof v === 'number')))

/**
 * 在已切好的每一跳／每一下加上正面指標；回傳正面彙總
 * trials 需帶內部索引：跳躍 _iw0 _iLow _iTo _iLand _iEnd；起立／登階 _i0 _i1
 */
export function frontAnalysis(ctx, test, trials) {
  const S = signals(ctx)
  const { t, scale } = ctx
  const sec = (s) => Math.round(s * ctx.fps)
  const thr = 2 / scale
  const floorL = median(S.footL.filter((v) => v != null && v >= quantile(S.footL, 0.95) - 3 / scale))
  const floorR = median(S.footR.filter((v) => v != null && v >= quantile(S.footR, 0.95) - 3 / scale))
  const ms = (a, b) => (a != null && b != null ? r2((b - a) * 1000, 0) : null)

  if (test === 'cmj' || test === 'sj' || test === 'dj') {
    for (const tr of trials) {
      const { _iw0: w0, _iLow: lo, _iTo: to, _iLand: ld, _iEnd: end } = tr
      Object.assign(tr, {
        fppa_l_push: r2(maxOf(S.fL, w0, to)), fppa_r_push: r2(maxOf(S.fR, w0, to)),
        fppa_l_land: r2(maxOf(S.fL, ld, end)), fppa_r_land: r2(maxOf(S.fR, ld, end)),
        pelvis_land: r2(peakSigned(S.pel, ld, end)), trunk_land: r2(peakSigned(S.tr, ld, end)),
        shift_low: r2(S.shift[lo]), shift_land: r2(peakSigned(S.shift, ld, end)),
        to_diff_ms: ms(footEvent(S.footL, floorL, thr, t, to - sec(0.2), to + sec(0.2), true), footEvent(S.footR, floorR, thr, t, to - sec(0.2), to + sec(0.2), true)),
        land_diff_ms: ms(footEvent(S.footL, floorL, thr, t, ld - sec(0.2), ld + sec(0.2), false), footEvent(S.footR, floorR, thr, t, ld - sec(0.2), ld + sec(0.2), false)),
      })
      tr.fppa_diff_land = tr.fppa_l_land != null && tr.fppa_r_land != null ? r2(tr.fppa_l_land - tr.fppa_r_land) : null
    }
    const ok = trials.filter((x) => !x.flag)
    const use = ok.length ? ok : trials
    return Object.fromEntries(FRONT_KEYS.jump.map((k) => [k, medKey(use, k)]))
  }

  if (test === 'stepup') {
    for (const tr of trials) {
      const { _i0: a, _i1: b } = tr
      const p = ctx.frames[b]?.lm
      if (!p) continue
      const s = footY(p, 0) < footY(p, 1) ? 0 : 1 // 腳比較高的那隻在台上
      const toStance = s === 0 ? 1 : -1 // 訊號＋＝往人的左邊／左邊高
      Object.assign(tr, {
        lead: s === 0 ? '左' : '右',
        fppa_stance: r2(maxOf(s === 0 ? S.fL : S.fR, a, b)),
        pdrop: r2(maxOf(S.pel.map((v) => (v == null ? null : v * toStance)), a, b)),
        trunk_stance: r2(maxOf(S.tr.map((v) => (v == null ? null : v * toStance)), a, b)),
      })
    }
    const L = trials.filter((x) => x.lead === '左'), R = trials.filter((x) => x.lead === '右')
    const out = {
      fppa_lead_l: medKey(L, 'fppa_stance'), fppa_lead_r: medKey(R, 'fppa_stance'),
      pdrop_lead_l: medKey(L, 'pdrop'), pdrop_lead_r: medKey(R, 'pdrop'),
      trunk_lead_l: medKey(L, 'trunk_stance'), trunk_lead_r: medKey(R, 'trunk_stance'),
      n_lead_l: L.length, n_lead_r: R.length,
    }
    out.fppa_diff = out.fppa_lead_l != null && out.fppa_lead_r != null ? r2(out.fppa_lead_l - out.fppa_lead_r) : null
    return out
  }

  // 坐到站（單次／連續）
  for (const tr of trials) {
    const { _i0: a, _i1: b } = tr
    Object.assign(tr, {
      trunk_max: r2(peakSigned(S.tr, a, b)), shift_max: r2(peakSigned(S.shift, a, b)), pelvis_max: r2(peakSigned(S.pel, a, b)),
      fppa_l: r2(maxOf(S.fL, a, b)), fppa_r: r2(maxOf(S.fR, a, b)),
    })
    tr.fppa_diff = tr.fppa_l != null && tr.fppa_r != null ? r2(tr.fppa_l - tr.fppa_r) : null
  }
  const out = Object.fromEntries(FRONT_KEYS.stsRep.slice(0, 6).map((k) => [k, medKey(trials, k)]))
  if (test === 'sts_rep' && trials.length >= 2) {
    const f = trials[0], l = trials.at(-1)
    out.trunk_drift = f.trunk_max != null && l.trunk_max != null ? r2(Math.abs(l.trunk_max) - Math.abs(f.trunk_max)) : null
    out.shift_drift = f.shift_max != null && l.shift_max != null ? r2(Math.abs(l.shift_max) - Math.abs(f.shift_max)) : null
  }
  return out
}

// ── 單腳站 ──
export const SLS_KEYS = ['hold_s', 'sway_range_cm', 'sway_rms_cm', 'sway_v', 'path_cm', 'v_0_10', 'v_10_20', 'v_20_30']
export const SLS_METRIC = {
  hold_s: { label: '維持秒數', unit: '秒' },
  sway_range_cm: { label: '質心晃動範圍', unit: 'cm' }, sway_rms_cm: { label: '質心晃動 RMS', unit: 'cm' },
  sway_v: { label: '平均晃動速度', unit: 'cm/s' }, path_cm: { label: '晃動軌跡長度', unit: 'cm' },
  v_0_10: { label: '晃動速度 0–10 秒', unit: 'cm/s' }, v_10_20: { label: '晃動速度 10–20 秒', unit: 'cm/s' }, v_20_30: { label: '晃動速度 20–30 秒', unit: 'cm/s' },
}

/**
 * 單腳站：抬起的腳離地 > 3 cm 開始計時；抬起的腳碰地、支撐腳移動（> 5 cm）或到達目標秒數就停
 * 晃動＝質心水平位置（正拍＝左右、側拍＝前後），只適合同一人前後、左右腳比較
 */
export function analyzeSls(ctx, { leg = 'L', target = 30 } = {}) {
  const { frames, t, comX, scale, fps } = ctx
  const s = leg === 'L' ? 0 : 1, o = 1 - s
  const lift = frames.map((f) => (f.lm ? footY(f.lm, o) : null))
  const stand = frames.map((f) => (f.lm ? { x: f.lm[27 + s].x, y: footY(f.lm, s) } : null))
  const floorO = quantile(lift, 0.95)
  const up = lift.map((v) => v != null && (floorO - v) * scale > 3)
  const minRun = Math.max(2, Math.round(0.3 * fps))
  let st = -1
  for (let i = 0; i + minRun <= up.length; i++) if (up.slice(i, i + minRun).every(Boolean)) { st = i; break }
  if (st < 0) return { trials: [], best: {}, info: { warnings: ['找不到抬腳的動作：請確認選對支撐腳，雙腳都要入鏡，開始前先雙腳站好。'] } }
  const base = stand.slice(st, st + minRun).filter(Boolean)
  const bx = median(base.map((b) => b.x)), by = median(base.map((b) => b.y))
  const tdRun = Math.max(2, Math.round(0.1 * fps))
  let end = frames.length - 1, reason = '影片結束'
  for (let i = st + 1; i < frames.length; i++) {
    if (t[i] - t[st] >= target) { end = i; reason = '完成'; break }
    if (i + tdRun <= up.length && up.slice(i, i + tdRun).every((u) => !u)) { end = i; reason = '抬起的腳碰地'; break }
    const b = stand[i]
    if (b && (Math.abs(b.x - bx) * scale > 5 || (by - b.y) * scale > 3)) { end = i; reason = '支撐腳移動'; break }
  }
  const hold = Math.min(target, t[end] - t[st])
  const w = Math.max(1, Math.round(0.05 * fps))
  const x = smooth(comX.map((v) => (v == null ? null : v * scale)), w)
  const i0 = Math.min(end, st + Math.round(0.3 * fps))
  const seg = x.slice(i0, end + 1).filter((v) => v != null)
  const mean = seg.reduce((a, b) => a + b, 0) / (seg.length || 1)
  const pathBetween = (a, b) => { let p = 0; for (let i = a + 1; i <= b; i++) if (x[i] != null && x[i - 1] != null) p += Math.abs(x[i] - x[i - 1]); return p }
  const vWin = (s0, s1) => {
    const a = t.findIndex((tt) => tt >= t[st] + s0), b = t.findIndex((tt) => tt >= t[st] + s1)
    if (a < 0 || b < 0 || b > end) return null
    return r2(pathBetween(Math.max(a, i0), b) / (t[b] - t[Math.max(a, i0)]), 2)
  }
  const path = pathBetween(i0, end)
  const dur = t[end] - t[i0]
  const best = {
    hold_s: r2(hold, 1),
    sway_range_cm: seg.length ? r2(Math.max(...seg) - Math.min(...seg)) : null,
    sway_rms_cm: seg.length ? r2(Math.sqrt(seg.reduce((a, b) => a + (b - mean) ** 2, 0) / seg.length), 2) : null,
    sway_v: dur > 0 ? r2(path / dur, 2) : null, path_cm: r2(path),
    v_0_10: vWin(0, 10), v_10_20: vWin(10, 20), v_20_30: vWin(20, 30),
  }
  return { trials: [{ t: r2(frames[st].t, 2), ...best, reason }], best: { ...best, reason }, info: { warnings: hold < target ? [`第 ${r2(hold, 1)} 秒停止：${reason}`] : [] } }
}
