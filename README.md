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
- intègre `src/js/site.js` (slider, vidéos YouTube au clic, widgets d'avis différés) ;
- échoue si GTM, le suivi d'appels ou les liens `tel:` disparaissent.

## Tracking à ne jamais retirer

GTM-56FZQ6QB (haut du `<head>`), script `612942.tctm.co/t.js`, éléments `.nimbata_number`, liens `tel:+33…`, script `utm_ville`.
