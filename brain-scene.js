// The 3D view: real cortical surface split by region, deep structures, MRI cutaway and lesion models.
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { regions, groups, arteries } from "./brain-data.js";
import { gunzip, planes, NX, slice, push, blobDistance } from "./brain-volume.js";

const natural = { cortex: "#dd9d8b", deep: "#d99a7c", hind: "#cf8f7c", csf: "#5a94f5", white: "#efe6d8", cc: "#f2e9da" };
const toScene = (x, y, z, o = new T.Vector3()) => o.set(x, z, -y);
export const right = (id) => (id === 103 ? 103 : id > 51 ? id - 51 : id);
const meshFor = { lateral: [41], third: [29], fourth: [37] }, solid = { chiasm: 17 };
const axes = { sagittal: [1, 0, 0], coronal: [0, 0, -1], axial: [0, 1, 0] };

// Reads the packed mesh file: a JSON manifest, then delta-coded vertices and indices per part.
export async function readMesh(src) {
  const raw = typeof src === "string" ? await gunzip(src) : src, hl = new DataView(raw.buffer).getUint32(0, true);
  const man = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl))), base = 4 + hl;
  function unpack(name) {
    const m = man[name], n = m.nv, d = new Int16Array(raw.buffer.slice(base + m.pos, base + m.pos + n * 6)), pos = new Float32Array(n * 3);
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < n; i++) {
      x = (x + d[i]) << 16 >> 16; y = (y + d[n + i]) << 16 >> 16; z = (z + d[2 * n + i]) << 16 >> 16;
      pos[i * 3] = x / 100; pos[i * 3 + 1] = z / 100; pos[i * 3 + 2] = -y / 100;
    }
    const k = m.nt * 3, b = raw.subarray(base + m.idx, base + m.idx + k * 4), ix = new Uint32Array(k);
    for (let i = 0, a = 0; i < k; i++) ix[i] = a += b[i] | (b[k + i] << 8) | (b[2 * k + i] << 16) | (b[3 * k + i] << 24);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3));
    g.setIndex(new T.BufferAttribute(ix, 1));
    g.computeVertexNormals();
    if (m.ao != null) {
      const ao = raw.subarray(base + m.ao, base + m.ao + n), c = new Uint8Array(n * 3);
      for (let i = 0; i < n; i++) { const t = (ao[i] / 255) ** 1.7; c[i * 3] = 255 * (0.2 + 0.8 * t); c[i * 3 + 1] = 255 * (0.05 + 0.95 * t); c[i * 3 + 2] = 255 * (0.05 + 0.95 * t); }
      g.setAttribute("color", new T.BufferAttribute(c, 3, true));
    }
    return g;
  }
  return { man, unpack };
}

