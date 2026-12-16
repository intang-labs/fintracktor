/* Trips: the Egypt plan, before and during. Everything lives on this device
   (IndexedDB, with localStorage as a fallback) and nothing is sent anywhere.
   The one thing fetched is exchange rates, by the converter, when you open it.

   Three screens:
     Before the trip – what to book, where, what it costs, what is unresolved.
     Bookings        – every booking day by day, with its documents (bookings.js).
     During the trip – today's plan, tonight's bed, what you spent, cash left.

   Times are stored as local wall-clock time plus an IANA zone, never as a
   bare timestamp, so "09:55 Cairo" stays 09:55 Cairo whatever the phone's
   own zone is. Conversions to compare times go through toUTC(). */
'use strict';

const store = LocalDoc('trips');
let S = null;                     // the trip document
let tab = 'before';
let selDay = null;                // ISO date shown on During

/* ── tiny helpers ──────────────────────────────────────────────────────── */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const save = () => store.write(S);
const T = () => S.trip.travellers || 2;

const fmtN = (n, loc = 'en-IN') => new Intl.NumberFormat(loc, { maximumFractionDigits: 0 }).format(Math.round(n));
const inr = n => (n == null || isNaN(n)) ? '—' : (n < 0 ? '−₹' : '₹') + fmtN(Math.abs(n));
const lakh = n => (n < 0 ? '−' : '') + '₹' + (Math.abs(n) / 1e5).toFixed(2) + 'L';
const kInr = n => Math.abs(n) >= 1e5 ? lakh(n) : (n < 0 ? '−' : '') + '₹' + (Math.abs(n) / 1e3).toFixed(Math.abs(n) >= 1e4 ? 0 : 1) + 'k';
const egp = n => 'EGP ' + fmtN(n, 'en-US');
const usd = n => 'US$' + fmtN(n, 'en-US');
const money = (n, cur) => cur === 'EGP' ? egp(n) : cur === 'USD' ? usd(n) : inr(n);
const toInr = (n, cur) => (+n || 0) * (cur === 'EGP' ? S.rates.egp.inr : cur === 'USD' ? S.rates.usd.inr : 1);
const parseNum = v => { const s = String(v ?? '').replace(/[^\d.\-]/g, ''); return s === '' || s === '-' ? null : Number(s); };

/* ── dates and zones ───────────────────────────────────────────────────── */
const IST = 'Asia/Kolkata', CAI = 'Africa/Cairo';
const TZ_LABEL = { 'Asia/Kolkata': 'IST', 'Africa/Cairo': 'Cairo', 'Asia/Kuwait': 'Kuwait' };
const TZ_OPTIONS = [['Asia/Kolkata', 'India (IST)'], ['Africa/Cairo', 'Egypt (Cairo)'], ['Asia/Kuwait', 'Kuwait']];
const Dt = iso => new Date(iso + 'T00:00:00Z');
const fmtD = (iso, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(Dt(iso));
const dayShort = iso => fmtD(iso, { weekday: 'short', day: 'numeric', month: 'short' });
const dayLong = iso => fmtD(iso, { weekday: 'long', day: 'numeric', month: 'long' });
const dateOnly = iso => fmtD(iso, { day: 'numeric', month: 'short', year: 'numeric' });
const diffDays = (a, b) => Math.round((Dt(b) - Dt(a)) / 864e5);
const addDays = (iso, n) => new Date(Dt(iso).getTime() + n * 864e5).toISOString().slice(0, 10);
const addMonths = (iso, m) => { const d = Dt(iso); d.setUTCMonth(d.getUTCMonth() + m); return d.toISOString().slice(0, 10); };

function nowIn(tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
const todayIST = () => nowIn(IST).date;

function offsetMin(tz, ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms) / 6e4;
}
/* Local wall-clock time in a zone → epoch ms. None of these zones changes
   its clocks in February, so one pass is exact here. */
function toUTC(date, time, tz) {
  if (!date || !time) return null;
  const [Y, M, D] = date.split('-').map(Number), [h, m] = time.split(':').map(Number);
  const guess = Date.UTC(Y, M - 1, D, h, m);
  return guess - offsetMin(tz, guess) * 6e4;
}
// No-break spaces keep a duration on one line.
const hm = min => { const a = Math.abs(Math.round(min)); return `${Math.floor(a / 60)}\u00a0h\u00a0${String(a % 60).padStart(2, '0')}\u00a0m`; };
const tzl = tz => TZ_LABEL[tz] || tz;

/* ── labels ────────────────────────────────────────────────────────────── */
const STATUS = { research: ['Research needed', ''], shortlisted: ['Shortlisted', 'accent'], booked: ['Booked', 'ok'], paid: ['Paid', 'ok'], cancelled: ['Cancelled', 'bad'] };
const VERIFY = { live: ['Verified live', 'ok'], official: ['Official source', 'ok'], traveller: ['From you', ''], indicative: ['Indicative', ''], unverified: ['Needs verification', 'warn'] };
const BSTATUS = { estimate: ['Estimate', ''], quoted: ['Quoted', 'accent'], booked: ['Booked', 'ok'], paid: ['Paid', 'ok'] };
const VISA = { 'not-started': ['Not applied', 'warn'], applied: ['Applied', ''], approved: ['Approved', 'ok'], printed: ['Approved, printed', 'ok'] };
const PAY = { card: 'Card', cash: 'Cash', mixed: 'Card and cash' };
const MODES = { train: 'Train', flight: 'Flight', bus: 'Bus', car: 'Car or taxi', tour: 'Day trip', boat: 'Boat', other: 'Other' };
const CATS = ['Food', 'Transport', 'Tickets', 'Tips', 'Shopping', 'Stay', 'Other'];
const opts = o => Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]);
const pill = (map, key) => { const [t, tone] = map[key] || [key, '']; return `<span class="ui-status${tone ? ' ui-status--' + tone : ''}">${esc(t)}</span>`; };

/* ── icons: thin line, only where they carry meaning ───────────────────── */
const P = {
  train: '<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 11h12M9 20l-2 2M15 20l2 2M9 16.5v2M15 16.5v2"/>',
  flight: '<path d="M10.5 13.5 3 11l1.5-1.5 7.5 1L17 5.5a1.9 1.9 0 0 1 2.7 2.7L14.5 13l1 7.5L14 22l-2.5-7.5L8 17.5V21l-1.5 1-1-3.5L2 17.5 3 16h3.5z"/>',
  bus: '<rect x="4.5" y="3.5" width="15" height="14" rx="2.5"/><path d="M4.5 11h15M8 20.5v-3M16 20.5v-3"/><circle cx="8.5" cy="14.3" r=".6"/><circle cx="15.5" cy="14.3" r=".6"/>',
  car: '<path d="M4 16.5V12l2-5h12l2 5v4.5"/><path d="M3.5 12h17v4.5h-17zM6.5 19v-2.5M17.5 19v-2.5"/>',
  tour: '<path d="M4 8.5V6h16v2.5a2.5 2.5 0 0 0 0 5V16H4v-2.5a2.5 2.5 0 0 0 0-5z"/><path d="M13 6v10" stroke-dasharray="2 2"/>',
  boat: '<path d="M3 15h18l-2.5 4h-13z"/><path d="M12 3v12M12 4l6 8h-6"/>',
  other: '<circle cx="12" cy="12" r="8"/>',
  bed: '<path d="M3 18V7M3 13h18v5M21 13a3 3 0 0 0-3-3h-7v3"/><circle cx="7" cy="10.5" r="1.6"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  phone: '<path d="M5 4h3.5l1.5 4.5-2 1.5a11 11 0 0 0 6 6l1.5-2L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5C10.8 20 4 13.2 3.5 5.6A1.5 1.5 0 0 1 5 4z"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  file: '<path d="M7 3.5h7l4 4V20.5H7z"/><path d="M14 3.5V8h4"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/>',
  cash: '<rect x="2.5" y="6.5" width="19" height="11" rx="2"/><circle cx="12" cy="12" r="2.6"/>',
  doc: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  link: '<path d="M10 13.5a4.5 4.5 0 0 0 6.4 0l2.6-2.6a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10.5a4.5 4.5 0 0 0-6.4 0L5 13.1a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  dots: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  shield: '<path d="M12 3l7 3v6c0 4.4-3 8-7 9-4-1-7-4.6-7-9V6z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  swap: '<path d="M4 8.5h15l-3.5-3.5M20 15.5H5l3.5 3.5"/>',
  clip: '<path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4L15 7"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
};
const ico = (n, s = 20, w = 1.7) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.other}</svg>`;

const mapUrl = (q, tz) => q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q + (tz === IST ? ', India' : ', Egypt'))}` : '';
const ext = (url, label, cls = '') => url ? `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>` : '';

/* ── derived figures ───────────────────────────────────────────────────── */
function legTimes(l) {
  const dep = toUTC(l.depDate, l.depTime, l.depTz), arr = toUTC(l.arrDate, l.arrTime, l.arrTz);
  return { dep, arr, mins: dep != null && arr != null ? (arr - dep) / 6e4 : null };
}
const legsSorted = () => [...S.legs].sort((a, b) =>
  (a.depDate + (a.depTime || '99')).localeCompare(b.depDate + (b.depTime || '99')));

function activityCost(a) { return toInr(a.price || 0, a.cur) * (a.per === 'group' ? 1 : T()); }
function activitiesTotals() {
  let low = 0, exp = 0, placeholders = 0, committed = 0;
  for (const a of S.activities) {
    if (!a.planned) continue;
    const c = activityCost(a);
    exp += c; if (!a.optional) low += c;
    if (a.placeholder) placeholders++;
    if (a.status === 'booked' || a.status === 'paid') committed += c;
  }
  return { low, exp, high: exp * 1.15, placeholders, committed };
}
function budget() {
  const a = activitiesTotals();
  const t = { low: a.low, exp: a.exp, high: a.high, committed: a.committed, actual: 0 };
  for (const b of S.budget) {
    t.low += +b.low || 0; t.exp += +b.exp || 0; t.high += +b.high || 0;
    if (b.status === 'booked' || b.status === 'paid') t.committed += b.actual ?? b.exp ?? 0;
  }
  t.open = t.exp - t.committed;
  t.over = t.exp - S.trip.budgetMax;
  t.perPerson = t.exp / T();
  t.acts = a;
  return t;
}
function cutList() {
  const rows = [];
  for (const b of S.budget) if (b.cut != null && (b.exp - b.low) > 0)
    rows.push({ order: b.cut, label: `${b.label}: down to the low case`, save: b.exp - b.low, act: 'line', id: b.id });
  for (const a of S.activities) if (a.cut != null && a.planned)
    rows.push({ order: a.cut, label: `Drop ${a.name}`, save: activityCost(a), act: 'act', id: a.id });
  return rows.sort((x, y) => x.order - y.order);
}
const cashPlanTotal = () => Object.values(S.cash.plan).reduce((s, v) => s + (+v || 0), 0);
function cashOnHand() {
  let egpIn = 0, usdIn = 0;
  for (const e of S.cash.entries) {
    if (e.cur === 'EGP') egpIn += +e.amount || 0;
    if (e.cur === 'USD') usdIn += +e.amount || 0;
    usdIn -= +e.usedUsd || 0;
  }
  let egpOut = 0, usdOut = 0;
  for (const x of S.expenses) if (x.pay === 'cash') { if (x.cur === 'EGP') egpOut += +x.amount || 0; if (x.cur === 'USD') usdOut += +x.amount || 0; }
  return { egp: egpIn - egpOut, usd: usdIn - usdOut, egpIn, usdIn };
}
const spentInr = list => list.reduce((s, x) => s + toInr(x.amount, x.cur), 0);

function phase() {
  const t = todayIST();
  if (t < S.trip.start) return 'before';
  if (t > S.trip.end) return 'after';
  return 'during';
}
function tripToday() {
  for (const d of S.days) if (nowIn(d.tz).date === d.date) return d.date;
  return null;
}

/* What needs a decision now, most serious first. */
function warnings() {
  const w = [], today = todayIST();
  const kuwait = S.legs.filter(l => l.mode === 'flight' && /kuwait/i.test(l.operator));
  if (kuwait.length && kuwait.some(l => !['booked', 'paid'].includes(l.status)))
    w.push({ tone: 'warn', text: 'The Kuwait Airways flights are not ticketed yet. Until a ticket number arrives, nothing is held.', act: 'leg', id: kuwait[0].id });
  const q1 = S.questions.find(q => q.id === 'q1');
  if (q1 && !q1.done) w.push({ tone: 'warn', text: '₹80,934 may be per person. The high case in the budget doubles it until you confirm.', act: 'q', id: 'q1' });
  const b = budget();
  if (b.over > 0) w.push({ tone: 'bad', text: `Expected cost is ${lakh(b.exp)}, ${kInr(b.over)} over your ${lakh(S.trip.budgetMax)} ceiling. The budget lists what to cut first.`, act: 'jump', id: 's-budget' });
  const scuba = S.activities.find(a => /scuba/i.test(a.name) && a.planned && a.date === '2027-02-09');
  if (scuba) w.push({ tone: 'bad', text: 'Scuba on 9 Feb clashes with flying that evening and the next morning.', act: 'act', id: scuba.id });
  for (const l of S.legs.filter(l => l.mode === 'train' && l.status === 'research')) {
    const d = diffDays(today, l.depDate);
    if (d >= 0 && d <= 60) w.push({ tone: 'warn', text: `Train booking for ${dayShort(l.depDate)} (${l.from} → ${l.to}) is open now. Book it.`, act: 'leg', id: l.id });
  }
  if (S.travellers.some(t => !['approved', 'printed'].includes(t.visa)))
    w.push({ tone: 'warn', text: 'e-Visas are not approved yet.' + (today < '2027-01-01' ? ' A fee rise from 1 Jan 2027 is reported, so applying in December may cost less.' : ''), act: 'traveller', id: S.travellers.find(t => !['approved', 'printed'].includes(t.visa)).id });
  const need = addMonths('2027-02-10', 6);
  const short = S.travellers.filter(t => t.passportExpiry && t.passportExpiry < need);
  if (short.length) w.push({ tone: 'bad', text: `${short.map(t => t.name).join(' and ')}: passport expires before ${dateOnly(need)}. Egypt is reported to want six months.`, act: 'traveller', id: short[0].id });
  else if (S.travellers.some(t => !t.passportExpiry)) w.push({ tone: '', text: 'Add passport expiry dates so the app can check the six-month rule.', act: 'traveller', id: S.travellers.find(t => !t.passportExpiry).id });
  const asw = S.legs.find(l => l.id === 'l-fly-asw');
  if (asw && !asw.depTime && asw.status !== 'cancelled') w.push({ tone: 'warn', text: 'Choose the Cairo → Aswan flight for 4 Feb: leaving about 15:00 or later fits a museum morning.', act: 'leg', id: asw.id });
  const dom = S.legs.find(l => l.id === 'l-fly-dom');
  if (dom && !dom.depTime) w.push({ tone: 'warn', text: 'Choose the Hurghada → Cairo flight for 9 Feb: leaving 19:00 or later if you keep the boat trip.', act: 'leg', id: dom.id });
  for (const g of gaps()) if (g.tone === 'bad') w.push({ tone: 'bad', text: `${g.from} → ${g.to}: ${g.text}`, act: 'leg', id: g.id });
  if (!S.cards.length) w.push({ tone: '', text: 'Add the cards you will carry, so the app can flag RuPay or international use switched off.', act: 'card-add' });
  for (const c of S.cards) {
    if (c.network === 'rupay') w.push({ tone: 'warn', text: `${c.name || 'A card'} is RuPay, which is reported as usually not accepted in Egypt. Carry a Visa or Mastercard as well.`, act: 'card', id: c.id });
    if (!c.intl) w.push({ tone: 'warn', text: `${c.name || 'A card'}: international use is not marked as on.`, act: 'card', id: c.id });
  }
  if (!['booked', 'paid'].includes(S.insurance.status)) w.push({ tone: '', text: 'Travel insurance is not bought. Check it covers the balloon and water sports.', act: 'insurance' });
  const rateAge = diffDays(S.rates.egp.checked || today, today);
  if (rateAge > 14) w.push({ tone: '', text: `The EGP rate was last checked ${rateAge} days ago. Open the converter online to get today's.`, act: 'convert' });
  return w;
}

