// Landing page 3D. The atlas brain, smoothed and coloured by lobe, opens part by part as the page
// scrolls, then gives way to a network of neurons fired by an optogenetic light.
import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { regions } from "./brain-data.js";
import { readMesh, right } from "./brain-scene.js";
import { meshRaw } from "./brain-volume.js";

// Explode stages, in order. [key, colour, distance in mm, start, end] on the 0–1 explode value.
export const stages = [
  ["frontal", "#8aa4c8", 80, 0.0, 0.4],
  ["parietal", "#d7b06a", 74, 0.12, 0.52],
  ["temporal", "#8fb08a", 74, 0.24, 0.64],
  ["occipital", "#c98b8b", 80, 0.36, 0.76],
  ["hind", "#7fb0b5", 64, 0.48, 0.88],
  ["deep", "#d69a6e", 16, 0.6, 1.0],
];
const stageOf = { frontal: 0, parietal: 1, temporal: 2, occipital: 3, hind: 4, stem: 4, limbic: 5, deep: 5 };
const tone = { stem: "#9fb4b6", limbic: "#b596a8", csf: "#8aa6bf", cc: "#ece4d6", chiasm: "#e3d2bd" };
const deepTone = { 40: "#d69a6e", 49: "#cdb57a", 21: "#c48a8f", 27: "#a99ac4", 48: "#d9c77f", 19: "#c9905a", 4: "#b98aa8", 26: "#9c9cc4", 25: "#86aebf" };
// Fresh grey matter: pinkish beige. Folds are shaded darker from their depth below the smoothed surface.
const TISSUE = new T.Color("#cf9f90");
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const ease = (t) => (t = clamp(t), t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const ramp = (s, a, b) => ease((s - a) / (b - a));

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Joins vertices that share a position, so smoothing and normals run across region seams.
function weld(g) {
  const p = g.attributes.position.array, n = p.length / 3, map = new Map(), canon = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const k = (Math.round(p[i * 3] * 100) + 40000) * 6.4e9 + (Math.round(p[i * 3 + 1] * 100) + 40000) * 80000 + Math.round(p[i * 3 + 2] * 100) + 40000;
    const c = map.get(k);
    if (c === undefined) { map.set(k, i); canon[i] = i; } else canon[i] = c;
  }
  const ix = g.index.array;
  for (let i = 0; i < ix.length; i++) ix[i] = canon[ix[i]];
}

// Taubin smoothing: removes the voxel steps of the MRI surface without shrinking the brain.
function smooth(g, rounds) {
  const p = g.attributes.position.array, n = p.length / 3, ix = g.index.array, deg = new Uint32Array(n + 1);
  for (let i = 0; i < ix.length; i++) deg[ix[i]] += 2;
  const off = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) off[i + 1] = off[i] + deg[i];
  const nb = new Uint32Array(off[n]), fill = off.slice(0, n);
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i], b = ix[i + 1], c = ix[i + 2];
    nb[fill[a]++] = b; nb[fill[a]++] = c; nb[fill[b]++] = a; nb[fill[b]++] = c; nb[fill[c]++] = a; nb[fill[c]++] = b;
  }
  const q = new Float32Array(p.length);
  for (let it = 0; it < rounds * 2; it++) {
    const f = it % 2 ? -0.53 : 0.5;
    for (let v = 0; v < n; v++) {
      const s = off[v], e = off[v + 1], o = v * 3;
      if (e === s) { q[o] = p[o]; q[o + 1] = p[o + 1]; q[o + 2] = p[o + 2]; continue; }
      let x = 0, y = 0, z = 0;
      for (let k = s; k < e; k++) { const u = nb[k] * 3; x += p[u]; y += p[u + 1]; z += p[u + 2]; }
      const m = 1 / (e - s);
      q[o] = p[o] + f * (x * m - p[o]); q[o + 1] = p[o + 1] + f * (y * m - p[o + 1]); q[o + 2] = p[o + 2] + f * (z * m - p[o + 2]);
    }
    p.set(q);
  }
  g.deleteAttribute("normal");
  g.computeVertexNormals();
  return { off, nb };
}

