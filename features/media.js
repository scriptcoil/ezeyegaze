// Pictures and sounds: photo from the camera, screen capture, crop, a small picture editor, a sound bank (recordings and files).
const imgFromSrc = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
function scaledDataURL(src, max = 480) { return imgFromSrc(src).then(i => { const k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/png'); }); }

// ---- photo with the camera
async function takePhoto(done) {
  const video = h('video', { autoplay: true, playsinline: true, muted: true, style: 'width:100%;border-radius:10px;background:#000' }); let stream = null;
  const camSel = h('select', {}), stop = () => stream && stream.getTracks().forEach(t => t.stop());
  const start = async id => { stop(); try { stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: id ? { exact: id } : undefined, width: { ideal: 1280 } }, audio: false }); video.srcObject = stream; await video.play(); } catch (e) { toast('Camera: {msg}', 4000, { msg: e.message }); } };
  const d = openDialog('📷 ' + tr('Take a picture'), h('div', {}, video, h('label', {}, tr('Camera')), camSel), [{ text: '📸 ' + tr('Take the picture'), onclick: async () => { const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0); stop(); done(await scaledDataURL(c.toDataURL('image/png'))); } }, { text: tr('Cancel'), cls: 'gray', onclick: stop }], { ask: false, onclose: stop });
  await start(); try { const cams = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'videoinput'); camSel.replaceChildren(...cams.map((x, i) => h('option', { value: x.deviceId }, x.label || 'Camera ' + (i + 1)))); camSel.onchange = () => start(camSel.value); } catch {}
}
// ---- capture part of the screen: share a window or screen, then drag a rectangle
async function captureScreen(done) {
  try {
    const st = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }), v = document.createElement('video'); v.srcObject = st; await v.play(); await new Promise(r => setTimeout(r, 400));
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); st.getTracks().forEach(t => t.stop());
    openCropper(c.toDataURL('image/png'), done);
  } catch (e) { toast('Screen capture: {msg}', 4000, { msg: e.message }); }
}
// ---- crop: drag a rectangle on the picture
function openCropper(src, done) {
  const cv = h('canvas', { style: 'max-width:100%;touch-action:none;cursor:crosshair;border:1px solid #888' }); let img, sel = null, drag = null;
  const draw = () => { const g = cv.getContext('2d'); g.drawImage(img, 0, 0); if (sel) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, sel.x, sel.y, sel.w, sel.h, sel.x, sel.y, sel.w, sel.h); g.strokeStyle = '#ffd23f'; g.lineWidth = Math.max(2, cv.width / 300); g.strokeRect(sel.x, sel.y, sel.w, sel.h); } };
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) * cv.width / r.width, 0, cv.width), y: clamp((e.clientY - r.top) * cv.height / r.height, 0, cv.height) }; };
  cv.onpointerdown = e => { drag = pos(e); sel = null; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!drag) return; const p = pos(e); sel = { x: Math.min(drag.x, p.x), y: Math.min(drag.y, p.y), w: Math.abs(p.x - drag.x), h: Math.abs(p.y - drag.y) }; draw(); };
  cv.onpointerup = () => { drag = null; };
  imgFromSrc(src).then(i => { img = i; cv.width = i.width; cv.height = i.height; draw(); });
  openDialog('✂ ' + tr('Crop the picture'), h('div', {}, h('p', { class: 'hint' }, tr('Drag a rectangle around the part you want. No rectangle = keep everything.')), cv),
    [{ text: tr('Use it'), onclick: async () => { const s = sel && sel.w > 8 && sel.h > 8 ? sel : { x: 0, y: 0, w: img.width, h: img.height }, c = document.createElement('canvas'); c.width = s.w; c.height = s.h; c.getContext('2d').drawImage(img, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h); done(await scaledDataURL(c.toDataURL('image/png'))); } }, { text: tr('Cancel'), cls: 'gray' }], { ask: false, wide: '860px' });
}
// ---- a small picture editor: draw, erase, fill colours, shapes, text, add a second picture
function openPaint(src, done) {
  const SIZE = 480, cv = h('canvas', { width: SIZE, height: SIZE, style: 'width:100%;max-width:480px;touch-action:none;border:1px solid #888;background:repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/20px 20px;cursor:crosshair' });
  const g = cv.getContext('2d', { willReadFrequently: true }); let tool = 'pen', color = '#d62828', size = 10, hist = [], start = null, snap = null, float = null;
  const push = () => { hist.push(g.getImageData(0, 0, SIZE, SIZE)); if (hist.length > 25) hist.shift(); };
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * SIZE / r.width, y: (e.clientY - r.top) * SIZE / r.height }; };
  function flood(x, y, rgba) {
    const d = g.getImageData(0, 0, SIZE, SIZE), a = d.data, i0 = (Math.floor(y) * SIZE + Math.floor(x)) * 4, tgt = [a[i0], a[i0 + 1], a[i0 + 2], a[i0 + 3]];
    if (tgt.every((v, i) => v === rgba[i])) return; const near = i => Math.abs(a[i] - tgt[0]) + Math.abs(a[i + 1] - tgt[1]) + Math.abs(a[i + 2] - tgt[2]) + Math.abs(a[i + 3] - tgt[3]) < 60;
    const st = [[Math.floor(x), Math.floor(y)]]; while (st.length) { const [px, py] = st.pop(); if (px < 0 || py < 0 || px >= SIZE || py >= SIZE) continue; const i = (py * SIZE + px) * 4; if (!near(i) || (a[i] === rgba[0] && a[i + 1] === rgba[1] && a[i + 2] === rgba[2] && a[i + 3] === rgba[3])) continue; a[i] = rgba[0]; a[i + 1] = rgba[1]; a[i + 2] = rgba[2]; a[i + 3] = rgba[3]; st.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]); }
    g.putImageData(d, 0, 0);
  }
  const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 255];
  const redrawFloat = () => { g.putImageData(snap, 0, 0); if (float) g.drawImage(float.img, float.x, float.y, float.w, float.h); };
  cv.onpointerdown = async e => {
    const p = pos(e); cv.setPointerCapture(e.pointerId);
    if (float) { start = { ...p, fx: float.x, fy: float.y }; return; }
    if (tool === 'fill') { push(); flood(p.x, p.y, hex(color)); return; }
    if (tool === 'text') { const t = await askText(tr('Text to write')); if (t) { push(); g.fillStyle = color; g.font = `bold ${size * 3}px system-ui, sans-serif`; g.textBaseline = 'middle'; g.fillText(t, p.x, p.y); } return; }
    push(); start = p; snap = g.getImageData(0, 0, SIZE, SIZE);
    if (tool === 'pen' || tool === 'eraser') { g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + .01, p.y); strokeIt(); }
  };
  function strokeIt() { g.save(); g.lineCap = g.lineJoin = 'round'; g.lineWidth = size; if (tool === 'eraser') { g.globalCompositeOperation = 'destination-out'; g.strokeStyle = '#000'; } else g.strokeStyle = color; g.stroke(); g.restore(); }
  cv.onpointermove = e => {
    if (!start) return; const p = pos(e);
    if (float) { float.x = start.fx + p.x - start.x; float.y = start.fy + p.y - start.y; redrawFloat(); return; }
    if (tool === 'pen' || tool === 'eraser') { g.lineTo(p.x, p.y); strokeIt(); g.beginPath(); g.moveTo(p.x, p.y); }
    else if (tool === 'rect' || tool === 'ellipse') { g.putImageData(snap, 0, 0); g.strokeStyle = color; g.lineWidth = size; g.beginPath(); if (tool === 'rect') g.rect(start.x, start.y, p.x - start.x, p.y - start.y); else g.ellipse((start.x + p.x) / 2, (start.y + p.y) / 2, Math.abs(p.x - start.x) / 2, Math.abs(p.y - start.y) / 2, 0, 0, 7); g.stroke(); }
  };
  cv.onpointerup = () => { start = null; };
  const tools = { pen: '✏️ ' + tr('Draw'), eraser: '🧽 ' + tr('Erase'), fill: '🪣 ' + tr('Fill colour'), rect: '▭ ' + tr('Rectangle'), ellipse: '◯ ' + tr('Circle'), text: '🅰 ' + tr('Text') };
  const tb = h('div', { class: 'btns', style: 'margin:0 0 8px' }), btns = {};
  Object.entries(tools).forEach(([k, t]) => { btns[k] = h('button', { type: 'button', class: 'mini ' + (k === tool ? '' : 'gray'), onclick: () => { tool = k; Object.entries(btns).forEach(([kk, b]) => b.className = 'mini ' + (kk === tool ? '' : 'gray')); } }, t); tb.append(btns[k]); });
  const col = h('input', { type: 'color', value: color, style: 'width:50px;height:34px', oninput: e => color = e.target.value }), sz = h('input', { type: 'range', min: 2, max: 60, value: size, style: 'width:110px', oninput: e => size = +e.target.value });
  const pal = h('div', { class: 'btns', style: 'margin:6px 0' }, ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#1d70b8', '#7b2cbf', '#8d5524', '#000000', '#ffffff'].map(c => h('button', { type: 'button', style: `background:${c};width:30px;height:30px;padding:0;border:2px solid #888;border-radius:50%`, onclick: () => { color = c; col.value = c; } })));
  const undoB = h('button', { type: 'button', class: 'mini gray', onclick: () => { if (float) { float = null; g.putImageData(snap, 0, 0); fl.hidden = true; return; } const s = hist.pop(); if (s) g.putImageData(s, 0, 0); } }, '↶ ' + tr('Undo')), clr = h('button', { type: 'button', class: 'mini gray', onclick: () => { push(); g.clearRect(0, 0, SIZE, SIZE); } }, '🗑 ' + tr('Clear'));
  // add a second picture (a symbol from the search or a file), place it, then stamp it
  const fl = h('div', { hidden: true, class: 'hint' });
  const fsz = h('input', { type: 'range', min: 10, max: 480, value: 200, style: 'width:140px' });
  const stamp = h('button', { type: 'button', class: 'mini', onclick: () => { push(); g.putImageData(snap, 0, 0); g.drawImage(float.img, float.x, float.y, float.w, float.h); float = null; fl.hidden = true; } }, '✔ ' + tr('Place it here'));
  fl.append(tr('Drag the picture to move it. Size:'), ' ', fsz, ' ', stamp);
  const placeImg = async src => { const img = await imgFromSrc(src); snap = g.getImageData(0, 0, SIZE, SIZE); const k = 200 / Math.max(img.width, img.height); float = { img, x: 140, y: 140, w: img.width * k, h: img.height * k, ratio: img.width / img.height }; fsz.value = Math.max(float.w, float.h); fl.hidden = false; redrawFloat(); };
  fsz.oninput = () => { if (!float) return; const s = +fsz.value; float.w = float.ratio >= 1 ? s : s * float.ratio; float.h = float.ratio >= 1 ? s / float.ratio : s; redrawFloat(); };
  const word = h('input', { dir: 'auto', placeholder: tr('Word to find a symbol for'), style: 'flex:1' });
  const addSym = h('button', { type: 'button', class: 'mini', onclick: async () => { try { const ids = await symbolIds(word.value.trim()); if (!ids[0]) return toast('No symbols found. Try another word or change the symbol language in Settings.', 3500); await placeImg(await symbolData(ids[0])); } catch (e) { toast('Search failed: {msg}', 3000, { msg: e.message }); } } }, '🔍 ' + tr('Add a symbol'));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => { if (e.target.files[0]) await placeImg(await fileToDataURL(e.target.files[0], 600)); e.target.value = ''; } });
  if (src) imgFromSrc(src).then(i => { const k = Math.min(SIZE / i.width, SIZE / i.height); g.drawImage(i, (SIZE - i.width * k) / 2, (SIZE - i.height * k) / 2, i.width * k, i.height * k); hist = []; });
  openDialog('🎨 ' + tr('Edit the picture'), h('div', {}, tb, h('div', { class: 'row', style: 'align-items:center' }, col, h('span', { class: 'hint' }, tr('Brush size')), sz, undoB, clr), pal, cv, h('div', { class: 'row', style: 'margin-top:8px' }, word, addSym, h('button', { type: 'button', class: 'mini gray', onclick: () => file.click() }, '📁 ' + tr('Add a picture file'))), file, fl),
    [{ text: tr('Use this picture'), onclick: async () => { if (float) stamp.click(); done(cv.toDataURL('image/png')); } }, { text: tr('Cancel'), cls: 'gray' }], { ask: false, wide: '560px' });
}

