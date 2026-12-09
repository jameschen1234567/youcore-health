// 快速檢測（熱身後身體狀況）：客戶頁卡片＋檢測工具頁 /admin/client/:id/tests
// 影片只在瀏覽器裡分析，不上傳；只存數字。客人在訓練頁「身體指標」看得到自己的結果。門檻未定，不顯示紅黃綠。
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { METRIC, TESTS, analyzeTest, eurOf, fmtVal, keysFor, mainKey, trialKeysFor, vsBaseline } from '../../lib/jump'
import { analyzeVideo, drawPose, frameAt } from '../../lib/pose'
import { deletePerf, listPerf, savePerf } from '../../lib/perfApi'
import { getProfileInfo } from '../../lib/training'
import { todayTaipei } from '../../lib/homework'
import PerfCard from '../../components/PerfCard'
import { ANGLE_NOTE, AngleToggle } from './AdminMotion'

const SHOOT = {
  cmj: '全身含腳底入鏡，雙手插腰；每次跳完站穩 1～2 秒再跳下一下。',
  sj: '蹲到約 90 度停住 2～3 秒，不要先往下沉，直接往上跳。',
  dj: '跳台和落地點都要入鏡；落地後盡快彈起。',
  sts: '椅子和全身都要入鏡；手交叉抱胸，用最快速度站起來，站穩再坐下。',
  sts_rep: '椅子和全身都要入鏡；手交叉抱胸，連續用最快速度坐到站。',
  stepup: '台階和全身都要入鏡；連續上下台階，左右腳輪流上。',
  sls: '先雙腳站好再開始錄，雙手插腰，聽口令抬起一隻腳（不要碰到支撐腳）；建議正面拍看左右晃動。每隻腳做 3 次取最好。',
}
const VIEW_TXT = { side: '側拍（鏡頭與身體呈 90 度）', front: '正面拍（鏡頭對著身體正前方）' }
const FRONT_NOTE = '正面指標：膝內夾＝膝額狀面投影角，＋往內、－往外；骨盆＋＝左邊高；軀幹與質心偏移＋＝往人的左邊。2D 角度適合篩檢與同一人追蹤，不等於 3D 膝外翻。'

/** 客戶頁卡片 */
export default function AdminTests({ profileId }) {
  const navigate = useNavigate()
  const [rows, setRows] = useState(null)
  const load = () => listPerf(profileId).then(setRows).catch(() => setRows(false))
  useEffect(() => { load() }, [profileId]) // eslint-disable-line react-hooks/exhaustive-deps
  async function remove(r) {
    if (!window.confirm(`刪掉 ${r.tested_on} ${TESTS[r.test].short} 的檢測？`)) return
    await deletePerf(profileId, r.id); load()
  }
  return (
    <>
      <section className="card">
        <div className="row spread head-row">
          <h2>快速檢測</h2>
          <button className="btn primary" onClick={() => navigate(`/admin/client/${profileId}/tests`)}>＋ 快速檢測</button>
        </div>
        {rows === false && <p className="error small">載入失敗</p>}
        {rows?.length === 0 && <p className="muted small">還沒有檢測紀錄。CMJ、SJ、Drop Jump、坐到站、連續登階、單腳站可以分析（側面或正面）；結果客人看得到。</p>}
      </section>
      {rows?.length > 0 && <PerfCard rows={rows} title="身體指標（客人看得到）" onDelete={remove} />}
    </>
  )
}

