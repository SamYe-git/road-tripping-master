// The map's tile styles and the Clean / Watercolor toggle in its corner. Clean (Stadia Alidade Smooth) is the
// default and the shared view's style; Watercolor (Stamen Watercolor with a light labels layer) is optional.
// OpenStreetMap's standard tiles are the fallback when Stadia fails. The choice is kept in localStorage.
// Stadia needs no key in code: the domain is registered with Stadia.

import { el } from './ui.js';

var KEY = 'rtm.mapStyle';
var STADIA_URL = 'https://tiles.stadiamaps.com/tiles/';
var STADIA = '&copy; <a href="https://stadiamaps.com/" target="_blank" rel="noopener">Stadia Maps</a> ';
var STAMEN = '&copy; <a href="https://stamen.com/" target="_blank" rel="noopener">Stamen Design</a> ';
var OMT = '&copy; <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> ';
var OSM = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
var OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

var NAMES = [['clean', 'Clean'], ['watercolor', 'Watercolor']];

// The tile layers of a style ('clean', 'watercolor' or 'osm'), base layer first, on the 'base' pane
export function layersFor(L, kind) {
  if (kind === 'clean') {
    return [L.tileLayer(STADIA_URL + 'alidade_smooth/{z}/{x}/{y}{r}.png', { pane: 'base', maxZoom: 18, attribution: STADIA + OMT + OSM })];
  }
  if (kind === 'watercolor') {
    return [
      L.tileLayer(STADIA_URL + 'stamen_watercolor/{z}/{x}/{y}.jpg', { pane: 'base', maxNativeZoom: 16, maxZoom: 18, attribution: STADIA + STAMEN + OMT + OSM }),
      L.tileLayer(STADIA_URL + 'stamen_toner_labels/{z}/{x}/{y}.png', { maxZoom: 18, opacity: 0.6 })
    ];
  }
  return [L.tileLayer(OSM_URL, { pane: 'base', maxZoom: 18, attribution: OSM + ' contributors' })];
}

// The style picked last in this browser: 'clean' (the default) or 'watercolor'
export function savedStyle() {
  try {
    return localStorage.getItem(KEY) === 'watercolor' ? 'watercolor' : 'clean';
  } catch (e) {
    return 'clean';
  }
}

function saveStyle(kind) {
  try {
    localStorage.setItem(KEY, kind);
  } catch (e) {
    // storage blocked: the choice lasts until the page closes
  }
}

// Adds the Clean / Watercolor toggle to the map's top-right corner, showing current. onPick(kind) runs when the
// other style is picked (already saved).
export function addStyleToggle(L, map, current, onPick) {
  var root = el('div', 'map-style');
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'Map style');
  var buttons = NAMES.map(function (n) {
    var b = el('button', 'map-style-btn', n[1]);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(n[0] === current));
    b.addEventListener('click', function () {
      if (b.getAttribute('aria-pressed') === 'true') return;
      saveStyle(n[0]);
      buttons.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      onPick(n[0]);
    });
    root.appendChild(b);
    return b;
  });
  var corner = L.control({ position: 'topright' });
  corner.onAdd = function () {
    L.DomEvent.disableClickPropagation(root); // a click on it never opens the click-to-add popover
    return root;
  };
  corner.addTo(map);
}
