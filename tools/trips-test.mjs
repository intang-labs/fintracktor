// The studio launcher and the Trips app: where launches land, the Before and
// During pages, the card-number guard, saving, exports, backup and restore.
// Run: node tools/trips-test.mjs
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve, freezeClock, reporter } from './serve.mjs';

const { base, close } = await serve();
const { check, done } = reporter();
const browser = await chromium.launch();
const errors = [];

async function open(at, viewport = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  await ctx.addInitScript(freezeClock(at));
  // Printing opens a dialog the test cannot dismiss, so count calls instead.
  await ctx.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  const page = await ctx.newPage();
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', e => errors.push(e.message));
  return { ctx, page };
}
const tripDoc = page => page.evaluate(() => LocalDoc('trips').read());
const settle = (page, ms = 350) => page.waitForTimeout(ms);
const save = async page => { await page.click('#sheet button[type="submit"]'); await settle(page, 450); };

/* ── before the trip: 16 Dec 2026, India ─────────────────────────────────── */
const { ctx, page } = await open('2026-12-16T04:30:00Z');

console.log('\nthe studio');
await page.goto(base, { waitUntil: 'networkidle' });
await settle(page, 500);
check('a first launch shows the catalogue', await page.locator('h1').textContent(), 'Your apps');
check('three apps', await page.locator('.st-app').count(), 3);
check('the Trips tile counts down to leaving Kota', await page.locator('#tripsFigure').textContent(), '48 days');
check('and says when', await page.locator('#tripsLabel').textContent(), 'until Egypt. You leave Kota on 2 Feb.');
await page.click('.st-app[data-app="trips"]');
await page.waitForURL('**/trips/**');
await settle(page, 500);
check('Trips opens', new URL(page.url()).pathname, '/trips/');
check('and is remembered as the last app', await page.evaluate(() => localStorage.getItem('studio:last')), 'trips');

console.log('\nbefore the trip');
check('it opens on Before while the trip is ahead', await page.locator('#page-before').isVisible(), 'true');
check('the title gives the days in Egypt', await page.locator('.tr-hero h1').textContent(), 'Egypt, 3–10 February 2027');
check('the change of dates is stated, not silent', /Flying out on 3 Feb instead of 2 Feb/.test(await page.locator('.tr-hero').textContent()), 'true');
const seeded = await tripDoc(page);
check('the plan is saved on first open', seeded?.trip?.start, '2027-02-02');
check('the outbound flight is on 3 Feb', seeded.legs.find(l => l.id === 'l-fly-1').depDate, '2027-02-03');
check('its times are flagged for checking', seeded.legs.find(l => l.id === 'l-fly-1').verify, 'unverified');
check('the overnight bus is replaced by a flight', seeded.legs.some(l => l.id === 'l-bus') + ' ' + seeded.legs.some(l => l.id === 'l-fly-asw'), 'false true');
check('the bus stays visible as a decision', seeded.questions.some(q => /overnight bus/.test(q.q)), 'true');
check('the outbound journey takes 5 h 15 m across zones',
  /5 h 15 m/.test(await page.locator('#s-travel [data-act="leg"][data-id="l-fly-1"]').textContent()), 'true');
check('the Kuwait connection is 2 h 20 m',
  /2 h 20 m to connect/.test(await page.locator('#s-travel').textContent()), 'true');
check('the Cairo → Aswan flight asks to be chosen',
  await page.locator('#s-attention').getByText('Choose the Cairo → Aswan flight for 4 Feb').count(), 1);
check('the IRCTC window is open for 2 Feb',
  await page.locator('#s-attention').getByText('Train booking for Tue 2 Feb').count(), 1);
check('feasibility counts the demanding days', /3 tight days and 4 long ones/.test(await page.locator('#s-route').textContent()), 'true');
check('stays: seven nights, none on a bus', await page.locator('#s-stays h2').textContent(), '7 hotel nights');

