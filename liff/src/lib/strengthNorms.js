// 最大肌力常模（相對肌力 = 1RM ÷ 體重）。只放有原始出處的數字，沒有就不畫。
// 槓鈴臥推：The Cooper Institute, Physical Fitness Assessments and Norms for Adults and Law Enforcement
//   （ACE「1-RM Bench-Press Assessment Protocol」重印表格，美國一般成人）。百分位 5／20／40／60／80／95。

const AGES = [[0, 19], [20, 29], [30, 39], [40, 49], [50, 59], [60, 200]]
export const PCTS = [5, 20, 40, 60, 80, 95]
/** 每個年齡層一列：P5, P20, P40, P60, P80, P95（原表由 Superior 到 Very poor，這裡反過來由低到高） */
const COOPER_BENCH = {
  male: [
    [0.76, 0.89, 1.06, 1.19, 1.34, 1.76],
    [0.72, 0.88, 0.99, 1.14, 1.32, 1.63],
    [0.65, 0.78, 0.88, 0.98, 1.12, 1.35],
    [0.59, 0.72, 0.80, 0.88, 1.00, 1.20],
    [0.53, 0.63, 0.71, 0.79, 0.90, 1.05],
    [0.49, 0.57, 0.66, 0.72, 0.82, 0.94],
  ],
  female: [
    [0.41, 0.53, 0.58, 0.65, 0.77, 0.88],
    [0.44, 0.51, 0.59, 0.70, 0.80, 1.01],
    [0.39, 0.47, 0.53, 0.60, 0.70, 0.82],
    [0.35, 0.43, 0.50, 0.54, 0.62, 0.77],
    [0.31, 0.39, 0.44, 0.48, 0.55, 0.68],
    [0.26, 0.38, 0.43, 0.47, 0.54, 0.72],
  ],
}

/** 有常模的動作（依動作名稱） */
export const NORM_EXERCISES = { 槓鈴臥推: 'bench' }

export const NORM_INFO = {
  bench: {
    source: 'The Cooper Institute《Physical Fitness Assessments and Norms for Adults and Law Enforcement》（美國一般成人；ACE 重印表格）',
  },
}

const GENDER = { male: '男', female: '女' }
const ageLabel = ([lo, hi]) => (lo === 0 ? '未滿 20 歲' : hi >= 200 ? `${lo} 歲以上` : `${lo}～${hi} 歲`)

/** 某動作的常模；沒有常模回傳 null；缺資料回傳 { missing } */
export function strengthNorm(exerciseName, { age, gender } = {}) {
  const key = NORM_EXERCISES[exerciseName]
  if (!key) return null
  if (!GENDER[gender]) return { missing: '常模分男女，還沒填性別' }
  if (age == null) return { missing: '常模分年齡，還沒填生日' }
  const i = AGES.findIndex(([lo, hi]) => age >= lo && age <= hi)
  const p = COOPER_BENCH[gender][i]
  return {
    key,
    pct: p,
    band: [p[2], p[4]],
    lines: [{ y: p[0], label: 'P5' }, { y: p[5], label: 'P95' }],
    scope: `${GENDER[gender]}性 ${ageLabel(AGES[i])}`,
  }
}

const TIERS = ['低於 P5', '很差', '差', '尚可', '良好', '優秀', '極佳']
const RANGE = ['未滿 P5', 'P5～P20', 'P20～P40', 'P40～P60', 'P60～P80', 'P80～P95', 'P95 以上']

/** 相對肌力在常模中的等級：{ tier, range } */
export function strengthTier(ratio, norm) {
  if (ratio == null || !norm?.pct) return null
  const i = norm.pct.filter((v) => ratio >= v).length
  return { tier: TIERS[i], range: RANGE[i] }
}

/** 訓練日當天或之前最近一次的店內體重；沒有就 null（不用之後的體重回推） */
export function weightOn(date, bodyRows) {
  const ws = (bodyRows ?? []).filter((r) => r.weight_kg != null && Number(r.weight_kg) > 0 && r.measured_on <= date)
    .sort((a, b) => a.measured_on.localeCompare(b.measured_on))
  return ws.length ? { kg: Number(ws.at(-1).weight_kg), on: ws.at(-1).measured_on } : null
}

/** 1RM 紀錄加上相對肌力：[{ date, e1rm, bw, bwOn, ratio }]；當時沒有體重的 ratio 為 null */
export function relativeHistory(history, bodyRows) {
  return (history ?? []).map((h) => {
    const w = weightOn(h.date, bodyRows)
    return { ...h, bw: w?.kg ?? null, bwOn: w?.on ?? null, ratio: w ? Math.round((h.e1rm / w.kg) * 100) / 100 : null }
  })
}

/** 等級對照表（顯示用） */
export function tierRows(norm) {
  const p = norm.pct
  return [
    ['極佳', `${p[5]} 倍以上`], ['優秀', `${p[4]}～${p[5]} 倍`], ['良好', `${p[3]}～${p[4]} 倍`], ['尚可', `${p[2]}～${p[3]} 倍`],
    ['差', `${p[1]}～${p[2]} 倍`], ['很差', `${p[0]}～${p[1]} 倍`], ['低於 P5', `未滿 ${p[0]} 倍`],
  ]
}
