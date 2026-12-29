// Pages de proximité : public/<slug>/index.html (serrurier-a-proximite, -autour-de-moi, -pres-de-moi),
// pour les mots-clés de K-Proche (zone de 5 km autour de Firminy). Même principe que les pages ville :
// dérivées de la page validée, seuls les textes listés dans REMPLACEMENTS changent, tout le reste
// (textes, avis, design, tracking) suit la page principale. Si un texte de référence n'est plus trouvé,
// le build s'arrête.
import fs from 'node:fs/promises';
import path from 'node:path';
import { echappe, ecrirePage } from './villes.mjs';

// [texte exact dans la page principale, texte dans la page de proximité]
const REMPLACEMENTS = (p) => [
  ['<title>KPS Pose Serrurier</title>',
    `<title>${p.titre} – Firminy, 24h/24 en 15 min | KPS Pose</title>\n<meta name="robots" content="noindex">`],
  ['content="Serrurier à Saint-Étienne et environs,',
    `content="Serrurier ${p.terme}, à Firminy et alentours,`],
  // Bandeau : la zone de K-Proche est Firminy et 5 km autour. Texte choisi par K (29/12/2026).
  // Sans la classe "ville", le script utm_ville ne le modifie pas.
  ['<div class="disponible-text"><span dyn="ville" class="ville">Saint-Étienne &amp; environs</span> (42) 24h/7j</div>',
    '<div class="disponible-text">Basé à Firminy (42)</div>'],
  ['<h1 class="hero-title text-is-white">Serrurier<br>en 15 min chez vous</h1>',
    `<h1 class="hero-title text-is-white">Serrurier <span class="h1-ville">${p.h1},</span><br>${p.h1_fin}</h1>`],
  // Même réglage mobile que les pages ville : le terme tient sur une ligne, le bouton d'appel reste visible.
  ['</head>', '<style>.h1-ville{white-space:nowrap}@media screen and (max-width:479px){.hero-title.text-is-white{font-size:24px;line-height:34px}}</style>\n</head>'],
  ['<h2 class="text_align-center">Nos services principaux</h2>',
    `<h2 class="text_align-center">${p.services}</h2>`],
  ['<h3 class="heading-5">Chez vous en 15&nbsp;min</h3>',
    '<h3 class="heading-5">Depuis Firminy, chez vous en 15&nbsp;min</h3>'],
];

export async function genererProximite(root, pageHtml) {
  const { pages } = JSON.parse(await fs.readFile(path.join(root, 'src/data/proximite.json'), 'utf8'));
  for (const p of pages) {
    for (const c of ['slug', 'terme', 'titre', 'h1', 'h1_fin', 'services']) {
      if (!p[c]) throw new Error(`proximite.json : champ « ${c} » manquant (${p.slug || '?'})`);
    }
    const e = Object.fromEntries(Object.entries(p).map(([k, x]) => [k, echappe(x)]));
    await ecrirePage(root, pageHtml, REMPLACEMENTS(e), p.slug);
  }
}
