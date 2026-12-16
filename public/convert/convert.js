/* The Converter as a studio tool. It reads the rates Trips keeps, so a rate
   you set there by hand is the one used here too, and live rates it fetches
   are saved for Trips to pick up when it next opens. */
'use strict';

(async () => {
  let trip = null;
  try { trip = await LocalDoc('trips').read(); } catch {}
  const r = trip && trip.rates;
  const markups = (trip && Array.isArray(trip.cards) ? trip.cards : [])
    .filter(c => c.markup > 0)
    .map(c => ({ name: `${c.name || 'Card'}${c.last4 ? ' ··' + c.last4 : ''}`, pct: +c.markup }));
  Converter.mount(document.getElementById('converter'), {
    saved: () => (r && r.egp && r.usd ? { EGP: r.egp, USD: r.usd } : null),
    markups,
  });
  markLastApp('convert');
})();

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
          if (sw.state === 'installed' && navigator.serviceWorker.controller) {
            const box = document.getElementById('toast'), btn = box.querySelector('button');
            box.querySelector('.msg').textContent = 'A new version is ready.';
            btn.hidden = false; btn.textContent = 'Reload';
            btn.onclick = () => { box.classList.remove('is-on'); sw.postMessage({ type: 'SKIP_WAITING' }); };
            box.classList.add('is-on');
          }
        });
      });
    } catch {}
  });
}
