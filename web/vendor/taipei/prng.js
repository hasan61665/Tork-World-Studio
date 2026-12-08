/**
 * Deterministic pseudo-random number generation.
 *
 * The whole tool hinges on reproducibility: the same seed + parameters must
 * always yield the same city. We use mulberry32 — a small, fast, well-behaved
 * 32-bit generator — seeded from a string or numeric seed.
 */

/**
 * Hash an arbitrary seed (string or number) into a 32-bit unsigned integer.
 *
 * @param {string|number} seed
 * @returns {number} a 32-bit unsigned integer
 */
export function hashSeed(seed) {
  const str = String(seed);
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i += 1) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

/**
 * Create a mulberry32 PRNG returning floats in [0, 1).
 *
 * @param {string|number} seed
 * @returns {() => number} a deterministic random generator
 */
export function mulberry32(seed) {
  let a = hashSeed(seed);
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
