/* Bookings: every hotel, taxi, tour and flight of the trip, day by day, with
   up to three documents each (a PDF or a photo), kept on this device.

   It is a second view of the Trips document (LocalDoc 'trips'): a hotel here
   is a stay there, a taxi is a journey by car, a tour is a ticket or activity
   or a day trip. Each change reads the document afresh, changes that one
   record and writes it back, so Bookings and Trips never undo each other.
   Documents are Blobs in the same database's files store. Nothing is fetched
   and nothing is sent. */
'use strict';

const store = LocalDoc('trips');
let S = null;                    // the trip document
let filter = 'all';              // a lane, or all
let shownKey = null;             // the booking in the sheet, if any

/* ── helpers ───────────────────────────────────────────────────────────── */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmtN = (n, loc = 'en-IN') => new Intl.NumberFormat(loc, { maximumFractionDigits: 2 }).format(n);
const money = (n, cur) => n == null || n === '' ? '' : cur === 'EGP' ? 'EGP ' + fmtN(n, 'en-US') : cur === 'USD' ? 'US$' + fmtN(n, 'en-US') : '₹' + fmtN(n);
const parseNum = v => { const s = String(v ?? '').replace(/[^\d.]/g, ''); return s === '' ? null : Number(s); };
const kb = n => n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

const IST = 'Asia/Kolkata', CAI = 'Africa/Cairo';
const TZ_LABEL = { 'Asia/Kolkata': 'IST', 'Africa/Cairo': 'Cairo', 'Asia/Kuwait': 'Kuwait' };
const TZ_OPTIONS = [['Africa/Cairo', 'Egypt (Cairo)'], ['Asia/Kolkata', 'India (IST)'], ['Asia/Kuwait', 'Kuwait']];
const tzl = tz => TZ_LABEL[tz] || tz;
const Dt = iso => new Date(iso + 'T00:00:00Z');
const fmtD = (iso, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(Dt(iso));
const dayShort = iso => fmtD(iso, { weekday: 'short', day: 'numeric', month: 'short' });
const dayLong = iso => fmtD(iso, { weekday: 'long', day: 'numeric', month: 'long' });
const addDays = (iso, n) => new Date(Dt(iso).getTime() + n * 864e5).toISOString().slice(0, 10);
function nowIn(tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
function offsetMin(tz, ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms) / 6e4;
}
function toUTC(date, time, tz) {
  if (!date || !time) return null;
  const [Y, M, D] = date.split('-').map(Number), [h, m] = time.split(':').map(Number);
  const guess = Date.UTC(Y, M - 1, D, h, m);
  return guess - offsetMin(tz, guess) * 6e4;
}

/* ── labels and icons ──────────────────────────────────────────────────── */
const STATUS = { research: ['Not booked yet', ''], shortlisted: ['Shortlisted', 'accent'], booked: ['Booked', 'ok'], paid: ['Paid', 'ok'], cancelled: ['Cancelled', 'bad'] };
const isDone = r => r.status === 'booked' || r.status === 'paid';
const LANES = {
  hotel: { label: 'Hotels', one: 'Hotel', icon: 'bed', add: 'Check in, nights, reference and the hotel\'s phone' },
  taxi: { label: 'Taxis', one: 'Taxi or transfer', icon: 'car', add: 'Pickup place and time, the driver or company, their phone' },
  tour: { label: 'Tours and tickets', one: 'Tour or ticket', icon: 'ticket', add: 'A guided tour, a boat, a timed ticket or an experience' },
  travel: { label: 'Flights and trains', one: 'Flight or train', icon: 'flight', add: 'Times in each zone, the PNR or booking reference, seats' },
};
const P = {
  bed: '<path d="M3 18V7M3 13h18v5M21 13a3 3 0 0 0-3-3h-7v3"/><circle cx="7" cy="10.5" r="1.6"/>',
  car: '<path d="M4 16.5V12l2-5h12l2 5v4.5"/><path d="M3.5 12h17v4.5h-17zM6.5 19v-2.5M17.5 19v-2.5"/>',
  ticket: '<path d="M4 8.5V6h16v2.5a2.5 2.5 0 0 0 0 5V16H4v-2.5a2.5 2.5 0 0 0 0-5z"/><path d="M13 6v10" stroke-dasharray="2 2"/>',
  flight: '<path d="M10.5 13.5 3 11l1.5-1.5 7.5 1L17 5.5a1.9 1.9 0 0 1 2.7 2.7L14.5 13l1 7.5L14 22l-2.5-7.5L8 17.5V21l-1.5 1-1-3.5L2 17.5 3 16h3.5z"/>',
  train: '<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 11h12M9 20l-2 2M15 20l2 2M9 16.5v2M15 16.5v2"/>',
  bus: '<rect x="4.5" y="3.5" width="15" height="14" rx="2.5"/><path d="M4.5 11h15M8 20.5v-3M16 20.5v-3"/>',
  boat: '<path d="M3 15h18l-2.5 4h-13z"/><path d="M12 3v12M12 4l6 8h-6"/>',
  file: '<path d="M7 3.5h7l4 4V20.5H7z"/><path d="M14 3.5V8h4"/>',
  clip: '<path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4L15 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  phone: '<path d="M5 4h3.5l1.5 4.5-2 1.5a11 11 0 0 0 6 6l1.5-2L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5C10.8 20 4 13.2 3.5 5.6A1.5 1.5 0 0 1 5 4z"/>',
  link: '<path d="M10 13.5a4.5 4.5 0 0 0 6.4 0l2.6-2.6a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10.5a4.5 4.5 0 0 0-6.4 0L5 13.1a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  up: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  shield: '<path d="M12 3l7 3v6c0 4.4-3 8-7 9-4-1-7-4.6-7-9V6z"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
};
const ico = (n, s = 20, w = 1.7) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.file}</svg>`;
const pill = st => { const [t, tone] = STATUS[st] || STATUS.research; return `<span class="ui-status${tone ? ' ui-status--' + tone : ''}">${t}</span>`; };
const iconOf = b => b.kind === 'leg' && b.lane !== 'taxi' ? (P[b.rec.mode] ? b.rec.mode : LANES[b.lane].icon) : LANES[b.lane].icon;
const mapUrl = (q, tz) => q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q + (tz === IST ? ', India' : ', Egypt'))}` : '';

