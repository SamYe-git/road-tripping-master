// The Today page (#/trip/:id/today), phone first: which day of the trip today is, from the trip's start and its
// days (plan.js). Before the trip: "3 days to go" and Day 1's overview. During it: tonight's stop and today's
// stops. After it: a summary (days, miles, hours driving).

import { loadTrip } from './data.js';
import { getRoute, miles, duration } from './route.js';
import { splitDays, todayOf, dayDate, clock, hm, aheadToday, shouldRoute, round4, navigateUrl } from './plan.js';
import { dayColor } from './days.js';
import { stopRow } from './draftview.js';
import { el, icon, warnBox, loadingBox } from './ui.js';
import { watchLocation, stopLocation } from './geo.js';

var OPEN_ERR = 'Couldn’t open this trip. Check your connection.';
var DRIVE_ERR = 'Couldn’t get drive times. Check your connection.';
var LOCATION_OFF = 'Turn on location to see what’s left of today.';

var body = document.getElementById('todayBody');
var tripLine = document.getElementById('todayTrip');
var planLink = document.getElementById('todayPlan');
var link = document.getElementById('todayLink');
var seq = 0;                  // only the newest trip asked for may show
var here = null;              // my location { lat, lon } while the trip is in progress (memory only), or null
var note = null;              // "Turn on location…" on the page during the trip
var on = null;                // the day in progress: { t, r, d } (trip, its route, today's day)
var aheadBox = null;          // the part that follows my location: left today, bar, Next stop, the rest
var shownKey = '';            // what aheadBox shows, so it is only rebuilt when that changes
var lastCall = null;          // the last OSRM call with my position: { at, pos (rounded) }, for rule 15
var fix = null;               // its answer: { at, ids (stop ids routed to), legs }
var calling = false;
var callFailed = false;

function name(t) {
  return t.name || t.stops[0].name + ' → ' + t.stops[t.stops.length - 1].name;
}

// The day's drive, as miles
function dayMiles(day, legs) {
  return miles(day.legs.reduce(function (sum, k) { return sum + legs[k].distance; }, 0));
}

// The day's stops as read-only rows (Day 1 starts with the start; later days don't list last night's Stay)
function stopList(t, day) {
  var list = el('div', 'today-stops');
  var start = day.date != null ? new Date(day.date) : null;
  day.stops.forEach(function (x) {
    list.appendChild(stopRow(t.stops[x.i], x.i, t.stops, x, start, dayColor(day.index)));
  });
  return list;
}

function head(label, title) {
  var h = el('div', 'today-head');
  h.appendChild(el('p', 'label', label));
  var big = el('h1', 'today-town', title);
  big.id = 'todayTitle';
  big.tabIndex = -1;
  h.appendChild(big);
  return h;
}

function dataLine(text) {
  return el('p', 'today-data', text);
}

// Before the trip: "3 days to go", Day 1's route, when it leaves, its drive, and its stops
function before(t, r, days, when) {
  var d = days[0];
  var out = [head(when.daysToGo === 1 ? '1 day to go' : when.daysToGo + ' days to go', d.from + ' → ' + d.to)];
  out.push(dataLine('Day 1 · ' + dayDate(d.date) + ' · leave ' + clock(new Date(d.date), new Date(d.date))));
  out.push(dataLine(hm(d.driveMinutes) + ' · ' + dayMiles(d, r.legs)));
  out.push(stopList(t, d));
  return out;
}

// ---------- During the trip ----------

// During the trip: tonight's stop, what's left of today, the Next stop and the rest of today's stops. Watches
// my location; when it can't be had, the page works without "left today" and says so.
function during(t, r, days, when) {
  var d = days[when.index];
  on = { t: t, r: r, d: d };
  var out = [head('Tonight', d.to)];
  out.push(dataLine('Day ' + (d.index + 1) + ' of ' + days.length + ' · ' + d.from + ' → ' + d.to));
  note = el('p', 'today-note', LOCATION_OFF);
  note.hidden = true;
  out.push(note);
  aheadBox = el('div', 'today-ahead');
  out.push(aheadBox);
  update();
  var mine = seq;
  watchLocation({
    position: function (p) {
      if (mine !== seq) return;
      here = p;
      note.hidden = true;
      update();
      callOsrm();
    },
    off: function () {
      if (mine !== seq || here) return; // a fix already came: keep using it
      note.hidden = false;
      update();
    }
  });
  return out;
}

