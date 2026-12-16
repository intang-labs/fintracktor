// The money converter: arithmetic, live rates from each source in turn,
// saved rates when none answers, the studio tool, and the sheet in Trips.
// No real rate service is called: each is mocked at the network layer.
// Run: node tools/convert-test.mjs
import { chromium } from 'playwright';
import { serve, freezeClock, reporter } from './serve.mjs';

const { base, close } = await serve();
const { check, done } = reporter();
const browser = await chromium.launch();
const errors = [];

const ER = /open\.er-api\.com/, JSD = /cdn\.jsdelivr\.net/, CF = /currency-api\.pages\.dev/;
// A mock world: which services answer, with what, and what they were asked.
function rateWorld(ctx) {
  const w = { up: { er: true, jsd: true, cf: true }, inr: 90.5, egp: 48.6, hits: [], headers: [] };
  const reply = (key, body) => async route => {
    w.hits.push(key); w.headers.push(route.request().headers());
    if (!w.up[key]) return route.abort('internetdisconnected');
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body()) });
  };
  ctx.route(ER, reply('er', () => ({ result: 'success', time_last_update_unix: Date.UTC(2026, 11, 16, 0, 0, 1) / 1000,
    time_last_update_utc: 'Wed, 16 Dec 2026 00:00:01 +0000', base_code: 'USD',
    rates: { USD: 1, INR: w.inr, EGP: w.egp, KWD: 0.307, EUR: 0.86 } })));
  const ca = () => ({ date: '2026-12-16', usd: { inr: w.inr, egp: w.egp, kwd: 0.307, eur: 0.86 } });
  ctx.route(JSD, reply('jsd', ca));
  ctx.route(CF, reply('cf', ca));
  return w;
}
async function open(at, viewport = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport, timezoneId: 'Asia/Kolkata' });
  await ctx.addInitScript(freezeClock(at));
  const world = rateWorld(ctx);
  const page = await ctx.newPage();
  page.on('console', m => m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text()) && errors.push(m.text()));
  page.on('pageerror', e => errors.push(e.message));
  return { ctx, page, world };
}
const settle = (page, ms = 400) => page.waitForTimeout(ms);
const keys = async (page, seq) => { for (const k of seq) await page.click(`.cv-key[data-key="${k}"]`); };
const text = async (page, sel) => (await page.locator(sel).first().textContent()).replace(/\s+/g, ' ').trim();
const state = page => page.locator('.cv-status').getAttribute('data-state');

/* ── arithmetic ─────────────────────────────────────────────────────────── */
let { ctx, page, world } = await open('2026-12-16T09:00:00Z');
await page.goto(`${base}/convert/`, { waitUntil: 'networkidle' });
await settle(page);

console.log('\narithmetic');
const ev = e => page.evaluate(x => Converter.evaluate(x), e);
check('× and ÷ before + and −', await ev('100×3−50÷2'), 275);
check('left to right within a term', await ev('100÷4×2'), 50);
check('a trailing operator is ignored', await ev('12+'), 12);
check('decimals', await ev('0.5+.25'), 0.75);
check('nothing typed is nothing', await ev(''), 'null');
check('÷ 0 is not a number', await ev('5÷0'), 'NaN');

