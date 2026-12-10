// Pure logic for the 3D intro (no DOM, no Three.js): seeded random numbers, the endless road generator,
// chunk recycling, the parking lot and the pull-out path, the car's speed, steering and body per frame, the chase
// camera's follow and the side-to-chase swing, the fly path into the cockpit, and the oncoming traffic.
// Tested by tests/intro.test.js.

export var SEG = 4;                 // metres between road samples
export var STEPS = 30;              // samples per chunk
export var CHUNK = SEG * STEPS;     // 120 m of road per chunk
export var LANE = 3.6;              // one lane, metres
export var ROAD_HALF = LANE;        // centre line to the white edge line
export var EDGE = 5.4;              // centre line to the end of the gravel shoulder
export var MAX_LAT = 9;             // how far from the centre line the car may go (into the grass)
export var FAR = 150;               // the landscape beside the road reaches this far
export var BEHIND = 130;            // road kept behind the car
export var AHEAD = 960;             // road kept ahead of the car
export var MILE = 1609.344;
export var CRUISE = 26.8;           // m/s, 60 mph
export var REVERSE = 4;             // m/s
export var TRAFFIC_MAX = 8;         // oncoming cars alive at once
export var TRAFFIC_MODELS = ['sedan', 'suv', 'truck', 'delivery', 'taxi'];
export var ONCOMING = -LANE / 2;    // the other lane's centre

var HMAX = 10;                      // the road stays within ±10 m of the meadow's level
var ACCEL = 3.2;                    // m/s² when pulling away
var BRAKE = 12;                     // m/s² on the brake (or gas while rolling backward)
var OFFROAD = 5;                    // m/s² when a rough surface lowers the top speed
var ROLL = 1.6;                     // m/s² rolling to a stop with no pedal, on the road
var STEER_GAIN = 0.16;              // sideways m/s per m/s of speed at full lock
var TURN = 2.6;                     // how fast the wheel turns toward the input, per second
var RETURN = 3;                     // how fast it comes back to straight when let go
var GRIP = { road: 1, gravel: 0.6, grass: 0.35 };
var BILLBOARD_FIRST = 0.3 * MILE;

export var TOWNS = ['Moab', 'Green River', 'Hanksville', 'Torrey', 'Escalante', 'Kanab', 'Page', 'Cortez',
  'Durango', 'Ouray', 'Silverton', 'Telluride', 'Monticello', 'Bluff', 'Gunnison', 'Salida', 'Buena Vista',
  'Leadville', 'Jackson', 'Pinedale', 'Dubois', 'Cody', 'Red Lodge', 'Bozeman', 'Livingston', 'Ely', 'Tonopah',
  'Bishop', 'Lone Pine', 'Flagstaff', 'Winslow', 'Taos', 'Chama', 'Alamosa'];

export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
export function smooth(t) { return t * t * (3 - 2 * t); }

