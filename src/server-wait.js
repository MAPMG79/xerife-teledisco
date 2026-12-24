'use strict';
// Respect Telegram's full requested delay. Short slices allow a cancelled
// operation to stop without retrying, even during a very long FLOOD_WAIT.
async function waitForServer(seconds, { cancelled = () => false, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), now = () => Date.now() } = {}) {
  const ms = Number(seconds) * 1000;
  if (!Number.isFinite(ms) || ms < 0 || !Number.isSafeInteger(Math.ceil(ms)))
    throw new Error('Invalid server wait');
  const end = now() + Math.ceil(ms);
  while (true) {
    if (cancelled()) throw new Error('Envio cancelado');
    const remaining = end - now();
    if (remaining <= 0) return;
    await sleep(Math.min(remaining, 1000));
  }
}
module.exports = { waitForServer };
