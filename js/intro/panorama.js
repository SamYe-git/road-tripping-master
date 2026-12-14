// The painted backdrop, shared by the cylindrical 3D scenery and the still SVG.
// One strip spans half a turn. Coordinates are milliradians across and height
// per kilometre up, with (0,0) on the horizon straight across the parking lot.
import { rng } from './sim.js';
import { mix } from './palette.js';

const SPAN = Math.PI * 1000;
const TOP = 660;
const BASE = -48;

function wash(g, top, bottom, stops) {
  const grad = g.createLinearGradient(0, top, 0, bottom);
  for (const [t, c] of stops) grad.addColorStop(t, c);
  return grad;
}

function fill(g, paint, points) {
  g.fillStyle = paint;
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
  g.fill();
}

// Break up a long edge into shorter, irregular strokes, like a palette knife.
function edge(r, points, rough) {
  const out = [points[0]];
  function split(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (dx * dx + dy * dy < 15) {
      out.push(b);
      return;
    }
    const k = (r() - 0.5) * rough;
    const m = [a[0] + dx / 2 - dy * k, a[1] + dy / 2 + dx * k];
    split(a, m);
    split(m, b);
  }
  for (let i = 1; i < points.length; i++) split(points[i - 1], points[i]);
  return out;
}

function sky(g, p) {
  const r = rng(48);
  const blue = mix(p.sky, p.pine, 0.46);
  const light = mix(p.paper, p.focus, 0.27);
  g.fillStyle = wash(g, TOP, 0, [
    [0, blue], [0.38, mix(p.sky, p.pine, 0.32)], [0.61, p.sky],
    [0.73, p.horizon], [0.85, light], [1, p.paper]
  ]);
  g.fillRect(-SPAN / 2, BASE, SPAN, TOP - BASE);

  // Wind-stretched banks with a bright rim, a warm underside and fine wisps.
  function cloud(x, y, width, height) {
    g.save();
    g.translate(x, y);
    g.scale(width / 200, height / 50);
    const line = [[-100, 0], [-85, 4], [-70, 6]];
    for (let i = -65; i < 74; i += 6) {
      line.push([i, (1 - Math.abs(i) / 76) * (30 + r() * 20) + r() * 8]);
    }
    line.push([80, 4], [100, 0], [34, -3], [8, -6], [-72, -3]);
    const bank = edge(r, line, 0.46);
    fill(g, mix(p.snow, p.paper, 0.5), bank);
    g.translate(5, -3);
    fill(g, wash(g, 32, -4, [[0, p.paperRaised], [1, mix(p.line, p.paper, 0.55)]]), bank);
    g.fillStyle = p.paper;
    for (let i = 0; i < 24; i++) g.fillRect(r() * 230 - 135, r() * 16 - 10, 3 + r() * 48, 0.5 + r() * 2);
    g.restore();
  }
  for (let i = 0; i < 44; i++) {
    const x = (r() - 0.5) * (SPAN - 470), y = 105 + r() * 255;
    if (x > -650 && x < 520) continue;
    cloud(x, y, 75 + r() * 300, 12 + r() * 86);
  }
  cloud(-1380, 215, 347, 67);
  cloud(1380, 164, 310, 24);
  cloud(-530, 252, 336, 71);
  cloud(-320, 282, 173, 19);
  cloud(-265, 162, 250, 30);
  cloud(216, 246, 374, 84);
  cloud(76, 223, 234, 21);
  cloud(-6, 296, 120, 8);
  cloud(472, 316, 269, 31);
}

// A single sun, independent of the repeating mountains and drifting sky.
export const sunlight = { x: -137, y: 193, size: 488 };

export function sun(g, p) {
  const { x, y, size } = sunlight;
  const radius = size / 2;
  const halo = g.createRadialGradient(x, y, 39, x, y, radius);
  halo.addColorStop(0, mix(p.focus, p.paper, 0.56));
  halo.addColorStop(0.35, p.sun + '59');
  halo.addColorStop(1, p.sun + '00');
  g.fillStyle = halo;
  g.fillRect(x - radius, y - radius, size, size);
  g.fillStyle = p.paperRaised;
  g.beginPath();
  g.arc(x, y, 43, 0, 2 * Math.PI);
  g.fill();
}

