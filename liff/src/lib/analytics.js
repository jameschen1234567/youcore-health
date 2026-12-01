// 匿名使用分析：頁面瀏覽、區塊看過（出現在畫面 1 秒）、點擊與座標。規則見 supabase/migrations/0041_analytics.sql
// 不記 LINE 帳號與個人資料；裝置碼是這支手機瀏覽器隨機產生的。管理員與後台頁面不記。
import { DEMO, SUPABASE_ANON_KEY, SUPABASE_URL } from '../config'
import { supabase } from './supabase'
import { demoList, demoSet } from './api'

const DEVICE_KEY = 'youcore-device-v1'
const FLUSH_MS = 10000
const SEEN_MS = 1000

// ── 純函式（可測試） ────────────────────────────────────────────────────────

/** 路徑正規化：這些頁面的下一段是 id，換成 :id，id 另外回傳（/scales/:key 這類保留原名，方便看是哪個量表） */
const ID_AFTER = new Set(['content', 'training', 'learn', 'live', 'client'])
export function normPath(pathname) {
  let id = null
  const segs = (pathname || '/').split('/')
  const path = segs.map((seg, i) => {
    if (i > 0 && seg && ID_AFTER.has(segs[i - 1])) { id ??= seg; return ':id' }
    return seg
  }).join('/') || '/'
  return { path: path.slice(0, 100), id: id && id.slice(0, 80) }
}

const clean = (s, n) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

/** 元素所在卡片的標題 */
export function cardTitle(el) {
  const card = el?.closest?.('section.card, [data-track-section]')
  if (!card) return ''
  return clean(card.getAttribute('data-track-section') || card.querySelector('h1, h2, h3')?.textContent, 30)
}

const CLICKABLE = 'a, button, summary, select, input[type=checkbox], [role=tab], [data-track]'

/** 按鈕的穩定名稱：去掉未讀數字徽章；整張卡片的連結取標題；下拉選單取 aria-label */
export function elementText(el) {
  if (el.tagName === 'SELECT') return el.getAttribute('aria-label') || 'select'
  const head = el.querySelector('h1, h2, h3, h4, .title')
  if (head && (el.textContent ?? '').length > 30) return head.textContent
  let t = el.textContent ?? ''
  el.querySelectorAll('.badge').forEach((b) => { t = t.replace(b.textContent, '') })
  t = t.trim()
  if (t) return t
  return (el.getAttribute('aria-label') ?? el.getAttribute('title') ?? '').replace(/[，,]\s*\d+\s*則.*$/, '')
}

/** 點擊目標的 key：data-track 優先，否則「卡片標題｜按鈕文字」 */
export function clickKey(el) {
  const hit = el?.closest?.(CLICKABLE)
  if (!hit) return null
  const own = hit.getAttribute('data-track')
  const text = clean(elementText(hit), 30) || hit.tagName.toLowerCase()
  const title = cardTitle(hit)
  return { el: hit, target: clean(own || (title ? `${title}｜${text}` : text), 80), label: title }
}

/** 區塊 key（卡片標題） */
export const sectionKey = (card) => cardTitle(card)

// ── 裝置碼與送出 ────────────────────────────────────────────────────────────

function deviceId() {
  try {
    let d = localStorage.getItem(DEVICE_KEY)
    if (!d) { d = crypto.randomUUID(); localStorage.setItem(DEVICE_KEY, d) }
    return d
  } catch {
    return (window.__ycDevice ??= crypto.randomUUID())
  }
}

let queue = []
let enabled = true
let demoSeg = 'guest'

export function setAnalyticsEnabled(on, seg = 'guest') { enabled = on; demoSeg = seg; if (!on) queue = [] }

export function track(ev) {
  if (!enabled) return
  if ((ev.path ?? '').startsWith('/admin')) return
  queue.push(ev)
  if (queue.length >= 50) flush()
}

