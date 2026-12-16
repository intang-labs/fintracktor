// Bookings: the day-by-day timeline over the Trips document, editing a
// booking, its documents (three at most, kept in IndexedDB), backup with
// documents and restore, and what Trips and the studio see of it.
// Run: node tools/bookings-test.mjs
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { serve, freezeClock, reporter } from './serve.mjs';

const { base, close } = await serve();
const { check, done } = reporter();
const browser = await chromium.launch();
const errors = [], outside = [];

async function open(at, viewport = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport, timezoneId: 'Asia/Kolkata', acceptDownloads: true });
  await ctx.addInitScript(freezeClock(at));
  const page = await ctx.newPage();
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (!r.url().startsWith(base) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) outside.push(r.url()); });
  return { ctx, page };
}
const settle = (page, ms = 350) => page.waitForTimeout(ms);
const text = async (page, sel) => (await page.locator(sel).first().textContent()).replace(/\s+/g, ' ').trim();
const trip = page => page.evaluate(() => LocalDoc('trips').read());
const titles = (page, date) => page.locator(`#d-${date} .bk-ev__title`).allTextContents();
const PDF = { name: 'mena-house-confirmation.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n') };
const PNG = { name: 'voucher.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkaPhfDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') };
const TXT = { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') };
async function attach(page, files) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#sheet [data-act="doc-add"]')]);
  await chooser.setFiles(files);
  await settle(page, 600);
}

/* ── before the trip ────────────────────────────────────────────────────── */
let { ctx, page } = await open('2026-12-16T09:00:00Z');

console.log('\nthe studio');
await page.goto(`${base}/?catalog`, { waitUntil: 'networkidle' });
await settle(page);
check('four apps', await page.locator('.st-app').count(), 4);
check('Bookings is second, after Trips', await page.locator('.st-app').nth(1).getAttribute('data-app'), 'bookings');
check('before any trip data, the tile just names itself', await text(page, '#bkFigure'), 'Bookings');

console.log('\nthe page');
await page.click('.st-app[data-app="bookings"]');
await page.waitForURL('**/bookings/');
await settle(page, 500);
let d = await trip(page);
check('it saves the trip on first open', d?.trip?.start, '2027-02-02');
check('with the Egypt transfers to book', d.legs.filter(l => l.id.startsWith('t-')).length, 6);
check('it is remembered as the last app', await page.evaluate(() => localStorage.getItem('studio:last')), 'bookings');
check('counts by kind', (await page.locator('.bk-lane__n').allTextContents()).join(' | '), '0 of 5 | 0 of 8 | 0 of 13 | 0 of 8');
check('a column a day in the timeline', await page.locator('.bk-tl__day').count(), 10);
check('a bar for each hotel', await page.locator('.bk-tl__stay').count(), 5);
check('Aswan\'s two nights run from mid 4 Feb to mid 6 Feb', await page.locator('.bk-tl__stay[data-key="stay:s-aswan"]').evaluate(e => e.style.gridColumn), '7 / 11');
check('a section a day', await page.locator('.bk-day').count(), 10);
check('3 Feb in order, across three time zones', (await titles(page, '2027-02-03')).join(' | '),
  'Delhi (DEL) → Kuwait (KWI) | Kuwait (KWI) → Cairo (CAI) | Cairo airport (CAI) → Giza hotel | Giza Pyramids and the Sphinx | Check in: Hotel in Giza');
