// Inviting and the trip's members: the avatars in the top bar, and the Invite modal (email, Send invite, the
// member list with "Joined" or "Invited · Cancel", then Share view link from share.js). Inviting adds an
// invites row (RLS: members only), then asks Supabase Auth to email that address (its sign-in-code email, whose
// template says: sign up with this email); accept_invites() adds the person when they sign in with it. No email
// is sent from our own code.

import { el, avatar, avatarRow, warnBox, toast, modal } from './ui.js';
import { listMembers, listInvites, addInvite, cancelInvite, logActivity } from './data.js';
import { sendInvite, userName } from './supabase.js';
import { trip } from './planner.js';
import { sharePanel } from './share.js';

var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
var SEND_ERR = 'Couldn’t send the invite. Check your connection, then try again.';

var membersEl = document.getElementById('members');
var inviteBtn = document.getElementById('inviteBtn');

// The member avatars in the top bar ([] hides them)
export function showMembers(members) {
  membersEl.replaceChildren();
  membersEl.hidden = !members.length;
  if (members.length) membersEl.appendChild(avatarRow(members));
}

function field(labelText, input, err) {
  var f = el('div', 'field');
  var label = el('label', 'label', labelText);
  label.htmlFor = input.id;
  f.appendChild(label);
  f.appendChild(input);
  f.appendChild(err);
  return f;
}

function textButton(text, fn) {
  var b = el('button', 'btn-text', text);
  b.type = 'button';
  b.addEventListener('click', fn);
  return b;
}

// The Invite modal for the open trip
function openInvite() {
  var id = trip.currentId;
  var members = [];
  var seq = 0;

  var form = el('form', 'invite-form');
  form.noValidate = true;
  var input = el('input');
  input.id = 'inviteEmail';
  input.type = 'email';
  input.autocomplete = 'off';
  input.inputMode = 'email';
  input.setAttribute('aria-describedby', 'inviteErr');
  var err = el('p', 'err');
  err.id = 'inviteErr';
  err.hidden = true;
  form.appendChild(field('Email', input, err));
  var send = el('button', 'btn-primary', 'Send invite');
  send.type = 'submit';
  form.appendChild(send);
  var status = el('div', 'status');
  status.setAttribute('aria-live', 'polite');
  var list = el('ul', 'member-list');
  var body = el('div', 'invite');
  body.appendChild(form);
  body.appendChild(status);
  body.appendChild(list);
  body.appendChild(sharePanel(id));

  function showErr(text) {
    err.textContent = text || '';
    err.hidden = !text;
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function row(email, k, state, onCancel) {
    var li = el('li', 'member');
    var a = avatar(email, k % 7 + 1);
    a.setAttribute('aria-hidden', 'true');
    li.appendChild(a);
    li.appendChild(el('span', 'member-email', email));
    var right = el('span', 'member-state soft', state);
    if (onCancel) right.appendChild(textButton('Cancel', onCancel));
    li.appendChild(right);
    return li;
  }

  async function load() {
    var mine = ++seq;
    var data;
    try {
      data = await Promise.all([listMembers(id), listInvites(id)]);
    } catch (e) {
      if (mine !== seq) return;
      list.replaceChildren(warnBox('Couldn’t load the members. Check your connection.', load));
      return;
    }
    if (mine !== seq) return;
    members = data[0];
    showMembers(members);
    list.replaceChildren();
    members.forEach(function (m, k) { list.appendChild(row(m.email, k, 'Joined')); });
    data[1].forEach(function (inv, k) {
      list.appendChild(row(inv.email, members.length + k, 'Invited · ', function () { cancel(inv); }));
    });
  }

  async function cancel(inv) {
    status.replaceChildren();
    try {
      await cancelInvite(inv.id);
    } catch (e) {
      status.replaceChildren(warnBox('Couldn’t cancel the invite. Check your connection, then try again.'));
      return;
    }
    load();
  }

  // Emails the invite; the invite row is already there, so Retry only sends the email again
  async function email(address) {
    try {
      await sendInvite(address);
    } catch (e) {
      status.replaceChildren(warnBox(e.status === 429
        ? 'Invited, but the email didn’t go out: too many emails for now. Try again in a minute.'
        : 'Invited, but the email didn’t go out. Check your connection, then try again.', function () {
        status.replaceChildren();
        email(address);
      }));
      return;
    }
    toast('Invite sent to ' + address + '.');
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    var address = input.value.trim().toLowerCase();
    status.replaceChildren();
    if (!EMAIL_RE.test(address)) { showErr('That doesn’t look like an email.'); input.focus(); return; }
    if (members.some(function (m) { return String(m.email).toLowerCase() === address; })) {
      showErr('Already on this trip.');
      input.focus();
      return;
    }
    showErr(null);
    send.disabled = true;
    send.textContent = 'Sending…';
    var fresh = true;
    try {
      await addInvite(id, address);
    } catch (x) {
      if (x.code === '23505') fresh = false; // already invited: send the email again
      else {
        status.replaceChildren(warnBox(SEND_ERR));
        send.disabled = false;
        send.textContent = 'Send invite';
        return;
      }
    }
    if (fresh) {
      try {
        await logActivity(id, userName() + ' invited ' + address);
      } catch (x) {
        // the invite is made; only its activity line is missing
      }
    }
    input.value = '';
    load();
    await email(address);
    send.disabled = false;
    send.textContent = 'Send invite';
  });
  input.addEventListener('input', function () { showErr(null); });

  modal('Invite', body, inviteBtn);
  input.focus();
  load();
}

export function setupInvite() {
  inviteBtn.addEventListener('click', openInvite);
}
