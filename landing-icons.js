// Hand-drawn icons for the landing page. Stroke in currentColor; one part filled with --ic.
const svg = (box, body, size) =>
  `<svg class="lic" aria-hidden="true" width="${size}" height="${Math.round((size * box[1]) / box[0])}" viewBox="0 0 ${box[0]} ${box[1]}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const A = 'fill="var(--ic)" stroke="none"';

// A left-facing brain, one path per lobe so any lobe can be filled.
const lobe = {
  frontal: "M6.5 21C4.5 15 6.5 8.5 12 5.2 15.5 3.2 19.5 2.6 23.5 2.8L22.2 9.5 21 15.2 13.5 20.6C11 21.8 8.4 22.2 6.5 21Z",
  parietal: "M23.5 2.8C28.5 3 33.5 4.6 37 7.4L35.6 14.2 27.4 15.6 21 15.2 22.2 9.5Z",
  occipital: "M37 7.4C41 10.4 43.4 14.6 43 19 42.8 21.4 41.6 23.2 39.8 23.8L35.6 14.2Z",
  temporal: "M13.5 20.6 21 15.2 27.4 15.6 35.6 14.2 39.8 23.8C37 25 33.6 25 31 24.8 26 26.6 19.5 27 15.4 25.4 13 24.4 12.2 22.2 13.5 20.6Z",
  hind: "M31.5 25C33 29.6 38.5 31.2 42 28.6 43.8 27.2 43.8 24.8 41.6 23.6 38.6 24.8 35 25.2 31.5 25Z",
  stem: "M27.6 25.9C27.8 28.8 28.4 31.4 28.8 34H31.6C31.2 31 31 28 31.5 25Z",
};
export function brain(fill, size = 40) {
  const parts = Object.entries(lobe)
    .map(([k, d]) => `<path d="${d}" ${fill === k || (fill === "hind" && k === "stem") ? 'fill="var(--ic)"' : ""} stroke-width="1.3"/>`)
    .join("");
  const deep = fill === "deep" ? `<ellipse cx="24.5" cy="14.6" rx="5.4" ry="3.4" ${A}/><path d="M24.5 11.2v6.8" stroke="#0f1012" stroke-width="1"/>` : "";
  return svg([48, 36], parts + deep, size);
}

const icons = {
  stopwatch: `<path d="M12 13.5V7.9A5.6 5.6 0 0 1 16.9 10.7Z" ${A}/><circle cx="12" cy="13.5" r="7.6"/><path d="M9.6 2.6h4.8M12 2.6v3.3M18.4 7.1l1.7-1.7M12 13.5l3-3"/>`,
  lesion: `<rect x="3" y="3" width="18" height="18" rx="3.2"/><ellipse cx="12" cy="12" rx="5.8" ry="7"/><path d="M12 5.4v13.2" stroke-opacity=".45"/><circle cx="14.7" cy="10.2" r="2.1" ${A}/>`,
  ratio: `<circle cx="6" cy="7.2" r="2.5" ${A}/><path d="M2.4 16.4c0-2.6 1.6-4.3 3.6-4.3s3.6 1.7 3.6 4.3"/><g stroke-width="1.3"><circle cx="13.5" cy="5" r=".9"/><circle cx="17.2" cy="5" r=".9"/><circle cx="20.9" cy="5" r=".9"/><circle cx="13.5" cy="9" r=".9"/><circle cx="17.2" cy="9" r=".9"/><circle cx="20.9" cy="9" r=".9"/><circle cx="13.5" cy="13" r=".9"/><circle cx="17.2" cy="13" r=".9"/><circle cx="20.9" cy="13" r=".9"/><circle cx="13.5" cy="17" r=".9"/><circle cx="17.2" cy="17" r=".9"/><circle cx="20.9" cy="17" r=".9"/></g><path d="M2.4 20.6h19"/>`,
  orbit: `<g transform="translate(1.6 4) scale(.43)" stroke-width="3"><path d="${lobe.frontal}"/><path d="${lobe.parietal}"/><path d="${lobe.occipital}"/><path d="${lobe.temporal}"/><path d="${lobe.hind}" fill="var(--ic)" stroke="currentColor"/></g><path d="M3.2 17.6c-2.4 2.3 1.5 3.6 8.8 2.8 7.3-.8 12.3-3.3 10.6-5.3" stroke="var(--ic)"/><path d="m21.2 13.6 1.5 1.5-1.9.9" stroke="var(--ic)"/>`,
  reader: `<path d="M3 8V5.2A2.2 2.2 0 0 1 5.2 3H8M16 3h2.8A2.2 2.2 0 0 1 21 5.2V8M21 16v2.8a2.2 2.2 0 0 1-2.2 2.2H16M8 21H5.2A2.2 2.2 0 0 1 3 18.8V16"/><ellipse cx="12" cy="12" rx="5.2" ry="6.4"/><path d="M12.4 8.4c1.9-.5 3.3.9 3.1 2.6-.2 1.7-2 2.6-3.5 1.9-1.5-.6-1.5-4.1.4-4.5Z" stroke="var(--ic)" stroke-dasharray="1.7 1.4"/>`,
  pen: `<ellipse cx="9.6" cy="13" rx="6.3" ry="7.4"/><path d="M8 11.2c1.4-1.2 3.6-.8 4 1 .4 1.7-1.4 3.2-3.2 2.7-1.6-.5-2.1-2.6-.8-3.7Z" ${A}/><path d="m15.6 4.2 4.2 4.2-6.6 6.6-4.6 1.2 1.2-4.6Z" fill="#0f1012"/><path d="m14 5.8 4.2 4.2"/>`,
  laptop: `<rect x="4" y="4.5" width="16" height="11.5" rx="1.6"/><path d="M4 7.8h16M2 19.5h20"/><circle cx="6.2" cy="6.2" r=".5"/><path d="M9 11.8l2 2 4-4.2" stroke="var(--ic)"/>`,
  shield: `<path d="M12 2.8 19.5 5.8v5.6c0 4.6-3.2 8.2-7.5 9.8-4.3-1.6-7.5-5.2-7.5-9.8V5.8Z"/><rect x="9" y="11" width="6" height="5" rx="1.1" ${A}/><path d="M10.2 11V9.6a1.8 1.8 0 0 1 3.6 0V11"/>`,
  journal: `<path d="M6 2.8h8.8L19 7v14.2H6Z"/><path d="M14.6 2.8V7H19"/><path d="M8.8 11.2h7.4M8.8 14.2h7.4M8.8 17.2h4.2"/><path d="m14.4 18.6 1.4 1.4 2.8-3" stroke="var(--ic)" stroke-width="1.8"/>`,
  target: `<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="1.7" ${A}/><path d="M12 1.6v3M12 19.4v3M1.6 12h3M19.4 12h3"/>`,
  rupee: `<circle cx="12" cy="12" r="9"/><path d="M8.6 7.6h6.8M8.6 10.6h6.8M8.6 7.6h2.3a3 3 0 0 1 0 6H8.6l5.4 4.4" stroke="var(--ic)"/>`,
  college: `<path d="M2.6 9.2 12 4.4l9.4 4.8L12 14Z"/><path d="M6 11v4.6c1.6 1.6 3.8 2.4 6 2.4s4.4-.8 6-2.4V11"/><path d="M21.4 9.2v6" stroke="var(--ic)"/><circle cx="21.4" cy="16.4" r="1.2" ${A}/>`,
  data: `<ellipse cx="12" cy="5.6" rx="7.2" ry="2.6"/><path d="M4.8 5.6v12.6c0 1.4 3.2 2.6 7.2 2.6s7.2-1.2 7.2-2.6V5.6M4.8 11.9c0 1.4 3.2 2.6 7.2 2.6s7.2-1.2 7.2-2.6"/><circle cx="15.6" cy="17.4" r="1.4" ${A}/>`,
  atlas: `<g transform="translate(.6 3.2) scale(.47)" stroke-width="2.8"><path d="${lobe.frontal}" fill="var(--ic)" fill-opacity=".55"/><path d="${lobe.parietal}"/><path d="${lobe.occipital}" fill="var(--ic)" fill-opacity=".3"/><path d="${lobe.temporal}" fill="var(--ic)"/><path d="${lobe.hind}"/><path d="${lobe.stem}"/></g>`,
  medal: `<path d="M8.6 13.4 7 21.2l5-2.6 5 2.6-1.6-7.8"/><circle cx="12" cy="8.8" r="5.8"/><circle cx="12" cy="8.8" r="3" ${A}/>`,
  check: `<circle cx="12" cy="12" r="9" fill="var(--ic)" fill-opacity=".16" stroke="none"/><path d="m8 12.3 2.7 2.7 5.3-5.6" stroke="var(--ic)" stroke-width="2"/>`,
  soon: `<circle cx="12" cy="12" r="8.4" stroke-dasharray="2.2 2.4"/><path d="M12 7.6V12l2.8 1.8"/>`,
  down: `<path d="M12 4v14M6.5 12.5 12 18l5.5-5.5"/>`,
  light: `<path d="M9 2.8h6v3.6l-1.2 1.4h-3.6L9 6.4Z" ${A}/><path d="M10.4 8.6 7 21M13.6 8.6 17 21" stroke="var(--ic)" stroke-dasharray="1.6 1.6"/><circle cx="12" cy="19" r="2.2"/>`,
  signal: `<path d="M2.4 13h4.2l2-5.4 3.4 10.6 2.6-7.4 1.4 2.2h5.6" /><circle cx="20.6" cy="13" r="1.4" ${A}/>`,
  arrow: `<path d="M4.5 12h14M13 6.5 18.5 12 13 17.5"/>`,
  external: `<path d="M9 5H5.6A1.6 1.6 0 0 0 4 6.6v11.8A1.6 1.6 0 0 0 5.6 20h11.8a1.6 1.6 0 0 0 1.6-1.6V15M13 4h7v7M20 4l-9 9"/>`,
};
export const ic = (name, size = 22) => svg([24, 24], icons[name], size);
