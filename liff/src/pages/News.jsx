// 最新消息：30 天內的新文章、新短影音、更新公告；未讀有綠點，點進去就算讀過
import { Link, useNavigate } from 'react-router-dom'
import { useNews } from '../lib/useNews'
import { NEWS_DAYS, NEWS_KIND, markRead } from '../lib/news'
import { Cover } from './ContentHome'

export default function News() {
  const navigate = useNavigate()
  const { feed, error, read, unread } = useNews()
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/'))

  return (
    <main className="page">
      <button className="back" onClick={back}>‹ 返回</button>
      <div className="news-head">
        <h1>最新消息</h1>
        {unread > 0 && <button className="btn ghost small" onClick={() => markRead(feed.map((i) => i.id))}>全部標為已讀</button>}
      </div>
      <p className="muted small">近 {NEWS_DAYS} 天的新文章、新短影音與更新公告。{unread > 0 ? `還有 ${unread} 則沒看過。` : '都看過了 👍'}</p>

      {error && <p className="error">載入失敗，請稍後再試</p>}
      {!error && feed === null && <p className="muted">載入中…</p>}
      {feed && feed.length === 0 && <section className="card empty"><p className="muted">最近沒有新消息</p></section>}
      <div className="content-list">
        {(feed ?? []).map((item) => {
          const isNew = !read.has(item.id)
          return (
            <Link key={item.id} to={`/content/${item.id}`} className={`content-card news-card ${isNew ? 'unread' : ''}`}>
              <Cover item={item} />
              <div className="content-card-body">
                <p className="eyebrow">
                  <span className={`news-kind kind-${item.type}`}>{NEWS_KIND[item.type]}</span>
                  {isNew && <span className="news-dot" aria-label="未讀" />}
                </p>
                <h2>{item.title}</h2>
                <p className="muted small">{item.published_at.replaceAll('-', '/')}</p>
              </div>
            </Link>
          )
        })}
      </div>
    </main>
  )
}
