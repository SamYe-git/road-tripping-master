// The 3D intro: renderer, my car parked in the lot by the road in a side view (the landing), pulling out onto the
// road while the camera swings behind it, then the endless road with a chase camera, keyboard and touch input,
// the frame loop, the traffic, and Start planning: the car stops, the camera flies into the cockpit, the glovebox
// opens and the map unfolds into the app. Loaded only with import() by intro.js.

import * as THREE from 'three';
import { palette } from './palette.js';
import { fonts, setAnisotropy, disposeTextures } from './textures.js';
import { createWorld } from './world.js';
import { createCar } from './car.js';
import { createCockpit, GLOVE_AT } from './cockpit.js';
import { createModels } from './models.js';
import { createTraffic } from './traffic.js';
import { newCar, stepCar, noseYaw, pointAt, terrainY, follow, chaseTarget, orbitDrag, flyPath, flyPoint, insideCar, smooth,
  smoother, pullOut, inLot, sideToChase, sideLead, EYE, EDGE, CRUISE, PULL } from './sim.js';

var MAX_RATIO = 1.75;
var FOV = 60, MAX_FOV = 80, COCKPIT_FOV = 70, SIDE_FOV = 40;
var LEAD = 0.4;                      // the parked car's centre: this far left of the screen's middle (0 … 1)
var HALF_WIDE = 40 * Math.PI / 180;  // at least this much to each side, when the window allows
var FLY = 1.5;                       // seconds from behind the car to the driver's eye
var MAP_AT = new THREE.Vector3(0, -0.005, -0.42);   // where the map stops in front of the eye, then moves in
var MAP_IN = -0.16;
var MPH = 2.23694;
var ORBIT_REST = 2;                   // seconds after a drag before the camera swings back behind the car
// Where I look from the driver's seat: ahead and a little down, then toward the glovebox
var AHEAD = new THREE.Vector3(EYE.x, EYE.y - 0.3, EYE.z - 1.6);
var TO_GLOVE = new THREE.Vector3().lerpVectors(AHEAD, GLOVE_AT, 0.55);

