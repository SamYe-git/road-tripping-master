// The intro's drawn version (phones, reduced motion, no WebGL, or Three.js failed to load): an SVG of my little
// red car from behind on the road, the billboard and the mountains. Colors are set in css/intro.css from the
// tokens.

var NS = 'http://www.w3.org/2000/svg';

function n(tag, attrs, text) {
  var e = document.createElementNS(NS, tag);
  Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
  if (text) e.textContent = text;
  return e;
}

function poly(cls, points) { return n('polygon', { class: cls, points: points }); }

export function drawnScene() {
  var svg = n('svg', { class: 'intro-drawn', viewBox: '0 0 1600 900', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true', focusable: 'false' });
  var defs = n('defs');
  var sky = n('linearGradient', { id: 'introSky', x1: '0', y1: '0', x2: '0', y2: '1' });
  sky.append(n('stop', { offset: '0', class: 'd-sky-top' }), n('stop', { offset: '1', class: 'd-horizon' }));
  defs.appendChild(sky);
  svg.appendChild(defs);

  // Everything that matters sits in the middle band (x 560–1040), which a portrait phone still shows
  svg.append(
    n('rect', { x: 0, y: 0, width: 1600, height: 560, fill: 'url(#introSky)' }),
    // Three layers of mountains, the far ones paler, with snow caps
    poly('d-mount-3', '0,470 160,330 300,400 470,260 640,390 820,240 1000,380 1180,280 1360,390 1600,300 1600,560 0,560'),
    poly('d-snow', '420,300 470,260 520,300 495,295 470,310 445,295'),
    poly('d-snow', '770,280 820,240 870,280 845,276 820,292 795,276'),
    poly('d-snow', '1130,318 1180,280 1230,318 1205,314 1180,328 1155,314'),
    poly('d-mount-2', '0,500 220,400 380,460 560,370 760,470 960,380 1140,460 1340,390 1600,470 1600,560 0,560'),
    poly('d-mount-1', '0,530 260,460 480,520 700,470 900,530 1120,480 1380,530 1600,490 1600,560 0,560'),
    n('rect', { class: 'd-meadow', x: 0, y: 540, width: 1600, height: 360 }),
    // The road from the horizon: gravel, asphalt, edge lines, centre dashes running down to the left
    poly('d-gravel', '742,540 778,540 1420,900 -120,900'),
    poly('d-asphalt', '750,540 770,540 1320,900 -20,900'),
    poly('d-edge', '751,540 754,540 70,900 30,900'),
    poly('d-edge', '766,540 769,540 1270,900 1230,900'),
    poly('d-center', '758,556 762,556 756,580 751,580'),
    poly('d-center', '747,610 753,610 744,650 736,650'),
    poly('d-center', '731,700 740,700 726,760 714,760'),
    poly('d-center', '705,820 717,820 700,900 684,900'),
    // Pines on both sides
    poly('d-pine', '120,560 170,420 220,560'),
    poly('d-pine', '230,560 270,450 310,560'),
    poly('d-pine', '1290,560 1330,440 1370,560'),
    poly('d-pine', '1400,560 1450,400 1500,560')
  );

  // The billboard, left of the road
  svg.append(
    n('rect', { class: 'd-wood', x: 600, y: 418, width: 12, height: 130 }),
    n('rect', { class: 'd-wood', x: 700, y: 418, width: 12, height: 130 }),
    n('rect', { class: 'd-board', x: 560, y: 300, width: 290, height: 120 }),
    n('text', { class: 'd-title d-road', x: 577, y: 356 }, 'Road'),
    n('text', { class: 'd-title d-master', x: 837, y: 402, 'text-anchor': 'end' }, 'Tripping Master')
  );

  // My little car from behind, in the right lane, above the big button: red body, white cabin, dark windows
  svg.append(
    n('ellipse', { class: 'd-shadow', cx: 890, cy: 750, rx: 160, ry: 16 }),
    n('rect', { class: 'd-tire', x: 762, y: 694, width: 56, height: 58, rx: 4 }),
    n('rect', { class: 'd-tire', x: 962, y: 694, width: 56, height: 58, rx: 4 }),
    n('rect', { class: 'd-cabin', x: 790, y: 556, width: 200, height: 84 }),
    n('rect', { class: 'd-window', x: 808, y: 572, width: 164, height: 56 }),
    n('rect', { class: 'd-car', x: 752, y: 632, width: 276, height: 86 }),
    n('rect', { class: 'd-light', x: 768, y: 652, width: 44, height: 18 }),
    n('rect', { class: 'd-light', x: 968, y: 652, width: 44, height: 18 }),
    n('rect', { class: 'd-bumper', x: 748, y: 704, width: 284, height: 18 })
  );
  return svg;
}
