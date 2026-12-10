// The small static map on each My trips card: the Plan page's tile style (mapstyle.js, with its OSM fallback),
// the trip's saved stops as small pins and straight lines between them in the day colors (no OSRM calls).
// No zoom, dragging, scroll, touch or keyboard: a click goes to the card's link. Each map is made only when its
// card scrolls into view, and all are removed when My trips is left. Until a map shows, or when Leaflet or the
// tiles fail, the card keeps its SVG sketch.

import { el } from './ui.js';
import { loadLeaflet } from './map.js';
import { layersFor, savedStyle } from './mapstyle.js';
import { dayColor } from './days.js';

var TILE_FAILS = 3;        // this many tile errors with no tile loading in between: next tiles, then the sketch
var PAD = [14, 14];
var CREDIT = 'Map: © Stadia Maps, © OpenMapTiles, © OpenStreetMap (full credits on the Plan page)';

var observer = null;
var maps = [];             // the Leaflet maps on the page
var made = new WeakMap();  // holder → its stops, until its map is made

// The box at the top of a trip card for stops (at least 2): the SVG sketch now, a map once it's on screen
export function miniMap(stops, sketch) {
  var holder = el('div', 'trip-mini');
  holder.setAttribute('aria-hidden', 'true'); // the card's text says where the trip goes
  holder.appendChild(sketch);
  made.set(holder, stops);
  if (!observer) observer = new IntersectionObserver(onSeen, { rootMargin: '200px 0px' });
  observer.observe(holder);
  return holder;
}

// Removes every card map and stops watching (leaving My trips, or before it draws its list again)
export function clearMiniMaps() {
  if (observer) observer.disconnect();
  observer = null;
  maps.forEach(function (m) {
    var box = m.getContainer();
    m.remove();
    box.remove(); // the sketch under it shows again
  });
  maps = [];
}

function onSeen(entries) {
  entries.forEach(function (e) {
    if (!e.isIntersecting) return;
    observer.unobserve(e.target);
    var stops = made.get(e.target);
    made.delete(e.target);
    if (stops) show(e.target, stops, observer);
  });
}

async function show(holder, stops, mine) {
  var L;
  try {
    L = await loadLeaflet();
  } catch (e) {
    return; // the sketch stays
  }
  if (mine !== observer || !holder.isConnected) return;
  var box = el('div', 'mini-map');
  holder.appendChild(box);
  var map = L.map(box, {
    zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false,
    doubleClickZoom: false, boxZoom: false, keyboard: false,
    zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false
  });
  maps.push(map);
  map.createPane('base');
  var credit = el('span', 'mini-credit', '©');
  credit.title = CREDIT;
  box.appendChild(credit);
  draw(L, map, stops);
  map.fitBounds(L.latLngBounds(stops.map(function (s) { return [s.lat, s.lon]; })), { padding: PAD, maxZoom: 12, animate: false });
  tiles(L, map, box, savedStyle());
}

// A style's tiles; failing Stadia moves on to OSM, failing OSM removes the map so the sketch shows again
function tiles(L, map, box, kind) {
  var layers = layersFor(L, kind);
  var fails = 0;
  box.classList.toggle('tiles-clean', kind === 'clean');
  layers[0].on('tileload', function () { fails = 0; });
  layers[0].on('tileerror', function () {
    if (++fails !== TILE_FAILS) return;
    layers.forEach(function (t) { map.removeLayer(t); });
    if (kind !== 'osm') {
      tiles(L, map, box, 'osm');
      return;
    }
    maps = maps.filter(function (m) { return m !== map; });
    map.remove();
    box.remove();
  });
  layers.forEach(function (t) { t.addTo(map); });
}

// Straight lines between the stops in their day's color on a dark casing, then a small pin per stop.
// A day ends at a Stay (not the start or the destination), as on the Plan page.
function draw(L, map, stops) {
  var day = 0;
  var segs = [];
  for (var i = 0; i < stops.length - 1; i++) {
    segs.push({ day: day, a: stops[i], b: stops[i + 1] });
    if (i + 1 < stops.length - 1 && stops[i + 1].type === 'stay') day++;
  }
  var dayOf = [0].concat(segs.map(function (s) { return s.day; }));
  segs.forEach(function (s) {
    L.polyline([[s.a.lat, s.a.lon], [s.b.lat, s.b.lon]], { className: 'route-casing', weight: 6, interactive: false }).addTo(map);
  });
  segs.forEach(function (s) {
    L.polyline([[s.a.lat, s.a.lon], [s.b.lat, s.b.lon]], { className: 'route-line dc' + dayColor(s.day), weight: 3, interactive: false }).addTo(map);
  });
  stops.forEach(function (s, k) {
    var end = k === 0 || k === stops.length - 1;
    L.circleMarker([s.lat, s.lon], {
      className: 'mini-pin dc' + dayColor(dayOf[k]) + (end ? ' end' : ''), radius: end ? 5 : 4, weight: 2, interactive: false
    }).addTo(map);
  });
}