// Shade each vertex by how far it sits below a heavily smoothed copy of the surface:
// crowns of the folds stay light, the bottoms of the sulci go darker and warmer.
function foldShade(g, { off, nb }) {
  const p = g.attributes.position.array, nrm = g.attributes.normal.array, n = p.length / 3;
  let a = Float32Array.from(p), b = new Float32Array(p.length);
  for (let it = 0; it < 26; it++) {
    for (let v = 0; v < n; v++) {
      const s0 = off[v], e0 = off[v + 1], o = v * 3;
      if (e0 === s0) { b[o] = a[o]; b[o + 1] = a[o + 1]; b[o + 2] = a[o + 2]; continue; }
      let x = 0, y = 0, z = 0;
      for (let k = s0; k < e0; k++) { const u = nb[k] * 3; x += a[u]; y += a[u + 1]; z += a[u + 2]; }
      const m = 1 / (e0 - s0);
      b[o] = a[o] + 0.7 * (x * m - a[o]); b[o + 1] = a[o + 1] + 0.7 * (y * m - a[o + 1]); b[o + 2] = a[o + 2] + 0.7 * (z * m - a[o + 2]);
    }
    [a, b] = [b, a];
  }
  const col = new Float32Array(p.length);
  for (let v = 0; v < n; v++) {
    const o = v * 3, d = (p[o] - a[o]) * nrm[o] + (p[o + 1] - a[o + 1]) * nrm[o + 1] + (p[o + 2] - a[o + 2]) * nrm[o + 2];
    const t = clamp((d + 3.6) / 4.4), sh = 0.34 + 0.66 * t * t * (3 - 2 * t);
    col[o] = sh; col[o + 1] = sh * (0.78 + 0.22 * sh); col[o + 2] = sh * (0.74 + 0.26 * sh);
  }
  g.setAttribute("color", new T.BufferAttribute(col, 3));
}

// Glossy colour with a soft rim of its own colour, so every part reads clearly on the dark page.
function glossy(color, extra = {}) {
  const c = new T.Color(color);
  const m = new T.MeshPhysicalMaterial({
    color: c, roughness: 0.52, clearcoat: 0.32, clearcoatRoughness: 0.38, sheen: 0.12, sheenRoughness: 0.6,
    sheenColor: c.clone().lerp(new T.Color("#ffffff"), 0.2), side: T.DoubleSide, ...extra,
  });
  m.userData.rim = { value: c.clone().lerp(new T.Color("#ffffff"), 0.08) };
  m.userData.glow = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.rimColor = m.userData.rim;
    s.uniforms.glow = m.userData.glow;
    s.fragmentShader = s.fragmentShader
      .replace("void main() {", "uniform vec3 rimColor;\nuniform float glow;\nvoid main() {")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nfloat fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.6);\ntotalEmissiveRadiance += rimColor * (fr * 0.16 + glow);");
  };
  return m;
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, "rgba(255,255,255,0.8)");
  g.addColorStop(0.45, "rgba(255,255,255,0.18)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

function merge(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), ix = new Uint32Array(ni);
  let v = 0, i = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, v * 3); nor.set(g.attributes.normal.array, v * 3); col.set(g.attributes.color.array, v * 3);
    const a = g.index.array;
    for (let k = 0; k < a.length; k++) ix[i + k] = a[k] + v;
    v += g.attributes.position.count; i += a.length;
    g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute("position", new T.BufferAttribute(pos, 3));
  out.setAttribute("normal", new T.BufferAttribute(nor, 3));
  out.setAttribute("color", new T.BufferAttribute(col, 3));
  out.setIndex(new T.BufferAttribute(ix, 1));
  return out;
}

// A neurite: a tapered tube coloured from c0 to c1 along its length.
function neurite(points, r0, r1, c0, c1, segs) {
  const curve = new T.CatmullRomCurve3(points), g = new T.TubeGeometry(curve, segs, 1, 7, false);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), P = new T.Vector3(), V = new T.Vector3(), C = new T.Color();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, r = r0 + (r1 - r0) * t;
    curve.getPointAt(t, P);
    C.copy(c0).lerp(c1, t);
    for (let j = 0; j <= 7; j++) {
      const k = i * 8 + j;
      V.fromBufferAttribute(p, k).sub(P).multiplyScalar(r).add(P);
      p.setXYZ(k, V.x, V.y, V.z);
      col.set([C.r, C.g, C.b], k * 3);
    }
  }
  g.setAttribute("color", new T.BufferAttribute(col, 3));
  return { g, curve };
}

