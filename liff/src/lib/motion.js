// 動作分析：把 MediaPipe Pose 每一格的關節點換成每一下的數字（純函式，可單元測試）
// 評分標準來源見 docs/motion_analysis_criteria_draft.md；門檻還沒定，這裡只算原始數字。
// frames: [{ t: 秒, lm: [{ x, y, v }] × 33 }]，x、y 是畫面像素（y 往下）

import { fppa, pelvis, trunk as trunkLat } from './asym'

export const EXERCISES = { squat: '深蹲', press: '站姿肩推', deadlift: '硬舉', hexbar: '六角槓硬舉', bench: '臥推', row: '划船', lunge: '弓箭步', bss: '保加利亞分腿蹲' }
export const VIEWS = { side: '側面', front: '正面' }
export const EX_VIEWS = { squat: ['side', 'front'], press: ['side', 'front'], deadlift: ['side'], hexbar: ['side', 'front'], bench: ['side'], row: ['side'], lunge: ['side', 'front'], bss: ['side', 'front'] }
export const EQUIPMENT = { barbell: '槓鈴', hexbar: '六角槓', dumbbell: '啞鈴', cable: '繩索', bodyweight: '徒手' }
export const EX_EQUIP = {
  squat: ['barbell', 'dumbbell', 'bodyweight'], press: ['barbell', 'dumbbell'], deadlift: ['barbell', 'dumbbell'], hexbar: ['hexbar'],
  bench: ['barbell', 'dumbbell'], row: ['cable', 'dumbbell', 'barbell'], lunge: ['bodyweight', 'dumbbell', 'barbell'], bss: ['bodyweight', 'dumbbell', 'barbell'],
}

/** 量不到、由教練勾選的項目 */
export const MANUAL_CHECKS = {
  squat: [{ key: 'S6', label: '背部維持中立、胸挺起' }],
  deadlift: [{ key: 'D6', label: '下放時維持脊椎中立，沒有軀幹前屈' }],
  hexbar: [{ key: 'H8', label: '全程維持脊椎中立' }],
  press: [{ key: 'P10', label: '上推時下巴內收、槓過額頭後頭回到槓下方' }],
  bench: [{ key: 'B6', label: '五點接觸：頭、上背、臀貼椅，雙腳貼地' }, { key: 'B7', label: '手腕打直（沒有往後折）' }],
  row: [{ key: 'R6', label: '背部維持中立（沒有圓背）' }],
  lunge: [{ key: 'L6', label: '前腳腳尖朝前或稍向內' }, { key: 'L7', label: '起身時沒有往後甩上半身、沒有碎步' }],
  bss: [{ key: 'L6', label: '前腳腳尖朝前或稍向內' }, { key: 'BS1', label: '背部維持中立、胸挺起' }],
}

