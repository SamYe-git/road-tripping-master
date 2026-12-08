// The Leaflet map: tiles, the route line per day, numbered pins, Search any place, click to add, and the phone's Map / List toggle.
// Leaflet's script is loaded here, from a pinned CDN with its integrity hash (its CSS is linked in index.html).

import { el, icon, warnBox } from './ui.js';
import { placeSearch, placeAtPoint } from './search.js';

var LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
var LEAFLET_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';

// Stamen Watercolor and a light labels layer from Stadia Maps (no key: the domain is registered with Stadia),
// OpenStreetMap's standard tiles when Stadia fails
var STADIA_URL = 'https://tiles.stadiamaps.com/tiles/';
var STADIA_ATTR = '&copy; <a href="https://stadiamaps.com/" target="_blank" rel="noopener">Stadia Maps</a> ' +
  '&copy; <a href="https://stamen.com/" target="_blank" rel="noopener">Stamen Design</a> ' +
  '&copy; <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> ' +
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
var OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
var OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
var TILE_FAILS = 4;        // this many tile errors with no tile loading in between: move on to the next tiles

var LOAD_ERR = 'Couldn’t load the map. Check your connection.';
var DRIVE_ERR = 'Couldn’t get drive times. Check your connection.';

var US = [[24.4, -124.8], [49.4, -66.9]];  // the lower 48: the empty map
var PAD_TL = [24, 72];     // fit padding [x, y]: room for the search box on top
var PAD_BR = [24, 24];
var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

var L = null;              // Leaflet, once loaded
var map = null;
var opts = null;           // { near, add, select } from setupMap
var stateEl = null;        // the error box over the map
var tiles = [];
var fails = 0;
var routeLayer = null, pinLayer = null, markers = [];
var lines = [];            // per day: { color (1 to 7), coords: [lat, lon] points }
var stops = [];            // the stops the pins show
var pinColors = [];        // per stop: its day color, 1 to 7
var selected = -1;         // the selected pin, -1 for none
var auto = false;          // true while the map moves by itself (fit, pan to a pin)
var userMoved = false;     // the user panned or zoomed since the last fit
var needFit = false;       // a fit waits until the map has a size (hidden on a phone)
var popup = null;
var popSeq = 0;            // only the newest popover may show its lookup
var popWasOpen = false;

// Builds the map area. o.near() gives the point to rank searches around (or null);
// o.add(place) adds a picked place to the trip and rejects when drive times can't be had;
// o.select(i) highlights stop i's row when its pin is clicked.
export function setupMap(o) {
  opts = o;
  var area = document.getElementById('mapArea');
  var holder = el('div', 'map');
  stateEl = el('div', 'map-state');
  stateEl.hidden = true;
  area.appendChild(holder);
  area.appendChild(searchBox());
  area.appendChild(stateEl);
  phoneToggle();
  start(holder);
}

async function start(holder) {
  try {
    L = await loadLeaflet();
  } catch (e) {
    showState(function () { start(holder); });
    return;
  }
  createMap(holder);
}

function loadLeaflet() {
  return new Promise(function (ok, fail) {
    if (window.L) { ok(window.L); return; }
    var s = document.createElement('script');
    s.src = LEAFLET_JS;
    s.integrity = LEAFLET_SRI;
    s.crossOrigin = 'anonymous';
    s.onload = function () { ok(window.L); };
    s.onerror = function () { s.remove(); fail(new Error('Leaflet didn’t load')); };
    document.head.appendChild(s);
  });
}

function showState(retry) {
  stateEl.replaceChildren(warnBox(LOAD_ERR, function () { stateEl.hidden = true; retry(); }));
  stateEl.hidden = false;
}

function createMap(holder) {
  map = L.map(holder, {
    zoomControl: false,
    trackResize: false,    // the ResizeObserver below covers window resizes and hidden → shown
    zoomAnimation: !still,
    fadeAnimation: !still,
    markerZoomAnimation: !still,
    inertia: !still,
    minZoom: 3,
    maxZoom: 18
  });
  map.on('movestart zoomstart', function () { if (!auto) userMoved = true; });
  map.on('moveend', function () { auto = false; });
  moveMap(function () { map.setView([39.5, -98.35], 4, { animate: false }); });
  L.control.zoom({ position: 'topleft' }).addTo(map);
  routeLayer = L.layerGroup().addTo(map);
  pinLayer = L.layerGroup().addTo(map);

  map.on('preclick', function () { popWasOpen = !!popup && map.hasLayer(popup); });
  map.on('click', function (e) { if (!popWasOpen) openPopover(e.latlng); }); // a click while it's open only closes it
  map.on('popupclose', function () { popSeq++; });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && popup && map.hasLayer(popup)) map.closePopup();
  });
  document.addEventListener('pointerdown', function (e) {
    if (popup && map.hasLayer(popup) && !holder.contains(e.target)) map.closePopup();
  });

  useTiles('watercolor');
  new ResizeObserver(resized).observe(holder);
  paintRoute();
  paintPins();
  fit();
}