// mulberry32: the same seed always gives the same numbers
export function rng(seed) {
  var a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function between(r, a, b) { return a + (b - a) * r(); }

// ---------- The road ----------

// A road starts at the origin heading "north" (−z). Heading h: forward is (sin h, −cos h), right is (cos h, sin h).
export function createRoad(seed) {
  var r = rng(seed);
  return {
    rand: r,
    end: { s: 0, x: 0, y: 0, z: 0, h: 0, k: 0, g: 0 },
    straight: 2,                     // a calm straight first, while I find the keys
    nextBillboard: BILLBOARD_FIRST,
    firstMile: 20 + Math.floor(r() * 160),
    count: 0
  };
}

// The next 120 m. Curvature (k) and grade (g) ease from the last chunk's end values to new random targets,
// so position, direction and curvature all match at every seam.
export function nextChunk(road) {
  var r = road.rand, a = road.end;
  var k1;
  if (road.straight > 0) {
    road.straight--;
    k1 = 0;
  } else if (r() < 0.18) {
    road.straight = 1 + Math.floor(r() * 2);
    k1 = 0;
  } else {
    var side = r() < 0.5 ? -1 : 1;
    if (a.h > 0.6) side = -1;        // keep heading roughly the same way, so the road never coils up
    else if (a.h < -0.6) side = 1;
    k1 = side * between(r, 1 / 1400, 1 / 380);
  }
  var g1 = clamp(between(r, -0.045, 0.045) - a.y * 0.006, -0.06, 0.06);
  var yEnd = a.y + (a.g + g1) / 2 * CHUNK;
  if (yEnd > HMAX) g1 = 2 * (HMAX - a.y) / CHUNK - a.g;
  if (yEnd < -HMAX) g1 = 2 * (-HMAX - a.y) / CHUNK - a.g;
  g1 = clamp(g1, -0.07, 0.07);

  var pts = [{ s: a.s, x: a.x, y: a.y, z: a.z, h: a.h, g: a.g }];
  var x = a.x, y = a.y, z = a.z, h = a.h;
  for (var i = 1; i <= STEPS; i++) {
    var tm = smooth((i - 0.5) / STEPS);
    var k = a.k + (k1 - a.k) * tm;
    var g = a.g + (g1 - a.g) * tm;
    var hm = h + k * SEG / 2;
    x += Math.sin(hm) * SEG;
    z -= Math.cos(hm) * SEG;
    y += g * SEG;
    h += k * SEG;
    pts.push({ s: a.s + i * SEG, x: x, y: y, z: z, h: h, g: a.g + (g1 - a.g) * smooth(i / STEPS) });
  }
  var chunk = { s0: a.s, k0: a.k, k1: k1, pts: pts, kind: null, props: [] };
  road.end = { s: a.s + CHUNK, x: x, y: y, z: z, h: h, k: k1, g: g1 };
  scenery(road, chunk);
  road.count++;
  return chunk;
}

// What stands beside this chunk: the kind of land, then fences, signs, markers and the billboard
function scenery(road, c) {
  var r = road.rand, props = c.props;
  var roll = r();
  c.kind = road.count < 2 ? 'meadow' : roll < 0.32 ? 'meadow' : roll < 0.58 ? 'forest' : roll < 0.72 ? 'lake' : roll < 0.86 ? 'farm' : 'gas';
  // A lake lies in low ground: only where the road is near the meadow's level, so it's seen from above
  if (c.kind === 'lake' && Math.abs(c.pts[STEPS / 2].y) > 2) c.kind = 'meadow';
  var keep = [];   // places trees must not stand: {at, side, d, r}

  if (c.kind === 'lake') {
    var lake = { type: 'lake', side: r() < 0.5 ? -1 : 1, at: between(r, 50, 70), d: between(r, 42, 55), r: between(r, 18, 26) };
    props.push(lake);
    keep.push(lake);
  } else if (c.kind === 'farm') {
    var farm = { type: 'farm', side: r() < 0.5 ? -1 : 1, at: between(r, 30, 90), d: between(r, 35, 55) };
    props.push(farm);
    keep.push({ at: farm.at, side: farm.side, d: farm.d, r: 14 });
  } else if (c.kind === 'gas') {
    var gas = { type: 'gas', side: 1, at: between(r, 40, 80), d: 19 };
    props.push(gas);
    keep.push({ at: gas.at, side: 1, d: gas.d, r: 18 });
  }

  if (road.count === 0) props.push({ type: 'lot' });   // the parking lot of the landing, on the right

  var n = c.kind === 'forest' ? 36 + Math.floor(r() * 20) : 3 + Math.floor(r() * 6);
  var near = c.kind === 'forest' ? 11 : 24;
  for (var i = 0; i < n; i++) {
    var t = { type: 'tree', side: r() < 0.5 ? -1 : 1, at: r() * CHUNK, d: between(r, near, FAR - 10), scale: between(r, 0.7, 1.35) };
    if (!keep.some(function (k) { return k.side === t.side && Math.hypot(k.at - t.at, k.d - t.d) < k.r + 4; })) props.push(t);
  }
  var fence = r() < 0.35, fenceSide = r() < 0.5 ? -1 : 1;
  if (fence && !(road.count === 0 && fenceSide === 1)) props.push({ type: 'fence', side: fenceSide, d: 8.6 });
  if (r() < 0.3 && road.count > 0) {
    var at = between(r, 10, 110);
    props.push({ type: 'mile', side: 1, at: at, d: 6.3, text: String(road.firstMile + Math.floor((c.s0 + at) / MILE)) });
  }
  if (road.count >= 2 && r() < 0.22) {
    props.push({ type: 'sign', side: 1, at: between(r, 10, 110), d: 7.4, town: TOWNS[Math.floor(r() * TOWNS.length)], miles: 8 + Math.floor(r() * 140) });
  }
  // Now and then a police car or a tractor parked on the shoulder, or cones and boxes at a roadwork spot
  var life = r();
  if (road.count >= 3 && life < 0.12) {
    props.push({ type: 'parked', model: r() < 0.6 ? 'police' : 'tractor', side: r() < 0.7 ? 1 : -1, at: between(r, 15, 105), d: 4.7 });
  } else if (road.count >= 3 && life < 0.2) {
    props.push({ type: 'roadwork', side: 1, at: between(r, 10, 70), len: 40 });
  }
  if (road.nextBillboard >= c.s0 && road.nextBillboard < c.s0 + CHUNK) {
    props.push({ type: 'billboard', side: 1, at: road.nextBillboard - c.s0, d: 13 });
    road.nextBillboard += between(r, 3, 5) * MILE;
  }
}

// Drops chunks far behind the car and adds new ones ahead, so the road never ends
export function recycle(chunks, road, carS) {
  var removed = [], added = [];
  while (chunks.length > 1 && chunks[0].s0 + CHUNK < carS - BEHIND) removed.push(chunks.shift());
  while (!chunks.length || chunks[chunks.length - 1].s0 + CHUNK < carS + AHEAD) {
    var c = nextChunk(road);
    chunks.push(c);
    added.push(c);
  }
  return { removed: removed, added: added };
}

// The road's centre at a distance s (within the chunks): position, heading and grade
export function pointAt(chunks, s) {
  var i = clamp(Math.floor((s - chunks[0].s0) / CHUNK), 0, chunks.length - 1);
  var c = chunks[i];
  var f = clamp((s - c.s0) / SEG, 0, STEPS - 1e-6);
  var j = Math.floor(f), t = f - j;
  var a = c.pts[j], b = c.pts[j + 1];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, h: a.h + (b.h - a.h) * t, g: a.g + (b.g - a.g) * t };
}

