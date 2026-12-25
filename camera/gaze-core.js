// Gaze estimation maths. Pure functions and classes: no DOM, no camera, no network.
// Runs in the browser and in Node (see tests/unit-gaze.mjs).
//
// Idea: the face landmarker (MediaPipe, with iris points) gives, per video frame, the position of each iris
// inside its eye and the pose of the head. Those few numbers are the "features". During calibration the user
// looks at known points on the screen; we fit a small ridge-regression model  features -> screen position.
//
// Everything that depends on HOW the device is used (laptop, phone upright, phone on its side, tilted stand) is
// kept here as data (SETUPS) and as features that do not care about the picture's orientation, so the same
// maths works for a camera that is in front, above, beside or below the screen.

// MediaPipe FaceMesh landmark indices (478 points including the irises)
export const IDX = {
  rOuter: 33, rInner: 133, rUp: 159, rLow: 145, rIris: 468,
  lOuter: 263, lInner: 362, lUp: 386, lLow: 374, lIris: 473,
  nose: 1, faceL: 234, faceR: 454, top: 10, chin: 152,
};

const finite = v => Number.isFinite(v);
const num = v => (finite(v) ? v : 0);

/** Features of one frame from landmarks (normalised 0..1, z roughly in the scale of x) of an image w×h pixels. Returns null if unusable.
 *  Everything except cx, cy, scale and eyeScale is measured in the FACE's own frame, so a face that is tilted
 *  (head roll, or a device held sideways) gives the same numbers as an upright one. */
export function extractFeatures(lm, w, h) {
  if (!lm || lm.length < 478) return null;
  const P = i => ({ x: lm[i].x * w, y: lm[i].y * h, z: (lm[i].z || 0) * w });     // pixels, so that x and y have the same scale
  // Both eyes use an axis that points to the right of the FACE's picture, so u grows when the iris moves right in the face frame.
  const eye = (a, b, up, low, iris) => {
    const A = P(a), B = P(b), I = P(iris), U = P(up), L = P(low);
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, ex = dx / len, ey = dy / len, nx = -ey, ny = ex;
    const cx = (A.x + B.x) / 2, cy = (A.y + B.y) / 2;
    const lidSpan = (L.x - U.x) * nx + (L.y - U.y) * ny;      // eyelid to eyelid, along the eye's normal
    return {
      u: ((I.x - A.x) * ex + (I.y - A.y) * ey) / len, v: ((I.x - cx) * nx + (I.y - cy) * ny) / len, open: Math.hypot(U.x - L.x, U.y - L.y) / len,
      lid: ((I.x - U.x) * nx + (I.y - U.y) * ny) / (Math.abs(lidSpan) > 1e-3 ? lidSpan : 1e-3),   // 0 = iris at the upper lid, 1 = at the lower lid
    };
  };
  const r = eye(IDX.rOuter, IDX.rInner, IDX.rUp, IDX.rLow, IDX.rIris);
  const l = eye(IDX.lInner, IDX.lOuter, IDX.lUp, IDX.lLow, IDX.lIris);
  const fl = P(IDX.faceL), fr = P(IDX.faceR), top = P(IDX.top), chin = P(IDX.chin), nose = P(IDX.nose), ro = P(IDX.rOuter), lo = P(IDX.lOuter);
  const faceW = Math.hypot(fr.x - fl.x, fr.y - fl.y) || 1, faceH = Math.hypot(chin.x - top.x, chin.y - top.y) || 1;
  // The face frame: ex along the eyes (outer corner to outer corner), ey perpendicular (towards the chin).
  const roll = Math.atan2(lo.y - ro.y, lo.x - ro.x), ex = Math.cos(roll), ey = Math.sin(roll), nx = -ey, ny = ex;
  const along = (p, q, axx, axy) => (p.x - q.x) * axx + (p.y - q.y) * axy;
  const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  const f = {
    u: (r.u + l.u) / 2, v: (r.v + l.v) / 2, open: (r.open + l.open) / 2, lid: (r.lid + l.lid) / 2,
    yaw: along(nose, mid(fl, fr), ex, ey) / faceW,        // head turn, left/right
    pitch: along(nose, mid(top, chin), nx, ny) / faceH,   // head tilt, up/down
    cx: nose.x / w, cy: nose.y / h,                       // where the head is in the picture
    scale: faceW / w,                                     // how big the face is (distance to the camera)
    roll,                                                 // head tilt in the picture, radians (0 = upright)
    eyeScale: Math.hypot(lo.x - ro.x, lo.y - ro.y) / Math.hypot(w, h),   // eye-to-eye distance (a distance measure that does not shrink when the head turns), same for a turned picture
    yaw3: (fl.z - fr.z) / faceW, pitch3: (chin.z - top.z) / faceH,    // head turn and tilt from the depth of the landmarks
  };
  return Object.values(f).every(finite) ? f : null;
}

