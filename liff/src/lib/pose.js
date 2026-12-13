// MediaPipe Pose Landmarker（Apache 2.0）：從 CDN 動態載入，只有用到動作分析才下載
// 影片在瀏覽器裡逐格分析，不會上傳。與 VBT 工具使用同一版 tasks-vision。
const VER = '0.10.14'
const BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/vision_bundle.mjs`
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/wasm`
const MODEL = (m) => `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${m}/float16/1/pose_landmarker_${m}.task`

export const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32], [0, 11], [0, 12]]

let lib = null
const cache = {}
let tsBase = 0

/** model: 'lite'（即時）或 'full'（影片分析，較準） */
export async function getLandmarker(model = 'full') {
  if (cache[model]) return cache[model]
  lib ||= await import(/* @vite-ignore */ BUNDLE)
  const fs = await lib.FilesetResolver.forVisionTasks(WASM)
  let last
  for (const delegate of ['GPU', 'CPU']) {
    try {
      cache[model] = await lib.PoseLandmarker.createFromOptions(fs, {
        baseOptions: { modelAssetPath: MODEL(model), delegate }, runningMode: 'VIDEO', numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      })
      return cache[model]
    } catch (e) { last = e }
  }
  throw last
}

// 先縮小再辨識：骨架點是 0～1 的比例座標，縮小不影響換回原尺寸，但每格運算少很多
const SMALL_H = 480
let small = null
function shrink(source, W, H) {
  if (H <= SMALL_H) return source
  small ||= document.createElement('canvas')
  const h = SMALL_H, w = Math.round((W * h) / H)
  if (small.width !== w || small.height !== h) { small.width = w; small.height = h }
  small.getContext('2d').drawImage(source, 0, 0, w, h)
  return small
}

/** 偵測一格；回傳原尺寸像素座標的 33 點或 null（時間戳要遞增） */
export function detect(lm, source, W, H) {
  tsBase = Math.max(tsBase + 1, Math.round(performance.now()))
  const res = lm.detectForVideo(shrink(source, W, H), tsBase)
  const p = res.landmarks?.[0]
  return p ? p.map((q) => ({ x: q.x * W, y: q.y * H, v: q.visibility ?? 1 })) : null
}

const seek = (v, t) => new Promise((ok) => {
  const done = () => { v.removeEventListener('seeked', done); ok() }
  v.addEventListener('seeked', done)
  v.currentTime = t
})

/** 分析設定：快速（手機）＝輕量模型、每秒 15 格；精準＝完整模型、每秒 30 格 */
export const QUALITY = {
  quick: { label: '快速', model: 'lite', fps: 15 },
  precise: { label: '精準', model: 'full', fps: 30 },
  // 快速檢測：每一格都要（慢動作影片可到 240 fps）；不支援邊播邊分析時退回每秒 60 格
  test: { label: '逐格', model: 'full', fps: 240, seekFps: 60 },
}
export const defaultQuality = () => (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 'quick' : 'precise')

/**
 * 邊播邊分析（requestVideoFrameCallback）；不支援或 1.5 秒沒有畫面就改用逐格跳轉
 * 播放速度自動調整：依每格辨識花的時間，調到剛好來得及每秒取 fps 格（0.25×～4×）
 */
export async function analyzeVideo(video, { quality = 'precise', onProgress, signal } = {}) {
  const q = QUALITY[quality] ?? QUALITY.precise
  const lm = await getLandmarker(q.model)
  const W = video.videoWidth, H = video.videoHeight, dur = video.duration
  const step = 1 / q.fps
  const frames = await playThrough(video, lm, { W, H, dur, step, onProgress, signal }).catch((e) => {
    if (e.message === 'ABORTED') throw e
    return null
  })
  if (frames && frames.length >= Math.min(10, dur * q.fps * 0.5)) { console.info('[pose] play', frames.length); return { frames, W, H, method: 'play' } }
  console.info('[pose] 改用逐格跳轉')
  return { frames: await seekThrough(video, lm, { W, H, dur, step: 1 / (q.seekFps ?? q.fps), onProgress, signal }), W, H, method: 'seek' }
}