export async function flush() {
  if (queue.length === 0) return
  const batch = queue.splice(0, 50)
  if (DEMO) {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date())
    demoSet('analytics', [...demoList('analytics'), ...batch.map((e) => ({ ...e, device: deviceId(), seg: demoSeg, day }))].slice(-5000))
    return
  }
  try {
    const { data } = await supabase.auth.getSession()
    const token = data?.session?.access_token ?? SUPABASE_ANON_KEY
    await fetch(`${SUPABASE_URL}/rest/v1/rpc/analytics_log`, {
      method: 'POST', keepalive: true,
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_device: deviceId(), p_events: batch }),
    })
  } catch { /* 分析資料送不出去就算了，不影響使用 */ }
}

// ── 監聽 ────────────────────────────────────────────────────────────────────

let current = null // { path, id, since }
let paused = null
let observer = null
let seenTimers = new Map()
let seenKeys = new Set()

function leave() {
  if (!current) return
  track({ kind: 'leave', path: current.path, target: current.id, ms: Math.min(Date.now() - current.since, 3600000) })
  current = null
}

/** 換頁時呼叫 */
export function pageView(pathname) {
  const { path, id } = normPath(pathname)
  // 同一頁 1 秒內重複呼叫（開發模式 effect 會跑兩次、登入後重新渲染）不重複記
  if (current && current.path === path && current.id === id && Date.now() - current.since < 1000) return
  leave()
  paused = null
  current = { path, id, since: Date.now() }
  seenKeys = new Set()
  seenTimers.forEach((t) => clearTimeout(t)); seenTimers = new Map()
  track({ kind: 'view', path, target: id })
  setTimeout(observeCards, 300)
  setTimeout(observeCards, 1500) // 資料載入後才出現的卡片
}

function observeCards() {
  if (!observer) return
  document.querySelectorAll('section.card, [data-track-section]').forEach((c) => observer.observe(c))
}

/** 內容頁（文章／影片）另外記一筆，方便排行 */
export function trackContent(id, title) {
  if (!current || current.content === id) return
  current.content = id
  track({ kind: 'section', path: current.path, target: `content:${id}`, label: clean(title, 80) })
}

/** 卡片超過一半出現在畫面上（或佔滿半個螢幕）連續 1 秒，記一次「看過」；每次瀏覽每張卡只記一次 */
export function onIntersect(entries) {
  for (const en of entries) {
    const key = sectionKey(en.target)
    if (!key || !current) continue
    if (en.intersectionRatio >= 0.5 || en.intersectionRect.height >= Math.max(window.innerHeight, 400) * 0.5) {
      if (seenKeys.has(key) || seenTimers.has(key)) continue
      const path = current.path
      seenTimers.set(key, setTimeout(() => {
        seenTimers.delete(key)
        if (current?.path !== path || seenKeys.has(key)) return
        seenKeys.add(key)
        track({ kind: 'section', path, target: key, label: key })
      }, SEEN_MS))
    } else if (seenTimers.has(key)) {
      clearTimeout(seenTimers.get(key)); seenTimers.delete(key)
    }
  }
}

export function startAnalytics() {
  if (startAnalytics.started) return
  startAnalytics.started = true
  observer = new IntersectionObserver(onIntersect, { threshold: [0, 0.5, 1] })

  document.addEventListener('click', (e) => {
    if (!current) return
    const k = clickKey(e.target)
    if (!k) return
    const doc = document.documentElement
    const W = Math.max(doc.scrollWidth, 1)
    const H = Math.max(doc.scrollHeight, 1)
    const r = (v) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000
    track({ kind: 'click', path: current.path, target: k.target, label: k.label, x: r(e.pageX / W), y: r(e.pageY / H) })
  }, true)

  document.addEventListener('visibilitychange', () => {
    // 切到背景：先結算停留時間；回到前景：同一頁重新計時（不算新的瀏覽）
    if (document.visibilityState === 'hidden') {
      if (current) { paused = current; leave() }
      flush()
    } else if (paused && !current) {
      current = { ...paused, since: Date.now() }
      paused = null
    }
  })
  setInterval(flush, FLUSH_MS)
}
