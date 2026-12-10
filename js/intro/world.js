// The world around my car: the endless road (chunks recycled from behind the car to the front), the meadow
// beside it, the parking lot of the landing, scenery per chunk (pines, fences, a lake, a farmhouse, a gas station,
// signs, mile markers, the billboard), three layers of painted mountains, the sky, the light and the fog. Sizes are in metres.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRoad, recycle, pointAt, terrainY, rng, CHUNK, EDGE, FAR, LOT, PARK, STALLS } from './sim.js';
import * as T from './textures.js';

var COLS = [EDGE, 6.5, 8.5, 11, 15, 20, 27, 36, 47, 60, 76, 95, 120, FAR];
var TREES = 800;
var POSTS = 600;
var GROUND_Y = -12;   // below the lowest the road goes (sim.js keeps it within ±10 m)

export function createWorld(scene, P, seed) {
  var tex = {
    road: T.asphalt(P), grass: T.grass(P), needles: T.needles(P), bark: T.bark(P), wood: T.wood(P),
    billboard: T.billboard(P), sky: T.sky(P),
    gas: T.panel(256, 160, P.suvRed, P.snow, [{ text: 'GAS', font: '700 84px ' + P.fontUi, x: 0.5, y: 0.52 }])
  };
  tex.grass.repeat.set(1 / 8, 1 / 8);
  function std(o) { return new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9 }, o)); }
  var mat = {
    road: std({ map: tex.road, roughness: 0.95 }),
    grass: std({ map: tex.grass, roughness: 1 }),
    needles: std({ map: tex.needles, roughness: 1 }),
    bark: std({ map: tex.bark }),
    wood: std({ map: tex.wood }),
    paper: std({ color: P.paper }),
    red: std({ color: P.suvRed, roughness: 0.6 }),
    redDark: std({ color: P.suvRedDark }),
    roof: std({ color: P.asphalt }),
    metal: std({ color: P.inkSoft, roughness: 0.5, metalness: 0.4 }),
    pine: std({ color: P.pine }),
    water: std({ color: P.lake, roughness: 0.1, metalness: 0.25 }),
    board: std({ map: tex.billboard, roughness: 0.8 }),
    lot: std({ color: T.mix(P.asphalt, P.line, 0.25), roughness: 0.95, side: THREE.DoubleSide }),
    snow: std({ color: P.snow }),
    curb: std({ color: P.line }),
    gas: std({ map: tex.gas })
  };

  // Light: sky and meadow bounce, a warm late-morning sun behind and to the left
  scene.fog = new THREE.Fog(P.horizon, 140, 950);
  scene.background = new THREE.Color(P.horizon);
  scene.add(new THREE.HemisphereLight(P.sky, P.meadow, 1.3));
  var sun = new THREE.DirectionalLight(P.sun, 2.6);
  scene.add(sun, sun.target);

  var sky = new THREE.Mesh(new THREE.SphereGeometry(3900, 32, 16), new THREE.MeshBasicMaterial({ map: tex.sky, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  sky.renderOrder = -2;
  scene.add(sky);

  // The meadow beyond the road's landscape strips, always below the lowest road (so never seen from below).
  // It writes no depth and draws first, so the strips always cover it.
  var groundTex = tex.grass.clone();
  groundTex.repeat.set(900, 900);
  groundTex.needsUpdate = true;
  var ground = new THREE.Mesh(new THREE.CircleGeometry(3600, 64).rotateX(-Math.PI / 2), std({ map: groundTex, roughness: 1, depthWrite: false }));
  ground.renderOrder = -1;
  scene.add(ground);

  var mountains = new THREE.Group();
  [[1500, 110, 330], [2300, 220, 540], [3100, 380, 820]].forEach(function (l, i) {
    var m = new THREE.Mesh(ridge(seed + i, l[0], l[1], l[2]), new THREE.MeshBasicMaterial({ map: T.mountain(P, i), fog: false, side: THREE.DoubleSide, toneMapped: false }));
    mountains.add(m);
  });
  scene.add(mountains);

  // Pines and fence posts: one instanced mesh each, refilled from the chunks on show
  var crownGeo = mergeGeometries([
    new THREE.ConeGeometry(2.1, 5.5, 8).translate(0, 4.6, 0),
    new THREE.ConeGeometry(1.5, 4, 8).translate(0, 7.1, 0),
    new THREE.ConeGeometry(0.9, 2.6, 8).translate(0, 9.2, 0)
  ]);
  var trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.3, 2.6, 6).translate(0, 1.3, 0), mat.bark, TREES);
  var crowns = new THREE.InstancedMesh(crownGeo, mat.needles, TREES);
  var posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1.3, 0.14).translate(0, 0.65, 0), mat.wood, POSTS);
  [trunks, crowns, posts].forEach(function (m) { m.frustumCulled = false; m.count = 0; scene.add(m); });

  var road = createRoad(seed);
  var chunks = [];
  var built = new Map();

  // ---------- One chunk ----------

  function place(c, at, side, d) {
    var p = pointAt([c], c.s0 + at);
    return { x: p.x + Math.cos(p.h) * side * d, y: terrainY(p.y, d), z: p.z + Math.sin(p.h) * side * d, h: p.h };
  }

  function roadGeometry(c) {
    var pos = [], uv = [], idx = [];
    c.pts.forEach(function (p, i) {
      var rx = Math.cos(p.h), rz = Math.sin(p.h), v = (p.s - c.s0) / 12;
      pos.push(p.x - rx * EDGE, p.y + 0.02, p.z - rz * EDGE, p.x + rx * EDGE, p.y + 0.02, p.z + rz * EDGE);
      uv.push(0, v, 1, v);
      if (i) { var a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    return mesh(pos, uv, idx);
  }

  // The land on both sides, with a basin under each lake and a rim around it
  function landGeometry(c, lakes) {
    var pos = [], uv = [], idx = [], nc = COLS.length;
    [-1, 1].forEach(function (side) {
      var cols = side < 0 ? COLS.slice().reverse() : COLS;
      var base = pos.length / 3;
      c.pts.forEach(function (p, i) {
        var rx = Math.cos(p.h), rz = Math.sin(p.h);
        cols.forEach(function (d, j) {
          var x = p.x + rx * side * d, z = p.z + rz * side * d, y = terrainY(p.y, d);
          lakes.forEach(function (l) {
            var dist = Math.hypot(x - l.x, z - l.z);
            if (dist < l.r) y = l.y - 1;
            else if (dist < l.r + 15) y = Math.max(y, l.y + 0.25 + (y - l.y - 0.25) * (dist - l.r) / 15);
          });
          pos.push(x, y, z);
          uv.push(x, -z);
          if (i && j) {
            var a = base + (i - 1) * nc + j - 1, b = base + i * nc + j - 1;
            idx.push(a, a + 1, b, a + 1, b + 1, b);
          }
        });
      });
    });
    return mesh(pos, uv, idx);
  }

  // The lot's surface at road height from the shoulder to the curb, following the road's grade, with a skirt down
  // its outer side and ends so the ditch under it never shows
  function lotGeometry(c) {
    var pos = [], idx = [];
    var pts = c.pts.filter(function (p) { return p.s >= LOT.s0 && p.s <= LOT.s1; });
    function v(p, d, dy) {
      pos.push(p.x + Math.cos(p.h) * d, p.y + 0.03 + dy, p.z + Math.sin(p.h) * d);
      return pos.length / 3 - 1;
    }
    function quad(a, b, cc, d) { idx.push(a, b, cc, b, d, cc); }
    pts.forEach(function (p, i) {
      if (!i) return;
      var q = pts[i - 1];
      quad(v(q, LOT.d0, 0), v(q, LOT.d1, 0), v(p, LOT.d0, 0), v(p, LOT.d1, 0));
      quad(v(q, LOT.d1, 0), v(q, LOT.d1, -0.8), v(p, LOT.d1, 0), v(p, LOT.d1, -0.8));
    });
    [pts[0], pts[pts.length - 1]].forEach(function (p) {
      quad(v(p, LOT.d0, 0), v(p, LOT.d0, -0.8), v(p, LOT.d1, 0), v(p, LOT.d1, -0.8));
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function buildChunk(c) {
    var group = new THREE.Group(), own = [], texs = [], mats = [];
    var parts = {};
    function add(key, geo, at, local) {
      geo.applyMatrix4(local).applyMatrix4(at);
      (parts[key] = parts[key] || []).push(geo);
    }
    function m4(x, y, z, ry) { return new THREE.Matrix4().makeRotationY(ry || 0).setPosition(x, y, z); }
    function face(texture, w, h, at, local) {
      var material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8 });
      var plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      plane.applyMatrix4(new THREE.Matrix4().multiplyMatrices(at, local));
      group.add(plane);
      own.push(plane.geometry);
      mats.push(material);
      if (texture !== tex.billboard && texture !== tex.gas) texs.push(texture);
    }
    function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }

    var lakes = [];
    c.props.forEach(function (p) {
      if (p.type === 'tree') return;
      if (p.type === 'fence') {
        var prev = null;
        for (var a = 0; a <= CHUNK; a += 3) {
          var q = place(c, a, p.side, p.d);
          if (prev) {
            var dx = q.x - prev.x, dz = q.z - prev.z, len = Math.hypot(dx, dz), ry = Math.atan2(dx, dz);
            [0.62, 1.05].forEach(function (hgt) {
              add('wood', box(0.05, 0.1, len), m4((q.x + prev.x) / 2, (q.y + prev.y) / 2 + hgt, (q.z + prev.z) / 2, ry), new THREE.Matrix4());
            });
          }
          prev = q;
        }
        return;
      }
      if (p.type === 'lot') {
        var lot = new THREE.Mesh(lotGeometry(c), mat.lot);
        group.add(lot);
        own.push(lot.geometry);
        // White lines between the spaces, and a curb along the far side
        STALLS.forEach(function (at) {
          var q = pointAt([c], at);
          var mid = PARK.lat;
          add('snow', box(4, 0.02, 0.14), m4(q.x + Math.cos(q.h) * mid, q.y + 0.05, q.z + Math.sin(q.h) * mid, -q.h), new THREE.Matrix4());
        });
        for (var sAt = LOT.s0; sAt < LOT.s1; sAt += 4) {
          var a0 = pointAt([c], sAt), a1 = pointAt([c], sAt + 4);
          var cx = (a0.x + a1.x) / 2 + Math.cos(a0.h) * (LOT.d1 - 0.2), cz = (a0.z + a1.z) / 2 + Math.sin(a0.h) * (LOT.d1 - 0.2);
          add('curb', box(0.4, 0.2, 4.02), m4(cx, (a0.y + a1.y) / 2 + 0.12, cz, -a0.h), new THREE.Matrix4());
        }
        return;
      }
      var o = place(c, p.at, p.side, p.d);
      if (p.type === 'lake') {
        var l = { x: o.x, z: o.z, r: p.r, y: o.y - 0.9 };
        lakes.push(l);
        var water = new THREE.Mesh(new THREE.CircleGeometry(p.r + 3, 40).rotateX(-Math.PI / 2), mat.water);
        water.position.set(l.x, l.y, l.z);
        own.push(water.geometry);
        group.add(water);
        return;
      }
      var M = m4(o.x, o.y, o.z, -o.h);
      if (p.type === 'farm') {
        M = m4(o.x, o.y, o.z, -o.h - p.side * Math.PI / 4);
        add('redDark', box(9, 5, 7), M, m4(0, 2.5, 0));
        add('roof', new THREE.CylinderGeometry(4.5, 4.5, 9.6, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), M, m4(0, 7.25, 0));
        add('roof', box(0.7, 2.2, 0.7), M, m4(2.6, 9.4, 0));
        add('paper', box(1.2, 2.2, 0.1), M, m4(0, 1.1, 3.55));
        add('paper', box(1.3, 1.3, 0.1), M, m4(-3, 2.9, 3.55));
        add('paper', box(1.3, 1.3, 0.1), M, m4(3, 2.9, 3.55));
        add('paper', box(9.1, 0.25, 7.1), M, m4(0, 5, 0));
      } else if (p.type === 'gas') {
        add('roof', box(26, 0.1, 18), M, m4(1, 0.12, 0));
        add('paper', box(12, 0.7, 8), M, m4(0, 5, 0));
        add('red', box(12.2, 0.35, 8.2), M, m4(0, 4.7, 0));
        [[-5, -3], [5, -3], [-5, 3], [5, 3]].forEach(function (xz) { add('metal', box(0.35, 4.6, 0.35), M, m4(xz[0], 2.3, xz[1])); });
        [-2.2, 2.2].forEach(function (x) {
          add('paper', box(1, 0.3, 5), M, m4(x, 0.3, 0));
          add('red', box(0.8, 1.7, 0.6), M, m4(x, 1.3, -1.2));
          add('red', box(0.8, 1.7, 0.6), M, m4(x, 1.3, 1.2));
        });
        add('paper', box(7, 3.4, 5), M, m4(9, 1.7, -2));
        add('red', box(7.05, 0.5, 5.05), M, m4(9, 3.1, -2));
        add('metal', box(0.3, 7, 0.3), M, m4(-9, 3.5, 6));
        face(tex.gas, 2.6, 1.6, M, m4(-9, 7.6, 6.2));
      } else if (p.type === 'sign') {
        M = m4(o.x, o.y, o.z, -o.h - 0.15);
        add('metal', box(0.12, 3.3, 0.12), M, m4(-1.3, 1.65, -0.05));
        add('metal', box(0.12, 3.3, 0.12), M, m4(1.3, 1.65, -0.05));
        add('pine', box(3.25, 1.65, 0.06), M, m4(0, 2.7, -0.04));
        face(T.sign(P, p.town, p.miles), 3.2, 1.6, M, m4(0, 2.7, 0));
      } else if (p.type === 'mile') {
        add('metal', box(0.08, 1.2, 0.08), M, m4(0, 0.6, -0.05));
        face(T.mileMarker(P, p.text), 0.45, 0.9, M, m4(0, 1.45, 0));
      } else if (p.type === 'billboard') {
        M = m4(o.x, o.y, o.z, -o.h - 0.35);
        add('wood', box(0.35, 6.6, 0.35), M, m4(-3, 3.3, -0.35));
        add('wood', box(0.35, 6.6, 0.35), M, m4(3, 3.3, -0.35));
        add('wood', box(9.3, 3.6, 0.2), M, m4(0, 5, -0.15));
        face(tex.billboard, 9, 3.375, M, m4(0, 5, 0));
        c.board = c.s0 + p.at;
      }
    });

    var roadMesh = new THREE.Mesh(roadGeometry(c), mat.road);
    var land = new THREE.Mesh(landGeometry(c, lakes), mat.grass);
    group.add(roadMesh, land);
    own.push(roadMesh.geometry, land.geometry);
    Object.keys(parts).forEach(function (key) {
      var merged = mergeGeometries(parts[key]);
      parts[key].forEach(function (g) { g.dispose(); });
      group.add(new THREE.Mesh(merged, mat[key]));
      own.push(merged);
    });
    scene.add(group);
    built.set(c, { group: group, own: own, texs: texs, mats: mats });
  }

  function dropChunk(c) {
    var b = built.get(c);
    scene.remove(b.group);
    b.own.forEach(function (g) { g.dispose(); });
    b.mats.forEach(function (m) { m.dispose(); });
    b.texs.forEach(T.release);
    built.delete(c);
  }

  // Trees and fence posts of every chunk on show, into the two instanced meshes
  var dummy = new THREE.Object3D();
  function fillInstances() {
    var nt = 0, np = 0;
    chunks.forEach(function (c) {
      c.props.forEach(function (p) {
        if (p.type === 'tree' && nt < TREES) {
          var q = place(c, p.at, p.side, p.d);
          dummy.position.set(q.x, q.y - 0.2, q.z);
          dummy.rotation.set(0, p.at * 7.3, 0);
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          trunks.setMatrixAt(nt, dummy.matrix);
          crowns.setMatrixAt(nt, dummy.matrix);
          nt++;
        } else if (p.type === 'fence') {
          for (var a = 0; a <= CHUNK && np < POSTS; a += 3) {
            var f = place(c, a, p.side, p.d);
            dummy.position.set(f.x, f.y - 0.1, f.z);
            dummy.rotation.set(0, -f.h, 0);
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            posts.setMatrixAt(np++, dummy.matrix);
          }
        }
      });
    });
    trunks.count = crowns.count = nt;
    posts.count = np;
    [trunks, crowns, posts].forEach(function (m) { m.instanceMatrix.needsUpdate = true; });
  }

  // ---------- Each frame ----------

  function update(at, carS) {
    var r = recycle(chunks, road, carS);
    r.removed.forEach(dropChunk);
    r.added.forEach(buildChunk);
    if (r.removed.length || r.added.length) fillInstances();
    sky.position.copy(at);
    mountains.position.set(at.x, 0, at.z);
    ground.position.set(at.x, GROUND_Y, at.z);
    groundTex.offset.set((at.x / 8) % 1, (-at.z / 8) % 1);
    sun.position.set(at.x - 180, at.y + 300, at.z + 220);
    sun.target.position.copy(at);
  }

  // True once the car has driven past a billboard
  function passedBillboard(carS) {
    return chunks.some(function (c) { return c.board !== undefined && carS > c.board + 4; });
  }

  update(new THREE.Vector3(), 0);
  return { chunks: chunks, update: update, passedBillboard: passedBillboard };
}

function mesh(pos, uv, idx) {
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A ring of mountains around the car: an extruded silhouette, peaks from three octaves of seeded noise
function ridge(seed, radius, low, high) {
  var r = rng(seed * 7919 + 3), n = 360;
  var oct = [[7, 0.55], [19, 0.3], [53, 0.15]].map(function (o) {
    return { n: o[0], a: o[1], v: Array.from({ length: o[0] }, r) };
  });
  function noise(t) {
    return oct.reduce(function (sum, o) {
      var f = t * o.n, i = Math.floor(f), k = f - i, s = (1 - Math.cos(k * Math.PI)) / 2;
      return sum + o.a * (o.v[i % o.n] * (1 - s) + o.v[(i + 1) % o.n] * s);
    }, 0);
  }
  var pos = [], uv = [], idx = [];
  for (var i = 0; i <= n; i++) {
    var t = i / n, a = t * Math.PI * 2;
    var h = low + (high - low) * Math.pow(noise(t), 1.6);
    var x = Math.sin(a) * radius, z = -Math.cos(a) * radius;
    pos.push(x, h, z, x, -30, z);
    uv.push(t * 8, h / high, t * 8, 0);
    if (i) { var b = (i - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  return mesh(pos, uv, idx);
}
