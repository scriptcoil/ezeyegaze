// Access: how a cell is selected (touch, hold, look, switch scanning), how the selected cell is shown, spoken feedback, rest, and speech options.
const ACC_DEF = { touch: 'first', holdMs: 700, repeatMs: 0, clock: true, hl: 'border', hlColor: '#e8a317', fbHighlight: 'none', fbSelect: 'none',
  scan: { on: false, mode: 'cell', auto: true, ms: 1300, audio: 'none', clickIsSwitch: false } };
const SPEECH_DEF = { volume: 1, cellSpeak: true, typing: { letter: false, word: false, sentence: false }, notify: 'none', fbVoice: '', rules: [] };
function ensureAccSettings() {
  settings.acc = { ...structuredClone(ACC_DEF), ...(settings.acc || {}), scan: { ...ACC_DEF.scan, ...((settings.acc || {}).scan || {}) } };
  settings.speech = { ...structuredClone(SPEECH_DEF), ...(settings.speech || {}), typing: { ...SPEECH_DEF.typing, ...((settings.speech || {}).typing || {}) } };
  settings.camera.select = settings.camera.select || 'dwell'; settings.camera.blinkMs = settings.camera.blinkMs || 700;
}
// ---- speech helpers (used by speak() in index.html)
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function applyRules(text) {
  for (const r of (settings.speech.rules || [])) if (r.from && r.to != null) text = text.replace(new RegExp('(^|[\\s,.;:!?])' + escRe(r.from) + '(?=$|[\\s,.;:!?])', 'gi'), (m, p) => p + r.to);
  return text;
}
function speakFeedback(text) { if (text) speak(text, true); }
function speakTyping(text) {       // "speak while typing": after each letter, word or sentence
  const t = settings.speech.typing; if (!t) return;
  if (t.letter && text.length === 1) return speak(text);
  if (t.sentence && /[.!?…]$/.test(text)) return speak(sentence.join(' ').replace(/\s+([.!?…])/g, '$1'));
  if (t.word && text.length > 1) speak(text);
}
function feedbackSelect(c) {
  const m = settings.acc.fbSelect; if (m === 'click') playBuiltin('pop'); else if (m === 'speak' && !actsOf(c).some(a => a.t === 'say')) speakFeedback(c.label);
}
function feedbackHighlight(el) {
  const m = settings.acc.fbHighlight; if (m === 'none' || !el) return;
  if (m === 'click') playBuiltin('ding'); else speakFeedback(el.getAttribute('aria-label') || el.textContent.trim());
}
const origToast = typeof toast === 'function' ? toast : null;
function notifyToast(msg) { const m = settings.speech.notify; if (m === 'sound' || m === 'both') playBuiltin('chime'); if (m === 'both') speakFeedback(tr(msg)); }

// ---- rest (pause eye / camera input)
function toggleRest() {
  restOn = !restOn; document.body.classList.toggle('resting', restOn); stopDwell(); if (typeof scanner !== 'undefined') scanner.refresh();
  const b = $('#bRest'); if (b) { b.classList.toggle('on', restOn); b.textContent = restOn ? '👀 ' + tr('Continue') : '😴'; }
  $('#restMsg').style.display = restOn ? 'flex' : 'none';
}

// ---- touch modes (finger on a touch screen): first touched, last touched, touch and hold, or none
let tState = null;
function cellElAt(x, y) { const e = document.elementFromPoint(x, y); return e && e.closest && e.closest('#grid .cell'); }
function initTouch() {
  const g = $('#grid');
  g.addEventListener('pointerdown', e => {
    if (edit || e.pointerType === 'mouse' || settings.acc.touch === 'first') return;
    const el = cellElAt(e.clientX, e.clientY); tState = { el: null, t: 0, x: e.clientX, y: e.clientY }; if (settings.acc.touch === 'off') return; setHl(el);
  }, true);
  g.addEventListener('pointermove', e => { if (tState && settings.acc.touch !== 'off') { const el = cellElAt(e.clientX, e.clientY); if (el !== tState.el) setHl(el); } });
  const end = e => {
    if (!tState) return; const st = tState; tState = null; const el = st.el; clearHl(); if (!el || settings.acc.touch === 'off') return;
    const held = performance.now() - st.t; if (settings.acc.touch === 'hold' && held < settings.acc.holdMs) return; el.dataset.fromTouch = '1'; el.click();
  };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', () => { tState = null; clearHl(); });
  function setHl(el) { clearHl(); if (!el) return; tState.el = el; tState.t = performance.now(); el.classList.add('dwelling'); el.style.setProperty('--dwell', settings.acc.holdMs + 'ms'); if (settings.acc.touch === 'last') el.querySelector('.bar-fill').style.transition = 'none'; feedbackHighlight(el); }
  function clearHl() { $('#grid').querySelectorAll('.dwelling').forEach(x => { x.classList.remove('dwelling'); x.style.removeProperty('--dwell'); }); }
}
// a click that came from a finger is handled by the touch modes above (called from the cell's click handler)
function touchClickAllowed(e) {       // the browser's own click after a finger touch is replaced by the modes above; our own click() carries the marker
  const el = e && e.currentTarget; if (el && el.dataset.fromTouch) { delete el.dataset.fromTouch; return true; }
  if (!e || !e.isTrusted) return true; if (e.pointerType === 'mouse' || !e.pointerType) return true;
  return settings.acc.touch === 'first';
}

