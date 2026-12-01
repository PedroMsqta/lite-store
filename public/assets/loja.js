(function(){
'use strict';
var KEY = 'loja_cliente', E = UI.esc, M = UI.money;
var eu = null, loja = null, produtos = [], pedidos = [];
var view = 'inicio', sortMode = 'todos', query = '', catAtiva = '', categorias = [];
var setMenu = UI.ligarMenu();

var STATUS = {
  pendente:['warn','Pendente'], pago:['info','Pago'], entregue:['ok','Entregue'], cancelado:['bad','Cancelado']
};

function sair(){ UI.lsSet(KEY, null); location.replace('index.html'); }
function tratarErro(err){ if (err.status === 401) return sair(); UI.toast(err.message, true); }

function carregar(){
  return Promise.all([
    UI.api('GET','eu',null,KEY), UI.api('GET','loja',null,KEY), UI.api('GET','pedidos',null,KEY)
  ]).then(function(r){ eu = r[0]; loja = r[1].config; produtos = r[1].produtos; pedidos = r[2]; });
}

function minPrice(p){ return Math.min.apply(null, p.planos.map(function(x){ return Number(x.preco) || 0; })); }
function wppLink(txt){ var d = String(loja.whatsapp || '').replace(/\D/g,''); return d ? 'https://wa.me/' + d + (txt ? '?text=' + encodeURIComponent(txt) : '') : ''; }

function filtrados(){
  var list = produtos.slice();
  if (query){
    var q = query.toLowerCase();
    list = list.filter(function(p){
      return (p.nome + ' ' + p.descricao + ' ' + (p.categoria||'') + ' ' + p.planos.map(function(x){ return x.nome; }).join(' ')).toLowerCase().indexOf(q) > -1;
    });
  }
  if (catAtiva) list = list.filter(function(p){ return p.categoria === catAtiva; });
  if (sortMode === 'destaque') list = list.filter(function(p){ return p.destaque; });
  if (sortMode === 'menor') list.sort(function(a,b){ return minPrice(a) - minPrice(b); });
  if (sortMode === 'maior') list.sort(function(a,b){ return minPrice(b) - minPrice(a); });
  return list;
}

function cardHTML(p){
  var plans = p.planos.map(function(pl, i){ return '<button type="button" data-i="' + i + '"' + (i === 0 ? ' class="on"' : '') + '>' + E(pl.nome) + '</button>'; }).join('');
  return '<article class="pcard glass" data-id="' + E(p.id) + '">' +
    (UI.okUrl(p.imagem) ? UI.midia(p.imagem) : '') +
    '<div class="p-head">' + (UI.okUrl(p.imagem) ? '' : UI.avatar(p.nome)) + '<div style="min-width:0"><h3>' + E(p.nome) + '</h3><div class="tags">' +
      (p.destaque ? '<span class="badge hot">Destaque</span>' : '<span class="badge ok">Disponível</span>') +
      (p.categoria ? '<span class="badge info">' + E(p.categoria) + '</span>' : '') + '</div></div></div>' +
    (p.descricao ? '<p class="p-desc">' + E(p.descricao) + '</p>' : '') +
    (p.tempo !== false && p.planos.length > 1 ? '<div class="p-plans" role="group" aria-label="Planos">' + plans + '</div>' : '') +
    '<div class="p-price"><b>' + M(p.planos[0].preco) + '</b>' + (p.tempo === false ? '' : '<span>/ ' + E(p.planos[0].nome) + '</span>') + '</div>' +
    '<button type="button" class="btn btn-primary p-buy">' + UI.ICON.wpp + 'Comprar</button>' +
  '</article>';
}
function vazio(t, s){ return '<div class="empty" style="grid-column:1/-1"><b>' + E(t) + '</b>' + E(s) + '</div>'; }

function render(){
  montarCats();
  document.title = loja.nomeLoja || 'Loja';
  document.getElementById('brandName').textContent = loja.nomeLoja || 'Loja';
  document.getElementById('brandSub').textContent = loja.subtitulo || '';
  var ht = document.getElementById('heroTitle'); ht.textContent = 'Olá, ';
  var sp = document.createElement('span'); sp.textContent = eu.nome; ht.appendChild(sp); ht.appendChild(document.createTextNode('!'));
  var gl = document.getElementById('gLink');
  if (!eu.foto && window.AuthCard){
    UI.api('GET', 'publico').then(function(p){
      if (!p || !p.googleClientId) return;
      gl.hidden = false;
      AuthCard.montarGoogle(document.getElementById('gLinkBtn'), p.googleClientId, null, '/api/auth/google-redirect');
    }).catch(function(){});
  }
  document.getElementById('meAv').innerHTML = UI.avatar(eu.nome, eu.foto);
  document.getElementById('navAdm').hidden = !eu.admin;
  document.getElementById('meNome').textContent = eu.nome;
  document.getElementById('meEmail').textContent = eu.email;
  document.getElementById('meG').hidden = !eu.google;
  document.querySelector('.side-foot').classList.toggle('google', !!eu.google);
  document.getElementById('navCount').textContent = produtos.length;

  document.getElementById('stProd').textContent = produtos.length;
  document.getElementById('stPlanos').textContent = produtos.reduce(function(n,p){ return n + p.planos.length; }, 0);
  document.getElementById('stMin').textContent = produtos.length ? M(Math.min.apply(null, produtos.map(minPrice))) : '—';
  document.getElementById('stPed').textContent = pedidos.length;
  var pend = pedidos.filter(function(p){ return p.status === 'pendente'; }).length;
  document.getElementById('stPend').textContent = pend + (pend === 1 ? ' pendente' : ' pendentes');

  var w = wppLink('Olá! Sou ' + eu.nome + ', cliente da ' + (loja.nomeLoja || 'loja') + '.');
  var a = document.getElementById('navWpp'); a.href = w || '#'; a.dataset.nowpp = w ? '' : '1';

  var list = filtrados();
  var dest = list.filter(function(p){ return p.destaque; }).slice(0, 6);
  if (!dest.length) dest = list.slice(0, 3);
  document.getElementById('gridDestaque').innerHTML = dest.length ? dest.map(cardHTML).join('') : vazio('Nenhum produto ainda', 'Volte em breve!');
  document.getElementById('gridAll').innerHTML = list.length ? list.map(cardHTML).join('')
    : vazio(query ? 'Nada encontrado' : 'Nenhum produto', query ? 'Tente outro termo de busca.' : 'Volte em breve!');
  document.getElementById('catSub').textContent = list.length + (list.length === 1 ? ' produto' : ' produtos') + ' · selecione o plano e clique em comprar';

  renderPedidos();
}

function renderPedidos(){
  var box = document.getElementById('pedidosBox');
  if (!pedidos.length){ box.innerHTML = '<div class="empty"><b>Você ainda não fez pedidos</b>Escolha um produto e clique em Comprar.<br><br><button class="btn btn-primary" data-go="produtos">Ver produtos</button></div>'; return; }
  box.innerHTML = '<table class="table"><thead><tr><th>Pedido</th><th>Produto</th><th>Valor</th><th>Status</th><th>Data</th><th></th></tr></thead><tbody>' +
    pedidos.map(function(p){
      var s = STATUS[p.status] || STATUS.pendente;
      return '<tr><td class="mono">#' + p.numero + '</td>' +
        '<td data-l="PRODUTO"><div class="u">' + UI.avatar(p.produto) + '<div><b>' + E(p.produto) + '</b><small>Plano ' + E(p.plano) + '</small></div></div></td>' +
        '<td data-l="VALOR"><b>' + M(p.preco) + '</b></td>' +
        '<td data-l="STATUS"><span class="badge ' + s[0] + '">' + s[1] + '</span></td>' +
        '<td data-l="DATA" class="muted">' + E(UI.data(p.criadoEm)) + '</td>' +
        '<td><div class="acts">' + (p.status === 'pendente' ? (wppLink('') ? '<a class="btn btn-primary btn-sm" href="' + E(wppLink(msgPedido(p))) + '" target="_blank" rel="noopener">' + UI.ICON.wpp + 'Finalizar no WhatsApp</a>' : '<span class="muted">Aguardando a loja</span>') : '') + '</div></td></tr>';
    }).join('') + '</tbody></table>';
}

function msgPedido(p){ return 'Olá! Fiz o pedido *#' + p.numero + '*: *' + p.produto + '*' + (p.plano && p.plano !== 'Único' ? ' — plano *' + p.plano + '*' : '') + ' (' + M(p.preco) + '). Meu usuário: ' + eu.nome + '.'; }

document.addEventListener('click', function(e){
  var t;
  if ((t = e.target.closest('.p-plans button'))){
    var card = t.closest('.pcard'), p = produtos.find(function(x){ return x.id === card.dataset.id; }), pl = p.planos[+t.dataset.i];
    card.querySelectorAll('.p-plans button').forEach(function(b){ b.classList.toggle('on', b === t); });
    card.querySelector('.p-price b').textContent = M(pl.preco);
    card.querySelector('.p-price span').textContent = '/ ' + pl.nome;
    return;
  }
  if ((t = e.target.closest('.p-buy'))){
    var cd = t.closest('.pcard'), on = cd.querySelector('.p-plans button.on'), plano = on ? +on.dataset.i : 0;
    t.disabled = true;
    UI.api('POST','pedidos',{ produtoId: cd.dataset.id, plano: plano }, KEY).then(function(ped){
      pedidos.unshift(ped); render();
      var link = wppLink(msgPedido(ped));
      if (link){
        UI.toast('Pedido #' + ped.numero + ' criado! Abrindo o WhatsApp...');
        setView('pedidos');
        setTimeout(function(){ location.href = link; }, 700);
      } else UI.toast('Pedido #' + ped.numero + ' registrado! A loja vai falar com você.');
    }).catch(tratarErro)
      .then(function(){ t.disabled = false; });
    return;
  }
  if ((t = e.target.closest('[data-wpp-ped]'))){
    var ped = pedidos.find(function(x){ return x.id === t.dataset.wppPed; }), l = wppLink(msgPedido(ped));
    if (l) location.href = l; else UI.toast('WhatsApp da loja não configurado', true);
    return;
  }
  if (e.target.closest('[data-nowpp="1"]')){ e.preventDefault(); UI.toast('WhatsApp da loja ainda não configurado', true); return; }
  if ((t = e.target.closest('[data-go]'))) setView(t.dataset.go);
});

var VIEWS = ['inicio','produtos','pedidos'];
function setView(v){
  if (VIEWS.indexOf(v) < 0) v = 'inicio';
  view = v;
  VIEWS.forEach(function(x){ document.getElementById('view-' + x).classList.toggle('on', x === v); });
  document.querySelectorAll('.nav-btn[data-view]').forEach(function(b){ b.classList.toggle('active', b.dataset.view === v); });
  var lojaView = v !== 'pedidos';
  document.getElementById('searchBox').hidden = !lojaView;
  document.getElementById('segBox').hidden = !lojaView;
  document.getElementById('topTitle').hidden = lojaView;
  var cur = location.hash.slice(1) || 'inicio';
  if (cur !== v){ if (v === 'inicio') history.back(); else if (cur === 'inicio') history.pushState(null, '', '#' + v); else history.replaceState(null, '', '#' + v); }
  setMenu(false); window.scrollTo(0, 0);
}
document.querySelectorAll('.nav-btn[data-view]').forEach(function(b){ b.onclick = function(){ setView(b.dataset.view); }; });
window.addEventListener('hashchange', function(){ setView(location.hash.slice(1)); });

var qT;
document.getElementById('q').addEventListener('input', function(e){
  clearTimeout(qT); var v = e.target.value.trim();
  qT = setTimeout(function(){ query = v; render(); if (query && view === 'inicio') setView('produtos'); }, 120);
});
document.querySelectorAll('#sortSeg button').forEach(function(b){
  b.onclick = function(){
    sortMode = b.dataset.s;
    document.querySelectorAll('#sortSeg button').forEach(function(x){ x.classList.toggle('on', x === b); });
    render(); if (view === 'inicio') setView('produtos');
  };
});
var bs = document.getElementById('btnSair'); bs.innerHTML = UI.ICON.out; bs.onclick = sair;

document.addEventListener('visibilitychange', function(){
  if (document.visibilityState === 'visible' && eu) carregar().then(render).catch(tratarErro);
});

if (!UI.lsGet(KEY)) return sair();
carregar().then(function(){
  document.getElementById('app').hidden = false;
  render(); var h0 = location.hash.slice(1); if (h0 && h0 !== 'inicio' && VIEWS.indexOf(h0) > -1) history.replaceState(null, '', '#inicio'); setView(h0 || 'inicio');
}).catch(tratarErro);
function montarCats(){
  var usadas = {}; produtos.forEach(function(p){ if (p.categoria) usadas[p.categoria] = 1; });
  var lista = categorias.filter(function(c){ return usadas[c]; });
  var box = document.getElementById('catSegBox'), seg = document.getElementById('catSeg');
  if (!box || !seg) return;
  if (catAtiva && lista.indexOf(catAtiva) < 0) catAtiva = '';
  box.hidden = !lista.length;
  seg.innerHTML = ['Todas'].concat(lista).map(function(c, i){ return '<button type="button" data-c="' + (i ? E(c) : '') + '"' + ((i ? c : '') === catAtiva ? ' class="on"' : '') + '>' + (i ? E(c) : 'Todas') + '</button>'; }).join('');
}
document.addEventListener('click', function(e){
  var b = e.target.closest('#catSeg button'); if (!b) return;
  catAtiva = b.dataset.c || ''; montarCats(); render(); if (view === 'inicio') setView('produtos');
});
fetch('/api/publico', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(l){ categorias = l.categorias || []; montarCats(); }).catch(function(){});

})();
