// The intro's drawn version (phones, reduced motion, no WebGL, or Three.js failed to load): an SVG side view of my
// red van parked in the lot beside the road, with the meadow and the mountains behind. The billboard with the
// sign-in form is HTML on top (billboard.js). Colors are set in css/intro.css from the tokens.

var NS = 'http://www.w3.org/2000/svg';

function n(tag, attrs, text) {
  var e = document.createElementNS(NS, tag);
  Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
  if (text) e.textContent = text;
  return e;
}

function poly(cls, points) { return n('polygon', { class: cls, points: points }); }
function rect(cls, x, y, w, h) { return n('rect', { class: cls, x: x, y: y, width: w, height: h }); }

export function drawnScene() {
  var svg = n('svg', { class: 'intro-drawn', viewBox: '0 0 1600 900', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true', focusable: 'false' });
  var defs = n('defs');
  var sky = n('linearGradient', { id: 'introSky', x1: '0', y1: '0', x2: '0', y2: '1' });
  sky.append(n('stop', { offset: '0', class: 'd-sky-top' }), n('stop', { offset: '1', class: 'd-horizon' }));
  defs.appendChild(sky);
  svg.appendChild(defs);

  // Sky, three layers of mountains (the far ones paler, with snow caps), the meadow
  var hills = n('g', { transform: 'translate(0 -70)' });
  hills.append(
    poly('d-mount-3', '0,470 160,330 300,400 470,260 640,390 820,240 1000,380 1180,280 1360,390 1600,300 1600,560 0,560'),
    poly('d-snow', '420,300 470,260 520,300 495,295 470,310 445,295'),
    poly('d-snow', '770,280 820,240 870,280 845,276 820,292 795,276'),
    poly('d-snow', '1130,318 1180,280 1230,318 1205,314 1180,328 1155,314'),
    poly('d-mount-2', '0,500 220,400 380,460 560,370 760,470 960,380 1140,460 1340,390 1600,470 1600,560 0,560'),
    poly('d-mount-1', '0,530 260,460 480,520 700,470 900,530 1120,480 1380,530 1600,490 1600,560 0,560')
  );
  svg.append(
    n('rect', { x: 0, y: 0, width: 1600, height: 490, fill: 'url(#introSky)' }),
    hills,
    rect('d-meadow', 0, 470, 1600, 40),
    poly('d-pine', '90,490 125,400 160,490'),
    poly('d-pine', '170,490 200,420 230,490'),
    poly('d-pine', '1000,490 1035,410 1070,490'),
    poly('d-pine', '1380,490 1420,390 1460,490')
  );

  // The road across the picture: far shoulder, asphalt with edge lines and centre dashes, near shoulder
  svg.append(rect('d-gravel', 0, 502, 1600, 16), rect('d-asphalt', 0, 516, 1600, 86),
    rect('d-edge', 0, 522, 1600, 4), rect('d-edge', 0, 592, 1600, 4));
  for (var x = 20; x < 1600; x += 140) svg.appendChild(rect('d-center', x, 557, 70, 4));
  svg.appendChild(rect('d-gravel', 0, 600, 1600, 14));

  // The lot in front: lines between the spaces (my van between two), the curb, the meadow up close
  svg.append(rect('d-lot', 0, 614, 1600, 216));
  [[350, 310], [1000, 960], [1520, 1480]].forEach(function (l) {
    svg.appendChild(poly('d-edge', l[0] + ',650 ' + (l[0] + 8) + ',650 ' + (l[1] + 8) + ',800 ' + l[1] + ',800'));
  });
  svg.append(rect('d-curb', 0, 830, 1600, 14), rect('d-meadow', 0, 844, 1600, 56));

  // My van, side on, nose to the right: red body, darker skirt, dark windows, a headlight, round black wheels.
  // It sits in x 420–920, which a portrait phone's crop of the picture still shows.
  var van = n('g', { transform: 'translate(120 0)' });
  svg.appendChild(van);
  van.append(
    n('ellipse', { class: 'd-shadow', cx: 550, cy: 792, rx: 270, ry: 14 }),
    poly('d-car', '300,772 300,602 318,584 640,584 708,656 784,672 798,692 798,772'),
    rect('d-car-dark', 300, 736, 498, 36),
    poly('d-window', '536,602 632,602 690,660 536,660'),
    poly('d-window', '330,602 500,602 500,660 330,660'),
    rect('d-light', 784, 690, 14, 18),
    n('circle', { class: 'd-tire', cx: 400, cy: 772, r: 44 }),
    n('circle', { class: 'd-hub', cx: 400, cy: 772, r: 18 }),
    n('circle', { class: 'd-tire', cx: 700, cy: 772, r: 44 }),
    n('circle', { class: 'd-hub', cx: 700, cy: 772, r: 18 })
  );
  return svg;
}
