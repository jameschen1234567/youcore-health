// 刪除資料申請的原因選項與檢查（前台表單、後台顯示共用）
export const DELETION_REASONS = [
  ['unused', '不再使用服務'],
  ['privacy', '擔心個資隱私'],
  ['redo', '資料有誤想重新來過'],
  ['other', '其他'],
]
export const NOTE_MAX = 300

/** 回傳要存進 reason 欄位的文字；不合格時丟 Error('REASON' | 'NOTE' | 'TOO_LONG') */
export function buildDeletionReason(choice, note = '') {
  const label = DELETION_REASONS.find(([k]) => k === choice)?.[1]
  if (!label) throw new Error('REASON')
  const n = note.trim()
  if (n.length > NOTE_MAX) throw new Error('TOO_LONG')
  if (choice === 'other' && !n) throw new Error('NOTE')
  return n ? `${label}｜${n}` : label
}
