// Day cards: the card (day badge, date, "from → to", hours bar, warnings), the time fields on a stop
// (a Quick stop's minutes, a Stay's Leave on), and dragging a stop to a new place

import { el, icon, dateField } from './ui.js';
import { clock, dayDate, hm, stayErrText, legUrl } from './plan.js';
import { miles, duration } from './route.js';

var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
var LIFT_PX = 4;           // a drag starts once the pointer moves this far
var EDGE_PX = 48;          // dragging this close to the list's top or bottom scrolls it
var SCROLL_PX = 12;        // per frame

// A day's color, 1 to 7, repeating after 7 (the dc1 … dc7 classes)
export function dayColor(index) {
  return index % 7 + 1;
}

var askFix = null;          // (text, button) => opens the copilot with the request filled in

// Sets what Ask copilot to fix does (copilot.js)
export function onAskFix(fn) {
  askFix = fn;
}

// ---------- Day card ----------

// The card for one day: its rows go in .body; fillDay() writes the date, hours bar and warnings.
// onShow runs when the header is clicked (fits the map to the day). draft: a day the copilot's draft changes
// (sky outline and a Draft pill).
export function dayCard(day, onShow, draft) {
  var card = el('section', 'day-card dc' + dayColor(day.index) + (draft ? ' draft' : ''));
  var h = el('h2', 'day-h');
  var head = el('button', 'day-head');
  head.type = 'button';
  head.title = 'Show this day on the map';
  var top = el('span', 'day-top');
  top.appendChild(el('span', 'badge', 'Day ' + (day.index + 1)));
  var date = el('span', 'day-date');
  top.appendChild(date);
  if (draft) top.appendChild(el('span', 'pill-draft', 'Draft'));
  head.appendChild(top);
  head.appendChild(el('span', 'day-title', day.from + ' → ' + day.to));
  head.addEventListener('click', onShow);
  h.appendChild(head);
  card.appendChild(h);
  var meter = el('div', 'meter');
  card.appendChild(meter);
  var body = el('div', 'day-body');
  card.appendChild(body);
  return { card: card, body: body, date: date, meter: meter };
}

// The date, then the hours bar against the limit (all bars share one scale, so days compare) and the
// day's warnings; a loading line while the drive times aren't known yet. viewOnly: the warnings have no
// Ask copilot to fix (the view link).
export function fillDay(c, day, limit, scale, viewOnly) {
  c.date.textContent = day.date != null ? dayDate(day.date) : '';
  if (day.driveMinutes == null) {
    var box = el('div', 'loading-box');
    box.appendChild(el('p', 'hint', 'Getting drive times…'));
    box.appendChild(el('span', 'skeleton'));
    c.meter.replaceChildren(box);
    return;
  }
  c.meter.replaceChildren(hoursBar(day.driveMinutes, limit, scale));
  var over = null, late = null;
  day.warnings.forEach(function (w) {
    if (w.kind === 'over_limit') over = w;
    if (w.kind === 'late') late = w;
  });
  var n = 'Day ' + (day.index + 1);
  if (over) {
    c.meter.appendChild(warning(hm(over.minutes) + ' · over your ' + hm(over.limit) + ' limit', 'over',
      viewOnly ? null : n + ' is over my ' + hm(over.limit) + ' limit. Fix it.'));
  } else {
    c.meter.appendChild(el('p', 'hours-label', hm(day.driveMinutes) + ' of ' + hm(limit)));
  }
  if (late) {
    var at = clock(new Date(late.at), new Date(day.date));
    c.meter.appendChild(warning('Arrives at ' + at + '. Consider stopping earlier.', null,
      viewOnly ? null : n + ' arrives too late (' + at + '). Fix it.'));
  }
}

// 8px bar: fill up to the hours driven, a tick at the limit; over the limit the fill runs past the tick
function hoursBar(min, limit, scale) {
  var bar = el('div', min > limit ? 'hours over' : 'hours');
  bar.setAttribute('aria-hidden', 'true'); // the label under it says the same
  var fill = el('span', 'hours-fill');
  fill.style.width = (min / scale * 100) + '%';
  var tick = el('span', 'hours-tick');
  tick.style.left = 'calc(' + (limit / scale * 100) + '% - 1px)';
  bar.appendChild(fill);
  bar.appendChild(tick);
  return bar;
}

