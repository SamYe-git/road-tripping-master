// The one Supabase client and the sign-in helpers. The URL and the publishable key are public: Row Level
// Security decides what each signed-in person can read and change.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

var SUPABASE_URL = 'https://xjnaljxouqdoqhpsdsdu.supabase.co';
var SUPABASE_KEY = 'sb_publishable_OdyGXU4sV2OkGGJaHetbeg_PY7zLFkY';

export var supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

var current = null; // the signed-in user, kept in step with the session
supabase.auth.onAuthStateChange(function (event, session) {
  current = session ? session.user : null;
});

// Runs an auth call; throws its error, or a plain one when the service can't be reached
async function call(promise) {
  var r;
  try {
    r = await promise;
  } catch (e) {
    throw new Error('offline');
  }
  if (r.error) throw r.error;
  return r.data;
}

// After any sign-in: turns invites for this email into memberships. Resolves to the user.
async function signedIn(user) {
  current = user;
  try {
    await call(supabase.rpc('accept_invites'));
  } catch (e) {
    // Sign-in still worked; the invites stay and are accepted at the next sign-in
  }
  return user;
}

// Supabase's error codes, with the older messages as a fallback
export function authError(err) {
  var code = err && err.code, msg = String(err && err.message || '');
  if (msg === 'offline' || (err && (err.name === 'AuthRetryableFetchError' || err.status === 0))) return 'offline';
  if (err && err.status === 429 || /rate_limit/.test(code || '')) return 'busy';
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return 'wrong';
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) return 'unconfirmed';
  if (code === 'weak_password') return 'weak';
  return 'other';
}

export async function logIn(email, password) {
  var data = await call(supabase.auth.signInWithPassword({ email: email, password: password }));
  return signedIn(data.user);
}

// Resolves to { user } when signed in at once, { confirm: true } when a code went out to confirm the email, or
// { existing: true } when the email already has an account: then a code to set a password went out instead
export async function signUp(email, password) {
  var data = await call(supabase.auth.signUp({ email: email, password: password }));
  if (data.session) return { user: await signedIn(data.user) };
  if (data.user && data.user.identities && !data.user.identities.length) {
    await sendReset(email);
    return { existing: true };
  }
  return { confirm: true };
}

export async function resendSignUp(email) {
  await call(supabase.auth.resend({ type: 'signup', email: email }));
}

export async function confirmSignUp(email, token) {
  var data = await call(supabase.auth.verifyOtp({ email: email, token: token, type: 'signup' }));
  return signedIn(data.user);
}

// Emails a 6-digit code to set a new password
export async function sendReset(email) {
  await call(supabase.auth.resetPasswordForEmail(email));
}

// The reset code signs in; then setPassword sets the new password
export async function verifyReset(email, token) {
  await call(supabase.auth.verifyOtp({ email: email, token: token, type: 'recovery' }));
}

export async function setPassword(password) {
  var data = await call(supabase.auth.updateUser({ password: password }));
  return signedIn(data.user);
}

// An invite: Supabase Auth's sign-in-code email, whose template tells the person to sign up with this address
export async function sendInvite(email) {
  await call(supabase.auth.signInWithOtp({ email: email, options: { shouldCreateUser: true } }));
}

export async function signOut() {
  await call(supabase.auth.signOut());
}

// cb(user or null, event) on every change, and once at start-up with the saved session (INITIAL_SESSION).
// Run outside Supabase's own callback, so cb may call Supabase.
export function onAuthChange(cb) {
  supabase.auth.onAuthStateChange(function (event, session) {
    setTimeout(function () { cb(session ? session.user : null, event); }, 0);
  });
}

export function currentUser() {
  return current;
}

// The name used in the activity line: the email's first word, capitalized ("sam.ye@…" → "Sam")
export function nameOf(email) {
  var local = email ? String(email).split('@')[0] : '';
  var word = local.split(/[^a-zA-Z]+/).filter(Boolean)[0] || local || 'Someone';
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function userName() {
  return nameOf(current && current.email);
}

// The signed-in session's access token (for api/copilot.js), or null
export async function accessToken() {
  try {
    var r = await supabase.auth.getSession();
    return r.data.session ? r.data.session.access_token : null;
  } catch (e) {
    return null;
  }
}
