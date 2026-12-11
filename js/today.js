// The Today page (#/trip/:id/today), phone first: which day of the trip today is, from the trip's start and its
// days (plan.js). Before the trip: "3 days to go" and Day 1's overview. During it: tonight's stop and today's
// stops. After it: a summary (days, miles, hours driving).

import { loadTrip } from './data.js';
import { getRoute, miles, duration } from './route.js';
import { splitDays, todayOf, dayDate, clock, hm } from './plan.js';
import { dayColor } from './days.js';
import { stopRow } from './draftview.js';
import { el, warnBox, loadingBox } from './ui.js';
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

// During the trip: tonight's stop, today's route and the stops still to come today. Watches my location; when
// it can't be had, the page works without it and says so.
function during(t, r, days, when) {
  var d = days[when.index];
  var out = [head('Tonight', d.to)];
  out.push(dataLine('Day ' + (d.index + 1) + ' of ' + days.length + ' · ' + d.from + ' → ' + d.to));
  out.push(dataLine(hm(d.driveMinutes) + ' · ' + dayMiles(d, r.legs)));
  note = el('p', 'today-note', LOCATION_OFF);
  note.hidden = true;
  out.push(note);
  out.push(stopList(t, d));
  var mine = seq;
  watchLocation({
    position: function (p) {
      if (mine !== seq) return;
      here = p;
      note.hidden = true;
    },
    off: function () {
      if (mine !== seq || here) return; // a fix already came: keep using it
      note.hidden = false;
    }
  });
  return out;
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
}

// The Today link on a saved trip's Plan page (top bar; a bottom button on phones): its trip id, or null to hide it
export function todayLink(id) {
  link.hidden = !id;
  if (id) link.href = '#/trip/' + id + '/today';
}
