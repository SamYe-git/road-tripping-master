// Start-up and the hash router: #/signin, #/trips (My trips), #/plan (a new trip), #/plan/:id (a saved trip),
// #/trip/:id/today (Today), #/share/:shareId (a view link, read only, no sign-in)

import { placeField } from './search.js';
import { trip, routeTrip, clearTrip, addInBestGap, selectStop, nameTrip } from './planner.js';
import { nextFullHour } from './plan.js';
import { showTrips, offerMove } from './trips.js';
import { clearMiniMaps } from './minimap.js';
import { loadTrip } from './data.js';
import { onAuthChange, currentUser } from './supabase.js';
import { setupSignIn, showSignIn, setupAccount, showAccount } from './signin.js';
import { createFromMemory, resetSave, onCreated } from './save.js';
import { setupLive, watchTrip, stopLive } from './live.js';
import { setupMap, viewTiles } from './map.js';
import { setupSettings } from './settings.js';
import { setupCopilot, resetCopilot, tripOpened } from './copilot.js';
import { setupInvite, showMembers } from './invite.js';
import { el, toast, warnBox, loadingBox } from './ui.js';
import { setupIntro, playIntro } from './intro/intro.js';
import { tripIdOf, shareIdOf, todayIdOf } from './hashroute.js';
import { openToday, closeToday } from './today.js';
import { openShared } from './view.js';

// The address the page opened at, before the router rewrites it: the home address (none, #/, #/plan or #/trips)
// opens on the landing, signed in or not; a link to a trip, Today, the log, Sign in or a shared view does not
var HOME = ['', '#', '#/', '#/plan', '#/trips'];
var openedHome = HOME.indexOf(location.hash) !== -1;

var signinPage = document.getElementById('signin');
var tripsPage = document.getElementById('trips');
var todayPage = document.getElementById('today');
var plan = document.getElementById('plan');
var viewList = document.getElementById('viewList');
var notice = document.getElementById('notice');
var noticeBody = document.getElementById('noticeBody');
var myTripsBtn = document.getElementById('myTrips');
var tripTitle = document.getElementById('tripTitle');
var tripTools = document.getElementById('tripTools');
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

setupMap({ near: mapNear, add: addFromMap, select: selectStop, locked: function () { return page === 'view'; } });
setupSettings();

