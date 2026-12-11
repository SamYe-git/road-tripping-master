// Every read and write of trips, stops, members, invites, activity and copilot chats, in one place. Row Level Security limits each call to the trips the
// signed-in person is a member of. Each function throws when the call fails.
// In memory a stop is { id, name, label, lat, lon, type, minutes, leave_at, position }, with leave_at (and the
// trip's start_at) as datetime-local values; the tables keep them as timestamptz.
// Also reads the trips saved in this browser's localStorage before accounts, so they can be moved once.

import { supabase } from './supabase.js';
import { toIso, toLocal, validStops, DEFAULT_LIMIT_MIN } from './plan.js';

var STOP_COLUMNS = 'id, name, label, lat, lon, type, minutes, leave_at, position';
var LOCAL_KEY = 'roadTrips';

// Runs a query; throws its error, or a plain one when Supabase can't be reached
async function run(query) {
  var r;
  try {
    r = await query;
  } catch (e) {
    throw new Error('offline');
  }
  if (r.error) throw r.error;
  return r.data;
}

// ---------- Rows ----------

function wholeMinutes(m) {
  return m == null ? null : Math.round(m);
}

function stopRow(tripId, s, position) {
  return {
    id: s.id, trip_id: tripId, position: position, name: s.name, label: s.label || null, lat: s.lat, lon: s.lon,
    type: s.type === 'stay' ? 'stay' : 'quick', minutes: wholeMinutes(s.minutes), leave_at: toIso(s.leave_at)
  };
}

function fromStop(r) {
  return { id: r.id, name: r.name, label: r.label, lat: r.lat, lon: r.lon, type: r.type, minutes: r.minutes, leave_at: toLocal(r.leave_at), position: r.position };
}

function byPosition(a, b) { return a.position - b.position; }
function byJoined(a, b) { return String(a.joined_at).localeCompare(String(b.joined_at)); }

// Changed fields of a trip or a stop, as columns
function columns(fields) {
  var out = {};
  Object.keys(fields).forEach(function (k) {
    if (k === 'start_at' || k === 'leave_at') out[k] = toIso(fields[k]);
    else if (k === 'minutes') out[k] = wholeMinutes(fields[k]);
    else out[k] = fields[k];
  });
  return out;
}

// ---------- Trips ----------

// The trips I'm a member of, last changed first: { id, name, start_at, stops, members: [{ email }] }
export async function listTrips() {
  var rows = await run(supabase.from('trips')
    .select('id, name, start_at, updated_at, stops(' + STOP_COLUMNS + '), trip_members(email, joined_at)')
    .order('updated_at', { ascending: false }));
  return rows.map(function (t) {
    return { id: t.id, name: t.name, start_at: toLocal(t.start_at), stops: t.stops.sort(byPosition).map(fromStop), members: t.trip_members.sort(byJoined) };
  });
}

// One trip with its stops in order and its members, or null when it doesn't exist or I'm not a member
export async function loadTrip(id) {
  var t = await run(supabase.from('trips')
    .select('id, name, start_at, daily_limit_min, drivers, stops(' + STOP_COLUMNS + '), trip_members(user_id, email, joined_at)')
    .eq('id', id)
    .maybeSingle());
  if (!t) return null;
  return {
    id: t.id, name: t.name, start_at: toLocal(t.start_at), daily_limit_min: t.daily_limit_min, drivers: t.drivers || [],
    stops: t.stops.sort(byPosition).map(fromStop), members: t.trip_members.sort(byJoined)
  };
}

// Creates a trip with the id made in the browser. No .select() on the insert: the read check could run before
// the trigger has made me a member. It is loaded by id afterwards instead.
export async function createTrip(trip) {
  await run(supabase.from('trips').insert({
    id: trip.id, name: trip.name || null, start_at: toIso(trip.start_at), daily_limit_min: trip.daily_limit_min, drivers: trip.drivers
  }));
  var saved = await loadTrip(trip.id);
  if (!saved) throw new Error('The new trip could not be read back');
  return saved;
}

export async function updateTrip(id, fields) {
  await run(supabase.from('trips').update(columns(fields)).eq('id', id));
}

// ---------- Stops ----------

// Adds one stop (its id made in the browser) at position
export async function addStop(tripId, stop, position) {
  await run(supabase.from('stops').insert(stopRow(tripId, stop, position)));
}

// Adds several stops at their own positions, in one request (a new trip's stops)
export async function addStops(tripId, stops) {
  await run(supabase.from('stops').insert(stops.map(function (s) { return stopRow(tripId, s, s.position); })));
}

export async function updateStop(id, fields) {
  await run(supabase.from('stops').update(columns(fields)).eq('id', id));
}

export async function moveStop(id, newPosition) {
  await run(supabase.from('stops').update({ position: newPosition }).eq('id', id));
}

export async function deleteStop(id) {
  await run(supabase.from('stops').delete().eq('id', id));
}

// Deletes the trip for every member; its stops, members, invites, log, activity and chats go with it (on delete
// cascade). Throws when nothing was deleted (no longer a member, or already gone).
export async function deleteTrip(id) {
  var rows = await run(supabase.from('trips').delete().eq('id', id).select('id'));
  if (!rows.length) throw new Error('not deleted');
}

// ---------- View link ----------

// The trip's view link: { share_id, is_shared }, or null when I can't read it
export async function getShare(tripId) {
  return run(supabase.from('trips').select('share_id, is_shared').eq('id', tripId).maybeSingle());
}

