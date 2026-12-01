// 後台客戶頁：最大肌力推估（與客人看到的相同，含 × 體重常模）
import { useEffect, useState } from 'react'
import { getProfileInfo, listBodyComps, listExercises, listTrainingSessions } from '../../lib/training'
import { ageFrom } from '../../lib/strength'
import StrengthChartCard from '../../components/StrengthChartCard'

export default function AdminStrength({ profileId }) {
  const [d, setD] = useState(null)
  useEffect(() => {
    Promise.all([listTrainingSessions(profileId), listExercises(), listBodyComps(profileId), getProfileInfo(profileId)])
      .then(([sessions, exercises, body, info]) => setD({ sessions, exercises, body, info, age: ageFrom(info?.birthday) }))
      .catch(() => setD(false))
  }, [profileId])
  if (d === false) return <section className="card"><p className="error small">最大肌力載入失敗</p></section>
  if (!d || d.sessions.length === 0) return null
  return <StrengthChartCard {...d} />
}
