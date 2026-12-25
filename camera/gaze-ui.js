// Camera eye gaze: set-up wizard + live tracking. Loaded on demand (import('./camera/gaze-ui.js')).
//   1 Camera   check that the face, eyes, light and distance are good
//   2 Calibrate  look at dots on the screen
//   3 Review & fix  see the error of every dot; redo / switch off / add dots one by one
//   4 Test & tune  try it, adjust smoothing, offsets, model; save
// All visible text goes through tr() so it can be translated (see docs/TRANSLATING.md).
import { GazeModel, GazeSmoother, applyAdjust, calibrationPlan, SETUPS, SETUP_KINDS, detectSetup, setupTuning } from './gaze-core.js';

const CSS = `
#gz{position:fixed;inset:0;margin:0;padding:0;border:0;width:100%;height:100%;max-width:none;max-height:none;background:#161b28;color:#e8ecf4;font-family:system-ui,sans-serif;display:flex;flex-direction:column;overflow:hidden}
#gz *{box-sizing:border-box}
.gz-head{display:flex;align-items:center;gap:10px;padding:10px 16px;background:#202840;flex-wrap:wrap}
.gz-head h2{margin:0;font-size:18px;flex:0 0 auto}.gz-chips{display:flex;gap:6px;flex:1;flex-wrap:wrap}
.gz-chip{padding:4px 12px;border-radius:99px;background:#2d3756;font-size:13px;opacity:.6}.gz-chip.on{background:#3b82f6;opacity:1;font-weight:700}.gz-chip.done{opacity:.9;background:#2e7d5b}
.gz-body{flex:1;min-height:0;display:flex;gap:16px;padding:16px;overflow:auto}
.gz-col{flex:1;min-width:280px;display:flex;flex-direction:column;gap:10px}
#gz button,#gz select{font:inherit;border:0;border-radius:8px;padding:8px 14px;background:#3b4766;color:#fff;cursor:pointer}
#gz button.pri{background:#2e9e5b;font-weight:700}#gz button.red{background:#c0443f}#gz button:disabled{opacity:.4;cursor:default}
#gz button.sm{padding:3px 9px;font-size:13px}
#gz label{display:block;font-size:13px;color:#b8c0d8;margin-top:8px}#gz input[type=range]{width:100%}
#gz input[type=number]{width:90px;font:inherit;padding:4px;border-radius:6px;border:0}
.gz-stage{position:relative;background:#000;border-radius:12px;overflow:hidden;aspect-ratio:4/3;max-width:640px;width:100%}
.gz-stage video,.gz-stage canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.gz-stage.mirror{transform:scaleX(-1)}
.gz-stage .ph{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#889}
.gz-list{list-style:none;margin:0;padding:0}.gz-list li{padding:6px 10px;border-radius:8px;background:#202840;margin:4px 0;display:flex;gap:8px}
.gz-list li.ok::before{content:"✔";color:#5fe08f}.gz-list li.bad::before{content:"✖";color:#ff7a70}.gz-list li.idle::before{content:"•";color:#889}
.gz-tip{font-size:13px;color:#aab3cc;line-height:1.5}
.gz-run{position:fixed;inset:0;background:#0b0e16;z-index:5;cursor:none}
.gz-target{position:absolute;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:#ffd23f;box-shadow:0 0 0 6px rgba(255,210,63,.35);transition:left .35s,top .35s}
.gz-target::after{content:"";position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;background:#000;border-radius:50%}
.gz-target.gz-custom::after{display:none}
.gz-target i{position:absolute;inset:-26px;border:4px solid #ffd23f;border-radius:50%;transform:scale(1);opacity:.9}
.gz-target.collect i{transform:scale(.25);opacity:0;transition:transform var(--hold,1.5s) linear,opacity var(--hold,1.5s) linear}
.gz-runinfo{position:absolute;left:0;right:0;bottom:24px;text-align:center;color:#8a93ad;font-size:15px}
.gz-map{width:100%;max-width:640px;background:#10141f;border-radius:10px;cursor:crosshair}
.gz-tbl{width:100%;border-collapse:collapse;font-size:14px}.gz-tbl td,.gz-tbl th{padding:4px 6px;text-align:left;border-bottom:1px solid #2d3756}.gz-tbl tr.worst td{background:#3a2430}.gz-tbl tr.off td{opacity:.45}
.gz-q{display:inline-block;padding:2px 10px;border-radius:99px;font-weight:700}.gz-q.good{background:#2e7d5b}.gz-q.ok{background:#b8860b}.gz-q.poor{background:#c0443f}
.gz-test{flex:1;min-width:300px;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,1fr);gap:16px}
.gz-test button{font-size:min(8vh,48px)!important;border-radius:18px!important;background:#2d3756!important}.gz-test button.hit{background:#2e9e5b!important}
.gz-side{flex:0 0 340px;overflow:auto;background:#202840;border-radius:12px;padding:12px 14px}
.gz-foot{display:flex;gap:10px;padding:10px 16px;background:#202840;flex-wrap:wrap}.gz-foot .sp{flex:1}
.gz-row{display:flex;gap:6px;align-items:center}.gz-row input[type=range]{flex:1}
.gz-dev{background:#202840;border-radius:10px;padding:8px 12px 12px}.gz-dev h3{margin:4px 0 0;font-size:15px}.gz-dev select{width:100%}.gz-dev details{margin-top:8px}.gz-note{font-size:13px;color:#ffd23f}
.gz-stage{max-height:62vh;width:min(100%,calc(62vh * var(--ar,1.3333)))}.gz-stage{aspect-ratio:var(--ar,1.3333)}
@media (max-width:760px){#gz .gz-body{flex-direction:column;padding:10px}#gz .gz-col{min-width:0}#gz .gz-side{flex:0 0 auto;width:100%}#gz .gz-test{flex:0 0 auto;min-height:46vh;min-width:0}#gz .gz-head h2{font-size:15px}#gz .gz-foot{padding:8px 10px}}
.gz-cross{position:fixed;left:50%;top:50%;width:40px;height:40px;margin:-20px;z-index:4;pointer-events:none}
.gz-cross::before,.gz-cross::after{content:"";position:absolute;background:#ffd23f}.gz-cross::before{left:19px;top:0;width:2px;height:40px}.gz-cross::after{top:19px;left:0;height:2px;width:40px}
`;

