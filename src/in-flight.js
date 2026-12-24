'use strict';
// Share overlapping requests for immutable message chunks. No data remains
// cached here after completion, and failures never poison a subsequent request.
class InFlight {
  constructor() { this.pending = new Map(); }
  get(key, fetch) {
    if (this.pending.has(key)) return this.pending.get(key);
    const promise = Promise.resolve().then(fetch);
    this.pending.set(key, promise);
    const cleanup = () => { if (this.pending.get(key) === promise) this.pending.delete(key); };
    promise.then(cleanup, cleanup);
    return promise;
  }
}
module.exports = { InFlight };
