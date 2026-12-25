// Writing: letters and words, predictions, the message bar, writing area types (talk, text message, e-mail, web search), ready-made boards.
let sentenceOpen = false;                    // the last word of the message is still being typed (letter by letter)
const FREQ_WORDS = {
  en: 'I you he she we they it the a and to is are want like need more help please thank thanks yes no not stop go come eat drink play look see hear feel good bad happy sad tired hungry thirsty hot cold big little my your this that here there what where who why when how can do have make give get take put open close up down in on with for from home school mom dad friend water food toilet bed music book game TV phone hello goodbye sorry love'.split(' '),
  he: 'אני אתה את הוא היא אנחנו הם רוצה אוהב צריך עוד עזרה בבקשה תודה כן לא עצור די בוא לך אכול שתה שחק תסתכל שומע מרגיש טוב רע שמח עצוב עייף רעב צמא חם קר גדול קטן שלי שלך זה פה שם מה איפה מי למה מתי איך אפשר יש עשה תן קח פתח סגור למעלה למטה עם בית בית-ספר אמא אבא חבר מים אוכל שירותים מיטה מוזיקה ספר משחק טלוויזיה טלפון שלום להתראות סליחה אהבה'.split(' '),
};
function addText(t, join) {
  if (!t) return; const open = sentenceOpen;
  if (join && open && sentence.length) sentence[sentence.length - 1] += t; else { if (open) learnWord(sentence[sentence.length - 1]); sentence.push(t); }
  sentenceOpen = !!join; if (!join) learnWord(t);
  renderSentence(); suggestSoon(); if (typeof speakTyping === 'function') speakTyping(t);
}
function endWord() { if (sentenceOpen && sentence.length) { learnWord(sentence[sentence.length - 1]); const w = sentence[sentence.length - 1]; sentenceOpen = false; renderSentence(); suggestSoon(); if (settings.speech.typing.word) speak(w); } sentenceOpen = false; }
function deleteBack() {
  if (sentenceOpen && sentence.length) { const l = sentence[sentence.length - 1].slice(0, -1); if (l) sentence[sentence.length - 1] = l; else { sentence.pop(); sentenceOpen = false; } }
  else sentence.pop();
  renderSentence(); suggestSoon();
}
function learnWord(w) { if (!w || settings.learn === false || w.length < 2 || /\d/.test(w)) return; settings.freq = settings.freq || {}; const k = w.toLowerCase(); settings.freq[k] = (settings.freq[k] || 0) + 1; clearTimeout(learnWord.t); learnWord.t = setTimeout(saveSettings, 800); }
function vocabulary() {
  const set = new Set(), add = w => { if (w && w.length > 0 && !/\s/.test(w)) set.add(w); };
  boards.forEach(b => b.cells.forEach(c => { if (!c.link && !c.comp && !c.url && (c.label || '').length > 1) add(c.label); }));
  (meta.lists || []).forEach(l => l.words.forEach(w => add(w.t)));
  (LOC.code === 'he' ? FREQ_WORDS.he : FREQ_WORDS.en).forEach(add); FREQ_WORDS.en.concat(FREQ_WORDS.he).forEach(add); Object.keys(settings.freq || {}).forEach(add); return [...set];
}
function predictFor(prefix) {
  const p = prefix.toLowerCase(), f = settings.freq || {}; if (!p) return [];
  return vocabulary().filter(w => w.toLowerCase().startsWith(p) && w.toLowerCase() !== p).sort((a, b) => (f[b.toLowerCase()] || 0) - (f[a.toLowerCase()] || 0) || a.length - b.length || a.localeCompare(b)).slice(0, 6);
}
function renderPredict() {
  const box = $('#suggest'); box.replaceChildren(); if (edit || !sentenceOpen || !sentence.length) return;
  predictFor(sentence[sentence.length - 1]).forEach(w => { const b = h('button', { 'data-dwell': '1', onclick: () => { sentence[sentence.length - 1] = w; sentenceOpen = false; learnWord(w); renderSentence(); suggestSoon(); if (settings.speech.typing.word) speak(w); } }, w, h('i', { class: 'bar-fill' })); box.append(b); });
}
function imageFor(word) { const k = word.toLowerCase(); for (const b of boards) for (const c of b.cells) if (c.image && (c.label || '').toLowerCase() === k) return c.image; return null; }
function renderBar() {
  const w = $('#words'); w.replaceChildren();
  sentence.forEach(t => { const im = settings.barSymbols ? imageFor(t) : null; w.append(h('span', {}, im ? h('img', { src: im, class: 'bimg' }) : null, im ? h('br') : null, t)); });
}
// ---- writing area types: talk, text message, e-mail, web search
const WRITE_TYPES = () => [['chat', tr('Talk (speak the message)')], ['sms', tr('Text message')], ['email', tr('E-mail')], ['search', tr('Search the web')]];
function sendMessage() {
  const b = cur(), t = (b.writeType || 'chat'), text = sentence.join(' ').replace(/\s+([.,!?;:])/g, '$1').trim(); if (!text) return toast('The message is empty');
  const to = (b.writeTo || '').trim(), enc = encodeURIComponent(text);
  if (t === 'chat') return speak(text);
  if (t === 'sms') return openLink({ label: to || tr('this number'), url: 'sms:' + to.replace(/[\s()-]/g, '') + '?body=' + enc });
  if (t === 'email') return openLink({ label: to || tr('this address'), url: 'mailto:' + to + '?body=' + enc });
  if (t === 'search') return openLink({ label: text, url: 'https://duckduckgo.com/?q=' + enc, ask: false });
}
function updateWriteUi() {
  const b = cur(), t = b.writeType || 'chat', s = $('#bSend'); if (!s) return; s.hidden = t === 'chat' || edit;
  s.firstChild.nodeValue = { sms: '📨 ' + tr('Send'), email: '✉ ' + tr('Send'), search: '🔎 ' + tr('Search') }[t] || '';
}
function openTypeDialog() {
  const ta = h('textarea', { rows: 4, dir: 'auto', value: sentence.join(' ') }); ta.value = sentence.join(' ');
  openDialog('⌨ ' + tr('Type the message'), ta, [{ text: tr('OK'), onclick: () => { sentence = ta.value.split(/\s+/).filter(Boolean); sentenceOpen = false; renderSentence(); suggestSoon(); } }, { text: tr('Cancel'), cls: 'gray' }], { ask: false }); setTimeout(() => ta.focus(), 50);
}
// ---- ready-made boards
const KEYS = {
  he: ['קראטוןםפ', 'שדגכעיחלךף', 'זסבהנמצתץ'], en: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
};
function actCell(label, emoji, color, x, y, acts, extra = {}) { return { id: uid(), label, emoji, bg: color, fg: '#111111', x, y, w: 1, h: 1, acts, ...extra }; }
function buildKeyboard(lang) {
  const rows = KEYS[lang], b = { id: uid(), name: lang === 'he' ? tr('Keyboard (Hebrew)') : tr('Keyboard (English)'), cols: 10, rows: 5, bg: '#eef2fa', gap: 5, cells: [] };
  rows.forEach((r, y) => [...r].forEach((ch, x) => b.cells.push(actCell(ch, '', '#ffffff', x, y, [{ t: 'add', text: ch, join: true }], { fs: 34, tpos: undefined }))));
  '1234567890'.split('').forEach((ch, x) => b.cells.push(actCell(ch, '', '#fff7d6', x, 3, [{ t: 'add', text: ch, join: true }], { fs: 30 })));
  const ctl = [['␣', tr('Space'), '#c9f2c7', 3, [{ t: 'space' }]], ['.', '', '#e6e6e6', 1, [{ t: 'add', text: '.' }]], [',', '', '#e6e6e6', 1, [{ t: 'add', text: ',' }]], ['?', '', '#e6e6e6', 1, [{ t: 'add', text: '?' }]], ['!', '', '#e6e6e6', 1, [{ t: 'add', text: '!' }]],
    ['⌫', '', '#ffd2b3', 1, [{ t: 'delchar' }]], ['🔊', '', '#bfe3ff', 1, [{ t: 'space' }, { t: 'speakbar' }]], ['✖', '', '#ffb3b3', 1, [{ t: 'clearbar' }]]];
  let x = 0; ctl.forEach(([sym, name, col, w, acts]) => { b.cells.push({ ...actCell(name || sym, sym === '␣' ? '' : '', col, x, 4, acts, { fs: sym.length === 1 && !name ? 34 : 26 }), w, label: name || sym }); x += w; });
  return b;
}
const CORE = {
  en: { name: 'Core words', words: [['I', '🙋', 'p'], ['you', '👉', 'p'], ['it', '📦', 'p'], ['we', '👥', 'p'], ['want', '🤲', 'v'], ['like', '❤️', 'v'], ['go', '🚶', 'v'], ['stop', '✋', 'n'], ['help', '🆘', 'v'], ['more', '➕', 'v'], ['eat', '🍽️', 'v'], ['drink', '🥤', 'v'], ['play', '🎮', 'v'], ['look', '👀', 'v'], ['yes', '👍', 's'], ['no', '👎', 'n'], ['not', '🚫', 'n'], ['please', '🙏', 's'], ['thank you', '😊', 's'], ['big', '🐘', 'a'], ['little', '🐜', 'a'], ['good', '😀', 'a'], ['bad', '😞', 'a'], ['what', '❓', 'q'], ['where', '📍', 'q'], ['who', '🧑', 'q'], ['this', '👇', 'p'], ['my', '🫵', 'p']],
    topics: { 'Food and drink': [['water', '💧'], ['milk', '🥛'], ['juice', '🧃'], ['apple', '🍎'], ['bread', '🍞'], ['banana', '🍌'], ['cookie', '🍪'], ['soup', '🍲']], Feelings: [['happy', '😀'], ['sad', '😢'], ['angry', '😠'], ['tired', '😴'], ['scared', '😨'], ['hurts', '🤕'], ['hungry', '😋'], ['love', '❤️']], Places: [['home', '🏠'], ['school', '🏫'], ['park', '🌳'], ['bathroom', '🚽'], ['bed', '🛏️'], ['outside', '🌤️'], ['shop', '🛒'], ['car', '🚗']] } },
  he: { name: 'מילות ליבה', words: [['אני', '🙋', 'p'], ['אתה', '👉', 'p'], ['זה', '📦', 'p'], ['אנחנו', '👥', 'p'], ['רוצה', '🤲', 'v'], ['אוהב', '❤️', 'v'], ['ללכת', '🚶', 'v'], ['עצור', '✋', 'n'], ['עזרה', '🆘', 'v'], ['עוד', '➕', 'v'], ['לאכול', '🍽️', 'v'], ['לשתות', '🥤', 'v'], ['לשחק', '🎮', 'v'], ['להסתכל', '👀', 'v'], ['כן', '👍', 's'], ['לא', '👎', 'n'], ['אין', '🚫', 'n'], ['בבקשה', '🙏', 's'], ['תודה', '😊', 's'], ['גדול', '🐘', 'a'], ['קטן', '🐜', 'a'], ['טוב', '😀', 'a'], ['רע', '😞', 'a'], ['מה', '❓', 'q'], ['איפה', '📍', 'q'], ['מי', '🧑', 'q'], ['זהו', '👇', 'p'], ['שלי', '🫵', 'p']],
    topics: { 'אוכל ושתייה': [['מים', '💧'], ['חלב', '🥛'], ['מיץ', '🧃'], ['תפוח', '🍎'], ['לחם', '🍞'], ['בננה', '🍌'], ['עוגייה', '🍪'], ['מרק', '🍲']], רגשות: [['שמח', '😀'], ['עצוב', '😢'], ['כועס', '😠'], ['עייף', '😴'], ['מפחד', '😨'], ['כואב', '🤕'], ['רעב', '😋'], ['אוהב', '❤️']], מקומות: [['בית', '🏠'], ['בית ספר', '🏫'], ['גן שעשועים', '🌳'], ['שירותים', '🚽'], ['מיטה', '🛏️'], ['בחוץ', '🌤️'], ['חנות', '🛒'], ['מכונית', '🚗']] } },
};
const FITZ = { p: '#ffe99a', v: '#c9f2c7', n: '#ffb3b3', s: '#ffc2d9', a: '#bfe3ff', q: '#d9d3f5' };   // pronouns yellow, verbs green, no/stop red, social pink, describing blue, questions purple
function buildCore(lang) {
  const C = CORE[lang], core = { id: uid(), name: C.name, cols: 7, rows: 6, bg: '#ffffff', cells: [], gap: 6 }, extra = [];
  C.words.forEach(([t, e, k], i) => core.cells.push({ id: uid(), label: t, emoji: e, bg: FITZ[k], fg: '#111111', x: i % 7, y: Math.floor(i / 7), w: 1, h: 1 }));
  let i = C.words.length;
  Object.entries(C.topics).forEach(([name, ws]) => {
    const tb = { id: uid(), name, cols: 4, rows: 3, bg: '#fffaf0', cells: [] };
    ws.forEach(([t, e], j) => tb.cells.push({ id: uid(), label: t, emoji: e, bg: '#ffe2b0', fg: '#111111', x: j % 4, y: Math.floor(j / 4), w: 1, h: 1 }));
    tb.cells.push({ id: uid(), label: lang === 'he' ? 'ליבה' : 'Core', emoji: '🏠', bg: '#d9d3f5', fg: '#111111', x: 3, y: 2, w: 1, h: 1, acts: [{ t: 'go', to: core.id }] });
    core.cells.push({ id: uid(), label: name, emoji: '📁', bg: '#ffe2b0', fg: '#111111', x: i % 7, y: Math.floor(i / 7), w: 1, h: 1, acts: [{ t: 'go', to: tb.id }] }); i++; extra.push(tb);
  });
  return [core, ...extra];
}
function openTemplates() {
  const items = [
    ['⌨', tr('Keyboard (Hebrew) with word prediction'), () => [buildKeyboard('he')]], ['⌨', tr('Keyboard (English) with word prediction'), () => [buildKeyboard('en')]],
    ['🧠', tr('Core words (Hebrew) with topic boards'), () => buildCore('he')], ['🧠', tr('Core words (English) with topic boards'), () => buildCore('en')],
    ['📚', tr('Main menu (talk, calls, games, books)'), () => null],
  ];
  const body = h('div', {}, h('p', { class: 'hint' }, tr('Ready-made boards you can change. They are added to your boards; nothing is replaced.')),
    ...items.map(([ic, name, mk]) => h('button', { type: 'button', class: 'fhit', style: 'display:block;width:100%;margin:5px 0', onclick: async () => {
      if (!mk()) { d.close(); return $('#dMenu').click(); }
      const bs = mk(); await snapshotMaybe(structuredClone(boards), true).catch(() => {}); boards.push(...bs); saveBoards(); d.close(); hist = []; go(bs[0].id, false); toast('Boards added');
    } }, ic + '  ' + name)));
  const d = openDialog('📦 ' + tr('Ready-made boards'), body, [{ text: tr('Close') }], { ask: false });
}
// ---- export some boards, optionally without personal information (for sharing)
function stripPersonal(j) {
  const safe = structuredClone(j), cut = c => { delete c.audio; delete c.rec; if (c.url && /^(tel|sms|mailto|whatsapp):/i.test(c.url)) delete c.url; (c.acts || []).forEach(a => { if (a.t === 'link' && /^(tel|sms|mailto|whatsapp):/i.test(a.url || '')) a.url = ''; if (a.t === 'rec') a.id = ''; }); };
  safe.boards.forEach(b => { b.cells.forEach(cut); if (b.writeTo) delete b.writeTo; }); if (safe.meta) { safe.meta.recs = []; } if (safe.settings) delete safe.settings; return safe;
}
function openExportBoards() {
  const chk = new Map(), body = h('div', {}, h('p', { class: 'hint' }, tr('Choose the boards to save in a file. Boards they jump to are included.')));
  boards.forEach(b => { const c = h('input', { type: 'checkbox' }); c.checked = b.id === curId; chk.set(b.id, c); body.append(h('label', {}, c, ' ' + b.name)); });
  const safe = h('input', { type: 'checkbox' }); safe.checked = false; body.append(h('hr'), h('label', {}, safe, ' ' + tr('Remove personal information (phone numbers, e-mail addresses, recordings of voices) before sharing')));
  openDialog(tr('Save boards to a file'), body, [{ text: tr('Save'), onclick: async () => {
    const ids = [...chk].filter(([, c]) => c.checked).map(([id]) => id); if (!ids.length) return false;
    const list = [...new Map(ids.flatMap(id => reachable(id)).map(b => [b.id, b])).values()], cache = (await idb.get('components')) || {}, comps = {}; list.forEach(b => b.cells.forEach(c => { if (c.comp && cache[c.comp.url]) comps[c.comp.url] = cache[c.comp.url]; }));
    let out = { format: 'ezeyegaze', version: 4, exportedAt: new Date().toISOString(), boards: list, components: comps, meta: structuredClone(meta) };
    if (safe.checked) out = stripPersonal(out); dl('ezeyegaze-' + (ids.length === 1 ? cur().name.replace(/\W+/g, '_') : 'boards') + '.json', JSON.stringify(out));
  } }, { text: tr('Cancel'), cls: 'gray' }], { ask: false });
}
function initApps() {
  // message bar: type, send, pictures, tap to speak
  const bar = $('#sentence'), send = h('button', { id: 'bSend', 'data-dwell': '1', hidden: true, onclick: sendMessage }, '📨', h('i', { class: 'bar-fill' })), type = h('button', { id: 'bType', class: 'gray', title: tr('Type the message with the keyboard'), onclick: openTypeDialog }, '⌨');
  $('#bSpeak').before(send); $('#bDel').before(type);
  $('#bDel').onclick = deleteBack; $('#bClear').onclick = () => { sentence = []; sentenceOpen = false; renderSentence(); suggestSoon(); };
  $('#bSpeak').onclick = () => { endWord(); stopAll(); speak(sentence.join(' ')); };
  $('#words').onclick = () => { if (settings.barTap !== false && sentence.length) { endWord(); stopAll(); speak(sentence.join(' ')); } };
  // board settings: writing area type
  const type_ = h('select', { id: 'bWType' }, WRITE_TYPES().map(([v, t]) => h('option', { value: v }, t))), to = h('input', { id: 'bWTo', dir: 'auto', placeholder: tr('Phone number or e-mail address (optional)') });
  $('#bBar').closest('label').after(h('div', { id: 'bWrite' }, h('label', {}, tr('What the message bar does on this board')), type_, to));
  $('#bBoardSet').addEventListener('click', () => { const b = cur(); type_.value = b.writeType || 'chat'; to.value = b.writeTo || ''; });
  $('#bbSave').addEventListener('click', () => { const b = cur(); b.writeType = type_.value === 'chat' ? undefined : type_.value; b.writeTo = to.value.trim() || undefined; saveBoards(); render(); });
  // settings: pictures in the bar, tap to speak, learning words
  const chk = (id, text, get, set) => { const i = h('input', { type: 'checkbox', id }); i.checked = !!get(); i.onchange = () => { set(i.checked); saveSettings(); renderSentence(); }; return h('label', {}, i, ' ' + text); };
  $('#sStyles').closest('fieldset').append(chk('sBarSym', tr('Show pictures above the words in the message bar'), () => settings.barSymbols, v => settings.barSymbols = v), chk('sBarTap', tr('Touching the message bar speaks it'), () => settings.barTap !== false, v => settings.barTap = v),
    chk('sLearn', tr('Learn the words I write, to suggest them (stays on this device)'), () => settings.learn !== false, v => settings.learn = v),
    h('button', { type: 'button', class: 'mini gray', onclick: async () => { if (await askYesNo(tr('Forget all learned words?'))) { settings.freq = {}; saveSettings(); toast('Done'); } } }, tr('Forget learned words')));
  $('#sStyles').after(h('button', { type: 'button', class: 'gray', id: 'sTemplates', onclick: () => { $('#dSet').close(); openTemplates(); } }, '📦 ' + tr('Ready-made boards…')));
  const eb = $('#bExpBoard'); eb.textContent = '⬇ ' + tr('Save boards…'); eb.onclick = openExportBoards;
}
