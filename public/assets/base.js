(function(){
'use strict';

function desenharFundo(){
  var cv = document.getElementById('bg'); if (!cv) return;
  var cx = cv.getContext('2d');
  var seed = 1337; function R(){ seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  var dpr = Math.min(window.devicePixelRatio || 1, 2), w = window.innerWidth, h = window.innerHeight;
  cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr,0,0,dpr,0,0);
  cx.fillStyle = '#060607'; cx.fillRect(0,0,w,h);
  var cell = w < 700 ? 95 : 150, cols = Math.ceil(w / cell) + 2, rows = Math.ceil(h / cell) + 2, P = [];
  for (var y = 0; y < rows; y++){ P[y] = [];
    for (var x = 0; x < cols; x++) P[y][x] = [(x - .5) * cell + (R() - .5) * cell * .85, (y - .5) * cell + (R() - .5) * cell * .85]; }
  function tri(a,b,c){
    var ang = Math.atan2(b[1]-a[1], b[0]-a[0]) + Math.atan2(c[1]-a[1], c[0]-a[0]);
    var lit = .5 + .5 * Math.sin(ang * 1.7 + R() * 2), base = 10 + lit * 26 + R() * 6;
    var g = cx.createLinearGradient(a[0],a[1],c[0],c[1]);
    g.addColorStop(0,'rgb('+(base+10|0)+','+(base+10|0)+','+(base+12|0)+')');
    g.addColorStop(1,'rgb('+(base*.45|0)+','+(base*.45|0)+','+(base*.5|0)+')');
    cx.beginPath(); cx.moveTo(a[0],a[1]); cx.lineTo(b[0],b[1]); cx.lineTo(c[0],c[1]); cx.closePath();
    cx.fillStyle = g; cx.fill(); cx.strokeStyle = '#030303'; cx.lineWidth = 3; cx.stroke();
    if (R() > .45){ cx.beginPath(); cx.moveTo(a[0],a[1]); cx.lineTo(b[0],b[1]);
      cx.strokeStyle = 'rgba(255,255,255,' + (.05 + R() * .28).toFixed(2) + ')'; cx.lineWidth = R() > .8 ? 1.6 : 1; cx.stroke(); }
  }
  for (var j = 0; j < rows - 1; j++) for (var i = 0; i < cols - 1; i++){
    var p1 = P[j][i], p2 = P[j][i+1], p3 = P[j+1][i+1], p4 = P[j+1][i];
    if (R() > .5){ tri(p1,p2,p3); tri(p1,p3,p4); } else { tri(p1,p2,p4); tri(p2,p3,p4); }
  }
}
var rz, lastW = 0;
window.addEventListener('resize', function(){
  clearTimeout(rz);
  rz = setTimeout(function(){
    if (Math.abs(window.innerWidth - lastW) > 0 || !UI._bgH || Math.abs(window.innerHeight - UI._bgH) > 120){ lastW = window.innerWidth; UI._bgH = window.innerHeight; desenharFundo(); }
  }, 150);
});

function arm(k){ return k === 'loja_admin' ? sessionStorage : localStorage; }
try { localStorage.removeItem('loja_admin'); } catch(e){}
function lsGet(k){ try { return arm(k).getItem(k); } catch(e){ return null; } }
function lsSet(k,v){ try { if (v == null) arm(k).removeItem(k); else arm(k).setItem(k,v); } catch(e){} }

function api(method, rota, body, chaveToken){
  var h = { 'Content-Type':'application/json' }, t = chaveToken ? lsGet(chaveToken) : null;
  if (t) h.Authorization = 'Bearer ' + t;
  return fetch('/api/' + rota, { method:method, headers:h, body: body ? JSON.stringify(body) : undefined, cache:'no-store' })
    .catch(function(){ var e = new Error('Sem conexão com o servidor'); e.status = 0; throw e; })
    .then(function(r){
      return r.json().catch(function(){ return {}; }).then(function(j){
        if (!r.ok){ var e = new Error(j.erro || ('Erro ' + r.status)); e.status = r.status; throw e; }
        return j;
      });
    });
}

var BRL = new Intl.NumberFormat('pt-BR', { style:'currency', currency:'BRL' });
function money(v){ return BRL.format(Number(v) || 0); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function initials(n){ var p = String(n||'?').trim().split(/\s+/); return ((p[0]||'?')[0] + (p.length > 1 ? p[p.length-1][0] : (p[0][1]||''))).toUpperCase(); }
function colorOf(s){ var h = 0; s = String(s||''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return 'c' + (Math.abs(h) % 6); }
function okUrl(u){ return /^data:image\/(webp|png|jpeg|gif);base64,/.test(u || '') || /^https?:\/\//i.test(u || '') || /^\/uploads\/[a-f0-9]{24}\.(png|jpg|webp|gif|mp4|webm)$/.test(u || ''); }
function ehVideo(u){ return /\.(mp4|webm)(\?.*)?$/i.test(u || ''); }
function midia(url, cls){
  if (!okUrl(url)) return '';
  return '<div class="p-media ' + (cls || '') + '">' + (ehVideo(url)
    ? '<video src="' + esc(url) + '" autoplay loop muted playsinline disablepictureinpicture preload="auto"></video>'
    : '<img src="' + esc(url) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest(\'.p-media\').remove()">') + '</div>';
}

function enviarImagem(blob, chaveToken){
  var PEDACO = 512 * 1024;
  function lerResp(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok){ var e = new Error(j.erro || (r.status === 413 ? 'Arquivo grande demais para o servidor' : 'Erro ' + r.status)); e.status = r.status; throw e; } return j; }); }
  function post(rota, corpo){
    return fetch(rota, { method:'POST', headers:{ 'Content-Type':'application/octet-stream', Authorization:'Bearer ' + lsGet(chaveToken) }, body: corpo, cache:'no-store' })
      .catch(function(){ var e = new Error('Sem conexão com o servidor'); e.status = 0; throw e; }).then(lerResp);
  }
  var id = ''; for (var k = 0; k < 16; k++) id += Math.floor(Math.random() * 16).toString(16);
  var total = Math.max(1, Math.ceil(blob.size / PEDACO)), i = 0;
  function proximo(){
    var ini = i * PEDACO, ultimo = i === total - 1;
    return post('/api/admin/upload-parte?id=' + id + '&fim=' + (ultimo ? 1 : 0), blob.slice(ini, ini + PEDACO)).then(function(j){
      i++;
      if (ultimo) return j.url;
      return proximo();
    });
  }
  return proximo();
}
function escolherImagem(maxLado, comVideo){
  return new Promise(function(ok, falha){
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = comVideo ? 'image/*,video/mp4,video/webm' : 'image/*';
    inp.onchange = function(){
      var f = inp.files && inp.files[0]; if (!f) return;
      if (comVideo && /^video\/(mp4|webm)$/.test(f.type)){
        if (f.size > 50 * 1024 * 1024) return falha(new Error('Vídeo grande demais (máx. 50 MB). Reduza ou corte o vídeo.'));
        return ok(f);
      }
      if (!/^image\//.test(f.type)) return falha(new Error('Escolha um arquivo de imagem'));
      var url = URL.createObjectURL(f), img = new Image();
      img.onerror = function(){ URL.revokeObjectURL(url); falha(new Error('Não consegui abrir essa imagem')); };
      img.onload = function(){
        var k = Math.min(1, maxLado / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
        cv.toBlob(function(b){
          if (b && b.type === 'image/webp') return ok(b);
          var c2 = document.createElement('canvas'); c2.width = w; c2.height = h; var x = c2.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0,0,w,h); x.drawImage(cv, 0, 0);
          c2.toBlob(function(j){ j ? ok(j) : falha(new Error('Não consegui preparar a imagem')); }, 'image/jpeg', .88);
        }, 'image/webp', .88);
      };
      img.src = url;
    };
    inp.click();
  });
}
function avatar(nome, img, cls){
  return '<div class="av ' + colorOf(nome) + (cls ? ' ' + cls : '') + '">' +
    (okUrl(img) && ehVideo(img) ? '<video src="' + esc(img) + '#t=0.1" muted playsinline preload="metadata"></video>' : okUrl(img) ? '<img src="' + esc(img) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createTextNode(\'' + esc(initials(nome)) + '\'))">' : esc(initials(nome))) + '</div>';
}
function data(iso){ try { return new Date(iso).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit' }); } catch(e){ return ''; } }

var toastT;
function toast(msg, err){
  var el = document.getElementById('toast');
  if (!el){ el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role','status'); el.innerHTML = '<i></i><span></span>'; document.body.appendChild(el); }
  el.querySelector('span').textContent = msg;
  el.classList.toggle('err', !!err); el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(function(){ el.classList.remove('on'); }, 3000);
}

var ICON = {
  bolt:'<svg viewBox="0 0 24 24" fill="#fff"><path d="M13.5 2 4 13.5h6.5L9.5 22 20 9.5h-6.6L13.5 2Z"/></svg>',
  wpp:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 14.4c-.3-.1-1.8-.9-2-1s-.5-.1-.7.1-.8 1-.9 1.2-.3.2-.6.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6a1.1 1.1 0 0 0-.8.4 3.4 3.4 0 0 0-1 2.5 5.9 5.9 0 0 0 1.2 3.1 13.4 13.4 0 0 0 5.2 4.6c1.9.8 2.7.9 3.6.7a3.1 3.1 0 0 0 2-1.4 2.5 2.5 0 0 0 .2-1.4c-.1-.2-.3-.3-.6-.4ZM12 21.8a9.8 9.8 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 1 1 12 21.8ZM12 0a12 12 0 0 0-10.3 18L0 24l6.2-1.6A12 12 0 1 0 12 0Z"/></svg>',
  edit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
  x:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  out:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
  info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>'
};

function ligarMenu(){
  var b = document.getElementById('burger'), s = document.getElementById('scrim');
  function set(o){ document.body.classList.toggle('menu-open', o); }
  if (b) b.onclick = function(){ set(!document.body.classList.contains('menu-open')); };
  if (s) s.onclick = function(){ set(false); };
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') set(false); });
  return set;
}

var UI = window.UI = { api:api, lsGet:lsGet, lsSet:lsSet, money:money, esc:esc, initials:initials, colorOf:colorOf, okUrl:okUrl, ehVideo:ehVideo, midia:midia, enviarImagem:enviarImagem, escolherImagem:escolherImagem,
  avatar:avatar, data:data, toast:toast, ICON:ICON, ligarMenu:ligarMenu, desenharFundo:desenharFundo };

(function(){
  if (!('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function(es){
    es.forEach(function(e){
      var v = e.target; v.muted = true;
      if (e.isIntersecting){ var p = v.play(); if (p && p.catch) p.catch(function(){}); } else v.pause();
    });
  }, { threshold: 0.25 });
  function varrer(no){
    if (!no || no.nodeType !== 1) return;
    var l = no.matches && no.matches('.p-media video') ? [no] : (no.querySelectorAll ? [].slice.call(no.querySelectorAll('.p-media video')) : []);
    l.forEach(function(v){ if (v._ob) return; v._ob = 1; v.muted = true; v.loop = true; v.playsInline = true; io.observe(v); });
  }
  new MutationObserver(function(ms){ ms.forEach(function(m){ [].forEach.call(m.addedNodes, varrer); }); }).observe(document.documentElement, { childList:true, subtree:true });
  document.addEventListener('DOMContentLoaded', function(){ varrer(document.body); });
})();

(function(){
  if (/^\/admin/.test(location.pathname)) return;
  var snap = null;
  function ler(){ return fetch('/api/publico', { cache:'no-store' }).then(function(r){ return r.ok ? r.text() : null; }).catch(function(){ return null; }); }
  ler().then(function(t){ snap = t; });
  function conferir(){
    if (document.hidden || snap === null) return;
    var m = document.getElementById('modal'); if (m && m.classList.contains('on')) return;
    ler().then(function(t){ if (t && snap && t !== snap) location.reload(); });
  }
  document.addEventListener('visibilitychange', conferir);
  window.addEventListener('pageshow', function(e){ if (e.persisted) conferir(); });
})();
lastW = window.innerWidth; UI._bgH = window.innerHeight;
desenharFundo();
})();