// Drives from here through the stops still ahead (indexes list): { legs, at } where legs[0] is the drive to
// the next stop and at is when it starts. From the last OSRM call when it routed to these stops (or to these
// after ones reached since: then from the reached stop, starting now); otherwise from the plan's legs.
function drives(list) {
  var t = on.t;
  var ids = list.map(function (i) { return t.stops[i].id; });
  if (fix && ids.length <= fix.ids.length) {
    var k = fix.ids.length - ids.length;
    if (fix.ids.slice(k).join() === ids.join()) return { legs: fix.legs.slice(k), at: k ? Date.now() : fix.at };
  }
  return { legs: list.map(function (i) { return on.r.legs[i - 1]; }), at: Date.now() };
}

// Arrival (ms) at each stop ahead: the drives in order, plus each Quick stop's minutes before the next drive
function arrivals(list, est) {
  var tm = est.at;
  return list.map(function (i, k) {
    tm += est.legs[k].duration * 1000;
    var at = tm;
    tm += (on.t.stops[i].minutes || 0) * 60000;
    return at;
  });
}

function planned(i) {
  var x = on.d.stops.filter(function (y) { return y.i === i; })[0];
  return x ? x.arrival : null;
}

// The day's bar: driven so far against the day's drive, with the car at my place on it
function bar(doneMin) {
  var all = on.d.driveMinutes || 1;
  var pct = Math.max(0, Math.min(100, Math.round(doneMin / all * 100)));
  var b = el('div', 'hours today-bar');
  b.setAttribute('role', 'img');
  b.setAttribute('aria-label', pct + '% of today’s drive done');
  var fill = el('span', 'hours-fill');
  fill.style.width = pct + '%';
  b.appendChild(fill);
  var car = el('span', 'today-car');
  car.appendChild(icon('car', 20));
  car.style.left = pct + '%';
  b.appendChild(car);
  return { el: b, pct: pct };
}

function nextCard(i, line) {
  var s = on.t.stops[i];
  var card = el('section', 'today-next');
  card.setAttribute('aria-label', 'Next stop');
  card.appendChild(el('p', 'label', 'Next stop'));
  card.appendChild(el('h2', 'today-next-name', s.name));
  if (s.label) card.appendChild(el('p', 'where', s.label));
  if (line) card.appendChild(el('p', 'today-data', line));
  var go = el('a', 'btn-primary today-go', 'Navigate');
  go.href = navigateUrl(s);
  go.target = '_blank';
  go.rel = 'noopener';
  card.appendChild(go);
  return card;
}

// Rebuilds the part that follows my location when what it shows has changed
function update() {
  if (!on || !aheadBox) return;
  var t = on.t, d = on.d;
  var list = aheadToday(d, t.stops);
  var est = here && list.length ? drives(list) : null;
  var times = est ? arrivals(list, est) : list.map(planned);
  var leftMin = est ? Math.round(est.legs.reduce(function (n, l) { return n + l.duration; }, 0) / 60) : 0;
  var leftM = est ? est.legs.reduce(function (n, l) { return n + l.distance; }, 0) : 0;
  var parts = [];
  var left;
  if (!list.length) left = 'All of today’s stops are reached.';
  else if (est) left = hm(leftMin) + ' · ' + miles(leftM) + ' left today';
  else if (note && note.hidden && !here) left = 'Finding where you are…';
  else left = hm(d.driveMinutes) + ' · ' + dayMiles(d, on.r.legs) + ' today';
  parts.push(dataLine(left));
  if (callFailed && !fix) parts.push(el('p', 'hint', 'Couldn’t get the time left. Check your connection.'));
  var done = !list.length ? d.driveMinutes : est ? d.driveMinutes - leftMin
    : d.legs.filter(function (k) { return k + 1 < list[0]; }).reduce(function (n, k) { return n + Math.round(on.r.legs[k].duration / 60); }, 0);
  var b = bar(done);
  parts.push(b.el);
  var line = null;
  if (list.length) {
    var first = est ? est.legs[0] : null;
    var arrive = times[0] != null ? 'arrive ' + clock(new Date(times[0]), new Date()) : '';
    line = first ? hm(Math.round(first.duration / 60)) + ' · ' + miles(first.distance) + ' · ' + arrive : arrive;
    parts.push(nextCard(list[0], line));
  }
  var rest = el('div', 'today-stops');
  list.slice(1).forEach(function (i, k) {
    rest.appendChild(stopRow(t.stops[i], i, t.stops, { i: i, arrival: times[k + 1] }, new Date(), dayColor(d.index)));
  });
  if (list.length > 1) parts.push(rest);
  var key = JSON.stringify([left, callFailed && !fix, b.pct, list, line, times.map(function (x) { return x == null ? null : Math.round(x / 60000); })]);
  if (key === shownKey) return;
  shownKey = key;
  aheadBox.replaceChildren.apply(aheadBox, parts);
}

