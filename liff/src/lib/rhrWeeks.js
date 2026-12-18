// 安靜心跳「週」檢視：每週平均 ± 標準差，以及給客戶看的描述性文字（不是診斷）
// 一週＝星期一～星期日。滿 MIN_DAYS 天才算平均（Quer 2020 計算每週起伏時也要求至少 4 筆）。
import { addDays } from './homework'

export const MIN_DAYS = 4
/** 參考分界（bpm）。Quer 2020：個人「每日」安靜心跳標準差平均 3.03。
 *  借用為週平均差距的參考值，文獻沒有直接給週平均的判斷標準（2026-12-18 James 同意）。 */
export const DIFF_REF = 3
/** 工程設定（非文獻值）：本週標準差 ≥ 之前各週中位數的 1.5 倍且 ≥ 3 bpm，才提示「起伏比較大」；之前至少要有 3 週 */
export const SD_RATIO = 1.5
export const SD_MIN_WEEKS = 3

export const RHR_SOURCES = [
  { key: 'quer', text: 'Quer 等（2020），PLOS ONE：92,457 位穿戴裝置使用者的每日安靜心跳', doi: '10.1371/journal.pone.0227709' },
  { key: 'bosquet', text: 'Bosquet 等（2008），Br J Sports Med：訓練加量與心率的統合分析（競技運動員）', doi: '10.1136/bjsm.2007.042200' },
  { key: 'struven', text: 'Strüven 等（2025），Nutrients：飲酒與夜間安靜心跳（40 位健康成人）', doi: '10.3390/nu17091470' },
  { key: 'reimers', text: 'Reimers 等（2018），J Clin Med：運動對安靜心跳影響的統合分析', doi: '10.3390/jcm7120503' },
]

const r1 = (x) => Math.round(x * 10) / 10

/** 那天所屬週的星期一 */
export function weekStart(day) {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay()
  return addDays(day, -((dow + 6) % 7))
}

/** 樣本標準差（n − 1） */
export function meanSd(xs) {
  if (!xs.length) return { mean: null, sd: null }
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length
  const sd = xs.length < 2 ? null : Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1))
  return { mean, sd }
}

/**
 * rows: [{ measured_on, bpm }] → 舊到新、週與週連續（中間沒填的週 n = 0），最多 limit 週，最後一週是本週
 * [{ start, end, n, mean, sd, ok, current }]；ok = false 時 mean／sd 為 null
 */
export function weeklyRhr(rows, today, limit = 12) {
  const past = (rows ?? []).filter((r) => r.measured_on <= today)
  if (!past.length) return []
  const by = new Map()
  for (const r of past) {
    const k = weekStart(r.measured_on)
    by.set(k, [...(by.get(k) ?? []), Number(r.bpm)])
  }
  const cur = weekStart(today)
  const first = [...by.keys()].sort()[0]
  const out = []
  for (let k = cur; k >= first && out.length < limit; k = addDays(k, -7)) {
    const xs = by.get(k) ?? []
    const ok = xs.length >= MIN_DAYS
    const { mean, sd } = meanSd(xs)
    out.unshift({ start: k, end: addDays(k, 6), n: xs.length, mean: ok ? r1(mean) : null, sd: ok ? r1(sd) : null, ok, current: k === cur })
  }
  while (out.length && out[0].n === 0) out.shift()
  return out
}

/**
 * 拿最近一個資料足夠的週，跟它的前一週比。
 * 回傳 null（沒有任何足夠的週）或 { week, prev, diff, kind: 'same'|'up'|'down'|'noprev', wide }
 */
export function compareWeeks(weeks) {
  const i = weeks.findLastIndex((w) => w.ok)
  if (i < 0) return null
  const week = weeks[i]
  const prev = weeks[i - 1]?.ok ? weeks[i - 1] : null
  const diff = prev ? r1(week.mean - prev.mean) : null
  const kind = diff == null ? 'noprev' : Math.abs(diff) < DIFF_REF ? 'same' : diff > 0 ? 'up' : 'down'
  const before = weeks.slice(0, i).filter((w) => w.ok).map((w) => w.sd).sort((a, b) => a - b)
  const m = before.length >> 1
  const med = before.length % 2 ? before[m] : (before[m - 1] + before[m]) / 2
  const wide = before.length >= SD_MIN_WEEKS && week.sd >= DIFF_REF && week.sd >= med * SD_RATIO
  return { week, prev, diff, kind, wide }
}

export const RHR_TEXT = {
  same: '跟前一週差不多，在一般人的日常起伏範圍內。大型穿戴裝置研究裡，每個人每天的安靜心跳本來就會上下變動，標準差平均約 3 下。',
  up: '比前一週高一些。可能跟最近訓練量增加、睡不好、喝酒或壓力有關。研究發現，運動員短期加量訓練後，安靜心跳會上升，但單看心跳不夠準，要搭配疲勞、睡眠和痠痛一起看。上課時跟教練說一聲。',
  down: '比前一週低一些。規律運動的人，安靜心跳常會慢慢下降。統合分析裡，有運動的人比沒運動的人平均多降約 3 下，耐力訓練和瑜珈最明顯。單週下降也可能只是正常起伏，可以再觀察幾週。',
  noprev: '前一週的紀錄不到 4 天，還不能比較。每週記錄 4 天以上，就看得到每週的變化。',
  wide: '這週每天的數字起伏比你平常大，可以回想一下睡眠、作息或量測時間是不是比較不固定。',
}
