// Saves each change to the open trip right away through data.js: one row per stop, never the whole trip.
// Changes run one at a time, in order. One that fails holds the rest and shows "Your change didn't save."
// with Retry above the day list; Retry runs it and everything after it. Each change also writes an activity
// row ("Sam added Hartford"). Signed out, nothing is saved: the trip stays in memory.

import { createTrip, addStop, addStops, updateTrip, updateStop, moveStop, deleteStop, logActivity } from './data.js';
import { currentUser, userName } from './supabase.js';
import { placeStops } from './plan.js';
import { warnBox } from './ui.js';

var TYPING_MS = 800;          // a field being typed in is saved once typing pauses this long

var box = document.getElementById('saveState');
var queue = [];               // functions that each make one change, oldest first
var running = false;
var stuck = false;            // a change failed: the queue waits for Retry
var timers = new Map();       // fields being typed in: per stop (or trip id), a timer per field
var created = function () {}; // a new trip got its id (main.js starts live updates)

function push(fn) {
  queue.push(fn);
  pump();
}

async function pump() {
  if (running || stuck) return;
  running = true;
  while (queue.length) {
    var fn = queue[0];
    try {
      await fn();
    } catch (e) {
      if (queue[0] !== fn) continue; // dropped by resetSave() meanwhile
      stuck = true;
      box.replaceChildren(warnBox('Your change didn’t save.', retry));
      box.hidden = false;
      break;
    }
    if (queue[0] === fn) queue.shift();
  }
  running = false;
}

function retry() {
  stuck = false;
  box.replaceChildren();
  box.hidden = true;
  pump();
}

function note(tripId, text) {
  var who = userName();
  push(function () { return logActivity(tripId, who + ' ' + text); });
}

// A copy of a stop as it is now, for its insert
function snapshot(s) {
  return { id: s.id, name: s.name, label: s.label, lat: s.lat, lon: s.lon, type: s.type, minutes: s.minutes, leave_at: s.leave_at, position: s.position };
}

// Saves the trip in memory (planner.js's trip) as a new trip with its stops. Sets trip.currentId and each
// stop's id and position at once, so later changes refer to them. Returns the id.
export function createFromMemory(trip) {
  var id = crypto.randomUUID();
  trip.currentId = id;
  trip.stops.forEach(function (s, k) {
    s.id = crypto.randomUUID();
    s.position = k;
  });
  var row = { id: id, name: trip.name, start_at: trip.start_at, daily_limit_min: trip.daily_limit_min, drivers: trip.drivers.slice() };
  var stops = trip.stops.map(snapshot);
  push(function () { return createTrip(row); });
  push(function () { return addStops(id, stops); });
  note(id, 'created the trip');
  created(id);
  return id;
}

// fn(id) runs when a trip planned in memory gets its id
export function onCreated(fn) {
  created = fn;
}

// A change of mine is waiting, being typed, saving or failed: the trip in memory is ahead of Supabase
export function saving() {
  if (queue.length || running || stuck) return true;
  var typing = false;
  timers.forEach(function (mine) { if (Object.keys(mine).length) typing = true; });
  return typing;
}

// The route landed with stops next instead of prev: deletes the stops that left, adds the new ones, moves the
// ones out of order (each halfway between its neighbours) and saves a kept stop's new type (a copilot draft can
// turn a Stop into a Stay). Stops are matched by id. A trip not saved yet is created (signed in).
// text, when given, is the one activity row for the whole change ("adopted the copilot’s plan"); otherwise
// each stop gets its own.
export function saveStops(trip, prev, next, text) {
  if (!currentUser() || next.length < 2) return;
  if (trip.currentId == null) {
    createFromMemory(trip);
    return;
  }
  var id = trip.currentId;
  var say = text ? function () {} : function (t) { note(id, t); };
  var kept = {};
  next.forEach(function (s) { if (s.id) kept[s.id] = true; });
  var before = {};
  prev.forEach(function (s) {
    if (!s.id) return;
    before[s.id] = s;
    if (kept[s.id]) return;
    push(function () { return deleteStop(s.id); });
    say('removed ' + s.name);
  });
  placeStops(next).forEach(function (c) {
    var s = next[c.i];
    s.position = c.position;
    if (!s.id) {
      s.id = crypto.randomUUID();
      var copy = snapshot(s);
      push(function () { return addStop(id, copy, c.position); });
      say('added ' + s.name);
    } else {
      push(function () { return moveStop(s.id, c.position); });
      say('moved ' + s.name);
    }
  });
  next.forEach(function (s) {
    var old = before[s.id];
    if (!old || old.type === s.type) return;
    var type = s.type;
    push(function () { return updateStop(s.id, { type: type }); });
    say('made ' + s.name + (type === 'stay' ? ' a Stay' : ' a Stop'));
  });
  if (text) note(id, text);
}

// Runs save after typing pauses; a newer edit of the same field of the same owner replaces it
function later(owner, fields, save) {
  var key = Object.keys(fields).join();
  var mine = timers.get(owner) || {};
  timers.set(owner, mine);
  clearTimeout(mine[key]);
  mine[key] = setTimeout(function () {
    delete mine[key];
    save();
  }, TYPING_MS);
}

// A stop's fields changed ({ type }, { minutes } or { leave_at }); text is the activity ("made Austin a Stay").
// A stop not saved yet is skipped: its insert carries the new values.
export function saveStop(trip, s, fields, text) {
  if (!currentUser() || trip.currentId == null) return;
  var id = trip.currentId;
  later(s, fields, function () {
    if (!s.id) return;
    push(function () { return updateStop(s.id, fields); });
    note(id, text);
  });
}

// The trip's own fields changed (Leave, or Trip settings); text is the activity
export function saveTrip(trip, fields, text) {
  if (!currentUser() || trip.currentId == null) return;
  var id = trip.currentId;
  later(id, fields, function () {
    push(function () { return updateTrip(id, fields); });
    note(id, text);
  });
}

// Signed out: drops what's waiting and the error
export function resetSave() {
  timers.forEach(function (mine) {
    Object.keys(mine).forEach(function (k) { clearTimeout(mine[k]); });
  });
  timers = new Map();
  queue = [];
  stuck = false;
  box.replaceChildren();
  box.hidden = true;
}
