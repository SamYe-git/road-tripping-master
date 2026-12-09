// The copilot: one chat turn for one trip. Checks the caller's Supabase session and trip membership
// (through RLS, with the caller's own token), asks the model for place names in a fixed JSON shape,
// checks that shape, and saves both messages to the caller's private chat.
// The OpenRouter key (OPENROUTER_API_KEY) exists only in Vercel. Drive times never come from the model.

const MODEL = 'google/gemini-3.8-flash';

const SUPABASE_URL = 'https://xjnaljxouqdoqhpsdsdu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_OdyGXU4sV2OkGGJaHetbeg_PY7zLFkY';

const MAX_MESSAGE = 400;
const HISTORY = 10;
const MAX_TOKENS = 4000;
const REASONING_TOKENS = 2000;    // the model's thinking stops here, so the JSON always fits in MAX_TOKENS
const MODEL_TIMEOUT_MS = 50000;   // one model call; long requests can take 30 s or more
const BUDGET_MS = 56000;          // the whole request, under vercel.json's maxDuration of 60 s
const MIN_RETRY_MS = 8000;        // a retry with less time left than this isn't tried
const SUPABASE_TIMEOUT_MS = 8000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INSTRUCTIONS = `You are the copilot inside Road Tripping Master, a road trip planner used by Sam (a Babson College student) and Sam's friends. They take long US road trips by car as a group, sharing the driving.

Your job: plan and adjust this one trip. You only choose places: the town to sleep in each night and the stops along the way, each with a short reason.

Rules:
- Never state drive times, distances or arrival times as facts. The app finds every place you name and computes all drive times itself with a routing service. You may say "a long day" or "a shorter day"; only when explaining why the request's limits can't all be met may you give a rough total with "about".
- Respect the daily driving limit (or the hours per day the request asks for) when choosing overnight stops, roughly, and let the app measure the real times.
- If the request's limits can't all be met (for example too few days for the hours per day), still return a plan. Say so plainly in "reply" and suggest the fix, for example: "That's about 14 h of driving; 5 days fits 2-3 h a day. Here's a 3-day plan at about 5 h a day instead."
- Honor the kind of stay the request asks for (campgrounds, motels, state parks): each overnight is then a real place of that kind, named "Place, City, ST".
- The current plan below is the only plan the trip has. Plans in your earlier messages were drafts; any that isn't in the current plan was never adopted, so plan again from the current plan (when it has no stops, make a full new plan).
- Follow-ups edit the current plan below; they never start over. Begin from its days, change only what was asked, keep every other day exactly as it is (same overnight, same stops), and say in "changes" what you changed.
- To end the trip earlier or somewhere else, change the days: the last day's overnight is the destination, so dropping the later days ends the trip at the new last overnight.
- If the request is not about planning this road trip (general questions, homework, code, anything else), reply exactly "I can only help plan this road trip." with "changes": [] and "days": null.
- If you answer a question about the trip without changing the plan, "days" is null and "changes" is [].
- Replies are plain and short: 1 or 2 sentences, no emoji, no markdown.

Answer only with one JSON object, no other text, in this shape:
{
  "reply": "One or two sentences to show in the chat.",
  "changes": ["Night 2 moved from Little Rock to Memphis for BBQ"],
  "start": null,
  "days": [
    { "day": 1, "overnight": "Little Rock, AR", "stops": ["Buc-ee's, Texarkana, TX"], "reason": "Last big city before the Ozarks." }
  ]
}

- "start" is "City, ST" where the trip begins, only when you return days and either the trip has no start yet or the request moves the start; otherwise null (the current start stays). If the request doesn't say where the trip starts and the trip has none, ask in "reply" and return "days": null.
- "days" lists every day of the trip, in order, numbered from 1, or is null when the plan doesn't change.
- "overnight" is "City, ST", or "Place, City, ST" for a kind of stay the request asks for (a campground). The last day's "overnight" is the trip's destination: repeat the current destination there unless the request changes it.
- "stops" are the stops during that day's drive, in driving order, each "Place, City, ST" (an empty list is fine). Don't repeat the start, the overnight or the destination as a stop.
- "reason" is one sentence.`;

