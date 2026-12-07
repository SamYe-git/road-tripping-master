// Start-up: the two screens, the trip form and the glovebox trip archive

import { el } from './ui.js';
import { placeField } from './search.js';
import { trip, routeTrip, clearTrip } from './planner.js';
import { readTrips, moveOldTrip } from './storage.js';

var cab = document.getElementById('cab');
var sheet = document.getElementById('sheet');
var cabCanvas = document.getElementById('cabCanvas');
var leaveInput = document.getElementById('leave');

// Screen 1 -> Screen 2: hide the cab, show the sheet and replay the unfold animation
function openMap() {
  cab.hidden = true;
  sheet.hidden = false;
  sheet.classList.remove('opening');
  void sheet.offsetWidth; // restart the animation on every open
  sheet.classList.add('opening');
  document.getElementById('from').focus({ preventScroll: true });
}

// Screen 2 -> Screen 1
function foldMap() {
  sheet.hidden = true;
  cab.hidden = false;
  cabCanvas.focus();
}

document.getElementById('foldMap').addEventListener('click', foldMap);

// Each field ranks its results near the other picked stop
var start = placeField('from', function () { return dest.picked; });
var dest = placeField('to', function () { return start.picked; });

document.getElementById('useLoc').addEventListener('click', function (e) { start.locate(e.currentTarget); });

// Clears Screen 2 for a new trip. The trip that was there stays in the archive.
function newTrip() {
  clearTrip();
  start.set(null);
  dest.set(null);
  leaveInput.value = '';
}

document.getElementById('newTrip').addEventListener('click', newTrip);

document.getElementById('tripForm').addEventListener('submit', function (e) {
  e.preventDefault();
  if (!start.picked) start.invalid('Add a start first');
  if (!dest.picked) dest.invalid('Add a destination first');
  if (!start.picked || !dest.picked) return;
  // Keep any stops already added between start and destination
  routeTrip([start.picked].concat(trip.stops.slice(1, -1), [dest.picked]));
});

// ---------- Trip archive (the glovebox tray) ----------

var tray = document.getElementById('tray');
var shelf = document.getElementById('shelf');
var trayNote = document.getElementById('trayNote');
var shelfTrips = [];   // the trips on the shelf, oldest first
var pickedCard = 0;    // index of the picked card; shelfTrips.length is + NEW TRIP

// A small pixel route drawing, the same for a trip every time (seeded from its id)
function routeArt(c, seed) {
  var C = window.pixelCab.colors, x2 = c.getContext('2d'), s = Math.abs(Math.floor(seed)) % 233280;
  function rnd() { s = (s * 9301 + 49297) % 233280; return s / 233280; }
  x2.fillStyle = C.mapArt; x2.fillRect(0, 0, 48, 28);
  var shift = rnd() * 6, i, x, y = 22, pts = [];
  x2.fillStyle = C.blue;
  for (i = 0; i < 48; i++) x2.fillRect(i, Math.round(6 + Math.sin(i / 5 + shift) * 2), 1, 1);
  x2.fillStyle = C.near;
  for (i = 0; i < 6; i++) { var mx = Math.floor(rnd() * 44); x2.fillRect(mx, 20, 3, 1); x2.fillRect(mx + 1, 19, 1, 1); }
  x2.fillStyle = C.red;
  for (x = 3; x < 46; x++) {
    y = Math.max(4, Math.min(24, y + Math.round((rnd() - .5) * 3)));
    if (x % 2) x2.fillRect(x, y, 1, 1);
    if (x % 14 === 3) pts.push([x, y]);
  }
  x2.fillStyle = C.ink;
  pts.forEach(function (p) { x2.fillRect(p[0] - 1, p[1] - 1, 3, 3); });
}

function tripCard(t, latest) {
  var b = el('button', 'map-card');
  b.type = 'button';
  var c = el('canvas');
  c.width = 48;
  c.height = 28;
  routeArt(c, t.id);
  b.appendChild(c);
  b.appendChild(el('span', 't', t.stops[0].name + ' → ' + t.stops[t.stops.length - 1].name));
  var meta = t.stops.length + ' stops';
  if (t.legs && typeof t.legs.miles === 'number') meta += ' · ' + t.legs.miles.toLocaleString('en-US') + ' mi';
  b.appendChild(el('span', 'm', meta));
  b.appendChild(el('span', 'm', new Date(t.savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })));
  if (latest) b.appendChild(el('span', 'badge', 'LATEST'));
  return b;
}

function pick(k) {
  pickedCard = k;
  shelf.querySelectorAll('.map-card').forEach(function (b, j) { b.setAttribute('aria-pressed', String(j === k)); });
}

function openTray() {
  var list = readTrips();
  shelfTrips = list || [];
  shelf.replaceChildren();
  shelfTrips.forEach(function (t, k) { shelf.appendChild(tripCard(t, k === shelfTrips.length - 1)); });
  var nb = el('button', 'map-card new');
  nb.type = 'button';
  nb.appendChild(el('b', null, '+'));
  nb.appendChild(el('span', null, 'NEW TRIP'));
  shelf.appendChild(nb);
  shelf.querySelectorAll('.map-card').forEach(function (b, k) {
    b.style.animationDelay = (k * 0.08) + 's'; // the cards slide in one after another
    b.addEventListener('click', function () { pick(k); unfold(); }); // clicking a map opens it
  });
  trayNote.textContent = !list ? 'Trips can’t be saved in this browser.'
    : !list.length ? 'No saved trips yet. Start one.'
    : 'Oldest on the left, newest on the right. Pick a map, or start a new one.';
  tray.hidden = false;
  pick(Math.max(0, shelfTrips.length - 1)); // the newest trip, or + NEW TRIP when there are none
  shelf.scrollLeft = shelf.scrollWidth;
  shelf.children[pickedCard].focus({ preventScroll: true });
}

function closeTray() {
  tray.hidden = true;
  window.pixelCab.closeBox();
}

window.pixelCab.onOpen = openTray;

document.getElementById('closeTray').addEventListener('click', function () { closeTray(); cabCanvas.focus(); });

tray.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') { closeTray(); cabCanvas.focus(); return; }
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  var cards = shelf.querySelectorAll('.map-card');
  var k = Array.prototype.indexOf.call(cards, document.activeElement);
  if (k < 0) return;
  e.preventDefault();
  k = Math.max(0, Math.min(cards.length - 1, k + (e.key === 'ArrowRight' ? 1 : -1)));
  cards[k].focus();
  pick(k);
});

// Unfold map: the picked trip on Screen 2, routed again, or an empty form for + NEW TRIP
function unfold() {
  var t = shelfTrips[pickedCard];
  closeTray();
  newTrip();
  openMap();
  if (!t) return;
  trip.currentId = t.id;
  leaveInput.value = t.leave || '';
  start.set(t.stops[0]);
  dest.set(t.stops[t.stops.length - 1]);
  routeTrip(t.stops);
}

document.getElementById('unfold').addEventListener('click', unfold);

moveOldTrip();
