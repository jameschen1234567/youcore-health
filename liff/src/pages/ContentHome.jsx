// 衛教首頁：文章／短影音／關於宥芯 三個分段，文章與短影音可依分類篩選
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { listContent } from '../lib/api'
import { useNews } from '../lib/useNews'
import { badgeText } from '../lib/news'
import About from './About'

const SEGMENTS = [
  { key: 'article', label: '衛教文章' },
  { key: 'video', label: '短影音' },
  { key: 'brand', label: '關於宥芯' },
]

export default function ContentHome() {
  const [params, setParams] = useSearchParams()
  const seg = SEGMENTS.some((s) => s.key === params.get('tab')) ? params.get('tab') : 'article'
  const [cat, setCat] = useState('全部')
  const [items, setItems] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    setItems(null)
    setError(false)
    setCat('全部')
    listContent(seg).then(setItems).catch(() => setError(true))
  }, [seg])

  const categories = useMemo(
    () => ['全部', ...new Set((items ?? []).flatMap((i) => i.category))],
    [items],
  )
  const shown = (items ?? []).filter((i) => cat === '全部' || i.category.includes(cat))
  const news = useNews()
  const newIds = new Set((news.feed ?? []).filter((i) => !news.read.has(i.id)).map((i) => i.id))
  const unreadOf = (type) => (news.feed ?? []).filter((i) => i.type === type && newIds.has(i.id)).length

  return (
    <main className="page">
      <div className="news-head">
        <h1>衛教專區</h1>
        <Link to="/news" className={`news-bell ${news.unread > 0 ? 'on' : ''}`} aria-label={`最新消息${news.unread ? `，${news.unread} 則未讀` : ''}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z M10 21h4" /></svg>
          最新消息
          {news.unread > 0 && <span className="badge">{badgeText(news.unread)}</span>}
        </Link>
      </div>
      {news.unread > 0 && (
        <Link to="/news" className="news-strip">🔔 有 {news.unread} 則新內容或更新，點這裡看 ›</Link>
      )}

      <div className="segmented" role="tablist">
        {SEGMENTS.map((s) => (
          <button key={s.key} role="tab" aria-selected={seg === s.key}
            className={seg === s.key ? 'on' : ''} onClick={() => setParams({ tab: s.key }, { replace: true })}>
            {s.label}
            {unreadOf(s.key) > 0 && <span className="badge inline">{badgeText(unreadOf(s.key))}</span>}
          </button>
        ))}
      </div>

      {seg === 'brand' ? (
        <About items={items} error={error} />
      ) : (
        <>
          {categories.length > 2 && (
            <div className="chips" aria-label="分類篩選">
              {categories.map((c) => (
                <button key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>
              ))}
            </div>
          )}
          {error && <p className="error">內容載入失敗，請稍後再試</p>}
          {!error && items === null && <p className="muted">載入中…</p>}
          {!error && items && shown.length === 0 && <section className="card empty"><p className="muted">這個分類還沒有內容</p></section>}
          <div className="content-list">
            {shown.map((item) => <ContentCard key={item.id} item={item} isNew={newIds.has(item.id)} />)}
          </div>
        </>
      )}
      <p className="muted small center analytics-note">本 App 以匿名方式統計頁面使用情形（不記錄您是誰），用於改善內容。</p>
    </main>
  )
}

export function ContentCard({ item, isNew = false }) {
  return (
    <Link to={`/content/${item.id}`} className={`content-card ${isNew ? 'unread' : ''}`}>
      <Cover item={item} />
      <div className="content-card-body">
        {(item.category.length > 0 || isNew) && (
          <p className="eyebrow">{isNew && <span className="new-tag">NEW</span>}{item.category.join('・')}</p>
        )}
        <h2>{item.title}</h2>
        {item.published_at && <p className="muted small">{item.published_at.replaceAll('-', '/')}</p>}
      </div>
    </Link>
  )
}

export function Cover({ item, large = false }) {
  if (item.cover_url) {
    return <img className={`cover ${large ? 'large' : ''}`} src={item.cover_url} alt="" loading="lazy" />
  }
  // 沒封面時用品牌色塊
  return (
    <div className={`cover placeholder ${large ? 'large' : ''}`} aria-hidden="true">
      <span>{item.type === 'video' ? '▶' : item.category[0] ?? 'YouCore'}</span>
    </div>
  )
}