/* Gaps between journeys that both have times: connections, overlaps. */
function gaps() {
  const out = [], L = legsSorted().map(l => ({ l, ...legTimes(l) }));
  for (let i = 0; i < L.length - 1; i++) {
    const a = L[i], b = L[i + 1];
    if (a.arr == null || b.dep == null) continue;
    const min = (b.dep - a.arr) / 6e4;
    if (min > 36 * 60) continue;
    const flights = a.l.mode === 'flight' && b.l.mode === 'flight';
    let tone = '', text;
    if (min < 0) { tone = 'bad'; text = `the next journey leaves ${hm(-min)} before this one arrives`; }
    else if (flights && min < 60) { tone = 'bad'; text = `only ${hm(min)} to connect`; }
    else if (flights && min < 90) { tone = 'warn'; text = `${hm(min)} to connect: tight`; }
    else text = flights && min < 6 * 60 ? `${hm(min)} to connect` : `${hm(min)} before the next journey`;
    out.push({ after: a.l.id, id: b.l.id, from: a.l.to, to: b.l.from, min, tone, text });
  }
  return out;
}

/* ── state load and seed upkeep ────────────────────────────────────────── */
const normalise = doc => tripNormalise(doc);     // in seed.js, shared with Bookings

/* ═══ BEFORE ══════════════════════════════════════════════════════════════ */
const SECTIONS = [['s-attention', 'To do'], ['s-route', 'Route'], ['s-travel', 'Journeys'], ['s-docs', 'Documents'],
  ['s-money', 'Money'], ['s-budget', 'Budget'], ['s-stays', 'Stays'], ['s-tickets', 'Tickets'],
  ['s-check', 'Checklist'], ['s-sources', 'Sources'], ['s-data', 'Data']];

function renderBefore() {
  const b = budget(), toGo = diffDays(todayIST(), S.trip.start);
  const booked = bookingItems().filter(i => ['booked', 'paid'].includes(i.status)).length, total = bookingItems().length;
  const open = S.questions.filter(q => !q.done).length;
  const checked = S.notes.map(n => n.checked).filter(Boolean).sort();
  const unverified = countUnverified();
  // The title gives the days in Egypt; the train days at either end are in the lead.
  const away = S.days.filter(d => d.tz !== IST).map(d => d.date);
  if (!away.length) away.push(S.trip.start, S.trip.end);
  return `
  <header class="tr-hero ui-wrap">
    <p class="ui-eyebrow">${esc(S.trip.kind)} · ${T()} adults · from ${esc(S.trip.home)}</p>
    <h1 class="ui-title">${esc(S.trip.name)}, ${fmtD(away[0], { day: 'numeric' })}–${fmtD(away.at(-1), { day: 'numeric', month: 'long', year: 'numeric' })}</h1>
    <p class="ui-lead">${esc(S.trip.route)}. You leave Kota on ${dayShort(S.trip.start)} and are home on ${dayShort(S.trip.end)}.</p>
    ${S.trip.changed ? `<p class="ui-panel tr-preview">${ico('calendar', 18)} <span>${esc(S.trip.changed)}</span></p>` : ''}
    <div class="tr-stats">
      ${stat(toGo > 0 ? `${toGo} days` : toGo === 0 ? 'Today' : 'Under way', toGo > 0 ? 'until you leave Kota' : 'the trip has started', `Anniversary on ${dayShort(S.trip.anniversary)}`)}
      ${stat(`${booked} of ${total}`, 'bookings made', `${S.questions.length - open} of ${S.questions.length} questions answered`)}
      ${stat(lakh(b.exp), 'expected, for two', b.over > 0 ? `<span class="tr-bad">${kInr(b.over)} over ${lakh(S.trip.budgetMax)}</span>` : `${kInr(-b.over)} under ${lakh(S.trip.budgetMax)}`)}
      ${stat(String(unverified), 'facts to verify', checked.length ? `Research last checked ${dateOnly(checked.at(-1))}` : 'Nothing checked yet')}
    </div>
  </header>

  <nav class="tr-jump" aria-label="Sections"><div class="ui-wrap"><div class="ui-rail ui-rail--chips">
    ${SECTIONS.map(([id, l]) => `<a class="ui-chip" href="#${id}" data-act="jump" data-id="${id}">${l}</a>`).join('')}
  </div></div></nav>

  <div class="ui-wrap tr-sections">
    ${secAttention()}
    ${secRoute()}
    ${secTravel()}
    ${secDocs()}
    ${secMoney()}
    ${secBudget(b)}
    ${secStays()}
    ${secTickets()}
    ${secChecklist()}
    ${secSources()}
    ${secData()}
  </div>`;
}
const stat = (v, l, note) => `<div class="ui-stat"><div class="ui-stat__value">${v}</div><div class="ui-stat__label">${l}</div>${note ? `<div class="ui-stat__note">${note}</div>` : ''}</div>`;
const head = (eyebrow, title, lead = '') => `<div class="ui-head"><p class="ui-eyebrow">${eyebrow}</p><h2 class="ui-h2">${title}</h2>${lead ? `<p class="ui-lead">${lead}</p>` : ''}</div>`;
const row = ({ act, id, icon, title, meta, end, extra = '', tag = 'button', attrs = '' }) => {
  // A status pill at the end of a row squeezes the text on a phone, so those rows stack it underneath.
  const stack = !!meta && end != null && String(end).includes('ui-status');
  const cls = 'ui-row' + (stack ? ' ui-row--stack' + (icon ? ' ui-row--iconed' : '') : '');
  return `<${tag} class="${cls}" ${attrs} ${act ? `data-act="${act}"` : ''} ${id != null ? `data-id="${esc(id)}"` : ''}>
    ${icon ? `<span class="ui-row__icon">${ico(icon, 19)}</span>` : ''}
    <span class="ui-row__main"><span class="ui-row__title">${title}</span>${meta ? `<span class="ui-row__meta">${meta}</span>` : ''}${extra}</span>
    ${end != null ? `<span class="ui-row__end">${end}</span>` : ''}
    ${act ? `<span class="ui-row__chev">${ico('chev', 16, 2)}</span>` : ''}
  </${tag}>`;
};
// To the Bookings screen: every booking, day by day, with its documents.
const bookingsLink = (date, label = 'Bookings, day by day') => `<button class="ui-btn ui-btn--outline ui-btn--sm" data-act="bookings"${date ? ` data-date="${date}"` : ''}>${ico('calendar', 16)} ${label}</button>`;
const addBtn = (act, label, extra = '') => `<button class="ui-btn ui-btn--outline ui-btn--sm tr-add" data-act="${act}" ${extra}>${ico('plus', 16, 2)} ${label}</button>`;

function countUnverified() {
  return [...S.legs, ...S.stays, ...S.activities, ...S.budget, ...S.notes].filter(x => x.verify === 'unverified' || x.verify === 'indicative').length;
}

function secAttention() {
  const w = warnings(), open = S.questions.filter(q => !q.done), done = S.questions.filter(q => q.done);
  return `<section class="ui-section" id="s-attention">
    ${head('Needs your attention', `${w.length} things to sort, ${open.length} open questions`)}
    <div class="tr-warn-list">
      ${w.map(x => `<button class="tr-warn${x.tone ? ' tr-warn--' + x.tone : ''}" data-act="${x.act}" ${x.id ? `data-id="${esc(x.id)}"` : ''}>
        <span class="tr-warn__icon">${ico(x.tone === 'bad' ? 'alert' : x.tone === 'warn' ? 'clock' : 'list', 18)}</span>
        <span>${esc(x.text)}</span>${ico('chev', 15, 2)}</button>`).join('')}
    </div>
    <h3 class="tr-sub">Questions still open</h3>
    <div class="ui-rows">
      ${open.map(q => qRow(q)).join('') || '<div class="ui-row"><span class="ui-row__main ui-muted">All answered.</span></div>'}
    </div>
    ${done.length ? `<details class="tr-more"><summary>Answered (${done.length})</summary><div class="ui-rows">${done.map(q => qRow(q)).join('')}</div></details>` : ''}
  </section>`;
}
const qRow = q => `<div class="ui-row tr-q">
  <button class="ui-check" data-act="q-toggle" data-id="${q.id}" aria-pressed="${q.done}" aria-label="${q.done ? 'Mark open' : 'Mark answered'}">${ico('check', 15, 2.4)}</button>
  <button class="ui-row__main tr-q__text" data-act="q" data-id="${q.id}"><span class="ui-row__title">${esc(q.q)}</span>${q.a ? `<span class="ui-row__meta">${esc(q.a)}</span>` : ''}</button>
</div>`;

/* ── route: a small map, drawn here, so it works offline ───────────────── */
const STOPS = [
  { n: 1, name: 'Cairo and Giza', lat: 30.02, lon: 31.2, when: '3–4 Feb, 9–10 Feb', q: 'Giza Pyramids' },
  { n: 2, name: 'Aswan', lat: 24.09, lon: 32.9, when: '4–6 Feb', q: 'Aswan' },
  { n: 3, name: 'Abu Simbel', lat: 22.34, lon: 31.63, when: '5 Feb', q: 'Abu Simbel Temples' },
  { n: 4, name: 'Kom Ombo', lat: 24.45, lon: 32.93, when: '6 Feb', q: 'Kom Ombo Temple' },
  { n: 5, name: 'Edfu', lat: 24.98, lon: 32.87, when: '6 Feb', q: 'Edfu Temple' },
  { n: 6, name: 'Esna', lat: 25.29, lon: 32.55, when: '6 Feb', q: 'Temple of Khnum, Esna' },
  { n: 7, name: 'Luxor', lat: 25.69, lon: 32.64, when: '6–8 Feb', q: 'Luxor' },
  { n: 8, name: 'Hurghada', lat: 27.26, lon: 33.81, when: '8–9 Feb', q: 'Hurghada' },
];
const PATH = [2, 3, 2, 4, 5, 6, 7, 8];    // by road
const FLIGHTS = [[1, 2], [8, 1]];         // Cairo → Aswan, Hurghada → Cairo
const NILE = [[30.05, 31.23], [29.07, 31.1], [28.1, 30.75], [27.18, 31.18], [26.56, 31.69], [26.16, 32.72], [25.69, 32.64], [25.29, 32.55], [24.98, 32.87], [24.45, 32.93], [24.09, 32.9], [23.6, 32.85], [22.9, 32.25], [22.34, 31.75]];
const COAST = [[29.97, 32.55], [29.2, 32.62], [28.2, 33.2], [27.26, 33.86], [26.75, 33.98], [26.0, 34.3]];

function mapSVG() {
  const k = 44, pad = 12, X = lon => (lon - 30.4) * k * 0.9 + pad, Y = lat => (30.5 - lat) * k + pad;
  const W = Math.round(4.0 * k * 0.9 + pad * 2), H = Math.round(8.5 * k + pad * 2);
  const line = pts => pts.map(([la, lo]) => `${X(lo).toFixed(1)},${Y(la).toFixed(1)}`).join(' ');
  const at = n => STOPS.find(s => s.n === n);
  const route = PATH.map(n => [at(n).lat, at(n).lon]);
  return `<svg class="tr-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Route map of the trip in Egypt">
    <polyline points="${line(COAST)}" fill="none" stroke="#C9DCE8" stroke-width="2"/>
    <text x="${X(33.65)}" y="${Y(28.3)}" class="tr-map__sea">Red Sea</text>
    <polyline points="${line(NILE)}" fill="none" stroke="#9FC3DA" stroke-width="2.2" stroke-linejoin="round"/>
    <text x="${X(30.55)}" y="${Y(27.9)}" class="tr-map__sea">Nile</text>
    <polyline points="${line(route)}" fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-opacity=".55" stroke-linejoin="round"/>
    ${FLIGHTS.map(([a, b]) => `<line x1="${X(at(a).lon)}" y1="${Y(at(a).lat)}" x2="${X(at(b).lon)}" y2="${Y(at(b).lat)}" stroke="var(--accent)" stroke-width="1.6" stroke-dasharray="3 4" stroke-opacity=".7"/>`).join('')}
    ${STOPS.map(s => `<g><circle cx="${X(s.lon)}" cy="${Y(s.lat)}" r="8" fill="var(--accent)" stroke="#fff" stroke-width="2"/>
      <text x="${X(s.lon)}" y="${Y(s.lat) + 3.4}" class="tr-map__n">${s.n}</text></g>`).join('')}
  </svg>`;
}

