// Brain lab: explore anatomy, read virtual patients, take tests. Everything runs on the device.
import centresRaw from "./assets/brain-centres.json";
import { groups, arteries, arteryNames, regions, levels, clinical, tumours, patients, searchPattern } from "./brain-data.js";
import { mosaic, gunzip, meshRaw, buildPatient, planes, slice, index, mirror, toMM, toVox, lesionDistance, dims, N, NX } from "./brain-volume.js";
import { createScene, right } from "./brain-scene.js";

const KEY = "qtg-brain-v1";
const single = new Set([11, 29, 37, 50, 2, 20, 17, 103]); // midline: no side in the name
const buried = new Set([23, 14, 6]); // hidden inside folds: shown through a see-through cortex
const centres = {};
const inner = (id) => ["deep", "csf"].includes(regions[right(id)][1]) || buried.has(right(id));
const nameOnly = new Set([23, 14, 6, 29, 37, 19]); // too hidden to ask for a fair click in 3D
for (const [k, v] of Object.entries(centresRaw)) centres[k] = v.slice(0, 3);
for (const r of single) if (r !== 103 && centres[r]) { const a = centres[r], b = centres[r + 51]; centres[r] = a.map((v, i) => (i === 0 ? (v + b[0]) / 2 : v)); }
const baseId = (id) => (single.has(right(id)) ? right(id) : id);
const nameOf = (id) => { const r = right(id), n = regions[r]?.[0]; return !n ? "" : single.has(r) ? n : (id > 51 ? "Left " : "Right ") + n[0].toLowerCase() + n.slice(1); };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const groupRGB = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, rgb(v[1])]));
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sequences = [["t1", "T1"], ["t1c", "T1 + contrast"], ["t2", "T2"], ["flair", "FLAIR"]];

