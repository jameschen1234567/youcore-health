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
  return { frames: await seekThrough(video, lm, { W, H, dur, step, onProgress, signal }), W, H, method: 'seek' }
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
        video.playbackRate = Math.min(4, Math.max(0.25, ((1000 / Math.max(cost, 5)) * 0.7 * step)))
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
export function drawPose(ctx, lm, { color = '#7CD992', joint = '#fff' } = {}) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  if (!lm) return
  const r = Math.max(3, ctx.canvas.width / 200)
  ctx.lineWidth = r
  ctx.strokeStyle = color
  for (const [a, b] of BONES) {
    if ((lm[a].v ?? 1) < 0.3 || (lm[b].v ?? 1) < 0.3) continue
    ctx.beginPath(); ctx.moveTo(lm[a].x, lm[a].y); ctx.lineTo(lm[b].x, lm[b].y); ctx.stroke()
  }
  ctx.fillStyle = joint
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]) {
    if ((lm[i].v ?? 1) < 0.3) continue
    ctx.beginPath(); ctx.arc(lm[i].x, lm[i].y, r, 0, Math.PI * 2); ctx.fill()
  }
}

/** 找最接近時間 t 的那一格（frames 依時間排序） */
export function frameAt(frames, t) {
  let lo = 0, hi = frames.length - 1
  while (lo < hi) { const m = (lo + hi) >> 1; if (frames[m].t < t) lo = m + 1; else hi = m }
  if (lo > 0 && Math.abs(frames[lo - 1].t - t) < Math.abs(frames[lo].t - t)) lo--
  return frames[lo]
}
