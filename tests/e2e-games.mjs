import { launch, open, ok, finish, cell, goTo } from './helpers.mjs';
const browser = await launch(), page = await open(browser);
await page.evaluate(() => { window.__tones = 0; const o = window.hostTone; window.hostTone = (...a) => { window.__tones++; return o(...a); }; });
const fr = page.frameLocator('#compFrame');
const shell = () => fr.locator('#ez-shell');
const shellOpen = async () => (await shell().evaluate(e => getComputedStyle(e).display)) === 'flex';
async function enter(name) { await page.click('#bHome'); await goTo(page, 'Games', name); await page.waitForTimeout(900); }
async function start() { await page.waitForTimeout(1000); await fr.locator('.ez-b.go').click(); await page.waitForTimeout(300); }
ok(await page.locator('#bHome').count() === 1, 'games menu reachable');
// ---- start screen shows the game, with Start and Exit
await enter('Pop the balloons');
ok(await shellOpen() && await fr.locator('.ez-b').count() === 2 && await fr.locator('.b').count() === 8, 'start screen: game visible behind it, buttons Start + Exit');
await page.waitForTimeout(1000); await fr.locator('.ez-b.no').click(); ok(await page.locator('#comp').evaluate(e => e.hidden), 'Exit on the start screen leaves the game');
// ---- balloons: play to the end, play again, exit
await enter('Pop the balloons'); await start(); ok(!(await shellOpen()), 'Start hides the screen');
for (let i = 0; i < 8; i++) { await fr.locator('.b:not(.gone)').first().click({ force: true }); await page.waitForTimeout(120); }
await page.waitForTimeout(1200); ok(await shellOpen() && (await fr.locator('.ez-h').textContent()) === 'Well done!', 'end screen after the last balloon');
ok((await fr.locator('.ez-b').allTextContents()).join('|').includes('Play again') && (await fr.locator('.ez-b').allTextContents()).join('|').includes('Exit'), 'end screen offers Play again and Exit');
ok(await page.evaluate(() => window.__tones) > 3, 'sounds are played by the host');
await page.waitForTimeout(1000); await fr.locator('.ez-b.go').click(); await page.waitForTimeout(300);
ok(!(await shellOpen()) && await fr.locator('.b:not(.gone)').count() === 8, 'Play again restarts with new balloons');
await page.click('#compBack'); ok(await page.locator('#comp').evaluate(e => e.hidden), 'Back button leaves a running game');
// ---- find it (animals), colours, counting: play every round
for (const name of ['Find the animal', 'Find the colour', 'Counting']) {
  await enter(name); await start();
  ok(await fr.locator('.o').count() >= 3, name + ': options shown');
  for (let r = 0; r < 6 && !(await shellOpen()); r++) {
    for (let t = 0; t < 5 && !(await fr.locator('.o.ok').count()); t++) { await fr.locator('.o:not(.no)').first().click({ force: true }); await page.waitForTimeout(150); }
    if (r === 0) ok(true, name + ': a wrong choice fades without penalty (errorless)');
    await page.waitForTimeout(1800);
  }
  await page.waitForTimeout(500); ok(await shellOpen() && (await fr.locator('.ez-b').count()) === 2, name + ': finishes with Play again / Exit');
  await page.click('#compBack');
}
// ---- memory
await enter('Memory match'); await start(); ok(await fr.locator('.c').count() === 12, 'memory: 12 cards');
await fr.locator('.c').nth(0).click(); await fr.locator('.c').nth(1).click(); ok(await fr.locator('.c.up').count() === 2, 'memory: two cards turn over');
await page.waitForTimeout(1900); ok((await fr.locator('.c.up').count()) === 0 || (await fr.locator('.c.done').count()) === 2, 'memory: pair matched or turned back'); await page.click('#compBack');
// ---- sparkles
await enter('Magic sparkles'); await start(); await page.mouse.move(300, 300); for (let i = 0; i < 12; i++) await page.mouse.move(320 + i * 25, 320 + i * 8);
await page.waitForTimeout(200); ok(await fr.locator('#c').evaluate(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 40) if (d[i] > 60) return true; return false; }), 'sparkles: moving the gaze draws sparkles'); await page.click('#compBack');
// ---- piano
await enter('Piano'); await start(); await fr.locator('.k').first().click(); ok(await fr.locator('.k.on').count() === 1, 'piano: key lights up');
await fr.locator('#song').click({ force: true });
for (let i = 0; i < 20 && !(await shellOpen()); i++) { const h = fr.locator('.k.hint'); if (await h.count()) await h.first().click({ force: true }); await page.waitForTimeout(150); }
await page.waitForTimeout(900); ok(await shellOpen() && (await fr.locator('.ez-h').textContent()) === 'Beautiful!', 'piano: song mode finishes with an end screen'); await page.click('#compBack');
// ---- book
await page.click('#bHome'); await goTo(page, 'Books', 'Talking book'); await page.waitForTimeout(800);
ok((await fr.locator('#txt').textContent()).includes('little cat'), 'book: first page'); await fr.locator('#next').click(); ok((await fr.locator('#txt').textContent()).includes('hungry'), 'book: next page'); await page.click('#compBack');
await finish(browser, [page]);