function playThrough(video, lm, { W, H, dur, step, onProgress, signal }) {
  if (!('requestVideoFrameCallback' in HTMLVideoElement.prototype)) return Promise.reject(new Error('NO_RVFC'))
  return new Promise((ok, fail) => {
    const frames = []
    let last = -Infinity, alive = true, watchdog = 0, cost = null
    const finish = (err) => {
      if (!alive) return
      alive = false; clearTimeout(watchdog); video.pause()
      video.removeEventListener('ended', onEnd)
      err ? fail(err) : ok(frames)
    }
    const arm = () => { clearTimeout(watchdog); watchdog = setTimeout(() => finish(new Error('STALLED')), 1500) }
    const onEnd = () => finish()
    const onFrame = (_, meta) => {
      if (!alive) return
      if (signal?.aborted) return finish(new Error('ABORTED'))
      arm()
      const t = meta.mediaTime
      if (t - last >= step * 0.9) {
        last = t
        const t0 = performance.now()
        try { frames.push({ t: Math.round(t * 1000) / 1000, lm: detect(lm, video, W, H) }) } catch { /* 單格失敗略過 */ }
        const ms = performance.now() - t0
        cost = cost == null ? ms : cost * 0.8 + ms * 0.2
        // 每秒能辨識幾格 × 0.7 安全係數 ÷ 每秒要取幾格 = 可以播多快
        video.playbackRate = Math.min(4, Math.max(0.0625, ((1000 / Math.max(cost, 5)) * 0.7 * step)))
        onProgress?.(Math.min(1, t / dur))
      }
      video.requestVideoFrameCallback(onFrame)
    }
    video.addEventListener('ended', onEnd)
    video.muted = true; video.loop = false
    video.currentTime = 0
    video.playbackRate = 1
    video.requestVideoFrameCallback(onFrame)
    arm()
    video.play().catch(finish)
  })
}

async function seekThrough(video, lm, { W, H, dur, step, onProgress, signal }) {
  const frames = []
  video.pause()
  for (let t = 0; t <= dur; t += step) {
    if (signal?.aborted) throw new Error('ABORTED')
    await seek(video, Math.min(t, dur - 0.001))
    frames.push({ t: Math.round(t * 1000) / 1000, lm: detect(lm, video, W, H) })
    onProgress?.(Math.min(1, t / dur))
  }
  return frames
}

/** 在 canvas 畫骨架（線條顏色可依側別區分） */
export function drawPose(ctx, lm, { color = '#7CD992', joint = '#fff', angles = false, hide = null, trail = null, plumbX = null } = {}) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  if (!lm) return
  const r = Math.max(3, ctx.canvas.width / 200)
  drawPath(ctx, trail, plumbX, r)
  ctx.lineWidth = r
  ctx.strokeStyle = color
  for (const [a, b] of BONES) {
    if ((lm[a].v ?? 1) < 0.3 || (lm[b].v ?? 1) < 0.3 || hide?.has(a) || hide?.has(b)) continue
    ctx.beginPath(); ctx.moveTo(lm[a].x, lm[a].y); ctx.lineTo(lm[b].x, lm[b].y); ctx.stroke()
  }
  ctx.fillStyle = joint
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]) {
    if ((lm[i].v ?? 1) < 0.3) continue
    if (hide?.has(i)) continue
    ctx.beginPath(); ctx.arc(lm[i].x, lm[i].y, r, 0, Math.PI * 2); ctx.fill()
  }
  // 被擋住、位置是模型猜的點：只畫空心灰圈，不連線、不標角度
  if (hide?.size) {
    ctx.strokeStyle = 'rgba(200,200,200,.8)'; ctx.lineWidth = Math.max(1.5, r / 2)
    for (const i of hide) { ctx.beginPath(); ctx.arc(lm[i].x, lm[i].y, r * 1.6, 0, Math.PI * 2); ctx.stroke() }
  }
  if (angles) drawAngles(ctx, lm, hide)
}

/**
 * 槓（或啞鈴）軌跡：最近走過的點連成線，越舊越淡；plumbX＝中足垂直線（虛線）
 */
