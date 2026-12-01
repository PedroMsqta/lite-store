/**
 * tilt3d.js
 * Efeito 3D de inclinação nos cards (puro CSS vars + pointer)
 * Mantém a lógica leve e organizada.
 */
(function () {
  'use strict';

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (matchMedia('(hover: none)').matches) return;

  var MAX = 12; // graus máximos

  function bind(card) {
    if (card.dataset.tiltBound) return;
    card.dataset.tiltBound = '1';

    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--ry', (x * MAX) + 'deg');
      card.style.setProperty('--rx', (-y * MAX) + 'deg');
    });

    card.addEventListener('pointerleave', function () {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  }

  function scan() {
    document.querySelectorAll('.pcard, .card, .stat').forEach(bind);
  }

  // observa mudanças no DOM (quando os produtos são renderizados)
  var obs = new MutationObserver(function () {
    scan();
  });

  if (document.body) {
    obs.observe(document.body, { childList: true, subtree: true });
    scan();
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      obs.observe(document.body, { childList: true, subtree: true });
      scan();
    });
  }
})();
