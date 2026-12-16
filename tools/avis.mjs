// Avis Google de la fiche KPS Pose Serrurier, écrits en dur dans la page.
//
// Deux usages :
//  - "node avis.mjs" (tâche GitHub tous les 2 jours, ou à la main) : lit les avis via l'API
//    Featurable (même source que l'ancien widget), les valide strictement et met à jour
//    src/data/avis.json. Rien ne s'exécute chez le visiteur : on ne récupère que du texte.
//  - build.mjs importe lireAvis() et renderAvis() pour générer la section et la note du hero.
//
// Sécurité :
//  - tout ce qui vient de l'API est validé (types, bornes, formats) ; au moindre doute le
//    script s'arrête SANS toucher avis.json, donc la page garde les derniers avis valides ;
//  - le texte est échappé au rendu (aucune balise ne peut passer) ;
//  - les liens vers Google sont construits ici, à partir d'un identifiant de fiche vérifié ;
//  - aucun secret : l'identifiant du widget est déjà public.
//
// Garde-fous de publication (sortie "mode" pour la tâche GitHub) :
//  - "publish"  : avis nouveaux ou modifiés, rien d'anormal -> publication automatique ;
//  - "review"   : la note baisse, le nombre d'avis baisse, ou un nouvel avis a moins de
//                 4 étoiles -> la tâche ouvre une PR à valider au lieu de publier ;
//  - "nochange" : rien de nouveau.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WIDGET_ID = '857a1d72-cb51-4b70-b9e1-afdf95f3f786';
const API_URL = `https://api.featurable.com/v1/widgets/${WIDGET_ID}`;
const NB_AVIS_AFFICHES = 24;
const NOTE_MIN_AFFICHEE = 4; // même réglage que l'ancien widget (4 et 5 étoiles)
const MAX_OCTETS_REPONSE = 2_000_000;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const AVIS_JSON = path.join(root, 'src/data/avis.json');

// ---------- Validation ----------
const fail = (msg) => {
  throw new Error(`Avis refusés : ${msg}`);
};
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isNum = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,100}$/;
const REVIEW_ID_RE = /^[A-Za-z0-9_-]{10,300}$/;

// Retire les caractères de contrôle et d'inversion de sens d'écriture (texte piégé).
function nettoyer(s) {
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩﻿]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Featurable renvoie "(Translated by Google) <traduction>\n\n(Original)\n<texte du client>" :
// on garde uniquement le texte d'origine, sans modification.
function texteOriginal(comment) {
  const m = comment.match(/\((?:Original|Version originale)\)\n/);
  if (m) return comment.slice(m.index + m[0].length);
  return comment.replace(/^\((?:Translated by Google|Traduit par Google)\)\s*/, '');
}

function dateValide(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v)) return false;
  const t = Date.parse(v);
  return Number.isFinite(t) && t > Date.UTC(2010, 0, 1) && t < Date.now() + 86_400_000;
}

// Réponse brute de l'API -> données propres (lève une erreur au moindre écart).
export function depuisApi(api) {
  if (!api || typeof api !== 'object') fail('réponse vide');
  if (api.success !== true) fail('success !== true');
  if (api.widget !== WIDGET_ID) fail('identifiant de widget inattendu');
  if (!isNum(api.averageRating, 1, 5)) fail('note moyenne invalide');
  if (!isInt(api.totalReviewCount, 1, 100_000)) fail('nombre total d\'avis invalide');
  const pm = typeof api.profileUrl === 'string' && api.profileUrl.match(/^https:\/\/search\.google\.com\/local\/writereview\?placeid=([A-Za-z0-9_-]+)$/);
  if (!pm || !PLACE_ID_RE.test(pm[1])) fail('lien de fiche Google inattendu');
  if (!Array.isArray(api.reviews) || api.reviews.length === 0 || api.reviews.length > 500) fail('liste d\'avis invalide');

  const ids = new Set();
  const tous = api.reviews.map((r, i) => {
    const at = `avis n°${i + 1}`;
    if (!r || typeof r !== 'object') fail(`${at} : format`);
    if (typeof r.reviewId !== 'string' || !REVIEW_ID_RE.test(r.reviewId)) fail(`${at} : identifiant`);
    if (ids.has(r.reviewId)) fail(`${at} : doublon`);
    ids.add(r.reviewId);
    if (!isInt(r.starRating, 1, 5)) fail(`${at} : note`);
    if (!dateValide(r.createTime)) fail(`${at} : date`);
    const nom = typeof r.reviewer?.displayName === 'string' ? nettoyer(r.reviewer.displayName) : '';
    if (!nom || nom.length > 80) fail(`${at} : nom`);
    if (r.comment != null && (typeof r.comment !== 'string' || r.comment.length > 10_000)) fail(`${at} : texte`);
    const texte = r.comment ? nettoyer(texteOriginal(r.comment)) : '';
    if (texte.length > 5_000) fail(`${at} : texte trop long`);
    return { id: r.reviewId, nom, note: r.starRating, date: r.createTime, texte };
  });

  const affiches = tous
    .filter((a) => a.note >= NOTE_MIN_AFFICHEE && a.texte)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, NB_AVIS_AFFICHES);
  if (affiches.length < 3) fail('moins de 3 avis affichables');

  return {
    placeId: pm[1],
    note: Math.round(api.averageRating * 10) / 10,
    total: api.totalReviewCount,
    idsSousQuatre: tous.filter((a) => a.note < 4).map((a) => a.id).sort(),
    avis: affiches,
  };
}

