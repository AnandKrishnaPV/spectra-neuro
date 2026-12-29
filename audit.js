import { area } from "./engine.js";
import prints from "./assets/prints.json";
export const reference = prints.slice(0, 1000),
  training = prints.slice(1000);
export function fingerprint(name, sha, gray, w, h) {
  const grid = area(gray, w, h, 9, 8);
  function diff(flip) {
    let bits = 0n;
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        let i = y * 9 + (flip ? 8 - x : x);
        bits = bits * 2n + BigInt(grid[i] > grid[i + (flip ? -1 : 1)]);
      }
    return bits.toString(16).padStart(16, "0");
  }
  return [name, sha, diff(false), diff(true)];
}
function pop(x) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}
export function compare(train = training, test = reference) {
  const exact = new Map(test.map((r, i) => [r[1], i]));
  const pairs = test.map((r) => [
    parseInt(r[2].slice(0, 8), 16),
    parseInt(r[2].slice(8), 16),
    parseInt(r[3].slice(0, 8), 16),
    parseInt(r[3].slice(8), 16),
  ]);
  return train
    .map((row) => {
      if (exact.has(row[1]))
        return { row, match: test[exact.get(row[1])], dist: 0, kind: "Exact" };
      let a = parseInt(row[2].slice(0, 8), 16),
        b = parseInt(row[2].slice(8), 16),
        index = -1,
        best = 65,
        flip = false;
      for (let i = 0; i < pairs.length; i++) {
        let v = pairs[i],
          f = pop(a ^ v[0]) + pop(b ^ v[1]),
          m = pop(a ^ v[2]) + pop(b ^ v[3]);
        if (f < best || m < best) {
          index = i;
          best = Math.min(f, m);
          flip = m < f;
        }
      }
      return {
        row,
        match: test[index],
        dist: best,
        kind: flip ? "Mirrored" : "Near",
      };
    })
    .sort(
      (a, b) => (b.kind === "Exact") - (a.kind === "Exact") || a.dist - b.dist,
    );
}