console.log('\nthe card guard');
await page.click('[data-act="card-add"]');
await settle(page);
check('the card sheet opens', await page.locator('#sheetTitle').textContent(), 'New card');
await page.fill('#sheet [name="name"]', 'HDFC Regalia');
await page.fill('#sheet [name="last4"]', '4111 1111 1111 1111');    // pasted in one go
check('a full number pasted in is cleared', await page.inputValue('#sheet [name="last4"]'), '');
check('and the sheet says why', /Only the last 4 digits/.test(await page.locator('#sheet .ui-error').textContent()), 'true');
await page.fill('#sheet [name="last4"]', '4321');
await page.fill('#sheet [name="note"]', 'backup 4111 1111 1111 1111');
await save(page);
check('a card number in the notes is refused', /looks like a card number/.test(await page.locator('#sheet .ui-error').textContent()), 'true');
await page.fill('#sheet [name="note"]', 'Travel card');
await page.click('#sheet [data-chips="network"] [data-v="mastercard"]');
await page.click('#sheet .tr-toggle:has([name="intl"])');
await save(page);
check('the sheet closes on save', await page.locator('#sheet').isVisible(), 'false');
check('the card is listed by its last four', await page.locator('[data-act="card"]').first().locator('.ui-row__title').textContent(), 'HDFC Regalia ··4321');
const withCard = await tripDoc(page);
check('only the last four are stored', withCard.cards[0].last4, '4321');
check('no long digit run anywhere in the saved cards', /\d{5,}/.test(JSON.stringify(withCard.cards)), 'false');

console.log('\nediting and saving');
await page.click('[data-act="q-toggle"][data-id="q1"]');
await settle(page);
check('answering the fare question clears its warning',
  await page.locator('#s-attention').getByText('₹80,934 may be per person').count(), 0);
await page.click('#s-travel [data-act="leg"][data-id="l-train-out"]');
await settle(page);
await page.fill('#sheet [name="number"]', '12059');
await page.fill('#sheet [name="depTime"]', '05:50');
await page.fill('#sheet [name="arrTime"]', '12:15');
await save(page);
check('a train with times shows its duration',
  /6 h 25 m/.test(await page.locator('#s-travel [data-act="leg"][data-id="l-train-out"]').textContent()), 'true');
await page.reload({ waitUntil: 'networkidle' });
await settle(page, 500);
const after = await tripDoc(page);
check('edits survive a reload', `${after.questions[0].done} ${after.legs.find(l => l.id === 'l-train-out').number}`, 'true 12059');

console.log('\nexports');
await page.click('[data-act="menu"]');
await settle(page);
const [md] = await Promise.all([page.waitForEvent('download'), page.click('#sheet [data-act="export-md"]')]);
check('markdown downloads', md.suggestedFilename(), 'egypt-trip-2026-12-16.md');
const text = await readFile(await md.path(), 'utf8');
check('it starts with the trip', text.split('\n')[0].startsWith('# Egypt'), 'true');
check('it carries the day plan', text.includes('Land in Cairo: pyramids, then old Cairo'), 'true');
check('and what still needs checking', text.includes('Needs verification'), 'true');
check('and no card number', /4111[ -]?1111/.test(text) ? 'has it' : 'clean', 'clean');
await page.click('[data-act="menu"]');
await settle(page);
await page.click('#sheet [data-act="print"]');
await settle(page, 300);
check('print is offered', await page.evaluate(() => window.__printed || 0), 1);
check('with a day-by-day page', /Wed 3 Feb/.test(await page.locator('#print').textContent()), 'true');

console.log('\nbackup, reset, restore');
await page.click('[data-act="menu"]');
await settle(page);
const [bk] = await Promise.all([page.waitForEvent('download'), page.click('#sheet [data-act="backup"]')]);
const backupPath = join(tmpdir(), 'trips-backup-test.json');
await writeFile(backupPath, await readFile(await bk.path()));
const reset = page.locator('#s-data [data-act="reset"]');
await reset.click();
check('reset asks twice', await reset.locator('.ui-row__title').textContent(), 'Tap again to erase your edits');
await reset.click();
await settle(page, 500);
check('reset goes back to the plan from the brief', (await tripDoc(page)).cards.length, 0);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#s-data [data-act="restore"]')]);
await chooser.setFiles(backupPath);
await settle(page, 600);
check('restore brings the card back', await page.locator('[data-act="card"]').first().locator('.ui-row__title').textContent(), 'HDFC Regalia ··4321');

