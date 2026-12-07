// The add-stop card that opens in a leg's gap: Search a place, or Find along the road

import { el, typePills } from './ui.js';
import { placeSearch } from './search.js';
import { CATEGORIES, SEARCH_MILES, legShape, findPlaces } from './along.js';

// The note card that opens in leg i's gap. onAdd gets the new stop list; onCancel closes the card.
export function addCard(stops, legs, i, onAdd, onCancel) {
  var box = el('div', 'addcard');
  box.appendChild(el('h4', null, 'Add a stop between ' + stops[i].name + ' and ' + stops[i + 1].name));

  // Tabs: Search a place / Find along this leg
  var tabs = el('div', 'tabs');
  tabs.setAttribute('role', 'tablist');
  var searchTab = el('button', 'tab', 'Search a place');
  var alongTab = el('button', 'tab', 'Find along the road');
  [searchTab, alongTab].forEach(function (t) {
    t.type = 'button';
    t.setAttribute('role', 'tab');
    tabs.appendChild(t);
  });
  box.appendChild(tabs);

  // Tab 1: place search, ranked near the middle of the leg
  var searchPane = el('div', 'pane');
  var lab = el('label', null, 'Place or address');
  lab.htmlFor = 'addq';
  searchPane.appendChild(lab);
  var input = el('input');
  input.id = 'addq';
  input.autocomplete = 'off';
  searchPane.appendChild(input);
  var list = el('div', 'results');
  list.setAttribute('aria-live', 'polite');
  searchPane.appendChild(list);
  var err = el('p', 'err');
  err.hidden = true;
  searchPane.appendChild(err);

  var search = placeSearch(input, list, err, function () {
    return { lat: (stops[i].lat + stops[i + 1].lat) / 2, lon: (stops[i].lon + stops[i + 1].lon) / 2 };
  });

  var choice = { type: 'stay' };
  searchPane.appendChild(typePills(choice, function () {}));
  box.appendChild(searchPane);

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
  var picked = null;     // { name, label, lat, lon } of the picked place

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
        picked = { name: p.name, label: cat.label, lat: p.lat, lon: p.lon };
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
    searchTab.setAttribute('aria-selected', String(!along));
    alongTab.setAttribute('aria-selected', String(along));
    searchPane.hidden = along;
    alongPane.hidden = !along;
    placeErr.hidden = true;
    if (along && !started) { started = true; look(null); }
  }
  searchTab.addEventListener('click', function () { showTab(false); });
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
      if (!search.picked) { search.invalid('Pick a place from the list first.'); return; }
      next.splice(i + 1, 0, Object.assign({}, search.picked, { type: choice.type, minutes: null, leaveOn: null }));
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
