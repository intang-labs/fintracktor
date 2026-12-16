/* The studio's catalog: what each app shows on its tile, where the app
   opens, and the service worker that keeps every app working offline. */
'use strict';

const pref = {
  get: k => { try { return localStorage.getItem('studio:' + k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem('studio:' + k, v); } catch {} },
};

const ymd = (d, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00Z') - Date.parse(a + 'T00:00Z')) / 864e5);

document.getElementById('today').textContent = new Intl.DateTimeFormat('en-GB',
  { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

/* ── tiles: one live figure each ──────────────────────────────────────── */
async function tripsTile() {
  const doc = await LocalDoc('trips').read();
  const t = doc?.trip || { start: '2027-02-02', end: '2027-02-11', name: 'Egypt' };
  const today = ymd(new Date(), 'Asia/Kolkata');
  const to = dayDiff(today, t.start), total = dayDiff(t.start, t.end) + 1;
  const fig = document.getElementById('tripsFigure'), lbl = document.getElementById('tripsLabel');
  if (to > 1) { fig.textContent = `${to} days`; lbl.textContent = `until ${t.name}. You leave Kota on ${fmtDay(t.start)}.`; }
  else if (to === 1) { fig.textContent = 'Tomorrow'; lbl.textContent = `${t.name} starts. Pack the passports.`; }
  else if (to <= 0 && -to < total) { fig.textContent = `Day ${1 - to} of ${total}`; lbl.textContent = `${t.name}. Open today's plan.`; }
  else { fig.textContent = t.name; lbl.textContent = 'Trip complete'; }
}
const fmtDay = iso => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso + 'T00:00Z'));

async function bookingsTile() {
  const doc = await LocalDoc('trips').read();
  if (!doc) return;
  const list = tripBookings(doc).filter(b => b.rec.status !== 'cancelled');
  const done = list.filter(b => b.rec.status === 'booked' || b.rec.status === 'paid').length;
  const docs = list.reduce((n, b) => n + (b.rec.files || []).length, 0);
  document.getElementById('bkFigure').textContent = `${done} of ${list.length}`;
  document.getElementById('bkLabel').textContent = `booked · ${docs} document${docs === 1 ? '' : 's'} on this device`;
}

async function convTile() {
  const [live, trip] = await Promise.all([Converter.readLive(), LocalDoc('trips').read().catch(() => null)]);
  const saved = trip?.rates?.egp || Converter.SHIPPED.EGP;
  const useLive = live?.inrPer?.EGP && live.fetchedAt >= Converter.stamp(saved);
  const rate = useLive ? live.inrPer.EGP : +saved.inr;
  const on = iso => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso.length === 10 ? iso + 'T12:00Z' : iso));
  document.getElementById('convFigure').textContent = '₹' + rate.toFixed(2);
  document.getElementById('convLabel').textContent = `for 1 Egyptian pound · ${useLive ? `live, ${on(live.fetchedAt)}`
    : saved.editedAt ? `your rate, ${on(saved.editedAt)}` : `saved, ${on(saved.checked)}`}`;
}

async function finTile() {
  const doc = await LocalDoc('fintracktor').read();
  if (!doc || !Array.isArray(doc.expenses)) return;
  const month = ymd(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone).slice(0, 7);
  const spent = doc.expenses.filter(x => String(x.date).startsWith(month)).reduce((s, x) => s + (+x.amount || 0), 0);
  const cur = doc.currency || 'INR';
  const sym = { INR: '₹', USD: '$', EUR: '€', GBP: '£' }[cur] || '';
  const fmt = n => sym + new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en-US').format(Math.round(n));
  const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long' }).format(new Date());
  document.getElementById('finFigure').textContent = fmt(spent);
  document.getElementById('finLabel').textContent = doc.budget > 0
    ? `spent in ${monthName}, of ${fmt(doc.budget)}` : `spent in ${monthName}`;
}

/* ── where the app opens ───────────────────────────────────────────────── */
function paintLaunch() {
  const v = pref.get('launch') || 'catalog';
  document.querySelectorAll('[data-launch]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.launch === v)));
}
document.getElementById('launch').addEventListener('click', e => {
  const b = e.target.closest('[data-launch]'); if (!b) return;
  pref.set('launch', b.dataset.launch); paintLaunch();
  const say = { catalog: 'The app will open on this page.', last: 'The app will open where you left off.',
    trips: 'The app will open on Trips.', fintracktor: 'The app will open on Fintracktor.', bookings: 'The app will open on Bookings.',
    convert: 'The app will open on the converter.' }[b.dataset.launch];
  toast(say);
});

/* Before the studio existed, Fintracktor's "Open the keypad on launch" made a
   Back Tap land on a new expense. The first time the studio runs, carry that
   choice over, so the shortcut keeps doing what it did. */
async function migrateLaunch() {
  if (pref.get('launch') !== null) return;
  let wantsKeypad = false;
  try { wantsKeypad = !!(await LocalDoc('fintracktor').read())?.openToSheet; } catch {}
  pref.set('launch', wantsKeypad ? 'fintracktor' : 'catalog');
  paintLaunch();
  if (wantsKeypad && !window.__askedForCatalog) location.replace('/fintracktor/');
}

/* A browser tab can change only the hash; pass a quick-add on just the same. */
addEventListener('hashchange', () => {
  if (new URLSearchParams(location.hash.slice(1)).has('spend')) location.replace('/fintracktor/' + location.hash);
});

document.querySelectorAll('[data-app]').forEach(a => a.addEventListener('click', () => pref.set('last', a.dataset.app)));

/* ── toast ─────────────────────────────────────────────────────────────── */
let toastTimer;
function toast(msg, action, fn) {
  const box = document.getElementById('toast');
  box.querySelector('.msg').textContent = msg;
  const btn = box.querySelector('button');
  btn.hidden = !action;
  if (action) { btn.textContent = action; btn.onclick = () => { box.classList.remove('is-on'); fn(); }; }
  box.classList.add('is-on');
  clearTimeout(toastTimer);
  if (!action) toastTimer = setTimeout(() => box.classList.remove('is-on'), 3000);
}

/* ── service worker: offline for every app, and a prompt when a deploy lands */
if ('serviceWorker' in navigator) {
  let hadWorker = !!navigator.serviceWorker.controller, reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadWorker) { hadWorker = true; return; }
    if (reloading) return; reloading = true; location.reload();
  });
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      reg.addEventListener('updatefound', () => {
        const sw = reg.installing;
        sw?.addEventListener('statechange', () => {
          if (sw.state === 'installed' && navigator.serviceWorker.controller)
            toast('A new version is ready.', 'Reload', () => sw.postMessage({ type: 'SKIP_WAITING' }));
        });
      });
    } catch {}
  });
}

paintLaunch();
migrateLaunch();
tripsTile().catch(() => {});
finTile().catch(() => {});
convTile().catch(() => {});
bookingsTile().catch(() => {});
