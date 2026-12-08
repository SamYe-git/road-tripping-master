// The planner on the Plan page: the trip, its route, the stop rows and legs, arrival and leave times,
// and adding a picked place in the best gap

import { el, icon, warnBox, loadingBox, typePills, dateField, toast } from './ui.js';
import { clock, stayErrText, stopTimes, legUrl, routeMapsUrl, bestGap } from './plan.js';
import { getRoute, getTable, miles, duration } from './route.js';
import { addCard } from './addstop.js';
import { saveTrip } from './storage.js';
import { drawRoute, drawPins, selectPin, clearMap } from './map.js';

// The whole trip lives here. Change it, then call render().
export var trip = {
  stops: [],                  // { name, label, lat, lon }, label is "Austin, TX" (or the category of a place found along the road)
  legs: [],                   // { distance (m), duration (s) }, legs[i] goes from stops[i] to stops[i + 1]
  total: { distance: 0, duration: 0 },
  openLeg: -1,                // which leg's add-stop card is open, -1 for none
  currentId: null             // the saved entry the trip saves into, null until it first saves
};

var tripName = document.getElementById('tripName');
var routeEl = document.getElementById('route');
var planBtn = document.getElementById('planBtn');
var routeLink = document.getElementById('routeLink');
var leaveInput = document.getElementById('leave');
var timeEls = [];             // per stop: { arrive, earliest, leave, stayErr, arrival, day } filled by render() and updateTimes()
var routeSeq = 0;             // counts route requests, so only the newest one lands
var selected = -1;            // the selected stop (its row highlighted, its pin raised), -1 for none
var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Routes the given stops. Only on success do they become the trip; on failure the trip stays as it was.
// Resolves to true when the route landed.
export async function routeTrip(next) {
  var seq = ++routeSeq;
  trip.openLeg = -1;
  planBtn.disabled = true;
  routeEl.replaceChildren(loadingBox('Plotting your route. Finding each stop and timing every drive…'));
  try {
    var r = await getRoute(next);
    if (seq !== routeSeq) return false; // another trip was opened or started meanwhile
    var fresh = trip.stops.length < 2; // a trip just opened or started: the map fits it whatever the view
    trip.stops = next;
    trip.legs = r.legs;
    trip.total = r.total;
    selected = -1;
    render();
    drawRoute(r.shape, fresh);
    return true;
  } catch (e) {
    if (seq !== routeSeq) return false;
    routeEl.replaceChildren(warnBox('Couldn’t reach the route service. Check your connection, then try again. Your stops are still here.', function () { routeTrip(next); }));
    return false;
  } finally {
    if (seq === routeSeq) planBtn.disabled = false;
  }
}

// Clears the trip for a new one. The trip that was there stays saved.
export function clearTrip() {
  routeSeq++;
  planBtn.disabled = false;
  trip.currentId = null;
  trip.stops = [];
  trip.legs = [];
  trip.total = { distance: 0, duration: 0 };
  trip.openLeg = -1;
  selected = -1;
  routeEl.replaceChildren();
  routeLink.hidden = true;
  clearMap();
  nameTrip();
}

// Adds a picked place as a Quick stop in the gap of base (the trip's stops when not given) where it adds
// the least drive time, compared with one OSRM table request, then routes the trip.
// Throws when the drive times can't be compared; a failed route shows in the list as usual.
export async function addInBestGap(place, base) {
  var stops = base || trip.stops;
  var stop = Object.assign({}, place, { type: 'quick', minutes: null, leaveOn: null });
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
  var rows = routeEl.querySelectorAll('.stop');
  rows.forEach(function (r, k) { r.classList.toggle('selected', k === i); });
  if (fromList) selectPin(i);
  else if (rows[i]) rows[i].scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
}

// The top bar's trip name: "New trip" until the trip has a start and a destination
function nameTrip() {
  var s = trip.stops;
  tripName.textContent = s.length > 1 ? s[0].name + ' → ' + s[s.length - 1].name : 'New trip';
}

// Shows every arrival and leave time. Only touches the time text, so a field being typed in keeps its focus.
function updateTimes() {
  var times = stopTimes(trip.stops, trip.legs, leaveInput.value);
  trip.stops.forEach(function (s, i) {
    var e = timeEls[i];
    if (!e) return;
    var x = times[i];
    e.arrival = x.arrival;
    e.day = x.day;
    if (i > 0) {
      if (x.arrival != null) e.arrive.textContent = clock(new Date(x.arrival), x.day);
      else e.arrive.textContent = x.unset ? 'Set a leave time' : '';
      e.arrive.classList.toggle('unset', x.unset);
      e.earliest.hidden = !x.earliest;
    }
    if (e.stayErr) {
      e.stayErr.textContent = x.late ? stayErrText(x.arrival, x.day) : '';
      e.stayErr.hidden = !x.late;
    }
    if (e.leave) e.leave.textContent = x.leave != null ? 'Leave ' + clock(new Date(x.leave), x.leaveDay) : '';
  });
  // every change (route, type, minutes, Leave on, Leave) ends here
  trip.currentId = saveTrip(trip.currentId, leaveInput.value, trip.stops, trip.legs, trip.total);
  // once saved, the address names the trip, so a reload or Back opens it again
  if (trip.currentId != null && location.hash.indexOf('#/plan') === 0 && location.hash !== '#/plan/' + trip.currentId) {
    history.replaceState(null, '', '#/plan/' + trip.currentId);
  }
}

