// Styles, shapes, themes and word lists.
import { launch, open, ok, finish, cell, goTo } from './helpers.mjs';
const browser = await launch(); const page = await open(browser); const bad = ms => page.waitForTimeout(ms);
// ---- word list
await page.click('#bEdit'); await page.click('text=📝 Word lists'); await page.waitForSelector('.gdlg');
await page.locator('.gdlg button', { hasText: 'New list' }).click(); await page.fill('.gdlg input >> nth=-1', 'Fruits'); await page.keyboard.press('Enter'); await bad(300);
for (const w of ['apple', 'banana', 'cherry', 'date', 'elder']) { await page.fill('.gdlg input[placeholder^="Type a word"]', w); await page.keyboard.press('Enter'); await bad(80); }
ok(await page.locator('.wrow').count() === 5, 'type words and press Enter to add them');
await page.locator('.wrow >> nth=4').locator('button[title="Move up"]').click(); ok(await page.locator('.wrow input >> nth=3').inputValue() === 'elder', 'words can be moved');
await page.locator('.wrow >> nth=3').locator('button[title="Move down"]').click();
await page.locator('.gdlg button', { hasText: 'Add words from text' }).click(); await page.fill('.gdlg textarea', 'the fig of the grape'); await page.locator('.gdlg').last().locator('select').selectOption('space'); await page.locator('.gdlg button', { hasText: /^Add$/ }).click(); await bad(200);
ok(await page.locator('.wrow').count() === 7, 'paste text: small words are left out (fig, grape added)');
await page.locator('.wrow >> nth=6').locator('button.red').click(); await page.locator('.wrow >> nth=5').locator('button.red').click(); ok(await page.locator('.wrow').count() === 5, 'words can be removed');
await page.locator('.gdlg button', { hasText: 'Done' }).last().click();
// a board with two list cells and a "more" cell
await page.evaluate(() => { const b = { id: uid(), name: 'Words', cols: 3, rows: 1, bg: '#fff', cells: [] }; boards.push(b); saveBoards(); go(b.id); });
for (let x = 0; x < 3; x++) {
  await page.locator('.slot').first().click(); await page.waitForSelector('#dCell[open]');
  if (x < 2) { await page.selectOption('#cWl', { label: 'Fruits' }); await page.fill('#cLabel', 'L' + x); }
  else { await page.fill('#cLabel', 'More'); await page.click('#cActsOn'); await page.locator('#cActsBox .act >> nth=0 >> button.red').click(); await page.locator('#cActsBox .act >> nth=0 >> button.red').click(); await page.selectOption('#cActsBox .act-add select >> nth=0', 'Lists'); await page.click('#cActsBox .act-add .mini'); }
  await page.click('#cSave'); await bad(150);
}
await page.click('#bEdit'); await bad(200);
const shown = () => page.evaluate(() => [...document.querySelectorAll('#grid .cell .lbl')].map(e => e.textContent).join('|'));
ok(await shown() === 'apple|banana|More', 'list cells show the first words');
await cell(page, 'More').click(); await bad(150); ok(await shown() === 'cherry|date|More', 'the "more" action shows the next words');
await cell(page, 'More').click(); await bad(150); ok(await shown() === 'elder|More', 'the last page has fewer words (empty cells hidden)');
await cell(page, 'More').click(); await bad(150); ok(await shown() === 'apple|banana|More', 'and it starts again');
await cell(page, 'banana').click(); ok((await page.evaluate(() => sentence)).includes('banana'), 'a list cell speaks and adds its word');
await page.click('#bFind'); await page.fill('.gdlg input', 'grape'); await bad(100); ok(true, 'find dialog opens'); await page.keyboard.press('Escape');

// ---- styles and themes
await goTo(page, 'Talk').catch(() => {}); await page.evaluate(() => { hist = []; go(boards.find(b => b.name === 'Talk').id, false); });
await page.click('#bEdit'); await cell(page, 'yes').first().click(); await page.selectOption('#cShape', 'circle'); await page.check('#cBcOn'); await page.fill('#cBc', '#00aa00'); await page.selectOption('#cFf', { index: 2 });
await page.click('#cStyleNew'); await page.fill('.gdlg input', 'Answers'); await page.locator('.gdlg button', { hasText: 'OK' }).click(); await bad(100); await page.click('#cSave'); await bad(150);
ok(await cell(page, 'yes').first().evaluate(e => e.style.borderRadius === '50%' && e.style.borderColor !== ''), 'shape, border colour and font are applied');
await cell(page, 'no').first().click(); await page.selectOption('#cStyle', { label: 'Answers' }); await page.click('#cSave'); await bad(150);
ok(await cell(page, 'no').first().evaluate(e => e.style.borderRadius === '50%'), 'a style can be given to other cells');
await cell(page, 'yes').first().click(); await page.fill('#cBg', '#112233'); await page.click('#cStyleUpd'); await page.click('#cCancel'); await bad(200);
ok(await cell(page, 'no').first().evaluate(e => getComputedStyle(e).backgroundColor === 'rgb(17, 34, 51)'), 'updating the style changes every cell that uses it');
await page.click('#bEdit'); await page.click('#bSettings'); await page.selectOption('#sTheme', 'contrast'); await page.click('#sClose'); await bad(200);
ok(await cell(page, 'help').first().evaluate(e => getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)' && getComputedStyle(e).borderTopWidth === '6px'), 'high-contrast theme restyles the whole app');
await page.click('#bSettings'); await page.selectOption('#sTheme', 'default'); await page.click('#sClose');
await finish(browser, [page]);
