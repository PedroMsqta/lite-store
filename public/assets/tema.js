/* Aplica a cor do site (escolhida no painel). Roda no <head>, antes de desenhar a página, para não piscar. */
(function(){
  var OK = { laranja:1, azul:1, verde:1, rosa:1, vermelho:1, branco:1 };
  function aplicar(t, soPrevia){ if (!OK[t]) t = 'branco'; document.documentElement.setAttribute('data-tema', t); if (soPrevia) return; try { localStorage.setItem('loja_tema', t); } catch(e){} }
  var salvo = 'branco'; try { salvo = localStorage.getItem('loja_tema') || 'branco'; } catch(e){}
  aplicar(salvo);
  window.Tema = { aplicar: aplicar };
  fetch('/api/publico', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(j){ if (j && j.corTema) aplicar(j.corTema); }).catch(function(){});
})();