/* ── the model ─────────────────────────────────────────────────────────── */
const MAX_DOCS = 3;
const all = () => tripBookings(S);
const byKey = (doc, key) => { const [kind, id] = key.split(':'); return (doc[{ stay: 'stays', leg: 'legs', act: 'activities' }[kind]] || []).find(r => r.id === id); };
const find = key => all().find(b => b.key === key);
const dayTz = date => S.days.find(d => d.date === date)?.tz || CAI;
const nightsOf = r => Math.max(1, +r.nights || 1);
const titleOf = b => b.kind === 'stay' ? (b.rec.name || `Hotel in ${b.rec.city}`) : b.kind === 'act' ? b.rec.name : `${b.rec.from} → ${b.rec.to}`;

// An activity's time: its own, or the matching stop in that day's plan.
function actTime(a) {
  if (a.time) return { time: a.time, fromPlan: false };
  const it = S.days.find(d => d.date === a.date)?.items.find(i => i.time && i.place && i.place === a.place);
  return it ? { time: it.time, fromPlan: true } : { time: '', fromPlan: false };
}

// Each booking as the moments it puts on the calendar.
function events() {
  const ev = [];
  for (const b of all()) {
    const r = b.rec;
    if (b.kind === 'stay') {
      const n = nightsOf(r), out = addDays(r.checkIn, n);
      ev.push({ b, date: r.checkIn, type: 'in', time: r.checkInTime || '', tz: dayTz(r.checkIn), n });
      for (let k = 1; k < n; k++) ev.push({ b, date: addDays(r.checkIn, k), type: 'night', night: k + 1, n });
      ev.push({ b, date: out, type: 'out', time: r.checkOutTime || '', tz: dayTz(out) });
    } else if (b.kind === 'leg') {
      ev.push({ b, date: r.depDate, type: 'dep', time: r.depTime || '', tz: r.depTz || CAI });
      if (r.arrDate && r.arrDate !== r.depDate) ev.push({ b, date: r.arrDate, type: 'arr', time: r.arrTime || '', tz: r.arrTz || CAI });
    } else {
      const t = actTime(r);
      ev.push({ b, date: r.date, type: 'act', time: t.time, fromPlan: t.fromPlan, tz: dayTz(r.date) });
    }
  }
  return ev;
}
// Within a day: leaving a hotel first, then by the clock (across zones),
// then what has no time yet, and where you sleep last.
function rank(e) {
  if (e.time) return [1, toUTC(e.date, e.time, e.tz)];
  if (e.type === 'out') return [0, 0];
  if (e.type === 'in' || e.type === 'night') return [3, 0];
  return [2, 0];
}
const byRank = (a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || x[1] - y[1]; };

function counts() {
  const c = { all: [0, 0], docs: 0, bytes: 0 };
  for (const k of Object.keys(LANES)) c[k] = [0, 0];
  for (const b of all()) {
    c.docs += (b.rec.files || []).length; c.bytes += (b.rec.files || []).reduce((s, f) => s + (f.size || 0), 0);
    if (b.rec.status === 'cancelled') continue;
    c[b.lane][1]++; c.all[1]++;
    if (isDone(b.rec)) { c[b.lane][0]++; c.all[0]++; }
  }
  return c;
}

/* ── storage: read fresh, change one record, write ─────────────────────── */
async function load() {
  const doc = await store.read();
  S = tripNormalise(doc);
  if (!doc || JSON.stringify(doc) !== JSON.stringify(S)) await store.write(S);
}
async function mutate(fn) {
  const doc = tripNormalise(await store.read());
  const out = await fn(doc);
  await store.write(doc);
  S = doc;
  render();
  return out;
}

/* ═══ PAGE ════════════════════════════════════════════════════════════════ */
function render() {
  const days = S.days.map(d => d.date);
  const ev = events();
  const c = counts();
  $('#topSub').textContent = `${S.trip.name} · ${fmtD(days[0], { day: 'numeric' })}–${fmtD(days.at(-1), { day: 'numeric', month: 'short' })}`;
  const dates = [...new Set([...days, ...ev.map(e => e.date)])].sort();
  const shown = ev.filter(e => filter === 'all' || e.b.lane === filter);

  $('#main').innerHTML = `
  <header class="bk-hero ui-wrap">
    <p class="ui-eyebrow">${esc(S.trip.name)} · ${fmtD(days[0], { day: 'numeric', month: 'long' })} to ${fmtD(days.at(-1), { day: 'numeric', month: 'long', year: 'numeric' })}</p>
    <h1 class="ui-title">Bookings</h1>
    <p class="ui-lead">${c.all[0]} of ${c.all[1]} booked, ${c.docs} document${c.docs === 1 ? '' : 's'} attached. Add up to ${MAX_DOCS} to each booking, a PDF or a photo: they stay on this device and open without a connection.</p>
  </header>

  <div class="bk-layout ui-wrap">
    <aside class="bk-side">
      <div class="bk-lanes" role="group" aria-label="Show">
        ${Object.entries(LANES).map(([k, L]) => `<button class="bk-lane" data-act="filter" data-lane="${k}" aria-pressed="${filter === k}">
          <span class="bk-lane__icon">${ico(L.icon, 18)}</span>
          <span class="bk-lane__n fig">${c[k][0]} of ${c[k][1]}</span>
          <span class="bk-lane__l">${L.label} booked</span></button>`).join('')}
      </div>
      ${timeline(days, ev)}
      <p class="bk-legend">${ico('bed', 14)} bars are hotel nights · <span class="bk-mk is-done"></span> all booked · <span class="bk-mk"></span> something still to book</p>
      ${filter !== 'all' ? `<p class="bk-showing">Showing ${LANES[filter].label.toLowerCase()} only. <button class="bk-link" data-act="filter" data-lane="all">Show everything</button></p>` : ''}
    </aside>

    <div class="bk-days">
      ${dates.map(d => dayHTML(d, shown.filter(e => e.date === d).sort(byRank))).join('')}
    </div>
  </div>

  <p class="bk-foot ui-wrap">${ico('shield', 15)} <span>Saved on this device only. Nothing here is sent anywhere. Documents are kept in this app's storage, so back them up before you change phones or clear the browser: the menu at the top saves one file with everything.</span></p>`;
  watchDays();
}