// Vérifie avis.json (aussi au build : un fichier modifié à la main passe les mêmes contrôles).
export function verifierFichier(d) {
  if (!d || typeof d !== 'object') fail('avis.json illisible');
  if (typeof d.placeId !== 'string' || !PLACE_ID_RE.test(d.placeId)) fail('placeId');
  if (!isNum(d.note, 1, 5)) fail('note');
  if (!isInt(d.total, 1, 100_000)) fail('total');
  if (!Array.isArray(d.idsSousQuatre) || !d.idsSousQuatre.every((id) => typeof id === 'string' && REVIEW_ID_RE.test(id))) fail('idsSousQuatre');
  if (!Array.isArray(d.avis) || d.avis.length < 3 || d.avis.length > 50) fail('liste d\'avis');
  for (const a of d.avis) {
    if (typeof a.id !== 'string' || !REVIEW_ID_RE.test(a.id)) fail('id');
    if (typeof a.nom !== 'string' || !a.nom || a.nom.length > 80) fail('nom');
    if (!isInt(a.note, 1, 5)) fail('note d\'un avis');
    if (!dateValide(a.date)) fail('date');
    if (typeof a.texte !== 'string' || !a.texte || a.texte.length > 5_000) fail('texte');
  }
  return d;
}

export async function lireAvis() {
  return verifierFichier(JSON.parse(await fs.readFile(AVIS_JSON, 'utf8')));
}

// ---------- Rendu HTML ----------
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const noteFr = (n) => n.toFixed(1).replace('.', ',');
// "5/5" ou "4,8/5" dans les textes de la page.
export const noteCourte = (n) => (Number.isInteger(n) ? String(n) : noteFr(n));

// Même calcul que dans src/js/site.js (qui remet la date à jour à l'affichage).
export function ilYa(dateIso, now = Date.now()) {
  const j = Math.max(0, Math.floor((now - Date.parse(dateIso)) / 86_400_000));
  if (j < 1) return "aujourd'hui";
  if (j < 2) return 'hier';
  if (j < 7) return `il y a ${j} jours`;
  if (j < 14) return 'il y a une semaine';
  if (j < 30) return `il y a ${Math.floor(j / 7)} semaines`;
  if (j < 60) return 'il y a un mois';
  if (j < 365) return `il y a ${Math.floor(j / 30)} mois`;
  if (j < 730) return 'il y a un an';
  return `il y a ${Math.floor(j / 365)} ans`;
}

const etoiles = (n, label, cls = 'gr-stars') =>
  `<span class="${cls}" role="img" aria-label="${esc(label)}"><span class="gr-w${Math.round(n * 2) * 5}"></span></span>`;
const logoG = '<svg class="gr-g" width="18" height="18" aria-hidden="true"><use href="#gr-g"></use></svg>';
const SYMBOLE_G =
  '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="gr-g" viewBox="0 0 48 48">' +
  '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
  '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
  '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
  '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>' +
  '</symbol></svg>';