// Clears the Plan page for a new trip. The trip that was there stays saved (or, signed out, is gone).
function newTrip() {
  stopLive();
  resetCopilot();
  showMembers([]);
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
var afterSignIn = null;  // the address to go to after signing in (a trip opened while signed out)
var openSeq = 0;         // only the newest trip asked for may open
var page = null;         // the page on show
var signInWhy = null;    // the line above Sign in when something asked for it ("Sign in to use the copilot.")

function show(next, focusEl) {
  page = next;
  if (page !== 'plan') stopLive(); // live updates only while the trip is on screen
  if (page !== 'today') closeToday();
  signinPage.hidden = page !== 'signin';
  tripsPage.hidden = page !== 'trips';
  todayPage.hidden = page !== 'today';
  if (page !== 'trips') clearMiniMaps(); // the card maps go when My trips is left
  plan.hidden = page !== 'plan' && page !== 'view';
  plan.classList.toggle('view-only', page === 'view');
  document.body.classList.toggle('viewing', page === 'view');
  viewList.hidden = page !== 'view';
  viewTiles(page === 'view');
  notice.hidden = page !== 'notice';
  tripTitle.hidden = page !== 'plan';
  tripTools.hidden = page !== 'plan';
  window.scrollTo(0, 0);
  if (!firstRoute && focusEl) focusEl.focus({ preventScroll: true });
}

// A message in place of the Plan page (loading, no access, couldn't load)
function showNotice(child) {
  noticeBody.replaceChildren(child);
  show('notice', noticeBody);
}

// A trip from Supabase on the Plan page, routed again
async function openTrip(id) {
  if (trip.currentId === id && trip.stops.length) {
    show('plan', document.getElementById('from'));
    watchTrip(id); // back on the trip: joins again and catches up
    return;
  }
  var mine = ++openSeq;
  showNotice(loadingBox('Opening the trip…'));
  var t;
  try {
    t = await loadTrip(id);
  } catch (e) {
    if (mine !== openSeq) return;
    showNotice(warnBox('Couldn’t open this trip. Check your connection.', function () { openTrip(id); }));
    return;
  }
  if (mine !== openSeq) return;
  if (!t) {
    var box = el('div', 'notice-msg');
    box.appendChild(el('p', null, 'You don’t have access to this trip. Ask a member to invite you.'));
    var a = el('a', 'btn-secondary', 'My trips');
    a.href = '#/trips';
    box.appendChild(a);
    showNotice(box);
    return;
  }
  show('plan', document.getElementById('from'));
  newTrip();
  trip.currentId = t.id;
  showMembers(t.members);
  trip.name = t.name;
  trip.daily_limit_min = t.daily_limit_min;
  trip.drivers = t.drivers;
  leaveInput.value = trip.start_at = t.start_at;
  // A trip with no stops yet (made from the Ask box, or by the copilot) opens empty
  if (t.stops.length) start.set(t.stops[0]);
  if (t.stops.length > 1) {
    dest.set(t.stops[t.stops.length - 1]);
    routeTrip(t.stops);
  } else {
    trip.stops = t.stops;
    nameTrip();
  }
  watchTrip(t.id);
  tripOpened();
}

function route() {
  var h = location.hash;
  var tripId = tripIdOf(h);
  var shareId = shareIdOf(h);
  var todayId = todayIdOf(h);
  var user = currentUser();
  openSeq++;
  if (h === '#/signin') {
    if (user) return go('#/trips');
    showSignIn(signInWhy || (trip.stops.length > 1 && !trip.currentId ? 'Sign in to save this trip.' : null));
    signInWhy = null;
    show('signin', document.getElementById('signinTitle'));
  } else if (h === '#/trips') {
    if (!user) {
      afterSignIn = h;
      return go('#/signin');
    }
    showTrips();
    show('trips', document.getElementById('tripsTitle'));
  } else if (h === '#/plan') {
    if (page !== 'signin') newTrip(); // Back from Sign in keeps the trip planned while signed out
    show('plan', document.getElementById('from'));
  } else if (tripId) {
    if (!user) {
      afterSignIn = h;
      return go('#/signin');
    }
    openTrip(tripId);
  } else if (todayId) {
    if (!user) {
      afterSignIn = h;
      return go('#/signin');
    }
    show('today', document.getElementById('todayTrip'));
    openToday(todayId);
  } else if (shareId) {
    // Signed in or not; the trip that was on the Plan page stays saved (or, signed out, is gone)
    newTrip();
    var mine = openSeq;
    openShared(shareId, {
      notice: showNotice,
      show: function (focusEl) { show('view', focusEl); },
      current: function () { return mine === openSeq; }
    });
  } else {
    // No route or an unknown one: My trips when signed in, otherwise an empty Plan page
    history.replaceState(null, '', user ? '#/trips' : '#/plan');
    return route();
  }
  firstRoute = false;
}

// Goes to a page, and runs it again when the address is already there (a fresh new trip)
function go(h) {
  if (location.hash === h) route();
  else location.hash = h;
}

// Signed in (Log in, a confirmed Sign up or a new password): a trip planned while signed out is saved and
// opened; otherwise the page that asked for sign-in, or My trips
function signedIn() {
  offerMove();
  var next = afterSignIn || '#/trips';
  afterSignIn = null;
  if (!trip.currentId && trip.stops.length > 1) next = '#/plan/' + createFromMemory(trip);
  go(next);
}

myTripsBtn.addEventListener('click', function () { go('#/trips'); });
document.getElementById('newTrip').addEventListener('click', function () { go('#/plan'); });
document.getElementById('saveTrip').addEventListener('click', function () { go('#/signin'); });
window.addEventListener('hashchange', route);
setupSignIn(signedIn);
setupInvite();
onCreated(watchTrip);
setupLive({
  ends: function (stops) {
    start.set(stops[0]);
    dest.set(stops[stops.length - 1]);
  }
});
setupCopilot({
  signIn: function () {
    signInWhy = 'Sign in to use the copilot.';
    afterSignIn = '#/plan'; // back to the trip planned while signed out
    go('#/signin');
  },
  adopted: function (stops) {
    start.set(stops[0]);
    dest.set(stops[stops.length - 1]);
  }
});
setupAccount();

// After the intro's map: My trips when signed in, otherwise the Plan page (left as it is when already there)
setupIntro({
  signedIn: signedIn,
  into: function () {
    var target = currentUser() ? '#/trips' : '#/plan';
    if (location.hash !== target) location.hash = target;
  },
  focus: function () {
    var id = { plan: 'from', trips: 'tripsTitle', signin: 'signinTitle', notice: 'noticeBody', today: 'todayTrip' }[page];
    if (id) document.getElementById(id).focus({ preventScroll: true });
  }
});
var introBtn = document.getElementById('introBtn');
introBtn.addEventListener('click', function () { playIntro(introBtn); });

// The first call (the saved session, or none) starts the router; signing out anywhere clears the trip
var started = false;
onAuthChange(function (user, event) {
  showAccount(user);
  myTripsBtn.hidden = !user;
  if (user) document.getElementById('saveTrip').hidden = true; // signed in, every change saves itself
  if (!started) {
    started = true;
    route();
    if (openedHome) playIntro(null);
    return;
  }
  if (event === 'SIGNED_OUT') {
    resetSave();
    afterSignIn = null;
    newTrip();
    history.replaceState(null, '', '#/plan');
    route();
  }
});
