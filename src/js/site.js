// JavaScript du site, en natif (remplace jQuery + webflow.js).
// Inséré dans la page par tools/build.mjs.
(function () {
  // ----- Slider vidéo (2 vidéos, flèches gauche/droite, en boucle) -----
  document.querySelectorAll('.w-slider').forEach(function (slider) {
    var slides = slider.querySelectorAll('.w-slide');
    if (!slides.length) return;
    var index = 0;
    function show(i) {
      index = (i + slides.length) % slides.length;
      slides.forEach(function (slide, n) {
        slide.style.transform = 'translateX(' + (-100 * index) + '%)';
        slide.setAttribute('aria-hidden', n === index ? 'false' : 'true');
      });
    }
    function bind(selector, step) {
      var el = slider.querySelector(selector);
      if (!el) return;
      el.addEventListener('click', function () { show(index + step); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(index + step); }
      });
    }
    bind('.w-slider-arrow-left', -1);
    bind('.w-slider-arrow-right', 1);
    show(0);
  });

  // ----- Vidéos YouTube : le lecteur n'est chargé qu'au clic -----
  function play(box) {
    box.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + box.dataset.id +
      '?autoplay=1&rel=0" title="Vidéo KPS Pose Serrurier" allow="autoplay;encrypted-media" allowfullscreen ' +
      'style="position:absolute;inset:0;width:100%;height:100%;border:none"></iframe>';
    box.removeAttribute('role');
    box.removeAttribute('tabindex');
  }
  document.querySelectorAll('[data-id][role="button"]').forEach(function (box) {
    box.addEventListener('click', function () { play(box); });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(box); }
    });
  });

  // ----- Avis Google (écrits en dur dans la page) -----
  // Lancé après le chargement, quand le navigateur est libre : rien ici ne doit retarder
  // l'affichage (la place du bouton "Voir plus" est déjà réservée, donc aucun décalage).
  function initAvis() {
    // Date relative recalculée à l'affichage (même calcul que tools/avis.mjs).
    function ilYa(iso) {
      var j = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 864e5));
      if (j < 1) return "aujourd'hui";
      if (j < 2) return 'hier';
      if (j < 7) return 'il y a ' + j + ' jours';
      if (j < 14) return 'il y a une semaine';
      if (j < 30) return 'il y a ' + Math.floor(j / 7) + ' semaines';
      if (j < 60) return 'il y a un mois';
      if (j < 365) return 'il y a ' + Math.floor(j / 30) + ' mois';
      if (j < 730) return 'il y a un an';
      return 'il y a ' + Math.floor(j / 365) + ' ans';
    }
    document.querySelectorAll('.gr-date').forEach(function (t) {
      var d = t.getAttribute('datetime');
      if (d && !isNaN(Date.parse(d))) t.textContent = ilYa(d + 'T12:00:00Z');
    });
    // "Voir plus" : affiché seulement si le texte dépasse 3 lignes (sa place est déjà réservée).
    document.querySelectorAll('.gr-more').forEach(function (btn) {
      var text = document.getElementById(btn.getAttribute('aria-controls'));
      if (!text) return;
      if (text.scrollHeight > text.clientHeight + 1) btn.classList.add('gr-on');
      btn.addEventListener('click', function () {
        var open = text.classList.toggle('gr-open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = open ? 'Voir moins' : 'Voir plus';
      });
    });
    // Flèches du carrousel (ordinateur) ; sur mobile, défilement au doigt.
    document.querySelectorAll('.gr-carousel').forEach(function (c) {
      var track = c.querySelector('.gr-track');
      var prev = c.querySelector('.gr-prev');
      var next = c.querySelector('.gr-next');
      function update() {
        prev.disabled = track.scrollLeft < 4;
        next.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 4;
      }
      function go(dir) {
        var card = track.querySelector('.gr-card');
        var step = card ? card.getBoundingClientRect().width + 16 : 300;
        track.scrollBy({ left: dir * step * Math.max(1, Math.floor(track.clientWidth / step)), behavior: 'smooth' });
      }
      prev.addEventListener('click', function () { go(-1); });
      next.addEventListener('click', function () { go(1); });
      track.addEventListener('scroll', update, { passive: true });
      update();
    });
  }
  var idle = function () { ('requestIdleCallback' in window) ? requestIdleCallback(initAvis, { timeout: 2000 }) : setTimeout(initAvis, 200); };
  if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle);
})();

// Logos des assurances : chargés une fois la page chargée (image du hero comprise),
// pour laisser toute la bande passante à l'image du hero (LCP).
addEventListener('load', function () {
  document.querySelectorAll('img[data-src]').forEach(function (img) { img.src = img.dataset.src; });
});
