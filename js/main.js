// Start-up and the hash router: #/trips (My trips), #/plan (a new trip), #/plan/:id (a saved trip)

import { placeField } from './search.js';
import { trip, routeTrip, clearTrip, addInBestGap, selectStop } from './planner.js';
import { readTrips, migrateTrips } from './storage.js';
import { nextFullHour } from './plan.js';
import { showTrips } from './trips.js';
import { setupMap } from './map.js';
import { setupSettings } from './settings.js';
import { toast } from './ui.js';

var tripsPage = document.getElementById('trips');
var plan = document.getElementById('plan');
var tripTitle = document.getElementById('tripTitle');
var leaveInput = document.getElementById('leave');

// Each field ranks its results near the other picked stop
var start = placeField('from', function () { return dest.picked; });
var dest = placeField('to', function () { return start.picked; });

document.getElementById('useLoc').addEventListener('click', function (e) { start.locate(e.currentTarget); });

// Search any place ranks near the picked Start and Destination (their middle when both are picked).
// Never near the device's location.
function mapNear() {
  var a = start.picked, b = dest.picked;
  if (a && b) return { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 };
  return a || b;
}

// A place picked on the map (search or click): the Start, then the Destination (routed right away),
// then a Quick stop in the best gap
async function addFromMap(place) {
  if (trip.stops.length > 1) return addInBestGap(place);
  if (!start.picked) {
    start.set(place);
    toast(place.name + ' is the start.');
    return;
  }
  if (!dest.picked) {
    dest.set(place);
    toast(place.name + ' is the destination.');
    routeTrip([start.picked, place]);
    return;
  }
  return addInBestGap(place, [start.picked, dest.picked]);
}

setupMap({ near: mapNear, add: addFromMap, select: selectStop });
setupSettings();

// Clears the Plan page for a new trip. The trip that was there stays saved.
function newTrip() {
  clearTrip();
  start.set(null);
  dest.set(null);
  leaveInput.value = trip.start_at = nextFullHour(new Date());
}

document.getElementById('tripForm').addEventListener('submit', function (e) {
  e.preventDefault();
  if (!start.picked) start.invalid('Add a start first');
  if (!dest.picked) dest.invalid('Add a destination first');
  if (!start.picked || !dest.picked) return;
  // Keep any stops already added between start and destination
  routeTrip([start.picked].concat(trip.stops.slice(1, -1), [dest.picked]));
});

// ---------- Pages ----------

var firstRoute = true;   // no focus move on page load

function show(page, focusEl) {
  tripsPage.hidden = page !== 'trips';
  plan.hidden = page !== 'plan';
  tripTitle.hidden = page !== 'plan';
  window.scrollTo(0, 0);
  if (!firstRoute) focusEl.focus({ preventScroll: true });
}

// A saved trip on the Plan page, routed again. One that isn't saved goes to My trips.
function openTrip(id) {
  var t = (readTrips() || []).find(function (x) { return x.id === id; });
  if (!t) {
    history.replaceState(null, '', '#/trips');
    route();
    return;
  }
  show('plan', document.getElementById('from'));
  if (trip.currentId === id && trip.stops.length) return; // already open
  newTrip();
  trip.currentId = t.id;
  trip.name = t.name;
  trip.daily_limit_min = t.daily_limit_min;
  trip.drivers = t.drivers;
  leaveInput.value = trip.start_at = t.start_at;
  start.set(t.stops[0]);
  dest.set(t.stops[t.stops.length - 1]);
  routeTrip(t.stops);
}

function route() {
  var h = location.hash;
  var m = /^#\/plan\/(\d+)$/.exec(h);
  if (h === '#/trips') {
    showTrips();
    show('trips', document.getElementById('tripsTitle'));
  } else if (h === '#/plan') {
    newTrip();
    show('plan', document.getElementById('from'));
  } else if (m) {
    openTrip(Number(m[1]));
  } else {
    // No route or an unknown one: My trips if anything is saved, otherwise an empty Plan page
    var list = readTrips();
    history.replaceState(null, '', list && list.length ? '#/trips' : '#/plan');
    route();
    return;
  }
  firstRoute = false;
}

// Goes to a page, and runs it again when the address is already there (a fresh new trip)
function go(h) {
  if (location.hash === h) route();
  else location.hash = h;
}

document.getElementById('myTrips').addEventListener('click', function () { go('#/trips'); });
document.getElementById('newTrip').addEventListener('click', function () { go('#/plan'); });
window.addEventListener('hashchange', route);

migrateTrips();
route();