leaveInput.addEventListener('input', updateTimes);

// A Quick stop's minutes, as a "45 min" pill
function minutesField(s) {
  var wrap = el('label', 'mins-pill');
  var input = el('input');
  input.type = 'number';
  input.min = '0';
  input.step = '1';
  input.inputMode = 'numeric';
  input.setAttribute('aria-label', 'Minutes at ' + s.name);
  input.value = s.minutes == null ? '' : String(s.minutes);
  wrap.appendChild(input);
  wrap.appendChild(document.createTextNode('min'));
  var err = el('p', 'err', 'Enter minutes as 0 or more.');
  err.hidden = true;

  input.addEventListener('input', function () {
    var raw = input.value.trim();
    var n = Number(raw);
    if (input.validity.badInput || (raw !== '' && !(n >= 0))) {
      input.setAttribute('aria-invalid', 'true');
      err.hidden = false;
      return; // times keep their last valid values
    }
    input.removeAttribute('aria-invalid');
    err.hidden = true;
    s.minutes = raw === '' ? null : n;
    updateTimes();
  });
  return { label: wrap, err: err };
}

// The "Leave on" field on a Stay
function leaveOnField(s, i) {
  var wrap = el('label', 'field');
  wrap.appendChild(el('span', 'label', 'Leave on'));
  var input = el('input');
  input.type = 'datetime-local';
  input.value = s.leaveOn || '';
  wrap.appendChild(dateField(input));
  var err = el('p', 'err');
  err.hidden = true;

  input.addEventListener('input', function () {
    var arrival = timeEls[i].arrival;
    if (input.value && arrival != null && new Date(input.value).getTime() < arrival) {
      input.setAttribute('aria-invalid', 'true');
      err.textContent = stayErrText(arrival, timeEls[i].day);
      err.hidden = false;
      return; // times keep their last valid values
    }
    input.removeAttribute('aria-invalid');
    s.leaveOn = input.value || null;
    updateTimes();
  });
  return { label: wrap, err: err };
}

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

// One stop row: numbered circle (bed icon on a Stay), name, "city, ST", arrival time on the right
function stopRow(s, i) {
  var stops = trip.stops;
  var middle = i > 0 && i < stops.length - 1;
  var stay = middle && s.type === 'stay';
  var row = el('article', i === selected ? 'stop selected' : 'stop');
  // Clicking the row (not one of its controls), or Enter / Space on the focused row, selects its pin on the map
  row.tabIndex = 0;
  row.setAttribute('aria-label', 'Stop ' + (i + 1) + ': ' + s.name + '. Press Enter to show it on the map.');
  row.addEventListener('click', function (e) {
    if (!e.target.closest('button, input, a, label')) selectStop(i, true);
  });
  row.addEventListener('keydown', function (e) {
    if (e.target !== row || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    selectStop(i, true);
  });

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
      routeTrip(stops.filter(function (_, k) { return k !== i; }));
    });
    row.appendChild(x);
  }

  var controls = el('div', 'stop-controls');
  if (middle) {
    // Switching type redraws the rows (no OSRM call) and keeps focus on the pill
    controls.appendChild(typePills(s, function () {
      render();
      var b = routeEl.querySelectorAll('.stop')[i].querySelector('.chip[data-type="' + s.type + '"]');
      if (b) b.focus();
    }));
  }
  var mins = middle ? (stay ? leaveOnField(s, i) : minutesField(s)) : null;
  if (mins) controls.appendChild(mins.label);
  if (stay) e.stayErr = mins.err;
  if (i < stops.length - 1 && !stay) {
    e.leave = el('span', 'clock soft');
    controls.appendChild(e.leave);
  }
  if (controls.children.length) row.appendChild(controls);
  if (mins) row.appendChild(mins.err);

  timeEls[i] = e;
  return row;
}

// The connector under stop i: dashed line, "1 h 25 m · 68 mi", + and the Google Maps link
function legRow(i) {
  var a = trip.stops[i], b = trip.stops[i + 1], l = trip.legs[i];
  var leg = el('div', 'leg');
  leg.appendChild(el('span', 'rail'));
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

function render() {
  var stops = trip.stops;
  routeEl.replaceChildren(summary());
  timeEls = [];

  var card = el('div', 'route-card');
  stops.forEach(function (s, i) {
    card.appendChild(stopRow(s, i));
    if (!trip.legs[i]) return;
    card.appendChild(legRow(i));
    if (trip.openLeg === i) {
      card.appendChild(addCard(stops, trip.legs, i, routeTrip, function () { trip.openLeg = -1; render(); }));
    }
  });
  routeEl.appendChild(card);

  routeLink.href = routeMapsUrl(stops);
  routeLink.hidden = false;
  nameTrip();
  updateTimes();
  drawPins(stops, selected);
}
