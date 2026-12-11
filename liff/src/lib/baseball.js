// 棒球員身體檢測：欄位定義、衍生數值、常模百分位、雷達圖六個面向
// 百分位＝假設常態分布，z ＝（實測 − 常模平均）÷ SD 換算（原文沒給百分位表，這是近似）。
// 百分位只代表「在職棒常模族群中的位置」，不代表好壞，也不是診斷。
import { HIP_METHODS, normFor, POSITIONS, SHOULDER_REFS, SOURCES } from './baseballNorms'

export const DOMAINS = [
  ['body', '體組成'],
  ['flex', '柔軟度'],
  ['strength', '肌力'],
  ['power', '爆發力'],
  ['sym', '身體對稱性'],
  ['rom', '關節活動度'],
]

// 手填欄位：合理範圍（資料庫 check 也一樣，改這裡要一起改 migration）
export const INPUTS = {
  weight_kg: { label: '體重', unit: 'kg', min: 30, max: 250, step: 0.1 },
  fat_pct: { label: '體脂率', unit: '%', min: 2, max: 60, step: 0.1 },
  muscle_kg: { label: '骨骼肌', unit: 'kg', min: 10, max: 80, step: 0.1 },
  sit_reach_cm: { label: '坐姿體前彎', unit: 'cm', min: -40, max: 60, step: 0.5 },
  grip_r: { label: '握力 右手', unit: 'kg', min: 1, max: 150, step: 0.1 },
  grip_l: { label: '握力 左手', unit: 'kg', min: 1, max: 150, step: 0.1 },
  str_ir_t: { label: '肩內旋肌力 投球側', unit: 'N', min: 10, max: 800, step: 1 },
  str_ir_n: { label: '肩內旋肌力 非投球側', unit: 'N', min: 10, max: 800, step: 1 },
  str_er_t: { label: '肩外旋肌力 投球側', unit: 'N', min: 10, max: 800, step: 1 },
  str_er_n: { label: '肩外旋肌力 非投球側', unit: 'N', min: 10, max: 800, step: 1 },
  nhe_r: { label: '北歐挺身 右腳', unit: 'N', min: 50, max: 1200, step: 1 },
  nhe_l: { label: '北歐挺身 左腳', unit: 'N', min: 50, max: 1200, step: 1 },
  cmj_cm: { label: 'CMJ 跳高', unit: 'cm', min: 5, max: 120, step: 0.1 },
  mb_kg: { label: '藥球重量', unit: 'kg', min: 0.5, max: 20, step: 0.5 },
  mb_r: { label: '藥球側拋 右側發力', unit: 'm', min: 0.5, max: 40, step: 0.1 },
  mb_l: { label: '藥球側拋 左側發力', unit: 'm', min: 0.5, max: 40, step: 0.1 },
  sh_er_t: { label: '肩外旋 投球側', unit: '°', min: 30, max: 200, step: 1 },
  sh_er_n: { label: '肩外旋 非投球側', unit: '°', min: 30, max: 200, step: 1 },
  sh_ir_t: { label: '肩內旋 投球側', unit: '°', min: 0, max: 120, step: 1 },
  sh_ir_n: { label: '肩內旋 非投球側', unit: '°', min: 0, max: 120, step: 1 },
  hip_ir_r: { label: '髖內旋 右', unit: '°', min: 0, max: 90, step: 1 },
  hip_ir_l: { label: '髖內旋 左', unit: '°', min: 0, max: 90, step: 1 },
  hip_er_r: { label: '髖外旋 右', unit: '°', min: 0, max: 90, step: 1 },
  hip_er_l: { label: '髖外旋 左', unit: '°', min: 0, max: 90, step: 1 },
}
export const INPUT_KEYS = Object.keys(INPUTS)

