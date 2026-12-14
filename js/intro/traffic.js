// Life on the road, from the Kenney models: oncoming cars in the other lane (moved by sim.js, at most 8, their
// clones reused), a police car or a tractor parked on the shoulder, and cones and boxes at a roadwork spot.
// Nothing shows until the models have arrived; the drive never waits for them.

import { pointAt, terrainY, newTraffic, stepTraffic, EDGE, PARK, ONCOMING } from './sim.js';

export function createTraffic(scene, chunks, seed) {
  var kit = null;               // { clone(name) }, once the models are loaded
  var flow = newTraffic(seed);
  var idle = {};                // model name → hidden clones to reuse
  var driving = new Map();      // oncoming car (sim.js) → its clone
  var placed = new Map();       // chunk → the clones standing beside it

  function take(name) {
    var list = idle[name] || (idle[name] = []);
    var o = list.pop() || kit.clone(name);
    if (!o) return null;
    if (!o.parent) scene.add(o);
    o.visible = true;
    return o;
  }
  function putBack(o) {
    o.visible = false;
    idle[o.userData.model].push(o);
  }

  // On the road at distance s, lat metres right of the centre line, facing along the road (or back toward me)
  function put(o, list, s, lat, back) {
    var p = pointAt(list, s), d = Math.abs(lat);
    o.position.set(p.x + Math.cos(p.h) * lat, (d > EDGE ? terrainY(p.y, d) : p.y) + 0.02, p.z + Math.sin(p.h) * lat);
    o.rotation.set(Math.atan(back ? -p.g : p.g), -p.h + (back ? Math.PI : 0), 0);
  }

  // The parked vehicle or roadwork beside one chunk
  function stand(c) {
    var objs = [];
    function one(name, at, lat, back, lift) {
      var o = take(name);
      if (!o) return;
      put(o, [c], c.s0 + at, lat, back);
      if (lift) o.position.y += lift;
      objs.push(o);
    }
    c.props.forEach(function (p) {
      if (p.type === 'parked') one(p.model, p.at, p.side * p.d, p.side < 0);
      if (p.type === 'roadwork') {
        // Cones taper in from the shoulder to the edge line, with boxes stacked on the shoulder
        for (var a = 0; a <= p.len; a += 4) one('cone', p.at + a, p.side * (a < 12 ? 5 - a / 12 * 1.1 : 3.9));
        one('box', p.at + 16, p.side * 5);
        one('box', p.at + 17.2, p.side * 5.1);
        one('box', p.at + 16.6, p.side * 5.05, false, 0.9);
      }
    });
    return objs;
  }

  function update(dt, car) {
    if (!kit) return;
    placed.forEach(function (objs, c) {
      if (chunks.indexOf(c) < 0) {
        objs.forEach(putBack);
        placed.delete(c);
      }
    });
    chunks.forEach(function (c) { if (!placed.has(c)) placed.set(c, stand(c)); });

    stepTraffic(flow, car.s, car.lat, dt);
    driving.forEach(function (o, t) {
      if (flow.cars.indexOf(t) < 0) {
        putBack(o);
        driving.delete(t);
      }
    });
    flow.cars.forEach(function (t) {
      var o = driving.get(t);
      if (!o) {
        o = take(t.model);
        if (!o) return;
        driving.set(t, o);
      }
      put(o, chunks, t.s, t.lat, true);
    });
  }

  return {
    update: update,
    enable: function (k) {
      kit = k;
      // One passing car in the establishing shot, before distant traffic arrives.
      if (chunks[0].s0 === 0) flow.cars.push({ model: 'sedan', s: PARK.s + 104, lat: ONCOMING, v: 20 });
    }
  };
}
