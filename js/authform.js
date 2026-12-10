// The sign-in form, used on the Sign in page (and on the landing billboard): Log in with email and password,
// Sign up (confirmed with an emailed 6-digit code), and Forgot password? (a code, then a new password). An email
// that already has an account gets a code to set a password instead of a second account.

import { el } from './ui.js';
import { cleanEmail, isEmail } from './email.js';
import { logIn, signUp, resendSignUp, confirmSignUp, sendReset, verifyReset, setPassword, authError } from './supabase.js';

var MIN_PASSWORD = 8;
var RESEND_S = 30;
var ERR = {
  email: 'That doesn’t look like an email.',
  password: 'Type your password.',
  short: 'Use at least 8 characters.',
  wrong: 'Wrong email or password.',
  code: 'That code didn’t work. Check it or send a new one.',
  busy: 'Too many tries. Wait a minute and try again.',
  offline: 'Can’t reach the sign-in service. Check your connection.'
};
var forms = 0;  // ids stay unique when two forms are on the page

function input(id, type, autocomplete) {
  var i = el('input');
  i.id = id;
  i.type = type;
  i.autocomplete = autocomplete;
  if (type === 'email') i.inputMode = 'email';
  return i;
}

function field(labelText, inp) {
  var f = el('div', 'field');
  var label = el('label', 'label', labelText);
  label.htmlFor = inp.id;
  f.append(label, inp);
  return f;
}

function button(cls, text, type) {
  var b = el('button', cls, text);
  b.type = type || 'button';
  return b;
}

