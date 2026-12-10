// Plain tests for js/intro/sim.js. Run: node tests/intro.test.js

import assert from 'node:assert/strict';
import { createRoad, nextChunk, recycle, pointAt, newCar, stepCar, stepSpeed, stepSteer, bodyPose, follow, chaseTarget, orbitDrag, pullOut, sideToChase, sideLead, inLot, smoother,
  flyPath, flyPoint, insideCar, EYE, REAR_WINDOW, CHASE, ORBIT, CRUISE, LOT, PARK, PULL, STALLS, EDGE, REVERSE, CHUNK, STEPS, BEHIND, AHEAD, MAX_LAT, rng,
  newTraffic, stepTraffic, TRAFFIC_MAX, TRAFFIC_MODELS, ONCOMING, LANE } from '../js/intro/sim.js';

var failed = 0;
function test(name, fn) {
  try {
    fn();
    process.stdout.write('ok    ' + name + '\n');
  } catch (e) {
    failed++;
    process.stdout.write('FAIL  ' + name + '\n      ' + e.message.split('\n').join('\n      ') + '\n');
  }
}

var DT = 1 / 60;
// Drives for some seconds with one pedal (1 gas, −1 brake, 0 none) and one steering input
function run(car, seconds, pedal, steer) {
  for (var t = 0; t < seconds; t += DT) stepCar(car, steer === undefined ? null : steer, pedal, DT);
  return car;
}
function close(a, b, eps) { return Math.abs(a - b) <= eps; }

test('the same seed gives the same numbers', function () {
  var a = rng(42), b = rng(42);
  for (var i = 0; i < 5; i++) assert.equal(a(), b());
});

test('gas speeds up smoothly and never passes cruising speed', function () {
  var car = newCar();
  var max = 0, last = 0;
  for (var t = 0; t < 120; t += DT) {
    stepCar(car, null, 1, DT);
    assert.ok(car.v >= last, 'speed only goes up on the road with gas');
    last = car.v;
    max = Math.max(max, car.v);
  }
  assert.ok(max <= CRUISE, 'max ' + max);
  assert.ok(close(car.v, CRUISE, 1e-9), 'reaches cruising speed, got ' + car.v);
});

test('the brake stops the car, then backs it up no faster than reverse speed', function () {
  var car = run(newCar(), 60, 1);
  var t = 0;
  while (car.v > 0) { stepCar(car, null, -1, DT); t += DT; }
  assert.ok(t < 3, 'stops in ' + t.toFixed(2) + ' s');
  run(car, 30, -1);
  assert.ok(close(car.v, -REVERSE, 1e-9), 'reversing, got ' + car.v);
  assert.equal(stepSpeed(-REVERSE, -1, 'road', DT), -REVERSE);
  run(car, 1, 1);
  assert.ok(car.v > -REVERSE && car.v <= CRUISE, 'gas while backing up brakes first');
});

test('with no pedal the car rolls to exactly 0 and stays', function () {
  var car = run(newCar(), 60, 1);
  run(car, 1, 0);
  assert.ok(car.v > CRUISE - 3 && car.v < CRUISE, 'rolling, got ' + car.v);
  run(car, 30, 0);
  assert.equal(car.v, 0);
  var s = car.s;
  run(car, 2, 0);
  assert.equal(car.s, s, 'a stopped car does not move');
});

test('the wheel returns to 0 when let go', function () {
  assert.equal(stepSteer(0, 1, 1), 1);
  var s = 1;
  for (var t = 0; t < 1; t += DT) s = stepSteer(s, null, DT);
  assert.equal(s, 0);
  s = -0.6;
  for (t = 0; t < 1; t += DT) s = stepSteer(s, null, DT);
  assert.equal(s, 0);
});

test('steering moves the car sideways, but never past the grass limit', function () {
  var car = run(newCar(), 20, 1);
  var lat = car.lat;
  run(car, 0.5, 1, 1);
  assert.ok(car.lat > lat, 'right moves right');
  run(car, 20, 1, 1);
  assert.equal(car.lat, MAX_LAT);
  run(car, 40, 1, -1);
  assert.equal(car.lat, -MAX_LAT);
});

test('off the road slows the car down and shakes it', function () {
  var car = run(newCar(), 60, 1);
  assert.equal(car.shake, 0);
  car.lat = 4.5; // gravel shoulder
  run(car, 4, 1);
  assert.ok(car.v < CRUISE * 0.65, 'gravel, got ' + car.v);
  assert.ok(car.shake > 0);
  car.lat = 8; // grass
  run(car, 4, 1);
  assert.ok(car.v < CRUISE * 0.4, 'grass, got ' + car.v);
  car.lat = 1.8;
  run(car, 60, 1);
  assert.ok(close(car.v, CRUISE, 1e-9), 'back on the road, back to cruising');
});