// ui: { odometer(miles), done(), fail(error) }. Returns the controls intro.js wires up.
export async function startDrive(stage, ui) {
  var P = palette();
  await fonts(P);
  var mine = await createCar(P);   // before the renderer, so a failed load leaves nothing behind
  var renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  var ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);
  renderer.setPixelRatio(ratio);
  setAnisotropy(renderer.capabilities.getMaxAnisotropy());
  var canvas = renderer.domElement;
  canvas.className = 'intro-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 4200);
  scene.add(camera);
  var seed = (Math.random() * 4294967296) >>> 0;
  var world = createWorld(scene, P, seed);
  var cockpit = createCockpit(P);
  mine.group.add(cockpit.group);
  scene.add(mine.group);
  var models = createModels(P);
  var traffic = createTraffic(scene, world.chunks, seed ^ 0x5bd1e995);
  stage.appendChild(canvas);

  var car = newCar();
  var nose = 0;             // the car's nose in the landing (from the pull-out path; while driving, from the wheels)
  var ready = null;         // runs when the car is straight in its lane after pulling out
  var keys = { up: false, down: false, left: false, right: false };
  var touch = { gas: false, brake: false, left: false, right: false };
  var phase = 'parked';     // parked → pullout → drive → stopping → fly → glance → lid → rise → unfold → zoom → done
  var phaseT = 0, time = 0, gone = false, baseFov = FOV;
  var sideOffset = LEAD;
  var cam = null;           // the chase camera's eased place: position, aim and lean
  var orbit = { yaw: 0, pitch: 0 };   // how far a drag has swung the camera around the car
  var drag = null, sinceDrag = ORBIT_REST;
  var fly = null;           // the path into the cockpit, and where the camera looked when it started
  var mapFrom = null;
  var look = new THREE.Vector3(), v = new THREE.Vector3();

  function resize() {
    var w = stage.clientWidth || window.innerWidth, h = stage.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // On narrow tablets, leave room for the 320px sign and its margins.
    sideOffset = Math.max(LEAD, 360 / w - 0.05);
    // Narrower windows get a taller view (up to 80°), so the road ahead stays in sight
    baseFov = Math.min(MAX_FOV, Math.max(FOV, 2 * Math.atan(Math.tan(HALF_WIDE) / camera.aspect) * 180 / Math.PI));
    if (phase === 'drive' || phase === 'stopping') camera.fov = baseFov;
    camera.updateProjectionMatrix();
  }
  resize();

  // ---------- Controls ----------

  // After sign-in: the car pulls out of its space onto the road; onReady runs when it's straight in its lane
  function go(onReady) {
    if (phase !== 'parked') return;
    ready = onReady;
    next('pullout');
  }

  // Start planning: the car eases to a stop, then the camera flies into it
  function start() {
    if (phase !== 'drive') return;
    phase = 'stopping';
    phaseT = 0;
    letGo();
    drag = null;
  }

  // Dragging on the scene (mouse or one finger) swings the camera around the car
  function onDown(e) {
    if (phase !== 'drive' || drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    orbit = orbitDrag(orbit, e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX;
    drag.y = e.clientY;
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    sinceDrag = 0;
    canvas.classList.remove('dragging');
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { canvas.addEventListener(ev, onUp); });

  // Returns true when the key belongs to the drive (so the page doesn't scroll)
  function key(e, down) {
    var k = e.code;
    if (k === 'ArrowUp' || k === 'KeyW') keys.up = down;
    else if (k === 'ArrowDown' || k === 'KeyS') keys.down = down;
    else if (k === 'ArrowLeft' || k === 'KeyA') keys.left = down;
    else if (k === 'ArrowRight' || k === 'KeyD') keys.right = down;
    else return false;
    return true;
  }

  // The touch buttons, held down: 'gas', 'brake', 'left', 'right'
  function press(name, down) { touch[name] = down && phase === 'drive'; }

  // A key or button released while the window was in the background never arrives: let go of everything
  function letGo() {
    keys.up = keys.down = keys.left = keys.right = false;
    touch.gas = touch.brake = touch.left = touch.right = false;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('blur', letGo);

  // ---------- Each frame ----------

  function landing() {
    return phase === 'parked' || phase === 'pullout';
  }

  function tick(dt) {
    time += dt;
    if (landing()) {
      // Parked, or on the path out of the space (it sets the place, speed, wheels and nose)
      if (phase === 'pullout') phaseT += dt;
      var po = pullOut(phase === 'pullout' ? phaseT / PULL.time : 0);
      car.s = po.s;
      car.lat = po.lat;
      car.v = po.v;
      car.steer = po.steer;
      nose = po.nose;
    } else {
      drive(dt);
      nose = noseYaw(car);
    }

    // My car: position from distance and sideways offset (flat in the lot), pitched with the grade, nose turned
    var p = pointAt(world.chunks, car.s);
    var d = Math.abs(car.lat);
    var ground = d > EDGE && !inLot(car.s, car.lat) ? terrainY(p.y, d) : p.y;
    mine.group.position.set(p.x + Math.cos(p.h) * car.lat, ground + 0.02, p.z + Math.sin(p.h) * car.lat);
    mine.group.rotation.set(Math.atan(p.g), -p.h - nose, 0);
    mine.update(dt, car, time);
    cockpit.update(Math.abs(car.v) * MPH, time);
    world.update(mine.group.position, car.s, time);
    traffic.update(dt, car);
    ui.odometer(car.miles);

    if (landing()) side();
    else if (phase === 'drive' || phase === 'stopping') chase(dt);
    if (!landing() && phase !== 'drive') sequence(dt);
  }

  // The keys and touch buttons move the car (only while driving); Start planning eases it to a stop
  function drive(dt) {
    var gas = keys.up || touch.gas, brake = keys.down || touch.brake;
    var left = keys.left || touch.left, right = keys.right || touch.right;
    var pedal = 0, steer = null;
    if (phase === 'drive') {
      pedal = gas === brake ? 0 : gas ? 1 : -1;
      steer = left === right ? null : right ? 1 : -1;
    } else if (phase === 'stopping') {
      car.v = Math.abs(car.v) < 0.3 ? 0 : follow(car.v, 0, 3, dt);
    }
    stepCar(car, steer, pedal, dt);
    var minS = world.chunks[0].s0 + 2;
    if (car.s < minS) {
      car.s = minS;
      car.v = Math.max(0, car.v);
    }
  }

  // The landing's side view (narrower lens, the car on the left), swinging behind the car while it pulls out.
  // When the car is straight in its lane the chase camera takes over from exactly there.
  function side() {
    var t = phase === 'pullout' ? Math.min(1, phaseT / PULL.time) : 0;
    // Preserve enough horizontal field on a portrait tablet to clear the sign.
    var fov = Math.max(baseFov * SIDE_FOV / FOV, 2 * Math.atan(0.52 / camera.aspect) * 180 / Math.PI);
    var g = mine.group.position;
    var c = sideToChase(g.x, g.y, g.z, mine.group.rotation.y, sideLead(fov, camera.aspect, sideOffset), t);
    camera.fov = fov + (baseFov - fov) * smoother(t);
    camera.updateProjectionMatrix();
    camera.position.set(c.x, c.y, c.z);
    // Hold the horizon just below centre for the establishing shot.
    camera.lookAt(c.ax, c.ay + 1.48 * (1 - smoother(t)), c.az);
    if (t < 1) return;
    next('drive');
    cam = null;
    var r = ready;
    ready = null;
    if (r) r();
  }

  // Behind and above the car. Its direction eases after the car's (so turns swing the view smoothly), its place eases
  // after that, quickly enough that speed doesn't stretch the distance; it leans a little into turns. A drag swings it
  // around the car; ORBIT_REST seconds after letting go (or at once after Start) it eases back behind.
  function chase(dt) {
    var g = mine.group.position, yaw = mine.group.rotation.y;
    var lean = -car.steer * Math.min(1, Math.abs(car.v) / CRUISE) * 0.05;
    if (!drag) sinceDrag += dt;
    if (phase === 'stopping' || (!drag && sinceDrag > ORBIT_REST)) {
      var rate = phase === 'stopping' ? 6 : 3;
      orbit = { yaw: follow(orbit.yaw, 0, rate, dt), pitch: follow(orbit.pitch, 0, rate, dt) };
    }
    if (!cam) cam = Object.assign({ lean: 0, yaw: yaw }, chaseTarget(g.x, g.y, g.z, yaw));
    cam.yaw = follow(cam.yaw, yaw, 4, dt);
    var t = chaseTarget(g.x, g.y, g.z, cam.yaw, orbit);
    ['x', 'y', 'z', 'ax', 'ay', 'az'].forEach(function (k) { cam[k] = follow(cam[k], t[k], 20, dt); });
    cam.lean = follow(cam.lean, lean, 3, dt);
    camera.position.set(cam.x, cam.y, cam.z);
    camera.lookAt(cam.ax, cam.ay, cam.az);
    camera.rotateZ(cam.lean);
  }

  function sequence(dt) {
    phaseT += dt;
    if (phase === 'stopping') {
      var behind = Math.abs(orbit.yaw) < 0.05 && Math.abs(orbit.pitch) < 0.05;
      if ((car.v === 0 && behind) || phaseT > 1.5) {
        car.v = 0;
        mine.group.updateMatrixWorld(true);
        fly = {
          path: flyPath(mine.group.worldToLocal(camera.position.clone())),
          aim: mine.group.worldToLocal(new THREE.Vector3(cam.ax, cam.ay, cam.az))
        };
        cockpit.group.visible = true;
        next('fly');
      }
    } else if (phase === 'fly') {
      var t = smooth(Math.min(1, phaseT / FLY));
      var q = flyPoint(fly.path, t);
      if (insideCar(q) || mine.contains(v.set(q.x, q.y, q.z))) mine.setOutside(false);
      camera.position.copy(mine.group.localToWorld(v.set(q.x, q.y, q.z)));
      camera.lookAt(mine.group.localToWorld(look.lerpVectors(fly.aim, AHEAD, t)));
      camera.fov = baseFov + (COCKPIT_FOV - baseFov) * t;
      camera.updateProjectionMatrix();
      if (phaseT >= FLY) {
        mine.setOutside(false);
        next('glance');
      }
    } else if (phase === 'glance') {
      camera.lookAt(mine.group.localToWorld(look.lerpVectors(AHEAD, TO_GLOVE, smooth(Math.min(1, phaseT / 0.5)))));
      if (phaseT >= 0.5) next('lid');
    } else if (phase === 'lid') {
      cockpit.setLid(phaseT / 0.5);
      if (phaseT >= 0.5) {
        var m = cockpit.map.group;
        m.visible = true;
        scene.updateMatrixWorld(true);
        camera.attach(m);
        mapFrom = { pos: m.position.clone(), q: m.quaternion.clone(), s: m.scale.x };
        next('rise');
      }
    } else if (phase === 'rise') {
      var r = smooth(Math.min(1, phaseT / 0.6)), mg = cockpit.map.group;
      mg.position.lerpVectors(mapFrom.pos, MAP_AT, r);
      mg.quaternion.slerpQuaternions(mapFrom.q, new THREE.Quaternion(), r);
      mg.scale.setScalar(mapFrom.s + (1 - mapFrom.s) * r);
      if (phaseT >= 0.6) next('unfold');
    } else if (phase === 'unfold') {
      cockpit.map.unfold(Math.min(1, phaseT / 0.9));
      if (phaseT >= 0.9) next('zoom');
    } else if (phase === 'zoom') {
      cockpit.map.group.position.z = MAP_AT.z + (MAP_IN - MAP_AT.z) * smooth(Math.min(1, phaseT / 0.6));
      if (phaseT >= 0.6) {
        next('done');
        ui.done();
      }
    }
  }
  function next(p) {
    phase = p;
    phaseT = 0;
  }

  // ---------- The loop: paused while the tab is hidden; a lower pixel ratio when frames are slow ----------

  var raf = 0, last = 0, avg = 1 / 60, sinceCheck = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    var raw = (now - last) / 1000;
    last = now;
    try {
      tick(Math.min(0.05, raw));
      renderer.render(scene, camera);
    } catch (err) {
      stop();
      ui.fail(err);
      return;
    }
    avg += (raw - avg) * 0.05;
    sinceCheck += raw;
    if (sinceCheck > 1) {
      sinceCheck = 0;
      if (avg > 1 / 45 && ratio > 0.75) {
        ratio = Math.max(0.75, ratio - 0.25);
        renderer.setPixelRatio(ratio);
        resize();
      }
    }
  }
  function begin() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }
  function onVisibility() {
    if (document.hidden) stop();
    else begin();
  }
  document.addEventListener('visibilitychange', onVisibility);

  tick(0);
  renderer.render(scene, camera);
  begin();
  // The traffic models come after my car is on screen; until then the road is quiet, and if they fail it stays so
  models.loadAll().then(function (kit) {
    if (kit && !gone) traffic.enable(kit);
  }, function () {});

  function dispose() {
    gone = true;
    stop();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', resize);
    window.removeEventListener('blur', letGo);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { canvas.removeEventListener(ev, onUp); });
    scene.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      var mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach(function (m) {
        Object.keys(m).forEach(function (k) { if (m[k] && m[k].isTexture) m[k].dispose(); });
        m.dispose();
      });
    });
    models.dispose();
    disposeTextures();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }

  return { key: key, press: press, go: go, start: start, dispose: dispose };
}
