// Scan volumes: decoding, virtual lesions and slice extraction. Voxel grid 193 x 229 x 193 at 1 mm.
export const NX = 193, NY = 229, NZ = 193, N = NX * NY * NZ;
export const dims = [NX, NY, NZ], origin = [96, 132, 78];
const DX = 97, DY = 115;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
export async function gunzip(b64) {
  const s = new Blob([bytes(b64)]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
// The brain mesh is decoded once and shared by the landing page and the Brain lab.
let meshBytes;
export const meshRaw = () => (meshBytes ||= (async () => {
  const el = document.getElementById("a-mesh"), raw = await gunzip(el.textContent.trim());
  el.textContent = "";
  return raw;
})());
export async function mosaic(url, scale = 1) {
  const im = new Image();
  im.src = url;
  await im.decode();
  const c = document.createElement("canvas");
  c.width = NX * 14; c.height = NY * 14;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(im, 0, 0);
  const out = new Uint8Array(N);
  for (let r = 0; r < 14; r++) {
    const px = new Uint32Array(x.getImageData(0, r * NY, c.width, NY).data.buffer);
    for (let k = 0; k < 14; k++) {
      const z = r * 14 + k;
      if (z >= NZ) break;
      for (let y = 0; y < NY; y++) for (let i = 0, o = NX * (y + NY * z), s = y * c.width + k * NX; i < NX; i++) out[o + i] = (px[s + i] & 255) * scale;
    }
  }
  c.width = 0;
  return out;
}
const wave = (x, y, z, f) => (Math.sin(x * f + 1.3 * Math.sin(y * f * 0.9 + 2)) + Math.sin(y * f * 1.1 + 1.7 * Math.sin(z * f + 1)) + Math.sin(z * f * 0.95 + 1.5 * Math.sin(x * f * 1.2 + 4))) / 3;
const rough = { glioblastoma: 0.2, lowgrade: 0.15, metastases: 0.07, meningioma: 0.05, pituitary: 0.05, schwannoma: 0.05, haemangioblastoma: 0.05 };
// Signed distance to one blob, negative inside.
export const blobDistance = (type, b, x, y, z) => {
  const d = Math.hypot(x - b[0], y - b[1], z - b[2]);
  return d - b[3] * (1 + (rough[type] || 0) * (wave(x + b[0], y + 5, z, 0.21) + 0.7 * wave(x + 3, y, z + 9, 0.47)));
};
export const lesionDistance = (p, x, y, z) => {
  let s = 1e9;
  for (const b of p.blobs) s = Math.min(s, blobDistance(p.type, b, x, y, z));
  return s;
};
// Where the tissue now at (x, y, z) came from before the mass pushed it.
function pull(p, depth, q) {
  const k = clamp(Math.round((q[0] + 96) / 2), 0, DX - 1) + DX * (clamp(Math.round((q[1] + 132) / 2), 0, DY - 1) + DY * clamp(Math.round((q[2] + 78) / 2), 0, DX - 1));
  const room = step(0, 64, depth[k]);
  if (!room) return;
  for (const b of p.blobs) {
    const vx = q[0] - b[0], vy = q[1] - b[1], vz = q[2] - b[2], d = Math.hypot(vx, vy, vz) || 1e-3;
    if (d > b[3] * 4) continue;
    const s = Math.cbrt(Math.max(0, d ** 3 - b[3] ** 3 * p.mass)), fade = room * (1 - step(b[3] * 2, b[3] * 4, d)), m = 1 + (s / d - 1) * fade;
    q[0] = b[0] + vx * m; q[1] = b[1] + vy * m; q[2] = b[2] + vz * m;
  }
}
export function push(p, x, y, z) {
  for (const b of p.blobs) {
    const vx = x - b[0], vy = y - b[1], vz = z - b[2], d = Math.hypot(vx, vy, vz) || 1e-3;
    if (d > b[3] * 4) continue;
    const m = 1 + (Math.cbrt(d ** 3 + b[3] ** 3 * p.mass) / d - 1) * (1 - step(b[3] * 2, b[3] * 4, d));
    x = b[0] + vx * m; y = b[1] + vy * m; z = b[2] + vz * m;
  }
  return [x, y, z];
}
export function buildPatient(base, depth, p) {
  const v = { t1: base.t1.slice(), t2: base.t2.slice(), flair: base.flair.slice(), labels: base.labels.slice() };
  v.t1c = null;
  if (!p.blobs.length) { v.t1c = v.t1; return v; }
  const keys = ["t1", "t2", "flair"], R = Math.max(...p.blobs.map((b) => Math.max(b[3] * 4, b[3] + p.oedema + 8)));
  const lo = [0, 1, 2].map((a) => clamp(Math.floor(Math.min(...p.blobs.map((b) => b[a])) - R + origin[a]), 1, dims[a] - 2));
  const hi = [0, 1, 2].map((a) => clamp(Math.ceil(Math.max(...p.blobs.map((b) => b[a])) + R + origin[a]), 1, dims[a] - 2));
  const enh = new Map(), q = [0, 0, 0];
  for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) {
    const x = i - 96, y = j - 132, z = k - 78, o = i + NX * (j + NY * k);
    const s = lesionDistance(p, x, y, z);
    let a, b, c;
    q[0] = x; q[1] = y; q[2] = z;
    pull(p, depth, q);
    const X = clamp(q[0] + 96, 0, NX - 1.01), Y = clamp(q[1] + 132, 0, NY - 1.01), Z = clamp(q[2] + 78, 0, NZ - 1.01);
    const ix = X | 0, iy = Y | 0, iz = Z | 0, fx = X - ix, fy = Y - iy, fz = Z - iz, e = ix + NX * (iy + NY * iz);
    const tri = (A) => {
      const u = NX, w = NX * NY;
      return (1 - fz) * ((1 - fy) * (A[e] * (1 - fx) + A[e + 1] * fx) + fy * (A[e + u] * (1 - fx) + A[e + u + 1] * fx)) + fz * ((1 - fy) * (A[e + w] * (1 - fx) + A[e + w + 1] * fx) + fy * (A[e + w + u] * (1 - fx) + A[e + w + u + 1] * fx));
    };
    [a, b, c] = keys.map((n) => tri(base[n]));
    const lab = base.labels[Math.round(X) + NX * (Math.round(Y) + NY * Math.round(Z))];
    v.labels[o] = lab;
    const dep = depth[(i >> 1) + DX * ((j >> 1) + DY * (k >> 1))] / 8;
    if (p.oedema && s > -2 && lab) {
      const white = lab & 128 ? 1 : 0.25, reach = p.oedema * (1 + 0.45 * wave(x, y, z, 0.17)), m = (1 - step(reach * 0.55, reach, s)) * white;
      a -= 34 * m; b += (172 - b) * 0.75 * m; c += (222 - c) * 0.8 * m;
    }
    let g = a;
    const tail = p.dural && s > 0 && s < 11 && (p.dural === "falx" ? Math.abs(x) < 1.4 && z > 35 : dep < 2.6 && dep > 0);
    if (tail) g += (205 - g) * (1 - s / 11);
    if (s < 1) {
      const inn = 1 - step(-1, 1, s), n = wave(x, y, z, 0.9) * 6 + wave(x, y, z, 0.35) * 8;
      let T;
      if (p.type === "glioblastoma" || (p.type === "metastases" && p.blobs.length)) {
        const thick = p.type === "metastases" ? 2.3 : 3.2 + 1.5 * wave(x, y, z + 5, 0.33), dead = 1 - step(-thick - 1.2, -thick + 0.6, s);
        T = [95 + n - 33 * dead, 158 + 55 * dead + n, 178 - 35 * dead + n, 204 + n * 1.4 - (204 - 62) * dead];
      } else if (p.type === "lowgrade") T = [88 + n * 0.6, 188 + n, 212 + n, 89 + n * 0.6];
      else if (p.type === "meningioma") T = [114 + n * 0.5, 138 + n * 0.5, 168 + n * 0.5, 200 + n * 0.8];
      else if (p.type === "pituitary") T = [112 + n * 0.5, 142 + n, 172 + n, 194 + n];
      else if (p.type === "schwannoma") T = [102 + n, 166 + n * 1.5, 182 + n, 202 + n * 1.3];
      else {
        const wall = step(-1.4, -0.2, s);
        T = [52 + 40 * wall, 226 - 60 * wall, 122 + 40 * wall, 54 + 70 * wall];
      }
      const keep = p.dural === "falx" && Math.abs(x) < 1.2 ? 0.4 : 1, w = inn * keep;
      a += (T[0] - a) * w; b += (T[1] - b) * w; c += (T[2] - c) * w; g += (T[3] - g) * w;
      if (s < 0) v.labels[o] = 255;
    }
    if (p.nodule) {
      const w = 1 - step(p.nodule[3] - 0.8, p.nodule[3] + 0.8, Math.hypot(x - p.nodule[0], y - p.nodule[1], z - p.nodule[2]));
      if (w) { a += (100 - a) * w; b += (170 - b) * w; c += (190 - c) * w; g += (214 - g) * w; v.labels[o] = 255; }
    }
    v.t1[o] = clamp(a, 0, 255); v.t2[o] = clamp(b, 0, 255); v.flair[o] = clamp(c, 0, 255);
    if (Math.abs(g - a) > 0.5) enh.set(o, clamp(g, 0, 255));
  }
  v.t1c = v.t1.slice();
  for (const [o, g] of enh) v.t1c[o] = g;
  return v;
}
// Planes use radiological display: the patient's right is on the left of the screen. Sagittal faces left.
export const planes = {
  axial: { w: NX, h: NY, axis: 2, name: "Axial", at: (u, v, s) => [NX - 1 - u, NY - 1 - v, s], to: (p) => [NX - 1 - p[0], NY - 1 - p[1]], ends: ["R", "L", "A", "P"] },
  coronal: { w: NX, h: NZ, axis: 1, name: "Coronal", at: (u, v, s) => [NX - 1 - u, s, NZ - 1 - v], to: (p) => [NX - 1 - p[0], NZ - 1 - p[2]], ends: ["R", "L", "S", "I"] },
  sagittal: { w: NY, h: NZ, axis: 0, name: "Sagittal", at: (u, v, s) => [s, NY - 1 - u, NZ - 1 - v], to: (p) => [NY - 1 - p[1], NZ - 1 - p[2]], ends: ["A", "P", "S", "I"] },
};
const strides = [1, NX, NX * NY];
export function slice(plane, at, out, fn) {
  const P = planes[plane], a = P.at(0, 0, at), b = P.at(1, 0, at), c = P.at(0, 1, at);
  const idx = (p) => p[0] + strides[1] * p[1] + strides[2] * p[2], o = idx(a), du = idx(b) - o, dv = idx(c) - o;
  for (let v = 0, k = 0; v < P.h; v++) for (let u = 0, i = o + dv * v; u < P.w; u++, i += du, k++) fn(i, k, out);
}
export const index = (p) => p[0] + NX * (p[1] + NY * p[2]);
export const mirror = (i) => i - (i % NX) + (NX - 1 - (i % NX));
export const toMM = (p) => p.map((v, a) => v - origin[a]);
export const toVox = (m) => m.map((v, a) => clamp(Math.round(v + origin[a]), 0, dims[a] - 1));