function secRoute() {
  const risky = S.days.filter(d => d.risk);
  const tight = risky.filter(d => d.risk === 'tight');
  return `<section class="ui-section" id="s-route">
    ${head('Route', 'Is it feasible?', `Yes, inside your dates, with ${tight.length} tight days and ${risky.length - tight.length} long ones. Nothing absorbs a missed connection on 9 Feb, so that day decides the rest.`)}
    <div class="tr-route">
      <figure class="tr-route__map">${mapSVG()}<figcaption class="ui-meta">Not to scale. Dashed lines are flights.</figcaption></figure>
      <ol class="tr-route__stops">
        ${STOPS.map(s => `<li><span class="tr-num">${s.n}</span><span><span class="tr-route__name">${s.name}</span><span class="ui-meta">${s.when}</span></span>
          ${ext(mapUrl(s.q, CAI), ico('pin', 17), 'ui-square tr-route__pin')}</li>`).join('')}
      </ol>
    </div>
    <h3 class="tr-sub">The demanding days</h3>
    <div class="ui-rows">
      ${risky.map(d => row({ act: 'goto-day', id: d.date, title: `${dayShort(d.date)}: ${esc(d.title)}`, meta: esc(d.riskNote),
        end: d.risk === 'tight' ? '<span class="ui-status ui-status--warn">Tight</span>' : '<span class="ui-status">Long day</span>' })).join('')}
    </div>
  </section>`;
}

function legMeta(l) {
  const t = legTimes(l);
  const when = l.depTime
    ? `${dayShort(l.depDate)} · ${l.depTime} ${tzl(l.depTz)} → ${l.arrTime || '?'}${l.arrDate !== l.depDate && l.arrTime ? ' (' + dayShort(l.arrDate) + ')' : ''} ${l.arrTime ? tzl(l.arrTz) : ''}${t.mins != null ? ' · ' + hm(t.mins) : ''}`
    : `${dayShort(l.depDate)} · time to choose`;
  return `${when}<br>${esc(l.operator || MODES[l.mode])}${l.ref ? ' · Ref ' + esc(l.ref) : ''} · <span class="tr-verify">${VERIFY[l.verify]?.[0] || ''}</span>`;
}
function secTravel() {
  const G = gaps();
  const rows = legsSorted().map(l => {
    const g = G.find(x => x.after === l.id);
    return row({ act: 'leg', id: l.id, icon: l.mode, title: `${esc(l.from)} → ${esc(l.to)}`, meta: legMeta(l), end: pill(STATUS, l.status) })
      + (g ? `<div class="tr-gap${g.tone ? ' tr-gap--' + g.tone : ''}">${ico('clock', 14)} ${esc(g.text)}</div>` : '');
  }).join('');
  return `<section class="ui-section" id="s-travel">
    ${head('Journeys', 'Kota to Cairo and back', 'Times are local to where each journey leaves and lands. Durations are worked out from the zones, so a wrong time shows up as a wrong duration.')}
    <div class="ui-rows">${rows}</div>
    <div class="tr-row-actions">${addBtn('leg-add', 'Add a journey')}${bookingsLink()}</div>
    <h3 class="tr-sub">Where to book</h3>
    <p class="ui-meta tr-sub-lead">Operators first. Comparison sites are for checking prices, not for trusting times.</p>
    <div class="tr-links">${S.links.map(k => ext(k.url, `${esc(k.label)} ${ico('link', 14)}`, 'ui-chip')).join('')}</div>
  </section>`;
}

function secDocs() {
  const need = addMonths('2027-02-10', 6);
  const tv = S.travellers.map(t => {
    const ok = t.passportExpiry && t.passportExpiry >= need;
    const pass = t.passportExpiry ? (ok ? `Passport valid to ${dateOnly(t.passportExpiry)}` : `<span class="tr-bad">Passport expires ${dateOnly(t.passportExpiry)}: too soon</span>`) : 'Passport expiry not added';
    return row({ act: 'traveller', id: t.id, icon: 'doc', title: esc(t.name), meta: `${pass}${t.visaRef ? ' · e-Visa ' + esc(t.visaRef) : ''}${t.files.length ? ` · ${t.files.length} file${t.files.length > 1 ? 's' : ''}` : ''}`, end: pill(VISA, t.visa) });
  }).join('');
  const ins = S.insurance, sim = S.sim;
  return `<section class="ui-section" id="s-docs">
    ${head('Documents', 'Passports, visas, insurance', `Egypt is reported to want passports valid six months beyond your stay: on or after ${dateOnly(need)}. Apply for e-Visas only on the official portal.`)}
    <div class="ui-rows">
      ${tv}
      ${row({ act: 'insurance', icon: 'shield', title: 'Travel insurance', meta: ins.insurer ? `${esc(ins.insurer)}${ins.policy ? ' · ' + esc(ins.policy) : ''}${ins.helpline ? ' · ' + esc(ins.helpline) : ''}` : esc(ins.note), end: pill(STATUS, ins.status) })}
      ${row({ act: 'sim', icon: 'phone', title: 'eSIM or local SIM', meta: sim.provider ? `${esc(sim.provider)}${sim.plan ? ' · ' + esc(sim.plan) : ''}` : 'Not chosen', end: pill(STATUS, sim.status) })}
    </div>
    <div class="tr-links">${ext('https://www.visa2egypt.gov.eg/', `Egypt e-Visa portal ${ico('link', 14)}`, 'ui-chip')}</div>
  </section>`;
}

// Where a rate came from, in a few words: live, typed in, or researched.
const rateNote = r => r.fetchedAt && !r.editedAt ? `Live, ${dateOnly(r.checked)}`
  : r.editedAt ? `Set by you, ${dateOnly(r.checked)}` : `Checked ${r.checked ? dateOnly(r.checked) : 'never'}`;

function secMoney() {
  const plan = cashPlanTotal(), r = S.rates, hand = cashOnHand();
  const days = S.days.filter(d => d.tz === CAI).length;
  const perDay = plan / Math.max(1, days), first = Math.round(perDay * 3 / 500) * 500;
  const cards = S.cards.map(c => row({ act: 'card', id: c.id, icon: 'card', title: `${esc(c.name || 'Card')} ··${esc(c.last4 || '----')}`,
    meta: `${{ visa: 'Visa', mastercard: 'Mastercard', rupay: 'RuPay', amex: 'Amex', other: 'Other' }[c.network] || ''}${c.markup != null ? ` · ${c.markup}% markup` : ''} · International ${c.intl ? 'on' : 'off'}${c.atm ? ' · ATM ok' : ''}`,
    end: c.network === 'rupay' || !c.intl ? '<span class="ui-status ui-status--warn">Check</span>' : '<span class="ui-status ui-status--ok">Ready</span>' })).join('');
  const CP = S.cash.plan;
  const lines = [['tips', 'Tips: guides, drivers, hotel staff'], ['taxis', 'Taxis and short rides'], ['food', 'Small restaurants, street food, water'], ['markets', 'Markets and souvenirs'], ['fees', 'Toilets and small fees'], ['extras', 'Felucca, boats, small extras']];
  return `<section class="ui-section" id="s-money">
    ${head('Money', 'Cards, cash and rates', 'Pay big things by card and carry cash for the small ones. Most major sites are reported as card only, so tickets go on the card too.')}
    <div class="tr-rates">
      <button class="ui-stat tr-rate" data-act="rate" data-id="egp"><div class="ui-stat__label">1 Egyptian pound</div><div class="ui-stat__value">₹${r.egp.inr}</div><div class="ui-stat__note">${rateNote(r.egp)} · edit</div></button>
      <button class="ui-stat tr-rate" data-act="rate" data-id="usd"><div class="ui-stat__label">1 US dollar</div><div class="ui-stat__value">₹${r.usd.inr}</div><div class="ui-stat__note">${rateNote(r.usd)} · edit</div></button>
    </div>
    <div class="tr-row-actions"><button class="ui-btn ui-btn--outline ui-btn--sm" data-act="convert">${ico('swap', 16)} Open the converter</button></div>

    <h3 class="tr-sub">Cards you will carry</h3>
    <p class="ui-meta tr-sub-lead">Only a name and the last four digits. Never the full number, the CVV, a PIN or an OTP.</p>
    ${cards ? `<div class="ui-rows">${cards}</div>` : ''}
    ${addBtn('card-add', 'Add a card')}

    <h3 class="tr-sub">How much cash, for two</h3>
    <button class="ui-rows tr-cashplan" data-act="cashplan">
      ${lines.map(([k, l]) => `<span class="ui-row"><span class="ui-row__main"><span class="ui-row__title">${l}</span></span><span class="ui-row__value">${egp(CP[k] || 0)}</span></span>`).join('')}
      <span class="ui-row tr-total"><span class="ui-row__main"><span class="ui-row__title">Cash for ${days} days in Egypt</span><span class="ui-row__meta">About ${egp(perDay)} a day · edit the figures</span></span><span class="ui-row__end"><span class="ui-row__value">${egp(plan)}</span><span class="ui-meta">${inr(toInr(plan, 'EGP'))}</span></span></span>
    </button>
    <ol class="tr-steps">
      <li><b>Before you leave India.</b> Buy ${usd(S.cash.usdReserve)} in notes (${inr(toInr(S.cash.usdReserve, 'USD'))}) as a reserve. Dollars are easier to change in Egypt than rupees, and the RBI limit is US$3,000 a visit.</li>
      <li><b>On arrival.</b> Take about ${egp(first)} from a bank ATM in arrivals: three days of cash. Machines often stop at EGP 8,000 a withdrawal (reported). Choose EGP when the machine offers to convert.</li>
      <li><b>Reserve.</b> Keep the dollars and a second card apart from your wallet, for a lost card or a cash-only emergency.</li>
      <li><b>Day to day.</b> About ${egp(perDay)} a day for tips, taxis, small meals and markets. Withdraw again in Aswan and Luxor rather than carrying it all.</li>
      <li><b>On the card.</b> Hotels, flights, the Grand Egyptian Museum, site tickets and larger operators. Do not carry the whole budget in cash.</li>
    </ol>

    <h3 class="tr-sub">Cash in hand</h3>
    <div class="tr-rates">
      ${stat(egp(hand.egp), 'Egyptian pounds now', `${egp(hand.egpIn)} taken out so far`)}
      ${stat(usd(hand.usd), 'US dollars now', `of ${usd(S.cash.usdReserve)} planned`)}
    </div>
    ${S.cash.entries.length ? `<div class="ui-rows tr-gapless">${S.cash.entries.map(e => row({ act: 'cash', id: e.id, icon: 'cash',
      title: `${money(e.amount, e.cur)} · ${{ atm: 'ATM', exchange: 'Exchanged', brought: 'Brought from India' }[e.src] || ''}`,
      meta: `${dayShort(e.date)}${e.feeInr ? ' · fee ' + inr(e.feeInr) : ''}${e.note ? ' · ' + esc(e.note) : ''}`, end: '' })).join('')}</div>` : ''}
    ${addBtn('cash-add', 'Record cash taken out or bought')}
  </section>`;
}

