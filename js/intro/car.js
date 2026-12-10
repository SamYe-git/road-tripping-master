// My car, built in code: a small, chunky low-poly car made of boxes, like a toy. Red body, white roof and
// cabin, dark grey windows, four round black wheels that spin with the speed (the front pair steers), flat shading
// and a soft shadow. Car space: metres, x right, y up from the road, −z forward. The cabin matches sim.js's
// EYE, REAR_WINDOW and insideCar, so the camera can fly in through the rear window.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bodyPose } from './sim.js';
import { shadow } from './textures.js';

var WHEEL_R = 0.37;

export function createCar(P) {
  function flat(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.6, flatShading: true }, o)); }
  var mat = {
    red: flat(P.suvRed, { roughness: 0.45 }),
    white: flat(P.snow),
    glass: flat(P.inkSoft, { roughness: 0.2, metalness: 0.2 }),
    black: flat(P.ink, { roughness: 0.85 }),
    trim: flat(P.inkSoft),
    light: flat(P.focus, { emissive: new THREE.Color(P.focus), emissiveIntensity: 0.35 }),
    hub: flat(P.line, { metalness: 0.6, roughness: 0.35 })
  };

  var group = new THREE.Group();    // placed on the road by drive.js
  group.rotation.order = 'YXZ';
  var body = new THREE.Group();     // leans and bounces on its springs
  group.add(body);

  var parts = {};
  function box(key, w, h, d, x, y, z) {
    (parts[key] = parts[key] || []).push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  }
  // Body, hood and trunk; the cabin on top, a little toward the back
  box('red', 1.86, 0.6, 4.0, 0, 0.74, 0);
  box('white', 1.7, 0.6, 2.1, 0, 1.32, 0.25);
  // Windows: windshield, rear window, a band down each side
  box('glass', 1.5, 0.4, 0.04, 0, 1.33, -0.81);
  box('glass', 1.5, 0.4, 0.04, 0, 1.33, 1.31);
  [-1, 1].forEach(function (s) {
    box('glass', 0.04, 0.36, 1.8, s * 0.851, 1.33, 0.25);
    box('light', 0.36, 0.16, 0.04, s * 0.6, 0.84, -2.01);   // headlights
    box('light', 0.32, 0.14, 0.04, s * 0.62, 0.86, 2.01);    // tail lights
  });
  box('trim', 1.92, 0.14, 0.12, 0, 0.5, -2.02);   // bumpers
  box('trim', 1.92, 0.14, 0.12, 0, 0.5, 2.02);
  Object.keys(parts).forEach(function (key) {
    var merged = mergeGeometries(parts[key]);
    parts[key].forEach(function (g) { g.dispose(); });
    body.add(new THREE.Mesh(merged, mat[key]));
  });

  // Wheels: a pivot that steers, a round low-poly tire that spins, a hub cap with a bar across it so the spin shows
  var tire = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.38, 16).rotateZ(Math.PI / 2);
  var cap = new THREE.CylinderGeometry(0.15, 0.15, 0.4, 10).rotateZ(Math.PI / 2);
  var bar = new THREE.BoxGeometry(0.42, 0.06, 0.3);
  var hub = mergeGeometries([cap.toNonIndexed(), bar.toNonIndexed()]);
  cap.dispose();
  bar.dispose();
  var wheels = [[-1, -1.25], [1, -1.25], [-1, 1.3], [1, 1.3]].map(function (xz) {
    var pivot = new THREE.Group();
    pivot.position.set(xz[0] * 0.9, WHEEL_R, xz[1]);
    var spin = new THREE.Group();
    spin.add(new THREE.Mesh(tire, mat.black), new THREE.Mesh(hub, mat.hub));
    pivot.add(spin);
    group.add(pivot);
    return { pivot: pivot, spin: spin, front: xz[1] < 0 };
  });

  var shade = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 4.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: shadow(P), transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
  }));
  shade.position.y = 0.02;
  shade.renderOrder = 1;
  group.add(shade);

  var roll = 0;
  return {
    group: group,
    // Hidden once the camera is inside (the cockpit takes over)
    setOutside: function (on) {
      body.visible = on;
      wheels.forEach(function (w) { w.pivot.visible = on; });
    },
    update: function (dt, car, time) {
      var pose = bodyPose(car, time);
      body.rotation.z = pose.roll;
      body.position.y = pose.lift;
      roll -= car.v * dt / WHEEL_R;
      wheels.forEach(function (w) {
        w.spin.rotation.x = roll;
        w.pivot.rotation.y = w.front ? -car.steer * 0.5 : 0;
      });
    }
  };
}
