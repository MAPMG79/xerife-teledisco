'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { waitForServer } = require('../src/server-wait');

test('honors the entire wait, including delays above the previous cap', async () => {
  let time = 0;
  await waitForServer(121, { now: () => time, sleep: async ms => { assert.ok(ms <= 1000); time += ms; } });
  assert.equal(time, 121000);
});
test('cancellation stops retries during the wait', async () => {
  let time = 0;
  await assert.rejects(waitForServer(3600, { now: () => time, sleep: async ms => { time += ms; }, cancelled: () => time >= 2000 }), /cancelado/);
  assert.equal(time, 2000);
});
test('rejects invalid delays', async () => {
  await assert.rejects(waitForServer(-1), /Invalid/);
  await assert.rejects(waitForServer(Infinity), /Invalid/);
});