/* The timeline: one column a day, a row for each kind of booking. Hotel nights
   run from the middle of the check-in day to the middle of the check-out day. */
function timeline(days, ev) {
  const n = days.length, col = i => 2 + 2 * i;
  const today = S.days.find(d => nowIn(d.tz).date === d.date)?.date;
  const rows = ['hotel', 'taxi', 'tour', 'travel'];
  const cells = [];
  days.forEach((d, i) => {
    cells.push(`<button class="bk-tl__day${d === today ? ' is-today' : ''}" data-act="day" data-date="${d}" style="grid-column:${col(i)} / span 2" aria-label="${dayLong(d)}">
      <span>${fmtD(d, { weekday: 'short' }).slice(0, 2)}</span><b class="fig">${fmtD(d, { day: 'numeric' })}</b></button>`);
    cells.push(`<span class="bk-tl__col" data-col="${d}" style="grid-column:${col(i)} / span 2"></span>`);
  });
  rows.forEach((lane, r) => {
    const row = r + 2;
    cells.push(`<span class="bk-tl__lane" style="grid-row:${row}" title="${LANES[lane].label}">${ico(LANES[lane].icon, 15)}</span>`);
    if (lane === 'hotel') {
      for (const b of all().filter(x => x.lane === 'hotel' && x.rec.status !== 'cancelled')) {
        const a = days.indexOf(b.rec.checkIn); if (a < 0) continue;
        const z = Math.min(a + nightsOf(b.rec), n - 0.5);
        cells.push(`<button class="bk-tl__stay${isDone(b.rec) ? ' is-done' : ''}" data-act="open" data-key="${b.key}" style="grid-row:${row}; grid-column:${col(a) + 1} / ${Math.round(col(z) + 1)}" aria-label="${esc(titleOf(b))}, ${nightsOf(b.rec)} night${nightsOf(b.rec) > 1 ? 's' : ''}">
          <span>${esc(b.rec.city)}</span></button>`);
      }
      return;
    }
    days.forEach((d, i) => {
      const here = ev.filter(e => e.date === d && e.b.lane === lane && e.type !== 'arr' && e.b.rec.status !== 'cancelled');
      if (!here.length) return;
      const done = here.every(e => isDone(e.b.rec));
      cells.push(`<button class="bk-tl__mk" data-act="day" data-date="${d}" data-lane="${lane}" style="grid-row:${row}; grid-column:${col(i)} / span 2"
        aria-label="${dayShort(d)}: ${here.length} ${LANES[lane].label.toLowerCase()}, ${done ? 'all booked' : 'not all booked'}"><span class="bk-mk${done ? ' is-done' : ''}">${here.length > 1 ? here.length : ''}</span></button>`);
    });
  });
  return `<div class="bk-tl" style="grid-template-columns: 26px repeat(${2 * n}, minmax(0, 1fr))">${cells.join('')}</div>`;
}

function dayHTML(date, list) {
  const d = S.days.find(x => x.date === date);
  const idx = S.days.findIndex(x => x.date === date);
  const todo = list.filter(e => e.type !== 'night' && e.type !== 'arr' && e.b.rec.status !== 'cancelled' && !isDone(e.b.rec)).length;
  if (!list.length && filter !== 'all') return '';
  return `<section class="bk-day" id="d-${date}" data-date="${date}">
    <header class="bk-day__head">
      <h2 class="bk-day__title">${dayLong(date)}</h2>
      <p class="bk-day__sub">${idx >= 0 ? `Day ${idx + 1}${d.city ? ' · ' + esc(d.city) : ''}` : 'Outside the trip'}${todo ? ` · <span class="bk-todo">${todo} to book</span>` : list.length ? ' · all booked' : ''}</p>
    </header>
    ${list.length ? `<ol class="bk-evs">${list.map(evHTML).join('')}</ol>` : '<p class="bk-none">Nothing booked for this day.</p>'}
  </section>`;
}

function evHTML(e) {
  const b = e.b, r = b.rec, docs = (r.files || []).length;
  const state = r.status === 'cancelled' ? 'is-cancelled' : isDone(r) ? 'is-done' : 'is-open';
  const ref = r.ref ? `Ref ${esc(r.ref)}` : '';
  let title = esc(titleOf(b)), meta = [];
  if (e.type === 'in') { title = `Check in: ${title}`; meta.push(`${e.n} night${e.n > 1 ? 's' : ''}`, r.name ? esc(r.area || r.city) : 'hotel not chosen yet'); }
  else if (e.type === 'night') { title = `Tonight: ${title}`; meta.push(`Night ${e.night} of ${e.n}`); }
  else if (e.type === 'out') { title = `Check out: ${title}`; }
  else if (e.type === 'arr') { title = `Arrive: ${esc(r.to)}`; meta.push(`${esc(r.from)} → ${esc(r.to)}, left ${dayShort(r.depDate)}${r.depTime ? ' ' + r.depTime + ' ' + tzl(r.depTz) : ''}`); }
  else if (e.type === 'dep') {
    meta.push(esc([r.operator, r.number].filter(Boolean).join(' ')) || (b.lane === 'taxi' && !isDone(r) ? 'Driver not booked yet' : ''));
    if (r.arrTime) meta.push(`arrives ${r.arrTime} ${tzl(r.arrTz)}${r.arrDate !== r.depDate ? ' on ' + dayShort(r.arrDate) : ''}`);
  } else {
    if (e.fromPlan) meta.push('Time from the day plan');
    meta.push(esc(isDone(r) ? r.place : r.need || r.place));
  }
  if (ref && e.type !== 'night') meta.push(ref);
  const time = e.time ? `<b class="fig">${e.time}</b><small>${tzl(e.tz)}</small>`
    : `<small>${{ out: 'Morning', in: 'Tonight', night: 'Tonight' }[e.type] || 'No time yet'}</small>`;
  return `<li class="bk-ev ${state}${e.type === 'night' ? ' is-night' : ''}" data-lane="${b.lane}">
    <span class="bk-ev__time">${time}</span>
    <span class="bk-ev__node" aria-hidden="true"></span>
    <button class="bk-ev__card" data-act="open" data-key="${b.key}">
      <span class="bk-ev__icon">${ico(iconOf(b), 18)}</span>
      <span class="bk-ev__main"><span class="bk-ev__title">${title}</span>${meta.filter(Boolean).length ? `<span class="bk-ev__meta">${meta.filter(Boolean).join(' · ')}</span>` : ''}</span>
      <span class="bk-ev__end">${e.type === 'night' ? '' : pill(r.status)}${docs ? `<span class="bk-clip" aria-label="${docs} document${docs > 1 ? 's' : ''}">${ico('clip', 14)}${docs}</span>` : ''}</span>
    </button>
  </li>`;
}

