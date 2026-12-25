import { launch, open, ok, finish, cell, goTo, TMP } from './helpers.mjs';
import fs from 'fs';
const browser = await launch(), page = await open(browser, { keepHelp: true });
ok(await page.locator('#dHelp').evaluate(d => d.open), 'help shown on first run'); await page.click('#hClose');
// ---- main menu
ok((await page.textContent('#title')) === 'Menu' && await page.locator('.cell').count() === 4, 'first screen is the main menu (4 big buttons)');
ok(await page.locator('#sentence').evaluate(e => getComputedStyle(e).display) === 'none', 'no sentence bar on the menu');
await goTo(page, 'Talk');
ok((await page.textContent('#title')) === 'Talk' && await page.locator('.cell').count() === 10, 'Talk board opens');
ok(await page.locator('#sentence').evaluate(e => getComputedStyle(e).display) !== 'none', 'sentence bar on the talk board');
await cell(page, 'want').click(); ok((await page.locator('#words').innerText()).includes('want'), 'click adds a word');
await cell(page, 'yes').hover(); await page.waitForTimeout(1700); ok((await page.locator('#words').innerText()).includes('yes'), 'dwell selects a cell');
await cell(page, 'stop').hover(); await page.waitForTimeout(400); await page.mouse.move(5, 400); await page.waitForTimeout(1500);
ok(!(await page.locator('#words').innerText()).includes('stop'), 'dwell cancels when the gaze leaves');
await goTo(page, 'Food'); ok((await page.textContent('#title')) === 'Food', 'folder opens'); await page.click('#bBack'); ok((await page.textContent('#title')) === 'Talk', 'back works');
await page.click('#bHome'); ok((await page.textContent('#title')) === 'Menu', 'home goes to the menu');
// ---- return to talk board after a word
await page.click('#bSettings'); await page.check('#sAutoHome'); await page.click('#sClose');
await goTo(page, 'Talk', 'Food'); await cell(page, 'water').click(); ok((await page.textContent('#title')) === 'Talk', 'auto-return goes back to Talk, not the menu');
// ---- phone calls
await page.click('#bHome'); await goTo(page, 'Calls'); ok(await page.locator('#sentence').evaluate(e => getComputedStyle(e).display) === 'none', 'no sentence bar on Calls');
await cell(page, 'Mom').click(); ok((await page.textContent('#toast')).includes('Add the phone number'), 'contact without a number explains what to do');
await page.click('#bEdit'); await cell(page, 'Mom').click(); await page.fill('#cUrl', '+1 555 123 4567'); await page.click('#cSave');
await cell(page, 'Mom').click(); ok(await page.inputValue('#cUrl') === 'tel:+15551234567', 'phone number normalised to tel:'); await page.click('#cCancel');
await cell(page, 'Dad').click(); await page.fill('#cUrl', 'javascript:alert(1)'); await page.click('#cSave');
ok(await page.locator('#dCell').evaluate(d => d.open), 'javascript: links are refused by the editor'); await page.click('#cCancel');
await page.click('#bEdit'); await cell(page, 'Mom').click();
ok(await page.locator('#dOpen').evaluate(d => d.open) && (await page.textContent('#oQ')) === 'Call Mom?', 'asks “Call Mom?” before calling');
ok(await page.locator('#oYes').evaluate(e => e.style.pointerEvents === 'none'), 'Yes is locked for a moment so a resting gaze cannot confirm');
await page.click('#oNo'); ok(!(await page.locator('#dOpen').evaluate(d => d.open)), 'No closes the question');
// ---- cell + board appearance options
await page.click('#bHome'); await goTo(page, 'Talk'); await page.click('#bEdit');
await cell(page, 'yes').click(); await page.fill('#cFs', '60'); await page.fill('#cIsz', '50'); await page.selectOption('#cTpos', 'top'); await page.click('#cSave');
const y = cell(page, 'yes'); ok((await y.locator('.lbl').evaluate(e => e.style.fontSize + '|' + e.style.order)) === '60px|-1', 'text size and “above the picture” apply');
ok((await y.evaluate(e => e.style.getPropertyValue('--isz'))) === '0.5', 'picture size applies');
await cell(page, 'yes').click(); await page.selectOption('#cTpos', 'hidden'); await page.click('#cSave'); ok(await cell(page, 'yes').locator('.lbl').count() === 0, 'text can be hidden');
await page.click('#bBoardSet'); await page.fill('#bGap', '20'); await page.fill('#bRad', '40'); await page.uncheck('#bBar'); await page.click('#bbSave');
ok(await page.locator('#grid').evaluate(g => g.style.gap === '20px' && g.style.getPropertyValue('--r') === '40px'), 'board gap and roundness apply');
await page.click('#bEdit'); ok(await page.locator('#sentence').evaluate(e => getComputedStyle(e).display) === 'none', 'sentence bar can be turned off per board');
await page.click('#bSettings'); await page.evaluate(() => { const e = document.querySelector('#sBar'); e.value = 2; e.dispatchEvent(new Event('input')); });
ok(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bar').trim()) === '2', 'toolbar size setting applies'); await page.click('#sClose');
// ---- drag / resize / editor / symbols
await page.click('#bEdit'); await page.selectOption('#boardSel', { label: 'Food' });
await cell(page, 'hungry').click(); await page.fill('#cW', '1'); await page.click('#cSave'); ok(await page.locator('.slot').count() === 1, 'shrinking a cell frees a slot');
const hb = await cell(page, 'hungry').boundingBox(), hr = await cell(page, 'hungry').locator('.rz').boundingBox();
await page.mouse.move(hr.x + 15, hr.y + 15); await page.mouse.down(); await page.mouse.move(hr.x + hb.width + 40, hr.y + 15, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(300);
ok((await cell(page, 'hungry').boundingBox()).width > hb.width * 1.5, 'drag the ◢ corner to resize');
await cell(page, 'hungry').click(); await page.fill('#cW', '1'); await page.click('#cSave');
const b0 = await cell(page, 'water').boundingBox(), slot = await page.locator('.slot').first().boundingBox();
await page.mouse.move(b0.x + 20, b0.y + 20); await page.mouse.down(); await page.mouse.move(slot.x + 20, slot.y + 20, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(300);
ok(Math.abs((await cell(page, 'water').boundingBox()).y - slot.y) < 5, 'drag a cell into a free slot');
await cell(page, 'milk').click(); await page.fill('#cLabel', 'milk'); await page.click('#cSym'); await page.waitForTimeout(2500);
const n = await page.locator('#symRes img').count(); ok(n > 0, 'free symbol search returned ' + n);
if (n) { await page.locator('#symRes img').first().click(); await page.waitForTimeout(1500); await page.click('#cSave'); ok(await page.locator('.cell img').count() >= 1, 'symbol applied'); } else await page.click('#cCancel');
// ---- components store
await page.click('#bStore'); await page.waitForTimeout(800); ok(await page.locator('.store-item').count() === 9, 'store lists 9 components');
await page.click('#stClose');
// ---- export / import
await page.selectOption('#boardSel', { label: 'Talk' });
const [dl] = await Promise.all([page.waitForEvent('download'), (async () => { await page.click('#bExpBoard'); await page.locator('.gdlg button', { hasText: /^Save$/ }).click(); })()]); const path = TMP + '/exp.json'; await dl.saveAs(path);
const ex = JSON.parse(fs.readFileSync(path)); ok(ex.format === 'ezeyegaze' && ex.boards.length >= 3, 'export board with its linked boards (' + ex.boards.length + ')');
await page.click('#bEdit'); await page.click('#bSettings'); const before = await page.evaluate(() => 0);
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#dImport')]); await fc.setFiles(path); await page.waitForTimeout(800);
await page.click('#bEdit'); ok(await page.locator('#boardSel option').count() >= 10, 'import (add) merged the boards');
await finish(browser, [page]);