// ---- sound bank: recordings and sound files you can use in any cell (action "Play a recording from my sound bank")
function openSoundBank() {
  const list = h('div', {}); let mediaRec = null;
  const save = () => saveBoards();
  const draw = () => {
    list.replaceChildren(...(meta.recs || []).map(r => { const n = h('input', { dir: 'auto', value: r.name }); n.onchange = () => { r.name = n.value.trim() || r.name; save(); };
      return h('div', { class: 'wrow' }, h('button', { type: 'button', class: 'mini', onclick: () => playRecording(r.id) }, '▶'), n, h('button', { type: 'button', class: 'mini red', onclick: async () => { if (!(await askYesNo(tr('Delete this sound?')))) return; meta.recs = meta.recs.filter(x => x.id !== r.id); boards.forEach(b => b.cells.forEach(c => { if (c.rec === r.id) delete c.rec; (c.acts || []).forEach(a => { if (a.t === 'rec' && a.id === r.id) a.id = ''; }); })); save(); draw(); } }, '🗑')); }));
    if (!(meta.recs || []).length) list.append(h('p', { class: 'hint' }, tr('No sounds yet. Record your voice, your family, a song, or add a sound file.')));
  };
  const recBtn = h('button', { type: 'button', onclick: async () => {
    if (mediaRec) { mediaRec.stop(); return; }
    try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }), chunks = []; mediaRec = new MediaRecorder(st); mediaRec.ondataavailable = e => chunks.push(e.data);
      mediaRec.onstop = async () => { st.getTracks().forEach(t => t.stop()); const data = await blobToDataURL(new Blob(chunks, { type: mediaRec.mimeType })); mediaRec = null; recBtn.textContent = '⏺ ' + tr('Record a sound'); (meta.recs = meta.recs || []).push({ id: uid(), name: tr('Recording {n}', { n: meta.recs.length + 1 }), data }); save(); draw(); };
      mediaRec.start(); recBtn.textContent = '⏹ ' + tr('Stop');
    } catch (e) { toast('Microphone unavailable: {msg}', 2500, { msg: e.message }); }
  } }, '⏺ ' + tr('Record a sound'));
  const file = h('input', { type: 'file', accept: 'audio/*', multiple: true, hidden: true, onchange: async e => { for (const f of e.target.files) { if (f.size > 4e6) { toast('{name} is too big (4 MB at most)', 3500, { name: f.name }); continue; } (meta.recs = meta.recs || []).push({ id: uid(), name: f.name.replace(/\.[^.]+$/, ''), data: await blobToDataURL(f) }); } save(); draw(); e.target.value = ''; } });
  const batch = h('button', { type: 'button', class: 'gray', onclick: () => { d.close(); recordMany(); } }, '🎙 ' + tr('Record many words…'));
  const lib = h('div', { class: 'btns', style: 'margin-top:4px' }, Object.entries(SOUND_NAMES()).map(([k, v]) => h('button', { type: 'button', class: 'mini gray', onclick: () => playBuiltin(k) }, '🔔 ' + v)));
  const d = openDialog('🎙 ' + tr('Sounds'), h('div', {}, list, h('div', { class: 'btns' }, recBtn, h('button', { type: 'button', class: 'gray', onclick: () => file.click() }, '📁 ' + tr('Add a sound file')), batch), file, h('h4', {}, tr('Built-in sounds')), lib), [{ text: tr('Done') }], { ask: false, wide: '640px' }); draw();
}
function recordMany() {         // "voice bank": type the words, then record them one after another
  const ta = h('textarea', { rows: 6, dir: 'auto', placeholder: tr('One word or phrase per line') });
  openDialog('🎙 ' + tr('Record many words'), h('div', {}, h('p', { class: 'hint' }, tr('Write the words, then record each one: press Record, say it, press Stop. The sounds are saved in the sound bank under the same names.')), ta), [{ text: tr('Start'), onclick: () => { const names = ta.value.split(/\n/).map(x => x.trim()).filter(Boolean); if (names.length) recordWizard(names, 0); } }, { text: tr('Cancel'), cls: 'gray' }], { ask: false });
}
function recordWizard(names, i) {
  if (i >= names.length) { toast('All recorded'); return openSoundBank(); }
  let mr = null, got = null; const lbl = h('h2', { style: 'text-align:center' }, names[i]), info = h('p', { class: 'hint', style: 'text-align:center' }, tr('{n} of {m}', { n: i + 1, m: names.length }));
  const rb = h('button', { type: 'button', class: 'big', onclick: async () => {
    if (mr) { mr.stop(); return; }
    try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }), ch = []; mr = new MediaRecorder(st); mr.ondataavailable = e => ch.push(e.data); mr.onstop = async () => { st.getTracks().forEach(t => t.stop()); got = await blobToDataURL(new Blob(ch, { type: mr.mimeType })); mr = null; rb.textContent = '⏺ ' + tr('Record again'); next.disabled = false; play.disabled = false; }; mr.start(); rb.textContent = '⏹ ' + tr('Stop'); } catch (e) { toast('Microphone unavailable: {msg}', 2500, { msg: e.message }); }
  } }, '⏺ ' + tr('Record'));
  const play = h('button', { type: 'button', class: 'gray', disabled: true, onclick: () => { stopAll(); audioEl = new Audio(got); audioEl.play(); } }, '▶ ' + tr('Play'));
  const next = h('button', { type: 'button', class: 'green', disabled: true, onclick: () => { (meta.recs = meta.recs || []).push({ id: uid(), name: names[i], data: got }); saveBoards(); d.close(); recordWizard(names, i + 1); } }, tr('Save and next') + ' ▸');
  const d = openDialog(null, h('div', {}, info, lbl, h('div', { class: 'btns' }, rb, play), h('div', { class: 'btns' }, next, h('button', { type: 'button', class: 'gray', onclick: () => { d.close(); recordWizard(names, i + 1); } }, tr('Skip')))), [{ text: tr('Stop'), cls: 'red' }], { ask: false });
}

