// The Sign in page (the sign-in form from authform.js in a card) and the account corner of the top bar
// (signed out: Sign in; signed in: an initials avatar with a menu of the email and Sign out)

import { avatar } from './ui.js';
import { signOut } from './supabase.js';
import { authForm } from './authform.js';

var form = null;

// done(user) runs after a successful sign-in
export function setupSignIn(done) {
  form = authForm({ done: done });
  document.getElementById('signinForm').appendChild(form.root);
}

// Shows the Sign in page fresh. reason: a line above the form ("Sign in to save this trip."), or null.
export function showSignIn(reason) {
  form.reset(reason);
}

// ---------- Account corner of the top bar ----------

var signInBtn = document.getElementById('signInBtn');
var account = document.getElementById('account');
var avatarBtn = document.getElementById('avatarBtn');
var menu = document.getElementById('accountMenu');
var menuEmail = document.getElementById('accountEmail');
var signOutBtn = document.getElementById('signOutBtn');
var menuErr = document.getElementById('accountErr');

function openMenu(on) {
  menu.hidden = !on;
  avatarBtn.setAttribute('aria-expanded', String(on));
  if (on) signOutBtn.focus();
}

export function setupAccount() {
  signInBtn.addEventListener('click', function () { location.hash = '#/signin'; });
  avatarBtn.addEventListener('click', function () { openMenu(menu.hidden); });
  // Phones: My trips lives in this menu (the top bar has no room for it)
  document.getElementById('menuTrips').addEventListener('click', function () {
    openMenu(false);
    location.hash = '#/trips';
  });
  menu.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    openMenu(false);
    avatarBtn.focus();
  });
  document.addEventListener('click', function (e) {
    if (!menu.hidden && !account.contains(e.target)) openMenu(false);
  });
  signOutBtn.addEventListener('click', async function () {
    menuErr.hidden = true;
    try {
      await signOut();
    } catch (e) {
      menuErr.hidden = false; // the session stays; main.js resets the page on the sign-out event
    }
  });
}

// Shows Sign in, or the avatar and menu for user
export function showAccount(user) {
  signInBtn.hidden = !!user;
  account.hidden = !user;
  openMenu(false);
  if (!user) return;
  var a = avatar(user.email, 1);
  a.setAttribute('aria-hidden', 'true');
  avatarBtn.replaceChildren(a);
  avatarBtn.setAttribute('aria-label', 'Account: ' + user.email);
  menuEmail.textContent = user.email;
}
