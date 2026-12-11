// Pure trip logic: days and their times and warnings, the best gap for a new stop, trip settings, validation,
// cutting the route into legs, Google Maps links. No DOM, no fetch.

// ---------- Times ----------

// "9:40 AM", or "Sat 1:15 AM" when it's no longer the departure day
export function clock(d, startDay) {
  var t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === startDay.toDateString()) return t;
  return d.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + t;
}

export function stayErrText(arrival, depart) {
  return 'Leave after you arrive (' + clock(new Date(arrival), depart) + ').';
}

// "Fri Dec 18"
export function dayDate(ms) {
  return new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

// Whole minutes as "9 h 40 m", "8 h" or "45 min"
export function hm(min) {
  var h = Math.floor(min / 60), r = min % 60;
  if (!h) return r + ' min';
  return r ? h + ' h ' + r + ' m' : h + ' h';
}

// ---------- Days ----------

export var DEFAULT_LIMIT_MIN = 8 * 60;
var MIN = 60000;
var LATE_HOUR = 22;          // arriving after 10:00 PM is late
var LEAVE_HOUR = 8;          // a Stay with no Leave on leaves at 8:00 AM
var DAY_MS = 24 * 60 * 60 * 1000; // days apart are rounded: a day with a clock change is 23 or 25 h

// A datetime-local value ("2026-12-18T08:00", local time) as ms, or null when empty or unreadable
function toMs(v) {
  if (!v) return null;
  var n = new Date(v).getTime();
  return isNaN(n) ? null : n;
}

// hour:00 on the date of ms plus the given days
function at(ms, days, hour) {
  var d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, hour).getTime();
}

// A Stay with no Leave on: 8:00 AM the morning after the day started, or the first 8:00 AM after
// the arrival when the drive ran past that
function defaultLeave(dayStart, arrival) {
  var t = at(dayStart, 1, LEAVE_HOUR);
  while (t < arrival) t = at(t, 1, LEAVE_HOUR);
  return t;
}

// The trip as days. A day ends at a Stay (a middle stop) or at the Destination; the Stay's Leave on
// starts the next day (8:00 AM the next morning when it has none). Day 1 starts at trip.start_at.
// trip: { start_at, daily_limit_min, stops: [{ name, type, minutes, leave_at }] }
// legs: [{ duration (s) }], legs[i] from stops[i] to stops[i + 1]; null (or the wrong length) while the
// route loads, which leaves drive minutes and times unknown.
// Per day:
//   index         0 for Day 1
//   date          ms when the day starts (leaves), or null when unknown
//   from, to      the names of its first stop (Start or last night's Stay) and its last (Stay or Destination)
//   stops         per stop of this day: { i (index in trip.stops), arrival (ms or null), earliest (a Quick
//                 stop before it has no minutes yet), leave (ms or null), defaultLeave (a Stay with no
//                 Leave on), leaveEarly (a Stay whose Leave on falls before its arrival) }
//                 Day 2 onward doesn't list last night's Stay: it is the last stop of the day before.
//   legs          indexes into legs: the drives that end at this day's stops
//   driveMinutes  OSRM drive time only (Quick stop minutes don't count), or null while loading
//   end           arrival at its last stop (ms or null)
//   warnings      { kind: 'over_limit', minutes, limit } and { kind: 'late', at }
export function splitDays(trip, legs) {
  var stops = trip.stops || [];
  if (stops.length < 2) return [];
  var timed = Array.isArray(legs) && legs.length === stops.length - 1;
  var limit = trip.daily_limit_min || DEFAULT_LIMIT_MIN;
  var last = stops.length - 1;
  var days = [];
  var t = toMs(trip.start_at);  // the clock, null once unknown
  var guess = false;            // a Quick stop earlier today has no minutes yet
  var day = newDay(0, t, stops[0].name, timed);

  stops.forEach(function (s, i) {
    var x = { i: i, arrival: null, earliest: false, leave: null, defaultLeave: false, leaveEarly: false };
    if (i > 0) {
      var drive = timed ? Math.round(legs[i - 1].duration / 60) : null; // whole minutes, matching the leg label
      day.legs.push(i - 1);
      if (timed) day.driveMinutes += drive;
      t = t != null && timed ? t + drive * MIN : null;
      x.arrival = t;
      x.earliest = t != null && guess;
    }
    day.stops.push(x);
    var stay = i > 0 && i < last && s.type === 'stay';
    if (i === last || stay) {
      day.to = s.name;
      day.end = x.arrival;
      warn(day, limit);
      days.push(day);
      if (!stay) return;
      var on = toMs(s.leave_at);
      if (on != null) {
        x.leaveEarly = x.arrival != null && on < x.arrival;
        t = on;
      } else {
        x.defaultLeave = true;
        t = x.arrival != null ? defaultLeave(day.date, x.arrival) : null;
      }
      x.leave = t;
      guess = false;            // the times restart from a fixed time
      day = newDay(days.length, t, s.name, timed);
      return;
    }
    if (i > 0) {
      if (s.minutes == null) guess = true;
      if (t != null) t += (s.minutes || 0) * MIN;
    }
    x.leave = t;
  });
  return days;
}

