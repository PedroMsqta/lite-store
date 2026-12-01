'use strict';
const crypto = require('crypto');
const config = require('./cfg');
const db = require('./db');
const auth = require('./auth');
const fs = require('fs');
const path = require('path');
const { ErroHttp, json, lerCorpo, lerBruto, UPLOADS, RE_UPLOAD, lerForm, cookie, redirecionar, ip, texto } = require('./util');

const TEMAS = ['laranja', 'azul', 'verde', 'rosa', 'vermelho', 'branco'];
const RE_NOME = /^[\p{L}\d_.\- ]{3,24}$/u;
const RE_EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;
const STATUS_PEDIDO = ['pendente', 'pago', 'entregue', 'cancelado'];

const SAL_FALSO = auth.hashSenha('x');
const novoId = (pref) => pref + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
const MAX_ADMINS = 10;
const idDono = (a) => 'c:' + (a.usuario || a.emails[0] || '');
function listaAdmins() {
  const criadores = config.criador.emails;
  const marca = (a) => ({ ...a, criador: a.emails.some((e) => criadores.includes(e)) });
  const donos = config.admins.map((a) => marca({ ...a, dono: true, id: idDono(a) }));
  const extras = db.ler('admins').map((x) => marca({ nome: x.nome || '', usuario: '', senha: '', senhaHash: '', emails: [String(x.email).toLowerCase()], dono: false, id: 'g:' + String(x.email).toLowerCase(), criadoEm: x.criadoEm }));
  const todos = donos.concat(extras);
  criadores.forEach((e) => { if (!todos.some((a) => a.emails.includes(e))) todos.push({ nome: config.criador.nome, usuario: '', senha: '', senhaHash: '', emails: [e], dono: false, criador: true, id: 'k:' + e }); });
  return todos.slice(0, MAX_ADMINS);
}
const adminPorEmail = (email) => { const e = String(email || '').trim().toLowerCase(); return e ? listaAdmins().find((a) => a.emails.includes(e)) || null : null; };
const fotoG = (f) => String(f || '').replace(/=s\d+(-c)?$/, '=s200-c');
function perfilDe(email, usuarios) {
  const e = String(email || '').trim().toLowerCase(); if (!e) return null;
  const u = (usuarios || db.ler('usuarios')).find((x) => x.google && String(x.email).toLowerCase() === e);
  return u ? { nome: u.nomeGoogle || u.nome, foto: fotoG(u.foto) } : null;
}
const nomeAdmin = (a) => a.nome || a.usuario || a.emails[0] || 'Admin';
const versaoAdmin = (a) => crypto.createHash('sha256').update(JSON.stringify([a.id, a.usuario, a.senha, a.senhaHash, a.emails, a.criadoEm || '', !!a.dono, !!a.criador])).digest('hex').slice(0, 16);
function auditar(req, acao, quem) {
  try {
    const l = db.ler('auditoria');
    l.unshift({ t: new Date().toISOString(), ip: ip(req), acao, quem: String(quem || '').slice(0, 120), email: (req && req._adm && req._adm.emails && req._adm.emails[0]) || '' });
    db.salvar('auditoria', l.slice(0, 200));
  } catch (_) {  }
}
const publicoUsuario = (u) => ({ id: u.id, admin: !!(u.google && adminPorEmail(u.email)), nome: u.nome, email: u.email, foto: String(u.foto || '').replace(/=s\d+(-c)?$/, '=s200-c'), google: !!u.google, criadoEm: u.criadoEm });

function horasSessao(qual) {
  const h = Number(config.sessao[qual]);
  if (!(h > 0)) throw new ErroHttp(500, 'Falta "sessao.' + qual + '" no config.json');
  return h;
}
function tokenCliente(u) { return auth.criarToken({ id: u.id, papel: 'cliente' }, horasSessao('horasCliente')); }
function tokenAdmin(a) { return auth.criarToken({ papel: 'admin', a: a.id, v: versaoAdmin(a) }, horasSessao('horasAdmin')); }

