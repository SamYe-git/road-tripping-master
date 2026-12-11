// Small shared UI helpers: elements, icons, states, toasts, pills, modals

export function el(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// Line icons (24 × 24, 1.75px stroke, drawn in currentColor)
var ICONS = {
  car: ['M2 16v-3.5L4.5 8h9l4 4.5H21a1 1 0 0 1 1 1V16', 'M6.5 16a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0', 'M15.5 16a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0', 'M9.5 16h6'],
  bed: ['M3 6v13', 'M3 15h18v4', 'M21 15v-2a3 3 0 0 0-3-3h-8v5', 'M6.5 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z'],
  plus: ['M12 5v14', 'M5 12h14'],
  flag: ['M5 21V4', 'M5 4h12l-2.5 4.5L17 13H5'],
  map: ['M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z', 'M9 4v14', 'M15 6v14'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  calendar: ['M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M3 10h18', 'M8 3v4', 'M16 3v4'],
  grip: ['M8 5.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M14 5.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M8 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M14 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M8 18.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0', 'M14 18.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0']
};

export function icon(name, size) {
  var ns = 'http://www.w3.org/2000/svg';
  var s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', String(size || 20));
  s.setAttribute('height', String(size || 20));
  s.setAttribute('class', 'icon');
  s.setAttribute('aria-hidden', 'true');
  ICONS[name].forEach(function (d) {
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    s.appendChild(p);
  });
  return s;
}

// Error box: the message, and Retry when onRetry is given
export function warnBox(text, onRetry) {
  var box = el('div', 'warn-box');
  box.setAttribute('role', 'alert');
  box.appendChild(el('p', null, text));
  if (onRetry) {
    var b = el('button', 'btn-text', 'Retry');
    b.type = 'button';
    b.addEventListener('click', onRetry);
    box.appendChild(b);
  }
  return box;
}

// Loading: a hint line and skeleton bars
export function loadingBox(text) {
  var box = el('div', 'loading-box');
  box.appendChild(el('p', 'hint', text));
  for (var k = 0; k < 3; k++) box.appendChild(el('span', 'skeleton'));
  return box;
}

// Toast: a short message at the bottom center for 3 s. The live region stays in the page so it is announced.
var toastEl = el('div', 'toast');
toastEl.setAttribute('role', 'status');
document.body.appendChild(toastEl);
var toastTimer = null;

export function toast(text) {
  toastEl.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { toastEl.textContent = ''; }, 3000);
}

// Stay / Quick stop pills. obj.type is set on click, then onChange runs.
export function typePills(obj, onChange) {
  var group = el('div', 'chips');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Stop type');
  [['stay', 'Stay'], ['quick', 'Stop']].forEach(function (t) {
    var c = el('button', 'chip', t[1]);
    c.type = 'button';
    c.dataset.type = t[0];
    c.setAttribute('aria-pressed', String(obj.type === t[0]));
    c.addEventListener('click', function () {
      obj.type = t[0];
      group.querySelectorAll('.chip').forEach(function (b) { b.setAttribute('aria-pressed', String(b === c)); });
      onChange();
    });
    group.appendChild(c);
  });
  return group;
}

// A datetime-local input in the shared date field look (calendar icon on the right)
export function dateField(input) {
  var wrap = el('div', 'input-wrap date-wrap');
  wrap.appendChild(input);
  wrap.appendChild(icon('calendar'));
  return wrap;
}

// A modal panel (Trip settings): a native <dialog>, so Esc closes it and the page behind is inert.
// A click on the backdrop closes it too; focus returns to opener. Returns the dialog (call .close()).
export function modal(title, body, opener) {
  var d = el('dialog', 'modal');
  var inner = el('div', 'modal-inner');
  var h = el('h2', 'modal-title', title);
  h.id = 'modalTitle';
  d.setAttribute('aria-labelledby', h.id);
  inner.appendChild(h);
  inner.appendChild(body);
  d.appendChild(inner);
  d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
  d.addEventListener('close', function () {
    d.remove();
    opener.focus();
  });
  document.body.appendChild(d);
  d.showModal();
  return d;
}

// Says text to screen readers (a move by keyboard or drag)
var sayEl = el('p', 'sr-only');
sayEl.setAttribute('aria-live', 'polite');
document.body.appendChild(sayEl);

export function announce(text) {
  sayEl.textContent = '';
  requestAnimationFrame(function () { sayEl.textContent = text; });
}

// A round avatar with the initials of an email ("sam.ye@…" → "SY", "senyuye@…" → "S"), on day color k (1 to 7)
export function avatar(email, k) {
  var local = String(email || '').split('@')[0];
  var words = local.split(/[^a-zA-Z]+/).filter(Boolean);
  var text = words.length > 1 ? words[0][0] + words[1][0] : (words[0] || local || '?')[0];
  var a = el('span', 'avatar dc' + k, text.toUpperCase());
  a.title = email || '';
  return a;
}

// Member avatars, up to max (4 when not given), then "+2"
export function avatarRow(members, max) {
  var n = max || 4;
  var row = el('div', 'avatars');
  members.slice(0, n).forEach(function (m, k) { row.appendChild(avatar(m.email, k % 7 + 1)); });
  if (members.length > n) row.appendChild(el('span', 'avatar more', '+' + (members.length - n)));
  row.setAttribute('aria-label', members.map(function (m) { return m.email; }).join(', '));
  return row;
}
