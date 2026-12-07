// Place search with Photon: towns, addresses, businesses, parks, trailheads.
// Also "Use my location": one reading of the browser's location, sent only to Photon's reverse lookup.

import { el } from './ui.js';

var PHOTON_URL = 'https://photon.komoot.io';

var US_STATES = {
  'Alabama': 'AL', 'Alaska': 'AK', 'Arizona': 'AZ', 'Arkansas': 'AR', 'California': 'CA', 'Colorado': 'CO',
  'Connecticut': 'CT', 'Delaware': 'DE', 'District of Columbia': 'DC', 'Washington, D.C.': 'DC', 'Florida': 'FL', 'Georgia': 'GA',
  'Hawaii': 'HI', 'Idaho': 'ID', 'Illinois': 'IL', 'Indiana': 'IN', 'Iowa': 'IA', 'Kansas': 'KS', 'Kentucky': 'KY',
  'Louisiana': 'LA', 'Maine': 'ME', 'Maryland': 'MD', 'Massachusetts': 'MA', 'Michigan': 'MI', 'Minnesota': 'MN',
  'Mississippi': 'MS', 'Missouri': 'MO', 'Montana': 'MT', 'Nebraska': 'NE', 'Nevada': 'NV', 'New Hampshire': 'NH',
  'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', 'Ohio': 'OH',
  'Oklahoma': 'OK', 'Oregon': 'OR', 'Pennsylvania': 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC',
  'South Dakota': 'SD', 'Tennessee': 'TN', 'Texas': 'TX', 'Utah': 'UT', 'Vermont': 'VT', 'Virginia': 'VA',
  'Washington': 'WA', 'West Virginia': 'WV', 'Wisconsin': 'WI', 'Wyoming': 'WY'
};

// "VT" for a US state, otherwise the full state, or the country when there is no state
function regionOf(p) {
  if (p.countrycode === 'US' && US_STATES[p.state]) return US_STATES[p.state];
  return p.state || p.country || '';
}

function streetOf(p) {
  return [p.housenumber, p.street].filter(Boolean).join(' ');
}

// "city, ST" ("Austin, TX" for the town itself). withStreet adds the street in front: "street, city, ST".
function lineOf(p, withStreet) {
  if (p.type === 'city') return [p.name, regionOf(p)].filter(Boolean).join(', ');
  var street = withStreet && p.name ? streetOf(p) : ''; // a place without a name is already called by its street
  return [street, p.city, regionOf(p)].filter(Boolean).join(', ');
}

// A Photon feature as a stop: { name, label, lat, lon }. byAddress names it by its street first (Use my location).
function placeOf(f, byAddress) {
  var p = f.properties;
  var street = streetOf(p);
  return {
    name: (byAddress && street) || p.name || street || p.city || p.state || p.country || 'Unnamed place',
    label: lineOf(p, false),
    lat: f.geometry.coordinates[1],
    lon: f.geometry.coordinates[0]
  };
}

// Up to 5 places for q, ranked near the given point when there is one. Throws on a failed request.
// A bias scale of 0.5 (Photon's default is 0.2) lets a well-known place far away still beat a
// same-named street nearby: "Graceland" finds the one in Memphis, not Graceland Drive.
async function searchPlaces(q, near) {
  var url = PHOTON_URL + '/api/?limit=5&lang=en&q=' + encodeURIComponent(q);
  if (near) url += '&lat=' + near.lat + '&lon=' + near.lon + '&location_bias_scale=0.5';
  var response = await fetch(url);
  if (!response.ok) throw new Error('Photon HTTP ' + response.status);
  var data = await response.json();
  return data.features || [];
}

// The place at a point, or null when Photon knows nothing there. Throws on a failed request.
// The point is rounded to 4 decimals (about 11 m) before it is sent.
async function placeAt(lat, lon) {
  var response = await fetch(PHOTON_URL + '/reverse?limit=1&lang=en&lat=' + lat.toFixed(4) + '&lon=' + lon.toFixed(4));
  if (!response.ok) throw new Error('Photon HTTP ' + response.status);
  var data = await response.json();
  return (data.features || [])[0] || null;
}

