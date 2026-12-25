// Cell appearance: shapes, border colour, fonts, named styles (change a style = change every cell that uses it) and app themes.
const FONTS = () => [['', tr('Default')], ['Georgia, serif', tr('Serif')], ['ui-monospace, Consolas, monospace', tr('Monospace')], ['"Arial Rounded MT Bold", ui-rounded, "Trebuchet MS", sans-serif', tr('Rounded')], ['"Comic Sans MS", "Comic Neue", cursive', tr('Playful')], ['Impact, "Arial Black", sans-serif', tr('Heavy')]];
const SHAPES = () => [['', tr('Rounded')], ['square', tr('Square')], ['pill', tr('Pill')], ['circle', tr('Circle')]];
const THEMES = {
  default: { name: 'Standard' },
  contrast: { name: 'High contrast', board: '#000000', bw: 6, cell: { bg: '#ffffff', fg: '#000000', bc: '#ffd400' }, ui: '#000000' },
  dark: { name: 'Dark', board: '#10141f', cell: { bg: '#232b3f', fg: '#f2f4fa', bc: '#4b5a85' }, ui: '#10141f' },
  soft: { name: 'Soft pastel', board: '#fbf6ee', cell: { bg: '#fdebd0', fg: '#3b3b3b', bc: '#e0c9a6' }, ui: '#7a6a95' },
  bright: { name: 'Bright', board: '#fffbe8', bw: 5, cell: { bg: '#ffe066', fg: '#222222', bc: '#ff7b00' }, ui: '#d6336c' },
};
const THEME_NAMES = () => ({ default: tr('Standard (keep my colours)'), contrast: tr('High contrast'), dark: tr('Dark'), soft: tr('Soft pastel'), bright: tr('Bright') });
const theme = () => THEMES[settings.theme] || THEMES.default;
function effCell(c) {
  const T = theme(); let e = { bg: c.bg || '#ffffff', fg: c.fg || '#111111', bc: c.bc, fs: c.fs, shape: c.shape, ff: c.ff };
  const st = c.style && (meta.styles || []).find(s => s.id === c.style);
  if (st) e = { ...e, bg: st.bg || e.bg, fg: st.fg || e.fg, bc: st.bc, fs: st.fs, shape: st.shape, ff: st.ff };
  if (T.cell) e = { ...e, ...T.cell };
  return e;
}
function cellCss(c) {
  const e = effCell(c), r = { square: '0', pill: '999px', circle: '50%' }[e.shape];
  return `background:${e.bg};color:${e.fg};` + (e.bc ? `border-color:${e.bc};` : '') + (r ? `border-radius:${r};` : '') + (e.ff ? `font-family:${e.ff};` : '');
}
function applyTheme() {
  const T = theme(), r = document.documentElement.style;
  r.setProperty('--ui', T.ui || '#2b3345'); document.body.dataset.theme = settings.theme || 'default';
  $('#gridwrap').style.background = T.board ? T.board : '';
}

// ---- styles manager
function styleFields(st) {
  const f = {
    name: h('input', { dir: 'auto', value: st.name || '' }), bg: h('input', { type: 'color', value: st.bg || '#ffffff' }), fg: h('input', { type: 'color', value: st.fg || '#111111' }),
    bcOn: h('input', { type: 'checkbox' }), bc: h('input', { type: 'color', value: st.bc || '#555555' }), fs: h('input', { type: 'number', min: 0, max: 200, value: st.fs || 0 }),
    shape: h('select', {}, SHAPES().map(([v, t]) => h('option', { value: v }, t))), ff: h('select', {}, FONTS().map(([v, t]) => h('option', { value: v }, t))),
  };
  f.bcOn.checked = !!st.bc; f.shape.value = st.shape || ''; f.ff.value = st.ff || '';
  const read = () => ({ ...st, name: f.name.value.trim() || tr('Style'), bg: f.bg.value, fg: f.fg.value, bc: f.bcOn.checked ? f.bc.value : undefined, fs: +f.fs.value || undefined, shape: f.shape.value || undefined, ff: f.ff.value || undefined });
  const el = h('div', {}, h('label', {}, tr('Name')), f.name, h('div', { class: 'row' }, h('div', {}, h('label', {}, tr('Background colour')), f.bg), h('div', {}, h('label', {}, tr('Text colour')), f.fg), h('div', {}, h('label', {}, h('span', {}, f.bcOn, ' ' + tr('Border colour'))), f.bc)),
    h('div', { class: 'row' }, h('div', {}, h('label', {}, tr('Text size (0 = automatic)')), f.fs), h('div', {}, h('label', {}, tr('Shape')), f.shape), h('div', {}, h('label', {}, tr('Font')), f.ff)));
  return { el, read };
}
function openStyles() {
  const list = h('div', {});
  const draw = () => {
    list.replaceChildren(...(meta.styles || []).map(st => {
      const used = boards.reduce((n, b) => n + b.cells.filter(c => c.style === st.id).length, 0);
      return h('div', { class: 'brow' }, h('span', { class: 'swatch', style: cellCss({ bg: st.bg, fg: st.fg, bc: st.bc, shape: st.shape, ff: st.ff }) + 'border:3px solid;padding:2px 14px' }, 'Abc'), h('div', { class: 'bname' }, st.name, h('small', {}, ' ' + tr('{n} cells', { n: used }))),
        h('button', { type: 'button', class: 'mini', onclick: () => editStyle(st) }, tr('Edit')),
        h('button', { type: 'button', class: 'mini red', onclick: async () => { if (!(await askYesNo(tr('Delete this style? Cells keep their own colours.')))) return; meta.styles = meta.styles.filter(x => x.id !== st.id); boards.forEach(b => b.cells.forEach(c => { if (c.style === st.id) delete c.style; })); saveBoards(); render(); draw(); } }, '🗑'));
    }));
    if (!(meta.styles || []).length) list.append(h('p', { class: 'hint' }, tr('No styles yet. A style is a look (colours, shape, font) that many cells share: change the style and every cell that uses it changes. Example: colour all verbs green.')));
  };
  const editStyle = st => { const isNew = !st; st = st || { id: uid(), name: tr('New style'), bg: '#ffffff', fg: '#111111' }; const f = styleFields(st);
    openDialog(isNew ? tr('New style') : tr('Edit style'), f.el, [{ text: tr('Save'), onclick: () => { const n = f.read(); meta.styles = meta.styles || []; const i = meta.styles.findIndex(x => x.id === n.id); i >= 0 ? meta.styles[i] = n : meta.styles.push(n); saveBoards(); render(); draw(); } }, { text: tr('Cancel'), cls: 'gray' }], { ask: false }); };
  const d = openDialog('🎨 ' + tr('Styles'), h('div', {}, list, h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => editStyle() }, '➕ ' + tr('New style')))), [{ text: tr('Done') }], { ask: false }); draw();
}
