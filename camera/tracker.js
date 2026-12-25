// Webcam → face landmarks → gaze features. Loads the vendored MediaPipe face landmarker
// (vendor/mediapipe, Apache-2.0). Nothing is downloaded at run time and no video ever leaves the device.
import { FilesetResolver, FaceLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';
import { extractFeatures, quarterTurnsForRoll } from './gaze-core.js';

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

/** A live tracker. frames arrive on tracker.onFrame({ feat, lm, w, h, t, brightness, rot }); feat is null when no face is found.
 *  The picture is turned (tracker.rot = 0, 90, 180, 270 degrees clockwise) when a device delivers it sideways or upside down,
 *  so the face always reaches the face model upright. tracker.rotate is 'auto' (find the turn by itself) or a fixed number of degrees.
 *  w, h and lm belong to the turned picture; tracker.rotCanvas holds it when rot is not 0. */
export async function createTracker() {
  const lmk = await createLandmarker('VIDEO');
  const video = document.createElement('video'); video.playsInline = true; video.muted = true;
  const cv = document.createElement('canvas'); cv.width = 32; cv.height = 24; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rc = document.createElement('canvas'), rg = rc.getContext('2d');
  const tr = { video, onFrame: null, maxFps: 30, running: false, stream: null, rotate: 'auto', rot: 0, rotCanvas: rc, facing: 'user', res: [640, 480] };
  const ORDER = [0, 90, 270, 180];      // which turns an automatic search tries, most likely first
  let last = -1, lastT = 0, n = 0, lost = 0;
  function source() {
    if (!tr.rot) return { src: video, w: video.videoWidth, h: video.videoHeight };
    const vw = video.videoWidth, vh = video.videoHeight, odd = tr.rot % 180 !== 0, w = odd ? vh : vw, h = odd ? vw : vh;
    if (rc.width !== w || rc.height !== h) { rc.width = w; rc.height = h; }
    rg.save(); rg.translate(w / 2, h / 2); rg.rotate(tr.rot * Math.PI / 180); rg.drawImage(video, -vw / 2, -vh / 2); rg.restore();
    return { src: rc, w, h };
  }
  function loop() {
    if (!tr.running) return;
    const next = () => video.requestVideoFrameCallback ? video.requestVideoFrameCallback(loop) : requestAnimationFrame(loop);
    const now = performance.now();
    if (video.readyState >= 2 && video.currentTime !== last && now - lastT >= 1000 / tr.maxFps) {
      last = video.currentTime; lastT = now;
      if (tr.rotate !== 'auto') tr.rot = ((+tr.rotate || 0) % 360 + 360) % 360;
      const { src, w, h } = source();
      let lm = null; try { const r = lmk.detectForVideo(src, now); lm = r.faceLandmarks && r.faceLandmarks[0]; } catch { /* frame skipped */ }
      let brightness;
      if (++n % 10 === 0) { cx.drawImage(video, 0, 0, 32, 24); const d = cx.getImageData(0, 0, 32, 24).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; brightness = s / (d.length / 4); }
      let feat = lm ? extractFeatures(lm, w, h) : null;
      if (tr.rotate === 'auto') {
        if (!feat) { if (++lost >= 8) { lost = 0; tr.rot = ORDER[(ORDER.indexOf(tr.rot) + 1) % 4]; } }         // no face: maybe the picture is turned, try the next turn
        else { lost = 0; const q = quarterTurnsForRoll(feat.roll); if (q) { tr.rot = (tr.rot + q * 90) % 360; feat = null; lm = null; } }   // a face lying on its side: turn the picture
      }
      tr.onFrame && tr.onFrame({ feat, lm: lm || null, w, h, t: now, brightness, rot: tr.rot });
    }
    next();
  }
  tr.start = async deviceId => {
    tr.stop(); lost = 0;
    const [rw, rh] = tr.res || [640, 480];
    tr.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: deviceId ? { exact: deviceId } : undefined, facingMode: deviceId ? undefined : { ideal: tr.facing || 'user' }, width: { ideal: rw }, height: { ideal: rh }, frameRate: { ideal: 30 } } });
    video.srcObject = tr.stream; await video.play(); tr.running = true; loop();
  };
  tr.stop = () => { tr.running = false; if (tr.stream) tr.stream.getTracks().forEach(t => t.stop()); tr.stream = null; video.srcObject = null; };
  tr.close = () => { tr.stop(); try { lmk.close(); } catch {} };
  return tr;
}
