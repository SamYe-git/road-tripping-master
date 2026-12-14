// A still SVG for phones, reduced motion and unavailable WebGL. Use the same
// painted vista as the drive but give the van its own undistorted viewBox.
import { vista } from './panorama.js';
import { palette } from './palette.js';

function node(tag, attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function path(d, fill) {
  return node('path', { d, fill });
}

function van(p, phone, width) {
  const car = node('svg', { x: phone ? '15%' : '5%', y: '49%',
    width: phone ? '70%' : Math.min(width * 0.48, width * 0.95 - 360), height: '36%',
    viewBox: '0 0 560 264', preserveAspectRatio: 'xMidYMax meet' });
  const glass = 'url(#introGlass)';
  const dark = p.ink;
  car.append(
    node('ellipse', { cx: 280, cy: 244, rx: 278, ry: 17, fill: dark, opacity: 0.48 }),
    path('M24 211V55Q24 13 64 13H357Q386 13 399 39L439 109L492 120Q524 126 524 158V211Z', p.suvRed),
    path('M24 103V52Q24 13 64 13H357Q386 13 399 39L439 109Z', p.paperRaised),
    path('M18 24Q27 4 64 4H360Q388 4 399 24Z', p.paper),
    path('M18 24H399L402 30H18Z', p.line),
    path('M41 52Q41 39 54 39H151V96H41ZM162 39H271V96H162ZM283 39H361Q371 39 377 51L405 96H283Z', glass),
    path('M74 39H98L52 96H41V80ZM181 96L225 39H244L201 96ZM300 96L344 39H355L313 96Z', p.inkSoft),
    path('M24 137H522V144H24Z', p.paper),
    path('M24 177H524V214H24Z', p.suvRedDark),
    path('M18 209H532V224H18ZM66 223a54 54 0 0 1 108 0ZM382 223a54 54 0 0 1 108 0Z', dark),
    path('M14 201H70V216H14ZM490 201H537V216H490ZM300 112H330V119H300Z', p.line),
    path('M501 145H523V168H501Z', p.sun),
    path('M23 148H35V176H23Z', p.focus),
    path('M271 104H274V199H271ZM410 109H413V171H410Z', p.suvRedDark),
    path('M401 84H420V109H401Z', dark)
  );
  for (const cx of [120, 436]) {
    for (const [r, fill] of [[45, dark], [28, p.line], [20, p.asphalt], [14, p.paper]]) {
      car.append(node('circle', { cx, cy: 215, r, fill }));
    }
  }
  return car;
}

export function drawnScene(stage) {
  const p = palette();
  const phone = matchMedia('(max-width: 640px)').matches;
  const svg = node('svg', { class: 'intro-drawn', 'aria-hidden': 'true', focusable: 'false' });
  const glass = node('linearGradient', { id: 'introGlass', x2: 0, y2: 1 });
  glass.append(node('stop', { offset: 0, 'stop-color': p.ink }), node('stop', { offset: 1, 'stop-color': p.asphalt }));
  const sky = document.createElement('canvas');
  const width = stage.clientWidth;
  sky.width = Math.min(2400, width * 2);
  sky.height = Math.max(1, Math.round(sky.width * stage.clientHeight / width * 0.61));
  vista(sky.getContext('2d'), p, phone);
  const road = node('svg', { y: '60%', height: '40%', width: '100%', viewBox: '0 0 1600 360', preserveAspectRatio: 'none' });
  road.append(
    path('M0 0H1600V360H0Z', p.gravel),
    path('M0 16H1600V98H0Z', p.asphalt),
    path('M0 23H1600V27H0ZM0 88H1600V92H0Z', p.snow),
    path('M0 114H1600V360H0Z', 'url(#introLot)')
  );
  const lot = node('linearGradient', { id: 'introLot', x2: 0, y2: 1 });
  lot.append(node('stop', { offset: 0, 'stop-color': p.gravel }), node('stop', { offset: 1, 'stop-color': p.asphalt }));
  for (let x = 30; x < 1600; x += 230) {
    road.append(node('rect', { x, y: 54, width: 105, height: 5, fill: p.focus }));
  }
  road.append(path('M123 149H137L35 291H14ZM1399 149H1413L1510 291H1489Z', p.line));
  if (!phone) road.append(path('M883 149H897L917 291H896Z', p.line));
  svg.append(glass, lot, node('image', {
    href: sky.toDataURL(), width: '100%', height: '61%', preserveAspectRatio: 'xMidYMax slice'
  }), road, van(p, phone, width));
  return svg;
}
