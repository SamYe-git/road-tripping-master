// Plain tests for js/plan.js. Run: node tests/plan.test.js

import assert from 'node:assert/strict';
import { splitDays, splitShape, limitMinutes, parseDrivers, hm, placeStops, toIso, toLocal, tripDates, inProgress } from '../js/plan.js';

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

// Local time, the same way the page reads a datetime-local value
function t(v) { return new Date(v).getTime(); }
function leg(min) { return { duration: min * 60, distance: min * 1609 }; }
function stop(name, more) { return Object.assign({ name: name, type: 'quick', minutes: null, leave_at: null }, more); }

test('1 day: Start → Quick stop → Destination', function () {
  var trip = { start_at: '2026-12-18T08:00', daily_limit_min: 480, stops: [stop('Austin'), stop('Buc-ee\'s', { minutes: 30 }), stop('Dallas')] };
  var days = splitDays(trip, [leg(60), leg(120)]);
  assert.equal(days.length, 1);
  var d = days[0];
  assert.equal(d.index, 0);
  assert.equal(d.date, t('2026-12-18T08:00'));
  assert.equal(d.from, 'Austin');
  assert.equal(d.to, 'Dallas');
  assert.deepEqual(d.stops.map(function (x) { return x.i; }), [0, 1, 2]);
  assert.deepEqual(d.legs, [0, 1]);
  assert.equal(d.driveMinutes, 180, 'the 30 min stop is not driving');
  assert.equal(d.stops[1].arrival, t('2026-12-18T09:00'));
  assert.equal(d.stops[1].leave, t('2026-12-18T09:30'));
  assert.equal(d.stops[2].arrival, t('2026-12-18T11:30'), 'arrival counts drive + stop minutes');
  assert.equal(d.end, t('2026-12-18T11:30'));
  assert.deepEqual(d.warnings, []);
});

test('3 days: two Stays, each with Leave on', function () {
  var trip = { start_at: '2026-12-18T08:00', daily_limit_min: 480, stops: [
    stop('Austin'),
    stop('Little Rock', { type: 'stay', leave_at: '2026-12-19T09:00' }),
    stop('Nashville', { type: 'stay', leave_at: '2026-12-20T07:30' }),
    stop('Boston')
  ] };
  var days = splitDays(trip, [leg(420), leg(330), leg(450)]);
  assert.equal(days.length, 3);
  assert.deepEqual(days.map(function (d) { return d.from + ' → ' + d.to; }), ['Austin → Little Rock', 'Little Rock → Nashville', 'Nashville → Boston']);
  assert.deepEqual(days.map(function (d) { return d.index; }), [0, 1, 2]);
  assert.deepEqual(days.map(function (d) { return d.driveMinutes; }), [420, 330, 450]);
  assert.deepEqual(days.map(function (d) { return d.date; }), [t('2026-12-18T08:00'), t('2026-12-19T09:00'), t('2026-12-20T07:30')]);
  assert.deepEqual(days[1].stops.map(function (x) { return x.i; }), [2], 'Day 2 lists only its own stops');
  assert.deepEqual(days[1].legs, [1], 'Day 2 starts with the drive from last night’s Stay');
  assert.equal(days[0].stops[1].leave, t('2026-12-19T09:00'));
  assert.equal(days[0].stops[1].defaultLeave, false);
  assert.equal(days[2].end, t('2026-12-20T15:00'));
  days.forEach(function (d) { assert.deepEqual(d.warnings, []); });
});

test('over the limit: warning with minutes and limit, day still there', function () {
  var trip = { start_at: '2026-12-18T07:00', daily_limit_min: 480, stops: [stop('Austin'), stop('Memphis')] };
  var days = splitDays(trip, [leg(580)]);
  assert.equal(days.length, 1);
  assert.equal(days[0].driveMinutes, 580);
  assert.deepEqual(days[0].warnings, [{ kind: 'over_limit', minutes: 580, limit: 480 }]);
});

test('at the limit exactly: no warning', function () {
  var trip = { start_at: '2026-12-18T07:00', daily_limit_min: 480, stops: [stop('A'), stop('B')] };
  assert.deepEqual(splitDays(trip, [leg(480)])[0].warnings, []);
});

