(function(){
'use strict';
var KEY = 'loja_admin', E = UI.esc, M = UI.money, I = UI.ICON;
var D = null;
var view = 'inicio', query = '', filtroPed = '', editingId = null;
var setMenu = UI.ligarMenu();

var STATUS = { pendente:['warn','Pendente'], pago:['info','Pago'], entregue:['ok','Entregue'], cancelado:['bad','Cancelado'] };

var erroGoogle = '';
(function(){
  var h = location.hash;
  if (/^#gtoken=/.test(h)){ UI.lsSet(KEY, decodeURIComponent(h.slice(8))); history.replaceState(null, '', location.pathname); }
  else if (/^#gerro=/.test(h)){ erroGoogle = decodeURIComponent(h.slice(7)); history.replaceState(null, '', location.pathname); }
})();
function mostrarLogin(){
  document.getElementById('app').hidden = true;
  var auth = document.getElementById('auth'); auth.hidden = false;
  UI.api('GET','publico').catch(function(){ return {}; }).then(function(loja){
    AuthCard.montar({ modo:'admin', alvo: auth, loja: loja, googleRedirect: '/api/admin/google-redirect', erroInicial: erroGoogle,
      aoEntrar: function(token){ UI.lsSet(KEY, token); iniciarPainel(true); } });
  });
}
function sair(){ UI.lsSet(KEY, null); location.reload(); }
function tratarErro(err){
  if (err.status === 401){ UI.lsSet(KEY, null); UI.toast('Sessão expirada. Entre de novo.', true); return mostrarLogin(); }
  UI.toast(err.message, true);
}

function carregar(){ return UI.api('GET','admin/painel',null,KEY).then(function(j){ D = j; }); }
function iniciarPainel(boasVindas){
  carregar().then(function(){
    document.getElementById('auth').hidden = true;
    document.getElementById('auth').innerHTML = '';
    document.getElementById('app').hidden = false;
    renderAll(); var h0 = location.hash.slice(1); if (h0 && h0 !== 'inicio' && VIEWS[h0]) history.replaceState(null, '', '#inicio'); setView(h0 || 'inicio');
    if (boasVindas) UI.toast('Bem-vindo, ' + D.dono);
  }).catch(function(err){ if (err.status === 401){ UI.lsSet(KEY, null); mostrarLogin(); } else UI.toast(err.message, true); });
}

function bate(txt){ return !query || String(txt).toLowerCase().indexOf(query.toLowerCase()) > -1; }
function vazio(t, s){ return '<div class="empty"><b>' + E(t) + '</b>' + E(s || '') + '</div>'; }
function selStatus(p){
  return '<select class="inp sel-status" data-status="' + E(p.id) + '" aria-label="Status do pedido #' + p.numero + '">' +
    Object.keys(STATUS).map(function(k){ return '<option value="' + k + '"' + (p.status === k ? ' selected' : '') + '>' + STATUS[k][1] + '</option>'; }).join('') + '</select>';
}
function linhaPedido(p, compacta){
  var s = STATUS[p.status] || STATUS.pendente;
  return '<tr><td class="mono">#' + p.numero + '</td>' +
    '<td data-l="CLIENTE"><div class="u">' + UI.avatar(p.clienteNome, p.clienteFoto) + '<div style="min-width:0"><b>' + E(p.clienteNome) + '</b><small>' + E(p.clienteEmail) + '</small></div></div></td>' +
    '<td data-l="PRODUTO"><b>' + E(p.produto) + '</b><div class="blue" style="font-size:12.5px;margin-top:2px">' + E(p.plano) + '</div></td>' +
    '<td data-l="VALOR"><b>' + M(p.preco) + '</b></td>' +
    '<td data-l="STATUS">' + (compacta ? '<span class="badge ' + s[0] + '">' + s[1] + '</span>' : selStatus(p)) + '</td>' +
    '<td data-l="DATA" class="muted" style="white-space:nowrap">' + E(UI.data(p.criadoEm)) + '</td>' +
    (compacta ? '' : '<td><div class="acts"><button class="btn btn-danger btn-sm" data-delped="' + E(p.id) + '" aria-label="Excluir pedido">' + I.trash + '</button></div></td>') + '</tr>';
}
function tabelaPedidos(lista, compacta){
  if (!lista.length) return vazio('Nenhum pedido ' + (filtroPed && !compacta ? 'com esse status' : 'ainda'), compacta ? 'Quando um cliente comprar, aparece aqui.' : '');
  return '<table class="table"><thead><tr><th>Pedido</th><th>Cliente</th><th>Produto</th><th>Valor</th><th>Status</th><th>Data</th>' + (compacta ? '' : '<th></th>') + '</tr></thead><tbody>' +
    lista.map(function(p){ return linhaPedido(p, compacta); }).join('') + '</tbody></table>';
}

var sujo = { cfg:false, cr:false, subindo:0 };
function renderAll(){
  var L = D.loja;
  document.getElementById('brandName').textContent = L.nomeLoja || 'Loja';
  document.getElementById('donoNome').textContent = D.dono;
  document.getElementById('donoAv').innerHTML = UI.avatar(D.dono, D.donoFoto);
  document.title = 'Admin — ' + (L.nomeLoja || 'Loja');

  var pend = D.pedidos.filter(function(p){ return p.status === 'pendente'; }).length;
  var fat = D.pedidos.filter(function(p){ return p.status === 'pago' || p.status === 'entregue'; }).reduce(function(s,p){ return s + p.preco; }, 0);
  var semana = Date.now() - 7 * 864e5;
  var ativos = D.produtos.filter(function(p){ return p.status !== 'pausado'; }).length;
  document.getElementById('nProd').textContent = D.produtos.length;
  var np = document.getElementById('nPend'); np.hidden = !pend; np.textContent = pend;
  document.getElementById('sFat').textContent = M(fat);
  document.getElementById('sPed').textContent = D.pedidos.length;
  document.getElementById('sPend').textContent = pend + (pend === 1 ? ' pendente' : ' pendentes');
  document.getElementById('sCli').textContent = D.clientes.length;
  document.getElementById('sCliNovos').textContent = D.clientes.filter(function(c){ return new Date(c.criadoEm).getTime() > semana; }).length + ' esta semana';
  document.getElementById('sProd').textContent = D.produtos.length;
  document.getElementById('sAtivos').textContent = ativos + (ativos === 1 ? ' ativo' : ' ativos');
  document.getElementById('recentes').innerHTML = tabelaPedidos(D.pedidos.slice(0, 6), true);

  var prods = D.produtos.filter(function(p){ return bate(p.nome + ' ' + p.descricao + ' ' + (p.categoria||'')); });
  document.getElementById('prodSub').textContent = D.produtos.length + ' cadastrados · edite nome, descrição, planos e preços';
  document.getElementById('prodBox').innerHTML = !prods.length ? vazio(query ? 'Nada encontrado' : 'Nenhum produto cadastrado', query ? '' : 'Clique em Novo produto para começar.') :
    '<table class="table"><thead><tr><th>Produto</th><th>Planos e preços</th><th>Status</th><th style="text-align:right">Ações</th></tr></thead><tbody>' +
    prods.map(function(p){
      return '<tr><td><div class="u">' + UI.avatar(p.nome, p.imagem) + '<div style="min-width:0"><b>' + E(p.nome) + '</b><small>' + E((p.categoria ? p.categoria + ' · ' : '') + (p.descricao || 'Sem descrição')) + '</small></div></div></td>' +
        '<td data-l="PLANOS"><div class="plan-list">' + p.planos.map(function(x){ return '<span>' + (p.tempo === false ? '' : E(x.nome) + ' · ') + M(x.preco) + '</span>'; }).join('') + '</div></td>' +
        '<td data-l="STATUS">' + (p.status === 'pausado' ? '<span class="badge warn">Pausado</span>' : '<span class="badge ok">Ativo</span>') + (p.destaque ? ' <span class="badge hot">Destaque</span>' : '') + '</td>' +
        '<td><div class="acts"><button class="btn btn-ghost btn-sm" data-edit="' + E(p.id) + '">' + I.edit + 'Editar</button>' +
        '<button class="btn btn-danger btn-sm" data-del="' + E(p.id) + '">' + I.trash + 'Excluir</button></div></td></tr>';
    }).join('') + '</tbody></table>';

  var peds = D.pedidos.filter(function(p){ return (!filtroPed || p.status === filtroPed) && bate('#' + p.numero + ' ' + p.clienteNome + ' ' + p.clienteEmail + ' ' + p.produto + ' ' + p.plano); });
  document.getElementById('pedBox').innerHTML = tabelaPedidos(peds, false);

  var cont = {}; D.pedidos.forEach(function(p){ cont[p.clienteId] = (cont[p.clienteId] || 0) + 1; });
  var clis = D.clientes.filter(function(c){ return bate(c.nome + ' ' + c.email); });
  document.getElementById('cliSub').textContent = D.clientes.length + (D.clientes.length === 1 ? ' conta criada' : ' contas criadas') + ' na loja';
  document.getElementById('cliBox').innerHTML = !clis.length ? vazio(query ? 'Nada encontrado' : 'Nenhum cliente ainda', query ? '' : 'Quando alguém criar conta, aparece aqui.') :
    '<table class="table"><thead><tr><th>Cliente</th><th>Login</th><th>Pedidos</th><th>Cadastro</th><th></th></tr></thead><tbody>' +
    clis.map(function(c){
      return '<tr><td><div class="u">' + UI.avatar(c.nome, c.foto) + '<div style="min-width:0"><b>' + E(c.nome) + '</b><small>' + E(c.email) + '</small></div></div></td>' +
        '<td data-l="LOGIN">' + (c.google ? '<span class="badge info">Google</span>' : '<span class="badge ok">Senha</span>') + '</td>' +
        '<td data-l="PEDIDOS"><b>' + (cont[c.id] || 0) + '</b></td>' +
        '<td data-l="CADASTRO" class="muted">' + E(UI.data(c.criadoEm)) + '</td>' +
        '<td><div class="acts"><button class="btn btn-danger btn-sm" data-delcli="' + E(c.id) + '">' + I.trash + 'Excluir</button></div></td></tr>';
    }).join('') + '</tbody></table>';

  if (!sujo.cfg){
  document.getElementById('cNome').value = L.nomeLoja || '';
  document.getElementById('cSub').value = L.subtitulo || '';
  document.getElementById('cDono').value = L.donoNome || '';
  document.getElementById('cWpp').value = L.whatsapp || '';
  document.getElementById('cIg').value = L.instagram || '';
  document.getElementById('cTk').value = L.tiktok || '';
  marcarCor(L.corTema || 'laranja', true);
  }
  if (!sujo.cr) setFoto('cFoto', L.fotoCriador);
  if (window.Tema) Tema.aplicar(L.corTema || 'laranja');
  var pm = D.perm || {};
  document.querySelectorAll('#cfgForm .inp, #cfgForm .cor, #cfgForm button[type=submit]').forEach(function(x){ x.disabled = !pm.dono; });
  document.getElementById('lojaTrava').hidden = !!pm.dono; document.getElementById('cfgSalvar').hidden = !pm.dono;
  document.querySelectorAll('#crForm .inp, #crForm [data-pick], #crForm [data-clear], #crForm button[type=submit]').forEach(function(x){ x.disabled = !pm.criador; });
  document.getElementById('crTrava').hidden = !!pm.criador; document.getElementById('crSalvar').hidden = !pm.criador;
  if (!sujo.cr){
  document.getElementById('cCNome').value = L.criadorNome || '';
  document.getElementById('cCargo').value = L.criadorCargo || '';
  document.getElementById('cSobre').value = L.criadorSobre || '';
  }

  renderCategorias(); ddRender();
}

var VIEWS = { inicio:'Visão geral', produtos:'Produtos', categorias:'Categorias', pedidos:'Pedidos', clientes:'Clientes', admins:'Administradores', config:'Configurações' };
function setView(v){
  if (!VIEWS[v]) v = 'inicio';
  view = v;
  Object.keys(VIEWS).forEach(function(x){ document.getElementById('view-' + x).classList.toggle('on', x === v); });
  document.querySelectorAll('.nav-btn[data-view]').forEach(function(b){ b.classList.toggle('active', b.dataset.view === v); });
  document.getElementById('topTitle').textContent = VIEWS[v];
  document.getElementById('btnNew').hidden = v !== 'produtos';
  var busca = v === 'produtos' || v === 'pedidos' || v === 'clientes';
  document.getElementById('searchBox').hidden = !busca;
  document.getElementById('q').placeholder = v === 'pedidos' ? 'Buscar pedido, cliente…' : v === 'clientes' ? 'Buscar cliente…' : 'Buscar produto…';
  if (v === "admins" && D) carregarAdmins();
  var cur = location.hash.slice(1) || 'inicio';
  if (cur !== v){ if (v === 'inicio') history.back(); else if (cur === 'inicio') history.pushState(null, '', '#' + v); else history.replaceState(null, '', '#' + v); }
  setMenu(false); window.scrollTo(0, 0);
}
document.querySelectorAll('.nav-btn[data-view]').forEach(function(b){ b.onclick = function(){ if (query){ query = ''; document.getElementById('q').value = ''; renderAll(); } setView(b.dataset.view); }; });
window.addEventListener('hashchange', function(){ if (D) setView(location.hash.slice(1)); });

var qT;
document.getElementById('q').addEventListener('input', function(e){ clearTimeout(qT); var v = e.target.value.trim(); qT = setTimeout(function(){ query = v; renderAll(); }, 120); });
document.querySelectorAll('#pedFiltro button').forEach(function(b){
  b.onclick = function(){ filtroPed = b.dataset.f; document.querySelectorAll('#pedFiltro button').forEach(function(x){ x.classList.toggle('on', x === b); }); renderAll(); };
});

var modal = document.getElementById('modal'), plansEd = document.getElementById('plansEd');
var UNID = [['horas','Hora(s)'],['dias','Dia(s)'],['semanas','Semana(s)'],['meses','Mês(es)'],['anos','Ano(s)'],['custom','Outro (digitar)']];
function planRow(qtd, unidade, preco, rotulo){
  var d = document.createElement('div'); d.className = 'plan-row t';
  d.innerHTML = '<input class="inp pq" inputmode="numeric" maxlength="4" placeholder="Qtd" aria-label="Quantidade de tempo">' +
    '<input class="inp pc" maxlength="40" placeholder="Ex: Vitalício, 45 min, 10 dias úteis" aria-label="Validade personalizada" hidden>' +
    '<select class="inp pu" aria-label="Unidade de tempo">' + UNID.map(function(u){ return '<option value="' + u[0] + '">' + u[1] + '</option>'; }).join('') + '</select>' +
    '<div class="money"><input class="inp pp" inputmode="decimal" placeholder="0,00" aria-label="Preço"></div>' +
    '<button type="button" class="x" aria-label="Remover plano">' + I.x + '</button>';
  d.querySelector('.pq').value = qtd || '';
  d.querySelector('.pu').value = unidade || 'meses';
  d.querySelector('.pc').value = rotulo || '';
  var trocaUn = function(){ var c = d.querySelector('.pu').value === 'custom'; d.querySelector('.pq').hidden = c; d.querySelector('.pc').hidden = !c; d.classList.toggle('cu', c); };
  d.querySelector('.pu').onchange = function(){ trocaUn(); (d.querySelector('.pu').value === 'custom' ? d.querySelector('.pc') : d.querySelector('.pq')).focus(); };
  trocaUn();
  d.querySelector('.pp').value = preco !== '' && preco != null ? Number(preco).toFixed(2).replace('.', ',') : '';
  d.querySelector('.x').onclick = function(){ if (plansEd.children.length > 1) d.remove(); else { d.querySelector('.pq').value = ''; d.querySelector('.pp').value = ''; } };
  plansEd.appendChild(d);
}
function lerTempoNome(n){
  n = String(n || '').toLowerCase();
  var m = n.match(/(\d+)\s*(dia|semana|m[eê]s|ano)/);
  if (m) return { qtd:+m[1], unidade: { dia:'dias', semana:'semanas', 'mês':'meses', 'mes':'meses', ano:'anos' }[m[2]] };
  if (/hora/.test(n) && (m = n.match(/(\d+)\s*hora/))) return { qtd:+m[1], unidade:'horas' };
  if (/di[aá]ri/.test(n)) return { qtd:1, unidade:'dias' };
  if (/semanal/.test(n)) return { qtd:1, unidade:'semanas' };
  if (/mensal/.test(n)) return { qtd:1, unidade:'meses' };
  if (/anual/.test(n)) return { qtd:1, unidade:'anos' };
  return null;
}
function mostrarTempo(){
  var on = document.getElementById('fTempo').checked;
  document.getElementById('boxPlanos').hidden = !on;
  document.getElementById('boxPreco').hidden = on;
}
document.getElementById('fTempo').onchange = function(){
  if (this.checked && !plansEd.children.length) planRow(1, 'meses', document.getElementById('fPreco').value ? parsePreco(document.getElementById('fPreco').value) : '');
  mostrarTempo();
};

function montarFoto(id, maxLado, forma, comVideo){
  var inp = document.getElementById(id); if (!inp || inp._pk) return;
  var w = document.createElement('div'); w.className = 'imgpick ' + (forma || '');
  w.innerHTML = '<div class="ip-prev"><span>Sem foto</span></div><div class="ip-btns"><button type="button" class="btn btn-ghost btn-sm" data-pick>' + (comVideo ? 'Escolher foto ou vídeo' : 'Escolher foto') + '</button><button type="button" class="btn btn-ghost btn-sm" data-clear hidden>Remover</button></div>';
  inp.parentNode.insertBefore(w, inp);
  var prev = w.querySelector('.ip-prev'), bPick = w.querySelector('[data-pick]'), bClr = w.querySelector('[data-clear]');
  function refresh(){
    var v = inp.value;
    prev.innerHTML = !UI.okUrl(v) ? '<span>Sem foto</span>' : UI.ehVideo(v) ? '<video muted playsinline preload="metadata" src="' + E(v) + '#t=0.1"></video>' : '<img alt="" referrerpolicy="no-referrer" src="' + E(v) + '">';
    bClr.hidden = !v; bPick.textContent = v ? 'Trocar' : (comVideo ? 'Escolher foto ou vídeo' : 'Escolher foto');
  }
  bPick.onclick = function(){
    UI.escolherImagem(maxLado, comVideo).then(function(blob){
      bPick.disabled = true; bPick.textContent = 'Enviando…';
      sujo.subindo++;
      return UI.enviarImagem(blob, KEY).then(function(url){ inp.value = url; inp.dispatchEvent(new Event('input', { bubbles:true })); });
    }).catch(function(err){ if (err && err.message) UI.toast(err.message, true); if (err && err.status === 401) tratarErro(err); })
      .then(function(){ if (sujo.subindo > 0) sujo.subindo--; bPick.disabled = false; refresh(); });
  };
  bClr.onclick = function(){ inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles:true })); refresh(); };
  inp._pk = { refresh: refresh }; refresh();
}
function setFoto(id, v){ var i = document.getElementById(id); i.value = v || ''; if (i._pk) i._pk.refresh(); }
montarFoto('fImg', 1600, 'sq', true); montarFoto('cFoto', 512, 'sq');

function listaCats(){ return (D && D.loja && Array.isArray(D.loja.categorias)) ? D.loja.categorias : []; }
function renderCategorias(){
  var box = document.getElementById('catBox'); if (!box) return;
  var lista = listaCats(), cont = {};
  D.produtos.forEach(function(p){ if (p.categoria) cont[p.categoria] = (cont[p.categoria] || 0) + 1; });
  document.getElementById('catSub').textContent = lista.length ? lista.length + (lista.length === 1 ? ' categoria' : ' categorias') + ' · valem para todo o site' : 'Nenhuma categoria ainda. Crie a primeira abaixo.';
  if (box.querySelector('.cat-edit')) return;
  box.innerHTML = lista.length ? '<div class="cat-list">' + lista.map(function(c){
    var n = cont[c] || 0;
    return '<div class="cat-row" data-c="' + E(c) + '"><div class="cat-n"><b>' + E(c) + '</b><small>' + n + (n === 1 ? ' produto' : ' produtos') + '</small></div>' +
      '<div class="acts"><button type="button" class="btn btn-ghost btn-sm" data-catedit>' + I.edit + 'Editar</button><button type="button" class="btn btn-danger btn-sm" data-catdel>' + I.trash + 'Excluir</button></div></div>';
  }).join('') + '</div>' : '';
}
function salvarCats(lista, renomear, msg){ return acao(UI.api('PUT','admin/categorias', { lista: lista, renomear: renomear || {} }, KEY), msg); }
document.getElementById('catForm').addEventListener('submit', function(e){
  e.preventDefault();
  var inp = document.getElementById('catNovo'), v = inp.value.trim();
  if (!v) return UI.toast('Escreva o nome da categoria', true);
  var l = listaCats();
  if (l.some(function(c){ return c.toLowerCase() === v.toLowerCase(); })) return UI.toast('Essa categoria já existe', true);
  inp.value = '';
  salvarCats(l.concat([v]), null, 'Categoria adicionada');
});
document.getElementById('catBox').addEventListener('click', function(e){
  var row = e.target.closest('.cat-row'); if (!row) return;
  var nome = row.dataset.c, l = listaCats();
  if (e.target.closest('[data-catdel]')){
    if (!confirm('Excluir a categoria "' + nome + '"? Os produtos dela ficam sem categoria.')) return;
    return salvarCats(l.filter(function(c){ return c !== nome; }), null, 'Categoria excluída');
  }
  if (e.target.closest('[data-catedit]')){
    row.innerHTML = '<div class="cat-edit"><input class="inp" value="' + E(nome) + '" autocomplete="off"><div class="acts"><button type="button" class="btn btn-primary btn-sm" data-catok>Salvar</button><button type="button" class="btn btn-ghost btn-sm" data-catno>Cancelar</button></div></div>';
    var i = row.querySelector('input'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); return;
  }
  if (e.target.closest('[data-catno]')){ row.querySelector('.cat-edit').remove(); renderCategorias(); return; }
  if (e.target.closest('[data-catok]')){
    var novo = row.querySelector('input').value.trim();
    if (!novo) return UI.toast('Escreva o nome da categoria', true);
    if (novo !== nome && l.some(function(c){ return c.toLowerCase() === novo.toLowerCase(); })) return UI.toast('Essa categoria já existe', true);
    var ren = {}; ren[nome] = novo;
    row.querySelector('.cat-edit').remove();
    salvarCats(l.map(function(c){ return c === nome ? novo : c; }), ren, 'Categoria atualizada');
  }
});

var CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
function ddRender(){
  var el = document.getElementById('ddCat'); if (!el || !D) return;
  var v = document.getElementById('fCat').value, lista = listaCats().slice();
  if (v && lista.indexOf(v) < 0) lista.push(v);
  var aberto = el.classList.contains('open');
  var opts = '<button type="button" class="dd-opt' + (!v ? ' sel' : '') + '" data-v="" role="option">Sem categoria' + (!v ? CHECK : '') + '</button>' +
    lista.map(function(c){ return '<button type="button" class="dd-opt' + (c === v ? ' sel' : '') + '" data-v="' + E(c) + '" role="option">' + E(c) + (c === v ? CHECK : '') + '</button>'; }).join('');
  if (!listaCats().length) opts += '<div class="dd-vazio">Nenhuma categoria criada ainda.<button type="button" data-ircat>Criar categorias</button></div>';
  el.innerHTML = '<button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="' + aberto + '"><span class="dd-val' + (v ? '' : ' ph') + '">' + E(v || 'Escolher categoria') + '</span><span class="dd-arrow">' + CHEV + '</span></button>' +
    '<div class="dd-panel" role="listbox">' + opts + '</div>';
}
(function(){
  var el = document.getElementById('ddCat'); if (!el) return;
  function fechar(){ el.classList.remove('open'); var b = el.querySelector('.dd-btn'); if (b) b.setAttribute('aria-expanded', 'false'); }
  el.addEventListener('click', function(e){
    if (e.target.closest('[data-ircat]')){ fechar(); fecharModal(); setView('categorias'); return; }
    var o = e.target.closest('.dd-opt');
    if (o){ document.getElementById('fCat').value = o.dataset.v; fechar(); ddRender(); return; }
    if (e.target.closest('.dd-btn')){ var on = !el.classList.contains('open'); el.classList.toggle('open', on); el.querySelector('.dd-btn').setAttribute('aria-expanded', on); }
  });
  document.addEventListener('click', function(e){ if (!el.contains(e.target)) fechar(); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && el.classList.contains('open')){ fechar(); e.stopPropagation(); } }, true);
})();
function parsePreco(s){
  s = String(s).trim().replace(/[^\d.,]/g,'');
  if (s.indexOf(',') > -1) s = s.replace(/\./g,'').replace(',', '.');
  var n = parseFloat(s); return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
function abrirModal(p){
  editingId = p ? p.id : null;
  document.getElementById('mTitle').textContent = p ? 'Editar produto' : 'Novo produto';
  document.getElementById('fNome').value = p ? p.nome : '';
  document.getElementById('fCat').value = p ? (p.categoria || '') : ''; ddRender();
  document.getElementById('fDesc').value = p ? p.descricao : '';
  setFoto('fImg', p ? p.imagem : '');
  document.getElementById('fStatus').value = p ? p.status : 'ativo';
  document.getElementById('fDest').checked = p ? !!p.destaque : false;
  plansEd.innerHTML = '';
  var lista = p && p.planos.length ? p.planos : [], tempo;
  if (!p) tempo = false;
  else if (p.tempo === true || p.tempo === false) tempo = p.tempo;
  else tempo = lista.length > 1 || lista.some(function(x){ return lerTempoNome(x.nome); });
  document.getElementById('fTempo').checked = tempo;
  document.getElementById('fPreco').value = lista.length && !tempo ? Number(lista[0].preco).toFixed(2).replace('.', ',') : '';
  if (tempo) (lista.length ? lista : [{ qtd:1, unidade:'meses', preco:'' }]).forEach(function(x){
    if (x.unidade === 'custom') return planRow('', 'custom', x.preco, x.nome);
    var t = x.qtd ? { qtd:x.qtd, unidade:x.unidade } : (lerTempoNome(x.nome) || { qtd:1, unidade:'meses' });
    planRow(t.qtd, t.unidade, x.preco);
  });
  mostrarTempo();
  modal.classList.add('on'); document.body.style.overflow = 'hidden';
  setTimeout(function(){ document.getElementById('fNome').focus(); }, 60);
}
function fecharModal(){ modal.classList.remove('on'); document.body.style.overflow = ''; }
document.getElementById('addPlan').onclick = function(){
  if (plansEd.children.length >= 10) return UI.toast('Máximo de 10 planos', true);
  planRow('', 'meses', ''); plansEd.lastChild.querySelector('.pq').focus();
};
document.getElementById('btnNew').onclick = function(){ abrirModal(null); };
modal.addEventListener('click', function(e){ if (e.target === modal || e.target.closest('[data-close]')) fecharModal(); });
document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && modal.classList.contains('on')) fecharModal(); });

