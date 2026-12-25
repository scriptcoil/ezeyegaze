import { chromium } from 'playwright-core';
import fs from 'fs';
import os from 'os';
export const BASE = process.env.BASE_URL || 'http://localhost:8000';
export const TMP = fs.mkdtempSync(os.tmpdir() + '/ezeye-');
let fails = 0;
export const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
export const launch = () => chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
export async function open(browser, { locale = 'en-US', w = 1200, h = 800, keepHelp = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale });
  const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await page.goto(BASE + '/index.html'); await page.waitForTimeout(900);
  if (!keepHelp && await page.locator('#dHelp').evaluate(d => d.open)) await page.click('#hClose');
  return page;
}
export async function finish(browser, pages) {
  for (const p of pages) if (p.errors.length) { fails++; console.log('FAIL page errors: ' + p.errors.join(' | ')); }
  await browser.close(); process.exit(fails ? 1 : 0);
}
export const cell = (page, text) => page.locator('.cell', { hasText: text });
export async function goTo(page, ...names) { for (const n of names) await cell(page, n).first().click(); }
