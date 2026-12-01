// Seeded pseudo-random generator (xorshift32): the same seed always gives the
// same spawn pattern, which is what makes the screenshot scenes repeatable.

export function createRandom(seed) {
  let state = (seed | 0) || 0x9e3779b9;
  return function random() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 100000) / 100000;
  };
}

/** A float in [low, high) from the seeded generator. */
export function randomRange(random, low, high) {
  return low + random() * (high - low);
}
