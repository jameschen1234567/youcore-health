import { describe, expect, it } from 'vitest'
import { lineMessageUrl } from './booking'
import { TRIAL_LINE_TEXT, contactError } from './requests'

const ok = { full_name: '王小明', gender: 'male', birthday: '1990-01-01', phone: '0912-345-678' }
describe('送出申請後的 LINE 文字', () => {
  it('要和 LINE 後台的自動回應關鍵字一字不差', () => expect(TRIAL_LINE_TEXT).toBe('我送出了體驗申請'))
  it('沒設定官方帳號時不給連結；有設定時帶入文字', () => {
    const url = lineMessageUrl(TRIAL_LINE_TEXT)
    if (url) expect(decodeURIComponent(url.split('/?')[1])).toBe(TRIAL_LINE_TEXT)
    else expect(url).toBeNull()
  })
})

describe('contactError', () => {
  it('齊全', () => {
    expect(contactError(ok)).toBe('')
    expect(contactError({ ...ok, phone: '+886 912 345 678' })).toBe('')
  })
  it('缺欄位或格式不對', () => {
    expect(contactError({ ...ok, full_name: ' ' })).toContain('姓名')
    expect(contactError({ ...ok, gender: '' })).toContain('生理性別')
    expect(contactError({ ...ok, gender: 'other' })).toContain('生理性別')
    expect(contactError({ ...ok, birthday: '' })).toContain('生日')
    expect(contactError({ ...ok, birthday: '2099-01-01' })).toContain('生日')
    for (const phone of ['', '02-26539433', '091234567', '09123456789']) expect(contactError({ ...ok, phone })).toContain('手機')
  })
})
