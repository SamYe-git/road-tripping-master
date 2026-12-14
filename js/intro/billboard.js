// The landing's billboard: a panel on two posts on the right of the 3D view, with the logo and the sign-in form
// from authform.js; when signed in, "Signed in as …" with Drive and Sign out. After sign-in it slides off (3D),
// or holds Start planning (the drawn version).

import { el } from '../ui.js';
import { authForm } from '../authform.js';
import { currentUser, signOut } from '../supabase.js';

// A stamped landscape above the lettering, flanked by the sign's pinstripes.
function crest() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 280 40');
  svg.setAttribute('class', 'billboard-crest');
  svg.setAttribute('aria-hidden', 'true');
  function path(d, fill) {
    const shape = document.createElementNS(svg.namespaceURI, 'path');
    shape.setAttribute('d', d);
    shape.setAttribute('fill', 'var(--' + fill + ')');
    svg.appendChild(shape);
  }
  path('M128 18a12 12 0 1 1 24 0a12 12 0 1 1-24 0', 'suv-red');
  path('M96 32l26-22 14 11 16-13 31 24Z', 'paper-raised');
  path('M94 32l28-19 14 11 16-13 32 21Z', 'pine');
  path('M109 27l13-12 8 8-8-4-4 5 1-4ZM142 23l10-10 14 12-11-6 1 4-5-6Z', 'paper-raised');
  path('M132 33q22-5 6-6q-6-1 2-2q-5 1 3 2q14 2 1 6Z', 'paper-raised');
  path('M0 27h88v2H0zM17 32h75v1H17zM192 27h88v2h-88zM188 32h75v1h-75z', 'suv-red');
  return svg;
}

// opts.signedIn(user): someone signed in on the billboard. opts.go(): signed in, ready to drive.
export function createBillboard(opts) {
  var root = el('div', 'billboard');
  var panel = el('section', 'billboard-panel');
  panel.setAttribute('aria-label', 'Sign in');
  var logo = el('p', 'logo billboard-logo');
  logo.append(el('span', null, 'Road'), ' ', el('span', null, 'Tripping Master'));
  var body = el('div', 'billboard-body');
  panel.append(crest(), logo, body);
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