// ---- switch scanning: cell by cell, or by rows / columns first
const scanner = (() => {
  let items = [], groups = [], level = 0, gi = 0, ii = 0, timer = null, active = false, cycles = 0;
  const clear = () => document.querySelectorAll('.scan-hl').forEach(e => e.classList.remove('scan-hl'));
  function collect() {
    const cells = [...$('#grid').querySelectorAll('.cell')].filter(el => !el.classList.contains('acc-off') && !el.classList.contains('acc-touch') && !el.classList.contains('acc-hidden') && el.dataset.dwell);
    const bar = ['#bHome', '#bBack', '#bSpeak', '#bDel', '#bClear', '#bRest'].map(s => $(s)).filter(e => e && e.offsetParent !== null);
    const r = e => e.getBoundingClientRect(); const mode = settings.acc.scan.mode;
    items = [...cells, ...bar];
    if (mode === 'cell') { groups = []; return; }
    const key = e => mode === 'row' ? Math.round(r(e).top / 8) : Math.round(r(e).left / 8), map = new Map();
    cells.forEach(e => { const k = key(e); (map.get(k) || map.set(k, []).get(k)).push(e); });
    groups = [...map.entries()].sort((a, b) => a[0] - b[0]).map(x => x[1]); if (bar.length) groups.push(bar);
  }
  function show() {
    clear(); const s = settings.acc.scan; let el;
    if (s.mode === 'cell') { el = items[ii]; el && el.classList.add('scan-hl'); }
    else if (level === 0) { (groups[gi] || []).forEach(e => e.classList.add('scan-hl')); el = (groups[gi] || [])[0]; }
    else { el = (groups[gi] || [])[ii]; el && el.classList.add('scan-hl'); }
    if (el) { if (s.audio === 'click') playBuiltin('ding'); else if (s.audio === 'speak' && !(s.mode !== 'cell' && level === 0)) speakFeedback(el.getAttribute('aria-label') || el.textContent.trim()); }
  }
  function step() {
    const s = settings.acc.scan; if (!active || restOn && false) return;
    if (s.mode === 'cell') ii = (ii + 1) % Math.max(1, items.length);
    else if (level === 0) gi = (gi + 1) % Math.max(1, groups.length);
    else { const n = (groups[gi] || []).length; ii++; if (ii >= n) { level = 0; ii = 0; } }
    show();
  }
  function pick() {
    const s = settings.acc.scan; let el;
    if (s.mode === 'cell') el = items[ii];
    else if (level === 0) { level = 1; ii = 0; show(); schedule(); return; }
    else el = (groups[gi] || [])[ii];
    if (!el) return; clear();
    if (el.classList.contains('cell')) { el.dataset.switchSel = '1'; el.click(); } else el.click();
    level = 0; gi = 0; ii = 0; setTimeout(() => { collect(); show(); schedule(); }, 150);
  }
  function schedule() { clearInterval(timer); if (active && settings.acc.scan.auto) timer = setInterval(step, settings.acc.scan.ms); }
  function refresh() { clearInterval(timer); clear(); active = !!settings.acc.scan.on && !edit && !document.querySelector('dialog[open]') && !$('#comp').hidden === false; if (!active) { document.body.classList.remove('scanning'); return; }
    document.body.classList.add('scanning'); collect(); level = 0; gi = 0; ii = 0; show(); schedule(); }
  document.addEventListener('keydown', e => {
    if (!settings.acc || !settings.acc.scan.on || edit) return; if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (document.querySelector('dialog[open]:not(#dOpen):not(#dCloseAsk)')) return;
    const k = e.key; if (k === ' ' || k === 'Enter') { e.preventDefault(); if (active) pick(); }
    else if (k === 'ArrowRight' || k === 'Tab' || k === 'ArrowDown') { if (!settings.acc.scan.auto) { e.preventDefault(); step(); } }
    else if (k === 'Escape' && level === 1) { level = 0; ii = 0; show(); }
  });
  document.addEventListener('pointerdown', e => { if (active && settings.acc.scan.clickIsSwitch && !e.target.closest('dialog,#comp,#topbar,#sentence')) pick(); });
  return { refresh, step, pick, get active() { return active; } };
})();

