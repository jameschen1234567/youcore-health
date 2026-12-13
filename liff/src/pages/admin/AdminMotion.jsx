// 動作分析（只給管理員）：客戶頁的紀錄卡片＋分析工具頁 /admin/client/:id/motion
// 影片只在瀏覽器裡跑 MediaPipe，不上傳；只存數字、勾選與備註。門檻還沒定，所以不顯示紅黃綠。
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { EQUIPMENT, EXERCISES, EX_EQUIP, EX_VIEWS, MANUAL_CHECKS, VIEWS, analyzeMotion, barPoint, fmtMetric, hiddenJoints, legRefs, metricsFor, midfootX } from '../../lib/motion'
import { QUALITY, analyzeVideo, defaultQuality, detect, drawPose, frameAt, getLandmarker } from '../../lib/pose'
import { deleteMotion, listMotion, saveMotion } from '../../lib/motionApi'
import { getProfileInfo } from '../../lib/training'
import { todayTaipei } from '../../lib/homework'
import { fmtDate } from '../../lib/format'


/** 客戶頁卡片：歷次分析 */
export default function AdminMotion({ profileId }) {
  const navigate = useNavigate()
  const [rows, setRows] = useState(null)
  const load = () => listMotion(profileId).then(setRows).catch(() => setRows(false))
  useEffect(() => { load() }, [profileId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function remove(r) {
    if (!window.confirm(`刪掉 ${fmtDate(r.recorded_on)} ${EXERCISES[r.exercise]} 的分析？`)) return
    await deleteMotion(profileId, r.id); load()
  }

  return (
    <section className="card">
      <div className="row spread head-row">
        <h2>動作分析</h2>
        <button className="btn primary" onClick={() => navigate(`/admin/client/${profileId}/motion`)}>＋ 分析影片</button>
      </div>
      {rows === false && <p className="error small">載入失敗</p>}
      {rows?.length === 0 && <p className="muted small">還沒有分析紀錄。深蹲、站姿肩推、硬舉、六角槓硬舉、臥推、划船、弓箭步、保加利亞分腿蹲可以分析（槓鈴／啞鈴／繩索／徒手）；影片不會上傳。</p>}
      {rows?.map((r) => {
        const list = metricsFor(r.exercise, r.view) ?? []
        const checks = MANUAL_CHECKS[r.exercise] ?? []
        return (
          <details key={r.id} className="toggle motion-rec">
            <summary>
              <b>{fmtDate(r.recorded_on)}</b> {EXERCISES[r.exercise]}・{EQUIPMENT[r.equipment] ?? '槓鈴'}・{VIEWS[r.view]}{r.load_kg != null ? `・${r.load_kg} kg` : ''}・{r.reps.length} 下
            </summary>
            <table className="motion-table small">
              <thead><tr><th>項目</th><th>中位數</th></tr></thead>
              <tbody>
                {list.map((m) => <tr key={m.key}><td>{m.code ? `${m.code} ` : ''}{m.label}{m.est ? '（估計）' : ''}</td><td>{fmtMetric(r.summary?.[m.key], m)}</td></tr>)}
                {checks.map((c) => <tr key={c.key}><td>{c.key} {c.label}</td><td>{r.checks?.[c.key] === true ? '有做到' : r.checks?.[c.key] === false ? '沒做到' : '未勾'}</td></tr>)}
              </tbody>
            </table>
            {r.note && <p className="small">備註：{r.note}</p>}
            <button className="link-btn danger-text small" onClick={() => remove(r)}>刪除</button>
          </details>
        )
      })}
    </section>
  )
}

/** 分析工具頁 */
export function MotionTool() {
  const { id: profileId } = useParams()
  const navigate = useNavigate()
  const [info, setInfo] = useState(null)
  const [exercise, setExercise] = useState('squat')
  const [view, setView] = useState('side')
  const [saveMsg, setSaveMsg] = useState('')
  const [equipment, setEquipment] = useState('barbell')
  const [day, setDay] = useState(todayTaipei())
  const [load, setLoad] = useState('')
  const [src, setSrc] = useState(null) // { url, name, recorded? }
  const [mode, setMode] = useState('idle') // idle | live | recording | analyzing | done
  const [progress, setProgress] = useState(0)
  const [err, setErr] = useState('')
  const [frames, setFrames] = useState(null)
  const [result, setResult] = useState(null)
  const [checks, setChecks] = useState({})
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [quality, setQuality] = useState(defaultQuality)
  const [showAng, setShowAng] = useState(false)
  const [showPath, setShowPath] = useState(true)
  const angRef = useRef(false); angRef.current = showAng
  const viewRef = useRef('side'); viewRef.current = view
  const [cam, setCam] = useState('environment') // environment＝後鏡頭、user＝前鏡頭
  const [used, setUsed] = useState(null) // { q: 'quick' | 'precise' | 'live', sec }
  const videoRef = useRef(null), canvasRef = useRef(null), liveRef = useRef({})

  useEffect(() => { getProfileInfo(profileId).then(setInfo).catch(() => setInfo({})) }, [profileId])
  useEffect(() => () => stopLive(), [])
  useEffect(() => { if (!EX_VIEWS[exercise].includes(view)) setView(EX_VIEWS[exercise][0]) }, [exercise, view])
  useEffect(() => { if (!EX_EQUIP[exercise].includes(equipment)) setEquipment(EX_EQUIP[exercise][0]) }, [exercise, equipment])
  // 換動作或角度：已經有骨架資料就直接重算
  useEffect(() => { if (frames) setResult(analyzeMotion(frames, { exercise, view, heightCm: info?.height_cm, loadKg: load })) }, [frames, exercise, view, info, load])

  function pickFile(e) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    stopLive(); reset()
    setSrc({ url: URL.createObjectURL(f), name: f.name })
  }
  function reset() { setFrames(null); setResult(null); setErr(''); setProgress(0); setMode('idle') }

  // ── 即時鏡頭＋錄影 ──
  async function startLive(facing = cam) {
    reset(); setSrc(null); setCam(facing)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } })
      liveRef.current.stream = stream
      const v = videoRef.current
      v.srcObject = stream; v.muted = true; await v.play()
      setMode('live')
      const lm = await getLandmarker('lite')
      const loop = () => {
        if (!liveRef.current.stream) return
        const c = canvasRef.current
        if (v.videoWidth && c) {
          if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight }
          try {
            const p = detect(lm, v, v.videoWidth, v.videoHeight)
            const L = liveRef.current
            // 側面拍：每 30 格用最近畫面更新站直時的腿長基準，被擋住的膝踝不畫
            if (p) { (L.recent ||= []).push(p); if (L.recent.length > 300) L.recent.shift() }
            if (p && L.recent.length % 30 === 0) L.refs = legRefs(L.recent)
            drawPose(c.getContext('2d'), p, { angles: angRef.current, hide: viewRef.current === 'side' ? hiddenJoints(p, L.refs) : null })
            if (L.recFrames) L.recFrames.push({ t: Math.round(performance.now() - L.recStart) / 1000, lm: p })
          } catch { /* 單格失敗略過 */ }
        }
        liveRef.current.raf = requestAnimationFrame(loop)
      }
      loop()
    } catch {
      setErr('打不開鏡頭：請允許相機權限。LINE 裡打不開的話，改用 Safari／Chrome 開後台。')
      stopLive()
    }
  }
  function startRec() {
    const { stream } = liveRef.current
    if (!stream || typeof MediaRecorder === 'undefined') return setErr('這個瀏覽器不支援錄影，請改用「選影片」。')
    const type = ['video/mp4', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) ?? ''
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
    const chunks = []
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType || 'video/mp4' })
      const fr = liveRef.current.recFrames ?? []
      liveRef.current.recFrames = null
      stopLive()
      setSrc({ url: URL.createObjectURL(blob), name: `motion_${day}.${(rec.mimeType || '').includes('webm') ? 'webm' : 'mp4'}`, recorded: true })
      // 錄影時的即時骨架直接拿來用，馬上出結果；要更準再按「精準重算」
      if (fr.filter((f) => f.lm).length >= 10) { setFrames(fr); setUsed({ q: 'live', sec: 0 }); setMode('done') } else setMode('idle')
    }
    liveRef.current.rec = rec
    liveRef.current.recFrames = []; liveRef.current.recStart = performance.now()
    rec.start(); setMode('recording')
  }
  // 存錄影檔：手機（iOS／Android）用分享選單，裡面有「儲存影片」；不支援就改成下載
  async function saveVideo() {
    setSaveMsg('')
    try {
      const blob = await fetch(src.url).then((r) => r.blob())
      const file = new File([blob], src.name, { type: blob.type || 'video/mp4' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] })
        return
      }
      const a = document.createElement('a')
      a.href = src.url; a.download = src.name
      document.body.appendChild(a); a.click(); a.remove()
      setSaveMsg('已開始下載；如果沒反應（例如在 LINE 裡開），請改用 Safari／Chrome 開後台再錄。')
    } catch (e) {
      if (e?.name !== 'AbortError') setSaveMsg('存不下來：請改用 Safari／Chrome 開後台再錄。')
    }
  }
  function stopRec() { liveRef.current.rec?.state === 'recording' && liveRef.current.rec.stop() }
  function stopLive() {
    const L = liveRef.current
    cancelAnimationFrame(L.raf)
    L.stream?.getTracks().forEach((t) => t.stop())
    L.stream = null
    if (videoRef.current) videoRef.current.srcObject = null
    canvasRef.current?.getContext('2d').clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
  }

  // ── 分析影片 ──
  async function run(q = quality) {
    const v = videoRef.current
    if (!v || !src) return
    setMode('analyzing'); setErr(''); setProgress(0)
    const t0 = performance.now()
    try {
      if (v.readyState < 1) await new Promise((ok) => v.addEventListener('loadedmetadata', ok, { once: true }))
      if (!Number.isFinite(v.duration)) { v.currentTime = 1e9; await new Promise((ok) => v.addEventListener('durationchange', ok, { once: true })) } // 錄影檔有時沒有長度
      const { frames: fr } = await analyzeVideo(v, { quality: q, onProgress: setProgress })
      setFrames(fr); setUsed({ q, sec: Math.round((performance.now() - t0) / 1000) })
      v.pause(); v.currentTime = 0; setMode('done')
    } catch (e) {
      console.error(e)
      setErr('分析失敗：模型下載不了或影片格式不支援。請確認網路，或換一支影片。'); setMode('idle')
    }
  }

  // 播放時把骨架疊上去
  useEffect(() => {
    const v = videoRef.current, c = canvasRef.current
    if (!v || !c || !frames || mode !== 'done') return
    const refs = view === 'side' ? legRefs(frames.map((f) => f.lm)) : null
    // 軌跡：最近 2 秒槓（或啞鈴）走過的點；側面站姿動作加中足垂直線（用第一個有骨架的畫面）
    const side = result?.info.side === 'right' ? 1 : 0
    const firstLm = frames.find((f) => f.lm)?.lm
    const plumbX = view === 'side' && ['squat', 'press', 'deadlift', 'hexbar'].includes(exercise) && firstLm ? midfootX(firstLm, side) : null
    const draw = () => {
      if (v.videoWidth && c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight }
      const t = v.currentTime
      const lm = frameAt(frames, t)?.lm
      const trail = showPath ? frames.filter((f) => f.lm && f.t <= t && f.t >= t - 2).map((f) => barPoint(f.lm, exercise, view, side)) : null
      drawPose(c.getContext('2d'), lm, { angles: angRef.current, hide: refs ? hiddenJoints(lm, refs) : null, trail, plumbX: showPath ? plumbX : null })
    }
    let raf = 0
    const tick = () => { draw(); raf = requestAnimationFrame(tick) }
    tick()
    v.addEventListener('seeked', draw)
    return () => { cancelAnimationFrame(raf); v.removeEventListener('seeked', draw) }
  }, [frames, mode, view, exercise, result, showPath])

  async function save() {
    setBusy(true); setErr('')
    try {
      await saveMotion({ profile_id: profileId, exercise, view, equipment, recorded_on: day, load_kg: load, reps: result.reps, summary: { ...result.summary, _info: { ...result.info, quality: used?.q } }, checks, note })
      navigate(`/admin/client/${profileId}`)
    } catch { setErr('儲存失敗，請稍後再試'); setBusy(false) }
  }

  const list = metricsFor(exercise, view) ?? []
  const live = mode === 'live' || mode === 'recording'
  return (
    <main className="page">
      <button className="back" onClick={() => navigate(`/admin/client/${profileId}`)}>‹ 回客戶頁</button>
      <h1>動作分析</h1>
      <p className="muted small">影片只在這台裝置分析，不會上傳；只儲存數字。數字是估計值，評分門檻還沒定。</p>

      <section className="card">
        <div className="chips">{Object.entries(EXERCISES).map(([k, l]) => <button key={k} className={`chip ${exercise === k ? 'on' : ''}`} onClick={() => setExercise(k)}>{l}</button>)}</div>
        <div className="chips motion-gap">{EX_EQUIP[exercise].map((k) => <button key={k} className={`chip ${equipment === k ? 'on' : ''}`} onClick={() => setEquipment(k)}>{EQUIPMENT[k]}</button>)}</div>
        <div className="chips motion-gap">{EX_VIEWS[exercise].map((k) => <button key={k} className={`chip ${view === k ? 'on' : ''}`} onClick={() => setView(k)}>{VIEWS[k]}</button>)}</div>
        <div className="rhr-form wrap">
          <input className="search" type="date" value={day} max={todayTaipei()} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="拍攝日期" />
          <input className="search" type="number" inputMode="decimal" min="0" max="500" value={load} onChange={(e) => setLoad(e.target.value)} placeholder="重量 kg" aria-label="重量（公斤）" />
        </div>
        <p className="muted small">{info?.height_cm ? `身高 ${info.height_cm} cm（用來換算公分）` : '客人沒填身高：公分的項目算不出來，角度和秒數照算。'}</p>
        <div className="chips motion-gap">
          <span className="small">分析模式</span>
          {Object.entries(QUALITY).filter(([k]) => k !== 'test').map(([k, q]) => <button key={k} className={`chip ${quality === k ? 'on' : ''}`} onClick={() => setQuality(k)}>{q.label}</button>)}
        </div>
        <p className="muted small">快速：輕量模型、每秒 15 格，手機用；精準：完整模型、每秒 30 格，電腦或要存正式紀錄時用。</p>
        <p className="muted small">拍攝：手機固定、鏡頭約在髖部高度、全身含腳底入鏡；側面要與身體呈 90 度。臥推、划船拍側面，鏡頭對準軀幹高度；弓箭步正面請站在前腳正前方。六角槓硬舉側面會被槓片擋住膝踝，要看膝蓋請加拍正面。</p>
      </section>

      <section className="card">
        <div className="row motion-gap">
          <label className="btn">選影片<input type="file" accept="video/*" hidden onChange={pickFile} /></label>
          {!live && <button className="btn" onClick={() => startLive()}>開鏡頭</button>}
          {mode === 'live' && <button className="btn primary" onClick={startRec}>● 開始錄影</button>}
          {mode === 'recording' && <button className="btn primary" onClick={stopRec}>■ 停止並分析</button>}
          {mode === 'live' && <button className="btn" onClick={() => { stopLive(); startLive(cam === 'user' ? 'environment' : 'user') }}>⇄ 換{cam === 'user' ? '後' : '前'}鏡頭</button>}
          {live && <button className="btn ghost" onClick={() => { stopLive(); setMode('idle') }}>關鏡頭</button>}
        </div>
        <div className="motion-stage">
          <video ref={videoRef} src={live ? undefined : src?.url} playsInline controls={mode === 'done'} preload="auto" />
          <canvas ref={canvasRef} />
          {(live || mode === 'done') && <AngleToggle on={showAng} onChange={setShowAng} />}
          {mode === 'done' && <button type="button" className={`motion-ang motion-path ${showPath ? 'on' : ''}`} aria-pressed={showPath} onClick={() => setShowPath(!showPath)}>軌跡 {showPath ? '開' : '關'}</button>}
        </div>
        {showAng && (live || mode === 'done') && <p className="muted small">{ANGLE_NOTE}</p>}
        {showPath && mode === 'done' && <p className="muted small">黃線＝最近 2 秒槓（或啞鈴）走過的路線：深蹲看肩、弓箭步看髖、其他看手腕。白色虛線＝中足垂直線（側面）。</p>}
        {live && <p className="muted small">{mode === 'recording' ? '錄影中…' : '鏡頭畫面上的骨架是即時預覽；錄完會直接用錄影時的骨架出結果。'}</p>}
        {src && mode === 'idle' && <button className="btn primary" onClick={() => run()}>開始分析（{QUALITY[quality].label}）</button>}
        {mode === 'done' && used && (
          <p className="muted small">
            {used.q === 'live' ? '用錄影時的即時骨架（輕量模型）' : `${QUALITY[used.q].label}模式，花了 ${used.sec} 秒`}
            {used.q !== 'precise' && <> <button className="link-btn" onClick={() => run('precise')}>用精準模式重算</button></>}
          </p>
        )}
        {src?.recorded && <button className="btn small" onClick={saveVideo}>存到手機相簿</button>}
        {saveMsg && <p className="muted small">{saveMsg}</p>}
        {mode === 'analyzing' && <p className="small">分析中… {Math.round(progress * 100)}%（第一次要下載模型，會比較久）</p>}
        {err && <p className="error small">{err}</p>}
      </section>

      {result && (
        <section className="card">
          <h2>結果：{EXERCISES[exercise]}・{EQUIPMENT[equipment]}・{VIEWS[view]}</h2>
          {result.info.error === 'NO_POSE' && <p className="error small">影片裡抓不到人，請確認全身入鏡。</p>}
          {!result.info.error && result.reps.length === 0 && <p className="error small">沒切出完整的一下。請確認動作和角度選對了，影片要包含完整的起點和終點。</p>}
          {result.reps.length > 0 && (
            <>
              <p className="muted small">
                共 {result.reps.length} 下{result.info.side ? `・看的是${result.info.side === 'left' ? '左' : '右'}側` : ''}・比例尺：{result.info.scale === 'height' ? '身高換算' : result.info.scale === 'trunk' ? '軀幹長度換算（較粗略）' : '無（沒身高或沒有站直的畫面）'}
              </p>
              {result.info.legHidden > 0.2 && (
                <p className="error small">
                  有 {Math.round(result.info.legHidden * 100)}% 的畫面膝、踝被擋住（常見是槓片或箱子），位置是模型猜的，畫面上以灰圈表示；膝踝相關數字在擋住太多的那幾下不顯示。
                  {exercise === 'hexbar' || exercise === 'deadlift' ? '要看膝蓋請改拍正面，或把鏡頭放在斜前方約 30 度、避開槓片。' : '請換個角度避開遮擋物。'}
                </p>
              )}
              <div className="chips">
                {result.reps.map((r) => <button key={r.n} className="chip" onClick={() => { const v = videoRef.current; v.pause(); v.currentTime = r.start_t }}>第 {r.n} 下</button>)}
              </div>
              <div className="motion-scroll">
                <table className="motion-table small">
                  <thead><tr><th>項目</th><th>中位數</th>{result.reps.map((r) => <th key={r.n}>#{r.n}</th>)}</tr></thead>
                  <tbody>
                    {list.map((m) => (
                      <tr key={m.key}>
                        <td title={m.hint}>{m.code ? `${m.code} ` : ''}{m.label}{m.est ? '（估計）' : ''}{m.hint && <span className="muted"><br />{m.hint}</span>}</td>
                        <td><b>{fmtMetric(result.summary[m.key], m)}</b></td>
                        {result.reps.map((r) => <td key={r.n}>{fmtMetric(r[m.key], m)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {exercise === 'press' && result.reps.some((r) => r.curve) && <PressCurve reps={result.reps} />}
              <h3 className="small">教練勾選（影片量不到的項目）</h3>
              {(MANUAL_CHECKS[exercise] ?? []).map((c) => (
                <div key={c.key} className="row motion-gap small">
                  <span className="motion-check-label">{c.key} {c.label}</span>
                  {[[true, '有做到'], [false, '沒做到']].map(([v, l]) => (
                    <button key={l} className={`chip ${checks[c.key] === v ? 'on' : ''}`} onClick={() => setChecks({ ...checks, [c.key]: checks[c.key] === v ? undefined : v })}>{l}</button>
                  ))}
                </div>
              ))}
              <textarea className="search motion-note" rows="3" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="備註（例如：第 3 下膝蓋內夾）" />
              <button className="btn primary" disabled={busy} onClick={save}>{busy ? '儲存中…' : '儲存到客人紀錄'}</button>
            </>
          )}
        </section>
      )}
    </main>
  )
}

// 肩推：每一下手腕在肩線上方幾公分（估計），疊在同一張圖比較
const CURVE_COLORS = ['#2E7D5B', '#E0A100', '#3B82C4', '#C0504D', '#7B5EA7', '#4BA3A3']
export function PressCurve({ reps }) {
  const rs = reps.filter((r) => r.curve?.length)
  const W = 320, H = 160, pad = 28
  const tMax = Math.max(...rs.flatMap((r) => r.curve.map((p) => p[0]))) || 1
  const hs = rs.flatMap((r) => r.curve.map((p) => p[1]))
  const lo = Math.min(0, ...hs), hi = Math.max(10, ...hs)
  const X = (t) => pad + (t / tMax) * (W - pad - 8)
  const Y = (h) => H - pad + 8 - ((h - lo) / (hi - lo)) * (H - pad - 8)
  return (
    <div className="motion-curve">
      <h3 className="small">槓／啞鈴（手腕）在肩線上方幾公分（估計）</h3>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="每一下手腕高度曲線">
        <line x1={pad} x2={W - 8} y1={Y(0)} y2={Y(0)} stroke="#999" strokeDasharray="4 3" />
        <text x={2} y={Y(0) + 4} fontSize="10" fill="#666">肩線</text>
        <text x={2} y={Y(hi) + 8} fontSize="10" fill="#666">{Math.round(hi)}</text>
        {rs.map((r, i) => (
          <polyline key={r.n} fill="none" strokeWidth="2" stroke={CURVE_COLORS[i % CURVE_COLORS.length]} points={r.curve.map(([t, h]) => `${X(t)},${Y(h)}`).join(' ')} />
        ))}
        <text x={W - 8} y={H - 4} fontSize="10" fill="#666" textAnchor="end">秒</text>
      </svg>
      <p className="muted small">{rs.map((r, i) => <span key={r.n} style={{ color: CURVE_COLORS[i % CURVE_COLORS.length] }}>● #{r.n} </span>)}</p>
    </div>
  )
}

export const ANGLE_NOTE = '角度是畫面上的 2D 角度：側拍≈矢狀面、正拍≈額狀面。黃色＝人體左側、藍色＝人體右側；關節角 180°＝打直，軀幹＝與鉛直線夾角，肩線／骨盆＝與水平線夾角。'

export function AngleToggle({ on, onChange }) {
  return <button type="button" className={`motion-ang ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => onChange(!on)}>角度 {on ? '開' : '關'}</button>
}