const FIX_JSON = 'Reply with valid JSON in the required shape only.';

// ---------- Supabase REST, as the caller ----------

function supabaseHeaders(token) {
  return { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
}

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

// GET a PostgREST path with the caller's token. Throws HttpError on failure.
async function rest(path, token) {
  let response;
  try {
    response = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
      headers: supabaseHeaders(token),
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS)
    });
  } catch {
    throw new HttpError(502, 'supabase_unavailable');
  }
  if (response.status === 401) throw new HttpError(401, 'signed_out');
  if (!response.ok) throw new HttpError(502, 'supabase_unavailable');
  return response.json();
}

// The signed-in user for this token, or null
async function userFor(token) {
  try {
    const response = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS)
    });
    if (response.status !== 200) return null;
    const user = await response.json();
    return user && user.id ? user : null;
  } catch {
    return null;
  }
}

// The trip (only if the caller is a member: RLS), its stops in order, and the caller's last messages
async function loadTrip(tripId, token) {
  const id = encodeURIComponent(tripId);
  const [trips, stops, messages] = await Promise.all([
    rest('trips?id=eq.' + id + '&select=id,name,start_at,daily_limit_min,version', token),
    rest('stops?trip_id=eq.' + id + '&select=name,label,type&order=position.asc', token),
    rest('copilot_messages?trip_id=eq.' + id + '&select=role,content&order=at.desc&limit=' + HISTORY, token)
  ]);
  if (!Array.isArray(trips) || trips.length === 0) throw new HttpError(403, 'not_member');
  return { trip: trips[0], stops: stops || [], messages: (messages || []).reverse() };
}

async function saveMessages(tripId, userId, token, userText, answer) {
  try {
    const response = await fetch(SUPABASE_URL + '/rest/v1/copilot_messages', {
      method: 'POST',
      headers: { ...supabaseHeaders(token), Prefer: 'return=minimal' },
      body: JSON.stringify([
        { trip_id: tripId, user_id: userId, role: 'user', content: { text: userText } },
        { trip_id: tripId, user_id: userId, role: 'assistant', content: answer }
      ]),
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS)
    });
    return response.ok;
  } catch {
    return false;
  }
}

// ---------- The trip, as text for the model ----------

// "Buc-ee's, Texarkana, TX", or "Little Rock, AR" for a town (same as stopText in js/draft.js)
function stopName(s) {
  if (!s.label || s.name.includes(s.label)) return s.name;
  if (s.label === s.name || s.label.startsWith(s.name + ',')) return s.label;
  return s.name + ', ' + s.label;
}

function tripText(trip, stops) {
  const lines = [];
  const last = stops.length - 1;
  lines.push('Trip name: ' + (trip.name || '(none)'));
  lines.push('Start: ' + (stops.length ? stopName(stops[0]) : '(not set)'));
  lines.push('Destination: ' + (stops.length > 1 ? stopName(stops[last]) : '(not set)'));
  lines.push('Leaves: ' + (trip.start_at || '(not set)') + ' (UTC)');
  lines.push('Daily driving limit: ' + Math.round(trip.daily_limit_min / 6) / 10 + ' hours');
  lines.push('Trip version: ' + trip.version);
  if (stops.length > 2) {
    lines.push('Current stops in order (a day ends at each Stay):');
    let day = 1;
    stops.forEach((s, i) => {
      if (i === 0 || i === last) return;
      lines.push('- Day ' + day + ': ' + stopName(s) + ' (' + (s.type === 'stay' ? 'Stay' : 'Quick') + ')');
      if (s.type === 'stay') day++;
    });
  } else {
    lines.push('Current stops: none yet.');
  }
  return lines.join('\n');
}

function chatHistory(messages) {
  return messages
    .map((m) => {
      if (m.role === 'user') return { role: 'user', content: String((m.content && m.content.text) || '') };
      return { role: 'assistant', content: JSON.stringify(m.content) };
    })
    .filter((m) => m.content);
}

// ---------- The model ----------

const isText = (v) => typeof v === 'string' && v.trim() !== '';