// Height of the land d metres from the centre line: flush with the road, a shallow ditch, then easing to the
// meadow's level (0) at the far edge
export function terrainY(roadY, d) {
  if (d <= EDGE) return roadY - 0.04;
  var t = smooth(clamp((d - EDGE) / (FAR - EDGE), 0, 1));
  var ditch = d < 12 ? -0.45 * Math.sin(Math.PI * (d - EDGE) / (12 - EDGE)) : 0;
  return roadY * (1 - t) - 0.04 + ditch;
}

// ---------- The parking lot and pulling out ----------

// The lot beside the first chunk, which is always straight: from s0 to s1 along the road, from the shoulder's
// end (d0) to the curb (d1) on the right. The car stands parallel to the road, nose forward, in the space at PARK.
export var LOT = { s0: 12, s1: 52, d0: EDGE, d1: 16 };
export var PARK = { s: 30, lat: 11 };
export var STALLS = [19, 26, 34, 41, 48];   // the lines between the spaces, s along the road
export var PULL = { time: 3, dist: 40 };     // seconds and metres from the space to straight in the lane

export function inLot(s, lat) {
  return s >= LOT.s0 && s <= LOT.s1 && lat >= LOT.d0 && lat <= LOT.d1;
}

// Ease with no speed, acceleration or jerk at the ends: the curve and the camera start and stop without a jolt
export function smoother(t) { return t * t * t * (t * (t * 6 - 15) + 10); }

// Where the car is u (0 to 1) of the way out of its space: it pulls away gently (distance eases in, ending at
// PULL.dist / PULL.time m/s), while it moves sideways from the space to the right-hand lane on a smooth S.
// nose: radians, positive to the right (as noseYaw); steer: the front wheels, −1 … 1.
export function pullOut(u) {
  u = clamp(u, 0, 1);
  function at(w) {
    var f = w * w * (2 - w);
    var q = clamp((f - 0.08) / 0.84, 0, 1);
    return { s: PARK.s + PULL.dist * f, lat: PARK.lat + (LANE / 2 - PARK.lat) * smoother(q) };
  }
  function nose(w) {
    var a = at(Math.max(0, w - 0.002)), b = at(Math.min(1, w + 0.002));
    return b.s > a.s ? Math.atan((b.lat - a.lat) / (b.s - a.s)) : 0;
  }
  var p = at(u), e = 0.01;
  var ds = at(Math.min(1, u + e)).s - at(Math.max(0, u - e)).s;
  var turn = ds > 0 ? (nose(Math.min(1, u + e)) - nose(Math.max(0, u - e))) / ds : 0;
  return {
    s: p.s, lat: p.lat,
    v: PULL.dist / PULL.time * (4 * u - 3 * u * u),
    nose: nose(u),
    steer: clamp(turn * 7, -1, 1)
  };
}

// ---------- The car ----------

export function newCar() {
  return { s: 0, lat: LANE / 2, v: 0, steer: 0, miles: 0, shake: 0 };
}

export function surfaceAt(lat) {
  var d = Math.abs(lat);
  return d <= ROAD_HALF + 0.4 ? 'road' : d <= EDGE ? 'gravel' : 'grass';
}

