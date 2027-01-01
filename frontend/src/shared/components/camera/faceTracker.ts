// Finds one face in the camera picture with Google's MediaPipe. It all runs on the device: no picture is sent anywhere.
// Loaded only when a face effect is chosen.
import wasmLoader from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinary from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import type { Face, Point } from './effects'

const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

// MediaPipe reports usage numbers to Google by itself. Hopomo keeps them on the device.
function keepUsageNumbersHere() {
  const blocked = (url: unknown) => String(url instanceof Request ? url.url : url).startsWith('https://odml.pa.googleapis.com/')
  const send = window.fetch.bind(window)
  window.fetch = (input, init) => (blocked(input) ? Promise.resolve(new Response(null)) : send(input, init))
}

let loading: Promise<(video: HTMLVideoElement, now: number) => Point[] | undefined> | undefined

export function loadFaceTracker() {
  loading ??= (async () => {
    keepUsageNumbersHere()
    const { FaceLandmarker } = await import('@mediapipe/tasks-vision')
    const make = (delegate: 'GPU' | 'CPU') => FaceLandmarker.createFromOptions(
      { wasmLoaderPath: wasmLoader, wasmBinaryPath: wasmBinary },
      { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numFaces: 1 },
    )
    const tracker = await make('GPU').catch(() => make('CPU'))
    return (video: HTMLVideoElement, now: number) => tracker.detectForVideo(video, now).faceLandmarks[0]
  })()
  loading.catch(() => { loading = undefined }) // a failed download can be tried again
  return loading
}

// The parts the effects need. The numbers are MediaPipe's names for points of the face.
export function faceFrom(p: Point[]): Face {
  const eye = (a: number, b: number) => ({ x: (p[a].x + p[b].x) / 2, y: (p[a].y + p[b].y) / 2 })
  const [eyeL, eyeR] = [eye(33, 133), eye(362, 263)].sort((a, b) => a.x - b.x) // as seen on screen
  return { eyeL, eyeR, top: p[10], nose: p[1], chin: p[152], width: Math.hypot(p[454].x - p[234].x, p[454].y - p[234].y) }
}
