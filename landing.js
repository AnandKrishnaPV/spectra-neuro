// Landing page: a scrolling story over the 3D brain. Scroll position drives the scene.
import { createLandingScene, stages } from "./landing-scene.js";
import { brain, ic } from "./landing-icons.js";
import nobelStage from "./assets/landing/nobel-stage.jpg";

const lobes = [
  ["frontal", "Frontal lobe", "Planning, movement, speech"],
  ["parietal", "Parietal lobe", "Touch, position, space"],
  ["temporal", "Temporal lobe", "Hearing, language, memory"],
  ["occipital", "Occipital lobe", "Vision"],
  ["hind", "Cerebellum and brainstem", "Balance, coordination, breathing"],
  ["deep", "Deep structures", "Memory, emotion, movement control"],
];
const ext = (href, text) => `<a target="_blank" rel="noopener noreferrer" href="${href}">${text}${ic("external", 13)}</a>`;

export function createLanding({ $, go }) {
  const el = $("home");
  const btn = (r, text, cls = "secondary") => `<button class="hmBtn ${cls}" data-go="${r}">${text}</button>`;
  const item = (icon, title, text, colour = "") => `<li ${colour ? `style="--ic:${colour}"` : ""}>${icon}<span><b>${title}</b>${text ? `<small>${text}</small>` : ""}</span></li>`;
  el.innerHTML = `
  <div class="hmStage" id="hmStage"><div class="hmTags" id="hmTags"></div><div class="hmShade"></div></div>
  <div class="hmStory">
    <section class="hmStep hmHero">
      <div class="hmCard">
        <p class="hmKicker hmReveal">Spectra Neuro · by Quortup Quantum AI</p>
        <h1 class="hmReveal">See the brain.<br>Read the scan.<br>Act fast.</h1>
        <p class="hmLead hmReveal">A real 3D brain, real MRI cases and a tumour-reading model, together in one browser tab. Built to train medical students and researchers to read the brain faster.</p>
        <div class="hmCtas hmReveal">${btn(1, "Explore the 3D brain", "primary")}${btn(0, "Read a scan")}${btn(2, "Practice")}</div>
        <ul class="hmFacts hmReveal">
          ${item(ic("atlas", 26), "102 brain regions", "from a real MRI atlas")}
          ${item(ic("pen", 26), "24 practice scans", "real, expert-outlined")}
          ${item(ic("shield", 26), "0 uploads", "scans stay on your device")}
        </ul>
      </div>
      <div class="hmCue">${ic("down", 16)} Scroll to open the brain</div>
    </section>

    <section class="hmStep">
      <div class="hmCard hmSplit">
        <div>
          <p class="hmKicker hmReveal">${ic("medal", 18)} Why now</p>
          <h2 class="hmReveal">Brain science just won the Nobel Prize</h2>
          <p class="hmReveal">On 5 October 2026 the Nobel Prize in Physiology or Medicine went to <b>Karl Deisseroth, Peter Hegemann and Georg Nagel</b> for optogenetics: switching single brain cells on and off with light.</p>
          <p class="hmReveal">Discovery is moving fast. The people who read brain scans have to keep up. Spectra Neuro trains them to.</p>
          <p class="hmSrc hmReveal">Source: ${ext("https://www.nobelprize.org/prizes/medicine/2026/summary/", "NobelPrize.org")}</p>
        </div>
        <figure class="hmPhoto hmReveal">
          <img src="${nobelStage}" alt="Karl Deisseroth, Peter Hegemann and Georg Nagel on stage at the 2026 Nobel Lecture in Stockholm" width="560" height="560">
          <figcaption>Left to right: Deisseroth, Hegemann and Nagel at the Nobel Lecture, Stockholm, December 2026.<span>Photo: BrokenSegue, ${ext("https://commons.wikimedia.org/wiki/File:Nobel_Prize_in_Physiology_or_Medicine_2026_Lecture_Conclusion.jpg", "Wikimedia Commons")}, CC BY-SA 4.0 (cropped)</span></figcaption>
        </figure>
      </div>
    </section>

    <section class="hmStep hmTall">
      <div class="hmCard hmStick">
        <p class="hmKicker">Part by part</p>
        <h2>Open the brain, one lobe at a time</h2>
        <ul class="hmLobes" id="hmLobes">${lobes.map(([k, n, d], i) => item(brain(k, 46), n, d, stages[i][1])).join("")}</ul>
        <p>Built from a real MRI template, the average of 152 adult brains, split into 102 atlas regions. In the Brain lab you click any region to see what it does, which artery feeds it and what happens when it is damaged.</p>
      </div>
    </section>

    <section class="hmStep hmMid">
      <div class="hmCard">
        <p class="hmKicker hmReveal">Down to the neuron</p>
        <h2 class="hmReveal">86 billion neurons. Every thought is a signal.</h2>
        <p class="hmReveal">Each neuron passes an electrical pulse to the next. With optogenetics, scientists fire chosen neurons with a flash of blue light. This is the work the 2026 Nobel Prize honoured.</p>
        <ul class="hmFacts hmReveal">
          ${item(ic("light", 26), "Blue light", "switches a neuron on", "#5b8def")}
          ${item(ic("signal", 26), "The pulse", "travels to the next cell", "#b5d77a")}
        </ul>
        <p class="hmSrc hmReveal">Neuron count: Azevedo et al., ${ext("https://doi.org/10.1002/cne.21974", "J. Comp. Neurol. 2009")}</p>
      </div>
    </section>

    <section class="hmStep hmWide">
      <div class="hmCard hmCardWide">
        <p class="hmKicker hmReveal">Why it matters</p>
        <h2 class="hmReveal">In the brain, minutes matter</h2>
        <div class="hmStats">
          <div class="hmStat hmReveal" style="--ic:#d98c6a">${ic("stopwatch", 30)}<strong><span data-count="1.9">1.9</span> million</strong><p>neurons are lost every minute a stroke goes untreated</p><small>${ext("https://doi.org/10.1161/01.STR.0000196957.55928.ab", "Saver, Stroke, 2006")}</small></div>
          <div class="hmStat hmReveal" style="--ic:#c98b8b">${ic("lesion", 30)}<strong><span data-count="321731">3,21,731</span></strong><p>new brain and nervous system cancers worldwide in 2022, and 2,48,500 deaths</p><small>${ext("https://gco.iarc.who.int/media/globocan/factsheets/cancers/31-brain-central-nervous-system-fact-sheet.pdf", "GLOBOCAN 2022, IARC")}</small></div>
          <div class="hmStat hmReveal" style="--ic:#8aa4c8">${ic("ratio", 30)}<strong>~1 per lakh</strong><p>radiologists for people in India, about 20,000 for 1.4 billion</p><small>Widely cited estimate; figures vary by source</small></div>
        </div>
        <p class="hmReveal">Reading a brain scan quickly and correctly takes years of practice on real cases. Spectra Neuro puts that practice on every student's laptop.</p>
      </div>
    </section>

    <section class="hmStep hmWide">
      <div class="hmCard hmCardWide">
        <p class="hmKicker hmReveal">The platform</p>
        <h2 class="hmReveal">Three tools in one tab</h2>
        <div class="hmTools">
          <div class="hmTool hmReveal" style="--ic:#8aa4c8">${ic("orbit", 34)}<h3>Brain lab</h3><p>Turn and open the 3D brain, read 12 simulated patient scans and test yourself across 4 levels, from lobes to clinical cases.</p>${btn(1, `Open the Brain lab ${ic("arrow", 15)}`, "link")}</div>
          <div class="hmTool hmReveal" style="--ic:#8fb08a">${ic("reader", 34)}<h3>Scan reader</h3><p>Open a brain MRI slice. The QTG model sorts glioma, meningioma, pituitary tumour or no tumour, and outlines the tumour.</p>${btn(0, `Read a scan ${ic("arrow", 15)}`, "link")}</div>
          <div class="hmTool hmReveal" style="--ic:#c98b8b">${ic("pen", 34)}<h3>Practice</h3><p>Outline the tumour yourself, then compare with the expert outline and get a score, on 24 real MRI cases.</p>${btn(2, `Start practice ${ic("arrow", 15)}`, "link")}</div>
        </div>
      </div>
    </section>

    <section class="hmStep hmWide">
      <div class="hmCard hmCardWide">
        <p class="hmKicker hmReveal">Why use it</p>
        <h2 class="hmReveal">Practice that textbooks and videos can't give you</h2>
        <ul class="hmReasons hmReveal">
          ${item(ic("target", 28), "Learn by doing", "Find the lesion, outline it and commit to a diagnosis before you see the answer.")}
          ${item(ic("check", 28), "Feedback in seconds", "See what you missed and what you over-marked, scored against the expert outline.")}
          ${item(ic("atlas", 28), "Real anatomy, not a cartoon", "The 3D brain is built from MRI scans of 152 adults and a published atlas.")}
          ${item(ic("laptop", 28), "Any laptop, nothing to install", "It opens in the browser and keeps working offline once loaded.")}
          ${item(ic("shield", 28), "Private by design", "Images you open are processed on your device and never uploaded.")}
          ${item(ic("journal", 28), "Backed by peer-reviewed research", "The model comes from our 2026 paper in Letters in Biomathematics.")}
        </ul>
      </div>
    </section>

    <section class="hmStep hmWide">
      <div class="hmCard hmCardWide">
        <p class="hmKicker hmReveal">Pricing</p>
        <h2 class="hmReveal">Free to start. Pay only if you need more.</h2>
        <div class="hmPlans">
          <div class="hmPlan hmReveal">
            <div class="hmPlanHead">${ic("laptop", 26)}<h3>Free</h3></div>
            <p class="hmPrice">₹0</p>
            <p>Everything on this site today.</p>
            <ul>${["3D Brain lab and all 4 test levels", "12 simulated patient scans", "Scan reader on your own slices", "24 practice cases with scoring"].map((t) => `<li>${ic("check", 18)}${t}</li>`).join("")}</ul>
            ${btn(1, "Start free", "primary")}
          </div>
          <div class="hmPlan hmReveal">
            <div class="hmPlanHead">${ic("rupee", 26)}<h3>Student Pro</h3><span class="hmSoon">Coming soon</span></div>
            <p class="hmPrice">₹499<small> a month</small></p>
            <p>or ₹3,999 a year. For exam preparation.</p>
            <ul>${["Full case library, added every month", "Timed, exam-style scan tests", "Progress report by brain region", "Certificate of completion"].map((t) => `<li>${ic("soon", 18)}${t}</li>`).join("")}</ul>
            <button class="hmBtn secondary" disabled>Payments open soon</button>
          </div>
          <div class="hmPlan hmReveal">
            <div class="hmPlanHead">${ic("college", 26)}<h3>College</h3><span class="hmSoon">Coming soon</span></div>
            <p class="hmPrice">₹999<small> per student a year</small></p>
            <p>For medical colleges and teaching hospitals.</p>
            <ul>${["Class dashboard for faculty", "Your own cases and question sets", "Results export for your LMS", "On-campus offline install"].map((t) => `<li>${ic("soon", 18)}${t}</li>`).join("")}</ul>
            <button class="hmBtn secondary" disabled>Payments open soon</button>
          </div>
        </div>
        <p class="hmSrc hmReveal">${ic("check", 14)} available now &nbsp; ${ic("soon", 14)} on the way. Prices in Indian rupees.</p>
      </div>
    </section>

    <section class="hmStep hmWide hmEnd">
      <div class="hmCard hmCardWide">
        <p class="hmKicker hmReveal">Data and research</p>
        <h2 class="hmReveal">Open data, peer-reviewed science</h2>
        <ul class="hmData hmReveal">
          ${item(ic("data", 28), `BRISC 2025 brain MRI dataset`, `Expert-labelled T1 MRI slices of glioma, meningioma, pituitary tumour and healthy brains. Trains and tests the QTG model and supplies the practice cases. Fateh et al., <i>Scientific Data</i>, 2026, CC BY 4.0. ${ext("https://doi.org/10.1038/s41597-026-06753-y", "Paper")} · ${ext("https://www.kaggle.com/datasets/briscdataset/brisc2025", "Kaggle")}`)}
          ${item(ic("atlas", 28), `ICBM 2009c brain template`, `The average of 152 adult MRI scans from the Montreal Neurological Institute. The 3D brain and the Brain lab scans are built from it. ${ext("https://nist.mni.mcgill.ca/icbm-152-nonlinear-atlases-2009/", "MNI")}`)}
          ${item(ic("orbit", 28), `CerebrA atlas`, `102 labelled brain regions on that template, used for every part you can click. Manera et al., <i>Scientific Data</i>, 2020. ${ext("https://doi.org/10.1038/s41597-020-0557-9", "Paper")} · ${ext("https://nist.mni.mcgill.ca/cerebra/", "MNI")}`)}
          ${item(ic("journal", 28), `Our paper`, `Siva Parvathi M. and Anand Krishna P V, "Spectral Graph Laplacian Topology and Quantum Statevector Gating for Multi-Cohort Brain Tumour Diagnosis and Segmentation", <i>Letters in Biomathematics</i>, 2026. It audited 20,092 brain MRI slices across three public datasets. ${ext("https://lettersinbiomath.org/manuscript/index.php/lib/article/view/1423/1093", "Read the paper")}`)}
        </ul>
        <div class="hmCtas hmReveal">${btn(1, "Start with the 3D brain", "primary")}${btn(0, "Read a scan")}</div>
        <p class="hmSrc hmReveal">For research and education only. Not for diagnosis. The name comes from spectral graph theory: the QTG model reads each MRI slice as a graph of brain regions.</p>
      </div>
    </section>
  </div>`;

  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-go]");
    if (b && !b.disabled) go(+b.dataset.go);
  });
  const steps = [...el.querySelectorAll(".hmStep")], items = [...el.querySelectorAll("#hmLobes li")];
  let tops = [], scene = null, started = false;
  const measure = () => {
    el.style.setProperty("--hh", el.clientHeight + "px");
    const base = el.getBoundingClientRect().top - el.scrollTop;
    tops = steps.map((s) => { const r = s.getBoundingClientRect(); return [r.top - base, r.height]; });
  };
  new ResizeObserver(measure).observe(el);
  // Story position: step index plus how far the middle of the view has moved through that step.
  function position() {
    const mid = el.scrollTop + el.clientHeight * 0.55;
    for (let i = tops.length - 1; i >= 0; i--) if (mid >= tops[i][0]) return i + Math.min(1, (mid - tops[i][0]) / tops[i][1]);
    return 0;
  }
  let lit = -1;
  function tick() {
    if (scene) {
      scene.setStory(position());
      const on = scene.state.local.reduce((n, v, i) => (v > 0.5 ? i : n), -1);
      if (on !== lit) { lit = on; items.forEach((li, i) => li.classList.toggle("on", i <= on)); }
    }
    if (!el.hidden) requestAnimationFrame(tick);
  }
  const seen = new IntersectionObserver((list) => {
    for (const x of list) if (x.isIntersecting) {
      x.target.classList.add("in");
      x.target.querySelectorAll?.("[data-count]").forEach(count);
      seen.unobserve(x.target);
    }
  }, { root: el, threshold: 0.2 });
  el.querySelectorAll(".hmReveal").forEach((n) => seen.observe(n));
  function count(n) {
    const goal = +n.dataset.count, dec = goal % 1 ? 1 : 0, t0 = performance.now();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    (function step(now) {
      const k = Math.min(1, (now - t0) / 1400), v = goal * (1 - (1 - k) ** 3);
      n.textContent = dec ? v.toFixed(1) : Math.round(v).toLocaleString("en-IN");
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }
  return {
    open() {
      measure();
      if (!started) {
        started = true;
        createLandingScene($("hmStage"), $("hmTags"), lobes.map((l) => l.slice(1)))
          .then((s) => { scene = s; scene.jump(position()); })
          .catch((e) => { console.error(e); $("hmStage").classList.add("no3d"); });
      }
      requestAnimationFrame(tick);
    },
  };
}
