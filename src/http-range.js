'use strict';
// RFC 9110: ignore unsupported, malformed or multi-range requests (serve full
// representation); return 416 for a valid but unsatisfiable single byte range.
function selectRange({ range, ifRange, size, etag, mtime, method }) {
  const full = { status: 200, start: 0, end: size - 1 };
  if (method !== 'GET' || typeof range !== 'string') return full;
  if (ifRange) {
    // Conservatively require a matching strong entity tag. Dates are not
    // necessarily strong validators for files overwritten within one second.
    if (ifRange !== etag || /^W\//i.test(ifRange)) return full;
  }
  const m = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if (!m || (!m[1] && !m[2])) return full;
  const length = BigInt(size);
  const a = m[1] ? BigInt(m[1]) : null;
  const b = m[2] ? BigInt(m[2]) : null;
  if (a !== null && b !== null && a > b) return full;
  if (length === 0n || (a !== null && a >= length) || (a === null && b === 0n))
    return { status: 416 };
  const start = a === null ? (b >= length ? 0n : length - b) : a;
  const end = a === null || b === null || b >= length ? length - 1n : b;
  return { status: 206, start: Number(start), end: Number(end) };
}
module.exports = { selectRange };
