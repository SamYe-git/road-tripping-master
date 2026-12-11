// The copilot's server call: api/copilot.js with my Supabase access token, and saving a new trip first so
// the chat has a trip to belong to

import { createTrip, logActivity } from './data.js';
import { userName, accessToken } from './supabase.js';
import { watchTrip } from './live.js';

// A trip not saved yet (planner.js's trip) is saved first, empty, so the chat and the draft belong to it.
// Resolves to its id. Throws when it can't be saved.
export async function ensureTrip(trip) {
  if (trip.currentId) return trip.currentId;
  var id = crypto.randomUUID();
  await createTrip({ id: id, name: trip.name, start_at: trip.start_at, daily_limit_min: trip.daily_limit_min, drivers: trip.drivers });
  trip.currentId = id;
  history.replaceState(null, '', '#/plan/' + id);
  watchTrip(id);
  try {
    await logActivity(id, userName() + ' created the trip');
  } catch (e) {
    // the trip is saved; only its first activity line is missing
  }
  return id;
}

// The copilot's answer, or throws Error(code): signed_out, not_member, bad_json, model_unavailable, or the
// server's message for invalid input
export async function ask(id, text) {
  var token = await accessToken();
  if (!token) throw new Error('signed_out');
  var response;
  try {
    response = await fetch('/api/copilot', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tripId: id, message: text })
    });
  } catch (e) {
    throw new Error('model_unavailable');
  }
  var data = null;
  try { data = await response.json(); } catch (e) { data = null; }
  if (!response.ok) throw new Error(data && data.error ? data.error : 'model_unavailable');
  if (!data || typeof data.reply !== 'string') throw new Error('bad_json');
  return data;
}
