// The My trips page: a + New trip card, then every saved trip as a card, newest first

import { el, icon } from './ui.js';
import { readTrips } from './storage.js';

var grid = document.getElementById('tripGrid');
var note = document.getElementById('tripsNote');

function newCard() {
  var a = el('a', 'trip-card new');
  a.href = '#/plan';
  a.appendChild(icon('plus', 20));
  a.appendChild(el('span', null, 'New trip'));
  return a;
}

function tripCard(t) {
  var a = el('a', 'trip-card');
  a.href = '#/plan/' + t.id;
  var route = t.stops[0].name + ' → ' + t.stops[t.stops.length - 1].name;
  a.appendChild(el('h2', null, t.name || route));
  var meta = route + ' · ' + t.stops.length + ' stops';
  if (t.legs && typeof t.legs.miles === 'number') meta += ' · ' + t.legs.miles.toLocaleString('en-US') + ' mi';
  a.appendChild(el('p', null, meta));
  a.appendChild(el('p', 'label saved', 'Saved ' + new Date(t.savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })));
  return a;
}

// Draws the page from what's saved now
export function showTrips() {
  var list = readTrips();
  grid.replaceChildren(newCard());
  (list || []).slice().reverse().forEach(function (t) { grid.appendChild(tripCard(t)); });
  note.textContent = !list ? 'Trips can’t be saved in this browser.' : !list.length ? 'No saved trips yet. Start one.' : '';
  note.hidden = !note.textContent;
}