test('the body leans toward the outside of a turn and bounces more off the road', function () {
  var car = run(newCar(), 60, 1);
  car.steer = 1;
  assert.ok(bodyPose(car, 0).roll > 0, 'a right turn leans the body out to the left');
  car.steer = 0;
  var road = 0, grass = 0;
  for (var t = 0; t < 2; t += DT) {
    car.s += 0.4;
    road = Math.max(road, Math.abs(bodyPose(car, t).lift));
  }
  car.shake = 1;
  for (t = 0; t < 2; t += DT) grass = Math.max(grass, Math.abs(bodyPose(car, t).lift));
  assert.ok(road > 0 && road < 0.02, 'small on the road: ' + road);
  assert.ok(grass > road * 2, 'bigger on the grass: ' + grass);
  assert.equal(bodyPose(newCar(), 1).lift, 0, 'still when parked on the road');
});

test('the chase camera eases toward its target, never past it, whatever the frame rate', function () {
  var a = 0, b = 0;
  for (var i = 0; i < 60; i++) a = follow(a, 10, 4, 1 / 60);
  for (i = 0; i < 120; i++) b = follow(b, 10, 4, 1 / 120);
  assert.ok(close(a, b, 1e-9), '60 fps ' + a + ' vs 120 fps ' + b);
  assert.ok(a < 10 && a > 9.5, 'nearly there after 1 s: ' + a);
  for (i = 0; i < 600; i++) a = follow(a, 10, 4, 1 / 60);
  assert.ok(close(a, 10, 1e-6));
  var c = chaseTarget(0, 0, 0, 0);
  assert.ok(close(c.z, CHASE.back, 1e-9) && close(c.y, CHASE.up, 1e-9), 'behind (+z) and above a car heading −z');
  assert.ok(c.az < 0, 'looks ahead of the car');
  var turned = chaseTarget(0, 0, 0, Math.PI / 2);
  assert.ok(close(turned.x, CHASE.back, 1e-9) && turned.ax < 0, 'stays behind when the car turns');
});

test('dragging swings the camera around the car at the same distance, the short way back, never under the road', function () {
  var dist = function (c) { return Math.hypot(c.x, c.y - CHASE.aimUp, c.z); };
  var still = chaseTarget(0, 0, 0, 0, { yaw: 0, pitch: 0 });
  assert.deepEqual(still, chaseTarget(0, 0, 0, 0), 'no drag is the plain chase camera');
  var front = chaseTarget(0, 0, 0, 0, { yaw: Math.PI, pitch: 0 });
  assert.ok(front.z < 0 && close(dist(front), dist(still), 1e-9), 'half way round: in front, same distance');
  assert.ok(close(front.az, 0, 1e-9), 'from the front it looks at the car, not ahead');
  var o = { yaw: 0, pitch: 0 };
  for (var i = 0; i < 100; i++) o = orbitDrag(o, 20, 0);
  assert.ok(o.yaw >= -Math.PI && o.yaw <= Math.PI, 'yaw stays within −π..π: ' + o.yaw);
  var low = orbitDrag({ yaw: 0, pitch: 0 }, 0, -100000), high = orbitDrag({ yaw: 0, pitch: 0 }, 0, 100000);
  assert.ok(chaseTarget(0, 0, 0, 0, low).y > CHASE.aimUp, 'never below the car');
  assert.ok(chaseTarget(0, 0, 0, 0, high).z > 0, 'never over the top');
  assert.ok(close(orbitDrag({ yaw: 0, pitch: 0 }, 10, 0).yaw, -10 * ORBIT.perPx, 1e-12), 'dragging right swings it the other way');
});

test('the car pulls out of its space onto the right-hand lane smoothly, ending straight and rolling', function () {
  var a = pullOut(0), b = pullOut(1);
  assert.ok(a.s === PARK.s && a.lat === PARK.lat && a.v === 0 && a.nose === 0 && a.steer === 0, 'parked, still');
  assert.ok(close(b.s, PARK.s + PULL.dist, 1e-9) && close(b.lat, LANE / 2, 1e-9), 'in the lane centre');
  assert.ok(close(b.nose, 0, 1e-6) && close(b.steer, 0, 0.02), 'straight, wheels straight');
  assert.ok(close(b.v, PULL.dist / PULL.time, 1e-9) && b.v < CRUISE, 'rolling at a slow speed');
  var prev = a, maxNose = 0;
  for (var i = 1; i <= 300; i++) {
    var p = pullOut(i / 300);
    assert.ok(p.s > prev.s && p.lat <= prev.lat + 1e-9, 'only forward and toward the road at ' + i);
    assert.ok(Math.abs(p.steer - prev.steer) < 0.05, 'the wheel turns smoothly at ' + i);
    assert.ok(p.v >= 0, 'never backward');
    assert.ok(p.lat <= EDGE || inLot(p.s, p.lat), 'off the road only inside the lot at ' + i);
    maxNose = Math.max(maxNose, Math.abs(p.nose));
    prev = p;
  }
  assert.ok(maxNose < 0.6, 'never turns sharper than about 34°: ' + maxNose);
  assert.ok(STALLS.some(function (x) { return x < PARK.s; }) && STALLS.some(function (x) { return x > PARK.s + 2; }), 'parked between two lines');
  assert.ok(inLot(PARK.s, PARK.lat) && !inLot(PARK.s, LANE / 2) && LOT.d0 >= EDGE, 'the space is in the lot, the road is not');
});