// The answer in the required shape, or null
function checkAnswer(text) {
  if (typeof text !== 'string') return null;
  let data;
  try {
    data = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || !isText(data.reply)) return null;
  const changes = data.changes == null ? [] : data.changes;
  if (data.start != null && !isText(data.start)) return null;
  if (!Array.isArray(changes) || !changes.every(isText)) return null;
  let days = null;
  if (data.days != null) {
    if (!Array.isArray(data.days) || data.days.length === 0) return null;
    const ok = data.days.every((d, i) =>
      d && d.day === i + 1 && isText(d.overnight) && isText(d.reason) &&
      Array.isArray(d.stops) && d.stops.every(isText));
    if (!ok) return null;
    days = data.days.map((d) => ({
      day: d.day,
      overnight: d.overnight.trim(),
      stops: d.stops.map((s) => s.trim()),
      reason: d.reason.trim()
    }));
  }
  const start = days && data.start != null ? data.start.trim() : null;
  return { reply: data.reply.trim(), changes: changes.map((c) => c.trim()), start, days };
}

// The model's text. Throws HttpError(502, 'model_unavailable') on any failure.
async function askModel(messages, key, ms) {
  let response;
  try {
    response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'X-Title': 'Road Tripping Master' },
      body: JSON.stringify({
        model: MODEL, messages, response_format: { type: 'json_object' },
        max_tokens: MAX_TOKENS, reasoning: { max_tokens: REASONING_TOKENS }
      }),
      signal: AbortSignal.timeout(ms)
    });
  } catch {
    throw new HttpError(502, 'model_unavailable');
  }
  if (!response.ok) throw new HttpError(502, 'model_unavailable');
  let data;
  try {
    data = await response.json();
  } catch {
    throw new HttpError(502, 'model_unavailable');
  }
  const choice = data && Array.isArray(data.choices) ? data.choices[0] : null;
  return choice && choice.message ? choice.message.content : null;
}

// The checked answer: one try, and one retry when the shape is wrong, if the request still has time for it.
// deadline: when the whole request must be done (ms since the epoch).
async function answerFor(messages, key, deadline) {
  const first = await askModel(messages, key, Math.min(MODEL_TIMEOUT_MS, deadline - Date.now()));
  const answer = checkAnswer(first);
  if (answer) return answer;
  const left = deadline - Date.now();
  if (left < MIN_RETRY_MS) throw new HttpError(502, 'bad_json');
  const retry = messages.concat(
    { role: 'assistant', content: typeof first === 'string' ? first : '' },
    { role: 'user', content: FIX_JSON }
  );
  const second = checkAnswer(await askModel(retry, key, Math.min(MODEL_TIMEOUT_MS, left)));
  if (second) return second;
  throw new HttpError(502, 'bad_json');
}

// ---------- Handler ----------

function invalid(body) {
  if (!body || typeof body !== 'object' || typeof body.tripId !== 'string' || !UUID.test(body.tripId)) {
    return 'Send a JSON body with tripId and message.';
  }
  if (typeof body.message !== 'string' || body.message.trim() === '') return 'Type what you want the copilot to do.';
  if (body.message.trim().length > MAX_MESSAGE) return 'Keep it under 400 characters.';
  return null;
}

export default async function handler(req, res) {
  const started = Date.now();
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST.' });
  }

  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const user = token ? await userFor(token) : null;
  if (!user) return res.status(401).json({ error: 'signed_out' });

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const problem = invalid(body);
  if (problem) return res.status(400).json({ error: problem });
  const message = body.message.trim();

  try {
    const { trip, stops, messages } = await loadTrip(body.tripId, token);

    const key = process.env.OPENROUTER_API_KEY;
    if (!key) throw new HttpError(502, 'model_unavailable');

    const chat = [
      { role: 'system', content: INSTRUCTIONS + '\n\nThe trip right now:\n' + tripText(trip, stops) },
      ...chatHistory(messages),
      { role: 'user', content: message }
    ];
    const answer = await answerFor(chat, key, started + BUDGET_MS);

    await saveMessages(trip.id, user.id, token, message, answer);
    return res.status(200).json({ ...answer, version: trip.version });
  } catch (err) {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.code });
    return res.status(502).json({ error: 'model_unavailable' });
  }
}
