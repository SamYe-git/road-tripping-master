// My car: the Kenney Car Kit van (CC0, assets/van.glb), red instead of blue. Its own copy of the kit's colormap
// has the blue body strip repainted from --suv-red-dark to --suv-red (the traffic keeps the kit's colors). The
// body leans and bounces on its springs; the wheels spin with the speed and the front pair steers; a soft shadow.
// Car space: metres, x right, y up from the road, −z forward. Loaded before the landing shows.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bodyPose } from './sim.js';
import { shadow, mix } from './textures.js';

var URL_VAN = new URL('../../assets/van.glb', import.meta.url).href;
var LENGTH = 4.4;                         // metres, bumper to bumper
var BLUE = { x: 448, y: 128, w: 64, h: 128 };   // the van's body strip in the 512 × 512 colormap
var STEER = 0.5;                          // the front wheels' angle at full lock, radians

// The colormap with the body strip repainted red: each pixel keeps its lightness within the strip
function redMap(image, P) {
  var c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  var g = c.getContext('2d');
  g.drawImage(image, 0, 0);
  var sx = image.width / 512, sy = image.height / 512;
  var r = { x: Math.round(BLUE.x * sx), y: Math.round(BLUE.y * sy), w: Math.round(BLUE.w * sx), h: Math.round(BLUE.h * sy) };
  var data = g.getImageData(r.x, r.y, r.w, r.h), px = data.data;
  var lum = [], lo = Infinity, hi = -Infinity;
  for (var i = 0; i < px.length; i += 4) {
    var l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    lum.push(l);
    lo = Math.min(lo, l);
    hi = Math.max(hi, l);
  }
  var cache = {};
  lum.forEach(function (l, k) {
    var t = hi > lo ? Math.round((l - lo) / (hi - lo) * 32) / 32 : 1;
    var hex = cache[t] || (cache[t] = mix(P.suvRedDark, P.suvRed, t));
    px[k * 4] = parseInt(hex.slice(1, 3), 16);
    px[k * 4 + 1] = parseInt(hex.slice(3, 5), 16);
    px[k * 4 + 2] = parseInt(hex.slice(5, 7), 16);
  });
  g.putImageData(data, r.x, r.y);
  return c;
}

export async function createCar(P) {
  var gltf = await new GLTFLoader().loadAsync(URL_VAN);
  var root = gltf.scene;
  root.updateMatrixWorld(true);
  var box = new THREE.Box3().setFromObject(root);
  var size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  var k = LENGTH / size.z;

  // One red material for every part
  var kit = null;
  root.traverse(function (o) { if (o.isMesh && !kit) kit = o.material; });
  var map = new THREE.CanvasTexture(redMap(kit.map.image, P));
  map.flipY = kit.map.flipY;
  map.colorSpace = kit.map.colorSpace;
  map.magFilter = kit.map.magFilter;
  map.minFilter = kit.map.minFilter;
  map.wrapS = kit.map.wrapS;
  map.wrapT = kit.map.wrapT;
  var mat = kit.clone();
  mat.map = map;
  root.traverse(function (o) {
    if (!o.isMesh) return;
    if (o.material !== mat) {
      if (o.material.map) o.material.map.dispose();
      o.material.dispose();
    }
    o.material = mat;
  });

  // The kit's van faces +z, its size in kit units: turned to face −z, scaled to real size, centred, wheels on y = 0
  function fitted() {
    var fit = new THREE.Group();
    fit.scale.setScalar(k);
    fit.position.set(-mid.x * k, -box.min.y * k, -mid.z * k);
    var turn = new THREE.Group();
    turn.rotation.y = Math.PI;
    turn.add(fit);
    return { turn: turn, fit: fit };
  }

  var group = new THREE.Group();    // placed on the road by drive.js
  group.rotation.order = 'YXZ';
  var body = new THREE.Group();     // leans and bounces on its springs
  group.add(body);
  var bodyFit = fitted(), wheelFit = fitted();
  body.add(bodyFit.turn);
  group.add(wheelFit.turn);

  var wheels = [];
  root.children.slice().forEach(function (o) {
    if (/^wheel-/.test(o.name)) {
      o.rotation.order = 'YXZ';
      wheels.push({ node: o, front: /front/.test(o.name) });
      wheelFit.fit.add(o);
    } else {
      bodyFit.fit.add(o);
    }
  });
  var wheelR = (new THREE.Box3().setFromObject(wheels[0].node).getSize(new THREE.Vector3()).y / 2) * k;

  var shade = new THREE.Mesh(new THREE.PlaneGeometry(size.x * k * 1.65, LENGTH * 1.32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: shadow(P), transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
  }));
  shade.position.set(0.08, 0.02, -0.14);
  shade.renderOrder = 1;
  group.add(shade);

  // The van's outside, in car space, a little larger: the camera is inside once it's in here
  var hull = new THREE.Box3(
    new THREE.Vector3(-size.x * k / 2, 0, -LENGTH / 2),
    new THREE.Vector3(size.x * k / 2, size.y * k, LENGTH / 2)
  ).expandByScalar(0.15);

  var roll = 0;
  return {
    group: group,
    contains: function (q) { return hull.containsPoint(q); },
    // Hidden once the camera is inside (the cockpit takes over)
    setOutside: function (on) {
      body.visible = on;
      wheelFit.turn.visible = on;
    },
    update: function (dt, car, time) {
      var pose = bodyPose(car, time);
      body.rotation.z = pose.roll;
      body.position.y = pose.lift;
      roll += car.v * dt / wheelR;
      wheels.forEach(function (w) {
        w.node.rotation.x = roll;
        w.node.rotation.y = w.front ? -car.steer * STEER : 0;
      });
    }
  };
}
