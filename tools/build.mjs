// Génère public/index.html (la page publiée par Cloudflare Pages) à partir de src/.
//
//   cd tools && npm ci && npm run build
//
// Étapes :
//  1. CSS : les 3 feuilles Webflow de src/css sont fusionnées, le CSS inutilisé est retiré
//     (PurgeCSS), puis le reste est minifié (Lightning CSS) et intégré dans le <head>.
//  2. Polices : Inter (allégée, voir étape 2) et Lexend, WOFF2 variables, dans public/fonts ;
//     Inter est préchargée.
//  3. Image du hero : versions AVIF/WebP générées depuis public/images/Paul3.jpeg et
//     préchargées (c'est l'élément LCP).
//  3b. Logos des assurances réduits à 2× leur taille d'affichage, chargés après la page.
//  4. Images locales : width/height ajoutés quand ils manquent (réserve la place, évite le CLS).
//  5. JavaScript : src/js/site.js intégré en fin de page.
//  6. HTML : indentation retirée.
//  7. Pages ville : public/serrurier-<slug>/ dérivées de la page (tools/villes.mjs).
//  8. Pages de proximité : public/serrurier-a-proximite/ etc. (tools/proximite.mjs).
// Avant tout : les avis Google de src/data/avis.json sont écrits dans la page (tools/avis.mjs).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PurgeCSS } from 'purgecss';
import { transform } from 'lightningcss';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import { lireAvis, renderAvis } from './avis.mjs';
import { genererVilles } from './villes.mjs';
import { genererProximite } from './proximite.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (p) => path.join(root, 'src', p);
const pub = (p) => path.join(root, 'public', p);

let html = await fs.readFile(src('index.html'), 'utf8');
const js = await fs.readFile(src('js/site.js'), 'utf8');

// ---------- 0. Avis Google ----------
html = renderAvis(html, await lireAvis());

// ---------- 1. CSS ----------
const linkRe = /\s*<link href="(css\/[^"]+\.css)" rel="stylesheet" type="text\/css">/g;
const cssFiles = [...html.matchAll(linkRe)].map((m) => m[1]);
if (!cssFiles.length) throw new Error('Aucune feuille CSS trouvée dans src/index.html');
let css = '';
for (const f of cssFiles) css += (await fs.readFile(src(f), 'utf8')) + '\n';
html = html.replace(linkRe, '');

// Classes ajoutées par du JavaScript : à garder même si absentes du HTML.
const safelist = {
  standard: [/^w-mod-/, /^w--/, 'w-nav-overlay', 'w-slider-dot'],
  greedy: [/data-nav-menu-open/],
};
const [purged] = await new PurgeCSS().purge({
  content: [{ raw: html, extension: 'html' }, { raw: js, extension: 'js' }],
  css: [{ raw: css }],
  safelist,
  fontFace: true,
  keyframes: true,
  variables: true,
});

// Ajustements propres au site (hors Webflow).
const extraCss = `
body.body{font-family:"Inter",sans-serif}
._40px-icon{object-fit:contain}
/* Webflow remontait la section services de 100 px sur mobile : elle recouvrait le bouton "J'ai besoin d'être dépanné" */
@media (max-width:479px){.services-section{margin-top:0;padding-top:40px}}
/* Fond gris très clair : marque le passage de « 5 raisons » (blanc) à « Nos services » */
.services-section{background-color:#f3f5f9}
.w-slide{transition:transform .5s ease}
/* Puces de l'étape 1 (« Appel gratuit ») */
.work-list{margin:0;padding-left:20px}
.work-list li{margin-bottom:4px}
/* Étape 3 raccourcie : la 4e rangée mobile (12rem chez Webflow) laissait un trou avant « Problème réglé » */
@media (max-width:479px){.work-steps{grid-template-rows:auto 8rem 10rem 7rem auto}}
`;

const fontFaces = `
@font-face{font-family:"Inter";font-style:normal;font-weight:200 700;font-display:swap;src:url(fonts/inter-latin-wght-normal.woff2) format("woff2")}
@font-face{font-family:"Lexend";font-style:normal;font-weight:100 900;font-display:swap;src:url(fonts/lexend-latin-wght-normal.woff2) format("woff2")}
`;

const { code } = transform({
  filename: 'site.css',
  code: Buffer.from(fontFaces + purged.css.replaceAll('../images/', 'images/') + extraCss),
  minify: true,
  // Navigateurs visés : Chrome/Edge 100+, Safari 15+, Firefox 100+ (version << 16).
  targets: { chrome: 100 << 16, safari: 15 << 16, firefox: 100 << 16 },
});
const inlineCss = code.toString();

// ---------- 2. Polices ----------
await fs.mkdir(pub('fonts'), { recursive: true });
const fonts = [
  ['@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', 'inter-latin-wght-normal.woff2'],
  ['@fontsource-variable/lexend/files/lexend-latin-wght-normal.woff2', 'lexend-latin-wght-normal.woff2'],
];
// Inter est allégée (48 → 32 Ko) : alphabet latin et ponctuation française seulement,
// graisses 200 à 700 (celles de la page), fonctions typographiques de base. Elle se télécharge
// en même temps que l'image du hero : moins elle pèse, plus l'image arrive tôt (LCP).
let caracteres = '';
for (let c = 0x20; c < 0x7f; c++) caracteres += String.fromCharCode(c);
for (let c = 0xa0; c < 0x100; c++) caracteres += String.fromCharCode(c);
caracteres += 'ŒœŸ‑–—‘’‚“”„…•‹›€™\u202f\u2009';
for (const [from, to] of fonts) {
  const brut = await fs.readFile(path.join(root, 'tools/node_modules', from));
  const fichier = to.startsWith('inter')
    ? await subsetFont(brut, caracteres, {
        targetFormat: 'woff2',
        variationAxes: { wght: { min: 200, max: 700 } },
        keepFeatures: ['kern', 'liga', 'calt', 'ccmp', 'locl', 'mark', 'mkmk'],
      })
    : brut;
  await fs.writeFile(pub('fonts/' + to), fichier);
}

