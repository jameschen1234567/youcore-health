// 棒球員身體檢測：常模（只放讀得到原文數字的；出處與量法見 docs/baseball_assessment_literature.md）
// 每個常模：mean、sd（沒有 SD 就是 null → 只列平均，不算百分位）、src（SOURCES 的 key）。
// 沒有可驗證常模的項目不放（⬜ 待 James 從原文補），畫面顯示「尚無常模」。

export const SOURCES = {
  wilk2012: { short: 'Wilk 2012', cite: 'Wilk KE, Macrina LC, Arrigo C. Clin Orthop Relat Res 2012;470(6):1586–1594（Table 2）', pop: '職棒投手 n＝369；仰臥、肩胛面外展 90°、被動、穩定肩胛' },
  wilk2011: { short: 'Wilk 2011', cite: 'Wilk KE, et al. Am J Sports Med 2011;39(2):329–335（摘要）', pop: '職棒投手 122 人、170 投手季' },
  wilk2014: { short: 'Wilk 2014', cite: 'Wilk KE, et al. Am J Sports Med 2014;42(9):2075–2081（摘要）', pop: '職棒投手 296 人、505 次檢測' },
  wilk2015: { short: 'Wilk 2015', cite: 'Wilk KE, et al. Am J Sports Med 2015;43(10):2379–2385（摘要）', pop: '職棒投手 296 人、505 次檢測' },
  li2015: { short: 'Li 2015', cite: 'Li X, et al. Orthop Rev (Pavia) 2015;7(4):6142（Table 1）', pop: '職棒 n＝201（投手 93、捕手 22、野手 86）；仰臥、髖膝屈 90°、被動' },
  mcculloch2014: { short: 'McCulloch 2014', cite: 'McCulloch PC, et al. Orthop J Sports Med 2014;2(2):2325967114521575（Results）', pop: '職棒投手 n＝111；俯臥、髖伸直、膝屈 90°、被動' },
  michener2021: { short: 'Michener 2021', cite: 'Michener LA, et al. Int J Sports Phys Ther 2021;16(4):1126–1134（Table 3）', pop: '小聯盟 n＝242（投手 135、野手 107，捕手併在野手）；手持測力計＋固定架、坐姿手臂在身側、肘屈 90°、等長 5 秒×2 取平均、N/kg' },
  driggers2025: { short: 'Driggers 2025', cite: 'Driggers AR, et al. Am J Sports Med 2025;53(12):2924–2932（摘要）', pop: '職棒 n＝465（751 球員季）；北歐挺身測力，未受傷者雙腳平均' },
}

export const POSITIONS = { pitcher: '投手', catcher: '捕手', position: '野手' }
export const HIP_METHODS = { supine90: '仰臥 髖膝屈 90°', prone: '俯臥 髖伸直、膝屈 90°' }

const n = (mean, sd, src) => ({ mean, sd, src })

// 肩 ROM：只有投手（Wilk 2012 Table 2）；t＝投球側、n＝非投球側
const SHOULDER_ROM = {
  pitcher: {
    sh_er_t: n(132, 11, 'wilk2012'), sh_er_n: n(127, 11, 'wilk2012'),
    sh_ir_t: n(52, 12, 'wilk2012'), sh_ir_n: n(63, 12, 'wilk2012'),
    sh_trm_t: n(184, null, 'wilk2012'), sh_trm_n: n(190, null, 'wilk2012'),
  },
}

// 髖旋轉：仰臥 90/90（Li 2015 Table 1，右／左）
const HIP_SUPINE = {
  pitcher: {
    hip_ir_r: n(31.89, 9.65, 'li2015'), hip_er_r: n(39.65, 9.93, 'li2015'), hip_arc_r: n(71.55, 12.67, 'li2015'),
    hip_ir_l: n(31.24, 9.44, 'li2015'), hip_er_l: n(40.93, 9.19, 'li2015'), hip_arc_l: n(72.17, 12.22, 'li2015'),
  },
  catcher: {
    hip_ir_r: n(30.95, 8.46, 'li2015'), hip_er_r: n(37.4, 7.44, 'li2015'), hip_arc_r: n(68.35, 8.65, 'li2015'),
    hip_ir_l: n(31.6, 8.65, 'li2015'), hip_er_l: n(37.8, 6.99, 'li2015'), hip_arc_l: n(69.4, 11.6, 'li2015'),
  },
  position: {
    hip_ir_r: n(38.92, 11.08, 'li2015'), hip_er_r: n(40.51, 8.04, 'li2015'), hip_arc_r: n(79.43, 15.52, 'li2015'),
    hip_ir_l: n(40.12, 9.89, 'li2015'), hip_er_l: n(40.3, 8.06, 'li2015'), hip_arc_l: n(80.42, 13.54, 'li2015'),
  },
}

