// The planner on the Plan page: the trip, its route, the day cards with their stop rows and legs,
// arrival and leave times, adding a picked place in the best gap, moving a stop

import { el, icon, warnBox, typePills, toast, announce } from './ui.js';
import { clock, stayErrText, splitDays, legUrl, routeMapsUrl, bestGap, DEFAULT_LIMIT_MIN } from './plan.js';
import { getRoute, getTable, miles, duration } from './route.js';
import { addCard } from './addstop.js';
import { dayColor, dayCard, fillDay, minutesField, leaveOnField, grip } from './days.js';
import { saveTrip } from './storage.js';
import { drawRoute, fitRoute, fitDay, drawPins, selectPin, clearMap } from './map.js';

// The whole trip lives here, shaped like the Supabase tables (trips, stops). Change it, then call render().
export var trip = {
  name: null,                 // null until renamed: the top bar shows "Start → Destination"
  start_at: '',               // the Leave field, a datetime-local value
  daily_limit_min: DEFAULT_LIMIT_MIN,
  drivers: [],                // names
  stops: [],                  // { name, label, lat, lon, type 'stay' | 'quick', minutes, leave_at }, label is "Austin, TX" (or the category of a place found along the road)
  legs: [],                   // { distance (m), duration (s), shape }, legs[i] goes from stops[i] to stops[i + 1]
  total: { distance: 0, duration: 0 },
  openLeg: -1,                // which leg's add-stop card is open, -1 for none
  currentId: null             // the saved entry the trip saves into, null until it first saves
};

var DRIVE_ERR = 'Couldn’t reach the route service. Check your connection, then try again. Your stops are still here.';

var tripNameBtn = document.getElementById('tripName');
var tripNameText = document.getElementById('tripNameText');
var routeEl = document.getElementById('route');
var planBtn = document.getElementById('planBtn');
var routeLink = document.getElementById('routeLink');
var leaveInput = document.getElementById('leave');
var loading = null;           // the stops being routed: shown in their day cards with loading lines until the route lands
var failed = null;            // the stops whose route failed: Retry routes them again
var shown = [];               // the stops on the page (the trip's, or the ones loading)
var rows = [];                // per stop on the page: { arrive, earliest, leave, note, stayErr, arrival, day }
var cards = [];               // per day on the page: { card, body, date, meter }
var routeSeq = 0;             // counts route requests, so only the newest one lands
var selected = -1;            // the selected stop (its row highlighted, its pin raised), -1 for none
var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Routes the given stops. They show in their day cards at once, with loading lines; the map keeps the last
// route. Only on success do they become the trip; on failure the trip stays as it was.
// Resolves to true when the route landed.
export async function routeTrip(next) {
  var seq = ++routeSeq;
  trip.openLeg = -1;
  planBtn.disabled = true;
  loading = next;
  failed = null;
  selected = -1;
  render();
  try {
    var r = await getRoute(next);
    if (seq !== routeSeq) return false; // another route was asked for, or a trip opened, meanwhile
    var fresh = trip.stops.length < 2; // a trip just opened or started: the map fits it whatever the view
    trip.stops = next;
    trip.legs = r.legs;
    trip.total = r.total;
    loading = null;
    render();
    fitRoute(fresh);
    return true;
  } catch (e) {
    if (seq !== routeSeq) return false;
    loading = null;
    failed = next;
    render();
    return false;
  } finally {
    if (seq === routeSeq) planBtn.disabled = false;
  }
}

// Clears the trip for a new one. The trip that was there stays saved.
export function clearTrip() {
  routeSeq++;
  planBtn.disabled = false;
  Object.assign(trip, {
    name: null, start_at: '', daily_limit_min: DEFAULT_LIMIT_MIN, drivers: [],
    stops: [], legs: [], total: { distance: 0, duration: 0 }, openLeg: -1, currentId: null
  });
  loading = null;
  failed = null;
  selected = -1;
  render();
  clearMap();
}

// Trip settings were saved: { name, start_at, daily_limit_min, drivers }
export function applySettings(changes) {
  Object.assign(trip, changes);
  leaveInput.value = trip.start_at;
  render();
}

