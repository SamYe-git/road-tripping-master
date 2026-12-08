// Saved trips in localStorage (temporary, as in MP3; replaced by Supabase in build step 5).
// Each entry is shaped like the Supabase tables: { id, savedAt, name, start_at, daily_limit_min, drivers,
// stops: [{ name, label, lat, lon, type, minutes, leave_at, position }], legs: { count, miles } }

import { validStops, nextFullHour, DEFAULT_LIMIT_MIN } from './plan.js';

var TRIPS_KEY = 'roadTrips';
var OLD_KEY = 'roadTrip';     // the single saved trip from before the archive

// Every saved trip, oldest first, in the current shape. null when storage is blocked.
export function readTrips() {
  var raw;
  try { raw = localStorage.getItem(TRIPS_KEY); } catch (e) { return null; }
  var list;
  try { list = JSON.parse(raw); } catch (e) { list = null; } // unreadable: start a fresh list
  if (!Array.isArray(list)) return [];
  list = list.filter(function (t) { return t && t.id != null && validStops(t.stops); })
    .sort(function (a, b) { return String(a.savedAt).localeCompare(String(b.savedAt)); });
  list.forEach(upgrade);
  return list;
}

// Brings an entry saved by an older version to the current shape. A trip with no Leave gets the next
// full hour today.
function upgrade(t) {
  if (!('start_at' in t)) {
    t.start_at = t.leave || nextFullHour(new Date());
    delete t.leave;
  }
  if (!('name' in t)) t.name = null;
  if (!(t.daily_limit_min > 0)) t.daily_limit_min = DEFAULT_LIMIT_MIN;
  if (!Array.isArray(t.drivers)) t.drivers = [];
  t.stops.forEach(function (s, k) {
    oldLabel(s);
    if ('leaveOn' in s) {
      s.leave_at = s.leaveOn || null;
      delete s.leaveOn;
    }
    if (s.type !== 'stay') s.type = 'quick';
    if (s.minutes === undefined) s.minutes = null;
    if (s.leave_at === undefined) s.leave_at = null;
    s.position = k;
  });
}

// Stops saved before place search had a region: "TX" on a town (whose label was the long
// "Austin, Texas, United States"), the category on a place found along the road
function oldLabel(s) {
  if (!('region' in s)) return;
  if (s.region) s.label = s.label ? s.name + ', ' + s.region : s.region;
  delete s.region;
}

// Once at start-up: moves the old single saved trip into the list and writes every trip back in the
// current shape
export function migrateTrips() {
  try {
    var list = readTrips();
    if (!list) return;
    var old = JSON.parse(localStorage.getItem(OLD_KEY));
    if (old && validStops(old.stops)) {
      var t = { id: Date.now(), savedAt: new Date().toISOString(), leave: old.leave || '', stops: old.stops, legs: { count: old.stops.length - 1, miles: null } };
      upgrade(t);
      list.push(t);
    }
    localStorage.setItem(TRIPS_KEY, JSON.stringify(list));
    localStorage.removeItem(OLD_KEY);
  } catch (e) { /* storage blocked or the old trip is unreadable: nothing to move */ }
}

// Saves the trip (planner.js's trip) into its own entry, trip.currentId (null until it first saves).
// Returns the entry's id.
export function saveTrip(trip) {
  var id = trip.currentId;
  if (trip.stops.length < 2) return id; // nothing to save yet, and never overwrite a trip still being restored
  var list = readTrips();
  if (!list) return id;            // storage blocked: the trip just isn't saved
  var entry = {
    id: id,
    savedAt: new Date().toISOString(),
    name: trip.name,
    start_at: trip.start_at,
    daily_limit_min: trip.daily_limit_min,
    drivers: trip.drivers.slice(),
    stops: trip.stops.map(function (s, k) {
      return { name: s.name, label: s.label, lat: s.lat, lon: s.lon, type: s.type === 'stay' ? 'stay' : 'quick', minutes: s.minutes == null ? null : s.minutes, leave_at: s.leave_at || null, position: k };
    }),
    legs: { count: trip.legs.length, miles: Math.round(trip.total.distance / 1609.34) }
  };
  var i = list.findIndex(function (t) { return t.id === id; });
  if (i > -1) {
    var old = list[i];
    var same = JSON.stringify(plan(old)) === JSON.stringify(plan(entry));
    if (same && JSON.stringify(old.legs) === JSON.stringify(entry.legs)) return id; // just opening a trip changes nothing
    if (same) entry.savedAt = old.savedAt; // only the legs summary was filled in
    list[i] = entry;
  } else {
    id = entry.id = Date.now();
    list.push(entry);
  }
  try { localStorage.setItem(TRIPS_KEY, JSON.stringify(list)); } catch (e) { /* storage full or blocked */ }
  return id;
}

// What the person planned (not when it was saved or the route summary)
function plan(t) {
  return [t.name, t.start_at, t.daily_limit_min, t.drivers, t.stops];
}
