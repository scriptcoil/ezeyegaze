// Board editing: command lists, accessibility per cell, multi-select, copy/paste/undo, rows and columns, board manager, find.
import { launch, open, ok, finish, cell, goTo } from './helpers.mjs';
const browser = await launch(); const page = await open(browser); const bad = ms => page.waitForTimeout(ms);
await goTo(page, 'Talk'); const nCells = () => page.evaluate(() => cur().cells.length);
const words = () => page.evaluate(() => sentence.slice());
await page.evaluate(() => { window.__snd = []; const o = playBuiltin; window.playBuiltin = n => { window.__snd.push(n); }; });

// ---- 1 command list: speak + add + sound + jump
await page.click('#bEdit'); await cell(page, 'yes').first().click(); await page.click('#cActsOn');
ok(await page.locator('#cActsBox .act').count() === 2, 'Several actions: starts from the default (speak, add to message)');
await page.selectOption('#cActsBox .act-add select >> nth=0', 'Sound'); await page.selectOption('#cActsBox .act-add select >> nth=1', 'rising'.length ? 'sound' : 'sound'); await page.click('#cActsBox .act-add .mini');
await page.selectOption('#cActsBox .act >> nth=2 >> select', 'bell');
await page.click('#cSave'); await page.evaluate(() => window.__snd = []); await page.click('#bEdit'); await cell(page, 'yes').first().click(); await bad(400);
const w = await words(), snd = await page.evaluate(() => window.__snd);
ok(w.includes('yes') && snd.length === 1 && snd[0] === 'bell', 'the cell speaks, adds the word and plays the sound (' + snd + ')');
await page.click('#bEdit'); await cell(page, 'yes').first().click();
ok(await page.locator('#cActsBox .act').count() === 3, 'the actions are saved with the cell');
await page.locator('#cActsBox .act >> nth=2 >> button[title="Move up"]').click(); await page.locator('#cActsBox .act >> nth=1 >> button[title="Move up"]').click();
ok((await page.locator('#cActsBox .act-h b').first().textContent()).includes('Play a built-in sound'), 'actions can be re-ordered');
await page.locator('#cActsBox .act >> nth=0 >> button[title="Remove"]').click(); ok(await page.locator('#cActsBox .act').count() === 2, 'an action can be removed');
await page.click('#cCancel');

// ---- 2 who can select a cell
await page.evaluate(() => { const b = cur(); b.cells.find(c => c.label === 'no').acc = 'off'; b.cells.find(c => c.label === 'help').acc = 'touch'; b.cells.find(c => c.label === 'play').acc = 'hidden'; saveBoards(); render(); });
await page.click('#bEdit'); await page.evaluate(() => sentence = []);
await cell(page, 'no').first().click({ force: true }); ok((await words()).length === 0, 'a cell that is switched off does nothing');
ok(await cell(page, 'play').count() === 0, 'a hidden cell is not shown');
const pl = await cell(page, 'help').first().boundingBox(); await page.mouse.move(pl.x + 20, pl.y + 20); await bad(1700);
ok((await words()).length === 0 && await cell(page, 'help').first().evaluate(e => !e.dataset.dwell), 'a touch-only cell is not selected by looking (dwell)');
await page.mouse.move(5, 5); await cell(page, 'help').first().click(); ok((await words()).includes('help'), '…but touch and mouse work');
await page.click('#bEdit'); ok(await cell(page, 'play').count() === 1, 'hidden cells are shown while editing');

// ---- 3 select, copy, paste, undo
await page.click('[data-selmode]'); await cell(page, 'yes').first().click(); await cell(page, 'help').first().click();
ok((await page.locator('[data-count]').textContent()).startsWith('2'), 'select mode: tapping selects several cells');
const before = await nCells(); await page.click('text=Copy'); await page.selectOption('#boardSel', { label: 'Food' }).catch(() => {}); await bad(200);
const food = await page.evaluate(() => { const b = boards.find(b => /food/i.test(b.name)); return b ? b.id : null; });
await page.evaluate(id => { selIds.clear(); hist = []; go(id, false); }, food); await bad(200);
const bf = await nCells(); await page.click('[data-paste]'); await bad(200);
const af = await nCells(); ok(af === bf + 2 || af === bf, 'paste adds the copied cells to another board (or reports no room) ' + bf + ' → ' + af);
if (af === bf) { await page.evaluate(() => { const b = cur(); b.rows += 1; saveBoards(); render(); }); await page.click('[data-paste]'); ok(await nCells() === bf + 2, 'paste works once there is room'); }
await page.keyboard.press('Control+z'); await bad(200); ok(await nCells() === bf, 'Ctrl+Z undoes the paste');
await page.keyboard.press('Control+y'); await bad(200); ok(await nCells() === bf + 2, 'Ctrl+Y redoes it');
await page.keyboard.press('Control+z'); await bad(100);

