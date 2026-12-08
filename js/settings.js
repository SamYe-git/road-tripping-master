// Trip settings: a small panel from the trip name in the top bar. Trip name, start (the same value as the
// Leave field), daily driving limit, drivers' names. Saved with the trip.

import { el, modal, dateField } from './ui.js';
import { limitMinutes, parseDrivers } from './plan.js';
import { trip, tripTitle, applySettings } from './planner.js';

var LIMIT_ERR = 'Pick a limit from 1 to 14 hours.';

export function setupSettings() {
  var btn = document.getElementById('tripName');
  btn.addEventListener('click', function () { open(btn); });
}

function field(labelText, input, id) {
  var wrap = el('div', 'field');
  var lab = el('label', 'label', labelText);
  lab.htmlFor = id;
  input.id = id;
  wrap.appendChild(lab);
  return wrap;
}

function open(opener) {
  var form = el('form', 'settings');
  form.noValidate = true;

  var name = el('input');
  name.autocomplete = 'off';
  name.value = trip.name || '';
  name.placeholder = tripTitle();
  var nameField = field('Trip name', name, 'setName');
  nameField.appendChild(name);
  form.appendChild(nameField);

  var start = el('input');
  start.type = 'datetime-local';
  start.value = trip.start_at || '';
  var startField = field('Start date and time', start, 'setStart');
  startField.appendChild(dateField(start));
  form.appendChild(startField);

  var limit = el('input');
  limit.type = 'number';
  limit.min = '1';
  limit.max = '14';
  limit.step = '0.5';
  limit.inputMode = 'decimal';
  limit.value = String(trip.daily_limit_min / 60);
  var limitField = field('Daily driving limit (hours)', limit, 'setLimit');
  limitField.appendChild(limit);
  var limitErr = el('p', 'err', LIMIT_ERR);
  limitErr.id = 'setLimitErr';
  limitErr.hidden = true;
  limitField.appendChild(limitErr);
  form.appendChild(limitField);

  var drivers = el('input');
  drivers.autocomplete = 'off';
  drivers.value = trip.drivers.join(', ');
  var driversField = field('Drivers', drivers, 'setDrivers');
  driversField.appendChild(drivers);
  var hint = el('p', 'hint', 'Names separated by commas');
  hint.id = 'setDriversHint';
  drivers.setAttribute('aria-describedby', hint.id);
  driversField.appendChild(hint);
  form.appendChild(driversField);

  var row = el('div', 'addrow');
  var save = el('button', 'btn-primary', 'Save');
  save.type = 'submit';
  var cancel = el('button', 'btn-secondary', 'Cancel');
  cancel.type = 'button';
  row.appendChild(save);
  row.appendChild(cancel);
  form.appendChild(row);

  var d = modal('Trip settings', form, opener);
  cancel.addEventListener('click', function () { d.close(); });

  function setInvalid(on) {
    limitErr.hidden = !on;
    if (on) {
      limit.setAttribute('aria-invalid', 'true');
      limit.setAttribute('aria-describedby', limitErr.id);
    } else {
      limit.removeAttribute('aria-invalid');
      limit.removeAttribute('aria-describedby');
    }
  }
  limit.addEventListener('input', function () { setInvalid(false); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var min = limitMinutes(limit.value);
    if (min == null) {
      setInvalid(true);
      limit.focus();
      return; // nothing saved
    }
    applySettings({
      name: name.value.trim() || null,
      start_at: start.value,
      daily_limit_min: min,
      drivers: parseDrivers(drivers.value)
    });
    d.close();
  });
}
