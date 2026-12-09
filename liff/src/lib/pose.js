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

/** 偵測一格；回傳像素座標的 33 點或 null（時間戳要遞增） */
export function detect(lm, source, W, H) {
  tsBase = Math.max(tsBase + 1, Math.round(performance.now()))
  const res = lm.detectForVideo(source, tsBase)
  const p = res.landmarks?.[0]
  return p ? p.map((q) => ({ x: q.x * W, y: q.y * H, v: q.visibility ?? 1 })) : null
}

const seek = (v, t) => new Promise((ok) => {
  const done = () => { v.removeEventListener('seeked', done); ok() }
  v.addEventListener('seeked', done)
  v.currentTime = t
})

/** 逐格（每 1/fps 秒）分析整段影片；onProgress(0～1)；signal 可中斷 */
export async function analyzeVideo(video, { fps = 30, model = 'full', onProgress, signal } = {}) {
  const lm = await getLandmarker(model)
  const W = video.videoWidth, H = video.videoHeight, dur = video.duration
  const frames = []
  video.pause()
  for (let t = 0; t <= dur; t += 1 / fps) {
    if (signal?.aborted) throw new Error('ABORTED')
    await seek(video, Math.min(t, dur - 0.001))
    frames.push({ t: Math.round(t * 1000) / 1000, lm: detect(lm, video, W, H) })
    onProgress?.(Math.min(1, t / dur))
  }
  return { frames, W, H }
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
