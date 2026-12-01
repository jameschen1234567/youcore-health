// 身體組成各指標的說明與參考範圍。數字只用有出處的標準，沒有的就不畫，不自己推估。
// - 體脂率：Gallagher D, et al. Am J Clin Nutr 2000;72:694–701, Table 5（亞洲人，4-compartment），分年齡、性別。
// - 體重：衛福部國民健康署成人 BMI 標準（18.5 ≤ BMI < 24 正常、24 過重、27 肥胖），用身高換算成公斤。
// - 骨骼肌率：Janssen I, et al. J Am Geriatr Soc 2002（NHANES III，18–39 歲參考族群）；
//   低於年輕人平均 1–2 SD 為 class I、超過 2 SD 為 class II。男 37%／31%、女 28%／22%。
// - 內臟脂肪：InBody 官方建議等級 < 10。

/** Gallagher 2000 Table 5（亞洲人）：[年齡下限, 年齡上限, BMI<18.5 對應, BMI≥25 對應, BMI≥30 對應] */
const FAT_ASIAN = {
  female: [[20, 39, 25, 35, 40], [40, 59, 25, 35, 41], [60, 79, 25, 36, 41]],
  male: [[20, 39, 13, 23, 28], [40, 59, 13, 24, 29], [60, 79, 14, 24, 29]],
}
const SMI = { male: [37, 31], female: [28, 22] }
const r1 = (v) => Math.round(v * 10) / 10

/** 骨骼肌率（%）= 骨骼肌重 ÷ 體重 */
export function musclePct(row) {
  const w = Number(row?.weight_kg)
  const m = Number(row?.muscle_kg)
  if (!(w > 0) || row?.muscle_kg == null || !(m > 0)) return null
  return r1((m / w) * 100)
}

export const BODY_INFO = {
  weight_kg: {
    what: '身上所有重量的總和，包含肌肉、脂肪、骨骼和水分。',
    read: '體重只看總數，看不出是肌肉還是脂肪變了，要搭配骨骼肌和體脂率一起看。正常範圍是用你的身高換算 BMI 18.5～24 得到的。',
    source: '衛福部國民健康署成人 BMI 標準',
  },
  muscle_kg: {
    what: '附著在骨頭上、能自己控制收縮的肌肉重量，是力量、代謝和保護關節的基礎。',
    read: '骨骼肌重量會跟著體格大小變，沒有單一標準。要判斷夠不夠，請看「骨骼肌率」。',
    source: 'InBody 量測值',
  },
  muscle_pct: {
    what: '骨骼肌佔體重的比例（骨骼肌 ÷ 體重）。',
    read: '比例越高，代表身體裡肌肉的份量越足。低於第一條線是偏低（class I），低於第二條線是明顯偏低（class II），跌倒、失能風險較高。',
    source: 'Janssen et al., 2002（參考族群為 18–39 歲成人，不分年齡；InBody 的骨骼肌算法和原研究不同，請當作趨勢參考）',
  },
  fat_kg: {
    what: '身上脂肪的總重量。',
    read: '脂肪重量會跟著體重一起變，沒有單一標準。要判斷高不高，請看「體脂率」。',
    source: 'InBody 量測值',
  },
  fat_pct: {
    what: '脂肪佔體重的比例（體脂肪 ÷ 體重）。',
    read: '比體重更能反映身材和健康風險。正常範圍會隨年齡和性別不同，年紀越大、女性的標準都比較高。',
    source: 'Gallagher et al., Am J Clin Nutr 2000（Table 5，亞洲人）',
  },
  visceral_level: {
    what: '包在腹腔內臟周圍的脂肪，InBody 用 1～20 以上的等級表示。',
    read: '內臟脂肪和代謝症候群、心血管疾病的關係比皮下脂肪更密切。10 級以上建議積極改善飲食和運動。',
    source: 'InBody 官方建議（等級 < 10）',
  },
}

const GENDER = { male: '男', female: '女' }

/**
 * 某指標的參考範圍。
 * 回傳 { band: [lo, hi]（hi 可為 null）, lines: [{ y, label }], scope }；沒有標準回傳 null；缺資料回傳 { missing }
 */
export function bodyRef(metric, { age, gender, height_cm } = {}) {
  if (metric === 'weight_kg') {
    const h = Number(height_cm) / 100
    if (!(h > 0)) return { missing: '還沒填身高，無法換算正常體重範圍' }
    const kg = (bmi) => r1(bmi * h * h)
    return {
      band: [kg(18.5), kg(24)],
      lines: [{ y: kg(18.5), label: '過輕' }, { y: kg(24), label: '過重' }, { y: kg(27), label: '肥胖' }],
      scope: `身高 ${Number(height_cm)} cm，BMI 18.5～24`,
    }
  }
  if (metric === 'fat_pct') {
    if (!GENDER[gender]) return { missing: '這項標準分男女，還沒填性別' }
    if (age == null) return { missing: '這項標準分年齡，還沒填生日' }
    const row = FAT_ASIAN[gender].find(([lo, hi]) => age >= lo && age <= hi)
    if (!row) return { missing: `原研究只涵蓋 20～79 歲，${age} 歲沒有對應的參考值` }
    const [lo, hi, under, over, obese] = row
    return {
      band: [under, over],
      lines: [{ y: under, label: '偏低' }, { y: over, label: '偏高' }, { y: obese, label: '肥胖' }],
      scope: `${GENDER[gender]}性 ${lo}～${hi} 歲`,
    }
  }
  if (metric === 'muscle_pct') {
    if (!GENDER[gender]) return { missing: '這項標準分男女，還沒填性別' }
    const [c1, c2] = SMI[gender]
    return {
      band: [c1, null],
      lines: [{ y: c1, label: '偏低' }, { y: c2, label: '明顯偏低' }],
      scope: `${GENDER[gender]}性，不分年齡`,
    }
  }
  if (metric === 'visceral_level') {
    return { band: [1, 10], lines: [{ y: 10, label: '偏高' }], scope: '不分年齡、性別' }
  }
  return null
}

/** 依參考範圍判斷：偏低／明顯偏低／正常／偏高／肥胖 */
export function classify(metric, v, ref) {
  if (v == null || !ref?.band) return null
  const L = Object.fromEntries(ref.lines.map((l) => [l.label, l.y]))
  if (metric === 'muscle_pct') return v < L['明顯偏低'] ? '明顯偏低' : v < L['偏低'] ? '偏低' : '正常'
  if (metric === 'visceral_level') return v >= 10 ? '偏高' : '正常'
  if (metric === 'weight_kg') return v < L['過輕'] ? '過輕' : v >= L['肥胖'] ? '肥胖' : v >= L['過重'] ? '過重' : '正常'
  if (metric === 'fat_pct') return v < L['偏低'] ? '偏低' : v >= L['肥胖'] ? '肥胖' : v >= L['偏高'] ? '偏高' : '正常'
  return null
}