// Logo Google (wordmark) aux couleurs officielles, en SVG intégré : aucune requête, aucune police.
// Tracé : gilbarbara/logos (CC0), couleurs remplacées par celles de Google.
const LOGO_GOOGLE =
  '<svg class="gr-gw" viewBox="0 0 512 168" width="116" height="38" role="img" aria-label="Google">' +
  '<path fill="#EA4335" d="M496.1,102.7 L510.3,112.1 C505.6,118.9 494.6,130.6 475.6,130.6 C451.9,130.6 434.3,112.3 434.3,89 C434.3,64.2 452.1,47.4 473.6,47.4 C495.2,47.4 505.8,64.5 509.2,73.8 L511.1,78.6 L455.4,101.6 C459.6,110 466.2,114.2 475.6,114.2 C484.9,114.2 491.4,109.6 496.1,102.7 L496.1,102.7 Z M452.4,87.7 L489.6,72.2 C487.5,67 481.4,63.4 474.1,63.4 C464.8,63.4 451.9,71.6 452.4,87.7 L452.4,87.7 Z"/><path fill="#34A853" d="M407.4,4.9 L425.3,4.9 L425.3,126.8 L407.4,126.8 L407.4,4.9 L407.4,4.9 Z"/><path fill="#4285F4" d="M379.1,50.6 L396.4,50.6 L396.4,124.6 C396.4,155.3 378.3,168 356.9,168 C336.7,168 324.6,154.4 320,143.4 L335.9,136.7 C338.8,143.5 345.7,151.6 356.9,151.6 C370.7,151.6 379.1,143 379.1,127.1 L379.1,121.1 L378.5,121.1 C374.4,126.1 366.5,130.6 356.6,130.6 C335.8,130.6 316.7,112.5 316.7,89.1 C316.7,65.6 335.8,47.3 356.6,47.3 C366.5,47.3 374.4,51.7 378.5,56.6 L379.1,56.6 L379.1,50.6 L379.1,50.6 Z M380.4,89.1 C380.4,74.4 370.6,63.7 358.1,63.7 C345.5,63.7 335,74.4 335,89.1 C335,103.6 345.5,114.1 358.1,114.1 C370.6,114.2 380.4,103.6 380.4,89.1 L380.4,89.1 Z"/><path fill="#EA4335" d="M218.2,88.8 C218.2,112.8 199.5,130.4 176.6,130.4 C153.7,130.4 135,112.7 135,88.8 C135,64.7 153.7,47.1 176.6,47.1 C199.5,47.1 218.2,64.7 218.2,88.8 L218.2,88.8 Z M200,88.8 C200,73.8 189.2,63.6 176.6,63.6 C164,63.6 153.2,73.8 153.2,88.8 C153.2,103.6 164,114 176.6,114 C189.2,114 200,103.6 200,88.8 L200,88.8 Z"/><path fill="#FBBC05" d="M309.1,89 C309.1,113 290.4,130.6 267.5,130.6 C244.6,130.6 225.9,113 225.9,89 C225.9,64.9 244.6,47.4 267.5,47.4 C290.4,47.4 309.1,64.8 309.1,89 L309.1,89 Z M290.9,89 C290.9,74 280,63.7 267.4,63.7 C254.8,63.7 244,74 244,89 C244,103.8 254.8,114.2 267.4,114.2 C280.1,114.2 290.9,103.7 290.9,89 L290.9,89 Z"/><path fill="#4285F4" d="M66.6,112.3 C40.5,112.3 20.1,91.3 20.1,65.2 C20.1,39.1 40.5,18 66.6,18 C80.7,18 90.9,23.6 98.5,30.7 L111.1,18.1 C100.5,8 86.3,0.3 66.6,0.3 C30.8,0.3 0.7,29.4 0.7,65.2 C0.7,100.9 30.8,130.1 66.6,130.1 C85.9,130.1 100.5,123.7 111.9,111.9 C123.6,100.2 127.2,83.7 127.2,70.4 C127.2,66.2 126.7,61.9 126.1,58.8 L66.6,58.8 L66.6,76.1 L109,76.1 C107.8,86.9 104.3,94.3 99.3,99.4 C93.2,105.5 83.5,112.3 66.6,112.3 L66.6,112.3 L66.6,112.3 Z"/>' +
  '</svg>';

function couleurAvatar(nom) {
  let h = 0;
  for (const c of nom) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return `gr-c${h % 6}`;
}

// Pas de lien sortant sur la page (choix de K) : placeId est gardé pour une éventuelle FAQ.

// Bloc récapitulatif (nom, grandes étoiles, "5 étoiles sur X avis", logo Google).
// Retiré de la page à la demande de K (2026-12-15) mais conservé pour une réutilisation :
// passer AFFICHER_RESUME à true pour le réafficher (son CSS est toujours dans src/css/avis.css).
const AFFICHER_RESUME = false;
export function renderResume(d) {
  return `<div class="gr-sum">
<div class="gr-sum-name">KPS Pose Serrurier</div>
${etoiles(d.note, `Note moyenne : ${noteFr(d.note)} sur 5`, 'gr-stars gr-stars-lg')}
<p class="gr-sum-text">${noteCourte(d.note)} étoiles sur <strong>${d.total} avis</strong></p>
${LOGO_GOOGLE}
</div>`;
}

