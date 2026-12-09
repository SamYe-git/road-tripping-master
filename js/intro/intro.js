// The intro's flow: when it shows (first visit, signed out; or the top bar's glovebox icon), Skip intro and Esc,
// the seen flag, focus kept inside while it's open, the 3D drive or the drawn version, and closing into the app.
// Three.js loads only here, through import('./drive.js'), so the planner never waits for it.

import { el } from '../ui.js';
import { drawnScene } from './drawn.js';

var FLAG = 'rtm.introSeen';
var HINT = '↑ / W gas · ↓ / S brake · ← → or A / D steer · Start planning when you’re ready';
var DESC = 'A little red car, seen from behind, on a two-lane highway through a mountain meadow, with pines, fences '
  + 'and snowy mountains far away; now and then a car comes the other way. Drive with the arrow keys. Start planning '
  + 'stops the car and moves you into its vintage cockpit; the glovebox opens and a paper road map takes you into '
  + 'the planner.';
var TOUCH = '(any-pointer: coarse)';
var REDUCED = '(prefers-reduced-motion: reduce)';

var into = null;   // goes to the right page of the app after the map
var focusApp = null; // focuses the page on show (its title or first field)
var open = null;   // the intro on show

export function setupIntro(opts) {
  into = opts.into;
  focusApp = opts.focus;
}

// First visit in this browser (and signed out): the intro plays once
export function firstVisit() {
  var seen;
  try {
    seen = localStorage.getItem(FLAG);
  } catch (e) {
    seen = '1'; // storage blocked: never show it on every visit
  }
  if (!seen) playIntro(null);
}

function drawnOnly() {
  if (new URLSearchParams(location.search).has('nowebgl')) return true;
  if (matchMedia(REDUCED).matches || matchMedia('(max-width: 640px)').matches) return true;
  try {
    var c = document.createElement('canvas');
    return !(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) {
    return true;
  }
}

function app() {
  return [document.querySelector('body > header'), document.querySelector('body > main')];
}

export function playIntro(opener) {
  if (open) return;
  var root = el('div', 'intro');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Intro: a drive to the planner');
  root.setAttribute('aria-describedby', 'introDesc');
  root.tabIndex = -1;
  var stage = el('div', 'intro-stage');
  var desc = el('p', 'sr-only', DESC);
  desc.id = 'introDesc';
  var loading = el('p', 'intro-loading', 'Starting the engine…');
  var hint = el('p', 'intro-hint', HINT);
  var skip = el('button', 'intro-skip', 'Skip intro');
  skip.type = 'button';
  skip.addEventListener('click', function () { close(false); });
  root.append(stage, desc, loading, hint, skip);
  document.body.appendChild(root);
  app().forEach(function (n) { if (n) n.inert = true; });
  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('keyup', onKeyUp, true);
  open = { root: root, stage: stage, loading: loading, hint: hint, opener: opener, drive: null, go: null, closing: false };
  root.focus();
  if (drawnOnly()) showDrawn();
  else load3d(open);
}

async function load3d(mine) {
  try {
    var m = await import('./drive.js');
    if (open !== mine) return;
    var odo = el('p', 'intro-odo', '');
    odo.setAttribute('aria-hidden', 'true');
    var shown = '';
    var drive = await m.startDrive(mine.stage, {
      odometer: function (miles) {
        var text = miles.toFixed(1).padStart(6, '0') + ' MI';
        if (text !== shown) odo.textContent = shown = text;
      },
      done: function () { close(true); },
      fail: function () { close(false); }
    });
    if (open !== mine) {
      drive.dispose();
      return;
    }
    mine.drive = drive;
    mine.loading.remove();
    mine.root.insertBefore(odo, mine.root.querySelector('.intro-skip'));
    if (matchMedia(TOUCH).matches) {
      mine.hint.hidden = true;
      mine.root.insertBefore(pedals(drive), odo);
    }
    showStart(function () { drive.start(); });
  } catch (e) {
    if (open === mine) showDrawn();
  }
}

// Touch screens: ◀ ▶ bottom left, brake and gas bottom right, each held down
function pedals(drive) {
  var wrap = el('div', 'intro-touch');
  [['left', '◀', 'Steer left'], ['right', '▶', 'Steer right'], ['brake', '▼', 'Brake'], ['gas', '▲', 'Gas']].forEach(function (b) {
    var btn = el('button', 'intro-pedal intro-pedal-' + b[0], b[1]);
    btn.type = 'button';
    btn.setAttribute('aria-label', b[2]);
    btn.addEventListener('pointerdown', function (e) {
      btn.setPointerCapture(e.pointerId);
      btn.setAttribute('aria-pressed', 'true');
      drive.press(b[0], true);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) {
      btn.addEventListener(ev, function () {
        btn.setAttribute('aria-pressed', 'false');
        drive.press(b[0], false);
      });
    });
    wrap.appendChild(btn);
  });
  return wrap;
}

// The big Start planning button, bottom centre, always visible
function showStart(go) {
  var o = open;
  var btn = el('button', 'btn-primary intro-start', 'Start planning');
  btn.type = 'button';
  o.go = function () {
    btn.hidden = true;
    o.hint.hidden = true;
    o.root.focus();
    go();
  };
  btn.addEventListener('click', o.go);
  o.root.insertBefore(btn, o.root.querySelector('.intro-skip'));
  btn.focus();
}

// The still drawn version: my little car from behind on the road, the billboard, and Start planning
function showDrawn() {
  var o = open;
  o.loading.remove();
  o.hint.hidden = true;
  o.stage.replaceChildren(drawnScene());
  showStart(function () { close(true); });
}

function onKeyDown(e) {
  if (!open || open.closing) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    close(false);
    return;
  }
  var onButton = e.target instanceof HTMLButtonElement && !e.target.classList.contains('intro-start');
  if (e.key === 'Enter' && !onButton) {
    e.preventDefault();
    if (open.go) open.go();
    return;
  }
  if (open.drive && open.drive.key(e, true)) e.preventDefault();
}

function onKeyUp(e) {
  if (open && open.drive && open.drive.key(e, false)) e.preventDefault();
}

// Fades the intro out (into the app after the map; where I was after Skip / Esc) and frees the 3D scene
function close(toApp) {
  var o = open;
  if (!o || o.closing) return;
  o.closing = true;
  try {
    localStorage.setItem(FLAG, '1');
  } catch (e) {
    // storage blocked: the intro may show again next visit
  }
  if (toApp && into) into();
  o.root.classList.add('leaving');
  setTimeout(function () {
    document.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('keyup', onKeyUp, true);
    if (o.drive) o.drive.dispose();
    o.root.remove();
    app().forEach(function (n) { if (n) n.inert = false; });
    open = null;
    if (o.opener && !toApp) o.opener.focus();
    else if (focusApp) focusApp();
  }, matchMedia(REDUCED).matches ? 0 : 400);
}
