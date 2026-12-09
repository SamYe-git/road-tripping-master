// Plain tests for js/draft.js. Run: node tests/draft.test.js

import assert from 'node:assert/strict';
import { draftPlan, pickMatch, assemble, changedDays, currentDays, missingText, stopText } from '../js/draft.js';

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

function place(name, label) { return { name: name, label: label, lat: 30, lon: -97 }; }
function stop(id, name, label, type) {
  return { id: id, name: name, label: label, lat: 30, lon: -97, type: type || 'quick', minutes: 20, leave_at: null, position: id };
}
function day(n, overnight, stops) { return { day: n, overnight: overnight, stops: stops || [], reason: 'Why.' }; }
// Every entry that needs a search is "found" as a place with its own name
function findAll(plan) {
  return plan.entries.map(function (e) {
    var parts = e.query.split(', ');
    return e.stop ? null : place(parts[0], parts.slice(1).join(', '));
  });
}

// Austin → Buc-ee's → Little Rock (Stay) → Nashville (Stay) → Boston
var trip3 = [
  stop(1, 'Austin', 'Austin, TX'),
  stop(2, 'Buc-ee\'s', 'Texarkana, TX'),
  stop(3, 'Little Rock', 'Little Rock, AR', 'stay'),
  stop(4, 'Nashville', 'Nashville, TN', 'stay'),
  stop(5, 'Boston', 'Boston, MA')
];

test('a 3-day reply on a new trip: start, stops then Stays, destination last', function () {
  var answer = {
    start: 'Austin, TX',
    days: [day(1, 'Little Rock, AR', ['Buc-ee\'s, Texarkana, TX']), day(2, 'Nashville, TN'), day(3, 'Boston, MA')]
  };
  var plan = draftPlan(answer, []);
  assert.deepEqual(plan.entries.map(function (e) { return [e.query, e.type, e.day]; }), [
    ['Austin, TX', 'quick', 0],
    ['Buc-ee\'s, Texarkana, TX', 'quick', 0],
    ['Little Rock, AR', 'stay', 0],
    ['Nashville, TN', 'stay', 1],
    ['Boston, MA', 'quick', 2]
  ]);
  var a = assemble(plan, findAll(plan));
  assert.equal(a.routable, true);
  assert.deepEqual(a.missing, []);
  assert.deepEqual(a.stops.map(function (s) { return s.name + '/' + s.type; }),
    ['Austin/quick', 'Buc-ee\'s/quick', 'Little Rock/stay', 'Nashville/stay', 'Boston/quick']);
  assert.equal(a.stops[1].minutes, null, 'new stops have no minutes yet');
  assert.deepEqual(changedDays(plan, []), [0, 1, 2], 'a new trip: every day is new');
});

test('the trip keeps its start and destination when the last overnight is the destination', function () {
  var plan = draftPlan({ start: null, days: [day(1, 'Memphis, TN'), day(2, 'Boston, MA')] }, trip3);
  assert.equal(plan.entries[0].stop, trip3[0]);
  assert.equal(plan.entries[plan.entries.length - 1].stop, trip3[4], 'the destination stays, no search');
});

test('dropping the later days ends the trip at the new last overnight (Knoxville, not New York)', function () {
  var trip = [
    stop(1, '40 William Street', 'Boston, MA'),
    stop(2, 'Carlisle', 'Carlisle, PA', 'stay'),
    stop(3, 'Knoxville', 'Knoxville, TN', 'stay'),
    stop(4, 'Nashville', 'Nashville, TN', 'stay'),
    stop(5, 'New York', 'New York, NY')
  ];
  var answer = { start: null, days: [day(1, 'Carlisle, PA'), day(2, 'Knoxville, TN')] };
  var plan = draftPlan(answer, trip);
  var a = assemble(plan, findAll(plan));
  assert.deepEqual(a.stops.map(function (s) { return s.name + '/' + s.type; }),
    ['40 William Street/quick', 'Carlisle/stay', 'Knoxville/quick'], 'New York and Nashville are gone');
  assert.equal(a.stops[2].id, 3, 'Knoxville is the trip’s own stop, now the destination');
  assert.deepEqual(changedDays(plan, trip), [1]);
});

test('a start given for an existing trip moves the start; the same start is kept', function () {
  var moved = draftPlan({ start: 'Dallas, TX', days: [day(1, 'Little Rock, AR'), day(2, 'Boston, MA')] }, trip3);
  assert.equal(moved.entries[0].stop, null);
  assert.equal(moved.entries[0].query, 'Dallas, TX');
  assert.ok(changedDays(moved, trip3).indexOf(0) > -1, 'Day 1 changes with the start');
  var same = draftPlan({ start: 'Austin, TX', days: [day(1, 'Little Rock, AR'), day(2, 'Boston, MA')] }, trip3);
  assert.equal(same.entries[0].stop, trip3[0]);
});

test('a new destination is searched and marks the last day changed', function () {
  var answer = { days: [day(1, 'Little Rock, AR', ['Buc-ee\'s, Texarkana, TX']), day(2, 'Nashville, TN'), day(3, 'Chicago, IL')] };
  var plan = draftPlan(answer, trip3);
  var end = plan.entries[plan.entries.length - 1];
  assert.equal(end.stop, null);
  assert.equal(end.query, 'Chicago, IL');
  assert.deepEqual(changedDays(plan, trip3), [2]);
});