/** 各動作、各角度要顯示的數字（code 對照評分標準草稿） */
export const METRICS = {
  squat: {
    side: [
      { key: 'thigh_deg', code: 'S1', leg: true, label: '最低點大腿角度', unit: '度', hint: '0 = 大腿與地面平行；正數 = 髖低於膝' },
      { key: 'trunk_range_deg', code: 'S2', label: '軀幹角度變化', unit: '度', hint: '整下動作軀幹前傾的最大與最小差' },
      { key: 'hip_knee_lag_s', code: 'S3', leg: true, label: '上升時髖膝時間差', unit: '秒', hint: '正數 = 膝先伸直、髖後到（臀部先翹起）' },
      { key: 'heel_lift_cm', code: 'S4', leg: true, label: '腳跟抬起', unit: '公分', est: true },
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
      { key: 'early_trunk_deg', code: 'D2', leg: true, label: '離地到膝高：軀幹前傾增加', unit: '度', hint: '正數 = 髖比肩先起來' },
      { key: 'elbow_min_deg', code: 'D3', label: '手肘最小角度', unit: '度', hint: '180 = 完全伸直' },
      { key: 'bar_shin_cm', code: 'D4', leg: true, label: '手腕離小腿最遠', unit: '公分', est: true, hint: '用手腕代替槓' },
      { key: 'lockout_deg', code: 'D5', leg: true, label: '到頂：肩－髖－膝角度', unit: '度', hint: '180 = 一直線' },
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
  hexbar: {
    // 側面拍，膝、踝常被槓片擋住 → 只用肩、髖、手；膝、踝相關數字改看正面
    side: [
      { key: 'start_trunk_deg', code: 'H1', label: '起始：軀幹前傾', unit: '度', hint: '0 = 直立；90 = 與地面平行' },
      { key: 'hip_below_sh_cm', code: 'H1', label: '起始：髖低於肩', unit: '公分', est: true },
      { key: 'early_trunk_deg', code: 'H2', label: '上升前 1/3：軀幹前傾增加', unit: '度', hint: '正數 = 髖比肩先起來' },
      { key: 'elbow_min_deg', code: 'H3', label: '手肘最小角度', unit: '度', hint: '180 = 完全伸直' },
      { key: 'top_trunk_deg', code: 'H4', label: '到頂：軀幹前傾', unit: '度', hint: '0 = 直立；負數 = 後仰' },
      { key: 'lockout_deg', code: 'H4', label: '到頂：肩－髖－膝角度', unit: '度', hint: '180 = 一直線', leg: true },
      { key: 'con_s', label: '拉起（向心）時間', unit: '秒' },
      { key: 'ecc_s', label: '下放（離心）時間', unit: '秒' },
    ],
    front: [
      { key: 'knee_ankle_ratio', code: 'H5', label: '膝距 ÷ 踝距（最小）', unit: '', hint: '小於 1 = 膝蓋比腳踝更靠內' },
      { key: 'valgus_l_cm', code: 'H5', label: '畫面左側膝內偏', unit: '公分', est: true, hint: '正數 = 膝在踝的內側' },
      { key: 'valgus_r_cm', code: 'H5', label: '畫面右側膝內偏', unit: '公分', est: true },
      { key: 'wrist_diff_cm', code: 'H6', label: '上拉時左右手高低差（最大）', unit: '公分', est: true },
      { key: 'pelvis_deg', code: 'H7', label: '骨盆傾斜（＋左高）', unit: '度' },
      { key: 'trunk_lat_deg', code: 'H7', label: '軀幹側傾（＋向左）', unit: '度' },
      { key: 'con_s', label: '拉起（向心）時間', unit: '秒' },
      { key: 'ecc_s', label: '下放（離心）時間', unit: '秒' },
    ],
  },
  bench: {
    side: [
      { key: 'elbow_top_deg', code: 'B1', label: '起始（上方）手肘角度', unit: '度', hint: '180 = 完全伸直' },
      { key: 'forearm_bottom_deg', code: 'B2', label: '最低點前臂偏離垂直', unit: '度', hint: '0 = 前臂垂直地面' },
      { key: 'touch_from_sh_cm', code: 'B3', label: '最低點手腕在肩膀往腳的方向', unit: '公分', est: true, hint: '書上：碰胸約在乳頭高度' },
      { key: 'path_back_cm', code: 'B4', label: '上推時往頭的方向移動', unit: '公分', est: true, hint: '書上：往上「略微往後」' },
      { key: 'hip_lift_cm', code: 'B5', label: '臀部離椅（最大）', unit: '公分', est: true, hint: '0 = 臀部一直貼椅' },
      { key: 'ecc_s', label: '下放（離心）時間', unit: '秒' },
      { key: 'con_s', label: '上推（向心）時間', unit: '秒' },
    ],
  },
  row: {
    side: [
      { key: 'trunk_floor_deg', code: 'R1', label: '起始：軀幹與地面夾角', unit: '度', hint: '俯身划船書上：略高於平行；坐姿划船：90 = 垂直' },
      { key: 'trunk_range_deg', code: 'R2', label: '軀幹角度變化', unit: '度', hint: '書上：軀幹固定、不要甩、不要後仰' },
      { key: 'knee_range_deg', code: 'R2', label: '膝角變化', unit: '度', hint: '書上：膝蓋維持同樣微彎' },
      { key: 'elbow_start_deg', code: 'R3', label: '起始手肘角度', unit: '度', hint: '180 = 完全伸直' },
      { key: 'end_gap_cm', code: 'R4', label: '拉到底：手腕離軀幹', unit: '公分', est: true, hint: '書上：碰到下胸／上腹（啞鈴碰軀幹側邊）' },
      { key: 'elbow_past_cm', code: 'R5', label: '拉到底：手肘超過軀幹', unit: '公分', est: true },
      { key: 'con_s', label: '拉（向心）時間', unit: '秒' },
      { key: 'ecc_s', code: 'R4', label: '放回（離心）時間', unit: '秒', hint: '坐姿划船書上：慢慢伸直手肘' },
    ],
  },
  lunge: {
    side: [
      { key: 'lead', label: '前腳', unit: '', text: true },
      { key: 'trunk_bottom_deg', code: 'L1', label: '最低點軀幹前傾', unit: '度', hint: '書上：軀幹與地面垂直；0 = 直立' },
      { key: 'trunk_range_deg', code: 'L1', label: '軀幹角度變化', unit: '度' },
      { key: 'knee_over_toe_cm', code: 'L2', leg: true, label: '最低點前膝超過腳尖', unit: '公分', est: true, hint: '書上：前膝在前腳正上方；負數 = 在腳尖後' },
      { key: 'rear_knee_cm', code: 'L3', leg: true, label: '最低點後膝離地', unit: '公分', est: true, hint: '書上：離地 3–5 cm' },
      { key: 'thigh_deg', code: 'L4', leg: true, label: '最低點前腳大腿角度', unit: '度', hint: '0 = 與地面平行' },
      { key: 'ecc_s', code: 'L5', label: '下蹲（離心）時間', unit: '秒', hint: '書上：前腳髖膝「慢慢」彎曲' },
      { key: 'con_s', label: '起身（向心）時間', unit: '秒' },
    ],
    front: [
      { key: 'lead', label: '前腳', unit: '', text: true },
      { key: 'fppa_lead_deg', code: 'L2', label: '前腳膝內夾（最大）', unit: '度', hint: '＋ = 膝往內；書上：前膝對齊前腳' },
      { key: 'pelvis_deg', code: 'L8', label: '骨盆傾斜（＋左高）', unit: '度' },
      { key: 'trunk_lat_deg', code: 'L8', label: '軀幹側傾（＋向左）', unit: '度' },
      { key: 'ecc_s', code: 'L5', label: '下蹲（離心）時間', unit: '秒' },
      { key: 'con_s', label: '起身（向心）時間', unit: '秒' },
    ],
  },
}
// 保加利亞分腿蹲：Essentials 沒有這個動作，先沿用弓箭步；後腳墊高，後膝離地不適用
METRICS.bss = { side: METRICS.lunge.side.filter((m) => m.key !== 'rear_knee_cm'), front: METRICS.lunge.front }

// ── 每個動作共用：速度、功率、轉折停留（2026-12-13，參考 X 上的 AI 動作分析影片）──
// 速度是手機影片＋骨架點換算，準確度比不上線性位移感測器，一律標估計
// 速度下降 % 的做法（跟整組最快那下比）出處候選：González-Badillo & Sánchez-Medina，待 James 核對
export const SPEED_METRICS = [
  { key: 'hold_s', label: '轉折停留時間', unit: '秒', hint: '肩推、硬舉＝頂端；深蹲、臥推＝底部' },
  { key: 'mcv_ms', label: '向心平均速度', unit: 'm/s', est: true },
  { key: 'pcv_ms', label: '向心最高速度', unit: 'm/s', est: true },
  { key: 'vl_pct', label: '比最快那下慢了', unit: '%', est: true, hint: '中位數欄＝最後一下，看整組疲勞' },
  { key: 'power_w', label: '平均功率（只算外加重量）', unit: 'W', est: true, hint: '要填重量；重量 × 9.81 × 平均速度' },
]
// 側面、站著做的動作：槓（或啞鈴）路徑對中足垂直線
const PATH_EX = ['squat', 'press', 'deadlift', 'hexbar']
export const PATH_METRICS = [
  { key: 'path_midfoot_cm', label: '槓路徑離中足垂直線最遠', unit: '公分', est: true, hint: '深蹲看肩、其他看手腕' },
  { key: 'path_sway_cm', label: '槓路徑前後擺動範圍', unit: '公分', est: true },
]
// 肩推下放深度：A＝手肘約到肩高、B＝手肘低於肩（完整下放）。兩種都正確，只標型態不扣分
// 5 公分是工程設定，不是文獻數字
export const PRESS_DEPTH_CM = 5
export const PRESS_DEPTH = [
  { key: 'depth_variant', label: '下放深度型態', text: true, hint: `A＝手肘約到肩高；B＝手肘低於肩 ${PRESS_DEPTH_CM} 公分以上（完整下放）。兩種都正確` },
  { key: 'elbow_below_sh_cm', label: '底部手肘低於肩膀', unit: '公分', est: true },
]
export const metricsFor = (exercise, view) => {
  const base = METRICS[exercise]?.[view]
  if (!base) return null
  return [
    ...base,
    ...(exercise === 'press' ? PRESS_DEPTH : []),
    ...(view === 'side' && PATH_EX.includes(exercise) ? PATH_METRICS : []),
    ...SPEED_METRICS,
  ]
}

/** 代表槓（或啞鈴）的點：深蹲＝肩、弓箭步類＝髖、其他＝手腕；正面取左右中點 */
export function barPoint(lm, exercise, view, side) {
  if (!lm) return null
  const k = exercise === 'squat' ? 'sh' : exercise === 'lunge' || exercise === 'bss' ? 'hip' : 'wr'
  const [a, b] = IDX_BAR[k]
  if (view === 'front') return { x: (lm[a].x + lm[b].x) / 2, y: (lm[a].y + lm[b].y) / 2 }
  return lm[side === 1 ? b : a]
}
const IDX_BAR = { sh: [11, 12], hip: [23, 24], wr: [15, 16] }
/** 中足（腳跟與腳尖中點）x；side 0＝左 */
export const midfootX = (lm, side) => (lm[side === 1 ? 30 : 29].x + lm[side === 1 ? 32 : 31].x) / 2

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

/**
 * 側面拍：膝、踝有沒有被擋住（槓片、箱子）。被擋住時 MediaPipe 會「猜」位置，常見的破綻是
 * 大腿或小腿長度突然變長變短。以站直畫面的長度當基準：變長 20% 以上、變短 40% 以上
 * （變短可能是腿往外轉造成的投影縮短，所以放寬），或可見度 < 0.5，就當這一格不可信。
 */
const segLen = (lm, a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y)
const seen = (lm, i) => (lm[i].v ?? 1) >= 0.5

/** 從站直（膝角 > 165°）的畫面取左右腳大腿、小腿長度基準；不夠 3 格的那側給 null */
export function legRefs(lms) {
  return [0, 1].map((s) => {
    const [hp, kn, an] = [IDX.hip[s], IDX.kn[s], IDX.an[s]]
    const st = lms.filter((lm) => lm && seen(lm, kn) && seen(lm, an) && (angle(lm[hp], lm[kn], lm[an]) ?? 0) > 165)
    return st.length < 3 ? null : { thigh: median(st.map((lm) => segLen(lm, hp, kn))), shank: median(st.map((lm) => segLen(lm, kn, an))) }
  })
}

/** 這一側的膝、踝可信嗎（refs 來自 legRefs；沒有基準時只看可見度） */
export function legOk(lm, s, refs) {
  const [hp, kn, an] = [IDX.hip[s], IDX.kn[s], IDX.an[s]]
  if (!seen(lm, kn) || !seen(lm, an)) return false
  const r = refs?.[s]
  if (!r) return true
  const near = (v, ref) => v / ref <= 1.2 && v / ref >= 0.6
  return near(segLen(lm, hp, kn), r.thigh) && near(segLen(lm, kn, an), r.shank)
}

/** 畫骨架時要藏起來的點（膝、踝、腳跟、腳尖） */
export function hiddenJoints(lm, refs) {
  if (!lm) return null
  const out = new Set()
  for (const s of [0, 1]) if (!legOk(lm, s, refs)) for (const k of ['kn', 'an', 'heel', 'ft']) out.add(IDX[k][s])
  return out
}

/** 每一格這一側的膝踝可不可信；沒有站直的畫面（臥推、坐姿）回傳 null（不檢查） */
export function legTrust(frames, s) {
  const refs = legRefs(frames.map((f) => f.lm))
  if (!refs[s]) return null
  return frames.map((f) => legOk(f.lm, s, refs))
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

/** 一段（a → b）真正在動的區間：離開起點 5% 到距離終點 5%；回傳 [s, e] 或 null */
function phaseIdx(y, a, b) {
  const amp = y[b] - y[a]
  if (!amp) return null
  let s = a, e = b
  for (let i = a; i <= b; i++) if (y[i] != null && (y[i] - y[a]) / amp >= 0.05) { s = i; break }
  for (let i = a; i <= b; i++) if (y[i] != null && (y[i] - y[a]) / amp >= 0.95) { e = i; break }
  return [s, e]
}
function phaseTime(frames, y, a, b) {
  const w = phaseIdx(y, a, b)
  return w ? frames[w[1]].t - frames[w[0]].t : null
}
/** 轉折點附近停留的時間：離轉折點不到這一下幅度 5% 的連續區間 */
function holdTime(frames, y, start, turn) {
  const amp = Math.abs(y[turn] - y[start])
  if (!amp) return null
  const near = (i) => y[i] != null && Math.abs(y[i] - y[turn]) <= amp * 0.05
  let l = turn, r = turn
  while (l > 0 && near(l - 1)) l--
  while (r < y.length - 1 && near(r + 1)) r++
  return frames[r].t - frames[l].t
}

/**
 * 主程式：回傳 { reps: [{ n, start_t, end_t, ...數字 }], summary: { 各項中位數 }, info }
 * 數字單位：公分（需要身高）、度、秒；量不到的給 null
 */
export function analyzeMotion(frames, { exercise, view, heightCm, loadKg }) {
  const list = metricsFor(exercise, view)
  if (!list) throw new Error('UNSUPPORTED')
  const good = frames.filter((f) => f.lm)
  if (good.length < 10) return { reps: [], summary: {}, info: { error: 'NO_POSE' } }
  const s = pickSide(good)
  const dir = facing(good, s)
  const cm = cmPerPx(good, heightCm)
  const P = (f, k, side = s) => f.lm[Array.isArray(IDX[k]) ? IDX[k][side] : IDX[k]]
  // 躺著、坐著沒有站直的畫面 → 改用軀幹長度（肩到髖 ≈ 身高 × 0.288）估比例尺
  const trunkPx = median(good.map((f) => Math.hypot(P(f, 'sh').x - P(f, 'hip').x, P(f, 'sh').y - P(f, 'hip').y)))
  const trunkScale = !cm && heightCm && trunkPx > 30 ? (0.288 * heightCm) / trunkPx : null
  const C = (px) => { const k = cm ?? trunkScale; return k == null || px == null ? null : px * k }
  // 軀幹前傾：肩－髖連線與垂直線夾角，往臉的方向為正
  const lean = (f) => { const sh = P(f, 'sh'), hp = P(f, 'hip'); return Math.atan2((sh.x - hp.x) * dir, hp.y - sh.y) * 180 / Math.PI }
  const midX = (f, k) => (P(f, k, 0).x + P(f, k, 1).x) / 2

  const legs = exercise === 'lunge' || exercise === 'bss'
  const pull = exercise === 'deadlift' || exercise === 'hexbar'
  const track = exercise === 'squat' || legs ? 'hip' : 'wr'
  const trust = view === 'side' ? legTrust(good, s) : null
  // 點到軀幹線（髖→肩）的有號距離（像素）
  const torsoSide = (f, pt) => {
    const sh = P(f, 'sh'), hp = P(f, 'hip'), L = Math.hypot(sh.x - hp.x, sh.y - hp.y) || 1
    return ((sh.x - hp.x) * (pt.y - hp.y) - (sh.y - hp.y) * (pt.x - hp.x)) / L
  }
  const armSide = Math.sign(median(good.map((f) => torsoSide(f, P(f, 'wr'))))) || 1 // 手臂在軀幹的哪一側
  // 划船：手腕離軀幹線的距離（拉近＝訊號變大）；其他：追蹤點的 y
  const ys = exercise === 'row'
    ? good.map((f) => -torsoSide(f, P(f, 'wr')) * armSide)
    : good.map((f) => (view === 'front' ? (P(f, track, 0).y + P(f, track, 1).y) / 2 : P(f, track).y))
  const scale = cm ?? trunkScale
  const minAmp = scale ? (legs ? 6 : 8) / scale : 0 // 至少動 8 公分（弓箭步 6）才算一下
  // firstDown：深蹲、弓箭步、臥推（槓從上方開始）、划船（手臂伸直開始）都是「起點 → 轉折 → 回起點」且起點訊號最小
  const firstDown = exercise !== 'press' && !pull
  const segs = segmentReps(ys, firstDown, minAmp)
  const y = smooth(ys)
  // 速度用的訊號：槓（或啞鈴）點的 y；划船用手腕離軀幹的距離
  const by = exercise === 'row' ? y : smooth(good.map((f) => barPoint(f.lm, exercise, view, s).y))
  const mps = (px, dt) => { const c = C(px); return c == null || !(dt > 0) ? null : c / 100 / dt }
  const load = Number(loadKg) > 0 ? Number(loadKg) : null

  const reps = segs.map((g, n) => {
    const F = good.slice(g.start, g.end + 1)
    const top = good[g.turn], first = good[g.start]
    const r = { n: n + 1, start_t: round(first.t, 2), end_t: round(good[g.end].t, 2) }
    // 先往下（深蹲、弓箭步、臥推）：離心在前；划船、肩推、硬舉：向心在前
    const eccFirst = exercise === 'squat' || legs || exercise === 'bench'
    const [conA, conB, eccA, eccB] = eccFirst ? [g.turn, g.end, g.start, g.turn] : [g.start, g.turn, g.turn, g.end]
    r.ecc_s = round(phaseTime(good, y, eccA, eccB), 2)
    r.con_s = round(phaseTime(good, y, conA, conB), 2)
    const con = good.slice(conA, conB + 1)
    r.hold_s = round(holdTime(good, y, g.start, g.turn), 2)
    const w = phaseIdx(by, conA, conB)
    if (w) {
      const [a, b] = w
      r.mcv_ms = round(mps(Math.abs(by[b] - by[a]), good[b].t - good[a].t), 2)
      // 最高速度：用至少 0.1 秒的區間算，避免單格骨架抖動造成假的尖峰
      let pk = null
      for (let i = a, j = a; i < b; i++) {
        while (j < b && good[j].t - good[i].t < 0.1) j++
        if (good[j].t - good[i].t < 0.1) break
        const v = mps(Math.abs(by[j] - by[i]), good[j].t - good[i].t)
        if (v != null && (pk == null || v > pk)) pk = v
      }
      r.pcv_ms = round(pk, 2)
      r.power_w = load && r.mcv_ms != null ? Math.round(load * 9.81 * r.mcv_ms) : null
    }
    if (view === 'side' && PATH_EX.includes(exercise)) {
      const mf = midfootX(first.lm, s)
      const xs = F.map((f) => barPoint(f.lm, exercise, view, s).x)
      r.path_midfoot_cm = round(C(Math.max(...xs.map((x) => Math.abs(x - mf)))))
      r.path_sway_cm = round(C(Math.max(...xs) - Math.min(...xs)))
    }
    if (exercise === 'press') {
      // 底部＝這一下的起點與終點，取比較深的；正面取左右平均
      const below = (f) => (view === 'front'
        ? ((P(f, 'el', 0).y - P(f, 'sh', 0).y) + (P(f, 'el', 1).y - P(f, 'sh', 1).y)) / 2
        : P(f, 'el').y - P(f, 'sh').y)
      const cmv = C(Math.max(below(first), below(good[g.end])))
      r.elbow_below_sh_cm = round(cmv)
      r.depth_variant = cmv == null ? null : cmv > PRESS_DEPTH_CM ? 'B 完整下放' : 'A 到肩高'
      // 啞鈴（手腕）在肩線上方幾公分的曲線，給結果頁畫圖；取 24 點
      const n = F.length, k = Math.max(1, Math.floor(n / 24))
      r.curve = []
      for (let i = 0; i < n; i += k) {
        const f = F[i], h = C(view === 'front' ? ((P(f, 'sh', 0).y + P(f, 'sh', 1).y) - (P(f, 'wr', 0).y + P(f, 'wr', 1).y)) / 2 : P(f, 'sh').y - P(f, 'wr').y)
        if (h != null) r.curve.push([round(f.t - first.t, 2), round(h)])
      }
      if (!r.curve.length) r.curve = null
    }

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
    if ((exercise === 'squat' || exercise === 'hexbar') && view === 'front') {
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
    if (legs && view === 'side') {
      const b = top
      const lead = (P(b, 'an', 0).x - P(b, 'an', 1).x) * dir > 0 ? 0 : 1, rear = 1 - lead
      r.lead = lead === 0 ? '左' : '右'
      r.trunk_bottom_deg = round(lean(b))
      const ls = F.map(lean)
      r.trunk_range_deg = round(Math.max(...ls) - Math.min(...ls))
      r.knee_over_toe_cm = round(C((P(b, 'kn', lead).x - P(b, 'ft', lead).x) * dir))
      r.rear_knee_cm = round(C(Math.max(P(b, 'heel', lead).y, P(b, 'ft', lead).y) - P(b, 'kn', rear).y))
      const hp = P(b, 'hip', lead), kn = P(b, 'kn', lead)
      r.thigh_deg = round(Math.atan2(hp.y - kn.y, Math.abs(hp.x - kn.x)) * 180 / Math.PI)
    }
    if (legs && view === 'front') {
      const b = top
      const lead = P(b, 'an', 0).y >= P(b, 'an', 1).y ? 0 : 1 // 前腳離鏡頭近、在畫面比較低
      r.lead = lead === 0 ? '左' : '右'
      const vals = (fn) => F.map((f) => fn(f.lm)).filter((v) => v != null && Number.isFinite(v))
      const peak = (a) => a.reduce((x, v) => (x == null || Math.abs(v) > Math.abs(x) ? v : x), null)
      const fp = vals((p) => fppa(p, lead))
      r.fppa_lead_deg = fp.length ? round(Math.max(...fp)) : null
      r.pelvis_deg = round(peak(vals(pelvis)))
      r.trunk_lat_deg = round(peak(vals(trunkLat)))
    }
    if (exercise === 'hexbar' && view === 'side') {
      r.start_trunk_deg = round(lean(first))
      r.hip_below_sh_cm = round(C(P(first, 'hip').y - P(first, 'sh').y))
      const rise = P(first, 'wr').y - P(top, 'wr').y
      const third = con.find((f) => P(first, 'wr').y - P(f, 'wr').y >= rise / 3) ?? top
      r.early_trunk_deg = round(lean(third) - lean(first))
      r.elbow_min_deg = round(Math.min(...con.map((f) => angle(P(f, 'sh'), P(f, 'el'), P(f, 'wr')) ?? 180)))
      r.top_trunk_deg = round(lean(top))
      r.lockout_deg = round(angle(P(top, 'sh'), P(top, 'hip'), P(top, 'kn')))
    }
    if (exercise === 'hexbar' && view === 'front') {
      r.wrist_diff_cm = round(C(Math.max(...con.map((f) => Math.abs(P(f, 'wr', 0).y - P(f, 'wr', 1).y)))))
      const vals = (fn) => F.map((f) => fn(f.lm)).filter((v) => v != null && Number.isFinite(v))
      const peak = (a) => a.reduce((x, v) => (x == null || Math.abs(v) > Math.abs(x) ? v : x), null)
      r.pelvis_deg = round(peak(vals(pelvis)))
      r.trunk_lat_deg = round(peak(vals(trunkLat)))
    }
    // 膝、踝被擋住超過 3 成的那一下：膝踝相關數字不給
    if (trust) {
      const idx = [], lo = g.start, hi = g.end
      for (let i = lo; i <= hi; i++) idx.push(trust[i])
      r.leg_hidden = round(idx.filter((x) => !x).length / idx.length, 2)
      if (r.leg_hidden > 0.3) for (const m of list) if (m.leg) r[m.key] = null
    }
    if (exercise === 'bench') {
      const b = top, st = first, en = good[g.end]
      const feet = Math.sign(P(st, 'an').x - P(st, 'sh').x) || 1
      r.elbow_top_deg = round(angle(P(st, 'sh'), P(st, 'el'), P(st, 'wr')))
      const el = P(b, 'el'), wr = P(b, 'wr')
      r.forearm_bottom_deg = round(Math.atan2(Math.abs(wr.x - el.x), Math.abs(el.y - wr.y)) * 180 / Math.PI)
      r.touch_from_sh_cm = round(C((wr.x - P(b, 'sh').x) * feet))
      r.path_back_cm = round(C((wr.x - P(en, 'wr').x) * feet))
      r.hip_lift_cm = round(C(Math.max(0, ...F.map((f) => P(st, 'hip').y - P(f, 'hip').y))))
    }
    if (exercise === 'row') {
      const st = first, end = top
      const ref = armSide
      const tf = (f) => { const sh = P(f, 'sh'), hp = P(f, 'hip'); return Math.atan2(Math.abs(sh.y - hp.y), Math.abs(sh.x - hp.x)) * 180 / Math.PI }
      r.trunk_floor_deg = round(tf(st))
      const ls = F.map(lean)
      r.trunk_range_deg = round(Math.max(...ls) - Math.min(...ls))
      const ks = F.map((f) => angle(P(f, 'hip'), P(f, 'kn'), P(f, 'an'))).filter((v) => v != null)
      r.knee_range_deg = ks.length ? round(Math.max(...ks) - Math.min(...ks)) : null
      r.elbow_start_deg = round(angle(P(st, 'sh'), P(st, 'el'), P(st, 'wr')))
      r.end_gap_cm = round(C(torsoSide(end, P(end, 'wr')) * ref))
      r.elbow_past_cm = round(C(-torsoSide(end, P(end, 'el')) * ref))
    }
    return r
  })

  // 速度下降：每一下跟整組最快那下比
  const fastest = Math.max(0, ...reps.map((r) => r.mcv_ms ?? 0))
  for (const r of reps) r.vl_pct = fastest > 0 && r.mcv_ms != null ? round((1 - r.mcv_ms / fastest) * 100, 0) : null
  const summary = {}
  for (const m of list) {
    if (m.text) {
      const c = {}
      for (const r of reps) if (r[m.key]) c[r[m.key]] = (c[r[m.key]] ?? 0) + 1
      summary[m.key] = Object.entries(c).map(([k, n]) => `${k} ${n} 下`).join('、') || null
    } else summary[m.key] = round(median(reps.map((r) => r[m.key])), m.unit === '' || m.unit === '秒' || m.unit === 'm/s' ? 2 : m.unit === 'W' || m.unit === '%' ? 0 : 1)
  }
  // 速度下降的「中位數」欄改放最後一下（整組疲勞）
  summary.vl_pct = reps.length ? reps.at(-1).vl_pct : null
  const legHidden = trust ? round(trust.filter((x) => !x).length / trust.length, 2) : null
  return { reps, summary, info: { legHidden, side: view === 'side' ? (s === 0 ? 'left' : 'right') : null, facing: dir, scale: cm ? 'height' : trunkScale ? 'trunk' : null, frames: good.length } }
}

/** 數字顯示 */
export const fmtMetric = (v, m) => (v == null ? '—' : `${v}${m.unit ? ` ${m.unit}` : ''}`)
