// Find along the road: places of one category near points sampled along a leg.
// Proxies the Geoapify Places API so the key (GEOAPIFY_KEY) stays in Vercel.

const CATEGORIES = {
  gas: 'service.vehicle.fuel',
  food: 'catering.restaurant,catering.fast_food',
  coffee: 'catering.cafe',
  hotel: 'accommodation.hotel,accommodation.motel',
  sights: 'tourism.sights,tourism.attraction',
  camping: 'camping',
  grocery: 'commercial.supermarket'
};

const MAX_POINTS = 30;
const RADIUS_M = 4000;
const PER_POINT = 10;
const MAX_RESULTS = 15;
const TIMEOUT_MS = 8000;
const MAX_IN_FLIGHT = 5;     // Geoapify's free plan allows about 5 requests a second,
const START_GAP_MS = 220;    // so no more than 5 at once and one new request every 220 ms (a little under 5 a second)

// Miles between two { lat, lon } points
function milesBetween(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(h));
}

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);

// Returns an error message, or null when the body is valid
function invalid(body) {
  if (!body || typeof body !== 'object') return 'Send a JSON body with category and points.';
  if (!Object.hasOwn(CATEGORIES, body.category)) return 'category must be one of: ' + Object.keys(CATEGORIES).join(', ') + '.';
  const pts = body.points;
  if (!Array.isArray(pts) || pts.length < 1 || pts.length > MAX_POINTS) return 'points must be a list of 1 to ' + MAX_POINTS + ' points.';
  const bad = pts.some((p) => !p || !isNum(p.lat) || !isNum(p.lon) || !isNum(p.mile) ||
    p.lat < -90 || p.lat > 90 || p.lon < -180 || p.lon > 180 || p.mile < 0);
  if (bad) return 'Each point needs numbers lat (-90 to 90), lon (-180 to 180) and mile (0 or more).';
  return null;
}

// The places around one point, as GeoJSON features. Throws on any failure.
async function placesNear(categories, p, key) {
  const url = 'https://api.geoapify.com/v2/places' +
    '?categories=' + encodeURIComponent(categories) +
    '&filter=circle:' + p.lon + ',' + p.lat + ',' + RADIUS_M +
    '&limit=' + PER_POINT +
    '&apiKey=' + encodeURIComponent(key);
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new Error('Geoapify unreachable');
  }
  if (!response.ok) throw new Error('Geoapify HTTP ' + response.status);
  const data = await response.json();
  return Array.isArray(data.features) ? data.features : [];
}

// Runs task(item) for every item, at most MAX_IN_FLIGHT at a time and START_GAP_MS apart.
// Resolves like Promise.allSettled, in the order of items.
async function throttled(items, task) {
  const results = new Array(items.length);
  let next = 0;
  let lastStart = 0;
  async function worker() {
    while (next < items.length) {
      const k = next++;
      const wait = lastStart + START_GAP_MS - Date.now();
      lastStart = Math.max(Date.now(), lastStart + START_GAP_MS);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      try {
        results[k] = { status: 'fulfilled', value: await task(items[k]) };
      } catch (reason) {
        results[k] = { status: 'rejected', reason };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_IN_FLIGHT, items.length) }, worker));
  return results;
}

// Places with a real name first, then the ones closest to the road
function better(a, b) {
  if (a.named !== b.named) return a.named ? -1 : 1;
  return a.off - b.off;
}

// Up to MAX_RESULTS places spread evenly along the searched road: the road is split into
// MAX_RESULTS equal stretches and each keeps its best place. Slots of empty stretches go to
// the next-best places from the other stretches. Sorted by mile.
function spreadAlong(places, length) {
  const size = length / MAX_RESULTS;
  const stretches = Array.from({ length: MAX_RESULTS }, () => []);
  places.forEach((p) => {
    const k = size > 0 ? Math.min(MAX_RESULTS - 1, Math.floor(p.mile / size)) : 0;
    stretches[k].push(p);
  });
  const picked = [];
  const rest = [];
  stretches.forEach((list) => {
    list.sort(better);
    if (list.length) picked.push(list[0]);
    rest.push(...list.slice(1));
  });
  rest.sort(better);
  picked.push(...rest.slice(0, MAX_RESULTS - picked.length));
  return picked.sort((a, b) => a.mile - b.mile);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  const problem = invalid(body);
  if (problem) return res.status(400).json({ error: problem });

  const key = process.env.GEOAPIFY_KEY;
  if (!key) return res.status(502).json({ error: 'places_unavailable' });

  const pts = body.points;
  const results = await throttled(pts, (p) => placesNear(CATEGORIES[body.category], p, key));
  if (results.every((r) => r.status === 'rejected')) return res.status(502).json({ error: 'places_unavailable' });

  const seen = new Set();
  const places = [];
  results.forEach((r) => {
    if (r.status !== 'fulfilled') return;
    r.value.forEach((f) => {
      const props = (f && f.properties) || {};
      const id = props.place_id;
      if (!id || seen.has(id)) return;
      const lat = isNum(props.lat) ? props.lat : f.geometry && f.geometry.coordinates && f.geometry.coordinates[1];
      const lon = isNum(props.lon) ? props.lon : f.geometry && f.geometry.coordinates && f.geometry.coordinates[0];
      if (!isNum(lat) || !isNum(lon)) return;
      seen.add(id);

      let near = pts[0];
      let best = Infinity;
      pts.forEach((p) => {
        const d = milesBetween({ lat, lon }, p);
        if (d < best) { best = d; near = p; }
      });

      const raw = (props.datasource && props.datasource.raw) || {};
      const name = props.name || 'Unnamed ' + body.category;
      const brand = props.brand || raw.brand || '';
      places.push({ name, brand: brand && brand !== name ? brand : '', lat, lon, mile: near.mile, named: Boolean(props.name), off: best });
    });
  });

  const picked = spreadAlong(places, pts[pts.length - 1].mile);
  return res.status(200).json({ places: picked.map(({ name, brand, lat, lon, mile }) => ({ name, brand, lat, lon, mile })) });
}
