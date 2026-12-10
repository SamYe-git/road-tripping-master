// The Shared view (#/share/:shareId): the trip behind a view link, read only, signed in or not. The Plan page's
// layout with the trip's name, read-only day cards (draftview.js) and the map; no form, edit controls, copilot
// or top-bar buttons. Stops come from get_shared_trip(); drive times from OSRM.

import { el, warnBox, loadingBox } from './ui.js';
import { getSharedTrip } from './data.js';
import { getRoute } from './route.js';
import { splitDays } from './plan.js';
import { dayColor } from './days.js';
import { readOnlyDays } from './draftview.js';
import { drawRoute, drawPins, fitRoute } from './map.js';

var LOAD_ERR = 'Couldn’t load this trip. Check your connection.';
var DRIVE_ERR = 'Couldn’t reach the route service. Check your connection, then try again.';

var listEl = document.getElementById('viewList');

// Opens the trip behind shareId. o: { notice(child) shows a message in place of the page, show(focusEl) shows
// the view, current() is false once another page was asked for }
export async function openShared(shareId, o) {
  o.notice(loadingBox('Opening the trip…'));
  var t;
  try {
    t = await getSharedTrip(shareId);
  } catch (e) {
    if (!o.current()) return;
    o.notice(warnBox(LOAD_ERR, function () { openShared(shareId, o); }));
    return;
  }
  if (!o.current()) return;
  if (!t) {
    o.notice(notShared());
    return;
  }
  var head = el('header', 'view-head');
  var title = el('h1', 'page-title view-title', nameOf(t));
  title.tabIndex = -1;
  head.appendChild(title);
  head.appendChild(el('p', 'label', 'Shared trip · view only'));
  var body = el('div', 'view-body');
  listEl.replaceChildren(head, body);
  o.show(title);
  drawPins(t.stops, -1, []);
  fitRoute(true);
  showRoute(t, body, o);
}

// The trip's name, or "Start → Destination"
function nameOf(t) {
  if (t.name) return t.name;
  var s = t.stops;
  return s.length > 1 ? s[0].name + ' → ' + s[s.length - 1].name : 'Shared trip';
}

function notShared() {
  var box = el('div', 'notice-msg');
  box.appendChild(el('p', null, 'This trip isn’t shared.'));
  var a = el('a', 'btn-secondary', 'Go to the home page');
  a.href = location.pathname;
  box.appendChild(a);
  return box;
}

// Routes the stops with OSRM, then the day cards and the route line per day
async function showRoute(t, body, o) {
  if (t.stops.length < 2) {
    body.replaceChildren(el('p', 'hint', 'No stops yet.'));
    return;
  }
  body.replaceChildren(loadingBox('Getting drive times…'));
  var r;
  try {
    r = await getRoute(t.stops);
  } catch (e) {
    if (!o.current()) return;
    body.replaceChildren(warnBox(DRIVE_ERR, function () { showRoute(t, body, o); }));
    return;
  }
  if (!o.current()) return;
  var days = splitDays(t, r.legs);
  var colors = [];
  days.forEach(function (d) {
    d.stops.forEach(function (x) { colors[x.i] = dayColor(d.index); });
  });
  body.replaceChildren(readOnlyDays({ stops: t.stops, legs: r.legs, total: r.total, days: days, changed: [] }, t.daily_limit_min, true));
  drawRoute(days.map(function (d) {
    return { color: dayColor(d.index), coords: [].concat.apply([], d.legs.map(function (k) { return r.legs[k].shape; })) };
  }));
  drawPins(t.stops, -1, colors);
  fitRoute(true);
}
