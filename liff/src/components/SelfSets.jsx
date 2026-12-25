// 自主訓練：一筆紀錄的每組明細（客戶端、後台共用），預設收起
import { groupSets } from '../lib/training'

export default function SelfSets({ sets, names }) {
  if (!sets?.length) return null
  const groups = groupSets(sets)
  return (
    <details className="self-sets small">
      <summary>{groups.map((g) => names[g.exercise_id] ?? '動作').join('、')}｜{sets.length} 組，看每組</summary>
      {groups.map((g) => {
        const hasRpe = g.sets.some((s) => s.rpe != null)
        const hasHr = g.sets.some((s) => s.hr != null)
        return (
          <div key={g.exercise_id}>
            <b>{names[g.exercise_id] ?? '動作'}</b>
            <table className="sets-table">
              <thead><tr><th>組</th><th>重量</th><th>次數</th>{hasRpe && <th>RPE</th>}{hasHr && <th>心跳</th>}</tr></thead>
              <tbody>
                {g.sets.map((s, i) => (
                  <tr key={s.id ?? i}>
                    <td>{i + 1}</td>
                    <td>{Number(s.weight_kg)} kg</td>
                    <td>{s.reps}</td>
                    {hasRpe && <td>{s.rpe != null ? Number(s.rpe) : '—'}</td>}
                    {hasHr && <td>{s.hr ?? '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}
    </details>
  )
}
