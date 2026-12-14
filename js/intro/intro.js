// The intro's flow: when it shows (every visit to the home address; or the top bar's glovebox icon), Skip intro
// and Esc, focus kept inside while it's open, the 3D landing (the parked car and the sign-in billboard),
// pulling out into the drive, or the drawn version, and closing into the app.
// Three.js loads only here, through import('./drive.js'), so the planner never waits for it.

import { el } from '../ui.js';
import { createBillboard } from './billboard.js';

var HINT = '↑ / W gas · ↓ / S brake · ← → or A / D steer · Start planning when you’re ready';
var DESC = 'A little red car, seen from the side, parked in a small lot beside a two-lane highway through a '
  + 'mountain meadow, with a billboard to sign in on. After signing in, the car pulls out onto the road and you see '
  + 'it from behind, with pines, fences and snowy mountains far away; now and then a car comes the other way. Drive '
  + 'with the arrow keys. Start planning stops the car and moves you into its vintage cockpit; the glovebox opens '
  + 'and a paper road map takes you into the planner.';
var TOUCH = '(any-pointer: coarse)';
var REDUCED = '(prefers-reduced-motion: reduce)';

var into = null;   // goes to the right page of the app after the map
var signedIn = null; // tells the app someone signed in on the billboard
var focusApp = null; // focuses the page on show (its title or first field)
var open = null;   // the intro on show

export function setupIntro(opts) {
  into = opts.into;
  focusApp = opts.focus;
  signedIn = opts.signedIn;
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
  hint.hidden = true;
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
    landing(mine, drive, odo);
  } catch (e) {
    if (open === mine) showDrawn();
  }
}

// The parked car and the billboard. Signed in (there, or already and Drive): the billboard slides away and the
// car pulls out; once it's in its lane the odometer, the hint (or touch buttons) and Start planning come in.
function landing(mine, drive, odo) {
  var leaving = false;
  var board = createBillboard({
    signedIn: function (user) { if (signedIn) signedIn(user); },
    go: function () {
      if (leaving || open !== mine) return;
      leaving = true;
      mine.root.focus();
      board.leave(function () {
        if (open !== mine) return;
        drive.go(function () {
          if (open !== mine) return;
          var skip = mine.root.querySelector('.intro-skip');
          odo.classList.add('intro-in');
          mine.root.insertBefore(odo, skip);
          if (matchMedia(TOUCH).matches) {
            var t = pedals(drive);
            t.classList.add('intro-in');
            mine.root.insertBefore(t, odo);
          } else {
            mine.hint.hidden = false;
            mine.hint.classList.add('intro-in');
          }
          showStart(function () { drive.start(); });
        });
      }, matchMedia(REDUCED).matches ? 0 : 400);
    }
  });
  mine.root.insertBefore(board.root, mine.root.querySelector('.intro-skip'));
  board.show();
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

// The big Start planning button: bottom centre, always visible; or, in the drawn version, on the billboard
function showStart(go, board) {
  var o = open;
  var btn = el('button', board ? 'btn-primary billboard-start' : 'btn-primary intro-start intro-in', 'Start planning');
  btn.type = 'button';
  o.go = function () {
    btn.hidden = true;
    o.hint.hidden = true;
    o.root.focus();
    go();
  };
  btn.addEventListener('click', o.go);
  if (board) board.hold(btn);
  else o.root.insertBefore(btn, o.root.querySelector('.intro-skip'));
  btn.focus();
}

// The still drawn version: my van parked by the road and the billboard with the sign-in form; signed in (there,
// or already and Drive), the billboard holds Start planning
async function showDrawn() {
  var o = open;
  try {
    const { drawnScene } = await import('./drawn.js');
    if (open !== o || o.closing) return;
    o.root.classList.add('intro-still');
    const draw = () => o.stage.replaceChildren(drawnScene(o.stage));
    draw();
    // Keep the landscape framed on rotation without rebuilding the form.
    let { width, height } = o.stage.getBoundingClientRect();
    o.resize = new ResizeObserver(entries => {
      const bounds = entries[0].contentRect;
      if (bounds.width !== width || bounds.height !== height) {
        width = bounds.width;
        height = bounds.height;
        draw();
      }
    });
    o.resize.observe(o.stage);
  } catch (e) {
    if (open === o) close(false);
    return;
  }
  o.loading.remove();
  o.hint.hidden = true;
  var board = createBillboard({
    signedIn: function (user) { if (signedIn) signedIn(user); },
    go: function () {
      if (open === o) showStart(function () { close(true); }, board);
    }
  });
  o.root.insertBefore(board.root, o.root.querySelector('.intro-skip'));
  board.show();
}

function onKeyDown(e) {
  if (!open || open.closing) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    close(false);
    return;
  }
  // Typing in the billboard's form: Enter submits it and the arrow keys move the text cursor, not the car
  if (e.target instanceof Element && e.target.closest('.billboard')) return;
  var onButton = e.target instanceof HTMLButtonElement && !e.target.classList.contains('intro-start');
  if (e.key === 'Enter' && !onButton && open.go) {
    e.preventDefault();
    open.go();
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
  if (o.resize) o.resize.disconnect();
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
