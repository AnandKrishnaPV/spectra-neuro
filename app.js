import {
  Scan,
  BookOpen,
  Download,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
  Maximize,
  Shrink,
  Eye,
  EyeOff,
  Image as Photo,
  Layers,
  Waypoints,
  Blend,
  RotateCcw,
  Sun,
  Focus,
  Info,
  SlidersHorizontal,
  ArrowUpRight,
  LockKeyhole,
  Trash2,
  Atom,
  FileJson,
  Table2,
  Images,
  Check,
  Minus,
  Plus,
  ChartSpline,
  FileText,
  ArrowDownUp,
  Search,
  CircleDashed,
  FlaskConical,
  GraduationCap,
  Brush,
  Eraser,
  Undo2,
  Shuffle,
  ArrowRight,
  Bot,
  ShieldAlert,
  Brain,
  House,
  Award,
  ArrowDown,
} from "./icons.js";
import { createPractice } from "./practice.js";
import { createBrainLab } from "./brain-lab.js";
import { createLanding } from "./landing.js";
import { contours } from "d3-contour";
import { sha256 } from "js-sha256";
import { area, clip, descriptors, infer, overlap, stats } from "./engine.js";
import { fingerprint } from "./audit.js";
import examples from "./assets/samples.json";

const $ = (s) => document.getElementById(s);
const icon = (data, n = 17) =>
  `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${data
    .map(
      ([t, a]) =>
        `<${t} ${Object.entries(a)
          .map(([k, v]) => k + '="' + v + '"')
          .join(" ")}/>`,
    )
    .join("")}</svg>`;
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fmt = (v, k = 4) => v.toFixed(k),
  pct = (v) => fmt(v * 100, 1) + "%",
  num = (x) => x.toLocaleString("en-US");
const mono = (v) => `<span class="mono">${v}</span>`;
const button = (id, i, label) =>
  `<button class="icon" id="${id}" title="${label}" aria-label="${label}">${icon(i, 18)}</button>`;
const label = (i, t) => icon(i) + `<span>${t}</span>`;
const legend = (c, title) =>
  `<span class="key"><i style="background:${c}"></i>${title}</span>`;
const link = (href, name) =>
  `<a target="_blank" rel="noopener noreferrer" href="${href}">${name} ${icon(ArrowUpRight, 14)}</a>`;
const paperURL =
  "https://lettersinbiomath.org/manuscript/index.php/lib/article/view/1423/1093";
const source = link(paperURL, "Read the paper");
const classes = ["Glioma", "Meningioma", "Pituitary", "No tumour"];
const planes = { ax: "Axial", sa: "Sagittal", co: "Coronal" };
const mint = "#68efc3",
  violet = "#bc9dff";
const cases = [...examples],
  HOME = 9,
  navItems = [[HOME, "Home"], [0, "Scan reader"], [1, "Brain lab"], [2, "Practice"]],
  modes = ["MRI", "Segmentation", "ROI graph", "Fiedler"],
  tabs = ["Analysis", "Topology", "Circuit"];
const tabIcons = [House, Scan, Brain, GraduationCap],
  modeIcons = [Photo, Layers, Waypoints, Blend];
let current = 0,
  route = HOME,
  mode = 1,
  tab = 0,
  zoom = 1,
  dx = 0,
  dy = 0,
  brightness = 100,
  contrast = 100,
  threshold = 0.5,
  opacity = 0.47;
let showRef = false,
  showModel = true,
  seq = 0,
  timer,
  entry = null;
const csvCell = (v) =>
  '"' +
  String(v)
    .replace(/^([=+@\-\t\r])/, "'$1")
    .replaceAll('"', '""') +
  '"';
