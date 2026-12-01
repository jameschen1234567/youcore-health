import { beforeEach, describe, expect, it } from 'vitest'
// 測試環境是 node，沒有瀏覽器的 localStorage／window：用最小替身
const store = new Map()
globalThis.localStorage ??= { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), clear: () => store.clear() }
globalThis.window ??= { dispatchEvent: () => true }
globalThis.Event ??= class { constructor(t) { this.type = t } }

import { badgeText, countUnread, daysBefore, loadRead, markRead, newsFeed } from './news'

const item = (id, type, published_at, title = id) => ({ id, type, published_at, title })

describe('newsFeed', () => {
  const items = [
    item('a', 'article', '2026-12-01'),
    item('v', 'video', '2026-11-20'),
    item('n', 'notice', '2026-11-02'),       // 第 30 天：算
    item('old', 'article', '2026-11-01'),    // 第 31 天：不算
    item('b', 'brand', '2026-12-01'),        // 品牌頁不算
    item('future', 'video', '2026-12-05'),   // 還沒到發布日
    item('nodate', 'article', null),
  ]
  it('只留 30 天內的文章、短影音、公告，新的在前', () => {
    expect(newsFeed(items, '2026-12-01').map((i) => i.id)).toEqual(['a', 'v', 'n'])
  })
  it('跨月往前推日期', () => {
    expect(daysBefore('2026-03-01', 1)).toBe('2026-02-28')
  })
})

describe('未讀', () => {
  beforeEach(() => localStorage.clear())
  it('讀過的不算，數字跟著減少', () => {
    const feed = newsFeed([item('a', 'article', '2026-12-01'), item('v', 'video', '2026-12-01')], '2026-12-01')
    expect(countUnread(feed, loadRead())).toBe(2)
    markRead('a')
    expect(countUnread(feed, loadRead())).toBe(1)
    markRead(['a', 'v'])
    expect(countUnread(feed, loadRead())).toBe(0)
    expect([...loadRead()]).toEqual(['a', 'v'])
  })
  it('數字標記', () => {
    expect(badgeText(0)).toBe('')
    expect(badgeText(3)).toBe('3')
    expect(badgeText(120)).toBe('99+')
  })
})