function useTiles(kind) {
  tiles.forEach(function (t) { map.removeLayer(t); });
  fails = 0;
  tiles = kind === 'watercolor' ? [
    L.tileLayer(STADIA_URL + 'stamen_watercolor/{z}/{x}/{y}.jpg', { maxNativeZoom: 16, maxZoom: 18, attribution: STADIA_ATTR }),
    L.tileLayer(STADIA_URL + 'stamen_toner_labels/{z}/{x}/{y}.png', { maxZoom: 18, opacity: 0.6 })
  ] : [
    L.tileLayer(OSM_URL, { maxZoom: 18, attribution: OSM_ATTR })
  ];
  var base = tiles[0];
  base.on('tileload', function () { fails = 0; });
  base.on('tileerror', function () {
    if (tiles[0] !== base || ++fails < TILE_FAILS) return;
    if (kind === 'watercolor') useTiles('osm');
    else showState(function () { useTiles('watercolor'); });
  });
  tiles.forEach(function (t) { t.addTo(map); });
}

function hasSize() {
  var c = map.getContainer();
  return c.clientWidth > 0 && c.clientHeight > 0;
}

function resized() {
  if (!hasSize()) return;
  map.invalidateSize({ pan: false });
  if (needFit) fit();
}

// Moves the map without counting it as the user's move
function moveMap(fn) {
  auto = true;
  fn();
}

// Fits the route (or the pins, or the lower 48 when empty), waiting for a size when the map is hidden
function fit() {
  if (!map || !hasSize()) { needFit = true; return; }
  needFit = false;
  var all = [].concat.apply([], lines.map(function (l) { return l.coords; }));
  if (!all.length) all = stops.length ? stops.map(function (s) { return [s.lat, s.lon]; }) : US;
  fitTo(all);
  userMoved = false;
}

function fitTo(points) {
  moveMap(function () {
    map.fitBounds(L.latLngBounds(points), { paddingTopLeft: PAD_TL, paddingBottomRight: PAD_BR, maxZoom: 14, animate: !still });
  });
}

// ---------- Route and pins (called by the planner) ----------

// Draws the route as one line per day: days is [{ color (1 to 7), coords: [lon, lat] points from OSRM }].
// Doesn't move the map: fitRoute does.
export function drawRoute(days) {
  lines = days.map(function (d) {
    return { color: d.color, coords: d.coords.map(function (c) { return [c[1], c[0]]; }) };
  });
  if (map) paintRoute();
}

// Fits the route after it changed. fresh (a new trip) always fits it; otherwise it refits only when
// the user hasn't panned or zoomed since the last fit.
export function fitRoute(fresh) {
  if (fresh || !userMoved) fit();
}

// Fits the map to day k's line (its card's header was clicked). Nothing when the map is hidden (phone).
export function fitDay(k) {
  if (!map || !hasSize() || !lines[k] || !lines[k].coords.length) return;
  fitTo(lines[k].coords);
  userMoved = true;          // a later route change keeps this view
}

// Draws a pin per stop in its day's color (colors[i], 1 to 7); sel is the selected stop, -1 for none
export function drawPins(list, sel, colors) {
  stops = list;
  pinColors = colors || [];
  selected = sel;
  if (map) paintPins();
}

// Selects stop i's pin and pans the map to it (a row was clicked)
export function selectPin(i) {
  selected = i;
  if (!map || !markers[i]) return;
  markSelected();
  if (hasSize()) moveMap(function () { map.panTo(markers[i].getLatLng(), { animate: !still }); });
}

// Empties the map for a new trip
export function clearMap() {
  if (map) map.closePopup();
  drawPins([], -1);
  drawRoute([]);
  fit();
}

// Every casing first, then the day lines, so no casing covers the day before it
function paintRoute() {
  routeLayer.clearLayers();
  lines.forEach(function (l) {
    // a 2px snow casing on each side of the 5px line
    L.polyline(l.coords, { className: 'route-casing', weight: 9, interactive: false }).addTo(routeLayer);
  });
  lines.forEach(function (l) {
    L.polyline(l.coords, { className: 'route-line dc' + l.color, weight: 5, interactive: false }).addTo(routeLayer);
  });
}

