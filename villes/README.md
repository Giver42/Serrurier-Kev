# Landing pages par ville

Un modèle unique, une page statique par ville : `public/serrurier-<slug>/index.html`.
Les pages générées sont versionnées : la PR montre exactement ce qui sera publié.

## Fichiers

- `modele.html` : structure de la page. Variables `{{ville}}`, `{{a_ville}}`, `{{de_ville}}`, `{{cp}}`, `{{dep}}`, `{{delai}}`, `{{voisines}}` (+ `{{title}}` et `{{description}}` calculés).
- `modele.css` : styles, mobile d'abord. Minifiés et insérés en ligne dans chaque page.
- `villes.json` : une fiche par ville.
- `build.mjs` : le générateur (Node 18+, sans dépendance).

## Ajouter ou modifier une ville

1. Ajouter/modifier la fiche dans `villes.json`.
2. `node villes/build.mjs`
3. Commit des fichiers générés + PR.

Ne jamais modifier à la main `public/serrurier-*/index.html` : la prochaine génération écraserait la modification.

## À ne pas casser

- GTM `GTM-56FZQ6QB` dans le `<head>`, script Nimbata `612942.tctm.co`, les liens `tel:` et les `span.nimbata_number`.
- `<meta name="robots" content="noindex">` (doublé par l'en-tête `X-Robots-Tag` de `public/_headers`). Ne jamais bloquer via robots.txt : AdsBot doit pouvoir visiter les pages.
- Fichiers de `public/lp/` servis avec un cache d'un an : pour changer une image ou la police, créer un fichier sous un nouveau nom.

## Contrôle à chaque modification

Lighthouse mobile (3 passages, médiane) sur l'URL de prévisualisation Cloudflare. Cibles : performance ≥ 95, LCP < 1,5 s, FCP < 1 s, TBT < 50 ms, CLS < 0,01, accessibilité et bonnes pratiques 100.
