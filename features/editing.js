// Editing tools: select cells, copy/cut/paste, undo, add/delete rows and columns, board manager, find a word.
const selIds = new Set(); let selectMode = false, clip = [];
const selCells = () => cur().cells.filter(c => selIds.has(c.id));
function editSelect(c, e) {
  const multi = selectMode || (e && (e.shiftKey || e.ctrlKey || e.metaKey));
  if (!multi) { selIds.clear(); updateSelTools(); return openCell(c); }
  selIds.has(c.id) ? selIds.delete(c.id) : selIds.add(c.id); render(); updateSelTools();
}
function updateSelTools() {
  const n = selCells().length, t = $('#seltools'); if (!t) return;
  t.querySelectorAll('[data-needsel]').forEach(b => b.disabled = !n); t.querySelector('[data-paste]').disabled = !clip.length;
  t.querySelector('[data-undo]').disabled = !undoStack.length; t.querySelector('[data-redo]').disabled = !redoStack.length;
  t.querySelector('[data-selmode]').classList.toggle('on', selectMode); t.querySelector('[data-count]').textContent = n ? tr('{n} selected', { n }) : '';
}
function copySel() { const cs = selCells(); if (!cs.length) return false; const x0 = Math.min(...cs.map(c => c.x)), y0 = Math.min(...cs.map(c => c.y)); clip = cs.map(c => ({ ...structuredClone(c), x: c.x - x0, y: c.y - y0 })); toast('{n} copied', 1500, { n: cs.length }); updateSelTools(); return true; }
function delSel() { const ids = new Set(selIds); if (!ids.size) return; const b = cur(); b.cells = b.cells.filter(c => !ids.has(c.id)); selIds.clear(); saveBoards(); render(); updateSelTools(); }
function freeSpot(b, shape, cells) {          // find an offset where every cell of `cells` fits on the board without overlapping
  const W = Math.max(...cells.map(c => c.x + c.w)), H = Math.max(...cells.map(c => c.y + c.h));
  for (let dy = 0; dy + H <= b.rows; dy++) for (let dx = 0; dx + W <= b.cols; dx++)
    if (cells.every(c => !overlapsAny(b, { id: null }, { x: c.x + dx, y: c.y + dy, w: c.w, h: c.h }))) return { dx, dy };
  return null;
}
function pasteClip() {
  if (!clip.length) return; const b = cur(), cells = clip.map(c => structuredClone(c)), spot = freeSpot(b, null, cells);
  if (!spot) return toast('No room for these cells. Add rows or columns first (Rows and columns).', 4500);
  selIds.clear(); cells.forEach(c => { c.id = uid(); c.x += spot.dx; c.y += spot.dy; b.cells.push(c); selIds.add(c.id); });
  saveBoards(); render(); updateSelTools();
}
function selectAll() { cur().cells.forEach(c => selIds.add(c.id)); render(); updateSelTools(); }

