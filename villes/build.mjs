// Génère une landing page statique par ville : public/serrurier-<slug>/index.html
// Usage : node villes/build.mjs   (Node 18+, aucune dépendance)
// Le CSS de modele.css est minifié et inséré en ligne dans chaque page.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const racine = join(ici, '..');
const modele = readFileSync(join(ici, 'modele.html'), 'utf8');
const { villes } = JSON.parse(readFileSync(join(ici, 'villes.json'), 'utf8'));

const echappe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const minifieCss = (css) => css
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .replace(/\s*([{}:;,>])\s*/g, '$1')
  .replace(/;}/g, '}')
  .trim();

const minifieHtml = (html) => html
  .replace(/<!--(?! Google Tag Manager| End Google Tag Manager| Emplacement)[\s\S]*?-->/g, '')
  .replace(/>\s+</g, '><')
  .replace(/\n\s+/g, '\n')
  .trim() + '\n';

// Logos assurances : la 2e série sert uniquement au défilement en boucle (masquée aux lecteurs d'écran).
const logos = [
  ['LogoGMF_1LogoGMF.avif', 'GMF', 225, 225], ['LogoMMA_1LogoMMA.avif', 'MMA', 394, 128],
  ['logoGROUPAMA_1logoGROUPAMA.avif', 'Groupama', 362, 139], ['LogoAG2R_1LogoAG2R.avif', 'AG2R La Mondiale', 225, 225],
  ['LogoGeneralli_1LogoGeneralli.avif', 'Generali', 241, 209], ['LogoAREAS_1LogoAREAS.avif', 'Areas', 232, 217],
  ['LogoALLIANZ.png', 'Allianz', 900, 400], ['LogoBPCE_1LogoBPCE.avif', 'BPCE', 403, 125],
  ['LogoBANQUEPOSTAKE_1LogoBANQUEPOSTAKE.avif', 'La Banque Postale', 227, 222],
  ['LogoCREDITMUTUELLE_1LogoCREDITMUTUELLE.avif', 'Crédit Mutuel', 285, 177], ['LogoMAAF_1LogoMAAF.avif', 'MAAF', 255, 197],
  ['LogoMATMUT_1LogoMATMUT.avif', 'Matmut', 529, 95], ['LogoAxa_1LogoAxa.avif', 'AXA', 148, 148],
];
const serie = (cache) => logos.map(([f, nom, w, h]) =>
  `<img src="/images/${f}" width="${w}" height="${h}" loading="lazy" alt="${cache ? '' : nom}"${cache ? ' aria-hidden="true"' : ''}>`).join('');
const logosHtml = serie(false) + serie(true);

const css = minifieCss(readFileSync(join(ici, 'modele.css'), 'utf8'));

const champs = ['slug', 'ville', 'a_ville', 'de_ville', 'cp', 'dep', 'delai', 'voisines'];
for (const v of villes) {
  for (const c of champs) if (!v[c]) throw new Error(`Champ « ${c} » manquant pour ${v.slug || JSON.stringify(v)}`);
  const donnees = {
    ...v,
    title: `Serrurier ${v.ville} (${v.cp}) – 24h/24, chez vous en ${v.delai} min | KPS Pose`,
    description: `Serrurier agréé ${v.a_ville} et alentours : ouverture de porte, dépannage et changement de serrure 24h/24 7j/7. Prix fixe annoncé au téléphone, appel gratuit.`,
  };
  let page = modele
    .replace('{{{css}}}', () => css)
    .replace('{{{logos}}}', () => logosHtml)
    .replace(/\{\{(\w+)\}\}/g, (m, cle) => {
      if (!(cle in donnees)) throw new Error(`Variable inconnue {{${cle}}} dans modele.html`);
      return echappe(donnees[cle]);
    });
  if (page.includes('{{')) throw new Error(`Variable non remplacée dans la page ${v.slug}`);
  page = minifieHtml(page);
  const dossier = join(racine, 'public', `serrurier-${v.slug}`);
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, 'index.html'), page);
  console.log(`✓ /serrurier-${v.slug}/  (${(Buffer.byteLength(page) / 1024).toFixed(1)} Ko)`);
}
