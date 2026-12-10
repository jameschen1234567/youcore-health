import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { requestDeletion } from '../lib/api'
import { DELETION_REASONS, NOTE_MAX, buildDeletionReason } from '../lib/deletion'

// 「我的 › 資料與隱私」：刪除申請放在第二層，且要先選原因
export default function MePrivacy() {
  const { profile } = useAuth()
  const [step, setStep] = useState('idle') // idle | form | sending | sent | error
  const [choice, setChoice] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')

  async function submit() {
    let reason
    try { reason = buildDeletionReason(choice, note) } catch (e) {
      setErr({ REASON: '請選一個原因', NOTE: '選「其他」時請簡單寫一下原因', TOO_LONG: `補充說明最多 ${NOTE_MAX} 字` }[e.message] ?? '請確認填寫內容')
      return
    }
    setErr('')
    setStep('sending')
    try { await requestDeletion(profile.id, reason); setStep('sent') } catch { setStep('error') }
  }

  return (
    <main className="page">
      <p className="small"><Link to="/me">‹ 回我的</Link></p>
      <h1>資料與隱私</h1>
      <section className="card">
        <h2>我們存了哪些資料</h2>
        <p className="small">你填的量表與疼痛地圖、足部照片與量測結果、檢測紀錄，以及產品訂單。這些資料只用來安排你的評估與訓練，不會提供給第三方。</p>
        <p className="small muted">想修改基本資料，回「我的」頁按「修改」就可以。</p>
      </section>

      {step === 'idle' && (
        <p className="center-text small">
          <button className="link-btn muted small" onClick={() => setStep('form')}>申請刪除我的全部資料</button>
        </p>
      )}

      {(step === 'form' || step === 'sending' || step === 'error') && (
        <section className="card">
          <h2>申請刪除全部資料</h2>
          <p className="small">方便告訴我們原因嗎？（必選）</p>
          <div className="reason-list">
            {DELETION_REASONS.map(([k, label]) => (
              <label key={k} className="small">
                <input type="radio" name="del-reason" value={k} checked={choice === k} onChange={() => setChoice(k)} /> {label}
              </label>
            ))}
          </div>
          <label className="small">補充說明{choice === 'other' ? '（必填）' : '（選填）'}
            <textarea className="search" maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <p className="muted small">{note.trim().length}／{NOTE_MAX}</p>
          <p className="small">送出後，我們會刪除你的量表、足部照片、量測結果與訂單紀錄，<b>刪除後無法復原</b>。</p>
          {err && <p className="error small">{err}</p>}
          {step === 'error' && <p className="error small">送出失敗，請稍後再試，或直接聯繫客服。</p>}
          <div className="row">
            <button className="btn ghost" disabled={step === 'sending'} onClick={() => { setStep('idle'); setErr('') }}>取消</button>
            <button className="btn danger" disabled={step === 'sending'} onClick={submit}>{step === 'sending' ? '送出中…' : '確定申請'}</button>
          </div>
        </section>
      )}

      {step === 'sent' && (
        <section className="card"><p>已收到你的申請，我們會盡快處理並通知你。</p></section>
      )}
    </main>
  )
}