export function createBrainLab(h) {
  const { $, icon, label, esc, toast, twice, save, csv, I, goPractice } = h;
  let base = null, depth = null, vol = null, S = null, loading = null;
  let mode = "explore", main = "3d", seq = "t1", win = 230, lev = 115, overlay = false, asym = false, active = "axial";
  let cursor = [96, 132, 96], selected = 0, open = new Set(["frontal"]), query = "";
  const zoom = { axial: [1, 0, 0], coronal: [1, 0, 0], sagittal: [1, 0, 0] };
  let store = { stats: {}, log: [], cases: {} };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.stats && s.log && s.cases) store = s; } catch {}
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };
  const mastery = (k) => { const s = store.stats[k]; return s?.n ? s.ok / s.n : null; };

  /* ---------- shell ---------- */
  function shell() {
    $("brainPage").innerHTML = `<div class="bl">
      <aside class="blLeft"><div class="blModes" id="blModes"></div><div id="blSide"></div></aside>
      <section class="blStage"><div class="blBar" id="blBar"></div>
        <div class="blPanes" id="blPanes">
          <div class="blPane" data-p="3d"><div id="bl3d"></div><div class="blTag">3D brain</div><div id="blTip" hidden></div><div class="blViews" id="blViews">${[["left", "Left"], ["right", "Right"], ["front", "Front"], ["back", "Back"], ["top", "Top"], ["below", "Below"]].map(([k, t]) => `<button data-v="${k}">${t}</button>`).join("")}</div></div>
          ${Object.entries(planes).map(([k, P]) => `<div class="blPane" data-p="${k}"><canvas tabindex="0" aria-label="${P.name} MRI slice. Click to move the crosshair, scroll to change slice."></canvas><div class="blTag">${P.name} <span class="mono" id="blPos-${k}"></span></div><input type="range" class="blScroll" aria-label="${P.name} slice" min="0" max="${dims[P.axis] - 1}" id="blS-${k}"></div>`).join("")}
        </div>
        <div class="blWhere"><span id="blWhere"></span><span class="mono" id="blMM"></span></div></section>
      <aside class="blRight" id="blRight"></aside></div>`;
    $("blPanes").querySelectorAll(".blPane").forEach((p) => {
      const b = document.createElement("button");
      b.className = "icon blMax"; b.title = "Make this the large view"; b.setAttribute("aria-label", b.title); b.innerHTML = icon(I.Maximize, 15);
      b.onclick = () => setMain(p.dataset.p); p.append(b);
    });
    $("blViews").onclick = (e) => { const v = e.target.dataset.v; if (v) S?.view(v); };
    $("blModes").onclick = (e) => { const b = e.target.closest("button"); if (b && S) setMode(b.dataset.m); };
    for (const k of Object.keys(planes)) bindPane(k);
    new ResizeObserver(drawAll).observe($("blPanes"));
  }
  const modesList = [["explore", "Explore", I.Brain], ["patients", "Patients", I.Scan], ["test", "Test", I.GraduationCap]];
  const renderModes = () => ($("blModes").innerHTML = modesList.map(([k, t, i]) => `<button data-m="${k}" aria-pressed="${mode === k}">${icon(i, 17)}<span>${t}</span></button>`).join(""));
  function setMain(p) {
    main = p;
    $("blPanes").querySelectorAll(".blPane").forEach((x) => x.classList.toggle("main", x.dataset.p === p));
    if (p !== "3d") active = p;
    requestAnimationFrame(drawAll);
  }
  async function load() {
    const t = (id) => $(id).textContent.trim();
    const url = (id, m) => `data:image/${m};base64,` + t(id);
    const [t1, t2, flair, labels, dep, scene] = await Promise.all([
      mosaic(url("a-t1", "webp"), 0.65), mosaic(url("a-t2", "webp")), mosaic(url("a-flair", "webp")), mosaic(url("a-labels", "png")), gunzip(t("a-depth")),
      meshRaw().then((raw) => createScene($("bl3d"), raw, centres, onPick, onHover)).catch((e) => (console.error(e), null)),
    ]);
    for (const id of ["a-t1", "a-t2", "a-flair", "a-labels", "a-depth"]) $(id).textContent = "";
    base = { t1, t1c: t1, t2, flair, labels }; depth = dep; vol = base;
    S = scene || stub();
    if (!scene) { $("bl3d").innerHTML = `<p class="blNo">This browser could not start 3D graphics (WebGL). The MRI views, patients and scan questions still work.</p>`; }
    S.st.mastery = mastery;
  }
  const stub = () => ({ st: { layers: {}, hidden: new Set(), selected: new Set() }, apply() {}, paintSheet() {}, setLesion() {}, setMarks() {}, view() {}, aim() {}, touch() {}, cross: {} });

  /* ---------- MRI panes ---------- */
  const buffers = {};
  const tone = (v) => { const g = ((v - lev) / win + 0.5) * 255; return g < 0 ? 0 : g > 255 ? 255 : g; };
  function voxel(i, o, d, sheet) {
    const V = vol[seq] || vol.t1, L = vol.labels[i];
    let r = tone(V[i]), g = r, b = r, id = L & 127;
    if (sheet && !L) { d[o + 3] = 0; return; }
    const mix = (c, k) => { r += (c[0] - r) * k; g += (c[1] - g) * k; b += (c[2] - b) * k; };
    if (L && L < 128 && overlay && regions[right(L)]) mix(groupRGB[regions[right(L)][1]], 0.42);
    if (L && L !== 255 && L < 128 && S.st.selected.has(baseId(id)) && !quizHidden()) mix([79, 240, 189], 0.55);
    if (asym && Math.abs(V[i] - V[mirror(i)]) > 22) mix([255, 176, 64], 0.6);
    if (reveal() && L === 255) { const e = vol.labels; if (e[i - 1] !== 255 || e[i + 1] !== 255 || e[i - NX] !== 255 || e[i + NX] !== 255 || e[i + NX * 229] !== 255 || e[i - NX * 229] !== 255) mix([255, 92, 110], 0.85); }
    d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
  }
  const quizHidden = () => mode === "test" && quiz.q && !quiz.done && quiz.q.kind === "scanFind";
  function fit(k) {
    const c = $("blPanes").querySelector(`[data-p="${k}"] canvas`), P = planes[k], W = c.clientWidth, H = c.clientHeight, [z, px, py] = zoom[k], s = Math.min(W / P.w, H / P.h) * z;
    return { c, P, W, H, s, x: (W - P.w * s) / 2 + px, y: (H - P.h * s) / 2 + py };
  }
  function drawPane(k) {
    if (!vol) return;
    const { c, P, W, H, s, x, y } = fit(k), r = Math.min(2, devicePixelRatio);
    if (!W || !H) return;
    if (c.width !== Math.round(W * r) || c.height !== Math.round(H * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); }
    let b = buffers[k];
    if (!b) { const e = document.createElement("canvas"); e.width = P.w; e.height = P.h; b = buffers[k] = { e, x: e.getContext("2d"), im: new ImageData(P.w, P.h) }; }
    const at = cursor[P.axis];
    slice(k, at, b.im.data, (i, n, d) => voxel(i, n * 4, d));
    b.x.putImageData(b.im, 0, 0);
    const g = c.getContext("2d");
    g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = "high"; g.drawImage(b.e, x, y, P.w * s, P.h * s);
    const [u, v] = P.to(cursor), cx = x + (u + 0.5) * s, cy = y + (v + 0.5) * s;
    if (!hideCross()) {
      g.strokeStyle = "#77e6c4a8"; g.lineWidth = 1; g.beginPath();
      g.moveTo(0, cy); g.lineTo(cx - 9, cy); g.moveTo(cx + 9, cy); g.lineTo(W, cy); g.moveTo(cx, 0); g.lineTo(cx, cy - 9); g.moveTo(cx, cy + 9); g.lineTo(cx, H); g.stroke();
    }
    for (const m of mode === "patients" ? pt.marks : mode === "test" && quiz.click ? [quiz.click] : []) {
      const q = toVox(m.at), off = Math.abs(q[P.axis] - at);
      if (off > 5) continue;
      const [a, e] = P.to(q);
      g.strokeStyle = m.ok == null ? "#ffbe5c" : m.ok ? "#68efc3" : "#ff6b6b"; g.globalAlpha = 1 - off / 8; g.lineWidth = 2; g.beginPath(); g.arc(x + (a + 0.5) * s, y + (e + 0.5) * s, 9, 0, 7); g.stroke(); g.globalAlpha = 1;
    }
    g.font = "600 12px Inter, sans-serif"; g.fillStyle = "#c9ced3"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(P.ends[0], 12, H / 2); g.fillText(P.ends[1], W - 26, H / 2); g.fillText(P.ends[2], W / 2, 14); g.fillText(P.ends[3], W / 2, H - 12);
    $("blS-" + k).value = at; $("blPos-" + k).textContent = (at - [96, 132, 78][P.axis]) + " mm";
    if (mode === "patients" && !pt.done && pt.p) { pt.seen[k].add(at); }
  }
  const hideCross = () => quizHidden();
  function drawAll() {
    if (!vol || !S) return;
    for (const k of Object.keys(planes)) drawPane(k);
    S.st.cursor = toMM(cursor);
    S.paintSheet((i, o, d) => voxel(i, o, d, true));
  }
  function setCursor(v) {
    cursor = v.map((x, a) => Math.max(0, Math.min(dims[a] - 1, Math.round(x))));
    S.st.cursor = toMM(cursor);
    if (S.st.cut) S.apply(); else { const m = toMM(cursor); S.cross.position?.set(m[0], m[2], -m[1]); S.touch(); }
    drawAll(); where(); coverage();
  }
  function where() {
    const m = toMM(cursor), L = vol.labels[index(cursor)], hide = mode === "test" && quiz.q && !quiz.done;
    const id = L & 127;
    $("blWhere").textContent = hide ? "Region names are hidden during a question" : L === 255 ? (reveal() ? "Tumour" : "Abnormal or unlabelled tissue") : !L ? "Outside the brain" : L & 128 ? (right(id) === 11 || right(id) === 39 ? nameOf(baseId(id)) : "White matter or unlabelled tissue near the " + low(nameOf(baseId(id)))) : nameOf(baseId(id));
    $("blMM").textContent = `x ${m[0]}  y ${m[1]}  z ${m[2]} mm`;
  }
  const low = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);
  function bindPane(k) {
    const c = $("blPanes").querySelector(`[data-p="${k}"] canvas`), P = planes[k];
    let drag = null;
    const at = (e) => { const r = c.getBoundingClientRect(), f = fit(k); return P.at(Math.max(0, Math.min(P.w - 1, Math.floor((e.clientX - r.left - f.x) / f.s))), Math.max(0, Math.min(P.h - 1, Math.floor((e.clientY - r.top - f.y) / f.s))), cursor[P.axis]); };
    c.onpointerdown = (e) => {
      if (!S) return;
      active = k; c.setPointerCapture(e.pointerId);
      if (e.button === 2 || e.shiftKey) drag = { wl: [e.clientX, e.clientY, win, lev] };
      else if (e.button === 1 || e.altKey) drag = { pan: [e.clientX, e.clientY, ...zoom[k]] };
      else if (!e.button) { drag = { move: true }; const p = at(e); if (quizHidden()) { scanAnswer(p); drag = null; } else setCursor(p); }
    };
    c.onpointermove = (e) => {
      if (!drag) return;
      if (drag.move) setCursor(at(e));
      else if (drag.wl) { win = Math.max(30, Math.min(400, drag.wl[2] + (e.clientX - drag.wl[0]))); lev = Math.max(10, Math.min(245, drag.wl[3] + (e.clientY - drag.wl[1]) * 0.6)); syncWL(); drawAll(); }
      else { zoom[k] = [drag.pan[2], drag.pan[3] + e.clientX - drag.pan[0], drag.pan[4] + e.clientY - drag.pan[1]]; drawPane(k); }
    };
    c.onpointerup = c.onpointercancel = () => (drag = null);
    c.oncontextmenu = (e) => e.preventDefault();
    c.ondblclick = () => { zoom[k] = [1, 0, 0]; drawPane(k); };
    let acc = 0;
    c.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (!S) return;
      active = k;
      if (e.ctrlKey || e.metaKey) {
        const r = c.getBoundingClientRect(), mx = e.clientX - r.left - r.width / 2, my = e.clientY - r.top - r.height / 2, [z, x, y] = zoom[k], n = Math.max(1, Math.min(8, z * Math.exp(-e.deltaY * 0.01)));
        zoom[k] = n === 1 ? [1, 0, 0] : [n, mx - ((mx - x) * n) / z, my - ((my - y) * n) / z];
        return drawPane(k);
      }
      acc += e.deltaY;
      const t = e.deltaMode ? 1 : 18;
      if (Math.abs(acc) >= t) { const p = [...cursor]; p[P.axis] -= Math.sign(acc) * Math.max(1, Math.min(4, Math.floor(Math.abs(acc) / t))); acc = 0; setCursor(p); }
    }, { passive: false });
    $("blS-" + k).oninput = (e) => { active = k; const p = [...cursor]; p[P.axis] = +e.target.value; S && setCursor(p); };
  }

  /* ---------- toolbar ---------- */
  function renderBar() {
    const st = S.st, seqs = mode === "patients" ? sequences : sequences.filter((s) => s[0] !== "t1c");
    if (!seqs.some((s) => s[0] === seq)) seq = "t1";
    const sel = (id, title, list, v) => `<label class="blSel">${title}<select id="${id}">${list.map(([k, t]) => `<option value="${k}" ${k === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
    const rng = (id, title, v, min, max) => `<label class="blRng">${title}<input type="range" id="${id}" min="${min}" max="${max}" value="${v}"></label>`;
    $("blBar").innerHTML = `<div class="blRow"><b>3D</b>
        ${rng("blX", "See through", st.xray * 100, 0, 100)}${rng("blE", "Pull apart", st.explode * 100, 0, 100)}
        ${sel("blHemi", "Show", [["both", "Both halves"], ["L", "Left half"], ["R", "Right half"]], st.hemi || "both")}
        ${sel("blCut", "Cut", [["", "None"], ["axial", "Axial"], ["coronal", "Coronal"], ["sagittal", "Sagittal"]], st.cut || "")}
        <button id="blFlip" class="outline sm" ${st.cut ? "" : "hidden"}>Flip</button>
        ${mode === "test" ? "" : sel("blColour", "Colour", [["natural", "Natural"], ["lobes", "Lobes"], ["regions", "Regions"], ["arteries", "Blood supply"], ["mastery", "My test results"]], st.colour)}</div>
      <div class="blRow"><b>MRI</b><div class="seg" id="blSeq">${seqs.map(([k, t]) => `<button data-s="${k}" aria-pressed="${seq === k}">${t}</button>`).join("")}</div>
        ${rng("blW", "Contrast", 430 - win, 30, 400)}${rng("blL", "Brightness", 255 - lev, 10, 245)}
        ${mode === "test" ? "" : `<button id="blOver" class="outline sm" aria-pressed="${overlay}">Region colours</button>`}
        ${mode === "patients" ? `<button id="blAsym" class="outline sm" aria-pressed="${asym}" title="Marks places where left and right differ">Asymmetry</button>` : ""}
        <button id="blReset" class="icon" title="Reset views" aria-label="Reset views">${icon(I.RotateCcw, 16)}</button></div>`;
    const on = (id, f, ev = "onchange") => { if ($(id)) $(id)[ev] = (e) => f(e.target.value, e); };
    on("blX", (v) => { st.xray = v / 100; S.apply(); }, "oninput");
    on("blE", (v) => { st.explode = v / 100; S.apply(); }, "oninput");
    on("blHemi", (v) => { st.hemi = v; S.apply(); });
    on("blCut", (v) => { st.cut = v || null; if (v) { st.explode = 0; st.isolate = null; } S.apply(); drawAll(); renderBar(); });
    on("blFlip", () => { st.flip = !st.flip; S.apply(); }, "onclick");
    on("blColour", (v) => { st.colour = v; S.apply(); renderRight(); });
    on("blSeq", (_, e) => { const b = e.target.closest("button"); if (b) { setSeq(b.dataset.s); } }, "onclick");
    on("blW", (v) => { win = 430 - v; drawAll(); }, "oninput");
    on("blL", (v) => { lev = 255 - v; drawAll(); }, "oninput");
    on("blOver", () => { overlay = !overlay; drawAll(); renderBar(); }, "onclick");
    on("blAsym", () => { asym = !asym; if (asym && pt.p && !pt.done && !pt.usedAsym) { pt.usedAsym = true; toast("Asymmetry tool used: 5 points off this case."); } drawAll(); renderBar(); }, "onclick");
    on("blReset", () => { resetView(); }, "onclick");
  }
  function setSeq(s) { seq = s; if (mode === "patients" && !pt.done) pt.seqs.add(s); drawAll(); renderBar(); coverage(); }
  function syncWL() { if ($("blW")) { $("blW").value = 430 - win; $("blL").value = 255 - lev; } }
  function resetView() {
    Object.assign(S.st, { focus: false, xray: 0, explode: 0, cut: null, flip: false, hemi: "both", isolate: null, colour: "natural" });
    S.st.hidden.clear(); Object.assign(S.st.layers, { cortex: true, hind: true, deep: true, csf: true, white: false, head: false });
    win = 230; lev = 115; overlay = asym = false;
    for (const k in zoom) zoom[k] = [1, 0, 0];
    S.apply(); S.view("oblique"); renderBar(); drawAll(); if (mode === "explore") { renderSide(); renderRight(); }
  }

  /* ---------- 3D callbacks ---------- */
  function onPick(hit) {
    if (!S) return;
    if (mode === "test") { if (hit?.id && quiz.q && !quiz.done && quiz.q.kind === "click") answer(hit.id, hit); return; }
    if (!hit) { if (mode === "explore") select(0); return; }
    setCursor(toVox(hit.mm));
    if (hit.id && mode === "explore") select(baseId(hit.id), false);
  }
  function onHover(hit, e) {
    const t = $("blTip");
    if (!t) return;
    const hide = !hit?.id || (mode === "test" && quiz.q && !quiz.done);
    t.hidden = hide;
    if (hide) return;
    const r = $("bl3d").getBoundingClientRect();
    t.textContent = nameOf(baseId(hit.id));
    t.style.transform = `translate(${Math.min(r.width - 190, e.clientX - r.left + 14)}px,${e.clientY - r.top + 14}px)`;
  }
  const idsOf = (id) => (single.has(id) && id !== 103 ? [id, id + 51] : [id]);
  function select(id, move = true) {
    selected = id;
    S.st.selected = new Set(id ? idsOf(id) : []);
    S.st.isolate = null; S.st.focus = !!id && inner(id);
    if (id) {
      open.add(regions[right(id)][1]);
      if (move) { const c = [...toVox(centres[id].slice(0, 3))]; setCursor(c); S.aim(id); if (inner(id) && S.st.xray < 0.6) S.st.xray = 0.85; }
    }
    S.apply(); drawAll(); renderBar(); renderSide(); renderRight();
  }

  /* ---------- Explore ---------- */
  function renderSide() {
    const el = $("blSide");
    if (mode === "explore") {
      const layers = [["cortex", "Cerebral cortex"], ["hind", "Cerebellum and brainstem"], ["deep", "Deep structures"], ["csf", "Ventricles"], ["white", "White matter"], ["head", "Head outline"]];
      const had = $("blSearch") === document.activeElement;
      el.innerHTML = `<label class="blSearch">${icon(I.Search, 15)}<input id="blSearch" type="search" placeholder="Find a structure" aria-label="Find a structure" value="${esc(query)}"></label>
        <div class="eyebrow">Layers</div><div class="blLayers">${layers.map(([k, t]) => `<label><input type="checkbox" data-l="${k}" ${S.st.layers[k] ? "checked" : ""}>${t}</label>`).join("")}</div>
        <div class="eyebrow">Structures</div><div id="blTree"></div>`;
      tree();
      $("blSearch").oninput = (e) => { query = e.target.value; tree(); };
      if (had) { $("blSearch").focus(); $("blSearch").setSelectionRange(query.length, query.length); }
      el.querySelector(".blLayers").onchange = (e) => { const k = e.target.dataset.l; S.st.layers[k] = e.target.checked; S.apply(); };
      $("blTree").onclick = (e) => {
        const g = e.target.closest("[data-g]"), b = e.target.closest("[data-id]");
        if (g) { open.has(g.dataset.g) ? open.delete(g.dataset.g) : open.add(g.dataset.g); tree(); }
        if (b) select(+b.dataset.id);
      };
    } else if (mode === "patients") {
      el.innerHTML = `<p class="hint">Twelve virtual patients. Tumours are simulated inside a real average brain, so the exact answer is known.</p>
        <div class="blList">${patients.map((p, i) => { const c = store.cases[p.id]; return `<button data-i="${i}" aria-pressed="${pt.p === p}"><span><b>Patient ${i + 1}</b><small>${esc(p.who)}</small></span><span class="mono">${c ? c.best : "–"}</span></button>`; }).join("")}</div>
        <div class="blReal"><b>Ready for real scans?</b><p class="hint">Outline tumours on real MRI slices, then compare with the expert and the QTG model.</p><button class="outline wide" id="blReal">${label(I.ArrowRight, "Open Practice")}</button></div>`;
      el.querySelector(".blList").onclick = (e) => { const b = e.target.closest("button"); if (b) openPatient(+b.dataset.i); };
      $("blReal").onclick = goPractice;
    } else {
      const total = Object.values(store.stats).reduce((a, s) => [a[0] + s.n, a[1] + s.ok], [0, 0]);
      el.innerHTML = `<div class="eyebrow">Level</div><div class="blList">${levels.map(([t, d], i) => { const r = store.log.filter((x) => x.kind === "test" && x.level === t), k = r.length ? Math.round((100 * r.filter((x) => x.correct).length) / r.length) + "%" : "–"; return `<button data-i="${i}" aria-pressed="${quiz.level === i}"><span><b>${i + 1}. ${t}</b><small>${d}</small></span><span class="mono">${k}</span></button>`; }).join("")}</div>
        <div class="eyebrow">Overall</div><div class="scoreRow"><div><small>Answered</small><span class="mono">${total[0]}</span></div><div><small>Correct</small><span class="mono">${total[0] ? Math.round((100 * total[1]) / total[0]) + "%" : "–"}</span></div></div>
        <p class="hint">Structures you miss come up more often. See them on the 3D brain in Explore with Colour set to My test results.</p>
        ${total[0] || Object.keys(store.cases).length ? `<button class="outline wide" id="blClear">${label(I.Trash2, "Clear results")}</button>` : ""}`;
      el.querySelector(".blList").onclick = (e) => { const b = e.target.closest("button"); if (b) { quiz.level = +b.dataset.i; startQuiz(); } };
      if ($("blClear")) $("blClear").onclick = () => twice($("blClear"), "Click again to clear", () => { store = { stats: {}, log: [], cases: {} }; persist(); renderSide(); });
    }
  }
  function tree() {
    const q = query.trim().toLowerCase();
    $("blTree").innerHTML = Object.entries(groups).map(([g, [t, c]]) => {
      const rows = Object.entries(regions).filter(([, r]) => r[1] === g && (!q || (r[0] + " " + r[4] + " " + r[5]).toLowerCase().includes(q)));
      if (!rows.length) return "";
      const o = q || open.has(g);
      return `<button class="blGroup" data-g="${g}" aria-expanded="${!!o}">${icon(o ? I.ChevronDown : I.ChevronRight, 14)}<i style="background:${c}"></i>${t}<small>${rows.length}</small></button>` +
        (o ? rows.map(([r, v]) => (single.has(+r) ? `<div class="blItem ${selected === +r ? "on" : ""}"><button data-id="${r}">${v[0]}</button></div>` : `<div class="blItem ${right(selected) === +r ? "on" : ""}"><button data-id="${selected > 51 ? +r + 51 : r}">${v[0]}</button><span><button data-id="${+r + 51}" aria-label="Left ${v[0]}" class="${selected === +r + 51 ? "on" : ""}">L</button><button data-id="${r}" aria-label="Right ${v[0]}" class="${selected === +r ? "on" : ""}">R</button></span></div>`)).join("") : "");
    }).join("") || `<p class="hint">Nothing matches “${esc(query)}”.</p>`;
  }
  // On small screens the active case, question or structure comes before the list.
  const busy = () => document.querySelector(".bl").classList.toggle("busy", mode === "patients" ? !!pt.p : mode === "test" ? !!quiz.q || !!quiz.over : !!selected);
  function renderRight() {
    const el = $("blRight"); busy();
    if (mode === "patients") return renderPatient();
    if (mode === "test") return renderQuiz();
    const keys = S.st.colour === "arteries" ? Object.entries(arteryNames).map(([k, t]) => [arteries[k], t]) : S.st.colour === "lobes" ? Object.values(groups).map(([t, c]) => [c, t]) : S.st.colour === "mastery" ? [["#e4585b", "Mostly missed"], ["#ffcf5e", "Mixed"], ["#4fdc9f", "Mostly correct"], ["#4a5056", "Not tested yet"]] : null;
    const key = keys ? `<section><div class="eyebrow">Colour key</div><div class="blKey">${keys.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join("")}</div>${S.st.colour === "arteries" ? `<p class="hint">Each region is coloured by its main supply. Real territories vary and cross region borders.</p>` : ""}</section>` : "";
    if (!selected) {
      el.innerHTML = `<section><h2>Explore the brain</h2><p class="blText">Click any part of the 3D brain or pick it from the list. The three MRI views move to the same point.</p></section>
        <section><div class="eyebrow">Guided looks</div><div class="blTours">${tours.map((t, i) => `<button class="outline" data-t="${i}"><b>${t[0]}</b><small>${t[1]}</small></button>`).join("")}</div></section>${key}
        <section><div class="eyebrow">Controls</div><dl class="blHelp"><dt>3D</dt><dd>Drag to turn, scroll to zoom, right-drag to move</dd><dt>MRI</dt><dd>Click to move the crosshair, scroll to change slice</dd><dt>Shift + drag</dt><dd>MRI brightness and contrast</dd><dt>Ctrl + scroll</dt><dd>Zoom the MRI. Double-click to reset</dd></dl></section>`;
      el.querySelector(".blTours").onclick = (e) => { const b = e.target.closest("button"); if (b) tours[+b.dataset.t][2](); };
      return;
    }
    const r = regions[right(selected)], m = mastery(right(selected)), off = S.st.hidden.has(idsOf(selected)[0]);
    el.innerHTML = `<section><div class="eyebrow" style="color:${groups[r[1]][1]}">${groups[r[1]][0]}</div><h2>${nameOf(selected)}</h2></section>
      <section><h3>What it does</h3><p class="blText">${r[4]}</p></section>
      <section><h3>${r[1] === "csf" ? "On a scan" : "If it is damaged"}</h3><p class="blText">${r[5]}</p></section>
      ${r[1] === "csf" ? "" : `<section><h3>Blood supply</h3><p class="blText"><i class="blDot" style="background:${arteries[r[2]]}"></i>${r[3]}</p></section>`}
      <section class="blActs"><button class="outline" id="blIso">${label(I.Focus, S.st.isolate ? "Show all" : "Show alone")}</button><button class="outline" id="blHide">${label(off ? I.Eye : I.EyeOff, off ? "Show" : "Hide")}</button></section>
      ${m == null ? "" : `<section><p class="hint">Your test score here: ${Math.round(m * 100)}% of ${store.stats[right(selected)].n}</p></section>`}${key}`;
    $("blIso").onclick = () => { S.st.isolate = S.st.isolate ? null : new Set(idsOf(selected)); S.apply(); renderRight(); };
    $("blHide").onclick = () => { const i = idsOf(selected); if (off) i.forEach((x) => S.st.hidden.delete(x)); else { i.forEach((x) => S.st.hidden.add(x)); selected = 0; S.st.selected = new Set(); S.st.isolate = null; } S.apply(); drawAll(); renderSide(); renderRight(); };
  }
  const look = (o, v) => { resetSilent(); Object.assign(S.st, o); S.apply(); S.view(v); renderBar(); renderSide(); renderRight(); drawAll(); };
  const resetSilent = () => { Object.assign(S.st, { focus: false, xray: 0, explode: 0, cut: null, flip: false, hemi: "both", isolate: null, colour: "natural" }); S.st.hidden.clear(); S.st.selected = new Set(); selected = 0; S.st.layers = { cortex: true, hind: true, deep: true, csf: true, white: false, head: false }; };
  const tours = [
    ["The lobes", "Surface anatomy in colour", () => look({ colour: "lobes" }, "left")],
    ["Midline cut", "See the MRI on the cut face", () => { cursor = [97, 120, 96]; S.st.cursor = toMM(cursor); look({ cut: "sagittal", flip: false }, "right"); setCursor(cursor); }],
    ["Deep structures", "Basal ganglia, thalamus, hippocampus", () => look({ xray: 0.92, colour: "regions" }, "oblique")],
    ["Ventricles", "Where the fluid sits", () => { look({ xray: 0.95 }, "left"); S.st.layers.deep = false; S.apply(); renderSide(); }],
    ["Arteries", "Which vessel supplies what", () => look({ colour: "arteries" }, "left")],
    ["Pulled apart", "Every region separated", () => look({ explode: 0.6, colour: "lobes" }, "oblique")],
  ];

  /* ---------- Patients ---------- */
  const fresh = () => ({ p: null, i: -1, marks: [], done: null, hints: 0, usedAsym: false, seqs: new Set(["t1"]), seen: { axial: new Set(), coronal: new Set(), sagittal: new Set() }, checks: new Set(), dx: null, site: null, order: [], t: 0 });
  let pt = fresh();
  const reveal = () => mode === "patients" && !!pt.done && !!pt.p?.blobs.length;
  function openPatient(i) {
    const p = patients[i];
    pt = fresh(); pt.p = p; pt.i = i; pt.order = shuffle(p.ask[1]); pt.t = performance.now();
    vol = buildPatient(base, depth, p);
    seq = "t1"; asym = overlay = false; win = 230; lev = 115;
    for (const k in zoom) zoom[k] = [1, 0, 0];
    S.setLesion(null); S.setMarks([]);
    resetSilent(); S.st.layers.head = false; S.apply(); S.view("oblique");
    if (main === "3d") setMain("axial");
    setCursor([96, 132, 96]);
    renderBar(); renderSide(); renderPatient();
    $("blRight").scrollTop = 0;
  }
  function coverage() {
    const el = $("blCover");
    if (!el || !pt.p) return;
    const range = { axial: [12, 150], coronal: [30, 200], sagittal: [26, 166] };
    el.innerHTML = Object.entries(range).map(([k, [a, b]]) => { let n = 0; for (const s of pt.seen[k]) for (let d = -2; d <= 2; d++) if (s + d >= a && s + d <= b) pt.cover = (pt.cover ||= {}), ((pt.cover[k] ||= new Set()).add(s + d)); n = pt.cover?.[k]?.size || 0; return `<div class="bar"><span>${planes[k].name}</span><div class="track"><i style="width:${(100 * n) / (b - a + 1)}%"></i></div><span class="mono">${Math.round((100 * n) / (b - a + 1))}%</span></div>`; }).join("");
  }
  function addMark() {
    if (!pt.p || pt.done) return;
    if (pt.marks.length >= 5) return toast("You can place up to five marks.");
    pt.marks.push({ at: toMM(cursor) }); S.setMarks(pt.marks); drawAll(); renderPatient();
  }
  function renderPatient() {
    const el = $("blRight"), p = pt.p; busy();
    if (!p) { el.innerHTML = `<section><h2>Read a scan</h2><p class="blText">Choose a patient. Read the story, search the scan, mark what you find and commit to a diagnosis. You see the tumour only after you submit.</p></section><section><h3>A full search, every time</h3><ol class="blSteps">${searchPattern.map(([t, d]) => `<li><b>${t}.</b> ${d}</li>`).join("")}</ol></section>`; return; }
    const keep = el.scrollTop;
    if (pt.done) return renderResult();
    el.innerHTML = `<section><div class="eyebrow">Patient ${pt.i + 1} · ${esc(p.who)}</div><p class="blStory">${esc(p.story)}</p></section>
      <section><h3>1. Search the scan</h3><div class="blChecks">${searchPattern.map(([t, d], i) => `<label title="${esc(d)}"><input type="checkbox" data-c="${i}" ${pt.checks.has(i) ? "checked" : ""}><span><b>${t}</b><small>${d}</small></span></label>`).join("")}</div>
        <div class="hint">Slices you have looked at</div><div class="bars" id="blCover"></div></section>
      <section><h3>2. Mark each lesion</h3><p class="hint">Put the crosshair on the middle of the lesion, then add a mark. Leave this empty if the scan is normal.</p>
        <button class="outline wide" id="blMark">${label(I.Plus, "Mark at crosshair (M)")}</button>
        ${pt.marks.map((m, i) => `<div class="blMk"><button data-go="${i}">Mark ${i + 1}<small class="mono">${m.at.join(", ")}</small></button><button class="icon" data-del="${i}" aria-label="Remove mark ${i + 1}">${icon(I.X, 14)}</button></div>`).join("")}</section>
      <section><h3>3. Your diagnosis</h3><div class="blOpts" id="blDx">${Object.entries(tumours).map(([k, v]) => `<button class="outline" data-k="${k}" aria-pressed="${pt.dx === k}">${v[0]}</button>`).join("")}</div></section>
      <section><h3>4. ${p.ask[0]}</h3><div class="blOpts" id="blSite">${pt.order.map((t, i) => `<button class="outline" data-k="${i}" aria-pressed="${pt.site === t}">${t}</button>`).join("")}</div></section>
      <section>${p.hints.slice(0, pt.hints).map((t) => `<p class="blHint">${t}</p>`).join("")}${pt.hints < p.hints.length ? `<button class="outline wide" id="blHintB">${label(I.Info, "Show a hint (−10 points)")}</button>` : ""}<button class="primary wide" id="blSubmit">${label(I.Check, "Submit reading")}</button></section>`;
    el.scrollTop = keep; coverage();
    el.querySelector(".blChecks").onchange = (e) => { const i = +e.target.dataset.c; e.target.checked ? pt.checks.add(i) : pt.checks.delete(i); };
    $("blMark").onclick = addMark;
    el.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { pt.marks.splice(+b.dataset.del, 1); S.setMarks(pt.marks); drawAll(); renderPatient(); }));
    el.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => setCursor(toVox(pt.marks[+b.dataset.go].at))));
    const press = (id, set) => ($(id).onclick = (e) => { const b = e.target.closest("button"); if (b) { set(b.dataset.k); [...$(id).children].forEach((x) => (x.ariaPressed = String(x === b))); } });
    press("blDx", (k) => (pt.dx = k)); press("blSite", (k) => (pt.site = pt.order[+k]));
    if ($("blHintB")) $("blHintB").onclick = () => { pt.hints++; renderPatient(); };
    $("blSubmit").onclick = submitPatient;
  }
  function submitPatient() {
    const p = pt.p;
    if (!pt.dx) return toast("Choose a diagnosis first.");
    if (!pt.site) return toast("Answer question 4 first.");
    if (pt.dx !== "none" && !pt.marks.length) return toast("Mark the lesion, or choose No tumour.");
    const targets = p.type === "metastases" ? p.blobs : p.blobs.length ? [null] : [], hit = new Set();
    for (const m of pt.marks) {
      m.ok = false;
      targets.forEach((b, i) => {
        const d = b ? Math.hypot(m.at[0] - b[0], m.at[1] - b[1], m.at[2] - b[2]) - b[3] : lesionDistance(p, ...m.at);
        if (d < 3) { m.ok = true; hit.add(i); }
      });
    }
    const wrong = pt.marks.filter((m) => !m.ok).length;
    const find = targets.length ? (50 * hit.size) / targets.length : pt.marks.length ? 0 : 50;
    const dx = pt.dx === p.type ? 30 : 0, site = pt.site === p.ask[1][0] ? 20 : 0, cost = pt.hints * 10 + (pt.usedAsym ? 5 : 0) + wrong * 5;
    const total = Math.max(0, Math.round(find + dx + site - cost)), secs = Math.round((performance.now() - pt.t) / 1000);
    pt.done = { find, dx, site, cost, total, hit: hit.size, n: targets.length, wrong, secs };
    const old = store.cases[p.id];
    store.cases[p.id] = { best: Math.max(total, old?.best ?? 0), n: (old?.n || 0) + 1 };
    store.log.push({ kind: "patient", level: "", item: "Patient " + (pt.i + 1), question: p.ask[0], answer: tumours[pt.dx][0], expected: tumours[p.type][0], correct: pt.dx === p.type, score: total, found: `${hit.size}/${targets.length}`, hints: pt.hints, seconds: secs, time: new Date().toISOString() });
    persist();
    asym = false;
    S.setMarks(pt.marks); showTruth();
    renderBar(); renderSide(); renderResult(); $("blRight").scrollTop = 0;
  }
  function showTruth() {
    const p = pt.p;
    S.setLesion(p, true);
    Object.assign(S.st, { xray: p.blobs.length ? 0.9 : 0, cut: null, explode: 0, hemi: "both" }); S.st.layers.head = false; S.apply();
    if (p.blobs.length) { seq = p.type === "lowgrade" ? "flair" : "t1c"; setMain("3d"); const b = p.nodule && p.blobs[0] ? p.blobs[0] : p.blobs[0]; setCursor(toVox(b.slice(0, 3))); S.view(b[0] < -20 ? "left" : b[0] > 20 ? "right" : "oblique"); } else drawAll();
  }
  function renderResult() {
    const el = $("blRight"), p = pt.p, r = pt.done, T = tumours[p.type], ok = pt.dx === p.type;
    const row = (good, t) => `<p class="${good ? "good" : "bad"}">${icon(good ? I.Check : I.X, 15)}<span>${t}</span></p>`;
    el.innerHTML = `<section><div class="eyebrow">Patient ${pt.i + 1} · Result</div><div class="blScore"><span class="mono">${r.total}</span><small>out of 100</small></div></section>
      <section class="blRes">${row(r.n ? r.hit === r.n : !r.wrong, r.n ? (r.hit === r.n ? (r.n > 1 ? `You found all ${r.n} lesions.` : "You found the lesion.") : `You found ${r.hit} of ${r.n} lesion${r.n > 1 ? "s" : ""}.`) : r.wrong ? "This scan is normal, so every mark was a false alarm." : "You correctly left a normal scan unmarked.")}
        ${r.n && r.wrong ? row(false, `${r.wrong} mark${r.wrong > 1 ? "s were" : " was"} outside the tumour.`) : ""}
        ${row(ok, ok ? `Correct: ${T[0]}.` : `You chose ${tumours[pt.dx][0]}. The answer is ${T[0]}.`)}${row(r.site > 0, p.ask[1][0] + (r.site ? "." : ` was the answer to question 4.`))}
        ${r.cost ? `<p class="hint">${r.cost} points taken off for hints, tools or wrong marks.</p>` : ""}</section>
      <section><h3>What to look for</h3><p class="blText">${T[1]}</p></section><section><h3>Why the patient had these signs</h3><p class="blText">${p.why}</p></section>
      ${p.blobs.length ? `<section><h3>Compare sequences at the lesion</h3><div class="blStrip" id="blStrip">${sequences.map(([k, t]) => `<button data-s="${k}"><canvas width="90" height="90"></canvas><small>${t}</small></button>`).join("")}</div>${p.blobs.length > 1 && p.type === "metastases" ? `<div class="blActs">${p.blobs.map((b, i) => `<button class="outline sm" data-b="${i}">Lesion ${i + 1}</button>`).join("")}</div>` : ""}</section>` : ""}
      <section>${pt.checks.size < searchPattern.length ? `<p class="hint">You ticked ${pt.checks.size} of ${searchPattern.length} search steps. Finishing the full search is how second lesions are caught.</p>` : ""}
      <button class="primary wide" id="blNext">${label(I.ArrowRight, "Next patient")}</button><button class="outline wide" id="blAgain">${label(I.RotateCcw, "Read this one again")}</button></section>`;
    $("blNext").onclick = () => { let n = patients.findIndex((x) => !store.cases[x.id]); if (n < 0) n = patients.map((x, i) => [store.cases[x.id].best, i]).filter((x) => x[1] !== pt.i).sort((a, b) => a[0] - b[0])[0][1]; main = "3d"; openPatient(n); };
    $("blAgain").onclick = () => openPatient(pt.i);
    if ($("blStrip")) { strip(); $("blStrip").onclick = (e) => { const b = e.target.closest("button"); if (b) setSeq(b.dataset.s); }; }
    el.querySelectorAll("[data-b]").forEach((b) => (b.onclick = () => { setCursor(toVox(p.blobs[+b.dataset.b].slice(0, 3))); strip(); }));
  }
  function strip() {
    const P = planes.axial, [u, v] = P.to(cursor);
    $("blStrip").querySelectorAll("button").forEach((b) => {
      const V = vol[b.dataset.s], e = document.createElement("canvas"), im = new ImageData(P.w, P.h);
      e.width = P.w; e.height = P.h;
      slice("axial", cursor[2], im.data, (i, k, d) => { d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = tone(V[i]); d[k * 4 + 3] = 255; });
      e.getContext("2d").putImageData(im, 0, 0);
      b.querySelector("canvas").getContext("2d").drawImage(e, u - 42, v - 42, 84, 84, 0, 0, 90, 90);
    });
  }

  /* ---------- Test ---------- */
  let quiz = { level: 0, n: 0, q: null, done: null, right: 0, missed: [], used: new Set(), click: null };
  const ROUND = 10;
  const parts1 = ["frontal", "parietal", "temporal", "occipital", 11, 46];
  const partName = (k) => (typeof k === "string" ? groups[k][0] : k === 46 ? "Cerebellum" : regions[k][0]);
  const partIds = (k) => (typeof k === "string" ? Object.keys(regions).filter((r) => regions[r][1] === k).flatMap((r) => [+r, +r + 51]) : [k, k + 51]);
  function startQuiz() { quiz = { level: quiz.level, n: 0, q: null, done: null, right: 0, missed: [], used: new Set(), click: null }; vol = base; S.setLesion(null); S.setMarks([]); ask(); renderSide(); }
  function choose(pool) { // missed and unseen items are more likely
    const left = pool.filter((k) => !quiz.used.has(String(k))), list = left.length ? left : pool;
    const w = list.map((k) => 0.25 + (1 - (mastery(k) ?? 0.4)) ** 2 * 2); let t = Math.random() * w.reduce((a, b) => a + b, 0);
    const k = list[w.findIndex((x) => (t -= x) <= 0)] ?? list[0]; quiz.used.add(String(k)); return k;
  }
  function inside(id) { // a voxel well inside a structure
    const L = base.labels, want = new Set(idsOf(id)); let s = (Math.random() * N) | 0, fallback = null;
    const ok = (i) => want.has(L[i]);
    for (let t = 0, i = s; t < N; t++, i = (i + 7919) % N) if (ok(i)) { fallback ??= i; if (ok(i - 1) && ok(i + 1) && ok(i - NX) && ok(i + NX) && ok(i + NX * 229) && ok(i - NX * 229)) { fallback = i; break; } }
    return [fallback % NX, ((fallback / NX) | 0) % 229, (fallback / NX / 229) | 0];
  }
  function ask() {
    const lvl = quiz.level; quiz.done = null; quiz.click = null; quiz.n++; quiz.t = performance.now();
    resetSilent(); S.setMarks([]); overlay = asym = false; seq = "t1"; let q;
    const lately = quiz.n % 2;
    if (lvl === 0) {
      const k = choose(parts1), ids = partIds(k);
      if (lately) { q = { kind: "name", key: k, text: "Which part of the brain is highlighted?", answer: partName(k), options: shuffle([partName(k), ...shuffle(parts1.filter((x) => x !== k)).slice(0, 3).map(partName)]) }; S.st.selected = new Set(ids); }
      else q = { kind: "click", key: k, text: `Click the ${low(partName(k))} on the 3D brain.`, accept: ids, answer: partName(k), show: ids };
      q.why = typeof k === "number" ? regions[k][4] : { frontal: "It lies in front of the central sulcus and controls movement, speech output, planning and behaviour.", parietal: "It lies behind the central sulcus and handles touch, body position and spatial attention.", temporal: "It lies below the lateral sulcus and handles hearing, understanding speech, memory and object recognition.", occipital: "It is at the back of the brain and is devoted to vision." }[k];
      setMain("3d"); S.view(k === "occipital" ? "back" : "left");
    } else if (lvl === 3) {
      const i = choose(clinical.map((_, i) => "c" + i)), [text, accept, side, why] = clinical[+i.slice(1)], ids = accept.flatMap((r) => (r === 103 ? [103] : side === "L" ? [r + 51] : side === "R" ? [r] : [r, r + 51]));
      q = { kind: "click", key: i, text, accept: ids, answer: [...new Set(ids.map((x) => nameOf(baseId(x))))].join(" or "), show: ids, why };
      if (["deep"].includes(regions[accept[0]][1]) && accept[0] !== 17) S.st.xray = 0.9;
      setMain("3d"); S.view(side === "R" ? "right" : side === "L" ? "left" : accept[0] === 17 ? "below" : "oblique");
      q.tip = "Use Show to take away one half if the area is on the inner surface.";
    } else {
      const pool = Object.keys(regions).map(Number).filter((r) => (regions[r][6] === 2 || r === 41 || r === 11) && !(lvl === 2 && r === 17)), r = choose(pool), side = single.has(r) || Math.random() < 0.5 ? r : r + 51, info = regions[r], title = nameOf(side);
      const same = pool.filter((x) => x !== r && regions[x][1] === info[1]), other = pool.filter((x) => x !== r && regions[x][1] !== info[1]);
      const opts = shuffle([r, ...[...shuffle(same), ...shuffle(other)].slice(0, 3)]).map((x) => regions[x][0]);
      q = { key: r, answer: title, why: info[4], show: idsOf(side) };
      const deep = info[1] === "deep" || info[1] === "csf" || buried.has(r);
      if (lvl === 1) {
        if (lately || nameOnly.has(r)) { Object.assign(q, { kind: "name", text: "Which structure is highlighted?", options: opts, answer: info[0] }); S.st.selected = new Set(idsOf(side)); medialHelp(side); }
        else Object.assign(q, { kind: "click", text: `Click the ${low(title)} on the 3D brain.`, accept: idsOf(side), tip: deep ? "Turn the brain, or use Pull apart to separate the structures." : "Use Show to take away one half if it lies on the inner surface." });
        if (deep) { S.st.xray = 0.9; S.st.focus = q.kind === "name"; }
        setMain("3d"); if (q.kind === "name") S.aim(side); else S.view(side > 51 ? "left" : "right");
      } else if (lately) {
        Object.assign(q, { kind: "name", text: "Which structure is under the crosshair?", options: opts, answer: info[0] });
        const at = inside(side); setMain(shuffle(Object.keys(planes))[0]); setCursor(at);
      } else {
        const at = inside(side), k = shuffle(Object.keys(planes))[0];
        Object.assign(q, { kind: "scanFind", text: `Click the ${low(title)} on any MRI view.`, accept: idsOf(side), target: at, tip: "Scroll to change slice. The scan is shown as if you face the patient, so their right is on your left." });
        setMain(k); setCursor([at[0] + 6, at[1] + 5, at[2] - 4]);
      }
    }
    quiz.q = q; S.st.quiet = q.kind === "name"; S.apply(); renderBar(); drawAll(); where(); renderQuiz(); $("blRight").scrollTop = 0;
  }
  const medial = new Set([30, 8, 47, 33, 31, 16, 43, 12, 6, 15]);
  function medialHelp(id) { if (medial.has(right(id))) S.st.hemi = id > 51 ? "L" : "R"; }
  function scanAnswer(p) {
    const want = new Set(quiz.q.accept); let ok = false;
    for (let z = -2; z <= 2; z++) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (want.has(base.labels[index([p[0] + x, p[1] + y, p[2] + z].map((v, a) => Math.max(0, Math.min(dims[a] - 1, v))))])) ok = true;
    const L = base.labels[index(p)];
    quiz.click = { at: toMM(p), ok };
    grade(ok, !L ? "Outside the brain" : L & 128 ? "Tissue near the " + low(nameOf(baseId(L & 127))) : nameOf(baseId(L)), () => { if (!ok) setCursor(quiz.q.target); else setCursor(p); });
  }
  function answer(id) { grade(quiz.q.accept.includes(id), quiz.level === 0 ? partName(parts1.find((k) => partIds(k).includes(id)) ?? regions[right(id)][1]) : nameOf(baseId(id))); }
  function grade(ok, given, after) {
    const q = quiz.q, secs = Math.round((performance.now() - quiz.t) / 1000), s = (store.stats[q.key] ||= { n: 0, ok: 0 });
    s.n++; if (ok) { s.ok++; quiz.right++; } else quiz.missed.push([q.answer, q.why]);
    quiz.done = { ok, given };
    store.log.push({ kind: "test", level: levels[quiz.level][0], item: q.answer, question: q.text, answer: given, expected: q.answer, correct: ok, score: ok ? 1 : 0, found: "", hints: 0, seconds: secs, time: new Date().toISOString() });
    persist();
    if (q.show) { S.st.selected = new Set(q.show); if (q.kind === "click" && !ok) { const v = q.show[0]; if (quiz.level) { medialHelp(v); S.aim(v); } } if (inner(q.show[0])) { S.st.xray = 0.9; S.st.focus = true; } }
    S.st.quiet = false; S.apply(); after?.(); drawAll(); where(); renderBar(); renderSide(); renderQuiz();
  }
  function renderQuiz() {
    const el = $("blRight"), q = quiz.q, d = quiz.done; busy();
    if (quiz.over) {
      el.innerHTML = `<section><div class="eyebrow">${levels[quiz.level][0]} · Finished</div><div class="blScore"><span class="mono">${quiz.right}/${ROUND}</span><small>correct</small></div></section>
        <section><h3>${quiz.missed.length ? "Go over these" : "Nothing missed"}</h3>${quiz.missed.length ? quiz.missed.map(([a, w]) => `<p class="blText"><b>${a}.</b> ${w}</p>`).join("") : `<p class="blText">${quiz.level < 3 ? "Try the next level." : "Now read a patient scan."}</p>`}</section>
        <section><button class="primary wide" id="blGo">${label(I.RotateCcw, "Another round")}</button>${quiz.level < 3 ? `<button class="outline wide" id="blUp">${label(I.ArrowRight, "Next level: " + levels[quiz.level + 1][0])}</button>` : ""}</section>`;
      $("blGo").onclick = startQuiz; if ($("blUp")) $("blUp").onclick = () => { quiz.level++; startQuiz(); };
      return;
    }
    if (!q) { el.innerHTML = `<section><h2>Test yourself</h2><p class="blText">Ten questions a round. Answer on the 3D brain or the MRI, and see the explanation straight away.</p><button class="primary wide" id="blGo">${label(I.ArrowRight, "Start: " + levels[quiz.level][0])}</button></section>`; $("blGo").onclick = startQuiz; return; }
    el.innerHTML = `<section><div class="eyebrow">${levels[quiz.level][0]} · Question ${quiz.n} of ${ROUND}</div><div class="blProg"><i style="width:${((quiz.n - (d ? 0 : 1)) / ROUND) * 100}%"></i></div><p class="blStory">${q.text}</p>${q.tip && !d ? `<p class="hint">${q.tip}</p>` : ""}</section>
      ${q.options ? `<section class="blOpts" id="blAns">${q.options.map((o) => `<button class="outline ${d ? (o === q.answer ? "yes" : o === d.given ? "no" : "") : ""}" ${d ? "disabled" : ""}>${o}</button>`).join("")}</section>` : ""}
      ${d ? `<section class="blRes" role="status"><p class="${d.ok ? "good" : "bad"}">${icon(d.ok ? I.Check : I.X, 15)}<span>${d.ok ? "Correct." : `You chose: ${d.given}.`}</span></p><p class="blText"><b>${q.answer}.</b> ${q.why}</p><button class="primary wide" id="blGo">${label(I.ArrowRight, quiz.n >= ROUND ? "See result" : "Next question")}</button></section>` : q.options ? "" : `<section><button class="outline wide" id="blSkip">I don't know</button></section>`}`;
    if ($("blAns")) $("blAns").onclick = (e) => { const b = e.target.closest("button"); if (b && !quiz.done) grade(b.textContent === q.answer, b.textContent); };
    if ($("blSkip")) $("blSkip").onclick = () => grade(false, "No answer", q.target ? () => setCursor(q.target) : null);
    if ($("blGo")) { $("blGo").onclick = () => { if (quiz.n >= ROUND) { quiz.over = true; quiz.q = null; renderQuiz(); } else ask(); }; $("blGo").focus({ preventScroll: true }); }
  }

  function setMode(m) {
    if (m === mode) return;
    mode = m; S.st.quiet = false;
    S.setLesion(null); S.setMarks([]); resetSilent(); asym = overlay = false; seq = "t1"; vol = base;
    if (m === "patients") pt = fresh();
    if (m === "test") quiz = { level: quiz.level, n: 0, q: null, done: null, right: 0, missed: [], used: new Set(), click: null };
    setMain("3d"); S.apply(); S.view("oblique"); renderModes(); renderBar(); renderSide(); renderRight(); drawAll(); where();
    $("blRight").scrollTop = 0;
  }
  return {
    open() {
      if (loading) { requestAnimationFrame(drawAll); return loading; }
      shell(); renderModes(); setMain("3d");
      $("blRight").innerHTML = `<section><p class="blText" role="status">Building the brain…</p></section>`;
      return (loading = new Promise((r) => setTimeout(r, 30)).then(load).then(() => { renderBar(); renderSide(); renderRight(); S.apply(); setCursor(cursor); })
        .catch((e) => { console.error(e); $("blRight").innerHTML = `<section><h2>The Brain lab could not start</h2><p class="blText">Reload the page in a current version of Chrome, Edge, Safari or Firefox.</p></section>`; }));
    },
    key(e) {
      if (!S || e.target.matches("input,select,textarea") || e.metaKey || e.ctrlKey) return false;
      const a = planes[active].axis, go = (d) => { const p = [...cursor]; p[a] += d; setCursor(p); };
      if (e.key === "ArrowUp" || e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowDown" || e.key === "ArrowLeft") go(-1);
      else if (e.key.toLowerCase() === "m" && mode === "patients") addMark();
      else if (/^[1-4]$/.test(e.key) && mode === "patients") setSeq(sequences[+e.key - 1][0]);
      else return false;
      e.preventDefault(); return true;
    },
    exportCSV() {
      if (!store.log.length) return toast("Answer a question or read a patient first.");
      const c = Object.keys(store.log[0]);
      save(csv([c, ...store.log.map((r) => c.map((k) => r[k]))]), "text/csv", "qtg-brain-lab-results.csv");
    },
    debug: () => ({ S, vol, base, quiz, pt, setCursor, openPatient }),
  };
}
