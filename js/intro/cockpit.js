// The inside of my car, built in code, with a vintage feel like a classic 60s or 70s car: red leather seats and
// door panels, a cream painted dashboard with four round gauges (chrome rims, needles), a thin black steering wheel
// with chrome spokes, a rear-view mirror, the glovebox on the passenger side, and the hood through the windshield.
// Same car space as car.js (metres, x right, y up, −z forward); the driver's eye is sim.js's EYE.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint } from './textures.js';
import { createMap } from './mapfold.js';
import { EYE, clamp, smooth } from './sim.js';

var FACE = -0.55;                    // the dashboard's face, toward me
var GLOVE = { x: 0.4, y: 0.84 };     // the glovebox lid's hinge, along its bottom edge
export var GLOVE_AT = new THREE.Vector3(0.4, 0.92, FACE);

export function createCockpit(P) {
  var group = new THREE.Group();
  function std(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.8 }, o)); }
  var mat = {
    leather: std(P.suvRedDark, { roughness: 0.55 }),
    piping: std(P.suvRed, { roughness: 0.5 }),
    cream: std(P.paper, { roughness: 0.4 }),
    red: std(P.suvRed, { roughness: 0.45, flatShading: true }),
    ink: std(P.ink, { roughness: 0.6 }),
    chrome: std(P.line, { metalness: 0.45, roughness: 0.25 }),
    headliner: std(P.paperRaised, { roughness: 1 })
  };

  var parts = {};
  function box(key, w, h, d, x, y, z) {
    (parts[key] = parts[key] || []).push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  }
  function beam(key, w, a, b) {
    var dir = new THREE.Vector3().subVectors(b, a);
    var g = new THREE.BoxGeometry(w, dir.length(), w);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    (parts[key] = parts[key] || []).push(g);
  }

  // Dashboard: cream painted face, padded leather top, chrome strip
  box('cream', 1.66, 0.36, 0.34, 0, 0.95, FACE - 0.17);
  box('leather', 1.68, 0.05, 0.4, 0, 1.155, FACE - 0.18);
  box('chrome', 1.66, 0.015, 0.02, 0, 0.8, FACE + 0.005);
  box('ink', 0.38, 0.16, 0.01, GLOVE.x, GLOVE.y + 0.08, FACE + 0.001);   // inside the glovebox
  // Seats: cushions and backs, leather with red piping
  [-0.38, 0.38].forEach(function (x) {
    box('leather', 0.52, 0.14, 0.52, x, 0.66, 0.42);
    box('leather', 0.52, 0.56, 0.12, x, 0.92, 0.72);
    box('piping', 0.53, 0.025, 0.13, x, 1.19, 0.72);
  });
  box('leather', 1.6, 0.5, 0.14, 0, 0.88, 1.2);        // rear bench back
  // Door panels with piping, floor, headliner, A-pillars
  [-1, 1].forEach(function (s) {
    box('leather', 0.04, 0.5, 1.7, s * 0.84, 0.82, 0.2);
    box('piping', 0.05, 0.025, 1.7, s * 0.835, 1.07, 0.2);
    box('chrome', 0.05, 0.02, 0.12, s * 0.82, 0.96, -0.2);   // door handle
    beam('leather', 0.06, new THREE.Vector3(s * 0.8, 1.16, -0.78), new THREE.Vector3(s * 0.76, 1.6, -0.5));
  });
  box('ink', 1.7, 0.04, 2.2, 0, 0.5, 0.25);
  box('headliner', 1.7, 0.04, 1.85, 0, 1.62, 0.4);
  box('leather', 1.7, 0.06, 0.08, 0, 1.59, -0.5);
  // The hood through the windshield (the outside of the car is hidden in here)
  box('red', 1.86, 0.62, 1.2, 0, 0.66, -1.4);
  box('red', 0.08, 0.66, 1.2, -0.9, 0.68, -1.4);
  box('red', 0.08, 0.66, 1.2, 0.9, 0.68, -1.4);
  // Rear-view mirror on its stem
  box('chrome', 0.02, 0.08, 0.02, 0, 1.56, -0.5);
  box('ink', 0.26, 0.08, 0.03, 0, 1.5, -0.5);
  Object.keys(parts).forEach(function (key) {
    var merged = mergeGeometries(parts[key]);
    parts[key].forEach(function (g) { g.dispose(); });
    group.add(new THREE.Mesh(merged, mat[key]));
  });
  var glass = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.065), new THREE.MeshBasicMaterial({ color: P.horizon }));
  glass.position.set(0, 1.5, -0.484);
  group.add(glass);

  // Four round gauges: speedometer in front of me, fuel and temperature beside it, a clock in the middle
  var needles = [];
  [
    { x: EYE.x, r: 0.075, kind: 'speed' },
    { x: EYE.x - 0.17, r: 0.045, kind: 'fuel' },
    { x: EYE.x + 0.17, r: 0.045, kind: 'temp' },
    { x: 0.02, r: 0.042, kind: 'clock' }
  ].forEach(function (g) {
    var face = new THREE.Mesh(new THREE.CircleGeometry(g.r, 40), new THREE.MeshStandardMaterial({ map: dial(P, g.kind), roughness: 0.5 }));
    face.position.set(g.x, 1.0, FACE + 0.003);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(g.r + 0.006, 0.007, 8, 40), mat.chrome);
    rim.position.copy(face.position);
    var needle = new THREE.Group();
    needle.position.set(g.x, 1.0, FACE + 0.008);
    var bar = new THREE.Mesh(new THREE.BoxGeometry(0.004, g.r * 0.85, 0.002), mat.piping);
    bar.position.y = g.r * 0.4;
    needle.add(bar);
    group.add(face, rim, needle);
    needles.push({ g: needle, kind: g.kind });
  });

  // A thin black steering wheel with three chrome spokes, tilted toward me
  var wheel = new THREE.Group();
  wheel.position.set(EYE.x, 1.03, -0.3);
  wheel.rotation.x = -0.5;
  var spin = new THREE.Group();
  spin.add(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.011, 10, 48), mat.ink));
  [0, 2.2, -2.2].forEach(function (a) {
    var spoke = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.17, 0.006), mat.chrome);
    spoke.position.set(Math.sin(a) * 0.085, -Math.cos(a) * 0.085, 0);
    spoke.rotation.z = a;
    spin.add(spoke);
  });
  spin.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 20).rotateX(Math.PI / 2), mat.chrome));
  wheel.add(spin, new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.3, 10).rotateX(Math.PI / 2).translate(0, 0, -0.16), mat.ink));
  group.add(wheel);

  // The glovebox lid on a hinge along its bottom edge, a chrome button on top
  var hinge = new THREE.Group();
  hinge.position.set(GLOVE.x, GLOVE.y, FACE + 0.012);
  var lid = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.17, 0.02), mat.cream);
  lid.position.y = 0.085;
  var button = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.015, 0.015), mat.chrome);
  button.position.set(0, 0.15, 0.015);
  hinge.add(lid, button);
  group.add(hinge);

  // Warm light inside
  var lamp = new THREE.PointLight(P.paper, 1.4, 3, 2);
  lamp.position.set(0, 1.5, 0);
  group.add(lamp);

  // The folded map, waiting in the glovebox
  var map = createMap(P);
  map.group.position.set(GLOVE_AT.x, GLOVE_AT.y, FACE + 0.08);
  map.group.rotation.set(-Math.PI / 2, 0, 0);
  map.group.scale.setScalar(0.6);
  group.add(map.group);

  group.visible = false;
  return {
    group: group,
    map: map,
    setLid: function (t) { hinge.rotation.x = 1.3 * smooth(clamp(t, 0, 1)); },
    // Needles: the speedometer follows mph; the others sit still with a little life
    update: function (mph, time) {
      needles.forEach(function (n) {
        var a = n.kind === 'speed' ? 2.1 - clamp(mph, 0, 100) * 0.042
          : n.kind === 'fuel' ? 0.6 : n.kind === 'temp' ? -0.2 + Math.sin(time * 0.7) * 0.02 : -time * 0.01;
        n.g.rotation.z = a;
      });
    }
  };
}

