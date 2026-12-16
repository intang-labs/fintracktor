# Studio

A personal studio of small progressive web apps, installed once as a single
home-screen app. Opening it shows a catalogue; picking an app loads that app.
Everything runs in the browser: no account, no server, no analytics, and no
request ever carries your data anywhere. The one thing fetched from outside is
exchange rates, by the Converter.

| App | Path | What it is for |
| --- | --- | --- |
| Trips | `/trips/` | The Egypt anniversary trip: everything to sort before you go, every booking day by day with its documents, then each day's plan while you are there |
| Fintracktor | `/fintracktor/` | Savings and investments against a target and a date, and a spending log with a monthly cap |
| Converter | `/convert/` | Rupees, Egyptian pounds, dollars, Kuwaiti dinars and euros, with a calculator. Also opens inside Trips |

## Where the app opens

The installed app always starts at `/`, whether from its icon or a `webapp://`
link, because neither can say anything more. So where it lands is a setting on
the catalogue, **Start on**: the catalogue, the last app used, Trips,
Fintracktor or the Converter. A short script in the page's head forwards before anything paints.
Each app's back arrow goes to `/?catalog`, which always shows the catalogue.

Fintracktor's old quick-add URLs still work at the root: `/?spend=…` and
`/#spend=…` are handed on to `/fintracktor/` unchanged. Turning on Fintracktor's
**Open the keypad on launch** also sets **Start on** to Fintracktor, since a Back
Tap opens the studio first.

The apps share one design language (`public/shared/clear-ui.css`): Helvetica
Neue at one weight, large sentence-case titles, one accent per app, flat panels,
and rows with inset hairlines. Trips and the Converter use it now; Fintracktor
moves to it next.

## Trips

Three screens, one tap apart: **Before the trip**, **Bookings** and **During the
trip**, in the bar at the top on a wide screen and the tab bar on a phone. The
address says which (`/trips/#before`, `#bookings`, `#bookings/2027-02-04` for a
day, `#during`), so a link can open any of them.

**Before the trip** collects what needs sorting, most serious first: the route
and whether it is feasible, every journey with times in its own zone and the
duration worked out across zones, passports and e-visas, cards and cash, the
budget against its ceiling with a cut list, stays, tickets, a checklist, and the
research behind every figure.

**During the trip** opens on today: the plan with what is next, Directions to
each place, tonight's bed, the day's journeys, what you have spent and the cash
left, and the numbers to call if something goes wrong. Days at home show India
time first, days in Egypt show Cairo time first.

The plan starts from the brief: flying out of Delhi at 03:00 on 3 Feb, landing
in Cairo at 09:55, and leaving Cairo at 11:25 on 10 Feb. Every researched fact
carries its source, the date it was checked and how sure it is; no prices or
schedules are fetched live, and anything nobody has confirmed says *Needs
verification*. Exchange rates are the exception: see the Converter.

What it will not keep: a card's full number, CVV, PIN or OTP (only a name and the
last four digits; a longer number is cleared, and one typed into a note is
refused), or a passport number (only the expiry date). Booking files attached to
a journey, a stay or a ticket are kept in IndexedDB on the device and open
offline, three at most each, and open full screen in the same viewer as
Bookings. Journeys, Stays, Tickets and the day on **During** each lead to
Bookings, the last on the same day.

Exports: **Markdown** (the whole plan as text), **Print or save as PDF**
(day by day, journeys, stays, budget and contacts), and a **JSON backup** that
**Restore** accepts. The backup carries the attached files too, so one file moves
everything to another phone.

### Bookings

The bookings themselves, day by day. It is a view of the same trip, not a copy:
a hotel here is a stay on **Before**, a taxi is a journey by car, a tour is a
ticket, an activity or a day trip, so booking one in either place books it in
both.

**The timeline** across the top has a column per day, 2 to 11 Feb, and a row per
kind: hotels as bars over the nights they cover, then taxis, tours and tickets,
and flights and trains as markers. A filled marker means everything that day is
booked; a ring means something is still to book, with a number when there is
more than one. Tapping a day jumps to it, and the column follows as you scroll.
The four counters above it filter both to one kind.

