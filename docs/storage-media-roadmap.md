# TeleDisco storage and media roadmap

Proposed implementation backlog for review; not a claim that the features below are already shipped. Preserve original media bytes and backwards compatibility; respect Telegram rate limits and authorization.

## 1. P0: Resumable multipart upload queue and account-aware part sizing

**Area:** Storage / reliability

Replace the fixed 1,900 MiB storage document size with configurable 256/512/1024/1900 MiB profiles and an optional Premium profile bounded by Telegram app-config upload limits. Persist transfer/file IDs, source fingerprint, completed document references and offsets in a journal. Respect cancellation, retain completed documents until resume or explicit cleanup, and support unknown-length input via bounded spool or clearly documented non-resumable mode.

**Acceptance criteria:** Crash after part N, restart and resume without uploading completed parts; changed source is rejected; test exact boundaries, zero/unknown-length, standard/premium limits and bounded RAM; no bypass of Telegram throttles.

## 2. P0: Transactional metadata, remote manifests and disaster recovery

**Area:** Storage / metadata

Introduce schema versioned SQLite/WAL metadata behind an adapter; migrate existing JSON indexes with backup/rollback. Store committed per-file manifests remotely (stable file ID, part sequence/size/offset, message locator, version/hash, encryption metadata), publish only after validation, and support rebuilding an index from committed manifests. Preserve imported file references and multi-device conflict information.

**Acceptance criteria:** Simulate crash before/after commit and remote index loss; reconstruct encrypted and unencrypted files; validate migration and old snapshot recovery; no success acknowledgment before durable local state.

## 3. P0: Safe multi-device deletion, recycle bin and file version retention

**Area:** Storage / reliability

Replace immediate local-index orphan deletion with tombstones, retention and a reconciliation-driven garbage collector. Preserve in-flight readers and remote versions, imported telegram messages, shared/copied chunks, and pending uploads. Provide restore and explicit purge; conservative default if remote state is stale.

**Acceptance criteria:** Two PCs edit/delete concurrently; old reader finishes; copied files remain readable; restores work; no Telegram deletion while reachability is uncertain.

## 4. P0: End-to-end integrity and authenticated random-access encryption

**Area:** Security

Add whole-file SHA-256 and per-block or per-part hashes; versioned authenticated blocks (e.g. AES-256-GCM with unique nonce per key/block and authenticated file/version/offset). Preserve legacy CTR readability and provide opt-in verified migration; verify each authenticated block before returning bytes. Keep keys out of logs/metadata plaintext and document cache protection.

**Acceptance criteria:** Tampered ciphertext, missing/reordered/truncated parts and wrong key fail closed; random range across block boundaries works; no nonce reuse; legacy data remains readable; verify full restored file.

## 5. P0: Honor Telegram flood waits and coordinate transfer scheduling

**Area:** Storage / networking

Centralize account-level rate limiter, full server-indicated FLOOD_WAIT/FLOOD_PREMIUM_WAIT handling, bounded retries for transient errors, cancellation-aware pauses and fair global concurrency. Prioritize active playback over background metadata, uploads and thumbnails without starving them. Surface throttling to UI; never rotate accounts or otherwise circumvent service limits.

**Acceptance criteria:** Mock long waits and cancellation; no retries before indicated delay; backoff and fairness tested; UI shows waiting time; no unhandled rejected tasks.

## 6. P0: Harden HTTP Range handling and authenticated media endpoint

**Area:** Streaming / protocol

Implement strict single-range parsing (open-ended/suffix/unsatisfiable), 200/206/416 semantics per RFC 9110, stable version ETag, If-Range, HEAD and explicit multi-range policy. Introduce authenticated /api/v1/media/{fileId}/stream endpoint after stable IDs exist, no token in logs, safe local binding. Validate read length and propagate disconnects.

**Acceptance criteria:** Test multipart-boundary seeks, suffix, open-ended, malformed, zero-byte, HEAD, If-Range, invalid auth, cancellation and truncation. Play with VLC and browser.

## 7. P1: Adaptive streaming prefetch, shared RAM cache and read cancellation

**Area:** Streaming / performance

Replace fixed 1→4 concurrency in Telegram readRange with measured throughput/latency/backlog-aware scheduler, bounded global memory and shared in-flight chunk dedup. Prefetch across storage parts, cancel stale speculative reads on seeks/disconnect, prioritize playback. Cache immutable blocks keyed by account/message/version/offset; preserve encryption boundaries.

**Acceptance criteria:** Synthetic variable RTT and bandwidth; bounded concurrency/RAM across simultaneous players; seek storm cancels stale work; no duplicate in-flight requests; continuous playback with adequate upstream throughput.

## 8. P1: Streaming-optimized sparse SSD cache and rclone profiles

**Area:** Streaming / mount

