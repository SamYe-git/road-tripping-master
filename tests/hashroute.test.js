// Plain tests for js/hashroute.js. Run: node tests/hashroute.test.js

import assert from 'node:assert/strict';
import { tripIdOf, shareIdOf, todayIdOf } from '../js/hashroute.js';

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

var ID = '3f2b8c1e-9a4d-4e7f-8b21-6c5d4e3f2a10';

test('#/share/<uuid> gives the id', function () {
  assert.equal(shareIdOf('#/share/' + ID), ID);
});

test('an upper-case id comes back lower case', function () {
  assert.equal(shareIdOf('#/share/' + ID.toUpperCase()), ID);
});

test('a bad share id gives null', function () {
  assert.equal(shareIdOf('#/share/nope'), null);
  assert.equal(shareIdOf('#/share/' + ID.slice(0, -1)), null);
  assert.equal(shareIdOf('#/share/' + ID + 'x'), null);
  assert.equal(shareIdOf('#/share/' + ID + '/'), null);
  assert.equal(shareIdOf('#/share/'), null);
});

test('other routes are not share links', function () {
  assert.equal(shareIdOf('#/plan/' + ID), null);
  assert.equal(shareIdOf('#/view/' + ID), null);
  assert.equal(shareIdOf(''), null);
  assert.equal(shareIdOf(undefined), null);
});

test('#/plan/<uuid> gives the trip id; anything else null', function () {
  assert.equal(tripIdOf('#/plan/' + ID), ID);
  assert.equal(tripIdOf('#/plan'), null);
  assert.equal(tripIdOf('#/plan/123'), null);
  assert.equal(tripIdOf('#/share/' + ID), null);
});

test('#/trip/<uuid>/today gives the trip id; anything else null', function () {
  assert.equal(todayIdOf('#/trip/' + ID + '/today'), ID);
  assert.equal(todayIdOf('#/trip/' + ID.toUpperCase() + '/today'), ID);
  assert.equal(todayIdOf('#/trip/' + ID), null);
  assert.equal(todayIdOf('#/trip/' + ID + '/log'), null);
  assert.equal(todayIdOf('#/plan/' + ID), null);
  assert.equal(tripIdOf('#/trip/' + ID + '/today'), null);
});

if (failed) {
  process.stdout.write('\n' + failed + ' failed\n');
  process.exitCode = 1;
} else {
  process.stdout.write('\nall passed\n');
}
