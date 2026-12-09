// The copilot drawer on the Plan page: my private chat for this trip, sending a request to api/copilot.js,
// the draft it proposes (dashed on the map, its days in the list) with Adopt and Discard, and the bar
// pinned under the day list while a draft is open. Signed out, the Copilot button opens Sign in.

import { el, icon, warnBox } from './ui.js';
import { trip, showDraft, adoptStops, nameTrip } from './planner.js';
import { buildDraft, draftCoords } from './draftview.js';
import { missingText } from './draft.js';
import { drawDraft } from './map.js';
import { onAskFix } from './days.js';
import { ensureTrip, ask } from './ask.js';
import { tripVersion, lastChangedBy, listMessages, clearMessages } from './data.js';
import { currentUser, nameOf } from './supabase.js';

var MAX_CHARS = 400;
var COUNT_FROM = 300;      // the "120 / 400" count shows past this many characters
var EMPTY_ERR = 'Type what you want the copilot to do.';
var LONG_ERR = 'Keep it under 400 characters.';
var DOWN_ERR = 'The copilot isn’t answering. You can still plan by hand.';
var JSON_ERR = 'The copilot didn’t understand. Try rewording.';
var ADOPTED = 'adopted the copilot’s plan';

var fab = document.getElementById('copilotBtn');
var drawer = document.getElementById('copilot');
var chat = document.getElementById('chat');
var form = document.getElementById('askForm');
var input = document.getElementById('askInput');
var count = document.getElementById('askCount');
var err = document.getElementById('askErr');
var send = document.getElementById('askSend');
var bar = document.getElementById('draftBar');

var opts = null;           // { signIn(), adopted(stops) } from main.js
var opener = fab;          // focus goes back here when the drawer closes
var loadedFor = null;      // the trip whose chat is on show
var loadSeq = 0;
var busy = false;          // a request (or a draft being built) is under way
var draft = null;          // the open draft: buildDraft's, plus message (what I asked) and block (its Draft block)
var pending = null;        // { id, text }: send text once trip id opens (the Ask box on My trips)

// ---------- Opening and closing ----------

function isOpen() {
  return drawer.classList.contains('open');
}

// Opens the drawer, with text filled in when given. Signed out: Sign in instead.
function openDrawer(from, text) {
  if (!currentUser()) {
    opts.signIn();
    return;
  }
  opener = from || fab;
  drawer.classList.add('open');
  drawer.removeAttribute('aria-hidden');
  drawer.inert = false;
  fab.setAttribute('aria-expanded', 'true');
  if (text != null) {
    input.value = text;
    sized();
  }
  if (loadedFor !== trip.currentId) loadChat();
  input.focus();
}

function closeDrawer() {
  if (!isOpen()) return;
  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
  drawer.inert = true;
  fab.setAttribute('aria-expanded', 'false');
  (document.body.contains(opener) ? opener : fab).focus();
}

// ---------- Chat ----------

function bubble(text, mine) {
  var m = el('div', mine ? 'msg me' : 'msg bot');
  m.appendChild(el('p', null, text));
  chat.appendChild(m);
  m.scrollIntoView({ block: 'nearest' });
  return m;
}

function changesList(changes) {
  var ul = el('ul', 'changes');
  changes.forEach(function (c) { ul.appendChild(el('li', null, c)); });
  return ul;
}

// A saved copilot answer: its reply, and what it changed
function pastAnswer(a) {
  var m = bubble(String(a.reply || ''), false);
  if (Array.isArray(a.changes) && a.changes.length) m.appendChild(changesList(a.changes));
}

function emptyHint() {
  chat.replaceChildren(el('p', 'hint', 'Ask for a whole trip, or a change to this one.'));
}

// Loads my past messages for this trip (only mine: RLS). A trip not saved yet has none.
async function loadChat() {
  var id = trip.currentId;
  var mine = ++loadSeq;
  loadedFor = id;
  if (!id) { emptyHint(); return; }
  chat.replaceChildren(el('p', 'hint', 'Loading your chat…'));
  var rows;
  try {
    rows = await listMessages(id);
  } catch (e) {
    if (mine !== loadSeq) return;
    loadedFor = null;
    chat.replaceChildren(warnBox('Couldn’t load your chat. Check your connection.', loadChat));
    return;
  }
  if (mine !== loadSeq) return;
  chat.replaceChildren();
  if (!rows.length) emptyHint();
  rows.forEach(function (r) {
    if (r.role === 'user') bubble(String((r.content && r.content.text) || ''), true);
    else pastAnswer(r.content || {});
  });
  if (draft) chat.appendChild(draft.block);
}

