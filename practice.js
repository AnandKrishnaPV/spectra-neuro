// Practice mode: attempt first, then compare with the expert annotation.
import pack from "./assets/practice.json";
import { infer } from "./engine.js";

const KEY = "qtg-practice-v1";
const colours = {
  hit: [104, 239, 195],
  miss: [255, 107, 107],
  extra: [255, 190, 92],
  ai: [188, 157, 255],
};

export function createPractice(h) {
  const { $, icon, label, esc, classes, planes, toast, twice, save, csv, slider, bindSlider, I } = h;
  let index = 0,
    phase = "attempt",
    tool = "brush",
    size = 10,
    choice = null,
    view = "mine",
    started = 0,
    data = null,
    result = null,
    undo = [],
    stroke = null,
    hover = null,
    loadSeq = 0;
  let log = [];
  try {
    log = JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    log = [];
  }
  const persist = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(log));
    } catch {}
  };

  async function load(i) {
    const key = ++loadSeq;
    index = (i + pack.length) % pack.length;
    const c = pack[index];
    phase = "attempt";
    choice = null;
    result = null;
    undo = [];
    view = "mine";
    const im = new Image();
    im.src = c.src;
    await im.decode();
    const w = im.naturalWidth,
      hgt = im.naturalHeight;
    const paint = document.createElement("canvas");
    paint.width = w;
    paint.height = hgt;
    let ref = new Uint8Array(w * hgt);
    if (c.mask) {
      const m = new Image();
      m.src = c.mask;
      await m.decode();
      const t = document.createElement("canvas");
      t.width = w;
      t.height = hgt;
      const tc = t.getContext("2d");
      tc.drawImage(m, 0, 0, w, hgt);
      const px = tc.getImageData(0, 0, w, hgt).data;
      for (let k = 0; k < ref.length; k++) ref[k] = px[k * 4] > 127 ? 1 : 0;
    }
    if (key !== loadSeq) return;
    data = { im, w, h: hgt, paint, ref, ai: null };
    started = performance.now();
    render();
  }

  function studentMask() {
    const { paint, w, h: hgt } = data;
    const px = paint.getContext("2d").getImageData(0, 0, w, hgt).data;
    const out = new Uint8Array(w * hgt);
    for (let k = 0; k < out.length; k++) out[k] = px[k * 4 + 3] > 40 ? 1 : 0;
    return out;
  }

  function aiMask() {
    if (data.ai) return data.ai;
    const { im, w, h: hgt } = data;
    const t = document.createElement("canvas");
    t.width = w;
    t.height = hgt;
    const tc = t.getContext("2d");
    tc.drawImage(im, 0, 0);
    const px = tc.getImageData(0, 0, w, hgt).data;
    const gray = new Uint8Array(w * hgt);
    for (let k = 0; k < gray.length; k++)
      gray[k] = Math.round((19595 * px[k * 4] + 38470 * px[k * 4 + 1] + 7471 * px[k * 4 + 2]) / 65536);
    const R = infer(gray, w, hgt);
    const top = R.probs.indexOf(Math.max(...R.probs));
    const mask = new Uint8Array(w * hgt);
    if (top !== 3)
      for (let y = 0; y < hgt; y++)
        for (let x = 0; x < w; x++)
          mask[y * w + x] = R.seg[Math.floor((y * 48) / hgt) * 48 + Math.floor((x * 48) / w)] >= 0.5 ? 1 : 0;
    data.ai = { mask, label: top, probs: R.probs };
    return data.ai;
  }

  function score(mask, ref) {
    let tp = 0,
      fp = 0,
      fn = 0;
    for (let k = 0; k < ref.length; k++) {
      if (mask[k] && ref[k]) tp++;
      else if (mask[k]) fp++;
      else if (ref[k]) fn++;
    }
    const empty = tp + fp + fn === 0;
    return {
      dice: empty ? 1 : (2 * tp) / (2 * tp + fp + fn),
      recall: tp + fn ? tp / (tp + fn) : null,
      precision: tp + fp ? tp / (tp + fp) : null,
      missed: tp + fn ? fn / (tp + fn) : 0,
      extra: tp + fp ? fp / (tp + fp) : 0,
      drawn: tp + fp,
    };
  }

  function submit() {
    if (choice == null) return toast("Choose a label first.");
    const c = pack[index];
    const mine = studentMask();
    if (choice !== 3 && !mine.some(Boolean))
      return toast("Outline the tumour, or choose No tumour.");
    const seconds = (performance.now() - started) / 1000;
    const ai = aiMask();
    const s = score(choice === 3 ? new Uint8Array(mine.length) : mine, data.ref);
    const a = score(ai.mask, data.ref);
    result = { mine: choice === 3 ? new Uint8Array(mine.length) : mine, s, a, ai, seconds };
    log.push({
      case: c.id,
      file: c.file,
      expert: classes[c.category],
      answer: classes[choice],
      labelCorrect: choice === c.category,
      dice: +s.dice.toFixed(4),
      recall: s.recall == null ? "" : +s.recall.toFixed(4),
      precision: s.precision == null ? "" : +s.precision.toFixed(4),
      seconds: +seconds.toFixed(1),
      aiLabel: classes[ai.label],
      aiCorrect: ai.label === c.category,
      aiDice: +a.dice.toFixed(4),
      time: new Date().toISOString(),
    });
    persist();
    phase = "review";
    view = "mine";
    render();
  }

  // Scoring used to choose the next case: Dice for tumour classes, label accuracy for no tumour.
  function classStats() {
    return classes.map((name, k) => {
      const rows = log.filter((r) => r.expert === name);
      const val = rows.length
        ? rows.reduce((t, r) => t + (k === 3 ? +r.labelCorrect : r.labelCorrect ? r.dice : 0), 0) / rows.length
        : null;
      return { name, n: rows.length, val };
    });
  }
  function suggestion() {
    const st = classStats();
    const done = new Set(log.map((r) => r.case));
    const order = [0, 1, 2, 3].sort((a, b) => (st[a].val ?? -1) - (st[b].val ?? -1));
    for (const k of order) {
      const i = pack.findIndex((c, j) => c.category === k && !done.has(c.id) && j !== index);
      if (i >= 0) return { i, k, why: st[k].val == null ? "a type you haven't tried yet" : `your weakest type so far (score ${st[k].val.toFixed(2)})` };
    }
    const worst = log.filter((r) => pack[index].id !== r.case).sort((a, b) => a.dice - b.dice)[0];
    if (worst) return { i: pack.findIndex((c) => c.id === worst.case), k: classes.indexOf(worst.expert), why: "your lowest score, to retry" };
    return { i: index + 1, k: pack[(index + 1) % pack.length].category, why: "the next case" };
  }

  function drawCanvas() {
    const cv = $("pCanvas");
    if (!cv || !data) return;
    const { im, w, h: hgt, paint, ref } = data;
    const S = 2;
    if (cv.width !== w * S) {
      cv.width = w * S;
      cv.height = hgt * S;
    }
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(im, 0, 0, cv.width, cv.height);
    if (phase === "attempt") {
      ctx.globalAlpha = 0.45;
      ctx.drawImage(tint(paint, [255, 190, 92]), 0, 0, cv.width, cv.height);
      ctx.globalAlpha = 1;
      if (hover) {
        ctx.strokeStyle = tool === "brush" ? "#ffbe5c" : "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(hover[0] * S, hover[1] * S, (size / 2) * S, 0, Math.PI * 2);
        ctx.stroke();
      }
      return;
    }
    const over = document.createElement("canvas");
    over.width = w;
    over.height = hgt;
    const oc = over.getContext("2d");
    const img = oc.createImageData(w, hgt);
    const mask = view === "mine" ? result.mine : view === "ai" ? result.ai.mask : null;
    for (let k = 0; k < ref.length; k++) {
      let col = null;
      if (mask) {
        if (mask[k] && ref[k]) col = colours.hit;
        else if (ref[k]) col = colours.miss;
        else if (mask[k]) col = colours.extra;
      } else if (ref[k]) col = colours.ai;
      if (col) {
        img.data.set(col, k * 4);
        img.data[k * 4 + 3] = 150;
      }
    }
    oc.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(over, 0, 0, cv.width, cv.height);
  }
  function tint(src, rgb) {
    const t = document.createElement("canvas");
    t.width = src.width;
    t.height = src.height;
    const c = t.getContext("2d");
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = "source-in";
    c.fillStyle = `rgb(${rgb})`;
    c.fillRect(0, 0, t.width, t.height);
    return t;
  }

  function pos(e) {
    const r = $("pCanvas").getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * data.w, ((e.clientY - r.top) / r.height) * data.h];
  }
  function paintTo(p) {
    const c = data.paint.getContext("2d");
    c.globalCompositeOperation = tool === "brush" ? "source-over" : "destination-out";
    c.strokeStyle = c.fillStyle = "#ffbe5c";
    c.lineCap = c.lineJoin = "round";
    c.lineWidth = size;
    c.beginPath();
    c.moveTo(stroke[0], stroke[1]);
    c.lineTo(p[0], p[1]);
    c.stroke();
    c.beginPath();
    c.arc(p[0], p[1], size / 2, 0, Math.PI * 2);
    c.fill();
    stroke = p;
  }
  function bindCanvas() {
    const cv = $("pCanvas");
    if (phase !== "attempt") return;
    cv.onpointerdown = (e) => {
      if (e.button) return;
      cv.setPointerCapture(e.pointerId);
      const ctx = data.paint.getContext("2d");
      undo.push(ctx.getImageData(0, 0, data.w, data.h));
      if (undo.length > 30) undo.shift();
      stroke = pos(e);
      paintTo(stroke);
      drawCanvas();
    };
    cv.onpointermove = (e) => {
      hover = pos(e);
      if (stroke) paintTo(hover);
      drawCanvas();
    };
    cv.onpointerup = cv.onpointercancel = () => (stroke = null);
    cv.onpointerleave = () => {
      hover = null;
      drawCanvas();
    };
  }

  const f2 = (v) => (v == null ? "–" : v.toFixed(2));
  const pctf = (v) => Math.round(v * 100) + "%";
  function feedback() {
    const c = pack[index],
      { s, a, ai } = result;
    const right = choice === c.category;
    let lines = [];
    lines.push(
      right
        ? `<p class="good">${icon(I.Check, 15)} Correct label: <b>${classes[c.category]}</b>.</p>`
        : `<p class="bad">${icon(I.X, 15)} You chose <b>${classes[choice]}</b>. The expert label is <b>${classes[c.category]}</b>.</p>`,
    );
    if (c.category === 3)
      lines.push(choice === 3 ? "<p>No tumour, and you drew nothing. Well done.</p>" : "<p>This slice has no tumour, so every marked pixel counts as over-marked.</p>");
    else if (s.drawn === 0) lines.push("<p>You didn't outline anything, so the whole tumour was missed.</p>");
    else {
      lines.push(`<p>You missed <b>${pctf(s.missed)}</b> of the tumour (red) and <b>${pctf(s.extra)}</b> of your outline was outside it (amber).</p>`);
      lines.push(`<p class="hint">${s.dice >= 0.8 ? "Excellent overlap." : s.dice >= 0.6 ? "Good. Tighten the edges to raise your score." : s.missed > s.extra ? "Trace the full enhancing edge. You stopped inside the tumour." : "Your outline spills over the boundary. Follow the bright rim more closely."}</p>`);
    }
    const aiRight = ai.label === c.category;
    lines.push(
      aiRight
        ? `<p class="hint">${icon(I.Bot, 15)} The AI said ${classes[ai.label]} (Dice ${f2(a.dice)}). ${s.dice > a.dice && right ? "You beat the AI on this one." : ""}</p>`
        : `<p class="bad">${icon(I.Bot, 15)} The AI got this wrong: it said <b>${classes[ai.label]}</b>. ${right ? "You caught an AI error, which is the key skill." : "Both you and the AI missed it."}</p>`,
    );
    return lines.join("");
  }

  function progress() {
    const st = classStats();
    const n = log.length;
    const tum = log.filter((r) => r.expert !== "No tumour");
    const meanDice = tum.length ? tum.reduce((t, r) => t + r.dice, 0) / tum.length : null;
    const acc = n ? log.filter((r) => r.labelCorrect).length / n : null;
    const time = n ? log.reduce((t, r) => t + r.seconds, 0) / n : null;
    return `<div class="eyebrow">Your progress</div>
      <div class="scoreRow">${[["Attempts", n], ["Mean Dice", f2(meanDice)], ["Label accuracy", acc == null ? "–" : pctf(acc)], ["Avg time", time == null ? "–" : time.toFixed(0) + " s"]].map(([k, v]) => `<div><small>${k}</small><span class="mono">${v}</span></div>`).join("")}</div>
      <div class="bars">${st.map((x) => `<div class="bar"><span>${x.name}</span><div class="track"><i style="width:${x.val == null ? 0 : Math.max(2, x.val * 100)}%"></i></div><span class="mono">${x.val == null ? "–" : x.val.toFixed(2)}</span></div>`).join("")}</div>
      <p class="hint">Score per type: mean Dice, counting a wrong label as 0. For no tumour, label accuracy.</p>`;
  }

  function render() {
    const page = $("page");
    if (!data) {
      page.innerHTML = `<article><p>Loading practice cases…</p></article>`;
      return;
    }
    const c = pack[index];
    const next = phase === "review" ? suggestion() : null;
    page.innerHTML = `<article class="practice"><div class="eyebrow">Practice · Attempt first, then compare</div>
      <div class="pageHead"><h1>Practice lab</h1><div class="row gap">${phase === "attempt" ? `<button class="outline" id="pSkip">${label(I.Shuffle, "Skip case")}</button>` : ""}<button class="outline" id="pReset">${label(I.Trash2, "Clear history")}</button></div></div>
      <p class="intro">Choose a label and outline the tumour before you see any answer. Spectra Neuro then compares your outline with the expert annotation, shows what you missed and what you over-marked, and suggests your next case. The AI's answer appears only after you submit, as a second opinion, not the right answer.</p>
      <div class="practiceGrid">
        <div class="pStage">
          <div class="pHead mono">Case ${index + 1} / ${pack.length} · ${planes[c.plane]} T1</div>
          <canvas id="pCanvas" style="aspect-ratio:${data.w}/${data.h}" aria-label="Practice MRI slice. Draw the tumour outline."></canvas>
          ${phase === "attempt"
            ? `<div class="pTools"><div class="seg" id="pTool"><button aria-pressed="${tool === "brush"}" data-t="brush">${label(I.Brush, "Brush")}</button><button aria-pressed="${tool === "eraser"}" data-t="eraser">${label(I.Eraser, "Eraser")}</button></div>
              <div class="pSize">${slider("pSize", "Size", size, 2, 40, " px")}</div>
              <button class="icon" id="pUndo" title="Undo (Ctrl+Z)" aria-label="Undo">${icon(I.Undo2, 18)}</button><button class="icon" id="pClear" title="Clear outline" aria-label="Clear outline">${icon(I.RotateCcw, 18)}</button></div>`
            : `<div class="pTools"><div class="seg" id="pView">${[["mine", "My outline"], ["ai", "AI outline"], ["ref", "Expert only"]].map(([k, t]) => `<button aria-pressed="${view === k}" data-v="${k}">${t}</button>`).join("")}</div></div>
              <div class="legendRow">${view === "ref" ? key(colours.ai, "Expert") : key(colours.hit, "Correct") + key(colours.miss, "Missed") + key(colours.extra, "Over-marked")}</div>`}
        </div>
        <div class="pSide">
          ${phase === "attempt"
            ? `<section><div class="eyebrow">1 · Your diagnosis</div><div class="choices" id="pChoice">${classes.map((n, k) => `<button class="outline" aria-pressed="${choice === k}" data-k="${k}">${n}</button>`).join("")}</div></section>
               <section><div class="eyebrow">2 · Outline the tumour</div><p class="hint">Paint over the whole tumour. If you chose No tumour, leave the slice blank.</p></section>
               <button class="primary wide" id="pSubmit">${label(I.Check, "Submit and compare")}</button>`
            : `<section><div class="eyebrow">Result</div>
                 <div class="scoreRow big">${[["Your Dice", f2(result.s.dice)], ["AI Dice", f2(result.a.dice)], ["Time", result.seconds.toFixed(0) + " s"]].map(([k, v]) => `<div><small>${k}</small><span class="mono">${v}</span></div>`).join("")}</div>
                 ${feedback()}</section>
               <section class="suggest"><div class="eyebrow">Suggested next</div><p>A <b>${classes[next.k].toLowerCase()}</b> case: ${next.why}.</p>
               <button class="primary wide" id="pNext">${label(I.ArrowRight, "Next case")}</button></section>`}
          <section>${progress()}</section>
        </div>
      </div>
      <p class="hint">Images and expert masks: BRISC 2025 test set (Fateh et al., CC BY 4.0). Your attempts are stored only in this browser. Export them as CSV from the header. Dice is computed at each image's practice resolution. For education and research only.</p></article>`;
    drawCanvas();
    bindCanvas();
    const on = (id, fn) => $(id) && ($(id).onclick = fn);
    on("pReset", () => {
      if (!log.length) return toast("No attempts to clear.");
      twice($("pReset"), "Click again to clear", () => {
        log = [];
        persist();
        render();
      });
    });
    on("pSkip", () => load(index + 1));
    if (phase === "attempt") {
      $("pTool").onclick = (e) => {
        const b = e.target.closest("button");
        if (b) {
          tool = b.dataset.t;
          [...$("pTool").children].forEach((x) => (x.ariaPressed = String(x === b)));
        }
      };
      bindSlider("pSize", (v) => (size = v), " px");
      $("pChoice").onclick = (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        choice = +b.dataset.k;
        [...$("pChoice").children].forEach((x) => (x.ariaPressed = String(x === b)));
      };
      on("pUndo", doUndo);
      on("pClear", () => {
        const ctx = data.paint.getContext("2d");
        undo.push(ctx.getImageData(0, 0, data.w, data.h));
        ctx.clearRect(0, 0, data.w, data.h);
        drawCanvas();
      });
      on("pSubmit", submit);
    } else {
      $("pView").onclick = (e) => {
        const b = e.target.closest("button");
        if (b) {
          view = b.dataset.v;
          render();
        }
      };
      on("pNext", () => load(next.i));
    }
  }
  const key = (rgb, t) => `<span class="key"><i style="background:rgb(${rgb})"></i>${t}</span>`;
  function doUndo() {
    const last = undo.pop();
    if (last) data.paint.getContext("2d").putImageData(last, 0, 0);
    drawCanvas();
  }

  return {
    open() {
      if (!data) {
        render();
        const done = new Set(log.map((r) => r.case));
        const first = pack.findIndex((c) => !done.has(c.id));
        load(first < 0 ? 0 : first);
      } else render();
    },
    key(e) {
      if (phase === "attempt" && (e.key === "z" || e.key === "Z") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        doUndo();
        return true;
      }
      if (phase !== "attempt" || e.target.matches("input,select,textarea")) return false;
      if (e.key === "b") tool = "brush";
      else if (e.key === "e") tool = "eraser";
      else return false;
      render();
      return true;
    },
    exportCSV() {
      if (!log.length) return toast("Complete a practice case first.");
      const cols = Object.keys(log[0]);
      save(csv([cols, ...log.map((r) => cols.map((k) => r[k]))]), "text/csv", "qtg-practice-session.csv");
    },
    count: pack.length,
  };
}
