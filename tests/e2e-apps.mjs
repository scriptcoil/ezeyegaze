// Keyboards with word prediction, writing area types, message bar, ready-made boards, exporting boards without personal information.
import { launch, open, ok, finish, cell, TMP } from './helpers.mjs';
import fs from 'fs';
const browser = await launch(); const page = await open(browser); const bad = ms => page.waitForTimeout(ms);
const sent = () => page.evaluate(() => sentence.join(' ')), preds = () => page.evaluate(() => [...document.querySelectorAll('#suggest button')].map(b => b.textContent));
await page.click('#bSettings'); await page.click('#sTemplates'); await page.waitForSelector('.gdlg');
await page.locator('.gdlg button', { hasText: 'Keyboard (Hebrew)' }).click(); await bad(300);
ok(await page.evaluate(() => cur().name) === 'Keyboard (Hebrew)' && await page.evaluate(() => cur().cells.length) > 35, 'ready-made Hebrew keyboard board is added');
for (const ch of 'של') await cell(page, ch).first().click({ timeout: 3000 }).catch(async () => { await page.locator('.cell .lbl', { hasText: new RegExp('^' + ch + '$') }).first().click(); });
ok(await sent() === 'של', 'letter keys write letters into one word');
const p1 = await preds(); ok(p1.includes('שלום') && p1.length >= 2, 'word predictions appear while writing (' + p1.slice(0, 4) + ')');
await page.locator('#suggest button', { hasText: 'שלום' }).click(); ok(await sent() === 'שלום' && (await preds()).length === 0, 'choosing a prediction completes the word');
await page.locator('.cell .lbl', { hasText: 'Space' }).first().click(); await page.locator('.cell .lbl', { hasText: /^ה$/ }).first().click(); await page.locator('.cell .lbl', { hasText: /^י$/ }).first().click(); ok(await sent() === 'שלום הי', 'space starts a new word');
await page.click('#bDel'); ok(await sent() === 'שלום ה', 'delete removes the last letter'); await page.click('#bDel'); await page.click('#bDel'); ok(await sent() === 'שלום' || await sent() === '', 'and then whole words');
await page.evaluate(() => { sentence = []; sentenceOpen = false; renderSentence(); });
// learning
await page.evaluate(() => { settings.freq = { zebra: 5 }; });
await page.locator('.cell .lbl', { hasText: /^‎?ב$/ }).first().click().catch(() => {}); await page.evaluate(() => { sentence = []; sentenceOpen = false; });
await page.evaluate(() => addText('z', true)); ok((await preds())[0] === 'zebra', 'words I use are learned and suggested first');
await page.evaluate(() => { settings.freq = {}; sentence = []; sentenceOpen = false; renderSentence(); });
// english keyboard
await page.click('#bSettings'); await page.click('#sTemplates'); await page.locator('.gdlg button', { hasText: 'Keyboard (English)' }).click(); await bad(300);
for (const ch of 'he') await page.locator('.cell .lbl', { hasText: new RegExp('^' + ch + '$') }).first().click(); const p2 = await preds(); ok(p2.includes('help') || p2.includes('hello'), 'English predictions (' + p2.slice(0, 4) + ')');
// type dialog and bar pictures
await page.click('#bType'); await page.fill('.gdlg textarea', 'I want juice'); await page.locator('.gdlg button', { hasText: 'OK' }).click(); ok(await sent() === 'I want juice', 'the message can be typed with a real keyboard');
// writing area types
await page.evaluate(() => { window.__link = null; window.openLink = o => { window.__link = o; }; });
ok(await page.locator('#bSend').isHidden(), 'no send button while the bar just talks');
await page.evaluate(() => { cur().writeType = 'sms'; cur().writeTo = '+972 50-123-4567'; saveBoards(); render(); }); ok(await page.locator('#bSend').isVisible(), 'a text-message board shows a Send button');
await page.click('#bSend'); ok(await page.evaluate(() => window.__link.url) === 'sms:+972501234567?body=I%20want%20juice', 'Send opens a text message to the number (' + await page.evaluate(() => window.__link.url) + ')');
await page.evaluate(() => { cur().writeType = 'email'; cur().writeTo = 'mom@example.com'; }); await page.click('#bSend'); ok(await page.evaluate(() => window.__link.url.startsWith('mailto:mom@example.com?body=')), 'e-mail boards write an e-mail');
await page.evaluate(() => { cur().writeType = 'search'; }); await page.click('#bSend'); ok(await page.evaluate(() => /duckduckgo\.com\/\?q=I%20want%20juice/.test(window.__link.url)), 'search boards search the web');
await page.evaluate(() => { cur().writeType = undefined; settings.barSymbols = true; boards.push({ id: 'x', name: 'x', cols: 1, rows: 1, cells: [{ id: 'c', label: 'juice', x: 0, y: 0, w: 1, h: 1, image: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }] }); renderSentence(); });
ok(await page.locator('#words img').count() === 1, 'pictures can be shown above the words in the bar'); await page.evaluate(() => { settings.barSymbols = false; boards.pop(); });
// core words
await page.evaluate(() => { const n = boards.length; window.__n = n; }); await page.click('#bSettings'); await page.click('#sTemplates'); await page.locator('.gdlg button', { hasText: 'Core words (English)' }).click(); await bad(300);
ok(await page.evaluate(() => boards.length - window.__n) === 4 && await page.locator('.cell', { hasText: 'Feelings' }).count() === 1, 'core-words set: a core board and 3 topic boards');
await page.locator('.cell', { hasText: 'Feelings' }).click(); await bad(200); ok(await page.evaluate(() => cur().name) === 'Feelings', 'topic cells open the topic board');
await page.locator('.cell', { hasText: 'Core' }).click(); await bad(200); ok(await page.evaluate(() => cur().name) === 'Core words', '…and a Core cell comes back');
// share-safe export
await page.evaluate(() => { const b = boards.find(b => b.name === 'Calls'); }); 
await page.click('#bEdit'); await page.click('#bExpBoard'); await page.waitForSelector('.gdlg');
await page.evaluate(() => { const c = cur().cells[0]; c.url = 'tel:+972501234567'; c.audio = 'data:audio/webm;base64,AAAA'; meta.recs.push({ id: 'r1', name: 'x', data: 'data:audio/webm;base64,AAAA' }); });
await page.locator('.gdlg label', { hasText: 'Remove personal information' }).locator('input').check();
const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.gdlg button', { hasText: /^Save$/ }).click()]);
await dl.saveAs(TMP + '/safe.json'); const safe = JSON.parse(fs.readFileSync(TMP + '/safe.json'));
ok(!JSON.stringify(safe).includes('tel:+972') && !JSON.stringify(safe).includes('AAAA') && safe.version === 4, 'the shared file has no phone numbers or recordings');
await finish(browser, [page]);
