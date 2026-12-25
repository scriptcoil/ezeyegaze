// Gaze estimation maths. Pure functions and classes: no DOM, no camera, no network.
// Runs in the browser and in Node (see tests/unit-gaze.mjs).
//
// Idea: the face landmarker (MediaPipe, with iris points) gives, per video frame, the position of each iris
// inside its eye and the pose of the head. Those few numbers are the "features". During calibration the user
// looks at known points on the screen; we fit a small ridge-regression model  features -> screen position.

// MediaPipe FaceMesh landmark indices (478 points including the irises)
export const IDX = {
  rOuter: 33, rInner: 133, rUp: 159, rLow: 145, rIris: 468,
  lOuter: 263, lInner: 362, lUp: 386, lLow: 374, lIris: 473,
  nose: 1, faceL: 234, faceR: 454, top: 10, chin: 152,
};

/** Features of one frame from landmarks (normalised 0..1) of an image w×h pixels. Returns null if unusable. */
export function extractFeatures(lm, w, h) {
  if (!lm || lm.length < 478) return null;
  const P = i => ({ x: lm[i].x * w, y: lm[i].y * h });     // pixels, so that x and y have the same scale
  // Both eyes use an axis that points to the right of the IMAGE, so u grows when the iris moves right in the image.
  const eye = (a, b, up, low, iris) => {
    const A = P(a), B = P(b), I = P(iris), U = P(up), L = P(low);
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, ex = dx / len, ey = dy / len, nx = -ey, ny = ex;
    const cx = (A.x + B.x) / 2, cy = (A.y + B.y) / 2;
    return { u: ((I.x - A.x) * ex + (I.y - A.y) * ey) / len, v: ((I.x - cx) * nx + (I.y - cy) * ny) / len, open: Math.hypot(U.x - L.x, U.y - L.y) / len };
  };
  const r = eye(IDX.rOuter, IDX.rInner, IDX.rUp, IDX.rLow, IDX.rIris);
  const l = eye(IDX.lInner, IDX.lOuter, IDX.lUp, IDX.lLow, IDX.lIris);
  const fl = P(IDX.faceL), fr = P(IDX.faceR), top = P(IDX.top), chin = P(IDX.chin), nose = P(IDX.nose);
  const faceW = Math.abs(fr.x - fl.x) || 1, faceH = Math.abs(chin.y - top.y) || 1;
  const f = {
    u: (r.u + l.u) / 2, v: (r.v + l.v) / 2, open: (r.open + l.open) / 2,
    yaw: (nose.x - (fl.x + fr.x) / 2) / faceW,          // head turn, left/right
    pitch: (nose.y - (top.y + chin.y) / 2) / faceH,     // head tilt, up/down
    cx: nose.x / w, cy: nose.y / h,                     // where the head is in the picture
    scale: faceW / w,                                   // how big the face is (distance to the camera)
  };
  return Object.values(f).every(Number.isFinite) ? f : null;
}

// ---------------------------------------------------------------------------------------------------------
// Calibration points (normalised screen coordinates, 0..1), ordered so the eyes travel the shortest way.
export function calibrationPlan(n) {
  const snake = (xs, ys) => ys.flatMap((y, i) => (i % 2 ? [...xs].reverse() : xs).map(x => [x, y]));
  if (n <= 5) return [[.5, .5], [.1, .1], [.9, .1], [.9, .9], [.1, .9]];
  if (n <= 9) return [[.5, .5], ...snake([.1, .5, .9], [.1, .5, .9]).filter(p => !(p[0] === .5 && p[1] === .5))];
  if (n <= 13) return [...calibrationPlan(9), [.3, .3], [.7, .3], [.7, .7], [.3, .7]];
  return snake([.1, .37, .63, .9], [.1, .37, .63, .9]);
}

// ---------------------------------------------------------------------------------------------------------
function solve(A, b) {                       // Gaussian elimination with partial pivoting (small systems)
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) { const k = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
  return x;
}
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

/** Drops samples whose eye features are far from the median of the point (a glance away, a blink, a head jolt). */
export function cleanSamples(samples) {
  if (samples.length < 6) return samples;
  const keys = ['u', 'v', 'yaw', 'pitch'];
  const med = Object.fromEntries(keys.map(k => [k, median(samples.map(s => s[k]))]));
  const mad = Object.fromEntries(keys.map(k => [k, Math.max(median(samples.map(s => Math.abs(s[k] - med[k]))), 0.004)]));
  return samples.filter(s => keys.every(k => Math.abs(s[k] - med[k]) <= 3.5 * mad[k]));
}

export class GazeModel {
  /** opt: degree 1|2, head (use head pose features), ridge (regularisation) */
  constructor(opt = {}) { this.opt = { degree: 2, head: true, ridge: 0.02, ...opt }; this.points = new Map(); this.fitted = null; }

  setPoint(id, tx, ty, samples) { this.points.set(id, { id, tx, ty, samples: cleanSamples(samples), enabled: true }); this.fitted = null; }
  removePoint(id) { this.points.delete(id); this.fitted = null; }
  enable(id, on) { const p = this.points.get(id); if (p) { p.enabled = on; this.fitted = null; } }

  design(f) {
    const z = [f.u, f.v];
    if (this.opt.head) z.push(f.yaw, f.pitch, f.cx, f.cy);
    if (this.opt.degree >= 2) z.push(f.u * f.u, f.v * f.v, f.u * f.v);
    return z;
  }
  get minPoints() { return Math.ceil(this.design({ u: 0, v: 0, yaw: 0, pitch: 0, cx: 0, cy: 0 }).length / 2) + 1; }