function clienteLogado(req) {
  const d = auth.lerToken(auth.tokenDoPedido(req));
  if (!d || d.papel !== 'cliente') return null;
  return db.ler('usuarios').find((u) => u.id === d.id) || null;
}
function adminLogado(req) {
  const d = auth.lerToken(auth.tokenDoPedido(req));
  if (!d || d.papel !== 'admin' || !d.a) return null;
  const a = listaAdmins().find((x) => x.id === d.a);
  return a && auth.igual(d.v, versaoAdmin(a)) ? a : null;
}

function protegerForcaBruta(req, tipo, quem) {
  const chave = tipo + ':' + ip(req) + (quem ? ':' + quem : '');
  if (auth.bloqueado(chave)) throw new ErroHttp(429, `Muitas tentativas. Espere ${auth.minutosRestantes(chave)} min e tente de novo.`);
  return chave;
}

function contaGoogle(g) {
  const usuarios = db.ler('usuarios');
  let u = usuarios.find((x) => x.email === g.email);
  const nomeGoogle = String(g.nome || g.email.split('@')[0]).trim().slice(0, 60);
  if (!u) {
    u = { id: novoId('u'), nome: nomeGoogle, nomeGoogle, email: g.email, senha: null, google: true, foto: g.foto, criadoEm: new Date().toISOString() };
    usuarios.push(u);
  } else {
    u.google = true;
    u.nomeGoogle = nomeGoogle;
    if (g.foto) u.foto = g.foto;
    if (!u.senha) u.nome = nomeGoogle;
  }
  db.salvar('usuarios', usuarios);
  return u;
}

async function voltaGoogle(req, res, admin) {
  const destino = admin ? '/admin' : '/';
  const erro = (msg) => redirecionar(res, destino + '#gerro=' + encodeURIComponent(msg));
  try {
    const chaveG = protegerForcaBruta(req, 'google');
    const f = await lerForm(req);
    const csrf = cookie(req, 'g_csrf_token');
    if (!csrf || csrf !== f.g_csrf_token) return erro('Não foi possível confirmar o login do Google. Tente de novo.');
    const g = await auth.verificarGoogle(f.credential, config.google.clientId);
    if (admin) {
      const adm = adminPorEmail(g.email);
      if (!adm) { auth.falhou(chaveG); auditar(req, 'google_admin_negado', g.email); return erro('Esse Gmail não tem acesso ao painel'); }
      contaGoogle(g);
      auditar(req, 'google_admin_entrou', g.email);
      return redirecionar(res, destino + '#gtoken=' + encodeURIComponent(tokenAdmin(adm)));
    }
    return redirecionar(res, destino + '#gtoken=' + encodeURIComponent(tokenCliente(contaGoogle(g))));
  } catch (e) { return erro(e.message || 'Erro no login com Google'); }
}

function nomeLivre(base, usuarios) {
  let n = (base || 'cliente').replace(/[^\p{L}\d_.\- ]/gu, '').trim().slice(0, 20);
  if (n.length < 3) n = 'cliente';
  const existe = (x) => usuarios.some((u) => u.nome.toLowerCase() === x.toLowerCase());
  let final = n, i = 1;
  while (existe(final)) final = n.slice(0, 20) + (++i);
  return final;
}

