// 最新消息：新文章、新短影音、更新公告（Notion「類型＝更新公告」）放在同一個列表，用未讀數字提醒。
// 衛教區免登入，所以「讀過哪些」存在這支手機的瀏覽器（localStorage），換手機或清除資料會重新算未讀。
export const NEWS_DAYS = 30 // 發布日期在 30 天內的才算「最新消息」
export const NEWS_TYPES = ['article', 'video', 'notice']
export const NEWS_KIND = { article: '新文章', video: '新短影音', notice: '更新公告' }

const READ_KEY = 'youcore-news-read-v1'
const READ_MAX = 300 // 只留最近 300 筆讀過紀錄
export const READ_EVENT = 'youcore-news-read'

export const taipeiToday = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(d)

/** 'YYYY-MM-DD' 往前推 days 天 */
export function daysBefore(day, days) {
  const t = new Date(`${day}T00:00:00Z`)
  t.setUTCDate(t.getUTCDate() - days)
  return t.toISOString().slice(0, 10)
}

/** 內容列表 → 最新消息（30 天內、已到發布日、新的在前） */
export function newsFeed(items, today, days = NEWS_DAYS) {
  const from = daysBefore(today, days - 1)
  return (items ?? [])
    .filter((i) => NEWS_TYPES.includes(i.type) && i.published_at && i.published_at >= from && i.published_at <= today)
    .sort((a, b) => b.published_at.localeCompare(a.published_at) || a.title.localeCompare(b.title))
}

export const countUnread = (feed, read) => (feed ?? []).filter((i) => !read.has(i.id)).length

/** 數字標記的文字：0 不顯示，超過 99 顯示 99+ */
export const badgeText = (n) => (n <= 0 ? '' : n > 99 ? '99+' : String(n))

export function loadRead() {
  try {
    const v = JSON.parse(localStorage.getItem(READ_KEY))
    return new Set(Array.isArray(v) ? v : [])
  } catch {
    return new Set()
  }
}

/** 標為已讀（可一次多筆），並通知畫面上的數字更新 */
export function markRead(ids) {
  const list = [...loadRead()]
  const add = [ids].flat().filter((id) => id && !list.includes(id))
  if (add.length === 0) return
  try {
    localStorage.setItem(READ_KEY, JSON.stringify([...list, ...add].slice(-READ_MAX)))
  } catch { /* 私密模式存不了，就不記 */ }
  window.dispatchEvent(new Event(READ_EVENT))
}