  /** Fits the model on all enabled points. Returns { ok, reason?, rms, perPoint } (errors are in normalised units). */
  fit() {
    const pts = [...this.points.values()].filter(p => p.enabled && p.samples.length >= 3);
    if (pts.length < this.minPoints) return (this.fitted = null, { ok: false, reason: 'few-points', need: this.minPoints });
    const rows = [], tx = [], ty = [], wt = [];
    for (const p of pts) for (const s of p.samples) { rows.push(this.design(s)); tx.push(p.tx); ty.push(p.ty); wt.push(1 / p.samples.length); }
    const k = rows[0].length, n = rows.length, wsum = wt.reduce((a, b) => a + b, 0);
    const mean = Array.from({ length: k }, (_, j) => rows.reduce((a, r, i) => a + r[j] * wt[i], 0) / wsum);
    const std = Array.from({ length: k }, (_, j) => Math.max(1e-6, Math.sqrt(rows.reduce((a, r, i) => a + wt[i] * (r[j] - mean[j]) ** 2, 0) / wsum)));
    const Z = rows.map(r => [1, ...r.map((v, j) => (v - mean[j]) / std[j])]);
    const ata = Array.from({ length: k + 1 }, () => new Array(k + 1).fill(0)), atx = new Array(k + 1).fill(0), aty = new Array(k + 1).fill(0);
    for (let i = 0; i < n; i++) for (let a = 0; a <= k; a++) {
      atx[a] += wt[i] * Z[i][a] * tx[i]; aty[a] += wt[i] * Z[i][a] * ty[i];
      for (let b = 0; b <= k; b++) ata[a][b] += wt[i] * Z[i][a] * Z[i][b];
    }
    for (let a = 1; a <= k; a++) ata[a][a] += this.opt.ridge * wsum;       // no penalty on the bias term
    const wx = solve(ata.map(r => [...r]), atx), wy = solve(ata, aty);
    if (!wx || !wy) return (this.fitted = null, { ok: false, reason: 'singular' });
    this.fitted = { wx, wy, mean, std };
    const perPoint = {}; let se = 0, cnt = 0;
    for (const p of this.points.values()) {
      if (!p.samples.length) continue;
      const pr = p.samples.map(s => this.predict(s)), mx = pr.reduce((a, q) => a + q.x, 0) / pr.length, my = pr.reduce((a, q) => a + q.y, 0) / pr.length;
      const spread = Math.sqrt(pr.reduce((a, q) => a + (q.x - mx) ** 2 + (q.y - my) ** 2, 0) / pr.length);
      perPoint[p.id] = { x: mx, y: my, dx: mx - p.tx, dy: my - p.ty, err: Math.hypot(mx - p.tx, my - p.ty), spread, n: p.samples.length, enabled: p.enabled };
      if (p.enabled) { se += perPoint[p.id].err ** 2; cnt++; }
    }
    return { ok: true, rms: Math.sqrt(se / Math.max(1, cnt)), perPoint };
  }

  /** features -> normalised screen position (may fall slightly outside 0..1) */
  predict(f) {
    const m = this.fitted; if (!m) return null;
    const z = this.design(f).map((v, j) => (v - m.mean[j]) / m.std[j]);
    let x = m.wx[0], y = m.wy[0];
    for (let j = 0; j < z.length; j++) { x += m.wx[j + 1] * z[j]; y += m.wy[j + 1] * z[j]; }
    return { x, y };
  }

  toJSON() { return { opt: this.opt, points: [...this.points.values()] }; }
  static fromJSON(j) { const m = new GazeModel(j.opt); for (const p of j.points) m.points.set(p.id, p); m.fit(); return m; }
}

// ---------------------------------------------------------------------------------------------------------
/** Manual correction applied after the model: shift (px) and gain around the screen centre. */
export function applyAdjust(x, y, W, H, adj = {}) {
  const gx = adj.gainX ?? 1, gy = adj.gainY ?? 1;
  return { x: W / 2 + (x - W / 2) * gx + (adj.offsetX || 0), y: H / 2 + (y - H / 2) * gy + (adj.offsetY || 0) };
}

class OneEuro {            // https://gery.casiez.net/1euro/  adaptive low-pass filter: smooth when still, quick when moving
  constructor(minCutoff, beta) { this.minCutoff = minCutoff; this.beta = beta; this.x = null; this.dx = 0; this.t = null; }
  static alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
  filter(v, t) {
    if (this.x === null) { this.x = v; this.t = t; return v; }
    const dt = Math.max(1e-3, (t - this.t) / 1000); this.t = t;
    const dx = (v - this.x) / dt; this.dx += OneEuro.alpha(1, dt) * (dx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuro.alpha(cutoff, dt) * (v - this.x); return this.x;
  }
}
export class GazeSmoother {
  /** smooth 0..100 (more = steadier but slower), sticky = radius in px inside which the point stays put */
  constructor({ smooth = 50, sticky = 40 } = {}) { this.set({ smooth, sticky }); }
  set({ smooth, sticky }) {
    this.sticky = sticky;
    const minCutoff = 4 * Math.pow(0.04, Math.min(100, Math.max(0, smooth)) / 100);   // 4 Hz (light) … 0.16 Hz (heavy)
    this.fx = new OneEuro(minCutoff, 0.004); this.fy = new OneEuro(minCutoff, 0.004); this.anchor = null;
  }
  reset() { this.fx.x = null; this.fy.x = null; this.anchor = null; }
  push(x, y, t) {
    const sx = this.fx.filter(x, t), sy = this.fy.filter(y, t);
    if (this.anchor && Math.hypot(sx - this.anchor.x, sy - this.anchor.y) < this.sticky) return this.anchor;
    return (this.anchor = { x: sx, y: sy });
  }
}
