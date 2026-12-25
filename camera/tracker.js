// Webcam → face landmarks → gaze features. Loads the vendored MediaPipe face landmarker
// (vendor/mediapipe, Apache-2.0). Nothing is downloaded at run time and no video ever leaves the device.
import { FilesetResolver, FaceLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';
import { extractFeatures } from './gaze-core.js';

const base = new URL('../vendor/mediapipe/', import.meta.url).href;

async function createLandmarker(runningMode) {
  const fileset = await FilesetResolver.forVisionTasks(base + 'wasm');
  const make = delegate => FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: base + 'face_landmarker.task', delegate }, runningMode, numFaces: 1,
    minFaceDetectionConfidence: .5, minFacePresenceConfidence: .5, minTrackingConfidence: .5,
  });
  try { return await make('GPU'); } catch { return await make('CPU'); }   // CPU works everywhere, GPU is faster
}

export async function listCameras() {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, label: d.label || 'Camera ' + (i + 1) })); }
  catch { return []; }
}

/** Features of one still picture (used by tests and for checking the model). */
export async function detectImage(img) {
  const lmk = await createLandmarker('IMAGE'), res = lmk.detect(img), lm = res.faceLandmarks && res.faceLandmarks[0];
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  return { lm, feat: lm ? extractFeatures(lm, w, h) : null, w, h };
}

/** A live tracker. frames arrive on tracker.onFrame({ feat, lm, w, h, t, brightness }); feat is null when no face is found. */
export async function createTracker() {
  const lmk = await createLandmarker('VIDEO');
  const video = document.createElement('video'); video.playsInline = true; video.muted = true;
  const cv = document.createElement('canvas'); cv.width = 32; cv.height = 24; const cx = cv.getContext('2d', { willReadFrequently: true });
  const tr = { video, onFrame: null, maxFps: 30, running: false, stream: null };
  let last = -1, lastT = 0, n = 0;
  function loop() {
    if (!tr.running) return;
    const next = () => video.requestVideoFrameCallback ? video.requestVideoFrameCallback(loop) : requestAnimationFrame(loop);
    const now = performance.now();
    if (video.readyState >= 2 && video.currentTime !== last && now - lastT >= 1000 / tr.maxFps) {
      last = video.currentTime; lastT = now;
      let lm = null; try { const r = lmk.detectForVideo(video, now); lm = r.faceLandmarks && r.faceLandmarks[0]; } catch { /* frame skipped */ }
      let brightness;
      if (++n % 10 === 0) { cx.drawImage(video, 0, 0, 32, 24); const d = cx.getImageData(0, 0, 32, 24).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; brightness = s / (d.length / 4); }
      const w = video.videoWidth, h = video.videoHeight;
      tr.onFrame && tr.onFrame({ feat: lm ? extractFeatures(lm, w, h) : null, lm: lm || null, w, h, t: now, brightness });
    }
    next();
  }
  tr.start = async deviceId => {
    tr.stop();
    tr.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: deviceId ? { exact: deviceId } : undefined, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    video.srcObject = tr.stream; await video.play(); tr.running = true; loop();
  };
  tr.stop = () => { tr.running = false; if (tr.stream) tr.stream.getTracks().forEach(t => t.stop()); tr.stream = null; video.srcObject = null; };
  tr.close = () => { tr.stop(); try { lmk.close(); } catch {} };
  return tr;
}