// Adds a picked place as a Quick stop in the gap of base (the trip's stops when not given) where it adds
// the least drive time, compared with one OSRM table request, then routes the trip.
// Throws when the drive times can't be compared; a failed route shows in the list as usual.
export async function addInBestGap(place, base) {
  var stops = base || trip.stops;
  var stop = Object.assign({}, place, { type: 'quick', minutes: null, leave_at: null });
  var i = 0;
  if (stops.length > 2) {
    var table = await getTable(stops.concat([stop]));
    if (!base && stops !== trip.stops) {
      // the route changed meanwhile: compare again on the new one
      if (trip.stops.length > 1) await addInBestGap(place);
      return;
    }
    i = bestGap(table, stops.length);
    if (i < 0) throw new Error('No road to ' + place.name);
  }
  var next = stops.slice();
  next.splice(i + 1, 0, stop);
  if (await routeTrip(next)) toast('Added ' + place.name + ' between ' + stops[i].name + ' and ' + stops[i + 1].name + '.');
}

// Highlights stop i's row and scrolls it into view (its pin was clicked).
// fromList: the row was clicked, so its pin is selected and the map pans to it instead.
export function selectStop(i, fromList) {
  selected = i;
  var list = routeEl.querySelectorAll('.stop');
  list.forEach(function (r, k) { r.classList.toggle('selected', k === i); });
  if (fromList && !loading) selectPin(i);
  else if (!fromList && list[i]) list[i].scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
}

// The trip's name, or "Start → Destination", or "New trip"
export function tripTitle() {
  var s = loading || trip.stops;
  if (trip.name) return trip.name;
  return s.length > 1 ? s[0].name + ' → ' + s[s.length - 1].name : 'New trip';
}

function nameTrip() {
  var t = tripTitle();
  tripNameText.textContent = t;
  tripNameBtn.setAttribute('aria-label', t + ', trip settings');
}

// Moves the stop at from to to (both middle stops), says so, and routes the new order
function moveStop(from, to) {
  var next = shown.slice();
  var s = next.splice(from, 1)[0];
  next.splice(to, 0, s);
  announce('Moved ' + s.name + ' to position ' + (to + 1));
  routeTrip(next);
}

function asTrip(list) {
  return { start_at: trip.start_at, daily_limit_min: trip.daily_limit_min, stops: list };
}

// Shows every date, hours bar, warning, arrival and leave time. Only touches those, so a field being typed in
// keeps its focus. days: from splitDays, worked out again when not given.
function updateTimes(days) {
  days = days || splitDays(asTrip(shown), loading ? null : trip.legs);
  var limit = trip.daily_limit_min;
  var scale = Math.max.apply(null, [limit].concat(days.map(function (d) { return d.driveMinutes || 0; })));
  days.forEach(function (d) {
    if (cards[d.index]) fillDay(cards[d.index], d, limit, scale);
    var start = d.date != null ? new Date(d.date) : null; // the day the times are shown against
    d.stops.forEach(function (x) {
      var e = rows[x.i];
      if (!e) return;
      e.arrival = x.arrival;
      e.day = start;
      if (x.i > 0) {
        if (x.arrival != null) e.arrive.textContent = clock(new Date(x.arrival), start);
        else e.arrive.textContent = loading ? '' : 'Set a leave time';
        e.arrive.classList.toggle('unset', x.arrival == null);
        e.earliest.hidden = !x.earliest;
      }
      if (e.stayErr) {
        e.stayErr.textContent = x.leaveEarly ? stayErrText(x.arrival, start) : '';
        e.stayErr.hidden = !x.leaveEarly;
      }
      if (e.note) {
        e.note.textContent = x.defaultLeave && x.leave != null ? 'Leaving ' + clock(new Date(x.leave), new Date(x.leave)) + ' (default)' : '';
        e.note.hidden = !e.note.textContent;
      }
      if (e.leave) e.leave.textContent = x.leave != null ? 'Leave ' + clock(new Date(x.leave), start) : '';
    });
  });
  if (loading) return;
  // every change (route, type, minutes, Leave on, Leave, settings) ends here
  trip.currentId = saveTrip(trip);
  // once saved, the address names the trip, so a reload or Back opens it again
  if (trip.currentId != null && location.hash.indexOf('#/plan') === 0 && location.hash !== '#/plan/' + trip.currentId) {
    history.replaceState(null, '', '#/plan/' + trip.currentId);
  }
}