export async function createScene(host, meshSrc, centres, onPick, onHover) {
  const { man, unpack } = await readMesh(meshSrc);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.localClippingEnabled = true;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  host.prepend(renderer.domElement);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(32, 1, 10, 2000);
  const pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.36;
  const key = new T.DirectionalLight("#fff1e4", 2.1), rim = new T.DirectionalLight("#8fd9ff", 1.0);
  camera.add(key, rim); key.position.set(-130, 190, 90); rim.position.set(190, -30, -160); scene.add(camera);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.09; controls.minDistance = 120; controls.maxDistance = 900; controls.rotateSpeed = 0.75;
  const centre = new T.Vector3(0, 6, 18);
  const clip = new T.Plane(new T.Vector3(0, -1, 0), 0);
  const uniforms = { cursor: { value: 0 } };

  function material(color, ao, extra = {}) {
    const m = new T.MeshPhysicalMaterial({ color, vertexColors: ao, roughness: 0.5, clearcoat: 0.38, clearcoatRoughness: 0.38, sheen: 0.25, sheenColor: new T.Color("#ff9c88"), clippingPlanes: [], ...extra });
    m.userData.xray = { value: 0 };
    // In x-ray mode faces pointing at the viewer fade and edges stay visible.
    m.onBeforeCompile = (s) => {
      s.uniforms.xray = m.userData.xray;
      s.fragmentShader = s.fragmentShader.replace("void main() {", "uniform float xray;\nvoid main() {").replace("#include <opaque_fragment>", "float edge = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2);\ndiffuseColor.a *= mix(1.0, mix(0.16, 1.5, edge), xray);\n#include <opaque_fragment>");
    };
    return m;
  }
  const parts = [], root = new T.Group();
  scene.add(root);
  function add(geometry, ids, kind, color) {
    const mesh = new T.Mesh(geometry, material(color, !!geometry.attributes.color));
    const id = ids[0], c = id ? centres[id] : [0, 0, 0];
    Object.assign(mesh.userData, { id, ids, kind, color: new T.Color(color), centre: toScene(...(kind === "csf" ? [0, c[1], c[2]] : c)) });
    root.add(mesh); parts.push(mesh);
    return mesh;
  }
  const cortex = unpack("cortex");
  for (const [id, start, count] of man.cortex.groups) {
    const r = right(id);
    if (!regions[r] || r === 17 || r === 25 || r === 26) continue; // these have solid models
    const g = new T.BufferGeometry();
    for (const a of ["position", "normal", "color"]) g.setAttribute(a, cortex.attributes[a]);
    g.setIndex(new T.BufferAttribute(cortex.index.array.slice(start, start + count), 1));
    const box = new T.Box3(), v = new T.Vector3(), ix = g.index.array;
    for (let i = 0; i < count; i++) box.expandByPoint(v.fromBufferAttribute(g.attributes.position, ix[i]));
    g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const hind = regions[r][1] === "hind"; add(g, [id], hind ? "hind" : "cortex", hind ? natural.hind : natural.cortex);
  }
  add(unpack("white"), [0], "white", natural.white).visible = false;
  for (const name of Object.keys(man)) {
    if (["cortex", "white", "head"].includes(name)) continue;
    const ids = meshFor[name] || [solid[name] || +name], csf = !!meshFor[name];
    add(unpack(name), ids, csf ? "csf" : "deep", csf ? natural.csf : name === "103" ? natural.cc : natural.deep);
  }
  const head = new T.Mesh(unpack("head"), material("#b9cbd6", false, { transparent: true, depthWrite: false, opacity: 0.5, sheen: 0 }));
  head.material.userData.xray.value = 1; head.visible = false; head.renderOrder = 9; scene.add(head);

  // MRI sheet drawn on the cut face.
  const tex = {}, sheet = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide, toneMapped: false, alphaTest: 0.5 }));
  sheet.visible = false; scene.add(sheet);
  const cross = new T.Mesh(new T.SphereGeometry(1.7, 20, 16), new T.MeshBasicMaterial({ color: "#77e6c4", depthTest: false, transparent: true }));
  cross.renderOrder = 20; cross.visible = false; scene.add(cross);
  const lesion = new T.Group(), marks = new T.Group();
  scene.add(lesion, marks);

  const st = { colour: "natural", xray: 0, explode: 0, layers: { cortex: true, hind: true, deep: true, csf: true, white: false, head: false, base: true }, hidden: new Set(), isolate: null, selected: new Set(), hover: 0, cut: null, flip: false, cursor: [0, 0, 0], mastery: null, quiet: false };
  let dirty = true;
  const touch = () => (dirty = true);

  function tint(m) {
    const { id, kind, color } = m.userData, r = right(id), info = regions[r];
    if (!info || kind === "white") return color;
    if (st.colour === "lobes") return new T.Color(groups[info[1]][1]);
    if (st.colour === "arteries") return new T.Color(arteries[info[2]]);
    if (st.colour === "regions") return new T.Color().setHSL((r * 0.61803) % 1, 0.52, 0.6);
    if (st.colour === "mastery") { const v = st.mastery?.(r); return v == null ? new T.Color("#4a5056") : new T.Color("#e4585b").lerp(new T.Color("#ffcf5e"), Math.min(1, v * 2)).lerp(new T.Color("#4fdc9f"), Math.max(0, v * 2 - 1)); }
    return color;
  }
  function apply() {
    const cut = st.cut && !st.explode;
    if (cut) {
      const n = new T.Vector3(...axes[st.cut]), a = planes[st.cut].axis, s = st.flip ? 1 : -1;
      clip.normal.copy(n).multiplyScalar(s); clip.constant = -s * st.cursor[a];
    }
    for (const m of parts) {
      const u = m.userData, sel = u.ids.some((i) => st.selected.has(i));
      const shell = u.kind === "cortex" || u.kind === "hind" ;
      const layer = st.layers[u.kind];
      m.visible = st.isolate ? st.isolate.has(u.id) : (layer && !st.hidden.has(u.id)) || sel;
      if (st.hemi && st.hemi !== "both" && !sel && u.id && u.id !== 103 && u.id !== 17 && (shell || u.kind === "deep") && (u.id > 51) !== (st.hemi === "L")) m.visible = false;
      const x = (shell || (st.focus && u.kind !== "white")) && !sel && !st.isolate ? st.xray : 0, M = m.material;
      M.userData.xray.value = x;
      const tr = x > 0;
      if (M.transparent !== tr) { M.transparent = tr; M.depthWrite = !tr; M.needsUpdate = true; }
      M.opacity = tr ? 1 - x * 0.6 : 1;
      m.renderOrder = tr ? 5 : 0;
      const want = cut && !(sel && st.keepSelected) ? 1 : 0;
      if (M.clippingPlanes.length !== want) { M.clippingPlanes = want ? [clip] : []; M.needsUpdate = true; }
      const side = cut || st.isolate || st.explode || st.hidden.size || tr || (st.hemi && st.hemi !== "both") ? T.DoubleSide : T.FrontSide;
      if (M.side !== side) { M.side = side; M.needsUpdate = true; }
      M.color.copy(sel ? new T.Color("#4ff0bd") : tint(m));
      M.emissive.set(sel ? "#0e7a5c" : st.hover && u.ids.includes(st.hover) ? "#3a4d49" : "#000000");
      M.emissiveIntensity = sel ? 0.5 : 0.8;
      m.position.copy(u.centre).sub(centre).multiplyScalar(u.kind === "white" ? 0 : st.explode * 0.9);
      if (st.explode && u.id && u.id !== 103 && u.id !== 17 && u.kind !== "csf") m.position.x += (u.id > 51 ? -1 : 1) * 14 * st.explode;
    }
    head.visible = st.layers.head;
    head.material.clippingPlanes = cut ? [clip] : [];
    sheet.visible = !!cut && !st.isolate;
    if (cut) {
      const P = planes[st.cut], c = st.cursor;
      if (st.cut === "axial") { sheet.position.set(0, c[2], 18); sheet.rotation.set(-Math.PI / 2, 0, 0); sheet.scale.set(-P.w, P.h, 1); }
      if (st.cut === "coronal") { sheet.position.set(0, 18, -c[1]); sheet.rotation.set(0, 0, 0); sheet.scale.set(-P.w, P.h, 1); }
      if (st.cut === "sagittal") { sheet.position.set(c[0], 18, 18); sheet.rotation.set(0, Math.PI / 2, 0); sheet.scale.set(-P.w, P.h, 1); }
    }
    toScene(...st.cursor, cross.position);
    touch();
  }
  // rgba(i, k, out) colours a voxel; used for the cut face so it matches the 2D views.
  function paintSheet(fn) {
    if (!st.cut) return;
    const P = planes[st.cut], t = (tex[st.cut] ||= new T.DataTexture(new Uint8Array(P.w * P.h * 4), P.w, P.h));
    const at = Math.round(st.cursor[P.axis] + [96, 132, 78][P.axis]), d = t.image.data, row = P.w;
    slice(st.cut, at, d, (i, k) => { const v = (k / row) | 0, o = ((P.h - 1 - v) * row + (k % row)) * 4; fn(i, o, d); });
    t.colorSpace = T.SRGBColorSpace; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
    if (sheet.material.map !== t) { sheet.material.map = t; sheet.material.needsUpdate = true; }
    touch();
  }
  function setLesion(p, show) {
    for (const m of lesion.children) m.geometry.dispose();
    lesion.clear();
    for (const m of parts) if (m.userData.rest) { m.geometry.attributes.position.array.set(m.userData.rest); m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals(); m.userData.rest = null; }
    if (p && show) {
      const tone = { glioblastoma: "#c4314b", lowgrade: "#d98cc0", meningioma: "#f0b54c", pituitary: "#ef7d54", schwannoma: "#f2d45c", metastases: "#b7406d", haemangioblastoma: "#78a9ff" }[p.type];
      const ball = (c, r, sd, color, opacity) => {
        const g = new T.SphereGeometry(1, 96, 64), a = g.attributes.position, v = new T.Vector3();
        for (let i = 0; i < a.count; i++) {
          v.fromBufferAttribute(a, i).normalize();
          const R = sd ? r - sd(c[0] + v.x * r, c[1] - v.z * r, c[2] + v.y * r) : r;
          a.setXYZ(i, v.x * R, v.y * R, v.z * R);
        }
        g.computeVertexNormals();
        const m = new T.Mesh(g, new T.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: 0.22, roughness: 0.4, clearcoat: 0.5, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }));
        toScene(c[0], c[1], c[2], m.position); m.renderOrder = opacity < 1 ? 3 : 1; lesion.add(m);
      };
      for (const b of p.blobs) {
        ball(b, b[3], (x, y, z) => blobDistance(p.type, b, x, y, z), tone, p.type === "haemangioblastoma" ? 0.5 : 1);
        if (p.oedema) ball(b, b[3] + p.oedema * 0.7, null, "#7fb8ff", 0.13);
      }
      if (p.nodule) ball(p.nodule, p.nodule[3], null, "#ff5f6d", 1);
      // The mass displaces the ventricles and deep structures.
      for (const m of parts) if (m.userData.kind === "csf" || m.userData.kind === "deep") {
        const a = m.geometry.attributes.position, s = a.array;
        m.userData.rest = s.slice();
        for (let i = 0; i < s.length; i += 3) { const q = push(p, s[i], -s[i + 2], s[i + 1]); s[i] = q[0]; s[i + 1] = q[2]; s[i + 2] = -q[1]; }
        a.needsUpdate = true; m.geometry.computeVertexNormals();
      }
    }
    touch();
  }
  function setMarks(list) {
    marks.clear();
    for (const m of list) {
      const s = new T.Mesh(new T.SphereGeometry(2.6, 20, 16), new T.MeshBasicMaterial({ color: m.ok == null ? "#ffbe5c" : m.ok ? "#68efc3" : "#ff6b6b", depthTest: false, transparent: true }));
      toScene(...m.at, s.position); s.renderOrder = 22; marks.add(s);
    }
    touch();
  }
  const views = { left: [-1, 0.06, 0], right: [1, 0.06, 0], front: [0, 0.05, -1], back: [0, 0.05, 1], top: [0, 1, 0.001], below: [0, -1, 0.001], oblique: [-0.78, 0.42, -0.62] };
  let fly = null;
  function view(name, quick) {
    const d = new T.Vector3(...views[name]).normalize(), dist = 395 * Math.max(1, 1.12 / camera.aspect) * (1 + st.explode * 0.65);
    const to = centre.clone().addScaledVector(d, dist);
    if (quick || matchMedia("(prefers-reduced-motion: reduce)").matches) { camera.position.copy(to); controls.target.copy(centre); fly = null; controls.update(); }
    else fly = { from: new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), to: new T.Spherical().setFromVector3(to.clone().sub(centre)), tgt: controls.target.clone(), t: performance.now() };
    if (fly) { let dt = fly.to.theta - fly.from.theta; if (Math.abs(dt) > Math.PI) fly.to.theta -= Math.sign(dt) * 2 * Math.PI; }
    touch();
  }
  function aim(id) { // rotate so that a region faces the viewer
    const c = toScene(...centres[id]).sub(centre);
    const r = right(id), medial = [30, 8, 47, 33, 31, 16, 43, 12, 6].includes(r);
    const d = medial ? new T.Vector3(id > 51 ? 1 : -1, 0.15, c.z * 0.006) : new T.Vector3(c.x * 1.3, c.y * 0.8, c.z).normalize();
    views.aim = [d.x, d.y, d.z]; view("aim");
  }
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect(), p = new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), ray = new T.Raycaster();
    ray.setFromCamera(p, camera);
    const through = st.xray > 0.45, cut = sheet.visible;
    let hits = ray.intersectObjects(parts.filter((m) => m.visible && m.userData.id && !(through && ["cortex", "hind"].includes(m.userData.kind))), false);
    if (!hits.length && through) hits = ray.intersectObjects(parts.filter((m) => m.visible && m.userData.id), false);
    if (cut) hits = hits.filter((h) => clip.distanceToPoint(h.point) > -0.01);
    let h = hits[0];
    if (cut) { const s = ray.intersectObject(sheet)[0]; if (s && (!h || s.distance < h.distance)) { const q = s.point; return { mm: [q.x, -q.z, q.y], sheet: true }; } }
    if (!h) return null;
    const q = h.point.clone().sub(h.object.position);
    let id = h.object.userData.id;
    if (h.object.userData.kind === "csf" && id !== 29 && id !== 37) id = q.x < 0 ? id + 51 : id;
    return { id, mm: [q.x, -q.z, q.y] };
  }
  let down = null, last = 0;
  const el = renderer.domElement;
  el.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; fly = null; });
  el.addEventListener("pointerup", (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) onPick(pick(e)); down = null; });
  el.addEventListener("pointermove", (e) => {
    if (down || e.pointerType === "touch" || performance.now() - last < 60) return;
    last = performance.now();
    const h = pick(e);
    el.style.cursor = h ? "pointer" : "grab";
    onHover(h, e);
    const id = st.quiet ? 0 : h?.id || 0;
    if (id !== st.hover) { st.hover = id; apply(); }
  });
  el.addEventListener("pointerleave", () => { onHover(null); if (st.hover) { st.hover = 0; apply(); } });
  controls.addEventListener("change", touch);
  const size = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); touch();
  };
  new ResizeObserver(size).observe(host);
  size(); view("oblique", true); apply();
  (function loop() {
    requestAnimationFrame(loop);
    if (!host.offsetParent) return;
    if (fly) {
      const t = Math.min(1, (performance.now() - fly.t) / 650), k = 1 - (1 - t) ** 3, s = new T.Spherical(...["radius", "phi", "theta"].map((n) => fly.from[n] + (fly.to[n] - fly.from[n]) * k)).makeSafe();
      controls.target.lerpVectors(fly.tgt, centre, k); camera.position.setFromSpherical(s).add(controls.target);
      if (t === 1) fly = null;
      dirty = true;
    }
    controls.update();
    if (dirty) { dirty = false; renderer.render(scene, camera); }
  })();
  return { st, apply, paintSheet, setLesion, setMarks, view, aim, touch, cross, parts, renderer, snapshot: () => { renderer.render(scene, camera); return el.toDataURL("image/png"); } };
}