// Remplace les repères de src/index.html par le contenu généré.
export function renderAvis(html, d, now = Date.now()) {
  const cartes = d.avis
    .map((a, i) => {
      const jour = a.date.slice(0, 10);
      return `<li class="gr-card">
<div class="gr-head"><span class="gr-av ${couleurAvatar(a.nom)}" aria-hidden="true">${esc([...a.nom][0].toUpperCase())}</span><span class="gr-name">${esc(a.nom)}</span>${logoG}</div>
<div class="gr-rate">${etoiles(a.note, `Note : ${a.note} sur 5`)}<time class="gr-date" datetime="${jour}">${ilYa(a.date, now)}</time></div>
<p class="gr-text" id="gr-t${i}">${esc(a.texte)}</p>
<button class="gr-more" type="button" aria-expanded="false" aria-controls="gr-t${i}">Voir plus</button>
</li>`;
    })
    .join('\n');

  // Même note que le hero, sous le titre de la section (pas de lien : on est déjà dans la section).
  const note = `<div class="gr-note">${logoG}<span class="gr-hero-note">${noteFr(d.note)}</span>${etoiles(d.note, `Note Google : ${noteFr(d.note)} sur 5`)}<span>${d.total} avis Google</span></div>`;

  const section = `${SYMBOLE_G}
${note}
<div class="gr">
${AFFICHER_RESUME ? renderResume(d) : ''}
<div class="gr-carousel">
<button class="gr-nav gr-prev" type="button" aria-label="Avis précédents" disabled><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
<ul class="gr-track" tabindex="0" aria-label="Avis Google de KPS Pose Serrurier">
${cartes}
</ul>
<button class="gr-nav gr-next" type="button" aria-label="Avis suivants"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
</div>
</div>`;

  const hero = `<a class="gr-hero" href="#Avis">${logoG}<span class="gr-hero-note">${noteFr(d.note)}</span>${etoiles(d.note, `Note Google : ${noteFr(d.note)} sur 5`)}<span class="gr-hero-count">${d.total} avis Google</span></a>`;

  // {{AVIS_NOTE}} et {{AVIS_TOTAL}} sont facultatifs : utilisables dans n'importe quel texte de src/index.html.
  for (const marker of ['<!-- BUILD:AVIS -->', '<!-- BUILD:AVIS_HERO -->']) {
    if (!html.includes(marker)) throw new Error(`Repère ${marker} manquant dans src/index.html`);
  }
  return html
    .replace('<!-- BUILD:AVIS -->', section)
    .replace('<!-- BUILD:AVIS_HERO -->', hero)
    .replaceAll('{{AVIS_NOTE}}', noteCourte(d.note))
    .replaceAll('{{AVIS_TOTAL}}', String(d.total));
}

// ---------- Mise à jour (tâche GitHub) ----------
async function telecharger() {
  const res = await fetch(API_URL, { redirect: 'error', signal: AbortSignal.timeout(20_000), headers: { accept: 'application/json' } });
  if (!res.ok) fail(`HTTP ${res.status}`);
  if (!/^application\/json\b/.test(res.headers.get('content-type') || '')) fail('réponse non JSON');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_OCTETS_REPONSE) fail('réponse trop volumineuse');
  return JSON.parse(buf.toString('utf8'));
}

const sansDate = (d) => JSON.stringify({ ...d, miseAJour: undefined });

async function main() {
  // --depuis <fichier> : rejoue une réponse enregistrée (tests en local).
  const i = process.argv.indexOf('--depuis');
  const api = i > -1 ? JSON.parse(await fs.readFile(process.argv[i + 1], 'utf8')) : await telecharger();
  const neuf = depuisApi(api);

  let ancien = null;
  try {
    ancien = verifierFichier(JSON.parse(await fs.readFile(AVIS_JSON, 'utf8')));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }

  const raisons = [];
  if (ancien) {
    if (neuf.note < ancien.note) raisons.push(`la note baisse (${noteFr(ancien.note)} -> ${noteFr(neuf.note)})`);
    if (neuf.total < ancien.total) raisons.push(`le nombre d'avis baisse (${ancien.total} -> ${neuf.total})`);
    const nouveauxBas = neuf.idsSousQuatre.filter((id) => !ancien.idsSousQuatre.includes(id));
    if (nouveauxBas.length) raisons.push(`${nouveauxBas.length} nouvel(s) avis à moins de 4 étoiles`);
  }

  const contenu = { source: `Featurable, widget ${WIDGET_ID} (fiche Google KPS Pose Serrurier)`, miseAJour: new Date().toISOString(), ...neuf };
  const mode = ancien && sansDate(ancien) === sansDate(contenu) ? 'nochange' : raisons.length ? 'review' : 'publish';
  if (mode !== 'nochange') {
    await fs.mkdir(path.dirname(AVIS_JSON), { recursive: true });
    await fs.writeFile(AVIS_JSON, JSON.stringify(contenu, null, 2) + '\n');
  }

  const resume = `${mode} : note ${noteFr(neuf.note)}, ${neuf.total} avis, ${neuf.avis.length} affichés${raisons.length ? ' ; ' + raisons.join(' ; ') : ''}`;
  console.log(resume);
  if (process.env.GITHUB_OUTPUT) {
    await fs.appendFile(process.env.GITHUB_OUTPUT, `mode=${mode}\nraisons=${raisons.join(' ; ').replace(/\n/g, ' ')}\n`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