Add explicit media profile using rclone VFS full sparse cache, configurable RAM/read-ahead and SSD budget, while retaining direct-upload mode. Avoid duplicated caching, protect decrypted cache, retain pending writes and enforce available-disk safeguards. Benchmark 1080p/4K profiles and document NTFS sparse support.

**Acceptance criteria:** Test Windows WinFsp with existing direct and cached modes, sparse allocation, budget pressure, seeking and restart; no deletion of pending writes; benchmark cache hit rate.

## 9. P1: FFprobe media index, container probing and optional fast-start remux

**Area:** Streaming / media

Record duration, codecs, resolution, bitrate, HDR, tracks/subtitles and container index/keyframe information where practical. Run FFprobe in isolated bounded worker against authenticated range source or original local input. Cache MP4 moov/MKV cues exact locations; optionally create fast-start derivative without modifying original. Limit background scanning and command execution resources.

**Acceptance criteria:** MP4 moov at start/end and larger than one block, MKV cues, MOV, HEVC/HDR, multitrack files; metadata extraction bounded and cancellable; original SHA unchanged; derivatives tracked.

## 10. P1: Media interoperability and playback benchmark suite

**Area:** QA / streaming

Build synthetic or authorized test corpus and fake Telegram backend, Windows WinFsp integration plus VLC, Kodi, browser, Jellyfin and Plex compatibility matrix. Measure startup/seek p50/p95, rebuffer time, throughput, cache hit rate, memory, RPC count and cross-part reads. Include rate limiting, dropout and missing blocks.

**Acceptance criteria:** Repeatable 1080p/4K/HDR variable bitrate and multiple simultaneous sessions; target e.g. startup <3s / seek <2s only when measured input capacity is sufficient; report actual results and failures; no external protected media.

## 11. P1: Modular headless storage service with secure Docker/Linux deployment

**Area:** Architecture

Extract engine from Electron into shared storage service with REST health/status/transfer APIs, persistent configuration/metadata, graceful shutdown, secure local binding and least privilege. Retain Windows UI as client, add Linux rclone/FUSE mount and documented Docker/Proxmox configuration; never expose raw Telegram session.

**Acceptance criteria:** Windows behavior preserved; container restarts resume jobs; support Linux read/write mount; authentication and secret management tested; no plaintext session in logs.

## 12. P2: Jellyfin/Plex/Kodi integration and GPU transcoding deployment

**Area:** Streaming / integration

Document mounted library and authenticated direct stream integration, mount health and scan scheduling. Prefer direct play; allow server-side remux/transcode for incompatible codecs and subtitles. Provide optional Compose deployment with NVIDIA NVENC/NVDEC device assignment, resource limits and local-only defaults.

**Acceptance criteria:** Jellyfin/Plex scan and playback with split files; MKV/MP4 audio/subtitle handling; GPU/CPU fallback, rate limits and no unnecessary transcoding; document user-authorized media.

## 13. P2: Optional HLS/DASH adaptive bitrate gateway

**Area:** Streaming / media

Add opt-in FFmpeg-backed HLS VOD gateway (fMP4 or TS as appropriate), authenticated playlist/segments, bounded workers and temporary cache, seek/keyframe-aware generation and compatible renditions. Consider DASH after HLS validation. Never rewrite original stored file; use direct play by default; delegate transcoding to Jellyfin if configured.

**Acceptance criteria:** Test compatible browser/mobile/TV clients, quality selection, seeks, concurrent viewers, token expiry, temp cleanup, subtitles and direct-play fallback; document resource needs.

## 14. P2: Content deduplication and optional S3-compatible gateway

**Area:** Storage / integration

Design chunk content-addressing with verification, account-scoped dedup and conservative reference counting; evaluate encrypted dedup privacy tradeoffs (no convergent encryption by default). Add separate S3-compatible gateway scoped initially to GET/HEAD/LIST and range semantics, then multipart upload if appropriate.

**Acceptance criteria:** Identical content reuse within same account without cross-account leak, refs survive copies/deletion, range correctness and S3 client interoperability; document unsupported operations.

## 15. P0: Clarify project license and third-party compliance

**Area:** Governance

Resolve package.json MIT versus LICENCA.txt restrictions with upstream author before distributing modified installers. Keep original credit and notices, audit dependency licenses and Telegram API terms; use personal app credentials, private storage and explicit service limits.

**Acceptance criteria:** Written licensing clarification or explicit distribution permission; consistent metadata; notices retained; no claims of guaranteed unlimited storage or unsupported service behavior.

## Sequencing

1. Governance, integrity, HTTP ranges and flood-wait handling.
2. Durable upload/metadata recovery and safe deletion.
3. Cache, scheduling, media probing and playback benchmarks.
4. Headless service and integrations.
5. Optional derived streaming and S3 interfaces.

Existing files must remain usable; use migration, fault-injection tests, benchmark reports and explicit rollback. Do not merge unrelated changes without tests. Telegram is best-effort storage, not a sole backup.