test('the side view is beside the car, low, and swings into exactly the chase camera', function () {
  var lead = sideLead(40, 16 / 9, 0.4);
  assert.ok(lead > 0, 'moved forward so the car sits left');
  var side = sideToChase(0, 0, 0, 0, lead, 0);
  assert.ok(side.x > 5 && side.y < CHASE.up, 'to the right of a car heading −z, lower than the chase camera');
  assert.ok(close(side.az, -lead, 1e-9) && close(side.z, -lead, 1e-9), 'looking straight across, moved forward');
  assert.deepEqual(sideToChase(3, 1, -40, 0.2, lead, 1), chaseTarget(3, 1, -40, 0.2), 'ends on the chase camera');
  assert.ok(close(smoother(0), 0, 1e-12) && close(smoother(1), 1, 1e-12) && close(smoother(0.5), 0.5, 1e-12));
});

test('the fly path starts at the camera, passes the rear window and ends at the driver\'s eye', function () {
  var start = { x: 0.4, y: 2.6, z: 7 };
  var pts = flyPath(start);
  var p0 = flyPoint(pts, 0), p1 = flyPoint(pts, 1);
  for (var k of ['x', 'y', 'z']) {
    assert.ok(close(p0[k], start[k], 1e-9), 'starts at ' + k);
    assert.ok(close(p1[k], EYE[k], 1e-9), 'ends at the eye ' + k);
  }
  var mid = flyPoint(pts, 2 / 3);
  assert.ok(close(mid.z, REAR_WINDOW.z, 1e-9), 'through the rear window');
  var prev = p0, wentInside = false, maxStep = 0;
  for (var t = 0.01; t <= 1.0001; t += 0.01) {
    var p = flyPoint(pts, t);
    maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z));
    if (insideCar(p)) wentInside = true;
    else assert.ok(!wentInside, 'once inside, it stays inside');
    prev = p;
  }
  assert.ok(wentInside && insideCar(EYE) && !insideCar(start));
  assert.ok(maxStep < 0.4, 'smooth, no jumps: ' + maxStep);
});

// Position, direction, curvature and grade match where one chunk ends and the next begins
function assertSeams(chunks) {
  for (var i = 1; i < chunks.length; i++) {
    var a = chunks[i - 1], b = chunks[i];
    var end = a.pts[STEPS], start = b.pts[0];
    assert.equal(b.s0, a.s0 + CHUNK, 'chunks are contiguous');
    for (var key of ['x', 'y', 'z', 'h', 'g']) assert.ok(close(end[key], start[key], 1e-9), key + ' matches at seam ' + i);
    assert.equal(a.k1, b.k0, 'curvature matches at seam ' + i);
  }
}

test('the generator joins chunks smoothly (no kinks)', function () {
  var road = createRoad(7);
  var chunks = [];
  for (var i = 0; i < 200; i++) chunks.push(nextChunk(road));
  assertSeams(chunks);
  // Heading never jumps: the turn per 4 m sample stays small, also across seams
  var prev = null, prevTurn = null;
  chunks.forEach(function (c, ci) {
    c.pts.forEach(function (p, pi) {
      if (ci > 0 && pi === 0) return; // the seam point is the previous chunk's last point
      if (prev) {
        var turn = p.h - prev.h;
        assert.ok(Math.abs(turn) < 0.012, 'turn per sample ' + turn);
        if (prevTurn !== null) assert.ok(Math.abs(turn - prevTurn) < 0.002, 'curvature changes gradually');
        prevTurn = turn;
        assert.ok(Math.abs(p.y) <= 12, 'hills stay modest, y ' + p.y);
      }
      prev = p;
    });
  });
});

