// Plain tests for js/email.js. Run: node tests/email.test.js

import assert from 'node:assert/strict';
import { cleanEmail, isEmail } from '../js/email.js';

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

test('a plain address stays the same', function () {
  assert.equal(cleanEmail('friend@gmail.com'), 'friend@gmail.com');
});

test('full-width @ and . from a CJK keyboard become ASCII', function () {
  assert.equal(cleanEmail('friend\uFF20gmail\uFF0Ecom'), 'friend@gmail.com');
  assert.ok(isEmail(cleanEmail('friend\uFF20gmail\uFF0Ecom')));
});

test('spaces and invisible characters go', function () {
  assert.equal(cleanEmail(' friend @gmail.com\u00A0'), 'friend@gmail.com');
  assert.equal(cleanEmail('\u2068friend@gmail.com\u2069\u200B\uFEFF'), 'friend@gmail.com');
});

test('upper case becomes lower case', function () {
  assert.equal(cleanEmail('Friend@Gmail.COM'), 'friend@gmail.com');
});

test('not an email stays not an email', function () {
  assert.equal(isEmail(cleanEmail('')), false);
  assert.equal(isEmail(cleanEmail(null)), false);
  assert.equal(isEmail(cleanEmail('friend@gmail')), false);
  assert.equal(isEmail(cleanEmail('friendgmail.com')), false);
});

if (failed) {
  process.stdout.write('\n' + failed + ' failed\n');
  process.exitCode = 1;
} else {
  process.stdout.write('\nall passed\n');
}
