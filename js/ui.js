// Small shared UI helpers: elements, icons, states, toasts, pills

export function el(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// Line icons (24 × 24, 1.75px stroke, drawn in currentColor)
var ICONS = {
  bed: ['M3 6v13', 'M3 15h18v4', 'M21 15v-2a3 3 0 0 0-3-3h-8v5', 'M6.5 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z'],
  plus: ['M12 5v14', 'M5 12h14'],
  map: ['M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z', 'M9 4v14', 'M15 6v14'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  calendar: ['M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M3 10h18', 'M8 3v4', 'M16 3v4']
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
  [['stay', 'Stay'], ['quick', 'Quick stop']].forEach(function (t) {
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
