// Gaze pointer look: shape, size, colours, or your own picture / video (stored on this device, per user).
// Two separate looks: 'pt' = the pointer while using the boards, 'ct' = the dot the child follows while the eyes are mapped (can be playful).
const PT_DEF = { ptShape: 'dot', ptFill: '#e8a317', ptOpacity: 0.55, ptBorder: '#ffffff', ptBw: 3, ptRound: true,
  ctShape: 'dot', ctFill: '#ffd23f', ctOpacity: 1, ctBorder: '#000000', ctBw: 0, ctRound: true, ctSize: 30, ctPulse: false };
const MEDIA = { pt: null, ct: null }, DB = { pt: 'gazePointer', ct: 'gazeTarget' };      // { type, url, name } of the user's file
const pt = k => (settings.camera[k] ?? PT_DEF[k]);
function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }
function styleDot(el, size, kind = 'pt') {
  const K = k => pt(kind + k), shape = K('Shape'), fill = K('Fill'), bw = +K('Bw'), bc = K('Border'), op = +K('Opacity'), media = shape === 'image' || shape === 'video', mm = MEDIA[kind];
  const l = el.style.left, t = el.style.top; el.style.cssText = ''; el.style.left = l; el.style.top = t;
  el.style.cssText += `;width:${size}px;height:${size}px;border-radius:${media && !K('Round') ? '8px' : shape === 'cross' ? '0' : '50%'};overflow:${media ? 'hidden' : 'visible'};` + ({
    dot: `background:${rgba(fill, op)};border:${bw}px solid ${bc};box-shadow:${kind === 'pt' ? '0 0 0 2px rgba(0,0,0,.4)' : '0 0 0 6px ' + rgba(fill, .35)}`,
    ring: `background:transparent;border:${Math.max(3, bw * 2)}px solid ${fill};box-shadow:0 0 0 2px rgba(0,0,0,.5)`,
    cross: `background:linear-gradient(${fill},${fill}) center/100% 5px no-repeat,linear-gradient(${fill},${fill}) center/5px 100% no-repeat;border:0;box-shadow:none;filter:drop-shadow(0 0 2px #000)`,
    image: `background:transparent;border:${bw}px solid ${bc};box-shadow:0 0 0 2px rgba(0,0,0,.4)`, video: `background:transparent;border:${bw}px solid ${bc};box-shadow:0 0 0 2px rgba(0,0,0,.4)`,
  }[shape] || '');
  if (kind === 'ct') { el.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`; el.classList.toggle('gz-custom', shape !== 'dot'); el.classList.toggle('gz-pulse', !!K('Pulse')); }
  [...el.children].forEach(c => { if (c.tagName === 'I') c.style.borderColor = media ? '#ffffff' : fill; else c.remove(); });
  if (media && mm && mm.type === shape) {
    const m = document.createElement(shape === 'image' ? 'img' : 'video'); m.src = mm.url; m.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;pointer-events:none';
    if (shape === 'video') { m.muted = true; m.loop = true; m.autoplay = true; m.playsInline = true; m.play().catch(() => {}); }
    el.prepend(m);
  }
}
const styleTarget = el => styleDot(el, +pt('ctSize'), 'ct');
function applyPointer() { const d = $('#gazeDot'); if (d) styleDot(d, settings.camera.dotSize); }
async function loadPointerMedia() {
  for (const k of ['pt', 'ct']) { try { const r = await idb.get(DB[k]); if (MEDIA[k]) URL.revokeObjectURL(MEDIA[k].url); MEDIA[k] = r && r.blob ? { type: r.type, url: URL.createObjectURL(r.blob), name: r.name } : null; } catch { MEDIA[k] = null; } }
  applyPointer();
}
function openPointer(kind = 'pt') {
  const c = settings.camera, T = kind === 'ct', sk = T ? 'ctSize' : 'dotSize', K = k => kind + k;
  const box = h('div', { style: 'display:flex;align-items:center;justify-content:center;height:210px;background:' + (T ? '#0b0e16' : 'repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/24px 24px') + ';border-radius:12px;margin:8px 0' }), prev = h('div', { style: 'position:relative' }); box.append(prev);
  const redraw = () => { if (T) { styleDot(prev, Math.min(c.ctSize ?? 30, 190), 'ct'); prev.style.margin = '0'; prev.style.position = 'relative'; prev.style.left = prev.style.top = 'auto'; } else styleDot(prev, Math.min(c.dotSize, 190)); applyPointer(); };
  const ctl = (label, input) => h('div', {}, h('label', {}, label), input);
  const set = (k, v) => { c[k] = v; saveSettings(); redraw(); };
  const shape = h('select', {}, [['dot', tr('Dot')], ['ring', tr('Ring')], ['cross', tr('Cross')], ['image', tr('My picture')], ['video', tr('My video')]].map(([v, t]) => h('option', { value: v }, t))); shape.value = pt(K('Shape'));
  shape.onchange = () => { const m = MEDIA[kind]; if ((shape.value === 'image' || shape.value === 'video') && !(m && m.type === shape.value)) { file.accept = shape.value + '/*'; file.click(); shape.value = pt(K('Shape')); return; } set(K('Shape'), shape.value); };
  const rng = (k, min, max, step, fmt = v => v) => { const v = h('b', {}, fmt(k === sk ? (c[sk] ?? PT_DEF[sk]) : pt(k))), i = h('input', { type: 'range', min, max, step }); i.value = k === sk ? (c[sk] ?? PT_DEF[sk]) : pt(k); i.oninput = () => { v.textContent = fmt(+i.value); set(k, +i.value); }; return h('div', {}, v, i); };
  const col = k => { const i = h('input', { type: 'color' }); i.value = pt(k); i.oninput = () => set(k, i.value); return i; };
  const file = h('input', { type: 'file', style: 'display:none' }), info = h('small', {}, MEDIA[kind] ? MEDIA[kind].name : '');
  file.onchange = async () => {
    const f = file.files[0]; file.value = ''; if (!f) return; const type = f.type.startsWith('video/') ? 'video' : f.type.startsWith('image/') ? 'image' : null;
    if (!type) return toast('Choose a picture or a video file'); if (f.size > 12e6) return toast('{name} is too big (12 MB at most)', 3000, { name: f.name });
    await idb.set(DB[kind], { type, blob: f, name: f.name }); await loadPointerMedia(); set(K('Shape'), type); shape.value = type; info.textContent = f.name;
  };
  const chk = (key, text, after) => { const i = h('input', { type: 'checkbox' }); i.checked = !!pt(key); i.onchange = () => { set(key, i.checked); after && after(i.checked); }; return h('label', {}, i, ' ' + text); };
  const show = h('input', { type: 'checkbox' }); show.checked = !!c.showDot; show.onchange = () => { c.showDot = show.checked; saveSettings(); $('#gzDot').checked = show.checked; };
  const body = h('div', {},
    h('div', { class: 'btns', style: 'margin:0 0 6px' }, h('button', { type: 'button', class: T ? 'gray' : '', onclick: () => { d.close(); openPointer('pt'); } }, '👁 ' + tr('While using the boards')), h('button', { type: 'button', class: T ? '' : 'gray', onclick: () => { d.close(); openPointer('ct'); } }, '⭐ ' + tr('While setting up the eyes'))),
    h('p', { class: 'hint' }, T ? tr('This is the dot the child follows while the eyes are being mapped. Make it fun: a favourite picture, a cartoon video, bright colours, or let it bounce.') : tr('This is the dot that follows the eyes while using the boards. Keep it clear and calm so it does not disturb.')), box,
    T ? '' : h('label', {}, show, ' ' + tr('Show where I am looking (gaze dot)')), h('label', {}, tr('Look')), shape,
    h('div', {}, h('button', { type: 'button', class: 'mini gray', onclick: () => { file.accept = 'image/*,video/*'; file.click(); } }, '📁 ' + tr('Choose a picture or video…')), ' ', info), file,
    chk(K('Round'), tr('Round picture')), T ? chk('ctPulse', tr('Make it bounce gently')) : '',
    ctl(tr('Size'), rng(sk, T ? 20 : 12, 200, 2, v => v + ' px')), ctl(tr('Colour'), col(K('Fill'))), ctl(tr('Border colour'), col(K('Border'))), ctl(tr('Border width'), rng(K('Bw'), 0, 12, 1, v => v + ' px')), ctl(tr('See-through (0 = invisible, 1 = solid)'), rng(K('Opacity'), 0.1, 1, 0.05)));
  const d = openDialog('🎯 ' + (T ? tr('Calibration dot') : tr('Gaze pointer')), body, [{ text: tr('Back to the default look'), cls: 'gray', onclick: () => { for (const k in PT_DEF) if (k.startsWith(kind)) delete c[k]; if (!T) c.dotSize = 28; saveSettings(); idb.set(DB[kind], null).then(loadPointerMedia); return false; } }, '-', { text: tr('Done') }], { ask: false, onclose: applyPointer }); redraw();
}
function initPointer() {
  $('#gzDot').closest('label').after(h('div', { class: 'btns', style: 'margin-top:4px' }, h('button', { type: 'button', class: 'gray', id: 'gzPointer', onclick: () => { $('#dSet').close(); openPointer(); } }, '🎯 ' + tr('Gaze pointer look…')), h('button', { type: 'button', class: 'gray', id: 'gzTarget', onclick: () => { $('#dSet').close(); openPointer('ct'); } }, '⭐ ' + tr('Calibration dot look…')),
    h('button', { type: 'button', class: 'gray', id: 'gzSets', onclick: async () => { $('#dSet').close(); try { (await gaze()).openSets(); } catch (e) { toast('Camera: {msg}', 5000, { msg: e.message }); } } }, '💾 ' + tr('My eye-gaze settings…'))));
  loadPointerMedia();
}
