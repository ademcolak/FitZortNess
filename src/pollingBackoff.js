// Art arda gelen polling hatalarinda bekleme suresini ust sinira kadar katlayarak artirir;
// basarili bir istekten sonra reset() ile basa doner.
export function createBackoff({ baseMs = 3000, maxMs = 60000, factor = 2 } = {}) {
  let failures = 0;
  return {
    nextDelay() {
      const delay = Math.min(maxMs, baseMs * factor ** failures);
      failures += 1;
      return delay;
    },
    reset() {
      failures = 0;
    }
  };
}