const csv = (rows) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
function toast(msg) {
  clearTimeout(timer);
  $("toast").textContent = msg;
  $("toast").hidden = false;
  timer = setTimeout(() => ($("toast").hidden = true), 4000);
}
// Destructive buttons ask for a second click instead of a browser dialog, which hosted pages block.
function twice(b, text, fn) {
  if (b.dataset.armed) return fn();
  const old = b.innerHTML;
  b.dataset.armed = 1;
  b.textContent = text;
  setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.innerHTML = old; } }, 4000);
}
const hosted = WEB ? Promise.resolve(window.claude?.use?.("downloads")).catch(() => null) : null;
async function save(data, type, name) {
  if (WEB) {
    const d = await Promise.race([hosted, new Promise((r) => setTimeout(r, 4000, null))]);
    if (!d) return toast("Saving files is not available in this view. Sign in to Claude or use the offline file.");
    try { await d.save({ filename: name, data: data instanceof Blob ? data : new Blob([data], { type }) }); } catch { toast("The file was not saved."); }
    return;
  }
  const url = URL.createObjectURL(
    data instanceof Blob ? data : new Blob([data], { type }),
  );
  let a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function modal(t, html) {
  $("dialogTitle").textContent = t;
  $("dialogBody").innerHTML = html;
  $("dialog").showModal();
  $("dialogBody").scrollTop = 0;
}
function choices(id, arr, active, change, icons) {
  $(id).innerHTML = arr
    .map(
      (s, i) =>
        `<button aria-pressed="${i === active}" data-pos="${i}">${icons ? label(icons[i], s) : s}</button>`,
    )
    .join("");
  $(id).onclick = (e) => {
    let b = e.target.closest("button");
    if (b) {
      change(+b.dataset.pos);
      if (e.detail === 0) $(id).children[+b.dataset.pos]?.focus();
    }
  };
}
function go(r) {
  route = r;
  $("workspace").hidden = r !== 0;
  $("page").hidden = r !== 2;
  $("brainPage").hidden = r !== 1;
  $("home").hidden = r !== HOME;
  closeLibrary();
  expand(false);
  renderNav();
  closeMenus();
  if (r === HOME) landing.open();
  if (r === 1) brain.open();
  if (r === 2) practice.open();
  $("page").scrollTop = 0;
  if (!route) {
    draw();
    library();
  }
  window.scrollTo(0, 0);
}
function renderNav() {
  choices(
    "nav",
    navItems.map((n) => n[1]),
    navItems.findIndex((n) => n[0] === route),
    (pos) => go(navItems[pos][0]),
    tabIcons,
  );
  $("export").hidden = route === HOME;
  $("export").innerHTML =
    label(Download, route === 0 ? "Export" : "Export session") +
    (route === 0 ? icon(ChevronDown, 14) : "");
  $("export").setAttribute(
    "aria-label",
    route === 0 ? "Export analysis" : "Export CSV",
  );
}
function library() {
  $("counter").textContent = cases.length;
  $("libraryList").innerHTML = cases
    .map(
      (
        s,
        i,
      ) => `${i === 0 || cases[i - 1].local !== s.local ? `<div class="eyebrow">${s.local ? "Your images" : "BRISC 2025 · Samples"}</div>` : ""}
    <div class="case ${current === i ? "selected" : ""}"><button class="caseBtn" data-id="${i}" aria-pressed="${current === i}">
    <img alt="" src="${s.src}"><span><strong>${s.local ? esc(s.file) : "Slice " + s.id}</strong><small>${s.local ? "Local import" : planes[s.plane] + " · T1"}</small></span>
    ${!s.local && current === i ? icon(ChevronRight, 15) : ""}</button>${s.local ? `<button class="icon remove" data-remove="${i}" aria-label="Remove image">${icon(Trash2, 15)}</button>` : ""}</div>`,
    )
    .join("");
  const sel = $("libraryList").querySelector(".selected");
  if (sel) {
    let box = $("libraryList"),
      r = sel.getBoundingClientRect(),
      b = box.getBoundingClientRect();
    if (r.top < b.top) box.scrollTop += r.top - b.top - 40;
    if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom + 6;
  }
  $("stepper").innerHTML =
    button("prev", ChevronLeft, "Previous slice (←)") +
    mono(current + 1 + " / " + cases.length) +
    button("next", ChevronRight, "Next slice (→)");
  $("prev").onclick = () => select(current - 1);
  $("next").onclick = () => select(current + 1);
}
function closeLibrary() {
  $("library").classList.remove("open");
  $("shade").hidden = true;
}
function expand(on) {
  $("workspace").classList.toggle("wide", on);
  $("expand").innerHTML = icon(on ? Shrink : Maximize, 18);
  $("expand").title = on ? "Exit focus mode (F)" : "Focus mode (F)";
  $("expand").ariaLabel = $("expand").title;
}
function setMode(m, follow = true) {
  mode = m;
  if (m === 1 && follow && !showModel && !showRef) showModel = true;
  choices("modes", modes, m, (idx) => setMode(idx), modeIcons);
  if (follow) tab = m > 1 ? 1 : 0;
  inspector();
  draw();
}
function reset() {
  zoom = 1;
  dx = dy = 0;
  brightness = contrast = 100;
  adjustView();
  $("adjust").hidden = true;
}
function adjustView() {
  const canvas = $("scan"),
    stage = $("stage");
  let edge = Math.max(
    10,
    Math.min(stage.clientWidth - 12, stage.clientHeight - 18),
  );
  if (entry) {
    let ratio = entry.w / entry.h,
      w = edge * Math.min(1, ratio),
      h = edge * Math.min(1, 1 / ratio);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    dx = clip(dx, (-w * (zoom - 1)) / 2, (w * (zoom - 1)) / 2);
    dy = clip(dy, (-h * (zoom - 1)) / 2, (h * (zoom - 1)) / 2);
  }
  canvas.style.transform = `translate(${dx}px,${dy}px) scale(${zoom})`;
  $("viewport").style.cursor = zoom > 1 ? "grab" : "zoom-in";
  $("zoomLevel").textContent = Math.round(zoom * 100) + "%";
  $("minus").disabled = zoom <= 1;
  $("plus").disabled = zoom >= 5;
}
function zoomTo(z) {
  zoom = clip(z, 1, 5);
  adjustView();
}
async function decode(src) {
  let im = new Image();
  im.src = src;
  await im.decode();
  let w = im.naturalWidth,
    h = im.naturalHeight;
  if (w < 32 || h < 32 || w * h > 16777216)
    throw Error(
      "Choose a 2D image at least 32 px per side, up to 16 megapixels.",
    );
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(im, 0, 0);
  let pixels = ctx.getImageData(0, 0, w, h).data;
  let gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) {
    let k = i * 4;
    gray[i] = Math.round(
      (19595 * pixels[k] + 38470 * pixels[k + 1] + 7471 * pixels[k + 2]) /
        65536,
    );
  }
  return { im, w, h, gray };
}
async function analyse(s) {
  const src = await decode(s.src),
    R = infer(src.gray, src.w, src.h);
  let ref = s.userMask?.pixels ?? null;
  if (s.mask) {
    const ma = await decode(s.mask);
    ref = area(
      ma.gray.map((v) => +(v > 127)),
      ma.w,
      ma.h,
      48,
      48,
    ).map((v) => +(v >= 0.5));
  }
  return { ...src, ...R, ref };
}
async function select(i) {
  let key = ++seq;
  current = (i + cases.length) % cases.length;
  const s = cases[current];
  entry = null;
  reset();
  library();
  closeLibrary();
  $("loading").hidden = false;
  $("readout").textContent = "";
  $("resolution").textContent = "";
  $("legend").textContent = "";
  $("scan").style.opacity = "0";
  $("details").replaceChildren();
  try {
    const data = s.cache || (await analyse(s));
    if (key !== seq) return;
    if (!s.local) s.cache = data;
    entry = data;
    if (!entry.ref) showRef = false;
    if (!showModel && !showRef) showModel = true;
    $("readout").innerHTML =
      `<strong>${s.local ? esc(s.file) : "BRISC · " + s.id}</strong><br>${s.local ? "Your image · Research only" : planes[s.plane] + " / T1"}`;
    $("resolution").textContent = entry.w + " × " + entry.h + " px";
    $("scan").style.opacity = "1";
    adjustView();
    inspector();
    draw();
  } catch (err) {
    toast(err.message || "Could not read this image.");
    console.error(err);
  } finally {
    if (key === seq) $("loading").hidden = true;
  }
}
function outlines(ctx, values, n, level, color, fill) {
  const lines = contours().size([n, n]).thresholds([level])(values)[0];
  ctx.save();
  ctx.scale(1024 / n, 1024 / n);
  ctx.lineJoin = "round";
  ctx.lineWidth = (n / 1024) * 3;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  for (const poly of lines.coordinates) {
    ctx.beginPath();
    for (const ring of poly) {
      ring.forEach(([x, y], i) =>
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y),
      );
      ctx.closePath();
    }
    ctx.globalAlpha = fill;
    ctx.fill("evenodd");
    ctx.globalAlpha = 1;
    ctx.stroke();
  }
  ctx.restore();
}
function draw() {
  if (!entry) return;
  const { im, W, f, means, seg, ref } = entry,
    ctx = $("scan").getContext("2d");
  ctx.clearRect(0, 0, 1024, 1024);
  ctx.save();
  ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
  ctx.drawImage(im, 0, 0, 1024, 1024);
  ctx.restore();
  let text = "";
  if (mode === 1) {
    if (showModel) {
      outlines(ctx, seg, 48, threshold, mint, opacity);
      text += legend(mint, "Model mask");
    }
    if (showRef && ref) {
      outlines(ctx, ref, 48, 0.5, violet, showModel ? 0.07 : opacity);
      text += legend(violet, "Reference");
    }
    if (showModel && !seg.some((v) => v >= threshold))
      text =
        legend(mint, "Empty mask") +
        (showRef && ref ? legend(violet, "Reference") : "");
  } else if (mode === 2) {
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.fillRect(0, 0, 1024, 1024);
    const X = (i) => (((i % 12) + 0.5) * 1024) / 12,
      Y = (i) => ((Math.floor(i / 12) + 0.5) * 1024) / 12;
    for (let i = 0; i < 144; i++)
      for (let j = 0; j < i; j++) {
        if (W[i][j] < 0.46) continue;
        ctx.beginPath();
        ctx.strokeStyle = `rgba(106,241,208,${0.08 + (0.7 * (W[i][j] - 0.46)) / 0.54})`;
        ctx.lineWidth = 1.9;
        ctx.moveTo(X(i), Y(i));
        ctx.lineTo(X(j), Y(j));
        ctx.stroke();
      }
    means.forEach((m, i) => {
      ctx.fillStyle = mint;
      ctx.strokeStyle = "#102a24";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(X(i), Y(i), 4 + 10 * m, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    text = legend(mint, "144 nodes · weight ≥ 0.46");
  } else if (mode === 3) {
    const max = Math.max(...f.map(Math.abs));
    f.forEach((v, i) => {
      ctx.globalAlpha = 0.08 + 0.72 * Math.sqrt(Math.abs(v) / max);
      ctx.fillStyle = v < 0 ? "#9681ff" : "#46ffbe";
      ctx.fillRect(
        ((i % 12) * 1024) / 12,
        (Math.floor(i / 12) * 1024) / 12,
        1024 / 12,
        1024 / 12,
      );
    });
    ctx.globalAlpha = 1;
    text = legend(violet, "Negative") + legend(mint, "Positive");
  }
  $("legend").innerHTML = text;
}

function slider(id, title, value, min, max, unit = "%") {
  return `<label class="slider" for="${id}">${title}<output id="${id}Val">${value}${unit}</output></label><input type="range" min="${min}" max="${max}" id="${id}" value="${value}">`;
}
function bindSlider(id, fn, unit = "%") {
  const el = $(id);
  const update = () => {
    el.style.setProperty(
      "--fill",
      pct((el.value - el.min) / (el.max - el.min)),
    );
    $(id + "Val").textContent = el.value + unit;
  };
  update();
  el.oninput = () => {
    update();
    fn(+el.value);
  };
}
const kv = (name, val) =>
  `<div class="kv"><span>${name}</span>${mono(val)}</div>`;
function metrics() {
  const s = cases[current],
    score = overlap(entry.seg, entry.ref, threshold);
  const el = $("metrics");
  let html = score
    ? `<div class="eyebrow">Mask overlap</div><div class="scoreRow">${["Dice", "IoU", "Recall"].map((k) => `<div><small>${k}</small>${mono(fmt(score[k.toLowerCase()], 3))}</div>`).join("")}</div><p class="hint">Compared with ${s.local ? "your mask" : "the BRISC reference"} at 48 × 48 pixels.</p>`
    : s.local
      ? '<h3>Compare a reference mask</h3><p class="hint">Optional · Choose a black and white PNG aligned with this slice. White marks the region of interest.</p>'
      : '<p class="hint">BRISC has no segmentation mask for this class.</p>';
  if (s.local) {
    if (s.userMask)
      html += `<div class="maskName"><span>${esc(s.userMask.name)}</span>${button("removeMask", Trash2, "Remove reference mask")}</div>`;
    html += `<button class="outline" id="chooseMask">${label(Layers, s.userMask ? "Replace mask" : "Add reference mask")}</button><small class="maskSize">PNG · ${entry.w} × ${entry.h} px</small>`;
  }
  el.innerHTML = html;
  if (!s.local) return;
  $("chooseMask").onclick = () => {
    const input = $("maskInput");
    input.value = "";
    input.onchange = () => {
      if (input.files[0]) attachMask(s, input.files[0]);
    };
    input.click();
  };
  if (s.userMask)
    $("removeMask").onclick = () => {
      delete s.userMask;
      entry.ref = null;
      showRef = false;
      showModel = true;
      setMode(1);
      toast("Reference mask removed.");
    };
}
async function attachMask(s, file) {
  const data = entry;
  const url = URL.createObjectURL(file);
  try {
    if (file.size > 20 * 1024 * 1024 || (await imageType(file)) !== "png")
      throw Error("Choose a PNG mask up to 20 MB.");
    const m = await decode(url);
    if (m.w !== data.w || m.h !== data.h)
      throw Error(
        `Mask must match this slice at ${data.w} × ${data.h} pixels.`,
      );
    if (m.gray.some((x) => x > 15 && x < 240))
      throw Error("Use a binary PNG mask with white foreground on black.");
    const pixels = area(
      m.gray.map((x) => +(x > 127)),
      m.w,
      m.h,
      48,
      48,
    ).map((x) => +(x >= 0.5));
    const count = pixels.reduce((a, b) => a + b, 0);
    if (!count || count === pixels.length)
      throw Error("The mask needs both black and white regions at 48 × 48.");
    if (entry !== data || cases[current] !== s) return;
    s.userMask = { name: file.name, pixels };
    entry.ref = pixels;
    showRef = showModel = true;
    setMode(1);
    toast("Reference mask added. Compare both outlines in the viewer.");
  } catch (err) {
    toast(
      err.name === "EncodingError"
        ? "Cannot read this PNG. Try another mask."
        : err.message,
    );
  } finally {
    URL.revokeObjectURL(url);
    $("maskInput").value = "";
    $("maskInput").onchange = null;
  }
}
function inspector() {
  choices("inspectTabs", tabs, tab, (i) => {
    tab = i;
    inspector();
  });
  if (!entry) return;
  let s = cases[current],
    { probs, g, v, obs, state, alpha } = entry;
  let rank = [0, 1, 2, 3].sort((a, b) => probs[b] - probs[a]);
  const head = (t, help) =>
    `<div class="row"><h3>${t}</h3>${help ? button("explain", Info, help) : ""}</div>`;
  const el = $("details");
  el.scrollTop = 0;
  if (tab === 0) {
    el.innerHTML = `<section>${head("Classification", "About model scores")}
    <div class="scores">${rank.map((k, j) => `<div class="score ${j ? "" : "winner"}"><div class="row"><span>${classes[k]}</span>${mono(probs[k] < 0.00005 ? "&lt;0.01%" : fmt(100 * probs[k], 2) + "%")}</div><div class="track"><i style="width:${pct(probs[k])}"></i></div></div>`).join("")}</div>
    ${s.local ? `<p class="hint">Uncalibrated scores for research only.</p><label class="known">Known label<select id="known"><option value="">Unknown</option>${classes.map((c, i) => `<option value="${i}" ${s.category === i ? "selected" : ""}>${c}</option>`).join("")}</select></label>` : `<div class="truth ${s.category === rank[0] ? "" : "miss"}">Dataset label <strong>${classes[s.category]}</strong></div>`}
    ${rank[0] === 3 || probs[rank[0]] < 0.8 ? `<div class="review">${icon(ShieldAlert, 16)}<span><strong>Review this first.</strong> ${rank[0] === 3 ? "In testing, 45 of 185 “no tumour” results were missed meningiomas." : "The model is less than 80% confident."} Check the slice yourself.</span></div>` : ""}
    </section><section>${head("Segmentation")}
    <div class="layers">${[
      [mint, "Model mask", showModel, "model"],
      [violet, "Reference mask", showRef, "ref"],
    ]
      .map(
        ([c, t, on, id]) =>
          `<button id="${id}" ${id === "ref" && !entry.ref ? "disabled" : ""} class="layer" aria-pressed="${on && mode === 1}">${legend(c, t)}${icon(on && mode === 1 ? Eye : EyeOff, 16)}</button>`,
      )
      .join("")}</div>
    ${slider("opacity", "Fill opacity", Math.round(opacity * 100), 0, 100)}
    ${slider("threshold", "Mask threshold", Math.round(threshold * 100), 5, 95)}
    </section><section id="metrics"></section>`;
    if (s.local)
      $("known").onchange = (e) => {
        if (e.target.value === "") delete s.category;
        else s.category = Number(e.target.value);
      };
    $("explain").onclick = () => methods();
    $("model").onclick = () => {
      showModel = mode !== 1 || !showModel;
      setMode(showModel || showRef ? 1 : 0, false);
    };
    $("ref").onclick = () => {
      showRef = mode !== 1 || !showRef;
      setMode(showModel || showRef ? 1 : 0, false);
    };
    const reveal = () => {
      if (mode !== 1 || !showModel) {
        mode = 1;
        showModel = true;
        choices("modes", modes, mode, (i) => setMode(i), modeIcons);
        $("model").ariaPressed = "true";
        $("model").lastElementChild.outerHTML = icon(Eye, 16);
        $("ref").ariaPressed = String(showRef);
        $("ref").lastElementChild.outerHTML = icon(showRef ? Eye : EyeOff, 16);
      }
      draw();
    };
    bindSlider("opacity", (v) => {
      opacity = v / 100;
      reveal();
    });
    bindSlider("threshold", (v) => {
      threshold = v / 100;
      reveal();
      metrics();
    });
    metrics();
  } else if (tab === 1) {
    const points = v
      .map((a, i) => (i * 260) / 143 + "," + (94 - a * 88))
      .join(" ");
    el.innerHTML = `<section>${head("Laplacian spectrum")}<p class="hint">144 regions on a 12 × 12 grid. Each point represents an eigenvalue in ascending order.</p>
    <svg viewBox="0 0 264 100" class="chart" role="img" aria-label="Sorted Laplacian eigenvalues"><path stroke="#34383d" d="M0 6H260 M0 50H260 M0 94H260" stroke-dasharray="3 4"/><polygon fill="#68efc316" points="0,94 ${points} 260,94"/><polyline points="${points}" stroke="${mint}" stroke-width="2" fill="none"/></svg>
    <div class="axis"><span>λ₁ · 0</span><span>λ₁₄₄ · ${fmt(v[143], 4)}</span></div>
    <button id="graph" class="outline">${label(Waypoints, mode === 2 ? "Show Fiedler vector" : "Show ROI graph")}</button></section>
    <section>${head("Graph descriptors")}<p class="hint">The second eigenvalue measures algebraic connectivity. The Fiedler view maps its eigenvector by region.</p>
    ${[0, 14, 16, 19, 17, 15, 18, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => kv(i === 0 ? "Connectivity λ₂" : descriptors[i], fmt(g[i], 5))).join("")}</section>`;
    $("graph").onclick = () => setMode(mode === 2 ? 3 : 2);
  } else {
    el.innerHTML = `<section>${head("Statevector")}<p class="hint">Six simulated qubits encode the graph. Two layers of ring CNOTs and learned rotations yield 64 basis probabilities.</p>
    <div class="states">${state.map((x, i) => `<i title="|${i.toString(2).padStart(6, "0")}⟩   ${fmt(x * 100, 2)}%" style="height:${Math.max(1, (100 * x) / Math.max(...state))}%"></i>`).join("")}</div>
    <div class="axis"><span>|000000⟩</span><span>|111111⟩</span></div>
    ${kv("Peak probability", pct(Math.max(...state)))}${kv("Mean gate α", fmt(alpha.reduce((a, b) => a + b) / alpha.length))}</section>
    <section>${head("Pauli expectations")}<p class="hint">Single qubits and neighbouring pairs. The centre line marks zero.</p>
    ${obs.map((x, i) => `<div class="obs"><span>${i < 6 ? "Z" + i : "Z" + (i - 6) + " Z" + ((i - 5) % 6)}</span><div><i style="background:${x < 0 ? violet : mint};left:${50 + 50 * Math.min(0, x)}%;width:${50 * Math.abs(x)}%"></i></div>${mono(fmt(x, 3))}</div>`).join("")}</section>`;
  }
}
function methods() {
  modal(
    "Methods & sources",
    `<p class="lead">Spectra Neuro runs an independent, compact implementation of Quantum-Topological Graph (QTG) Learning for research and teaching on 2D brain MRI.</p>
  <h3>Reading the workspace</h3><p>Class percentages are uncalibrated softmax scores. They can be confidently wrong. Compare Slice 00004 with its dataset label and reference mask. Scores and masks must not guide patient care.</p>
  <p>The model mask uses a 50% cutoff by default. Dice measures twice the intersection divided by the sum of both mask areas. IoU divides the intersection by the union. Recall measures the fraction of reference pixels recovered. All three compare binary masks at 48 × 48. Opacity affects only the display.</p>
  <h3>Independent model</h3><p>A shared convolutional neural network processes a 96 × 96 image. A second branch divides a 256 × 256 copy into 144 regions. Each region encodes mean, standard deviation, entropy, two coordinates, mirrored contrast and two gradients. RBF weights use spatial and feature scales of 2.5 and 1.0. The normalized Laplacian yields 20 descriptors. The ROI view filters weak edges for legibility. The calculation uses all weights, including self-affinities.</p>
  <p>A learned projection maps standardized descriptors to 12 angles. A classical simulator applies Y and Z rotations, two entangling layers and 12 Pauli measurements. The resulting gate scales 64 visual channels, with a graph residual for classification. Graph-FiLM modulates the decoder and its skip inputs. No quantum hardware is involved.</p>
  <h3>Single-run evaluation</h3><p>${num(stats.n)} trainable parameters. One random seed (42), 30 epochs on ${num(stats.train)} BRISC training slices. The official 1,000 test slices yielded ${pct(stats.accuracy)} accuracy and ${fmt(stats.f1)} macro-F1. Mean Dice was ${fmt(stats.dice)} across 860 masks. The study used different backbones, training sets and seed counts. Direct performance comparisons would be misleading.</p>
  <p>Our SHA-256 and 9 × 8 block-average dHash audit excluded 9 exact and 1,087 potential near matches. The article reports 9 and 95. Our nine exact training matches comprise two meningioma and seven pituitary images. Section 3.1 reports eight glioma and one pituitary. The file-level discrepancy remains unresolved. Resampling and rounding can change perceptual matches. Shared patients and acquisition artefacts may remain. This prototype has no external or clinical validation.</p>
  <h3>Sources</h3><p>M. Siva Parvathi and Anand Krishna P V. Spectral Graph Laplacian Topology and Quantum Statevector Gating for Multi-Cohort Brain Tumour Diagnosis and Segmentation. <em>Letters in Biomathematics</em> 13(3.6), 451–464 (2026). ${source}</p>
  <p>Images, masks and fingerprints from Fateh et al., ${link("https://doi.org/10.1038/s41597-026-06753-y", "BRISC")} (2026), via ${link("https://www.kaggle.com/datasets/briscdataset/brisc2025", "Kaggle")}, ${link("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0")}. Resampled for analysis, with computed overlays. The eight examples are illustrative. The original study weights are not part of this app.</p>
  <h3>Brain lab</h3><p>The 3D brain and scans come from the ICBM 2009c symmetric template, an average of 152 adult MRI scans, lightly sharpened for display. Because it is an average and made symmetric, it looks smoother and more regular than any one person's brain. FLAIR is simulated from the tissue maps. Regions come from the CerebrA atlas (Manera et al., <em>Scientific Data</em>, 2020), which is in the public domain. The corpus callosum was outlined separately from midline white matter. Colours for blood supply show the main vessel only.</p>
  <p>The twelve patients and their tumours are invented for teaching. Tumour appearance, swelling and tissue shift are simplified models, not patient data, and the QTG model does not read them. The content still needs review by a clinical teacher before use in a course.</p>
  <h3>Privacy & controls</h3><p>Choose Open MRI, drop files or paste an image. Use only de-identified 2D contrast-enhanced T1 research slices. Optional reference labels and masks are for comparison only and never enter the model. Use a same-size binary PNG with white foreground. The viewer checks dimensions but cannot verify alignment. The model always assigns scores, even for unsupported images. JPEG and PNG files stay in this tab until removed or closed. Files are processed on your device. Exports include filenames. Use ← and → for slices, F for focus mode, + and − to zoom, 0 to reset. Drag to pan when zoomed in.</p>
  <details><summary>Software & font credits</summary><pre id="licenseText"></pre></details>`,
  );
  $("licenseText").textContent = CREDITS;
}
async function imageType(file) {
  const sig = Array.from(
    new Uint8Array(await file.slice(0, 8).arrayBuffer()),
  ).join(",");
  if (sig.startsWith("255,216,255,")) return "jpeg";
  if (sig === "137,80,78,71,13,10,26,10") return "png";
  return null;
}
let busy = false;
async function importFiles(files) {
  if (!files.length) return;
  if (busy) {
    toast("Finish importing the current selection first.");
    return;
  }
  busy = true;
  closeLibrary();
  closeMenus();
  $("openMRI").disabled = $("import").disabled = true;
  try {
    await processFiles(files);
  } finally {
    busy = false;
    $("openMRI").disabled = $("import").disabled = false;
  }
}
async function processFiles(files) {
  if (!files.length) return;
  let accepted = [],
    failed = 0;
  let reason = "";
  let done = 0;
  for (let file of files) {
    toast(`Reading image ${++done} of ${files.length}…`);
    const src = URL.createObjectURL(file);
    try {
      if (file.size > 20 * 1024 * 1024)
        throw Error("Each image must be 20 MB or smaller.");
      if (!(await imageType(file)))
        throw Error(
          "Choose a JPEG or PNG slice. DICOM and volume files are unsupported.",
        );
      let { gray, w, h } = await decode(src),
        sha = sha256(await file.arrayBuffer());
      accepted.push({
        src,
        local: true,
        file: file.name,
        sha,
        print: fingerprint(file.name, sha, gray, w, h),
      });
    } catch (e) {
      failed++;
      reason =
        e.name === "EncodingError"
          ? "This image is unreadable. Try a different JPEG or PNG."
          : e.message;
      URL.revokeObjectURL(src);
    }
  }
  if (accepted.length) {
    if (route !== 0) go(0);
    expand(false);
    threshold = 0.5;
    opacity = 0.47;
    tab = 0;
    mode = 1;
    showModel = true;
    showRef = false;
    setMode(1);
    cases.unshift(...accepted);
    await select(0);
  }
  if (!route && accepted.length) window.scrollTo(0, 0);
  if (failed)
    toast(
      (files.length > 1
        ? `${accepted.length} opened · ${failed} skipped. `
        : "") + reason,
    );
  else
    toast(
      accepted.length === 1
        ? "Image opened locally."
        : "Opened " +
            accepted.length +
            " images. Use the arrows to change slices.",
    );
}
function tableExport() {
  if (route === 1) return brain.exportCSV();
  if (route === 2) return practice.exportCSV();

}
function download(kind) {
  if (!entry) {
    toast("Wait for the image analysis to finish.");
    return;
  }
  let s = cases[current],
    name = "qtg-" + s.file.replace(/\.[^.]*$/, "").replace(/[^\w-]/g, "_");
  const { probs, g, v, f, seg, obs, alpha, theta, state, ref } = entry;
  const desc = Object.fromEntries(descriptors.map((k, i) => [k, g[i]]));
  if (kind === 0) {
    const c = document.createElement("canvas"),
      ratio = entry.w / entry.h;
    c.width = Math.max(1, Math.round(1024 * Math.min(1, ratio)));
    c.height = Math.max(1, Math.round(1024 * Math.min(1, 1 / ratio)));
    c.getContext("2d").drawImage($("scan"), 0, 0, c.width, c.height);
    c.toBlob((b) => save(b, "image/png", name + "-view.png"));
  }
  if (kind === 1) {
    let c = document.createElement("canvas");
    c.width = c.height = 48;
    const ctx = c.getContext("2d");
    seg.forEach((u, i) => {
      ctx.fillStyle = u >= threshold ? "white" : "black";
      ctx.fillRect(i % 48, Math.floor(i / 48), 1, 1);
    });
    c.toBlob((b) => save(b, "image/png", name + "-mask.png"));
  }
  if (kind === 2)
    save(
      JSON.stringify(
        {
          source: s.file,
          sha256: s.sha,
          model: "QTG Lab compact CNN, research only",
          reference: classes[s.category] || null,
          labelSource: s.local ? (s.category == null ? null : "user") : "BRISC",
          referenceMask: s.userMask?.name ?? (s.mask ? "BRISC" : null),
          classes,
          scores: probs,
          threshold,
          metrics: overlap(seg, ref, threshold),
          maskDimensions: [48, 48],
          maskScores: Array.from(seg),
          features: desc,
          eigenvalues: v,
          fiedler: f,
          observables: obs,
          angles: theta,
          stateProbabilities: state,
          gate: alpha,
        },
        null,
        2,
      ),
      "application/json",
      name + ".json",
    );
  if (kind === 3)
    save(
      csv([["Descriptor", "Value"], ...Object.entries(desc)]),
      "text/csv",
      name + "-features.csv",
    );
}
function closeMenus() {
  $("exports").hidden = true;
  $("export").ariaExpanded = "false";
  $("adjust").hidden = true;
}
const practice = createPractice({
  $, icon, label, esc, classes, planes, toast, twice, save, csv, slider, bindSlider,
  I: { Brush, Eraser, Undo2, RotateCcw, Check, X, Bot, Shuffle, ArrowRight, Trash2 },
});
const brain = createBrainLab({
  $, icon, label, esc, toast, twice, save, csv, goPractice: () => go(2),
  I: { Brain, Scan, GraduationCap, Search, ChevronDown, ChevronRight, Maximize, RotateCcw, Focus, Eye, EyeOff, Plus, X, Check, Info, ArrowRight, Trash2 },
});
if (DEBUG) window.brain = brain;
const landing = createLanding({
  $, icon, label, go,
  I: { Brain, Scan, GraduationCap, ArrowRight, ArrowDown, ArrowUpRight, Award, LockKeyhole, ShieldAlert, Atom },
});
function init() {
  $("methods").innerHTML = label(BookOpen, "Methods");
  $("methods").onclick = methods;
  $("dismiss").innerHTML = icon(X);
  $("dismiss").onclick = () => $("dialog").close();
  $("openMRI").innerHTML = label(Upload, "Open MRI");
  $("openMRI").onclick = () => $("files").click();
  $("import").innerHTML =
    `${icon(Images, 19)}<span>Drop or paste slices<small>JPEG or PNG · 20 MB each</small></span>`;
  $("import").onclick = () => $("files").click();
  $("import").title = "Use de-identified JPEG or PNG research images";
  $("privacy").innerHTML = label(LockKeyhole, "Files stay on this device");
  $("notice").innerHTML = label(
    FlaskConical,
    "Research use only · Not for diagnosis",
  );
  $("runmode").innerHTML = "<i></i> Compact QTG · Local inference";
  $("files").onchange = (e) => {
    const list = Array.from(e.target.files);
    e.target.value = "";
    importFiles(list);
  };
  $("libraryList").onclick = (e) => {
    const b = e.target.closest("[data-id]"),
      r = e.target.closest("[data-remove]");
    if (b) select(+b.dataset.id);
    if (r) {
      let i = +r.dataset.remove;
      URL.revokeObjectURL(cases[i].src);
      cases.splice(i, 1);
      select(i < current ? current - 1 : Math.min(cases.length - 1, current));
    }
  };
  $("openLibrary").innerHTML = icon(Images);
  $("closeLibrary").innerHTML = icon(X);
  $("openLibrary").onclick = () => {
    $("library").classList.add("open");
    $("shade").hidden = false;
    library();
  };
  $("closeLibrary").onclick = $("shade").onclick = closeLibrary;
  $("expand").onclick = () =>
    expand(!$("workspace").classList.contains("wide"));
  $("viewControls").innerHTML =
    button("minus", Minus, "Zoom out (−)") +
    '<button id="zoomLevel" title="Fit to viewer">100%</button>' +
    button("plus", Plus, "Zoom in (+)") +
    "<i></i>" +
    button("brightness", Sun, "Brightness and contrast") +
    button("reset", RotateCcw, "Reset view (0)");
  $("plus").onclick = () => zoomTo(zoom + 0.25);
  $("minus").onclick = () => zoomTo(zoom - 0.25);
  $("zoomLevel").onclick = () => zoomTo(1);
  $("reset").onclick = () => {
    reset();
    draw();
  };
  $("brightness").onclick = () => {
    let q = $("adjust");
    q.hidden = !q.hidden;
    q.innerHTML =
      slider("br", "Brightness", brightness, 40, 200) +
      slider("ct", "Contrast", contrast, 50, 180);
    bindSlider("br", (v) => {
      brightness = v;
      draw();
    });
    bindSlider("ct", (v) => {
      contrast = v;
      draw();
    });
  };
  $("export").onclick = () => {
    if (route) return tableExport();
    const m = $("exports");
    m.innerHTML = [
      "Full slice · PNG",
      "Binary mask · PNG",
      "Analysis · JSON",
      "Graph features · CSV",
    ]
      .map(
        (t, i) =>
          `<button data-dl="${i}">${label([Photo, Layers, FileJson, Table2][i], t)}</button>`,
      )
      .join("");
    m.hidden = !m.hidden;
    $("export").ariaExpanded = String(!m.hidden);
    m.onclick = (e) => {
      let b = e.target.closest("button");
      if (b) {
        download(+b.dataset.dl);
        closeMenus();
      }
    };
  };
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".menuRoot")) {
      $("exports").hidden = true;
      $("export").ariaExpanded = "false";
    }
    if (!e.target.closest("#adjust,#brightness")) $("adjust").hidden = true;
  });
  let drag;
  const vp = $("viewport");
  vp.onpointerdown = (e) => {
    if (e.button) return;
    vp.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, dx, dy];
  };
  vp.onpointermove = (e) => {
    if (!drag) return;
    dx = drag[2] + e.clientX - drag[0];
    dy = drag[3] + e.clientY - drag[1];
    adjustView();
  };
  vp.onpointerup = (e) => {
    if (
      drag &&
      zoom === 1 &&
      Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) < 5
    )
      zoomTo(1.5);
    drag = null;
  };
  vp.onpointercancel = () => (drag = null);
  vp.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || window.innerWidth < 750) return;
      e.preventDefault();
      zoomTo(zoom - Math.sign(e.deltaY) * 0.125);
    },
    { passive: false },
  );
  window.addEventListener("keydown", (e) => {
    if (
      $("dialog").open ||
      e.altKey ||
      (route === 1 && brain.key(e)) ||
      (route === 2 && practice.key(e)) ||
      e.metaKey ||
      e.ctrlKey ||
      e.target.matches("input,select,textarea")
    )
      return;
    if (e.key === "Escape") {
      closeLibrary();
      closeMenus();
      expand(false);
    }
    if (route) return;
    if (e.key === "ArrowRight") select(current + 1);
    if (e.key === "ArrowLeft") select(current - 1);
    if (e.key === "+" || e.key === "=") zoomTo(zoom + 0.25);
    if (e.key === "-") zoomTo(zoom - 0.25);
    if (e.key === "0") $("reset").click();
    if (e.key.toLowerCase() === "f") $("expand").click();
  });
  const leave = () => ($("dropGuide").hidden = true);
  window.addEventListener("dragover", (e) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes("Files") && !$("dialog").open)
      $("dropGuide").hidden = false;
  });
  window.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) leave();
  });
  window.addEventListener("dragend", leave);
  window.addEventListener("blur", leave);
  window.addEventListener("drop", (e) => {
    e.preventDefault();
    leave();
    if (!$("dialog").open) importFiles([...e.dataTransfer.files]);
  });
  window.addEventListener("paste", (e) => {
    if ($("dialog").open || e.target.matches("input,textarea,select")) return;
    const images = [...(e.clipboardData?.files || [])].filter((file) =>
      file.type.startsWith("image/"),
    );
    if (images.length) {
      e.preventDefault();
      importFiles(images);
    }
  });
  go(HOME);
  setMode(1);
  new ResizeObserver(adjustView).observe($("stage"));
  select(0);
}
init();
