// The My trips page: + New trip, then a card per trip I'm a member of, last changed first, each with × to
// delete it (after a confirm box). After a sign-in, it offers to move the trips still saved in this browser into
// the account. With no trips, the Ask box starts a trip and hands the request to the copilot.

import { el, icon, avatarRow, warnBox, loadingBox, modal, toast } from './ui.js';
import { listTrips, localTrips, forgetLocalTrip, createTrip, addStops, logActivity, deleteTrip } from './data.js';
import { userName, currentUser, nameOf } from './supabase.js';
import { trip } from './planner.js';
import { tripDates, inProgress, dayDate, nextFullHour, DEFAULT_LIMIT_MIN } from './plan.js';
import { askWhenOpen } from './copilot.js';
import { miniMap, clearMiniMaps } from './minimap.js';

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

// The route as a line through its stops (no map tiles), in a 3:1 box: shown until the card's small map
// (minimap.js) is made, and instead of it when the map can't load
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

// The card is a link to the trip; the × beside it (not inside the link) opens the confirm box
function tripCard(t) {
  var item = el('div', 'trip-item');
  var a = el('a', 'trip-card');
  a.href = '#/plan/' + t.id;
  var ok = t.stops.length > 1;
  var route = ok ? t.stops[0].name + ' → ' + t.stops[t.stops.length - 1].name : 'No stops yet';
  if (ok) a.appendChild(miniMap(t.stops, sketch(t.stops)));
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
  if (t.members.length) a.appendChild(avatarRow(t.members));
  var x = el('button', 'trip-delete');
  x.type = 'button';
  x.setAttribute('aria-label', 'Delete trip: ' + (t.name || route));
  x.title = 'Delete trip';
  x.appendChild(icon('close', 18));
  x.addEventListener('click', function () { confirmDelete(t, t.name || route, x); });
  item.append(a, x);
  return item;
}

// "Delete this trip?": the trip's name, that it can't be undone, who else loses it; Cancel or Delete trip
function confirmDelete(t, name, opener) {
  var me = String((currentUser() || {}).email || '').toLowerCase();
  var others = t.members.filter(function (m) { return String(m.email).toLowerCase() !== me; });
  var body = el('div', 'confirm');
  body.appendChild(el('p', 'confirm-name', name));
  var text = 'This deletes its stops, driving log and chats. This can’t be undone.';
  if (others.length) {
    text += ' ' + nameOf(others[0].email) + (others.length > 1 ? ' and ' + (others.length - 1) + (others.length > 2 ? ' others' : ' other') : '')
      + ' will lose it too.';
  }
  body.appendChild(el('p', null, text));
  var status = el('div', 'status');
  var row = el('div', 'addrow');
  var cancel = el('button', 'btn-secondary', 'Cancel');
  cancel.type = 'button';
  var del = el('button', 'btn-danger', 'Delete trip');
  del.type = 'button';
  row.append(cancel, del);
  body.append(status, row);
  var d = modal('Delete this trip?', body, opener);
  cancel.addEventListener('click', function () { d.close(); });
  del.addEventListener('click', async function () {
    status.replaceChildren();
    del.disabled = cancel.disabled = true;
    del.textContent = 'Deleting…';
    try {
      await deleteTrip(t.id);
    } catch (e) {
      del.disabled = cancel.disabled = false;
      del.textContent = 'Delete trip';
      status.replaceChildren(warnBox('Couldn’t delete the trip. Check your connection, then try again.'));
      return;
    }
    if (trip.currentId === t.id) trip.currentId = null; // never shown again from memory
    d.close();
    toast('Deleted ' + name + '.');
    showTrips();
  });
  cancel.focus();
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

// ---------- Ask box (no trips yet) ----------

// "Where do you want to go?": makes an empty trip, opens it, and the copilot gets the text
function askBox() {
  var f = el('form', 'ask-box');
  f.noValidate = true;
  var field = el('div', 'field');
  var label = el('label', 'label', 'Where do you want to go?');
  label.htmlFor = 'tripsAsk';
  var input = el('input');
  input.id = 'tripsAsk';
  input.autocomplete = 'off';
  input.placeholder = 'Austin to Boston, max 8 hours a day';
  input.setAttribute('aria-describedby', 'tripsAskErr');
  var err = el('p', 'err');
  err.id = 'tripsAskErr';
  err.hidden = true;
  field.appendChild(label);
  field.appendChild(input);
  field.appendChild(err);
  var go = el('button', 'btn-primary', 'Ask the copilot');
  go.type = 'submit';
  f.appendChild(field);
  f.appendChild(go);
  var status = el('div', 'status');
  f.appendChild(status);

  function showErr(text) {
    err.textContent = text || '';
    err.hidden = !text;
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
  input.addEventListener('input', function () { showErr(null); });
  f.addEventListener('submit', async function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) { showErr('Type what you want the copilot to do.'); input.focus(); return; }
    if (text.length > 400) { showErr('Keep it under 400 characters.'); input.focus(); return; }
    go.disabled = true;
    status.replaceChildren();
    var id = crypto.randomUUID();
    try {
      await createTrip({ id: id, name: null, start_at: nextFullHour(new Date()), daily_limit_min: DEFAULT_LIMIT_MIN, drivers: [] });
    } catch (x) {
      go.disabled = false;
      status.replaceChildren(warnBox('Couldn’t start the trip. Check your connection, then try again.'));
      return;
    }
    try {
      await logActivity(id, userName() + ' created the trip');
    } catch (x) {
      // the trip is made; only its first activity line is missing
    }
    askWhenOpen(id, text);
    location.hash = '#/plan/' + id;
  });
  return f;
}

// ---------- Page ----------

export async function showTrips() {
  var mine = ++seq;
  clearMiniMaps();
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
  if (!list.length) {
    note.appendChild(el('p', 'hint', 'No trips yet. Tell the copilot where you want to go.'));
    note.appendChild(askBox());
  }
  note.hidden = list.length > 0;
  var local = askMove ? localTrips() : [];
  if (local.length) showOffer(local);
}