function newDay(index, date, from, timed) {
  return { index: index, date: date, from: from, to: null, stops: [], legs: [], driveMinutes: timed ? 0 : null, end: null, warnings: [] };
}

function warn(day, limit) {
  if (day.driveMinutes != null && day.driveMinutes > limit) {
    day.warnings.push({ kind: 'over_limit', minutes: day.driveMinutes, limit: limit });
  }
  if (day.end != null && day.date != null && day.end > at(day.date, 0, LATE_HOUR)) {
    day.warnings.push({ kind: 'late', at: day.end });
  }
}

// ---------- Trip settings ----------

// The daily driving limit typed in hours: its minutes, or null unless it is 1 to 14 in steps of 0.5
export function limitMinutes(text) {
  var raw = String(text).trim();
  var h = Number(raw);
  if (raw === '' || !(h >= 1 && h <= 14) || h * 2 !== Math.round(h * 2)) return null;
  return h * 60;
}

// "Sam, Alex , " → ["Sam", "Alex"]
export function parseDrivers(text) {
  return String(text).split(',').map(function (n) { return n.trim(); }).filter(Boolean);
}

// ---------- Route shape ----------

// Cuts the route's shape into one piece per leg, so each day can be drawn in its own color.
// coords: the shape's [lon, lat] points; points: the route's waypoints as [lon, lat], first to last.
// Each waypoint is cut at the nearest shape point after the previous cut.
export function splitShape(coords, points) {
  var cuts = [0];
  var from = 0;
  for (var k = 1; k < points.length - 1; k++) {
    var best = from, least = Infinity;
    for (var j = from; j < coords.length; j++) {
      var dx = coords[j][0] - points[k][0], dy = coords[j][1] - points[k][1];
      if (dx * dx + dy * dy < least) {
        least = dx * dx + dy * dy;
        best = j;
      }
    }
    cuts.push(best);
    from = best;
  }
  cuts.push(coords.length - 1);
  var pieces = [];
  for (var c = 0; c < cuts.length - 1; c++) pieces.push(coords.slice(cuts[c], cuts[c + 1] + 1));
  return pieces;
}

// A Date as a datetime-local value ("2026-12-07T15:00", local time)
function localValue(d) {
  function two(n) { return String(n).padStart(2, '0'); }
  return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes());
}

// The default Leave: the next full hour from now, as a datetime-local value
export function nextFullHour(now) {
  var d = new Date(now.getTime());
  d.setMinutes(60, 0, 0);
  return localValue(d);
}

// ---------- Saved times ----------

// A datetime-local value (local time) as an ISO time for a timestamptz column, or null when empty or unreadable
export function toIso(local) {
  var ms = toMs(local);
  return ms == null ? null : new Date(ms).toISOString();
}

// A timestamptz from Supabase as a datetime-local value in this browser's time zone, or '' when null
export function toLocal(iso) {
  if (!iso) return '';
  var d = new Date(iso);
  return isNaN(d.getTime()) ? '' : localValue(d);
}

// ---------- Stop order ----------

// Positions for stops in their new order (stops keep their position as a number while they're saved).
// The longest run of saved stops still in order keeps its positions; every other stop, new (no position)
// or moved, goes halfway between its neighbours (one less than the first, one more than the last).
// Returns [{ i, position }] for the stops whose position changes.
export function placeStops(list) {
  var n = list.length;
  var has = list.map(function (s) { return typeof s.position === 'number'; });
  // longest increasing run of positions (n is small: a plain O(n²) search)
  var len = [], back = [], end = -1;
  for (var i = 0; i < n; i++) {
    if (!has[i]) continue;
    len[i] = 1;
    back[i] = -1;
    for (var j = 0; j < i; j++) {
      if (has[j] && list[j].position < list[i].position && len[j] + 1 > len[i]) {
        len[i] = len[j] + 1;
        back[i] = j;
      }
    }
    if (end < 0 || len[i] > len[end]) end = i;
  }
  var keep = [];
  for (var k = end; k > -1; k = back[k]) keep[k] = true;

  var out = [], prev = null;
  for (var x = 0; x < n; x++) {
    if (keep[x]) { prev = list[x].position; continue; }
    var next = null;
    for (var y = x + 1; y < n; y++) if (keep[y]) { next = list[y].position; break; }
    var p = prev == null ? (next == null ? 0 : next - 1) : next == null ? prev + 1 : (prev + next) / 2;
    out.push({ i: x, position: p });
    prev = p;
  }
  return out;
}

// ---------- My trips ----------

