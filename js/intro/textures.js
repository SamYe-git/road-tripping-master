// Every texture of the intro, painted on a canvas with a fixed seed, so it looks the same each visit.
// Colors come only from the tokens in css/tokens.css (DESIGN.md → Intro → Scene colors).

import * as THREE from 'three';
import { rng } from './sim.js';

var made = [];       // every texture painted here, disposed with the intro
var aniso = 1;

export function setAnisotropy(n) { aniso = n; }

// ---------- Colors ----------

function rgbOf(c) {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}

// Two token colors mixed: t = 0 is a, 1 is b
export function mix(a, b, t) {
  var x = rgbOf(a), y = rgbOf(b);
  return '#' + [0, 1, 2].map(function (i) {
    return Math.round(x[i] + (y[i] - x[i]) * t).toString(16).padStart(2, '0');
  }).join('');
}

// The tokens the scene uses, plus the mixes named in DESIGN.md
export function palette() {
  var css = getComputedStyle(document.documentElement);
  function t(name) { return css.getPropertyValue(name).trim(); }
  var P = {};
  ['paper', 'paper-raised', 'paper-sunk', 'ink', 'ink-soft', 'line', 'suv-red', 'suv-red-dark', 'sky', 'meadow',
    'pine', 'asphalt', 'snow', 'focus'].forEach(function (n) { P[n.replace(/-(\w)/g, function (m, c) { return c.toUpperCase(); })] = t('--' + n); });
  P.fontTitle = t('--font-title');
  P.fontUi = t('--font-ui');
  P.fontData = t('--font-data');
  P.horizon = mix(P.sky, P.paper, 0.62);
  P.gravel = mix(P.line, P.asphalt, 0.45);
  P.grassDark = mix(P.meadow, P.pine, 0.45);
  P.bark = mix(P.asphalt, P.suvRedDark, 0.35);
  P.wood = mix(P.asphalt, P.focus, 0.35);
  P.lake = mix(P.sky, P.pine, 0.35);
  P.sun = mix(P.snow, P.focus, 0.18);
  return P;
}

// ---------- Painting ----------

