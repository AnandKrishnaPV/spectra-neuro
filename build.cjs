const fs = require("fs"),
  esbuild = require("esbuild"),
  path = require("path");
process.chdir(__dirname);
const THREE = path.resolve(process.env.HOME, "Developer/quortup/frontend/node_modules/three");
const pkg = require("./package.json");
const read = (name) => fs.readFileSync(name, "utf8");
const font = (name) =>
  "data:font/woff2;base64," +
  fs.readFileSync("node_modules/" + name + ".woff2").toString("base64");
const css = (read("styles.css") + read("brain.css") + read("landing.css"))
  .replace(
    "INTER_URL",
    font("@fontsource-variable/inter/files/inter-latin-wght-normal"),
  )
  .replace(
    "MONO_URL",
    font("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal"),
  );
const licenses = [
  "lucide",
  "ml-matrix",
  "is-any-array",
  "ml-array-rescale",
  "ml-array-max",
  "ml-array-min",
  "d3-contour",
  "d3-array",
  "internmap",
  "js-sha256",
  "@fontsource-variable/inter",
  "@fontsource/ibm-plex-mono",
]
  .map((pkg) => {
    const dir = "node_modules/" + pkg + "/";
    return (
      pkg +
      "\n" +
      read(
        dir + fs.readdirSync(dir).find((f) => /^licen[cs]e(\..*)?$/i.test(f)),
      )
    );
  })
  .join("\n\n") + "\n\nthree\n" + read(THREE + "/LICENSE") + "\n\nICBM 2009c templates\n" + read("assets/ICBM-COPYING.txt") + "\n\nCerebrA atlas: CC0 1.0";
const js = esbuild.buildSync({
  entryPoints: ["app.js"],
  define: { WEB: String(!!process.env.WEB), DEBUG: String(!!process.env.DEBUG), CREDITS: JSON.stringify(licenses) },
  minify: true,
  alias: { three: THREE },
  bundle: true,
  target: ["es2021"],
  write: false,
  legalComments: "inline",
  loader: { ".jpg": "dataurl" },
}).outputFiles[0].text;
const asset = { mesh: "brain-mesh.gz", depth: "brain-depth.gz", t1: "brain-t1.webp", t2: "brain-t2.webp", flair: "brain-flair.webp", labels: "brain-labels.png" };
const assets = Object.entries(asset).map(([k, f]) => `<script type="text/plain" id="a-${k}">${fs.readFileSync("assets/" + f).toString("base64")}</script>`).join("\n");
const html = read("index.html")
  .replace("/*ASSETS*/", () => assets)
  .replace("/*STYLE*/", () => css)
  .replace("/*APP*/", () => js.replace(/<\/script/gi, "<\\/script"));
const page = !process.env.WEB ? html : html
  .replace(/<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?\/>/, "")
  .replace(", viewport-fit=cover", "")
  .replace("</title>", '</title>\n    <meta name="claude:search" content="Spectra Neuro, a brain MRI research and teaching app. A scrolling landing page opens a colourful 3D brain lobe by lobe and shows firing neurons. Students explore a 3D brain, read simulated tumour patients on MRI slices and take anatomy tests. It also classifies and outlines tumours on MRI images in the browser. Dark radiology-style workspace. For research and education, not diagnosis.">');
fs.writeFileSync(process.argv[2] || "QTG-Lab.html", page);
