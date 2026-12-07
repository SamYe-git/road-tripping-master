// Saved trips in localStorage (temporary, as in MP3; replaced by Supabase in build step 5)

import { validStops } from './plan.js';

var TRIPS_KEY = 'roadTrips';
var OLD_KEY = 'roadTrip';     // the single saved trip from before the archive

// Every saved trip, oldest first. null when storage is blocked.
export function readTrips() {
  var raw;
  try { raw = localStorage.getItem(TRIPS_KEY); } catch (e) { return null; }
  var list;
  try { list = JSON.parse(raw); } catch (e) { list = null; } // unreadable: start a fresh list
  if (!Array.isArray(list)) return [];
  list = list.filter(function (t) { return t && t.id != null && validStops(t.stops); })
    .sort(function (a, b) { return String(a.savedAt).localeCompare(String(b.savedAt)); });
  list.forEach(function (t) { t.stops.forEach(oldLabel); });
  return list;
}

// Stops saved before place search had a region: "TX" on a town (whose label was the long
// "Austin, Texas, United States"), the category on a place found along the road
function oldLabel(s) {
  if (!('region' in s)) return;
  if (s.region) s.label = s.label ? s.name + ', ' + s.region : s.region;
  delete s.region;
}

// Moves the old single saved trip into the list, once
export function moveOldTrip() {
  try {
    var old = JSON.parse(localStorage.getItem(OLD_KEY));
    if (old && validStops(old.stops)) {
      var list = readTrips() || [];
      list.push({ id: Date.now(), savedAt: new Date().toISOString(), leave: old.leave || '', stops: old.stops, legs: { count: old.stops.length - 1, miles: null } });
      localStorage.setItem(TRIPS_KEY, JSON.stringify(list));
    }
    localStorage.removeItem(OLD_KEY);
  } catch (e) { /* storage blocked or the old trip is unreadable: nothing to move */ }
}

// Saves a trip into its own entry. id is null until it first saves. Returns the entry's id.
export function saveTrip(id, leave, stops, legs, total) {
  if (stops.length < 2) return id; // nothing to save yet, and never overwrite a trip still being restored
  var list = readTrips();
  if (!list) return id;            // storage blocked: the trip just isn't saved
  var entry = {
    id: id,
    savedAt: new Date().toISOString(),
    leave: leave,
    stops: stops.map(function (s) {
      return { name: s.name, label: s.label, lat: s.lat, lon: s.lon, type: s.type, minutes: s.minutes, leaveOn: s.leaveOn };
    }),
    legs: { count: legs.length, miles: Math.round(total.distance / 1609.34) }
  };
  var i = list.findIndex(function (t) { return t.id === id; });
  if (i > -1) {
    var old = list[i];
    var same = JSON.stringify([old.leave, old.stops]) === JSON.stringify([entry.leave, entry.stops]);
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