test('a campground overnight keeps its full name for the search', function () {
  var answer = { start: 'Boston, MA', days: [day(1, 'Mohawk Trail State Forest Campground, Charlemont, MA'), day(2, 'Chicago, IL')] };
  var plan = draftPlan(answer, []);
  assert.equal(plan.entries[1].query, 'Mohawk Trail State Forest Campground, Charlemont, MA');
  assert.equal(plan.entries[1].type, 'stay');
});

test('days: null means no draft', function () {
  assert.equal(draftPlan({ reply: 'I can only help plan this road trip.', changes: [], days: null }, trip3), null);
  assert.equal(draftPlan({ days: [] }, trip3), null);
});

test('a new trip with no start in the answer: no draft', function () {
  assert.equal(draftPlan({ start: null, days: [day(1, 'Boston, MA')] }, []), null);
});

test('a place not found is flagged and left out of the route', function () {
  var answer = { days: [day(1, 'Little Rock, AR', ['Zzqxv Diner, Hope, AR']), day(2, 'Nashville, TN'), day(3, 'Boston, MA')] };
  var plan = draftPlan(answer, trip3);
  var found = findAll(plan);
  var k = plan.entries.findIndex(function (e) { return e.query === 'Zzqxv Diner, Hope, AR'; });
  found[k] = null;
  var a = assemble(plan, found);
  assert.deepEqual(a.missing, [{ query: 'Zzqxv Diner, Hope, AR', day: 0 }]);
  assert.equal(a.routable, true, 'the rest still routes');
  assert.deepEqual(a.stops.map(function (s) { return s.name; }), ['Austin', 'Little Rock', 'Nashville', 'Boston']);
  assert.equal(missingText('Zzqxv Diner, Hope, AR'), 'Couldn’t find ‘Zzqxv Diner, Hope, AR’. Pick it on the map or search.');
});

test('a start or destination not found: flagged, not routable', function () {
  var plan = draftPlan({ start: 'Nowhere, ZZ', days: [day(1, 'Boston, MA')] }, []);
  var a = assemble(plan, [null, place('Boston', 'MA')]);
  assert.equal(a.routable, false);
  assert.deepEqual(a.missing, [{ query: 'Nowhere, ZZ', day: 0 }]);
});

test('only night 2 changed', function () {
  var answer = {
    days: [
      day(1, 'Little Rock, AR', ['Buc-ee\'s, Texarkana, TX']),
      day(2, 'Memphis, TN'),
      day(3, 'Boston, MA')
    ]
  };
  var plan = draftPlan(answer, trip3);
  assert.deepEqual(changedDays(plan, trip3), [1]);
  var kept = plan.entries.filter(function (e) { return e.stop; }).map(function (e) { return e.stop.id; });
  assert.deepEqual(kept, [1, 2, 3, 5], 'unchanged stops are the trip’s own (ids, minutes kept); Nashville is dropped');
  var a = assemble(plan, findAll(plan));
  assert.deepEqual(a.stops.map(function (s) { return s.name; }), ['Austin', 'Buc-ee\'s', 'Little Rock', 'Memphis', 'Boston']);
  assert.equal(a.stops[1].minutes, 20);
});

test('an unchanged answer changes no days; matching ignores case and curly quotes', function () {
  var answer = { days: [day(1, 'little rock, ar', ['Buc-ee’s, Texarkana, TX']), day(2, 'Nashville, TN'), day(3, 'Boston, MA')] };
  assert.deepEqual(changedDays(draftPlan(answer, trip3), trip3), []);
});

test('a Quick stop made the overnight changes its day and keeps its id', function () {
  var answer = { days: [day(1, 'Buc-ee\'s, Texarkana, TX'), day(2, 'Little Rock, AR'), day(3, 'Nashville, TN'), day(4, 'Boston, MA')] };
  var plan = draftPlan(answer, trip3);
  assert.equal(plan.entries[1].stop.id, 2);
  assert.equal(plan.entries[1].stop.type, 'stay');
  assert.equal(trip3[1].type, 'quick', 'the trip’s own stop is not changed');
  assert.deepEqual(changedDays(plan, trip3), [0, 1, 2, 3]);
});

test('stopText: a town by its label, a place with its town', function () {
  assert.equal(stopText({ name: 'Little Rock', label: 'Little Rock, AR' }), 'Little Rock, AR');
  assert.equal(stopText({ name: 'Buc-ee\'s', label: 'Texarkana, TX' }), 'Buc-ee\'s, Texarkana, TX');
  assert.equal(stopText({ name: 'Somewhere', label: '' }), 'Somewhere');
});

test('currentDays splits at each Stay', function () {
  assert.deepEqual(currentDays(trip3), [[1, 2], [3], []]);
  assert.deepEqual(currentDays([]), []);
});

test('pickMatch prefers the state the name ends with', function () {
  var matches = [
    { place: place('Memphis', 'Memphis, FL') },
    { place: place('Memphis', 'Memphis, TN') }
  ];
  assert.equal(pickMatch('Memphis, TN', matches).label, 'Memphis, TN');
  assert.equal(pickMatch('Memphis', matches).label, 'Memphis, FL', 'no state: the first match');
  assert.equal(pickMatch('Memphis, TX', matches).label, 'Memphis, FL', 'no match in that state: the first match');
  assert.equal(pickMatch('Memphis, TN', []), null);
});

if (failed) {
  process.stdout.write(failed + ' failed\n');
  process.exit(1);
}
process.stdout.write('all passed\n');