let observer;
function watchDays() {
  observer?.disconnect();
  if (!('IntersectionObserver' in window)) return;
  observer = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) markDay(e.target.dataset.date);
  }, { rootMargin: '-25% 0px -70% 0px' });
  document.querySelectorAll('.bk-day').forEach(s => observer.observe(s));
}
function markDay(date) {
  document.querySelectorAll('.bk-tl__day').forEach(b => b.setAttribute('aria-current', String(b.dataset.date === date)));
  document.querySelectorAll('.bk-tl__col').forEach(c => c.classList.toggle('is-on', c.dataset.col === date));
}
function goDay(date) {
  const el = document.getElementById('d-' + date);
  if (!el) { if (filter !== 'all') { filter = 'all'; render(); return goDay(date); } return; }
  const top = el.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-h') || 56) - 12;
  scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  markDay(date);
  history.replaceState(null, '', '#d=' + date);
}

/* ═══ SHEET ═══════════════════════════════════════════════════════════════ */
const sheet = $('#sheet'), scrim = $('#scrim');
function openSheet(title, html, onMount) {
  $('#sheetTitle').textContent = title;
  $('#sheetBody').innerHTML = html;
  $('#sheetBody').scrollTop = 0;
  sheet.hidden = false;
  document.documentElement.classList.add('is-locked');
  requestAnimationFrame(() => { sheet.classList.add('is-on'); scrim.classList.add('is-on'); });
  onMount?.($('#sheetBody'));
}
function closeSheet() {
  shownKey = null;
  sheet.classList.remove('is-on'); scrim.classList.remove('is-on');
  document.documentElement.classList.remove('is-locked');
  setTimeout(() => { if (!sheet.classList.contains('is-on')) sheet.hidden = true; }, 280);
}
scrim.addEventListener('click', closeSheet);
(() => { // drag the grab handle down to close
  let y0 = null, dy = 0;
  const grab = $('.ui-sheet__grab');
  grab.addEventListener('pointerdown', e => { y0 = e.clientY; dy = 0; grab.setPointerCapture(e.pointerId); sheet.style.transition = 'none'; });
  grab.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; });
  grab.addEventListener('pointerup', () => { sheet.style.transition = ''; sheet.style.transform = ''; if (dy > 90) closeSheet(); y0 = null; });
})();

/* ── one booking: its facts, its documents, its status ─────────────────── */
function whenText(b) {
  const r = b.rec;
  if (b.kind === 'stay') {
    const out = addDays(r.checkIn, nightsOf(r));
    return `${dayShort(r.checkIn)}${r.checkInTime ? ' from ' + r.checkInTime : ''} → ${dayShort(out)}${r.checkOutTime ? ' by ' + r.checkOutTime : ''} · ${nightsOf(r)} night${nightsOf(r) > 1 ? 's' : ''}`;
  }
  if (b.kind === 'leg') {
    const dep = `${dayShort(r.depDate)}${r.depTime ? ' · ' + r.depTime + ' ' + tzl(r.depTz) : ' · time not set'}`;
    const arr = r.arrTime ? ` → ${r.arrDate !== r.depDate ? dayShort(r.arrDate) + ' ' : ''}${r.arrTime} ${tzl(r.arrTz)}` : '';
    return dep + arr;
  }
  const t = actTime(r);
  return `${dayShort(r.date)}${t.time ? ` · ${t.time} ${tzl(dayTz(r.date))}${t.fromPlan ? ' (from the day plan)' : ''}` : ' · time not set'}`;
}
function fact(icon, label, value, extra = '') {
  return value ? `<div class="ui-row bk-fact"><span class="bk-fact__label">${label}</span><span class="bk-fact__value">${value}</span>${extra}</div>` : '';
}

