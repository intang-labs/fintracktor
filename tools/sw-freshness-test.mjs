// A deploy must reach an installed app. This serves the site, lets the service
// worker take control, then changes Fintracktor's app.js and styles.css underneath it and
// reloads — the way a Netlify deploy does. Cache-first sub-resources fail here.
// Run: node tools/sw-freshness-test.mjs
import { chromium } from 'playwright';
import { serve, reporter } from './serve.mjs';

let build = 1;   // flipped to 2 to stand in for a deploy
const { base, close } = await serve((path, body) => {
  if (build !== 2) return body;
  if (path === '/fintracktor/app.js') return `window.__BUILD='v2';\n` + body;
  if (path === '/fintracktor/styles.css') return body + `\n:root{--build:"v2"}\n`;
  return body;
});
const { check, done } = reporter();


const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();

await page.goto(`${base}/fintracktor/`, { waitUntil: 'load' });
await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 15000 });
console.log('\nservice worker is controlling the page');
check('serving the first build', await page.evaluate(() => window.__BUILD || 'v1'), 'v1');

build = 2;                       // a deploy lands
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(600);

console.log('\nafter a deploy and one reload');
check('app.js is the deployed one', await page.evaluate(() => window.__BUILD || 'v1'), 'v2');
check('styles.css is the deployed one',
  (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--build'))).trim().replace(/"/g, ''),
  'v2');

console.log('\noffline');
await ctx.setOffline(true);
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(400);
check('the app still opens with no network', await page.locator('#fab').count(), 1);
check('and styles came from the cache', await page.evaluate(
  () => getComputedStyle(document.body).backgroundColor), 'rgb(242, 244, 247)');
// The other pages are cached on install, so they open offline without a visit.
await page.goto(`${base}/?catalog`, { waitUntil: 'load' });
await page.waitForTimeout(400);
check('the studio opens offline', await page.locator('.st-app').count(), 3);
await page.goto(`${base}/trips/#during`, { waitUntil: 'load' });
await page.waitForTimeout(600);
check('Trips opens offline', await page.locator('.tr-dayhead').count(), 1);
await page.goto(`${base}/trips/#bookings`, { waitUntil: 'load' });
await page.waitForTimeout(600);
check('Bookings in Trips opens offline', await page.locator('.bk-day').count(), 10);
await page.goto(`${base}/convert/`, { waitUntil: 'load' });
await page.waitForTimeout(500);
check('the converter opens offline', await page.locator('.cv-keys .cv-key').count(), 18);
check('and says its rates are saved, not live', await page.locator('.cv-status').getAttribute('data-state'), 'saved');
await ctx.setOffline(false);

await browser.close();
close();
done();