function secBudget(b) {
  const max = Math.max(b.high, S.trip.budgetMax * 1.12), pct = v => Math.min(100, (v / max) * 100).toFixed(2);
  const cuts = cutList(); let run = b.exp;
  const actual = spentInr(S.expenses);
  const lineRows = S.budget.map(x => row({ act: 'line', id: x.id, title: esc(x.label),
    meta: `${x.low === x.high ? inr(x.low) : `${inr(x.low)} – ${inr(x.high)}`} · ${PAY[x.pay] || ''}${x.note ? ' · ' + esc(x.note) : ''}`,
    end: `<span class="ui-row__value">${inr(x.status === 'booked' || x.status === 'paid' ? (x.actual ?? x.exp) : x.exp)}</span>${pill(BSTATUS, x.status)}` })).join('');
  return `<section class="ui-section" id="s-budget">
    ${head('Budget', `${lakh(b.exp)} expected, for two`, `Your goal is ${lakh(S.trip.budgetMin)} to ${lakh(S.trip.budgetMax)} including flights. The range runs from ${lakh(b.low)} if everything comes in low to ${lakh(b.high)} if it all runs high, including flights at twice the checkout price.`)}
    <div class="tr-range" role="img" aria-label="Budget range against the target">
      <div class="tr-range__track">
        <span class="tr-range__band" style="left:${pct(S.trip.budgetMin)}%;width:${(pct(S.trip.budgetMax) - pct(S.trip.budgetMin)).toFixed(2)}%"></span>
        <span class="tr-range__span" style="left:${pct(b.low)}%;width:${(pct(b.high) - pct(b.low)).toFixed(2)}%"></span>
        <span class="tr-range__dot" style="left:${pct(b.exp)}%"></span>
      </div>
      <div class="tr-range__legend ui-meta"><span><i class="k k--band"></i>Your goal</span><span><i class="k k--span"></i>Low to high</span><span><i class="k k--dot"></i>Expected</span></div>
    </div>
    <div class="tr-stats tr-stats--4">
      ${stat(inr(b.perPerson), 'each, expected')}
      ${stat(inr(b.committed), 'committed', 'booked or paid')}
      ${stat(inr(b.open), 'not booked yet')}
      ${stat(b.over > 0 ? `<span class="tr-bad">${inr(b.over)}</span>` : inr(-b.over), b.over > 0 ? `over ${lakh(S.trip.budgetMax)}` : `left under ${lakh(S.trip.budgetMax)}`)}
    </div>
    ${actual ? `<p class="ui-meta tr-sub-lead">Spent on the trip so far: ${inr(actual)} (${S.expenses.length} entries).</p>` : ''}

    ${b.over > 0 ? `<h3 class="tr-sub">If it runs over, cut in this order</h3>
    <div class="ui-rows">${cuts.map(c => { run -= c.save; return row({ act: c.act, id: c.id, title: esc(c.label),
      meta: run <= S.trip.budgetMax ? `<span class="tr-good">Now ${lakh(run)}: under ${lakh(S.trip.budgetMax)}</span>` : `Now ${lakh(run)}`, end: `<span class="ui-row__value">−${inr(c.save)}</span>` }); }).join('')}</div>
    <p class="ui-meta tr-after">The anniversary dinner is not on this list. Change the order by editing a line's "cut order".</p>` : ''}

    <h3 class="tr-sub">Line by line</h3>
    <div class="ui-rows">
      ${lineRows}
      ${row({ act: 'jump', id: 's-tickets', title: 'Tickets and activities', meta: `Worked out from the Tickets list${b.acts.placeholders ? ` · ${b.acts.placeholders} placeholder prices` : ''}`, end: `<span class="ui-row__value">${inr(b.acts.exp)}</span><span class="ui-status">From list</span>` })}
    </div>
    ${addBtn('line-add', 'Add a budget line')}
  </section>`;
}

function stayRange(s) { const out = new Date(Dt(s.checkIn).getTime() + s.nights * 864e5).toISOString().slice(0, 10); return { in: s.checkIn, out }; }
function secStays() {
  const nights = S.stays.reduce((n, s) => n + (+s.nights || 0), 0);
  const onBoard = S.legs.filter(l => ['bus', 'train', 'boat'].includes(l.mode) && l.depTz === CAI && l.arrDate > l.depDate && l.status !== 'cancelled').length;
  return `<section class="ui-section" id="s-stays">
    ${head('Stays', `${nights} hotel nights${onBoard ? ` and ${onBoard === 1 ? 'one night' : onBoard + ' nights'} on the road` : ''}`, 'Compare totals with taxes and breakfast, the cancellation terms, the location and recent reviews. A view is never promised until it is in writing.')}
    <div class="ui-rows">
      ${S.stays.map(s => { const r = stayRange(s); return row({ act: 'stay', id: s.id, icon: 'bed', title: s.name ? `${esc(s.name)}, ${esc(s.city)}` : `${esc(s.city)}: not chosen`,
        meta: `${dayShort(r.in)} → ${dayShort(r.out)} · ${s.nights} night${s.nights > 1 ? 's' : ''}${s.price ? ' · ' + inr(s.price) : ''}${s.ref ? ' · Ref ' + esc(s.ref) : ''}<br>${esc(s.name ? (s.area || '') : s.candidates)}`,
        end: pill(STATUS, s.status) }); }).join('')}
    </div>
    <div class="tr-row-actions">${addBtn('stay-add', 'Add a stay')}${bookingsLink()}</div>
  </section>`;
}

function secTickets() {
  const a = activitiesTotals();
  return `<section class="ui-section" id="s-tickets">
    ${head('Tickets and activities', `${inr(a.exp)} for two, as planned`, 'Prices are per person unless marked. Placeholders are there so the budget is not short; replace them with real prices.')}
    <div class="ui-rows">
      ${S.activities.map(x => `<div class="ui-row tr-act${x.planned ? '' : ' is-off'}">
        <button class="ui-check" data-act="act-plan" data-id="${x.id}" aria-pressed="${!!x.planned}" aria-label="${x.planned ? 'Take out of the plan' : 'Put in the plan'}">${ico('check', 15, 2.4)}</button>
        <button class="ui-row__main" data-act="act" data-id="${x.id}">
          <span class="ui-row__title">${esc(x.name)}</span>
          <span class="ui-row__meta">${dayShort(x.date)} · ${esc(x.need)} · <span class="tr-verify">${x.placeholder ? 'Placeholder price' : VERIFY[x.verify]?.[0] || ''}</span></span>
        </button>
        <span class="ui-row__end"><span class="ui-row__value">${x.price ? money(x.price, x.cur) : x.price === 0 ? 'Free' : '—'}</span><span class="ui-meta">${x.optional ? 'Optional' : 'Planned'}</span></span>
      </div>`).join('')}
    </div>
    <div class="tr-row-actions">${addBtn('act-add', 'Add a ticket or activity')}${bookingsLink()}</div>
  </section>`;
}

function bookingItems() {
  const L = id => S.legs.find(l => l.id === id);
  const A = id => S.activities.find(a => a.id === id);
  const items = [
    ['Trains, Kota ↔ Delhi', worst([L('l-train-out'), L('l-train-back')]), 'leg', 'l-train-out'],
    ['International flights', worst(['l-fly-1', 'l-fly-2', 'l-fly-3', 'l-fly-4'].map(L)), 'leg', 'l-fly-1'],
    ['e-Visas', S.travellers.every(t => ['approved', 'printed'].includes(t.visa)) ? 'booked' : S.travellers.some(t => t.visa === 'applied') ? 'shortlisted' : 'research', 'traveller', 't1'],
    ['Travel insurance', S.insurance.status, 'insurance'],
    ['eSIM', S.sim.status, 'sim'],
    ...S.stays.map(s => [`Hotel, ${s.city}`, s.status, 'stay', s.id]),
    ['Cairo → Aswan flight', L('l-fly-asw')?.status, 'leg', 'l-fly-asw'],
    ['Aswan → Luxor car', L('l-car-2')?.status, 'leg', 'l-car-2'],
    ['Abu Simbel trip', L('l-abu')?.status, 'leg', 'l-abu'],
    ['Grand Egyptian Museum slot', A('a-gem')?.status, 'act', 'a-gem'],
    ['Balloon', A('a-balloon')?.status, 'act', 'a-balloon'],
    ['Luxor → Hurghada', L('l-hrg')?.status, 'leg', 'l-hrg'],
    ['Orange Bay boat', A('a-orange')?.status, 'act', 'a-orange'],
    ['Scuba (not planned)', A('a-scuba')?.planned ? A('a-scuba')?.status : 'cancelled', 'act', 'a-scuba'],
    ['Hurghada → Cairo flight', L('l-fly-dom')?.status, 'leg', 'l-fly-dom'],
  ];
  return items.filter(i => i[1]).map(([label, status, act, id]) => ({ label, status, act, id }));
}
function worst(list) {
  const order = ['research', 'shortlisted', 'booked', 'paid'];
  const s = list.filter(Boolean).map(x => x.status).filter(x => x !== 'cancelled');
  if (!s.length) return 'cancelled';
  return order[Math.min(...s.map(x => order.indexOf(x)))];
}

function secChecklist() {
  const items = bookingItems(), prep = S.prep, done = prep.filter(p => p.done).length;
  return `<section class="ui-section" id="s-check">
    ${head('Checklist', 'Bookings and preparation')}
    <div class="ui-rows">${items.map(i => row({ act: i.act, id: i.id, title: esc(i.label), end: pill(STATUS, i.status) })).join('')}</div>
    <h3 class="tr-sub">Before you go · ${done} of ${prep.length} done</h3>
    <div class="ui-rows">
      ${prep.map(p => `<div class="ui-row tr-q${p.done ? ' is-done' : ''}">
        <button class="ui-check" data-act="prep-toggle" data-id="${p.id}" aria-pressed="${p.done}" aria-label="${p.done ? 'Mark not done' : 'Mark done'}">${ico('check', 15, 2.4)}</button>
        <button class="ui-row__main tr-q__text" data-act="prep" data-id="${p.id}"><span class="ui-row__title">${esc(p.text)}</span></button></div>`).join('')}
    </div>
    ${addBtn('prep-add', 'Add an item')}
  </section>`;
}

function secSources() {
  const groups = [...new Set(S.notes.map(n => n.topic))];
  return `<section class="ui-section" id="s-sources">
    ${head('Sources', 'What was researched, and how sure it is', `Checked in a search on ${dateOnly(S.seededOn)}, mostly from secondary pages. "Indicative" means a listing, a report or a range. Open the source and mark it checked when you confirm it yourself.`)}
    ${groups.map(g => `<h3 class="tr-sub">${esc(g)}</h3><div class="ui-rows">${S.notes.filter(n => n.topic === g).map(n => row({ act: 'note', id: n.id,
      title: esc(n.claim), meta: `${esc(n.value)}<br><span class="tr-verify">${n.checked ? 'Checked ' + dateOnly(n.checked) : 'Never checked'} · ${esc(n.confidence)} confidence</span>`, end: pill(VERIFY, n.verify) })).join('')}</div>`).join('')}
    ${addBtn('note-add', 'Add a source')}
  </section>`;
}

function secData() {
  return `<section class="ui-section" id="s-data">
    ${head('Your data', 'Export, print, back up')}
    <div class="ui-rows">
      ${row({ act: 'export-md', icon: 'doc', title: 'Export as Markdown', meta: 'The whole plan as a text file' })}
      ${row({ act: 'print', icon: 'file', title: 'Print or save as PDF', meta: 'Day by day, journeys, stays, budget and contacts' })}
      ${row({ act: 'backup', icon: 'down', title: 'Back up as JSON', meta: `${S.lastExport ? `Last backup ${dateOnly(S.lastExport)}. ` : ''}For moving to another phone. Attached files go in it too.` })}
      ${row({ act: 'restore', icon: 'up', title: 'Restore a backup', meta: 'Replaces what is here now' })}
      ${row({ act: 'reset', icon: 'alert', title: 'Start again from the brief', meta: 'Erases your edits on this device' })}
    </div>
    <p class="tr-privacy ui-meta">${ico('shield', 15)} Saved on this device only, and nothing here is sent anywhere. The one thing fetched is exchange rates, when you open the converter online; the request carries nothing of yours. No live prices are fetched: everything researched carries its source and the date it was checked.</p>
  </section>`;
}

/* ═══ DURING ══════════════════════════════════════════════════════════════ */
function defaultDay() {
  const t = tripToday(); if (t) return t;
  return phase() === 'after' ? S.days.at(-1).date : S.days[0].date;
}
function stayFor(date) {
  return S.stays.find(s => { const r = stayRange(s); return date >= r.in && date < r.out; });
}
function renderDuring() {
  if (!selDay || !S.days.some(d => d.date === selDay)) selDay = defaultDay();
  const d = S.days.find(x => x.date === selDay), idx = S.days.indexOf(d);
  const today = tripToday(), isToday = today === d.date, ph = phase();
  const stay = stayFor(d.date);
  const legs = S.legs.filter(l => l.depDate === d.date || l.arrDate === d.date);
  const spent = S.expenses.filter(x => x.date === d.date);
  const hand = cashOnHand();
  const now = nowIn(d.tz).time;
  // What you should be doing: the latest thing that has started, until you mark
  // it done; after that, the first thing still to come.
  let next = null, isNow = false;
  if (isToday) {
    const started = d.items.filter(i => i.time && i.time <= now).sort((a, b) => a.time.localeCompare(b.time)).at(-1);
    if (started && !started.done) { next = started; isNow = true; }
    else next = d.items.find(i => !i.done && (!i.time || i.time > now)) || null;
  }
  const anniv = d.date === S.trip.anniversary;
  const toGo = diffDays(todayIST(), S.trip.start);
  return `
  <nav class="tr-days" aria-label="Days"><div class="ui-wrap"><div class="ui-rail ui-rail--chips">
    ${S.days.map(x => `<button class="ui-chip tr-day" data-act="day" data-id="${x.date}" aria-current="${x.date === d.date}">
      <span>${fmtD(x.date, { weekday: 'short' })}</span><b>${fmtD(x.date, { day: 'numeric' })}</b>${x.date === today ? '<i class="tr-day__now" aria-label="today"></i>' : ''}</button>`).join('')}
  </div></div></nav>

  <div class="ui-wrap tr-during">
    <div class="tr-during__main">
      <header class="tr-dayhead">
        <p class="ui-eyebrow">Day ${idx + 1} of ${S.days.length} · ${dayLong(d.date)} · ${esc(d.city)}</p>
        <h1 class="ui-title">${esc(d.title)}</h1>
        <div class="tr-dayhead__tags">
          ${anniv ? '<span class="ui-badge">Anniversary</span>' : ''}
          ${isToday ? '<span class="ui-status ui-status--accent">Today</span>' : ''}
          <span class="tr-clock" data-clock="${d.tz}">${clocks(d.tz)}</span>
          <button class="ui-btn ui-btn--ghost ui-btn--sm" data-act="day-edit" data-id="${d.date}">Edit day</button>
        </div>
      </header>

      ${ph === 'before' ? `<p class="ui-panel tr-preview">${ico('calendar', 18)} <span>The trip starts in ${toGo} day${toGo === 1 ? '' : 's'}. This is how ${dayShort(d.date)} will look; on the day this screen opens on it by itself.</span></p>` : ''}
      ${d.risk ? `<div class="ui-panel ui-panel--warn tr-risk">${ico('alert', 18)}<div><b>${d.risk === 'tight' ? 'Tight day.' : 'Long day.'}</b> ${esc(d.riskNote)}</div></div>` : ''}

      ${next ? `<div class="tr-next">
        <p class="ui-eyebrow">${isNow ? 'Now' : 'Next'}</p>
        <p class="tr-next__title">${next.time ? `<span class="fig">${next.time}</span> · ` : ''}${esc(next.title)}</p>
        ${next.note ? `<p class="ui-meta">${esc(next.note)}</p>` : ''}
        <div class="tr-next__actions">
          ${ext(mapUrl(next.place, d.tz), `${ico('pin', 18)} Directions`, 'ui-btn ui-btn--sm')}
          <button class="ui-btn ui-btn--outline ui-btn--sm" data-act="item-toggle" data-day="${d.date}" data-id="${next.id}">${ico('check', 16, 2)} Done</button>
        </div>
      </div>` : ''}

      <h2 class="tr-sub">Plan</h2>
      <ol class="tr-timeline">
        ${d.items.map(i => `<li class="tr-item${i.done ? ' is-done' : ''}${next && next.id === i.id ? ' is-next' : ''}">
          <button class="ui-check" data-act="item-toggle" data-day="${d.date}" data-id="${i.id}" aria-pressed="${i.done}" aria-label="${i.done ? 'Mark not done' : 'Mark done'}">${ico('check', 15, 2.4)}</button>
          <span class="tr-item__time fig">${i.time || '—'}${i.tz && i.tz !== d.tz ? `<small>${tzl(i.tz)}</small>` : ''}</span>
          <button class="tr-item__main" data-act="item" data-day="${d.date}" data-id="${i.id}">
            <span class="tr-item__title">${esc(i.title)}</span>
            <span class="tr-item__meta">${[i.dur, i.cost ? egp(i.cost) + ' for two' : '', i.note].filter(Boolean).map(esc).join(' · ')}</span>
          </button>
          ${i.place ? ext(mapUrl(i.place, i.tz || d.tz), ico('pin', 18), 'ui-square tr-item__map') : '<span></span>'}
        </li>`).join('')}
      </ol>
      <div class="tr-row-actions">${addBtn('item-add', 'Add to this day', `data-day="${d.date}"`)}
        <button class="ui-btn ui-btn--ghost ui-btn--sm" data-act="day-sort" data-id="${d.date}">Sort by time</button></div>
      ${d.note ? `<div class="ui-panel tr-planb"><p class="ui-eyebrow">Plan B and trade-offs</p><p>${esc(d.note)}</p></div>` : ''}
    </div>

    <aside class="tr-during__side">
      <h2 class="tr-sub">Tonight</h2>
      ${stay ? `<div class="ui-rows">${row({ act: 'stay', id: stay.id, icon: 'bed', title: stay.name ? esc(stay.name) : `${esc(stay.city)}: hotel not chosen`,
        meta: [stay.area, stay.ref && 'Ref ' + stay.ref, stay.phone].filter(Boolean).map(esc).join(' · ') || 'Add the booking', end: pill(STATUS, stay.status) })}</div>
        <div class="tr-row-actions">${ext(mapUrl(stay.name ? `${stay.name}, ${stay.city}` : stay.city, CAI), `${ico('pin', 16)} Map`, 'ui-btn ui-btn--outline ui-btn--sm')}${stay.phone ? `<a class="ui-btn ui-btn--outline ui-btn--sm" href="tel:${esc(stay.phone.replace(/[^\d+]/g, ''))}">${ico('phone', 16)} Call</a>` : ''}</div>`
        : `<p class="ui-panel ui-meta">${esc(d.tonight || 'No hotel on this day.')}</p>`}

      ${legs.length ? `<h2 class="tr-sub">Journeys</h2><div class="ui-rows">${legs.map(l => row({ act: 'leg', id: l.id, icon: l.mode, title: `${esc(l.from)} → ${esc(l.to)}`, meta: legMeta(l), end: pill(STATUS, l.status) })).join('')}</div>` : ''}
      <div class="tr-row-actions">${bookingsLink(d.date, 'This day\'s bookings and documents')}</div>

      <h2 class="tr-sub">Spent ${isToday ? 'today' : 'this day'}</h2>
      <div class="tr-rates">
        ${stat(inr(spentInr(spent)), `${spent.length} entr${spent.length === 1 ? 'y' : 'ies'}`)}
        ${stat(egp(hand.egp), 'cash in hand', hand.usd ? `and ${usd(hand.usd)}` : '')}
      </div>
      ${spent.length ? `<div class="ui-rows tr-gapless">${spent.map(x => row({ act: 'exp', id: x.id, title: `${esc(x.cat)}${x.note ? ': ' + esc(x.note) : ''}`, meta: `${x.pay === 'cash' ? 'Cash' : 'Card'}${x.cur !== 'INR' ? ' · ' + inr(toInr(x.amount, x.cur)) : ''}`, end: `<span class="ui-row__value">${money(x.amount, x.cur)}</span>` })).join('')}</div>` : ''}
      <div class="tr-row-actions">${addBtn('exp-add', 'Log spending', `data-day="${d.date}"`)}
        <button class="ui-btn ui-btn--outline ui-btn--sm" data-act="convert">${ico('swap', 16)} Convert</button></div>

      <h2 class="tr-sub">If something goes wrong</h2>
      <div class="ui-rows">
        ${row({ tag: 'a', attrs: 'href="tel:+201211299905"', title: 'Embassy of India, Cairo', meta: 'Emergency line for Indian citizens: +20 121 129 9905' })}
        ${S.insurance.helpline ? row({ tag: 'a', attrs: `href="tel:${esc(S.insurance.helpline.replace(/[^\d+]/g, ''))}"`, title: `Insurance: ${esc(S.insurance.insurer || 'helpline')}`, meta: esc(S.insurance.helpline) }) : ''}
        ${row({ tag: 'div', title: 'Police 122 · Ambulance 123 · Tourist police 126', meta: 'Not verified: confirm with your hotel on arrival' })}
      </div>
    </aside>
  </div>`;
}
// The clock for where the day happens comes first: India on the days at home, Cairo in Egypt.
function clocks(first = CAI) {
  const c = `Cairo <b class="fig">${nowIn(CAI).time}</b>`, i = `India <b class="fig">${nowIn(IST).time}</b>`;
  return first === IST ? `${i} · ${c}` : `${c} · ${i}`;
}

/* ═══ SHEETS ══════════════════════════════════════════════════════════════ */
const sheet = $('#sheet'), scrim = $('#scrim');
let sheetClose = null;
function openSheet(title, html, onMount) {
  $('#sheetTitle').textContent = title;
  $('#sheetBody').innerHTML = html;
  $('#sheetBody').scrollTop = 0;
  sheet.hidden = false;
  document.documentElement.classList.add('is-locked');
  requestAnimationFrame(() => { sheet.classList.add('is-on'); scrim.classList.add('is-on'); });
  onMount?.($('#sheetBody'));
  setTimeout(() => { const f = $('#sheetBody input:not([type=checkbox]):not([type=file]), #sheetBody textarea'); if (f && matchMedia('(min-width: 768px)').matches) f.focus(); }, 280);
}
function closeSheet() {
  sheet.classList.remove('is-on'); scrim.classList.remove('is-on');
  document.documentElement.classList.remove('is-locked');
  setTimeout(() => { if (!sheet.classList.contains('is-on')) sheet.hidden = true; }, 280);
  sheetClose?.(); sheetClose = null;
}
scrim.addEventListener('click', closeSheet);
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (Bookings.closeViewer()) return;            // a document full screen closes first
  if (sheet.classList.contains('is-on')) closeSheet();
});
(() => { // drag the grab handle down to close
  let y0 = null, dy = 0;
  const grab = $('.ui-sheet__grab');
  grab.addEventListener('pointerdown', e => { y0 = e.clientY; dy = 0; grab.setPointerCapture(e.pointerId); sheet.style.transition = 'none'; });
  grab.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; });
  grab.addEventListener('pointerup', () => { sheet.style.transition = ''; sheet.style.transform = ''; if (dy > 90) closeSheet(); y0 = null; });
})();

/* A form from a list of fields. Fields with half:true pair up side by side. */
function fieldHTML(f, v) {
  const val = v[f.k], name = `name="${f.k}"`, hint = f.hint ? `<span class="ui-hint">${f.hint}</span>` : '';
  const lab = `<span class="ui-label">${f.label}</span>`;
  if (f.type === 'select') return `<label class="ui-field">${lab}<select class="ui-input" ${name}>${f.options.map(([k, l]) => `<option value="${esc(k)}" ${String(val) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>${hint}</label>`;
  if (f.type === 'textarea') return `<label class="ui-field">${lab}<textarea class="ui-input" ${name} rows="3" placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea>${hint}</label>`;
  if (f.type === 'toggle') return `<label class="tr-toggle"><span><span class="ui-label">${f.label}</span>${hint}</span><input type="checkbox" class="ui-switch" ${name} ${val ? 'checked' : ''}></label>`;
  if (f.type === 'chips') return `<div class="ui-field">${lab}<div class="tr-chips" data-chips="${f.k}">${f.options.map(([k, l]) => `<button type="button" class="ui-chip" data-v="${esc(k)}" aria-pressed="${String(val) === String(k)}">${esc(l)}</button>`).join('')}</div>${hint}</div>`;
  const type = { money: 'text', number: 'text', date: 'date', time: 'time', url: 'url', tel: 'tel' }[f.type] || 'text';
  const im = f.type === 'money' || f.type === 'number' ? 'inputmode="decimal"' : f.type === 'digits' ? 'inputmode="numeric"' : '';
  const shown = val == null ? '' : f.type === 'money' ? fmtN(val) : val;
  return `<label class="ui-field">${lab}<input class="ui-input" type="${type}" ${name} ${im} value="${esc(shown)}" placeholder="${esc(f.placeholder || '')}" ${f.type === 'digits' ? `data-digits="${f.max}"` : f.max ? `maxlength="${f.max}"` : ''} autocomplete="off">${hint}</label>`;
}
function formHTML(fields, v) {
  let out = '', i = 0;
  while (i < fields.length) {
    const f = fields[i];
    if (f.section) { out += `<h3 class="tr-formsec">${f.section}</h3>`; i++; continue; }
    if (f.half && fields[i + 1]?.half) { out += `<div class="ui-grid2">${fieldHTML(f, v)}${fieldHTML(fields[i + 1], v)}</div>`; i += 2; continue; }
    out += fieldHTML(f, v); i++;
  }
  return out;
}
function readForm(root, fields) {
  const out = {};
  for (const f of fields) {
    if (f.section) continue;
    if (f.type === 'chips') { out[f.k] = root.querySelector(`[data-chips="${f.k}"] [aria-pressed="true"]`)?.dataset.v ?? null; continue; }
    const el = root.querySelector(`[name="${f.k}"]`); if (!el) continue;
    if (f.type === 'toggle') out[f.k] = el.checked;
    else if (f.type === 'money' || f.type === 'number') out[f.k] = parseNum(el.value);
    else out[f.k] = el.value.trim();
  }
  return out;
}

// A run of 13 to 19 digits that passes the Luhn check is a card number.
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

/* Edit a record: fields, then Save, optional Delete (two taps), optional files.
   After saving, done() runs in place of closing the sheet (Bookings uses it to
   go back to the booking). Deleting a record deletes its files too. Any text
   field that holds a card number is refused. */
function editForm({ title, fields, value, onSave, onDelete, intro = '', after = '', files = null, saveLabel = 'Save', validate, done }) {
  const body = `<form class="ui-form" novalidate>
    ${intro}
    ${formHTML(fields, value)}
    <p class="ui-error" role="alert" hidden></p>
    ${files ? filesHTML(files) : ''}
    ${after}
    <div class="tr-formbtns">
      <button class="ui-btn ui-btn--block" type="submit">${saveLabel}</button>
      ${onDelete ? '<button class="ui-btn ui-btn--danger ui-btn--block" type="button" data-del>Delete</button>' : ''}
    </div>
  </form>`;
  openSheet(title, body, root => {
    const form = root.querySelector('form');
    root.querySelectorAll('[data-chips]').forEach(g => g.addEventListener('click', e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    }));
    // A digits field never holds more than it should. A cap would keep the first
    // four of a pasted card number, which are not the last four, so it is cleared.
    root.querySelectorAll('[data-digits]').forEach(inp => inp.addEventListener('input', () => {
      const max = +inp.dataset.digits;
      if (inp.value.replace(/\D/g, '').length > max) {
        inp.value = '';
        const p = root.querySelector('.ui-error'); p.textContent = `Only the last ${max} digits. A longer number is cleared, not kept.`; p.hidden = false;
      }
    }));
    // Moving a journey's day moves its arrival with it, so it keeps its length.
    const dep = root.querySelector('[name="depDate"]'), arr = root.querySelector('[name="arrDate"]');
    if (dep && arr) {
      let was = dep.value;
      dep.addEventListener('change', () => {
        if (dep.value && was && arr.value) arr.value = addDays(arr.value, diffDays(was, dep.value));
        else if (dep.value && !arr.value) arr.value = dep.value;
        was = dep.value;
      });
    }
    root.querySelectorAll('input[inputmode="decimal"]').forEach(inp => inp.addEventListener('blur', () => {
      const n = parseNum(inp.value); if (n != null && fields.find(f => f.k === inp.name)?.type === 'money') inp.value = fmtN(n);
    }));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const v = readForm(root, fields);
      const typed = fields.filter(f => f.k && (!f.type || f.type === 'textarea')).map(f => v[f.k]);
      const err = validate?.(v) || (typed.some(looksLikeCard) ? 'That looks like a card number. Keep card numbers out of this app.' : '');
      if (err) { const p = root.querySelector('.ui-error'); p.textContent = err; p.hidden = false; p.scrollIntoView({ block: 'center' }); return; }
      await onSave(v); await save(); render();
      if (done) done(); else closeSheet();
    });
    const del = root.querySelector('[data-del]');
    if (del) del.addEventListener('click', async () => {
      const n = files?.files?.length || 0;
      if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = n ? `Tap again to delete it and its ${n === 1 ? 'file' : n + ' files'}` : 'Tap again to delete'; return; }
      for (const f of files?.files || []) await store.deleteFile(f.id);
      await onDelete(); await save(); closeSheet(); render(); toast('Deleted.');
    });
    if (files) bindFiles(root, files);
  });
}

