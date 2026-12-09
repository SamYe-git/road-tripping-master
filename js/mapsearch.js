// Search any place: the floating box on top of the map. Picking a place adds it to the trip.

import { el, icon, warnBox } from './ui.js';
import { placeSearch } from './search.js';

export var DRIVE_ERR = 'Couldn’t get drive times. Check your connection.';

// The box. near() gives the point to rank searches around (or null); addStop(place) adds the picked place
// and rejects when drive times can't be had.
export function searchBox(near, addStop) {
  var box = el('div', 'map-search');
  var wrap = el('div', 'input-wrap search-wrap');
  wrap.appendChild(icon('search'));
  var input = el('input');
  input.id = 'mapq';
  input.autocomplete = 'off';
  input.placeholder = 'Search any place…';
  input.setAttribute('aria-label', 'Search any place');
  wrap.appendChild(input);
  var list = el('div', 'results');
  list.setAttribute('aria-live', 'polite');
  var err = el('p', 'err');
  err.hidden = true;
  var status = el('div', 'status');
  status.setAttribute('aria-live', 'polite');
  box.appendChild(wrap);
  box.appendChild(list);
  box.appendChild(err);
  box.appendChild(status);

  async function add(place) {
    status.replaceChildren();
    try {
      await addStop(place);
      search.set(null);
    } catch (e) {
      status.replaceChildren(warnBox(DRIVE_ERR, function () { add(place); }));
    }
  }
  var search = placeSearch(input, list, err, near, add);
  input.addEventListener('input', function () { status.replaceChildren(); });
  return box;
}