**The days** below list every booking in time order: check-outs first, timed
things by the actual moment across zones (a 03:00 departure from Delhi comes
before an 08:05 one in Kuwait), then tonight's bed. Each time shows its own zone.
A ticket with no time of its own takes the time of the matching place in the day's
plan, and says so.

**A booking** opens as a sheet: status (**To book**, **Booked**, **Paid**,
**Cancelled**), the reference with a copy button, the phone with a call link,
the address with a map link, and its documents. **Edit the details** opens the
same editor as **Before** and comes back to the booking when you save; **Add a
booking** starts one for the day in view. **Add a PDF or photo** takes up to
three per booking, 15 MB each; they open full screen without a connection, and
**Share or save** hands one to another app, for showing a voucher at a desk.
Marking a booking Booked or Paid records that you confirmed it: the app never
marks anything booked on its own.

Six Egypt car transfers are added to the plan as journeys to book: the airport to
Giza on arrival, Giza to the museum and on to the airport, the Aswan and Hurghada
airport runs, and the last night near Cairo airport. Deleting one keeps it
deleted.

A reference, a phone number, notes: none of it is required, and any text field
that holds a card number is refused, here and in every Trips editor. Deleting a
booking deletes its documents too. The menu's backup carries them all.


## Converter

A calculator that converts as you type. Pick the currency you are typing in, then
type an amount or a sum (`1250 + 300`, `80 × 3`): the screen shows it in rupees
first, then in the others. A computer keyboard works too.