/* ── attached files (booking PDFs, e-visas, tickets) ───────────────────── */
const MAX_FILES = 3;   // per booking, as in Bookings
function filesHTML(rec) {
  return `<div class="tr-files"><h3 class="tr-formsec">Files on this device <span class="ui-meta">${rec.files.length} of ${MAX_FILES}</span></h3>
    <div class="ui-rows" data-files>${rec.files.map(f => `<div class="ui-row"><span class="ui-row__icon">${ico('file', 18)}</span>
      <button type="button" class="ui-row__main" data-open-file="${f.id}"><span class="ui-row__title">${esc(f.name)}</span><span class="ui-row__meta">${Math.max(1, Math.round(f.size / 1024))} KB · open</span></button>
      <button type="button" class="ui-square" data-rm-file="${f.id}" aria-label="Remove ${esc(f.name)}">${ico('close', 16)}</button></div>`).join('') || '<div class="ui-row ui-meta">No files yet. Attach the booking confirmation so it opens offline.</div>'}</div>
    ${rec.files.length < MAX_FILES ? `<button type="button" class="ui-btn ui-btn--outline ui-btn--sm tr-add" data-add-file>${ico('plus', 16, 2)} Attach a PDF or photo</button>` : `<p class="ui-meta tr-after">${MAX_FILES} of ${MAX_FILES}. Remove one to attach another.</p>`}</div>`;
}
function bindFiles(root, rec) {
  const addBtn = root.querySelector('[data-add-file]');
  if (addBtn) addBtn.onclick = () => {
    const inp = $('#fileIn'); inp.accept = 'application/pdf,.pdf,image/*'; inp.multiple = false;
    inp.onchange = async () => {
      const f = inp.files[0]; inp.value = ''; if (!f) return;
      if (rec.files.length >= MAX_FILES) { toast(`Up to ${MAX_FILES} files a booking.`); return; }
      if (!/^image\/|pdf$/.test(f.type) && !/\.pdf$/i.test(f.name)) { toast('Attach a PDF or a photo.'); return; }
      if (f.size > 15 * 1024 * 1024) { toast('That file is over 15 MB.'); return; }
      const fid = uid('f');
      try { await store.putFile(fid, f); } catch { toast('This browser will not store files here. Try the installed app or another browser.'); return; }
      rec.files.push({ id: fid, name: f.name, type: f.type, size: f.size, added: new Date().toISOString() }); await save();
      root.querySelector('.tr-files').outerHTML = filesHTML(rec); bindFiles(root, rec);
      toast('Attached. It opens without a connection.');
    };
    inp.click();
  };
  root.querySelectorAll('[data-open-file]').forEach(b => b.onclick = () => Bookings.view(rec.files.find(f => f.id === b.dataset.openFile)));
  root.querySelectorAll('[data-rm-file]').forEach(b => b.onclick = async () => {
    const fid = b.dataset.rmFile; await store.deleteFile(fid);
    rec.files = rec.files.filter(f => f.id !== fid); await save();
    root.querySelector('.tr-files').outerHTML = filesHTML(rec); bindFiles(root, rec);
  });
}

