// OSRM: drive times, distances and road shapes, and the miles and duration labels

import { splitShape } from './plan.js';

var OSRM_URL = 'https://router.project-osrm.org/route/v1/driving/';
var TABLE_URL = 'https://router.project-osrm.org/table/v1/driving/';

export function miles(m) { return Math.round(m / 1609.34) + ' mi'; }

export function duration(s) {
  var min = Math.round(s / 60), h = Math.floor(min / 60), r = min % 60;
  if (!h) return r + ' min';
  return h + ' h ' + r + ' m';
}

// OSRM wants longitude first: lon,lat;lon,lat;...
function coords(list) {
  return list.map(function (s) { return s.lon + ',' + s.lat; }).join(';');
}

// Legs (each with its piece of the road as [lon, lat] coordinates) and the total for the given stops.
// Throws on a failed request.
export async function getRoute(list) {
  var response;
  try {
    response = await fetch(OSRM_URL + coords(list) + '?overview=full&geometries=geojson');
  } catch (e) {
    throw new Error('OSRM unreachable');
  }
  if (!response.ok) throw new Error('OSRM HTTP ' + response.status);
  var data = await response.json();
  if (data.code !== 'Ok') throw new Error('OSRM code ' + data.code);
  var r = data.routes[0];
  var shapes = splitShape(r.geometry.coordinates, data.waypoints.map(function (w) { return w.location; }));
  return {
    legs: r.legs.map(function (l, i) { return { distance: l.distance, duration: l.duration, shape: shapes[i] }; }),
    total: { distance: r.distance, duration: r.duration }
  };
}

// Drive times (s) between every pair of the given places: durations[from][to], null when there is no road.
// Throws on a failed request.
export async function getTable(list) {
  var response;
  try {
    response = await fetch(TABLE_URL + coords(list) + '?annotations=duration');
  } catch (e) {
    throw new Error('OSRM unreachable');
  }
  if (!response.ok) throw new Error('OSRM HTTP ' + response.status);
  var data = await response.json();
  if (data.code !== 'Ok') throw new Error('OSRM code ' + data.code);
  return data.durations;
}

// The road between two stops as [lon, lat] coordinates. Throws on a failed request.
export async function getShape(a, b) {
  var response;
  try {
    response = await fetch(OSRM_URL + a.lon + ',' + a.lat + ';' + b.lon + ',' + b.lat + '?overview=full&geometries=geojson');
  } catch (e) {
    throw new Error('OSRM unreachable');
  }
  if (!response.ok) throw new Error('OSRM HTTP ' + response.status);
  var data = await response.json();
  if (data.code !== 'Ok') throw new Error('OSRM code ' + data.code);
  return data.routes[0].geometry.coordinates;
}
