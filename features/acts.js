// Cell actions: a cell runs a list of actions in order when it is selected.
// A cell without `acts` keeps the simple behaviour: link -> jump, url -> open link, comp -> open game, else speak + add to the message.
const SOUNDS = {   // built-in sounds, synthesised with the Web Audio API (no files, no licences)
  ding: [[880, 0, .5, 'sine', .3]], bell: [[1318, 0, 1.2, 'sine', .25], [1976, 0, .9, 'sine', .12], [659, 0, 1.4, 'sine', .15]],
  chime: [[523, 0, .4, 'triangle', .25], [659, .12, .4, 'triangle', .25], [784, .24, .6, 'triangle', .25]],
  success: [[523, 0, .15, 'square', .12], [659, .15, .15, 'square', .12], [784, .3, .35, 'square', .12]],
  fail: [[311, 0, .25, 'sawtooth', .15], [233, .25, .45, 'sawtooth', .15]],
  pop: [[700, 0, .08, 'sine', .35], [350, 0, .1, 'sine', .3]], drum: [[110, 0, .3, 'sine', .6], [55, 0, .4, 'sine', .5]],
  buzz: [[140, 0, .5, 'sawtooth', .18]], whoosh: [['noise', 0, .5, 'bandpass', .35]], clap: [['noise', 0, .12, 'highpass', .5], ['noise', .14, .12, 'highpass', .45]],
  rising: [[300, 0, .15, 'sine', .2], [400, .1, .15, 'sine', .2], [500, .2, .15, 'sine', .2], [650, .3, .3, 'sine', .2]],
};
let sndCtx = null;
function playBuiltin(name) {
  const pat = SOUNDS[name]; if (!pat) return;
  try {
    sndCtx = sndCtx || new (window.AudioContext || window.webkitAudioContext)(); if (sndCtx.state === 'suspended') sndCtx.resume();
    const t0 = sndCtx.currentTime, vol = (settings.speech && settings.speech.volume != null ? settings.speech.volume : 1);
    for (const [f, at, dur, type, gain] of pat) {
      const g = sndCtx.createGain(); g.gain.setValueAtTime(gain * vol, t0 + at); g.gain.exponentialRampToValueAtTime(.001, t0 + at + dur); g.connect(sndCtx.destination);
      if (f === 'noise') {
        const buf = sndCtx.createBuffer(1, Math.ceil(sndCtx.sampleRate * dur), sndCtx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const s = sndCtx.createBufferSource(); s.buffer = buf; const fl = sndCtx.createBiquadFilter(); fl.type = type; fl.frequency.value = type === 'bandpass' ? 900 : 1500; s.connect(fl); fl.connect(g); s.start(t0 + at);
      } else { const o = sndCtx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0 + at); o.connect(g); o.start(t0 + at); o.stop(t0 + at + dur + .05); }
    }
  } catch {}
}
const SOUND_NAMES = () => ({ ding: tr('Ding'), bell: tr('Bell'), chime: tr('Chime'), success: tr('Success'), fail: tr('Oops'), pop: tr('Pop'), drum: tr('Drum'), buzz: tr('Buzzer'), whoosh: tr('Whoosh'), clap: tr('Clap'), rising: tr('Rising') });

