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

  // ----- Widgets d'avis externes, chargés sans ralentir l'affichage -----
  function loadScript(src) {
    var s = document.createElement('script');
    s.src = src;
    s.async = true;
    document.body.appendChild(s);
  }
  // Note Google du hero : après le chargement de la page.
  function afterLoad(fn) {
    var run = function () { ('requestIdleCallback' in window) ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 200); };
    if (document.readyState === 'complete') run(); else window.addEventListener('load', run);
  }
  if (document.querySelector('.review-widget_net')) {
    afterLoad(function () { loadScript('https://grwapi.net/widget.min.js'); });
  }
  // Avis Google (section plus bas) : quand la section approche de l'écran.
  var featurable = document.querySelector('[id^="featurable-"]');
  if (featurable) {
    var loadFeaturable = function () { loadScript('https://featurable.com/assets/bundle.js'); };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); loadFeaturable(); }
      }, { rootMargin: '200px 0px' });
      io.observe(featurable);
    } else {
      afterLoad(loadFeaturable);
    }
  }
})();