function buildNet(glow) {
  const rand = rng(7), group = new T.Group(), pts = [];
  for (let tries = 0; pts.length < 19 && tries < 4000; tries++) {
    const p = new T.Vector3((rand() * 2 - 1) * 190, (rand() * 2 - 1) * 100, (rand() * 2 - 1) * 90);
    if ((p.x / 190) ** 2 + (p.y / 100) ** 2 + (p.z / 90) ** 2 > 1 || pts.some((q) => q.distanceTo(p) < 56)) continue;
    pts.push(p);
  }
  const tubes = [], violet = new T.Color("#86cf72"), cyan = new T.Color("#3f8a3d"), pink = new T.Color("#a6dc8c");
  const jitter = (s) => new T.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(s);
  function branch(start, dir, len, r, depth) {
    const points = [start.clone()], d = dir.clone(), cur = start.clone();
    for (let i = 0; i < 3; i++) { d.add(jitter(0.9)).normalize(); cur.addScaledVector(d, len / 3); points.push(cur.clone()); }
    tubes.push(neurite(points, r, r * 0.55, violet.clone().lerp(cyan, depth / 3), violet.clone().lerp(cyan, (depth + 1) / 3), 8).g);
    if (depth < 2) for (let k = 0; k < 2; k++) branch(cur, d.clone().add(jitter(1.8)).normalize(), len * 0.66, r * 0.58, depth + 1);
  }
  const neurons = pts.map((p) => {
    const n = 5 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) { const d = jitter(2).normalize(); branch(p.clone().addScaledVector(d, 4.5), d, 15 + rand() * 12, 1.5, 0); }
    const geo = new T.IcosahedronGeometry(5.6, 4), a = geo.attributes.position, v = new T.Vector3();
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); v.multiplyScalar(1 + 0.12 * Math.sin(v.x * 0.9 + v.y * 1.3) * Math.cos(v.z * 1.1)); a.setXYZ(i, v.x, v.y, v.z); }
    geo.computeVertexNormals();
    const soma = new T.Mesh(geo, glossy("#9ad884", { emissive: new T.Color("#000000"), side: T.FrontSide, transparent: true }));
    soma.position.copy(p);
    const halo = new T.Sprite(new T.SpriteMaterial({ map: glow, color: "#7fd06a", blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.18 }));
    halo.position.copy(p); halo.scale.setScalar(30);
    group.add(soma, halo);
    return { p, soma, halo, axons: [], flash: 0, hue: 0, last: -9 };
  });
  // Each neuron sends an axon to one or two near neighbours.
  neurons.forEach((nr, i) => {
    const near = neurons.map((o, j) => [o.p.distanceTo(nr.p), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 4);
    const count = 1 + (rand() < 0.55 ? 1 : 0);
    for (let c = 0; c < count; c++) {
      const j = near[Math.floor(rand() * near.length)][1], to = neurons[j].p, dir = to.clone().sub(nr.p).normalize();
      const a = nr.p.clone().addScaledVector(dir, 5), b = to.clone().addScaledVector(dir, -8), points = [a];
      for (let k = 1; k < 4; k++) points.push(a.clone().lerp(b, k / 4).add(jitter(26)));
      points.push(b);
      const { g, curve } = neurite(points, 1.25, 0.8, cyan.clone().lerp(pink, 0.15), cyan, 48);
      tubes.push(g);
      nr.axons.push({ curve, to: j, len: curve.getLength() });
    }
  });
  const fibres = new T.Mesh(merge(tubes), glossy("#ffffff", { vertexColors: true, transparent: true, roughness: 0.45 }));
  fibres.material.userData.rim.value.set("#9fe28a");
  group.add(fibres);
  return { group, neurons, fibres };
}

// The optogenetic light: a soft blue cone from a fibre above one neuron.
function lightCone() {
  const geo = new T.ConeGeometry(30, 170, 64, 1, true);
  const mat = new T.ShaderMaterial({
    uniforms: { power: { value: 0.3 }, fade: { value: 1 }, tint: { value: new T.Color("#2f7bff") } },
    vertexShader: "varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform float power; uniform float fade; uniform vec3 tint; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float edge = pow(abs(dot(vN, vV)), 1.6); float a = smoothstep(0.0, 0.25, vUv.y) * (0.25 + 0.75 * vUv.y) * edge * power * fade; gl_FragColor = vec4(tint * (1.0 + power), a); }",
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
  });
  const cone = new T.Mesh(geo, mat);
  const fibre = new T.Mesh(new T.CylinderGeometry(2.2, 2.2, 60, 16), new T.MeshBasicMaterial({ color: "#9fd2ff", transparent: true }));
  fibre.position.y = 85 + 30;
  const g = new T.Group();
  g.add(cone, fibre);
  return { g, cone, fibre };
}