/** The same landmarks as seen after the picture is turned clockwise by `deg` (0, 90, 180, 270). Returns { lm, w, h } of the turned picture.
 *  Used to test the rotation handling. */
export function rotateLandmarks(lm, w, h, deg) {
  const q = ((Math.round(deg / 90) % 4) + 4) % 4, odd = q % 2 === 1, W2 = odd ? h : w, H2 = odd ? w : h;
  const out = lm.map(p => {
    const px = p.x * w, py = p.y * h;
    const [x, y] = q === 0 ? [px, py] : q === 1 ? [h - py, px] : q === 2 ? [w - px, h - py] : [py, w - px];
    return { x: x / W2, y: y / H2, z: (p.z || 0) * w / W2 };      // z is measured in picture widths
  });
  return { lm: out, w: W2, h: H2 };
}

/** How many quarter turns clockwise (0..3) a picture needs so that the face stands upright, from the face's roll angle (radians, see extractFeatures). */
export function quarterTurnsForRoll(roll) { return ((-Math.round(roll / (Math.PI / 2)) % 4) + 4) % 4; }

// ---------------------------------------------------------------------------------------------------------
// How the device is used. Each setup is data: the calibration layout, the camera request and sensible tuning.
//   laptop  = a computer or laptop, the camera above the screen, the person in front of it
//   upright = a phone or tablet held or standing upright (portrait), the camera at the top edge
//   side    = a phone or tablet on its side (landscape), the camera at the left or right edge
//   stand   = a device on a stand or arm at an angle (tilted back or to the side), camera off to one side
export const SETUPS = {
  laptop:  { margin: .10, points: 9, smooth: 55, sticky: 45, hold: 1.5, fps: 30, res: [640, 480],  facing: 'user', sizeOk: [.20, .55] },
  upright: { margin: .07, points: 9, smooth: 60, sticky: 32, hold: 1.5, fps: 30, res: [1280, 720], facing: 'user', sizeOk: [.30, .80] },
  side:    { margin: .07, points: 9, smooth: 60, sticky: 32, hold: 1.5, fps: 30, res: [1280, 720], facing: 'user', sizeOk: [.25, .70] },
  stand:   { margin: .08, points: 13, smooth: 60, sticky: 36, hold: 1.6, fps: 30, res: [1280, 720], facing: 'user', sizeOk: [.20, .65] },
};
export const SETUP_KINDS = Object.keys(SETUPS);

/** The setup that probably fits this device. coarse = touch screen; w, h = window size. */
export function detectSetup({ coarse = false, w = 1280, h = 800 } = {}) {
  if (!coarse) return 'laptop';
  return h >= w ? 'upright' : 'side';
}

/** Tuning for a setup. held = the device is in someone's hands (more head movement: calmer pointer, bigger stay-still radius). */
export function setupTuning(kind, held = false) {
  const s = { ...(SETUPS[kind] || SETUPS.laptop) };
  if (held) { s.smooth = Math.min(90, s.smooth + 10); s.sticky += 10; }
  return s;
}

