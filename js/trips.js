// The My trips page: + New trip, then a card per trip I'm a member of, last changed first. After a sign-in,
// it offers to move the trips still saved in this browser into the account.

import { el, icon, avatar, warnBox, loadingBox } from './ui.js';
import { listTrips, localTrips, forgetLocalTrip, createTrip, addStops, logActivity } from './data.js';
import { userName } from './supabase.js';
import { tripDates, inProgress, dayDate } from './plan.js';

var MAX_AVATARS = 4;

var grid = document.getElementById('tripGrid');
var note = document.getElementById('tripsNote');
var offer = document.getElementById('moveOffer');
var seq = 0;           // only the newest list may draw
var askMove = false;   // set at each sign-in; Not now clears it

// ---------- Cards ----------

function newCard() {
  var a = el('a', 'trip-card new');
  a.href = '#/plan';
  a.appendChild(icon('plus', 20));
  a.appendChild(el('span', null, 'New trip'));
  return a;
}

// The route as a line through its stops (no map tiles), in a 3:1 box
function sketch(stops) {
  var ns = 'http://www.w3.org/2000/svg';
  var W = 300, H = 100, PAD = 10;
  var svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  svg.setAttribute('class', 'trip-sketch');
  svg.setAttribute('aria-hidden', 'true');
  var mid = stops.reduce(function (s, p) { return s + p.lat; }, 0) / stops.length;
  var k = Math.cos(mid * Math.PI / 180);
  var pts = stops.map(function (p) { return [p.lon * k, -p.lat]; });
  var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
  var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys);
  var scale = Math.min((W - 2 * PAD) / (Math.max.apply(null, xs) - x0 || 1), (H - 2 * PAD) / (Math.max.apply(null, ys) - y0 || 1));
  var dx = (W - (Math.max.apply(null, xs) - x0) * scale) / 2, dy = (H - (Math.max.apply(null, ys) - y0) * scale) / 2;
  var xy = pts.map(function (p) { return [dx + (p[0] - x0) * scale, dy + (p[1] - y0) * scale]; });
  var line = document.createElementNS(ns, 'polyline');
  line.setAttribute('points', xy.map(function (p) { return p.join(','); }).join(' '));
  svg.appendChild(line);
  [xy[0], xy[xy.length - 1]].forEach(function (p) {
    var c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', p[0]);
    c.setAttribute('cy', p[1]);
    c.setAttribute('r', 4);
    svg.appendChild(c);
  });
  return svg;
}

// Member initials, up to 4, then "+2"
function avatars(members) {
  var row = el('div', 'avatars');
  members.slice(0, MAX_AVATARS).forEach(function (m, k) { row.appendChild(avatar(m.email, k % 7 + 1)); });
  if (members.length > MAX_AVATARS) row.appendChild(el('span', 'avatar more', '+' + (members.length - MAX_AVATARS)));
  row.setAttribute('aria-label', members.map(function (m) { return m.email; }).join(', '));
  return row;
}

function tripCard(t) {
  var a = el('a', 'trip-card');
  a.href = '#/plan/' + t.id;
  var ok = t.stops.length > 1;
  var route = ok ? t.stops[0].name + ' → ' + t.stops[t.stops.length - 1].name : 'No stops yet';
  if (ok) a.appendChild(sketch(t.stops));
  var top = el('div', 'trip-card-top');
  top.appendChild(el('h2', null, t.name || route));
  var dates = tripDates(t);
  if (inProgress(dates, new Date())) top.appendChild(el('span', 'pill-live', 'In progress'));
  a.appendChild(top);
  if (dates.first != null) {
    a.appendChild(el('p', 'clock', dates.last > dates.first && dayDate(dates.last) !== dayDate(dates.first)
      ? dayDate(dates.first) + ' – ' + dayDate(dates.last) : dayDate(dates.first)));
  }
  a.appendChild(el('p', null, ok ? route + ' · ' + dates.count + (dates.count === 1 ? ' day' : ' days') : route));
  if (t.members.length) a.appendChild(avatars(t.members));
  return a;
}

// ---------- Move trips from this browser ----------

// Saves one browser trip into the account. Its ids are made once, so Retry continues where it stopped.
async function moveOne(t) {
  if (t.move && t.move.step === 3) return;
  if (!t.move) {
    t.move = { id: crypto.randomUUID(), step: 0 };
    t.stops.forEach(function (s, k) {
      s.id = crypto.randomUUID();
      s.position = k;
    });
  }
  var id = t.move.id;
  if (t.move.step < 1) {
    await createTrip({ id: id, name: t.name, start_at: t.start_at, daily_limit_min: t.daily_limit_min, drivers: t.drivers });
    t.move.step = 1;
  }
  if (t.move.step < 2) {
    await addStops(id, t.stops);
    t.move.step = 2;
  }
  await logActivity(id, userName() + ' moved the trip from a browser');
  t.move.step = 3;
  forgetLocalTrip(t.localId);
}

function showOffer(list) {
  var n = list.length;
  var box = el('div', 'move-offer');
  box.appendChild(el('p', null, 'Move ' + n + (n === 1 ? ' trip' : ' trips') + ' from this browser to your account?'));
  var row = el('div', 'addrow');
  var move = el('button', 'btn-primary', 'Move');
  move.type = 'button';
  var later = el('button', 'btn-secondary', 'Not now');
  later.type = 'button';
  row.appendChild(move);
  row.appendChild(later);
  box.appendChild(row);
  offer.replaceChildren(box);
  offer.hidden = false;

  later.addEventListener('click', function () {
    askMove = false;
    offer.hidden = true;
    offer.replaceChildren();
  });
  async function moveAll() {
    offer.replaceChildren(loadingBox('Moving your trips…'));
    for (var k = 0; k < list.length; k++) {
      try {
        await moveOne(list[k]);
      } catch (e) {
        offer.replaceChildren(warnBox('Couldn’t move your trips. Check your connection, then try again.', moveAll));
        return;
      }
    }
    askMove = false;
    offer.hidden = true;
    showTrips();
  }
  move.addEventListener('click', moveAll);
}

// After each sign-in, My trips offers the move again (while trips are left in this browser)
export function offerMove() {
  askMove = true;
}

// ---------- Page ----------

export async function showTrips() {
  var mine = ++seq;
  grid.replaceChildren(newCard());
  note.replaceChildren(loadingBox('Loading your trips…'));
  note.hidden = false;
  offer.hidden = true;
  var list;
  try {
    list = await listTrips();
  } catch (e) {
    if (mine !== seq) return;
    note.replaceChildren(warnBox('Couldn’t load your trips. Check your connection.', showTrips));
    return;
  }
  if (mine !== seq) return;
  list.forEach(function (t) { grid.appendChild(tripCard(t)); });
  note.replaceChildren();
  if (!list.length) note.appendChild(el('p', 'hint', 'No trips yet. Tell the copilot where you want to go.'));
  note.hidden = list.length > 0;
  var local = askMove ? localTrips() : [];
  if (local.length) showOffer(local);
}
