import { launch, open, ok, finish, cell, goTo, TMP } from './helpers.mjs';
import fs from 'fs';
const browser = await launch();
// ---- Hebrew browser: RTL + Hebrew starter boards
const he = await open(browser, { locale: 'he-IL' });
ok(await he.evaluate(() => document.documentElement.dir) === 'rtl' && (await he.textContent('#title')) === 'תפריט', 'Hebrew browser → right-to-left Hebrew menu');
await goTo(he, 'לדבר'); ok((await he.locator('.cell').first().innerText()).includes('אני'), 'Hebrew starter words');
await he.evaluate(() => { window.heEngine = async () => ({ speak: async () => {}, stop() {} }); });   // no 100 MB download in a test
await he.click('#bHome'); await goTo(he, 'שיחות'); await cell(he, 'אמא').click(); ok((await he.textContent('#toast')).includes('מספר טלפון'), 'Hebrew messages');
// every string that has a Hebrew translation must actually be translated in the DOM
await he.click('#bSettings'); await he.waitForTimeout(300);
const bad = await he.evaluate(async () => {
  const tpl = await (await fetch('locales/template.json')).json(), t = await (await fetch('locales/he.json')).json(), out = [];
  const skip = '#grid,#words,#suggest,#title,#storeList,#boardSel,#snapList,#compTitle,#sUi,#sVoice,#cLink,#cCompName,script,style,[data-i18n-html]';
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { if (n.parentElement.closest(skip)) continue; const s = n.nodeValue.trim(); if (s in tpl && t[s] && t[s] !== s) out.push(s); }
  document.querySelectorAll('[data-i18n-html]').forEach(el => { const s = el.innerHTML.trim().replace(/\s+/g, ' '); if (s in tpl && t[s] !== s) out.push(s.slice(0, 50)); });
  return out;
});
ok(bad.length === 0, 'no untranslated UI text in Hebrew' + (bad.length ? ': ' + JSON.stringify(bad) : ''));
await he.click('#sClose');
// ---- language list, switching, persistence
const page = await open(browser);
await page.click('#bSettings'); ok((await page.locator('#sUi option').allTextContents()).join() === 'English,עברית', 'language list comes from locales/index.json');
await page.selectOption('#sUi', 'he'); await page.waitForTimeout(400); ok(await page.evaluate(() => document.documentElement.dir) === 'rtl', 'switching to Hebrew mirrors the layout');
await page.click('#sClose'); await page.reload(); await page.waitForTimeout(800); ok(await page.evaluate(() => document.documentElement.lang) === 'he', 'language choice persists');
await page.click('#bSettings'); await page.selectOption('#sUi', 'en'); await page.waitForTimeout(300); ok((await page.textContent('#bEdit')).includes('Edit'), 'and back to English'); 
// ---- add a language from a file
await page.click('#bLang'); await page.fill('#lName', 'Français'); await page.fill('#lCode', 'fr'); await page.selectOption('#lDir', 'ltr');
const f = TMP + '/fr.json'; fs.writeFileSync(f, JSON.stringify({ '✏️ Edit': '✏️ Éditer', 'Start': 'Démarrer' }));
const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#lImport')]); await fc.setFiles(f); await page.waitForTimeout(600);
ok((await page.textContent('#bEdit')) === '✏️ Éditer' && (await page.locator('#sUi option').allTextContents()).includes('Français'), 'a language imported from a file works');
await page.click('#lClose'); await page.click('#sClose'); await page.reload(); await page.waitForTimeout(800); ok((await page.textContent('#bEdit')) === '✏️ Éditer', 'added language persists after reload');
// ---- add a language with AI (network mocked)
await page.click('#bSettings'); await page.fill('#aKey', 'test-key');
await page.route('https://api.anthropic.com/v1/messages', async route => {
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: h });
  const keys = JSON.parse(JSON.parse(route.request().postData()).messages[0].content);
  await route.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(Object.fromEntries(keys.map(k => [k, 'ES ' + k]))) }] }) });
});
await page.click('#bLang'); await page.fill('#lName', 'Español'); await page.fill('#lCode', 'es'); await page.click('#lAI');
await page.waitForFunction(() => document.querySelector('#lState').textContent.includes('Done:'), null, { timeout: 20000 });
ok((await page.textContent('#bEdit')).startsWith('ES '), 'AI translation fills the whole interface');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#lExport')]); await dl.saveAs(TMP + '/es.json');
const es = JSON.parse(fs.readFileSync(TMP + '/es.json')); ok(Object.keys(es).length > 250, 'translation can be exported to share (' + Object.keys(es).length + ' strings)');
await page.click('#lDel'); await page.waitForTimeout(400); ok(!(await page.locator('#sUi option').allTextContents()).includes('Español') && (await page.textContent('#bEdit')).includes('Edit'), 'an added language can be removed');
await finish(browser, [he, page]);