async function clearChat() {
  if (!trip.currentId) { emptyHint(); return; }
  try {
    await clearMessages(trip.currentId);
  } catch (e) {
    chat.appendChild(warnBox('Couldn’t clear your chat. Check your connection.', clearChat));
    return;
  }
  discard();
  emptyHint();
}

// ---------- Input ----------

function sized() {
  input.style.height = 'auto';
  input.style.height = input.scrollHeight + 'px';
  var n = input.value.length;
  count.textContent = n + ' / ' + MAX_CHARS;
  count.hidden = n <= COUNT_FROM;
  count.classList.toggle('over', n > MAX_CHARS);
}

function showErr(text) {
  err.textContent = text || '';
  err.hidden = !text;
  if (text) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

// The input's problem, or null. Nothing is sent when there is one.
function problem(text) {
  if (!text) return EMPTY_ERR;
  if (text.length > MAX_CHARS) return LONG_ERR;
  return null;
}

function setBusy(on) {
  busy = on;
  send.disabled = on;
  send.textContent = on ? 'Planning…' : 'Send';
}

function typingLine() {
  var t = el('div', 'msg bot typing');
  t.appendChild(el('span', 'sr-only', 'Planning…'));
  for (var k = 0; k < 3; k++) t.appendChild(el('span', 'dot'));
  chat.appendChild(t);
  t.scrollIntoView({ block: 'nearest' });
  return t;
}

function errorText(code) {
  if (code === 'bad_json') return JSON_ERR;
  if (code === 'not_member') return 'You don’t have access to this trip. Ask a member to invite you.';
  if (code === EMPTY_ERR || code === LONG_ERR) return code;
  return DOWN_ERR;
}

async function sendText(text) {
  if (busy) return;
  text = text.trim();
  var bad = problem(text);
  if (bad) { showErr(bad); input.focus(); return; }
  showErr(null);
  if (!currentUser()) { opts.signIn(); return; }
  setBusy(true);
  if (chat.querySelector('.hint')) chat.replaceChildren();
  var mine = bubble(text, true);
  input.value = '';
  sized();
  var typing = typingLine();
  var answer;
  try {
    var id = await ensureTrip(trip);
    loadedFor = id;
    nameTrip(); // a trip saved just now gets Invite
    answer = await ask(id, text);
  } catch (e) {
    typing.remove();
    setBusy(false);
    if (e.message === 'signed_out') { mine.remove(); input.value = text; sized(); opts.signIn(); return; }
    mine.remove();
    input.value = text;
    sized();
    chat.appendChild(warnBox(errorText(e.message)));
    return;
  }
  typing.remove();
  var m = bubble(answer.reply, false);
  if (answer.days) await makeDraft(answer, text, m);
  else if (answer.changes && answer.changes.length) m.appendChild(changesList(answer.changes));
  setBusy(false);
}

// ---------- Drafts ----------

// Builds the draft for answer and shows it: the Draft block in the copilot's message m, the dashed route, the
// draft's days in the list and the bar under it. A failed search or route shows in m with Retry.
async function makeDraft(answer, text, m) {
  var holder = el('div', 'draft-block');
  m.appendChild(holder);
  holder.appendChild(el('p', 'hint', 'Finding the places…'));
  var d;
  try {
    d = await buildDraft(answer, trip);
  } catch (e) {
    holder.replaceChildren(warnBox(e.message === 'search'
      ? 'Search isn’t working right now. Try again.'
      : 'Couldn’t get drive times. Check your connection.', function () {
      holder.remove();
      makeDraft(answer, text, m);
    }));
    return;
  }
  if (!d) { holder.remove(); return; }
  discard();
  d.message = text;
  d.block = holder;
  draft = d;
  fillBlock(d);
  if (d.days) {
    showDraft(d);
    drawDraft(draftCoords(d));
    showBar(d);
  }
}

function button(cls, text, fn) {
  var b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', fn);
  return b;
}

// The Draft block: What changed, the places not found, Adopt and Discard
function fillBlock(d) {
  var h = d.block;
  h.replaceChildren(el('h4', 'label', 'What changed'));
  h.appendChild(changesList(d.answer.changes.length ? d.answer.changes : ['A new plan for the trip']));
  d.missing.forEach(function (x) { h.appendChild(el('p', 'err', 'Day ' + (x.day + 1) + ': ' + missingText(x.query))); });
  d.status = el('div', 'status');
  h.appendChild(d.status);
  if (!d.days) return; // the start or destination wasn't found: nothing to adopt
  var row = el('div', 'addrow');
  d.adoptBtn = button('btn-primary', 'Adopt', adopt);
  row.appendChild(d.adoptBtn);
  row.appendChild(button('btn-secondary', 'Discard', discard));
  h.appendChild(row);
}

function showBar(d) {
  var n = d.changed.length;
  bar.replaceChildren(el('p', null, 'Copilot draft · ' + n + (n === 1 ? ' day' : ' days') + ' changed'));
  bar.appendChild(button('btn-text', 'Adopt', adopt));
  bar.appendChild(button('btn-text', 'Discard', discard));
  bar.hidden = false;
}

// Ends the open draft (the plan stays as it is); its block keeps a short note of what happened
function endDraft(note) {
  if (!draft) return;
  var d = draft;
  draft = null;
  d.block.replaceChildren(el('p', 'hint', note));
  bar.hidden = true;
  bar.replaceChildren();
  showDraft(null);
  drawDraft(null);
}

function discard() {
  endDraft('Draft discarded.');
}

// Adopt: only when nobody changed the trip since the draft was made; then its stops are saved one by one
async function adopt() {
  var d = draft;
  if (!d || d.adopting) return;
  d.adopting = true;
  d.adoptBtn.disabled = true;
  d.status.replaceChildren();
  var now;
  try {
    now = await tripVersion(trip.currentId);
  } catch (e) {
    now = undefined;
  }
  d.adopting = false;
  if (draft !== d) return;
  d.adoptBtn.disabled = false;
  if (now === undefined) {
    d.status.replaceChildren(warnBox('Your change didn’t save.', adopt));
    return;
  }
  if (now !== Number(d.answer.version)) {
    conflict(d);
    return;
  }
  var stops = d.stops;
  endDraft('Adopted.');
  adoptStops(stops, { legs: d.legs, total: d.total }, ADOPTED);
  opts.adopted(stops);
}

// Someone changed the trip since the draft: say who, and offer to make a new draft
async function conflict(d) {
  var who = 'Someone';
  try {
    var c = await lastChangedBy(trip.currentId);
    var me = currentUser();
    if (c) who = me && c.userId === me.id ? 'You' : nameOf(c.email);
  } catch (e) {
    // keep "Someone"
  }
  if (draft !== d) return;
  var box = el('div', 'warn-box');
  box.setAttribute('role', 'alert');
  box.appendChild(el('p', null, who + ' changed the trip since this draft. Make a new one?'));
  box.appendChild(button('btn-text', 'Regenerate', function () {
    discard();
    if (!isOpen()) openDrawer(fab);
    sendText(d.message);
  }));
  d.status.replaceChildren(box);
  if (!isOpen()) openDrawer(fab);
}

// ---------- Set-up ----------

// o.signIn(): opens Sign in ("Sign in to use the copilot."); o.adopted(stops): the trip took the draft's stops
export function setupCopilot(o) {
  opts = o;
  drawer.inert = true;
  fab.addEventListener('click', function () {
    if (isOpen()) closeDrawer();
    else openDrawer(fab);
  });
  document.getElementById('closeCopilot').addEventListener('click', closeDrawer);
  document.getElementById('clearChat').addEventListener('click', clearChat);
  drawer.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeDrawer();
  });
  input.addEventListener('input', function () {
    sized();
    showErr(null);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    sendText(input.value);
  });
  onAskFix(function (text, b) { openDrawer(b, text); });
}

// A different trip (or a new one) is on the Plan page: the drawer closes and forgets the last chat and draft
export function resetCopilot() {
  discard();
  closeDrawer();
  loadSeq++;
  loadedFor = undefined;
  chat.replaceChildren();
  input.value = '';
  sized();
  showErr(null);
}

// After the Ask box on My trips: once trip id is open, the drawer opens and sends text
export function askWhenOpen(id, text) {
  pending = { id: id, text: text };
}

// The trip on the Plan page is open: sends the Ask box's request if it was for this trip
export function tripOpened() {
  if (!pending || pending.id !== trip.currentId) return;
  var text = pending.text;
  pending = null;
  openDrawer(fab);
  sendText(text);
}
