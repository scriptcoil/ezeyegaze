// Unit tests for camera/gaze-core.js (no browser needed): node unit-gaze.mjs
import { extractFeatures, calibrationPlan, GazeModel, GazeSmoother, applyAdjust, cleanSamples, IDX, rotateLandmarks, quarterTurnsForRoll, detectSetup, setupTuning, SETUPS } from '../camera/gaze-core.js';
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

// =========================================================================================================
// Phones, tilted devices, rotated pictures
// =========================================================================================================
const fz = face(); fz[IDX.faceL].z = -.03; fz[IDX.faceR].z = .03; fz[IDX.chin].z = .02; fz[IDX.top].z = -.02;
const rotAbout = (lm, ang, w = 640, h = 480) => { const cx = w / 2, cy = h / 2, c = Math.cos(ang), s = Math.sin(ang); return lm.map(p => { const x = p.x * w - cx, y = p.y * h - cy; return { x: (cx + x * c - y * s) / w, y: (cy + x * s + y * c) / h, z: p.z }; }); };
const base = extractFeatures(fz, 640, 480);
const same = (a, b, keys) => keys.every(k => Math.abs(a[k] - b[k]) < 1e-6);
const FACE_KEYS = ['u', 'v', 'open', 'lid', 'yaw', 'pitch', 'yaw3', 'pitch3', 'eyeScale'];
for (const deg of [10, 35, -25]) {
  const t = extractFeatures(rotAbout(fz, deg * Math.PI / 180), 640, 480);
  ok(same(t, base, FACE_KEYS) && Math.abs(t.roll - deg * Math.PI / 180) < 1e-6, `a face tilted ${deg}° in the picture gives the same eye and head numbers, and reports the tilt`);
}
{
  let lm = fz, w = 640, h = 480; for (let i = 0; i < 4; i++) ({ lm, w, h } = rotateLandmarks(lm, w, h, 90));
  ok(w === 640 && h === 480 && lm.every((p, i) => Math.abs(p.x - fz[i].x) < 1e-9 && Math.abs(p.y - fz[i].y) < 1e-9), 'four quarter turns bring the picture back');
}
for (const deg of [90, 180, 270]) {                        // the camera delivers the picture turned (a device held sideways): turn it back using the face's own roll
  const turned = rotateLandmarks(fz, 640, 480, deg), f = extractFeatures(turned.lm, turned.w, turned.h);
  const q = quarterTurnsForRoll(f.roll), back = rotateLandmarks(turned.lm, turned.w, turned.h, q * 90), g = extractFeatures(back.lm, back.w, back.h);
  ok(same(f, base, FACE_KEYS), `picture turned ${deg}°: eye and head numbers are unchanged`);
  ok(Math.abs(g.roll) < 1e-6 && back.w === 640 && back.h === 480, `picture turned ${deg}°: ${q} quarter turn(s) put the face upright again`);
}

// ---- setups
ok(detectSetup({ coarse: false, w: 1440, h: 900 }) === 'laptop' && detectSetup({ coarse: true, w: 390, h: 844 }) === 'upright' && detectSetup({ coarse: true, w: 844, h: 390 }) === 'side', 'the setup is guessed from the screen: computer, phone upright, phone on its side');
ok(setupTuning('upright', true).smooth > setupTuning('upright', false).smooth && setupTuning('upright', true).sticky > setupTuning('upright', false).sticky, 'a hand-held device gets a calmer pointer');
ok(Object.values(SETUPS).every(s => s.margin >= .05 && s.margin <= .12 && s.res.length === 2), 'every setup has a calibration margin and a camera request');
{
  const p = calibrationPlan(9, .06), xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  ok(p.length === 9 && Math.min(...xs) === .06 && Math.max(...xs) === .94 && Math.min(...ys) === .06 && p[0].join() === '0.5,0.5', 'a phone plan puts the outer dots 6 % from the edge, starting in the middle');
  ok(calibrationPlan(9).join() === calibrationPlan(9, .1).join() && calibrationPlan(13, .07).length === 13 && calibrationPlan(16, .07).length === 16, 'plans keep their size for any margin');
}