/* ── the editors ───────────────────────────────────────────────────────── */
const statusField = { k: 'status', label: 'Booking status', type: 'chips', options: opts(STATUS) };
const verifyField = { k: 'verify', label: 'How sure is this?', type: 'select', options: opts(VERIFY) };
const tzField = (k, label) => ({ k, label, type: 'select', options: TZ_OPTIONS, half: true });

function editLeg(id, { preset = {}, done } = {}) {
  const isNew = !id, l = isNew ? { id: uid('l'), mode: 'car', from: '', to: '', depDate: selDay || S.trip.start, depTime: '', depTz: CAI, arrDate: selDay || S.trip.start, arrTime: '', arrTz: CAI, operator: '', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cancellation: '', status: 'research', verify: 'unverified', url: '', note: '', files: [], ...preset } : S.legs.find(x => x.id === id);
  const t = legTimes(l);
  editForm({
    title: isNew ? 'New journey' : `${l.from} → ${l.to}`,
    intro: !isNew && t.mins != null ? `<p class="ui-panel ui-meta">Takes ${hm(t.mins)} once the time zones are allowed for.</p>` : '',
    value: { cur: 'INR', ...l }, files: isNew ? null : l,
    fields: [
      { k: 'mode', label: 'How', type: 'select', options: Object.entries(MODES) },
      { k: 'from', label: 'From', half: true }, { k: 'to', label: 'To', half: true },
      { section: 'Leaves' },
      { k: 'depDate', label: 'Date', type: 'date', half: true }, { k: 'depTime', label: 'Time', type: 'time', half: true },
      tzField('depTz', 'Time zone'), { k: 'terminalFrom', label: 'Terminal or station', half: true },
      { section: 'Arrives' },
      { k: 'arrDate', label: 'Date', type: 'date', half: true }, { k: 'arrTime', label: 'Time', type: 'time', half: true },
      tzField('arrTz', 'Time zone'), { k: 'terminalTo', label: 'Terminal or station', half: true },
      { section: 'Booking' },
      { k: 'operator', label: 'Operator or driver', half: true }, { k: 'number', label: 'Flight, train or bus no.', half: true },
      { k: 'ref', label: 'Booking reference or PNR', half: true }, { k: 'phone', label: 'Contact phone', type: 'tel', half: true },
      { k: 'price', label: 'Price for both', type: 'money', half: true }, { k: 'cur', label: 'Currency', type: 'select', options: [['INR', '₹'], ['EGP', 'EGP'], ['USD', 'US$']], half: true },
      { k: 'seat', label: 'Seats, coach, berth', half: true }, { k: 'baggage', label: 'Baggage', half: true },
      { k: 'cancellation', label: 'Cancellation terms' },
      statusField, verifyField,
      { k: 'url', label: 'Official booking page', type: 'url', placeholder: 'https://' },
      { k: 'note', label: 'Notes', type: 'textarea' },
    ],
    after: !isNew && l.url ? `<p>${ext(l.url, `Open the booking page ${ico('link', 14)}`, 'ui-btn ui-btn--outline ui-btn--sm')}</p>` : '',
    validate: v => {
      if (!(v.from && v.to)) return 'Add where it leaves from and where it goes.';
      const dep = toUTC(v.depDate, v.depTime, v.depTz), arr = toUTC(v.arrDate, v.arrTime, v.arrTz);
      if ((v.arrDate && v.depDate && v.arrDate < v.depDate) || (dep != null && arr != null && arr < dep)) return 'It cannot arrive before it leaves.';
      return '';
    },
    onSave: v => { Object.assign(l, v); if (isNew) S.legs.push(l); },
    onDelete: isNew ? null : () => { S.legs = S.legs.filter(x => x !== l); },
    done: done && (() => done('leg:' + l.id)),
  });
}

function editStay(id, { preset = {}, done } = {}) {
  const isNew = !id, s = isNew ? { id: uid('s'), city: '', name: '', area: '', checkIn: selDay || S.trip.start, nights: 1, checkInTime: '', checkOutTime: '', room: '', breakfast: '', cancellation: '', price: null, ref: '', phone: '', url: '', candidates: '', status: 'research', verify: 'unverified', note: '', files: [], ...preset } : S.stays.find(x => x.id === id);
  editForm({
    title: isNew ? 'New stay' : (s.name || s.city), value: s, files: isNew ? null : s,
    fields: [
      { k: 'city', label: 'City', half: true }, { k: 'name', label: 'Hotel', half: true },
      { k: 'checkIn', label: 'Check in', type: 'date', half: true }, { k: 'nights', label: 'Nights', type: 'number', half: true },
      { k: 'checkInTime', label: 'Check-in from', type: 'time', half: true }, { k: 'checkOutTime', label: 'Check out by', type: 'time', half: true },
      { k: 'area', label: 'Area or address' },
      { k: 'room', label: 'Room type', half: true }, { k: 'breakfast', label: 'Breakfast', type: 'select', options: [['', 'Not known'], ['yes', 'Included'], ['no', 'Not included']], half: true },
      { k: 'price', label: 'Total with taxes, ₹', type: 'money', half: true }, { k: 'ref', label: 'Booking reference', half: true },
      { k: 'cancellation', label: 'Cancellation terms' },
      { k: 'phone', label: 'Hotel phone', type: 'tel', half: true }, { k: 'url', label: 'Booking page', type: 'url', half: true },
      statusField, verifyField,
      { k: 'candidates', label: 'Shortlist', type: 'textarea' },
      { k: 'note', label: 'Notes', type: 'textarea' },
    ],
    validate: v => (v.city ? (v.nights >= 1 ? '' : 'At least one night.') : 'Add the city.'),
    onSave: v => { Object.assign(s, v); if (isNew) S.stays.push(s); S.stays.sort((a, b) => a.checkIn.localeCompare(b.checkIn)); },
    onDelete: isNew ? null : () => { S.stays = S.stays.filter(x => x !== s); },
    done: done && (() => done('stay:' + s.id)),
  });
}

function editActivity(id, { preset = {}, done } = {}) {
  const isNew = !id, a = isNew ? { id: uid('a'), name: '', place: '', date: selDay || S.trip.start, time: '', operator: '', phone: '', ref: '', price: null, cur: 'EGP', per: 'person', placeholder: false, planned: true, optional: false, cut: null, need: '', status: 'research', verify: 'unverified', url: '', checked: '', note: '', files: [], ...preset } : S.activities.find(x => x.id === id);
  editForm({
    title: isNew ? 'New ticket or activity' : a.name, value: { ...a, per: a.per || 'person' }, files: isNew ? null : a,
    fields: [
      { k: 'name', label: 'Name' },
      { k: 'place', label: 'Place, for the map', half: true }, { k: 'date', label: 'Day', type: 'date', half: true },
      { k: 'time', label: 'Time, local', type: 'time', half: true }, { k: 'ref', label: 'Booking reference', half: true },
      { k: 'operator', label: 'Operator or guide', half: true }, { k: 'phone', label: 'Their phone', type: 'tel', half: true },
      { k: 'price', label: 'Price', type: 'number', half: true }, { k: 'cur', label: 'Currency', type: 'select', options: [['EGP', 'EGP'], ['USD', 'US$'], ['INR', '₹']], half: true },
      { k: 'per', label: 'Price is', type: 'select', options: [['person', 'Per person'], ['group', 'For both']], half: true },
      { k: 'cut', label: 'Cut order if over budget', type: 'number', half: true, hint: 'Blank: never cut' },
      { k: 'need', label: 'How to book' },
      { k: 'planned', label: 'In the plan', type: 'toggle' },
      { k: 'optional', label: 'Optional extra', type: 'toggle' },
      { k: 'placeholder', label: 'Price is a placeholder', type: 'toggle', hint: 'Switch off once you have a real price.' },
      statusField, verifyField,
      { k: 'url', label: 'Official ticket page', type: 'url', half: true }, { k: 'checked', label: 'Last checked', type: 'date', half: true },
      { k: 'note', label: 'Notes', type: 'textarea' },
    ],
    after: a.url ? `<p>${ext(a.url, `Open the source ${ico('link', 14)}`, 'ui-btn ui-btn--outline ui-btn--sm')}</p>` : '',
    validate: v => (v.name ? '' : 'Give it a name.'),
    onSave: v => { Object.assign(a, v); if (isNew) S.activities.push(a); },
    onDelete: isNew ? null : () => { S.activities = S.activities.filter(x => x !== a); },
    done: done && (() => done('act:' + a.id)),
  });
}

function editLine(id) {
  const isNew = !id, b = isNew ? { id: uid('b'), label: '', low: 0, exp: 0, high: 0, actual: null, status: 'estimate', pay: 'card', cut: null, verify: 'unverified', note: '' } : S.budget.find(x => x.id === id);
  editForm({
    title: isNew ? 'New budget line' : b.label, value: b,
    fields: [
      { k: 'label', label: 'What' },
      { k: 'low', label: 'Low, ₹', type: 'money', half: true }, { k: 'exp', label: 'Expected, ₹', type: 'money', half: true },
      { k: 'high', label: 'High, ₹', type: 'money', half: true }, { k: 'actual', label: 'Actual, ₹', type: 'money', half: true },
      { k: 'status', label: 'Status', type: 'chips', options: opts(BSTATUS) },
      { k: 'pay', label: 'Paid by', type: 'chips', options: Object.entries(PAY) },
      { k: 'cut', label: 'Cut order if over budget', type: 'number', hint: 'Blank: never cut. Cutting brings it down to the low case.' },
      verifyField,
      { k: 'note', label: 'Notes', type: 'textarea' },
    ],
    validate: v => (v.label ? '' : 'Say what it is for.'),
    onSave: v => { for (const k of ['low', 'exp', 'high']) v[k] = v[k] ?? 0; Object.assign(b, v); if (isNew) S.budget.push(b); },
    onDelete: isNew ? null : () => { S.budget = S.budget.filter(x => x !== b); },
  });
}