test('late arrival: after 10:00 PM on the day it started', function () {
  var trip = { start_at: '2026-12-18T15:00', daily_limit_min: 600, stops: [stop('Austin'), stop('Texarkana', { minutes: 40 }), stop('Little Rock')] };
  var days = splitDays(trip, [leg(300), leg(160)]);
  // 15:00 + 5 h + 40 min + 2 h 40 m = 23:20
  assert.deepEqual(days[0].warnings, [{ kind: 'late', at: t('2026-12-18T23:20') }]);
});

test('arriving at 10:00 PM sharp is not late; past midnight is', function () {
  var onTime = { start_at: '2026-12-18T14:00', daily_limit_min: 600, stops: [stop('A'), stop('B')] };
  assert.deepEqual(splitDays(onTime, [leg(480)])[0].warnings, []);
  var night = { start_at: '2026-12-18T20:00', daily_limit_min: 600, stops: [stop('A'), stop('B')] };
  assert.deepEqual(splitDays(night, [leg(300)])[0].warnings, [{ kind: 'late', at: t('2026-12-19T01:00') }]);
});

test('Stay with no Leave on: next day starts 8:00 AM the next morning', function () {
  var trip = { start_at: '2026-12-18T08:00', daily_limit_min: 480, stops: [stop('Austin'), stop('Little Rock', { type: 'stay' }), stop('Memphis')] };
  var days = splitDays(trip, [leg(420), leg(140)]);
  assert.equal(days.length, 2);
  var stay = days[0].stops[1];
  assert.equal(stay.defaultLeave, true);
  assert.equal(stay.arrival, t('2026-12-18T15:00'));
  assert.equal(stay.leave, t('2026-12-19T08:00'));
  assert.equal(days[1].date, t('2026-12-19T08:00'));
  assert.equal(days[1].end, t('2026-12-19T10:20'));
});

test('Stay with no Leave on, arriving after midnight: still that morning at 8:00', function () {
  var trip = { start_at: '2026-12-18T18:00', daily_limit_min: 600, stops: [stop('A'), stop('B', { type: 'stay' }), stop('C')] };
  var days = splitDays(trip, [leg(480), leg(60)]);
  assert.equal(days[0].stops[1].arrival, t('2026-12-19T02:00'));
  assert.equal(days[1].date, t('2026-12-19T08:00'));
});

test('Quick stop with no minutes: later arrivals are flagged earliest until the next day', function () {
  var trip = { start_at: '2026-12-18T08:00', daily_limit_min: 600, stops: [stop('A'), stop('B'), stop('C', { type: 'stay' }), stop('D')] };
  var days = splitDays(trip, [leg(60), leg(60), leg(60)]);
  assert.equal(days[0].stops[1].earliest, false);
  assert.equal(days[0].stops[2].earliest, true);
  assert.equal(days[1].stops[0].earliest, false);
});

test('Stay whose Leave on is before its arrival is flagged', function () {
  var trip = { start_at: '2026-12-18T08:00', daily_limit_min: 600, stops: [stop('A'), stop('B', { type: 'stay', leave_at: '2026-12-18T10:00' }), stop('C')] };
  var days = splitDays(trip, [leg(180), leg(60)]);
  assert.equal(days[0].stops[1].leaveEarly, true);
});

test('while the route loads (no legs): days are grouped, times and drive minutes unknown, no warnings', function () {
  var trip = { start_at: '2026-12-18T08:00', daily_limit_min: 60, stops: [stop('A'), stop('B', { type: 'stay' }), stop('C')] };
  var days = splitDays(trip, null);
  assert.equal(days.length, 2);
  assert.equal(days[0].driveMinutes, null);
  assert.equal(days[0].stops[1].arrival, null);
  assert.equal(days[1].date, null);
  assert.deepEqual(days[0].warnings, []);
});

test('no Leave (start_at empty): drive minutes still counted, times unknown', function () {
  var trip = { start_at: '', daily_limit_min: 480, stops: [stop('A'), stop('B')] };
  var d = splitDays(trip, [leg(500)])[0];
  assert.equal(d.date, null);
  assert.equal(d.end, null);
  assert.deepEqual(d.warnings, [{ kind: 'over_limit', minutes: 500, limit: 480 }]);
});

