// The landing's billboard: a panel on two posts on the right of the 3D view, with the logo and the sign-in form
// from authform.js; when signed in, "Signed in as …" with Drive and Sign out. After sign-in it slides off (3D),
// or holds Start planning (the drawn version).

import { el } from '../ui.js';
import { authForm } from '../authform.js';
import { currentUser, signOut } from '../supabase.js';

// opts.signedIn(user): someone signed in on the billboard. opts.go(): signed in, ready to drive.
export function createBillboard(opts) {
  var root = el('div', 'billboard');
  var panel = el('section', 'billboard-panel');
  panel.setAttribute('aria-label', 'Sign in');
  var logo = el('p', 'logo billboard-logo');
  logo.append(el('span', null, 'Road'), ' ', el('span', null, 'Tripping Master'));
  var body = el('div', 'billboard-body');
  panel.append(logo, body);
  var posts = el('div', 'billboard-posts');
  posts.setAttribute('aria-hidden', 'true');
  posts.append(el('span', 'billboard-post'), el('span', 'billboard-post'));
  root.append(el('div', 'billboard-space'), panel, posts);

  var form = authForm({
    done: function (user) {
      opts.signedIn(user);
      opts.go();
    }
  });

  function showForm() {
    form.reset(null);
    body.replaceChildren(form.root);
    form.focus();
  }

  function showSignedIn(user) {
    var wrap = el('div', 'auth');
    var email = el('p', 'billboard-email', user.email);
    var drive = el('button', 'btn-primary', 'Drive');
    drive.type = 'button';
    drive.addEventListener('click', opts.go);
    var not = el('p', 'hint billboard-not', 'Not you? ');
    var out = el('button', 'btn-text', 'Sign out');
    out.type = 'button';
    not.appendChild(out);
    var err = el('p', 'err', 'Couldn’t sign out. Check your connection, then try again.');
    err.setAttribute('role', 'alert');
    err.hidden = true;
    out.addEventListener('click', async function () {
      err.hidden = true;
      try {
        await signOut();
      } catch (e) {
        err.hidden = false;
        return;
      }
      showForm();
    });
    wrap.append(el('p', 'label', 'Signed in as'), email, drive, not, err);
    body.replaceChildren(wrap);
    drive.focus();
  }

  return {
    root: root,
    // Call once it's on the page: the form, or Signed in as … / Drive
    show: function () {
      var user = currentUser();
      if (user) showSignedIn(user);
      else showForm();
    },
    // Puts node (Start planning) on the panel in place of the form
    hold: function (node) { body.replaceChildren(node); },
    // Slides off to the right; then() runs when it's gone
    leave: function (then, ms) {
      root.classList.add('leaving');
      setTimeout(function () {
        root.remove();
        then();
      }, ms);
    }
  };
}