// The lit faces follow the same broken skyline as the shadowed faces. Long
// tapering spurs, snow gullies and a wash of haze give the ranges depth.
function range(g, p, r, peaks, far) {
  const rock = mix(p.pine, p.sky, far ? 0.7 : 0.44);
  const haze = mix(p.horizon, p.focus, 0.15);
  const face = mix(rock, p.paper, far ? 0.56 : 0.36);
  const snow = mix(p.snow, p.paper, 0.6);
  const ridge = edge(r, peaks, 0.26);
  fill(g, rock, [...ridge, [SPAN / 2, BASE], [-SPAN / 2, BASE]]);
  g.save();
  g.clip();
  for (let i = 1; i < peaks.length - 1; i++) {
    const [x, y] = peaks[i];
    if (y <= peaks[i - 1][1] || y <= peaks[i + 1][1]) continue;
    const dir = x < sunlight.x ? 1 : -1;
    const span = Math.abs(peaks[i + dir][0] - x);
    const depth = y * 0.67;
    const fold = edge(r, [[x, y], [x - dir * span * 0.22, y - depth * 0.4],
      [x + dir * span * 0.12, y - depth * 0.52], [x - dir * span * 0.36, y - depth]], 0.32);
    fill(g, face, [...fold, [x + dir * span * 1.75, y * 0.27], [x + dir * span, y + 20]]);
    for (let j = 0; j < 30; j++) {
      const u = r() - 0.4, sx = x + dir * u * span, sy = y - Math.abs(u) * depth * 0.9;
      const end = sx + dir * (u - 0.25) * depth * (r() + 0.25);
      const dy = (0.15 + r() * 0.85) * depth;
      const paint = r() < 0.5 ? rock : face;
      g.globalAlpha = 0.2 + r() * 0.6;
      fill(g, paint, edge(r, [[sx, sy], [end, sy - dy], [sx + dir * r() * 10, sy]], 0.21));
    }
    g.globalAlpha = 1;
    if (y < 162) continue;
    for (const side of [-1, 1]) {
      const w = Math.min(y * 0.37, Math.abs(peaks[i + side][0] - x) * 0.85);
      const line = [[x, y + 4], [x, y - 10]];
      for (let k = 1; k <= 9; k++) {
        line.push([x + side * w * k / 9, y - (r() * 0.2 + k * 0.028 + (k % 2) * 0.07) * y]);
      }
      fill(g, dir === side ? snow : mix(snow, rock, 0.47),
        [...edge(r, line, 0.36), [x + side * w * 0.65, y - 32], [x, y + 5]]);
    }
  }
  g.fillStyle = wash(g, 180, 38, [[0, haze + '00'], [1, haze + '92']]);
  g.fillRect(-SPAN / 2, 0, SPAN, 250);
  g.restore();
}

// Irregular fir silhouettes, also used for the larger roadside trees.
function pine(g, r, x, y, h, shade, lit) {
  const width = h * (0.15 + r() * 0.095);
  fill(g, shade, [[x - h * 0.016, y], [x, y + h], [x + h * 0.016, y]]);
  for (const s of [-1, 1]) {
    const line = [[x, y + h]];
    for (let j = 1; j <= 25; j++) {
      const f = j / 29;
      const w = s * width * (0.06 + f) * (0.6 + r() * 0.55);
      const v = y + h * (1 - f);
      line.push([x + w * 0.5, v + h * 0.038], [x + w, v], [x + w * 0.7, v + h * 0.01]);
    }
    fill(g, s === -1 ? shade : lit, [...line, [x, y + h * 0.12]]);
  }
}

function foothills(g, p, r, mid) {
  const shade = mix(p.pine, p.sky, mid ? 0.42 : 0.16);
  const base = mix(shade, p.horizon, mid ? 0.46 : 0.24);
  const points = [];
  for (let x = -SPAN / 2; x <= SPAN / 2; x += 4) {
    const v = (x - sunlight.x) * 2 * Math.PI / SPAN;
    const h = (mid ? 79 : 47) - 21 * Math.cos(5 * v) + 7 * Math.sin(15 * v) + 4 * Math.cos(33 * v);
    points.push([x, h + r() * 3]);
    pine(g, r, x + r() * 4, h - 4, (mid ? 5 : 9) + r() * 12, shade, shade);
  }
  fill(g, wash(g, mid ? 95 : 55, 0, [[0, shade], [1, base]]),
    [...points, [SPAN / 2, points[0][1]], [SPAN / 2, BASE], [-SPAN / 2, BASE]]);
  g.save();
  g.clip();
  for (let i = 0; i < 500; i++) {
    const x = (r() - 0.5) * SPAN, y = r() * 70;
    g.globalAlpha = r() * 0.14;
    fill(g, r() < 0.5 ? p.sky : p.pine, [[x, y], [x + 85, y - 8], [x + 8, y - 5]]);
  }
  g.restore();
}