export function canvas(w, h) {
  var c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function texture(c, repeat) {
  var t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  made.push(t);
  return t;
}

export function paint(w, h, fn, repeat) {
  var c = canvas(w, h);
  fn(c.getContext('2d'), w, h);
  return texture(c, repeat);
}

// Small random marks in a few colors
function speckle(g, r, x, y, w, h, n, colors, size, alpha) {
  for (var i = 0; i < n; i++) {
    g.globalAlpha = alpha * (0.4 + r() * 0.6);
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    var s = size * (0.5 + r());
    g.fillRect(x + r() * w, y + r() * h, s, s);
  }
  g.globalAlpha = 1;
}

// The road across (u: left gravel → right gravel, 10.8 m) and 12 m along (v): gravel shoulders, white edge
// lines, a worn yellow centre dash (3 m dash, 9 m gap), asphalt grain
export function asphalt(P) {
  var r = rng(11);
  return paint(512, 1024, function (g, w, h) {
    var m = w / 10.8;
    g.fillStyle = P.gravel;
    g.fillRect(0, 0, w, h);
    speckle(g, r, 0, 0, w, h, 9000, [P.line, P.asphalt, P.inkSoft, P.paper], 3, 0.8);
    g.fillStyle = P.asphalt;
    g.fillRect(1.8 * m, 0, 7.2 * m, h);
    speckle(g, r, 1.8 * m, 0, 7.2 * m, h, 26000, [P.ink, P.line, mix(P.asphalt, P.ink, 0.5), mix(P.asphalt, P.line, 0.4)], 2, 0.35);
    // Darker tyre tracks down each lane
    g.globalAlpha = 0.12;
    g.fillStyle = P.ink;
    [2.7, 4.3, 6.5, 8.1].forEach(function (x) { g.fillRect((x - 0.35) * m, 0, 0.7 * m, h); });
    g.globalAlpha = 1;
    g.fillStyle = P.snow;
    g.fillRect(1.95 * m, 0, 0.15 * m, h);
    g.fillRect(8.7 * m, 0, 0.15 * m, h);
    g.fillStyle = P.focus;
    g.fillRect(5.33 * m, h * 0.1, 0.14 * m, h * 0.25);
    // Wear: asphalt specks over the paint
    speckle(g, r, 1.9 * m, 0, 7 * m, h, 2500, [P.asphalt, mix(P.asphalt, P.line, 0.3)], 2, 0.7);
  });
}

// Meadow grass, tiles every 8 m
export function grass(P) {
  var r = rng(12);
  return paint(512, 512, function (g, w, h) {
    g.fillStyle = P.meadow;
    g.fillRect(0, 0, w, h);
    for (var i = 0; i < 60; i++) {
      g.globalAlpha = 0.18;
      g.fillStyle = r() < 0.5 ? P.grassDark : mix(P.meadow, P.paper, 0.25);
      g.beginPath();
      g.arc(r() * w, r() * h, 20 + r() * 60, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = 1.4;
    for (i = 0; i < 9000; i++) {
      var x = r() * w, y = r() * h, l = 3 + r() * 7;
      g.globalAlpha = 0.25 + r() * 0.4;
      g.strokeStyle = [P.grassDark, P.pine, mix(P.meadow, P.focus, 0.3), mix(P.meadow, P.paper, 0.35)][Math.floor(r() * 4)];
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 3, y - l);
      g.stroke();
    }
    g.globalAlpha = 1;
  }, true);
}

export function needles(P) {
  var r = rng(13);
  return paint(256, 256, function (g, w, h) {
    g.fillStyle = mix(P.pine, P.ink, 0.15);
    g.fillRect(0, 0, w, h);
    g.lineWidth = 2;
    for (var i = 0; i < 2600; i++) {
      var x = r() * w, y = r() * h;
      g.globalAlpha = 0.3 + r() * 0.5;
      g.strokeStyle = [P.pine, mix(P.pine, P.meadow, 0.35), mix(P.pine, P.ink, 0.4)][Math.floor(r() * 3)];
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 10, y + 4 + r() * 6);
      g.stroke();
    }
    g.globalAlpha = 1;
  }, true);
}

export function bark(P) {
  var r = rng(14);
  return paint(64, 256, function (g, w, h) {
    g.fillStyle = P.bark;
    g.fillRect(0, 0, w, h);
    for (var i = 0; i < 160; i++) {
      g.globalAlpha = 0.3 + r() * 0.4;
      g.fillStyle = r() < 0.5 ? mix(P.bark, P.ink, 0.4) : mix(P.bark, P.paper, 0.2);
      g.fillRect(r() * w, r() * h, 1 + r() * 3, 10 + r() * 40);
    }
    g.globalAlpha = 1;
  }, true);
}

export function wood(P) {
  var r = rng(15);
  return paint(64, 256, function (g, w, h) {
    g.fillStyle = P.wood;
    g.fillRect(0, 0, w, h);
    for (var i = 0; i < 90; i++) {
      g.globalAlpha = 0.25 + r() * 0.35;
      g.fillStyle = r() < 0.6 ? mix(P.wood, P.ink, 0.35) : mix(P.wood, P.paper, 0.3);
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 30 + r() * 80);
    }
    g.globalAlpha = 1;
  }, true);
}

// Sky for the inside of a sphere: deeper sky at the top, pale at the horizon (the middle row), soft clouds
export function sky(P) {
  var r = rng(16);
  return paint(1024, 512, function (g, w, h) {
    var grad = g.createLinearGradient(0, 0, 0, h / 2);
    grad.addColorStop(0, mix(P.sky, P.pine, 0.12));
    grad.addColorStop(0.55, P.sky);
    grad.addColorStop(1, P.horizon);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h / 2);
    g.fillStyle = P.horizon;
    g.fillRect(0, h / 2, w, h / 2);
    for (var i = 0; i < 26; i++) {
      var cx = r() * w, cy = h * (0.22 + r() * 0.22), cw = 40 + r() * 90;
      for (var k = 0; k < 7; k++) {
        var x = cx + (r() - 0.5) * cw * 1.6, y = cy + (r() - 0.5) * cw * 0.25, rad = cw * (0.35 + r() * 0.4);
        [x - w, x, x + w].forEach(function (px) {
          var c = g.createRadialGradient(px, y, 0, px, y, rad);
          c.addColorStop(0, 'rgba(255,255,255,0.55)');
          c.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = c;
          g.beginPath();
          g.ellipse(px, y, rad, rad * 0.45, 0, 0, Math.PI * 2);
          g.fill();
        });
      }
    }
  });
}