**Rates.** Mid-market, in rupees per unit. When it opens online it asks, in turn,
[ExchangeRate-API's open endpoint](https://www.exchangerate-api.com/docs/free),
then the free Currency API on jsDelivr and on Cloudflare. All three are free and
need no key, and the request carries nothing of yours: no cookies, no referrer,
nothing you typed. A figure outside a plausible range is refused, not shown. The
answer is kept on the device (database `rates`), so the converter works offline
with the last rates it got. It refreshes when it opens if its rates are more than
six hours old, or when you tap **Refresh**.

What is on screen always says what it is: **Live**, with when the rates were
published and fetched and the credit the service asks for; **Saved rates from**
a date, **not live**, when no service answered; or **Your own rate** when you
typed one into Trips.

**In Trips** it opens as a sheet from the top bar, from **Money**, and from the
day's spending on **During**. Live rates become the trip's rates (the rupee
figures everywhere follow), unless you typed a rate in by hand after them: that
one is kept until you tap **Refresh**. If a card has a foreign-currency markup,
the converter shows what the amount costs on that card. **Log as spending**
carries the amount into a new spending entry.

Rates fetched by the studio's Converter are picked up by Trips when it next opens,
and the other way round, because both read the same `rates` store.

## Fintracktor

### What it does

You log two numbers whenever you feel like it — what is in the bank, and the
total you have put into investments. From those, and a target for each, the app
works out whether you are keeping pace.

The screen that matters is **the month-end figure**. A target in 2027 is too far
away to push against, so the app divides what is left by the months remaining and
tells you what your balance should be by the end of *this* month, with a bar that
fills as you close the gap.

### Investments mean money you put in

Market value is deliberately out of scope. The app never asks what a portfolio is
worth and never attributes growth, so your invested target is reached when you
have *deposited* that much, whatever the market did in between.

This is a choice, not an oversight. It keeps the number under your control: a
crash cannot tell you that you failed to save, and a rally cannot tell you that
you succeeded. The cost is that Fintracktor will show a smaller figure than your
broker does. Same money, different question.

Because the figure is cumulative, the monthly contribution is just the difference
between two entries — so the app derives it rather than asking, and the entry
form is two numbers rather than three.

#### Entering it

Nobody thinks "my running total is now ₹3,15,000"; they think "I put in ₹15,000
this month". So the invested field takes a **contribution** by default and shows
the resulting total underneath. A **Total** switch is there for when you would
rather type the cumulative figure — correcting a mistake, or catching up after a
gap — and whatever is already typed converts across when you switch.

The first entry has no switch: with nothing before it, there is nothing to add to,
so it asks for everything you have put in to date.

Entering a contribution into the Total field is the easy mistake, and it reads as
a large loss. Any entry that lowers the running total is challenged before it is
stored, naming both figures.

### Expenses

Expenses are a **separate record** from the savings balance. You still type your
bank balance by hand each month; nothing here adjusts it. The two are never
reconciled, which is the point — miss a coffee and your balance figure is still
correct, because it was never derived from your expenses in the first place.

Each expense is an amount, a date, a category and an optional note. Categories
are five fixed ones — Food, Transport, Bills, Shopping, Health — plus **Other**,
which lets you type a name. A typed name becomes a chip of its own next time, in
order of first use, so it stays put as history grows.

Set a **monthly cap** in Setup and Pace gains a spending card: what you have
spent, what is left, what that leaves per day, and whether today's rate lands you
over by month end. Without a cap, spending is still recorded, just not measured
against anything.

The breakdown on the Spend tab is ranked by amount in a single hue. Its job is
magnitude — where the money went, biggest first — so the bar length carries the
comparison and the label carries the identity. There is deliberately no
colour-per-category scheme to learn or to fail a colourblind reader.

### Logging an expense from a Back Tap

iOS can run a Shortcut when you tap the back of the phone, and that is as far as
iOS will go: **a Shortcut cannot write into this app's storage.** It does not
need to. A `webapp://` link opens the installed app, and the app can open
straight onto the expense sheet with the keypad up — which is the whole point of
the gesture.

If the link will also carry the amount, the typing disappears too; see below for
why that part is worth testing rather than assuming.

#### The Shortcut

`webapp://` opens an installed home-screen web app. **The URL has to match the
installed one exactly, trailing slash included**, and getting it wrong does not
fail cleanly — on a phone with several web apps installed, a near-miss has been
observed opening a different one.

Setup carries a **Copy this app's link** row that reports the exact string for the
running app. Use that rather than retyping.

```
webapp://fintracktor.netlify.app/
```

1. **Shortcuts** → **+**
2. Add a **URL** action and paste the link
3. Add **Open URLs**
4. Rename it *Log expense*

Then **Settings → Accessibility → Touch → Back Tap → Double Tap** and pick it.

Finally, in Fintracktor: **Setup → Open the keypad on launch**. The app then opens
straight into a new expense. Back tap, type the amount, pick a category, save.
Turning it on also sets the studio's **Start on** to Fintracktor, so the launch
goes past the catalogue.

**Do not append anything to that URL.** Adding `#spend` to it has been observed to
stop it working on iOS: the match is strict enough that even a fragment breaks it.
That is why the keypad is a setting rather than a URL parameter — the app cannot
be told anything through a `webapp://` link beyond "open".

#### Carrying the amount in, in a browser

In a browser tab, where ordinary URLs apply, the app does read the figure from the
URL, in either the query or the hash. The studio's root hands these on to
`/fintracktor/`, so links made before the studio existed keep working:

```
https://fintracktor.netlify.app/?spend=250&cat=food&note=lunch
https://fintracktor.netlify.app/#spend=250&cat=food&note=lunch
```

`spend` is required; `cat` and `note` are optional, and an unknown `cat` becomes a
typed category. Both forms are stripped with `replaceState` *before* anything is
saved, so a refresh can never log the same expense twice, and the confirmation
toast carries an **Undo** for seven seconds. A hash arriving while the app is
already open is handled too, since changing only the fragment does not reload the
page.

This is the route to use if you run Fintracktor in Safari rather than from the
home screen. Note that the two are separate storage: moving between them means
exporting a JSON backup from one and restoring it in the other.

## Where the data lives

In IndexedDB on the device, one database per app (`fintracktor`; `trips`, with
the attached documents in a store of their own; and `rates` for the Converter's
last live rates), with
`localStorage` as a fallback for private windows (which cannot hold documents). Fintracktor kept its database
name when it moved to `/fintracktor/`, and the origin is the same, so existing
data carried over.
It is never transmitted. That also means it is exactly as durable as the browser
profile holding it: clear site data and it is gone.

So export regularly. Fintracktor's Setup offers these:

| Export | Contents |
| --- | --- |
| Entries as CSV | One row per entry, with the derived contribution — import into a sheet |
| Expenses as CSV | Every expense, with its category |
| Summary as CSV | Targets, pace and monthly figures — a second tab in the same sheet |
| Full backup as JSON | Everything, and the only format `Restore` accepts |

Setup shows how long it has been since the last one.

## Running it

There is no build step and there are no runtime dependencies — `public/` is the
whole site.

```sh
npm run dev     # serve public/ at http://localhost:8080
npm test        # all six suites below, in Chromium
npm run icons   # re-render the PNG icons (add studio or fintracktor for one set)
```

| Suite | Covers |
| --- | --- |
| `tools/smoke-test.mjs` | pace maths, the entry sheet, history, CSV bodies, persistence |
| `tools/expenses-test.mjs` | expenses, categories, the cap, and the quick-add URL |
| `tools/sw-freshness-test.mjs` | that a deploy actually reaches an installed app, and every page opens offline |
| `tools/trips-test.mjs` | the catalogue and where launches land, Trips before and during, the card guard, exports, backup and restore |
| `tools/convert-test.mjs` | the arithmetic, live rates from each source in turn, saved rates when none answers, the studio tool, and the sheet in Trips; the rate services are mocked |
| `tools/bookings-test.mjs` | the Bookings screen in Trips: the timeline and its order across zones, filters, editing in the Trips editors and the card guard, documents (type, the three-file limit, the viewer, removal), backup with documents and restore, and that the other screens see the same trip |

`tools/serve.mjs` holds the static server, the frozen clock and the reporter they
share.

`npm test` needs Playwright, the only dev dependency: `npm install`.

## Deploying

Netlify serves `public/` straight from the repository — see `netlify.toml`. There
is no build command.

Getting a deploy onto an already-installed phone is the fiddly part, so it is
worth being explicit. The service worker treats `/icons/` as cache-first, since
those change only by changing name, and **everything else network-first**: the
network decides what the code is, and the cache is the offline fallback. Serving
markup, JavaScript or CSS from the cache would pin an installed app to whatever
shipped first — new HTML running against old code, which is a real bug this
project has already shipped once.

`netlify.toml` backs that up with `must-revalidate` on every page, script and
stylesheet, the worker and the manifest; icons are immutable and cached for a
year. One worker at `/` serves all the apps, and it caches every page on install,
so an app opens offline even before its first visit.
When a new worker replaces one already in charge, the page offers a **Reload**
prompt rather than swapping itself underneath you mid-entry.

Bumping `VERSION` in `public/sw.js` drops every response cached by an older
release. With network-first that is a belt-and-braces measure rather than a
requirement, but it is still the right thing to do when a release changes the
shape of what is cached.

## Layout

```
public/             the entire deployed site
  index.html        the catalogue, and where a launch is forwarded
  studio.js/.css    the catalogue's tiles and the Start on setting
  shared/           clear-ui.css (design language), store.js (on-device storage),
                    converter.js/.css (the converter, used by /convert/ and Trips),
                    backup.js (the trip backup, documents included)
  fintracktor/      index.html, app.js, styles.css
  trips/            index.html, seed.js (the plan and research), app.js, trips.css,
                    bookings.js/.css (the Bookings screen)
  convert/          index.html, convert.js, convert.css: the Converter as a tool
  sw.js             offline cache and update prompt, for every app
  manifest.webmanifest
  icons/            generated — see tools/make-icons.mjs
design/             the multi-artboard design canvas Fintracktor was built from
tools/              icon generation, the static server and the test suites
```

`design/*.dc.html` are the source artboards; `design/fintracktor.html` is the
generated canvas bundle and is not committed.
