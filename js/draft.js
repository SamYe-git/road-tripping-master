// Copilot drafts, pure logic (no DOM, no fetch): a copilot answer ({ start, days }) becomes a list of
// places to find, then the draft's stops; and which days the draft changes. Drive times come only from OSRM,
// never from here or from the model.

// A stop as the copilot sees it: "Buc-ee's, Texarkana, TX", or "Little Rock, AR" for a town (its label
// already starts with its name). api/copilot.js writes stops the same way.
export function stopText(s) {
  if (!s.label || s.name.indexOf(s.label) >= 0) return s.name;
  if (s.label === s.name || s.label.indexOf(s.name + ',') === 0) return s.label;
  return s.name + ', ' + s.label;
}

function norm(t) {
  return String(t).toLowerCase().replace(/[’‘`]/g, '\'').replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim();
}

// The trip's stops as days: per day, the indexes into stops of its stops between the start and the
// destination, a day ending at each Stay (the same split as splitDays). [] with fewer than 2 stops.
export function currentDays(stops) {
  if (stops.length < 2) return [];
  var days = [[]];
  stops.forEach(function (s, i) {
    if (i === 0 || i === stops.length - 1) return;
    days[days.length - 1].push(i);
    if (s.type === 'stay') days.push([]);
  });
  return days;
}

// Is query the same place as stop s? ("Boston, MA" is the stop "40 William Street" in Boston, MA)
function samePlace(s, query) {
  var q = norm(query);
  return q === norm(stopText(s)) || q === norm(s.name) || (!!s.label && q === norm(s.label));
}

// The draft's places in driving order: the start, each day's Quick stops then its Stay, then the destination,
// which is the last day's overnight. Each entry: { query, type, day (0 for Day 1), stop, from }, where stop is
// the trip's own stop when the copilot kept it (same name: no search, and it keeps its id, minutes and Leave
// on) and from its index in stops, or stop null and from -1 when the place has to be found.
// The trip's start stays unless the answer gives a different start; the destination stays when the last
// overnight is the same place, otherwise the trip ends at the last overnight (a follow-up can drop days).
// Returns null when the answer has no days, or there is no start to use.
export function draftPlan(answer, stops) {
  if (!answer || !Array.isArray(answer.days) || !answer.days.length) return null;
  var days = answer.days;
  var last = days.length - 1;
  var start = stops.length ? stops[0] : null;
  var dest = stops.length > 1 ? stops[stops.length - 1] : null;
  var newStart = answer.start && !(start && samePlace(start, answer.start)) ? answer.start : null;
  if (!start && !newStart) return null;

  var used = {};
  function keep(query, type) {
    for (var i = 1; i < stops.length - 1; i++) {
      var s = stops[i];
      if (used[i] || !samePlace(s, query)) continue;
      used[i] = true;
      return { stop: s.type === type ? s : Object.assign({}, s, { type: type }), from: i };
    }
    return { stop: null, from: -1 };
  }
  function entry(query, type, day) {
    var k = keep(query, type);
    return { query: query, type: type, day: day, stop: k.stop, from: k.from };
  }

  var entries = [newStart
    ? entry(newStart, 'quick', 0)
    : { query: stopText(start), type: start.type, day: 0, stop: start, from: 0 }];
  days.forEach(function (d, k) {
    d.stops.forEach(function (q) { entries.push(entry(q, 'quick', k)); });
    if (k < last) entries.push(entry(d.overnight, 'stay', k));
  });
  var end = days[last].overnight;
  entries.push(dest && samePlace(dest, end)
    ? { query: stopText(dest), type: dest.type, day: last, stop: dest, from: stops.length - 1 }
    : entry(end, 'quick', last));
  return { entries: entries, dayCount: days.length };
}

// The best of a place search's matches for a copilot place name: the first one in the state the name
// ends with ("…, TN"), otherwise the first one. null when there are none.
export function pickMatch(query, matches) {
  if (!matches || !matches.length) return null;
  var parts = String(query).split(',');
  var st = parts.length > 1 ? parts[parts.length - 1].trim() : '';
  if (/^[A-Z]{2}$/.test(st)) {
    for (var i = 0; i < matches.length; i++) {
      var label = matches[i].place.label || '';
      if (label === st || label.slice(-(st.length + 2)) === ', ' + st) return matches[i].place;
    }
  }
  return matches[0].place;
}

// The draft's stops from the plan and found[i] (the place found for entries[i], or null; ignored for
// entries that kept the trip's own stop). New stops are { name, label, lat, lon, type, minutes: null,
// leave_at: null }. Places not found are left out and listed in missing as { query, day }.
// routable is false when the start or the destination wasn't found.
export function assemble(plan, found) {
  var stops = [];
  var missing = [];
  var routable = true;
  var last = plan.entries.length - 1;
  plan.entries.forEach(function (e, i) {
    var p = e.stop || found[i];
    if (!p) {
      missing.push({ query: e.query, day: e.day });
      if (i === 0 || i === last) routable = false;
      return;
    }
    stops.push(e.stop ? e.stop : { name: p.name, label: p.label, lat: p.lat, lon: p.lon, type: e.type, minutes: null, leave_at: null });
  });
  return { stops: stops, missing: missing, routable: routable && stops.length >= 2 };
}

// The days (0 for Day 1) whose stops the draft changes: a day is changed when its list of stops (kept
// stops by who they are, new ones by name, each with its type) differs from that day's now, Day 1 when the
// start moves, and the last day when the destination does. Days the trip doesn't have yet are changed. Sorted.
export function changedDays(plan, stops) {
  var now = currentDays(stops).map(function (list) {
    return list.map(function (i) { return i + ':' + stops[i].type; }).join('|');
  });
  var draft = [];
  for (var k = 0; k < plan.dayCount; k++) draft.push([]);
  var lastEntry = plan.entries.length - 1;
  plan.entries.forEach(function (e, i) {
    if (i === 0 || i === lastEntry) return;
    draft[e.day].push((e.from >= 0 ? e.from : 'new ' + norm(e.query)) + ':' + e.type);
  });
  var newStart = plan.entries[0].from !== 0;
  var newEnd = stops.length < 2 || plan.entries[lastEntry].from !== stops.length - 1;
  var out = [];
  draft.forEach(function (list, k) {
    if (k >= now.length || list.join('|') !== now[k] || (k === 0 && newStart) || (k === draft.length - 1 && newEnd)) out.push(k);
  });
  return out;
}

// The flag on a copilot place that wasn't found
export function missingText(query) {
  return 'Couldn’t find ‘' + query + '’. Pick it on the map or search.';
}