export async function createLandingScene(host, tagsHost, labels) {
  const { man, unpack } = await readMesh(await meshRaw());
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  host.prepend(renderer.domElement);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 10, 4000);
  const pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;
  const key = new T.DirectionalLight("#fff3e6", 2.1), cool = new T.DirectionalLight("#dfe8ff", 0.75), warm = new T.DirectionalLight("#ffe4d4", 0.9);
  key.position.set(-120, 220, 140); cool.position.set(220, 40, -200); warm.position.set(-200, -60, -160);
  camera.add(key, cool, warm); scene.add(camera);
  const glow = glowTexture();

  /* ---------- Brain ---------- */
  const brain = new T.Group(), inner = new T.Group(), parts = [];
  brain.add(inner); scene.add(brain);
  const cortex = unpack("cortex");
  cortex.deleteAttribute("color");
  weld(cortex);
  foldShade(cortex, smooth(cortex, 7));
  const bins = new Map();
  for (const [id, start, count] of man.cortex.groups) {
    const r = right(id), info = regions[r];
    if (!info || r === 17 || r === 25 || r === 26) continue;
    const kind = r === 11 ? "stem" : info[1], side = id > 51 ? "L" : "R", k = kind + side;
    if (!bins.has(k)) bins.set(k, { kind, side, idx: [] });
    const b = bins.get(k).idx;
    for (let i = start; i < start + count; i++) b.push(cortex.index.array[i]);
  }
  const box = new T.Box3(), v = new T.Vector3();
  // Centre of the triangles a part uses (cortex parts share one vertex buffer).
  function centreOf(g) {
    const a = g.attributes.position.array, ix = g.index.array;
    box.makeEmpty();
    for (let i = 0; i < ix.length; i++) box.expandByPoint(v.set(a[ix[i] * 3], a[ix[i] * 3 + 1], a[ix[i] * 3 + 2]));
    return box.getCenter(new T.Vector3());
  }
  function addPart(g, kind, side, color, id = 0, tissue = false) {
    const mesh = new T.Mesh(g, glossy(tissue ? TISSUE : color, tissue ? { vertexColors: true } : {}));
    parts.push({ mesh, kind, side, id, c: centreOf(g), stage: stageOf[kind] ?? -1, atlas: new T.Color(color), tissue });
    inner.add(mesh);
    return mesh;
  }
  for (const { kind, side, idx } of bins.values()) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", cortex.attributes.position);
    g.setAttribute("normal", cortex.attributes.normal);
    g.setAttribute("color", cortex.attributes.color);
    g.setIndex(new T.BufferAttribute(Uint32Array.from(idx), 1));
    addPart(g, kind, side, kind === "stem" || kind === "limbic" ? tone[kind] : stages[stageOf[kind]][1], 0, true);
  }
  for (const name of Object.keys(man)) {
    if (["cortex", "white", "head"].includes(name)) continue;
    const g = unpack(name);
    if (g.attributes.color) g.deleteAttribute("color");
    weld(g); smooth(g, 3);
    if (name === "lateral" || name === "third" || name === "fourth") { addPart(g, "csf", "M", tone.csf); continue; }
    if (name === "103") { addPart(g, "cc", "M", tone.cc, 103); continue; }
    if (name === "chiasm") { addPart(g, "chiasm", "M", tone.chiasm, 17); continue; }
    const id = +name, r = right(id), kind = regions[r][1];
    addPart(g, kind, id > 51 ? "L" : "R", kind === "deep" ? deepTone[r] || stages[5][1] : stages[stageOf[kind]][1], id);
  }
  box.setFromObject(brain);
  const centre = box.getCenter(new T.Vector3());
  inner.position.copy(centre).negate();
  for (const p of parts) p.d = p.c.clone().sub(centre);
  // Parts move outward across the screen (the plane facing the camera mid-explode), like petals,
  // so the near hemisphere never flies into the lens and the deep structures stay in view.
  const facing = new T.Vector3(Math.sin(1.28) * Math.cos(-2.38), Math.cos(1.28), Math.sin(1.28) * Math.sin(-2.38)).normalize();
  for (const p of parts) {
    const flat = p.d.clone().addScaledVector(facing, -p.d.dot(facing));
    if (p.kind === "stem") flat.set(0, -1, 0.3);
    p.dir = flat.lengthSq() > 1 ? flat.normalize() : new T.Vector3(0, 1, 0);
    p.dist = p.kind === "stem" ? 44 : p.kind === "limbic" ? 34 : p.stage >= 0 ? stages[p.stage][2] : 0;
    if (p.kind === "cc") { p.dir = new T.Vector3(0, 1, 0); p.dist = 14; p.stage = 5; }
  }
  // Label anchors: the left-hemisphere piece of each stage faces the camera.
  const anchors = stages.map(([k], i) => {
    const list = parts.filter((p) => p.stage === i && p.side === "L" && (i === 5 ? p.id === 91 : p.kind === k));
    return list[0] || null;
  });
  const tags = stages.map(([k, col], i) => {
    const d = document.createElement("div");
    d.className = "hmTag";
    d.style.setProperty("--c", col);
    d.innerHTML = `<i></i><span><b>${labels[i][0]}</b><small>${labels[i][1]}</small></span>`;
    tagsHost.append(d);
    return d;
  });

  /* ---------- Neurons ---------- */
  const net = buildNet(glow), opto = lightCone();
  scene.add(net.group);
  net.group.add(opto.g);
  const source = net.neurons.reduce((a, b) => (b.p.y - Math.abs(b.p.x) * 0.3 > a.p.y - Math.abs(a.p.x) * 0.3 ? b : a));
  opto.g.position.copy(source.p).add(new T.Vector3(0, 85, 0));
  const pulses = [];
  const pool = Array.from({ length: 34 }, () => {
    const s = Array.from({ length: 4 }, (_, k) => {
      const sp = new T.Sprite(new T.SpriteMaterial({ map: glow, color: "#e4ffc8", blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
      sp.scale.setScalar(13 - k * 2.4); sp.visible = false; net.group.add(sp);
      return sp;
    });
    return { s, active: false };
  });
  const queue = [];
  function fire(i, now, depth, light) {
    const nr = net.neurons[i];
    if (now - nr.last < 0.9) return;
    nr.last = now; nr.flash = 1; nr.hue = light ? 1 : 0;
    if (depth > 6) return;
    for (const ax of nr.axons) {
      const p = pool.find((x) => !x.active);
      if (!p) return;
      Object.assign(p, { active: true, ax, t: 0, depth });
      pulses.push(p);
    }
  }

  /* ---------- Story state ---------- */
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let story = 0, target = 0, mx = 0, my = 0, tx = 0, ty = 0, W = 1, H = 1, last = performance.now(), clock = 0, nextLight = 1.2;
  const state = { e: 0, local: stages.map(() => 0) };
  addEventListener("pointermove", (ev) => { tx = ev.clientX / innerWidth - 0.5; ty = ev.clientY / innerHeight - 0.5; }, { passive: true });
  function size() {
    W = host.clientWidth; H = host.clientHeight;
    if (!W || !H) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
  }
  new ResizeObserver(size).observe(host);
  size();

  function setOpacity(mat, o) {
    const tr = o < 0.999;
    if (mat.transparent !== tr && !mat.userData.keepTransparent) { mat.transparent = tr; mat.needsUpdate = true; }
    mat.opacity = o;
    mat.depthWrite = o > 0.6;
  }
  for (const n of net.neurons) n.soma.material.userData.keepTransparent = true;
  net.fibres.material.userData.keepTransparent = true;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; clock += dt;
    story += (target - story) * (1 - Math.exp(-dt * (reduce ? 30 : 5)));
    mx += (tx - mx) * (1 - Math.exp(-dt * 3)); my += (ty - my) * (1 - Math.exp(-dt * 3));
    const s = story;
    const split = s < 3.45 ? ramp(s, 1.25, 1.95) : 0;
    const e = s < 3.45 ? ramp(s, 2.05, 2.85) : 0;
    const dive = ramp(s, 2.95, 3.35), back = ramp(s, 4.55, 5.0);
    const brainVis = s < 4 ? 1 - dive : back;
    const netVis = s < 4 ? dive : (1 - 0.55 * ramp(s, 4.0, 4.4)) * (1 - back);
    state.e = e;

    for (const p of parts) {
      const k = p.stage >= 0 ? ramp(e, stages[p.stage][3], stages[p.stage][4]) : 0;
      const sx = p.side === "L" ? -1 : p.side === "R" ? 1 : 0;
      p.mesh.position.copy(p.dir).multiplyScalar(p.dist * k);
      p.mesh.position.x += sx * 9 * split;
      if (p.tissue) p.mesh.material.color.copy(TISSUE).lerp(p.atlas, Math.min(1, k * 1.5));
      p.mesh.material.userData.glow.value = 0;
      setOpacity(p.mesh.material, brainVis);
      p.mesh.visible = brainVis > 0.01;
    }
    stages.forEach((st, i) => (state.local[i] = ramp(e, st[3], st[4])));
    brain.scale.setScalar(s < 4 ? 1 + 0.9 * dive : 1 - 0.18 * (1 - back));
    brain.rotation.y = reduce ? 0 : Math.sin(clock * 0.22) * 0.12;

    // Neurons: the light fires its neuron every few seconds and the signal spreads.
    net.group.visible = netVis > 0.01;
    if (net.group.visible) {
      if (clock > nextLight) { nextLight = clock + 2.8; opto.flash = 1; fire(net.neurons.indexOf(source), clock, 0, true); }
      if (!reduce && Math.random() < dt * 0.35) fire(Math.floor(Math.random() * net.neurons.length), clock, 4, false);
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i][0] <= clock) { const [, j, d] = queue.splice(i, 1)[0]; fire(j, clock, d, false); }
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        p.t += (dt * 120) / p.ax.len;
        p.s.forEach((sp, k) => {
          const t = p.t - k * 0.025;
          sp.visible = t > 0 && t < 1;
          if (sp.visible) { p.ax.curve.getPointAt(t, sp.position); sp.material.opacity = (1 - k * 0.24) * netVis; }
        });
        if (p.t >= 1 + 0.08) {
          p.active = false; p.s.forEach((sp) => (sp.visible = false)); pulses.splice(i, 1);
          queue.push([clock + 0.12, p.ax.to, p.depth + 1]);
        }
      }
      for (const n of net.neurons) {
        n.flash = Math.max(0, n.flash - dt * 1.6);
        const M = n.soma.material;
        M.emissive.set("#b8f59a").multiplyScalar(0.12 + n.flash * 1.3);
        M.userData.glow.value = 0.05 + n.flash * 0.3;
        setOpacity(M, netVis);
        n.halo.material.opacity = (0.14 + n.flash * 0.6) * netVis;
        n.halo.material.color.set(n.flash > 0.05 ? "#d6ff9e" : "#7fd06a");
        n.halo.scale.setScalar(28 + n.flash * 22);
      }
      opto.flash = Math.max(0, (opto.flash || 0) - dt * 1.2);
      opto.cone.material.uniforms.power.value = 0.35 + opto.flash * 1.3;
      opto.cone.material.uniforms.fade.value = netVis;
      opto.fibre.material.opacity = netVis;
      setOpacity(net.fibres.material, netVis);
      net.group.scale.setScalar(s < 4 ? 0.55 + 0.45 * dive : 1 + 0.15 * back);
      net.group.rotation.y = reduce ? 0 : clock * 0.05;
    }

    // Camera: a fixed three-quarter view from the left front, nudged by scroll and the pointer.
    const wide = W > 900;
    const az = -2.78 + s * 0.16 + mx * 0.35, el = 1.18 - my * 0.18 + (s > 2 && s < 3.4 ? 0.1 * e : 0);
    const R = (580 + 240 * e) * (wide ? 1 : 1.25) * Math.max(1, 1.25 / camera.aspect);
    camera.position.set(R * Math.sin(el) * Math.cos(az), R * Math.cos(el), R * Math.sin(el) * Math.sin(az));
    camera.lookAt(0, 0, 0);
    const shift = wide ? (-0.21 + 0.13 * netVis) * W : 0, lift = wide ? 0 : 0.17 * H;
    camera.setViewOffset(W, H, shift, lift, W, H);
    camera.updateProjectionMatrix();
    // Later sections sit over the brain: let it recede.
    renderer.domElement.style.opacity = String(1 - 0.72 * ramp(s, 4.8, 5.4));

    // Tags follow their parts while the brain is open.
    const P = new T.Vector3();
    brain.updateMatrixWorld(true);
    tags.forEach((d, i) => {
      const a = anchors[i], k = state.local[i] * brainVis;
      if (!a || k < 0.05 || !wide) { d.style.opacity = 0; return; }
      a.mesh.localToWorld(P.copy(a.c)).project(camera);
      d.style.opacity = Math.min(1, k * 1.4);
      d.style.transform = `translate(${((P.x + 1) / 2) * W}px, ${((1 - P.y) / 2) * H}px)`;
    });
    renderer.render(scene, camera);
  }
  (function loop() {
    requestAnimationFrame(loop);
    if (!host.offsetParent || document.hidden) { last = performance.now(); return; }
    frame(performance.now());
  })();
  return {
    setStory(v) { target = v; },
    jump(v) { target = story = v; },
    state,
  };
}