// ---- the catalogue shown in the editor (name, category, parameters)
const ACT_CATS = () => [['Speak', tr('Speak')], ['Write', tr('Message')], ['Jump', tr('Jump')], ['Sound', tr('Sound')], ['Apps', tr('Calls, links, games')], ['Lists', tr('Word lists')], ['Other', tr('Other')]];
const ACT_DEF = () => ({
  say: { cat: 'Speak', icon: '🔊', name: tr('Speak'), p: [{ k: 'text', label: tr('Text to speak (empty = the cell text)') }] },
  stop: { cat: 'Speak', icon: '🤫', name: tr('Stop speaking') },
  add: { cat: 'Write', icon: '✍️', name: tr('Add to the message'), p: [{ k: 'text', label: tr('Text to add (empty = the cell text)') }, { k: 'join', type: 'chk', label: tr('Join to the word being written (for letters)') }] },
  space: { cat: 'Write', icon: '␣', name: tr('Space: finish the word') },
  delchar: { cat: 'Write', icon: '⌫', name: tr('Delete the last letter') },
  speakbar: { cat: 'Write', icon: '🗣', name: tr('Speak the message') },
  sendbar: { cat: 'Write', icon: '📨', name: tr('Send the message (text, e-mail or web search)') },
  clearbar: { cat: 'Write', icon: '🧹', name: tr('Clear the message') },
  delword: { cat: 'Write', icon: '⌫', name: tr('Delete the last word') },
  go: { cat: 'Jump', icon: '➡️', name: tr('Jump to a board'), p: [{ k: 'to', type: 'board', label: tr('Board') }] },
  home: { cat: 'Jump', icon: '🏠', name: tr('Jump to the main board') },
  back: { cat: 'Jump', icon: '↩️', name: tr('Jump to the previous board') },
  sound: { cat: 'Sound', icon: '🔔', name: tr('Play a built-in sound'), p: [{ k: 'lib', type: 'sound', label: tr('Sound') }] },
  rec: { cat: 'Sound', icon: '🎙', name: tr('Play a recording from my sound bank'), p: [{ k: 'id', type: 'rec', label: tr('Recording') }] },
  link: { cat: 'Apps', icon: '📞', name: tr('Call, message, e-mail or open a website'), p: [{ k: 'url', label: tr('tel:+972…  sms:…  mailto:…  https://…') }, { k: 'ask', type: 'ask', label: tr('Ask before opening (recommended for calls)') }] },
  comp: { cat: 'Apps', icon: '🧩', name: tr('Open the game or book of this cell') },
  more: { cat: 'Lists', icon: '⏭', name: tr('Show more words from the list') },
  wait: { cat: 'Other', icon: '⏱', name: tr('Wait'), p: [{ k: 'ms', type: 'num', label: tr('Milliseconds') }] },
  rest: { cat: 'Other', icon: '😴', name: tr('Rest: pause or resume input') },
});
const homeBoard = () => boards.find(b => b.home) || boards[0];
function actsOf(c) {
  if (Array.isArray(c.acts)) return c.acts;
  const talk = !(settings.speech && settings.speech.cellSpeak === false);
  if (c.comp) return talk ? [{ t: 'say' }, { t: 'comp' }] : [{ t: 'comp' }];   // a game or book says its name, then opens
  if (c.url) return [{ t: 'link', url: c.url, ask: c.ask }];
  if (c.link) return talk ? [{ t: 'say' }, { t: 'go', to: c.link }] : [{ t: 'go', to: c.link }];   // so does a cell that opens another board
  return talk ? [{ t: 'say' }, { t: 'add' }] : [{ t: 'add' }];
}
// every board id a cell can jump to (used by import, delete and analysis)
const cellLinks = c => [...(c.link ? [c.link] : []), ...((c.acts || []).filter(a => a.t === 'go' && a.to).map(a => a.to))];
function remapLinks(c, fn) { if (c.link) { const v = fn(c.link); if (v) c.link = v; else delete c.link; } (c.acts || []).forEach(a => { if (a.t === 'go' && a.to) { const v = fn(a.to); if (v) a.to = v; else a.t = 'wait', a.ms = 0, delete a.to; } }); }

async function runActs(c, acts = actsOf(c)) {
  for (const a of acts) { if (a.t === 'wait') await new Promise(r => setTimeout(r, +a.ms || 0)); else runAct(c, a); }
}
function runAct(c, a) {
  const text = (a.text || '').trim() || c.speak || c.label;
  switch (a.t) {
    case 'say': stopAll(); if (!(a.text || '').trim() && (c.audio || c.rec)) playCell(c); else speak(text); break;
    case 'stop': stopAll(); break;
    case 'add': addText(text, a.join); break;
    case 'space': endWord(); break;
    case 'delchar': deleteBack(); break;
    case 'speakbar': endWord(); stopAll(); speak(sentence.join(' ')); break;
    case 'sendbar': sendMessage(); break;
    case 'clearbar': sentence = []; sentenceOpen = false; renderSentence(); suggestSoon(); break;
    case 'delword': sentence.pop(); sentenceOpen = false; renderSentence(); suggestSoon(); break;
    case 'go': if (a.to) go(a.to); break;
    case 'home': hist = []; go(homeBoard().id, false); break;
    case 'back': { const p = hist.pop(); if (p) go(p, false); break; }
    case 'sound': playBuiltin(a.lib); break;
    case 'rec': playRecording(a.id); break;
    case 'link': openLink({ ...c, url: a.url, ask: a.ask }); break;
    case 'comp': if (c.comp) openComponent(c); break;
    case 'more': if (typeof nextWords === 'function') nextWords(); break;
    case 'rest': if (typeof toggleRest === 'function') toggleRest(); break;
  }
}
function playRecording(id) {
  const r = (meta.recs || []).find(r => r.id === id); if (!r) return;
  stopAll(); audioEl = new Audio(r.data); audioEl.volume = Math.min(1, (settings.speech && settings.speech.volume != null) ? settings.speech.volume : 1); audioEl.play().catch(() => {});
}