// A warning with Ask copilot to fix, which opens the copilot with ask filled in (no button when ask is null)
function warning(text, cls, ask) {
  var box = el('div', 'day-warn');
  box.appendChild(el('p', cls, text));
  if (ask == null) return box;
  var b = el('button', 'btn-text', 'Ask copilot to fix');
  b.type = 'button';
  b.addEventListener('click', function () { if (askFix) askFix(ask, b); });
  box.appendChild(b);
  return box;
}

// Total miles and drive time over the day cards. total: { distance (m), duration (s) }
export function summary(total) {
  var sum = el('div', 'summary');
  [[miles(total.distance), 'Total'], [duration(total.duration), 'Driving']].forEach(function (x) {
    var d = el('div');
    d.appendChild(el('span', 'label', x[1]));
    d.appendChild(el('b', null, x[0]));
    sum.appendChild(d);
  });
  return sum;
}

// The connector between stops a and b: dashed line, "1 h 25 m · 68 mi", + and the Google Maps link.
// l: the leg { distance, duration }, null while the route loads (only the dashed line).
// open: the add-stop card is open here; onPlus runs when + is clicked.
export function legLine(a, b, l, open, onPlus) {
  var leg = el('div', 'leg');
  leg.appendChild(el('span', 'rail'));
  if (!l) return leg;
  var info = el('div', 'leg-info');
  info.appendChild(el('span', 'clock soft', duration(l.duration) + ' · ' + miles(l.distance)));

  var plus = el('button', 'plus');
  plus.type = 'button';
  plus.setAttribute('aria-label', 'Add a stop between ' + a.name + ' and ' + b.name);
  plus.setAttribute('aria-expanded', String(open));
  var dot = el('span', 'plus-dot');
  dot.appendChild(icon('plus', 16));
  plus.appendChild(dot);
  plus.addEventListener('click', onPlus);
  info.appendChild(plus);

  var link = el('a', 'icon-btn');
  link.href = legUrl(a, b);
  link.target = '_blank';
  link.rel = 'noopener';
  link.title = 'Directions in Google Maps';
  link.setAttribute('aria-label', 'Directions from ' + a.name + ' to ' + b.name + ' in Google Maps');
  link.appendChild(icon('map'));
  info.appendChild(link);

  leg.appendChild(info);
  return leg;
}

// ---------- Time fields ----------

// A Quick stop's minutes, as a "45 min" pill. onChange runs after a valid change.
export function minutesField(s, onChange) {
  var wrap = el('label', 'mins-pill');
  var input = el('input');
  input.type = 'number';
  input.min = '0';
  input.step = '1';
  input.inputMode = 'numeric';
  input.setAttribute('aria-label', 'Minutes at ' + s.name);
  input.value = s.minutes == null ? '' : String(s.minutes);
  wrap.appendChild(input);
  wrap.appendChild(document.createTextNode('min'));
  var err = el('p', 'err', 'Enter minutes as 0 or more.');
  err.hidden = true;

  input.addEventListener('input', function () {
    var raw = input.value.trim();
    var n = Number(raw);
    if (input.validity.badInput || (raw !== '' && !(n >= 0))) {
      input.setAttribute('aria-invalid', 'true');
      err.hidden = false;
      return; // times keep their last valid values
    }
    input.removeAttribute('aria-invalid');
    err.hidden = true;
    s.minutes = raw === '' ? null : n;
    onChange();
  });
  return { label: wrap, err: err };
}

// The "Leave on" field on a Stay. arrival() gives { at (ms or null), day (Date the time is shown against) }.
export function leaveOnField(s, arrival, onChange) {
  var wrap = el('label', 'field');
  wrap.appendChild(el('span', 'label', 'Leave on'));
  var input = el('input');
  input.type = 'datetime-local';
  input.value = s.leave_at || '';
  wrap.appendChild(dateField(input));
  var err = el('p', 'err');
  err.hidden = true;

  input.addEventListener('input', function () {
    var a = arrival();
    if (input.value && a.at != null && new Date(input.value).getTime() < a.at) {
      input.setAttribute('aria-invalid', 'true');
      err.textContent = stayErrText(a.at, a.day);
      err.hidden = false;
      return; // times keep their last valid values
    }
    input.removeAttribute('aria-invalid');
    s.leave_at = input.value || null;
    onChange();
  });
  return { label: wrap, err: err };
}

// ---------- Drag to reorder ----------

// The grip on a middle stop's row. host holds every row. Dragging moves the stop among the middle stops,
// within or across days: onMove(from, to) with indexes into the trip's stops.
export function grip(row, host, onMove) {
  var g = el('span', 'grip');
  g.appendChild(icon('grip', 16));
  g.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    e.preventDefault();
    drag(e, g, row, host, onMove);
  });
  return g;
}

