/* Card de login 3D — usado na tela inicial (cliente) e no /admin */
(function(){
'use strict';
var E = UI.esc;

var SVG = {
  user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  mail:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  eye:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6"/></svg>',
  shield:'<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5Z"/><path d="m9 12 2 2 4-4"/></svg>',
  arrow:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  globe:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/></svg>'
};

function campo(id, tipo, icone, ph, auto, extra){
  var senha = tipo === 'password';
  return '<div class="fld piece">' +
    '<input id="' + id + '" type="' + tipo + '" placeholder="' + ph + '" autocomplete="' + auto + '"' + (extra || '') + ' required>' + SVG[icone] +
    (senha ? '<button type="button" class="eye" data-eye="' + id + '" aria-label="Mostrar senha">' + SVG.eye + '</button>' : '') +
  '</div>';
}

function marca(loja, admin){
  return '<div class="auth-brand d1 piece"><div class="brand-ic">' + (admin ? SVG.shield : UI.ICON.bolt) + '</div>' +
    '<div><b>' + E(loja.nomeLoja || 'Loja') + '</b><small>' + E(admin ? 'Painel do dono' : (loja.subtitulo || '')) + '</small></div>' +
    (admin ? '<span class="pill">ADMIN</span>' : '') + '</div>';
}

function htmlCliente(loja){
  return '' +
  '<section class="face front" aria-label="Entrar"><i class="shell"></i>' + marca(loja) +
    '<div class="d2 piece"><h1>Bem-vindo de <span>volta</span></h1><p class="sub">Entre na sua conta para ver produtos e planos.</p></div>' +
    '<form id="fEntrar" class="d3" novalidate>' +
      campo('eNome','text','user','Nome ou Gmail','username') +
      campo('eSenha','password','lock','Senha','current-password') +
      '<p class="err" id="eErr" role="alert"></p>' +
      '<button class="btn btn-primary btn-go piece" type="submit">Entrar ' + SVG.arrow + '</button>' +
    '</form>' +
    '<div class="d3"><div class="or piece">ou</div><div class="gwrap piece" id="gFront"></div></div>' +
    '<p class="swap d3 piece">Não tem uma conta? <button type="button" data-flip>Criar conta</button></p>' +
  '</section>' +
  '<section class="face back" aria-label="Criar conta"><i class="shell"></i>' + marca(loja) +
    '<div class="d2 piece"><h1>Criar <span>conta</span></h1><p class="sub">Leva menos de um minuto. É grátis.</p></div>' +
    '<form id="fCriar" class="d3" novalidate>' +
      campo('rNome','text','user','Nome de usuário','username',' maxlength="24"') +
      campo('rEmail','email','mail','Seu Gmail','email',' maxlength="254"') +
      campo('rSenha','password','lock','Senha (mín. 6 caracteres)','new-password',' maxlength="128"') +
      '<p class="err" id="rErr" role="alert"></p>' +
      '<button class="btn btn-primary btn-go piece" type="submit">Criar conta ' + SVG.arrow + '</button>' +
    '</form>' +
    '<p class="swap d3 piece">Já tem uma conta? <button type="button" data-flip>Entrar</button></p>' +
  '</section>';
}

function htmlAdmin(loja, temGoogle){
  return '' +
  '<section class="face front" aria-label="Entrar no painel"><i class="shell"></i>' + marca(loja, true) +
    '<div class="d2"><h1>Painel do <span>administrador</span></h1><p class="sub">Acesso restrito. Entre com o Gmail de administrador.</p></div>' +
    (temGoogle ? '<div class="d3"><div class="gwrap" id="gFront"></div></div>' :
      '<div class="info-box d3"><p>O login com Google ainda não foi ativado. Coloque o <code>clientId</code> em <code>google</code> no <code>config.json</code>.</p></div>') +
    '<p class="err" id="eErr" role="alert"></p>' +
    '<p class="swap d3">Só Gmails cadastrados como administrador conseguem entrar.</p>' +
  '</section>';
}

/* efeito 3D seguindo o mouse */
function ligarTilt(scene){
  var tilt = scene.querySelector('.tilt'), faces = scene.querySelectorAll('.face');
  if (!window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  var raf;
  document.addEventListener('pointermove', function(e){
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function(){
      var r = scene.getBoundingClientRect();
      var x = (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2);
      var y = (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2);
      x = Math.max(-1, Math.min(1, x)); y = Math.max(-1, Math.min(1, y));
      tilt.classList.add('live');
      tilt.style.setProperty('--ry', (x * 10).toFixed(2) + 'deg');
      tilt.style.setProperty('--rx', (-y * 8).toFixed(2) + 'deg');
      faces.forEach(function(f){
        f.style.setProperty('--gx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        f.style.setProperty('--gy', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      });
    });
  });
  document.addEventListener('pointerleave', function(){
    tilt.classList.remove('live'); tilt.style.setProperty('--rx','0deg'); tilt.style.setProperty('--ry','0deg');
  });
}

/* botão do Google: oficial quando configurado, aviso quando não */
function montarGoogle(el, clientId, aoReceber, redirectUri){
  if (!el) return;
  if (!clientId){
    el.innerHTML = '<button type="button" class="gbtn">' + SVG.globe + 'Entrar com Google</button>';
    el.firstChild.onclick = function(){ UI.toast('Login com Google ainda não foi ativado pelo dono da loja', true); };
    return;
  }
  el.innerHTML = '<button type="button" class="gbtn" disabled>Carregando Google…</button>';
  var s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
  s.onload = function(){
    try {
      // Modo redirect: no celular o Google abre na mesma aba e volta para o site (o pop-up travava em tela branca/erro 400).
      var cfg = { client_id: clientId, ux_mode: 'popup', callback: function(r){ aoReceber(r.credential); } };
      if (redirectUri && !window.LOJA_GITHUB){ cfg = { client_id: clientId, ux_mode: 'redirect', login_uri: location.origin + redirectUri }; }
      google.accounts.id.initialize(cfg);
      el.innerHTML = '';
      google.accounts.id.renderButton(el, { theme:'filled_black', size:'large', shape:'pill', text:'continue_with', logo_alignment:'center',
        width: Math.min(400, Math.max(200, el.clientWidth || 300)) });
    } catch(e){ el.innerHTML = ''; UI.toast('Não foi possível carregar o login do Google', true); }
  };
  s.onerror = function(){ el.innerHTML = '<p class="err">Não foi possível carregar o Google.</p>'; };
  document.head.appendChild(s);
}

/*
  AuthCard.montar({ modo:'cliente'|'admin', alvo: elemento, loja:{nomeLoja,subtitulo,googleClientId}, aoEntrar(token, resposta) })
*/
function montar(o){
  var admin = o.modo === 'admin', loja = o.loja || {};
  var temGoogle = !!loja.googleClientId;
  o.alvo.innerHTML =
    '<div class="orb o1"></div><div class="orb o2"></div>' +
    '<div class="scene"><div class="float"><div class="tilt"><div class="card3d" id="card3d">' +
      (admin ? htmlAdmin(loja, temGoogle) : htmlCliente(loja)) +
    '</div></div></div>' +
    (admin ? '<p class="foot-link"><a href="index.html">← Voltar para a loja</a></p>' : '') + '</div>';

  var scene = o.alvo.querySelector('.scene'), card = o.alvo.querySelector('#card3d');
  ligarTilt(scene);

  function virar(){
    card.classList.toggle('flip');
    var ladoAtivo = card.classList.contains('flip') ? '.back' : '.front';
    card.querySelectorAll('.face').forEach(function(f){ f.inert = !f.matches(ladoAtivo); });
    setTimeout(function(){ var i = card.querySelector(ladoAtivo + ' input'); if (i) i.focus({ preventScroll:true }); }, 650);
  }
  var costas = card.querySelector('.back'); if (costas) costas.inert = true;

  o.alvo.addEventListener('click', function(e){
    if (e.target.closest('[data-flip]')){ virar(); return; }
    var eye = e.target.closest('[data-eye]');
    if (eye){
      var inp = document.getElementById(eye.dataset.eye), ver = inp.type === 'password';
      inp.type = ver ? 'text' : 'password'; eye.innerHTML = ver ? SVG.eyeOff : SVG.eye;
      eye.setAttribute('aria-label', ver ? 'Esconder senha' : 'Mostrar senha');
    }
  });

  function erro(idErr, msg){
    document.getElementById(idErr).textContent = msg;
    var face = document.getElementById(idErr).closest('.face');
    face.classList.remove('shake'); void face.offsetWidth; face.classList.add('shake');
  }
  function carregando(form, sim){
    var b = form.querySelector('button[type=submit]');
    if (sim){ b.dataset.txt = b.innerHTML; b.innerHTML = '<span class="spin"></span>'; b.disabled = true; }
    else { b.innerHTML = b.dataset.txt || b.innerHTML; b.disabled = false; }
  }
  function sucesso(j){ o.aoEntrar(j.token, j); }
  if (o.erroInicial) setTimeout(function(){ erro('eErr', o.erroInicial); }, 400);

  var fEntrar = document.getElementById('fEntrar');
  if (fEntrar) fEntrar.addEventListener('submit', function(e){
    e.preventDefault();
    var f = e.target, nome = document.getElementById('eNome').value.trim(), senha = document.getElementById('eSenha').value;
    document.getElementById('eErr').textContent = '';
    var emailAdm = admin ? document.getElementById('eEmail').value.trim() : '';
    if (!nome || !senha || (admin && !emailAdm)) return erro('eErr', admin ? 'Preencha usuário, senha e Gmail' : 'Preencha nome ou Gmail e senha');
    carregando(f, true);
    var rota = admin ? 'admin/entrar' : 'auth/entrar', body = admin ? { usuario:nome, senha:senha, email:emailAdm } : { nome:nome, senha:senha };
    UI.api('POST', rota, body).then(sucesso).catch(function(err){ carregando(f, false); erro('eErr', err.message); });
  });

  var fCriar = document.getElementById('fCriar');
  if (fCriar) fCriar.addEventListener('submit', function(e){
    e.preventDefault();
    var nome = document.getElementById('rNome').value.trim(), email = document.getElementById('rEmail').value.trim(), senha = document.getElementById('rSenha').value;
    document.getElementById('rErr').textContent = '';
    if (nome.length < 3) return erro('rErr', 'O nome precisa ter pelo menos 3 caracteres');
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return erro('rErr', 'Digite um Gmail válido');
    if (senha.length < 6) return erro('rErr', 'A senha precisa ter pelo menos 6 caracteres');
    carregando(fCriar, true);
    UI.api('POST', 'auth/registrar', { nome:nome, email:email, senha:senha }).then(sucesso)
      .catch(function(err){ carregando(fCriar, false); erro('rErr', err.message); });
  });

  if (!admin || temGoogle){
    montarGoogle(document.getElementById('gFront'), loja.googleClientId, function(cred){
      UI.api('POST', admin ? 'admin/google' : 'auth/google', { credencial:cred }).then(sucesso)
        .catch(function(err){ erro('eErr', err.message); });
    }, o.googleRedirect);
  }
}

window.AuthCard = { montar: montar, montarGoogle: montarGoogle };
})();