document.getElementById('pForm').addEventListener('submit', function(e){
  e.preventDefault();
  var nome = document.getElementById('fNome').value.trim(), img = document.getElementById('fImg').value.trim();
  if (!nome){ UI.toast('Coloque o nome do produto', true); return document.getElementById('fNome').focus(); }
  var tempo = document.getElementById('fTempo').checked, planos = [], erro = null;
  if (!tempo){
    var raw0 = document.getElementById('fPreco').value.trim(), v0 = parsePreco(raw0);
    if (!raw0 || isNaN(v0) || v0 < 0) return UI.toast('Coloque o preço do produto', true);
    planos.push({ preco:v0 });
  } else {
    plansEd.querySelectorAll('.plan-row').forEach(function(r){
      var un = r.querySelector('.pu').value, rot = r.querySelector('.pc').value.trim();
      var q = r.querySelector('.pq').value.trim(), raw = r.querySelector('.pp').value.trim();
      if (!q && !raw && !rot) return;
      var v = parsePreco(raw), qn = parseInt(q, 10);
      if (un === 'custom'){
        if (!rot) erro = 'Digite a validade personalizada (ex: Vitalício, 45 min)';
        else if (!raw || isNaN(v) || v < 0) erro = 'Preço inválido em um dos planos';
        else planos.push({ unidade:'custom', rotulo:rot, preco:v });
      }
      else if (!(qn >= 1 && qn <= 3650)) erro = 'Coloque a quantidade de tempo (ex: 30 dias, 1 hora, 1 mês)';
      else if (!raw || isNaN(v) || v < 0) erro = 'Preço inválido em um dos planos';
      else planos.push({ qtd:qn, unidade:r.querySelector('.pu').value, preco:v });
    });
    if (erro) return UI.toast(erro, true);
    if (!planos.length) return UI.toast('Adicione pelo menos um plano com tempo e preço', true);
  }
  var body = { nome:nome, categoria: document.getElementById('fCat').value.trim(), descricao: document.getElementById('fDesc').value.trim(), imagem:img,
    status: document.getElementById('fStatus').value, destaque: document.getElementById('fDest').checked, tempo:tempo, planos:planos };
  var btn = document.getElementById('btnSave'); btn.disabled = true;
  var req = editingId ? UI.api('PUT','admin/produtos/' + encodeURIComponent(editingId), body, KEY) : UI.api('POST','admin/produtos', body, KEY);
  var era = editingId;
  req.then(carregar).then(function(){ fecharModal(); renderAll(); UI.toast(era ? 'Produto atualizado' : 'Produto adicionado'); })
    .catch(function(err){ if (err.status === 401) fecharModal(); tratarErro(err); })
    .then(function(){ btn.disabled = false; });
});