/* ── the tool, live from the first source ───────────────────────────────── */
console.log('\nthe Converter, online');
check('it fetched rates on opening', world.hits.join(), 'er');
check('the rates are live', await state(page), 'live');
check('the rupee rate per pound is shown', /1 EGP = ₹1\.862 · 1 US\$ = ₹90\.50/.test(await text(page, '.cv-status')), 'true');
check('with when it was published and fetched', /published 16 Dec 2026, fetched today at 14:30/.test(await text(page, '.cv-status')), 'true');
check('and the credit the service asks for', await page.locator('.cv-status a').getAttribute('href'), 'https://www.exchangerate-api.com');
check('the request sends no referrer and no cookies', world.headers.every(h => !h.referer && !h.cookie), 'true');
check('it starts from Egyptian pounds', await page.locator('.cv-from [aria-pressed="true"]').textContent(), 'EGP');
check('it offers five currencies', await page.locator('.cv-from .ui-chip').count(), 5);
await keys(page, '1250');
check('the amount as typed', await text(page, '.cv-amount'), 'EGP 1,250');
check('in rupees first', await text(page, '.cv-res--main'), '₹2,328 Indian rupees');
check('and in dollars', await text(page, '.cv-res:nth-child(2) .cv-res__v'), 'US$25.72');
check('the live rates are saved on this device', await page.evaluate(async () => (await LocalDoc('rates').read())?.source), 'ExchangeRate-API');
await keys(page, '+300');
check('a sum shows what was typed', await text(page, '.cv-expr'), '1,250 + 300');
check('and its total', await text(page, '.cv-amount'), 'EGP 1,550');
await keys(page, '=');
check('= keeps the total', await text(page, '.cv-amount'), 'EGP 1,550');
check('and clears the sum', await text(page, '.cv-expr'), '');
await keys(page, '⌫⌫');
check('⌫ deletes a digit', await text(page, '.cv-amount'), 'EGP 15');
await keys(page, 'C');
check('C clears', await text(page, '.cv-amount'), 'EGP 0');
await page.keyboard.type('80*3');
await page.keyboard.press('Enter');
check('the keyboard works too', await text(page, '.cv-amount'), 'EGP 240');
await keys(page, '−500=');
check('= leaves a negative sum as it is', await text(page, '.cv-expr'), '240 − 500');
await keys(page, 'C5.');
await keys(page, '.25');
check('one point a number, two decimals at most', await text(page, '.cv-amount'), 'EGP 5.25');
await keys(page, 'C');
await keys(page, '2000');
await page.click('.cv-from [data-from="INR"]');
check('changing currency keeps the figure', await text(page, '.cv-amount'), '₹2,000');
check('and converts it the other way', await text(page, '.cv-res--main'), 'EGP 1,074 Egyptian pounds');
check('the choice is remembered', await page.evaluate(() => localStorage.getItem('convert:from')), 'INR');
check('without a trip there are no card lines', await text(page, '.cv-note'), 'Mid-market rates. A bank, an ATM or an exchange desk gives you less.');
check('it is remembered as the last app', await page.evaluate(() => localStorage.getItem('studio:last')), 'convert');
check('nothing runs off the side on a phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'true');

console.log('\nlater, with the service down');
await ctx.addInitScript(freezeClock('2026-12-16T17:00:00Z'));
world.up = { er: false, jsd: false, cf: false }; world.hits = [];
await page.reload({ waitUntil: 'load' });
await settle(page, 600);
check('rates over six hours old are refreshed on opening', world.hits.join(), 'er,jsd,cf');
check('the last live rates stay in use', await state(page), 'live');
check('labelled with when they were fetched', /fetched today at 14:30\. Could not refresh just now\./.test(await text(page, '.cv-status')), 'true');
await ctx.close();

/* ── fallbacks ──────────────────────────────────────────────────────────── */
console.log('\nwhen the first service is down');
({ ctx, page, world } = await open('2026-12-16T09:00:00Z'));
world.up.er = false;
await page.goto(`${base}/convert/`, { waitUntil: 'networkidle' });
await settle(page);
check('the next one is asked', world.hits.join(), 'er,jsd');
check('and its rates are live', await state(page), 'live');
check('with its own credit', await text(page, '.cv-status a'), 'Rates from the free Currency API');
await ctx.close();

console.log('\nwhen no service answers');
({ ctx, page, world } = await open('2026-12-16T09:00:00Z'));
world.up = { er: false, jsd: false, cf: false };
await page.goto(`${base}/convert/`, { waitUntil: 'networkidle' });
await settle(page, 600);
check('all three are tried', world.hits.join(), 'er,jsd,cf');
check('it falls back to the saved rates', await state(page), 'saved');
check('and says so, with their date', await text(page, '.cv-status__text'),
  '1 EGP = ₹1.730 · 1 US$ = ₹96.00 Saved rates from 16 Dec 2026, not live: the rate service could not be reached.');
check('it still converts', (await keys(page, '100'), await text(page, '.cv-res--main')), '₹173 Indian rupees');
check('the button asks for live rates', await text(page, '.cv-refresh'), 'Get live rates');
world.up.er = true;
await page.click('.cv-refresh');
await settle(page);
check('which it gets once a service is back', await state(page), 'live');
check('and the figures follow', await text(page, '.cv-res--main'), '₹186 Indian rupees');
await ctx.close();

console.log('\nwhen a service answers nonsense');
({ ctx, page, world } = await open('2026-12-16T09:00:00Z'));
world.egp = 0.05;                                  // ₹1,810 a pound: not a real rate
await page.goto(`${base}/convert/`, { waitUntil: 'networkidle' });
await settle(page, 600);
check('the figure is refused, not shown', await state(page), 'saved');
await ctx.close();

/* ── the studio ─────────────────────────────────────────────────────────── */
console.log('\nin the studio');
({ ctx, page, world } = await open('2026-12-16T09:00:00Z', { width: 1280, height: 900 }));
await page.goto(`${base}/?catalog`, { waitUntil: 'networkidle' });
await settle(page);
check('the studio fetches nothing', world.hits.length, 0);
check('the Converter tile shows the saved rate', `${await text(page, '#convFigure')} ${await text(page, '#convLabel')}`, '₹1.73 for 1 Egyptian pound · saved, 16 Dec');
check('two rows of two on a wide screen', await page.evaluate(() => [...document.querySelectorAll('.st-app')].map(a => a.getBoundingClientRect().top).filter((t, i, all) => all.indexOf(t) === i).length), 2);
await page.click('.st-app[data-app="convert"]');
await page.waitForURL('**/convert/');
await settle(page);
await page.goto(`${base}/?catalog`, { waitUntil: 'networkidle' });
await settle(page);
check('after a live fetch the tile says so', `${await text(page, '#convFigure')} ${await text(page, '#convLabel')}`, '₹1.86 for 1 Egyptian pound · live, 16 Dec');
await page.click('[data-launch="convert"]');
await page.goto(base, { waitUntil: 'networkidle' });
check('"Start on: Converter" opens it', new URL(page.url()).pathname, '/convert/');
await ctx.close();

/* ── Trips ──────────────────────────────────────────────────────────────── */
console.log('\nin Trips, during the trip');
({ ctx, page, world } = await open('2027-02-04T08:00:00Z'));
await page.goto(`${base}/trips/`, { waitUntil: 'networkidle' });
await settle(page, 500);
const doc = () => page.evaluate(() => LocalDoc('trips').read());
check('opening Trips fetches nothing', world.hits.length, 0);
await page.evaluate(async () => {
  const d = await LocalDoc('trips').read();
  d.cards.push({ id: 'c-test', name: 'Travel card', last4: '0019', network: 'visa', markup: 3.5, intl: true, atm: true, note: '' });
  await LocalDoc('trips').write(d);
});
await page.reload({ waitUntil: 'networkidle' });
await settle(page, 500);
await page.click('.ui-topbar [data-act="convert"]');
await settle(page, 600);
check('the top bar opens the converter in a sheet', await text(page, '#sheetTitle'), 'Converter');
check('which fetches live rates', await state(page), 'live');
let d = await doc();
check('and they become the trip\'s rates', `${d.rates.egp.inr} ${d.rates.usd.inr}`, '1.862 90.5');
check('marked as live', /ExchangeRate-API, live mid-market, published 16 Dec 2026/.test(d.rates.egp.source) + ' ' + d.rates.egp.checked, 'true 2027-02-04');
await keys(page, '450');
check('a card\'s markup is shown', await text(page, '.cv-note'), 'On Travel card ··0019, with its 3.5% markup: about ₹867');
check('the amount can be logged', await text(page, '.cv-log'), 'Log EGP 450 as spending');
await page.click('.cv-log');
await settle(page, 500);
check('which opens Log spending', await text(page, '#sheetTitle'), 'Log spending');
check('with the amount filled in', await page.inputValue('#sheet [name="amount"]'), '450');
check('in pounds', await page.inputValue('#sheet [name="cur"]'), 'EGP');
await page.keyboard.type('5');
check('typing goes to the form, not the closed converter', await page.inputValue('#sheet [name="amount"]').then(v => /450/.test(v)), 'true');
await page.fill('#sheet [name="amount"]', '450');
await page.click('#sheet button[type="submit"]');
await settle(page, 500);
d = await doc();
check('and is saved as spending', d.expenses.map(x => `${x.amount} ${x.cur} ${x.pay} ${x.date}`).join(), '450 EGP cash 2027-02-04');
check('the During screen has a Convert button', await page.locator('#page-during [data-act="convert"]').count(), 1);

console.log('\na rate typed in by hand');
// The clock is frozen, so move it on between steps as real time would.
await ctx.addInitScript(freezeClock('2027-02-04T09:00:00Z'));
await page.goto(`${base}/trips/#before`, { waitUntil: 'networkidle' });
await page.reload({ waitUntil: 'networkidle' });                 // a change of hash alone does not reload
await settle(page, 500);
check('the rate tile says it is live', await text(page, '[data-act="rate"][data-id="egp"] .ui-stat__note'), 'Live, 4 Feb 2027 · edit');
await page.click('[data-act="rate"][data-id="egp"]');
await settle(page);
await page.fill('#sheet [name="inr"]', '1.95');
await page.click('#sheet button[type="submit"]');
await settle(page, 500);
d = await doc();
check('is kept as yours', `${d.rates.egp.inr} ${!!d.rates.egp.editedAt} ${d.rates.egp.fetchedAt}`, '1.95 true null');
check('and labelled so', await text(page, '[data-act="rate"][data-id="egp"] .ui-stat__note'), 'Set by you, 4 Feb 2027 · edit');
await ctx.addInitScript(freezeClock('2027-02-04T10:00:00Z'));
await page.reload({ waitUntil: 'networkidle' });
await settle(page, 500);
world.hits = [];
await page.click('#s-money [data-act="convert"]');
await settle(page, 600);
check('the converter does not overwrite it on opening', world.hits.length, 0);
check('it uses it, and says whose it is', /1 EGP = ₹1\.950 .*Your own rate, set 4 Feb 2027, not live\./.test(await text(page, '.cv-status__text')), 'true');
await page.click('.cv-refresh');
await settle(page, 600);
d = await doc();
check('until you ask for live rates', `${d.rates.egp.inr} ${d.rates.egp.editedAt}`, '1.862 null');
await page.click('#sheet [data-act="close"]');
await settle(page);

console.log('\nrates fetched by the studio tool');
await ctx.addInitScript(freezeClock('2027-02-04T17:00:00Z'));   // over six hours on, so the tool refreshes
world.egp = 50;                                    // ₹1.810 a pound
await page.goto(`${base}/convert/`, { waitUntil: 'networkidle' });
await settle(page, 600);
check('the tool used the trip\'s card too', /On Travel card ··0019/.test(await page.evaluate(() => { document.querySelector('.cv-key[data-key="1"]').click(); return document.querySelector('.cv-note').textContent; })), 'true');
const asked = world.hits.length;
await page.goto(`${base}/trips/#before`, { waitUntil: 'networkidle' });
await settle(page, 500);
d = await doc();
check('are taken up by Trips when it opens', d.rates.egp.inr, 1.81);
check('without Trips fetching anything itself', world.hits.length - asked, 0);
check('nothing runs off the side on a phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'true');
await ctx.close();

console.log('\npage errors');
check('none', errors.join(' | '), '');

await browser.close();
close();
done();