// One reading of the browser's location. Rejects with the GeolocationPositionError.
function currentPosition() {
  return new Promise(function (ok, fail) {
    navigator.geolocation.getCurrentPosition(function (pos) {
      ok({ lat: pos.coords.latitude, lon: pos.coords.longitude });
    }, fail, { timeout: 15000, maximumAge: 300000 });
  });
}

// Wires an input, its match list and its error line to the place search.
// near() gives the picked stop (or leg middle) to rank results around, or null for no ranking.
// The device's location is never used here.
// Used by Start, Destination and the add-stop card.
export function placeSearch(input, list, err, near) {
  var field = { picked: null };
  var timer = null;
  var latest = 0; // only the newest search may draw its results

  function showErr(msg) {
    err.textContent = msg;
    err.hidden = false;
  }

  function clearErr() {
    err.hidden = true;
    err.textContent = '';
    input.removeAttribute('aria-invalid');
  }

  function drawPills(features) {
    list.replaceChildren();
    var seen = {};
    features.forEach(function (f) {
      var place = placeOf(f, false);
      var line = lineOf(f.properties, true);
      if (seen[place.name + '|' + line]) return; // Photon can return the same place twice
      seen[place.name + '|' + line] = true;
      var b = el('button', 'pick', place.name);
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      if (line) b.appendChild(el('span', null, line));
      b.addEventListener('click', function () {
        field.picked = place;
        input.value = place.name;
        list.replaceChildren(); // the pick is made: close the match list
        input.focus();          // the pill is gone, so keep focus on the field
        clearErr();
      });
      list.appendChild(b);
    });
  }

  async function run(q) {
    var mine = ++latest;
    try {
      var features = await searchPlaces(q, near());
      if (mine !== latest) return;
      if (!features.length) {
        list.replaceChildren(el('p', 'hint', 'No places found for ‘' + q + '’. Try a city or address.'));
        return;
      }
      drawPills(features);
    } catch (e) {
      if (mine !== latest) return;
      list.replaceChildren();
      showErr('Search isn’t working right now. Try again.');
    }
  }

  input.addEventListener('input', function () {
    field.picked = null; // typing again un-picks the place
    clearErr();
    clearTimeout(timer);
    latest++; // drop any search still in flight
    var q = input.value.trim();
    if (q.length < 3) { list.replaceChildren(); return; }
    timer = setTimeout(function () { run(q); }, 300);
  });

  field.invalid = function (msg) {
    input.setAttribute('aria-invalid', 'true');
    showErr(msg);
  };
  // Sets the picked place from outside (restoring a saved trip, Use my location), or clears the field with null
  field.set = function (p) {
    clearTimeout(timer);
    latest++; // a search still in flight must not redraw over the new value
    field.picked = p;
    input.value = p ? p.name : '';
    list.replaceChildren();
    clearErr();
  };
  // Use my location: replaces the pick with the place Photon finds where you are, with Photon's
  // coordinates for it. The device's reading goes only to Photon's reverse lookup and is dropped
  // when this ends. button (the crosshair) is disabled and its icon spins while it works.
  field.locate = async function (button) {
    clearErr();
    if (!navigator.geolocation) { showErr('This browser can’t share your location. Type a place instead.'); return; }
    var before = field.picked;
    field.picked = null;      // while reading, there is no Start to route from (Plan trip says so)
    clearTimeout(timer);
    list.replaceChildren();
    var mine = ++latest;      // typing, picking or restoring a trip meanwhile wins over this reading
    var label = button.getAttribute('aria-label');
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.setAttribute('aria-label', 'Finding your location…');
    var here = null;
    try {
      here = await currentPosition();
      if (mine !== latest) return;
      var f = await placeAt(here.lat, here.lon);
      if (mine !== latest) return;
      if (f) { field.set(placeOf(f, true)); return; }
      field.picked = before;  // nothing found: the field still shows the old place, so keep it
      showErr('Couldn’t find a place where you are. Type a place instead.');
    } catch (e) {
      if (mine !== latest) return;
      field.picked = before;
      if (here) showErr('Search isn’t working right now. Try again.');
      else if (e.code === 1) showErr('Location is off for this site. Type a place instead.');
      else showErr('Couldn’t find your location. Type a place instead.');
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.setAttribute('aria-label', label);
    }
  };
  return field;
}

export function placeField(id, near) {
  return placeSearch(document.getElementById(id), document.getElementById(id + 'Results'), document.getElementById(id + 'Err'), near);
}
