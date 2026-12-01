// 後台使用分析：正式模式走 rpc analytics_summary / analytics_heat；Demo 模式用同樣規則在瀏覽器算
import { DEMO } from '../config'
import { supabase } from './supabase'
import { demoList } from './api'

const unwrap = ({ data, error }) => { if (error) throw error; return data }
const taipeiToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date())
const addDays = (d, n) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10) }

export const SEGS = { all: '全部', member: '會員', client: '非會員（已登入）', guest: '未登入' }
export const PAGE_NAMES = {
  '/': '衛教首頁', '/content/:id': '文章／影片內容', '/news': '最新消息', '/training': '訓練', '/training/:id': '單次訓練',
  '/me': '我的', '/points': '點數', '/media': '影像紀錄', '/booking': '預約', '/booking/mine': '我的預約', '/scales': '量表',
  '/foot': '足部', '/foot/measure': '足部量測', '/foot/insole': '鞋墊', '/learn': '模擬教室', '/learn/:id': '模擬教室單元',
  '/live': '直播', '/live/:id': '直播間', '/feedback': '回饋',
}
export const pageName = (p) => PAGE_NAMES[p] ?? p

/** 與 SQL analytics_summary 相同的規則（Demo 與測試用） */
export function summarize(events, { days = 30, seg = 'all', today = taipeiToday() } = {}) {
  const since = addDays(today, -(Math.max(1, Math.min(days, 180)) - 1))
  const ev = (events ?? []).filter((e) => e.day >= since && (seg === 'all' || e.seg === seg))
  const pages = {}
  const items = {}
  for (const e of ev) {
    const p = (pages[e.path] ??= { path: e.path, views: 0, people: new Set(), ms: [] })
    if (e.kind === 'view') { p.views += 1; p.people.add(e.device) }
    if (e.kind === 'leave' && e.ms != null) p.ms.push(e.ms)
    if ((e.kind === 'section' || e.kind === 'click') && e.target) {
      const k = `${e.path}\u0000${e.target}`
      const it = (items[k] ??= { path: e.path, target: e.target, label: e.label ?? null, seen: 0, seenP: new Set(), clicks: 0, clickP: new Set() })
      if (e.label) it.label = e.label
      if (e.kind === 'section') { it.seen += 1; it.seenP.add(e.device) } else { it.clicks += 1; it.clickP.add(e.device) }
    }
  }
  return {
    since,
    totals: { people: new Set(ev.map((e) => e.device)).size, views: ev.filter((e) => e.kind === 'view').length, clicks: ev.filter((e) => e.kind === 'click').length },
    pages: Object.values(pages).filter((p) => p.views > 0)
      .map((p) => ({ path: p.path, views: p.views, people: p.people.size, avg_ms: p.ms.length ? Math.round(p.ms.reduce((a, b) => a + b, 0) / p.ms.length) : null }))
      .sort((a, b) => b.views - a.views),
    items: Object.values(items)
      .map((i) => ({ path: i.path, target: i.target, label: i.label, seen: i.seen, seen_people: i.seenP.size, clicks: i.clicks, click_people: i.clickP.size }))
      .sort((a, b) => b.clicks - a.clicks || b.seen - a.seen).slice(0, 300),
  }
}

export function heatOf(events, path, { days = 30, seg = 'all', today = taipeiToday() } = {}) {
  const since = addDays(today, -(Math.max(1, Math.min(days, 180)) - 1))
  const ev = (events ?? []).filter((e) => e.day >= since && e.kind === 'click' && e.path === path && (seg === 'all' || e.seg === seg))
  const targets = {}
  for (const e of ev) if (e.target) targets[e.target] = (targets[e.target] ?? 0) + 1
  return { points: ev.filter((e) => e.x != null).slice(-3000).map((e) => [e.x, e.y]), targets }
}

export async function getSummary(days, seg) {
  if (DEMO) return summarize(demoList('analytics'), { days, seg })
  return unwrap(await supabase.rpc('analytics_summary', { p_days: days, p_seg: seg }))
}

export async function getHeat(path, days, seg) {
  if (DEMO) return heatOf(demoList('analytics'), path, { days, seg })
  return unwrap(await supabase.rpc('analytics_heat', { p_path: path, p_days: days, p_seg: seg }))
}

export const fmtMs = (ms) => (ms == null ? '—' : ms < 60000 ? `${Math.round(ms / 1000)} 秒` : `${Math.floor(ms / 60000)} 分 ${Math.round((ms % 60000) / 1000)} 秒`)