leaveInput.addEventListener('input', function () {
  trip.start_at = leaveInput.value;
  updateTimes();
});

// Total miles and drive time
function summary() {
  var sum = el('div', 'summary');
  [[miles(trip.total.distance), 'Total'], [duration(trip.total.duration), 'Driving']].forEach(function (x) {
    var d = el('div');
    d.appendChild(el('span', 'label', x[1]));
    d.appendChild(el('b', null, x[0]));
    sum.appendChild(d);
  });
  return sum;
}

// One stop row: numbered circle in the day's color (bed icon on a Stay), name, "city, ST", arrival time on
// the right. movable: there are other middle stops to swap with, so the row has a grip.
function stopRow(s, i, list, day, movable) {
  var middle = i > 0 && i < list.length - 1;
  var stay = middle && s.type === 'stay';
  var row = el('article', 'stop dc' + dayColor(day) + (i === selected ? ' selected' : ''));
  row.dataset.i = String(i);
  if (middle) row.dataset.mid = '';
  // Clicking the row (not one of its controls), or Enter / Space on the focused row, selects its pin on the map.
  // Alt+ArrowUp / Alt+ArrowDown moves a middle stop.
  row.tabIndex = 0;
  row.setAttribute('aria-label', 'Stop ' + (i + 1) + ': ' + s.name + '. Press Enter to show it on the map' +
    (movable ? ', Alt+Arrow Up or Down to move it.' : '.'));
  row.addEventListener('click', function (e) {
    if (!e.target.closest('button, input, a, label')) selectStop(i, true);
  });
  row.addEventListener('keydown', function (e) {
    if (e.target !== row) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectStop(i, true);
    } else if (movable && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      var to = e.key === 'ArrowUp' ? i - 1 : i + 1;
      if (to > 0 && to < list.length - 1) moveStop(i, to);
    }
  });
  if (movable) row.appendChild(grip(row, routeEl, moveStop));

  var mark = el('span', 'mark');
  if (stay) {
    mark.appendChild(icon('bed', 14));
    mark.setAttribute('role', 'img');
    mark.setAttribute('aria-label', 'Stop ' + (i + 1) + ', overnight stay');
  } else {
    mark.textContent = String(i + 1);
  }
  row.appendChild(mark);

  var body = el('div', 'stop-body');
  body.appendChild(el('h3', null, s.name));
  if (s.label) body.appendChild(el('p', 'where', s.label));
  row.appendChild(body);

  var e = {};
  var time = el('div', 'stop-time');
  if (i > 0) {
    e.earliest = el('span', 'label', 'Earliest');
    e.earliest.hidden = true;
    e.arrive = el('span', 'clock');
    time.appendChild(e.earliest);
    time.appendChild(e.arrive);
  }
  row.appendChild(time);

  if (middle) {
    var x = el('button', 'icon-btn remove');
    x.type = 'button';
    x.setAttribute('aria-label', 'Remove ' + s.name);
    x.appendChild(icon('close'));
    x.addEventListener('click', function () {
      routeTrip(list.filter(function (_, k) { return k !== i; }));
    });
    row.appendChild(x);
  }

  var controls = el('div', 'stop-controls');
  if (middle) {
    // Switching type redraws the days (no OSRM call) and keeps focus on the pill
    controls.appendChild(typePills(s, function () {
      render();
      var b = routeEl.querySelectorAll('.stop')[i].querySelector('.chip[data-type="' + s.type + '"]');
      if (b) b.focus();
    }));
  }
  var field = null;
  if (stay) field = leaveOnField(s, function () { return { at: rows[i].arrival, day: rows[i].day }; }, function () { updateTimes(); });
  else if (middle) field = minutesField(s, function () { updateTimes(); });
  if (field) controls.appendChild(field.label);
  if (stay) e.stayErr = field.err;
  if (i < list.length - 1 && !stay) {
    e.leave = el('span', 'clock soft');
    controls.appendChild(e.leave);
  }
  if (controls.children.length) row.appendChild(controls);
  if (field) row.appendChild(field.err);
  if (stay) {
    e.note = el('p', 'stop-note clock soft');
    e.note.hidden = true;
    row.appendChild(e.note);
  }

  rows[i] = e;
  return row;
}

