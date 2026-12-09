// The paper road atlas that comes out of the glovebox: painted on a canvas (token colors only), cut into four
// panels hinged like an accordion, and unfolded panel by panel in front of the camera.

import * as THREE from 'three';
import { rng, smooth, clamp } from './sim.js';
import { mix, paint, part } from './textures.js';

var MAP_W = 0.16, MAP_H = 0.48;      // one of the four panels, in metres

// The map, folded. unfold(t) opens it (0 folded … 1 flat), keeping it centred on its group's origin.
export function createMap(P) {
  var map = new THREE.Group();
  var inner = new THREE.Group();
  map.add(inner);
  var atlasTex = atlas(P);
  var folds = [];
  var parent = inner;
  for (var i = 0; i < 4; i++) {
    var fold = new THREE.Group();
    if (i) fold.position.x = MAP_W;
    var panel = new THREE.Mesh(new THREE.PlaneGeometry(MAP_W, MAP_H), new THREE.MeshStandardMaterial({ map: part(atlasTex, i / 4, 1 / 4), side: THREE.DoubleSide, roughness: 0.9 }));
    panel.position.x = MAP_W / 2;
    fold.add(panel);
    parent.add(fold);
    folds.push(fold);
    parent = fold;
  }
  function unfold(t) {
    for (var k = 1; k < 4; k++) {
      var local = smooth(clamp((t - (k - 1) * 0.3) / 0.4, 0, 1));
      folds[k].rotation.y = (Math.PI - 0.05) * (1 - local) * (k % 2 ? 1 : -1);
    }
    inner.position.x = -(MAP_W / 2 + (MAP_W * 1.5) * smooth(t));
  }
  unfold(0);
  map.visible = false;
  return { group: map, unfold: unfold };
}

// The paper road atlas that unfolds out of the glovebox: a coast, parks, mountain marks, highways from edge to
// edge, and a red route through towns
function atlas(P) {
  var r = rng(18);
  return paint(1024, 768, function (g, w, h) {
    g.fillStyle = P.paperRaised;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = P.line;
    g.lineWidth = 1;
    for (var x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (var y = 0; y <= h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    // Coast along the top right
    g.fillStyle = mix(P.sky, P.paper, 0.35);
    g.beginPath();
    g.moveTo(w * 0.62, 0);
    for (var k = 0; k <= 12; k++) g.lineTo(w * (0.62 + k * 0.03) + (r() - 0.5) * 18, h * (k * 0.025) + (r() - 0.5) * 14);
    g.lineTo(w, h * 0.36);
    g.lineTo(w, 0);
    g.fill();
    g.fillStyle = mix(P.meadow, P.paper, 0.45);
    for (k = 0; k < 6; k++) {
      g.beginPath();
      g.ellipse(w * (0.1 + r() * 0.6), h * (0.2 + r() * 0.7), 30 + r() * 50, 18 + r() * 30, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    // Mountain marks
    g.strokeStyle = P.inkSoft;
    g.lineWidth = 2;
    for (k = 0; k < 9; k++) {
      var mx = w * (0.18 + k * 0.045), my = h * (0.3 + Math.sin(k) * 0.04);
      g.beginPath();
      g.moveTo(mx - 14, my + 10);
      g.lineTo(mx, my - 10);
      g.lineTo(mx + 14, my + 10);
      g.stroke();
    }
    // Highways: smooth curves from one edge to the other
    for (k = 0; k < 9; k++) {
      var across = k % 2 === 0;
      var a = 0.1 + r() * 0.8, b = 0.1 + r() * 0.8, c = 0.1 + r() * 0.8;
      g.strokeStyle = k < 3 ? P.asphalt : P.inkSoft;
      g.lineWidth = k < 3 ? 5 : 2;
      g.beginPath();
      if (across) {
        g.moveTo(0, a * h);
        g.quadraticCurveTo(w / 2, c * h, w, b * h);
      } else {
        g.moveTo(a * w, 0);
        g.quadraticCurveTo(c * w, h / 2, b * w, h);
      }
      g.stroke();
    }
    // Fold lines between the four panels
    g.strokeStyle = P.line;
    g.lineWidth = 3;
    [1, 2, 3].forEach(function (f) { g.beginPath(); g.moveTo(w * f / 4, 0); g.lineTo(w * f / 4, h); g.stroke(); });
    // The route, its towns and their names
    var pts = [[0.08, 0.8, 'Moab'], [0.28, 0.64, 'Green River'], [0.46, 0.68, 'Torrey'], [0.6, 0.46, 'Escalante'], [0.78, 0.42, 'Page'], [0.92, 0.6, 'Kanab']];
    g.strokeStyle = P.suvRed;
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(function (p, n) { g[n ? 'lineTo' : 'moveTo'](p[0] * w, p[1] * h); });
    g.stroke();
    g.font = '600 24px ' + P.fontUi;
    g.textAlign = 'center';
    pts.forEach(function (p) {
      g.fillStyle = P.paperRaised;
      g.strokeStyle = P.ink;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(p[0] * w, p[1] * h, 12, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = P.ink;
      g.fillText(p[2], p[0] * w, p[1] * h + 42);
    });
    g.font = 'italic 700 56px ' + P.fontTitle;
    g.textAlign = 'left';
    g.fillText('Road Atlas', 40, 80);
  });
}
