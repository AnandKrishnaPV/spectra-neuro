import { Matrix, EigenvalueDecomposition } from "ml-matrix";
import model from "./assets/model.json";
export const { stats } = model;
const p = Object.fromEntries(
  Object.entries(model.layers).map(([k, v]) => [
    k,
    new Float32Array(Uint8Array.from(atob(v), (c) => c.charCodeAt(0)).buffer),
  ]),
);
const sum = (a) => a.reduce((n, v) => n + v, 0);
export const clip = (v, a, b) => Math.min(b, Math.max(a, v));
const sigmoid = (v) => 1 / (1 + Math.exp(-v));
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const times = [0.1, 0.5, 1, 2, 5, 10];
export const descriptors = [
  "λ₂",
  "λ₃",
  "λ₄",
  "λ₅",
  "λ₆",
  "λ₇",
  "λ₈",
  "λ₉",
  ...times.map((t) => "Heat trace · " + t),
  "Graph entropy",
  "Cheeger bound",
  "Asymmetry",
  "Dirichlet energy",
  "Spectral radius",
  "λ₃ − λ₂",
];
export function area(src, w, h, W, H) {
  const out = new Float64Array(W * H);
  for (let y = 0; y < H; y++) {
    let y0 = Math.floor((y * h) / H),
      y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / H));
    for (let x = 0; x < W; x++) {
      let x0 = Math.floor((x * w) / W),
        x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / W)),
        s = 0;
      for (let j = y0; j < y1; j++)
        for (let i = x0; i < x1; i++) s += src[j * w + i];
      out[y * W + x] = s / (x1 - x0) / (y1 - y0);
    }
  }
  return out;
}
export function graph(im) {
  const z = [],
    n = 144,
    means = [],
    mirror = (i) => i + 11 - 2 * (i % 12);
  for (let i = 0; i < n; i++) {
    const x = i % 12,
      y = Math.floor(i / 12);
    let m = 0,
      s = 0,
      gx = 0,
      gy = 0,
      k = 0,
      bin = new Uint16Array(16);
    for (
      let b = Math.floor((y * 256) / 12);
      b < Math.floor(((y + 1) * 256) / 12);
      b++
    )
      for (
        let a = Math.floor((x * 256) / 12);
        a < Math.floor(((x + 1) * 256) / 12);
        a++
      ) {
        let j = b * 256 + a,
          u = im[j];
        m += u;
        s += u * u;
        k++;
        if (a) gx += Math.abs(u - im[j - 1]);
        if (b) gy += Math.abs(u - im[j - 256]);
        bin[Math.min(15, Math.floor(u * 16))]++;
      }
    m /= k;
    const ent = bin.reduce(
      (v, f) => (f ? v - ((f / k) * Math.log(f / k)) / Math.log(16) : v),
      0,
    );
    z.push([
      m * 3,
      Math.sqrt(Math.max(0, s / k - m * m)) * 6,
      ent * 2,
      x / 11,
      y / 11,
      0,
      (gx * 8) / k,
      (gy * 8) / k,
    ]);
    means.push(m);
  }
  const diff = means.map((m, i) => Math.abs(m - means[mirror(i)]));
  z.forEach((v, i) => (v[5] = diff[i] * 3));
  const W = list(n, (i) =>
    list(n, (j) => {
      let d =
        (((i % 12) - (j % 12)) ** 2 +
          (Math.floor(i / 12) - Math.floor(j / 12)) ** 2) /
        6.25;
      for (let k = 0; k < 8; k++) d += (z[i][k] - z[j][k]) ** 2;
      return Math.exp(-d * 0.5);
    }),
  );
  const d = W.map((row) => 1 / Math.sqrt(sum(row)));
  const L = W.map((row, i) =>
    row.map((u, j) => (i === j ? 1 : 0) - d[i] * u * d[j]),
  );
  const eig = new EigenvalueDecomposition(new Matrix(L), {
    assumeSymmetric: true,
  });
  const v = eig.realEigenvalues.map((a) => Math.max(0, a)),
    total = sum(v);
  const f = eig.eigenvectorMatrix.getColumn(1);
  if (f[f.map(Math.abs).indexOf(Math.max(...f.map(Math.abs)))] < 0)
    f.forEach((a, i) => (f[i] = -a));
  let energy = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      for (let k = 0; k < 8; k++) energy += 0.5 * z[i][k] * L[i][j] * z[j][k];
  const g = [
    ...v.slice(1, 9),
    ...times.map((t) => sum(v.map((u) => Math.exp(-t * u)))),
    -sum(v.map((u) => (u / total) * Math.log(Math.max(1e-14, u / total)))),
    Math.sqrt(2 * v[1]),
    sum(diff) / (2 * sum(means) + 1e-12),
    energy,
    v[n - 1],
    v[2] - v[1],
  ];
  return { g, v, f, W, means };
}
function linear(name, x) {
  const w = p[name + ".w"],
    b = p[name + ".b"];
  return Array.from(b, (a, i) => {
    for (let j = 0; j < x.length; j++) a += w[i * x.length + j] * x[j];
    return a;
  });
}
export function circuit(g) {
  const a = linear("theta", g),
    avg = sum(a) / 12,
    sd = Math.sqrt(sum(a.map((u) => (u - avg) ** 2)) / 12 + 1e-5);
  const theta = a.map(
    (u, i) =>
      2 * Math.PI * sigmoid(((u - avg) / sd) * p["ln.w"][i] + p["ln.b"][i]),
  );
  let r = new Float64Array(64),
    s = new Float64Array(64);
  r[0] = 1;
  function rotate(axis, q, t) {
    const u = Math.cos(t / 2),
      v = Math.sin(t / 2),
      mask = 1 << q;
    for (let i = 0; i < 64; i++)
      if (!(i & mask)) {
        let j = i | mask,
          A = r[i],
          B = s[i],
          C = r[j],
          D = s[j];
        if (axis === "x") {
          r[i] = u * A + v * D;
          s[i] = u * B - v * C;
          r[j] = u * C + v * B;
          s[j] = u * D - v * A;
        }
        if (axis === "y") {
          r[i] = u * A - v * C;
          s[i] = u * B - v * D;
          r[j] = u * C + v * A;
          s[j] = u * D + v * B;
        }
        if (axis === "z") {
          r[i] = u * A + v * B;
          s[i] = u * B - v * A;
          r[j] = u * C - v * D;
          s[j] = u * D + v * C;
        }
      }
  }
  for (let i = 0; i < 6; i++) {
    rotate("y", i, theta[i]);
    rotate("z", i, theta[6 + i]);
  }
  for (let l = 0; l < 2; l++) {
    for (let q = 0; q < 6; q++)
      for (let i = 0; i < 64; i++) {
        let b = 1 << ((q + 1) % 6);
        if (i & (1 << q) && !(i & b)) {
          let j = i | b;
          [r[i], r[j]] = [r[j], r[i]];
          [s[i], s[j]] = [s[j], s[i]];
        }
      }
    for (let q = 0; q < 6; q++)
      for (let k = 0; k < 3; k++)
        rotate("xyz"[k], q, p.phi[l * 18 + 3 * q + k]);
  }
  let state = list(64, (i) => r[i] ** 2 + s[i] ** 2);
  const Z = (i, j) => 1 - 2 * ((i >> (j % 6)) & 1);
  let obs = list(12, (j) =>
    sum(state.map((amp, i) => amp * Z(i, j) * (j < 6 ? 1 : Z(i, j + 1)))),
  );
  return { obs, theta, state };
}
// NCHW without a batch dimension. Padded input for branch-free 3x3 convolution.
function conv(name, x, stride = 1) {
  const w = p[name + ".w"],
    b = p[name + ".b"],
    n = x.n,
    m = n / stride,
    N = n + 2;
  const cin = x.a.length / (n * n),
    K = name === "mask" ? 1 : 3;
  let out = new Float32Array(m * m * b.length);
  if (K === 1) {
    out.fill(b[0]);
    for (let c = 0; c < cin; c++)
      for (let i = 0; i < n * n; i++) out[i] += w[c] * x.a[c * n * n + i];
    return { n, a: out };
  }
  const pad = new Float32Array(cin * N * N);
  for (let c = 0; c < cin; c++)
    for (let j = 0; j < n; j++)
      pad.set(
        x.a.subarray(c * n * n + j * n, c * n * n + j * n + n),
        c * N * N + (j + 1) * N + 1,
      );
  for (let o = 0; o < b.length; o++) {
    const start = o * m * m;
    out.fill(b[o], start, start + m * m);
    for (let c = 0; c < cin; c++) {
      let k = (o * cin + c) * 9,
        off = c * N * N;
      const w0 = w[k],
        w1 = w[k + 1],
        w2 = w[k + 2],
        w3 = w[k + 3],
        w4 = w[k + 4],
        w5 = w[k + 5],
        w6 = w[k + 6],
        w7 = w[k + 7],
        w8 = w[k + 8];
      for (let y = 0; y < m; y++) {
        let i = off + y * stride * N,
          j = start + y * m;
        for (let u = 0; u < m; u++, i += stride, j++)
          out[j] +=
            pad[i] * w0 +
            pad[i + 1] * w1 +
            pad[i + 2] * w2 +
            pad[i + N] * w3 +
            pad[i + N + 1] * w4 +
            pad[i + N + 2] * w5 +
            pad[i + 2 * N] * w6 +
            pad[i + 2 * N + 1] * w7 +
            pad[i + 2 * N + 2] * w8;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] *= sigmoid(out[i]);
  return { n: m, a: out };
}
function join(x, skip) {
  let n = skip.n,
    a = new Float32Array(x.a.length * 4 + skip.a.length);
  for (let i = 0; i < x.a.length; i++) {
    let k = Math.floor(i / x.n) * n * 2 + 2 * (i % x.n);
    a[k] = a[k + 1] = a[k + n] = a[k + n + 1] = x.a[i];
  }
  a.set(skip.a, x.a.length * 4);
  return { n, a };
}
export function infer(gray, w, h) {
  let im = area(gray, w, h, 256, 256).map((u) => u / 255);
  const G = graph(im);
  const g = G.g.map((u, i) => clip((u - model.mu[i]) / model.sd[i], -4, 4));
  const Q = circuit(g);
  let x = { n: 96, a: area(im, 256, 256, 96, 96).map((v) => v * 4 - 1) },
    skips = [];
  for (let i = 0; i < 9; i++) {
    x = conv("e" + i, x, [0, 1, 3, 5, 7].includes(i) ? 2 : 1);
    if ([0, 2, 4, 6].includes(i)) skips.unshift(x);
  }
  const alpha = linear("gate", [...g, ...Q.obs]).map(sigmoid),
    res = linear("res", g);
  const v = list(
    64,
    (i) =>
      (sum(x.a.subarray(i * 9, i * 9 + 9)) / 9) * (1 + alpha[i]) + 0.2 * res[i],
  );
  const logits = linear("cls", v),
    scores = logits.map((t) => Math.exp(t - Math.max(...logits)));
  const probs = scores.map((v) => v / sum(scores));
  const film = linear("film", g);
  let base = 0;
  for (let F of [x, ...skips]) {
    let wh = F.n * F.n;
    for (let i = 0; i < F.a.length; i++) {
      let j = base + Math.floor(i / wh);
      F.a[i] = F.a[i] * (1 + 0.1 * film[j]) + 0.1 * film[j + 168];
    }
    base += F.a.length / wh;
  }
  for (let i = 0; i < 4; i++) x = conv("d" + i, join(x, skips[i]));
  return { ...G, ...Q, alpha, probs, seg: conv("mask", x).a.map(sigmoid) };
}
export function overlap(seg, ref, threshold = 0.5) {
  if (!ref) return null;
  let tp = 0,
    a = 0,
    b = 0;
  for (let i = 0; i < seg.length; i++) {
    if (seg[i] >= threshold) {
      a++;
      if (ref[i]) tp++;
    }
    if (ref[i]) b++;
  }
  return {
    dice: (2 * tp) / Math.max(1, a + b),
    iou: tp / Math.max(1, a + b - tp),
    recall: tp / Math.max(1, b),
  };
}