function editTraveller(id) {
  const t = S.travellers.find(x => x.id === id);
  editForm({
    title: t.name, value: t, files: t,
    intro: `<p class="ui-panel ui-meta">Passport must run to ${dateOnly(addMonths('2027-02-10', 6))} or later (six months, reported). Only the expiry date is kept here, not the passport number.</p>`,
    fields: [
      { k: 'name', label: 'Name' },
      { k: 'passportExpiry', label: 'Passport expires', type: 'date', half: true }, { k: 'blankPages', label: 'Blank pages', type: 'number', half: true },
      { k: 'visa', label: 'e-Visa', type: 'chips', options: opts(VISA) },
      { k: 'visaRef', label: 'e-Visa reference' },
      { k: 'note', label: 'Notes', type: 'textarea' },
    ],
    after: `<p>${ext('https://www.visa2egypt.gov.eg/', `Official e-Visa portal ${ico('link', 14)}`, 'ui-btn ui-btn--outline ui-btn--sm')}</p>`,
    onSave: v => Object.assign(t, v),
  });
}
function editInsurance() {
  editForm({ title: 'Travel insurance', value: S.insurance, fields: [
    { k: 'insurer', label: 'Insurer', half: true }, { k: 'policy', label: 'Policy number', half: true },
    { k: 'helpline', label: 'Emergency helpline', type: 'tel' },
    { k: 'adventure', label: 'Covers balloon and water sports', type: 'select', options: [['unknown', 'Not checked'], ['yes', 'Yes, in writing'], ['no', 'No']] },
    statusField, { k: 'note', label: 'Notes', type: 'textarea' }],
  onSave: v => Object.assign(S.insurance, v) });
}
function editSim() {
  editForm({ title: 'eSIM or local SIM', value: S.sim, fields: [
    { k: 'provider', label: 'Provider', half: true }, { k: 'plan', label: 'Plan', half: true }, statusField, { k: 'note', label: 'Notes', type: 'textarea' }],
  onSave: v => Object.assign(S.sim, v) });
}
function editCard(id) {
  const isNew = !id, c = isNew ? { id: uid('c'), name: '', network: 'visa', last4: '', markup: null, intl: false, atm: false, note: '' } : S.cards.find(x => x.id === id);
  editForm({
    title: isNew ? 'New card' : `${c.name || 'Card'} ··${c.last4}`, value: c,
    intro: '<p class="ui-panel ui-meta">Only a name and the last four digits. Never the full number, the CVV, a PIN or an OTP: this app will not take them.</p>',
    fields: [
      { k: 'name', label: 'Name it', placeholder: 'e.g. HDFC credit', half: true }, { k: 'last4', label: 'Last four digits', type: 'digits', max: 4, half: true },
      { k: 'network', label: 'Network', type: 'chips', options: [['visa', 'Visa'], ['mastercard', 'Mastercard'], ['rupay', 'RuPay'], ['amex', 'Amex'], ['other', 'Other']] },
      { k: 'markup', label: 'Foreign markup, %', type: 'number', half: true, hint: 'From your bank' },
      { k: 'intl', label: 'International use switched on', type: 'toggle' },
      { k: 'atm', label: 'Can withdraw cash abroad', type: 'toggle' },
      { k: 'note', label: 'Notes', type: 'textarea', placeholder: 'Limits, the bank\'s helpline…' },
    ],
    validate: v => {
      if (!/^\d{4}$/.test(v.last4)) return 'Four digits: the last four on the card, nothing more.';
      if ([v.name, v.note].some(t => /(?:\d[ -]?){12,}/.test(t || ''))) return 'That looks like a card number. Keep only the last four digits here.';
      return '';
    },
    onSave: v => { Object.assign(c, v); if (isNew) S.cards.push(c); },
    onDelete: isNew ? null : () => { S.cards = S.cards.filter(x => x !== c); },
  });
}
function editRate(cur) {
  const r = S.rates[cur];
  editForm({ title: cur === 'egp' ? 'Egyptian pound rate' : 'US dollar rate', value: r,
    intro: '<p class="ui-panel ui-meta">Mid-market rates. What a bank, an ATM or an exchange actually gives you is worse, so treat every rupee figure here as approximate. A rate you type here is kept until you tap Refresh in the converter.</p>',
    fields: [
      { k: 'inr', label: `₹ for 1 ${cur === 'egp' ? 'EGP' : 'US$'}`, type: 'number', half: true }, { k: 'checked', label: 'Checked on', type: 'date', half: true },
      { k: 'source', label: 'Source' }, { k: 'url', label: 'Link', type: 'url' }],
    after: r.url ? `<p>${ext(r.url, `Open the source ${ico('link', 14)}`, 'ui-btn ui-btn--outline ui-btn--sm')}</p>` : '',
    validate: v => (v.inr > 0 ? '' : 'Enter the rate.'),
    onSave: v => {
      if (v.inr !== r.inr) { if (v.checked === r.checked) v.checked = todayIST(); v.editedAt = new Date().toISOString(); v.fetchedAt = null; }
      Object.assign(r, v);
    },
  });
}
function editCashPlan() {
  const v = { ...S.cash.plan, usdReserve: S.cash.usdReserve };
  editForm({ title: 'Cash plan', value: v, intro: '<p class="ui-panel ui-meta">EGP for both of you, for the whole stay. A starting estimate: adjust it to how you travel.</p>',
    fields: [
      { k: 'tips', label: 'Tips, EGP', type: 'money', half: true }, { k: 'taxis', label: 'Taxis, EGP', type: 'money', half: true },
      { k: 'food', label: 'Small meals and water, EGP', type: 'money', half: true }, { k: 'markets', label: 'Markets, EGP', type: 'money', half: true },
      { k: 'fees', label: 'Small fees, EGP', type: 'money', half: true }, { k: 'extras', label: 'Boats and extras, EGP', type: 'money', half: true },
      { k: 'usdReserve', label: 'US$ reserve to buy in India', type: 'money' }],
    onSave: x => { const { usdReserve, ...plan } = x; for (const k in plan) plan[k] = plan[k] ?? 0; S.cash.plan = plan; S.cash.usdReserve = usdReserve ?? 0; },
  });
}
function editCash(id) {
  const isNew = !id, e = isNew ? { id: uid('m'), date: tripToday() || todayIST(), src: 'atm', cur: 'EGP', amount: null, usedUsd: null, feeInr: null, note: '' } : S.cash.entries.find(x => x.id === id);
  editForm({ title: isNew ? 'Cash taken out or bought' : 'Cash entry', value: e, fields: [
    { k: 'src', label: 'Where from', type: 'chips', options: [['atm', 'ATM'], ['exchange', 'Exchanged'], ['brought', 'Brought from India']] },
    { k: 'amount', label: 'Amount', type: 'money', half: true }, { k: 'cur', label: 'Currency', type: 'select', options: [['EGP', 'EGP'], ['USD', 'US$']], half: true },
    { k: 'usedUsd', label: 'US$ given, if exchanged', type: 'money', half: true }, { k: 'feeInr', label: 'Fees, ₹', type: 'money', half: true },
    { k: 'date', label: 'Date', type: 'date' }, { k: 'note', label: 'Note' }],
    validate: v => (v.amount > 0 ? '' : 'Enter the amount.'),
    onSave: v => { Object.assign(e, v); if (isNew) S.cash.entries.push(e); },
    onDelete: isNew ? null : () => { S.cash.entries = S.cash.entries.filter(x => x !== e); },
  });
}
function editQuestion(id) {
  const q = S.questions.find(x => x.id === id);
  editForm({ title: 'Question', value: q, fields: [
    { k: 'q', label: 'Question', type: 'textarea' }, { k: 'a', label: 'Answer, or what you know so far', type: 'textarea' }, { k: 'done', label: 'Answered', type: 'toggle' }],
    onSave: v => Object.assign(q, v),
    onDelete: () => { S.questions = S.questions.filter(x => x !== q); },
  });
}
function editPrep(id) {
  const isNew = !id, p = isNew ? { id: uid('p'), text: '', done: false } : S.prep.find(x => x.id === id);
  editForm({ title: isNew ? 'New checklist item' : 'Checklist item', value: p, fields: [{ k: 'text', label: 'Item', type: 'textarea' }],
    validate: v => (v.text ? '' : 'Write the item.'),
    onSave: v => { Object.assign(p, v); if (isNew) S.prep.push(p); },
    onDelete: isNew ? null : () => { S.prep = S.prep.filter(x => x !== p); } });
}
function editNote(id) {
  const isNew = !id, n = isNew ? { id: uid('n'), topic: '', claim: '', value: '', url: '', checked: todayIST(), verify: 'unverified', confidence: 'medium' } : S.notes.find(x => x.id === id);
  editForm({ title: isNew ? 'New source' : n.claim, value: n, fields: [
    { k: 'topic', label: 'Topic', half: true }, { k: 'confidence', label: 'Confidence', type: 'select', options: [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], half: true },
    { k: 'claim', label: 'What it is about' }, { k: 'value', label: 'What it says', type: 'textarea' },
    { k: 'url', label: 'Source link', type: 'url' }, { k: 'checked', label: 'Last checked', type: 'date', half: true }, { ...verifyField, half: true }],
    after: !isNew ? `<div class="tr-row-actions">${n.url ? ext(n.url, `Open the source ${ico('link', 14)}`, 'ui-btn ui-btn--outline ui-btn--sm') : ''}
      <button type="button" class="ui-btn ui-btn--outline ui-btn--sm" data-checked-today>Checked it today</button></div>` : '',
    validate: v => (v.claim ? '' : 'Say what it is about.'),
    onSave: v => { Object.assign(n, v); if (isNew) S.notes.push(n); },
    onDelete: isNew ? null : () => { S.notes = S.notes.filter(x => x !== n); } });
  const b = $('[data-checked-today]');
  if (b) b.onclick = async () => { n.checked = todayIST(); await save(); closeSheet(); render(); toast('Marked as checked today.'); };
}
function editItem(date, id) {
  const d = S.days.find(x => x.date === date), isNew = !id;
  const i = isNew ? { id: uid('i'), time: '', title: '', place: '', dur: '', cost: null, note: '', done: false } : d.items.find(x => x.id === id);
  const pos = d.items.indexOf(i);
  editForm({ title: isNew ? `Add to ${dayShort(date)}` : i.title, value: { ...i, tz: i.tz || d.tz }, fields: [
    { k: 'title', label: 'What' },
    { k: 'time', label: 'Time', type: 'time', half: true }, { k: 'tz', label: 'Zone', type: 'select', options: TZ_OPTIONS, half: true },
    { k: 'place', label: 'Place, for the map' },
    { k: 'dur', label: 'How long', half: true, placeholder: 'e.g. about 2 h' }, { k: 'cost', label: 'Cost for two, EGP', type: 'money', half: true },
    { k: 'note', label: 'Notes', type: 'textarea' }, { k: 'done', label: 'Done', type: 'toggle' }],
    after: !isNew ? `<div class="tr-row-actions"><button type="button" class="ui-btn ui-btn--outline ui-btn--sm" data-move="-1" ${pos === 0 ? 'disabled' : ''}>${ico('up', 16, 2)} Earlier</button>
      <button type="button" class="ui-btn ui-btn--outline ui-btn--sm" data-move="1" ${pos === d.items.length - 1 ? 'disabled' : ''}>${ico('down', 16, 2)} Later</button></div>` : '',
    validate: v => (v.title ? '' : 'Say what it is.'),
    onSave: v => { if (v.tz === d.tz) delete v.tz; Object.assign(i, v); if (!('tz' in v)) delete i.tz; if (isNew) d.items.push(i); },
    onDelete: isNew ? null : () => { d.items = d.items.filter(x => x !== i); } });
  document.querySelectorAll('[data-move]').forEach(b => b.onclick = async () => {
    const to = pos + Number(b.dataset.move); d.items.splice(pos, 1); d.items.splice(to, 0, i);
    await save(); closeSheet(); render();
  });
}
function editDay(date) {
  const d = S.days.find(x => x.date === date);
  editForm({ title: dayLong(date), value: d, fields: [
    { k: 'title', label: 'Title' }, { k: 'city', label: 'Where' },
    { k: 'risk', label: 'How demanding', type: 'chips', options: [['', 'Comfortable'], ['long', 'Long day'], ['tight', 'Tight']] },
    { k: 'riskNote', label: 'Why', type: 'textarea' }, { k: 'note', label: 'Plan B and trade-offs', type: 'textarea' }],
    onSave: v => Object.assign(d, v) });
}
function editExpense(id, day, preset = {}) {
  const isNew = !id;
  const dflt = day || (tab === 'during' ? selDay : null) || tripToday() || todayIST();
  const inEgypt = S.days.find(x => x.date === dflt)?.tz === CAI;
  const x = isNew ? { id: uid('x'), date: dflt, amount: null, cur: inEgypt ? 'EGP' : 'INR', pay: inEgypt ? 'cash' : 'card', cat: 'Food', note: '', ...preset } : S.expenses.find(e => e.id === id);
  editForm({ title: isNew ? 'Log spending' : 'Spending', value: x, saveLabel: isNew ? 'Save' : 'Save changes', fields: [
    { k: 'amount', label: 'Amount', type: 'money', half: true }, { k: 'cur', label: 'Currency', type: 'select', options: [['EGP', 'EGP'], ['INR', '₹'], ['USD', 'US$']], half: true },
    { k: 'pay', label: 'Paid with', type: 'chips', options: [['cash', 'Cash'], ['card', 'Card']] },
    { k: 'cat', label: 'For', type: 'chips', options: CATS.map(c => [c, c]) },
    { k: 'note', label: 'Note', placeholder: 'Optional' }, { k: 'date', label: 'Day', type: 'date' }],
    validate: v => (v.amount > 0 ? '' : 'Enter the amount.'),
    onSave: v => { Object.assign(x, v); if (isNew) S.expenses.push(x); if (isNew) setTimeout(() => toast(`Saved: ${money(x.amount, x.cur)}${x.cur !== 'INR' ? ' (' + inr(toInr(x.amount, x.cur)) + ')' : ''}.`), 300); },
    onDelete: isNew ? null : () => { S.expenses = S.expenses.filter(e => e !== x); } });
}
/* ═══ CONVERTER ═══════════════════════════════════════════════════════════
   The shared studio converter in a sheet. Its live rates become the trip's
   rates, unless you typed one in after them; "Log" carries the figure into a
   new spending entry. */
let conv = null;
function openConverter() {
  openSheet('Converter', '<div id="cvHost"></div>', body => {
    conv = Converter.mount(body.querySelector('#cvHost'), {
      compact: true,
      saved: () => ({ EGP: S.rates.egp, USD: S.rates.usd }),
      markups: S.cards.filter(c => c.markup > 0).map(c => ({ name: `${c.name || 'Card'}${c.last4 ? ' ··' + c.last4 : ''}`, pct: +c.markup })),
      onLive: async live => { if (adoptLive(live)) { await save(); render(); } },
      onLog: (amount, cur) => { closeSheet(); editExpense(null, null, { amount, cur, pay: cur === 'INR' ? 'card' : 'cash' }); },
    });
  });
  sheetClose = () => { conv?.destroy(); conv = null; };
}
const istDate = iso => new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
function adoptLive(live) {
  if (!live?.inrPer || !live.fetchedAt) return false;
  let changed = false;
  for (const [k, c, dp] of [['egp', 'EGP', 3], ['usd', 'USD', 2]]) {
    const r = S.rates[k], v = live.inrPer[c];
    if (!(v > 0) || live.fetchedAt <= Converter.stamp(r)) continue;
    Object.assign(r, { inr: +v.toFixed(dp), checked: istDate(live.fetchedAt), fetchedAt: live.fetchedAt, editedAt: null,
      source: `${live.source}, live mid-market${live.asOf ? ', published ' + dateOnly(istDate(live.asOf)) : ''}`, url: live.url });
    changed = true;
  }
  return changed;
}

function menuSheet() {
  openSheet('Export and data', `<div class="ui-rows">
    ${row({ act: 'export-md', icon: 'doc', title: 'Export as Markdown' })}
    ${row({ act: 'print', icon: 'file', title: 'Print or save as PDF' })}
    ${row({ act: 'backup', icon: 'down', title: 'Back up as JSON' })}
    ${row({ act: 'restore', icon: 'up', title: 'Restore a backup' })}
  </div><p class="tr-privacy ui-meta">${ico('shield', 15)} Saved on this device only.</p>`);
}

