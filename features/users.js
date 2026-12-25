// Users: each person has their own boards, settings, language and eye-gaze calibration, on the same device.
// Data is stored under a per-user prefix; the first user keeps the original names so nothing existing moves.
const PROFILE = localStorage.getItem('ezeyegaze.profile') || '';
const LS = k => 'ezeyegaze.' + (PROFILE ? 'u' + PROFILE + '.' : '') + k;
const IDBK = k => (PROFILE && k !== 'components') ? 'u' + PROFILE + ':' + k : k;
const USER_KEYS = ['boards', 'meta', 'snapshots', 'gazeCal', 'gazeSets', 'gazePointer'], USER_LS = ['settings', 'edited', 'lastBackup', 'snapT'];
function profiles() { try { const p = JSON.parse(localStorage.getItem('ezeyegaze.profiles') || 'null'); if (Array.isArray(p) && p.length) return p; } catch {} return [{ id: '', name: tr('Main user'), emoji: '🧒' }]; }
const saveProfiles = p => localStorage.setItem('ezeyegaze.profiles', JSON.stringify(p));
const myProfile = () => profiles().find(p => p.id === PROFILE) || profiles()[0];
function switchUser(id) { if (typeof flush === 'function') flush(true); id ? localStorage.setItem('ezeyegaze.profile', id) : localStorage.removeItem('ezeyegaze.profile'); location.reload(); }
function openUsers() {
  const list = h('div', {});
  const draw = () => {
    const ps = profiles();
    list.replaceChildren(...ps.map(p => h('div', { class: 'brow' + (p.id === PROFILE ? ' cur' : '') }, h('span', { style: 'font-size:30px' }, p.emoji || '🙂'), h('div', { class: 'bname' }, p.name, p.id === PROFILE ? h('small', {}, ' · ' + tr('current')) : ''),
      p.id === PROFILE ? '' : h('button', { type: 'button', class: 'mini', onclick: () => switchUser(p.id) }, tr('Switch to')),
      h('button', { type: 'button', class: 'mini gray', onclick: () => editUser(p) }, tr('Edit')),
      ps.length > 1 && p.id !== PROFILE ? h('button', { type: 'button', class: 'mini red', onclick: async () => { if (!(await askYesNo(tr('Delete the user “{name}” and all their boards?', { name: p.name })))) return; for (const k of USER_KEYS) await idb.del('u' + p.id + ':' + k); USER_LS.forEach(k => localStorage.removeItem('ezeyegaze.u' + p.id + '.' + k)); saveProfiles(ps.filter(x => x.id !== p.id)); draw(); } }, '🗑') : '')));
  };
  const editUser = (p, isNew) => {
    const n = h('input', { value: p.name, dir: 'auto' }), e = h('input', { value: p.emoji || '🙂', style: 'width:90px;font-size:26px' }), mode = h('select', {}, h('option', { value: 'sample' }, tr('Start with the sample boards')), h('option', { value: 'copy' }, tr('Start with a copy of the current user’s boards and settings')));
    openDialog(isNew ? tr('New user') : tr('Edit user'), h('div', {}, h('label', {}, tr('Name')), n, h('label', {}, tr('Picture (an emoji)')), e, isNew ? h('div', {}, h('label', {}, tr('Boards')), mode) : ''),
      [{ text: tr('Save'), onclick: async () => {
        p.name = n.value.trim() || p.name; p.emoji = [...e.value.trim()].slice(0, 2).join('') || '🙂'; const ps = profiles();
        if (isNew) { p.id = Math.random().toString(36).slice(2, 7); ps.push(p);
          if (mode.value === 'copy') { await flush(true); const nk = k => 'u' + p.id + ':' + k; for (const k of ['boards', 'meta']) { const v = await idb.get(IDBK(k)); if (v) await idb.set(nk(k), v); } localStorage.setItem('ezeyegaze.u' + p.id + '.settings', JSON.stringify({ ...settings, camera: { ...settings.camera, enabled: false } })); } }
        else { const i = ps.findIndex(x => x.id === p.id); ps[i] = p; } saveProfiles(ps); draw(); refreshUserButton(); if (isNew) toast('User added. Choose “Switch to” to use it.', 4000);
      } }, { text: tr('Cancel'), cls: 'gray' }], { ask: false });
  };
  openDialog('👤 ' + tr('Users'), h('div', {}, h('p', { class: 'hint' }, tr('Each user has their own boards, settings, language, voice and eye-gaze calibration on this device. Export saves the current user.')), list, h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => editUser({ id: '', name: tr('New user'), emoji: '🙂' }, true) }, '➕ ' + tr('Add a user')))), [{ text: tr('Done') }], { ask: false }); draw();
}
function refreshUserButton() { const b = $('#bUser'); if (!b) return; b.textContent = myProfile().emoji || '👤'; b.title = tr('Users') + ': ' + myProfile().name; b.hidden = false; }
function initUsers() {
  $('#bEdit').before(h('button', { id: 'bUser', onclick: () => { if (pinOk()) openUsers(); } }, '👤')); refreshUserButton();
  $('#sStyles').after(h('button', { type: 'button', class: 'gray', onclick: () => { $('#dSet').close(); openUsers(); } }, '👤 ' + tr('Users…')));
}
