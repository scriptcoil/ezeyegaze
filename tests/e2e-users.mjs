// Several users on one device: separate boards, settings and language.
import { launch, open, ok, finish, cell } from './helpers.mjs';
const browser = await launch(); const page = await open(browser); const bad = ms => page.waitForTimeout(ms);
ok(await page.locator('#bUser').isVisible(), 'the user button is in the top bar');
await page.evaluate(() => { boards[1].name = 'Mom board'; saveBoards(); }); await bad(500);
await page.click('#bUser'); await page.waitForSelector('.gdlg'); ok(await page.locator('.brow').count() === 1, 'one user to start with');
await page.locator('.gdlg button', { hasText: 'Add a user' }).click(); await page.fill('.gdlg input >> nth=-2', 'Noa'); await page.locator('.gdlg').last().locator('input').nth(1).fill('🦄'); await page.locator('.gdlg').last().locator('button', { hasText: 'Save' }).click(); await bad(300);
ok(await page.locator('.brow').count() === 2, 'add a user (sample boards)');
await Promise.all([page.waitForNavigation(), page.locator('.brow', { hasText: 'Noa' }).locator('button', { hasText: 'Switch to' }).click()]); await bad(1200);
if (await page.locator('#dHelp').evaluate(d => d.open)) await page.click('#hClose');
ok(await page.locator('#bUser').textContent() === '🦄', 'switched: the button shows the new user');
ok(await page.evaluate(() => !boards.some(b => b.name === 'Mom board')), 'the new user has their own boards');
await page.evaluate(() => { boards[1].name = 'Noa board'; settings.dwell = 2222; saveBoards(); saveSettings(); }); await bad(600);
await page.click('#bUser'); await Promise.all([page.waitForNavigation(), page.locator('.brow', { hasText: 'Main user' }).locator('button', { hasText: 'Switch to' }).click()]); await bad(1200);
if (await page.locator('#dHelp').evaluate(d => d.open)) await page.click('#hClose');
ok(await page.evaluate(() => boards.some(b => b.name === 'Mom board') && !boards.some(b => b.name === 'Noa board') && settings.dwell !== 2222), 'the first user still has their own boards and settings');
// copy mode
await page.click('#bUser'); await page.locator('.gdlg button', { hasText: 'Add a user' }).click(); await page.locator('.gdlg').last().locator('input').first().fill('Copy'); await page.locator('.gdlg').last().locator('select').selectOption('copy'); await page.locator('.gdlg').last().locator('button', { hasText: 'Save' }).click(); await bad(500);
await Promise.all([page.waitForNavigation(), page.locator('.brow', { hasText: 'Copy' }).locator('button', { hasText: 'Switch to' }).click()]); await bad(1200);
if (await page.locator('#dHelp').evaluate(d => d.open)) await page.click('#hClose');
ok(await page.evaluate(() => boards.some(b => b.name === 'Mom board')), 'a user can start with a copy of the current boards');
// delete
await page.click('#bUser'); await page.locator('.brow', { hasText: 'Noa' }).locator('button.red').click(); await page.locator('.gdlg.ask button', { hasText: 'Yes' }).click(); await bad(300);
ok(await page.locator('.brow').count() === 2, 'a user can be deleted (not the current one)');
await finish(browser, [page]);