// The trip's first and last day (ms when each starts) and its number of days, without drive times.
// A day that starts at a Stay with no Leave on is taken as 8:00 AM the day after the one before.
// first and last are null when the trip has no start.
export function tripDates(trip) {
  var days = splitDays(trip, null);
  if (!days.length) return { first: null, last: null, count: 0 };
  if (days[0].date == null) return { first: null, last: null, count: days.length };
  var d = days[0].date;
  days.forEach(function (day, k) { if (k) d = day.date != null ? day.date : at(d, 1, LEAVE_HOUR); });
  return { first: days[0].date, last: d, count: days.length };
}

// Today falls on or between the first and the last day's dates
export function inProgress(dates, now) {
  if (dates.first == null) return false;
  var t = now.getTime();
  return t >= at(dates.first, 0, 0) && t < at(dates.last, 1, 0);
}

// ---------- Today ----------

// Which day of the trip today is, by calendar date, from days (splitDays with drive times):
//   { phase: 'before', daysToGo }   the first day is still ahead (daysToGo: 1 tomorrow)
//   { phase: 'during', index }      index of today's day: the last day that starts on or before today
//   { phase: 'after' }              today is after the day of the arrival at the Destination
//   { phase: 'unknown' }            no start time (or no days)
export function todayOf(days, now) {
  if (!days.length || days[0].date == null) return { phase: 'unknown' };
  var today = at(now.getTime(), 0, 0);
  var first = at(days[0].date, 0, 0);
  if (today < first) return { phase: 'before', daysToGo: Math.round((first - today) / DAY_MS) };
  var last = days[days.length - 1];
  var end = last.end != null ? last.end : last.date;
  if (end != null && today > at(end, 0, 0)) return { phase: 'after' };
  var index = 0;
  days.forEach(function (d, k) { if (d.date != null && at(d.date, 0, 0) <= today) index = k; });
  return { phase: 'during', index: index };
}

var KM_PER_MI = 1.609344;
var ROUTE_EVERY_MS = 2 * 60 * 1000; // AGENTS.md rule 15: at most one OSRM call with my position every 2 minutes,
var ROUTE_AFTER_MI = 0.5;           // and only after moving more than 0.5 mi

// Straight-line distance in km between two { lat, lon } (haversine)
export function distanceKm(a, b) {
  var r = Math.PI / 180;
  var dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// A position rounded to 4 decimals (about 11 m), the only form sent to OSRM
export function round4(p) {
  return { lat: Math.round(p.lat * 1e4) / 1e4, lon: Math.round(p.lon * 1e4) / 1e4 };
}

// May the Today page call OSRM with my position pos (ms now)? Yes for the first call; after that only 2 minutes
// or more after the last call (last: { at, pos }) and more than 0.5 mi from where it was made.
export function shouldRoute(last, pos, now) {
  if (!last) return true;
  return now - last.at >= ROUTE_EVERY_MS && distanceKm(last.pos, pos) / KM_PER_MI > ROUTE_AFTER_MI;
}

// The stops still ahead today: indexes of the day's stops after the last one reached (never the trip's start)
export function aheadToday(day, stops) {
  var list = day.stops.map(function (x) { return x.i; }).filter(function (i) { return i > 0; });
  var last = -1;
  list.forEach(function (i, k) { if (stops[i].reached_at) last = k; });
  return list.slice(last + 1);
}

// ---------- Best gap ----------

// The gap where a new place adds the least drive time. table is an OSRM duration matrix over the
// n stops followed by the new place (index n). Returns i for the gap between stops i and i + 1,
// or -1 when no gap has a road to the place.
export function bestGap(table, n) {
  var best = -1, least = Infinity;
  for (var i = 0; i < n - 1; i++) {
    var to = table[i][n], from = table[n][i + 1], leg = table[i][i + 1];
    if (to == null || from == null || leg == null) continue;
    if (to + from - leg < least) {
      least = to + from - leg;
      best = i;
    }
  }
  return best;
}

// ---------- Validation ----------

// A saved trip's stops: at least two, each with a name and a position
export function validStops(list) {
  return Array.isArray(list) && list.length >= 2 && list.every(function (s) {
    return s && typeof s.lat === 'number' && typeof s.lon === 'number' && typeof s.name === 'string';
  });
}

// ---------- Google Maps links ----------

var MAPS_URL = 'https://www.google.com/maps/dir/?api=1&travelmode=driving';

function ll(s) { return s.lat + ',' + s.lon; }

// Directions to one stop from wherever the phone is (no origin: Google Maps uses its own location)
export function navigateUrl(s) {
  return MAPS_URL + '&destination=' + encodeURIComponent(ll(s));
}

export function legUrl(a, b) {
  return MAPS_URL + '&origin=' + encodeURIComponent(ll(a)) + '&destination=' + encodeURIComponent(ll(b));
}

export function routeMapsUrl(stops) {
  var url = legUrl(stops[0], stops[stops.length - 1]);
  var mid = stops.slice(1, -1).map(ll);
  if (mid.length) url += '&waypoints=' + encodeURIComponent(mid.join('|'));
  return url;
}
