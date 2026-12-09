// The Kenney Car Kit models (CC0, assets/) for the traffic, the parked cars and the roadwork: loaded after my car
// is on screen, only the ones used. Each is loaded once and shown as clones that share its geometry and the kit's
// one material; every vehicle gets a soft shadow under it.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { shadow } from './textures.js';

var DIR = new URL('../../assets/', import.meta.url).href;
// Real size in metres: a vehicle's length, a cone's or box's height
var SIZE = { sedan: 4.5, suv: 4.7, truck: 5.6, delivery: 5.8, taxi: 4.5, police: 4.8, tractor: 3.6, cone: 0.75, box: 0.9 };

export function createModels(P) {
  var loader = new GLTFLoader();
  var kitMat = null;            // the shared material with assets/Textures/colormap.png
  var templates = {};
  var gone = false;
  var shadowMat = new THREE.MeshBasicMaterial({ map: shadow(P), transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

  // A model in road space: forward is −z, its middle on the origin, its wheels on y = 0, at real size
  async function load(name) {
    var gltf = await loader.loadAsync(DIR + name + '.glb');
    var root = gltf.scene;
    root.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(root);
    var size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    var k = SIZE[name] / (name === 'cone' || name === 'box' ? size.y : size.z);
    var fit = new THREE.Group();
    fit.add(root);
    fit.scale.setScalar(k);
    fit.position.set(-mid.x * k, -box.min.y * k, -mid.z * k);
    var turn = new THREE.Group();
    turn.rotation.y = Math.PI;
    turn.add(fit);
    var model = new THREE.Group();
    model.add(turn);
    model.rotation.order = 'YXZ';
    model.userData.model = name;
    root.traverse(function (o) {
      if (!o.isMesh) return;
      if (!kitMat) kitMat = o.material;
      else if (o.material !== kitMat) {
        if (o.material.map && o.material.map !== kitMat.map) o.material.map.dispose();
        o.material.dispose();
        o.material = kitMat;
      }
    });
    if (name !== 'cone' && name !== 'box') {
      var shade = new THREE.Mesh(new THREE.PlaneGeometry(size.x * k * 1.15, size.z * k * 1.08).rotateX(-Math.PI / 2), shadowMat);
      shade.position.y = 0.02;
      shade.renderOrder = 1;
      model.add(shade);
    }
    if (gone) disposeTree(model);
    else templates[name] = model;
  }

  // Resolves with clone(name) for the models that arrived (a failed one is simply left out)
  async function loadAll() {
    await Promise.all(Object.keys(SIZE).map(function (n) { return load(n).catch(function () { return null; }); }));
    if (gone) return null;
    return { clone: function (name) { return templates[name] ? templates[name].clone(true) : null; } };
  }

  function dispose() {
    gone = true;
    Object.keys(templates).forEach(function (n) { disposeTree(templates[n]); });
    templates = {};
    if (kitMat) {
      if (kitMat.map) kitMat.map.dispose();
      kitMat.dispose();
    }
    shadowMat.dispose();
  }

  return { loadAll: loadAll, dispose: dispose };
}

function disposeTree(o) {
  o.traverse(function (x) { if (x.geometry) x.geometry.dispose(); });
}