// One frame of speed. pedal 1 is gas: speeds up smoothly to cruising speed (lower off the road); −1 is the brake:
// stops, then backs up slowly; 0 rolls to a stop. Never faster than the surface allows.
export function stepSpeed(v, pedal, surface, dt) {
  var grip = GRIP[surface];
  if (pedal === 0) {
    var c = (ROLL + (1 - grip) * 3) * dt;
    return Math.abs(v) <= c ? 0 : v - Math.sign(v) * c;
  }
  var target = pedal > 0 ? CRUISE * grip : -REVERSE * grip;
  var dir = Math.sign(target);
  if (Math.sign(v) === -dir) {
    var b = BRAKE * dt;
    return Math.abs(v) <= b ? 0 : v - Math.sign(v) * b;
  }
  if (Math.abs(v) < Math.abs(target)) {
    var max = Math.abs(target);
    var mag = Math.abs(v) + ACCEL * (pedal < 0 ? 0.5 : 1) * (0.3 + 0.7 * (1 - Math.abs(v) / max)) * dt;
    return dir * Math.min(max, mag);
  }
  var rate = OFFROAD * dt;
  return Math.abs(v - target) <= rate ? target : v - Math.sign(v - target) * rate;
}

// One frame of the steering: toward the input (−1 left … 1 right), or back to straight when there is none
export function stepSteer(steer, input, dt) {
  if (input === null || input === undefined) {
    var b = RETURN * dt;
    return Math.abs(steer) <= b ? 0 : steer - Math.sign(steer) * b;
  }
  var d = clamp(input, -1, 1) - steer, m = TURN * dt;
  return Math.abs(d) <= m ? clamp(input, -1, 1) : steer + Math.sign(d) * m;
}

// One frame of the car: steering, speed, sideways drift from steering, distance and miles
export function stepCar(car, steerInput, pedal, dt) {
  car.steer = stepSteer(car.steer, steerInput, dt);
  var surface = surfaceAt(car.lat);
  car.v = stepSpeed(car.v, pedal, surface, dt);
  car.lat = clamp(car.lat + car.steer * car.v * STEER_GAIN * dt, -MAX_LAT, MAX_LAT);
  car.s += car.v * dt;
  car.miles += Math.abs(car.v) * dt / MILE;
  car.shake = surface === 'road' ? 0 : (surface === 'gravel' ? 0.5 : 1) * Math.min(1, Math.abs(car.v) / 8);
  return car;
}

// The car's nose turns with the wheels while it moves: radians, positive to the right
export function noseYaw(car) {
  return Math.atan(car.steer * STEER_GAIN) * Math.min(1, Math.abs(car.v) / 3) * Math.sign(car.v);
}

// The body on its springs: it leans toward the outside of a turn (roll, radians; positive leans left, as in a
// right turn, which is Three.js's rotation.z seen from behind) and
// bounces a little with the speed, more on gravel and grass (lift, metres)
export function bodyPose(car, time) {
  var speed = Math.min(1, Math.abs(car.v) / CRUISE);
  var roll = car.steer * speed * 0.07;
  var lift = Math.sin(car.s * 1.7) * 0.012 * speed + (Math.sin(time * 23) * 0.6 + Math.sin(time * 37 + 2) * 0.4) * 0.05 * car.shake;
  return { roll: roll, lift: lift };
}

// ---------- The camera ----------

// Eases a value toward its target: the same result whatever the frame rate, never past the target
export function follow(value, target, rate, dt) {
  return value + (target - value) * (1 - Math.exp(-rate * dt));
}

// The chase camera's place for a car at (x, y, z) heading yaw (Three.js's rotation.y, forward is (−sin, −cos)):
// behind and above it, looking at a point a little ahead of it. orbit { yaw, pitch } (radians, from dragging) swings
// it around the car at the same distance; the farther round it goes, the more it looks at the car instead of ahead.
export var CHASE = { back: 7, up: 2.6, aimUp: 1.2, aimAhead: 5 };
var RADIUS = Math.hypot(CHASE.back, CHASE.up - CHASE.aimUp);
var RISE = Math.atan2(CHASE.up - CHASE.aimUp, CHASE.back);
export var ORBIT = { perPx: 0.008, minRise: 0.05, maxRise: 1.2 };

export function chaseTarget(x, y, z, yaw, orbit) {
  var o = orbit || { yaw: 0, pitch: 0 };
  var a = yaw + o.yaw, e = RISE + o.pitch;
  var ahead = CHASE.aimAhead * Math.max(0, Math.cos(o.yaw));
  return {
    x: x + Math.sin(a) * Math.cos(e) * RADIUS, y: y + CHASE.aimUp + Math.sin(e) * RADIUS, z: z + Math.cos(a) * Math.cos(e) * RADIUS,
    ax: x - Math.sin(yaw) * ahead, ay: y + CHASE.aimUp, az: z - Math.cos(yaw) * ahead
  };
}

