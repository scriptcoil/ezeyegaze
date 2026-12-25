// Word lists: cells that fill themselves from a list. Several pages of words, "more" cell, add words by typing, pasting text, or from the symbols.
const wlPage = {};         // runtime paging: boardId:listId -> page number
const STOP = { he: 'את של על אל עם או גם כי אם לא הוא היא הם הן אני אתה את אנחנו זה זו זאת אלה מה מי כל לי לו לה לנו להם בין עד לפי כמו', en: 'a an the of to in on at for and or but is are was were be been it its this that these those with as by from i you he she we they me my your' };
const listOf = id => (meta.lists || []).find(l => l.id === id);
function listCells(b, id) { return b.cells.filter(c => c.wl === id).sort((p, q) => p.y - q.y || p.x - q.x); }
// the cell as shown and used: list cells take their word, picture and symbol from the list
function viewCell(b, c) {
  if (!c.wl) return c; const l = listOf(c.wl); if (!l) return c;
  const cells = listCells(b, c.wl), n = cells.length, page = wlPage[b.id + ':' + c.wl] || 0, w = l.words[page * n + cells.indexOf(c)];
  if (!w) return { ...c, label: '', speak: undefined, emoji: '', image: undefined, _empty: true };
  return { ...c, label: w.t, speak: undefined, emoji: w.e || '', image: w.i, audio: undefined };
}
function nextWords() {
  const b = cur(); const ids = [...new Set(b.cells.filter(c => c.wl).map(c => c.wl))];
  ids.forEach(id => { const l = listOf(id), n = listCells(b, id).length, k = b.id + ':' + id, pages = Math.max(1, Math.ceil((l ? l.words.length : 0) / n)); wlPage[k] = ((wlPage[k] || 0) + 1) % pages; });
  render();
}
function wordFromText(text, { by = 'line', stop = true } = {}) {
  const sw = new Set((STOP.he + ' ' + STOP.en).split(' ')); const parts = text.split(by === 'line' ? /\r?\n/ : /[\s,.;:!?()"“”]+/).map(x => x.trim()).filter(Boolean);
  const out = []; parts.forEach(p => { if (stop && sw.has(p.toLowerCase())) return; if (!out.some(w => w.t === p)) out.push({ t: p }); }); return out;
}
function openLists(startId) {
  let cur_ = listOf(startId) || (meta.lists || [])[0], box = h('div', {});
  const save = () => { saveBoards(); render(); };
  const draw = () => {
    box.replaceChildren();
    const sel = h('select', {}, (meta.lists || []).map(l => h('option', { value: l.id }, l.name + ' (' + l.words.length + ')')));
    if (cur_) sel.value = cur_.id; sel.onchange = () => { cur_ = listOf(sel.value); draw(); };
    box.append(h('div', { class: 'row' }, sel, h('button', { type: 'button', class: 'mini', style: 'flex:0 0 auto', onclick: async () => { const n = await askText(tr('Name of the new list'), tr('My words')); if (n == null) return; meta.lists = meta.lists || []; cur_ = { id: uid(), name: n.trim() || tr('My words'), words: [] }; meta.lists.push(cur_); save(); draw(); } }, '➕ ' + tr('New list')),
      cur_ ? h('button', { type: 'button', class: 'mini gray', style: 'flex:0 0 auto', onclick: async () => { const n = await askText(tr('New name'), cur_.name); if (n && n.trim()) { cur_.name = n.trim(); save(); draw(); } } }, tr('Rename')) : '',
      cur_ ? h('button', { type: 'button', class: 'mini red', style: 'flex:0 0 auto', onclick: async () => { if (!(await askYesNo(tr('Delete this list? Cells that use it become empty.')))) return; meta.lists = meta.lists.filter(l => l.id !== cur_.id); boards.forEach(b => b.cells.forEach(c => { if (c.wl === cur_.id) delete c.wl; })); cur_ = meta.lists[0]; save(); draw(); } }, '🗑') : ''));
    if (!cur_) { box.append(h('p', { class: 'hint' }, tr('A word list fills many cells at once: type the words here, then choose the list in a cell (“Word list”). Add a “show more words” action to page through long lists.'))); return; }
    const inp = h('input', { dir: 'auto', placeholder: tr('Type a word and press Enter') });
    inp.onkeydown = e => { if (e.key === 'Enter' && inp.value.trim()) { cur_.words.push({ t: inp.value.trim() }); inp.value = ''; save(); draw(); setTimeout(() => box.querySelector('input[dir]')?.focus(), 30); } };
    box.append(h('label', {}, tr('Add a word')), inp);
    const rows = h('div', { class: 'wlist' });
    cur_.words.forEach((w, i) => {
      const t = h('input', { dir: 'auto', value: w.t }); t.onchange = () => { w.t = t.value.trim(); save(); };
      const pic = w.i ? h('img', { src: w.i, class: 'wpic' }) : h('span', { class: 'wpic' }, w.e || '');
      rows.append(h('div', { class: 'wrow' }, pic, t,
        h('button', { type: 'button', class: 'mini gray', title: tr('Find a symbol'), onclick: async () => { toast('Searching…'); try { const ids = await symbolIds(w.t); if (!ids[0]) return toast('No symbols found. Try another word or change the symbol language in Settings.', 3500); w.i = await symbolData(ids[0]); save(); draw(); } catch (e) { toast('Search failed: {msg}', 3000, { msg: e.message }); } } }, '🖼'),
        h('button', { type: 'button', class: 'mini gray', disabled: i === 0, title: tr('Move up'), onclick: () => { [cur_.words[i - 1], cur_.words[i]] = [cur_.words[i], cur_.words[i - 1]]; save(); draw(); } }, '↑'),
        h('button', { type: 'button', class: 'mini gray', disabled: i === cur_.words.length - 1, title: tr('Move down'), onclick: () => { [cur_.words[i + 1], cur_.words[i]] = [cur_.words[i], cur_.words[i + 1]]; save(); draw(); } }, '↓'),
        h('button', { type: 'button', class: 'mini red', title: tr('Remove'), onclick: () => { cur_.words.splice(i, 1); save(); draw(); } }, '✖')));
    });
    box.append(rows, h('div', { class: 'btns' }, h('button', { type: 'button', class: 'gray', onclick: () => pasteWords(cur_, () => { save(); draw(); }) }, '📋 ' + tr('Add words from text…')), h('button', { type: 'button', class: 'gray', onclick: async () => { toast('Finding symbols…', 60000); let n = 0; for (const w of cur_.words.filter(w => !w.i)) { try { const ids = await symbolIds(w.t); if (ids[0]) { w.i = await symbolData(ids[0]); n++; } } catch {} } save(); draw(); toast('Added {n} symbols', 2500, { n }); } }, '🖼 ' + tr('Add symbols to all words'))));
  };
  openDialog('📝 ' + tr('Word lists'), box, [{ text: tr('Done') }], { ask: false, wide: '640px' }); draw();
}
function pasteWords(list, done) {
  const ta = h('textarea', { rows: 6, dir: 'auto', placeholder: tr('Paste or type text here') }), by = h('select', {}, h('option', { value: 'line' }, tr('One word or phrase per line')), h('option', { value: 'space' }, tr('Split at every space'))), stop = h('input', { type: 'checkbox' }); stop.checked = true;
  openDialog(tr('Add words from text'), h('div', {}, ta, h('label', {}, tr('Split the text')), by, h('label', {}, stop, ' ' + tr('Leave out small words (the, of, את, של…)'))), [{ text: tr('Add'), onclick: () => { const ws = wordFromText(ta.value, { by: by.value, stop: stop.checked }); ws.forEach(w => { if (!list.words.some(x => x.t === w.t)) list.words.push(w); }); toast('Added {n} words', 2500, { n: ws.length }); done(); } }, { text: tr('Cancel'), cls: 'gray' }], { ask: false });
}
