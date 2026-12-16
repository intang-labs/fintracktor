/* The Egypt plan as the app first sees it: the traveller's brief, the
   researched facts (each with its source and the day it was checked), and the
   estimates, each labelled as such. Nothing here is live data.

   verify:  traveller  – you told us (the brief, a screenshot, a quote)
            official   – an official source said so when checked
            live       – checked live against the operator for these dates
            indicative – a secondary source, a listing or a range
            unverified – a placeholder or a fact nobody has checked yet
   status:  research | shortlisted | booked | paid | cancelled                */
'use strict';

window.tripSeed = function tripSeed() {
  const CHECKED = '2026-12-16';
  const IST = 'Asia/Kolkata', CAI = 'Africa/Cairo', KWI = 'Asia/Kuwait';
  let n = 0; const id = p => `${p}${++n}`;

  const item = (time, title, place, extra = {}) => ({ id: id('i'), time, title, place: place || '', dur: '', cost: null, note: '', done: false, ...extra });

  return {
    v: 1,
    seededOn: CHECKED,
    trip: {
      name: 'Egypt', kind: 'Anniversary trip', travellers: 2, home: 'Kota',
      start: '2027-02-02', end: '2027-02-11', anniversary: '2027-02-08',
      budgetMin: 200000, budgetMax: 250000,
      route: 'Kota → Delhi → Cairo → Aswan → Abu Simbel → Kom Ombo → Edfu → Esna → Luxor → Hurghada → Cairo → Delhi → Kota',
      // You fly out on 3 Feb, a day later than the brief's 2 Feb option; the return is unchanged.
      changed: 'Flying out on 3 Feb instead of 2 Feb, so Egypt is a day shorter. The overnight bus is replaced by a Cairo → Aswan flight, the museum moves to the morning of 4 Feb, and Edfu and Kom Ombo move to the drive back north on 6 Feb.',
    },

    rates: {
      egp: { inr: 1.73, source: 'Paytm converter, mid-market, 2 Dec 2026 (30-day range ₹1.69–1.76)', url: 'https://paytm.com/tools/currency-converter/amount-5000-from-egp-to-inr/', checked: CHECKED },
      usd: { inr: 96, source: 'BookMyForex mid-market ₹95.82 on 21 Sep 2026; other pages show ₹94–97', url: 'https://www.bookmyforex.com/', checked: CHECKED },
    },

    legs: [
      { id: 'l-train-out', mode: 'train', from: 'Kota Jn (KOTA)', to: 'Delhi', depDate: '2027-02-02', depTime: '', depTz: IST, arrDate: '2027-02-02', arrTime: '', arrTz: IST,
        operator: 'Indian Railways', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cancellation: '',
        status: 'research', verify: 'unverified', url: 'https://www.irctc.co.in/',
        note: 'Aim to reach Delhi by about 20:00 on 2 Feb, so you are at the airport by midnight for the 03:00 departure on 3 Feb. Booking is 60 days ahead (rule since Nov 2024), so 2 Feb should already be bookable.', files: [] },
      { id: 'l-fly-1', mode: 'flight', from: 'Delhi (DEL)', to: 'Kuwait (KWI)', depDate: '2027-02-03', depTime: '03:00', depTz: IST, arrDate: '2027-02-03', arrTime: '05:45', arrTz: KWI,
        operator: 'Kuwait Airways', number: '', ref: '', seat: '', baggage: 'Not shown in the screenshot', terminalFrom: '', terminalTo: '', price: 80934, cancellation: 'Not shown in the screenshot',
        status: 'shortlisted', verify: 'unverified', url: 'https://www.kuwaitairways.com/',
        note: 'You fly on 3 Feb. The times and the price here are from the 2 Feb option in the brief: check both on the booking for 3 Feb. ₹80,934 was the whole round trip at checkout on offers.reward360.in, paid as ₹80,834 + 100 reward points. Passenger count, baggage and fare rules are not shown. Not ticketed until paid and a ticket number arrives.', files: [] },
      { id: 'l-fly-2', mode: 'flight', from: 'Kuwait (KWI)', to: 'Cairo (CAI)', depDate: '2027-02-03', depTime: '08:05', depTz: KWI, arrDate: '2027-02-03', arrTime: '09:55', arrTz: CAI,
        operator: 'Kuwait Airways', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cancellation: '',
        status: 'shortlisted', verify: 'unverified', url: 'https://www.kuwaitairways.com/',
        note: 'Same booking as Delhi → Kuwait. Times are from the 2 Feb option: confirm them for 3 Feb. Check both legs are on one ticket, so a late first flight is the airline\'s problem.', files: [] },
      { id: 'l-fly-asw', mode: 'flight', from: 'Cairo (CAI)', to: 'Aswan (ASW)', depDate: '2027-02-04', depTime: '', depTz: CAI, arrDate: '2027-02-04', arrTime: '', arrTz: CAI,
        operator: 'EgyptAir, Air Cairo or Nile Air', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cancellation: '',
        status: 'research', verify: 'indicative', url: 'https://www.egyptair.com/',
        note: 'Replaces the overnight bus, which no longer fits now that Egypt is a day shorter (see Plan B on 4 Feb). About 1 h 25 m; listings show EgyptAir 2–4 times a day, Air Cairo and Nile Air some days. Choose one leaving about 15:00 or later, so the museum morning fits. Check times on the airline\'s site for 4 Feb.', files: [] },
      { id: 'l-abu', mode: 'tour', from: 'Aswan', to: 'Abu Simbel and back', depDate: '2027-02-05', depTime: '03:30', depTz: CAI, arrDate: '2027-02-05', arrTime: '13:30', arrTz: CAI,
        operator: 'Shared tour (to choose)', number: '', ref: '', seat: '', baggage: '', terminalFrom: 'Hotel pickup', terminalTo: '', price: null, cancellation: '',
        status: 'research', verify: 'indicative', url: '',
        note: 'About 280 km each way, 3–4 hours. Guides report hotel pickups between 03:00 and 04:00. Ask what is included, whether the temple ticket is extra, and the cancellation terms.', files: [] },
      { id: 'l-car-2', mode: 'car', from: 'Aswan', to: 'Luxor, via Kom Ombo, Edfu and Esna', depDate: '2027-02-06', depTime: '07:00', depTz: CAI, arrDate: '2027-02-06', arrTime: '15:30', arrTz: CAI,
        operator: 'Private car (to arrange)', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cancellation: '',
        status: 'research', verify: 'unverified', url: '',
        note: 'Times are a plan, not a schedule: about 4 hours of driving plus three temples. The ₹10,500 quote you have was for Luxor → Aswan via Edfu and Kom Ombo, with the bus. Ask the same driver to quote this direction with Esna added, in writing: vehicle and AC, fuel, tolls, waiting time, and that tickets are extra. Avoid paying it all upfront.', files: [] },
      { id: 'l-hrg', mode: 'car', from: 'Luxor', to: 'Hurghada', depDate: '2027-02-08', depTime: '10:00', depTz: CAI, arrDate: '2027-02-08', arrTime: '14:30', arrTz: CAI,
        operator: 'Private or shared transfer, or GO Bus', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cancellation: '',
        status: 'research', verify: 'unverified', url: 'https://go-bus.com/',
        note: 'Roughly 4–5 hours by road (plan figure, not a schedule). On the anniversary, a private car door to door is worth more than the saving.', files: [] },
      { id: 'l-fly-dom', mode: 'flight', from: 'Hurghada (HRG)', to: 'Cairo (CAI)', depDate: '2027-02-09', depTime: '', depTz: CAI, arrDate: '2027-02-09', arrTime: '', arrTz: CAI,
        operator: 'EgyptAir or Air Cairo', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cancellation: '',
        status: 'research', verify: 'indicative', url: 'https://www.egyptair.com/',
        note: 'About 1 h 10 m; EgyptAir and Air Cairo fly it daily (listings). Pick a departure at least 3 hours after the boat is back (about 16:00), so 19:00 or later. By coach it is 6+ hours, which does not fit after a full-day boat trip.', files: [] },
      { id: 'l-fly-3', mode: 'flight', from: 'Cairo (CAI)', to: 'Kuwait (KWI)', depDate: '2027-02-10', depTime: '11:25', depTz: CAI, arrDate: '2027-02-10', arrTime: '14:50', arrTz: KWI,
        operator: 'Kuwait Airways', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cancellation: '',
        status: 'shortlisted', verify: 'traveller', url: 'https://www.kuwaitairways.com/',
        note: 'Same booking as the outbound. Be at the airport by 08:30.', files: [] },
      { id: 'l-fly-4', mode: 'flight', from: 'Kuwait (KWI)', to: 'Delhi (DEL)', depDate: '2027-02-10', depTime: '18:45', depTz: KWI, arrDate: '2027-02-11', arrTime: '01:30', arrTz: IST,
        operator: 'Kuwait Airways', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cancellation: '',
        status: 'shortlisted', verify: 'traveller', url: 'https://www.kuwaitairways.com/',
        note: '', files: [] },
      { id: 'l-train-back', mode: 'train', from: 'Delhi', to: 'Kota Jn (KOTA)', depDate: '2027-02-11', depTime: '', depTz: IST, arrDate: '2027-02-11', arrTime: '', arrTz: IST,
        operator: 'Indian Railways', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cancellation: '',
        status: 'research', verify: 'unverified', url: 'https://www.irctc.co.in/',
        note: 'You land at 01:30. Allow for immigration and customs; a train from about 06:00 onwards is the safe choice.', files: [] },
    ],

    stays: [
      { id: 's-giza', city: 'Giza', name: '', area: 'Near the pyramids', checkIn: '2027-02-03', nights: 1, room: '', breakfast: '', cancellation: '', price: null, ref: '', phone: '', url: '',
        candidates: 'Great Pyramid Inn; Pyramids View Inn. Not pre-approved: check they exist, reviews and the rooftop view.', status: 'research', verify: 'unverified', note: 'On 4 Feb you go from the museum straight to the airport: keep the bags in a hired car for the morning, or ask the hotel to send them on.', files: [] },
      { id: 's-aswan', city: 'Aswan', name: '', area: 'On the Nile', checkIn: '2027-02-04', nights: 2, room: '', breakfast: '', cancellation: '', price: null, ref: '', phone: '', url: '',
        candidates: 'Obelisk Nile Towers; a well-reviewed Nile-view guesthouse on Elephantine Island. A Nile view is never guaranteed: ask for it in writing.', status: 'research', verify: 'unverified', note: 'You leave at 03:30 on 5 Feb: ask for a breakfast box.', files: [] },
      { id: 's-luxor', city: 'Luxor', name: '', area: 'East or West Bank', checkIn: '2027-02-06', nights: 2, room: '', breakfast: '', cancellation: '', price: null, ref: '', phone: '', url: '',
        candidates: 'Nefertiti Hotel Luxor; Spring Hotel Luxor.', status: 'research', verify: 'unverified', note: 'Balloon pickup is before dawn on 7 Feb.', files: [] },
      { id: 's-hrg', city: 'Hurghada', name: '', area: 'Beach or marina', checkIn: '2027-02-08', nights: 1, room: '', breakfast: '', cancellation: '', price: null, ref: '', phone: '', url: '',
        candidates: 'Minamark Beach Resort & Spa, or a well-reviewed central beachfront or marina hotel.', status: 'research', verify: 'unverified', note: 'Anniversary night. Ask about a late checkout or day room for 9 Feb, since you leave for the airport after the boat.', files: [] },
      { id: 's-cai', city: 'Cairo airport', name: '', area: 'Near CAI', checkIn: '2027-02-09', nights: 1, room: '', breakfast: '', cancellation: '', price: null, ref: '', phone: '', url: '',
        candidates: 'A reliable airport hotel with a confirmed airport shuttle.', status: 'research', verify: 'unverified', note: 'Confirm the shuttle runs before 08:30 on 10 Feb.', files: [] },
    ],

    activities: [
      { id: 'a-giza', name: 'Giza Pyramids and the Sphinx', place: 'Giza Pyramids', date: '2027-02-03', price: 700, cur: 'EGP', placeholder: false, planned: true, optional: false, cut: null,
        need: 'Card at the gate, or online on EgyMonuments', status: 'research', verify: 'indicative', url: 'https://egymonuments.gov.eg/', checked: CHECKED, note: 'Most 2026 sources say EGP 700 for a foreign adult; one says 540.' },
      { id: 'a-khufu', name: 'Inside the Great Pyramid', place: 'Great Pyramid of Giza', date: '2027-02-03', price: 900, cur: 'EGP', placeholder: false, planned: false, optional: true, cut: null,
        need: 'Separate ticket', status: 'research', verify: 'indicative', url: 'https://egymonuments.gov.eg/', checked: CHECKED, note: 'Reported as EGP 900–1,000 on top of the plateau ticket. Off by default.' },
      { id: 'a-gem', name: 'Grand Egyptian Museum', place: 'Grand Egyptian Museum', date: '2027-02-04', price: 1830, cur: 'EGP', placeholder: false, planned: true, optional: false, cut: null,
        need: 'Online, timed slot (no sales on site, reported)', status: 'research', verify: 'indicative', url: 'https://gem.eg/', checked: CHECKED, note: 'Prices rose on 1 Nov 2026 (+US$5 for foreigners); reports of the new price vary.' },
      { id: 'a-edfu', name: 'Edfu Temple', place: 'Edfu Temple', date: '2027-02-06', price: 450, cur: 'EGP', placeholder: true, planned: true, optional: false, cut: null,
        need: 'Card at the gate (cashless, reported)', status: 'research', verify: 'unverified', url: 'https://egymonuments.gov.eg/', checked: '', note: 'Placeholder for budgeting: no current price found.' },
      { id: 'a-kom', name: 'Kom Ombo Temple and Crocodile Museum', place: 'Kom Ombo Temple', date: '2027-02-06', price: 450, cur: 'EGP', placeholder: true, planned: true, optional: false, cut: null,
        need: 'Card at the gate (cashless, reported)', status: 'research', verify: 'unverified', url: 'https://egymonuments.gov.eg/', checked: '', note: 'Placeholder for budgeting. Check whether the museum is a separate ticket.' },
      { id: 'a-abu', name: 'Abu Simbel temples', place: 'Abu Simbel Temples', date: '2027-02-05', price: 892, cur: 'EGP', placeholder: false, planned: true, optional: false, cut: null,
        need: 'Card at the gate (cashless, reported)', status: 'research', verify: 'indicative', url: 'https://www.egyptindependent.com/?p=2839056', checked: CHECKED, note: 'EGP 822 listed, and the local fee for foreigners rose to EGP 70 in Nov 2026; final gate price not confirmed.' },
      { id: 'a-esna', name: 'Esna Temple', place: 'Temple of Khnum, Esna', date: '2027-02-06', price: 450, cur: 'EGP', placeholder: true, planned: true, optional: false, cut: null,
        need: 'At the gate', status: 'research', verify: 'unverified', url: 'https://egymonuments.gov.eg/', checked: '', note: 'Placeholder for budgeting.' },
      { id: 'a-luxort', name: 'Luxor Temple, after dark', place: 'Luxor Temple', date: '2027-02-06', price: 450, cur: 'EGP', placeholder: true, planned: true, optional: false, cut: null,
        need: 'At the gate', status: 'research', verify: 'unverified', url: 'https://egymonuments.gov.eg/', checked: '', note: 'Placeholder for budgeting. Check evening hours.' },
      { id: 'a-balloon', name: 'Hot-air balloon at sunrise (shared)', place: 'Luxor West Bank', date: '2027-02-07', price: 90, cur: 'USD', placeholder: false, planned: true, optional: true, cut: 3,
        need: 'Book ahead with a licensed operator', status: 'research', verify: 'indicative', url: 'https://pureniletours.com/luxor-hot-air-balloon/', checked: CHECKED, note: 'Shared flights reported at US$50–130 a person. Before paying: licence, insurance, safety record, and what happens if wind cancels it. Not the cheapest just because it is cheapest.' },
      { id: 'a-vok', name: 'Valley of the Kings (standard, 3 tombs)', place: 'Valley of the Kings', date: '2027-02-07', price: 750, cur: 'EGP', placeholder: false, planned: true, optional: false, cut: null,
        need: 'Card at the gate (cashless, reported)', status: 'research', verify: 'indicative', url: 'https://egymonuments.gov.eg/', checked: CHECKED, note: 'About 06:00–17:00 (16:00 on some winter schedules).' },
      { id: 'a-seti', name: 'Tomb of Seti I (KV17)', place: 'Tomb of Seti I KV17', date: '2027-02-07', price: 2000, cur: 'EGP', placeholder: false, planned: true, optional: true, cut: 5,
        need: 'Extra ticket on top of the Valley ticket', status: 'research', verify: 'indicative', url: 'https://egymonuments.gov.eg/en/monuments/tomb-of-sety-i-kv17', checked: CHECKED, note: 'A long and richly painted royal tomb. EGP 2,000 in most 2026 sources, no student rate. Open status changes: confirm on the day.' },
      { id: 'a-hat', name: 'Temple of Hatshepsut', place: 'Temple of Hatshepsut', date: '2027-02-07', price: 450, cur: 'EGP', placeholder: true, planned: true, optional: false, cut: null,
        need: 'At the gate', status: 'research', verify: 'unverified', url: 'https://egymonuments.gov.eg/', checked: '', note: 'Placeholder for budgeting.' },
      { id: 'a-memnon', name: 'Colossi of Memnon', place: 'Colossi of Memnon', date: '2027-02-07', price: 0, cur: 'EGP', placeholder: false, planned: true, optional: false, cut: null,
        need: 'Roadside stop', status: 'research', verify: 'unverified', url: '', checked: '', note: 'Usually free; not checked.' },
      { id: 'a-orange', name: 'Orange Bay and Giftun snorkel boat', place: 'Hurghada Marina', date: '2027-02-09', price: 35, cur: 'USD', placeholder: true, planned: true, optional: true, cut: 6,
        need: 'Book with hotel pickup', status: 'research', verify: 'indicative', url: 'https://www.civitatis.com/en/hurghada/orange-bay-snorkel-tour', checked: CHECKED, note: 'Price is a placeholder. Listings describe a full day of 7–8 hours: pickup about 07:30–08:15, back at the marina about 16:00.' },
      { id: 'a-scuba', name: 'Discover Scuba (beginner dive)', place: 'Hurghada', date: '2027-02-09', price: 70, cur: 'USD', placeholder: true, planned: false, optional: true, cut: 1,
        need: 'Certified dive centre, health form', status: 'research', verify: 'unverified', url: '', checked: '', note: 'Off by default: diving guidance asks for at least 12 hours between a dive and a flight, and you fly that evening and again the next morning. Only possible on 8 Feb, at least a day before the HRG flight. Not part of an ordinary snorkel boat.' },
    ],

    budget: [
      { id: 'b-flights', label: 'International flights', low: 80934, exp: 80934, high: 161868, actual: null, status: 'quoted', pay: 'card', cut: null, verify: 'traveller', note: 'Checkout amount. The high case assumes ₹80,934 turns out to be per person.' },
      { id: 'b-trains', label: 'Kota ↔ Delhi trains', low: 1500, exp: 3000, high: 6000, actual: null, status: 'estimate', pay: 'card', cut: null, verify: 'unverified', note: 'Estimate: depends on train and class.' },
      { id: 'b-visa', label: 'Egypt e-visas (2)', low: 4800, exp: 5800, high: 6400, actual: null, status: 'estimate', pay: 'card', cut: null, verify: 'indicative', note: 'US$25–33 each in reports, at ₹96 a dollar.' },
      { id: 'b-hotels', label: 'Hotels, 7 nights', low: 21000, exp: 31500, high: 49000, actual: null, status: 'estimate', pay: 'card', cut: 4, verify: 'unverified', note: 'Estimate at ₹3,000 / ₹4,500 / ₹7,000 a night. Replace with real totals as you book.' },
      { id: 'b-fly-asw', label: 'Cairo → Aswan flight (2)', low: 8500, exp: 17500, high: 39000, actual: null, status: 'estimate', pay: 'card', cut: null, verify: 'indicative', note: 'Undated listings from about US$44 to US$205 a person one way, EgyptAir at the top. Expected assumes about US$90 each.' },
      { id: 'b-abu', label: 'Abu Simbel transport', low: 3000, exp: 5000, high: 9000, actual: null, status: 'estimate', pay: 'mixed', cut: null, verify: 'unverified', note: 'Shared tour, tickets not included.' },
      { id: 'b-car2', label: 'Aswan → Luxor car, via Kom Ombo, Edfu and Esna', low: 7500, exp: 10500, high: 14000, actual: null, status: 'estimate', pay: 'mixed', cut: null, verify: 'unverified', note: 'Based on the ₹10,500 quote for the same road the other way. Get this direction quoted in writing.' },
      { id: 'b-hrg', label: 'Luxor → Hurghada transfer', low: 3000, exp: 5000, high: 8000, actual: null, status: 'estimate', pay: 'mixed', cut: null, verify: 'unverified', note: '' },
      { id: 'b-dom', label: 'Hurghada → Cairo flight (2)', low: 7000, exp: 10000, high: 18000, actual: null, status: 'estimate', pay: 'card', cut: null, verify: 'indicative', note: 'Undated listings from about US$41–69 a person.' },
      { id: 'b-taxi', label: 'Airport and city transfers', low: 2500, exp: 4000, high: 7000, actual: null, status: 'estimate', pay: 'mixed', cut: null, verify: 'unverified', note: 'CAI → Giza, Giza ↔ Khan el-Khalili, a car for the museum morning and on to CAI with bags, Aswan airport, HRG airport, hotel → CAI.' },
      { id: 'b-guides', label: 'Guides', low: 0, exp: 4000, high: 10000, actual: null, status: 'estimate', pay: 'cash', cut: 2, verify: 'unverified', note: 'Optional. Ask whether a tour price already includes one.' },
      { id: 'b-food', label: 'Food and drinking water', low: 12000, exp: 20000, high: 32000, actual: null, status: 'estimate', pay: 'mixed', cut: null, verify: 'unverified', note: 'Eight days for two, at ₹1,500 / ₹2,500 / ₹4,000 a day.' },
      { id: 'b-sim', label: 'eSIM or local SIM', low: 1000, exp: 2000, high: 3500, actual: null, status: 'estimate', pay: 'card', cut: null, verify: 'unverified', note: '' },
      { id: 'b-ins', label: 'Travel insurance (2)', low: 2000, exp: 3500, high: 6000, actual: null, status: 'estimate', pay: 'card', cut: null, verify: 'unverified', note: 'Check it covers ballooning and water sports.' },
      { id: 'b-tips', label: 'Local taxis, tips and small fees', low: 3500, exp: 6500, high: 10000, actual: null, status: 'estimate', pay: 'cash', cut: null, verify: 'unverified', note: '' },
      { id: 'b-anniv', label: 'Anniversary dinner and a small surprise', low: 2000, exp: 4000, high: 8000, actual: null, status: 'estimate', pay: 'card', cut: null, verify: 'unverified', note: 'Not on the cut list.' },
      { id: 'b-shop', label: 'Gifts and perfume (gold not included)', low: 5000, exp: 10000, high: 25000, actual: null, status: 'estimate', pay: 'mixed', cut: 2, verify: 'unverified', note: 'Gold is kept out on purpose: see the customs note in Sources.' },
      { id: 'b-cont', label: 'Contingency', low: 5000, exp: 10000, high: 15000, actual: null, status: 'estimate', pay: 'card', cut: null, verify: 'unverified', note: '' },
    ],

    travellers: [
      { id: 't1', name: 'Traveller 1', passportExpiry: '', blankPages: '', visa: 'not-started', visaRef: '', note: '' },
      { id: 't2', name: 'Traveller 2', passportExpiry: '', blankPages: '', visa: 'not-started', visaRef: '', note: '' },
    ],
    insurance: { insurer: '', policy: '', helpline: '', adventure: 'unknown', status: 'research', note: 'Needs medical cover and the activities: balloon, snorkelling, and scuba if you add it.' },
    sim: { provider: '', plan: '', status: 'research', note: '' },
    cards: [],
    cash: {
      plan: { tips: 4000, taxis: 3000, food: 8000, markets: 6000, fees: 800, extras: 1500 },
      usdReserve: 300,
      entries: [],
    },

    days: [
      { date: '2027-02-02', tz: IST, city: 'Kota to Delhi', title: 'Leave home', tonight: 'At the airport, flying at 03:00.',
        risk: 'long', riskNote: 'A night at the airport before a 03:00 departure: no proper sleep before Giza.', note: '',
        items: [
          item('', 'Train Kota → Delhi', 'Kota Junction', { note: 'Pick a train that reaches Delhi by about 20:00. Book on IRCTC.' }),
          item('20:00', 'Light dinner, then to the airport', 'Indira Gandhi International Airport'),
          item('23:30', 'At the airport: check in, immigration', 'Indira Gandhi International Airport', { note: 'Check the terminal on the ticket. Keep the EGP plan, passports and e-visas in the cabin bag.' }),
        ] },
      { date: '2027-02-03', tz: CAI, city: 'Cairo and Giza', title: 'Land in Cairo: pyramids, then old Cairo',
        risk: 'tight', riskNote: 'You arrive after a night flight, then the pyramids and an evening in old Cairo. Khan el-Khalili is the first thing to drop if you are tired.', note: 'One day fewer than the brief, so old Cairo moves to this evening rather than being dropped. If you skip it tonight, it can only come back on 9 Feb in place of Orange Bay. If you land rested and early, the museum is reported open to 21:00 on Wednesdays: that could swap with old Cairo, but check first.',
        items: [
          item('03:00', 'Fly Delhi → Kuwait → Cairo', 'Indira Gandhi International Airport', { tz: IST, note: 'DEL 03:00 → KWI 05:45 (2 h 20 m to connect) → CAI 09:55. Times from the 2 Feb option: confirm for 3 Feb.' }),
          item('09:55', 'Land at Cairo: immigration, bags', 'Cairo International Airport', { dur: '60–90 min', note: 'e-Visa printout, return ticket and hotel booking to hand.' }),
          item('11:00', 'Bank ATM in arrivals, SIM', 'Cairo International Airport', { note: 'Choose EGP if the machine offers conversion.' }),
          item('11:15', 'Transfer to Giza', 'Giza', { dur: '60–90 min in traffic' }),
          item('12:45', 'Drop bags, freshen up', 'Giza'),
          item('13:30', 'Giza Pyramids and the Sphinx', 'Giza Pyramids', { dur: 'about 3 h', cost: 1400 }),
          item('16:45', 'Rest at the hotel', 'Giza'),
          item('18:00', 'To Islamic Cairo', 'Khan el-Khalili', { dur: 'about 1 h' }),
          item('19:00', 'Khan el-Khalili and Al-Muizz Street, dinner there', 'Al-Muizz Street, Cairo', { dur: '2–3 h' }),
          item('21:30', 'Back to Giza, early night', 'Giza', { dur: 'about 1 h' }),
        ] },
      { date: '2027-02-04', tz: CAI, city: 'Cairo to Aswan', title: 'Grand Egyptian Museum, then fly to Aswan',
        risk: 'tight', riskNote: 'A timed museum slot, then the airport with your bags. It works with a car for the morning and a flight from about 15:00.', note: 'Plan B, to keep the overnight bus from your wish list: on 3 Feb skip the Giza hotel and old Cairo, see the pyramids and the museum (open late on Wednesdays, reported), take the 00:45 GO Bus to Luxor, and do Edfu and Kom Ombo on the drive to Aswan on the 4th. It saves a hotel night and the flight, but it is two nights in a row without a bed. If no afternoon flight suits, fly in the morning and see the museum on 3 Feb instead of old Cairo.',
        items: [
          item('08:00', 'Check out, bags into the car', 'Giza'),
          item('08:30', 'Grand Egyptian Museum', 'Grand Egyptian Museum', { dur: '3 h', cost: 3660, note: 'Timed slot booked online. Opening time reported as 08:30.' }),
          item('11:45', 'Lunch', 'Grand Egyptian Museum'),
          item('12:30', 'To Cairo airport', 'Cairo International Airport', { dur: '60–90 min in traffic' }),
          item('15:00', 'Fly Cairo → Aswan (choose the flight)', 'Cairo International Airport', { dur: 'about 1 h 25 m' }),
          item('17:30', 'Check in by the Nile', 'Aswan'),
          item('19:00', 'Corniche walk, dinner, early night', 'Aswan Corniche', { note: 'Pickup for Abu Simbel is around 03:30.' }),
        ] },
      { date: '2027-02-05', tz: CAI, city: 'Aswan and Abu Simbel', title: 'Abu Simbel, then the souk',
        risk: 'long', riskNote: 'A 03:00–04:00 pickup and 7–8 hours on the road. Sleep early on the 4th.', note: 'Flying Aswan–Abu Simbel is shorter and costs more: worth a look if the road day feels like too much.',
        items: [
          item('03:30', 'Pickup for Abu Simbel', 'Aswan', { note: 'Breakfast box from the hotel.' }),
          item('07:30', 'Great Temple of Ramses II and Temple of Nefertari', 'Abu Simbel Temples', { dur: 'about 2 h', cost: 1784 }),
          item('09:30', 'Drive back to Aswan', 'Aswan', { dur: '3.5–4 h' }),
          item('13:30', 'Lunch, rest', 'Aswan'),
          item('17:00', 'Aswan souk', 'Aswan Souk'),
          item('19:30', 'Dinner', 'Aswan'),
        ] },
      { date: '2027-02-06', tz: CAI, city: 'Aswan to Luxor', title: 'Kom Ombo, Edfu and Esna on the way to Luxor',
        risk: 'long', riskNote: 'Three temples and about 4 hours of driving. If you run late, drop the Crocodile Museum first, then move Luxor Temple to tomorrow evening.', note: 'Edfu and Kom Ombo were on the drive south on 4 Feb in the brief; flying to Aswan puts them on this drive north instead, so nothing on the wish list is lost.',
        items: [
          item('07:00', 'Check out, leave Aswan', 'Aswan'),
          item('07:50', 'Kom Ombo Temple and Crocodile Museum', 'Kom Ombo Temple', { dur: 'about 1 h', cost: 900 }),
          item('09:00', 'Drive to Edfu', 'Edfu', { dur: 'about 1 h' }),
          item('10:00', 'Edfu Temple', 'Edfu Temple', { dur: 'about 1.5 h', cost: 900 }),
          item('11:30', 'Drive to Esna', 'Esna', { dur: 'about 1 h' }),
          item('12:30', 'Lunch', 'Esna'),
          item('13:15', 'Esna Temple', 'Temple of Khnum, Esna', { dur: 'about 45 min', cost: 900 }),
          item('14:15', 'Drive to Luxor', 'Luxor', { dur: 'about 1 h' }),
          item('15:30', 'Check in, rest', 'Luxor'),
          item('18:30', 'Luxor Temple after dark', 'Luxor Temple', { dur: 'about 1.5 h', cost: 900 }),
          item('20:30', 'Dinner, early night', 'Luxor'),
        ] },
      { date: '2027-02-07', tz: CAI, city: 'Luxor West Bank', title: 'Balloon, tombs and Hatshepsut',
        risk: '', riskNote: '', note: 'Balloons are cancelled for wind. Ask the operator now whether a cancelled flight moves to 8 Feb at sunrise, before the Hurghada transfer. If Seti I is closed, ask which special tombs are open that day.',
        items: [
          item('04:45', 'Balloon pickup (weather permitting)', 'Luxor', { note: 'Time set by the operator.' }),
          item('08:00', 'Breakfast', 'Luxor'),
          item('09:00', 'Valley of the Kings, and Seti I if open', 'Valley of the Kings', { dur: '2–3 h', cost: 5500 }),
          item('11:45', 'Temple of Hatshepsut', 'Temple of Hatshepsut', { dur: 'about 1 h', cost: 900 }),
          item('13:00', 'Colossi of Memnon', 'Colossi of Memnon', { dur: '20 min' }),
          item('13:30', 'Lunch, rest at the hotel', 'Luxor'),
          item('18:00', 'Free evening (Luxor Temple, if not done)', 'Luxor'),
        ] },
      { date: '2027-02-08', tz: CAI, city: 'Luxor to Hurghada', title: 'Your anniversary, by the sea',
        risk: 'long', riskNote: 'Half the day is a 4–5 hour transfer. Take a private car and leave by 10:00 so the afternoon and evening are yours.', note: 'Plan B: spend the anniversary in Luxor (a felucca at sunset, dinner by the Nile) and move the Red Sea to the 9th. Then Orange Bay almost certainly drops, because you still have to reach Cairo that night.',
        items: [
          item('08:30', 'Slow breakfast', 'Luxor'),
          item('10:00', 'Private transfer to Hurghada', 'Hurghada', { dur: '4–5 h' }),
          item('14:30', 'Check in, beach or pool', 'Hurghada'),
          item('17:15', 'Sunset walk', 'Hurghada Marina'),
          item('19:30', 'Anniversary dinner', 'Hurghada Marina', { note: 'Book a table. Ask the hotel about a cake or room decoration.' }),
        ] },
      { date: '2027-02-09', tz: CAI, city: 'Hurghada to Cairo', title: 'Orange Bay, then fly to Cairo',
        risk: 'tight', riskNote: 'You must be in Cairo tonight. A full-day boat (back about 16:00) only fits with an evening flight that leaves at least 3 hours later. No scuba today: you fly tonight and tomorrow.', note: 'If no flight leaves late enough, drop Orange Bay: take a morning flight or coach and keep the 10th safe. Do not plan a same-morning transfer to Cairo on the 10th.',
        items: [
          item('07:45', 'Pickup for Orange Bay and Giftun', 'Hurghada Marina', { dur: 'full day, 7–8 h' }),
          item('16:30', 'Back at the hotel: shower, collect bags', 'Hurghada'),
          item('17:30', 'To Hurghada airport', 'Hurghada International Airport'),
          item('19:30', 'Fly Hurghada → Cairo (choose the flight)', 'Hurghada International Airport', { dur: 'about 1 h 10 m' }),
          item('21:30', 'Airport hotel', 'Cairo International Airport'),
        ] },
      { date: '2027-02-10', tz: CAI, city: 'Cairo', title: 'Fly home', tonight: 'In the air, home at 01:30.',
        risk: '', riskNote: '', note: '',
        items: [
          item('08:00', 'Shuttle to the airport', 'Cairo International Airport'),
          item('08:30', 'Check in (3 hours before)', 'Cairo International Airport'),
          item('11:25', 'Fly Cairo → Kuwait → Delhi', 'Cairo International Airport', { note: 'CAI 11:25 → KWI 14:50 (3 h 55 m to connect) → DEL 01:30 IST on the 11th.' }),
        ] },
      { date: '2027-02-11', tz: IST, city: 'Delhi to Kota', title: 'Home', tonight: 'Home.',
        risk: '', riskNote: '', note: '',
        items: [
          item('01:30', 'Land in Delhi: immigration, customs', 'Indira Gandhi International Airport', { note: 'Declare gold over the allowance, and foreign cash over US$5,000 in notes.' }),
          item('', 'Train Delhi → Kota', 'New Delhi Railway Station', { note: 'From about 06:00. Book on IRCTC.' }),
        ] },
    ],

    questions: [
      ['Does ₹80,934 cover one passenger or two?', ''],
      ['Is ₹80,934 the fare for flying out on 3 Feb, at the same times?', 'It was shown for the 2 Feb option in the brief.'],
      ['Is the flight paid and ticketed, or only shown at checkout?', ''],
      ['Is checked baggage included, and how many kg each?', ''],
      ['Is the Kuwait connection on one protected ticket?', ''],
      ['Fly to Aswan on 4 Feb, or keep the overnight bus from your wish list?', 'The plan flies. The bus now costs a second night in a row without a bed: see Plan B on 4 Feb.'],
      ['Which Cairo → Aswan flight on 4 Feb leaves late enough for a museum morning?', 'About 15:00 or later.'],
      ['Will the driver who quoted ₹10,500 do Aswan → Luxor via Kom Ombo, Edfu and Esna on 6 Feb, and for how much?', 'The quote was for Luxor → Aswan with the bus.'],
      ['Old Cairo is now the evening you land. Keep it there, or trade Orange Bay for an afternoon in Khan el-Khalili on 9 Feb?', 'Khan el-Khalili and Al-Muizz Street are on your wish list, so they stay in the plan until you decide.'],
      ['Is Seti I\'s tomb (KV17) open on 7 Feb, and what does its ticket cost then?', ''],
      ['Is the balloon flying on 7 Feb, and what happens if wind cancels it?', ''],
      ['Can Orange Bay fit on 9 Feb with time to reach Cairo?', 'Scuba cannot: you fly that evening.'],
      ['Is there a Hurghada → Cairo flight on 9 Feb at a safe time? What is the latest safe arrival?', ''],
      ['What are the current e-visa rules and fee for Indian passports?', 'Reports differ (US$25 or US$30) and a rise from 1 Jan 2027 is reported but not confirmed.'],
      ['What are the current gold rules for bringing jewellery into India after a short trip?', 'Reported: a short trip does not qualify for the jewellery allowance.'],
      ['What is the realistic cash requirement in EGP?', 'Starting plan: about EGP 23,000 for two, plus a US$300 reserve. See Money.'],
      ['Which train from Kota on 2 Feb, and which train home on 11 Feb?', ''],
      ['Which cards are Visa or Mastercard with international use switched on, and what markup do they charge?', ''],
    ].map(([q, a], i) => ({ id: `q${i + 1}`, q, a, done: false })),

    prep: [
      'Passports valid at least 6 months after 10 Feb 2027, with blank pages',
      'e-Visas approved and printed, both of you',
      'Return flight and hotel bookings saved offline and printed',
      'Travel insurance with medical cover, ballooning and water sports',
      'eSIM or local SIM sorted',
      'Offline Google Maps for Cairo, Luxor, Aswan and Hurghada',
      'Booking confirmations attached here, so they work offline',
      'Power adapter (Egypt is reported as Type C and F, 220 V: check)',
      'Clothes that cover shoulders and knees for mosques and temples',
      'Walking shoes, hats, sunscreen, sunglasses',
      'Swimwear and water shoes for Hurghada',
      'Copies of passports, visas and insurance, kept apart from the originals',
      'Emergency numbers saved: embassy, insurer, hotels',
      'Travel advisory and regional flight disruptions checked, a week before',
      'Banks told about the trip; international use switched on',
      'US dollar reserve bought (within the RBI limit)',
      'Anniversary dinner booked for 8 Feb',
    ].map((text, i) => ({ id: `p${i + 1}`, text, done: false })),

    notes: [
      { topic: 'Visa', claim: 'Indian passports need a visa; the e-Visa is the main route. Visa on arrival is limited (reported: holders of used US, UK or Schengen visas).', value: 'e-Visa, apply before you fly', url: 'https://www.visa2egypt.gov.eg/', verify: 'indicative', confidence: 'medium' },
      { topic: 'Visa', claim: 'Single-entry e-Visa fee', value: 'US$25 or US$30 (reports differ); a rise to about US$33 from 1 Jan 2027 is reported, unconfirmed', url: 'https://www.esquireindia.co.in/lifestyle/travel/egypt-visa-fee-may-be-hiked-from-2027-what-changes-for-indian-tourists', verify: 'indicative', confidence: 'low' },
      { topic: 'Tickets', claim: 'Most major sites take cards only (e-ticketing at 112 sites)', value: 'Carry a Visa or Mastercard to every site', url: 'https://www.khaleejtimes.com/world/no-more-queues-egypt-expands-digital-tickets-at-112-museums-archaeological-sites', verify: 'indicative', confidence: 'medium' },
      { topic: 'Tickets', claim: 'Grand Egyptian Museum, foreign adult', value: 'About EGP 1,830 from 1 Nov 2026; timed online slot', url: 'https://english.ahram.org.eg/News/581222.aspx', verify: 'indicative', confidence: 'medium' },
      { topic: 'Tickets', claim: 'Grand Egyptian Museum hours', value: '08:30–18:00 reported; to 21:00 on Wednesdays and Saturdays reported. You visit on Thursday 4 Feb, so plan on 08:30.', url: 'https://gem.eg/', verify: 'unverified', confidence: 'low' },
      { topic: 'Tickets', claim: 'Giza Plateau, foreign adult', value: 'EGP 700 (one source: 540); Great Pyramid interior EGP 900–1,000 extra', url: 'https://emotours.com/how-much-does-a-giza-pyramids-entry-ticket-cost-in-2026/', verify: 'indicative', confidence: 'medium' },
      { topic: 'Tickets', claim: 'Valley of the Kings and Seti I (KV17)', value: 'Valley EGP 750 (3 tombs); KV17 EGP 2,000 extra, no student rate; about 06:00–17:00', url: 'https://en.wikivoyage.org/wiki/Valley_of_the_Kings', verify: 'indicative', confidence: 'medium' },
      { topic: 'Tickets', claim: 'Abu Simbel', value: 'EGP 822 listed; local fee for foreigners raised to EGP 70 (Nov 2026); 280 km, 3–4 h each way; pickups 03:00–04:00', url: 'https://www.egyptindependent.com/?p=2839056', verify: 'indicative', confidence: 'medium' },
      { topic: 'Transport', claim: 'Cairo → Aswan flights', value: 'About 1 h 25 m; EgyptAir 2–4 a day, Air Cairo and Nile Air some days; undated one-way fares from about US$44 to US$205', url: 'https://www.flightsfrom.com/CAI-ASW', verify: 'indicative', confidence: 'low' },
      { topic: 'Transport', claim: 'Cairo → Luxor overnight bus (now Plan B)', value: 'Blue Bus 19:30 Ramses → about 07:00; GO Bus 00:45 Nasr City → about 09:25; €9–31; delays reported', url: 'https://www.checkmybus.com/cairo/luxor', verify: 'indicative', confidence: 'low' },
      { topic: 'Transport', claim: 'Hurghada → Cairo flights', value: 'EgyptAir and Air Cairo, daily; about 1 h 10 m', url: 'https://www.kayak.com/flight-routes/Hurghada-HRG/Cairo-CAI', verify: 'indicative', confidence: 'medium' },
      { topic: 'Transport', claim: 'IRCTC booking window', value: '60 days, not counting the journey date (since 1 Nov 2024): 2 Feb opens about 3 Dec', url: 'https://cr.indianrailways.gov.in/cris//uploads/files/1730790990721-DOC-20241018-WA0002..pdf', verify: 'official', confidence: 'medium' },
      { topic: 'Activities', claim: 'Orange Bay boat trips', value: 'Full day, 7–8 h; pickup about 07:30–08:15; back at the marina about 16:00', url: 'https://www.civitatis.com/en/hurghada/orange-bay-snorkel-tour', verify: 'indicative', confidence: 'medium' },
      { topic: 'Activities', claim: 'Luxor balloon, shared', value: 'About US$50–130 a person; check licence and the weather-cancellation policy', url: 'https://pureniletours.com/luxor-hot-air-balloon/', verify: 'indicative', confidence: 'low' },
      { topic: 'Safety', claim: 'Flying after diving', value: 'At least 12 h after a single dive, 18 h after several (DAN guidance)', url: 'https://dan.org/', verify: 'indicative', confidence: 'high' },
      { topic: 'Money', claim: 'EGP to INR', value: '1 EGP ≈ ₹1.73 (mid-market, 2 Dec 2026)', url: 'https://paytm.com/tools/currency-converter/amount-5000-from-egp-to-inr/', verify: 'indicative', confidence: 'medium' },
      { topic: 'Money', claim: 'USD to INR', value: '1 USD ≈ ₹96 (₹95.82 on 21 Sep 2026)', url: 'https://www.bookmyforex.com/', verify: 'indicative', confidence: 'low' },
      { topic: 'Money', claim: 'Foreign cash you may buy in India', value: 'Up to US$3,000 in notes per visit; surrender unspent notes within 180 days of return', url: 'https://www.rbi.org.in/scripts/FAQView.aspx?Id=66', verify: 'official', confidence: 'high' },
      { topic: 'Money', claim: 'Declaring foreign cash on return', value: 'Declare if notes exceed US$5,000, or notes and cheques together exceed US$10,000', url: 'https://www.rbi.org.in/scripts/FAQView.aspx?Id=66', verify: 'official', confidence: 'medium' },
      { topic: 'Money', claim: 'ATMs and cards in Egypt', value: 'Visa and Mastercard work at most bank ATMs; RuPay usually not; refuse conversion and pay in EGP; EGP 2,000–8,000 a withdrawal', url: 'https://wise.com/gb/blog/atms-in-egypt', verify: 'indicative', confidence: 'medium' },
      { topic: 'Customs', claim: 'Gold jewellery into India (Baggage Rules 2026)', value: 'The jewellery allowance is for people who lived abroad over a year, so a short trip does not qualify. General allowance ₹75,000; bars and coins have none. Declare and pay duty on the excess.', url: 'https://pib.gov.in/PressReleasePage.aspx?PRID=2222384', verify: 'official', confidence: 'medium' },
      { topic: 'Emergency', claim: 'Embassy of India, Cairo: emergency line for Indian citizens', value: '+20 121 129 9905 · switchboard +20 2 2736 0052 · 5 Aziz Abaza St, Zamalek', url: 'https://www.eoicairo.gov.in/page/emergency', verify: 'official', confidence: 'high' },
      { topic: 'Emergency', claim: 'Egypt emergency numbers', value: 'Police 122, ambulance 123, tourist police 126: from memory, not checked', url: '', verify: 'unverified', confidence: 'low' },
      { topic: 'Practical', claim: 'Power sockets', value: 'Type C and F, 220 V (from the brief, not checked)', url: '', verify: 'unverified', confidence: 'medium' },
    ].map((x, i) => ({ id: `n${i + 1}`, checked: x.url ? CHECKED : '', ...x })),

    links: [
      ['Egypt e-Visa (official)', 'https://www.visa2egypt.gov.eg/'],
      ['IRCTC trains', 'https://www.irctc.co.in/'],
      ['Kuwait Airways', 'https://www.kuwaitairways.com/'],
      ['Blue Bus', 'https://booking.bluebus.com.eg/'],
      ['GO Bus', 'https://go-bus.com/'],
      ['EgyptAir', 'https://www.egyptair.com/'],
      ['Air Cairo', 'https://aircairo.com/'],
      ['Egypt monuments, tickets', 'https://egymonuments.gov.eg/'],
      ['Grand Egyptian Museum', 'https://gem.eg/'],
      ['12Go (compare only)', 'https://12go.asia/'],
      ['Bookaway (compare only)', 'https://www.bookaway.com/'],
    ].map(([label, url]) => ({ label, url })),

    expenses: [],
    lastExport: null,
  };
};

