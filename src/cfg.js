'use strict';
const fs = require('fs');
const path = require('path');

const ARQUIVO = path.join(__dirname, '..', 'config.json');

let atual = null;
let marca = 0;
let ultimaChecagem = 0;

const MAX_ADMINS = 10;

function normalizarAdmins(l) {
  const lista = Array.isArray(l.admins) ? l.admins : (l.dono ? [l.dono] : []);
  if (lista.length > MAX_ADMINS) console.warn('  ⚠️  O config.json tem mais de ' + MAX_ADMINS + ' admins. Só os ' + MAX_ADMINS + ' primeiros valem.');
  return lista.slice(0, MAX_ADMINS).map((a) => {
    a = a || {};
    const brutos = Array.isArray(a.emails) ? a.emails : (a.email ? [a.email] : []);
    const emails = brutos.map((e) => String(e).trim().toLowerCase()).filter(Boolean);
    return { nome: String(a.nome || ''), usuario: String(a.usuario || '').trim(), senha: String(a.senha || ''), senhaHash: String(a.senhaHash || ''), emails };
  }).filter((a) => a.emails.length || a.usuario);
}

function normalizar(l) {
  const google = l.google || {}, sessao = l.sessao || {};
  return {
    porta: l.porta,
    escutar: typeof l.escutar === 'string' ? l.escutar.trim() : '',
    admins: normalizarAdmins(l),
    criador: { nome: String((l.criador || {}).nome || ''), emails: (Array.isArray((l.criador || {}).emails) ? l.criador.emails : []).map((e) => String(e).trim().toLowerCase()).filter(Boolean) },
    google: { clientId: google.clientId || '' },
    sessao: { horasCliente: sessao.horasCliente, horasAdmin: sessao.horasAdmin },
  };
}

function protegerSenhas(bruto) {
  const lista = Array.isArray(bruto.admins) ? bruto.admins : (bruto.dono ? [bruto.dono] : []);
  let mudou = false;
  for (const a of lista) {
    if (a && typeof a.senha === 'string' && a.senha && !a.senhaHash) {
      a.senhaHash = require('./auth').hashSenha(a.senha);
      delete a.senha; mudou = true;
    }
  }
  if (!mudou) return false;
  const tmp = ARQUIVO + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(bruto, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, ARQUIVO);
  console.log('  🔒 Senhas do config.json protegidas automaticamente (viraram hash).');
  return true;
}

function carregar(primeira) {
  try {
    const m = fs.statSync(ARQUIVO).mtimeMs;
    if (m === marca && atual) return;
    const bruto = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
    let m2 = m;
    try { if (protegerSenhas(bruto)) m2 = fs.statSync(ARQUIVO).mtimeMs; } catch (e) { console.warn('  ⚠️  Não consegui proteger a senha no config.json: ' + e.message); }
    const novo = normalizar(bruto);
    marca = m2;
    if (atual && !primeira) console.log('  🔄 config.json atualizado (sem reiniciar).');
    atual = novo;
  } catch (e) {
    const falta = e.code === 'ENOENT';
    const msg = falta ? 'Não achei o config.json na pasta da loja.' : 'O config.json tem erro de sintaxe (vírgula, aspas...): ' + e.message;
    if (!atual) { console.error('  ❌ ' + msg); process.exit(1); }
    if (marca !== -1) console.warn('  ⚠️  ' + msg + ' Mantendo a versão anterior até você corrigir.');
    marca = -1;
    try { marca = fs.statSync(ARQUIVO).mtimeMs; } catch (_) {}
  }
}

carregar(true);

module.exports = new Proxy({}, {
  get(_, chave) {
    const agora = Date.now();
    if (agora - ultimaChecagem > 1000) { ultimaChecagem = agora; carregar(false); }
    return atual[chave];
  },
});