// ---------- 3. Image du hero ----------
await fs.mkdir(pub('images/hero'), { recursive: true });
const heroSrc = pub('images/Paul3.jpeg');
for (const width of [1080, 2048]) {
  await sharp(heroSrc).resize({ width }).avif({ quality: 50, effort: 6 }).toFile(pub(`images/hero/paul3-${width}.avif`));
  await sharp(heroSrc).resize({ width }).webp({ quality: 72 }).toFile(pub(`images/hero/paul3-${width}.webp`));
}

const head = `<!--  Image du hero (élément LCP) : chargée en priorité, jamais en lazy  -->
<link rel="preload" as="image" type="image/avif" href="images/hero/paul3-1080.avif" media="(max-width: 767px)" fetchpriority="high">
<link rel="preload" as="image" type="image/avif" href="images/hero/paul3-2048.avif" media="(min-width: 768px)" fetchpriority="high">
<link rel="preload" as="font" type="font/woff2" href="fonts/inter-latin-wght-normal.woff2" crossorigin>
<style>${inlineCss}</style>`;
if (!html.includes('<!-- BUILD:HEAD -->')) throw new Error('Repère BUILD:HEAD manquant');
html = html.replace('<!-- BUILD:HEAD -->', head);

// ---------- 3b. Logos des assurances ----------
// Affichés en 98×72 px au plus, mais fournis jusqu'à 900 px de large : réduits à 2× la taille
// affichée (netteté sur écran Retina) : 44 → 29 Ko.
await fs.rm(pub('images/logos'), { recursive: true, force: true });
await fs.mkdir(pub('images/logos'), { recursive: true });
const logosFaits = new Map();
for (const m of [...html.matchAll(/<img src="(images\/[^"]+)"([^>]*class="brand-image")/g)]) {
  const source = m[1];
  if (!logosFaits.has(source)) {
    const nom = 'images/logos/' + path.basename(decodeURI(source)).replace(/\.[a-z]+$/i, '.avif');
    await sharp(pub(decodeURI(source))).resize({ width: 196, height: 144, fit: 'inside', withoutEnlargement: true }).avif({ quality: 60 }).toFile(pub(nom));
    logosFaits.set(source, nom);
  }
}
// Chargés juste après la page (data-src, voir src/js/site.js) : ils ne prennent plus de bande
// passante à l'image du hero. Dimensions fixées ici pour réserver leur place (pas de CLS).
for (const [source, nom] of logosFaits) {
  const { width, height } = await sharp(pub(nom)).metadata();
  html = html.replaceAll(`<img src="${source}"`, `<img width="${width}" height="${height}" data-src="${nom}"`);
}

// ---------- 4. Dimensions des images locales ----------
const imgRe = /<img\b[^>]*>/g;
const out = [];
let last = 0;
for (const m of html.matchAll(imgRe)) {
  let tag = m[0];
  const srcAttr = tag.match(/\ssrc="([^"]+)"/);
  if (srcAttr && !/^https?:/.test(srcAttr[1]) && !/\swidth=/.test(tag)) {
    const meta = await sharp(pub(decodeURI(srcAttr[1]))).metadata();
    tag = tag.replace('<img', `<img width="${meta.width}" height="${meta.height}"`);
  }
  out.push(html.slice(last, m.index), tag);
  last = m.index + m[0].length;
}
out.push(html.slice(last));
html = out.join('');

// ---------- 5. JavaScript ----------
if (!html.includes('<!-- BUILD:SCRIPT -->')) throw new Error('Repère BUILD:SCRIPT manquant');
html = html.replace('<!-- BUILD:SCRIPT -->', `<script>${js}</script>`);

// ---------- 6. HTML ----------
html = html
  .split('\n')
  .map((l) => l.trimStart())
  .filter((l) => l !== '')
  .join('\n');
html = html.replace(
  '<!DOCTYPE html>',
  '<!DOCTYPE html><!-- FICHIER GÉNÉRÉ : ne pas modifier ici. Modifier src/ puis lancer "npm run build" dans tools/. -->'
);

// Garde-fous : le tracking doit être présent.
for (const must of ['GTM-56FZQ6QB', '612942.tctm.co/t.js', 'nimbata_number', 'tel:+33423491054', 'utm_ville']) {
  if (!html.includes(must)) throw new Error(`Élément de tracking manquant après build : ${must}`);
}
// ... et les avis bien écrits en dur, sans widget externe.
if (!html.includes('class="gr-card"')) throw new Error('Section avis absente après build');
for (const banned of ['grwapi.net', 'featurable.com/assets', '{{AVIS_']) {
  if (html.includes(banned)) throw new Error(`Reste inattendu dans la page : ${banned}`);
}

await fs.writeFile(pub('index.html'), html);
console.log(`public/index.html : ${(html.length / 1024).toFixed(1)} Ko (dont CSS intégré ${(inlineCss.length / 1024).toFixed(1)} Ko)`);

// ---------- 7. Pages ville (src/data/villes.json) ----------
await genererVilles(root, html);

// ---------- 8. Pages de proximité (src/data/proximite.json) ----------
await genererProximite(root, html);
