// A tiny seeded random stream (mulberry32). The race, the decorations and the
// screenshot scenes all draw from seeded streams, so the same seed always
// builds the same world and the same frame.
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(random, low, high) {
  return low + random() * (high - low);
}

export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}
