'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { InFlight } = require('../src/in-flight');
test('coalesces overlapping chunk reads, not independent chunk keys', async () => {
  const flights = new InFlight();
  let calls = 0;
  let resolve;
  const first = flights.get('a@0', () => { calls++; return new Promise(r => { resolve = r; }); });
  const second = flights.get('a@0', () => { calls++; return 'wrong'; });
  const other = flights.get('a@1', () => { calls++; return 'other'; });
  assert.equal(first, second);
  assert.equal(await other, 'other');
  resolve('chunk');
  assert.equal(await first, 'chunk');
  assert.equal(await second, 'chunk');
  assert.equal(calls, 2);
  assert.equal(flights.pending.size, 0);
});
test('failed work can be retried', async () => {
  const flights = new InFlight();
  await assert.rejects(flights.get('key', () => { throw new Error('network'); }), /network/);
  assert.equal(await flights.get('key', () => 'ok'), 'ok');
  assert.equal(flights.pending.size, 0);
});
