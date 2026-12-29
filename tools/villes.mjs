// Pages ville : public/serrurier-<slug>/index.html, dérivées de la page validée (public/index.html
// tel que généré par build.mjs). Seuls les textes listés dans REMPLACEMENTS changent ; tout le reste
// (textes, avis, design, tracking) est strictement identique à la page principale.
// Si un texte de référence n'est plus trouvé (page modifiée), le build s'arrête : il faut alors
// mettre à jour REMPLACEMENTS plutôt que de publier une page ville incohérente.
import fs from 'node:fs/promises';
import path from 'node:path';

export const echappe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// [texte exact dans la page principale, texte dans la page ville]
const REMPLACEMENTS = (v) => [
  ['<title>KPS Pose Serrurier</title>',
    `<title>Serrurier ${v.ville} (${v.cp}) – 24h/24, en 15 min | KPS Pose</title>\n<meta name="robots" content="noindex">`],
  ['content="Serrurier à Saint-Étienne et environs,',
    `content="Serrurier ${v.a_ville} et environs,`],
  // Bandeau : la ville est déjà dans le H1, le bandeau dit simplement « 24h/7j » (choix de K, 16/12/2026).
  // Sans la classe "ville", le script utm_ville ne le modifie pas.
  ['<div class="disponible-text"><span dyn="ville" class="ville">Saint-Étienne &amp; environs</span> (42) 24h/7j</div>',
    '<div class="disponible-text">24h/7j</div>'],
  ['<h1 class="hero-title text-is-white">Serrurier<br>en 15 min chez vous</h1>',
    `<h1 class="hero-title text-is-white">Serrurier <span class="h1-ville">${v.a_ville}</span><br>en 15 min chez vous</h1>`],
  // Titre un peu plus petit sur mobile : le nom de ville tient sur une ligne et le bouton d'appel reste visible.
  // Noms très longs (« à Saint-Just-Saint-Rambert ») : 21 px pour tenir sur un écran de 360 px.
  ['</head>', `<style>.h1-ville{white-space:nowrap}@media screen and (max-width:479px){.hero-title.text-is-white{${v.a_ville.length > 24 ? 'font-size:21px;line-height:30px' : 'font-size:24px;line-height:34px'}}}</style>\n</head>`],
  ['<h2 class="text_align-center">Nos services principaux</h2>',
    `<h2 class="text_align-center">Nos services ${v.a_ville}</h2>`],
  ['<h3 class="heading-5">Chez vous en 15&nbsp;min</h3>',
    `<h3 class="heading-5">Chez vous ${v.a_ville} en 15&nbsp;min</h3>`],
];

// Les chemins relatifs (images/, fonts/) deviennent ../ puisque la page est un niveau plus bas.
export const cheminsRelatifs = (html) => html
  .replace(/(["(])(images|fonts)\//g, '$1../$2/')          // src="…, href="…, url(…, image-set("…
  .replace(/(srcset="[^"]*,\s*)(images)\//g, '$1../$2/');  // 2e entrée d'un srcset

export async function genererVilles(root, pageHtml) {
  const { villes } = JSON.parse(await fs.readFile(path.join(root, 'src/data/villes.json'), 'utf8'));
  for (const v of villes) {
    for (const c of ['slug', 'ville', 'a_ville', 'cp', 'dep']) {
      if (!v[c]) throw new Error(`villes.json : champ « ${c} » manquant (${v.slug || '?'})`);
    }
    const e = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, echappe(x)]));
    await ecrirePage(root, pageHtml, REMPLACEMENTS(e), `serrurier-${v.slug}`);
  }
}

// Écrit public/<dossier>/index.html : applique les remplacements (chacun doit être trouvé une seule fois),
// corrige les chemins relatifs et vérifie que le tracking et le noindex sont bien là.
// Utilisé aussi par les pages de proximité (tools/proximite.mjs).
export async function ecrirePage(root, pageHtml, remplacements, dossierPage) {
  let html = pageHtml;
  for (const [avant, apres] of remplacements) {
    const n = html.split(avant).length - 1;
    if (n !== 1) throw new Error(`Page ${dossierPage} : « ${avant} » trouvé ${n} fois au lieu d'une. Mettre à jour tools/villes.mjs ou tools/proximite.mjs.`);
    html = html.replace(avant, () => apres);
  }
  html = cheminsRelatifs(html);
  const reste = html.match(/["(,]\s*(?:images|fonts)\//);
  if (reste) throw new Error(`Page ${dossierPage} : chemin relatif non corrigé (${reste[0]})`);
  for (const must of ['GTM-56FZQ6QB', '612942.tctm.co/t.js', 'nimbata_number', 'tel:+33423491054', 'name="robots" content="noindex"']) {
    if (!html.includes(must)) throw new Error(`Page ${dossierPage} : élément manquant ${must}`);
  }
  const dossier = path.join(root, 'public', dossierPage);
  await fs.mkdir(dossier, { recursive: true });
  await fs.writeFile(path.join(dossier, 'index.html'), html);
  console.log(`public/${dossierPage}/index.html : ${(html.length / 1024).toFixed(1)} Ko`);
}
