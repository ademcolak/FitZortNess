import assert from "node:assert/strict";
import test from "node:test";
import { createBackoff } from "../src/pollingBackoff.js";

test("consecutive polling failures wait longer each time up to the cap", () => {
  const backoff = createBackoff();
  const delays = Array.from({ length: 8 }, () => backoff.nextDelay());

  assert.deepEqual(delays, [3000, 6000, 12000, 24000, 48000, 60000, 60000, 60000]);
});

test("a successful poll resets the wait to the base delay", () => {
  const backoff = createBackoff({ baseMs: 100, maxMs: 1000 });
  backoff.nextDelay();
  backoff.nextDelay();
  backoff.reset();

  assert.equal(backoff.nextDelay(), 100);
});

test("the delay stays at the cap after a very long outage", () => {
  const backoff = createBackoff({ baseMs: 3000, maxMs: 60000 });
  let last = 0;
  for (let attempt = 0; attempt < 5000; attempt += 1) last = backoff.nextDelay();

  assert.equal(last, 60000);
});
