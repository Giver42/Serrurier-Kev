# KPS Pose Serrurier — landing page

Publiée par **Cloudflare Pages** depuis le dossier `public/` (branche `main`).

## Où modifier quoi

| Dossier | Rôle |
|---|---|
| `src/index.html`, `src/css/`, `src/js/site.js` | **Sources à modifier** (HTML, CSS Webflow, JavaScript natif) |
| `public/images/` | Images (la photo du hero `Paul3.jpeg` est la source des versions AVIF/WebP) |
| `public/_headers` | En-têtes HTTP : noindex, CSP, cache |
| `public/index.html`, `public/fonts/`, `public/images/hero/` | **Générés** par le build : ne pas modifier à la main |
| `tools/build.mjs` | Script de build |

Après toute modification de `src/` :

```
cd tools
npm ci
npm run build
```

puis committer `src/` **et** `public/`.

## Le build

- intègre le CSS utilisé (purgé + minifié) dans le `<head>` ;
- héberge les polices Inter / Lexend en WOFF2 ;
- génère l'image du hero en AVIF/WebP (1080 et 2048 px) et la précharge ;
- ajoute `width`/`height` aux images locales ;
- écrit les avis Google de `src/data/avis.json` dans la page (section avis + note du hero) ;
- intègre `src/js/site.js` (slider, vidéos YouTube au clic, carrousel d'avis) ;
- échoue si GTM, le suivi d'appels ou les liens `tel:` disparaissent.

## Pages ville

`src/data/villes.json` liste les villes. À chaque `npm run build`, `tools/villes.mjs` crée
`public/serrurier-<slug>/index.html` à partir de la page principale générée : seuls le title, la meta
description, le bandeau, le H1, le titre « Nos services » et l'étape 2 prennent le nom de la ville, et une
balise `<meta name="robots" content="noindex">` est ajoutée. Tout le reste (textes, avis, design, tracking)
suit automatiquement la page principale. Si un des textes repris change dans `src/index.html`, le build
s'arrête avec un message : mettre à jour la liste `REMPLACEMENTS` de `tools/villes.mjs`.

Ajouter une ville : une ligne dans `src/data/villes.json`, puis `npm run build`.

## Tracking à ne jamais retirer

GTM-56FZQ6QB (haut du `<head>`), script `612942.tctm.co/t.js`, éléments `.nimbata_number`, liens `tel:+33…`, script `utm_ville`.

## Avis Google

Les avis sont écrits en dur dans la page (aucun widget externe). `src/data/avis.json` est mis à jour
tous les 2 jours par la tâche GitHub `.github/workflows/avis.yml` (`tools/avis.mjs`, source : API Featurable) :

- rien d'anormal : publication directe sur `main` ;
- note en baisse, nombre d'avis en baisse ou nouvel avis à moins de 4 étoiles : PR « Avis Google à valider » ;
- API en panne ou réponse suspecte : la tâche échoue et la page garde les derniers avis valides.

Lancer à la main : onglet Actions > Avis Google > Run workflow.

Le bloc récapitulatif (nom, grandes étoiles, « 5 étoiles sur X avis », logo Google) est masqué mais conservé :
passer `AFFICHER_RESUME` à `true` dans `tools/avis.mjs` pour le réafficher.