export function drawPath(ctx, trail, plumbX, r = 3) {
  if (plumbX != null) {
    ctx.save()
    ctx.setLineDash([r * 3, r * 2]); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = Math.max(1.5, r / 2)
    ctx.beginPath(); ctx.moveTo(plumbX, 0); ctx.lineTo(plumbX, ctx.canvas.height); ctx.stroke()
    ctx.restore()
  }
  if (!trail?.length) return
  ctx.save()
  ctx.lineWidth = r; ctx.lineCap = 'round'
  for (let i = 1; i < trail.length; i++) {
    ctx.strokeStyle = `rgba(255,196,0,${0.25 + (0.75 * i) / trail.length})`
    ctx.beginPath(); ctx.moveTo(trail[i - 1].x, trail[i - 1].y); ctx.lineTo(trail[i].x, trail[i].y); ctx.stroke()
  }
  const p = trail.at(-1)
  ctx.fillStyle = '#FFC400'; ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.8, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

const ANG_JOINTS = [
  // [近端, 關節, 遠端, 名稱]；左右各一（MediaPipe 的 left＝人體左側）
  [23, 11, 13, '肩'], [11, 13, 15, '肘'], [11, 23, 25, '髖'], [23, 25, 27, '膝'], [25, 27, 31, '踝'],
]
const deg = (a, b, c) => {
  const v1 = [a.x - b.x, a.y - b.y], v2 = [c.x - b.x, c.y - b.y]
  const n = Math.hypot(...v1) * Math.hypot(...v2)
  return n ? (Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / n))) * 180) / Math.PI : null
}

/**
 * 在骨架上標出畫面中的 2D 角度：側拍≈矢狀面、正拍≈額狀面
 * 關節角＝三點夾角（180＝打直）；軀幹＝肩中點－髖中點與鉛直線夾角；肩線／骨盆線＝與水平線夾角
 */
export function drawAngles(ctx, lm, hide = null) {
  if (!lm) return
  const fs = Math.max(12, Math.round(ctx.canvas.width / 28))
  ctx.font = `bold ${fs}px system-ui, sans-serif`
  ctx.textBaseline = 'middle'
  const label = (x, y, text, color) => {
    const w = ctx.measureText(text).width + fs * 0.5
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x, y - fs * 0.65, w, fs * 1.3)
    ctx.fillStyle = color; ctx.fillText(text, x + fs * 0.25, y)
  }
  const ok = (...i) => i.every((k) => (lm[k].v ?? 1) >= 0.5 && !hide?.has(k))
  for (const side of [0, 1]) {
    const color = side === 0 ? '#FFD166' : '#7FDBFF'
    const off = side === 0 ? fs * 0.6 : -fs * 3.6
    for (const [a, b, c, name] of ANG_JOINTS) {
      const [A, B, C] = [a + side, b + side, c + side]
      if (!ok(A, B, C)) continue
      const d = deg(lm[A], lm[B], lm[C])
      if (d != null) label(lm[B].x + off, lm[B].y, `${name}${Math.round(d)}°`, color)
    }
  }
  if (ok(11, 12, 23, 24)) {
    const sh = { x: (lm[11].x + lm[12].x) / 2, y: (lm[11].y + lm[12].y) / 2 }
    const hp = { x: (lm[23].x + lm[24].x) / 2, y: (lm[23].y + lm[24].y) / 2 }
    const trunk = (Math.atan2(Math.abs(sh.x - hp.x), hp.y - sh.y) * 180) / Math.PI
    const tilt = (a, b) => Math.round((Math.atan2(lm[b].y - lm[a].y, Math.abs(lm[b].x - lm[a].x)) * 180) / Math.PI * 10) / 10
    label((sh.x + hp.x) / 2 + fs * 0.6, (sh.y + hp.y) / 2, `軀幹${Math.round(trunk)}°`, '#fff')
    // 正拍才有意義的肩線、骨盆線傾斜（兩點水平距離夠大才顯示）
    if (Math.abs(lm[11].x - lm[12].x) > fs * 2) label(sh.x - fs * 2, sh.y - fs * 1.4, `肩線${tilt(12, 11)}°`, '#fff')
    if (Math.abs(lm[23].x - lm[24].x) > fs * 2) label(hp.x - fs * 2, hp.y + fs * 1.4, `骨盆${tilt(24, 23)}°`, '#fff')
  }
}

/** 找最接近時間 t 的那一格（frames 依時間排序） */
export function frameAt(frames, t) {
  let lo = 0, hi = frames.length - 1
  while (lo < hi) { const m = (lo + hi) >> 1; if (frames[m].t < t) lo = m + 1; else hi = m }
  if (lo > 0 && Math.abs(frames[lo - 1].t - t) < Math.abs(frames[lo].t - t)) lo--
  return frames[lo]
}
