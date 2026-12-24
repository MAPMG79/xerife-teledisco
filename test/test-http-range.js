'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { selectRange } = require('../src/http-range');
const { DriveServer } = require('../src/webdav');
const { IndexStore } = require('../src/index-store');

test('strict single ranges, invalid and unsupported ranges, HEAD', () => {
  const f = (range, extra = {}) => selectRange({ range, size: 10, method: 'GET', etag: '"abc"', ...extra });
  assert.deepEqual(f('bytes=4-6'), { status: 206, start: 4, end: 6 });
  assert.deepEqual(f('bytes=9-'), { status: 206, start: 9, end: 9 });
  assert.deepEqual(f('bytes=-3'), { status: 206, start: 7, end: 9 });
  assert.deepEqual(f('bytes=-999999999999999999999'), { status: 206, start: 0, end: 9 });
  assert.deepEqual(f('bytes=10-'), { status: 416 });
  assert.deepEqual(f('bytes=-0'), { status: 416 });
  assert.deepEqual(f('bytes=0-', { size: 0 }), { status: 416 });
  for (const range of ['bytes=0-1,4-6', 'bytes=6-1', 'bytes=-', 'xbytes=0-1', 'bytes=0-1x', 'items=0-1'])
    assert.equal(f(range).status, 200);
  assert.equal(f('bytes=0-1', { ifRange: '"other"' }).status, 200);
  assert.equal(f('bytes=0-1', { ifRange: '"abc"' }).status, 206);
  assert.equal(f('bytes=0-1', { method: 'HEAD' }).status, 200);
});

test('WebDAV authenticated cross-document playback and seek', async () => {
  const index = new IndexStore('unused.json');
  index.changed = () => {};
  index.putFile('/movie.webm', { size: 10, parts: [{ msgId: 1, size: 5 }, { msgId: 2, size: 5 }] });
  index.putFile('/empty.mp4', { size: 0, parts: [] });
  const calls = [];
  const storage = { async *readRange(part, start, end) {
    calls.push([part.msgId, start, end]);
    yield Buffer.from(part.msgId === 1 ? 'abcde' : 'fghij').subarray(start, end + 1);
  } };
  const server = new DriveServer({ index, storage, token: 'test-secret' });
  await server.listen();
  try {
    const url = 'http://127.0.0.1:' + server.port;
    const get = (path, headers = {}, method = 'GET') => fetch(url + path, { method, headers: { Authorization: 'Bearer test-secret', ...headers } });
    assert.equal((await fetch(url + '/movie.webm')).status, 401);
    const r = await get('/movie.webm', { Range: 'bytes=3-7' });
    assert.equal(r.status, 206);
    assert.equal(r.headers.get('content-range'), 'bytes 3-7/10');
    assert.equal(r.headers.get('content-type'), 'video/webm');
    assert.equal(await r.text(), 'defgh');
    assert.deepEqual(calls, [[1,3,4],[2,0,2]]);
    assert.equal((await get('/empty.mp4', { Range: 'bytes=0-' })).status, 416);
    const head = await get('/movie.webm', { Range: 'bytes=0-1' }, 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), '10');
    const changed = await get('/movie.webm', { Range: 'bytes=0-1', 'If-Range': '"changed"' });
    assert.equal(changed.status, 200);
    assert.equal(await changed.text(), 'abcdefghij');
  } finally { await server.close(); }
});