/** 檢測工具頁 */
export function TestTool() {
  const { id: profileId } = useParams()
  const navigate = useNavigate()
  const [info, setInfo] = useState(null)
  const [history, setHistory] = useState([])
  const [test, setTest] = useState('cmj')
  const [day, setDay] = useState(todayTaipei())
  const [box, setBox] = useState('')
  const [scaleSel, setScaleSel] = useState('auto')
  const [view, setView] = useState('side')
  const [leg, setLeg] = useState('L')
  const [eyes, setEyes] = useState('open')
  const [target, setTarget] = useState(30)
  const [src, setSrc] = useState(null)
  const [mode, setMode] = useState('idle') // idle | analyzing | done
  const [progress, setProgress] = useState(0)
  const [frames, setFrames] = useState(null)
  const [result, setResult] = useState(null)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [showAng, setShowAng] = useState(false)
  const angRef = useRef(false); angRef.current = showAng
  const videoRef = useRef(null), canvasRef = useRef(null)

  useEffect(() => {
    getProfileInfo(profileId).then(setInfo).catch(() => setInfo({}))
    listPerf(profileId).then(setHistory).catch(() => setHistory([]))
  }, [profileId])
  useEffect(() => {
    if (frames) setResult(analyzeTest(frames, { test, view, opts: { leg, target }, heightCm: info?.height_cm, timeScale: scaleSel === 'auto' ? 'auto' : Number(scaleSel), boxCm: box ? Number(box) : null }))
  }, [frames, test, view, leg, target, info, scaleSel, box])

  function pickFile(e) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    setFrames(null); setResult(null); setErr(''); setMode('idle')
    setSrc({ url: URL.createObjectURL(f), name: f.name })
  }

  async function run() {
    const v = videoRef.current
    if (!v || !src) return
    setMode('analyzing'); setErr(''); setProgress(0)
    try {
      if (v.readyState < 1) await new Promise((ok) => v.addEventListener('loadedmetadata', ok, { once: true }))
      const { frames: fr } = await analyzeVideo(v, { quality: test === 'sls' ? 'precise' : 'test', onProgress: setProgress })
      setFrames(fr); v.pause(); v.currentTime = 0; setMode('done')
    } catch (e) {
      console.error(e)
      setErr('分析失敗：模型下載不了或影片格式不支援。請確認網路，或換一支影片。'); setMode('idle')
    }
  }

  useEffect(() => {
    const v = videoRef.current, c = canvasRef.current
    if (!v || !c || !frames || mode !== 'done') return
    const draw = () => {
      if (v.videoWidth && c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight }
      drawPose(c.getContext('2d'), frameAt(frames, v.currentTime)?.lm, { angles: angRef.current })
    }
    let raf = 0
    const tick = () => { draw(); raf = requestAnimationFrame(tick) }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [frames, mode])

  async function save() {
    setBusy(true); setErr('')
    try {
      await savePerf({ profile_id: profileId, test, view, opts: test === 'sls' ? { leg, eyes, target } : {}, tested_on: day, box_cm: TESTS[test].box ? box : null, trials: result.trials, best: result.best, info: result.info, note })
      navigate(`/admin/client/${profileId}`)
    } catch { setErr('儲存失敗，請稍後再試'); setBusy(false) }
  }

  const T = TESTS[test]
  const mk = mainKey(test, view)
  const sameKind = (r) => r.test === test && (r.view ?? 'side') === view && (test !== 'sls' || (r.opts?.leg === leg && r.opts?.eyes === eyes))
  const same = history.filter((r) => sameKind(r) && r.tested_on <= day)
  const cmp = result?.best ? vsBaseline(same, test, result.best[mk], null, mk) : null
  const other = test === 'sls' ? history.filter((r) => r.test === 'sls' && r.tested_on === day && r.opts?.leg !== leg && r.opts?.eyes === eyes).at(-1) : null
  const keys = keysFor(test, view), tkeys = trialKeysFor(test, view)
  const eur = result?.trials.length && (test === 'cmj' || test === 'sj')
    ? eurOf([...history, { test, tested_on: day, best: result.best }], day) : null

  return (
    <main className="page">
      <button className="back" onClick={() => navigate(`/admin/client/${profileId}`)}>‹ 回客戶頁</button>
      <h1>快速檢測</h1>
      <p className="muted small">影片只在這台裝置分析，不會上傳；只儲存數字。結果客人在訓練頁看得到。門檻還沒定。</p>

      <section className="card">
        <div className="chips">{Object.entries(TESTS).map(([k, t]) => <button key={k} className={`chip ${test === k ? 'on' : ''}`} onClick={() => setTest(k)}>{t.label}</button>)}</div>
        <div className="rhr-form wrap">
          <input className="search" type="date" value={day} max={todayTaipei()} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="檢測日期" />
          {T.box && <input className="search" type="number" inputMode="decimal" min="0" max="120" value={box} onChange={(e) => setBox(e.target.value)} placeholder={`${T.box} cm`} aria-label={`${T.box}（公分）`} />}
        </div>
        <p className="muted small">{info?.height_cm ? `身高 ${info.height_cm} cm（用來換算公分與速度）` : '⚠ 客人沒填身高：速度和公分都算不出來，請先到客人資料填身高。'}</p>
        <div className="chips motion-gap">
          <span className="small">慢動作倍率</span>
          {[['auto', '自動'], ['1', '1×'], ['2', '2×'], ['4', '4×'], ['8', '8×']].map(([k, l]) => <button key={k} className={`chip ${scaleSel === k ? 'on' : ''}`} onClick={() => setScaleSel(k)}>{l}</button>)}
        </div>
        <div className="chips motion-gap">
          <span className="small">拍攝角度</span>
          {['side', 'front'].map((k) => <button key={k} className={`chip ${view === k ? 'on' : ''}`} onClick={() => setView(k)}>{k === 'side' ? '側面' : '正面（左右不對稱）'}</button>)}
        </div>
        {test === 'sls' && (
          <div className="chips motion-gap">
            {[['L', '左腳站'], ['R', '右腳站']].map(([k, l]) => <button key={k} className={`chip ${leg === k ? 'on' : ''}`} onClick={() => setLeg(k)}>{l}</button>)}
            {[['open', '睜眼'], ['closed', '閉眼']].map(([k, l]) => <button key={k} className={`chip ${eyes === k ? 'on' : ''}`} onClick={() => setEyes(k)}>{l}</button>)}
            {[10, 30].map((k) => <button key={k} className={`chip ${target === k ? 'on' : ''}`} onClick={() => setTarget(k)}>{k} 秒</button>)}
          </div>
        )}
        <p className="muted small">拍攝：手機固定、鏡頭約在髖部高度、{VIEW_TXT[view]}。{SHOOT[test]}</p>
        {test === 'sls' && <p className="muted small">停止計時：抬起的腳碰地、支撐腳移動（＞5 cm）或到達目標秒數。晃動是影片估的質心（不是測力板的壓力中心），只適合同一個人前後、左右腳比較；秒數可參考 Springer 2007 年齡常模、Vellas 1997（未滿 5 秒）。</p>}
        {!T.jump && test !== 'sls' && <p className="muted small">坐到站、登階用一般錄影就可以；如果用慢動作拍，請手動選倍率（自動判斷只適用跳躍類）。</p>}
        {T.jump && <p className="muted small">跳躍類請用 iPhone「慢動作」拍（120／240 fps），一般錄影每秒 30 格，高度誤差約 ±4～5 cm。</p>}
      </section>

      <section className="card">
        <label className="btn">選影片<input type="file" accept="video/*" hidden onChange={pickFile} /></label>
        <div className="motion-stage">
          <video ref={videoRef} src={src?.url} playsInline controls={mode === 'done'} preload="auto" muted />
          <canvas ref={canvasRef} />
          {mode === 'done' && <AngleToggle on={showAng} onChange={setShowAng} />}
        </div>
        {showAng && mode === 'done' && <p className="muted small">{ANGLE_NOTE}</p>}
        {src && mode === 'idle' && <button className="btn primary" onClick={run}>開始分析（逐格）</button>}
        {mode === 'analyzing' && <p className="small">分析中… {Math.round(progress * 100)}%（逐格分析，慢動作影片會比較久）</p>}
        {err && <p className="error small">{err}</p>}
      </section>

      {result && (
        <section className="card">
          <h2>結果：{T.label}</h2>
          {result.info.error && <p className="error small">{result.info.error}</p>}
          {!result.info.error && (
            <p className="muted small">
              每秒 {result.info.fps} 格・時間倍率 {result.info.k}×{result.info.g_est ? `・重力檢查 ${result.info.g_est} m/s²（應接近 9.81）` : ''}
            </p>
          )}
          {result.info.warnings?.map((w) => <p key={w} className="error small">{w}</p>)}
          {result.trials.length > 0 && (
            <>
              <table className="motion-table small">
                <tbody>
                  {test === 'sls' && <tr><td>停止原因</td><td><b>{result.best.reason}</b></td></tr>}
                  {keys.map((k) => <tr key={k}><td>{METRIC[k].label}</td><td><b>{fmtVal(result.best[k], k)}</b></td></tr>)}
                  {eur != null && view === 'side' && <tr><td>EUR（同一天 CMJ ÷ SJ）</td><td><b>{eur}</b></td></tr>}
                  {cmp && (view === 'front' && test !== 'sls'
                    ? cmp.diff != null && <tr><td>{METRIC[mk].label}比前 {cmp.n} 次中位數（{cmp.base}）</td><td><b>{cmp.diff > 0 ? '+' : ''}{cmp.diff} {METRIC[mk].unit}</b></td></tr>
                    : cmp.pct != null && <tr><td>{METRIC[mk].label}比前 {cmp.n} 次中位數（{cmp.base}）</td><td><b>{cmp.pct > 0 ? '+' : ''}{cmp.pct}%</b></td></tr>)}
                  {other && <tr><td>同一天{other.opts.leg === 'L' ? '左' : '右'}腳站（{eyes === 'open' ? '睜眼' : '閉眼'}）</td><td><b>{fmtVal(other.best.hold_s, 'hold_s')}・{fmtVal(other.best.sway_v, 'sway_v')}</b></td></tr>}
                </tbody>
              </table>
              {view === 'front' && test !== 'sls' && <p className="muted small">{FRONT_NOTE}</p>}
              <h3 className="small">{T.reps ? '每一下' : '每一次'}（點數字跳到那一段）</h3>
              <div className="motion-scroll">
                <table className="motion-table small">
                  <thead><tr><th>#</th>{tkeys.map((k) => <th key={k}>{METRIC[k].label}</th>)}</tr></thead>
                  <tbody>
                    {result.trials.map((t, i) => (
                      <tr key={i}>
                        <td><button className="chip small" onClick={() => { const v = videoRef.current; v.pause(); v.currentTime = Math.max(0, t.t - 0.5) }}>{i + 1}</button></td>
                        {tkeys.map((k) => <td key={k}>{fmtVal(t[k], k)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.trials.filter((t) => t.flag).map((t) => <p key={t.t} className="error small">第 {result.trials.indexOf(t) + 1} 次：{t.flag}</p>)}
              {T.reps && <p className="muted small">掉速＝（最快一下 − 該下）÷ 最快一下。「掉多少算結束」的門檻還沒定。</p>}
              <textarea className="search motion-note" rows="3" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="備註（例如：昨晚睡 5 小時、腿還痠）" />
              <button className="btn primary" disabled={busy} onClick={save}>{busy ? '儲存中…' : '儲存到客人紀錄'}</button>
            </>
          )}
        </section>
      )}
    </main>
  )
}