/* ═══ EXPORTS ═════════════════════════════════════════════════════════════ */
function download(name, mime, text) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const mdCell = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
function markdown() {
  const b = budget(), L = [];
  L.push(`# ${S.trip.name}: ${S.trip.kind.toLowerCase()}, ${dateOnly(S.trip.start)} to ${dateOnly(S.trip.end)}`, '');
  L.push(`${T()} adults from ${S.trip.home}. Anniversary on ${dayLong(S.trip.anniversary)}. Exported ${dateOnly(todayIST())}.`, '');
  L.push(`Route: ${S.trip.route}`, '');
  L.push('## Needs attention', '', ...warnings().map(w => `- ${w.text}`), '');
  L.push('## Open questions', '', ...S.questions.map(q => `- [${q.done ? 'x' : ' '}] ${q.q}${q.a ? ` (${q.a})` : ''}`), '');
  L.push('## Journeys', '', '| Date | Journey | Times | Operator | Ref | Status | How sure |', '|---|---|---|---|---|---|---|');
  for (const l of legsSorted()) { const t = legTimes(l); L.push(`| ${dayShort(l.depDate)} | ${mdCell(l.from)} → ${mdCell(l.to)} | ${l.depTime ? `${l.depTime} ${tzl(l.depTz)} → ${l.arrTime} ${tzl(l.arrTz)}${t.mins != null ? ` (${hm(t.mins)})` : ''}` : 'to choose'} | ${mdCell(l.operator)} | ${mdCell(l.ref)} | ${STATUS[l.status][0]} | ${VERIFY[l.verify][0]} |`); }
  L.push('', '## Stays', '', '| Nights | City | Hotel | Total | Ref | Status |', '|---|---|---|---|---|---|');
  for (const s of S.stays) { const r = stayRange(s); L.push(`| ${dayShort(r.in)} → ${dayShort(r.out)} | ${mdCell(s.city)} | ${mdCell(s.name || 'Not chosen: ' + s.candidates)} | ${s.price ? inr(s.price) : ''} | ${mdCell(s.ref)} | ${STATUS[s.status][0]} |`); }
  L.push('', '## Day by day', '');
  for (const d of S.days) {
    L.push(`### ${dayLong(d.date)}: ${d.title}${d.date === S.trip.anniversary ? ' (anniversary)' : ''}`, '');
    if (d.risk) L.push(`> ${d.risk === 'tight' ? 'Tight day' : 'Long day'}: ${d.riskNote}`, '');
    for (const i of d.items) L.push(`- ${i.done ? '~~' : ''}${i.time ? `**${i.time}${i.tz && i.tz !== d.tz ? ' ' + tzl(i.tz) : ''}** ` : ''}${i.title}${i.place ? ` (${i.place})` : ''}${i.done ? '~~' : ''}${[i.dur, i.note].filter(Boolean).length ? ': ' + [i.dur, i.note].filter(Boolean).join('; ') : ''}`);
    if (d.note) L.push('', `Plan B: ${d.note}`);
    L.push('');
  }
  L.push('## Tickets and activities', '', '| Day | What | Price | Planned | How sure |', '|---|---|---|---|---|');
  for (const a of S.activities) L.push(`| ${dayShort(a.date)} | ${mdCell(a.name)} | ${a.price != null ? money(a.price, a.cur) : ''}${a.placeholder ? ' (placeholder)' : ''} | ${a.planned ? 'Yes' : 'No'}${a.optional ? ', optional' : ''} | ${VERIFY[a.verify][0]} |`);
  L.push('', `## Budget (₹, for two)`, '', `Expected ${inr(b.exp)} (${inr(b.perPerson)} each); range ${inr(b.low)} to ${inr(b.high)}. Goal ${inr(S.trip.budgetMin)} to ${inr(S.trip.budgetMax)}. Committed ${inr(b.committed)}.`, '',
    '| Line | Low | Expected | High | Status | Paid by |', '|---|---|---|---|---|---|');
  for (const x of S.budget) L.push(`| ${mdCell(x.label)} | ${inr(x.low)} | ${inr(x.exp)} | ${inr(x.high)} | ${BSTATUS[x.status][0]} | ${PAY[x.pay]} |`);
  L.push(`| Tickets and activities | ${inr(b.acts.low)} | ${inr(b.acts.exp)} | ${inr(b.acts.high)} | From list | Card |`, '');
  L.push('## Cash', '', `Rates: 1 EGP = ₹${S.rates.egp.inr} (${S.rates.egp.source}, checked ${S.rates.egp.checked}); 1 US$ = ₹${S.rates.usd.inr} (${S.rates.usd.source}, checked ${S.rates.usd.checked}).`, '',
    `Plan: ${egp(cashPlanTotal())} for two (${inr(toInr(cashPlanTotal(), 'EGP'))}), plus a ${usd(S.cash.usdReserve)} reserve.`, '');
  L.push('## Sources', '', ...S.notes.map(n => `- **${n.claim}**: ${n.value}. ${VERIFY[n.verify][0]}, ${n.confidence} confidence${n.checked ? `, checked ${n.checked}` : ''}.${n.url ? ` <${n.url}>` : ''}`), '');
  L.push('## Emergency', '', '- Embassy of India, Cairo, emergency line for Indian citizens: +20 121 129 9905', `- Insurance: ${S.insurance.insurer || 'not added'} ${S.insurance.helpline || ''}`, '');
  return L.join('\n');
}
function printHTML() {
  const b = budget();
  const t = (heads, rows) => `<table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  return `<h1>${esc(S.trip.name)}, ${dateOnly(S.trip.start)} to ${dateOnly(S.trip.end)}</h1>
  <p>${esc(S.trip.route)}. Printed ${dateOnly(todayIST())}. Times are local.</p>
  <h2>Journeys</h2>${t(['Date', 'Journey', 'Times', 'Operator', 'Ref', 'Status'], legsSorted().map(l => [dayShort(l.depDate), `${esc(l.from)} → ${esc(l.to)}`, l.depTime ? `${l.depTime} ${tzl(l.depTz)} → ${l.arrTime} ${tzl(l.arrTz)}` : 'to choose', esc(l.operator), esc(l.ref), STATUS[l.status][0]]))}
  <h2>Stays</h2>${t(['Nights', 'City', 'Hotel', 'Ref', 'Phone'], S.stays.map(s => { const r = stayRange(s); return [`${dayShort(r.in)} → ${dayShort(r.out)}`, esc(s.city), esc(s.name || 'Not chosen'), esc(s.ref), esc(s.phone)]; }))}
  <h2>Day by day</h2>
  ${S.days.map(d => `<section class="pday"><h3>${dayLong(d.date)}: ${esc(d.title)}${d.date === S.trip.anniversary ? ' · Anniversary' : ''}</h3>
    ${d.risk ? `<p class="prisk">${d.risk === 'tight' ? 'Tight day' : 'Long day'}: ${esc(d.riskNote)}</p>` : ''}
    <ul>${d.items.map(i => `<li><b>${i.time || '—'}${i.tz && i.tz !== d.tz ? ' ' + tzl(i.tz) : ''}</b> ${esc(i.title)}${i.place ? ` <span>(${esc(i.place)})</span>` : ''}${i.note ? `<br><small>${esc(i.note)}</small>` : ''}</li>`).join('')}</ul>
    ${d.note ? `<p><small>Plan B: ${esc(d.note)}</small></p>` : ''}</section>`).join('')}
  <h2>Budget, for two</h2><p>Expected ${inr(b.exp)} (${inr(b.perPerson)} each), range ${inr(b.low)} to ${inr(b.high)}. Goal up to ${inr(S.trip.budgetMax)}.</p>
  <h2>Emergency</h2><p>Embassy of India, Cairo (Indian citizens, emergencies): +20 121 129 9905. Insurance: ${esc(S.insurance.insurer || '—')} ${esc(S.insurance.helpline || '')}</p>`;
}

/* ═══ ACTIONS ═════════════════════════════════════════════════════════════ */
const ACTIONS = {
  tab: el => go(el.dataset.tab),
  bookings: el => go('bookings', el.dataset.date),
  menu: () => menuSheet(),
  close: () => closeSheet(),
  jump: el => { const id = el.dataset.id; if (tab !== 'before') go('before'); closeSheet(); requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })); },
  'goto-day': el => { selDay = el.dataset.id; go('during'); },
  day: el => { selDay = el.dataset.id; render(); scrollTo(0, 0); },
  q: el => editQuestion(el.dataset.id),
  'q-toggle': async el => { const q = S.questions.find(x => x.id === el.dataset.id); q.done = !q.done; await save(); render(); },
  leg: el => editLeg(el.dataset.id), 'leg-add': () => editLeg(null),
  stay: el => editStay(el.dataset.id), 'stay-add': () => editStay(null),
  act: el => editActivity(el.dataset.id), 'act-add': () => editActivity(null),
  'act-plan': async el => { const a = S.activities.find(x => x.id === el.dataset.id); a.planned = !a.planned; await save(); render(); },
  line: el => editLine(el.dataset.id), 'line-add': () => editLine(null),
  traveller: el => editTraveller(el.dataset.id),
  insurance: () => editInsurance(), sim: () => editSim(),
  card: el => editCard(el.dataset.id), 'card-add': () => editCard(null),
  rate: el => editRate(el.dataset.id),
  convert: () => openConverter(),
  cashplan: () => editCashPlan(),
  cash: el => editCash(el.dataset.id), 'cash-add': () => editCash(null),
  'prep-toggle': async el => { const p = S.prep.find(x => x.id === el.dataset.id); p.done = !p.done; await save(); render(); },
  prep: el => editPrep(el.dataset.id), 'prep-add': () => editPrep(null),
  note: el => editNote(el.dataset.id), 'note-add': () => editNote(null),
  'item-toggle': async el => { const d = S.days.find(x => x.date === el.dataset.day); const i = d.items.find(x => x.id === el.dataset.id); i.done = !i.done; await save(); render(); },
  item: el => editItem(el.dataset.day, el.dataset.id), 'item-add': el => editItem(el.dataset.day, null),
  'day-edit': el => editDay(el.dataset.id),
  'day-sort': async el => { const d = S.days.find(x => x.date === el.dataset.id); d.items.sort((a, b) => (a.time || '').localeCompare(b.time || '')); await save(); render(); toast('Sorted by time.'); },
  exp: el => editExpense(el.dataset.id), 'exp-add': el => editExpense(null, el.dataset.day),
  'export-md': async () => { download(`egypt-trip-${todayIST()}.md`, 'text/markdown', markdown()); closeSheet(); toast('Markdown exported.'); },
  print: () => { $('#print').innerHTML = printHTML(); closeSheet(); setTimeout(() => print(), 50); },
  backup: async () => {
    S.lastExport = todayIST(); await save();
    const b = await TripBackup.pack(store, S);
    download(`egypt-trip-backup-${todayIST()}.json`, 'application/json', b.text); closeSheet(); render();
    toast(`Backup saved${b.count ? `, with ${b.count} file${b.count > 1 ? 's' : ''}` : ''}.${b.missing ? ` ${b.missing} could not be read.` : ''}`);
  },
  restore: () => {
    const inp = $('#fileIn'); inp.accept = 'application/json,.json'; inp.multiple = false;
    inp.onchange = async () => {
      const f = inp.files[0]; inp.value = ''; if (!f) return;
      try {
        const before = S;
        const { doc, count } = await TripBackup.unpack(store, await f.text());
        S = normalise(doc); await save(); await TripBackup.prune(store, before, S); closeSheet(); render(); toast(`Restored${count ? `, with ${count} file${count > 1 ? 's' : ''}` : ''}.`);
      } catch { toast('That file is not a Trips backup.'); }
    };
    inp.click();
  },
  reset: el => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.querySelector('.ui-row__title').textContent = 'Tap again to erase your edits'; return; }
    const before = S; S = normalise(null);
    save().then(() => TripBackup.prune(store, before, S)).then(() => { render(); toast('Back to the plan from the brief.'); });
  },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.act]; if (!fn) return;
  if (el.tagName === 'A' && el.dataset.act === 'jump') e.preventDefault();
  fn(el);
});

/* ═══ SHELL ═══════════════════════════════════════════════════════════════ */
const TABS = { before: 'Before the trip', bookings: 'Bookings', during: 'During the trip' };
// To a screen; Bookings can open on a day.
function go(t, day) {
  tab = t;
  history.replaceState(null, '', '#' + t);
  render(); scrollTo(0, 0);
  if (t === 'bookings' && day) requestAnimationFrame(() => Bookings.goDay(day));
}
function render() {
  for (const t of Object.keys(TABS)) $('#page-' + t).hidden = tab !== t;
  $('#page-' + tab).innerHTML = tab === 'before' ? renderBefore() : tab === 'during' ? renderDuring() : Bookings.html();
  document.querySelectorAll('[data-act="tab"]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  $('#topSub').textContent = TABS[tab];
  if (tab === 'before') watchSections();
  if (tab === 'bookings') Bookings.mount();
}
let observer;
function watchSections() {
  observer?.disconnect();
  if (!('IntersectionObserver' in window)) return;
  observer = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) {
      document.querySelectorAll('.tr-jump [data-id]').forEach(c => c.setAttribute('aria-current', String(c.dataset.id === e.target.id)));
      const chip = document.querySelector(`.tr-jump [data-id="${e.target.id}"]`);
      chip?.parentElement.scrollTo({ left: chip.offsetLeft - 24, behavior: 'smooth' });
    }
  }, { rootMargin: '-30% 0px -65% 0px' });
  document.querySelectorAll('.tr-sections > section').forEach(s => observer.observe(s));
}
setInterval(() => document.querySelectorAll('[data-clock]').forEach(c => { c.innerHTML = clocks(c.dataset.clock); }), 30000);

/* The trip can change in another tab or window. Coming back to this page, or
   to it from the back button's page cache, reads it again so nothing is lost. */
async function reload() {
  if (!S || sheet.classList.contains('is-on') || Bookings.viewing()) return;
  const doc = await store.read();
  if (doc && JSON.stringify(doc) !== JSON.stringify(S)) { S = normalise(doc); render(); }
}
addEventListener('pageshow', e => { if (e.persisted) reload(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reload(); });

let toastTimer;
function toast(msg, action, fn) {
  const box = $('#toast');
  box.querySelector('.msg').textContent = msg;
  const btn = box.querySelector('button'); btn.hidden = !action;
  if (action) { btn.textContent = action; btn.onclick = () => { box.classList.remove('is-on'); fn(); }; }
  box.classList.add('is-on'); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('is-on'), action ? 7000 : 3200);
}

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

// After every script on the page has run: bookings.js comes after this one.
document.addEventListener('DOMContentLoaded', async () => {
  const doc = await store.read();
  S = normalise(doc);
  // Live rates the studio's converter fetched since Trips last ran, and
  // anything normalise() added to an older trip, are saved straight away.
  const live = adoptLive(await Converter.readLive());
  if (live || !doc || JSON.stringify(doc) !== JSON.stringify(S)) await save();
  markLastApp('trips');
  route();
  try { await navigator.storage?.persist?.(); } catch {}
});

// The screen the address names (#before, #bookings, #bookings/2027-02-04,
// #during), else the one for where the trip is.
function route() {
  const [h, day] = location.hash.slice(1).split('/');
  tab = Object.hasOwn(TABS, h) ? h : (phase() === 'during' ? 'during' : 'before');
  render();
  if (tab === 'bookings') {
    const want = /^\d{4}-\d\d-\d\d$/.test(day || '') ? day : tripToday();
    if (want) requestAnimationFrame(() => Bookings.goDay(want));
  }
}
// A link that changes only the hash does not reload the page.
addEventListener('hashchange', () => {
  if (S && Object.hasOwn(TABS, location.hash.slice(1).split('/')[0])) { scrollTo(0, 0); route(); }
});