// ---- a hand-held phone: the head rolls and moves, the camera is off to one side. Eyelids tell up from down; the roll turns the eye's axes.
const holder = (opt = {}) => {
  const { rollS = .12, tilt = 0, noise = .004 } = opt;
  const head = () => ({ roll: gauss() * rollS, yaw: gauss() * .03, pitch: gauss() * .03, cx: .5 + gauss() * .04, cy: .45 + gauss() * .04, eyeScale: .22 * (1 + gauss() * .05), db: gauss() * .15, dg: gauss() * .15 });
  const view = (gx, gy, h = head()) => {
    const e1 = .30 * (gx - .5) + .12 * (gx - .5) ** 2, e2 = .02 + .06 * (gy - .5) + .03 * (gy - .5) ** 2;        // iris offset in screen axes
    const c = Math.cos(h.roll), s = Math.sin(h.roll);
    return {
      u: .5 + e1 * c + e2 * s + gauss() * noise, v: -e1 * s + e2 * c + gauss() * noise,
      lid: .5 + .55 * (gy - .5) + .5 * tilt * h.db + gauss() * .01, open: .3 + gauss() * .004,
      yaw: h.yaw, pitch: h.pitch, cx: h.cx, cy: h.cy, scale: .5, roll: h.roll, eyeScale: h.eyeScale, yaw3: h.yaw * .8 + gauss() * .01, pitch3: h.pitch * .8 + gauss() * .01, db: h.db, dg: h.dg,
    };
  };
  const samples = (gx, gy, n = 25) => Array.from({ length: n }, () => view(gx, gy));
  return { view, samples };
};
const mobile = (who, n = 9, fitter) => { const m = new GazeModel({ degree: 2, head: true }); calibrationPlan(n, .07).forEach(([x, y], i) => m.setPoint(i, x, y, who.samples(x, y))); fitter(m); return m; };
const err2 = (m, who, N = 400) => { let e = 0; for (let i = 0; i < N; i++) { const gx = .06 + rnd() * .88, gy = .06 + rnd() * .88, p = m.predict(who.view(gx, gy)); e += Math.hypot((p.x - gx) * .5, p.y - gy) / Math.hypot(.5, 1); } return e / N; };   // phone: width/height = 0.5
{
  const who = holder({ rollS: .15 });
  const legacy = mobile(who, 9, m => m.fit()), auto = mobile(who, 9, m => m.autoFit({ aspect: .5 }));
  const el = err2(legacy, who), ea = err2(auto, who);
  ok(ea < el * .7, `a rolling, hand-held head: automatic model selection beats the fixed model (${(ea * 100).toFixed(2)}% vs ${(el * 100).toFixed(2)}% of the diagonal)`);
  ok(auto.opt.groups.includes('pose') || auto.opt.groups.includes('lid'), 'and it chose the extra features that matter here (' + auto.opt.groups.join('+') + ', degree ' + auto.opt.degree + ')');
  ok(auto.cv > 0 && auto.cv < .1 && Math.abs(auto.cv - ea) < .05, `its own estimate of the error on new points is realistic (${(auto.cv * 100).toFixed(2)}% estimated, ${(ea * 100).toFixed(2)}% measured)`);
  const back2 = GazeModel.fromJSON(JSON.parse(JSON.stringify(auto.toJSON()))), pr = who.view(.3, .7);
  ok(Math.abs(back2.predict(pr).y - auto.predict(pr).y) < 1e-9 && back2.cv === auto.cv && back2.opt.groups.join() === auto.opt.groups.join(), 'an automatically chosen model survives save → load');
}
{
  const who = holder({ rollS: .05, tilt: 1.2 });          // the device itself is tilted a little differently all the time (hand-held): the tilt sensor helps
  const without = mobile(who, 13, m => m.autoFit({ aspect: .5, candidates: [['eye'], ['eye', 'head'], ['eye', 'lid', 'head'], ['eye', 'head', 'pose'], ['eye', 'lid', 'head', 'pose']] })), withTilt = mobile(who, 13, m => m.autoFit({ aspect: .5 }));
  const ew = err2(withTilt, who), eo = err2(without, who);
  ok(ew < eo * .85, `device tilt from the motion sensor helps when the device moves (${(ew * 100).toFixed(2)}% [${withTilt.opt.groups.join('+')}] vs ${(eo * 100).toFixed(2)}% [${without.opt.groups.join('+')}] without it)`);
}
{
  const m = mobile(person2(), 9, m => m.autoFit());
  function person2() { return { view: (gx, gy) => ({ ...person(gx, gy, headJ()) }), samples: (gx, gy) => sample(gx, gy) }; }
  const e = err2(m, person2()), ref = calibrate({ degree: 2, head: true }, 9); ref.fit();
  ok(m.fitted && m.opt.groups.every(g => g === 'eye' || g === 'head'), 'a camera that only gives the old numbers (no eyelids, depth, tilt) still works: ' + m.opt.groups.join('+'));
  ok(e < .08, 'and stays accurate (' + (e * 100).toFixed(2) + '% of the diagonal)');
}
{
  const m = new GazeModel(JSON.parse(JSON.stringify({ degree: 2, head: true, ridge: .02 }))); calibrationPlan(9).forEach(([x, y], i) => m.setPoint(i, x, y, sample(x, y)));
  const j = JSON.parse(JSON.stringify(m.toJSON())); delete j.cv; const old = GazeModel.fromJSON(j);
  ok(m.fit().ok && old.fitted && Math.abs(old.predict(person(.4, .4, headJ())).x - m.predict(person(.4, .4, headJ())).x) < .5, 'a calibration saved by the previous version still loads');
}
{
  const spike = new GazeSmoother({ smooth: 30, sticky: 0 }); let last; for (let i = 0; i < 40; i++) last = spike.push(500, 300, i * 33);
  const before = { ...last }; const hit = spike.push(900, 700, 40 * 33), after = spike.push(500, 300, 41 * 33);
  ok(Math.hypot(hit.x - before.x, hit.y - before.y) < 5 && Math.hypot(after.x - before.x, after.y - before.y) < 5, 'a single wild frame is ignored instead of dragging the pointer');
}

process.exit(fails ? 1 : 0);
