// 使用分析：AnalyticsTracker 記錄換頁；HeatOverlay 是管理員看熱區用（網址加 ?heat=1）
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { DEMO } from '../config'
import { demoGet } from '../lib/api'
import { clickKey, normPath, pageView, setAnalyticsEnabled, startAnalytics } from '../lib/analytics'
import { SEGS, getHeat, pageName } from '../lib/analyticsAdmin'

export function AnalyticsTracker() {
  const { pathname } = useLocation()
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  useEffect(() => {
    const seg = !profile ? 'guest' : (DEMO ? demoGet(`member_no:${profile.id}`) : profile.member_no) ? 'member' : 'client'
    setAnalyticsEnabled(!isAdmin, seg)
    if (!isAdmin) startAnalytics()
  }, [isAdmin, profile])
  useEffect(() => { if (!isAdmin && !pathname.startsWith('/admin')) pageView(pathname) }, [pathname, isAdmin])
  return null
}

const CANDIDATES = 'a, button, summary, select, input[type=checkbox], [role=tab], [data-track]'

export function HeatOverlay() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const q = useMemo(() => new URLSearchParams(search), [search])
  const on = q.get('heat') === '1' && profile?.role === 'admin'
  const days = Number(q.get('days')) || 30
  const seg = SEGS[q.get('seg')] ? q.get('seg') : 'all'
  const path = normPath(pathname).path
  const [heat, setHeat] = useState(null)
  const [boxes, setBoxes] = useState([])
  const [size, setSize] = useState({ W: 0, H: 0 })

  useEffect(() => {
    if (!on) return
    setHeat(null)
    getHeat(path, days, seg).then(setHeat).catch(() => setHeat({ points: [], targets: {}, error: true }))
  }, [on, path, days, seg])

  useEffect(() => {
    if (!on || !heat) return
    const measure = () => {
      const doc = document.documentElement
      // 用 body 的高度（不含熱區圖層本身，避免圖層把頁面越撐越高）
      setSize({ W: doc.clientWidth, H: Math.max(document.body.offsetHeight, window.innerHeight) })
      const max = Math.max(1, ...Object.values(heat.targets))
      const seen = new Set()
      const out = []
      document.querySelectorAll(CANDIDATES).forEach((el) => {
        if (el.closest('.heat-bar')) return
        const k = clickKey(el)
        if (!k || k.el !== el || seen.has(k.target)) return
        const n = heat.targets[k.target]
        if (!n) return
        seen.add(k.target)
        const r = el.getBoundingClientRect()
        if (r.width === 0) return
        out.push({ key: k.target, n, t: n / max, x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height })
      })
      setBoxes(out)
    }
    // 資料載入、展開收合都會改變版面，版面一變就重新量位置
    let tm = 0
    const later = () => { clearTimeout(tm); tm = setTimeout(measure, 80) }
    const ro = new ResizeObserver(later)
    ro.observe(document.body)
    const t1 = setTimeout(measure, 300)
    const t2 = setTimeout(measure, 2000)
    window.addEventListener('resize', later)
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(tm); ro.disconnect(); window.removeEventListener('resize', later) }
  }, [on, heat, pathname])

  if (!on) return null
  const total = heat ? Object.values(heat.targets).reduce((a, b) => a + b, 0) : 0
  const color = (t) => `hsla(${Math.round(55 - 55 * t)}, 95%, 50%, ${0.25 + 0.35 * t})`
  return (
    <>
      <div className="heat-layer" style={{ width: size.W, height: size.H }} aria-hidden="true">
        {heat?.points.map(([x, y], i) => <span key={i} className="heat-dot" style={{ left: x * size.W, top: y * size.H }} />)}
        {boxes.map((b) => (
          <span key={b.key} className="heat-box" style={{ left: b.x, top: b.y, width: b.w, height: b.h, background: color(b.t) }}>
            <b>{b.n}</b>
          </span>
        ))}
      </div>
      <div className="heat-bar">
        <span>🔥 熱區：{pageName(path)}｜近 {days} 天｜{SEGS[seg]}｜{heat ? (heat.error ? '載入失敗' : `${total} 次點擊`) : '載入中…'}</span>
        <button className="heat-close" onClick={() => navigate('/admin/analytics')}>關閉</button>
      </div>
    </>
  )
}
