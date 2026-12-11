// Live updates for the open trip (Supabase Realtime): changes other members make to its stops, its settings
// or its activity reload the trip and show it again, without reloading the page. My own saves come back too
// and are ignored. While the channel is down, "Offline, reconnecting…" shows in the top bar; once it is back,
// the trip is reloaded once to catch what was missed.

import { supabase, currentUser } from './supabase.js';
import { loadTrip } from './data.js';
import { toLocal } from './plan.js';
import { trip, routeTrip, routing, nameTrip } from './planner.js';
import { saving } from './save.js';
import { openActivity, closeActivity, addActivity, refreshActivity } from './activity.js';
import { todayLink } from './today.js';

var WAIT_MS = 300;            // changes that arrive together reload the trip once
var RETRY_MS = 5000;          // a reload that failed (offline) tries again after this
var OFFLINE = 'Offline, reconnecting…';

var tag = document.getElementById('liveTag');
var leaveInput = document.getElementById('leave');
var watching = null;          // the trip id being watched
var channel = null;
var down = false;             // the channel broke since it last joined
var timer = null;
var ends = function () {};    // sets the Start and Destination fields (main.js)

function me() {
  var u = currentUser();
  return u ? u.id : null;
}

function offline(on) {
  tag.textContent = on ? OFFLINE : '';
}

// Reloads the trip after WAIT_MS (or ms); a newer change restarts the wait
function soon(ms) {
  clearTimeout(timer);
  timer = setTimeout(reload, ms || WAIT_MS);
}

function same(a, b) {
  return (a == null || a === '' ? null : a) === (b == null || b === '' ? null : b);
}

function sameStops(a, b) {
  return a.length === b.length && a.every(function (s, i) {
    var t = b[i];
    return s.id === t.id && s.name === t.name && same(s.label, t.label) && s.lat === t.lat && s.lon === t.lon &&
      s.type === t.type && same(s.minutes, t.minutes) && same(s.leave_at, t.leave_at);
  });
}

function sameDrivers(a, b) {
  return a.length === b.length && a.every(function (n, i) { return n === b[i]; });
}

// The trip as saved (t, from loadTrip) shown in place of the one in memory, when they differ. Stops or times
// that changed are routed again, without saving them back.
function apply(t) {
  var stopsChanged = !sameStops(trip.stops, t.stops);
  var timesChanged = !same(trip.start_at, t.start_at) || trip.daily_limit_min !== t.daily_limit_min;
  if (!stopsChanged && !timesChanged && same(trip.name, t.name) && sameDrivers(trip.drivers, t.drivers)) return;
  trip.name = t.name;
  trip.drivers = t.drivers;
  trip.daily_limit_min = t.daily_limit_min;
  leaveInput.value = trip.start_at = t.start_at;
  if ((stopsChanged || timesChanged) && t.stops.length > 1) {
    ends(t.stops);
    routeTrip(t.stops, true);
  } else {
    nameTrip();
  }
}

// Loads the trip and shows it. Waits while a change of mine is still saving or routing, so it isn't undone.
async function reload() {
  timer = null;
  var id = watching;
  if (!id) return;
  if (saving() || routing()) return soon();
  var t;
  try {
    t = await loadTrip(id);
  } catch (e) {
    if (id === watching) soon(RETRY_MS);
    return;
  }
  if (id !== watching || !t) return;
  if (saving() || routing()) return soon();
  apply(t);
}

// ---------- Changes from the channel ----------

function onStop(p) {
  if (p.eventType !== 'DELETE' && p.new.updated_by === me()) return; // my own save
  soon();
}

// Every new line goes to the activity line (mine too); someone else's also means the trip changed
function onActivity(p) {
  addActivity(p.new);
  if (p.new.user_id !== me()) soon();
}

// Every stop change also touches the trip row (version, updated_at): only its own fields count
function onTrip(p) {
  var r = p.new;
  if (same(r.name, trip.name) && same(toLocal(r.start_at), trip.start_at) && r.daily_limit_min === trip.daily_limit_min &&
    sameDrivers(r.drivers || [], trip.drivers)) return;
  soon();
}

function onStatus(ch, status) {
  if (ch !== channel) return; // an old channel closing
  if (status === 'SUBSCRIBED') {
    offline(false);
    soon(); // the first time, or back after a break: catch what was missed
    if (down) refreshActivity();
    down = false;
  } else {
    down = true;
    offline(true);
    if (status === 'CLOSED') setTimeout(function () { if (ch === channel) restart(); }, RETRY_MS);
  }
}

function subscribe(id) {
  var f = 'trip_id=eq.' + id;
  var ch;
  try {
    ch = supabase.channel('trip-' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stops', filter: f }, onStop)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity', filter: f }, onActivity)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trips', filter: 'id=eq.' + id }, onTrip);
    channel = ch;
    ch.subscribe(function (status) { onStatus(ch, status); });
  } catch (e) {
    channel = null;
    offline(true);
    setTimeout(function () { if (watching === id && !channel) subscribe(id); }, RETRY_MS);
  }
}

function drop() {
  var ch = channel;
  channel = null;
  if (!ch) return;
  try {
    supabase.removeChannel(ch).catch(function () {});
  } catch (e) {
    // already gone
  }
}

// A fresh channel for the trip being watched
function restart() {
  if (!watching) return;
  drop();
  subscribe(watching);
}

// Watches trip id (a saved trip open on the Plan page); nothing changes when it is already watched
export function watchTrip(id) {
  if (!id || id === watching) return;
  stopLive();
  watching = id;
  down = false;
  openActivity(id);
  todayLink(id);
  subscribe(id);
}

// Leaving the trip: no more updates, no tag
export function stopLive() {
  watching = null;
  clearTimeout(timer);
  timer = null;
  drop();
  offline(false);
  closeActivity();
  todayLink(null);
}

// o.ends(stops): sets the Start and Destination fields to a reloaded trip's first and last stop
export function setupLive(o) {
  ends = o.ends;
  // The browser knows first that the network went: show the tag; when it's back, join again right away
  window.addEventListener('offline', function () { if (watching) offline(true); });
  window.addEventListener('online', restart);
}
