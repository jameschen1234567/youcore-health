// 客戶端（會員）：設定 iPhone 自動同步 — 產生同步碼、安裝捷徑、看最後同步時間、停用
import { useEffect, useRef, useState } from 'react'
import { DEMO, HEALTH_SHORTCUT_URL } from '../config'
import { fmtSyncTime, getSyncStatus, isIOS, isStale, issueSyncToken, revokeSync, runShortcutUrl } from '../lib/healthSync'

export default function HealthSyncCard({ profile, nutrition, onSynced }) {
  const [st, setSt] = useState(undefined)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [confirmOff, setConfirmOff] = useState(false)

  const reload = () => getSyncStatus(profile.id).then(setSt).catch(() => setSt(null))
  useEffect(() => { reload() }, [profile.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // 按「立即同步」→ 跳去捷徑 → 回到 App 時重新抓資料
  const pending = useRef(false)
  useEffect(() => {
    const onBack = () => {
      if (document.visibilityState !== 'visible' || !pending.current) return
      pending.current = false
      setTimeout(() => { reload(); onSynced?.() }, 1500)
    }
    document.addEventListener('visibilitychange', onBack)
    return () => document.removeEventListener('visibilitychange', onBack)
  }, [profile.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const canRun = isIOS() || DEMO
  function runNow() { pending.current = true; window.location.href = runShortcutUrl() }

  async function issue() {
    setBusy(true); setMsg('')
    try { setToken(await issueSyncToken(profile.id)); await reload() } catch { setMsg('產生失敗，請稍後再試') } finally { setBusy(false) }
  }
  async function off() {
    setBusy(true); setMsg('')
    try { await revokeSync(profile.id); setToken(''); setConfirmOff(false); await reload(); onSynced?.() } catch { setMsg('停用失敗，請稍後再試') } finally { setBusy(false) }
  }
  // LINE 內建瀏覽器有時沒有 clipboard API，退回舊方法
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true } catch { /* 改用下面的方法 */ }
    try {
      const el = document.createElement('textarea'); el.value = t; el.setAttribute('readonly', ''); el.style.position = 'fixed'; el.style.opacity = '0'
      document.body.appendChild(el); el.select(); el.setSelectionRange(0, t.length)
      const ok = document.execCommand('copy'); el.remove(); return ok
    } catch { return false }
  }
  async function copy() { setMsg((await copyText(token)) ? '已複製' : '複製失敗，請長按同步碼手動複製') }
  async function copyAndInstall() {
    const ok = await copyText(token)
    setMsg(ok ? '已複製同步碼，安裝時長按貼上' : '自動複製失敗，請先長按上面的同步碼複製')
    if (ok) window.location.href = HEALTH_SHORTCUT_URL
  }

  if (st === undefined) return null
  const last = fmtSyncTime(st?.last_sync_at)

  return (
    <section className="card">
      <h2>iPhone 自動同步</h2>
      {!st && !token && (
        <>
          <p className="small">按 2 下就能設定，之後把「健康」App 的{nutrition ? '步數、活動能量、靜息能量、膳食能量、' : ''}安靜心率直接傳上來，不用再手動填。</p>
          <button className="btn primary" disabled={busy} onClick={issue}>{busy ? '產生中…' : '開始設定'}</button>
        </>
      )}

      {token && (
        <div className="sync-token">
          {HEALTH_SHORTCUT_URL ? (
            <>
              <button className="btn primary big" onClick={copyAndInstall}>一鍵複製並安裝捷徑</button>
              <p className="small">跳到安裝頁後按「<b>加入捷徑</b>」，看到「請貼上同步碼」時<b>長按 → 貼上</b>，就完成了。</p>
            </>
          ) : <p className="muted small">捷徑還在準備中，教練準備好會通知你。</p>}
          <details className="toggle">
            <summary className="small">同步碼（只會顯示這一次，請不要給別人）</summary>
            <code className="token-box">{token}</code>
            <button className="btn ghost" onClick={copy}>只複製同步碼</button>
          </details>
          <button className="btn ghost" onClick={() => { setToken(''); setMsg(''); reload() }}>我設定好了</button>
        </div>
      )}

      {st && (
        <p className="small">
          {last ? <>最後同步：<b>{last}</b></> : '已產生同步碼，還沒收到資料。裝好捷徑後按下面的「立即同步」試試看。'}
          {isStale(st.last_sync_at) && <span className="danger-text">（超過 2 天沒同步，按「立即同步」試試，或上課時請教練檢查）</span>}
        </p>
      )}
      {st && !token && canRun && (
        <div className="sync-now">
          <button className="btn primary" onClick={runNow}>立即同步</button>
          <span className="muted small">會打開「捷徑」跑一次，跑完自動回來。沒反應的話，請先完成捷徑設定，捷徑名稱要是「宥芯同步」。</span>
        </div>
      )}
      {st && !token && (
        <details className="toggle">
          <summary className="small">每天自動同步（下次到店教練幫你設定，約 1 分鐘）</summary>
          <ol className="small">
            <li>「捷徑」App → 下方「自動化」→ 右上「＋」</li>
            <li>「特定時間」→ 22:00、每天 →「立即執行」</li>
            <li>選「宥芯同步」→ 完成</li>
          </ol>
        </details>
      )}
      {st && !nutrition && <p className="muted small">目前只會存安靜心率；步數、活動、靜息與膳食能量要等教練開放熱量功能才會存。</p>}
      {st && !token && (
        <div className="row">
          <button className="btn ghost" disabled={busy} onClick={issue}>重新產生同步碼</button>
          {confirmOff
            ? <><button className="btn danger" disabled={busy} onClick={off}>確定停用</button><button className="btn ghost" onClick={() => setConfirmOff(false)}>取消</button></>
            : <button className="btn ghost" onClick={() => setConfirmOff(true)}>停用</button>}
        </div>
      )}
      {st && !token && <p className="muted small">換手機或懷疑同步碼外流時按「重新產生」，舊的會立刻失效，捷徑裡也要換成新的。已同步的資料不會被刪掉。</p>}
      {msg && <p className="small">{msg}</p>}
      <p className="muted small">Android 目前不支援自動同步，請在下方手動填。</p>
    </section>
  )
}