// A gauge face: cream paint, ink ticks and numbers (IBM Plex Mono), lettering by kind
function dial(P, kind) {
  return paint(256, 256, function (g, w) {
    var c = w / 2;
    g.fillStyle = P.paperRaised;
    g.beginPath();
    g.arc(c, c, c, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = P.ink;
    g.fillStyle = P.ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    var ticks = kind === 'clock' ? 12 : kind === 'speed' ? 20 : 4;
    var from = kind === 'clock' ? 0 : -120, span = kind === 'clock' ? 360 : 240;
    for (var i = 0; i <= ticks; i++) {
      if (kind === 'clock' && i === ticks) break;
      var a = (from + span * i / ticks - 90) * Math.PI / 180, big = kind !== 'speed' || i % 4 === 0;
      g.lineWidth = big ? 6 : 3;
      g.beginPath();
      g.moveTo(c + Math.cos(a) * (c - 10), c + Math.sin(a) * (c - 10));
      g.lineTo(c + Math.cos(a) * (c - (big ? 34 : 24)), c + Math.sin(a) * (c - (big ? 34 : 24)));
      g.stroke();
      if (kind === 'speed' && big) {
        g.font = '600 26px ' + P.fontData;
        g.fillText(String(i * 5), c + Math.cos(a) * (c - 58), c + Math.sin(a) * (c - 58));
      }
    }
    g.font = '600 30px ' + P.fontData;
    g.fillStyle = P.inkSoft;
    var label = { speed: 'MPH', fuel: 'E   F', temp: 'C   H', clock: '' }[kind];
    if (label) g.fillText(label, c, c + (kind === 'speed' ? 70 : 52));
  });
}
