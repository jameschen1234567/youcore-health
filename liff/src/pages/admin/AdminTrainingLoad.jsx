// 後台客戶頁：訓練負荷＋「分享給客人」開關
import { useEffect, useState } from 'react'
import { adminSetShareLoad, getShareLoad } from '../../lib/load'
import TrainingLoadCard from '../../components/TrainingLoadCard'

export default function AdminTrainingLoad({ profileId }) {
  const [on, setOn] = useState(undefined)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => { getShareLoad(profileId).then(setOn).catch(() => setOn(false)) }, [profileId])
  async function toggle(v) {
    setBusy(true); setMsg('')
    try { await adminSetShareLoad(profileId, v); setOn(v) } catch { setMsg('更新分享狀態失敗') } finally { setBusy(false) }
  }
  return (
    <TrainingLoadCard profileId={profileId} admin>
      <label className="row small consent-row load-share">
        <input type="checkbox" checked={!!on} disabled={busy || on === undefined} onChange={(e) => toggle(e.target.checked)} />
        <span>分享訓練負荷給這位客人（還需要有會員編號）</span>
      </label>
      {msg && <p className="error small">{msg}</p>}
    </TrainingLoadCard>
  )
}