test('recycled chunks keep the road continuous around the car', function () {
  var road = createRoad(123);
  var chunks = [];
  var r = recycle(chunks, road, 0);
  assert.ok(r.added.length > 5);
  var total = 0;
  for (var s = 0; s < 20000; s += 37) {
    r = recycle(chunks, road, s);
    total += r.removed.length;
    assertSeams(chunks);
    assert.ok(chunks[0].s0 <= s, 'the chunk under the car is kept');
    assert.ok(chunks[0].s0 + CHUNK >= s - BEHIND - CHUNK, 'old chunks are dropped');
    assert.ok(chunks[chunks.length - 1].s0 + CHUNK >= s + AHEAD, 'road ahead is there');
    var p = pointAt(chunks, s);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
  }
  assert.ok(total > 100, 'chunks were recycled');
  assert.ok(chunks.length <= Math.ceil((AHEAD + BEHIND) / CHUNK) + 2, 'a fixed number of chunks');
});

test('two seeds give different roads; one seed gives the same road', function () {
  function shape(seed) {
    var road = createRoad(seed), out = [];
    for (var i = 0; i < 20; i++) out.push(nextChunk(road).pts[STEPS]);
    return out.map(function (p) { return p.x.toFixed(3) + ',' + p.z.toFixed(3); }).join(' ');
  }
  assert.notEqual(shape(1), shape(2));
  assert.equal(shape(99), shape(99));
});

test('scenery: the first billboard comes at about 0.3 mi, then more; signs name real towns', function () {
  var road = createRoad(5), boards = [], signs = 0;
  for (var i = 0; i < 300; i++) {
    var c = nextChunk(road);
    c.props.forEach(function (p) {
      if (p.type === 'billboard') boards.push(c.s0 + p.at);
      if (p.type === 'sign') { signs++; assert.ok(p.town.length > 2 && p.miles > 0); }
    });
  }
  assert.ok(close(boards[0], 0.3 * 1609.344, 1), 'first billboard at ' + boards[0]);
  assert.ok(boards.length >= 5, 'billboards every few miles');
  assert.ok(signs > 0);
});

test('traffic: oncoming cars come in the other lane, at most 8 at once, and are dropped behind the car', function () {
  var t = newTraffic(7), carS = 0, seen = 0, ids = new Set(), maxAlive = 0;
  for (var k = 0; k < 60 * 300; k++) {
    carS += CRUISE * DT;
    stepTraffic(t, carS, LANE / 2, DT);
    maxAlive = Math.max(maxAlive, t.cars.length);
    t.cars.forEach(function (c) {
      if (!ids.has(c)) { ids.add(c); seen++; }
      assert.equal(c.lat, ONCOMING, 'stays in its lane while my car keeps to its own');
      assert.ok(TRAFFIC_MODELS.indexOf(c.model) >= 0);
      assert.ok(c.s > carS - 40 && c.s <= carS + 800, 'only near my car: ' + (c.s - carS));
    });
  }
  assert.ok(maxAlive <= TRAFFIC_MAX, 'alive ' + maxAlive);
  assert.ok(seen >= 25, 'cars seen in 5 minutes: ' + seen);
});

test('traffic: a car meeting mine in its lane moves aside, so they never overlap', function () {
  [ONCOMING, ONCOMING - 1.5, ONCOMING + 1].forEach(function (myLat) {
    var t = newTraffic(11), carS = 0, passed = 0;
    for (var k = 0; k < 60 * 120; k++) {
      carS += CRUISE * DT;
      stepTraffic(t, carS, myLat, DT);
      t.cars.forEach(function (c) {
        if (Math.abs(c.s - carS) < 5) {
          assert.ok(Math.abs(c.lat - myLat) >= 2.2, 'my car at ' + myLat + ', car at ' + c.lat.toFixed(2));
          passed++;
        }
      });
    }
    assert.ok(passed > 0, 'some cars passed mine');
  });
});

test('scenery: parked police cars or tractors and roadwork show up on the shoulder now and then', function () {
  var road = createRoad(5), parked = 0, work = 0;
  for (var i = 0; i < 400; i++) {
    nextChunk(road).props.forEach(function (p) {
      if (p.type === 'parked') {
        parked++;
        assert.ok(p.model === 'police' || p.model === 'tractor');
        assert.ok(p.at >= 0 && p.at <= CHUNK && p.d > LANE && p.d < 5.4);
      }
      if (p.type === 'roadwork') {
        work++;
        assert.ok(p.at >= 0 && p.at + p.len <= CHUNK);
      }
    });
  }
  assert.ok(parked > 15 && parked < 90, 'parked ' + parked);
  assert.ok(work > 8 && work < 70, 'roadwork ' + work);
});

if (failed) {
  process.stdout.write('\n' + failed + ' failed\n');
  process.exitCode = 1;
} else {
  process.stdout.write('\nall passed\n');
}
