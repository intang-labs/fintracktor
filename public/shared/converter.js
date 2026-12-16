/* A money converter and calculator, shared by the studio's Converter tool and
   by Trips.

   Rates are mid-market, in rupees per unit. Live rates come from free public
   services that need no key; the request carries nothing of yours, and the
   answer is kept on this device (LocalDoc 'rates') so the converter still
   works offline. When no live rate can be had, the saved rate is used and the
   screen says so, with its date: nothing is ever shown as live that is not.

   Converter.mount(el, opts) draws it into el and returns { destroy }.
     opts.saved()          → { EGP: {inr, checked, source, fetchedAt?, editedAt?}, USD: {...} }
                             A rate with editedAt newer than any live fetch was typed
                             by hand: it is used, and not replaced until Refresh.
     opts.onLive(live)     ← called after a successful live fetch
     opts.onLog(amount, cur) adds a "Log as spending" button
     opts.markups          → [{ name, pct }] for "on this card" lines
     opts.compact          a tighter layout, for a sheet                       */
'use strict';

(() => {
  const CUR = {
    INR: { sym: '₹', name: 'Indian rupees', chip: '₹', locale: 'en-IN' },
    EGP: { sym: 'EGP\u00a0', name: 'Egyptian pounds', chip: 'EGP' },
    USD: { sym: 'US$', name: 'US dollars', chip: 'US$' },
    KWD: { sym: 'KWD\u00a0', name: 'Kuwaiti dinars', chip: 'KWD' },
    EUR: { sym: '€', name: 'Euros', chip: '€' },
  };
  const ORDER = ['EGP', 'INR', 'USD', 'KWD', 'EUR'];
  // What a rupee rate can plausibly be. A service answering outside this is
  // wrong, not news, so its figure is not used.
  const SANE = { EGP: [0.3, 10], USD: [40, 250], KWD: [100, 900], EUR: [40, 300] };

  // The researched rates the app shipped with, used until a live one arrives.
  const SHIPPED = {
    EGP: { inr: 1.73, checked: '2026-12-16', source: 'Paytm converter, mid-market, 2 Dec 2026' },
    USD: { inr: 96, checked: '2026-12-16', source: 'BookMyForex, mid-market, 21 Sep 2026' },
  };

  // Free, keyless, CORS-enabled. Tried in order; the first sensible answer wins.
  const SOURCES = [
    { name: 'ExchangeRate-API', credit: 'Rates by Exchange Rate API', site: 'https://www.exchangerate-api.com',
      url: 'https://open.er-api.com/v6/latest/USD',
      read: j => j && j.result === 'success' && j.rates ? {
        perUsd: { INR: j.rates.INR, EGP: j.rates.EGP, KWD: j.rates.KWD, EUR: j.rates.EUR },
        asOf: j.time_last_update_unix ? new Date(j.time_last_update_unix * 1000).toISOString()
          : (Date.parse(j.time_last_update_utc) ? new Date(j.time_last_update_utc).toISOString() : null),
      } : null },
    { name: 'Currency API (jsDelivr)', credit: 'Rates from the free Currency API', site: 'https://github.com/fawazahmed0/exchange-api',
      url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
      read: readCurrencyApi },
    { name: 'Currency API (Cloudflare)', credit: 'Rates from the free Currency API', site: 'https://github.com/fawazahmed0/exchange-api',
      url: 'https://latest.currency-api.pages.dev/v1/currencies/usd.json',
      read: readCurrencyApi },
  ];
  function readCurrencyApi(j) {
    const u = j && j.usd;
    return u ? { perUsd: { INR: u.inr, EGP: u.egp, KWD: u.kwd, EUR: u.eur }, asOf: j.date || null } : null;
  }

  const store = () => window.LocalDoc('rates');
  const readLive = async () => { try { return await store().read(); } catch { return null; } };

  let inflight = null;
  // → { inrPer: {EGP, USD, KWD?, EUR?}, asOf, fetchedAt, source, credit, url } or null
  function fetchLive() {
    if (inflight) return inflight;
    inflight = (async () => {
      for (const src of SOURCES) {
        const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 7000);
        try {
          const r = await fetch(src.url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal });
          if (!r.ok) continue;
          const got = src.read(await r.json());
          const inr = got && +got.perUsd.INR;
          if (!(inr > 0)) continue;
          const inrPer = { USD: inr };
          for (const c of ['EGP', 'KWD', 'EUR']) {
            const v = inr / +got.perUsd[c];
            if (isFinite(v) && v >= SANE[c][0] && v <= SANE[c][1]) inrPer[c] = +v.toPrecision(6);
          }
          if (!inrPer.EGP || inr < SANE.USD[0] || inr > SANE.USD[1]) continue;
          const live = { v: 1, inrPer, asOf: got.asOf, fetchedAt: new Date().toISOString(), source: src.name, credit: src.credit, url: src.site };
          try { await store().write(live); } catch {}
          return live;
        } catch { /* offline, blocked or timed out: try the next one */ }
        finally { clearTimeout(timer); }
      }
      return null;
    })().finally(() => { inflight = null; });
    return inflight;
  }

  /* ── arithmetic: + − × ÷ with the usual precedence, no eval ─────────── */
  const OPS = '+−×÷';
  function evaluate(expr) {
    const toks = expr.match(/\d+\.?\d*|\.\d+|[+−×÷]/g) || [];
    while (toks.length && OPS.includes(toks.at(-1))) toks.pop();
    if (!toks.length) return null;
    let sum = 0, sign = 1, term = null, op = null;
    for (const t of toks) {
      if (t === '+' || t === '−') { sum += sign * term; sign = t === '+' ? 1 : -1; term = null; op = null; }
      else if (t === '×' || t === '÷') op = t;
      else { const n = parseFloat(t); term = term == null ? n : op === '×' ? term * n : term / n; op = null; }
    }
    const v = sum + sign * term;
    return isFinite(v) ? v : NaN;
  }

  /* ── formatting ──────────────────────────────────────────────────────── */
  function money(v, c) {
    if (v == null) return CUR[c].sym + '0';
    if (!isFinite(v)) return '—';
    const a = Math.abs(v);
    const max = a >= 1000 || (a >= 100 && (c === 'INR' || c === 'EGP')) ? 0 : 2;
    const min = max === 2 && Math.round(a * 100) % 100 !== 0 ? 2 : 0;
    return (v < 0 ? '−' : '') + CUR[c].sym + new Intl.NumberFormat(CUR[c].locale || 'en-US',
      { minimumFractionDigits: min, maximumFractionDigits: max }).format(a);
  }
  // What was typed, grouped but otherwise as typed: "1250." stays "1,250."
  function typed(expr, c) {
    const loc = (CUR[c] && CUR[c].locale) || 'en-US';
    return expr.replace(/\d+(\.\d*)?|\.\d+/g, n => {
      const [i, d] = n.split('.');
      return (i ? new Intl.NumberFormat(loc).format(+i) : '0') + (d != null ? '.' + d : '');
    }).replace(/([+−×÷])/g, '\u2009$1\u2009');
  }
  const rateText = v => v >= 100 ? v.toFixed(1) : v >= 10 ? v.toFixed(2) : v.toFixed(3);
  const when = iso => {
    const d = new Date(iso), now = new Date();
    const t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === now.toDateString() ? `today at ${t}` : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${t}`;
  };
  const day = iso => iso ? new Date(String(iso).length === 10 ? iso + 'T12:00:00Z' : iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const stamp = r => r ? (r.fetchedAt || r.editedAt || (r.checked ? r.checked + 'T00:00:00Z' : '')) : '';

  /* ── the widget ──────────────────────────────────────────────────────── */
  function mount(root, opts = {}) {
    const st = {
      from: (() => { try { return localStorage.getItem('convert:from') || 'EGP'; } catch { return 'EGP'; } })(),
      expr: '', rates: null, live: null, savedInfo: null, status: 'saved', failed: false, handSet: null,
    };
    if (!CUR[st.from]) st.from = 'EGP';

    root.classList.add('cv');
    if (opts.compact) root.classList.add('cv--compact');
    root.innerHTML = `
      <div class="cv-status" aria-live="polite"><span class="cv-dot"></span><span class="cv-status__text"></span>
        <button type="button" class="ui-btn ui-btn--ghost ui-btn--sm cv-refresh" data-cv="refresh">Refresh</button></div>
      <div class="ui-rail ui-rail--chips cv-from" role="group" aria-label="Convert from"></div>
      <div class="cv-display"><div class="cv-expr fig"></div><div class="cv-amount fig" aria-live="polite"></div></div>
      <div class="cv-results"></div>
      <p class="cv-note"></p>
      <div class="cv-keys" role="group" aria-label="Keypad">
        ${[['C', 'clear', 'Clear'], ['⌫', 'back', 'Delete'], ['÷', 'op', 'Divide'], ['×', 'op', 'Multiply'],
           ['7'], ['8'], ['9'], ['−', 'op', 'Minus'],
           ['4'], ['5'], ['6'], ['+', 'op', 'Plus'],
           ['1'], ['2'], ['3'], ['=', 'eq', 'Equals'],
           ['0', 'zero'], ['.', 'dot', 'Point']]
          .map(([k, kind = 'num', label]) => `<button type="button" class="cv-key cv-key--${kind}" data-key="${k}"${label ? ` aria-label="${label}"` : ''}>${k}</button>`).join('')}
      </div>
      ${opts.onLog ? '<button type="button" class="ui-btn ui-btn--block cv-log" data-cv="log" disabled>Log as spending</button>' : ''}`;
    const $ = s => root.querySelector(s);

    async function loadRates() {
      const saved = (await (opts.saved ? opts.saved() : null)) || SHIPPED;
      st.live = await readLive();
      const savedNewest = [saved.EGP, saved.USD].map(stamp).sort().at(-1) || '';
      const useLive = st.live && st.live.inrPer && st.live.fetchedAt >= savedNewest;
      st.rates = { INR: 1, ...(st.live && st.live.inrPer ? st.live.inrPer : {}) };
      if (!useLive) { st.rates.EGP = +saved.EGP.inr; st.rates.USD = +saved.USD.inr; }
      st.status = useLive ? 'live' : 'saved';
      st.savedInfo = saved;
      // A rate typed in by hand, after the last live one, stays until asked.
      st.handSet = !useLive && [saved.EGP, saved.USD].find(r => r && r.editedAt && stamp(r) === savedNewest) || null;
    }

    function status() {
      const r = st.rates, info = st.savedInfo;
      const pair = `1 EGP = ₹${rateText(r.EGP)} · 1 US$ = ₹${rateText(r.USD)}`;
      let how;
      if (st.status === 'fetching') how = 'Getting today\'s rates…';
      else if (st.status === 'live') {
        const L = st.live;
        how = `Live, ${L.asOf ? `published ${day(L.asOf)}, ` : ''}fetched ${when(L.fetchedAt)}.${st.failed ? ' Could not refresh just now.' : ''} <a href="${esc(L.url)}" target="_blank" rel="noopener noreferrer">${esc(L.credit)}</a>`;
      } else if (st.handSet) {
        how = `Your own rate, set ${day(st.handSet.editedAt)}, not live${st.failed ? ': the rate service could not be reached' : ''}.`;
      } else {
        const d = day(info.EGP.fetchedAt || info.EGP.checked);
        how = `Saved rates${d ? ` from ${d}` : ''}, not live${st.failed ? ': the rate service could not be reached' : ''}.`;
      }
      $('.cv-status').dataset.state = st.status;
      $('.cv-status__text').innerHTML = `<span class="cv-status__pair fig">${pair}</span> <span class="cv-status__how">${how}</span>`;
      $('.cv-refresh').textContent = st.status === 'live' ? 'Refresh' : 'Get live rates';
      $('.cv-refresh').disabled = st.status === 'fetching';
    }

    function draw() {
      const avail = ORDER.filter(c => st.rates[c] > 0);
      if (!avail.includes(st.from)) st.from = 'EGP';
      $('.cv-from').innerHTML = avail.map(c => `<button type="button" class="ui-chip" data-from="${c}" aria-pressed="${c === st.from}" aria-label="From ${CUR[c].name}">${CUR[c].chip}</button>`).join('');
      const v = evaluate(st.expr);
      const hasOp = /[+−×÷]/.test(st.expr);
      $('.cv-expr').textContent = hasOp ? typed(st.expr, st.from) : '';
      $('.cv-amount').textContent = st.expr ? (hasOp ? money(v, st.from) : CUR[st.from].sym + typed(st.expr, st.from)) : CUR[st.from].sym + '0';
      $('.cv-amount').classList.toggle('is-empty', !st.expr);
      const inr = v == null || !isFinite(v) ? null : v * st.rates[st.from];
      const targets = avail.filter(c => c !== st.from);
      $('.cv-results').innerHTML = targets.map((c, i) => `
        <div class="cv-res${i === 0 ? ' cv-res--main' : ''}">
          <span class="cv-res__v fig">${inr == null ? CUR[c].sym + '0' : money(inr / st.rates[c], c)}</span>
          <span class="cv-res__n">${CUR[c].name}</span>
        </div>`).join('');
      const marks = (opts.markups || []).filter(m => m.pct > 0);
      $('.cv-note').innerHTML = st.from !== 'INR' && inr != null && marks.length
        ? marks.map(m => `On ${esc(m.name)}, with its ${m.pct}% markup: about <b class="fig">${money(inr * (1 + m.pct / 100), 'INR')}</b>`).join('<br>')
        : 'Mid-market rates. A bank, an ATM or an exchange desk gives you less.';
      const log = $('.cv-log');
      if (log) {
        const cur = ['EGP', 'INR', 'USD'].includes(st.from) ? st.from : 'INR';
        const amt = v == null || !isFinite(v) || v <= 0 ? null : (cur === st.from ? v : inr);
        log.disabled = amt == null;
        log.textContent = amt == null ? 'Log as spending' : `Log ${money(amt, cur)} as spending`;
        log.dataset.amount = amt == null ? '' : String(Math.round(amt * 100) / 100);
        log.dataset.cur = cur;
      }
      status();
    }

    function press(k) {
      const e = st.expr, last = e.slice(-1);
      const num = (e.match(/(\d+\.?\d*|\.\d*)$/) || [''])[0];
      if (k === 'C') st.expr = '';
      else if (k === '⌫') st.expr = e.slice(0, -1);
      else if (k === '=') { const v = evaluate(e); if (v != null && isFinite(v) && v >= 0) st.expr = String(+v.toFixed(2)); }
      else if (OPS.includes(k)) { if (!e) return; st.expr = OPS.includes(last) ? e.slice(0, -1) + k : e + k; }
      else if (k === '.') { if (num.includes('.')) return; st.expr = e + (num ? '.' : '0.'); }
      else if (/\d/.test(k)) {
        if (num.replace('.', '').length >= 12) return;
        if ((num.split('.')[1] || '').length >= 2 && num.includes('.')) return;
        st.expr = num === '0' ? e.slice(0, -1) + k : e + k;
      }
      draw();
    }

    async function refresh() {
      st.status = 'fetching'; st.failed = false; status();
      const live = await fetchLive();
      if (live) {
        await loadRates();
        if (st.status !== 'live') {               // saved was newer; a fresh fetch is newer still
          st.rates = { INR: 1, ...live.inrPer }; st.status = 'live';
        }
        st.live = live;
        try { await opts.onLive?.(live); } catch {}
      } else { st.failed = true; await loadRates(); }
      draw();
    }

    function onClick(e) {
      const k = e.target.closest('[data-key]');
      if (k) { press(k.dataset.key); return; }
      const f = e.target.closest('[data-from]');
      if (f) {
        // Changing currency keeps the figure and converts it into the new one.
        st.from = f.dataset.from; try { localStorage.setItem('convert:from', st.from); } catch {}
        draw(); return;
      }
      const a = e.target.closest('[data-cv]');
      if (a?.dataset.cv === 'refresh') refresh();
      if (a?.dataset.cv === 'log' && a.dataset.amount) opts.onLog(+a.dataset.amount, a.dataset.cur);
    }
    const KEYMAP = { '*': '×', x: '×', X: '×', '/': '÷', '-': '−', '+': '+', ',': '.', '.': '.', Backspace: '⌫', Delete: 'C', Enter: '=', '=': '=', c: 'C', C: 'C' };
    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
      if (!root.isConnected || !root.offsetParent) return;
      const k = /^\d$/.test(e.key) ? e.key : KEYMAP[e.key];
      if (!k) return;
      e.preventDefault(); press(k);
    }
    root.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);

    (async () => {
      await loadRates(); draw();
      // Fetch on open when the rates in use are not from the last six hours.
      const fresh = st.status === 'live' && Date.now() - Date.parse(st.live.fetchedAt) < 6 * 3600e3;
      if (!fresh && !st.handSet && navigator.onLine !== false) refresh();
    })();

    return {
      destroy() { root.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); },
      set(expr, from) { if (from && CUR[from]) st.from = from; st.expr = String(expr ?? ''); if (st.rates) draw(); },
    };
  }

  window.Converter = { mount, readLive, fetchLive, evaluate, SHIPPED, stamp };
})();
