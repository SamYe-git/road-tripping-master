// OSRM: drive times, distances and road shapes

var OSRM_URL = 'https://router.project-osrm.org/route/v1/driving/';

// OSRM wants longitude first: lon,lat;lon,lat;...
function routeUrl(list) {
  return OSRM_URL + list.map(function (s) { return s.lon + ',' + s.lat; }).join(';') + '?overview=false';
}

// Legs and total for the given stops. Throws on a failed request.
export async function getRoute(list) {
  var response = await fetch(routeUrl(list));
  if (!response.ok) throw new Error('OSRM HTTP ' + response.status);
  var data = await response.json();
  if (data.code !== 'Ok') throw new Error('OSRM code ' + data.code);
  var r = data.routes[0];
  return {
    legs: r.legs.map(function (l) { return { distance: l.distance, duration: l.duration }; }),
    total: { distance: r.distance, duration: r.duration }
  };
}

// The road between two stops as [lon, lat] coordinates. Throws on a failed request.
export async function getShape(a, b) {
  var response = await fetch(OSRM_URL + a.lon + ',' + a.lat + ';' + b.lon + ',' + b.lat + '?overview=full&geometries=geojson');
  if (!response.ok) throw new Error('OSRM HTTP ' + response.status);
  var data = await response.json();
  if (data.code !== 'Ok') throw new Error('OSRM code ' + data.code);
  return data.routes[0].geometry.coordinates;
}
