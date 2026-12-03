// Find along the road (OSRM leg shape + /api/places), and the add-stop card that holds it

import { el, typePills } from './ui.js';
import { milesBetween } from './plan.js';
import { getShape } from './route.js';
import { townSearch } from './search.js';

var CATEGORIES = [
  { id: 'gas', label: 'Gas' },
  { id: 'food', label: 'Food' },
  { id: 'coffee', label: 'Coffee' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'sights', label: 'Sights' },
  { id: 'camping', label: 'Camping' },
  { id: 'grocery', label: 'Grocery' }
];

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
var SEARCH_MILES = 150;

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
async function legShape(a, b) {
  return samplePoints(firstMiles(await getShape(a, b), SEARCH_MILES));
}

// Places of one category near the sampled points, in the order you reach them (at most 15). Throws on failure.
async function findPlaces(cat, pts) {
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

// The note card that opens in leg i's gap. onAdd gets the new stop list; onCancel closes the card.
export function addCard(stops, legs, i, onAdd, onCancel) {
  var box = el('div', 'addcard');
  box.appendChild(el('h4', null, 'Add a stop between ' + stops[i].name + ' and ' + stops[i + 1].name));

  // Tabs: Search a town / Find along this leg
  var tabs = el('div', 'tabs');
  tabs.setAttribute('role', 'tablist');
  var townTab = el('button', 'tab', 'Search a town');
  var alongTab = el('button', 'tab', 'Find along the road');
  [townTab, alongTab].forEach(function (t) {
    t.type = 'button';
    t.setAttribute('role', 'tab');
    tabs.appendChild(t);
  });
  box.appendChild(tabs);

  // Tab 1: town search, unchanged
  var townPane = el('div', 'pane');
  var lab = el('label', null, 'Town or place');
  lab.htmlFor = 'addq';
  townPane.appendChild(lab);
  var input = el('input');
  input.id = 'addq';
  input.autocomplete = 'off';
  townPane.appendChild(input);
  var list = el('div', 'results');
  list.setAttribute('aria-live', 'polite');
  townPane.appendChild(list);
  var err = el('p', 'err');
  err.hidden = true;
  townPane.appendChild(err);

  var town = townSearch(input, list, err);

  var choice = { type: 'stay' };
  townPane.appendChild(typePills(choice, function () {}));
  box.appendChild(townPane);

  // Tab 2: find along this leg
  var alongPane = el('div', 'pane');
  alongPane.hidden = true;
  var cats = el('div', 'chips');
  cats.setAttribute('role', 'group');
  cats.setAttribute('aria-label', 'Category');
  alongPane.appendChild(cats);
  var legMiles = Math.round(legs[i].distance / 1609.34);
  var longRoad = legMiles > SEARCH_MILES;
  if (longRoad) alongPane.appendChild(el('p', 'hint', 'Searching the first ' + SEARCH_MILES + ' miles of the road.'));
  var status = el('div', 'status');
  status.setAttribute('aria-live', 'polite');
  alongPane.appendChild(status);
  var places = el('div', 'places');
  alongPane.appendChild(places);
  var placeChoice = { type: 'quick' };
  alongPane.appendChild(typePills(placeChoice, function () {}));
  box.appendChild(alongPane);

  var shape = null;      // the leg's sampled points, fetched once per open card
  var started = false;   // the shape fetch starts the first time the tab opens
  var picked = null;     // { name, region, lat, lon } of the picked place

  function setBusy(on) {
    cats.querySelectorAll('.chip').forEach(function (c) { c.disabled = on; });
  }

  // Fetches the shape if needed, then (when a category is given) the places. Shows every state in the card.
  async function look(cat) {
    setBusy(true);
    picked = null;
    places.replaceChildren();
    status.replaceChildren(el('p', 'hint', 'Looking along the road…'), el('div', 'dashline'));
    try {
      if (!shape) shape = await legShape(stops[i], stops[i + 1]);
      if (!cat) { status.replaceChildren(); return; }
      var found = await findPlaces(cat, shape);
      status.replaceChildren(); // keep "Looking along the road…" up until the places are back
      if (!found.length) {
        status.replaceChildren(el('p', 'hint', 'No ' + cat.label.toLowerCase() + ' near the road' + (longRoad ? ' in the first ' + SEARCH_MILES + ' miles.' : '.')));
        return;
      }
      drawPlaces(found, cat);
    } catch (e) {
      var again = el('button', 'btn-ghost', 'Try again');
      again.type = 'button';
      again.addEventListener('click', function () { look(cat); });
      var line = el('div', 'addrow');
      line.appendChild(el('p', 'err', 'Couldn’t reach the places service. Try again in a moment.'));
      line.appendChild(again);
      status.replaceChildren(line);
    } finally {
      setBusy(false);
    }
  }

  function drawPlaces(found, cat) {
    found.forEach(function (p) {
      var b = el('button', 'place', p.name);
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      b.appendChild(el('span', null, (p.brand ? p.brand + ' · ' : '') + 'mile ' + Math.round(p.mile) + ' of ' + legMiles));
      b.addEventListener('click', function () {
        picked = { name: p.name, region: cat.label, lat: p.lat, lon: p.lon };
        places.querySelectorAll('.place').forEach(function (r) { r.setAttribute('aria-pressed', String(r === b)); });
        placeErr.hidden = true;
      });
      places.appendChild(b);
    });
  }

  CATEGORIES.forEach(function (cat) {
    var c = el('button', 'chip', cat.label);
    c.type = 'button';
    c.setAttribute('aria-pressed', 'false');
    c.addEventListener('click', function () {
      cats.querySelectorAll('.chip').forEach(function (b) { b.setAttribute('aria-pressed', String(b === c)); });
      look(cat);
    });
    cats.appendChild(c);
  });

  function showTab(along) {
    townTab.setAttribute('aria-selected', String(!along));
    alongTab.setAttribute('aria-selected', String(along));
    townPane.hidden = along;
    alongPane.hidden = !along;
    placeErr.hidden = true;
    if (along && !started) { started = true; look(null); }
  }
  townTab.addEventListener('click', function () { showTab(false); });
  alongTab.addEventListener('click', function () { showTab(true); });

  var row = el('div', 'addrow');
  var ok = el('button', 'btn-solid', 'Add stop');
  ok.type = 'button';
  ok.addEventListener('click', function () {
    var next = stops.slice();
    if (!alongPane.hidden) {
      if (!picked) { placeErr.hidden = false; return; }
      next.splice(i + 1, 0, Object.assign({}, picked, { type: placeChoice.type, minutes: null, leaveOn: null }));
    } else {
      if (!town.picked) { town.invalid('Pick a town from the list first.'); return; }
      next.splice(i + 1, 0, Object.assign({}, town.picked, { type: choice.type, minutes: null, leaveOn: null }));
    }
    onAdd(next);
  });
  var no = el('button', 'btn-ghost', 'Cancel');
  no.type = 'button';
  no.addEventListener('click', onCancel);
  row.appendChild(ok);
  row.appendChild(no);
  box.appendChild(row);
  var placeErr = el('p', 'err', 'Pick a place from the list first.');
  placeErr.hidden = true;
  box.appendChild(placeErr);

  showTab(false);
  return box;
}