function drag(e, g, row, host, onMove) {
  var rows = Array.prototype.slice.call(host.querySelectorAll('.stop[data-mid]'));
  var all = host.querySelectorAll('.stop');
  var from = rows.indexOf(row);
  var others = rows.filter(function (r) { return r !== row; });
  var targets = others.concat([all[all.length - 1]]); // the gap opens before one of these (or the Destination)
  var scroller = scrollerOf(host);
  var rect = row.getBoundingClientRect();
  var grabY = e.clientY - rect.top;
  var startY = e.clientY;
  var lastY = e.clientY;
  // The other rows' middles in the list's own coordinates, measured once: a row hops when the pointer passes it
  var mids = others.map(function (r) {
    var b = r.getBoundingClientRect();
    return b.top + b.height / 2 + scroller.scrollTop;
  });
  var slot = from;
  var ghost = null, gap = null, frame = 0, done = false;
  g.setPointerCapture(e.pointerId);

  function lift() {
    ghost = row.cloneNode(true);
    ghost.classList.add('lifted');
    ghost.removeAttribute('tabindex');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.left = rect.left + 'px';
    ghost.style.width = rect.width + 'px';
    document.body.appendChild(ghost);
    gap = openGap(row, rect.height, false);
    row.classList.add('drag-src');
    document.body.classList.add('dragging');
    frame = requestAnimationFrame(edgeScroll);
  }

  function place() {
    ghost.style.top = (lastY - grabY) + 'px';
    var y = lastY + scroller.scrollTop;
    var k = mids.filter(function (m) { return m < y; }).length;
    if (k === slot) return;
    slot = k;
    closeGap(gap);
    gap = openGap(k === from ? row : targets[k], rect.height, true);
  }

  function edgeScroll() {
    var top, bottom;
    if (scroller === document.scrollingElement) {
      top = document.querySelector('.topbar').getBoundingClientRect().bottom;
      bottom = innerHeight;
    } else {
      var r = scroller.getBoundingClientRect();
      top = r.top;
      bottom = r.bottom;
    }
    var step = lastY < top + EDGE_PX ? -SCROLL_PX : lastY > bottom - EDGE_PX ? SCROLL_PX : 0;
    if (step) {
      scroller.scrollTop += step;
      place();
    }
    frame = requestAnimationFrame(edgeScroll);
  }

  function move(ev) {
    lastY = ev.clientY;
    if (!ghost) {
      if (Math.abs(lastY - startY) < LIFT_PX) return;
      lift();
    }
    place();
  }

  function end(ev) {
    if (done) return;
    done = true;
    g.removeEventListener('pointermove', move);
    g.removeEventListener('pointerup', end);
    g.removeEventListener('pointercancel', end);
    g.removeEventListener('lostpointercapture', end);
    if (!ghost) return;
    cancelAnimationFrame(frame);
    ghost.remove();
    host.querySelectorAll('.drop-gap').forEach(function (x) { x.remove(); });
    row.classList.remove('drag-src');
    document.body.classList.remove('dragging');
    // the rows may have been redrawn meanwhile (a route landed): then the drop is dropped
    if (ev.type === 'pointerup' && slot !== from && row.isConnected) onMove(from + 1, slot + 1);
  }

  g.addEventListener('pointermove', move);
  g.addEventListener('pointerup', end);
  g.addEventListener('pointercancel', end);
  g.addEventListener('lostpointercapture', end);
}

// The element that scrolls the list: the day list on wide screens, the page on a phone
function scrollerOf(node) {
  for (var n = node.parentElement; n; n = n.parentElement) {
    var o = getComputedStyle(n).overflowY;
    if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return document.scrollingElement;
}

// An empty slot the height of the dragged row, opening with --slow (at once with reduced motion)
function openGap(before, h, animate) {
  var gap = el('div', 'drop-gap');
  gap.setAttribute('aria-hidden', 'true');
  var grow = animate && !still;
  gap.style.height = (grow ? 0 : h) + 'px';
  before.before(gap);
  if (grow) {
    gap.getBoundingClientRect(); // lay out at 0 first, so the height transitions
    gap.style.height = h + 'px';
  }
  return gap;
}

function closeGap(gap) {
  if (still) { gap.remove(); return; }
  gap.style.height = '0px';
  gap.addEventListener('transitionend', function () { gap.remove(); }, { once: true });
}
