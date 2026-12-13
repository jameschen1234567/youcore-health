// 訓練紀錄的「年 → 月」摺疊列表：先只看到月份，點月份才展開該月的每一次訓練
import { useState } from 'react'
import { groupSessionsByMonth } from '../lib/sessionMonths'

export default function MonthGroups({ sessions, renderSession }) {
  const [openKey, setOpenKey] = useState(null)
  const years = groupSessionsByMonth(sessions)
  return (
    <div className="month-groups">
      {years.map((y) => (
        <div key={y.year}>
          <h3 className="month-year">{y.year} 年</h3>
          <ul className="session-list">
            {y.months.map((m) => {
              const open = openKey === m.key
              return (
                <li key={m.key}>
                  <button className="session-head month-head" onClick={() => setOpenKey(open ? null : m.key)} aria-expanded={open}>
                    <span><b>{m.month} 月</b></span>
                    <span className="muted small">{m.sessions.length} 次 {open ? '▾' : '▸'}</span>
                  </button>
                  {open && <ul className="session-list month-sessions">{m.sessions.map(renderSession)}</ul>}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}