// ---- wire the cell editor
function initMedia() {
  const row = h('div', { class: 'btns', style: 'margin-top:6px' },
    h('button', { type: 'button', class: 'gray', id: 'cPhoto', onclick: () => takePhoto(d => { tmpCell.image = d; toast('✔ Picture selected. Press Save.'); }) }, '📷 ' + tr('Take a photo')),
    h('button', { type: 'button', class: 'gray', id: 'cShot', onclick: () => captureScreen(d => { tmpCell.image = d; toast('✔ Picture selected. Press Save.'); }) }, '🖥 ' + tr('Capture the screen')),
    h('button', { type: 'button', class: 'gray', id: 'cCrop', onclick: () => tmpCell.image ? openCropper(tmpCell.image, d => { tmpCell.image = d; toast('✔ Picture selected. Press Save.'); }) : toast('Choose a picture first') }, '✂ ' + tr('Crop')),
    h('button', { type: 'button', class: 'gray', id: 'cPaint', onclick: () => openPaint(tmpCell.image, d => { tmpCell.image = d; delete tmpCell.emoji; $('#cEmoji').value = ''; toast('✔ Picture selected. Press Save.'); }) }, '🎨 ' + tr('Draw / edit')));
  $('#cSym').closest('.btns').before(row);
  const skin = h('select', { id: 'cSkin', style: 'width:auto' }, [['', tr('Default skin tone')], ['white', tr('Light')], ['assian', tr('Yellow')], ['mulatto', tr('Tan')], ['aztec', tr('Brown')], ['black', tr('Dark')]].map(([v, t]) => h('option', { value: v }, t)));
  skin.onchange = () => { settings.skin = skin.value; saveSettings(); };
  $('#cSym').after(skin);
  $('#dCell').addEventListener('paste', async e => { const f = [...(e.clipboardData && e.clipboardData.files || [])].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); tmpCell.image = await fileToDataURL(f, 480); toast('✔ Picture selected. Press Save.'); } });
  $('#dCell').addEventListener('dragover', e => e.preventDefault());
  $('#dCell').addEventListener('drop', async e => { const f = [...(e.dataTransfer.files || [])].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); tmpCell.image = await fileToDataURL(f, 480); toast('✔ Picture selected. Press Save.'); } });
  // sound from the bank, instead of the voice
  const bank = h('select', { id: 'cRecBank' }); $('#cRec').closest('.btns').after(h('div', {}, h('label', {}, tr('…or play a sound from the sound bank')), bank));
  bank.onchange = () => { tmpCell.rec = bank.value || undefined; if (!bank.value) delete tmpCell.rec; else playRecording(bank.value); };
  window.fillRecBank = c => { bank.replaceChildren(h('option', { value: '' }, tr('— none —')), ...(meta.recs || []).map(r => h('option', { value: r.id }, r.name))); bank.value = c.rec || ''; $('#cSkin').value = settings.skin || ''; };
  const sb = h('button', { type: 'button', id: 'sSounds', class: 'gray' }, '🎙 ' + tr('Sounds…')); sb.onclick = () => { $('#dSet').close(); openSoundBank(); }; $('#sStyles').after(sb);
}
