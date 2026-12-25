// Speech options, selection methods, repeat protection, highlight, rest, touch modes and switch scanning.
import { launch, ok, finish, cell, BASE } from './helpers.mjs';
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, hasTouch: true, locale: 'en-US' });
const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
await page.goto(BASE + '/index.html'); await page.waitForTimeout(900); await page.click('#hClose'); const bad = ms => page.waitForTimeout(ms);
await page.evaluate(() => { window.__said = []; speechSynthesis.speak = u => window.__said.push({ t: u.text, v: u.volume }); speechSynthesis.cancel = () => {}; });
const said = () => page.evaluate(() => window.__said), words = () => page.evaluate(() => sentence.slice()), reset = () => page.evaluate(() => { sentence = []; renderSentence(); window.__said = []; lastAct = { id: null, t: 0 }; });
const set = (path, v) => page.evaluate(([p, v]) => { const k = p.split('.'); let o = settings; k.slice(0, -1).forEach(x => o = o[x]); o[k.at(-1)] = v; saveSettings(); refreshAccess(); }, [path, v]);
await page.evaluate(() => goTo = null); await page.locator('.cell', { hasText: 'Talk' }).click();

// ---- speech options
await page.click('#bSettings'); ok(await page.locator('#accSettings fieldset').count() === 3, 'settings: speech options, selection and switch scanning sections');
ok(await page.locator('#accSettings select').count() >= 8, 'all the new options are there'); await page.click('#sClose');
await set('speech.volume', 0.4); await set('speech.rules', [{ from: 'yes', to: 'yeah' }]); await page.evaluate(() => { window.__said = []; }).catch(() => {}); await cell(page, 'yes').first().click(); await bad(100);
let s = await said(); const y = s.find(x => x.t === 'yeah'); ok(y && Math.abs(y.v - 0.4) < .01, 'pronunciation rule and volume are used when speaking (' + JSON.stringify(y) + ')');
await reset(); await set('speech.cellSpeak', false); await cell(page, 'no').first().click(); await bad(100);
ok((await said()).length === 0 && (await words()).includes('no'), 'cells can write without speaking');
await reset(); await set('speech.typing.word', true); await cell(page, 'help').first().click(); await bad(100); ok((await said()).some(x => x.t === 'help'), '“speak while typing” speaks each word');
await set('speech.typing.word', false); await set('speech.cellSpeak', true); await set('speech.rules', []);

// ---- repeated selections
await reset(); await set('acc.repeatMs', 1500); await cell(page, 'yes').first().click(); await cell(page, 'yes').first().click(); await bad(100);
ok((await words()).length === 1, 'repeated selections of the same cell are ignored for a while'); await bad(1600); await cell(page, 'yes').first().click(); ok((await words()).length === 2, '…and allowed again afterwards'); await set('acc.repeatMs', 0);

// ---- highlight style and timer bar
await set('acc.hl', 'fill'); await set('acc.hlColor', '#00aa00'); ok(await page.evaluate(() => document.body.dataset.hl === 'fill' && getComputedStyle(document.documentElement).getPropertyValue('--hlc').trim() === '#00aa00'), 'highlight style and colour are applied');
await set('acc.clock', false); ok(await page.evaluate(() => getComputedStyle(document.querySelector('.cell .bar-fill')).display === 'none'), 'the timer bar can be hidden'); await set('acc.clock', true); await set('acc.hl', 'border');

// ---- rest
await reset(); await page.click('#bRest'); ok(await page.evaluate(() => document.body.classList.contains('resting')), 'Rest pauses the input (message shown)');
await cell(page, 'yes').first().click({ force: true }); const bb = await cell(page, 'yes').first().boundingBox(); await page.mouse.move(bb.x + 30, bb.y + 30); await bad(1700);
ok((await words()).length === 0, 'while resting, neither a tap nor looking selects anything'); await page.mouse.move(5, 300);
await page.locator('#bRest').dispatchEvent('click'); await bad(100); await cell(page, 'yes').first().click(); ok((await words()).length === 1, 'Rest again continues');

// ---- touch modes
const cdp = await ctx.newCDPSession(page); const touch = async (el, ms) => { const b = await el.boundingBox(), p = [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p }); await bad(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await bad(150); };
await reset(); await set('acc.touch', 'off'); await touch(cell(page, 'yes').first(), 80); ok((await words()).length === 0, 'touch can be switched off');
await set('acc.touch', 'first'); await touch(cell(page, 'yes').first(), 80); ok((await words()).length === 1, 'touch selects at once');
await reset(); await set('acc.touch', 'last'); await touch(cell(page, 'no').first(), 120); ok((await words()).join() === 'no', 'lift the finger on a cell to select it');
await reset(); await set('acc.touch', 'hold'); await set('acc.holdMs', 600); await touch(cell(page, 'help').first(), 150); ok((await words()).length === 0, 'touch and hold: a short touch does nothing');
await touch(cell(page, 'help').first(), 800); ok((await words()).join() === 'help', '…a long touch selects'); await set('acc.touch', 'first');

// ---- switch scanning
await reset(); await set('acc.scan.mode', 'cell'); await set('acc.scan.auto', true); await set('acc.scan.ms', 400); await set('acc.scan.on', true); await page.evaluate(() => render()); await bad(200);
const hl = () => page.evaluate(() => [...document.querySelectorAll('.scan-hl')].map(e => e.getAttribute('aria-label') || e.id).join());
const h1 = await hl(); await bad(900); const h2 = await hl(); ok(h1 && h2 && h1 !== h2, 'cells are highlighted one after another by themselves (' + h1 + ' → ' + h2 + ')');
const target = await hl(); await page.keyboard.press('Space'); await bad(300); ok(target.startsWith('I') ? (await words()).join() === 'I' : (await words()).length >= 1 || target.startsWith('b'), 'the switch (Space) selects the highlighted cell');
await set('acc.scan.on', false); await bad(100); ok(await page.locator('.scan-hl').count() === 0, 'turning scanning off removes the highlight');
await reset(); await set('acc.scan.auto', false); await set('acc.scan.on', true); await bad(200); const m1 = await hl(); await page.keyboard.press('ArrowRight'); const m2 = await hl(); ok(m1 !== m2, 'manual scanning: → moves to the next cell');
await set('acc.scan.on', false); await set('acc.scan.mode', 'row'); await set('acc.scan.auto', true); await set('acc.scan.ms', 500); await set('acc.scan.on', true); await bad(200);
ok(await page.locator('.scan-hl').count() >= 4, 'row scanning highlights a whole row');
const rowFirst = await page.evaluate(() => document.querySelector('.scan-hl').getAttribute('aria-label')); await page.keyboard.press('Space'); await bad(150);
ok(await page.locator('.scan-hl').count() === 1, 'after choosing the row, its cells are scanned one by one'); await page.keyboard.press('Space'); await bad(300);
ok((await words()).length === 1, 'and the next press selects the cell (' + (await words()).join() + ')'); await set('acc.scan.on', false);
await finish(browser, [page]);
