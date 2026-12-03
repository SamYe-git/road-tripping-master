// Small shared UI helpers

export function el(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// A centered message in a container (loading, error)
export function panel(container, cls, title, body, btnText, onBtn) {
  var p = el('div', 'panel ' + cls);
  p.appendChild(el('h2', null, title));
  p.appendChild(el('p', null, body));
  if (btnText) {
    var b = el('button', null, btnText);
    b.type = 'button';
    b.addEventListener('click', onBtn);
    p.appendChild(b);
  }
  container.replaceChildren(p);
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
