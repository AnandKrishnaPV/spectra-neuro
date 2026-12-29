# Spectra Neuro

A 3D brain, MRI reading and tumour practice, together in one browser tab, for medical students and researchers. By Quortup Quantum AI.

**Live:** https://qtg-scan.vercel.app

## What it does

- **Brain lab**: a 3D brain built from a real MRI template, with 102 atlas regions. Click any region to see what it does, which artery feeds it and what happens when it is damaged. Includes 12 simulated patient scans and tests at 4 levels.
- **Scan reader**: open a brain MRI slice. The QTG (Quantum-Topological Graph) model sorts it as glioma, meningioma, pituitary tumour or no tumour, and outlines the tumour.
- **Practice**: outline the tumour yourself on 24 real MRI cases, then compare with the expert outline and get a score.

Everything runs on your device. Images you open are never uploaded.

For research and education only. Not for diagnosis.

## Research

Siva Parvathi M. and Anand Krishna P V, "Spectral Graph Laplacian Topology and Quantum Statevector Gating for Multi-Cohort Brain Tumour Diagnosis and Segmentation", *Letters in Biomathematics*, 2026. [Read the paper](https://lettersinbiomath.org/manuscript/index.php/lib/article/view/1423/1093)

The name comes from spectral graph theory. The QTG model reads each MRI slice as a graph of regions and uses the spectrum of its graph Laplacian.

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
