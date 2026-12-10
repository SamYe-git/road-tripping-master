// Share view link, in the Invite panel: a switch "View link on" (trips.is_shared), the link
// <origin>/#/share/<share_id> in a read-only field with Copy, and New link (a new random share_id, so the old
// link stops working). Any member can change it (the trips update policy).

import { el, warnBox, toast } from './ui.js';
import { getShare, updateShare } from './data.js';

var LOAD_ERR = 'Couldn’t load the view link. Check your connection.';
var SAVE_ERR = 'Couldn’t change the view link. Check your connection, then try again.';

function linkOf(shareId) {
  return location.origin + location.pathname + '#/share/' + shareId;
}

function button(cls, text) {
  var b = el('button', cls, text);
  b.type = 'button';
  return b;
}

// The Share view link section for the trip tripId
export function sharePanel(tripId) {
  var share = null;           // { share_id, is_shared } as saved

  var box = el('section', 'share');
  box.setAttribute('aria-labelledby', 'shareTitle');
  var title = el('h3', 'share-title', 'Share view link');
  title.id = 'shareTitle';
  box.appendChild(title);
  box.appendChild(el('p', 'hint', 'Anyone with the link sees the plan and map, read only, without signing in.'));

  var label = el('label', 'switch');
  var toggle = el('input');
  toggle.type = 'checkbox';
  toggle.setAttribute('role', 'switch');
  toggle.disabled = true;
  label.appendChild(toggle);
  label.appendChild(el('span', null, 'View link on'));
  box.appendChild(label);

  var row = el('div', 'share-link');
  var field = el('input');
  field.readOnly = true;
  field.setAttribute('aria-label', 'View link');
  var copy = button('btn-secondary', 'Copy');
  row.appendChild(field);
  row.appendChild(copy);
  box.appendChild(row);
  var renew = button('btn-text', 'New link');
  box.appendChild(renew);

  var status = el('div', 'status');
  status.setAttribute('aria-live', 'polite');
  box.appendChild(status);

  function paint() {
    var on = !!share && share.is_shared;
    toggle.checked = on;
    toggle.disabled = !share;
    row.hidden = !on;
    renew.hidden = !on;
    renew.disabled = false;
    field.value = share ? linkOf(share.share_id) : '';
  }

  async function load() {
    status.replaceChildren();
    try {
      share = await getShare(tripId);
    } catch (e) {
      status.replaceChildren(warnBox(LOAD_ERR, load));
      return;
    }
    paint();
  }

  // Saves fields; resolves to true when saved. On failure the switch and link show what is saved.
  async function change(fields) {
    toggle.disabled = true;
    renew.disabled = true;
    status.replaceChildren();
    try {
      share = await updateShare(tripId, fields);
    } catch (e) {
      status.replaceChildren(warnBox(SAVE_ERR));
      paint();
      return false;
    }
    paint();
    return true;
  }

  toggle.addEventListener('change', async function () {
    if (await change({ is_shared: toggle.checked })) toast(share.is_shared ? 'View link on.' : 'View link off.');
  });
  renew.addEventListener('click', async function () {
    if (await change({ share_id: crypto.randomUUID() })) toast('New link made. The old one no longer works.');
  });
  copy.addEventListener('click', async function () {
    status.replaceChildren();
    try {
      await navigator.clipboard.writeText(field.value);
    } catch (e) {
      field.select();
      status.replaceChildren(warnBox('Couldn’t copy. The link is selected: copy it with your keyboard.'));
      return;
    }
    toast('Link copied.');
  });

  paint();
  load();
  return box;
}