function showBooking(key) {
  const b = find(key);
  if (!b) { closeSheet(); return; }
  shownKey = key;
  const r = b.rec, files = r.files || [];
  const where = b.kind === 'stay' ? [r.name, r.area || r.city].filter(Boolean).join(', ') : b.kind === 'act' ? r.place : '';
  const whereTz = b.kind === 'act' ? dayTz(r.date) : CAI;
  const html = `<div class="bk-detail">
    <p class="bk-detail__kind">${ico(iconOf(b), 16)} ${LANES[b.lane].one}</p>
    <div class="bk-status" role="group" aria-label="Booking status">
      ${[['research', 'To book'], ['booked', 'Booked'], ['paid', 'Paid'], ['cancelled', 'Cancelled']].map(([k, l]) =>
        `<button class="ui-chip" data-act="status" data-status="${k}" aria-pressed="${r.status === k || (k === 'research' && r.status === 'shortlisted')}">${l}</button>`).join('')}
    </div>
    <div class="ui-rows bk-facts">
      ${fact('', 'When', esc(whenText(b)))}
      ${fact('', 'Where', esc(where), where ? `<a class="ui-square bk-fact__act" href="${esc(mapUrl(where, whereTz))}" target="_blank" rel="noopener noreferrer" aria-label="Open in Maps">${ico('pin', 18)}</a>` : '')}
      ${b.kind === 'leg' ? fact('', 'Route', `${esc(r.from)} → ${esc(r.to)}`) : ''}
      ${fact('', 'Reference', r.ref ? `<span class="fig">${esc(r.ref)}</span>` : '', r.ref ? `<button class="ui-square bk-fact__act" data-act="copy" data-text="${esc(r.ref)}" aria-label="Copy the reference">${ico('copy', 18)}</button>` : '')}
      ${fact('', b.kind === 'stay' ? 'Hotel' : 'With', esc(b.kind === 'stay' ? '' : [r.operator, r.number].filter(Boolean).join(' ')))}
      ${fact('', 'Phone', esc(r.phone), r.phone ? `<a class="ui-square bk-fact__act" href="tel:${esc(String(r.phone).replace(/[^\d+]/g, ''))}" aria-label="Call">${ico('phone', 18)}</a>` : '')}
      ${fact('', 'Seats', esc(r.seat))}
      ${fact('', 'Price', esc(b.kind === 'stay' ? money(r.price, 'INR') : money(r.price, r.cur || (b.kind === 'act' ? 'EGP' : 'INR'))) + (b.kind === 'act' && r.price ? (r.per === 'group' ? ' for both' : ' each') : ''))}
      ${b.kind === 'act' && !isDone(r) ? fact('', 'How to book', esc(r.need)) : ''}
      ${fact('', 'Notes', esc(r.note))}
      ${r.url ? `<a class="ui-row bk-fact" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer"><span class="bk-fact__label">Booking page</span><span class="bk-fact__value bk-fact__link">${esc(r.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</span>${ico('link', 16)}</a>` : ''}
    </div>
    <button class="ui-btn ui-btn--outline ui-btn--block" data-act="edit" data-key="${key}">Edit the details</button>

    <h3 class="bk-sub">Documents <span class="ui-meta">${files.length} of ${MAX_DOCS}</span></h3>
    ${files.length ? `<div class="bk-docs">${files.map(f => docTile(f)).join('')}</div>` : '<p class="ui-meta bk-docs__none">The confirmation, a voucher, an e-ticket: a PDF or a photo. Up to three, kept on this device.</p>'}
    ${files.length < MAX_DOCS
      ? `<button class="ui-btn ui-btn--block" data-act="doc-add" data-key="${key}">${ico('plus', 18, 2)} Add a PDF or photo</button>`
      : `<p class="ui-meta bk-docs__full">${MAX_DOCS} of ${MAX_DOCS}. Remove one to add another.</p>`}
  </div>`;
  const wasOpen = sheet.classList.contains('is-on') && $('#sheetTitle').textContent === titleOf(b);
  const keep = wasOpen ? $('#sheetBody').scrollTop : 0;
  openSheet(titleOf(b), html, body => { body.scrollTop = keep; fillThumbs(body); });
}

const thumbs = new Map();    // file id → object URL, while the page is open
function docTile(f) {
  const isImg = /^image\//.test(f.type);
  return `<div class="bk-doc">
    <button class="bk-doc__open" data-act="doc-open" data-file="${f.id}" aria-label="Open ${esc(f.name)}">
      <span class="bk-doc__thumb">${isImg ? `<img data-thumb="${f.id}" alt="">` : `${ico('file', 26, 1.5)}<b>PDF</b>`}</span>
      <span class="bk-doc__name">${esc(f.name)}</span>
      <span class="bk-doc__size">${isImg ? 'Photo' : 'PDF'} · ${kb(f.size || 0)}</span>
    </button>
    <button class="bk-doc__rm" data-act="doc-rm" data-file="${f.id}" aria-label="Remove ${esc(f.name)}">${ico('close', 14, 2)}</button>
  </div>`;
}
async function fillThumbs(root) {
  for (const img of root.querySelectorAll('img[data-thumb]')) {
    const id = img.dataset.thumb;
    if (!thumbs.has(id)) {
      const blob = await store.getFile(id).catch(() => null);
      if (!blob) { img.closest('.bk-doc__thumb').innerHTML = '<small>Missing</small>'; continue; }
      thumbs.set(id, URL.createObjectURL(blob));
    }
    img.src = thumbs.get(id);
  }
}

/* ── documents ─────────────────────────────────────────────────────────── */
const fileOk = f => /^image\//.test(f.type) || /pdf$/.test(f.type) || /\.pdf$/i.test(f.name);
function addDocs(key) {
  const inp = $('#fileIn');
  inp.accept = 'application/pdf,.pdf,image/*';
  inp.multiple = true;
  inp.onchange = async () => {
    const picked = [...inp.files]; inp.value = '';
    if (!picked.length) return;
    const b = find(key); if (!b) return;
    const room = MAX_DOCS - (b.rec.files || []).length;
    const notes = [];
    const ok = picked.filter(f => { if (!fileOk(f)) { notes.push(`${f.name} is not a PDF or a photo`); return false; }
      if (f.size > 15 * 1024 * 1024) { notes.push(`${f.name} is over 15 MB`); return false; } return true; });
    if (ok.length > room) notes.push(`only ${room} more fit${room === 1 ? 's' : ''} on this booking`);
    const take = ok.slice(0, Math.max(0, room));
    const metas = [];
    for (const f of take) {
      const id = uid('f');
      try { await store.putFile(id, f); } catch { toast('This browser will not store files here. Try the installed app.'); return; }
      metas.push({ id, name: f.name || 'Photo', type: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : 'image/jpeg'), size: f.size, added: new Date().toISOString() });
    }
    if (metas.length) await mutate(doc => { const r = byKey(doc, key); r.files = [...(r.files || []), ...metas]; });
    showBooking(key);
    try { await navigator.storage?.persist?.(); } catch {}
    toast(metas.length ? `Saved on this device: ${metas.length} document${metas.length > 1 ? 's' : ''}.${notes.length ? ' Not added: ' + notes.join('; ') + '.' : ''}` : `Not added: ${notes.join('; ')}.`);
  };
  inp.click();
}
async function removeDoc(btn) {
  if (!btn.dataset.armed) { btn.dataset.armed = '1'; btn.classList.add('is-armed'); btn.innerHTML = 'Remove?'; return; }
  const id = btn.dataset.file, key = shownKey;
  await store.deleteFile(id);
  if (thumbs.has(id)) { URL.revokeObjectURL(thumbs.get(id)); thumbs.delete(id); }
  await mutate(doc => { const r = byKey(doc, key); r.files = (r.files || []).filter(f => f.id !== id); });
  showBooking(key);
  toast('Removed from this device.');
}

/* A document opens here, full screen: a photo as itself, a PDF in the
   browser's own viewer. Share or save hands it to the phone, for Files,
   WhatsApp or a printer. */
let viewing = null;
async function openDoc(id) {
  const b = find(shownKey); const f = (b?.rec.files || []).find(x => x.id === id);
  const blob = await store.getFile(id).catch(() => null);
  if (!f || !blob) { toast('That document is no longer on this device.'); return; }
  const url = URL.createObjectURL(blob);
  viewing = { f, blob, url };
  $('#viewerName').textContent = f.name;
  $('#viewerBody').innerHTML = /^image\//.test(f.type)
    ? `<img src="${url}" alt="${esc(f.name)}">`
    : `<iframe src="${url}" title="${esc(f.name)}"></iframe><p class="bk-viewer__hint">If the PDF does not show here, use Share or save to open it in another app.</p>`;
  $('#viewer').hidden = false;
  document.documentElement.classList.add('is-viewing');
}
function closeDoc() {
  if (!viewing) return;
  $('#viewer').hidden = true; $('#viewerBody').innerHTML = '';
  document.documentElement.classList.remove('is-viewing');
  const { url } = viewing; viewing = null;
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function shareDoc() {
  if (!viewing) return;
  const { f, blob } = viewing;
  const file = new File([blob], f.name, { type: f.type || blob.type });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: f.name }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  const a = Object.assign(document.createElement('a'), { href: viewing.url, download: f.name });
  document.body.appendChild(a); a.click(); a.remove();
}

/* ── forms ─────────────────────────────────────────────────────────────── */
const CUR_OPTS = [['EGP', 'EGP'], ['INR', '₹'], ['USD', 'US$']];
const statusField = { k: 'status', label: 'Status', type: 'chips', options: [['research', 'To book'], ['booked', 'Booked'], ['paid', 'Paid'], ['cancelled', 'Cancelled']] };
const noteField = { k: 'note', label: 'Notes', type: 'textarea', placeholder: 'Pickup instructions, what is included, the cancellation terms' };
function fieldsFor(kind, lane, rec) {
  if (kind === 'stay') return [
    { k: 'name', label: 'Hotel' },
    { k: 'city', label: 'City', half: true }, { k: 'area', label: 'Address or area', half: true },
    { k: 'checkIn', label: 'Check in', type: 'date', half: true }, { k: 'nights', label: 'Nights', type: 'number', half: true },
    { k: 'checkInTime', label: 'Check-in from', type: 'time', half: true }, { k: 'checkOutTime', label: 'Check out by', type: 'time', half: true },
    { k: 'ref', label: 'Booking reference', half: true }, { k: 'phone', label: 'Hotel phone', type: 'tel', half: true },
    { k: 'price', label: 'Total with taxes, ₹', type: 'money', half: true }, { k: 'room', label: 'Room', half: true },
    statusField, noteField];
  if (kind === 'act') return [
    { k: 'name', label: 'What' },
    { k: 'date', label: 'Day', type: 'date', half: true }, { k: 'time', label: 'Time, local', type: 'time', half: true },
    { k: 'place', label: 'Meeting point or place' },
    { k: 'operator', label: 'Operator or guide', half: true }, { k: 'phone', label: 'Their phone', type: 'tel', half: true },
    { k: 'ref', label: 'Booking reference', half: true }, { k: 'price', label: 'Price', type: 'money', half: true },
    { k: 'cur', label: 'Currency', type: 'select', options: CUR_OPTS, half: true }, { k: 'per', label: 'Price is', type: 'select', options: [['person', 'Each'], ['group', 'For both']], half: true },
    statusField, noteField];
  if (lane === 'travel') return [
    { k: 'mode', label: 'By', type: 'chips', options: [['flight', 'Flight'], ['train', 'Train'], ['bus', 'Bus']] },
    { k: 'from', label: 'From', half: true }, { k: 'to', label: 'To', half: true },
    { k: 'depDate', label: 'Leaves on', type: 'date', half: true }, { k: 'depTime', label: 'At', type: 'time', half: true },
    { k: 'depTz', label: 'Time zone there', type: 'select', options: TZ_OPTIONS },
    { k: 'arrDate', label: 'Arrives on', type: 'date', half: true }, { k: 'arrTime', label: 'At', type: 'time', half: true },
    { k: 'arrTz', label: 'Time zone there', type: 'select', options: TZ_OPTIONS },
    { k: 'operator', label: 'Airline or operator', half: true }, { k: 'number', label: 'Flight or train no.', half: true },
    { k: 'ref', label: 'PNR or booking reference', half: true }, { k: 'seat', label: 'Seats or berths', half: true },
    statusField, noteField];
  return [
    { k: 'from', label: lane === 'taxi' ? 'Pickup from' : 'From', half: true }, { k: 'to', label: lane === 'taxi' ? 'Drop at' : 'To', half: true },
    { k: 'depDate', label: 'Date', type: 'date', half: true }, { k: 'depTime', label: 'Pickup time', type: 'time', half: true },
    { k: 'depTz', label: 'Time zone', type: 'select', options: TZ_OPTIONS },
    { k: 'operator', label: lane === 'taxi' ? 'Company or driver' : 'Operator', half: true }, { k: 'phone', label: 'Their phone', type: 'tel', half: true },
    { k: 'ref', label: 'Booking reference', half: true }, { k: 'price', label: 'Price for both', type: 'money', half: true },
    { k: 'cur', label: 'Currency', type: 'select', options: CUR_OPTS, half: true },
    statusField, noteField];
}
function fieldHTML(f, v) {
  const val = v[f.k] ?? '', name = `name="${f.k}"`, lab = `<span class="ui-label">${f.label}</span>`;
  if (f.type === 'select') return `<label class="ui-field">${lab}<select class="ui-input" ${name}>${f.options.map(([k, l]) => `<option value="${esc(k)}" ${String(val) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  if (f.type === 'textarea') return `<label class="ui-field">${lab}<textarea class="ui-input" ${name} rows="3" placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea></label>`;
  if (f.type === 'chips') return `<div class="ui-field">${lab}<div class="bk-chips" data-chips="${f.k}">${f.options.map(([k, l]) => `<button type="button" class="ui-chip" data-v="${esc(k)}" aria-pressed="${String(val) === String(k) || (k === 'research' && val === 'shortlisted')}">${esc(l)}</button>`).join('')}</div></div>`;
  const type = { date: 'date', time: 'time', tel: 'tel' }[f.type] || 'text';
  const im = f.type === 'money' || f.type === 'number' ? 'inputmode="decimal"' : '';
  return `<label class="ui-field">${lab}<input class="ui-input" type="${type}" ${name} ${im} value="${esc(val)}" placeholder="${esc(f.placeholder || '')}" autocomplete="off"></label>`;
}
function formHTML(fields, v) {
  let out = '', i = 0;
  while (i < fields.length) {
    const f = fields[i];
    if (f.half && fields[i + 1]?.half) { out += `<div class="ui-grid2">${fieldHTML(f, v)}${fieldHTML(fields[i + 1], v)}</div>`; i += 2; continue; }
    out += fieldHTML(f, v); i++;
  }
  return out;
}
function readForm(root, fields) {
  const out = {};
  for (const f of fields) {
    if (f.type === 'chips') { out[f.k] = root.querySelector(`[data-chips="${f.k}"] [aria-pressed="true"]`)?.dataset.v ?? null; continue; }
    const el = root.querySelector(`[name="${f.k}"]`); if (!el) continue;
    out[f.k] = f.type === 'money' || f.type === 'number' ? parseNum(el.value) : el.value.trim();
  }
  return out;
}
// A long run of digits that passes the Luhn check is a card number: refused.
function looksLikeCard(text) {
  for (const m of String(text || '').matchAll(/(?:\d[ -]?){13,19}/g)) {
    const d = m[0].replace(/\D/g, '');
    if (d.length < 13 || d.length > 19) continue;
    let sum = 0;
    for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; }
    if (sum % 10 === 0) return true;
  }
  return false;
}

function blank(kind, lane, date) {
  const CAIz = dayTz(date);
  if (kind === 'stay') return { id: uid('s'), city: '', name: '', area: '', checkIn: date, nights: 1, checkInTime: '', checkOutTime: '', room: '', breakfast: '', cancellation: '', price: null, ref: '', phone: '', url: '', candidates: '', status: 'research', verify: 'traveller', note: '', files: [] };
  if (kind === 'act') return { id: uid('a'), name: '', place: '', date, time: '', operator: '', phone: '', ref: '', price: null, cur: 'EGP', per: 'group', placeholder: false, planned: true, optional: false, cut: null, need: '', status: 'research', verify: 'traveller', url: '', checked: '', note: '', files: [] };
  return { id: uid(lane === 'taxi' ? 't' : 'l'), mode: lane === 'taxi' ? 'car' : 'flight', from: '', to: '', depDate: date, depTime: '', depTz: CAIz, arrDate: date, arrTime: '', arrTz: CAIz,
    operator: '', phone: '', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cur: lane === 'taxi' ? 'EGP' : 'INR', cancellation: '', status: 'research', verify: 'traveller', url: '', note: '', files: [] };
}

function editBooking(key, lane, date) {
  const isNew = !key;
  const b = isNew ? null : find(key);
  const kind = isNew ? (lane === 'hotel' ? 'stay' : lane === 'tour' ? 'act' : 'leg') : b.kind;
  lane = isNew ? lane : b.lane;
  const rec = isNew ? blank(kind, lane, date) : b.rec;
  const fields = fieldsFor(kind, lane, rec);
  const value = { cur: kind === 'leg' ? 'INR' : 'EGP', per: 'person', ...rec, price: rec.price ?? '' };
  openSheet(isNew ? `New: ${LANES[lane].one.toLowerCase()}` : `Edit: ${titleOf(b)}`, `<form class="ui-form" novalidate>
      ${formHTML(fields, value)}
      <p class="ui-error" role="alert" hidden></p>
      <div class="bk-formbtns">
        <button class="ui-btn ui-btn--block" type="submit">${isNew ? 'Add the booking' : 'Save'}</button>
        ${isNew ? '' : `<button class="ui-btn ui-btn--outline ui-btn--block" type="button" data-back>Back to the booking</button>
        <button class="ui-btn ui-btn--danger ui-btn--block" type="button" data-del>Delete this booking</button>`}
      </div>
      ${isNew ? '<p class="ui-meta">Documents can be added once it is saved.</p>' : ''}
    </form>`, root => {
    const form = root.querySelector('form'), err = root.querySelector('.ui-error');
    const fail = m => { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: 'center' }); };
    root.querySelectorAll('[data-chips]').forEach(g => g.addEventListener('click', e => {
      const x = e.target.closest('[data-v]'); if (!x) return;
      g.querySelectorAll('[data-v]').forEach(y => y.setAttribute('aria-pressed', String(y === x)));
    }));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const v = readForm(root, fields);
      if (kind === 'stay' && !v.city && !v.name) return fail('Add the hotel or at least the city.');
      if (kind === 'stay' && !(v.nights >= 1)) return fail('At least one night.');
      if (kind === 'act' && !v.name) return fail('Say what it is.');
      if (kind === 'leg' && !(v.from && v.to)) return fail('Add where it starts and where it goes.');
      if (!(v.checkIn || v.date || v.depDate)) return fail('Add the date.');
      if (Object.values(v).some(looksLikeCard)) return fail('That looks like a card number. Keep card numbers out of this app.');
      if (kind === 'leg') {
        // A taxi or a tour keeps its length when its day moves.
        if (lane !== 'travel') { const span = rec.arrDate > rec.depDate ? Math.round((Dt(rec.arrDate) - Dt(rec.depDate)) / 864e5) : 0; v.arrDate = addDays(v.depDate, span); v.arrTz = v.depTz; }
        if (v.arrDate && v.arrDate < v.depDate) return fail('It cannot arrive before it leaves.');
      }
      if (isDone(v)) v.verify = 'traveller';        // you booked it, so the details are yours
      const k = isNew ? `${kind}:${rec.id}` : key;
      await mutate(doc => {
        if (isNew) doc[{ stay: 'stays', leg: 'legs', act: 'activities' }[kind]].push({ ...rec, ...v });
        else Object.assign(byKey(doc, key), v);
        if (kind === 'stay') doc.stays.sort((a, z) => a.checkIn.localeCompare(z.checkIn));
      });
      showBooking(k);
      toast(isNew ? 'Added.' : 'Saved.');
    });
    root.querySelector('[data-back]')?.addEventListener('click', () => showBooking(key));
    const del = root.querySelector('[data-del]');
    if (del) del.addEventListener('click', async () => {
      if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again to delete it and its documents'; return; }
      for (const f of rec.files || []) await store.deleteFile(f.id);
      await mutate(doc => { const coll = { stay: 'stays', leg: 'legs', act: 'activities' }[kind]; doc[coll] = doc[coll].filter(r => r.id !== rec.id); });
      closeSheet(); toast('Deleted.');
    });
  });
}

function addChooser(date) {
  openSheet('Add a booking', `<p class="ui-meta bk-addfor">For ${dayLong(date)}. You can change the day on the next screen.</p>
    <div class="ui-rows">${Object.entries(LANES).map(([k, L]) => `<button class="ui-row ui-row--iconed" data-act="new" data-lane="${k}" data-date="${date}">
      <span class="ui-row__icon">${ico(L.icon, 18)}</span>
      <span class="ui-row__main"><span class="ui-row__title">${L.one}</span><span class="ui-row__meta">${L.add}</span></span>
      <span class="ui-row__chev">${ico('chev', 18)}</span></button>`).join('')}</div>`);
}

function menuSheet() {
  const c = counts();
  openSheet('Back up and restore', `<div class="ui-rows">
      <button class="ui-row ui-row--iconed" data-act="backup"><span class="ui-row__icon">${ico('down', 18)}</span><span class="ui-row__main"><span class="ui-row__title">Back up everything</span><span class="ui-row__meta">One file with the whole trip and all ${c.docs} document${c.docs === 1 ? '' : 's'}${c.bytes ? ', about ' + kb(c.bytes * 1.37) : ''}. Keep it in Files or Drive.</span></span></button>
      <button class="ui-row ui-row--iconed" data-act="restore"><span class="ui-row__icon">${ico('up', 18)}</span><span class="ui-row__main"><span class="ui-row__title">Restore a backup</span><span class="ui-row__meta">From Bookings or Trips. Replaces what is here now.</span></span></button>
    </div>
    <p class="ui-meta bk-menu__note">${ico('shield', 15)} ${c.docs} document${c.docs === 1 ? '' : 's'} (${kb(c.bytes)}) are stored in this app on this device, and nowhere else.</p>`);
}

/* ═══ ACTIONS ═════════════════════════════════════════════════════════════ */
const ACTIONS = {
  close: () => closeSheet(),
  menu: () => menuSheet(),
  filter: el => { filter = filter === el.dataset.lane || el.dataset.lane === 'all' ? 'all' : el.dataset.lane; render(); },
  day: el => goDay(el.dataset.date),
  open: el => showBooking(el.dataset.key),
  edit: el => editBooking(el.dataset.key),
  add: () => addChooser(currentDay()),
  new: el => editBooking(null, el.dataset.lane, el.dataset.date),
  status: async el => {
    const key = shownKey, st = el.dataset.status;
    await mutate(doc => { const r = byKey(doc, key); r.status = st === 'research' && r.status === 'shortlisted' ? 'shortlisted' : st; if (isDone(r)) r.verify = 'traveller'; });
    showBooking(key);
  },
  copy: async el => { try { await navigator.clipboard.writeText(el.dataset.text); toast('Reference copied.'); } catch { toast('Copy did not work here: select the reference instead.'); } },
  'doc-add': el => addDocs(el.dataset.key),
  'doc-open': el => openDoc(el.dataset.file),
  'doc-rm': el => removeDoc(el),
  'viewer-close': () => closeDoc(),
  'viewer-share': () => shareDoc(),
  backup: async () => {
    const b = await TripBackup.pack(store, S);
    const name = `egypt-trip-backup-${nowIn(IST).date}.json`;
    const url = URL.createObjectURL(new Blob([b.text], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    await mutate(doc => { doc.lastExport = nowIn(IST).date; });
    closeSheet();
    toast(`Backup saved, with ${b.count} document${b.count === 1 ? '' : 's'}.${b.missing ? ` ${b.missing} could not be read.` : ''}`);
  },
  restore: () => {
    const inp = $('#fileIn'); inp.accept = 'application/json,.json'; inp.multiple = false;
    inp.onchange = async () => {
      const f = inp.files[0]; inp.value = ''; if (!f) return;
      try {
        const before = (await store.read().catch(() => null)) || S;
        const { doc, count } = await TripBackup.unpack(store, await f.text());
        S = tripNormalise(doc); await store.write(S); await TripBackup.prune(store, before, S); closeSheet(); render();
        toast(`Restored, with ${count} document${count === 1 ? '' : 's'}.`);
      } catch { toast('That file is not a trip backup.'); }
    };
    inp.click();
  },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.act]; if (fn) fn(el);
});
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (viewing) closeDoc(); else if (sheet.classList.contains('is-on')) closeSheet();
});

// The day in view: the one marked in the timeline, else today on the trip, else its first day.
function currentDay() {
  return document.querySelector('.bk-tl__day[aria-current="true"]')?.dataset.date
    || S.days.find(d => nowIn(d.tz).date === d.date)?.date || S.days[0].date;
}

let toastTimer;
function toast(msg) {
  const box = $('#toast');
  box.querySelector('.msg').textContent = msg;
  box.classList.add('is-on'); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('is-on'), 3600);
}

/* Trips writes to the same document: read it again on coming back. */
async function reload() {
  if (!S || sheet.classList.contains('is-on') || viewing) return;
  const doc = await store.read();
  if (doc && JSON.stringify(doc) !== JSON.stringify(S)) { S = tripNormalise(doc); render(); }
}
addEventListener('pageshow', e => { if (e.persisted) reload(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reload(); });

if ('serviceWorker' in navigator) {
  let hadWorker = !!navigator.serviceWorker.controller, reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadWorker) { hadWorker = true; return; }
    if (reloading) return; reloading = true; location.reload();
  });
  addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}

(async () => {
  await load();
  markLastApp('bookings');
  render();
  const want = new URLSearchParams(location.hash.slice(1)).get('d')
    || S.days.find(d => nowIn(d.tz).date === d.date)?.date;
  if (want) requestAnimationFrame(() => goDay(want));
})();