// A mountain layer's paint, by height (v: 0 base → 1 top). Farther layers are mixed more toward the horizon.
export function mountain(P, layer) {
  var r = rng(17 + layer);
  var rock = mix(mix(P.pine, P.inkSoft, 0.35), P.horizon, 0.25 + layer * 0.22);
  return paint(1024, 256, function (g, w, h) {
    var grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, mix(rock, P.snow, 0.1));
    grad.addColorStop(0.7, rock);
    grad.addColorStop(1, mix(rock, P.horizon, 0.7));
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.lineWidth = 2;
    for (var i = 0; i < 700; i++) {
      var x = r() * w, y = r() * h * 0.8;
      g.globalAlpha = 0.15;
      g.strokeStyle = r() < 0.5 ? mix(rock, P.ink, 0.3) : mix(rock, P.snow, 0.3);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 30, y + 10 + r() * 30);
      g.stroke();
    }
    // Snow above a ragged line
    g.globalAlpha = 1;
    g.fillStyle = mix(P.snow, P.sky, 0.08 + layer * 0.08);
    g.beginPath();
    g.moveTo(0, 0);
    for (var x = 0; x <= w; x += 8) g.lineTo(x, h * (0.3 + 0.08 * Math.sin(x * 0.05) + r() * 0.06));
    g.lineTo(w, 0);
    g.fill();
  }, true);
}

// A panel of text on a colored board: road signs, mile markers, the gas sign
export function panel(w, h, bg, fg, lines) {
  return paint(w, h, function (g) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fg;
    g.lineWidth = Math.max(4, w * 0.012);
    g.strokeRect(g.lineWidth * 1.5, g.lineWidth * 1.5, w - g.lineWidth * 3, h - g.lineWidth * 3);
    g.fillStyle = fg;
    g.textBaseline = 'middle';
    lines.forEach(function (l) {
      g.font = l.font;
      g.textAlign = l.align || 'center';
      g.fillText(l.text, l.x * w, l.y * h);
    });
  });
}

export function sign(P, town, miles) {
  return panel(512, 256, P.pine, P.snow, [
    { text: town, font: '600 64px ' + P.fontUi, x: 0.09, y: 0.5, align: 'left' },
    { text: String(miles), font: '600 64px ' + P.fontUi, x: 0.91, y: 0.5, align: 'right' }
  ]);
}

export function mileMarker(P, n) {
  return panel(128, 256, P.pine, P.snow, [
    { text: 'MILE', font: '600 26px ' + P.fontData, x: 0.5, y: 0.3 },
    { text: n, font: '700 52px ' + P.fontData, x: 0.5, y: 0.62 }
  ]);
}

// Waits for the three fonts, so the billboard, signs and dials are never painted in a fallback face
export async function fonts(P) {
  try {
    await Promise.all([
      document.fonts.load('italic 700 160px ' + P.fontTitle),
      document.fonts.load('600 64px ' + P.fontUi),
      document.fonts.load('700 64px ' + P.fontData)
    ]);
    await document.fonts.ready;
  } catch (e) {
    // The fallback faces in the font stacks paint instead
  }
}

// The logo on the billboard
export function billboard(P) {
  return paint(1024, 384, function (g, w, h) {
    g.fillStyle = P.paperRaised;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = P.ink;
    g.lineWidth = 6;
    g.strokeRect(14, 14, w - 28, h - 28);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.font = 'italic 700 150px ' + P.fontTitle;
    g.fillStyle = P.suvRed;
    g.fillText('Road', 60, 175);
    g.font = 'italic 700 104px ' + P.fontTitle;
    g.fillStyle = P.ink;
    g.textAlign = 'right';
    g.fillText('Tripping Master', w - 56, 320);
  });
}

// The soft shadow under a car: --ink in the middle, fading out at the edges
export function shadow(P) {
  return paint(128, 128, function (g, w) {
    var r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, P.ink);
    r.addColorStop(0.55, P.ink);
    r.addColorStop(1, P.ink + '00');
    g.fillStyle = r;
    g.fillRect(0, 0, w, w);
  });
}

// A copy that shows one part of a texture (u from a to a + width), sharing the painted image
export function part(tex, a, width) {
  var t = tex.clone();
  t.repeat.set(width, 1);
  t.offset.set(a, 0);
  t.needsUpdate = true;
  made.push(t);
  return t;
}

// A texture no longer shown (a sign on a recycled chunk)
export function release(t) {
  t.dispose();
  made = made.filter(function (x) { return x !== t; });
}

export function disposeTextures() {
  made.forEach(function (t) { t.dispose(); });
  made = [];
}