// ---- rows and columns
function resizeBoard(b, axis, at, delta) {       // axis 'x' (columns) or 'y' (rows); delta +1 insert before index `at`, -1 delete index `at`
  const pos = axis === 'x' ? 'x' : 'y', len = axis === 'x' ? 'w' : 'h', cnt = axis === 'x' ? 'cols' : 'rows', arr = axis === 'x' ? 'cw' : 'rh';
  if (delta < 0 && b[cnt] <= 1) return false;
  if (delta > 0 && b[cnt] >= 20) return false;
  const keep = [];
  for (const c of b.cells) {
    const a = c[pos], z = a + c[len];
    if (delta > 0) { if (a >= at) c[pos]++; else if (z > at) c[len]++; keep.push(c); }
    else { if (a === at && c[len] === 1) continue; if (a > at) c[pos]--; else if (z > at) c[len]--; keep.push(c); }
  }
  b.cells = keep; b[cnt] += delta;
  if (b[arr]) { delta > 0 ? b[arr].splice(at, 0, 1) : b[arr].splice(at, 1); }
  return true;
}
function openLayout() {
  let dlg; const b = cur(), sc = selCells(), a = sc.length === 1 ? sc[0] : null, rowAt = a ? a.y : b.rows - 1, colAt = a ? a.x : b.cols - 1, rowBefore = a ? a.y : 0, rowAfter = a ? a.y + 1 : b.rows, colBefore = a ? a.x : 0, colAfter = a ? a.x + 1 : b.cols;
  const note = a ? tr('Relative to the selected cell (row {r}, column {c}).', { r: a.y + 1, c: a.x + 1 }) : tr('No cell selected: “before” adds at the start of the board and “after” at the end. Select one cell to choose the place.');
  const apply = (axis, at, d, label) => async () => {
    if (d < 0) { const n = b.cells.filter(c => (axis === 'x' ? c.x === at && c.w === 1 : c.y === at && c.h === 1)).length; if (n && !(await askYesNo(tr('This deletes {n} cell(s). Continue?', { n })))) return; }
    if (!resizeBoard(b, axis, at, d)) return toast('That is not possible: a board needs 1 to 20 rows and columns.'); selIds.clear(); saveBoards(); render(); updateSelTools(); toast(label); dlg.close(); openLayout();
  };
  const wsel = (key, idx, label) => { const n = key === 'cw' ? b.cols : b.rows, arr = b[key] && b[key].length === n ? b[key] : (b[key] = Array(n).fill(1)); const s = h('select', {}, [[.5, tr('Narrow')], [1, tr('Normal')], [1.5, tr('Wide')], [2, tr('Extra wide')]].map(([v, t]) => h('option', { value: v }, t))); s.value = arr[idx] || 1; s.onchange = () => { arr[idx] = +s.value; if (arr.every(x => x === 1)) delete b[key]; saveBoards(); render(); }; return h('div', {}, h('label', {}, label), s); };
  const mb = (t, f) => h('button', { type: 'button', class: 'mini', onclick: f }, t);
  const body = h('div', {}, h('p', { class: 'hint' }, note),
    h('fieldset', {}, h('legend', {}, tr('Rows')), h('div', { class: 'btns', style: 'margin:0' }, mb('➕ ' + tr('Add a row before'), apply('y', rowBefore, 1, tr('Row added'))), mb('➕ ' + tr('Add a row after'), apply('y', rowAfter, 1, tr('Row added'))), mb('🗑 ' + tr('Delete this row'), apply('y', rowAt, -1, tr('Row deleted')))), wsel('rh', rowAt, tr('Height of this row'))),
    h('fieldset', {}, h('legend', {}, tr('Columns')), h('div', { class: 'btns', style: 'margin:0' }, mb('➕ ' + tr('Add a column before'), apply('x', colBefore, 1, tr('Column added'))), mb('➕ ' + tr('Add a column after'), apply('x', colAfter, 1, tr('Column added'))), mb('🗑 ' + tr('Delete this column'), apply('x', colAt, -1, tr('Column deleted')))), wsel('cw', colAt, tr('Width of this column'))),
    h('p', { class: 'hint' }, tr('Tip: you can also set rows and columns in Board settings, and resize a cell by dragging its corner.')));
  dlg = openDialog(tr('Rows and columns'), body, [{ text: tr('Done') }], { ask: false });
}

// ---- change several cells at once
function openBulk() {
  const cs = selCells(); if (!cs.length) return toast('Select cells first: turn on ☑ Select, or hold Shift and click cells.', 4000);
  const rows = [];
  const field = (key, label, input, get) => { const on = h('input', { type: 'checkbox' }); input.onchange = input.oninput = () => on.checked = true; rows.push({ key, on, input, get }); return h('div', { class: 'bulk' }, h('label', {}, on, ' ' + label), input); };
  const sel = (opts, v) => { const s = h('select', {}, opts.map(([k, t]) => h('option', { value: k }, t))); if (v != null) s.value = v; return s; };
  const styles = meta.styles || [];
  const body = h('div', {}, h('p', { class: 'hint' }, tr('Tick what you want to change on the {n} selected cell(s).', { n: cs.length })),
    field('bg', tr('Background colour'), h('input', { type: 'color', value: '#ffffff' }), i => i.value), field('fg', tr('Text colour'), h('input', { type: 'color', value: '#111111' }), i => i.value),
    field('bc', tr('Border colour'), h('input', { type: 'color', value: '#555555' }), i => i.value), field('fs', tr('Text size (0 = automatic)'), h('input', { type: 'number', min: 0, max: 200, value: 0 }), i => +i.value || undefined),
    field('tpos', tr('Text position'), sel([['bottom', tr('Below the picture')], ['top', tr('Above the picture')], ['hidden', tr('Hidden')]]), i => i.value === 'bottom' ? undefined : i.value),
    field('shape', tr('Shape'), sel([['', tr('Rounded')], ['square', tr('Square')], ['pill', tr('Pill')], ['circle', tr('Circle')]]), i => i.value || undefined),
    field('acc', tr('Who can select it'), sel([['', tr('Everyone (touch, eyes, switch)')], ['touch', tr('Touch and mouse only')], ['off', tr('Nobody (greyed out)')], ['hidden', tr('Hidden (only visible while editing)')]]), i => i.value || undefined),
    styles.length ? field('style', tr('Style'), sel([['', tr('— none —')], ...styles.map(s => [s.id, s.name])]), i => i.value || undefined) : '');
  openDialog(tr('Change the selected cells'), body, [{ text: tr('Apply'), onclick: () => { rows.filter(r => r.on.checked).forEach(r => cs.forEach(c => { const v = r.get(r.input); if (v === undefined) delete c[r.key]; else c[r.key] = v; })); saveBoards(); render(); } }, { text: tr('Cancel'), cls: 'gray' }], { ask: false });
}