// opts.done(user) runs after a successful sign-in. Returns { root, reset(reason), focus() }.
export function authForm(opts) {
  var id = 'auth' + (++forms) + '-';
  var root = el('div', 'auth');
  var why = el('p', 'hint');
  why.hidden = true;

  // ---------- Log in / Sign up ----------
  var login = el('form', 'auth-form');
  login.noValidate = true;
  var email = input(id + 'email', 'email', 'email');
  var password = input(id + 'password', 'password', 'current-password');
  var loginErr = el('p', 'err');
  loginErr.setAttribute('role', 'alert');
  var logInBtn = button('btn-primary', 'Log in', 'submit');
  var signUpBtn = button('btn-secondary', 'Sign up');
  var forgotBtn = button('btn-text auth-link', 'Forgot password?');
  login.append(field('Email', email), field('Password', password), loginErr, logInBtn, signUpBtn, forgotBtn);

  // ---------- Forgot password: the email, then a code ----------
  var forgot = el('form', 'auth-form');
  forgot.noValidate = true;
  var forgotHint = el('p', 'hint', 'We’ll email you a code to set a new password.');
  var forgotEmail = input(id + 'forgot-email', 'email', 'email');
  var forgotErr = el('p', 'err');
  forgotErr.setAttribute('role', 'alert');
  var sendResetBtn = button('btn-primary', 'Send code', 'submit');
  var forgotBack = button('btn-text auth-link', 'Back');
  forgot.append(forgotHint, field('Email', forgotEmail), forgotErr, sendResetBtn, forgotBack);

  // ---------- The code (and, for a reset, the new password) ----------
  var code = el('form', 'auth-form');
  code.noValidate = true;
  var codeSent = el('p', 'hint');
  codeSent.setAttribute('role', 'status');
  var codeSet = el('fieldset', 'code');
  codeSet.appendChild(el('legend', 'label', '6-digit code'));
  var boxesEl = el('div', 'code-boxes');
  codeSet.appendChild(boxesEl);
  var newPassword = input(id + 'new-password', 'password', 'new-password');
  var newField = field('New password', newPassword);
  var codeErr = el('p', 'err');
  codeErr.setAttribute('role', 'alert');
  var verifyBtn = button('btn-primary', 'Verify', 'submit');
  var resendBtn = button('btn-text auth-link', 'Send a new code');
  var knowBtn = button('btn-text auth-link', 'Know your password? Log in');
  var codeBack = button('btn-text auth-link', 'Back');
  code.append(codeSent, codeSet, newField, codeErr, verifyBtn, resendBtn, knowBtn, codeBack);

  root.append(why, login, forgot, code);

  var boxes = [];
  var sentTo = '';        // the address the codes go to
  var purpose = 'signup'; // what the code is for: 'signup' or 'reset'
  var verified = false;   // a reset code already worked: only the new password is left
  var countdown = 0;

  function say(p, text, inp) {
    p.textContent = text || '';
    p.hidden = !text;
    if (!inp) return;
    if (text) inp.setAttribute('aria-invalid', 'true');
    else inp.removeAttribute('aria-invalid');
  }

  function busy(btn, on, text) {
    btn.disabled = on;
    btn.textContent = text;
  }

  // The message for a failed call; fallback for errors with no message of their own
  function message(err, fallback) {
    var kind = authError(err);
    if (kind === 'offline') return ERR.offline;
    if (kind === 'busy') return ERR.busy;
    if (kind === 'weak') return ERR.short;
    return fallback;
  }

  function view(name) {
    login.hidden = name !== 'login';
    forgot.hidden = name !== 'forgot';
    code.hidden = name !== 'code';
    clearInterval(countdown);
    [[loginErr, email], [loginErr, password], [forgotErr, forgotEmail], [codeErr, newPassword]].forEach(function (p) { say(p[0], '', p[1]); });
  }

  // ---------- Code boxes ----------

  // Puts digits into the boxes from box k on, and focuses the box after the last one filled
  function fill(k, digits) {
    for (var j = 0; j < digits.length && k + j < boxes.length; j++) boxes[k + j].value = digits[j];
    boxes[Math.min(k + digits.length, boxes.length - 1)].focus();
    ready();
  }
  function typed() { return boxes.map(function (b) { return b.value; }).join(''); }
  function ready() { verifyBtn.disabled = !verified && !/^\d{6}$/.test(typed()); }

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
      say(codeErr, '');
      if (digits) fill(k, digits.split('')); // one digit typed, or a whole code filled in by the phone
      else ready();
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
        ready();
      }
    });
  });

  // Send a new code waits 30 s after each code
  function startCountdown() {
    var left = RESEND_S;
    clearInterval(countdown);
    resendBtn.setAttribute('aria-disabled', 'true');
    resendBtn.textContent = 'Send a new code in ' + left + ' s';
    countdown = setInterval(function () {
      left--;
      if (left > 0) {
        resendBtn.textContent = 'Send a new code in ' + left + ' s';
        return;
      }
      clearInterval(countdown);
      resendBtn.removeAttribute('aria-disabled');
      resendBtn.textContent = 'Send a new code';
    }, 1000);
  }

  // The code step: kind 'signup' or 'reset'; text: the line above the boxes
  function showCode(kind, address, text) {
    view('code');
    purpose = kind;
    sentTo = address;
    verified = false;
    codeSent.textContent = text;
    boxes.forEach(function (b) { b.value = ''; b.disabled = false; });
    newPassword.value = '';
    newField.hidden = kind !== 'reset';
    knowBtn.hidden = !/already has an account/.test(text);
    verifyBtn.textContent = kind === 'reset' ? 'Set password' : 'Verify';
    ready();
    boxes[0].focus();
    startCountdown();
  }

  // ---------- Log in, Sign up ----------

  // Checks the email and the password; returns the address, or null after showing what's wrong
  function checked(isNew) {
    var address = cleanEmail(email.value);
    email.value = address; // autofill or a CJK keyboard may add full-width or invisible characters
    if (!isEmail(address)) { say(loginErr, ERR.email, email); email.focus(); return null; }
    say(loginErr, '', email);
    if (!password.value) { say(loginErr, ERR.password, password); password.focus(); return null; }
    if (isNew && password.value.length < MIN_PASSWORD) { say(loginErr, ERR.short, password); password.focus(); return null; }
    say(loginErr, '', password);
    return address;
  }

  login.addEventListener('submit', async function (e) {
    e.preventDefault();
    var address = checked(false);
    if (!address) return; // nothing sent
    busy(logInBtn, true, 'Logging in…');
    var user = null;
    try {
      user = await logIn(address, password.value);
    } catch (err) {
      if (authError(err) === 'unconfirmed') {
        try {
          await resendSignUp(address);
          showCode('signup', address, 'Confirm your email first. We sent a code to ' + address + '.');
        } catch (err2) {
          say(loginErr, message(err2, ERR.offline));
        }
      } else {
        say(loginErr, message(err, ERR.wrong));
      }
    } finally {
      busy(logInBtn, false, 'Log in');
    }
    if (user) opts.done(user);
  });

  signUpBtn.addEventListener('click', async function () {
    var address = checked(true);
    if (!address) return; // nothing sent
    busy(signUpBtn, true, 'Signing up…');
    var r = null;
    try {
      r = await signUp(address, password.value);
    } catch (err) {
      say(loginErr, message(err, ERR.offline));
    } finally {
      busy(signUpBtn, false, 'Sign up');
    }
    if (!r) return;
    if (r.user) opts.done(r.user);
    else if (r.existing) showCode('reset', address, 'This email already has an account. We emailed you a code to set a password.');
    else showCode('signup', address, 'We sent a code to ' + address + '.');
  });

  // ---------- Forgot password ----------

  forgotBtn.addEventListener('click', function () {
    view('forgot');
    forgotEmail.value = cleanEmail(email.value);
    forgotEmail.focus();
  });

  forgot.addEventListener('submit', async function (e) {
    e.preventDefault();
    var address = cleanEmail(forgotEmail.value);
    forgotEmail.value = address;
    if (!isEmail(address)) { say(forgotErr, ERR.email, forgotEmail); forgotEmail.focus(); return; }
    say(forgotErr, '', forgotEmail);
    busy(sendResetBtn, true, 'Sending…');
    var sent = false;
    try {
      await sendReset(address);
      sent = true;
    } catch (err) {
      say(forgotErr, message(err, ERR.offline));
    } finally {
      busy(sendResetBtn, false, 'Send code');
    }
    if (sent) showCode('reset', address, 'We sent a code to ' + address + '.');
  });

  // ---------- The code ----------

  code.addEventListener('submit', async function (e) {
    e.preventDefault();
    var token = typed();
    if (!verified && !/^\d{6}$/.test(token)) return; // nothing sent
    if (purpose === 'reset' && newPassword.value.length < MIN_PASSWORD) {
      say(codeErr, ERR.short, newPassword);
      newPassword.focus();
      return;
    }
    say(codeErr, '', newPassword);
    var label = verifyBtn.textContent;
    busy(verifyBtn, true, 'Checking…');
    var user = null;
    try {
      if (purpose === 'signup') {
        user = await confirmSignUp(sentTo, token);
      } else {
        if (!verified) {
          await verifyReset(sentTo, token);
          verified = true; // the code is used up; a retry only sets the password
          boxes.forEach(function (b) { b.disabled = true; });
        }
        user = await setPassword(newPassword.value);
      }
    } catch (err) {
      say(codeErr, message(err, verified ? ERR.offline : ERR.code));
    } finally {
      busy(verifyBtn, false, label);
      ready();
    }
    if (user) opts.done(user);
  });

  resendBtn.addEventListener('click', async function () {
    if (resendBtn.getAttribute('aria-disabled') === 'true') return;
    say(codeErr, '');
    try {
      if (purpose === 'signup') await resendSignUp(sentTo);
      else await sendReset(sentTo);
    } catch (err) {
      say(codeErr, message(err, ERR.offline));
      return;
    }
    verified = false;
    boxes.forEach(function (b) { b.value = ''; b.disabled = false; });
    ready();
    boxes[0].focus();
    startCountdown();
  });

  function back() {
    view('login');
    email.focus();
  }
  forgotBack.addEventListener('click', back);
  codeBack.addEventListener('click', back);
  knowBtn.addEventListener('click', back);

  view('login');
  return {
    root: root,
    // Fresh form, keeping the email. reason: a line above it ("Sign in to save this trip."), or null.
    reset: function (reason) {
      why.textContent = reason || '';
      why.hidden = !reason;
      password.value = '';
      view('login');
    },
    focus: function () { email.focus({ preventScroll: true }); }
  };
}
