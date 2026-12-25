// Small DOM helpers shared by the editing features (classic script: shares globals with index.html).
// All visible text must go through tr() so the interface can be translated.
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e[k] = v; else if (k === 'value') e.value = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat(9).forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
  return e;
}
// A modal dialog built from code. Returns { dlg, close }. Buttons: [{ text, cls, onclick (return false to keep open) }]
function openDialog(title, content, buttons = [], opts = {}) {
  const dlg = h('dialog', { class: 'gdlg ' + (opts.cls || '') }, title ? h('h3', {}, title) : null, content,
    h('div', { class: 'btns' }, buttons.map(b => b === '-' ? h('span', { class: 'sp' }) : h('button', { type: 'button', class: b.cls || '', 'data-dwell': b.dwell ? '1' : null, onclick: async () => { if (b.onclick && (await b.onclick()) === false) return; close(); } }, b.text))));
  if (opts.wide) dlg.style.maxWidth = opts.wide;
  let closed = false; const close = () => { try { dlg.close(); } catch {} fin(); };
  const fin = () => { if (closed) return; closed = true; dlg.remove(); opts.onclose && opts.onclose(); };
  dlg.addEventListener('close', fin);
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
  if (typeof watchBackdrop === 'function') watchBackdrop(dlg, opts.ask !== false);
  document.body.append(dlg); dlg.showModal(); return { dlg, close };
}
// Large, gaze-friendly yes/no question (replaces confirm()). Resolves true/false.
function askYesNo(question, yes = tr('Yes'), no = tr('No')) {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v); } };
    openDialog(null, h('h2', { style: 'text-align:center' }, question), [
      { text: '✖ ' + no, cls: 'red big', dwell: 1, onclick: () => fin(false) }, { text: '✔ ' + yes, cls: 'green big', dwell: 1, onclick: () => fin(true) }], { cls: 'ask', ask: false, onclose: () => fin(false) });
  });
}
function askText(question, value = '', placeholder = '') {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v); } };
    const inp = h('input', { dir: 'auto', value, placeholder });
    const d = openDialog(null, h('div', {}, h('label', {}, question), inp), [{ text: tr('OK'), onclick: () => fin(inp.value) }, { text: tr('Cancel'), cls: 'gray', onclick: () => fin(null) }], { ask: false, onclose: () => fin(null) });
    inp.onkeydown = e => { if (e.key === 'Enter') { fin(inp.value); d.close(); } }; setTimeout(() => inp.focus(), 50);
  });
}
const dl = (name, text, type = 'application/json') => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); };