// ---- board manager and analysis
function orphans() { const ok = new Set(reachable(homeBoard().id).map(b => b.id)); boards.filter(b => b.menu).forEach(b => reachable(b.id).forEach(x => ok.add(x.id))); return boards.filter(b => !ok.has(b.id)); }
function incoming(id) { return boards.flatMap(b => b.cells.filter(c => cellLinks(c).includes(id)).map(c => ({ b, c }))); }
function openBoards(after) {
  const list = h('div', {}); const dlgRef = {};
  const redraw = () => {
    infoBox.replaceChildren(info());
    list.replaceChildren(...boards.map(b => {
      const inc = incoming(b.id).length, isHome = b === homeBoard();
      const row = h('div', { class: 'brow' + (b.id === curId ? ' cur' : '') },
        h('div', { class: 'bname' }, (isHome ? '🏠 ' : '') + b.name, h('small', {}, ' ' + b.cols + '×' + b.rows + ' · ' + tr('{n} cells', { n: b.cells.length }) + (inc ? '' : (isHome ? '' : ' · ⚠ ' + tr('nothing jumps here'))))),
        h('div', { class: 'bbtn' },
          h('button', { type: 'button', class: 'mini', onclick: () => { hist = []; go(b.id, false); dlgRef.close(); } }, tr('Open')),
          h('button', { type: 'button', class: 'mini gray', onclick: async () => { const n = await askText(tr('Name of the copy'), b.name + ' ' + tr('(copy)')); if (n == null) return; const cp = structuredClone(b); cp.id = uid(); cp.name = n.trim() || cp.name; cp.home = false; cp.menu = false; cp.cells.forEach(c => c.id = uid()); boards.push(cp); saveBoards(); redraw(); } }, tr('Copy')),
          h('button', { type: 'button', class: 'mini gray', onclick: async () => { const n = await askText(tr('New name'), b.name); if (n && n.trim()) { b.name = n.trim(); saveBoards(); render(); redraw(); } } }, tr('Rename')),
          isHome ? '' : h('button', { type: 'button', class: 'mini gray', onclick: () => { boards.forEach(x => delete x.home); b.home = true; saveBoards(); redraw(); toast('Main board set'); } }, '🏠 ' + tr('Make main')),
          boards.length > 1 ? h('button', { type: 'button', class: 'mini red', onclick: async () => {
            const refs = incoming(b.id); const msg = refs.length ? tr('{n} cell(s) jump to this board. Delete it anyway?', { n: refs.length }) : tr('Delete this board?');
            if (!(await askYesNo(msg))) return; boards = boards.filter(x => x.id !== b.id); boards.forEach(x => x.cells.forEach(c => remapLinks(c, l => l === b.id ? null : l))); hist = hist.filter(x => x !== b.id); if (curId === b.id) curId = boards[0].id; saveBoards(); render(); redraw();
          } }, '🗑') : ''));
      return row;
    }));
  };
  const info = () => {   // (rebuilt after every change)
    const bad = orphans(), sizes = [...new Set(boards.map(b => b.cols + '×' + b.rows))], cells = boards.flatMap(b => b.cells), noPic = cells.filter(c => !c.image && !c.emoji && !c.comp).length;
    return h('div', { class: 'analysis' }, h('h4', {}, tr('Summary')),
      h('ul', {}, h('li', {}, tr('{n} boards, {m} cells', { n: boards.length, m: cells.length })),
        h('li', { class: bad.length ? 'warn' : '' }, bad.length ? '⚠ ' + tr('Boards that cannot be reached from the main board: {names}', { names: bad.map(b => b.name).join(', ') }) : '✔ ' + tr('Every board can be reached from the main board')),
        h('li', {}, (sizes.length > 1 ? '⚠ ' : '✔ ') + (sizes.length > 1 ? tr('Boards have different sizes: {sizes}. Same-size boards keep cells in the same place (easier for motor planning and key guards).', { sizes: sizes.join(', ') }) : tr('All boards have the same size ({size})', { size: sizes[0] }))),
        h('li', {}, tr('{n} cells have no picture', { n: noPic }))));
  };
  const addFile = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(j.boards)) throw new Error('No boards in file'); closeAll(); openPickBoards(j); } catch (err) { toast('Import failed: {msg}', 3000, { msg: err.message }); } e.target.value = ''; } });
  const infoBox = h('div', {}); const body = h('div', {}, list, h('div', { class: 'btns' }, h('button', { type: 'button', onclick: async () => { closeAll(); newBoardDialog(); } }, '➕ ' + tr('New board')), h('button', { type: 'button', class: 'gray', onclick: () => addFile.click() }, '📥 ' + tr('Add boards from a file…'))), addFile, infoBox);
  const d = openDialog(tr('Boards'), body, [{ text: tr('Done') }], { ask: false, wide: '680px' }); dlgRef.close = d.close; const closeAll = d.close; redraw();
}
function newBoardDialog() {
  const name = h('input', { value: tr('New board'), dir: 'auto' }), cols = h('input', { type: 'number', min: 1, max: 20, value: 4 }), rows = h('input', { type: 'number', min: 1, max: 20, value: 3 });
  openDialog(tr('New board'), h('div', {}, h('label', {}, tr('Name')), name, h('div', { class: 'row' }, h('div', {}, h('label', {}, tr('Columns')), cols), h('div', {}, h('label', {}, tr('Rows')), rows))), [{ text: tr('Create'), onclick: () => { const b = { id: uid(), name: name.value.trim() || tr('New board'), cols: clamp(+cols.value || 4, 1, 20), rows: clamp(+rows.value || 3, 1, 20), bg: '#ffffff', cells: [] }; boards.push(b); saveBoards(); go(b.id); } }, { text: tr('Cancel'), cls: 'gray' }], { ask: false });
}
function openPickBoards(j) {     // add some of the boards of a file
  const chk = new Map(), body = h('div', {}, h('p', { class: 'hint' }, tr('Choose the boards to add. Boards they jump to are added too.')));
  j.boards.forEach(b => { const c = h('input', { type: 'checkbox' }); chk.set(b.id, c); body.append(h('label', {}, c, ' ' + b.name + ' (' + b.cols + '×' + b.rows + ')')); });
  openDialog(tr('Add boards from a file'), body, [{ text: tr('Add'), onclick: async () => {
    const want = new Set([...chk].filter(([, c]) => c.checked).map(([id]) => id)), q = [...want];
    while (q.length) { const b = j.boards.find(x => x.id === q.pop()); if (b) b.cells.forEach(c => cellLinks(c).forEach(l => { if (!want.has(l)) { want.add(l); q.push(l); } })); }
    if (!want.size) return false; await importData({ ...j, boards: j.boards.filter(b => want.has(b.id)) }, false); toast('Boards added');
  } }, { text: tr('Cancel'), cls: 'gray' }], { ask: false });
}