function paintPins() {
  pinLayer.clearLayers();
  markers = stops.map(function (s, i) {
    var stay = i > 0 && i < stops.length - 1 && s.type === 'stay';
    var pin = el('span', (stay ? 'pin stay' : 'pin') + ' dc' + (pinColors[i] || 1));
    if (stay) pin.appendChild(icon('bed', 16));
    else pin.textContent = String(i + 1);
    // A 44px tap target around the 28px circle
    var m = L.marker([s.lat, s.lon], {
      icon: L.divIcon({ html: pin, className: 'pin-box', iconSize: [44, 44] }),
      title: s.name,
      riseOnHover: true
    }).addTo(pinLayer);
    m.getElement().setAttribute('aria-label', 'Stop ' + (i + 1) + ': ' + s.name + (stay ? ', overnight stay' : ''));
    m.on('click', function () { pickPin(i); });
    m.on('keydown', function (e) {
      var k = e.originalEvent.key;
      if (k !== 'Enter' && k !== ' ') return;
      e.originalEvent.preventDefault();
      pickPin(i);
    });
    return m;
  });
  markSelected();
}

function pickPin(i) {
  selected = i;
  markSelected();
  opts.select(i);
}

function markSelected() {
  markers.forEach(function (m, k) {
    m.getElement().querySelector('.pin').classList.toggle('selected', k === selected);
    m.setZIndexOffset(k === selected ? 1000 : 0);
  });
}

// ---------- Search any place ----------

function searchBox() {
  var box = el('div', 'map-search');
  var wrap = el('div', 'input-wrap search-wrap');
  wrap.appendChild(icon('search'));
  var input = el('input');
  input.id = 'mapq';
  input.autocomplete = 'off';
  input.placeholder = 'Search any place…';
  input.setAttribute('aria-label', 'Search any place');
  wrap.appendChild(input);
  var list = el('div', 'results');
  list.setAttribute('aria-live', 'polite');
  var err = el('p', 'err');
  err.hidden = true;
  var status = el('div', 'status');
  status.setAttribute('aria-live', 'polite');
  box.appendChild(wrap);
  box.appendChild(list);
  box.appendChild(err);
  box.appendChild(status);

  async function add(place) {
    status.replaceChildren();
    try {
      await opts.add(place);
      search.set(null);
    } catch (e) {
      status.replaceChildren(warnBox(DRIVE_ERR, function () { add(place); }));
    }
  }
  var search = placeSearch(input, list, err, opts.near, add);
  input.addEventListener('input', function () { status.replaceChildren(); });
  return box;
}

// ---------- Click to add ----------

function openPopover(latlng) {
  var body = el('div', 'pop');
  body.appendChild(el('p', 'hint', 'Searching…'));
  popup = L.popup({ className: 'map-pop', autoPan: false, minWidth: 200, maxWidth: 260 })
    .setLatLng(latlng)
    .setContent(body)
    .openOn(map);
  var mine = ++popSeq;
  keepInView();
  lookUp(latlng.wrap(), body, mine);
}

async function lookUp(at, body, mine) {
  var place;
  try {
    place = await placeAtPoint(at.lat, at.lng);
  } catch (e) {
    if (mine !== popSeq) return;
    body.replaceChildren(warnBox('Search isn’t working right now. Try again.'));
    refresh();
    return;
  }
  if (mine !== popSeq) return;
  if (!place) body.replaceChildren(el('p', 'hint', 'No place found here.'));
  else showPlace(body, place, mine);
  refresh();
}

// The place name, "city, ST" and Add stop
function showPlace(body, place, mine) {
  body.replaceChildren(el('h4', null, place.name));
  if (place.label) body.appendChild(el('p', 'where', place.label));
  var add = el('button', 'btn-primary', 'Add stop');
  add.type = 'button';
  var status = el('div', 'status');
  body.appendChild(add);
  body.appendChild(status);
  async function go() {
    add.disabled = true;
    status.replaceChildren();
    try {
      await opts.add(place);
      if (mine === popSeq) map.closePopup();
    } catch (e) {
      if (mine !== popSeq) return;
      status.replaceChildren(warnBox(DRIVE_ERR, go));
      refresh();
    } finally {
      add.disabled = false;
    }
  }
  add.addEventListener('click', go);
}

// The popover changed size: lay it out again and keep it on screen
function refresh() {
  popup.update();
  keepInView();
}

// Pans just enough to show the whole popover below the search box (instantly with reduced motion)
function keepInView() {
  if (!popup || !map.hasLayer(popup)) return;
  var p = popup.getElement().getBoundingClientRect();
  var m = map.getContainer().getBoundingClientRect();
  var dx = Math.min(0, p.left - m.left - PAD_TL[0]) + Math.max(0, p.right - m.right + PAD_BR[0]);
  var dy = Math.min(0, p.top - m.top - PAD_TL[1]) + Math.max(0, p.bottom - m.bottom + PAD_BR[1]);
  if (dx || dy) moveMap(function () { map.panBy([dx, dy], { animate: !still }); });
}

// ---------- Phone: Map / List ----------

function phoneToggle() {
  var plan = document.getElementById('plan');
  var btn = document.getElementById('mapToggle');
  btn.addEventListener('click', function () {
    var on = plan.classList.toggle('show-map');
    btn.textContent = on ? 'List' : 'Map';
    if (!on && selected > -1) opts.select(selected); // back on the list: scroll to the selected stop
  });
}