// ---- settings fieldsets (built from code so they can be translated like everything else)
function buildAccessSettings() {
  const wrap = h('div', { id: 'accSettings' });
  const sel = (opts, get, set) => { const s = h('select', {}, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = get(); s.onchange = () => { set(s.value); saveSettings(); refreshAccess(); }; return s; };
  const chk = (text, get, set) => { const i = h('input', { type: 'checkbox' }); i.checked = !!get(); i.onchange = () => { set(i.checked); saveSettings(); refreshAccess(); }; return h('label', {}, i, ' ' + text); };
  const rng = (get, set, min, max, step, fmt = v => v) => { const v = h('b', {}, fmt(get())), i = h('input', { type: 'range', min, max, step, value: get() }); i.oninput = () => { set(+i.value); v.textContent = fmt(+i.value); saveSettings(); refreshAccess(); }; return [v, i]; };
  const A = settings.acc, S = settings.speech, SC = settings.acc.scan;
  const [vv, vi] = rng(() => S.volume, v => S.volume = v, 0.1, 1, 0.1, v => Math.round(v * 100) + '%');
  const rules = h('div', {}), drawRules = () => { rules.replaceChildren(...S.rules.map((r, i) => { const f = h('input', { dir: 'auto', value: r.from, placeholder: tr('Word') }), t = h('input', { dir: 'auto', value: r.to, placeholder: tr('Say it like this') }); f.onchange = () => { r.from = f.value; saveSettings(); }; t.onchange = () => { r.to = t.value; saveSettings(); };
    return h('div', { class: 'wrow' }, f, '→', t, h('button', { type: 'button', class: 'mini gray', title: tr('Test'), onclick: () => speak(r.from) }, '▶'), h('button', { type: 'button', class: 'mini red', onclick: () => { S.rules.splice(i, 1); saveSettings(); drawRules(); } }, '✖')); })); };
  drawRules();
  const fbVoice = h('select', {}); const fillVoices = () => { fbVoice.replaceChildren(h('option', { value: '' }, tr('Same as the main voice')), ...HE_VOICES.map(([id, l]) => h('option', { value: id }, l())), ...voices.map(v => h('option', { value: v.voiceURI }, v.name + ' (' + v.lang + ')'))); fbVoice.value = S.fbVoice || ''; }; fillVoices(); fbVoice.onchange = () => { S.fbVoice = fbVoice.value; saveSettings(); }; setTimeout(fillVoices, 800);
  const [hv, hi] = rng(() => A.holdMs, v => A.holdMs = v, 200, 2500, 50, v => v + ' ms'), [rv, ri] = rng(() => A.repeatMs, v => A.repeatMs = v, 0, 3000, 100, v => v ? v + ' ms' : tr('off')), [sv, si] = rng(() => SC.ms, v => SC.ms = v, 400, 4000, 100, v => (v / 1000).toFixed(1) + ' s');
  wrap.append(
    h('fieldset', {}, h('legend', {}, tr('Speech options')),
      h('label', {}, tr('Volume') + ': ', vv), vi,
      chk(tr('Cells speak when selected (turn off to only write into the message and speak it with 🔊)'), () => S.cellSpeak, v => S.cellSpeak = v),
      h('label', {}, tr('Speak the message while writing')), h('div', { class: 'row' }, chk(tr('each letter'), () => S.typing.letter, v => S.typing.letter = v), chk(tr('each word'), () => S.typing.word, v => S.typing.word = v), chk(tr('each sentence'), () => S.typing.sentence, v => S.typing.sentence = v)),
      h('label', {}, tr('Voice for spoken feedback and messages')), fbVoice,
      h('label', {}, tr('Notifications')), sel([['none', tr('Silent')], ['sound', tr('Sound only')], ['both', tr('Sound and speak the message')]], () => S.notify, v => S.notify = v),
      h('label', {}, tr('Pronunciation rules (when a word is said wrongly)')), rules,
      h('button', { type: 'button', class: 'mini gray', onclick: () => { S.rules.push({ from: '', to: '' }); drawRules(); } }, '➕ ' + tr('Add a rule'))),
    h('fieldset', {}, h('legend', {}, tr('How cells are selected')),
      h('label', {}, tr('Touch screen')), sel([['first', tr('Touch = select at once')], ['last', tr('Slide, then lift the finger on the cell to select')], ['hold', tr('Touch and hold to select')], ['off', tr('Touch does not select')]], () => A.touch, v => A.touch = v),
      h('label', {}, tr('Hold time') + ': ', hv), hi,
      h('label', {}, tr('Prevent repeated selections of the same cell for') + ': ', rv), ri,
      h('label', {}, tr('Selected cell highlight')), sel([['border', tr('Coloured border')], ['fill', tr('Coloured fill')], ['grow', tr('Grow the cell')]], () => A.hl, v => A.hl = v),
      h('label', {}, tr('Highlight colour')), (() => { const i = h('input', { type: 'color', value: A.hlColor }); i.oninput = () => { A.hlColor = i.value; saveSettings(); refreshAccess(); }; return i; })(),
      chk(tr('Show the timer bar while waiting'), () => A.clock, v => A.clock = v),
      h('label', {}, tr('Sound when a cell is highlighted')), sel([['none', tr('None')], ['click', tr('A click')], ['speak', tr('Speak the cell')]], () => A.fbHighlight, v => A.fbHighlight = v),
      h('label', {}, tr('Sound when a cell is selected')), sel([['none', tr('None')], ['click', tr('A click')], ['speak', tr('Speak the cell')]], () => A.fbSelect, v => A.fbSelect = v)),
    h('fieldset', {}, h('legend', {}, tr('Switch scanning')),
      h('p', { class: 'hint' }, tr('For one or two switches (they act as the Space / Enter and → keys). Cells are highlighted one after another; press the switch to choose.')),
      chk(tr('Use switch scanning'), () => SC.on, v => SC.on = v),
      h('label', {}, tr('Scanning pattern')), sel([['cell', tr('Cell by cell')], ['row', tr('By rows, then cells')], ['col', tr('By columns, then cells')]], () => SC.mode, v => SC.mode = v),
      chk(tr('Move on by itself (otherwise press the “next” switch: → or Tab)'), () => SC.auto, v => SC.auto = v),
      h('label', {}, tr('Time on each cell') + ': ', sv), si,
      h('label', {}, tr('While scanning')), sel([['none', tr('Only highlight')], ['click', tr('Click at each step')], ['speak', tr('Speak each cell')]], () => SC.audio, v => SC.audio = v),
      chk(tr('A mouse click on the background is the switch'), () => SC.clickIsSwitch, v => SC.clickIsSwitch = v),
      (() => { const out = h('div', { class: 'hint', style: 'min-height:2em' }, tr('Test: press your switch here')), t = h('button', { type: 'button', class: 'gray' }, tr('Switch test')); t.onkeydown = e => { e.preventDefault(); out.textContent = '🟢 ' + tr('Switch pressed') + ': ' + (e.key === ' ' ? 'Space' : e.key); clearTimeout(out._t); out._t = setTimeout(() => out.textContent = tr('Test: press your switch here'), 1200); }; return h('div', {}, t, out); })()));
  return wrap;
}
function refreshAccess() {
  const A = settings.acc, r = document.documentElement.style; r.setProperty('--hlc', A.hlColor);
  document.body.dataset.hl = A.hl; document.body.classList.toggle('noclock', !A.clock);
  scanner.refresh();
}
function initAccess() {
  ensureAccSettings(); initTouch();
  const rest = h('button', { id: 'bRest', title: tr('Rest: pause the eyes or camera (select again to continue)'), 'data-dwell': '1', onclick: toggleRest }, '😴'); $('#bEdit').before(rest);
  document.body.append(h('div', { id: 'restMsg' }, h('div', {}, '😴 ' + tr('Resting. Select the button at the top to continue.'))));
  const sets = buildAccessSettings(); $('#dSet fieldset:nth-of-type(3)').after(sets);
  refreshAccess();
}