// 報告上的項目（含自動算的）；radar:false＝只列表不進雷達圖（方向不明或是重複計算）
export const ITEMS = [
  { key: 'weight_kg', domain: 'body' },
  { key: 'fat_pct', domain: 'body' },
  { key: 'muscle_kg', domain: 'body' },
  { key: 'sit_reach_cm', domain: 'flex' },
  { key: 'grip_r', domain: 'strength' },
  { key: 'grip_l', domain: 'strength' },
  { key: 'ir_nkg_t', domain: 'strength', label: '肩內旋肌力 投球側', unit: 'N/kg', dp: 2 },
  { key: 'ir_nkg_n', domain: 'strength', label: '肩內旋肌力 非投球側', unit: 'N/kg', dp: 2 },
  { key: 'er_nkg_t', domain: 'strength', label: '肩外旋肌力 投球側', unit: 'N/kg', dp: 2 },
  { key: 'er_nkg_n', domain: 'strength', label: '肩外旋肌力 非投球側', unit: 'N/kg', dp: 2 },
  { key: 'er_ir_t', domain: 'strength', label: '外旋／內旋比 投球側', unit: '', dp: 2, radar: false },
  { key: 'er_ir_n', domain: 'strength', label: '外旋／內旋比 非投球側', unit: '', dp: 2, radar: false },
  { key: 'nhe_r', domain: 'strength' },
  { key: 'nhe_l', domain: 'strength' },
  { key: 'cmj_cm', domain: 'power' },
  { key: 'mb_r', domain: 'power' },
  { key: 'mb_l', domain: 'power' },
  { key: 'sh_er_t', domain: 'rom' },
  { key: 'sh_er_n', domain: 'rom' },
  { key: 'sh_ir_t', domain: 'rom' },
  { key: 'sh_ir_n', domain: 'rom' },
  { key: 'sh_trm_t', domain: 'rom', label: '肩總旋轉 投球側', unit: '°', radar: false },
  { key: 'sh_trm_n', domain: 'rom', label: '肩總旋轉 非投球側', unit: '°', radar: false },
  { key: 'hip_ir_r', domain: 'rom' },
  { key: 'hip_er_r', domain: 'rom' },
  { key: 'hip_arc_r', domain: 'rom', label: '髖旋轉總和 右', unit: '°', radar: false },
  { key: 'hip_ir_l', domain: 'rom' },
  { key: 'hip_er_l', domain: 'rom' },
  { key: 'hip_arc_l', domain: 'rom', label: '髖旋轉總和 左', unit: '°', radar: false },
].map((it) => ({ radar: true, dp: 1, ...INPUTS[it.key], ...it }))

// 左右對稱指數（LSI＝較小 ÷ 較大 × 100，100＝完全對稱）；Claude 暫定的換算，待 James 確認
export const LSI_PAIRS = [
  { key: 'grip', label: '握力', a: 'grip_r', b: 'grip_l' },
  { key: 'sh_ir_str', label: '肩內旋肌力', a: 'str_ir_t', b: 'str_ir_n' },
  { key: 'sh_er_str', label: '肩外旋肌力', a: 'str_er_t', b: 'str_er_n' },
  { key: 'hip_arc', label: '髖旋轉總和', a: 'hip_arc_r', b: 'hip_arc_l' },
  { key: 'nhe', label: '北歐挺身', a: 'nhe_r', b: 'nhe_l' },
  { key: 'mb', label: '藥球側拋', a: 'mb_r', b: 'mb_l' },
]

const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v))
const round = (v, dp = 1) => (v == null ? null : Math.round(v * 10 ** dp) / 10 ** dp)
const sum = (a, b) => (a == null || b == null ? null : a + b)

/** 手填＋自動算的全部數值 */
export function deriveValues(row) {
  const v = Object.fromEntries(INPUT_KEYS.map((k) => [k, num(row?.[k])]))
  const w = v.weight_kg
  const perKg = (x) => (x == null || !(w > 0) ? null : round(x / w, 2))
  v.sh_trm_t = sum(v.sh_er_t, v.sh_ir_t)
  v.sh_trm_n = sum(v.sh_er_n, v.sh_ir_n)
  v.hip_arc_r = sum(v.hip_ir_r, v.hip_er_r)
  v.hip_arc_l = sum(v.hip_ir_l, v.hip_er_l)
  v.ir_nkg_t = perKg(v.str_ir_t)
  v.ir_nkg_n = perKg(v.str_ir_n)
  v.er_nkg_t = perKg(v.str_er_t)
  v.er_nkg_n = perKg(v.str_er_n)
  v.er_ir_t = v.str_er_t != null && v.str_ir_t > 0 ? round(v.str_er_t / v.str_ir_t, 2) : null
  v.er_ir_n = v.str_er_n != null && v.str_ir_n > 0 ? round(v.str_er_n / v.str_ir_n, 2) : null
  return v
}

/** 標準常態累積分布（Abramowitz & Stegun 26.2.17，誤差 < 7.5e-8） */
export function normCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2)
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return z >= 0 ? 1 - p : p
}

