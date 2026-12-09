// The Sign in page (email → Send code → six code boxes → Verify) and the account corner of the top bar
// (signed out: Sign in; signed in: an initials avatar with a menu of the email and Sign out)

import { el, avatar } from './ui.js';
import { sendCode, verifyCode, signOut } from './supabase.js';

var RESEND_S = 30;
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

var why = document.getElementById('signinWhy');
var emailForm = document.getElementById('emailForm');
var email = document.getElementById('email');
var emailErr = document.getElementById('emailErr');
var sendBtn = document.getElementById('sendBtn');
var codeForm = document.getElementById('codeForm');
var codeSent = document.getElementById('codeSent');
var boxesEl = document.getElementById('codeBoxes');
var codeErr = document.getElementById('codeErr');
var verifyBtn = document.getElementById('verifyBtn');

var boxes = [];
var sentTo = '';       // the address the last code went to
var countdown = 0;     // the resend timer

function showErr(p, input, text) {
  p.textContent = text;
  p.hidden = !text;
  if (!input) return;
  if (text) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

// ---------- Code boxes ----------

// Puts digits into the boxes from box k on, and focuses the box after the last one filled
function fill(k, digits) {
  for (var j = 0; j < digits.length && k + j < boxes.length; j++) boxes[k + j].value = digits[j];
  boxes[Math.min(k + digits.length, boxes.length - 1)].focus();
}

function makeBoxes() {
  for (var k = 0; k < 6; k++) {
    var b = el('input', 'code-box');
    b.inputMode = 'numeric';
    b.autocomplete = k === 0 ? 'one-time-code' : 'off';
    b.setAttribute('aria-label', 'Digit ' + (k + 1) + ' of 6');
    boxes.push(b);
    boxesEl.appendChild(b);
  }
  boxes.forEach(function (b, k) {
    b.addEventListener('input', function () {
      var digits = b.value.replace(/\D/g, '');
      b.value = '';
      showErr(codeErr, null, '');
      if (digits) fill(k, digits.split('')); // one digit typed, or a whole code filled in by the phone
    });
    b.addEventListener('paste', function (e) {
      e.preventDefault();
      var digits = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6);
      if (digits) fill(digits.length === 6 ? 0 : k, digits.split(''));
    });
    b.addEventListener('keydown', function (e) {
      if (e.key === 'Backspace' && !b.value && k > 0) {
        e.preventDefault();
        boxes[k - 1].value = '';
        boxes[k - 1].focus();
      }
    });
  });
}

// ---------- Send and verify ----------

// The send button waits 30 s before another code can be sent
function startCountdown() {
  var left = RESEND_S;
  clearInterval(countdown);
  sendBtn.disabled = true;
  sendBtn.textContent = 'Send a new code in ' + left + ' s';
  countdown = setInterval(function () {
    left--;
    if (left > 0) {
      sendBtn.textContent = 'Send a new code in ' + left + ' s';
      return;
    }
    clearInterval(countdown);
    sendBtn.disabled = false;
    sendBtn.textContent = 'Send a new code';
  }, 1000);
}

emailForm.addEventListener('submit', async function (e) {
  e.preventDefault();
  var address = email.value.trim();
  if (!EMAIL_RE.test(address)) {
    showErr(emailErr, email, 'That doesn’t look like an email.');
    email.focus();
    return; // nothing sent
  }
  showErr(emailErr, email, '');
  sendBtn.disabled = true;
  sendBtn.textContent = 'Sending…';
  try {
    await sendCode(address);
  } catch (err) {
    sendBtn.disabled = false;
    sendBtn.textContent = sentTo ? 'Send a new code' : 'Send code';
    showErr(emailErr, null, err.status === 429
      ? 'Too many codes for now. Wait a minute, then send a new one.'
      : 'Couldn’t send the code. Check your connection, then try again.');
    return;
  }
  sentTo = address;
  codeSent.textContent = 'Code sent to ' + address + '.';
  codeForm.hidden = false;
  boxes.forEach(function (b) { b.value = ''; });
  showErr(codeErr, null, '');
  boxes[0].focus();
  startCountdown();
});

// done(user) runs after a successful sign-in
export function setupSignIn(done) {
  makeBoxes();
  codeForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    var code = boxes.map(function (b) { return b.value; }).join('');
    if (!/^\d{6}$/.test(code)) {
      showErr(codeErr, null, 'Enter the 6-digit code.');
      boxes[Math.min(code.length, 5)].focus();
      return; // nothing sent
    }
    verifyBtn.disabled = true;
    verifyBtn.textContent = 'Checking…';
    var user = null;
    try {
      user = await verifyCode(sentTo, code);
    } catch (err) {
      showErr(codeErr, null, err.message === 'offline'
        ? 'Couldn’t reach the sign-in service. Check your connection, then try again.'
        : 'That code didn’t work. Check it or send a new one.');
    } finally {
      verifyBtn.disabled = false;
      verifyBtn.textContent = 'Verify';
    }
    if (user) done(user);
  });
}

// Shows the Sign in page fresh. reason: a line above the form ("Sign in to save this trip."), or null.
export function showSignIn(reason) {
  why.textContent = reason || '';
  why.hidden = !reason;
  showErr(emailErr, email, '');
  showErr(codeErr, null, '');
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
