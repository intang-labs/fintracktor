/* Bookings, the third screen of Trips: every hotel, taxi, tour or ticket, and
   flight or train of the trip, day by day, with up to three documents each
   (a PDF or a photo), kept on this device.

   It is part of the Trips page and is loaded after app.js, whose trip (S),
   save(), render(), sheet, editors and helpers it uses. A hotel here is a
   stay there, a taxi a journey by car, a tour a ticket, an activity or a day
   trip: tripBookings() in seed.js decides. Documents are Blobs in the trips
   database's files store. Nothing is fetched and nothing is sent. */
'use strict';

const Bookings = (() => {
  let filter = 'all';              // a lane, or all

  /* ── labels ──────────────────────────────────────────────────────────── */
  const STATE = { research: ['Not booked yet', ''], shortlisted: ['Shortlisted', 'accent'], booked: ['Booked', 'ok'], paid: ['Paid', 'ok'], cancelled: ['Cancelled', 'bad'] };
  const isDone = r => r.status === 'booked' || r.status === 'paid';
  const LANES = {
    hotel: { label: 'Hotels', one: 'Hotel', icon: 'bed', add: 'Check in, nights, reference and the hotel\'s phone' },
    taxi: { label: 'Taxis', one: 'Taxi or transfer', icon: 'car', add: 'Pickup place and time, the driver or company, their phone' },
    tour: { label: 'Tours and tickets', one: 'Tour or ticket', icon: 'tour', add: 'A guided tour, a boat, a timed ticket or an experience' },
    travel: { label: 'Flights and trains', one: 'Flight or train', icon: 'flight', add: 'Times in each zone, the PNR or booking reference, seats' },
  };
  const statePill = st => { const [t, tone] = STATE[st] || STATE.research; return `<span class="ui-status${tone ? ' ui-status--' + tone : ''}">${t}</span>`; };
  const iconOf = b => b.kind === 'leg' && b.lane !== 'taxi' ? (P[b.rec.mode] ? b.rec.mode : LANES[b.lane].icon) : LANES[b.lane].icon;
  const kb = n => n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  const price = (n, cur) => n == null || n === '' ? '' : money(n, cur);
  const smooth = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

  /* ── the model ───────────────────────────────────────────────────────── */
  const all = () => tripBookings(S);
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
    const c = { all: [0, 0], docs: 0 };
    for (const k of Object.keys(LANES)) c[k] = [0, 0];
    for (const b of all()) {
      c.docs += (b.rec.files || []).length;
      if (b.rec.status === 'cancelled') continue;
      c[b.lane][1]++; c.all[1]++;
      if (isDone(b.rec)) { c[b.lane][0]++; c.all[0]++; }
    }
    return c;
  }
  const commit = async () => { await save(); render(); };

  /* ═══ THE SCREEN ═════════════════════════════════════════════════════════ */
  function html() {
    const days = S.days.map(d => d.date);
    const ev = events();
    const c = counts();
    const dates = [...new Set([...days, ...ev.map(e => e.date)])].sort();
    const shown = ev.filter(e => filter === 'all' || e.b.lane === filter);
    return `
    <header class="tr-hero ui-wrap">
      <p class="ui-eyebrow">${esc(S.trip.name)} · ${fmtD(days[0], { day: 'numeric', month: 'long' })} to ${fmtD(days.at(-1), { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <h1 class="ui-title">Bookings</h1>
      <p class="ui-lead">${c.all[0]} of ${c.all[1]} booked, ${c.docs} document${c.docs === 1 ? '' : 's'} attached. Add up to ${MAX_FILES} to each booking, a PDF or a photo: they stay on this device and open without a connection.</p>
      <button class="ui-btn bk-hero__add" data-act="bk-add">${ico('plus', 18, 2)} Add a booking</button>
    </header>

    <div class="bk-layout ui-wrap">
      <aside class="bk-side">
        <div class="bk-lanes" role="group" aria-label="Show">
          ${Object.entries(LANES).map(([k, L]) => `<button class="bk-lane" data-act="bk-filter" data-lane="${k}" aria-pressed="${filter === k}">
            <span class="bk-lane__icon">${ico(L.icon, 18)}</span>
            <span class="bk-lane__n fig">${c[k][0]} of ${c[k][1]}</span>
            <span class="bk-lane__l">${L.label} booked</span></button>`).join('')}
        </div>
        ${timeline(days, ev)}
        <p class="bk-legend">${ico('bed', 14)} bars are hotel nights · <span class="bk-mk is-done"></span> all booked · <span class="bk-mk"></span> something still to book</p>
        ${filter !== 'all' ? `<p class="bk-showing">Showing ${LANES[filter].label.toLowerCase()} only. <button class="bk-link" data-act="bk-filter" data-lane="all">Show everything</button></p>` : ''}
      </aside>

      <div class="bk-days">
        ${dates.map(d => dayHTML(d, shown.filter(e => e.date === d).sort(byRank))).join('')}
      </div>
    </div>

    <p class="bk-foot ui-wrap">${ico('shield', 15)} <span>Saved on this device only. Nothing here is sent anywhere. Documents are kept in this app's storage, so back them up before you change phones or clear the browser: Export and data, in the menu at the top, saves one file with everything.</span></p>`;
  }
  const mount = () => watchDays();

  /* The timeline: one column a day, a row for each kind of booking. Hotel
     nights run from the middle of the check-in day to the middle of the
     check-out day. */
  function timeline(days, ev) {
    const n = days.length, col = i => 2 + 2 * i;
    const today = tripToday();
    const rows = ['hotel', 'taxi', 'tour', 'travel'];
    const cells = [];
    days.forEach((d, i) => {
      cells.push(`<button class="bk-tl__day${d === today ? ' is-today' : ''}" data-act="bk-day" data-date="${d}" style="grid-column:${col(i)} / span 2" aria-label="${dayLong(d)}">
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
          cells.push(`<button class="bk-tl__stay${isDone(b.rec) ? ' is-done' : ''}" data-act="bk-open" data-key="${b.key}" style="grid-row:${row}; grid-column:${col(a) + 1} / ${Math.round(col(z) + 1)}" aria-label="${esc(titleOf(b))}, ${nightsOf(b.rec)} night${nightsOf(b.rec) > 1 ? 's' : ''}">
            <span>${esc(b.rec.city)}</span></button>`);
        }
        return;
      }
      days.forEach((d, i) => {
        const here = ev.filter(e => e.date === d && e.b.lane === lane && e.type !== 'arr' && e.b.rec.status !== 'cancelled');
        if (!here.length) return;
        const done = here.every(e => isDone(e.b.rec));
        cells.push(`<button class="bk-tl__mk" data-act="bk-day" data-date="${d}" data-lane="${lane}" style="grid-row:${row}; grid-column:${col(i)} / span 2"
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
    const metaText = meta.filter(Boolean).join(' · ');
    return `<li class="bk-ev ${state}${e.type === 'night' ? ' is-night' : ''}" data-lane="${b.lane}">
      <span class="bk-ev__time">${time}</span>
      <span class="bk-ev__node" aria-hidden="true"></span>
      <button class="bk-ev__card" data-act="bk-open" data-key="${b.key}">
        <span class="bk-ev__icon">${ico(iconOf(b), 18)}</span>
        <span class="bk-ev__main"><span class="bk-ev__title">${title}</span>${metaText ? `<span class="bk-ev__meta">${metaText}</span>` : ''}</span>
        <span class="bk-ev__end">${e.type === 'night' ? '' : statePill(r.status)}${docs ? `<span class="bk-clip" aria-label="${docs} document${docs > 1 ? 's' : ''}">${ico('clip', 14)}${docs}</span>` : ''}</span>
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
    scrollTo({ top, behavior: smooth() });
    markDay(date);
    history.replaceState(null, '', '#bookings/' + date);
  }
  // The day in view: the one marked in the timeline, else today on the trip, else its first day.
  const currentDay = () => document.querySelector('.bk-tl__day[aria-current="true"]')?.dataset.date || tripToday() || S.days[0].date;

  /* ═══ ONE BOOKING, IN THE SHEET ══════════════════════════════════════════ */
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
  const fact = (label, value, extra = '') => value ? `<div class="ui-row bk-fact"><span class="bk-fact__label">${label}</span><span class="bk-fact__value">${value}</span>${extra}</div>` : '';

  function show(key) {
    const b = find(key);
    if (!b) { closeSheet(); return; }
    const r = b.rec, files = r.files || [];
    const where = b.kind === 'stay' ? [r.name, r.area || r.city].filter(Boolean).join(', ') : b.kind === 'act' ? r.place : '';
    const whereTz = b.kind === 'act' ? dayTz(r.date) : CAI;
    const body = `<div class="bk-detail">
      <p class="bk-detail__kind">${ico(iconOf(b), 16)} ${LANES[b.lane].one}</p>
      <div class="bk-status" role="group" aria-label="Booking status">
        ${[['research', 'To book'], ['booked', 'Booked'], ['paid', 'Paid'], ['cancelled', 'Cancelled']].map(([k, l]) =>
          `<button class="ui-chip" data-act="bk-status" data-key="${key}" data-status="${k}" aria-pressed="${r.status === k || (k === 'research' && r.status === 'shortlisted')}">${l}</button>`).join('')}
      </div>
      <div class="ui-rows bk-facts">
        ${fact('When', esc(whenText(b)))}
        ${fact('Where', esc(where), where ? `<a class="ui-square bk-fact__act" href="${esc(mapUrl(where, whereTz))}" target="_blank" rel="noopener noreferrer" aria-label="Open in Maps">${ico('pin', 18)}</a>` : '')}
        ${b.kind === 'leg' ? fact('Route', `${esc(r.from)} → ${esc(r.to)}`) : ''}
        ${fact('Reference', r.ref ? `<span class="fig">${esc(r.ref)}</span>` : '', r.ref ? `<button class="ui-square bk-fact__act" data-act="bk-copy" data-text="${esc(r.ref)}" aria-label="Copy the reference">${ico('copy', 18)}</button>` : '')}
        ${b.kind === 'stay' ? '' : fact('With', esc([r.operator, r.number].filter(Boolean).join(' ')))}
        ${fact('Phone', esc(r.phone), r.phone ? `<a class="ui-square bk-fact__act" href="tel:${esc(String(r.phone).replace(/[^\d+]/g, ''))}" aria-label="Call">${ico('phone', 18)}</a>` : '')}
        ${fact('Seats', esc(r.seat))}
        ${fact('Price', esc(b.kind === 'stay' ? price(r.price, 'INR') : price(r.price, r.cur || (b.kind === 'act' ? 'EGP' : 'INR'))) + (b.kind === 'act' && r.price ? (r.per === 'group' ? ' for both' : ' each') : ''))}
        ${b.kind === 'act' && !isDone(r) ? fact('How to book', esc(r.need)) : ''}
        ${fact('Notes', esc(r.note))}
        ${r.url ? `<a class="ui-row bk-fact" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer"><span class="bk-fact__label">Booking page</span><span class="bk-fact__value bk-fact__link">${esc(r.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</span>${ico('link', 16)}</a>` : ''}
      </div>
      <button class="ui-btn ui-btn--outline ui-btn--block" data-act="bk-edit" data-key="${key}">Edit the details</button>

      <h3 class="bk-sub">Documents <span class="ui-meta">${files.length} of ${MAX_FILES}</span></h3>
      ${files.length ? `<div class="bk-docs">${files.map(f => docTile(key, f)).join('')}</div>` : '<p class="ui-meta bk-docs__none">The confirmation, a voucher, an e-ticket: a PDF or a photo. Up to three, kept on this device.</p>'}
      ${files.length < MAX_FILES
        ? `<button class="ui-btn ui-btn--block" data-act="bk-doc-add" data-key="${key}">${ico('plus', 18, 2)} Add a PDF or photo</button>`
        : `<p class="ui-meta bk-docs__full">${MAX_FILES} of ${MAX_FILES}. Remove one to add another.</p>`}
    </div>`;
    const wasOpen = sheet.classList.contains('is-on') && $('#sheetTitle').textContent === titleOf(b);
    const keep = wasOpen ? $('#sheetBody').scrollTop : 0;
    openSheet(titleOf(b), body, root => { root.scrollTop = keep; fillThumbs(root); });
  }

  // Edit in the Trips editor for that kind of record, then come back here.
  function edit(key) {
    const b = find(key); if (!b) return;
    ({ stay: editStay, leg: editLeg, act: editActivity })[b.kind](b.rec.id, { done: show });
  }
  function create(lane, date) {
    const tz = dayTz(date);
    if (lane === 'hotel') editStay(null, { preset: { checkIn: date, verify: 'traveller' }, done: show });
    else if (lane === 'tour') editActivity(null, { preset: { date, verify: 'traveller' }, done: show });
    else editLeg(null, { preset: { mode: lane === 'taxi' ? 'car' : 'flight', depDate: date, arrDate: date, depTz: tz, arrTz: tz, cur: lane === 'taxi' ? 'EGP' : 'INR', verify: 'traveller' }, done: show });
  }
  function addChooser(date) {
    openSheet('Add a booking', `<p class="ui-meta bk-addfor">For ${dayLong(date)}. You can change the day on the next screen.</p>
      <div class="ui-rows">${Object.entries(LANES).map(([k, L]) => `<button class="ui-row ui-row--iconed" data-act="bk-new" data-lane="${k}" data-date="${date}">
        <span class="ui-row__icon">${ico(L.icon, 18)}</span>
        <span class="ui-row__main"><span class="ui-row__title">${L.one}</span><span class="ui-row__meta">${L.add}</span></span>
        <span class="ui-row__chev">${ico('chev', 18)}</span></button>`).join('')}</div>`);
  }

  /* ── documents ───────────────────────────────────────────────────────── */
  const thumbs = new Map();    // file id → object URL, while the page is open
  function docTile(key, f) {
    const isImg = /^image\//.test(f.type);
    return `<div class="bk-doc">
      <button class="bk-doc__open" data-act="bk-doc-open" data-key="${key}" data-file="${f.id}" aria-label="Open ${esc(f.name)}">
        <span class="bk-doc__thumb">${isImg ? `<img data-thumb="${f.id}" alt="">` : `${ico('file', 26, 1.5)}<b>PDF</b>`}</span>
        <span class="bk-doc__name">${esc(f.name)}</span>
        <span class="bk-doc__size">${isImg ? 'Photo' : 'PDF'} · ${kb(f.size || 0)}</span>
      </button>
      <button class="bk-doc__rm" data-act="bk-doc-rm" data-key="${key}" data-file="${f.id}" aria-label="Remove ${esc(f.name)}">${ico('close', 14, 2)}</button>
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

  const fileOk = f => /^image\//.test(f.type) || /pdf$/.test(f.type) || /\.pdf$/i.test(f.name);
  function addDocs(key) {
    const inp = $('#fileIn');
    inp.accept = 'application/pdf,.pdf,image/*';
    inp.multiple = true;
    inp.onchange = async () => {
      const picked = [...inp.files]; inp.value = ''; inp.multiple = false;
      if (!picked.length) return;
      const b = find(key); if (!b) return;
      const room = MAX_FILES - (b.rec.files || []).length;
      const notes = [];
      const ok = picked.filter(f => { if (!fileOk(f)) { notes.push(`${f.name} is not a PDF or a photo`); return false; }
        if (f.size > 15 * 1024 * 1024) { notes.push(`${f.name} is over 15 MB`); return false; } return true; });
      if (ok.length > room) notes.push(`only ${room} more fit${room === 1 ? 's' : ''} on this booking`);
      const metas = [];
      for (const f of ok.slice(0, Math.max(0, room))) {
        const id = uid('f');
        try { await store.putFile(id, f); } catch { toast('This browser will not store files here. Try the installed app.'); return; }
        metas.push({ id, name: f.name || 'Photo', type: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : 'image/jpeg'), size: f.size, added: new Date().toISOString() });
      }
      if (metas.length) { b.rec.files = [...(b.rec.files || []), ...metas]; await commit(); }
      show(key);
      try { await navigator.storage?.persist?.(); } catch {}
      toast(metas.length ? `Saved on this device: ${metas.length} document${metas.length > 1 ? 's' : ''}.${notes.length ? ' Not added: ' + notes.join('; ') + '.' : ''}` : `Not added: ${notes.join('; ')}.`);
    };
    inp.click();
  }
  async function removeDoc(btn) {
    if (!btn.dataset.armed) { btn.dataset.armed = '1'; btn.classList.add('is-armed'); btn.innerHTML = 'Remove?'; return; }
    const id = btn.dataset.file, key = btn.dataset.key, b = find(key); if (!b) return;
    await store.deleteFile(id);
    if (thumbs.has(id)) { URL.revokeObjectURL(thumbs.get(id)); thumbs.delete(id); }
    b.rec.files = (b.rec.files || []).filter(f => f.id !== id);
    await commit();
    show(key);
    toast('Removed from this device.');
  }

  /* A document opens here, full screen: a photo as itself, a PDF in the
     browser's own viewer. Share or save hands it to the phone, for Files,
     WhatsApp or a printer. Files attached in the Trips editors open here too. */
  let viewing = null;
  async function view(f) {
    const blob = f && await store.getFile(f.id).catch(() => null);
    if (!blob) { toast('That document is no longer on this device.'); return; }
    if (viewing) URL.revokeObjectURL(viewing.url);
    const url = URL.createObjectURL(blob);
    viewing = { f, blob, url };
    $('#viewerName').textContent = f.name;
    $('#viewerBody').innerHTML = /^image\//.test(f.type || blob.type)
      ? `<img src="${url}" alt="${esc(f.name)}">`
      : `<iframe src="${url}" title="${esc(f.name)}"></iframe><p class="bk-viewer__hint">If the PDF does not show here, use Share or save to open it in another app.</p>`;
    $('#viewer').hidden = false;
    document.documentElement.classList.add('is-viewing');
  }
  // Closes the viewer; says whether it was open.
  function closeViewer() {
    if (!viewing) return false;
    $('#viewer').hidden = true; $('#viewerBody').innerHTML = '';
    document.documentElement.classList.remove('is-viewing');
    const { url } = viewing; viewing = null;
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }
  async function share() {
    if (!viewing) return;
    const { f, blob, url } = viewing;
    const file = new File([blob], f.name, { type: f.type || blob.type });
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: f.name }); return; }
    } catch (e) { if (e?.name === 'AbortError') return; }
    const a = Object.assign(document.createElement('a'), { href: url, download: f.name });
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ── actions, through the Trips dispatcher ───────────────────────────── */
  Object.assign(ACTIONS, {
    'bk-filter': el => { filter = filter === el.dataset.lane || el.dataset.lane === 'all' ? 'all' : el.dataset.lane; render(); },
    'bk-day': el => goDay(el.dataset.date),
    'bk-open': el => show(el.dataset.key),
    'bk-edit': el => edit(el.dataset.key),
    'bk-add': () => addChooser(currentDay()),
    'bk-new': el => create(el.dataset.lane, el.dataset.date),
    'bk-status': async el => {
      const b = find(el.dataset.key); if (!b) return;
      const r = b.rec, st = el.dataset.status;
      r.status = st === 'research' && r.status === 'shortlisted' ? 'shortlisted' : st;
      if (isDone(r)) r.verify = 'traveller';        // you booked it, so the details are yours
      await commit(); show(b.key);
    },
    'bk-copy': async el => { try { await navigator.clipboard.writeText(el.dataset.text); toast('Reference copied.'); } catch { toast('Copy did not work here: select the reference instead.'); } },
    'bk-doc-add': el => addDocs(el.dataset.key),
    'bk-doc-open': el => view((find(el.dataset.key)?.rec.files || []).find(f => f.id === el.dataset.file)),
    'bk-doc-rm': el => removeDoc(el),
    'viewer-close': () => closeViewer(),
    'viewer-share': () => share(),
  });

  return { html, mount, goDay, show, view, closeViewer, viewing: () => !!viewing };
})();