check('with each time in its own zone', (await page.locator('#d-2027-02-03 .bk-ev__time').allTextContents()).slice(0, 2).join(' | '), '03:00IST | 08:05Kuwait');
check('an activity takes its time from the day plan', /time from the day plan/i.test(await text(page, '#d-2027-02-03 .bk-ev:nth-child(4)')), 'true');
const d4 = await titles(page, '2027-02-04');
check('4 Feb starts by leaving the hotel', d4[0], 'Check out: Hotel in Giza');
check('and ends where you sleep', d4.at(-1), 'Check in: Hotel in Aswan');
check('a middle night says so', `${await text(page, '#d-2027-02-05 .bk-ev.is-night .bk-ev__title')} · ${await text(page, '#d-2027-02-05 .bk-ev.is-night .bk-ev__meta')}`, 'Tonight: Hotel in Aswan · Night 2 of 2');
check('an overnight flight lands on the next day', (await titles(page, '2027-02-11'))[0], 'Arrive: Delhi (DEL)');
check('nothing runs off the side on a phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'true');

console.log('\nfilter and jump');
await page.click('.bk-lane[data-lane="taxi"]');
check('Taxis shows taxis only', await page.locator('.bk-ev').evaluateAll(es => [...new Set(es.map(e => e.dataset.lane))].join()), 'taxi');
check('and only the days that have one', (await page.locator('.bk-day').evaluateAll(es => es.map(e => e.dataset.date.slice(8)))).join(), '03,04,06,08,09,10');
await page.click('.bk-lane[data-lane="taxi"]');
check('tapping it again shows everything', await page.locator('.bk-day').count(), 10);
await page.click('.bk-tl__day[data-date="2027-02-07"]');
await settle(page, 900);
check('a day in the timeline jumps to it', new URL(page.url()).hash, '#d=2027-02-07');
check('and is marked', await page.locator('.bk-tl__day[aria-current="true"]').getAttribute('data-date'), '2027-02-07');

console.log('\nediting a booking');
await page.click('#d-2027-02-03 [data-key="stay:s-giza"]');
await settle(page);
check('a booking opens in a sheet', await text(page, '#sheetTitle'), 'Hotel in Giza');
await page.click('#sheet [data-act="edit"]');
await settle(page);
await page.fill('#sheet [name="name"]', 'Mena House');
await page.fill('#sheet [name="ref"]', 'MH-482913');
await page.fill('#sheet [name="phone"]', '+20 2 3377 3222');
await page.fill('#sheet [name="checkInTime"]', '12:00');
await page.fill('#sheet [name="note"]', 'Card 4111 1111 1111 1111');
await page.click('#sheet button[type="submit"]');
await settle(page);
check('a card number in a note is refused', await text(page, '#sheet .ui-error'), 'That looks like a card number. Keep card numbers out of this app.');
await page.fill('#sheet [name="note"]', 'Pyramid view room. Embassy line +20 121 129 9905');
await page.click('#sheet button[type="submit"]');
await settle(page, 500);
check('a phone number is not taken for a card', await text(page, '#sheetTitle'), 'Mena House');
d = await trip(page);
const giza = d.stays.find(s => s.id === 's-giza');
check('saved into the trip', `${giza.name} ${giza.ref} ${giza.checkInTime}`, 'Mena House MH-482913 12:00');
check('the sheet shows the reference', /MH-482913/.test(await text(page, '#sheet .bk-facts')), 'true');
check('and a call button', await page.locator('#sheet a[href="tel:+20233773222"]').count(), 1);
await page.click('#sheet [data-act="status"][data-status="booked"]');
await settle(page, 400);
d = await trip(page);
check('one tap marks it booked', d.stays.find(s => s.id === 's-giza').status, 'booked');
check('and the details count as yours', d.stays.find(s => s.id === 's-giza').verify, 'traveller');
check('the hotel count follows', await text(page, '.bk-lane[data-lane="hotel"] .bk-lane__n'), '1 of 5');
check('its bar is filled in', await page.locator('.bk-tl__stay[data-key="stay:s-giza"]').getAttribute('class'), 'bk-tl__stay is-done');
check('the check-in moves to its time, before the pyramids', (await titles(page, '2027-02-03')).slice(-2).join(' | '), 'Check in: Mena House | Giza Pyramids and the Sphinx');

console.log('\ndocuments');
await attach(page, [PDF, PNG]);
check('a PDF and a photo are attached', await page.locator('#sheet .bk-doc').count(), 2);
check('counted against three', await text(page, '#sheet .bk-sub .ui-meta'), '2 of 3');
check('the photo shows as a thumbnail', (await page.locator('#sheet img[data-thumb]').getAttribute('src')).startsWith('blob:'), 'true');
d = await trip(page);
let files = d.stays.find(s => s.id === 's-giza').files;
check('the trip records them', files.map(f => `${f.name} ${f.type}`).join(' | '), 'mena-house-confirmation.pdf application/pdf | voucher.png image/png');
check('and the bytes are on the device', await page.evaluate(async id => (await LocalDoc('trips').getFile(id))?.size, files[0].id), PDF.buffer.length);
await attach(page, [TXT]);
check('a text file is not taken', await page.locator('#sheet .bk-doc').count(), 2);
await attach(page, [{ ...PNG, name: 'second.png' }, { ...PNG, name: 'third.png' }]);
check('only three fit', await page.locator('#sheet .bk-doc').count(), 3);
check('and it says why the other was left out', /only 1 more fits/.test(await text(page, '#toast')), 'true');
check('the add button gives way to a note', await text(page, '#sheet .bk-docs__full'), '3 of 3. Remove one to add another.');
await page.click('#sheet .bk-doc:nth-child(1) [data-act="doc-open"]');
await settle(page);
check('a PDF opens full screen', await page.locator('#viewer').isVisible(), 'true');
check('in the browser\'s viewer', (await page.locator('#viewer iframe').getAttribute('src')).startsWith('blob:'), 'true');
await page.keyboard.press('Escape');
check('Escape closes it', await page.locator('#viewer').isHidden(), 'true');
await page.click('#sheet .bk-doc:nth-child(2) [data-act="doc-open"]');
await settle(page);
check('a photo opens as itself', await page.locator('#viewer img').count(), 1);
await page.click('#viewer [data-act="viewer-close"]');
const rmId = await page.locator('#sheet .bk-doc:nth-child(3) [data-act="doc-rm"]').getAttribute('data-file');
await page.click('#sheet .bk-doc:nth-child(3) [data-act="doc-rm"]');
check('removing asks first', await page.locator('#sheet .bk-doc').count(), 3);
await page.click('#sheet .bk-doc:nth-child(3) [data-act="doc-rm"]');
await settle(page, 500);
check('then removes', await page.locator('#sheet .bk-doc').count(), 2);
check('from the device too', await page.evaluate(async id => (await LocalDoc('trips').getFile(id)) ?? 'gone', rmId), 'gone');
await page.click('#sheet [data-act="close"]');
await settle(page);
check('the day shows the documents', await text(page, '#d-2027-02-03 [data-key="stay:s-giza"] .bk-clip'), '2');

console.log('\nadding bookings');
await page.click('.bk-top__plus');
await settle(page);
await page.click('#sheet [data-act="new"][data-lane="taxi"]');
await settle(page);
await page.fill('#sheet [name="from"]', 'Luxor hotel');
await page.fill('#sheet [name="to"]', 'Karnak Temple');
await page.fill('#sheet [name="depDate"]', '2027-02-07');
await page.fill('#sheet [name="depTime"]', '15:00');
await page.fill('#sheet [name="operator"]', 'Hotel car');
await page.fill('#sheet [name="price"]', '400');
await page.click('#sheet button[type="submit"]');
await settle(page, 500);
check('a new taxi opens as a booking', await text(page, '#sheetTitle'), 'Luxor hotel → Karnak Temple');
d = await trip(page);
const taxi = d.legs.find(l => l.to === 'Karnak Temple');
check('it is a journey by car in the trip', `${taxi.mode} ${taxi.depDate} ${taxi.arrDate} ${taxi.price} ${taxi.cur} ${taxi.verify}`, 'car 2027-02-07 2027-02-07 400 EGP traveller');
await page.click('#sheet [data-act="close"]');
check('and sits on its day, by the clock', (await titles(page, '2027-02-07')).includes('Luxor hotel → Karnak Temple'), 'true');
await page.click('.bk-top__plus');
await page.click('#sheet [data-act="new"][data-lane="travel"]');
await page.fill('#sheet [name="from"]', 'Cairo (CAI)');
await page.fill('#sheet [name="to"]', 'Aswan (ASW)');
await page.fill('#sheet [name="depDate"]', '2027-02-04');
await page.fill('#sheet [name="arrDate"]', '2027-02-03');
await page.click('#sheet button[type="submit"]');
await settle(page);
check('a flight cannot land before it leaves', await text(page, '#sheet .ui-error'), 'It cannot arrive before it leaves.');
await page.click('#sheet [data-act="close"]');
await page.click('.bk-top__plus');
await page.click('#sheet [data-act="new"][data-lane="tour"]');
await page.fill('#sheet [name="name"]', 'Felucca at sunset');
await page.fill('#sheet [name="date"]', '2027-02-05');
await page.fill('#sheet [name="time"]', '16:30');
await page.click('#sheet button[type="submit"]');
await settle(page, 500);
await page.click('#sheet [data-act="close"]');
check('a new tour shows on its day', (await titles(page, '2027-02-05')).includes('Felucca at sunset'), 'true');
check('and counts', await text(page, '.bk-lane[data-lane="tour"] .bk-lane__n'), '0 of 14');
// Delete it with a document, and the document goes too.
await page.click('#d-2027-02-05 [data-key^="act:"] >> text=Felucca at sunset');
await attach(page, [PNG]);
const felId = (await trip(page)).activities.find(a => a.name === 'Felucca at sunset').files[0].id;
await page.click('#sheet [data-act="edit"]');
await page.click('#sheet [data-del]');
await page.click('#sheet [data-del]');
await settle(page, 500);
d = await trip(page);
check('deleting a booking removes it', d.activities.some(a => a.name === 'Felucca at sunset'), 'false');
check('and its documents', await page.evaluate(async id => (await LocalDoc('trips').getFile(id)) ?? 'gone', felId), 'gone');

console.log('\nTrips sees the same');
await page.goto(`${base}/trips/#before`, { waitUntil: 'networkidle' });
await settle(page, 500);
check('the hotel', /Mena House, Giza/.test(await text(page, '#s-stays')), 'true');
check('the new taxi', /Luxor hotel → Karnak Temple/.test(await text(page, '#s-travel')), 'true');
check('Journeys links to Bookings', await page.locator('#s-travel a[href="/bookings/"]').count(), 1);
await page.click('#s-stays [data-act="stay"][data-id="s-giza"]');
await settle(page);
check('the documents', /mena-house-confirmation\.pdf.*voucher\.png/.test(await text(page, '#sheet .tr-files')), 'true');
check('with the same limit', /2 of 3/.test(await text(page, '#sheet .tr-files h3')), 'true');
await page.click('#sheet [data-act="close"]');
// A change made in Bookings while Trips is open shows when Trips is back in view.
const other = await ctx.newPage();
await other.goto(`${base}/bookings/`, { waitUntil: 'networkidle' });
await settle(other, 400);
await other.click('.bk-tl__stay[data-key="stay:s-luxor"]');
await other.click('#sheet [data-act="status"][data-status="paid"]');
await settle(other, 400);
await other.close();
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await settle(page, 500);
check('Trips picks up a change made in Bookings', /Paid/.test(await text(page, '#s-stays [data-id="s-luxor"]')), 'true');
await page.goto(`${base}/trips/#during`, { waitUntil: 'networkidle' });
await page.reload({ waitUntil: 'networkidle' });
await settle(page, 500);
check('During links to the day in Bookings', await page.locator('#page-during a[href^="/bookings/#d="]').count(), 1);

console.log('\nbackup with documents');
await page.goto(`${base}/bookings/`, { waitUntil: 'networkidle' });
await settle(page);
await page.click('[data-act="menu"]');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#sheet [data-act="backup"]')]);
const backup = JSON.parse(await readFile(await dl.path(), 'utf8'));
check('one file with the trip', backup.doc.stays.find(s => s.id === 's-giza').name, 'Mena House');
check('and the documents in it', Object.values(backup.files).map(f => f.name).sort().join(' | '), 'mena-house-confirmation.pdf | voucher.png');
const pdfBack = Object.values(backup.files).find(f => f.name.endsWith('.pdf'));
check('byte for byte', Buffer.from(pdfBack.data.split(',')[1], 'base64').equals(PDF.buffer), 'true');
await ctx.close();

console.log('\nrestored on another phone');
({ ctx, page } = await open('2026-12-16T09:00:00Z'));
await page.goto(`${base}/bookings/`, { waitUntil: 'networkidle' });
await settle(page);
check('a new phone starts with nothing booked', await text(page, '.bk-lane[data-lane="hotel"] .bk-lane__n'), '0 of 5');
await page.evaluate(async () => {
  const db = LocalDoc('trips'), doc = await db.read();
  await db.putFile('f-old', new Blob(['old'], { type: 'image/png' }));
  doc.stays.find(s => s.id === 's-luxor').files = [{ id: 'f-old', name: 'old.png', type: 'image/png', size: 3 }];
  await db.write(doc);
});
await page.click('[data-act="menu"]');
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#sheet [data-act="restore"]')]);
await chooser.setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
await settle(page, 800);
check('restore brings the bookings back', await text(page, '.bk-lane[data-lane="hotel"] .bk-lane__n'), '2 of 5');
d = await trip(page);
files = d.stays.find(s => s.id === 's-giza').files;
check('and the documents, readable', await page.evaluate(async id => (await LocalDoc('trips').getFile(id))?.size, files.find(f => f.type === 'application/pdf').id), PDF.buffer.length);
await page.click('[data-key="stay:s-giza"] >> nth=0');
await settle(page);
check('in the sheet too', await page.locator('#sheet .bk-doc').count(), 2);
check('a document the restore replaced does not linger', await page.evaluate(async () => (await LocalDoc('trips').getFile('f-old')) ?? 'gone'), 'gone');
await page.click('#sheet [data-act="close"]');

console.log('\nthe transfers are added once');
await page.evaluate(async () => {
  const doc = await LocalDoc('trips').read();
  delete doc.applied; doc.legs = doc.legs.filter(l => !l.id.startsWith('t-'));
  await LocalDoc('trips').write(doc);
});
await page.reload({ waitUntil: 'networkidle' });
await settle(page);
d = await trip(page);
check('an older trip gets them', d.legs.filter(l => l.id.startsWith('t-')).length, 6);
await page.evaluate(async () => {
  const doc = await LocalDoc('trips').read();
  doc.legs = doc.legs.filter(l => l.id !== 't-asw-in');
  await LocalDoc('trips').write(doc);
});
await page.reload({ waitUntil: 'networkidle' });
await settle(page);
d = await trip(page);
check('and one you delete stays deleted', d.legs.filter(l => l.id.startsWith('t-')).length, 5);

console.log('\nthe studio');
await page.goto(`${base}/?catalog`, { waitUntil: 'networkidle' });
await settle(page, 500);
check('the tile counts what is booked', `${await text(page, '#bkFigure')} ${await text(page, '#bkLabel')}`, '2 of 34 booked · 2 documents on this device');
await page.click('[data-launch="bookings"]');
await page.goto(base, { waitUntil: 'networkidle' });
check('"Start on: Bookings" opens it', new URL(page.url()).pathname, '/bookings/');
await ctx.close();

/* ── during the trip ────────────────────────────────────────────────────── */
console.log('\nduring the trip');
({ ctx, page } = await open('2027-02-06T08:00:00Z', { width: 1280, height: 900 }));
await page.goto(`${base}/bookings/`, { waitUntil: 'networkidle' });
await settle(page, 900);
check('today is ringed in the timeline', await page.locator('.bk-tl__day.is-today').getAttribute('data-date'), '2027-02-06');
check('and the page opens on it', await page.locator('.bk-tl__day[aria-current="true"]').getAttribute('data-date'), '2027-02-06');
check('the timeline stays beside the days on a wide screen', await page.locator('.bk-side').evaluate(e => getComputedStyle(e).position), 'sticky');
await ctx.close();

console.log('\nprivacy and errors');
check('nothing is fetched from anywhere else', outside.join(' | '), '');
check('no page errors', errors.join(' | '), '');

await browser.close();
close();
done();
