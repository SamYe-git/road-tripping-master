// The activity line at the top of the day list, under the trip title: the newest change by anyone ("Alex added
// Nashville · 2 min ago", "You …" for mine), and See all, a panel with the last 20. Shown only while a saved
// trip is open and signed in (live.js opens and closes it); new lines come from live.js's channel.

import { listActivity, listMembers } from './data.js';
import { currentUser, nameOf } from './supabase.js';
import { el, avatar, modal } from './ui.js';

var MAX = 20;
var TICK_MS = 60000;          // "2 min ago" is updated once a minute

var box = document.getElementById('activity');
var tripId = null;            // the trip shown, null when closed
var seq = 0;                  // only the newest load may land
var rows = [];                // { id, user_id, text, at }, newest first, at most MAX
var members = [];             // { user_id, email }, first joined first (their avatar colors)
var tick = null;
var panel = null;             // the See all panel while it is open
var panelList = null;         // its list
var askedFor = {};            // user ids already looked up in the members list once

// "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", then "Dec 3"
function ago(iso) {
  var at = new Date(iso);
  var min = Math.floor((Date.now() - at.getTime()) / 60000);
  if (!(min >= 1)) return 'just now';
  if (min < 60) return min + ' min ago';
  var h = Math.floor(min / 60);
  if (h < 24) return h + ' h ago';
  var d = Math.floor(h / 24);
  if (d === 1) return 'yesterday';
  if (d < 7) return d + ' days ago';
  return at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function memberAt(userId) {
  for (var k = 0; k < members.length; k++) if (members[k].user_id === userId) return k;
  return -1;
}

// The line's text: the saved text starts with the writer's name ("Alex added Nashville"); mine says "You"
function lineText(r) {
  var k = memberAt(r.user_id);
  var me = currentUser();
  var name = k > -1 ? nameOf(members[k].email) : null;
  if (!name || r.text.indexOf(name + ' ') !== 0) return r.text;
  return (me && r.user_id === me.id ? 'You' : name) + r.text.slice(name.length);
}

// One line: the writer's avatar, the text and how long ago
function line(r, tag) {
  var k = memberAt(r.user_id);
  var item = el(tag, 'activity-row');
  item.appendChild(avatar(k > -1 ? members[k].email : null, (k > -1 ? k : 0) % 7 + 1));
  var p = el('p', 'activity-text', lineText(r) + ' ·\u00a0'); // "· 2 min ago" stays together
  var time = el('time', 'activity-ago', ago(r.at));
  time.dateTime = r.at;
  p.appendChild(time);
  item.appendChild(p);
  return item;
}

function fillPanel() {
  if (!panelList) return;
  panelList.replaceChildren();
  rows.forEach(function (r) { panelList.appendChild(line(r, 'li')); });
}

function openPanel() {
  var body = el('div', 'activity-panel');
  panelList = el('ol', 'activity-list');
  body.appendChild(panelList);
  var close = el('button', 'btn-secondary', 'Close');
  close.type = 'button';
  close.addEventListener('click', function () { if (panel) panel.close(); });
  body.appendChild(close);
  fillPanel();
  panel = modal('Activity', body, allBtn);
  panel.addEventListener('close', function () {
    panel = null;
    panelList = null;
  });
}

// The newest line and See all (kept, so its focus stays when a new line comes in)
var newest = el('div', 'activity-newest');
var allBtn = el('button', 'btn-text activity-all', 'See all');
allBtn.type = 'button';
allBtn.addEventListener('click', openPanel);
box.append(newest, allBtn);

// fresh: the newest line just came in, so it slides in (DESIGN.md)
function render(fresh) {
  box.hidden = !tripId || !rows.length;
  newest.replaceChildren();
  if (!box.hidden) {
    var row = line(rows[0], 'div');
    if (fresh) row.classList.add('activity-in');
    newest.appendChild(row);
  }
  fillPanel();
}

// Every minute: only the "… ago" times change
function retime() {
  document.querySelectorAll('.activity-ago').forEach(function (t) { t.textContent = ago(t.dateTime); });
}

// Loads the members and the last MAX lines of trip id; when that fails, a line not shown yet stays hidden
async function load(id) {
  var mine = ++seq;
  var got;
  try {
    got = await Promise.all([listMembers(id), listActivity(id, MAX)]);
  } catch (e) {
    got = null;
  }
  if (mine !== seq || id !== tripId) return;
  if (got) { // otherwise what's shown stays (nothing, on a first load)
    members = got[0];
    rows = got[1];
  }
  render();
}

// Shows the activity of trip id (a saved trip, signed in)
export function openActivity(id) {
  closeActivity();
  tripId = id;
  load(id);
  tick = setInterval(retime, TICK_MS);
}

// Hides the line: signed out, the view link, a new trip, or another page
export function closeActivity() {
  seq++;
  tripId = null;
  rows = [];
  members = [];
  askedFor = {};
  clearInterval(tick);
  tick = null;
  if (panel) panel.close();
  render();
}

// Loads the lines again (live.js, back after a break in the channel)
export function refreshActivity() {
  if (tripId) load(tripId);
}

// A new line from the channel (anyone's, mine included). A writer who isn't in the members list yet (just
// joined) is looked up once.
export function addActivity(r) {
  if (!tripId || !r || r.trip_id !== tripId || typeof r.text !== 'string') return;
  if (rows.some(function (x) { return x.id === r.id; })) return;
  rows = [{ id: r.id, user_id: r.user_id, text: r.text, at: r.at }].concat(rows).slice(0, MAX);
  render(true);
  if (r.user_id && memberAt(r.user_id) === -1 && !askedFor[r.user_id]) {
    askedFor[r.user_id] = true;
    refreshActivity();
  }
}