var corAtual = 'laranja';
function marcarCor(c, semPrevia){
  corAtual = c;
  document.querySelectorAll('#cores .cor').forEach(function(b){ var on = b.dataset.cor === c; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
  if (window.Tema && !semPrevia) Tema.aplicar(c, true);
}
document.getElementById('cores').addEventListener('click', function(e){ var b = e.target.closest('.cor'); if (b && !b.disabled){ sujo.cfg = true; marcarCor(b.dataset.cor); } });

var ADM = null;
var ROTULO = { google_admin_entrou:['ok','Entrou (Google)'], senha_admin_entrou:['ok','Entrou (senha)'], google_admin_negado:['bad','Gmail negado'], senha_admin_falhou:['bad','Senha errada'], admin_adicionado:['info','Admin adicionado'], admin_removido:['warn','Admin removido'], loja_alterada:['info','Loja alterada'], criador_alterado:['info','Perfil do criador'], imagem_enviada:['info','Arquivo enviado'] };
function carregarAdmins(){
  return UI.api('GET','admin/admins',null,KEY).then(function(j){ ADM = j; renderAdmins(); }).catch(tratarErro);
}
function renderAdmins(){
  if (!ADM) return;
  document.getElementById('admSub').textContent = ADM.admins.length + ' de ' + ADM.max + ' administradores';
  document.getElementById('admForm').hidden = !ADM.eu.dono;
  document.getElementById('admBox').innerHTML = '<table class="table"><thead><tr><th>Administrador</th><th>Tipo</th><th></th></tr></thead><tbody>' +
    ADM.admins.map(function(a){
      return '<tr><td><div class="u">' + UI.avatar(a.nome, a.foto) + '<div style="min-width:0"><b>' + E(a.nome) + '</b><small>' + E(a.emails.join(', ')) + '</small></div></div></td>' +
        '<td data-l="TIPO">' + ((a.dono ? '<span class="badge hot">Dono</span> ' : '') + (a.criador ? '<span class="badge ok">Criador</span>' : '') + (!a.dono && !a.criador ? '<span class="badge info">Administrador</span>' : '')) + '</td>' +
        '<td><div class="acts">' + (!a.dono && !a.criador && ADM.eu.dono ? '<button class="btn btn-danger btn-sm" data-deladm="' + E(a.emails[0]) + '">' + I.trash + 'Remover</button>' : '') + '</div></td></tr>';
    }).join('') + '</tbody></table>';
  document.getElementById('logBox').innerHTML = !ADM.log.length ? vazio('Nada registrado ainda') :
    '<table class="table"><thead><tr><th>Quando</th><th>Evento</th><th>Quem</th><th>IP</th></tr></thead><tbody>' +
    ADM.log.map(function(l){ var r = ROTULO[l.acao] || ['info', l.acao];
      return '<tr><td data-l="QUANDO" class="muted">' + E(new Date(l.t).toLocaleString('pt-BR')) + '</td><td data-l="EVENTO"><span class="badge ' + r[0] + '">' + E(r[1]) + '</span></td><td data-l="QUEM">' + (l.perfil ? '<div class="u">' + UI.avatar(l.perfil.nome, l.perfil.foto) + '<div style="min-width:0"><b>' + E(l.perfil.nome) + '</b><small>' + E(l.quem) + '</small></div></div>' : E(l.quem)) + '</td><td data-l="IP" class="muted">' + E(l.ip) + '</td></tr>'; }).join('') + '</tbody></table>';
}
document.getElementById('admForm').addEventListener('submit', function(e){
  e.preventDefault();
  var em = document.getElementById('aEmail'), nm = document.getElementById('aNome');
  UI.api('POST','admin/admins',{ email: em.value, nome: nm.value },KEY).then(function(){ em.value = ''; nm.value = ''; UI.toast('Administrador adicionado'); return carregarAdmins(); }).catch(function(err){ UI.toast(err.message || 'Erro', true); });
});

function acao(promessa, msg){ return promessa.then(carregar).then(function(){ renderAll(); if (msg) UI.toast(msg); }).catch(tratarErro); }

document.addEventListener('click', function(e){
  var t;
  if ((t = e.target.closest('[data-edit]'))){ abrirModal(JSON.parse(JSON.stringify(D.produtos.find(function(p){ return p.id === t.dataset.edit; })))); return; }
  if ((t = e.target.closest('[data-del]'))){
    var p = D.produtos.find(function(x){ return x.id === t.dataset.del; });
    if (confirm('Excluir o produto "' + p.nome + '"? Isso não pode ser desfeito.')) acao(UI.api('DELETE','admin/produtos/' + encodeURIComponent(p.id), null, KEY), 'Produto excluído');
    return;
  }
  if ((t = e.target.closest('[data-delped]'))){
    var pd = D.pedidos.find(function(x){ return x.id === t.dataset.delped; });
    if (confirm('Excluir o pedido #' + pd.numero + '?')) acao(UI.api('DELETE','admin/pedidos/' + encodeURIComponent(pd.id), null, KEY), 'Pedido excluído');
    return;
  }
  if ((t = e.target.closest('[data-delcli]'))){
    var c = D.clientes.find(function(x){ return x.id === t.dataset.delcli; });
    if (confirm('Excluir a conta de "' + c.nome + '"? Os pedidos dele continuam salvos.')) acao(UI.api('DELETE','admin/clientes/' + encodeURIComponent(c.id), null, KEY), 'Cliente excluído');
    return;
  }
  if ((t = e.target.closest('[data-deladm]'))){
    var em = t.dataset.deladm;
    if (confirm('Remover o acesso de ' + em + ' ao painel? A sessão dele cai na hora.')) UI.api('DELETE','admin/admins/' + encodeURIComponent(em), null, KEY).then(function(){ UI.toast('Administrador removido'); return carregarAdmins(); }).catch(function(err){ UI.toast(err.message || 'Erro', true); });
    return;
  }
  if ((t = e.target.closest('[data-go]'))) setView(t.dataset.go);
});
document.addEventListener('change', function(e){
  var s = e.target.closest('[data-status]');
  if (s) acao(UI.api('PUT','admin/pedidos/' + encodeURIComponent(s.dataset.status), { status: s.value }, KEY), 'Status atualizado');
});
['input','change'].forEach(function(ev){
  document.getElementById('cfgForm').addEventListener(ev, function(){ sujo.cfg = true; });
  document.getElementById('crForm').addEventListener(ev, function(){ sujo.cr = true; });
});
document.getElementById('cfgForm').addEventListener('submit', function(e){
  e.preventDefault();
  if (sujo.subindo) return UI.toast('Espere o envio da foto terminar', true);
  acao(UI.api('PUT','admin/loja', { nomeLoja: document.getElementById('cNome').value, subtitulo: document.getElementById('cSub').value, donoNome: document.getElementById('cDono').value,
    whatsapp: document.getElementById('cWpp').value, instagram: document.getElementById('cIg').value, tiktok: document.getElementById('cTk').value, corTema: corAtual }, KEY).then(function(r){ sujo.cfg = false; return r; }), 'Configurações salvas');
});
document.getElementById('crForm').addEventListener('submit', function(e){
  e.preventDefault();
  if (sujo.subindo) return UI.toast('Espere o envio da foto terminar', true);
  acao(UI.api('PUT','admin/criador', { fotoCriador: document.getElementById('cFoto').value, criadorNome: document.getElementById('cCNome').value,
    criadorCargo: document.getElementById('cCargo').value, criadorSobre: document.getElementById('cSobre').value }, KEY).then(function(r){ sujo.cr = false; return r; }), 'Perfil do criador salvo');
});
var bs = document.getElementById('btnSair'); bs.innerHTML = I.out; bs.onclick = sair;

document.addEventListener('visibilitychange', function(){
  if (document.visibilityState === 'visible' && D && !modal.classList.contains('on') && !sujo.subindo) carregar().then(renderAll).catch(tratarErro);
});

if (UI.lsGet(KEY)) iniciarPainel(false); else mostrarLogin();
})();
