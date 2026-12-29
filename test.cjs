const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  sharp = require("sharp");
const samples = require("./assets/samples.json"),
  expected = require("./assets/test.json");
require("esbuild").buildSync({
  stdin: {
    contents: "export * from './engine.js';export * from './audit.js';",
    resolveDir: __dirname,
  },
  bundle: true,
  platform: "node",
  outfile: __dirname + "/test-core.cjs",
});
const {
  infer,
  overlap,
  area,
  compare,
  reference,
  fingerprint,
} = require("./test-core.cjs");
const read = async (url) =>
  sharp(Buffer.from(url.split(",")[1], "base64"))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
const gray = ({ data, info }) =>
  Uint8Array.from({ length: info.width * info.height }, (_, i) => {
    let c = info.channels,
      k = i * c;
    return c < 3
      ? data[k]
      : Math.round(
          (19595 * data[k] + 38470 * data[k + 1] + 7471 * data[k + 2]) / 65536,
        );
  });
const err = (a, b) => Math.max(...Array.from(a, (v, i) => Math.abs(v - b[i])));
(async () => {
  console.time("audit");
  const r = compare();
  console.timeEnd("audit");
  assert.equal(r.filter((x) => x.kind === "Exact").length, 9);
  assert.equal(r.filter((x) => x.dist <= 3).length, 1096);
  for (let i = 0; i < samples.length; i++) {
    let s = samples[i],
      img = await read(s.src),
      w = img.info.width,
      h = img.info.height,
      im = gray(img);
    let hash = fingerprint(s.file, s.sha, im, w, h);
    const fp = reference.find((x) => x[1] === s.sha);
    assert.deepEqual(hash.slice(2), fp.slice(2));
    const ref = expected[i],
      R = infer(im, w, h);
    let overlapError = 0;
    if (s.mask) {
      const m = await read(s.mask),
        ma = area(
          gray(m).map((x) => +(x > 127)),
          m.info.width,
          m.info.height,
          48,
          48,
        ).map((x) => +(x >= 0.5));
      overlapError = Math.abs(overlap(R.seg, ma).dice - ref.dice);
    }
    const errors = [
      err(R.g, ref.g),
      err(R.obs, ref.q),
      err(R.probs, ref.probs),
      err(R.seg, ref.seg),
      overlapError,
    ];
    console.log(
      s.id,
      "dHash",
      hash[2] === fp[2],
      errors.map((x) => x.toExponential(2)).join(" "),
    );
    assert.ok(errors.every((x) => x < 0.001));
    assert.ok(Math.abs(R.state.reduce((a, b) => a + b, 0) - 1) < 1e-10);
  }
  console.log("All tests passed.");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
