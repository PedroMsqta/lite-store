// Senhas (scrypt), sessões assinadas (HMAC) e verificação do login com Google.
'use strict';
const crypto = require('crypto');
const https = require('https');

let SEGREDO = '';
function iniciar(segredo) { SEGREDO = segredo; }

/* ---------- senhas ---------- */
function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(senha), sal, 64);
  return sal.toString('hex') + ':' + h.toString('hex');
}
function conferirSenha(senha, salvo) {
  if (!salvo || typeof salvo !== 'string' || !salvo.includes(':')) return false;
  const [sal, h] = salvo.split(':');
  const a = crypto.scryptSync(String(senha), Buffer.from(sal, 'hex'), 64);
  const b = Buffer.from(h, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function igual(a, b) { // comparação em tempo constante para textos
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

/* ---------- sessões ---------- */
function assinar(txt) { return crypto.createHmac('sha256', SEGREDO).update(txt).digest('base64url'); }

function criarToken(dados, horas) {
  const corpo = Buffer.from(JSON.stringify({ ...dados, exp: Date.now() + horas * 3600e3 })).toString('base64url');
  return corpo + '.' + assinar(corpo);
}
function lerToken(token) {
  if (typeof token !== 'string') return null;
  const [corpo, ass] = token.split('.');
  if (!corpo || !ass) return null;
  const a = Buffer.from(assinar(corpo)), b = Buffer.from(ass);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    return d.exp > Date.now() ? d : null;
  } catch (_) { return null; }
}
function tokenDoPedido(req) { return String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || null; }

/* ---------- Google ---------- */
function verificarGoogle(credencial, clientId) {
  return new Promise((ok, falha) => {
    if (!clientId) return falha(new Error('Login com Google não está configurado'));
    if (typeof credencial !== 'string' || credencial.length > 4096) return falha(new Error('Credencial do Google inválida'));
    const url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credencial);
    const req = https.get(url, { timeout: 8000 }, (res) => {
      let txt = '';
      res.on('data', (c) => { txt += c; });
      res.on('end', () => {
        let d;
        try { d = JSON.parse(txt); } catch (_) { return falha(new Error('Resposta inválida do Google')); }
        if (res.statusCode !== 200) return falha(new Error('Login com Google recusado'));
        if (d.aud !== clientId) return falha(new Error('Credencial do Google não é deste site'));
        if (!['accounts.google.com', 'https://accounts.google.com'].includes(d.iss)) return falha(new Error('Credencial do Google inválida'));
        if (String(d.email_verified) !== 'true') return falha(new Error('Gmail não verificado'));
        ok({ email: String(d.email).toLowerCase(), nome: d.name || d.given_name || '', foto: d.picture || '', sub: d.sub });
      });
    });
    req.on('timeout', () => req.destroy(new Error('Google não respondeu, tente de novo')));
    req.on('error', falha);
  });
}

/* ---------- anti força-bruta ---------- */
const tentativas = new Map(); // chave -> { n, ate }
const MAX_TENTATIVAS = 6;
function bloqueado(chave) {
  const t = tentativas.get(chave);
  return !!(t && t.ate > Date.now());
}
function minutosRestantes(chave) {
  const t = tentativas.get(chave);
  return t && t.ate > Date.now() ? Math.max(1, Math.ceil((t.ate - Date.now()) / 60000)) : 0;
}
// devolve quantas tentativas ainda restam antes de travar
function falhou(chave) {
  const t = tentativas.get(chave) || { n: 0, ate: 0 };
  t.n += 1;
  let resta = MAX_TENTATIVAS - t.n;
  if (t.n >= MAX_TENTATIVAS) { t.n = 0; t.ate = Date.now() + 5 * 60 * 1000; resta = 0; }
  tentativas.set(chave, t);
  return resta;
}
function acertou(chave) { tentativas.delete(chave); }
setInterval(() => { const ag = Date.now(); for (const [k, t] of tentativas) if (t.ate < ag && t.n === 0) tentativas.delete(k); }, 10 * 60 * 1000).unref();

module.exports = { iniciar, hashSenha, conferirSenha, igual, criarToken, lerToken, tokenDoPedido, verificarGoogle, bloqueado, minutosRestantes, falhou, acertou };
