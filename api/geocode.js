// Place search and reverse lookup with Geoapify: the fallback when Photon fails or takes too long.
// Proxies Geoapify Geocoding so the key (GEOAPIFY_KEY) stays in Vercel.
//   GET ?q=…[&lat=…&lon=…]  → { places: [{ name, label, lat, lon }] }, up to 5, ranked near lat/lon when given
//   GET ?lat=…&lon=…        → { place: { name, label, lat, lon } or null }, the place at that point
//   GET ?lat=…&lon=…&by=address  the same, named by its street first ("40 William Street"), for Use my location

const GEOAPIFY_URL = 'https://api.geoapify.com/v1/geocode/';
const LIMIT = 5;
const TIMEOUT_MS = 6000;
const COORD = /^-?\d{1,3}(\.\d{1,4})?$/; // at most 4 decimals (about 11 m)

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);

// A coordinate from the query string, or null when it isn't a number in -max..max with at most 4 decimals
function coord(raw, max) {
  if (typeof raw !== 'string' || !COORD.test(raw)) return null;
  const n = Number(raw);
  return Math.abs(n) <= max ? n : null;
}

// "TX" for a US state, otherwise the full state, or the country when there is no state
function regionOf(r) {
  if (r.country_code === 'us' && r.state_code) return r.state_code.toUpperCase();
  return r.state || r.country || '';
}

// A Geoapify result as a stop: { name, label: "city, ST", lat, lon }. byAddress names it by its street first.
function placeOf(r, byAddress) {
  const street = [r.housenumber, r.street].filter(Boolean).join(' ');
  const town = r.result_type === 'city' ? r.city || r.name : r.city;
  return {
    name: (byAddress && street) || r.name || street || r.city || r.state || r.country || 'Unnamed place',
    label: [town, regionOf(r)].filter(Boolean).join(', '),
    lat: r.lat,
    lon: r.lon
  };
}

// Geoapify's results for one request, keeping only those with a position. Throws on any failure.
async function geocode(path, params, key, byAddress) {
  const url = GEOAPIFY_URL + path + '?' + params + '&lang=en&format=json&apiKey=' + encodeURIComponent(key);
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new Error('Geoapify unreachable');
  }
  if (!response.ok) throw new Error('Geoapify HTTP ' + response.status);
  const data = await response.json();
  if (!data || !Array.isArray(data.results)) throw new Error('Geoapify sent no results list');
  return data.results.filter((r) => r && isNum(r.lat) && isNum(r.lon)).map((r) => placeOf(r, byAddress));
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Use GET.' });
  }

  const { q, lat: latRaw, lon: lonRaw, by } = req.query;
  const hasQ = q !== undefined;
  const hasPoint = latRaw !== undefined || lonRaw !== undefined;
  if (!hasQ && !hasPoint) return res.status(400).json({ error: 'Send q, or lat and lon.' });

  const text = typeof q === 'string' ? q.trim() : '';
  if (hasQ && (text.length < 2 || text.length > 200)) return res.status(400).json({ error: 'q must be 2 to 200 characters.' });

  if (by !== undefined && (by !== 'address' || hasQ)) return res.status(400).json({ error: 'by=address only goes with lat and lon, without q.' });

  const lat = coord(latRaw, 90);
  const lon = coord(lonRaw, 180);
  if (hasPoint && (lat === null || lon === null)) {
    return res.status(400).json({ error: 'lat (-90 to 90) and lon (-180 to 180) must both be numbers with at most 4 decimals.' });
  }

  const key = process.env.GEOAPIFY_KEY;
  if (!key) return res.status(502).json({ error: 'geocode_unavailable' });

  try {
    if (hasQ) {
      const bias = hasPoint ? '&bias=' + encodeURIComponent('proximity:' + lon + ',' + lat) : '';
      const places = await geocode('autocomplete', 'text=' + encodeURIComponent(text) + '&limit=' + LIMIT + bias, key);
      return res.status(200).json({ places });
    }
    const found = await geocode('reverse', 'lat=' + lat + '&lon=' + lon + '&limit=1', key, by === 'address');
    return res.status(200).json({ place: found[0] || null });
  } catch {
    return res.status(502).json({ error: 'geocode_unavailable' });
  }
}
