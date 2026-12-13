// 訓練紀錄依「年 → 月」分組（新到舊），讓列表先只顯示月份，點開才看日期
/** sessions: [{ session_date: 'YYYY-MM-DD', ... }] → [{ year, months: [{ key: 'YYYY-MM', month, sessions(新到舊) }] }] */
export function groupSessionsByMonth(sessions) {
  const sorted = [...(sessions ?? [])].filter((s) => s?.session_date).sort((a, b) => (a.session_date < b.session_date ? 1 : a.session_date > b.session_date ? -1 : 0))
  const years = []
  for (const s of sorted) {
    const [y, m] = s.session_date.split('-')
    let yr = years.find((g) => g.year === Number(y))
    if (!yr) years.push((yr = { year: Number(y), months: [] }))
    const key = `${y}-${m}`
    let mo = yr.months.find((g) => g.key === key)
    if (!mo) yr.months.push((mo = { key, month: Number(m), sessions: [] }))
    mo.sessions.push(s)
  }
  return years
}
