// Pictures (camera photo, crop, draw/edit, paste) and the sound bank. Uses Chromium's fake camera and microphone.
import { chromium } from 'playwright-core';
import fs from 'fs';
import { BASE, ok, TMP, cell } from './helpers.mjs';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 }, permissions: ['camera', 'microphone'] });
const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
await page.goto(BASE + '/index.html'); await page.waitForTimeout(900); await page.click('#hClose'); const bad = ms => page.waitForTimeout(ms);
await page.locator('.cell', { hasText: 'Talk' }).click(); await page.click('#bEdit'); await cell(page, 'yes').first().click();
const imgSize = () => page.evaluate(() => tmpCell.image ? new Promise(r => { const i = new Image(); i.onload = () => r([i.width, i.height]); i.src = tmpCell.image; }) : null);
for (const id of ['cPhoto', 'cShot', 'cCrop', 'cPaint', 'cSkin']) ok(await page.locator('#' + id).count() === 1, 'cell editor has ' + id);
// photo
await page.click('#cPhoto'); await bad(1200); await page.locator('.gdlg button', { hasText: 'Take the picture' }).click(); await bad(500);
const p1 = await imgSize(); ok(p1 && p1[0] > 100, 'take a photo with the camera (' + p1 + ')');
// crop
await page.click('#cCrop'); await page.waitForSelector('.gdlg canvas'); await bad(300); const cb = await page.locator('.gdlg canvas').boundingBox();
await page.mouse.move(cb.x + cb.width * .25, cb.y + cb.height * .25); await page.mouse.down(); await page.mouse.move(cb.x + cb.width * .75, cb.y + cb.height * .6, { steps: 4 }); await page.mouse.up();
await page.locator('.gdlg button', { hasText: 'Use it' }).click(); await bad(400); const p2 = await imgSize(); ok(p2 && p2[0] < p1[0] * .7 && p2[1] < p1[1] * .6, 'crop keeps only the chosen rectangle (' + p1 + ' → ' + p2 + ')');
// paint: draw, fill, erase, add a picture file, use
fs.writeFileSync(TMP + '/dot.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64'));
await page.click('#cPaint'); await page.waitForSelector('.gdlg canvas'); await bad(300);
const pc = page.locator('.gdlg canvas'); const pb = await pc.boundingBox();
await page.locator('.gdlg button', { hasText: 'Rectangle' }).click(); await page.mouse.move(pb.x + 100, pb.y + 100); await page.mouse.down(); await page.mouse.move(pb.x + 300, pb.y + 300, { steps: 5 }); await page.mouse.up();
await page.locator('.gdlg button', { hasText: 'Fill colour' }).click(); await page.mouse.click(pb.x + 200, pb.y + 200);
const px = (x, y) => page.evaluate(([x, y]) => { const c = document.querySelector('.gdlg canvas'), d = c.getContext('2d').getImageData(x, y, 1, 1).data; return [...d]; }, [x, y]);
const centre = await px(200, 200); ok(centre[3] === 255 && centre[0] > 150 && centre[1] < 100, 'draw a shape and fill it with a colour (' + centre + ')');
await page.locator('.gdlg button', { hasText: 'Erase' }).click(); await page.mouse.move(pb.x + 150, pb.y + 200); await page.mouse.down(); await page.mouse.move(pb.x + 250, pb.y + 200, { steps: 5 }); await page.mouse.up();
ok((await px(200, 200))[3] === 0, 'the eraser makes it transparent again');
await page.locator('.gdlg input[type=file]').last().setInputFiles(TMP + '/dot.png'); await bad(500); ok(await page.locator('.gdlg .hint', { hasText: 'Drag the picture' }).isVisible(), 'a second picture can be added, moved and sized');
await page.locator('.gdlg button', { hasText: 'Place it here' }).click(); await page.locator('.gdlg button', { hasText: 'Undo' }).click();
await page.locator('.gdlg button', { hasText: 'Use this picture' }).click(); await bad(300); const p3 = await imgSize(); ok(p3 && p3[0] === 480 && p3[1] === 480, 'the edited picture is used for the cell');
await page.click('#cSave'); await bad(200); ok(await cell(page, 'yes').first().locator('img').count() === 1, 'and shown in the cell');
// skin tone
await cell(page, 'yes').first().click(); await page.selectOption('#cSkin', 'black'); ok(await page.evaluate(() => settings.skin === 'black' && symUrl(1).includes('skin=black')), 'skin tone changes the symbol address'); await page.selectOption('#cSkin', ''); await page.click('#cCancel');
// paste an image into the editor
await cell(page, 'no').first().click(); await page.evaluate(async () => { const b = await (await fetch(document.querySelector('.cell img').src)).blob(); const dt = new DataTransfer(); dt.items.add(new File([b], 'a.png', { type: 'image/png' })); document.querySelector('#dCell').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
await bad(500); ok(await imgSize() !== null, 'paste a picture into the editor (Ctrl+V)'); await page.click('#cCancel');

// ---- sound bank
await page.click('#bEdit'); await page.click('#bSettings'); await page.click('#sSounds'); await page.waitForSelector('.gdlg');
await page.locator('.gdlg button', { hasText: 'Record a sound' }).click(); await bad(900); await page.locator('.gdlg button', { hasText: 'Stop' }).click(); await bad(700);
ok(await page.evaluate(() => meta.recs.length) === 1, 'record a sound into the bank');
const wav = Buffer.alloc(44 + 8000); wav.write('RIFF', 0); wav.writeUInt32LE(36 + 8000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(8000, 40); fs.writeFileSync(TMP + '/beep.wav', wav);
await page.locator('.gdlg input[type=file]').setInputFiles(TMP + '/beep.wav'); await bad(500); ok(await page.evaluate(() => meta.recs.length) === 2 && await page.locator('.gdlg .wrow input').nth(1).inputValue() === 'beep', 'add a sound file');
await page.locator('.gdlg .wrow input').first().fill('Mom says hi'); await page.locator('.gdlg .wrow input').first().dispatchEvent('change');
await page.locator('.gdlg button', { hasText: 'Record many' }).click(); await page.fill('.gdlg textarea', 'water\nbread'); await page.locator('.gdlg button', { hasText: /^Start$/ }).click(); await bad(300);
for (let i = 0; i < 2; i++) { await page.locator('.gdlg button', { hasText: /^⏺ Record$/ }).click(); await bad(700); await page.locator('.gdlg button', { hasText: 'Stop' }).first().click(); await bad(600); await page.locator('.gdlg button', { hasText: 'Save and next' }).click(); await bad(300); }
ok(await page.evaluate(() => meta.recs.map(r => r.name).join()) === 'Mom says hi,beep,water,bread', 'record many words one after another (voice bank)');
await page.locator('.gdlg button', { hasText: 'Done' }).click();
// use a bank sound in a cell
await page.evaluate(() => { window.__played = []; const o = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__played.push(this.src.slice(0, 20)); return Promise.resolve(); }; });
await page.click('#bEdit'); await cell(page, 'yes').first().click(); await page.selectOption('#cRecBank', { label: 'water' }); await page.click('#cSave'); await bad(200); await page.click('#bEdit'); await page.evaluate(() => window.__played = []);
await cell(page, 'yes').first().click(); await bad(300); ok(await page.evaluate(() => window.__played.length) === 1 && await page.evaluate(() => window.__played[0].startsWith('data:audio')), 'a cell can play a sound from the bank instead of the voice');
if (page.errors.length) { console.log('FAIL page errors: ' + page.errors.join(' | ')); process.exitCode = 1; }
await browser.close();