// The connector before stop i + 1: dashed line, "1 h 25 m · 68 mi", + and the Google Maps link.
// While the route loads, only the dashed line.
function legRow(i, list) {
  var leg = el('div', 'leg');
  leg.appendChild(el('span', 'rail'));
  if (loading) return leg;
  var a = list[i], b = list[i + 1], l = trip.legs[i];
  var info = el('div', 'leg-info');
  info.appendChild(el('span', 'clock soft', duration(l.duration) + ' · ' + miles(l.distance)));

  var plus = el('button', 'plus');
  plus.type = 'button';
  plus.setAttribute('aria-label', 'Add a stop between ' + a.name + ' and ' + b.name);
  plus.setAttribute('aria-expanded', String(trip.openLeg === i));
  var dot = el('span', 'plus-dot');
  dot.appendChild(icon('plus', 16));
  plus.appendChild(dot);
  plus.addEventListener('click', function () {
    trip.openLeg = trip.openLeg === i ? -1 : i;
    render();
    var q = document.getElementById('addq');
    if (q) q.focus();
  });
  info.appendChild(plus);

  var link = el('a', 'icon-btn');
  link.href = legUrl(a, b);
  link.target = '_blank';
  link.rel = 'noopener';
  link.title = 'Directions in Google Maps';
  link.setAttribute('aria-label', 'Directions from ' + a.name + ' to ' + b.name + ' in Google Maps');
  link.appendChild(icon('map'));
  info.appendChild(link);

  leg.appendChild(info);
  return leg;
}

// The route of each day, for the map: its legs' road shapes joined, in its color
function dayLines(days) {
  return days.map(function (d) {
    return { color: dayColor(d.index), coords: [].concat.apply([], d.legs.map(function (k) { return trip.legs[k].shape; })) };
  });
}

// The stop whose row has focus, so its row gets focus back after the page is drawn again
function focusedStop() {
  var a = document.activeElement;
  return a && a.classList.contains('stop') && routeEl.contains(a) ? shown[Number(a.dataset.i)] : null;
}

function render() {
  var keep = focusedStop();
  var list = loading || trip.stops;
  shown = list;
  rows = [];
  cards = [];
  routeEl.replaceChildren();
  if (failed) routeEl.appendChild(warnBox(DRIVE_ERR, function () { routeTrip(failed); }));
  nameTrip();
  if (list.length < 2) {
    routeLink.hidden = true;
    return;
  }
  if (!loading) routeEl.appendChild(summary());

  var days = splitDays(asTrip(list), loading ? null : trip.legs);
  var movable = list.length > 3; // at least two middle stops
  var colors = [];
  days.forEach(function (d) {
    var c = dayCard(d, function () { fitDay(d.index); });
    cards[d.index] = c;
    d.stops.forEach(function (x) {
      colors[x.i] = dayColor(d.index);
      if (x.i > 0) {
        c.body.appendChild(legRow(x.i - 1, list));
        if (trip.openLeg === x.i - 1) {
          c.body.appendChild(addCard(list, trip.legs, x.i - 1, routeTrip, function () { trip.openLeg = -1; render(); }));
        }
      }
      c.body.appendChild(stopRow(list[x.i], x.i, list, d.index, movable));
    });
    routeEl.appendChild(c.card);
  });

  routeLink.href = routeMapsUrl(list);
  routeLink.hidden = false;
  updateTimes(days);
  if (!loading) {
    drawRoute(dayLines(days));
    drawPins(list, selected, colors);
  }
  var k = keep ? list.indexOf(keep) : -1;
  if (k > -1) routeEl.querySelectorAll('.stop')[k].focus();
}
