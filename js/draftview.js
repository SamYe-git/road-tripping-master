// Copilot drafts on the page: building one from an answer (place search, then the OSRM route and days), and
// read-only day cards: the draft's while it is open (Adopt or Discard to go on), and the view link's trip.
// Drive times come only from OSRM, never from the model.

import { el, icon } from './ui.js';
import { draftPlan, pickMatch, assemble, changedDays } from './draft.js';
import { searchPlaces } from './search.js';
import { getRoute, miles, duration } from './route.js';
import { splitDays, clock } from './plan.js';
import { dayCard, fillDay, dayColor, summary } from './days.js';
import { fitLine } from './map.js';

var SEARCHES_AT_ONCE = 3; // Photon is a shared public service: a few requests at a time

// Runs task(item) for every item, a few at a time. Resolves to the results in order; rejects on the first failure.
async function pool(items, task) {
  var out = new Array(items.length);
  var next = 0;
  async function worker() {
    while (next < items.length) {
      var i = next++;
      out[i] = await task(items[i]);
    }
  }
  var workers = [];
  for (var k = 0; k < Math.min(SEARCHES_AT_ONCE, items.length); k++) workers.push(worker());
  await Promise.all(workers);
  return out;
}

// The draft for an answer { reply, changes, start, days, version } on trip (planner.js's trip), or null
// when the answer doesn't change the plan. The draft:
//   answer     the copilot's answer
//   stops      the draft's stops, in order (places not found left out)
//   missing    [{ query, day }]: places not found, flagged in the draft
//   changed    the days (0 for Day 1) the draft changes
//   legs, total, days   the OSRM route and splitDays's days, or null when the start or destination wasn't found
// Throws Error('search') when place search fails, Error('route') when the route service does.
export async function buildDraft(answer, trip) {
  var plan = draftPlan(answer, trip.stops);
  if (!plan) return null;
  var found;
  try {
    found = await pool(plan.entries, async function (e) {
      if (e.stop) return null;
      return pickMatch(e.query, await searchPlaces(e.query, null));
    });
  } catch (e) {
    throw new Error('search');
  }
  var a = assemble(plan, found);
  var draft = {
    answer: answer, stops: a.stops, missing: a.missing, changed: changedDays(plan, trip.stops),
    legs: null, total: null, days: null
  };
  if (!a.routable) return draft;
  var r;
  try {
    r = await getRoute(a.stops);
  } catch (e) {
    throw new Error('route');
  }
  draft.legs = r.legs;
  draft.total = r.total;
  draft.days = splitDays(Object.assign({}, trip, { stops: a.stops }), r.legs);
  return draft;
}

// The draft's whole route as [lon, lat] points, for the map
export function draftCoords(draft) {
  return draft.legs ? [].concat.apply([], draft.legs.map(function (l) { return l.shape; })) : null;
}

// One read-only stop row (a draft, or the Today page): circle (bed on a Stay), name, "city, ST", arrival time
export function stopRow(s, i, list, x, start, color) {
  var stay = i > 0 && i < list.length - 1 && s.type === 'stay';
  var row = el('article', 'stop draft-stop dc' + color);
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
  var time = el('div', 'stop-time');
  if (i > 0 && x.arrival != null) time.appendChild(el('span', 'clock', clock(new Date(x.arrival), start)));
  row.appendChild(time);
  return row;
}

function legRow(l) {
  var leg = el('div', 'leg');
  leg.appendChild(el('span', 'rail'));
  var info = el('div', 'leg-info');
  info.appendChild(el('span', 'clock soft', duration(l.duration) + ' · ' + miles(l.distance)));
  leg.appendChild(info);
  return leg;
}

// Read-only summary and day cards for draft ({ stops, legs, total, days, changed }): changed days outlined with
// a Draft pill, days over the limit in red as usual. limit: the trip's daily limit in minutes. viewOnly: the
// view link's trip (no Ask copilot to fix).
export function readOnlyDays(draft, limit, viewOnly) {
  var box = el('div', 'draft-list');
  if (!draft.days) return box;
  box.appendChild(summary(draft.total));
  var scale = Math.max.apply(null, [limit].concat(draft.days.map(function (d) { return d.driveMinutes || 0; })));
  draft.days.forEach(function (d) {
    var coords = [].concat.apply([], d.legs.map(function (k) { return draft.legs[k].shape; }));
    var c = dayCard(d, function () { fitLine(coords); }, draft.changed.indexOf(d.index) > -1);
    fillDay(c, d, limit, scale, viewOnly);
    var start = d.date != null ? new Date(d.date) : null;
    d.stops.forEach(function (x) {
      if (x.i > 0) c.body.appendChild(legRow(draft.legs[x.i - 1]));
      c.body.appendChild(stopRow(draft.stops[x.i], x.i, draft.stops, x, start, dayColor(d.index)));
    });
    box.appendChild(c.card);
  });
  return box;
}
