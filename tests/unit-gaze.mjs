// Unit tests for camera/gaze-core.js (no browser needed): node unit-gaze.mjs
import { extractFeatures, calibrationPlan, GazeModel, GazeSmoother, applyAdjust, cleanSamples, IDX } from '../camera/gaze-core.js';
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());

// ---- feature extraction on a hand-built face (640x480 picture)
function face(sx = 0, sy = 0) {
  const lm = Array.from({ length: 478 }, () => ({ x: 0, y: 0, z: 0 }));
  const set = (i, x, y) => lm[i] = { x, y, z: 0 };
  set(IDX.rOuter, .35, .45); set(IDX.rInner, .45, .45); set(IDX.rUp, .40, .435); set(IDX.rLow, .40, .465); set(IDX.rIris, .40 + sx, .45 + sy);
  set(IDX.lInner, .55, .45); set(IDX.lOuter, .65, .45); set(IDX.lUp, .60, .435); set(IDX.lLow, .60, .465); set(IDX.lIris, .60 + sx, .45 + sy);
  set(IDX.nose, .5, .55); set(IDX.faceL, .3, .5); set(IDX.faceR, .7, .5); set(IDX.top, .5, .2); set(IDX.chin, .5, .9);
  return lm;
}
const f0 = extractFeatures(face(), 640, 480);
ok(Math.abs(f0.u - .5) < 1e-9 && Math.abs(f0.v) < 1e-9, 'iris in the middle of the eye → u=0.5, v=0');
const fR = extractFeatures(face(.02, 0), 640, 480), fD = extractFeatures(face(0, .01), 640, 480);
ok(fR.u > f0.u + .15 && Math.abs(fR.v) < 1e-9, 'iris moving right raises u only (' + fR.u.toFixed(2) + ')');
ok(fD.v > .05 && Math.abs(fD.u - .5) < 1e-9, 'iris moving down raises v only (' + fD.v.toFixed(2) + ')');
ok(extractFeatures(face().slice(0, 400), 640, 480) === null, 'too few landmarks → no features');
ok(f0.open > .2 && f0.open < .5, 'eye openness is plausible (' + f0.open.toFixed(2) + ')');

// ---- calibration plans
for (const n of [5, 9, 13, 16]) { const p = calibrationPlan(n); ok(p.length === n && new Set(p.map(q => q.join())).size === n, `plan of ${n} distinct points`); }
ok(calibrationPlan(9)[0].join() === '0.5,0.5', 'plans start in the centre');

// ---- synthetic person: gaze -> features, with head movement and noise
const person = (gx, gy, head, noise = .004) => ({
  u: .5 + .30 * (gx - .5) + .14 * (gx - .5) ** 2 - .9 * head.yaw + gauss() * noise,
  v: .02 + .22 * (gy - .5) + .10 * (gy - .5) ** 2 + .6 * head.pitch + gauss() * noise,
  yaw: head.yaw, pitch: head.pitch, cx: head.cx, cy: head.cy, open: .3, scale: .4,
});
const headJ = (s = .02) => ({ yaw: gauss() * s, pitch: gauss() * s, cx: .5 + gauss() * s, cy: .5 + gauss() * s });
const sample = (gx, gy, n = 25, s = .01) => Array.from({ length: n }, () => person(gx, gy, headJ(s)));
function calibrate(opt, n = 9, tweak) {
  const m = new GazeModel(opt); calibrationPlan(n).forEach(([x, y], i) => m.setPoint(i, x, y, tweak ? tweak(i, x, y) : sample(x, y))); return m;
}
function evalErr(m, N = 300) { let e = 0; for (let i = 0; i < N; i++) { const gx = .05 + rnd() * .9, gy = .05 + rnd() * .9, p = m.predict(person(gx, gy, headJ(.02))); e += Math.hypot(p.x - gx, p.y - gy); } return e / N; }

const m2 = calibrate({ degree: 2, head: true }), r2 = m2.fit();
ok(r2.ok && r2.rms < .06, 'quadratic model fits the calibration points (rms ' + (r2.rms * 100).toFixed(2) + '% of the screen)');
const e2 = evalErr(m2); ok(e2 < .06, 'and predicts NEW gaze points within 6% of the screen (noisy simulation) (' + (e2 * 100).toFixed(2) + '%)');
const m1 = calibrate({ degree: 1, head: true }); m1.fit(); const e1 = evalErr(m1);
ok(e2 <= e1 * 1.05, 'the quadratic model is at least as good as the linear one on a curved eye (' + (e2 * 100).toFixed(2) + '% vs ' + (e1 * 100).toFixed(2) + '%)');
const mh = calibrate({ degree: 2, head: false }); mh.fit(); const eh = evalErr(mh);
ok(e2 < eh, 'head-pose compensation helps when the head moves (' + (e2 * 100).toFixed(2) + '% vs ' + (eh * 100).toFixed(2) + '% without)');
const m5 = calibrate({ degree: 1, head: true }, 5); ok(m5.fit().ok, '5 points are enough for the simple model');
const mfew = new GazeModel({ degree: 2, head: true }); calibrationPlan(5).forEach(([x, y], i) => mfew.setPoint(i, x, y, sample(x, y))); ok(mfew.fit().ok === false && mfew.fit().reason === 'few-points', 'too few points for the complex model is reported, not guessed');