// ---- editor: a list of actions with parameters, order and removal
function actSummary(a) { const d = ACT_DEF()[a.t]; return (d ? d.icon + ' ' + d.name : a.t); }
function buildActsEditor(tmp, onChange) {
  const box = h('div', { class: 'acts' });
  const boardOpts = sel => { sel.append(h('option', { value: '' }, tr('— choose —'))); boards.filter(b => b.id !== curId).forEach(b => sel.append(h('option', { value: b.id }, b.name))); sel.append(h('option', { value: '@new' }, '➕ ' + tr('New board…'))); };
  function render() {
    box.replaceChildren();
    tmp.acts.forEach((a, i) => {
      const d = ACT_DEF()[a.t] || { name: a.t, icon: '?' };
      const row = h('div', { class: 'act' }, h('div', { class: 'act-h' }, h('b', {}, (i + 1) + '. ' + d.icon + ' ' + d.name), h('span', { class: 'sp' }),
        h('button', { type: 'button', class: 'mini gray', title: tr('Move up'), disabled: i === 0, onclick: () => { [tmp.acts[i - 1], tmp.acts[i]] = [tmp.acts[i], tmp.acts[i - 1]]; render(); } }, '↑'),
        h('button', { type: 'button', class: 'mini gray', title: tr('Move down'), disabled: i === tmp.acts.length - 1, onclick: () => { [tmp.acts[i + 1], tmp.acts[i]] = [tmp.acts[i], tmp.acts[i + 1]]; render(); } }, '↓'),
        h('button', { type: 'button', class: 'mini red', title: tr('Remove'), onclick: () => { tmp.acts.splice(i, 1); render(); } }, '✖')));
      (d.p || []).forEach(p => {
        let inp;
        if (p.type === 'board') { inp = h('select', {}); boardOpts(inp); inp.value = a[p.k] || ''; inp.onchange = async () => { if (inp.value === '@new') { const n = await askText(tr('Name of the new board'), tr('New board')); if (n == null) { inp.value = a[p.k] || ''; return; } const nb = { id: uid(), name: n.trim() || tr('New board'), cols: 4, rows: 3, bg: '#ffffff', cells: [] }; boards.push(nb); a[p.k] = nb.id; render(); } else a[p.k] = inp.value; }; }
        else if (p.type === 'sound') { inp = h('select', {}); Object.entries(SOUND_NAMES()).forEach(([k, v]) => inp.append(h('option', { value: k }, v))); inp.value = a[p.k] || 'ding'; a[p.k] = inp.value; inp.onchange = () => { a[p.k] = inp.value; playBuiltin(inp.value); }; }
        else if (p.type === 'rec') { inp = h('select', {}); (meta.recs || []).forEach(r => inp.append(h('option', { value: r.id }, r.name))); if (!(meta.recs || []).length) inp.append(h('option', { value: '' }, tr('(no recordings yet: open ⚙ → Sounds)'))); inp.value = a[p.k] || ''; if (!a[p.k] && inp.value) a[p.k] = inp.value; inp.onchange = () => { a[p.k] = inp.value; playRecording(inp.value); }; }
        else if (p.type === 'chk') { inp = h('input', { type: 'checkbox' }); inp.checked = !!a[p.k]; inp.onchange = () => { a[p.k] = inp.checked || undefined; }; row.append(h('label', {}, inp, ' ' + p.label)); return; }
        else if (p.type === 'ask') { inp = h('input', { type: 'checkbox' }); inp.checked = a.ask !== false; inp.onchange = () => { a.ask = inp.checked ? undefined : false; }; row.append(h('label', {}, inp, ' ' + p.label)); return; }
        else if (p.type === 'num') { inp = h('input', { type: 'number', min: 0, max: 60000, value: a[p.k] ?? 500 }); a[p.k] = +inp.value; inp.oninput = () => { a[p.k] = +inp.value || 0; }; }
        else { inp = h('input', { dir: 'auto', placeholder: p.label, value: a[p.k] || '' }); inp.oninput = () => { a[p.k] = inp.value; }; }
        row.append(p.type === 'ask' ? inp : h('div', {}, p.type ? h('label', {}, p.label) : null, inp));
      });
      box.append(row);
    });
    const add = h('div', { class: 'act-add' }), cat = h('select', {}), sel = h('select', {});
    ACT_CATS().forEach(([k, v]) => cat.append(h('option', { value: k }, v)));
    const fillSel = () => { sel.replaceChildren(); Object.entries(ACT_DEF()).filter(([k, d]) => d.cat === cat.value && (k !== 'comp' || tmp.comp)).forEach(([k, d]) => sel.append(h('option', { value: k }, d.icon + ' ' + d.name))); };
    cat.onchange = fillSel; fillSel();
    add.append(h('label', {}, tr('Add an action')), h('div', { class: 'row' }, cat, sel, h('button', { type: 'button', class: 'mini', style: 'flex:0 0 auto', onclick: () => { if (!sel.value) return; tmp.acts.push({ t: sel.value }); render(); } }, '➕ ' + tr('Add'))));
    box.append(add); onChange && onChange();
  }
  render(); return box;
}
