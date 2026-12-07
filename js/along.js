// Find along the road: the leg's road shape from OSRM, a point every 5 miles, places from /api/places

import { getShape } from './route.js';

export var CATEGORIES = [
  { id: 'gas', label: 'Gas' },
  { id: 'food', label: 'Food' },
  { id: 'coffee', label: 'Coffee' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'sights', label: 'Sights' },
  { id: 'camping', label: 'Camping' },
  { id: 'grocery', label: 'Grocery' }
];

// Miles between two [lon, lat] points
function milesBetween(a, b) {
  var rad = Math.PI / 180;
  var dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  var h = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.pow(Math.sin(dLon / 2), 2);
  return 2 * 3958.8 * Math.asin(Math.sqrt(h));
}

// A point every 5 miles along the line (at most 30), each with its mile from the start.
// Points sit exactly on their mile, between the line's coordinates, so long straight roads have no gaps.
function samplePoints(coords) {
  var total = 0;
  for (var k = 1; k < coords.length; k++) total += milesBetween(coords[k - 1], coords[k]);
  var step = Math.max(5, total / 28); // 29 points along the way + the end = 30 at most
  var pts = [{ lat: coords[0][1], lon: coords[0][0], mile: 0 }];
  var run = 0, next = step;
  for (var j = 1; j < coords.length; j++) {
    var a = coords[j - 1], b = coords[j], seg = milesBetween(a, b);
    while (seg > 0 && next < total && next <= run + seg) {
      var t = (next - run) / seg;
      pts.push({ lat: a[1] + t * (b[1] - a[1]), lon: a[0] + t * (b[0] - a[0]), mile: next });
      next += step;
    }
    run += seg;
  }
  var last = coords[coords.length - 1];
  if (total - pts[pts.length - 1].mile > 0.01) pts.push({ lat: last[1], lon: last[0], mile: total });
  return pts;
}

// Only the first 150 miles of a longer road are searched
export var SEARCH_MILES = 150;

// The line cut off at the given number of miles
function firstMiles(coords, max) {
  var out = [coords[0]], run = 0;
  for (var k = 1; k < coords.length && run < max; k++) {
    run += milesBetween(coords[k - 1], coords[k]);
    out.push(coords[k]);
  }
  return out;
}

// The road shape of one leg (its first 150 miles), from OSRM, as sampled points. Throws on a failed request.
export async function legShape(a, b) {
  return samplePoints(firstMiles(await getShape(a, b), SEARCH_MILES));
}

// Places of one category near the sampled points, in the order you reach them (at most 15). Throws on failure.
export async function findPlaces(cat, pts) {
  // Give up after 30 s and show the error
  var stop = new AbortController();
  var timer = setTimeout(function () { stop.abort(); }, 30000);
  var response;
  try {
    response = await fetch('/api/places', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: cat.id, points: pts }),
      signal: stop.signal
    });
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new Error('Places HTTP ' + response.status);
  var data = await response.json();
  return data.places || [];
}