/** 百分位 1–99（有 SD 才算） */
export function percentile(value, norm) {
  if (value == null || !norm || !(norm.sd > 0)) return null
  const z = (value - norm.mean) / norm.sd
  return Math.min(99, Math.max(1, Math.round(normCdf(z) * 100)))
}

export const lsi = (a, b) => (a == null || b == null || !(a > 0) || !(b > 0) ? null : round((Math.min(a, b) / Math.max(a, b)) * 100, 1))

const mean = (xs) => (xs.length ? round(xs.reduce((s, x) => s + x, 0) / xs.length, 0) : null)

/** 完整報告：每項數值＋常模＋百分位、對稱、六面向分數 */
export function buildReport(row) {
  const ctx = { position: row?.position, throw_hand: row?.throw_hand, hip_method: row?.hip_method }
  const v = deriveValues(row)
  const items = ITEMS.map((it) => {
    const value = v[it.key]
    const norm = normFor(it.key, ctx)
    const z = value != null && norm?.sd > 0 ? round((value - norm.mean) / norm.sd, 2) : null
    return { ...it, value: round(value, it.dp), norm, z, pct: percentile(value, norm) }
  })
  const lsiRows = LSI_PAIRS.map((p) => ({ ...p, va: v[p.a], vb: v[p.b], lsi: lsi(v[p.a], v[p.b]) }))
  const refVals = {
    trm_diff: v.sh_trm_n != null && v.sh_trm_t != null ? v.sh_trm_n - v.sh_trm_t : null,
    er_gain: v.sh_er_t != null && v.sh_er_n != null ? v.sh_er_t - v.sh_er_n : null,
    gird: v.sh_ir_n != null && v.sh_ir_t != null ? v.sh_ir_n - v.sh_ir_t : null,
  }
  const shoulderRefs = SHOULDER_REFS.map((r) => ({ ...r, value: refVals[r.key], hit: refVals[r.key] == null ? null : r.test(refVals[r.key]) }))
  const domains = DOMAINS.map(([key, label]) => {
    if (key === 'sym') {
      const xs = lsiRows.map((r) => r.lsi).filter((x) => x != null)
      return { key, label, score: mean(xs), n: xs.length, kind: 'lsi' }
    }
    const xs = items.filter((i) => i.domain === key && i.radar && i.pct != null).map((i) => i.pct)
    return { key, label, score: mean(xs), n: xs.length, kind: 'pct' }
  })
  const used = new Set(items.filter((i) => i.value != null && i.norm).map((i) => i.norm.src))
  shoulderRefs.forEach((r) => { if (r.value != null) [r.src, ...(r.also ?? [])].forEach((s) => used.add(s)) })
  return { values: v, items, lsiRows, shoulderRefs, domains, sources: [...used].map((k) => ({ key: k, ...SOURCES[k] })) }
}

/** 存檔前檢查；回傳錯誤訊息或 null */
export function validate(row) {
  if (!row.tested_on) return '請填檢測日期'
  if (!row.position) return '請選守備位置'
  if (!row.throw_hand) return '請選投球手'
  for (const [k, d] of Object.entries(INPUTS)) {
    const x = num(row[k])
    if (row[k] !== '' && row[k] != null && x == null) return `${d.label} 不是數字`
    if (x != null && (x < d.min || x > d.max)) return `${d.label} 要在 ${d.min}～${d.max} ${d.unit}`
  }
  if (!INPUT_KEYS.some((k) => num(row[k]) != null)) return '至少填一個數值'
  const anyHip = ['hip_ir_r', 'hip_ir_l', 'hip_er_r', 'hip_er_l'].some((k) => num(row[k]) != null)
  if (anyHip && !row.hip_method) return '有填髖關節，請選量法'
  return null
}

/** 存資料庫用：空字串→null */
export function cleanRow(row) {
  const out = { tested_on: row.tested_on, position: row.position, throw_hand: row.throw_hand, hip_method: row.hip_method || null, note: row.note?.trim() || null }
  INPUT_KEYS.forEach((k) => { out[k] = num(row[k]) })
  return out
}

/** 「投手｜右投｜髖：仰臥 髖膝屈 90°」 */
export function baseballHeader(row) {
  return [POSITIONS[row.position], row.throw_hand && `${row.throw_hand === 'L' ? '左' : '右'}投`, row.hip_method && `髖：${HIP_METHODS[row.hip_method]}`].filter(Boolean).join('｜')
}