// 髖旋轉：俯臥（McCulloch 2014，全部投手；軸心腳＝投球手同側）
const HIP_PRONE_PITCHER = {
  stance: { ir: n(32.6, 8.7, 'mcculloch2014'), er: n(32.0, 8.5, 'mcculloch2014'), arc: n(64.7, 11.4, 'mcculloch2014') },
  stride: { ir: n(31.9, 7.0, 'mcculloch2014'), er: n(35.5, 9.8, 'mcculloch2014'), arc: n(67.4, 11.7, 'mcculloch2014') },
}

// 肩等長肌力 N/kg（Michener 2021 Table 3「全部球員」）；捕手用野手（原文野手＝非投手）
const SHOULDER_STR = {
  pitcher: {
    ir_nkg_t: n(2.1, 0.6, 'michener2021'), er_nkg_t: n(1.5, 0.4, 'michener2021'), er_ir_t: n(0.73, 0.14, 'michener2021'),
    ir_nkg_n: n(2.0, 0.5, 'michener2021'), er_nkg_n: n(1.5, 0.3, 'michener2021'), er_ir_n: n(0.73, 0.15, 'michener2021'),
  },
  position: {
    ir_nkg_t: n(2.4, 0.6, 'michener2021'), er_nkg_t: n(1.8, 0.4, 'michener2021'), er_ir_t: n(0.77, 0.17, 'michener2021'),
    ir_nkg_n: n(2.3, 0.5, 'michener2021'), er_nkg_n: n(1.8, 0.4, 'michener2021'), er_ir_n: n(0.78, 0.18, 'michener2021'),
  },
}

// 北歐挺身（Driggers 2025 摘要：未受傷者雙腳平均 440.5 ± 76.0 N；不分位置）
const NHE = n(440.5, 76.0, 'driggers2025')

/** 依位置、投球手、髖量法找某項目的常模；沒有回 null */
export function normFor(key, { position, throw_hand, hip_method }) {
  if (SHOULDER_ROM[position]?.[key]) return SHOULDER_ROM[position][key]
  if (key.startsWith('hip_')) {
    if (hip_method === 'supine90') return HIP_SUPINE[position]?.[key] ?? null
    if (hip_method === 'prone' && position === 'pitcher' && (throw_hand === 'R' || throw_hand === 'L')) {
      const [, m, side] = key.split('_') // hip_ir_r
      const role = side.toUpperCase() === throw_hand ? 'stance' : 'stride'
      return HIP_PRONE_PITCHER[role][m] ?? null
    }
    return null
  }
  const strGroup = position === 'pitcher' ? 'pitcher' : position ? 'position' : null
  if (strGroup && SHOULDER_STR[strGroup][key]) return SHOULDER_STR[strGroup][key]
  if (key === 'nhe_r' || key === 'nhe_l') return NHE
  return null
}

// 肩關節左右差：文獻提過的參考點（只顯示，不判紅燈；都是投手資料）
export const SHOULDER_REFS = [
  { key: 'trm_diff', label: '總旋轉左右差（非投球側 − 投球側）', ref: '> 5°', test: (v) => v > 5, src: 'wilk2011', also: ['wilk2014'], note: '文獻：> 5° 與肩、肘受傷風險較高有關（Wilk 2011；Wilk 2014 手肘 2.6 倍）' },
  { key: 'er_gain', label: '投球側外旋多出（投球側 − 非投球側）', ref: '< 5°', test: (v) => v < 5, src: 'wilk2015', note: '文獻：投球側外旋沒有多 5° 以上，肩受傷 2.2 倍（Wilk 2015）' },
  { key: 'gird', label: '投球側內旋少了（非投球側 − 投球側）', ref: '≥ 20°', test: (v) => v >= 20, src: 'wilk2011', note: '文獻定義的 GIRD：≥ 20°（Wilk 2011；與受傷的關聯不顯著）' },
]
