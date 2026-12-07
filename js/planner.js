// The planner on Screen 2: the trip, its route, the stop cards and legs, arrival and leave times

import { el, panel, typePills } from './ui.js';
import { clock, stayErrText, stopTimes, legUrl, routeMapsUrl } from './plan.js';
import { getRoute, miles, duration } from './route.js';
import { addCard } from './addstop.js';
import { saveTrip } from './storage.js';

// The whole trip lives here. Change it, then call render().
export var trip = {
  stops: [],                  // { name, label, lat, lon }, label is "Austin, TX" (or the category of a place found along the road)
  legs: [],                   // { distance (m), duration (s) }, legs[i] goes from stops[i] to stops[i + 1]
  total: { distance: 0, duration: 0 },
  openLeg: -1,                // which leg's add-stop card is open, -1 for none
  currentId: null             // the saved entry the trip saves into, null until it first saves
};

var sheet = document.getElementById('sheet');
var routeEl = document.getElementById('route');
var planBtn = document.querySelector('#tripForm .btn-solid');
var routeLink = document.getElementById('routeLink');
var leaveInput = document.getElementById('leave');
var timeEls = [];             // per stop: { arrive, earliest, leave, stayErr, arrival, day } filled by render() and updateTimes()

// Routes the given stops. Only on success do they become the trip; on failure the trip stays as it was.
export async function routeTrip(next) {
  trip.openLeg = -1;
  sheet.classList.add('loading');
  planBtn.disabled = true;
  panel(routeEl, 'loading', 'Plotting your route…', 'Finding each stop and timing every drive.');
  try {
    var r = await getRoute(next);
    trip.stops = next;
    trip.legs = r.legs;
    trip.total = r.total;
    render();
  } catch (e) {
    panel(routeEl, 'error', 'Couldn’t reach the route service', 'Check your connection, then try again. Your stops are still here.', 'Try again', function () { routeTrip(next); });
  } finally {
    sheet.classList.remove('loading');
    planBtn.disabled = false;
  }
}

// Clears the trip for a new one. The trip that was there stays saved.
export function clearTrip() {
  trip.currentId = null;
  trip.stops = [];
  trip.legs = [];
  trip.total = { distance: 0, duration: 0 };
  trip.openLeg = -1;
  routeEl.replaceChildren();
  routeLink.hidden = true;
}

// Dashed pencil arrow between two stop cards, curving toward the next card
function arrow(flip) {
  var ns = 'http://www.w3.org/2000/svg';
  var s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 300 74');
  s.setAttribute('preserveAspectRatio', 'none');
  s.setAttribute('aria-hidden', 'true');
  var p = document.createElementNS(ns, 'path');
  p.setAttribute('d', flip ? 'M250 4 C230 40 120 30 60 66 M60 66 l18 -2 M60 66 l4 -16' : 'M50 4 C70 40 180 30 240 66 M240 66 l-18 -2 M240 66 l-4 -16');
  s.appendChild(p);
  return s;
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
      if (x.arrival != null) e.arrive.textContent = 'Arrive ' + clock(new Date(x.arrival), x.day);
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
}

leaveInput.addEventListener('input', updateTimes);

// The "min here" field on a middle stop
function minutesField(s) {
  var wrap = el('label', 'mins');
  var input = el('input');
  input.type = 'number';
  input.min = '0';
  input.step = '1';
  input.inputMode = 'numeric';
  input.value = s.minutes == null ? '' : String(s.minutes);
  wrap.appendChild(input);
  wrap.appendChild(document.createTextNode(' min here'));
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
  var wrap = el('label', 'mins');
  wrap.appendChild(document.createTextNode('Leave on '));
  var input = el('input');
  input.type = 'datetime-local';
  input.value = s.leaveOn || '';
  wrap.appendChild(input);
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

function render() {
  var stops = trip.stops, legs = trip.legs;
  routeEl.replaceChildren();
  timeEls = [];

  var sum = el('div', 'summary');
  [[miles(trip.total.distance), 'total'], [duration(trip.total.duration), 'driving']].forEach(function (x) {
    var d = el('div');
    d.appendChild(el('b', null, x[0]));
    d.appendChild(document.createTextNode(x[1]));
    sum.appendChild(d);
  });
  routeEl.appendChild(sum);

  stops.forEach(function (s, i) {
    var card = el('article', 'stop');
    card.appendChild(el('span', 'num', String(i + 1)));
    card.appendChild(el('h3', null, s.name));
    if (s.label) card.appendChild(el('p', 'where', s.label));

    var middle = i > 0 && i < stops.length - 1;
    var stay = middle && s.type === 'stay';
    if (middle) {
      // Switching type redraws the cards (no OSRM call) and keeps focus on the pill
      card.appendChild(typePills(s, function () {
        render();
        var b = routeEl.querySelectorAll('.stop')[i].querySelector('.chip[data-type="' + s.type + '"]');
        if (b) b.focus();
      }));
    }
    var meta = el('div', 'meta');
    var e = {};
    if (i > 0) {
      var arr = el('span');
      e.earliest = el('span', 'earliest', 'earliest');
      e.earliest.hidden = true;
      e.arrive = el('span');
      arr.appendChild(e.earliest);
      arr.appendChild(e.arrive);
      meta.appendChild(arr);
    }
    var mins = middle ? (stay ? leaveOnField(s, i) : minutesField(s)) : null;
    if (mins) meta.appendChild(mins.label);
    if (stay) e.stayErr = mins.err;
    if (i < stops.length - 1 && !stay) {
      e.leave = el('span');
      meta.appendChild(e.leave);
    }
    timeEls[i] = e;
    card.appendChild(meta);
    if (mins) card.appendChild(mins.err);

    if (middle) {
      var x = el('button', 'remove', '×');
      x.type = 'button';
      x.setAttribute('aria-label', 'Remove ' + s.name);
      x.addEventListener('click', function () {
        routeTrip(stops.filter(function (_, k) { return k !== i; }));
      });
      card.appendChild(x);
    }
    routeEl.appendChild(card);

    if (legs[i]) {
      var leg = el('div', 'leg');
      leg.appendChild(arrow(i % 2 === 1));
      var mid = el('div', 'mid');
      var label = el('div', 'label');
      label.appendChild(el('b', null, duration(legs[i].duration) + ' · ' + miles(legs[i].distance)));
      var a = el('a', null, 'Start directions in Google Maps ↗');
      a.href = legUrl(s, stops[i + 1]);
      a.target = '_blank';
      a.rel = 'noopener';
      label.appendChild(a);
      mid.appendChild(label);
      var plus = el('button', 'plus', '+');
      plus.type = 'button';
      plus.setAttribute('aria-label', 'Add a stop between ' + s.name + ' and ' + stops[i + 1].name);
      plus.setAttribute('aria-expanded', String(trip.openLeg === i));
      plus.addEventListener('click', function () {
        trip.openLeg = trip.openLeg === i ? -1 : i;
        render();
        var q = document.getElementById('addq');
        if (q) q.focus();
      });
      mid.appendChild(plus);
      leg.appendChild(mid);
      routeEl.appendChild(leg);
      if (trip.openLeg === i) {
        routeEl.appendChild(addCard(stops, legs, i, routeTrip, function () { trip.openLeg = -1; render(); }));
      }
    }
  });
  routeLink.href = routeMapsUrl(stops);
  routeLink.hidden = false;
  updateTimes();
}