// ---- fixing one point by hand: the user looked away during point 3
const bad = calibrate({ degree: 2, head: true }, 9, (i, x, y) => i === 3 ? sample(.95, .95) : sample(x, y));
const rb = bad.fit(); const worst = Object.entries(rb.perPoint).sort((a, b) => b[1].err - a[1].err)[0];
ok(worst[0] === '3' && worst[1].err > .08, 'the review shows which point is wrong (point ' + worst[0] + ', ' + (worst[1].err * 100).toFixed(1) + '% off)');
const [px, py] = calibrationPlan(9)[3]; bad.setPoint(3, px, py, sample(px, py)); const rf = bad.fit();
ok(rf.rms < rb.rms / 2 && rf.rms < .06, 'redoing just that point repairs the model (rms ' + (rb.rms * 100).toFixed(1) + '% → ' + (rf.rms * 100).toFixed(1) + '%)');
bad.setPoint(3, px, py, sample(.95, .95)); bad.enable(3, false); const rd = bad.fit(); ok(rd.ok && rd.rms < rb.rms / 2, 'a bad point can be switched off instead');
ok(evalErr(bad) < .07, 'the model without the bad point still tracks (' + (evalErr(bad) * 100).toFixed(2) + '%)');

// ---- outlier cleaning and persistence
const dirty = [...sample(.5, .5, 30), ...Array.from({ length: 4 }, () => ({ ...person(.5, .5, headJ()), u: 0.95 }))];
ok(cleanSamples(dirty).length < dirty.length && cleanSamples(dirty).every(s => s.u < .9), 'blink / glance outliers are dropped');
const back = GazeModel.fromJSON(JSON.parse(JSON.stringify(m2.toJSON())));
const probe = person(.3, .6, headJ()); ok(Math.abs(back.predict(probe).x - m2.predict(probe).x) < 1e-9, 'a model survives save → load');

// ---- smoothing and sticky fixation
const noisy = Array.from({ length: 200 }, () => ({ x: 500 + gauss() * 25, y: 300 + gauss() * 25 }));
const sd = a => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length); };
const light = new GazeSmoother({ smooth: 20, sticky: 0 }), heavy = new GazeSmoother({ smooth: 80, sticky: 0 });
const lo = noisy.map((p, i) => light.push(p.x, p.y, i * 33).x), hi = noisy.map((p, i) => heavy.push(p.x, p.y, i * 33).x);
ok(sd(hi.slice(40)) < sd(lo.slice(40)) && sd(lo.slice(40)) < sd(noisy.map(p => p.x)), 'smoothing reduces jitter, more with a higher setting (' + sd(noisy.map(p => p.x)).toFixed(0) + ' → ' + sd(lo.slice(40)).toFixed(0) + ' → ' + sd(hi.slice(40)).toFixed(0) + ' px)');
const st = new GazeSmoother({ smooth: 30, sticky: 60 }); let last; for (let i = 0; i < 60; i++) last = st.push(500 + gauss() * 8, 300 + gauss() * 8, i * 33);
const a = { ...last }; let moved = false; for (let i = 60; i < 70; i++) { const q = st.push(500 + gauss() * 8, 300 + gauss() * 8, i * 33); if (q.x !== a.x) moved = true; }
ok(!moved, 'sticky radius keeps a steady gaze perfectly still (good for dwell)');
let far; for (let i = 70; i < 120; i++) far = st.push(900, 600, i * 33); ok(Math.hypot(far.x - 900, far.y - 600) < 60, 'and still follows a real eye movement');

// ---- manual adjustment
const adj = applyAdjust(100, 100, 1000, 600, { offsetX: 20, offsetY: -10, gainX: 1.1, gainY: 1 }); ok(Math.abs(adj.x - (500 + (100 - 500) * 1.1 + 20)) < 1e-9 && adj.y === 90, 'offset and gain are applied around the screen centre');
ok(applyAdjust(300, 200, 1000, 600, {}).x === 300, 'no adjustment changes nothing');
process.exit(fails ? 1 : 0);
