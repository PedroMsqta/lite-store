(function(){
var C=window.LOJA_CFG,F=window.firebase;
var gh=/github\.io$/.test(location.hostname)||!!(C&&C.github===true);
window.LOJA_GITHUB=gh;
if(!gh||!C||!F)return;
var ok=!!(C.firebase&&C.firebase.apiKey);
var real=window.fetch.bind(window),auth,db,pronto,PARTES={};
if(ok){
F.initializeApp(C.firebase);
auth=F.auth();db=F.firestore();
pronto=new Promise(function(r){var o=auth.onAuthStateChanged(function(){o();r()})});
}
var TEMAS=['laranja','azul','verde','rosa','vermelho','branco'];
var STATUS=['pendente','pago','entregue','cancelado'];
var RE_NOME=/^[\p{L}\d_.\- ]{3,24}$/u;
var RE_EMAIL=/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;
var MAX_ADMINS=10;
function ERR(s,m){var e=new Error(m);e.status=s;return e}
function resp(s,j){return new Response(JSON.stringify(j),{status:s,headers:{'Content-Type':'application/json'}})}
var agora=function(){return new Date().toISOString()};
var low=function(s){return String(s||'').trim().toLowerCase()};
var texto=function(v,n){return String(v==null?'':v).trim().slice(0,n)};
var col=function(n){return db.collection(n)};
var cfgDoc=function(){return col('loja').doc('config')};
var fotoG=function(f){return String(f||'').replace(/=s\d+(-c)?$/,'=s200-c')};
var eDono=function(e){return (C.donos||[]).map(low).indexOf(low(e))>-1};
var eCriador=function(e){return (C.criadores||[]).map(low).indexOf(low(e))>-1};
var porData=function(a,b){return String(b.criadoEm||'').localeCompare(String(a.criadoEm||''))};
async function lista(n){var s=await col(n).get();return s.docs.map(function(d){var x=d.data();x.id=d.id;return x})}
async function lerLoja(){var s=await cfgDoc().get();return s.exists?s.data():{}}
async function ehAdmin(email){
email=low(email);
if(!email)return false;
if(eDono(email)||eCriador(email))return true;
try{return (await col('admins').doc(email).get()).exists}catch(_){return false}
}
function aud(acao,quem){
try{col('auditoria').add({t:agora(),acao:acao,quem:String(quem||'').slice(0,120),email:low(auth.currentUser&&auth.currentUser.email)}).catch(function(){})}catch(_){}
}
async function perfilDoc(fu){
var r=col('usuarios').doc(fu.uid),s=await r.get();
if(s.exists)return s.data();
var g=fu.providerData.some(function(p){return p.providerId==='google.com'});
var u={nome:texto(fu.displayName||String(fu.email).split('@')[0],24),nomeGoogle:g?texto(fu.displayName,60):'',email:low(fu.email),foto:fu.photoURL||'',google:g,criadoEm:agora()};
await r.set(u);
return u;
}
async function contaGoogle(fu){
var r=col('usuarios').doc(fu.uid),s=await r.get(),nomeG=texto(fu.displayName||String(fu.email).split('@')[0],60);
var u=s.exists?s.data():{nome:nomeG,email:low(fu.email),criadoEm:agora()};
u.google=true;u.nomeGoogle=nomeG;u.email=low(fu.email);
if(fu.photoURL)u.foto=fu.photoURL;
if(!s.exists)u.nome=nomeG;
await r.set(u);
return u;
}
async function pubU(id,u,adms){
var admin=false;
if(u.google)admin=adms?adms.indexOf(low(u.email))>-1:await ehAdmin(u.email);
return {id:id,admin:admin,nome:u.nome,email:u.email,foto:fotoG(u.foto),google:!!u.google,criadoEm:u.criadoEm};
}
async function entrarGoogle(cred){
if(!cred)throw ERR(401,'Não foi possível confirmar o login do Google.');
try{return (await auth.signInWithCredential(F.auth.GoogleAuthProvider.credential(cred))).user}
catch(e){throw ERR(401,'Não foi possível entrar com o Google. Confira o Client ID e os domínios autorizados.')}
}
function linkRede(v,base){
var t=texto(v,200);
if(!t)return '';
if(/^https?:\/\//i.test(t))return t;
var u=t.replace(/^@/,'').replace(/[^\w.]/g,'');
return u?base+u:'';
}
var imgOk=function(t){return /^https?:\/\//i.test(t)||/^data:image\/(webp|png|jpeg|gif);base64,/.test(t)};
function validarProduto(b){
var nome=texto(b.nome,2000);
if(!nome)throw ERR(400,'Nome é obrigatório');
var imagem=String(b.imagem||'').trim();
if(imagem&&(!imgOk(imagem)||imagem.length>700000))throw ERR(400,'Imagem inválida');
var tempo=!!b.tempo;
if(!Array.isArray(b.planos)||!b.planos.length)throw ERR(400,'Coloque o preço do produto');
if(b.planos.length>10)throw ERR(400,'Máximo de 10 planos');
function pr(p,n){var v=Math.round(Number(p&&p.preco)*100)/100;if(!isFinite(v)||v<0||v>1e7)throw ERR(400,'Preço inválido'+(n?' no plano "'+n+'"':''));return v}
var planos;
if(!tempo){planos=[{nome:'Único',preco:pr(b.planos[0])}]}
else{
var UN={horas:['hora','horas','Por hora'],dias:['dia','dias','Diário'],semanas:['semana','semanas','Semanal'],meses:['mês','meses','Mensal'],anos:['ano','anos','Anual']};
planos=b.planos.map(function(p){
if(p&&p.unidade==='custom'){var rot=texto(p.rotulo,40);if(!rot)throw ERR(400,'Digite a validade personalizada de cada plano');return {nome:rot,preco:pr(p,rot),unidade:'custom'}}
var un=p&&p.unidade,qtd=Math.floor(Number(p&&p.qtd));
if(!UN[un]||!(qtd>=1&&qtd<=3650))throw ERR(400,'Escolha a duração de cada plano (número + dias/semanas/meses/anos)');
var n=qtd===1?UN[un][2]:qtd+' '+UN[un][1];
return {nome:n,preco:pr(p,n),qtd:qtd,unidade:un};
});
}
return {nome:nome,descricao:texto(b.descricao,200000),categoria:texto(b.categoria,500),imagem:imagem,status:b.status==='pausado'?'pausado':'ativo',destaque:!!b.destaque,tempo:tempo,planos:planos};
}
async function comprimir(blob){
var bmp=await createImageBitmap(blob),lado=Math.min(1280,Math.max(bmp.width,bmp.height)),q=.85,url='';
for(var i=0;i<8;i++){
var k=Math.min(1,lado/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
c.width=Math.max(1,Math.round(bmp.width*k));c.height=Math.max(1,Math.round(bmp.height*k));
c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
url=c.toDataURL('image/webp',q);
if(url.length<=520000)break;
q=Math.max(.5,q-.1);lado*=.8;
}
return url;
}
async function finalizarUpload(blob,adm){
var b=new Uint8Array(await blob.slice(0,12).arrayBuffer()),s=String.fromCharCode.apply(null,b);
var img=(b[0]===0x89&&s.slice(1,4)==='PNG')||(b[0]===0xff&&b[1]===0xd8&&b[2]===0xff)||(s.slice(0,4)==='RIFF'&&s.slice(8,12)==='WEBP')||s.slice(0,4)==='GIF8';
if(s.slice(4,8)==='ftyp'||(b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3))throw ERR(400,'Vídeo não é aceito no GitHub. Hospede o vídeo (MP4) em outro lugar e cole o link https.');
if(!img)throw ERR(400,'Envie uma foto (PNG, JPG, WEBP, GIF)');
var url=await comprimir(blob);
aud('imagem_enviada','por '+adm);
return resp(201,{url:url});
}
async function rotaAdmin(m,r,b,fu,o){
var nomeAdm=fu.displayName||fu.email,dono=eDono(fu.email),criador=eCriador(fu.email),mm;
if(m==='GET'&&r==='/api/admin/admins'){
var us=await lista('usuarios');
var perf=function(e){var x=us.filter(function(y){return y.google&&low(y.email)===e})[0];return x?{nome:x.nomeGoogle||x.nome,foto:fotoG(x.foto)}:null};
var todos=(C.donos||[]).map(low).map(function(e){return {nome:C.donoNome,emails:[e],dono:true,criador:eCriador(e),criadoEm:null}});
(await lista('admins')).forEach(function(x){var e=low(x.id);todos.push({nome:x.nome||'',emails:[e],dono:false,criador:eCriador(e),criadoEm:x.criadoEm||null})});
(C.criadores||[]).map(low).forEach(function(e){if(!todos.some(function(a){return a.emails.indexOf(e)>-1}))todos.push({nome:C.donoNome,emails:[e],dono:false,criador:true,criadoEm:null})});
var admins=todos.slice(0,MAX_ADMINS).map(function(a){var pf=perf(a.emails[0]);return {nome:(pf&&pf.nome)||a.nome||a.emails[0],foto:(pf&&pf.foto)||'',emails:a.emails,dono:a.dono,criador:!!a.criador,criadoEm:a.criadoEm}});
var log=(await lista('auditoria')).sort(function(a,c){return String(c.t).localeCompare(String(a.t))}).slice(0,30).map(function(l){var pf=perf(low(l.email));if(pf)l.perfil=pf;return l});
return resp(200,{eu:{dono:dono,email:low(fu.email)},max:MAX_ADMINS,admins:admins,log:log});
}
if(m==='POST'&&r==='/api/admin/admins'){
if(!dono)throw ERR(403,'Só o dono pode adicionar administradores');
var em=texto(b.email,254).toLowerCase();
if(!RE_EMAIL.test(em)||!/@(gmail|googlemail)\.com$/.test(em))throw ERR(400,'Digite um Gmail válido (…@gmail.com)');
if(await ehAdmin(em))throw ERR(409,'Esse Gmail já é administrador');
if((await lista('admins')).length+(C.donos||[]).length>=MAX_ADMINS)throw ERR(400,'Limite de '+MAX_ADMINS+' administradores atingido');
await col('admins').doc(em).set({nome:texto(b.nome,500),adicionadoPor:nomeAdm,criadoEm:agora()});
aud('admin_adicionado',em+' por '+nomeAdm);
return resp(201,{ok:true});
}
if(m==='DELETE'&&r.indexOf('/api/admin/admins/')===0){
if(!dono)throw ERR(403,'Só o dono pode remover administradores');
var e2=decodeURIComponent(r.slice('/api/admin/admins/'.length)).toLowerCase(),ref=col('admins').doc(e2);
if(!(await ref.get()).exists)throw ERR(404,'Administrador não encontrado (donos só saem pelo arquivo de configuração)');
await ref.delete();
aud('admin_removido',e2+' por '+nomeAdm);
return resp(200,{ok:true});
}
if(m==='GET'&&r==='/api/admin/painel'){
var d=await Promise.all([lerLoja(),lista('produtos'),lista('pedidos'),lista('usuarios'),lista('admins')]);
var loja=d[0],us2=d[3],adms=(C.donos||[]).concat(C.criadores||[],d[4].map(function(x){return x.id})).map(low);
var me=us2.filter(function(x){return x.google&&low(x.email)===low(fu.email)})[0]||{};
loja.nomeLoja=loja.nomeLoja||'Lite Store';
var clientes=await Promise.all(us2.map(function(u){return pubU(u.id,u,adms)}));
var pedidos=d[2].sort(porData).map(function(p){var c=us2.filter(function(x){return x.id===p.clienteId})[0];return c?Object.assign({},p,{clienteNome:(c.google&&c.nomeGoogle)||c.nome,clienteFoto:c.google?fotoG(c.foto):''}):p});
return resp(200,{dono:me.nomeGoogle||me.nome||(dono&&loja.donoNome)||nomeAdm,donoFoto:fotoG(me.foto),perm:{dono:dono,criador:criador},loja:loja,produtos:d[1].sort(porData),pedidos:pedidos,clientes:clientes});
}
if(m==='POST'&&(r==='/api/admin/upload-parte'||r==='/api/admin/upload')){
var q=new URL(r==='/api/admin/upload-parte'?o.__url:'/x','http://l').searchParams,id=q.get('id')||'unico',fim=r==='/api/admin/upload'||q.get('fim')==='1';
(PARTES[id]=PARTES[id]||[]).push(o.body);
var tot=PARTES[id].reduce(function(s,p){return s+p.size},0);
if(tot>4*1024*1024){delete PARTES[id];throw ERR(413,'Foto grande demais (máx. 4 MB)')}
if(!fim)return resp(200,{ok:true});
var blob=new Blob(PARTES[id]);delete PARTES[id];
return finalizarUpload(blob,nomeAdm);
}
if(m==='PUT'&&r==='/api/admin/loja'){
if(!dono)throw ERR(403,'Só o dono da loja pode mudar os dados da loja e a cor do site');
var nl=Object.assign(await lerLoja(),{nomeLoja:texto(b.nomeLoja,500)||'Loja',subtitulo:texto(b.subtitulo,500),donoNome:texto(b.donoNome,500),whatsapp:String(b.whatsapp||'').replace(/\D/g,'').slice(0,15),instagram:linkRede(b.instagram,'https://instagram.com/'),tiktok:linkRede(b.tiktok,'https://www.tiktok.com/@'),corTema:TEMAS.indexOf(b.corTema)>-1?b.corTema:'branco'});
await cfgDoc().set(nl);
aud('loja_alterada',nomeAdm+' (cor: '+nl.corTema+')');
return resp(200,nl);
}
if(m==='PUT'&&r==='/api/admin/criador'){
if(!criador)throw ERR(403,'Só o criador do site pode editar o perfil do criador');
var foto=String(b.fotoCriador||'').trim();
if(foto&&(!imgOk(foto)||foto.length>700000))foto='';
var nc=Object.assign(await lerLoja(),{criadorNome:texto(b.criadorNome,300),criadorCargo:texto(b.criadorCargo,500),criadorSobre:texto(b.criadorSobre,200000),fotoCriador:foto});
await cfgDoc().set(nc);
aud('criador_alterado',nomeAdm);
return resp(200,nc);
}
if(m==='PUT'&&r==='/api/admin/categorias'){
if(!Array.isArray(b.lista))throw ERR(400,'Lista de categorias inválida');
var vistos={},ls=[];
b.lista.slice(0,500).forEach(function(c){var t=texto(c,500);if(!t||vistos[t.toLowerCase()])return;vistos[t.toLowerCase()]=1;ls.push(t)});
var ren={};
if(b.renomear&&typeof b.renomear==='object')Object.keys(b.renomear).slice(0,500).forEach(function(k){ren[texto(k,500)]=texto(b.renomear[k],500)});
var ps=await lista('produtos'),bt=db.batch(),mexeu=false;
ps.forEach(function(p){
var c=p.categoria||'';
if(c&&Object.prototype.hasOwnProperty.call(ren,c)&&ren[c])c=ren[c];
if(c&&!vistos[c.toLowerCase()])c='';
if(c!==(p.categoria||'')){bt.update(col('produtos').doc(p.id),{categoria:c});mexeu=true}
});
if(mexeu)await bt.commit();
await cfgDoc().set(Object.assign(await lerLoja(),{categorias:ls}));
aud('categorias_alteradas',nomeAdm+' ('+ls.length+' categorias)');
return resp(200,{categorias:ls});
}
if(m==='POST'&&r==='/api/admin/produtos'){
var p=validarProduto(b);p.criadoEm=agora();
var nd=await col('produtos').add(p);
p.id=nd.id;
return resp(201,p);
}
mm=r.match(/^\/api\/admin\/produtos\/([\w-]+)$/);
if(mm&&m==='PUT'){
var pr1=col('produtos').doc(mm[1]),s1=await pr1.get();
if(!s1.exists)throw ERR(404,'Produto não encontrado');
var np=validarProduto(b);np.criadoEm=s1.data().criadoEm;
await pr1.set(np);np.id=mm[1];
return resp(200,np);
}
if(mm&&m==='DELETE'){
var pr2=col('produtos').doc(mm[1]);
if(!(await pr2.get()).exists)throw ERR(404,'Produto não encontrado');
await pr2.delete();
return resp(200,{ok:true});
}
mm=r.match(/^\/api\/admin\/pedidos\/([\w-]+)$/);
if(mm&&m==='PUT'){
if(STATUS.indexOf(b.status)<0)throw ERR(400,'Status inválido');
var po=col('pedidos').doc(mm[1]),s2=await po.get();
if(!s2.exists)throw ERR(404,'Pedido não encontrado');
await po.update({status:b.status});
var pd=s2.data();pd.id=mm[1];pd.status=b.status;
return resp(200,pd);
}
if(mm&&m==='DELETE'){
var po2=col('pedidos').doc(mm[1]);
if(!(await po2.get()).exists)throw ERR(404,'Pedido não encontrado');
await po2.delete();
return resp(200,{ok:true});
}
mm=r.match(/^\/api\/admin\/clientes\/([\w-]+)$/);
if(mm&&m==='DELETE'){
var cl=col('usuarios').doc(mm[1]);
if(!(await cl.get()).exists)throw ERR(404,'Cliente não encontrado');
await cl.delete();
return resp(200,{ok:true});
}
throw ERR(404,'Rota não encontrada');
}
async function tratar(url,o){
var u=new URL(url,'http://l'),r=u.pathname.replace(/\/+$/,''),m=(o.method||'GET').toUpperCase();
var h=o.headers||{},tk=/^Bearer\s+\S+/.test(h.Authorization||h.authorization||'');
var b={};
if(typeof o.body==='string'){try{b=JSON.parse(o.body)}catch(_){b={}}}
o.__url=url;
if(!ok){
if(m==='GET'&&r==='/api/publico')return resp(200,{nomeLoja:'Lite Store',subtitulo:'',whatsapp:'',instagram:'',tiktok:'',googleClientId:'',criadorNome:'',criadorCargo:'',criadorSobre:'',categorias:[],banner:'',fotoCriador:'',corTema:'branco'});
throw ERR(503,'Configure o Firebase em assets/configuracao.js');
}
if(m==='GET'&&r==='/api/publico'){
var l=await lerLoja();
return resp(200,{nomeLoja:l.nomeLoja||'Lite Store',subtitulo:l.subtitulo||'',whatsapp:l.whatsapp||'',instagram:l.instagram||'',tiktok:l.tiktok||'',googleClientId:C.googleClientId||'',criadorNome:l.criadorNome||C.donoNome||'',criadorCargo:l.criadorCargo||'',criadorSobre:l.criadorSobre||'',categorias:Array.isArray(l.categorias)?l.categorias:[],banner:l.banner||'',fotoCriador:l.fotoCriador||'',corTema:TEMAS.indexOf(l.corTema)>-1?l.corTema:'branco'});
}
await pronto;
if(m==='POST'&&r==='/api/auth/registrar'){
var nome=texto(b.nome,24),email=low(texto(b.email,254)),senha=typeof b.senha==='string'?b.senha:'';
if(!RE_NOME.test(nome))throw ERR(400,'Nome deve ter de 3 a 24 letras/números');
if(!RE_EMAIL.test(email))throw ERR(400,'Gmail inválido');
if(senha.length<6||senha.length>128)throw ERR(400,'A senha precisa ter pelo menos 6 caracteres');
var nl=nome.toLowerCase();
if((await col('nomes').doc(nl).get()).exists)throw ERR(409,'Esse nome já está em uso');
var cr;
try{cr=await auth.createUserWithEmailAndPassword(email,senha)}
catch(e){throw ERR(409,e.code==='auth/email-already-in-use'?'Esse Gmail já tem conta. Faça login.':'Não foi possível criar a conta')}
try{await col('nomes').doc(nl).set({uid:cr.user.uid,email:email})}
catch(e){await cr.user.delete();throw ERR(409,'Esse nome já está em uso')}
var nu={nome:nome,email:email,google:false,foto:'',criadoEm:agora()};
await col('usuarios').doc(cr.user.uid).set(nu);
return resp(201,{token:'fb',usuario:await pubU(cr.user.uid,nu)});
}
if(m==='POST'&&r==='/api/auth/entrar'){
var quem=low(texto(b.nome,254)),sn=typeof b.senha==='string'?b.senha:'',em2=quem;
if(quem.indexOf('@')<0){var nn=await col('nomes').doc(quem).get();em2=nn.exists?nn.data().email:''}
var falha='Conta ou senha incorretos. Confira os dados ou toque em "Criar conta".';
if(!em2)throw ERR(401,falha);
var c2;
try{c2=await auth.signInWithEmailAndPassword(em2,sn)}
catch(e){throw e.code==='auth/too-many-requests'?ERR(429,'Muitas tentativas. Espere alguns minutos e tente de novo.'):ERR(401,falha)}
return resp(200,{token:'fb',usuario:await pubU(c2.user.uid,await perfilDoc(c2.user))});
}
if(m==='POST'&&r==='/api/auth/google'){
var g=await entrarGoogle(b.credencial),ug=await contaGoogle(g);
return resp(200,{token:'fb',usuario:await pubU(g.uid,ug)});
}
if(m==='POST'&&r==='/api/admin/google'){
var ga=await entrarGoogle(b.credencial);
if(!ga.emailVerified||!(await ehAdmin(ga.email)))throw ERR(403,'Esse Gmail não tem acesso ao painel');
await contaGoogle(ga);
aud('google_admin_entrou',ga.email);
return resp(200,{token:'fb',dono:ga.displayName||ga.email});
}
var fu=auth.currentUser;
if(r.indexOf('/api/admin/')===0){
if(!tk||!fu||!fu.emailVerified||!(await ehAdmin(fu.email)))throw ERR(401,'Sessão expirada. Entre de novo.');
return rotaAdmin(m,r,b,fu,o);
}
if(!tk||!fu)throw ERR(401,'Faça login para continuar');
if(m==='GET'&&r==='/api/eu')return resp(200,await pubU(fu.uid,await perfilDoc(fu)));
if(m==='GET'&&r==='/api/loja'){
var ps=(await lista('produtos')).filter(function(p){return p.status!=='pausado'&&p.planos&&p.planos.length}).sort(porData);
return resp(200,{config:await lerLoja(),produtos:ps});
}
if(m==='GET'&&r==='/api/pedidos'){
var s=await col('pedidos').where('clienteId','==',fu.uid).get();
return resp(200,s.docs.map(function(d){var x=d.data();x.id=d.id;return x}).sort(porData));
}
if(m==='POST'&&r==='/api/pedidos'){
var ds=await col('produtos').doc(String(b.produtoId||'x')).get(),prod=ds.exists?ds.data():null;
var plano=prod&&prod.status!=='pausado'&&prod.planos[Number(b.plano)];
if(!plano)throw ERR(400,'Produto ou plano indisponível');
var cref=col('contador').doc('pedidos');
var numero=await db.runTransaction(async function(t){var cs=await t.get(cref),n=(cs.exists?cs.data().n:1000)+1;t.set(cref,{n:n});return n});
var up=await perfilDoc(fu);
var ped={numero:numero,clienteId:fu.uid,clienteNome:up.nome,clienteEmail:up.email,produtoId:ds.id,produto:prod.nome,plano:plano.nome,preco:plano.preco,status:'pendente',criadoEm:agora()};
var nd=await col('pedidos').add(ped);
ped.id=nd.id;
return resp(201,ped);
}
throw ERR(404,'Rota não encontrada');
}
window.fetch=function(i,o){
var u=typeof i==='string'?i:(i&&i.url)||'';
if(u.indexOf('/api/')!==0)return real(i,o);
return tratar(u,Object.assign({},o)).catch(function(e){return resp(e.status||500,{erro:e.status?e.message:'Erro interno'})});
};
})();