// OSRM from my rounded position through the stops still ahead, only when rule 15 allows (shouldRoute)
async function callOsrm() {
  if (!here || calling || !on) return;
  var list = aheadToday(on.d, on.t.stops);
  var now = Date.now();
  if (!list.length || !shouldRoute(lastCall, here, now)) return;
  var pos = round4(here);
  lastCall = { at: now, pos: pos };
  calling = true;
  var mine = seq;
  var r = null;
  try {
    r = await getRoute([pos].concat(list.map(function (i) { return on.t.stops[i]; })));
  } catch (e) {
    r = null;
  }
  if (mine !== seq) return;
  calling = false;
  callFailed = !r;
  if (r) fix = { at: now, ids: list.map(function (i) { return on.t.stops[i].id; }), legs: r.legs };
  update();
}

// After the trip: how many days, miles and hours driving
function after(t, r, days) {
  var out = [head('Trip summary', name(t))];
  var cards = el('div', 'today-cards');
  [[String(days.length), days.length === 1 ? 'Day' : 'Days'], [miles(r.total.distance), 'Distance'], [duration(r.total.duration), 'Driving']].forEach(function (c) {
    var card = el('div', 'today-card');
    card.appendChild(el('span', 'label', c[1]));
    card.appendChild(el('b', null, c[0]));
    cards.appendChild(card);
  });
  out.push(cards);
  return out;
}

function noStart(t) {
  var box = el('div', 'notice-msg');
  box.appendChild(el('p', null, 'This trip has no leave time yet. Set one on the Plan page to see Today.'));
  var a = el('a', 'btn-secondary', 'Open the plan');
  a.href = '#/plan/' + t.id;
  box.appendChild(a);
  return box;
}

function noAccess() {
  var box = el('div', 'notice-msg');
  box.appendChild(el('p', null, 'You don’t have access to this trip. Ask a member to invite you.'));
  var a = el('a', 'btn-secondary', 'My trips');
  a.href = '#/trips';
  box.appendChild(a);
  return box;
}

// Routes the trip with OSRM (its stops only, no location), then shows the part for today
async function showDays(t, mine) {
  body.replaceChildren(loadingBox('Getting drive times…'));
  var r;
  try {
    r = await getRoute(t.stops);
  } catch (e) {
    if (mine === seq) body.replaceChildren(warnBox(DRIVE_ERR, function () { showDays(t, mine); }));
    return;
  }
  if (mine !== seq) return;
  var days = splitDays(t, r.legs);
  var when = todayOf(days, new Date());
  var parts;
  if (when.phase === 'before') parts = before(t, r, days, when);
  else if (when.phase === 'during') parts = during(t, r, days, when);
  else if (when.phase === 'after') parts = after(t, r, days);
  else parts = [noStart(t)];
  body.replaceChildren.apply(body, parts);
}

// Opens trip id on the Today page (signed in)
export async function openToday(id) {
  closeToday();
  var mine = seq;
  planLink.href = '#/plan/' + id;
  tripLine.textContent = '';
  body.replaceChildren(loadingBox('Opening today…'));
  var t;
  try {
    t = await loadTrip(id);
  } catch (e) {
    if (mine === seq) body.replaceChildren(warnBox(OPEN_ERR, function () { openToday(id); }));
    return;
  }
  if (mine !== seq) return;
  if (!t) {
    body.replaceChildren(noAccess());
    return;
  }
  if (t.stops.length < 2) {
    tripLine.textContent = t.name || 'New trip';
    body.replaceChildren(el('p', 'hint', 'This trip has no stops yet. Add them on the Plan page.'));
    return;
  }
  tripLine.textContent = name(t);
  showDays(t, mine);
}

// Leaving the page: a load still running is dropped and the location is no longer watched or kept
export function closeToday() {
  seq++;
  stopLocation();
  here = null;
  note = null;
  on = null;
  aheadBox = null;
  shownKey = '';
  lastCall = null;
  fix = null;
  calling = false;
  callFailed = false;
}

// The Today link on a saved trip's Plan page (top bar; a bottom button on phones): its trip id, or null to hide it
export function todayLink(id) {
  link.hidden = !id;
  if (id) link.href = '#/trip/' + id + '/today';
}
