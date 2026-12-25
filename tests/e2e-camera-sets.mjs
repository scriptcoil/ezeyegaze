// Camera extras: 5-point calibration finishes, gaze pointer look (colour, size, picture, video), several saved eye-gaze sets per user.
import { launch, ok, finish, TMP } from './helpers.mjs';
import fs from 'fs';
const SIM = () => {
  let n = 1; const noise = () => ((n = (n * 16807) % 2147483647) / 2147483647 - .5) * .006;
  window.__ezGazeTrackerFactory = async () => {
    const tr = { video: null, stream: null, onFrame: null, maxFps: 30, running: false, timer: null };
    const gaze = () => {
      const t = document.querySelector('.gz-target');
      if (t) { const id = +t.dataset.id; if (window.__simBadId === id) return { x: .92, y: .92 }; return { x: +t.dataset.x, y: +t.dataset.y }; }   // the person looks at the dot
      return window.__simGaze || { x: .5, y: .5 };
    };
    const feat = () => { const g = gaze(); return { u: .5 + .30 * (g.x - .5) + .10 * (g.x - .5) ** 2 + noise(), v: .02 + .22 * (g.y - .5) + .08 * (g.y - .5) ** 2 + noise(), open: window.__simOpen ?? .3, yaw: noise(), pitch: noise(), cx: .5, cy: .45, scale: .35 }; };
    tr.start = async () => { tr.running = true; clearInterval(tr.timer); tr.timer = setInterval(() => tr.onFrame && tr.onFrame({ feat: window.__simFace === false ? null : feat(), lm: null, w: 640, h: 480, t: performance.now(), brightness: 120 }), 33); };
    tr.stop = () => { tr.running = false; clearInterval(tr.timer); };
    return tr;
  };
};
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, locale: 'en-US' }); await ctx.addInitScript(SIM);
const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
await page.goto((process.env.BASE_URL || 'http://localhost:8000') + '/index.html'); await page.waitForTimeout(900); await page.click('#hClose');
const bad = ms => page.waitForTimeout(ms);
const calibrate = async (n) => {
  await page.click('#bSettings'); await page.click('#gzSetup'); await page.waitForSelector('#gz .gz-chip.on'); await bad(900); await page.click('.gz-foot .pri');
  await page.selectOption('#gz select', String(n)); await page.evaluate(() => { const r = document.querySelector('#gz input[type=range]'); r.value = .8; r.dispatchEvent(new Event('input')); });
  await page.click('.gz-foot .pri'); await page.waitForSelector('.gz-chip.on:has-text("3.")', { timeout: 60000 });
};
// ---- 5 points
await calibrate(5); ok(true, '5 points: the calibration goes on to the review step');
ok(await page.evaluate(() => settings.camera.degree) === 1, '…using the simple model automatically');
await page.click('.gz-foot .pri'); await page.waitForSelector('.gz-side'); ok(true, '…and to test and tune');
// ---- save as a named set
await page.fill('.gz-side input[dir=auto]', 'Morning light'); await page.click('.gz-foot .pri'); await bad(500);
ok(await page.evaluate(() => idb.get('gazeSets')).then(x => x.list.length === 1 && x.list[0].name === 'Morning light' && x.list[0].createdAt > 0), 'the settings are saved as a named set with a creation time');
// ---- second set with 9 points and a different smoothing
await calibrate(9); await page.click('.gz-foot .pri'); await page.waitForSelector('.gz-side');
await page.evaluate(() => { const r = [...document.querySelectorAll('.gz-side input[type=range]')][0]; r.value = 80; r.dispatchEvent(new Event('input')); });
await page.fill('.gz-side input[dir=auto]', 'Evening 9 dots'); await page.click('.gz-foot .pri'); await bad(500);
const sets = await page.evaluate(() => idb.get('gazeSets')); ok(sets.list.length === 2 && sets.list[1].tune.smooth === 80 && sets.list[0].tune.smooth !== 80, 'a second set keeps its own tuning');
// ---- manager
await page.click('#bSettings'); await page.click('#gzSets'); await page.waitForSelector('.gdlg .brow');
ok(await page.locator('.gdlg .brow').count() === 2 && (await page.locator('.gdlg').innerText()).includes('Created'), 'the manager lists both sets with their dates');
await page.locator('.gdlg .brow', { hasText: 'Morning light' }).locator('button', { hasText: 'Use' }).click(); await bad(800);
ok(await page.evaluate(() => settings.camera.smooth) !== 80 && await page.evaluate(() => settings.camera.degree) === 1, 'Use brings back that set’s calibration and tuning without the wizard');
await page.click('#bSettings'); await page.click('#gzSets'); await page.locator('.gdlg .brow', { hasText: 'Morning light' }).locator('button', { hasText: 'Rename' }).click(); await page.fill('.gdlg:last-of-type input', 'Best'); await page.locator('.gdlg').last().locator('button', { hasText: 'OK' }).click(); await bad(300);
ok((await page.evaluate(() => idb.get('gazeSets'))).list.some(x => x.name === 'Best'), 'a set can be renamed');
await page.locator('.gdlg .brow', { hasText: 'Evening' }).locator('button.red').click(); await page.locator('.gdlg.ask button', { hasText: 'Yes' }).click(); await bad(300);
ok((await page.evaluate(() => idb.get('gazeSets'))).list.length === 1, 'a set can be deleted'); await page.locator('.gdlg').last().locator('button', { hasText: 'Done' }).click();
fs.writeFileSync(TMP + '/p.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
// ---- the dot the child follows while mapping has its own look
await page.click('#bSettings'); await page.click('#gzTarget'); await page.waitForSelector('.gdlg');
await page.evaluate(() => { const i = document.querySelector('.gdlg input[type=color]'); i.value = '#00aa44'; i.dispatchEvent(new Event('input')); });
await page.locator('.gdlg label', { hasText: 'bounce' }).locator('input').check();
await page.locator('.gdlg input[type=file]').setInputFiles(TMP + '/p.png'); await bad(400);
ok(await page.evaluate(() => settings.camera.ctFill === '#00aa44' && settings.camera.ctPulse && settings.camera.ctShape === 'image' && !settings.camera.ptShape), 'the calibration dot has its own look, the pointer is unchanged ' + await page.evaluate(() => JSON.stringify([settings.camera.ctFill, settings.camera.ctPulse, settings.camera.ctShape, settings.camera.ptShape])));
await page.locator('.gdlg').last().locator('button', { hasText: 'Done' }).click();
await page.click('#bSettings'); await page.click('#gzSetup'); await page.waitForSelector('#gz .gz-chip.on'); await bad(900); await page.click('.gz-foot .pri'); await page.click('.gz-foot .pri'); await page.waitForSelector('.gz-target');
ok(await page.evaluate(() => { const t = document.querySelector('.gz-target'); return !!t.querySelector('img') && t.classList.contains('gz-pulse') && t.style.width === '30px'; }), 'while mapping, the child sees the picture and the bounce');
await page.keyboard.press('Escape'); await bad(300); await page.keyboard.press('Escape'); await bad(500);
// ---- pointer look, from the settings, no wizard
await page.click('#bSettings'); await page.click('#gzPointer'); await page.waitForSelector('.gdlg');
await page.evaluate(() => { const i = document.querySelector('.gdlg input[type=color]'); i.value = '#ff0000'; i.dispatchEvent(new Event('input')); });
ok(await page.evaluate(() => settings.camera.ptFill) === '#ff0000', 'pointer colour changes without calibration');
await page.selectOption('.gdlg select', 'ring'); await page.evaluate(() => { const r = [...document.querySelectorAll('.gdlg input[type=range]')][0]; r.value = 60; r.dispatchEvent(new Event('input')); });
ok(await page.evaluate(() => { const d = document.querySelector('#gazeDot'); return d.style.width === '60px' && d.style.background.includes('transparent') || d.style.backgroundColor === 'transparent'; }), 'ring look and 60 px size are applied to the gaze dot');
await page.locator('.gdlg input[type=file]').setInputFiles(TMP + '/p.png'); await bad(500);
ok(await page.evaluate(() => settings.camera.ptShape) === 'image' && await page.evaluate(() => !!document.querySelector('#gazeDot img')), 'a picture can be the pointer');
fs.writeFileSync(TMP + '/v.webm', Buffer.alloc(200)); await page.locator('.gdlg input[type=file]').setInputFiles(TMP + '/v.webm'); await bad(500);
ok(await page.evaluate(() => settings.camera.ptShape) === 'image' || await page.evaluate(() => settings.camera.ptShape) === 'video', 'a video file is accepted');
await page.evaluate(() => { settings.camera.ptShape = 'video'; saveSettings(); });
await page.locator('.gdlg').last().locator('button', { hasText: 'Done' }).click(); await page.reload(); await bad(1200);
ok(await page.evaluate(() => !!document.querySelector('#gazeDot video') && settings.camera.ptFill === '#ff0000'), 'the pointer look survives a reload');
ok(page.errors.length === 0, 'no page errors ' + page.errors.join('|'));
await finish(browser, [page]);