// Changes the view link (fields: { is_shared } or a new { share_id }); returns { share_id, is_shared } as saved.
// Throws when nothing changed (no longer a member).
export async function updateShare(tripId, fields) {
  var rows = await run(supabase.from('trips').update(fields).eq('id', tripId).select('share_id, is_shared'));
  if (!rows.length) throw new Error('not changed');
  return rows[0];
}

// The trip behind a view link, signed in or not: { name, start_at, daily_limit_min, stops }, or null when the
// link is off or unknown (get_shared_trip, a security definer function: no emails, ids or chats)
export async function getSharedTrip(shareId) {
  var r = await run(supabase.rpc('get_shared_trip', { p_share_id: shareId }));
  if (!r || !r.trip) return null;
  return {
    name: r.trip.name, start_at: toLocal(r.trip.start_at), daily_limit_min: r.trip.daily_limit_min || DEFAULT_LIMIT_MIN,
    stops: (r.stops || []).map(fromStop)
  };
}

// ---------- Activity ----------

export async function logActivity(tripId, text) {
  await run(supabase.from('activity').insert({ trip_id: tripId, text: text }));
}

// The trip's newest activity lines, newest first: [{ id, user_id, text, at }]
export async function listActivity(tripId, limit) {
  return run(supabase.from('activity').select('id, user_id, text, at').eq('trip_id', tripId).order('at', { ascending: false }).limit(limit));
}

// ---------- Members and invites ----------

// The trip's members, first joined first: [{ user_id, email, joined_at }]
export async function listMembers(tripId) {
  var rows = await run(supabase.from('trip_members').select('user_id, email, joined_at').eq('trip_id', tripId));
  return rows.sort(byJoined);
}

// The trip's invites not accepted yet, oldest first: [{ id, email }]
export async function listInvites(tripId) {
  return run(supabase.from('invites').select('id, email').eq('trip_id', tripId).order('created_at', { ascending: true }));
}

// Invites email to the trip (RLS: only a member can). Throws { code: '23505' } when it is already invited.
export async function addInvite(tripId, email) {
  await run(supabase.from('invites').insert({ trip_id: tripId, email: email }));
}

export async function cancelInvite(id) {
  await run(supabase.from('invites').delete().eq('id', id));
}

// ---------- Copilot ----------

// The trip's version, which goes up on any change to the trip or its stops; null when I can't read it
export async function tripVersion(id) {
  var t = await run(supabase.from('trips').select('version').eq('id', id).maybeSingle());
  return t ? Number(t.version) : null;
}

// Who made the trip's newest change: { userId, email }, or null when there is no activity
export async function lastChangedBy(tripId) {
  var a = await run(supabase.from('activity').select('user_id').eq('trip_id', tripId).order('at', { ascending: false }).limit(1));
  if (!a.length || !a[0].user_id) return null;
  var m = await run(supabase.from('trip_members').select('email').eq('trip_id', tripId).eq('user_id', a[0].user_id).maybeSingle());
  return { userId: a[0].user_id, email: m ? m.email : null };
}

// My chat with the copilot for this trip, oldest first: [{ role, content }] (RLS: only my own messages)
export async function listMessages(tripId) {
  return run(supabase.from('copilot_messages').select('role, content').eq('trip_id', tripId).order('at', { ascending: true }));
}

// Clears my chat for this trip
export async function clearMessages(tripId) {
  await run(supabase.from('copilot_messages').delete().eq('trip_id', tripId));
}

// ---------- Trips saved in this browser (before accounts) ----------

// The trips still in this browser's localStorage, in the in-memory shape: { localId, name, start_at,
// daily_limit_min, drivers, stops }. [] when there are none or storage is blocked.
export function localTrips() {
  var list;
  try { list = JSON.parse(localStorage.getItem(LOCAL_KEY)); } catch (e) { return []; }
  if (!Array.isArray(list)) return [];
  return list.filter(function (t) { return t && t.id != null && validStops(t.stops); }).map(function (t) {
    return {
      localId: t.id,
      name: typeof t.name === 'string' ? t.name : null,
      start_at: typeof t.start_at === 'string' ? t.start_at : '',
      daily_limit_min: t.daily_limit_min >= 60 && t.daily_limit_min <= 840 ? t.daily_limit_min : DEFAULT_LIMIT_MIN,
      drivers: Array.isArray(t.drivers) ? t.drivers.filter(function (n) { return typeof n === 'string'; }) : [],
      stops: t.stops.map(function (s) {
        return { name: s.name, label: s.label || null, lat: s.lat, lon: s.lon, type: s.type === 'stay' ? 'stay' : 'quick', minutes: s.minutes >= 0 ? s.minutes : null, leave_at: s.leave_at || '' };
      })
    };
  });
}

// Removes one trip (by localId) from this browser's localStorage, and the key once it is empty
export function forgetLocalTrip(localId) {
  try {
    var list = JSON.parse(localStorage.getItem(LOCAL_KEY));
    var rest = Array.isArray(list) ? list.filter(function (t) { return !t || t.id !== localId; }) : [];
    if (rest.length) localStorage.setItem(LOCAL_KEY, JSON.stringify(rest));
    else localStorage.removeItem(LOCAL_KEY);
  } catch (e) {
    // storage blocked: the trip just stays offered
  }
}