// ---- find a word on any board
function openFind() {
  const q = h('input', { dir: 'auto', placeholder: tr('Type a word…') }), res = h('div', { class: 'fres' });
  const run = () => {
    const t = q.value.trim().toLowerCase(); res.replaceChildren(); if (!t) return;
    const hits = []; boards.forEach(b => b.cells.forEach(c => { const txt = ((c.label || '') + ' ' + (c.speak || '')).toLowerCase(); if (txt.includes(t)) hits.push({ b, c }); }));
    (meta.lists || []).forEach(l => l.words.forEach(w => { if ((w.t || '').toLowerCase().includes(t)) hits.push({ b: boards.find(b => b.cells.some(c => c.wl === l.id)), c: null, list: l, w }); }));
    if (!hits.length) res.append(h('p', { class: 'hint' }, tr('Not found')));
    hits.slice(0, 30).forEach(({ b, c, list, w }) => b && res.append(h('button', { type: 'button', class: 'fhit', onclick: () => { d.close(); hist = []; go(b.id, false); if (c) flashCell(c.id); } }, (c ? (c.emoji || '') + ' ' + (c.label || c.speak) : (w.e || '') + ' ' + w.t + ' (' + list.name + ')') + '  ›  ' + b.name)));
  };
  q.oninput = run; const d = openDialog('🔍 ' + tr('Find a word'), h('div', {}, q, res), [{ text: tr('Close') }], { ask: false }); setTimeout(() => q.focus(), 50);
}
function flashCell(id) { setTimeout(() => { const i = cur().cells.findIndex(c => c.id === id), el = $('#grid').querySelectorAll('.cell')[i]; if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2500); } }, 60); }