const linkRede = (v, base) => { const t = texto(v, 200); if (!t) return ''; if (/^https?:\/\//i.test(t)) return t; const u = t.replace(/^@/, '').replace(/[^\w.]/g, ''); return u ? base + u : ''; };
const imagemOk = (t) => /^https?:\/\//i.test(t) || RE_UPLOAD.test(t);
const linkImagem = (v) => { const t = texto(v, 500); return imagemOk(t) ? t : ''; };

function validarProduto(b) {
  const nome = texto(b.nome, 2000);
  if (!nome) throw new ErroHttp(400, 'Nome é obrigatório');
  const imagem = texto(b.imagem, 500);
  if (imagem && !imagemOk(imagem)) throw new ErroHttp(400, 'Imagem inválida');
  const tempo = !!b.tempo;
  if (!Array.isArray(b.planos) || !b.planos.length) throw new ErroHttp(400, 'Coloque o preço do produto');
  if (b.planos.length > 10) throw new ErroHttp(400, 'Máximo de 10 planos');
  const preco_ = (p, n) => { const v = Math.round(Number(p && p.preco) * 100) / 100; if (!isFinite(v) || v < 0 || v > 1e7) throw new ErroHttp(400, `Preço inválido${n ? ' no plano "' + n + '"' : ''}`); return v; };
  let planos;
  if (!tempo) {
    planos = [{ nome: 'Único', preco: preco_(b.planos[0]) }];
  } else {
    const UN = { horas: ['hora', 'horas', 'Por hora'], dias: ['dia', 'dias', 'Diário'], semanas: ['semana', 'semanas', 'Semanal'], meses: ['mês', 'meses', 'Mensal'], anos: ['ano', 'anos', 'Anual'] };
    planos = b.planos.map((p) => {
      if (p && p.unidade === 'custom') {
        const rot = texto(p.rotulo, 40);
        if (!rot) throw new ErroHttp(400, 'Digite a validade personalizada de cada plano');
        return { nome: rot, preco: preco_(p, rot), unidade: 'custom' };
      }
      const un = p && p.unidade, qtd = Math.floor(Number(p && p.qtd));
      if (!UN[un] || !(qtd >= 1 && qtd <= 3650)) throw new ErroHttp(400, 'Escolha a duração de cada plano (número + dias/semanas/meses/anos)');
      const nome = qtd === 1 ? UN[un][2] : `${qtd} ${UN[un][1]}`;
      return { nome, preco: preco_(p, nome), qtd, unidade: un };
    });
  }
  return {
    nome,
    descricao: texto(b.descricao, 200000),
    categoria: texto(b.categoria, 500),
    imagem,
    status: b.status === 'pausado' ? 'pausado' : 'ativo',
    destaque: !!b.destaque,
    tempo,
    planos,
  };
}

async function rotas(req, res, url) {
  const r = url.pathname.replace(/\/+$/, '');
  const m = req.method;

  if (m === 'GET' && r === '/api/publico') {
    const l = db.ler('loja');
    return json(res, 200, {
      nomeLoja: l.nomeLoja, subtitulo: l.subtitulo, whatsapp: l.whatsapp || '', instagram: l.instagram || '', tiktok: l.tiktok || '', googleClientId: config.google.clientId || '',
      criadorNome: l.criadorNome || ((config.criador && config.criador.nome) || '').replace(/^Nome do criador.*/i,''), criadorCargo: l.criadorCargo || '', criadorSobre: l.criadorSobre || '',
      categorias: Array.isArray(l.categorias) ? l.categorias : [],
      banner: l.banner || '', fotoCriador: l.fotoCriador || (((config.criador && config.criador.emails) || []).map((e) => perfilDe(e)).find(Boolean) || {}).foto || '',
      corTema: TEMAS.includes(l.corTema) ? l.corTema : 'laranja',
    });
  }

  if (m === 'POST' && r === '/api/auth/registrar') {
    const chave = protegerForcaBruta(req, 'reg');
    const b = await lerCorpo(req);
    const nome = texto(b.nome, 24), email = texto(b.email, 254).toLowerCase(), senha = typeof b.senha === 'string' ? b.senha : '';
    if (!RE_NOME.test(nome)) throw new ErroHttp(400, 'Nome deve ter de 3 a 24 letras/números');
    if (!RE_EMAIL.test(email)) throw new ErroHttp(400, 'Gmail inválido');
    if (senha.length < 6 || senha.length > 128) throw new ErroHttp(400, 'A senha precisa ter pelo menos 6 caracteres');
    const usuarios = db.ler('usuarios');
    if (usuarios.some((u) => u.nome.toLowerCase() === nome.toLowerCase())) { auth.falhou(chave); throw new ErroHttp(409, 'Esse nome já está em uso'); }
    if (usuarios.some((u) => u.email === email)) throw new ErroHttp(409, 'Esse Gmail já tem conta. Faça login.');
    const u = { id: novoId('u'), nome, email, senha: auth.hashSenha(senha), google: false, foto: '', criadoEm: new Date().toISOString() };
    usuarios.push(u);
    db.salvar('usuarios', usuarios);
    return json(res, 201, { token: tokenCliente(u), usuario: publicoUsuario(u) });
  }

  if (m === 'POST' && r === '/api/auth/entrar') {
    const b = await lerCorpo(req);
    const quem = texto(b.nome, 254).toLowerCase(), senha = typeof b.senha === 'string' ? b.senha : '';
    const chave = protegerForcaBruta(req, 'login', quem);
    const achados = db.ler('usuarios').filter((x) => String(x.nome).toLowerCase() === quem || String(x.email).toLowerCase() === quem);
    const u = achados.find((x) => x.senha) || achados[0];
    if (!u) { auth.conferirSenha(senha, SAL_FALSO); auth.falhou(chave); throw new ErroHttp(401, 'Conta ou senha incorretos. Confira os dados ou toque em "Criar conta".'); }
    if (!u.senha) throw new ErroHttp(400, 'Essa conta foi criada com o Google. Use o botão "Continuar com o Google".');
    if (!auth.conferirSenha(senha, u.senha)) {
      const resta = auth.falhou(chave);
      throw new ErroHttp(401, resta > 0 ? `Senha incorreta. Restam ${resta} tentativa${resta > 1 ? 's' : ''}.` : 'Muitas tentativas. Espere 5 minutos.');
    }
    auth.acertou(chave);
    return json(res, 200, { token: tokenCliente(u), usuario: publicoUsuario(u) });
  }

  if (m === 'POST' && r === '/api/auth/google') {
    protegerForcaBruta(req, 'google');
    const g = await auth.verificarGoogle((await lerCorpo(req)).credencial, config.google.clientId).catch((e) => { throw new ErroHttp(401, e.message); });
    const u = contaGoogle(g);
    return json(res, 200, { token: tokenCliente(u), usuario: publicoUsuario(u) });
  }
  if (m === 'POST' && r === '/api/auth/google-redirect') return voltaGoogle(req, res, false);
  if (m === 'POST' && r === '/api/admin/google-redirect') return voltaGoogle(req, res, true);

  if (m === 'POST' && r === '/api/admin/google') {
    const chave = protegerForcaBruta(req, 'admin');
    const g = await auth.verificarGoogle((await lerCorpo(req)).credencial, config.google.clientId).catch((e) => { throw new ErroHttp(401, e.message); });
    const adm = adminPorEmail(g.email);
    if (!adm) { auth.falhou(chave); auditar(req, 'google_admin_negado', g.email); throw new ErroHttp(403, 'Esse Gmail não tem acesso ao painel'); }
    contaGoogle(g);
    auth.acertou(chave); auditar(req, 'google_admin_entrou', g.email);
    return json(res, 200, { token: tokenAdmin(adm), dono: nomeAdmin(adm) });
  }

  if (r.startsWith('/api/admin/')) {
    const adm = adminLogado(req);
    if (!adm) throw new ErroHttp(401, 'Sessão expirada. Entre de novo.');
    return rotasAdmin(req, res, r, m, adm);
  }

  const u = clienteLogado(req);
  if (!u) throw new ErroHttp(401, 'Faça login para continuar');

  if (m === 'GET' && r === '/api/eu') return json(res, 200, publicoUsuario(u));

  if (m === 'GET' && r === '/api/loja') {
    return json(res, 200, { config: db.ler('loja'), produtos: db.ler('produtos').filter((p) => p.status !== 'pausado' && p.planos && p.planos.length) });
  }

  if (m === 'GET' && r === '/api/pedidos') {
    return json(res, 200, db.ler('pedidos').filter((p) => p.clienteId === u.id));
  }

  if (m === 'POST' && r === '/api/pedidos') {
    const b = await lerCorpo(req);
    const prod = db.ler('produtos').find((p) => p.id === b.produtoId && p.status !== 'pausado');
    const plano = prod && prod.planos[Number(b.plano)];
    if (!plano) throw new ErroHttp(400, 'Produto ou plano indisponível');
    const pedidos = db.ler('pedidos');
    const numero = pedidos.reduce((mx, p) => Math.max(mx, p.numero || 0), 1000) + 1;
    const ped = {
      id: novoId('o'), numero, clienteId: u.id, clienteNome: u.nome, clienteEmail: u.email,
      produtoId: prod.id, produto: prod.nome, plano: plano.nome, preco: plano.preco,
      status: 'pendente', criadoEm: new Date().toISOString(),
    };
    pedidos.unshift(ped);
    db.salvar('pedidos', pedidos);
    return json(res, 201, ped);
  }

  throw new ErroHttp(404, 'Rota não encontrada');
}

async function rotasAdmin(req, res, r, m, adm) {
  req._adm = adm;
  if (m === 'GET' && r === '/api/admin/admins') {
    const us = db.ler('usuarios');
    return json(res, 200, {
      eu: { dono: adm.dono, email: adm.emails[0] },
      max: MAX_ADMINS,
      admins: listaAdmins().map((a) => { const pf = a.emails.map((e) => perfilDe(e, us)).find(Boolean); return { nome: (pf && pf.nome) || nomeAdmin(a), foto: (pf && pf.foto) || '', emails: a.emails, dono: a.dono, criador: !!a.criador, criadoEm: a.criadoEm || null }; }),
      log: db.ler('auditoria').slice(0, 30).map((l) => {
        const q = String(l.quem || '');
        let em = l.email || (q.match(/[^\s@]+@[^\s@]+\.[^\s@]+/) || [''])[0];
        if (!em) { const dono = listaAdmins().find((a) => a.nome && q.toLowerCase().startsWith(String(a.nome).toLowerCase())) || listaAdmins().find((a) => a.usuario && q.toLowerCase().startsWith(String(a.usuario).toLowerCase())); if (dono) em = dono.emails[0]; }
        const pf = perfilDe(em, us);
        return pf ? { ...l, perfil: pf, quem: em && !q.includes(em) ? q + ' · ' + em : q } : l;
      }),
    });
  }
  if (m === 'POST' && r === '/api/admin/admins') {
    if (!adm.dono) throw new ErroHttp(403, 'Só o dono (config.json) pode adicionar administradores');
    const b = await lerCorpo(req);
    const email = texto(b.email, 254).toLowerCase();
    if (!RE_EMAIL.test(email) || !/@(gmail|googlemail)\.com$/.test(email)) throw new ErroHttp(400, 'Digite um Gmail válido (…@gmail.com)');
    if (adminPorEmail(email)) throw new ErroHttp(409, 'Esse Gmail já é administrador');
    if (listaAdmins().length >= MAX_ADMINS) throw new ErroHttp(400, 'Limite de ' + MAX_ADMINS + ' administradores atingido');
    const l = db.ler('admins');
    l.push({ email, nome: texto(b.nome, 500), adicionadoPor: nomeAdmin(adm), criadoEm: new Date().toISOString() });
    db.salvar('admins', l);
    auditar(req, 'admin_adicionado', email + ' por ' + nomeAdmin(adm));
    return json(res, 201, { ok: true });
  }
  if (m === 'DELETE' && r.startsWith('/api/admin/admins/')) {
    if (!adm.dono) throw new ErroHttp(403, 'Só o dono (config.json) pode remover administradores');
    const email = decodeURIComponent(r.slice('/api/admin/admins/'.length)).toLowerCase();
    const l = db.ler('admins');
    if (!l.some((x) => String(x.email).toLowerCase() === email)) throw new ErroHttp(404, 'Administrador não encontrado (donos só saem pelo config.json)');
    db.salvar('admins', l.filter((x) => String(x.email).toLowerCase() !== email));
    auditar(req, 'admin_removido', email + ' por ' + nomeAdmin(adm));
    return json(res, 200, { ok: true });
  }

  if (m === 'GET' && r === '/api/admin/painel') {
    return json(res, 200, {
      dono: (perfilDe(adm.emails[0]) || {}).nome || (adm.dono && db.ler('loja').donoNome) || nomeAdmin(adm),
      donoFoto: (perfilDe(adm.emails[0]) || {}).foto || '',
      perm: { dono: !!adm.dono, criador: !!adm.criador },
      loja: db.ler('loja'),
      produtos: db.ler('produtos'),
      pedidos: db.ler('pedidos').map((p) => { const c = db.ler('usuarios').find((x) => x.id === p.clienteId); return c ? { ...p, clienteNome: (c.google && c.nomeGoogle) || c.nome, clienteFoto: c.google ? fotoG(c.foto) : '' } : p; }),
      clientes: db.ler('usuarios').map(publicoUsuario),
    });
  }

  if (m === 'POST' && r === '/api/admin/upload-parte') {
    const q = new URL(req.url, 'http://local').searchParams;
    const id = String(q.get('id') || ''), fim = q.get('fim') === '1';
    if (!/^[a-f0-9]{16}$/.test(id)) throw new ErroHttp(400, 'Envio inválido');
    fs.mkdirSync(UPLOADS, { recursive: true, mode: 0o700 });
    for (const f of fs.readdirSync(UPLOADS)) {
      if (!f.startsWith('.parte-')) continue;
      try { if (Date.now() - fs.statSync(path.join(UPLOADS, f)).mtimeMs > 3600e3) fs.unlinkSync(path.join(UPLOADS, f)); } catch (_) {}
    }
    const arq = path.join(UPLOADS, '.parte-' + id);
    const dado = await lerBruto(req, 1024 * 1024);
    let atual = 0;
    try { atual = fs.statSync(arq).size; } catch (_) { if (fs.readdirSync(UPLOADS).length >= 1000) throw new ErroHttp(400, 'Limite de arquivos atingido'); }
    if (atual + dado.length > 50 * 1024 * 1024) { try { fs.unlinkSync(arq); } catch (_) {} throw new ErroHttp(413, 'Vídeo grande demais (máx. 50 MB)'); }
    if (atual === 0 && dado.length < 12) throw new ErroHttp(400, 'Arquivo vazio ou inválido');
    fs.appendFileSync(arq, dado, { mode: 0o600 });
    if (!fim) return json(res, 200, { ok: true });
    const b = Buffer.alloc(12); const fd = fs.openSync(arq, 'r'); fs.readSync(fd, b, 0, 12, 0); fs.closeSync(fd);
    let ext = '';
    if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') ext = 'png';
    else if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ext = 'jpg';
    else if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') ext = 'webp';
    else if (b.toString('latin1', 0, 4) === 'GIF8') ext = 'gif';
    else if (b.toString('latin1', 4, 8) === 'ftyp') ext = 'mp4';
    else if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) ext = 'webm';
    const total = fs.statSync(arq).size;
    if (!ext) { fs.unlinkSync(arq); throw new ErroHttp(400, 'Envie uma foto (PNG, JPG, WEBP, GIF) ou vídeo (MP4, WEBM)'); }
    if (!/^(mp4|webm)$/.test(ext) && total > 4 * 1024 * 1024) { fs.unlinkSync(arq); throw new ErroHttp(413, 'Foto grande demais (máx. 4 MB)'); }
    const nome = crypto.randomBytes(12).toString('hex') + '.' + ext;
    fs.renameSync(arq, path.join(UPLOADS, nome));
    auditar(req, 'imagem_enviada', nome + ' por ' + nomeAdmin(adm));
    return json(res, 201, { url: '/uploads/' + nome });
  }

  if (m === 'POST' && r === '/api/admin/upload') {
    const MAX_IMG = 4 * 1024 * 1024, MAX_VID = 50 * 1024 * 1024;
    fs.mkdirSync(UPLOADS, { recursive: true, mode: 0o700 });
    if (fs.readdirSync(UPLOADS).length >= 1000) throw new ErroHttp(400, 'Limite de arquivos atingido');
    const tmp = path.join(UPLOADS, '.tmp-' + crypto.randomBytes(8).toString('hex'));
    const fd = fs.openSync(tmp, 'w', 0o600);
    let tam = 0, cabeca = Buffer.alloc(0), ext = '';
    const apagar = () => { try { fs.closeSync(fd); } catch (_) {} try { fs.unlinkSync(tmp); } catch (_) {} };
    const detectar = (b) => {
      if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return 'png';
      if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
      if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
      if (b.toString('latin1', 0, 4) === 'GIF8') return 'gif';
      if (b.toString('latin1', 4, 8) === 'ftyp') return 'mp4';
      if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm';
      return '';
    };
    try {
      await new Promise((ok, falha) => {
        req.on('data', (c) => {
          try {
            tam += c.length;
            if (!ext) {
              cabeca = Buffer.concat([cabeca, c]);
              if (cabeca.length < 12) return fs.writeSync(fd, c);
              ext = detectar(cabeca);
              if (!ext) throw new ErroHttp(400, 'Envie uma foto (PNG, JPG, WEBP, GIF) ou vídeo (MP4, WEBM)');
            }
            if (tam > (/^(mp4|webm)$/.test(ext) ? MAX_VID : MAX_IMG)) throw new ErroHttp(413, /^(mp4|webm)$/.test(ext) ? 'Vídeo grande demais (máx. 50 MB)' : 'Foto grande demais (máx. 4 MB)');
            fs.writeSync(fd, c);
          } catch (e) { req.pause(); falha(e); }
        });
        req.on('end', ok); req.on('error', falha);
      });
      if (!ext) throw new ErroHttp(400, 'Arquivo vazio ou inválido');
    } catch (e) { apagar(); throw e; }
    fs.closeSync(fd);
    const nome = crypto.randomBytes(12).toString('hex') + '.' + ext;
    fs.renameSync(tmp, path.join(UPLOADS, nome));
    auditar(req, 'imagem_enviada', nome + ' por ' + nomeAdmin(adm));
    return json(res, 201, { url: '/uploads/' + nome });
  }

  if (m === 'PUT' && r === '/api/admin/loja') {
    if (!adm.dono) throw new ErroHttp(403, 'Só o dono da loja pode mudar os dados da loja e a cor do site');
    const b = await lerCorpo(req);
    const loja = {
      ...db.ler('loja'),
      nomeLoja: texto(b.nomeLoja, 500) || 'Loja',
      subtitulo: texto(b.subtitulo, 500),
      donoNome: texto(b.donoNome, 500),
      whatsapp: String(b.whatsapp || '').replace(/\D/g, '').slice(0, 15),
      instagram: linkRede(b.instagram, 'https://instagram.com/'),
      tiktok: linkRede(b.tiktok, 'https://www.tiktok.com/@'),
      corTema: TEMAS.includes(b.corTema) ? b.corTema : 'laranja',
    };
    db.salvar('loja', loja);
    auditar(req, 'loja_alterada', nomeAdmin(adm) + ' (cor: ' + loja.corTema + ')');
    return json(res, 200, loja);
  }

  if (m === 'PUT' && r === '/api/admin/criador') {
    if (!adm.criador) throw new ErroHttp(403, 'Só o criador do site pode editar o perfil do criador');
    const b = await lerCorpo(req);
    const loja = {
      ...db.ler('loja'),
      criadorNome: texto(b.criadorNome, 300),
      criadorCargo: texto(b.criadorCargo, 500),
      criadorSobre: texto(b.criadorSobre, 200000),
      fotoCriador: linkImagem(b.fotoCriador),
    };
    db.salvar('loja', loja);
    auditar(req, 'criador_alterado', nomeAdmin(adm));
    return json(res, 200, loja);
  }

  if (m === 'PUT' && r === '/api/admin/categorias') {
    const b = await lerCorpo(req);
    if (!Array.isArray(b.lista)) throw new ErroHttp(400, 'Lista de categorias inválida');
    const vistos = new Set(), lista = [];
    for (const c of b.lista.slice(0, 500)) {
      const t = texto(c, 500);
      if (!t || vistos.has(t.toLowerCase())) continue;
      vistos.add(t.toLowerCase()); lista.push(t);
    }
    const ren = {};
    if (b.renomear && typeof b.renomear === 'object') for (const k of Object.keys(b.renomear).slice(0, 500)) ren[texto(k, 500)] = texto(b.renomear[k], 500);
    const produtos = db.ler('produtos'); let mexeu = false;
    produtos.forEach((p) => {
      let c = p.categoria || '';
      if (c && Object.prototype.hasOwnProperty.call(ren, c) && ren[c]) c = ren[c];
      if (c && !vistos.has(c.toLowerCase())) c = '';
      if (c !== (p.categoria || '')) { p.categoria = c; mexeu = true; }
    });
    if (mexeu) db.salvar('produtos', produtos);
    db.salvar('loja', { ...db.ler('loja'), categorias: lista });
    auditar(req, 'categorias_alteradas', nomeAdmin(adm) + ' (' + lista.length + ' categorias)');
    return json(res, 200, { categorias: lista });
  }

  if (m === 'POST' && r === '/api/admin/produtos') {
    const p = validarProduto(await lerCorpo(req));
    p.id = novoId('p');
    p.criadoEm = new Date().toISOString();
    const lista = db.ler('produtos');
    lista.unshift(p);
    db.salvar('produtos', lista);
    return json(res, 201, p);
  }

  let mm = r.match(/^\/api\/admin\/produtos\/([\w-]+)$/);
  if (mm && m === 'PUT') {
    const lista = db.ler('produtos');
    const i = lista.findIndex((p) => p.id === mm[1]);
    if (i < 0) throw new ErroHttp(404, 'Produto não encontrado');
    const p = validarProduto(await lerCorpo(req));
    lista[i] = { ...p, id: lista[i].id, criadoEm: lista[i].criadoEm };
    db.salvar('produtos', lista);
    return json(res, 200, lista[i]);
  }
  if (mm && m === 'DELETE') {
    const lista = db.ler('produtos');
    const nova = lista.filter((p) => p.id !== mm[1]);
    if (nova.length === lista.length) throw new ErroHttp(404, 'Produto não encontrado');
    db.salvar('produtos', nova);
    return json(res, 200, { ok: true });
  }

  mm = r.match(/^\/api\/admin\/pedidos\/([\w-]+)$/);
  if (mm && m === 'PUT') {
    const b = await lerCorpo(req);
    if (!STATUS_PEDIDO.includes(b.status)) throw new ErroHttp(400, 'Status inválido');
    const pedidos = db.ler('pedidos');
    const p = pedidos.find((x) => x.id === mm[1]);
    if (!p) throw new ErroHttp(404, 'Pedido não encontrado');
    p.status = b.status;
    db.salvar('pedidos', pedidos);
    return json(res, 200, p);
  }
  if (mm && m === 'DELETE') {
    const pedidos = db.ler('pedidos');
    const nova = pedidos.filter((x) => x.id !== mm[1]);
    if (nova.length === pedidos.length) throw new ErroHttp(404, 'Pedido não encontrado');
    db.salvar('pedidos', nova);
    return json(res, 200, { ok: true });
  }

  mm = r.match(/^\/api\/admin\/clientes\/([\w-]+)$/);
  if (mm && m === 'DELETE') {
    const usuarios = db.ler('usuarios');
    const nova = usuarios.filter((u) => u.id !== mm[1]);
    if (nova.length === usuarios.length) throw new ErroHttp(404, 'Cliente não encontrado');
    db.salvar('usuarios', nova);
    return json(res, 200, { ok: true });
  }

  throw new ErroHttp(404, 'Rota não encontrada');
}

module.exports = rotas;
