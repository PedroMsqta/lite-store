/* Monta o banner animado Dia/Noite dentro de um elemento. Uso: DayNight.montar(elemento) */
(function(){
'use strict';
function pontos(n){
  var h = '';
  for (var i = 0; i < n; i++) h += '<span style="left:' + (Math.random() * 100).toFixed(1) + '%;top:' + (Math.random() * 100).toFixed(1) + '%;animation-delay:' + (Math.random() * 3).toFixed(2) + 's"></span>';
  return h;
}
var PASSARO = '<svg class="dn-bird b#" viewBox="0 0 14 8" aria-hidden="true"><path class="wing" d="M0 6 Q7 -2 14 6 Q7 3 0 6Z" fill="#eef6ff"/></svg>';
var NUVEM = '<img src="assets/dn-cloud2.png" alt="" aria-hidden="true" draggable="false">';
var LUA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500Z" fill="#fff3b0"/><circle cx="11" cy="14" r="1.200" fill="#e6d68a"/><circle cx="15" cy="17.500" r="1" fill="#e6d68a"/><circle cx="8" cy="9.500" r=".8" fill="#e6d68a"/></svg>';

function montar(el, opc){
  opc = opc || {};
  el.classList.add('dn');
  el.innerHTML =
    '<div class="dn-pstars">' + pontos(26) + '</div>' +
    '<div class="dn-shoots"><i class="dn-shoot" style="top:18%;left:78%;animation-duration:6s;animation-delay:.2s"></i><i class="dn-shoot" style="top:34%;left:48%;animation-duration:8s;animation-delay:.6s"></i><i class="dn-shoot" style="top:10%;left:92%;animation-duration:7s;animation-delay:1s"></i></div>' +
    '<button type="button" class="dn-switch" aria-pressed="false" aria-label="Alternar dia e noite">' +
      '<div class="dn-track">' +
        '<div class="dn-stars">' + pontos(14) + '</div>' +
        '<div class="dn-tshoot"><i></i><i></i><i></i></div>' +
        '<div class="dn-moon">' + LUA + '</div>' +
        '<div class="dn-sun"></div>' +
        '<div class="dn-birds">' + PASSARO.replace('#', '1') + PASSARO.replace('#', '2') + PASSARO.replace('#', '3') + '</div>' +
        '<div class="dn-clouds"><div class="dn-ctrack">' + NUVEM + NUVEM + NUVEM + NUVEM + '</div></div>' +
      '</div>' +
      '<div class="dn-knob"></div>' +
    '</button>' +
    '<div class="dn-label"><span class="on" data-d>Dia</span><span data-n>Noite</span></div>';
  var btn = el.querySelector('.dn-switch'), ld = el.querySelector('[data-d]'), ln = el.querySelector('[data-n]');
  function estado(noite){
    el.classList.toggle('night', noite);
    btn.classList.toggle('night', noite); btn.classList.toggle('on', noite);
    btn.setAttribute('aria-pressed', noite ? 'true' : 'false');
    ld.classList.toggle('on', !noite); ln.classList.toggle('on', noite);
  }
  var noite = typeof opc.noite === 'boolean' ? opc.noite : false;
  estado(noite);
  btn.addEventListener('click', function(){ noite = !noite; estado(noite); });
}
window.DayNight = { montar: montar };
})();