// ---- toolbar and keyboard shortcuts
function initEditing() {
  const bar = $('#editbar'), t = h('div', { id: 'seltools' });
  const B = (txt, title, fn, attr = {}) => h('button', { type: 'button', title, onclick: fn, ...attr }, txt);
  t.append(
    B('☑ ' + tr('Select'), tr('Select several cells (or hold Shift and click)'), () => { selectMode = !selectMode; if (!selectMode) selIds.clear(); render(); updateSelTools(); }, { 'data-selmode': 1 }),
    B('↶', tr('Undo') + ' (Ctrl+Z)', () => { undo(); updateSelTools(); }, { 'data-undo': 1 }), B('↷', tr('Redo') + ' (Ctrl+Y)', () => { redo(); updateSelTools(); }, { 'data-redo': 1 }),
    B('⧉ ' + tr('Copy'), 'Ctrl+C', copySel, { 'data-needsel': 1 }), B('✂ ' + tr('Cut'), 'Ctrl+X', () => { if (copySel()) delSel(); }, { 'data-needsel': 1 }), B('📋 ' + tr('Paste'), 'Ctrl+V', pasteClip, { 'data-paste': 1 }),
    B('🗑 ' + tr('Delete'), 'Delete', delSel, { 'data-needsel': 1 }), B('🎨 ' + tr('Change selected'), tr('Change several cells at once'), openBulk, { 'data-needsel': 1 }),
    B('▦ ' + tr('Rows and columns'), tr('Add or delete rows and columns'), openLayout), B('📚 ' + tr('Boards'), tr('Manage boards'), () => openBoards()), B('🎨 ' + tr('Styles'), tr('Shared looks for cells'), openStyles), B('📝 ' + tr('Word lists'), tr('Lists that fill cells with words'), () => openLists()), h('span', { 'data-count': 1, class: 'hint', style: 'color:#ddd' }));
  bar.after(t);
  const bt = h('button', { id: 'bFind', title: tr('Find a word'), onclick: openFind }, '🔍'); $('#bEdit').before(bt);
  document.addEventListener('keydown', e => {
    const tg = e.target, typing = tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || (tg && tg.isContentEditable);
    if (typing || document.querySelector('dialog[open]') || !boards.length) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.key === 'F11' || (ctrl && k === 'e')) { e.preventDefault(); $('#bEdit').click(); return; }
    if (e.altKey && k === 'f') { e.preventDefault(); openFind(); return; }
    if (!edit) return;
    if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); updateSelTools(); }
    else if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); updateSelTools(); }
    else if (ctrl && k === 'c') { e.preventDefault(); copySel(); }
    else if (ctrl && k === 'x') { e.preventDefault(); if (copySel()) delSel(); }
    else if (ctrl && k === 'v') { e.preventDefault(); pasteClip(); }
    else if (ctrl && k === 'a') { e.preventDefault(); selectAll(); }
    else if (ctrl && k === 'd') { e.preventDefault(); if (copySel()) pasteClip(); }
    else if (ctrl && k === 's') { e.preventDefault(); flush(true); toast('Saved'); }
    else if (e.key === 'Delete') { delSel(); }
    else if (e.key === 'Insert') { const b = cur(); for (let y = 0; y < b.rows; y++) for (let x = 0; x < b.cols; x++) if (!overlapsAny(b, { id: null }, { x, y, w: 1, h: 1 })) return openCell({ id: uid(), label: '', x, y, w: 1, h: 1, bg: '#ffffff', fg: '#111111', _new: true }); toast('The board is full. Add a row or column first.'); }
    else if (e.key === 'Enter') { const s = selCells(); if (s.length === 1) openCell(s[0]); }
    else if (e.key === 'Escape') { selIds.clear(); selectMode = false; render(); updateSelTools(); }
  });
}