// Dragging by (dx, dy) pixels: sideways swings the camera all the way round (kept within −π..π, so it returns the
// short way), up and down raise or lower it between just above the road and high over the car
export function orbitDrag(orbit, dx, dy) {
  var yaw = orbit.yaw - dx * ORBIT.perPx;
  yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  var pitch = clamp(orbit.pitch + dy * ORBIT.perPx, ORBIT.minRise - RISE, ORBIT.maxRise - RISE);
  return { yaw: yaw, pitch: pitch };
}

// The landing's side view is the chase camera swung a quarter turn to the car's right, low and farther out (far
// times the distance), moved forward by lead metres so the car sits in the left part of the screen. t from 0
// (side) to 1 (chase) swings it behind.
export var SIDE = { yaw: Math.PI / 2, pitch: 0.12 - RISE, far: 1.5 };

export function sideToChase(x, y, z, yaw, lead, t) {
  var k = 1 - smoother(clamp(t, 0, 1));
  var c = chaseTarget(x, y, z, yaw, { yaw: SIDE.yaw * k, pitch: SIDE.pitch * k });
  var out = 1 + (SIDE.far - 1) * k, py = y + CHASE.aimUp;
  var fx = -Math.sin(yaw) * lead * k, fz = -Math.cos(yaw) * lead * k;
  return {
    x: x + (c.x - x) * out + fx, y: py + (c.y - py) * out, z: z + (c.z - z) * out + fz,
    ax: c.ax + fx, ay: c.ay, az: c.az + fz
  };
}

// How far forward to move the side view so the car's centre sits at a fraction (0 centre … 1 edge) left of the
// screen's middle: from the camera's distance, vertical field of view (degrees) and aspect
export function sideLead(fov, aspect, frac) {
  return frac * RADIUS * SIDE.far * Math.tan(fov * Math.PI / 360) * aspect;
}

// The fly path into the cockpit, in the car's own space (x right, y up, −z forward): a Catmull-Rom curve from where
// the camera starts, down behind the car, through the rear window, to the driver's eye. t from 0 to 1.
export var EYE = { x: -0.38, y: 1.3, z: 0.12 };
export var REAR_WINDOW = { x: -0.15, y: 1.32, z: 1.3 };

export function flyPath(start) {
  return [start, { x: start.x * 0.3, y: 1.9, z: 3.4 }, REAR_WINDOW, EYE];
}

export function flyPoint(pts, t) {
  var n = pts.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
  function cr(a, b, c, d) {
    return 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
  }
  return { x: cr(p0.x, p1.x, p2.x, p3.x), y: cr(p0.y, p1.y, p2.y, p3.y), z: cr(p0.z, p1.z, p2.z, p3.z) };
}

// True once a point (car space) is inside the car's cabin: then the outside of the car is hidden
export function insideCar(p) {
  return Math.abs(p.x) < 0.85 && p.y < 1.62 && p.z < REAR_WINDOW.z && p.z > -1;
}

// ---------- Oncoming traffic ----------

export function newTraffic(seed) {
  return { rand: rng(seed), cars: [], wait: 2 };
}

// One frame: now and then a car appears far ahead in the other lane and drives toward my car; one that would
// meet my car in its lane moves aside; cars behind mine are dropped. At most TRAFFIC_MAX at once.
export function stepTraffic(t, carS, carLat, dt) {
  var r = t.rand;
  t.wait -= dt;
  if (t.wait <= 0) {
    t.wait = between(r, 3, 10);
    if (t.cars.length < TRAFFIC_MAX) {
      t.cars.push({ model: TRAFFIC_MODELS[Math.floor(r() * TRAFFIC_MODELS.length)], s: carS + between(r, 600, 800), lat: ONCOMING, v: between(r, 20, 27) });
    }
  }
  t.cars.forEach(function (c) {
    c.s -= c.v * dt;
    var meeting = c.s > carS - 8 && c.s < carS + 110 && Math.abs(carLat - ONCOMING) < 2.6;
    var target = !meeting ? ONCOMING : carLat > ONCOMING ? ONCOMING - 2.9 : ONCOMING + 3.3;
    c.lat += clamp(target - c.lat, -4 * dt, 4 * dt);
  });
  t.cars = t.cars.filter(function (c) { return c.s > carS - 40; });
  return t;
}