console.log('\nback to the studio');
await page.click('.ui-topbar a[href="/?catalog"]');
await page.waitForURL(u => new URL(u).pathname === '/');
await settle(page, 400);
check('the back arrow shows the catalogue', await page.locator('h1').textContent(), 'Your apps');
await page.click('[data-launch="trips"]');
await settle(page);
await page.goto(base, { waitUntil: 'networkidle' });
await settle(page, 400);
check('"Start on Trips" sends a launch straight there', new URL(page.url()).pathname, '/trips/');
await page.goto(`${base}/?catalog`, { waitUntil: 'networkidle' });
check('but ?catalog still shows the catalogue', await page.locator('h1').textContent(), 'Your apps');
await page.click('[data-launch="catalog"]');
await settle(page);
await ctx.close();

/* ── during the trip: 3 Feb 2027, 15:05 in Cairo ─────────────────────────── */
const during = await open('2027-02-03T13:05:00Z');
const p2 = during.page;
await p2.goto(`${base}/trips/`, { waitUntil: 'networkidle' });
await settle(p2, 500);

console.log('\nduring the trip');
check('it opens on During once the trip is under way', await p2.locator('#page-during').isVisible(), 'true');
check('on today', await p2.locator('.tr-dayhead .ui-eyebrow').textContent(), 'Day 2 of 10 · Wednesday 3 February · Cairo and Giza');
check('clocks in both zones', (await p2.locator('[data-clock]').textContent()).replace(/\s+/g, ' ').trim(), 'Cairo 15:05 · India 18:35');
check('at 15:05 you are at the pyramids', (await p2.locator('.tr-next__title').textContent()).trim(), '13:30 · Giza Pyramids and the Sphinx');
check('shown as Now', await p2.locator('.tr-next .ui-eyebrow').textContent(), 'Now');
await p2.click('.tr-next [data-act="item-toggle"]');
await settle(p2);
check('marking it done moves on to what is next', (await p2.locator('.tr-next__title').textContent()).trim(), '16:45 · Rest at the hotel');
check('shown as Next', await p2.locator('.tr-next .ui-eyebrow').textContent(), 'Next');
check('tonight is the Giza hotel', /Giza: hotel not chosen/.test(await p2.locator('.tr-during__side').textContent()), 'true');

console.log('\nlogging spending in Egypt');
await p2.click('.ui-fab');
await settle(p2);
check('the + opens the spending sheet', await p2.locator('#sheetTitle').textContent(), 'Log spending');
check('in pounds, by default, in Egypt', await p2.inputValue('#sheet [name="cur"]'), 'EGP');
await p2.fill('#sheet [name="amount"]', '250');
await p2.click('#sheet [data-chips="cat"] [data-v="Food"]');
await save(p2);
check('today\'s spend shows in rupees', await p2.locator('.tr-during__side .ui-stat__value').first().textContent(), '₹433');
const spent = (await tripDoc(p2)).expenses;
check('saved with its day and currency', `${spent.length} ${spent[0].date} ${spent[0].cur} ${spent[0].amount}`, '1 2027-02-03 EGP 250');

console.log('\nanother day');
await p2.click('.tr-day[data-id="2027-02-08"]');
await settle(p2);
check('the anniversary is marked', await p2.locator('.tr-dayhead .ui-badge').textContent(), 'Anniversary');
await p2.click('.tr-day[data-id="2027-02-02"]');
await settle(p2);
check('a day at home leads with India time', /^India/.test((await p2.locator('[data-clock]').textContent()).trim()), 'true');
check('and a night with no hotel says where you are', /At the airport, flying at 03:00/.test(await p2.locator('.tr-during__side').textContent()), 'true');

const overflow = await p2.evaluate(() => document.documentElement.scrollWidth - innerWidth);
check('nothing scrolls sideways on a phone', overflow, 0);
await during.ctx.close();

check('no console errors', errors.join(' | ') || 'none', 'none');
await browser.close();
close();
done();
