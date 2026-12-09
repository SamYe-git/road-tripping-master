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

// Emails a 6-digit sign-in code (the first one also makes the account)
export async function sendCode(email) {
  await call(supabase.auth.signInWithOtp({ email: email, options: { shouldCreateUser: true } }));
}

// Signs in with the code, then turns invites for this email into memberships. Resolves to the user.
export async function verifyCode(email, token) {
  var data = await call(supabase.auth.verifyOtp({ email: email, token: token, type: 'email' }));
  current = data.user;
  try {
    await call(supabase.rpc('accept_invites'));
  } catch (e) {
    // Sign-in still worked; the invites stay and are accepted at the next sign-in
  }
  return data.user;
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