export async function initGaze(ctx) {
  const { tr, toast, idb } = ctx;
  const cam = () => ctx.cam();
  let closedSince = null, fired = false, tracker = null, model = null, live = false, lastRms = null, lastFrame = null, lastFaceT = 0;
  const smoother = new GazeSmoother(cam());
  // ---- how the device is used: setup kind, screen orientation, tilt sensor
  const coarse = () => { try { return matchMedia('(pointer:coarse)').matches; } catch { return false; } };
  const kindOf = () => (SETUP_KINDS.includes(cam().setup) ? cam().setup : detectSetup({ coarse: coarse(), w: innerWidth, h: innerHeight }));
  const tuning = () => setupTuning(kindOf(), cam().held);
  const orientKey = () => (screen.orientation && screen.orientation.type) || (innerWidth >= innerHeight ? 'landscape-primary' : 'portrait-primary');
  const kindName = k => ({ laptop: tr('Computer or laptop'), upright: tr('Phone or tablet, upright'), side: tr('Phone or tablet, on its side'), stand: tr('Tilted device on a stand') }[k] || k);
  let tiltNow = null, tiltOn = false, reopenSkip = 0, turnedAway = false;
  const onTilt = e => { if (e.beta != null && e.gamma != null) tiltNow = { db: e.beta * Math.PI / 180, dg: e.gamma * Math.PI / 180 }; };
  async function startTilt() {         // the motion sensor of a phone or tablet: how the device itself is tilted while held
    if (tiltOn) return true; if (typeof DeviceOrientationEvent === 'undefined') return false;
    try {
      if (typeof DeviceOrientationEvent.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return false;
      addEventListener('deviceorientation', onTilt); tiltOn = true; return true;
    } catch { return false; }
  }
  function applyKind(kind) {           // choose a setup: the calibration layout, camera request and steadiness that suit it
    const c = cam(), t = setupTuning(kind, c.held);
    Object.assign(c, { setup: kind, points: t.points, hold: t.hold, smooth: t.smooth, sticky: t.sticky, fps: t.fps }); ctx.saveSettings();
  }
  const needsTilt = () => !!(model && model.fitted && (model.fitted.groups || []).includes('tilt'));
  const listeners = new Set();
  let root = null, body = null, foot = null, chips = null, step = 0, wizardLive = false, saved = true;

  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k.startsWith('on')) e[k] = v;
      else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => e.append(c && c.nodeType ? c : document.createTextNode(c == null ? '' : c)));
    return e;
  };
  if (!document.getElementById('gzStyle')) document.head.append(h('style', { id: 'gzStyle' }, CSS));

  // ---------------------------------------------------------------- persistence
  async function loadCal() {
    model = null;
    try { const c = await idb.get('gazeCal'); if (c && c.model) { model = GazeModel.fromJSON(c.model); lastRms = c.rms ?? null; } } catch { model = null; }
    return !!(model && model.fitted);
  }
  async function saveCal() { await idb.set('gazeCal', { model: model.toJSON(), W: innerWidth, H: innerHeight, savedAt: Date.now(), rms: lastRms }); }
  await loadCal();

  // ---- saved eye-gaze sets: every user keeps several calibrations (with their tuning), each with a name and a date
  const TUNE = ['points', 'hold', 'auto', 'degree', 'head', 'ridge', 'smooth', 'sticky', 'blink', 'blinkMs', 'select', 'offsetX', 'offsetY', 'gainX', 'gainY', 'setup', 'held', 'rotate', 'autoModel', 'tilt'];
  let sets = (await idb.get('gazeSets')) || { list: [], active: null };
  const pick = () => Object.fromEntries(TUNE.filter(k => cam()[k] !== undefined).map(k => [k, cam()[k]]));
  const activeSet = () => sets.list.find(x => x.id === sets.active);
  const stamp = t => new Date(t).toLocaleString(document.documentElement.lang || undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const persistSets = () => idb.set('gazeSets', sets);
  if (model && model.fitted && !sets.list.length) {        // calibrations saved before sets existed
    const old = await idb.get('gazeCal'); const id = 's' + Date.now().toString(36);
    sets = { list: [{ id, name: tr('Saved calibration'), createdAt: old?.savedAt || Date.now(), model: model.toJSON(), W: old?.W, H: old?.H, rms: lastRms, tune: pick() }], active: id }; await persistSets();
  }
  async function saveSet(name, asNew) {
    const rec = { model: model.toJSON(), W: innerWidth, H: innerHeight, rms: lastRms, tune: pick() }; let x = !asNew && activeSet();
    if (x) Object.assign(x, rec, { updatedAt: Date.now() }, name ? { name } : {});
    else { x = { id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: name || tr('Calibration') + ' ' + stamp(Date.now()), createdAt: Date.now(), ...rec }; sets.list.push(x); }
    sets.active = x.id; await persistSets(); await saveCal(); return x;
  }
  async function syncActive() { const x = activeSet(); if (x && model && model.fitted) { x.tune = pick(); x.model = model.toJSON(); await persistSets(); } }
  async function useSet(id) {
    const x = sets.list.find(q => q.id === id); if (!x) return false;
    const mo = x.model && x.model.meta && x.model.meta.orient;
    if (mo && mo !== orientKey()) { toast('This set was made with the screen in another position ({a}). Turn the device back, or calibrate again.', 6000, { a: mo.replace('-primary', '').replace('-secondary', ' (upside down)') }); return false; }
    model = GazeModel.fromJSON(x.model); lastRms = x.rms ?? null; Object.assign(cam(), x.tune || {}); sets.active = id; await persistSets(); await saveCal();
    cam().enabled = true; ctx.saveSettings(); smoother.set(cam()); smoother.reset();
    if (!live) await startLive(); ctx.onState(); return true;
  }

  // ---------------------------------------------------------------- tracker + live loop
  function handleFrame(fr) {
    if (fr.feat && tiltNow) Object.assign(fr.feat, tiltNow);
    lastFrame = fr; listeners.forEach(f => f(fr));
    if (!live || !model || !model.fitted) return;
    const f = fr.feat, now = fr.t || performance.now();
    if (!f) { if (now - lastFaceT > 1000) ctx.onGaze(null); return; }
    lastFaceT = now;
    const mo = model.meta && model.meta.orient;
    if (mo && mo !== orientKey()) { if (!turnedAway) { turnedAway = true; ctx.onGaze(null); toast('The screen is turned. Turn it back, or calibrate again for this position.', 6000); } return; }
    turnedAway = false;
    if (needsTilt() && !tiltNow) return;          // this calibration needs the tilt sensor
    if (f.open < cam().blink) { reopenSkip = 2;                       // eyes closed: hold the last position; a long close can be the "click"
      if (closedSince == null) closedSince = now;
      if (cam().select === 'blink' && !fired && now - closedSince >= cam().blinkMs) { fired = true; ctx.onBlink && ctx.onBlink(); }
      return;
    }
    if (reopenSkip > 0) { reopenSkip--; return; }      // the eyelid is still moving right after a blink: the numbers are unreliable
    closedSince = null; fired = false;
    const p = model.predict(f); if (!p) return;
    const W = innerWidth, H = innerHeight, a = applyAdjust(p.x * W, p.y * H, W, H, cam());
    const s = smoother.push(Math.min(W, Math.max(0, a.x)), Math.min(H, Math.max(0, a.y)), now);
    ctx.onGaze(s.x, s.y);
  }
  async function ensureTracker() {
    if (!tracker) { tracker = await ctx.createTracker(); tracker.onFrame = handleFrame; }
    tracker.maxFps = cam().fps || 30; tracker.rotate = cam().rotate === undefined || cam().rotate === 'auto' ? 'auto' : +cam().rotate;
    { const t = tuning(); tracker.res = t.res; tracker.facing = t.facing; }
    if (!tracker.running) await tracker.start(cam().deviceId || undefined);
    return tracker;
  }
  async function startLive() {
    if (!model || !model.fitted) { toast('Camera eye gaze is not calibrated yet'); return false; }
    if (cam().tilt || needsTilt()) await startTilt();
    try { await ensureTracker(); } catch (e) { toast('Camera: {msg}', 5000, { msg: e.message }); return false; }
    smoother.set(cam()); smoother.reset(); live = true; ctx.onState(); return true;
  }
  function stopLive() { live = false; ctx.onGaze(null); if (tracker && !root) tracker.stop(); ctx.onState(); }

  // ---------------------------------------------------------------- calibration capture (one dot)
  const host = () => root || document.body;
  function capture(id, nx, ny, { label = '', manual = !cam().auto } = {}) {
    return new Promise(resolve => {
      const dot = h('div', { class: 'gz-target', 'data-x': nx, 'data-y': ny, 'data-id': id }, h('i'));
      dot.style.left = nx * 100 + '%'; dot.style.top = ny * 100 + '%'; ctx.styleTarget && ctx.styleTarget(dot);
      const info = h('div', { class: 'gz-runinfo' }, label + '  ·  ' + tr('Look at the dot and keep your head still. Esc cancels.'));
      const run = h('div', { class: 'gz-run' }, dot, info); host().append(run);
      const hold = Math.round(cam().hold * 1000);
      let samples = [], phase = 'settle', t0 = performance.now(), done = false, tries = 0;
      const finish = v => { if (done) return; done = true; listeners.delete(onFrame); document.removeEventListener('keydown', onKey, true); clearInterval(tick); run.remove(); resolve(v); };
      const begin = () => { phase = 'collect'; t0 = performance.now(); samples = []; dot.style.setProperty('--hold', hold + 'ms'); dot.classList.add('collect'); };
      const onKey = e => {
        if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); finish(null); }
        else if (manual && phase === 'wait' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); begin(); }
      };
      const onFrame = fr => { if (phase === 'collect' && fr.feat && fr.feat.open > cam().blink) samples.push(fr.feat); };
      const tick = setInterval(() => {
        const now = performance.now();
        if (phase === 'settle' && now - t0 > 800) {
          if (manual) { phase = 'wait'; info.textContent = tr('Press Space or click while you look at the dot'); } else begin();
        } else if (phase === 'collect' && now - t0 > hold) {
          if (samples.length >= 8) return finish(samples);
          if (++tries >= 3) { toast('No face found. Check the camera step.', 4000); return finish(null); }
          info.textContent = tr('Face lost, trying this dot again…'); phase = 'settle'; t0 = now; dot.classList.remove('collect');
        }
      }, 50);
      run.onclick = () => { if (manual && phase === 'wait') begin(); };
      listeners.add(onFrame); document.addEventListener('keydown', onKey, true);
    });
  }
  const meanRaw = samples => {      // mean model prediction (no manual adjustment) in px
    const W = innerWidth, H = innerHeight, pr = samples.map(s => model.predict(s)).filter(Boolean);
    return { x: W * pr.reduce((a, p) => a + p.x, 0) / pr.length, y: H * pr.reduce((a, p) => a + p.y, 0) / pr.length };
  };
  function setCenterOffsets(raw) {        // choose the offsets that map `raw` exactly to the screen centre
    const W = innerWidth, H = innerHeight, c = cam();
    c.offsetX = Math.round(W / 2 - (W / 2 + (raw.x - W / 2) * (c.gainX || 1))); c.offsetY = Math.round(H / 2 - (H / 2 + (raw.y - H / 2) * (c.gainY || 1)));
    ctx.saveSettings();
  }
  async function quickFix() {
    if (!model || !model.fitted) return;
    const s = await capture(-1, .5, .5, { label: tr('Quick fix'), manual: false });
    if (s) { setCenterOffsets(meanRaw(s)); smoother.reset(); await syncActive(); toast('Gaze position corrected'); }
  }

  // ---------------------------------------------------------------- wizard shell
  const steps = () => [tr('Camera'), tr('Calibrate'), tr('Review and fix'), tr('Test and tune')];
  function shell(n, footButtons = []) {
    step = n; chips.replaceChildren(...steps().map((s, i) => h('span', { class: 'gz-chip ' + (i + 1 === n ? 'on' : i + 1 < n ? 'done' : '') }, (i + 1) + '. ' + s)));
    body.replaceChildren(); foot.replaceChildren(...footButtons);
  }
  function open() {
    if (root) return;
    chips = h('div', { class: 'gz-chips' }); body = h('div', { class: 'gz-body' }); foot = h('div', { class: 'gz-foot' });
    root = h('div', { id: 'gz', popover: 'manual' }, h('div', { class: 'gz-head' }, h('h2', {}, '👁 ' + tr('Camera eye gaze')), chips, h('button', { class: 'red', onclick: close }, '✖ ' + tr('Close'))), body, foot);
    saved = false; document.body.append(root); try { root.showPopover(); } catch { root.style.zIndex = 9999; }
    document.addEventListener('keydown', escClose); stepCamera();
  }
  const escClose = e => { if (e.key === 'Escape' && root && !document.querySelector('.gz-run,dialog[open]')) close(); };
  async function close() {
    if (!root) return;
    document.removeEventListener('keydown', escClose); try { root.hidePopover(); } catch {} root.remove(); root = null; listeners.clear();
    if (!saved) await loadCal();       // leaving without saving: go back to the saved calibration (or none)
    if (!cam().enabled || !model || !model.fitted) { live = false; ctx.onGaze(null); if (tracker) tracker.stop(); }
    ctx.onState();
  }

  // ---------------------------------------------------------------- step 1: camera
  async function stepCamera() {
    shell(1); if (!cam().setup) applyKind(kindOf());
    const video = h('video', { playsinline: true, muted: true, autoplay: true }), canvas = h('canvas');
    const stage = h('div', { class: 'gz-stage' + (cam().mirror ? ' mirror' : '') }, video, canvas, h('div', { class: 'ph' }, tr('Starting the camera…')));
    const checks = {};
    const mk = (key, text) => { const li = h('li', { class: 'idle' }, text); checks[key] = (ok, msg) => { li.className = ok ? 'ok' : 'bad'; li.lastChild.nodeValue = msg || text; }; return li; };
    const list = h('ul', { class: 'gz-list' }, mk('cam', tr('Camera is on')), mk('face', tr('Face found')), mk('eyes', tr('Both eyes are open and visible')), mk('size', tr('Distance is right')), mk('center', tr('Head is in the middle of the picture')), mk('roll', tr('Head is level in the picture')), mk('light', tr('Light is good')));
    const camSel = h('select', {}), mirror = h('input', { type: 'checkbox' }); mirror.checked = cam().mirror;
    mirror.onchange = () => { cam().mirror = mirror.checked; stage.classList.toggle('mirror', mirror.checked); ctx.saveSettings(); };
    const next = h('button', { class: 'pri', disabled: true, onclick: stepCalibrate }, tr('Next: calibrate') + ' ▸');
    const rotNote = h('p', { class: 'gz-note' });
    // ---- how the device is used
    const c = cam(), tips = () => ({
      laptop: tr('A computer or laptop: the camera is above the screen and you sit in front of it.'),
      upright: tr('Stand or lean the device upright with the camera at the top edge, at eye level or a little below, about 30 to 40 cm away. Looking up at the screen from below works worst.'),
      side: tr('Turn the device on its side, on a stand. The camera is then at the left or the right edge. Calibrate in this position, and again if you turn it the other way.'),
      stand: tr('Tilt the screen towards the face as much as you can. The camera does not have to be in front. Calibrate in the exact position you will use, with the head steady.') });
    const kindSel = h('select', {}, SETUP_KINDS.map(k => h('option', { value: k }, kindName(k)))); kindSel.value = kindOf();
    const kindTip = h('p', { class: 'gz-tip' }, tips()[kindSel.value]);
    kindSel.onchange = () => { applyKind(kindSel.value); kindTip.textContent = tips()[kindSel.value]; if (tracker) { tracker.res = tuning().res; } };
    const held = h('input', { type: 'checkbox' }); held.checked = !!c.held; held.onchange = () => { c.held = held.checked; applyKind(kindSel.value); };
    const tiltBox = h('input', { type: 'checkbox' }); tiltBox.checked = !!c.tilt;
    tiltBox.onchange = async () => { c.tilt = tiltBox.checked; if (c.tilt && !(await startTilt())) { c.tilt = tiltBox.checked = false; toast('The tilt sensor is not available here.', 4000); } ctx.saveSettings(); };
    const rotSel = h('select', {}, [['auto', tr('Automatic')], ['0', '0°'], ['90', '90°'], ['180', '180°'], ['270', '270°']].map(([v, t]) => h('option', { value: v }, t))); rotSel.value = String(c.rotate ?? 'auto');
    rotSel.onchange = () => { c.rotate = rotSel.value === 'auto' ? 'auto' : +rotSel.value; if (tracker) tracker.rotate = c.rotate; ctx.saveSettings(); };
    const dev = h('div', { class: 'gz-dev' }, h('h3', {}, tr('How are you using it?')), kindSel, kindTip,
      h('label', {}, held, ' ' + tr('The device is held in a hand (not on a stand)')),
      typeof DeviceOrientationEvent !== 'undefined' && coarse() ? h('label', {}, tiltBox, ' ' + tr('Use the tilt sensor of the device (helps when it moves)')) : null,
      h('details', {}, h('summary', {}, tr('Advanced')), h('label', {}, tr('Turn the camera picture by')), rotSel));
    const mine = sets.list.length ? h('button', { onclick: openSets }, '💾 ' + tr('My saved settings') + ' (' + sets.list.length + ')') : null;
    body.append(
      h('div', { class: 'gz-col' }, stage, h('label', {}, mirror, ' ' + tr('Mirror the preview'))),
      h('div', { class: 'gz-col' }, h('label', {}, tr('Camera')), camSel, list, rotNote, dev,
        h('p', { class: 'gz-tip' }, tr('For the best result: sit about an arm\'s length from the screen, face the light (a window or lamp in front of you, not behind), keep your glasses clean, and keep your head steady and facing the screen.')),
        h('p', { class: 'gz-tip' }, tr('The video is processed on this device only. Nothing is recorded or sent anywhere.'))));
    foot.append(mine, h('span', { class: 'sp' }), next);
    let okSince = 0, faceSeen = false;
    const onFrame = fr => {
      const f = fr.feat; checks.cam(true);
      stage.querySelector('.ph')?.remove();
      if (canvas.width !== fr.w && fr.w) { canvas.width = fr.w; canvas.height = fr.h; }
      if (fr.w) stage.style.setProperty('--ar', (fr.w / fr.h).toFixed(4));
      const g = canvas.getContext('2d'); g.clearRect(0, 0, canvas.width, canvas.height);
      if (fr.rot && tracker && tracker.rotCanvas) { g.drawImage(tracker.rotCanvas, 0, 0, canvas.width, canvas.height); video.style.visibility = 'hidden'; } else video.style.visibility = '';
      rotNote.textContent = fr.rot ? tr('The camera picture arrives turned. It is turned back automatically ({deg}°).', { deg: fr.rot }) : '';
      if (fr.lm) { g.fillStyle = '#ffd23f'; for (const i of [33, 133, 159, 145, 362, 263, 386, 374, 468, 473]) { g.beginPath(); g.arc(fr.lm[i].x * fr.w, fr.lm[i].y * fr.h, i > 400 ? 4 : 3, 0, 7); g.fill(); } g.strokeStyle = '#5fe08f'; g.lineWidth = 2; g.strokeRect(fr.lm[234].x * fr.w, fr.lm[10].y * fr.h, (fr.lm[454].x - fr.lm[234].x) * fr.w, (fr.lm[152].y - fr.lm[10].y) * fr.h); }
      checks.face(!!f, f ? tr('Face found') : tr('No face found: look at the screen'));
      if (f) {
        checks.eyes(f.open > cam().blink + .03, f.open > cam().blink + .03 ? tr('Both eyes are open and visible') : tr('Eyes look closed or hidden (glasses glare? hair?)'));
        const [lo, hi] = tuning().sizeOk, wide = kindOf() === 'laptop' ? [.2, .25] : [.35, .4];
        checks.size(f.scale > lo && f.scale < hi, f.scale <= lo ? tr('Move closer to the screen') : f.scale >= hi ? tr('Move back a little') : tr('Distance is right'));
        const rl = Math.abs(f.roll ?? 0) < .4; checks.roll(rl, rl ? tr('Head is level in the picture') : tr('Your head looks tilted in the picture: straighten your head or the device'));
        const cen = Math.abs(f.cx - .5) < wide[0] && Math.abs(f.cy - .45) < wide[1]; checks.center(cen, cen ? tr('Head is in the middle of the picture') : tr('Move so your face is in the middle of the picture'));
      }
      if (fr.brightness != null) { const b = fr.brightness; checks.light(b > 55 && b < 210, b <= 55 ? tr('Too dark: add light in front of you') : b >= 210 ? tr('Too bright: avoid a light behind or glare') : tr('Light is good')); }
      const good = !!f && f.open > cam().blink + .03; if (good) { faceSeen = true; } next.disabled = !faceSeen;
    };
    listeners.add(onFrame);
    try {
      const t = await ensureTracker();
      if (t.stream) video.srcObject = t.stream; else stage.querySelector('.ph')?.append(' ' + tr('(simulated camera)'));
      const cams = await ctx.listCameras(); camSel.replaceChildren(...cams.map(c => h('option', { value: c.id }, c.label)));
      camSel.value = cam().deviceId || (t.stream && t.stream.getVideoTracks()[0].getSettings().deviceId) || '';
      camSel.onchange = async () => { cam().deviceId = camSel.value; ctx.saveSettings(); await t.start(camSel.value); video.srcObject = t.stream; };
    } catch (e) { stage.querySelector('.ph') && (stage.querySelector('.ph').textContent = tr('Camera: {msg}', { msg: e.message })); checks.cam(false, tr('Camera is not available: {msg}', { msg: e.message })); }
  }

  // ---------------------------------------------------------------- step 2: calibrate
  function stepCalibrate() {
    shell(2); const c = cam();
    const pts = h('select', {}, [5, 9, 13, 16].map(n => h('option', { value: n }, tr('{n} points', { n }) + (n === 9 ? ' (' + tr('recommended') + ')' : ''))));
    pts.value = String(c.points); pts.onchange = () => { c.points = +pts.value; ctx.saveSettings(); };
    const few = h('p', { class: 'gz-tip' }, tr('With fewer than 9 dots the simple model is used, so the calibration can finish. More dots = more precise.'));
    const hold = h('input', { type: 'range', min: .8, max: 3, step: .1, value: c.hold }), holdV = h('b', {}, c.hold + ' s');
    hold.oninput = () => { c.hold = +hold.value; holdV.textContent = c.hold + ' s'; ctx.saveSettings(); };
    const auto = h('input', { type: 'checkbox' }); auto.checked = c.auto; auto.onchange = () => { c.auto = auto.checked; ctx.saveSettings(); };
    const err = h('p', { class: 'gz-tip', style: 'color:#ff9a90' });
    body.append(h('div', { class: 'gz-col' },
      h('h3', {}, tr('Look at each dot')),
      h('p', { class: 'gz-tip' }, tr('Dots appear one at a time on the screen. Look at the middle of each dot until the ring closes. Move only your eyes, keep your head still. You can fix single dots afterwards.')),
      h('label', {}, tr('Number of dots')), pts, few,
      h('button', { onclick: () => ctx.openPointer('ct') }, '⭐ ' + tr('Calibration dot look…')),
      h('label', {}, tr('Time per dot:') + ' ', holdV), hold,
      h('label', {}, auto, ' ' + tr('Start each dot automatically (otherwise press Space or click)')), err));
    foot.append(h('button', { onclick: stepCamera }, '◂ ' + tr('Back')), h('span', { class: 'sp' }),
      h('button', { class: 'pri', onclick: async () => {
        const plan = calibrationPlan(+c.points, tuning().margin); if (plan.length < 9 && c.degree > 1) { c.degree = 1; ctx.saveSettings(); }
        model = new GazeModel({ degree: c.degree, head: c.head, ridge: c.ridge });
        model.meta = { orient: orientKey(), setup: kindOf(), held: !!c.held, W: innerWidth, H: innerHeight };
        for (let i = 0; i < plan.length; i++) {
          const s = await capture(i, plan[i][0], plan[i][1], { label: (i + 1) + ' / ' + plan.length });
          if (!s) return stepCalibrate();
          model.setPoint(i, plan[i][0], plan[i][1], s);
        }
        let r = c.autoModel !== false ? model.autoFit({ aspect: innerWidth / innerHeight, degrees: plan.length < 9 ? [1] : [1, 2] }) : model.fit();
        if (r.ok && r.chosen) { c.degree = model.opt.degree; c.head = model.opt.head; c.ridge = model.opt.ridge; ctx.saveSettings(); }
        lastRms = r.rms;
        if (!r.ok && model.opt.degree > 1) { model.opt.degree = c.degree = 1; ctx.saveSettings(); r = model.fit(); lastRms = r.rms; }
        if (!r.ok) { toast('Not enough good data. Try again with more points or better light.', 5000); return stepCalibrate(); }
        stepReview();
      } }, '● ' + tr('Start calibration')));
  }

  // ---------------------------------------------------------------- step 3: review and fix, dot by dot
  function stepReview(selected) {
    const W = innerWidth, H = innerHeight, c = cam(); let r = model.fit();
    shell(3);
    const canvas = h('canvas', { class: 'gz-map', width: 640, height: Math.round(640 * H / W) }), side = h('div', { class: 'gz-col' });
    const err = (id) => { const p = r.perPoint[id], a = applyAdjust(p.x * W, p.y * H, W, H, c), pt = model.points.get(id); return Math.hypot(a.x - pt.tx * W, a.y - pt.ty * H); };
    function draw() {
      const g = canvas.getContext('2d'), cw = canvas.width, ch = canvas.height; g.clearRect(0, 0, cw, ch); g.font = '12px system-ui';
      for (const p of model.points.values()) {
        const pp = r.perPoint[p.id]; if (!pp) continue; const a = applyAdjust(pp.x * W, pp.y * H, W, H, c), ax = a.x / W * cw, ay = a.y / H * ch, tx = p.tx * cw, ty = p.ty * ch;
        g.globalAlpha = p.enabled ? 1 : .35; g.strokeStyle = '#ff6b6b'; g.beginPath(); g.moveTo(tx, ty); g.lineTo(ax, ay); g.stroke();
        g.fillStyle = '#ff6b6b'; g.beginPath(); g.arc(ax, ay, 4, 0, 7); g.fill();
        g.strokeStyle = p.id === selected ? '#fff' : '#5fe08f'; g.lineWidth = p.id === selected ? 3 : 2; g.beginPath(); g.arc(tx, ty, 11, 0, 7); g.stroke(); g.lineWidth = 1;
        g.fillStyle = '#5fe08f'; g.fillText(String(p.id + 1), tx + 14, ty - 8);
      }
      g.globalAlpha = 1;
    }
    function render() {
      r = model.fit(); const rows = [...model.points.values()].map(p => ({ p, e: r.ok && r.perPoint[p.id] ? err(p.id) : 0 })), worst = Math.max(...rows.filter(x => x.p.enabled).map(x => x.e), 0);
      const used = rows.filter(x => x.p.enabled), mean = used.reduce((a, x) => a + x.e, 0) / Math.max(1, used.length), diag = Math.hypot(W, H), q = mean < .04 * diag ? 'good' : mean < .07 * diag ? 'ok' : 'poor';
      side.replaceChildren(
        h('h3', {}, tr('Fix the dots one by one')),
        r.ok ? h('p', {}, tr('Average error:') + ' ', h('b', {}, Math.round(mean) + ' px'), ' ', h('span', { class: 'gz-q ' + q }, { good: tr('good'), ok: tr('usable'), poor: tr('poor') }[q])) : h('p', { class: 'gz-tip' }, tr('Not enough active dots for this model. Add dots or use the simple model in the next step.')),
        r.ok && model.cv != null ? h('p', { class: 'gz-tip' }, tr('Expected error at a new spot:') + ' ≈ ' + Math.round(model.cv * Math.hypot(W, H)) + ' px') : null,
        h('p', { class: 'gz-tip' }, tr('Green ring = where you looked. Red dot = where the camera thought you looked. A long red line means a bad dot: redo it, or switch it off. Click the map to add a dot.')),
        h('table', { class: 'gz-tbl' }, h('tr', {}, h('th', {}, '#'), h('th', {}, tr('Error')), h('th', {}), h('th', {}), h('th', {})),
          rows.map(({ p, e }) => h('tr', { class: (p.enabled ? '' : 'off ') + (p.enabled && e === worst && worst > 0 && rows.length > 3 ? 'worst' : ''), 'data-id': p.id },
            h('td', {}, p.id < 0 ? '+' : p.id + 1), h('td', {}, p.enabled ? Math.round(e) + ' px' : '—'),
            h('td', {}, h('button', { class: 'sm', onclick: () => redo(p.id) }, '↻ ' + tr('Redo'))),
            h('td', {}, h('button', { class: 'sm', onclick: () => { model.enable(p.id, !p.enabled); render(); } }, p.enabled ? tr('Off') : tr('On'))),
            h('td', {}, h('button', { class: 'sm red', onclick: () => { model.removePoint(p.id); render(); } }, '🗑'))))));
      draw();
    }
    async function redo(id, nx, ny) {
      const p = model.points.get(id), x = nx ?? p.tx, y = ny ?? p.ty;
      const s = await capture(id, x, y, { label: tr('Dot {n}', { n: id + 1 }) });
      if (s) model.setPoint(id, x, y, s); stepReview(id);
    }
    canvas.onclick = async e => {
      const b = canvas.getBoundingClientRect(), nx = (e.clientX - b.left) / b.width, ny = (e.clientY - b.top) / b.height;
      const id = Math.max(-1, ...model.points.keys()) + 1; await redo(id, nx, ny);
    };
    body.append(h('div', { class: 'gz-col' }, canvas, h('p', { class: 'gz-tip' }, tr('Map of your screen'))), side);
    foot.append(h('button', { onclick: stepCalibrate }, '↺ ' + tr('Calibrate again from the start')), h('span', { class: 'sp' }),
      h('button', { class: 'pri', onclick: stepTest }, tr('Next: test and tune') + ' ▸'));
    render();
  }

  // ---------------------------------------------------------------- step 4: test and tune
  async function stepTest() {
    shell(4); const c = cam();
    if (!model.fitted && !model.fit().ok) { toast('Not enough good dots. Go back and add or redo dots.', 5000); return stepReview(); }
    if (c.autoModel !== false && model.cv == null) { const r = model.autoFit({ aspect: innerWidth / innerHeight, degrees: model.usable().length < 9 ? [1] : [1, 2] }); if (r.ok && r.chosen) { c.degree = model.opt.degree; c.head = model.opt.head; c.ridge = model.opt.ridge; lastRms = r.rms; ctx.saveSettings(); } }
    smoother.set(c); smoother.reset(); live = true; wizardLive = true; ctx.onState();
    const hits = h('b', {}, '0'); let n = 0;
    const grid = h('div', { class: 'gz-test' }, [1, 2, 3, 4, 5, 6].map(i => h('button', { 'data-dwell': '1', onclick: ev => { const b = ev.currentTarget; b.classList.add('hit'); hits.textContent = ++n; setTimeout(() => b.classList.remove('hit'), 700); } }, String(i))));
    const side = h('div', { class: 'gz-side' });
    const slider = (key, label, min, max, step, fmt = v => v, after) => {
      const val = h('b', {}, fmt(c[key])), inp = h('input', { type: 'range', min, max, step, value: c[key] });
      inp.oninput = () => { c[key] = +inp.value; val.textContent = fmt(c[key]); smoother.set(c); ctx.saveSettings(); after && after(); };
      return h('div', {}, h('label', {}, label + ': ', val), inp);
    };
    const nudge = (key, label) => {
      const val = h('b', {}, c[key] + ' px'), set = v => { c[key] = Math.max(-600, Math.min(600, v)); val.textContent = c[key] + ' px'; ctx.saveSettings(); };
      return h('div', {}, h('label', {}, label + ': ', val), h('div', { class: 'gz-row' }, h('button', { class: 'sm', onclick: () => set(c[key] - 20) }, '−20'), h('button', { class: 'sm', onclick: () => set(c[key] - 5) }, '−5'),
        h('button', { class: 'sm', onclick: () => set(0) }, '0'), h('button', { class: 'sm', onclick: () => set(c[key] + 5) }, '+5'), h('button', { class: 'sm', onclick: () => set(c[key] + 20) }, '+20')));
    };
    const refit = () => { const r = model.fit(); if (!r.ok) toast('Not enough dots for this model. Use the simple model or add dots.', 4000); else lastRms = r.rms; smoother.reset(); };
    const deg = h('select', {}, h('option', { value: 'auto' }, tr('Automatic (recommended)')), h('option', { value: 1 }, tr('Simple (needs few dots)')), h('option', { value: 2 }, tr('Curved (more precise, needs 9+ dots)'))); deg.value = c.autoModel !== false ? 'auto' : String(c.degree);
    const head = h('input', { type: 'checkbox' }); head.checked = c.head;
    const used = h('p', { class: 'gz-tip' });
    const showUsed = () => { const nm = { eye: tr('eyes'), lid: tr('eyelids'), head: tr('head position'), pose: tr('head turn and tilt'), tilt: tr('device tilt') }; used.textContent = tr('Using:') + ' ' + model.groups.map(g => nm[g]).join(', ') + ' · ' + (model.opt.degree >= 2 ? tr('curved') : tr('simple')) + (model.cv != null ? ' · ' + tr('expected error ≈ {n} px', { n: Math.round(model.cv * Math.hypot(innerWidth, innerHeight)) }) : ''); };
    deg.onchange = () => {
      if (deg.value === 'auto') {
        c.autoModel = true; const r = model.autoFit({ aspect: innerWidth / innerHeight, degrees: model.usable().length < 9 ? [1] : [1, 2] });
        if (r.ok && r.chosen) { c.degree = model.opt.degree; c.head = model.opt.head; head.checked = c.head; lastRms = r.rms; } else toast('Not enough dots for this model. Use the simple model or add dots.', 4000);
        smoother.reset();
      } else { c.autoModel = false; c.degree = +deg.value; model.opt.degree = c.degree; delete model.opt.groups; model.opt.head = c.head; refit(); }
      ctx.saveSettings(); showUsed();
    };
    head.onchange = () => { c.autoModel = false; deg.value = String(c.degree); c.head = head.checked; model.opt.head = c.head; delete model.opt.groups; ctx.saveSettings(); refit(); showUsed(); };
    showUsed();
    const selectBy = h('select', {}, h('option', { value: 'dwell' }, tr('Looking (dwell)')), h('option', { value: 'blink' }, tr('A long blink')), h('option', { value: 'switch' }, tr('A switch (Space / Enter)'))); selectBy.value = c.select || 'dwell'; selectBy.onchange = () => { c.select = selectBy.value; ctx.saveSettings(); };
    const nameIn = h('input', { dir: 'auto', value: activeSet()?.name || '', placeholder: tr('Calibration') + ' ' + stamp(Date.now()), style: 'width:100%;font:inherit;padding:6px;border-radius:6px;border:0' });
    const dot = h('input', { type: 'checkbox' }); dot.checked = c.showDot; dot.onchange = () => { c.showDot = dot.checked; ctx.saveSettings(); };
    side.append(h('h3', {}, tr('Test and tune')),
      h('p', { class: 'gz-tip' }, tr('Look at a number until it fills and turns green.') + ' ', tr('Hits:') + ' ', hits),
      h('h4', {}, tr('Steadiness')), slider('smooth', tr('Smoothing'), 0, 100, 1), slider('sticky', tr('Stay-still radius'), 0, 150, 5, v => v + ' px'), slider('blink', tr('Blink threshold'), .05, .25, .01),
      h('h4', {}, tr('Fix the position by hand')), nudge('offsetX', tr('Move left / right')), nudge('offsetY', tr('Move up / down')),
      slider('gainX', tr('Stretch left–right'), .6, 1.6, .02, v => (+v).toFixed(2)), slider('gainY', tr('Stretch up–down'), .6, 1.6, .02, v => (+v).toFixed(2)),
      h('button', { onclick: async () => { c.offsetX = c.offsetY = 0; c.gainX = c.gainY = 1; ctx.saveSettings(); stepTest(); } }, tr('Reset the manual fixes')), ' ',
      h('button', { onclick: async () => { const s = await capture(-1, .5, .5, { label: tr('Look at the centre'), manual: false }); if (s) { setCenterOffsets(meanRaw(s)); smoother.reset(); stepTest(); } } }, '＋ ' + tr('Set the centre from my gaze')),
      h('h4', {}, tr('Model')), deg, used, h('label', {}, head, ' ' + tr('Compensate for head movement')),
      h('h4', {}, tr('How to select')), h('label', {}, tr('Select a cell by')), selectBy, h('p', { class: 'gz-tip' }, tr('Looking = wait on the cell. Blink = close your eyes for a moment. Switch = press Space or Enter while looking at it.')), slider('blinkMs', tr('Blink: how long to close the eyes'), 300, 1500, 50, v => v + ' ms'),
      h('h4', {}, tr('Gaze dot')), h('label', {}, dot, ' ' + tr('Show where I am looking')), slider('dotSize', tr('Dot size'), 12, 200, 2, v => v + ' px'), h('button', { onclick: () => ctx.openPointer('pt') }, '🎯 ' + tr('Gaze pointer look…')),
      h('h4', {}, tr('Save these settings')), h('label', {}, tr('Name')), nameIn);
    body.append(grid, side);
    foot.append(h('button', { onclick: () => { wizardLive = false; stepReview(); } }, '◂ ' + tr('Back to the dots')), h('span', { class: 'sp' }),
      h('button', { class: 'pri', onclick: async () => {
        await saveSet(nameIn.value.trim(), true); saved = true; c.enabled = true; ctx.saveSettings(); wizardLive = false; close(); toast('Camera eye gaze is ready and switched on', 4000); ctx.onState();
      } }, '✔ ' + tr('Save and use')),
      activeSet() ? h('button', { onclick: async () => { await saveSet(nameIn.value.trim() || activeSet().name, false); saved = true; c.enabled = true; ctx.saveSettings(); wizardLive = false; close(); toast('Camera eye gaze is ready and switched on', 4000); ctx.onState(); } }, tr('Replace “{name}”', { name: activeSet().name })) : null);
  }

  // ---------------------------------------------------------------- the list of saved sets
  function openSets() {
    const list = h('div', {}); let d;
    const draw = () => {
      list.replaceChildren(...(sets.list.length ? [...sets.list].sort((a, b) => b.createdAt - a.createdAt).map(x => {
        const on = x.id === sets.active, px = x.rms != null && x.W ? Math.round(x.rms * Math.hypot(x.W, x.H) / Math.SQRT2) : null;
        return h('div', { class: 'brow' + (on ? ' cur' : ''), style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:8px;border-radius:10px;margin:6px 0;background:' + (on ? '#d9f2e3' : '#f1f3f8') },
          h('div', { style: 'flex:1;min-width:180px' }, h('b', {}, x.name), on ? h('span', {}, ' ✔ ' + tr('in use')) : '', h('br'),
            h('small', {}, tr('Created') + ': ' + stamp(x.createdAt) + (x.updatedAt ? ' · ' + tr('Updated') + ': ' + stamp(x.updatedAt) : '') + (px != null ? ' · ' + tr('error about {n} px', { n: px }) : '') + (x.W ? ' · ' + x.W + '×' + x.H : '') + (x.model && x.model.meta && x.model.meta.setup ? ' · ' + kindName(x.model.meta.setup) : ''))),
          on ? '' : h('button', { type: 'button', class: 'mini green', onclick: async () => { if (await useSet(x.id)) { toast('Using “{name}”', 3000, { name: x.name }); d.close(); if (root) { saved = true; close(); } } } }, tr('Use')),
          h('button', { type: 'button', class: 'mini gray', onclick: async () => { const n = await ctx.ui.askText(tr('New name'), x.name); if (n && n.trim()) { x.name = n.trim(); await persistSets(); draw(); } } }, tr('Rename')),
          h('button', { type: 'button', class: 'mini gray', onclick: async () => { sets.list.push({ ...structuredClone(x), id: 's' + Date.now().toString(36), name: x.name + ' ' + tr('(copy)'), createdAt: Date.now(), updatedAt: undefined }); await persistSets(); draw(); } }, tr('Copy')),
          h('button', { type: 'button', class: 'mini red', onclick: async () => { if (!(await ctx.ui.askYesNo(tr('Delete “{name}”?', { name: x.name })))) return; sets.list = sets.list.filter(q => q !== x); if (sets.active === x.id) sets.active = null; await persistSets(); draw(); } }, '🗑'));
      }) : [h('p', { class: 'hint' }, tr('Nothing saved yet. Set up the camera eye gaze and press “Save and use”: it is saved here with its date, and you can name it.'))]));
    };
    d = ctx.ui.openDialog('💾 ' + tr('My eye-gaze settings'), h('div', {}, h('p', { class: 'hint' }, tr('Each saved set keeps the calibration and all the tuning. Keep the ones that work well, and go back to one any time.')), list),
      [{ text: '👁 ' + tr('Set up a new one…'), cls: 'gray', onclick: () => { open(); } }, '-', { text: tr('Done') }], { ask: false }); draw();
  }

  async function onTurn() {
    if (!model || !model.fitted) return; const cur = orientKey(), mo = model.meta && model.meta.orient; if (!mo || mo === cur) { turnedAway = false; return; }
    const alt = [...sets.list].filter(x => x.model && x.model.meta && x.model.meta.orient === cur).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt))[0];
    if (alt && live && await useSet(alt.id)) toast('Switched to “{name}” for this screen position', 4000, { name: alt.name });
  }
  try { screen.orientation.addEventListener('change', onTurn); } catch { addEventListener('orientationchange', onTurn); }
  if (cam().tilt) startTilt();
  return {
    open, close, quickFix, startLive, stopLive, openSets, activeName: () => activeSet()?.name || '',
    isLive: () => live, hasCalibration: () => !!(model && model.fitted),
    async clear() { await idb.set('gazeCal', null); model = null; stopLive(); },
    _sets: () => sets,
    _debug: () => ({ model, lastFrame, step }),
  };
}