/* Taxis and transfers in Egypt, from the day plan: each is a car to book.
   Times are the plan's; those that hang on a flight not yet chosen are blank. */
window.tripTransfers = function tripTransfers() {
  const CAI = 'Africa/Cairo';
  const car = (id, depDate, depTime, from, to, note) => ({ id, mode: 'car', from, to, depDate, depTime, depTz: CAI, arrDate: depDate, arrTime: '', arrTz: CAI,
    operator: '', phone: '', number: '', ref: '', seat: '', baggage: '', terminalFrom: '', terminalTo: '', price: null, cur: 'EGP', cancellation: '',
    status: 'research', verify: 'unverified', url: '', note, files: [] });
  return [
    car('t-cai-giza', '2027-02-03', '11:15', 'Cairo airport (CAI)', 'Giza hotel', 'Pickup after the ATM and SIM in arrivals. Time from the day plan.'),
    car('t-giza-gem', '2027-02-04', '08:00', 'Giza hotel', 'Grand Egyptian Museum, then Cairo airport', 'Bags stay in the car during the museum; on to the airport at 12:30. Times from the day plan.'),
    car('t-asw-in', '2027-02-04', '', 'Aswan airport (ASW)', 'Aswan hotel', 'Set the time once the Cairo → Aswan flight is chosen.'),
    car('t-hrg-out', '2027-02-09', '17:30', 'Hurghada hotel', 'Hurghada airport (HRG)', 'Time from the day plan; move it with the flight.'),
    car('t-cai-night', '2027-02-09', '', 'Cairo airport (CAI)', 'Airport hotel', 'Many airport hotels run a free shuttle: ask when booking. Set the time once the Hurghada flight is chosen.'),
    car('t-cai-out', '2027-02-10', '08:00', 'Airport hotel', 'Cairo airport (CAI)', 'Three hours before the 11:25 flight. Time from the day plan.'),
  ];
};

