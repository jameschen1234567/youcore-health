// 最新消息列表＋未讀數（衛教分頁、最新消息頁共用；同一次開啟只抓一次）
import { useEffect, useState } from 'react'
import { listNews } from './api'
import { NEWS_DAYS, READ_EVENT, countUnread, daysBefore, loadRead, newsFeed, taipeiToday } from './news'

let cached = null
function fetchFeed() {
  const today = taipeiToday()
  cached ??= listNews(daysBefore(today, NEWS_DAYS - 1))
    .then((items) => newsFeed(items, today))
    .catch((e) => { cached = null; throw e })
  return cached
}

export function useNews() {
  const [feed, setFeed] = useState(null)
  const [error, setError] = useState(false)
  const [read, setRead] = useState(loadRead)

  useEffect(() => {
    let alive = true
    fetchFeed().then((f) => alive && setFeed(f)).catch(() => alive && setError(true))
    const sync = () => setRead(loadRead())
    window.addEventListener(READ_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      alive = false
      window.removeEventListener(READ_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  return { feed, error, read, unread: countUnread(feed, read) }
}