// ---------------------------------------------------------------------------------------------------------
// Calibration points (normalised screen coordinates, 0..1), ordered so the eyes travel the shortest way.
// margin = distance of the outer dots from the screen edge (0.1 = 10 %); phones use less so the edges are covered too.
export function calibrationPlan(n, margin = .1) {
  const k = (1 - 2 * margin) / .8, m = v => +(margin + (v - .1) * k).toFixed(4);          // the grid below is laid out for a 10 % margin
  const snake = (xs, ys) => ys.flatMap((y, i) => (i % 2 ? [...xs].reverse() : xs).map(x => [x, y]));
  const base = n => {
    if (n <= 5) return [[.5, .5], [.1, .1], [.9, .1], [.9, .9], [.1, .9]];
    if (n <= 9) return [[.5, .5], ...snake([.1, .5, .9], [.1, .5, .9]).filter(p => !(p[0] === .5 && p[1] === .5))];
    if (n <= 13) return [...base(9), [.3, .3], [.7, .3], [.7, .7], [.3, .7]];
    return snake([.1, .37, .63, .9], [.1, .37, .63, .9]);
  };
  return base(n).map(([x, y]) => [m(x), m(y)]);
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

// Groups of features a model may use. 'eye' is always there; the others are what lets the model cope with a moving head,
// a camera that is not in front, or a device that is tilted. Each returns plain numbers (a missing feature counts as 0).
const GROUPS = {
  eye:  f => [f.u, f.v],
  lid:  f => [f.lid, f.open],                                              // eyelid position: a strong cue for looking up/down
  head: f => [f.yaw, f.pitch, f.cx, f.cy],
  pose: f => { const s = num(f.eyeScale), r = num(f.roll); return [f.yaw3, f.pitch3, s, r, f.u * r, f.v * r, f.u * s, f.v * s]; },   // 3D head turn, distance, roll (rotates the eye's axes)
  tilt: f => [f.db, f.dg],                                                 // tilt of the device itself (its motion sensor)
};
const GROUP_SIZE = { eye: 2, lid: 2, head: 4, pose: 8, tilt: 2 };
// Models tried by autoFit, from the simplest to the richest.
const CANDIDATES = [['eye'], ['eye', 'head'], ['eye', 'lid', 'head'], ['eye', 'head', 'pose'], ['eye', 'lid', 'head', 'pose'], ['eye', 'head', 'tilt'], ['eye', 'lid', 'head', 'pose', 'tilt']];

export class GazeModel {
  /** opt: degree 1|2, head (use head pose features), ridge (regularisation), groups (explicit feature groups, overrides head), robust (down-weight odd samples) */
  constructor(opt = {}) { this.opt = { degree: 2, head: true, ridge: 0.02, robust: true, ...opt }; this.points = new Map(); this.fitted = null; this.cv = null; this.meta = null; }

  setPoint(id, tx, ty, samples) { this.points.set(id, { id, tx, ty, samples: cleanSamples(samples), enabled: true }); this.fitted = null; this.cv = null; }
  removePoint(id) { this.points.delete(id); this.fitted = null; this.cv = null; }
  enable(id, on) { const p = this.points.get(id); if (p) { p.enabled = on; this.fitted = null; this.cv = null; } }

  get groups() { return this.opt.groups || (this.opt.head ? ['eye', 'head'] : ['eye']); }
  designFor(f, groups, degree) {
    const z = []; for (const g of groups) z.push(...GROUPS[g](f).map(num));
    if (degree >= 2) z.push(f.u * f.u, f.v * f.v, f.u * f.v);
    return z;
  }
  design(f) { return this.designFor(f, this.groups, this.opt.degree); }
  /** Points needed. Simple models keep the old rule. For models with extra feature groups the differences BETWEEN points
   *  must pin down only the eye terms; the head terms are learnt from the movement within each point. */
  minPointsFor(groups, degree) {
    if (groups.every(g => g === 'eye' || g === 'head')) return Math.ceil((2 + (groups.includes('head') ? 4 : 0) + (degree >= 2 ? 3 : 0)) / 2) + 1;
    return 2 + (groups.includes('lid') ? 2 : 0) + (degree >= 2 ? 3 : 0) + 1;
  }
  get minPoints() { return this.minPointsFor(this.groups, this.opt.degree); }

  usable() { return [...this.points.values()].filter(p => p.enabled && p.samples.length >= 3); }

  /** Weighted ridge regression of the targets on the (standardised) design rows. Returns { wx, wy } or null. */
  static ridgeSolve(Z, tx, ty, wt, ridge) {
    const k = Z[0].length - 1, ata = Array.from({ length: k + 1 }, () => new Array(k + 1).fill(0)), atx = new Array(k + 1).fill(0), aty = new Array(k + 1).fill(0);
    let wsum = 0;
    for (let i = 0; i < Z.length; i++) {
      wsum += wt[i];
      for (let a = 0; a <= k; a++) { atx[a] += wt[i] * Z[i][a] * tx[i]; aty[a] += wt[i] * Z[i][a] * ty[i]; for (let b = 0; b <= k; b++) ata[a][b] += wt[i] * Z[i][a] * Z[i][b]; }
    }
    for (let a = 1; a <= k; a++) ata[a][a] += ridge * wsum;       // no penalty on the bias term
    const wx = solve(ata.map(r => [...r]), atx), wy = solve(ata, aty);
    return wx && wy ? { wx, wy } : null;
  }

  /** Fits the model on all enabled points. Returns { ok, reason?, rms, perPoint } (errors are in normalised units). */
  fit() {
    const pts = this.usable();
    if (pts.length < this.minPoints) return (this.fitted = null, { ok: false, reason: 'few-points', need: this.minPoints });
    const rows = [], tx = [], ty = [], wt = [];
    for (const p of pts) for (const s of p.samples) { rows.push(this.design(s)); tx.push(p.tx); ty.push(p.ty); wt.push(1 / p.samples.length); }
    const k = rows[0].length, wsum = wt.reduce((a, b) => a + b, 0);
    const mean = Array.from({ length: k }, (_, j) => rows.reduce((a, r, i) => a + r[j] * wt[i], 0) / wsum);
    const std = Array.from({ length: k }, (_, j) => Math.max(1e-6, Math.sqrt(rows.reduce((a, r, i) => a + wt[i] * (r[j] - mean[j]) ** 2, 0) / wsum)));
    const Z = rows.map(r => [1, ...r.map((v, j) => (v - mean[j]) / std[j])]);
    let sol = GazeModel.ridgeSolve(Z, tx, ty, wt, this.opt.ridge);
    if (!sol) return (this.fitted = null, { ok: false, reason: 'singular' });
    if (this.opt.robust !== false) {                  // a few odd frames (a blink, a glance) must not bend the model: Huber re-weighting
      for (let it = 0; it < 3; it++) {
        const res = Z.map((z, i) => { let x = sol.wx[0], y = sol.wy[0]; for (let j = 1; j <= k; j++) { x += sol.wx[j] * z[j]; y += sol.wy[j] * z[j]; } return Math.hypot(x - tx[i], y - ty[i]); });
        const c = 1.345 * Math.max(1.4826 * median(res), 0.01);
        const w2 = wt.map((w, i) => w * Math.min(1, c / Math.max(res[i], 1e-9)));
        const next = GazeModel.ridgeSolve(Z, tx, ty, w2, this.opt.ridge); if (!next) break; sol = next;
      }
    }
    this.fitted = { wx: sol.wx, wy: sol.wy, mean, std, groups: [...this.groups], degree: this.opt.degree };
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

  /** Tries several models (which features, simple or curved, how much regularisation) and keeps the one that predicts
   *  a point it has NOT seen best (leave-one-point-out). `aspect` = screen width / height. Sets this.opt and fits.
   *  Returns the same as fit(), plus { chosen, cv, tried } where cv is the expected error as a fraction of the screen diagonal. */
  autoFit({ aspect = 1.6, degrees = [1, 2], ridges = [.004, .02, .08, .3], candidates = CANDIDATES } = {}) {
    const pts = this.usable(); if (pts.length < 3) return this.fit();
    const A = aspect, norm = Math.hypot(A, 1), tried = [];
    for (const groups of candidates) for (const degree of degrees) {
      if (pts.length < this.minPointsFor(groups, degree) + (groups.length > 2 ? 1 : 0)) continue;
      const rows = [], own = [], tx = [], ty = [], wt = [];
      pts.forEach((p, pi) => p.samples.forEach(s => { rows.push(this.designFor(s, groups, degree)); own.push(pi); tx.push(p.tx); ty.push(p.ty); wt.push(1 / p.samples.length); }));
      const k = rows[0].length, wsum = wt.reduce((a, b) => a + b, 0);
      const mean = Array.from({ length: k }, (_, j) => rows.reduce((a, r, i) => a + r[j] * wt[i], 0) / wsum);
      const std = Array.from({ length: k }, (_, j) => Math.sqrt(rows.reduce((a, r, i) => a + wt[i] * (r[j] - mean[j]) ** 2, 0) / wsum));
      // a group whose numbers never change (the camera does not supply it) is no use: skip that model
      let col = 0, dead = false; for (const g of groups) { const n = GROUP_SIZE[g]; if (g !== 'eye' && std.slice(col, col + n).every(s => s < 1e-6)) dead = true; col += n; }
      if (dead) continue;
      const Z = rows.map(r => [1, ...r.map((v, j) => (v - mean[j]) / Math.max(std[j], 1e-6))]);
      const kk = k + 1, per = pts.map(() => ({ ata: Array.from({ length: kk }, () => new Array(kk).fill(0)), bx: new Array(kk).fill(0), by: new Array(kk).fill(0), w: 0, zm: new Array(kk).fill(0), n: 0 }));
      for (let i = 0; i < Z.length; i++) {
        const s = per[own[i]]; s.w += wt[i]; s.n++;
        for (let a = 0; a < kk; a++) { s.bx[a] += wt[i] * Z[i][a] * tx[i]; s.by[a] += wt[i] * Z[i][a] * ty[i]; s.zm[a] += Z[i][a]; for (let b = 0; b < kk; b++) s.ata[a][b] += wt[i] * Z[i][a] * Z[i][b]; }
      }
      for (const ridge of ridges) {
        let se = 0, ok = true;
        for (let h = 0; h < pts.length && ok; h++) {
          const ata = Array.from({ length: kk }, () => new Array(kk).fill(0)), bx = new Array(kk).fill(0), by = new Array(kk).fill(0); let w = 0;
          per.forEach((s, pi) => { if (pi === h) return; w += s.w; for (let a = 0; a < kk; a++) { bx[a] += s.bx[a]; by[a] += s.by[a]; for (let b = 0; b < kk; b++) ata[a][b] += s.ata[a][b]; } });
          for (let a = 1; a < kk; a++) ata[a][a] += ridge * w;
          const wx = solve(ata.map(r => [...r]), bx), wy = solve(ata, by); if (!wx || !wy) { ok = false; break; }
          let x = 0, y = 0; for (let a = 0; a < kk; a++) { x += wx[a] * per[h].zm[a] / per[h].n; y += wy[a] * per[h].zm[a] / per[h].n; }
          se += (((x - pts[h].tx) * A) ** 2 + (y - pts[h].ty) ** 2) / norm ** 2;
        }
        if (ok) tried.push({ groups, degree, ridge, k, cv: Math.sqrt(se / pts.length) });
      }
    }
    if (!tried.length) return this.fit();
    const best = Math.min(...tried.map(t => t.cv));
    const pick = tried.filter(t => t.cv <= best * 1.05).sort((a, b) => a.k - b.k || a.cv - b.cv)[0];       // the simplest model that is almost as good as the best
    this.opt = { ...this.opt, degree: pick.degree, groups: [...pick.groups], head: pick.groups.includes('head'), ridge: pick.ridge };
    const r = this.fit(); this.cv = pick.cv;
    return r.ok ? { ...r, cv: pick.cv, chosen: { degree: pick.degree, groups: pick.groups, ridge: pick.ridge }, tried } : r;
  }

  /** features -> normalised screen position (may fall slightly outside 0..1) */
  predict(f) {
    const m = this.fitted; if (!m) return null;
    const z = this.designFor(f, m.groups || this.groups, m.degree ?? this.opt.degree).map((v, j) => (v - m.mean[j]) / m.std[j]);
    let x = m.wx[0], y = m.wy[0];
    for (let j = 0; j < z.length; j++) { x += m.wx[j + 1] * z[j]; y += m.wy[j + 1] * z[j]; }
    return { x, y };
  }

  /** meta = how the device was set up when this was calibrated (screen orientation, setup kind ...), kept with the model. */
  toJSON() { return { opt: this.opt, points: [...this.points.values()], cv: this.cv, meta: this.meta }; }
  static fromJSON(j) { const m = new GazeModel(j.opt); for (const p of j.points) m.points.set(p.id, p); m.cv = j.cv ?? null; m.meta = j.meta ?? null; m.fit(); return m; }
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
  /** smooth 0..100 (more = steadier but slower), sticky = radius in px inside which the point stays put.
   *  A median of the last three raw points first removes single-frame spikes (one bad landmark frame) that a low-pass filter would only smear. */
  constructor({ smooth = 50, sticky = 40 } = {}) { this.set({ smooth, sticky }); }
  set({ smooth, sticky }) {
    this.sticky = sticky;
    const minCutoff = 4 * Math.pow(0.04, Math.min(100, Math.max(0, smooth)) / 100);   // 4 Hz (light) … 0.16 Hz (heavy)
    this.fx = new OneEuro(minCutoff, 0.004); this.fy = new OneEuro(minCutoff, 0.004); this.anchor = null; this.hist = [];
  }
  reset() { this.fx.x = null; this.fy.x = null; this.anchor = null; this.hist = []; }
  push(x, y, t) {
    this.hist.push({ x, y }); if (this.hist.length > 3) this.hist.shift();
    const h = this.hist, mx = h.length === 3 ? median(h.map(p => p.x)) : x, my = h.length === 3 ? median(h.map(p => p.y)) : y;
    const sx = this.fx.filter(mx, t), sy = this.fy.filter(my, t);
    if (this.anchor && Math.hypot(sx - this.anchor.x, sy - this.anchor.y) < this.sticky) return this.anchor;
    return (this.anchor = { x: sx, y: sy });
  }
}
