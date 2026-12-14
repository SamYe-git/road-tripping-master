// Token colours shared by the SVG landing and the 3D canvas textures. No WebGL dependency.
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