/* The trip's bookings, as the Bookings tool and the studio count them: every
   stay, every journey (a car is a taxi or transfer; a day trip or a boat is a
   tour), and every planned ticket or activity that costs something or that
   you have attached a reference or a document to. */
window.tripBookings = function tripBookings(doc) {
  const lane = l => l.mode === 'car' ? 'taxi' : l.mode === 'tour' || l.mode === 'boat' ? 'tour' : 'travel';
  const out = [];
  for (const r of doc.stays || []) out.push({ key: 'stay:' + r.id, kind: 'stay', lane: 'hotel', rec: r });
  for (const r of doc.legs || []) out.push({ key: 'leg:' + r.id, kind: 'leg', lane: lane(r), rec: r });
  for (const r of doc.activities || []) if (r.planned && (r.price !== 0 || r.ref || (r.files || []).length)) out.push({ key: 'act:' + r.id, kind: 'act', lane: 'tour', rec: r });
  return out;
};

/* Fill in what an older or partial document lacks, so every page that reads
   the trip (Trips, Bookings) sees the same shape. Additions to the plan made
   after it was first saved are applied once, and recorded in doc.applied, so
   one you delete stays deleted. */
window.tripNormalise = function tripNormalise(doc) {
  const seed = tripSeed();
  const fresh = !doc;
  const s = Object.assign(seed, doc || {});
  for (const k of ['cards', 'expenses', 'questions', 'prep', 'notes', 'links', 'activities', 'budget', 'days', 'legs', 'stays', 'travellers']) if (!Array.isArray(s[k])) s[k] = seed[k];
  for (const k of ['legs', 'stays', 'travellers', 'activities']) for (const r of s[k]) if (!Array.isArray(r.files)) r.files = [];
  s.cash = Object.assign(seed.cash, s.cash || {});
  if (!Array.isArray(s.cash.entries)) s.cash.entries = [];
  s.applied = fresh || !Array.isArray(doc.applied) ? [] : doc.applied;
  if (fresh) { s.legs.push(...tripTransfers()); s.applied.push('transfers-2027-02'); }
  else if (!s.applied.includes('transfers-2027-02')) {
    const have = new Set(s.legs.map(l => l.id));
    s.legs.push(...tripTransfers().filter(l => !have.has(l.id)));
    s.applied.push('transfers-2027-02');
  }
  return s;
};