// ---- 4 bulk change
await page.evaluate(id => { go(id, false); }, await page.evaluate(() => boards.find(b => b.cells.some(c => c.label === 'yes')).id)); await bad(200);
await page.evaluate(() => { selIds.clear(); selectMode = true; render(); updateSelTools(); });
await cell(page, 'yes').first().click(); await cell(page, 'no').first().click(); await page.click('text=Change selected');
await page.locator('.bulk', { hasText: 'Background colour' }).locator('input[type=color]').fill('#ff0000'); await page.locator('.gdlg button', { hasText: 'Apply' }).click(); await bad(200);
ok(await page.evaluate(() => cur().cells.filter(c => c.bg === '#ff0000').length) === 2, 'change several cells at once');

// ---- 5 rows and columns
await page.evaluate(() => selIds.clear()); const r0 = await page.evaluate(() => cur().rows), c0 = await page.evaluate(() => cur().cols);
await page.click('text=Rows and columns'); await page.locator('.gdlg button', { hasText: 'Add a row after' }).click(); await bad(200);
ok(await page.evaluate(() => cur().rows) === r0 + 1, 'add a row');
await page.locator('.gdlg button', { hasText: 'Add a column before' }).click(); ok(await page.evaluate(() => cur().cols) === c0 + 1, 'add a column (cells shift)');
const x1 = await page.evaluate(() => Math.min(...cur().cells.map(c => c.x))); ok(x1 === 1, 'cells moved over to make room');
await page.selectOption('.gdlg fieldset >> nth=1 >> select', '2'); await bad(300); ok(await page.evaluate(() => cur().cw && cur().cw[cur().cols - 1] === 2), 'column width can be set');
await page.locator('.gdlg button', { hasText: 'Delete this column' }).click(); await bad(300); if (await page.locator('.gdlg.ask').count()) await page.locator('.gdlg.ask button', { hasText: 'Yes' }).click(); await bad(200);
await page.locator('.gdlg button', { hasText: 'Done' }).click();

// ---- 6 board manager
await page.click('text=📚 Boards'); const nb = await page.evaluate(() => boards.length);
await page.locator('.brow', { hasText: 'Food' }).locator('button', { hasText: 'Copy' }).click(); await page.fill('.gdlg input >> nth=-1', 'Food 2'); await page.keyboard.press('Enter'); await bad(300);
ok(await page.evaluate(() => boards.length) === nb + 1 && await page.locator('.brow', { hasText: 'Food 2' }).count() === 1, 'copy a board');
ok(await page.locator('.analysis li.warn').count() >= 1, 'analysis warns about boards nothing jumps to');
await page.locator('.brow', { hasText: 'Food 2' }).locator('button', { hasText: 'Make main' }).click(); ok(await page.evaluate(() => homeBoard().name) === 'Food 2', 'make a board the main board');
await page.locator('.brow', { hasText: 'Food 2' }).locator('button.red').click(); await bad(200); await page.locator('.gdlg.ask button', { hasText: 'Yes' }).click(); await bad(300);
ok(await page.evaluate(() => boards.length) === nb, 'delete a board (with a question)');
await page.locator('.gdlg button', { hasText: 'Done' }).click();

// ---- 7 find a word, shortcuts
await page.click('#bEdit'); await page.click('#bFind'); await page.fill('.gdlg input', 'water'); await bad(200);
ok(await page.locator('.fhit').count() >= 1, 'find a word on any board'); await page.locator('.fhit').first().click(); await bad(400);
ok(await page.locator('.cell.flash').count() === 1, 'it jumps to the board and flashes the cell');
await page.keyboard.press('F11'); await bad(200); ok(await page.evaluate(() => edit), 'F11 toggles edit mode');
await page.keyboard.press('F11');
await finish(browser, [page]);
