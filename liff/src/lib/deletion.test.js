import { describe, expect, it } from 'vitest'
import { NOTE_MAX, buildDeletionReason } from './deletion'

describe('buildDeletionReason', () => {
  it('只選原因', () => expect(buildDeletionReason('privacy')).toBe('擔心個資隱私'))
  it('原因加補充（去頭尾空白）', () => expect(buildDeletionReason('unused', '  搬家了 ')).toBe('不再使用服務｜搬家了'))
  it('沒選原因要擋', () => expect(() => buildDeletionReason('')).toThrow('REASON'))
  it('選其他一定要填補充', () => expect(() => buildDeletionReason('other', '  ')).toThrow('NOTE'))
  it('補充超過上限要擋', () => expect(() => buildDeletionReason('redo', 'x'.repeat(NOTE_MAX + 1))).toThrow('TOO_LONG'))
  it('最長字數仍在資料庫 400 字限制內', () => expect(buildDeletionReason('redo', 'x'.repeat(NOTE_MAX)).length).toBeLessThanOrEqual(400))
})
