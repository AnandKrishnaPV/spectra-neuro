# Spectra Neuro

**Train people to read the brain fast, with real anatomy, real MRI cases and measurable data.**

**Live:** https://qtg-scan.vercel.app · **Research:** [Letters in Biomathematics, 2026](https://lettersinbiomath.org/manuscript/index.php/lib/article/view/1423/1093)

---

## Why now: the 2026 Nobel Prize

- On 5 October 2026 the **Nobel Prize in Physiology or Medicine** went to **Karl Deisseroth, Peter Hegemann and Georg Nagel** for optogenetics: switching single brain cells on and off with light. ([NobelPrize.org](https://www.nobelprize.org/prizes/medicine/2026/summary/))
- Brain science has reached the level of single cells and precise control. Medicine is moving the same way: **precision medicine, one patient and one tumour at a time.**
- Discovery is moving fast, but the people who read brain scans are trained slowly. **We train them to act fast.**

## The impact

- **1.9 million neurons** are lost every minute a stroke goes untreated. ([Saver, *Stroke*, 2006](https://doi.org/10.1161/01.STR.0000196957.55928.ab))
- **3,21,731 new brain and nervous-system cancers** and **2,48,500 deaths** worldwide in 2022. ([GLOBOCAN 2022, IARC](https://gco.iarc.who.int/media/globocan/factsheets/cancers/31-brain-central-nervous-system-fact-sheet.pdf))
- **About 1 radiologist per lakh people in India** (roughly 20,000 for 1.4 billion; estimates vary).
- Reading a brain scan quickly and correctly takes years of practice on real cases. Spectra Neuro puts that practice, and the data behind it, on every student's and researcher's laptop.

## What it does

- **Brain lab**: a 3D brain built from MRI scans of 152 adults, split into 102 atlas regions. Click any region to see its function, its blood supply and what happens when it is damaged. Includes 12 simulated patients and tests at 4 levels.
- **Scan reader**: open a brain MRI slice. The QTG model sorts glioma, meningioma, pituitary tumour or no tumour, and outlines the tumour.
- **Practice**: outline the tumour yourself on 24 real MRI cases, compare with the expert outline and get a score.
- **Private by design**: everything runs on your device. Images are never uploaded.

## For labs: data output, not just a picture

Every scan you read can be saved as research-ready data:

- **Tumour mask** (PNG) and the annotated view.
- **Full analysis file** (JSON): class scores, mask scores, overlap with the reference outline (Dice/IoU), graph Laplacian eigenvalues, Fiedler vector, quantum observables, gate angles and the SHA-256 of the source image, so results can be traced and reproduced.
- **Feature table** (CSV) of the graph descriptors, ready for statistics or your own models.
- **Session exports** (CSV) from the Brain lab and Practice, to track how students and annotators improve.
- **Data quality first**: our paper audited **20,092 brain MRI slices** across three public datasets and found duplicate images leaking between training and test sets. Clean data is the base of trustworthy AI.

## Precision medicine

- The QTG model reads each MRI slice as a **graph of regions** and uses the spectrum of its graph Laplacian. That gives every scan its own measurable, explainable signature instead of a black-box guess.
- Per-scan tumour type, outline and features are the building blocks of **precision neuro-oncology**: matching care to the individual patient.
- For now Spectra Neuro is for **research and education only, not for diagnosis.** We train the people and produce the data that precision medicine needs.

## Why use it

- **Learn by doing**: find the lesion, outline it and commit to a diagnosis before you see the answer.
- **Feedback in seconds**, scored against the expert outline.
- **Real anatomy**, not a cartoon, from a published MRI atlas.
- **Any laptop, nothing to install**, and it works offline once loaded.
- **Backed by peer-reviewed research** and two patent filings by the founder.

## Why they will pay

- **Students** pay to pass exams and get placed faster: a full case library, timed exam-style tests, a progress report that shows their weak brain regions, and a certificate for their CV.
- **Medical colleges** pay because every student practises on real MRI cases and is scored automatically. Faculty see the whole class on one dashboard, add their own cases and save hours of manual grading.
- **Research labs** pay for clean, traceable data: batch analysis of whole datasets, an audit that finds duplicate images leaking between training and test sets (our paper found this in public datasets), and model validation on their own scans. That saves weeks of manual checking before a paper or a product.
- **Training and CME programmes** pay for hands-on MRI-reading workshops built on the same tools.

### What each plan adds

| Feature | Free | Student Pro | College | Research lab |
|---|:-:|:-:|:-:|:-:|
| 3D Brain lab: 102 regions, 12 patients, 4 test levels | ✓ | ✓ | ✓ | ✓ |
| Scan reader: tumour type and outline on your own slices | ✓ | ✓ | ✓ | ✓ |
| 24 practice cases, scored against the expert outline | ✓ | ✓ | ✓ | ✓ |
| Per-scan data export: mask, analysis JSON, feature CSV | ✓ | ✓ | ✓ | ✓ |
| Full case library, new cases added regularly | — | ✓ | ✓ | ✓ |
| Timed, exam-style scan tests | — | ✓ | ✓ | — |
| Progress report by brain region and tumour type | — | ✓ | ✓ | — |
| Certificate of completion | — | ✓ | ✓ | — |
| Faculty dashboard for whole classes | — | — | ✓ | — |
| Your own cases and question sets | — | — | ✓ | ✓ |
| Results export to your LMS | — | — | ✓ | — |
| On-campus offline install | — | — | ✓ | ✓ |
| Batch analysis of whole MRI datasets | — | — | — | ✓ |
| Dataset audit for duplicate train/test leakage | — | — | — | ✓ |
| Model training and validation on your data | — | — | — | ✓ |
| **Available** | **Live now** | Coming soon | Coming soon | Coming soon |

## Team Q Blasters

- **Anand Krishna P V**, founder, Quortup Quantum AI: author of the QTG paper; patent filings in health AI (interpretable colon histopathology classification) and quantum NLP; India Book of Records achiever (2026); member and entrepreneur at SSIIE TBI, Tirupati; AI research and engineering intern, DST AI Centre.
- **Kesava Pulapaigari**, team member: x402 Global Hackathon, Top 5 with MedMatch AI, a fully automated healthcare procurement system.
- **Pavan Sai Pokkalla**, team member: x402 Global Hackathon, Top 5 with MedMatch AI, a fully automated healthcare procurement system.

## Research

Siva Parvathi M. and Anand Krishna P V, "Spectral Graph Laplacian Topology and Quantum Statevector Gating for Multi-Cohort Brain Tumour Diagnosis and Segmentation", *Letters in Biomathematics*, 2026. [Read the paper](https://lettersinbiomath.org/manuscript/index.php/lib/article/view/1423/1093)

The name **Spectra Neuro** comes from spectral graph theory, the maths at the heart of the QTG model.

## Data

- **BRISC 2025** brain MRI dataset: Fateh et al., *Scientific Data*, 2026, CC BY 4.0. [Paper](https://doi.org/10.1038/s41597-026-06753-y) · [Kaggle](https://www.kaggle.com/datasets/briscdataset/brisc2025)
- **ICBM 2009c** brain template, Montreal Neurological Institute. [MNI](https://nist.mni.mcgill.ca/icbm-152-nonlinear-atlases-2009/) (see `assets/ICBM-COPYING.txt`)
- **CerebrA** atlas: Manera et al., *Scientific Data*, 2020, CC0. [Paper](https://doi.org/10.1038/s41597-020-0557-9)
- Nobel Lecture photo: BrokenSegue, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Nobel_Prize_in_Physiology_or_Medicine_2026_Lecture_Conclusion.jpg), CC BY-SA 4.0 (cropped)

## Build

```bash
npm install
node build.cjs dist/index.html
```

The result is a single self-contained `dist/index.html`. Open it in any modern browser.
