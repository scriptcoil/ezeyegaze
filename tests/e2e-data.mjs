import { launch, open, ok, finish, cell, goTo, TMP } from './helpers.mjs';
import fs from 'fs';
const browser = await launch();
const A = await open(browser);
await A.click('#bEdit'); await A.selectOption('#boardSel', { label: 'Food' });
await cell(A, 'water').click(); await A.fill('#cLabel', 'MY WATER'); await A.fill('#cSpeak', 'I want water please'); await A.click('#cSave'); await A.click('#bEdit');
await A.click('#bSettings'); await A.evaluate(() => { const e = document.querySelector('#sDwell'); e.value = 2500; e.dispatchEvent(new Event('input')); });
await A.fill('#aKey', 'sk-secret-123'); await A.click('#sClose'); await A.waitForTimeout(500);
await A.reload(); await A.waitForTimeout(800);
await A.click('#bEdit'); await A.selectOption('#boardSel', { label: 'Food' }); ok(await cell(A, 'MY WATER').count() === 1, 'edits survive a reload');
await A.click('#bEdit'); await A.click('#bSettings'); ok(await A.inputValue('#sDwell') === '2500', 'settings survive a reload');
let [dl] = await Promise.all([A.waitForEvent('download'), A.click('#dExport')]); await dl.saveAs(TMP + '/full.json');
const full = JSON.parse(fs.readFileSync(TMP + '/full.json')); ok(full.version === 4 && full.settings.dwell === 2500, 'full export contains the settings');
ok(full.settings.ai.key === '', 'API key is not exported by default');
await A.check('#dKey'); [dl] = await Promise.all([A.waitForEvent('download'), A.click('#dExport')]); await dl.saveAs(TMP + '/full-key.json');
ok(JSON.parse(fs.readFileSync(TMP + '/full-key.json')).settings.ai.key === 'sk-secret-123', 'API key exported only when opted in');
await A.waitForTimeout(300); ok(!(await A.textContent('#dInfo')).includes('No backup'), 'last-backup time is shown');
// ---- a second device
const B = await open(browser); await B.click('#bSettings'); B.once('dialog', d => d.accept());
const [fc] = await Promise.all([B.waitForEvent('filechooser'), B.click('#dImportRep')]); await fc.setFiles(TMP + '/full-key.json'); await B.waitForTimeout(1000);
const s2 = await B.evaluate(() => JSON.parse(localStorage.getItem('ezeyegaze.settings'))); ok(s2.dwell === 2500 && s2.ai.key === 'sk-secret-123', 'device B restored settings from the file');
await B.evaluate(() => document.querySelector('#dSet').close()); await B.click('#bEdit'); await B.selectOption('#boardSel', { label: 'Food' }); ok(await cell(B, 'MY WATER').count() === 1, 'device B restored the boards');
await B.click('#bEdit'); await B.click('#bSettings'); await B.waitForTimeout(400); ok(await B.locator('#snapList button').count() >= 1, 'a safety copy is kept before a replace-import');
// ---- an old export without a main menu can get one added
const old = { boards: [{ id: 'x1', name: 'Old home', cols: 2, rows: 1, bg: '#fff', cells: [{ id: 'c1', label: 'hello', x: 0, y: 0, w: 1, h: 1 }] }] }; fs.writeFileSync(TMP + '/old.json', JSON.stringify(old));
B.once('dialog', d => d.accept()); const [fc2] = await Promise.all([B.waitForEvent('filechooser'), B.click('#dImportRep')]); await fc2.setFiles(TMP + '/old.json'); await B.waitForTimeout(800);
await B.click('#bSettings'); await B.click('#dMenu'); await B.waitForTimeout(500);
ok((await B.textContent('#title')) === 'Menu' && await B.locator('.cell').count() === 4, 'old data can get the main menu added');
await goTo(B, 'Talk'); ok((await B.textContent('#title')) === 'Old home', 'the old first board became the Talk button');
// ---- Hebrew browser: drag works right-to-left
const H = await open(browser, { locale: 'he-IL' }); await goTo(H, 'לדבר'); await H.click('#bEdit');
const c = H.locator('.cell').first(), bb = await c.boundingBox(); await H.mouse.move(bb.x + 20, bb.y + 20); await H.mouse.down(); await H.mouse.move(bb.x + 20 - bb.width, bb.y + 20, { steps: 6 });
ok(await H.locator('.ghost').count() >= 1, 'RTL drag preview appears'); await H.mouse.up();
await finish(browser, [A, B, H]);