test('a Stay as Start or Destination does not split the day', function () {
  var trip = { start_at: '2026-12-18T08:00', daily_limit_min: 480, stops: [stop('A', { type: 'stay' }), stop('B', { type: 'stay' })] };
  assert.equal(splitDays(trip, [leg(60)]).length, 1);
});

test('limitMinutes: 1 to 14 hours in steps of 0.5', function () {
  assert.equal(limitMinutes('8'), 480);
  assert.equal(limitMinutes(' 7.5 '), 450);
  assert.equal(limitMinutes('1'), 60);
  assert.equal(limitMinutes('14'), 840);
  ['0.5', '14.5', '', 'abc', '7.3', '-3'].forEach(function (v) { assert.equal(limitMinutes(v), null, v); });
});

test('parseDrivers and hm', function () {
  assert.deepEqual(parseDrivers('Sam, Alex , ,Jo'), ['Sam', 'Alex', 'Jo']);
  assert.deepEqual(parseDrivers(''), []);
  assert.equal(hm(580), '9 h 40 m');
  assert.equal(hm(480), '8 h');
  assert.equal(hm(45), '45 min');
});

test('splitShape: one piece per leg, cut at each waypoint', function () {
  var coords = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]];
  var pieces = splitShape(coords, [[0, 0], [2.1, 0], [4, 0]]);
  assert.deepEqual(pieces, [[[0, 0], [1, 0], [2, 0]], [[2, 0], [3, 0], [4, 0]]]);
});

function pos(list) { return list.map(function (p) { return p == null ? {} : { position: p }; }); }

test('placeStops: nothing changes when saved stops are in order', function () {
  assert.deepEqual(placeStops(pos([0, 1, 2.5, 3])), []);
});

test('placeStops: a new stop goes halfway between its neighbours', function () {
  assert.deepEqual(placeStops(pos([0, null, 1, 2])), [{ i: 1, position: 0.5 }]);
  assert.deepEqual(placeStops(pos([0, null, null, 1])), [{ i: 1, position: 0.5 }, { i: 2, position: 0.75 }]);
});

test('placeStops: new first and last stops go one past their neighbour', function () {
  assert.deepEqual(placeStops(pos([null, 1, 2, null])), [{ i: 0, position: 0 }, { i: 3, position: 3 }]);
  assert.deepEqual(placeStops(pos([null, null])), [{ i: 0, position: 0 }, { i: 1, position: 1 }]);
});

test('placeStops: only the moved stop gets a new position', function () {
  // 0 1 2 3 4: the stop at 3 dragged between 0 and 1
  assert.deepEqual(placeStops(pos([0, 3, 1, 2, 4])), [{ i: 1, position: 0.5 }]);
});

test('toIso and toLocal round-trip a local time', function () {
  assert.equal(toLocal(toIso('2026-12-18T08:00')), '2026-12-18T08:00');
  assert.equal(toIso(''), null);
  assert.equal(toIso('nonsense'), null);
  assert.equal(toLocal(null), '');
});

test('tripDates: days from the Stays, a Stay with no Leave on is the next day', function () {
  var trip = { start_at: '2026-12-18T08:00', stops: [stop('Austin'), stop('Little Rock', { type: 'stay', leave_at: '2026-12-19T09:00' }), stop('Nashville', { type: 'stay' }), stop('Boston')] };
  var d = tripDates(trip);
  assert.equal(d.count, 3);
  assert.equal(d.first, t('2026-12-18T08:00'));
  assert.equal(d.last, t('2026-12-20T08:00'));
  assert.equal(inProgress(d, new Date('2026-12-20T23:00')), true);
  assert.equal(inProgress(d, new Date('2026-12-21T00:30')), false);
  assert.equal(inProgress(d, new Date('2026-12-17T12:00')), false);
  assert.deepEqual(tripDates({ start_at: '', stops: [stop('A'), stop('B')] }), { first: null, last: null, count: 1 });
});

if (failed) {
  process.stdout.write('\n' + failed + ' failed\n');
  process.exitCode = 1;
} else {
  process.stdout.write('\nall passed\n');
}