function mountains(g, p) {
  const r = rng(962);
  range(g, p, r, [
    [-SPAN / 2, 110], [-1300, 240], [-930, 130], [-760, 217], [-550, 116],
    [-296, 197], [-232, 136], [-196, 159], [-120, 113], [-65, 145], [-23, 119],
    [57, 195], [290, 133], [630, 195], [860, 90], [1170, 210], [SPAN / 2, 110]
  ], true);
  range(g, p, r, [
    [-SPAN / 2, 75], [-1320, 105], [-1190, 85], [-1050, 175], [-880, 62], [-612, 167],
    [-526, 148], [-437, 249], [-408, 212], [-387, 226], [-340, 175], [-309, 188],
    [-236, 122], [-200, 132], [-129, 67], [-62, 97], [-38, 89], [17, 160],
    [35, 145], [86, 200], [109, 188], [157, 237], [228, 153], [258, 174],
    [353, 102], [499, 215], [681, 125], [799, 189], [985, 85], [1215, 170], [SPAN / 2, 75]
  ], false);
  foothills(g, p, r, true);
  foothills(g, p, r, false);
}

export function paintStrip(g, p, clouds) {
  g.save();
  g.scale(g.canvas.width / SPAN, g.canvas.height / (TOP - BASE));
  g.translate(SPAN / 2, TOP);
  g.scale(1, -1);
  if (clouds) sky(g, p);
  else mountains(g, p);
  g.restore();
}

// Crop around the sun and clearing for the still illustration.
export function vista(g, p, phone) {
  const w = g.canvas.width, h = g.canvas.height;
  const scale = Math.min(h / 427, w / (phone ? 825 : 1020));
  const x = w * (phone ? 0.48 : 0.36) - sunlight.x * scale;
  g.fillStyle = mix(p.sky, p.pine, 0.46);
  g.fillRect(0, 0, w, h);
  g.save();
  g.translate(x, h * 0.875);
  g.scale(scale, -scale);
  sky(g, p);
  sun(g, p);
  mountains(g, p);
  g.fillStyle = mix(p.meadow, p.focus, 0.35);
  g.fillRect(-SPAN / 2, -h / scale, SPAN, h / scale);
  const r = rng(87);
  for (let i = 0; i < 450; i++) {
    const left = r() * 2000 - 1000, bottom = -r() * h / scale * 0.125;
    g.globalAlpha = r() * 0.22;
    g.fillStyle = r() < 0.5 ? p.paper : p.pine;
    g.fillRect(left, bottom, 6 + r() * 60, 1.5);
  }
  g.restore();
  g.save();
  g.translate(x - 800 * scale, h - 360 * scale);
  g.scale(1600 * scale / w, 360 * scale / h);
  grove(g, p);
  g.restore();
}

export const strip = { height: (TOP - BASE) / 1000, center: (TOP + BASE) / 2000 };

// A stand of pines across the highway. The closer trees frame a clearing.
// Coordinates rise from the ground, as in the mountain strip.
export function grove(g, p, distant = false) {
  const r = rng(distant ? 379 : 325);
  g.save();
  g.scale(g.canvas.width / 1600, -g.canvas.height / 360);
  g.translate(0, -360);
  for (let i = 0; i < 3; i++) {
    const shade = mix(p.pine, p.sky, 0.32 - i * 0.15);
    const lit = mix(p.pine, p.meadow, 0.18 + i * 0.055);
    for (let x = 0; x < 1600; x += 2 + r() * 10) {
      const distance = Math.min(1, Math.abs(x - 636) / 295);
      const h = (37 + 22 * Math.sin(x / 56) + 11 * Math.sin(x / 19) + r() * 41) * distance;
      pine(g, r, x, -7, h * (1 - i * 0.25), shade, i ? lit : shade);
    }
  }
  const dark = distant ? mix(p.pine, p.sky, 0.23) : mix(p.pine, p.ink, 0.58);
  const lit = mix(p.pine, p.meadow, 0.24);
  for (const [x, h] of [[114, 147], [302, 133], [367, 88], [404, 157], [471, 106],
    [762, 104], [798, 78], [882, 168], [918, 117], [980, 202], [1120, 236],
    [1240, 157], [325, 226], [283, 292], [380, 138], [860, 129], [942, 245], [1020, 286]]) {
    pine(g, r, x, 0, h, dark, distant ? dark : p.pine);
    if (distant) continue;
    // Slivers of light on the tips of the branches.
    for (let j = 0; j < 17; j++) {
      const v = 0.12 + r() * 0.75;
      const dx = (x < 636 ? 1 : -1) * h * v * 0.14;
      const y = h * (1 - v);
      fill(g, lit, [[x + dx * 0.36, y + h * 0.032], [x + dx, y], [x + dx * 0.7, y + 1]]);
    }
  }
  g.restore();
}
