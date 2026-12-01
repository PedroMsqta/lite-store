'use strict';
const fs = require('fs');
const path = require('path');

const PUBLIC = path.join(__dirname, '..', 'public');
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};
const PAGINAS = { '/': 'index.html', '/loja': 'loja.html', '/admin': 'admin.html' };

class ErroHttp extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function lerCorpo(req) {
  return new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    req.on('data', (c) => {
      tam += c.length;
      if (tam > 1024 * 1024) { falha(new ErroHttp(413, 'Dados grandes demais')); req.destroy(); } else partes.push(c);
    });
    req.on('end', () => {
      try { ok(partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) || {} : {}); } catch (_) { falha(new ErroHttp(400, 'JSON inválido')); }
    });
    req.on('error', falha);
  });
}

function lerBruto(req, max) {
  return new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    req.on('data', (c) => {
      tam += c.length;
      if (tam > max) { falha(new ErroHttp(413, 'Imagem grande demais (máx. ' + Math.round(max / 1048576) + ' MB)')); req.destroy(); } else partes.push(c);
    });
    req.on('end', () => ok(Buffer.concat(partes)));
    req.on('error', falha);
  });
}

const UPLOADS = path.join(__dirname, '..', 'database', 'uploads');
const RE_UPLOAD = /^\/uploads\/([a-f0-9]{24})\.(png|jpg|webp|gif|mp4|webm)$/;
const TIPO_IMG = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm' };
function servirUpload(req, res, url) {
  const m = RE_UPLOAD.exec(url.pathname);
  if (!m) { res.writeHead(404); return res.end(); }
  const arq = path.join(UPLOADS, m[1] + '.' + m[2]);
  fs.stat(arq, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end(); }
    const cab = {
      'Content-Type': TIPO_IMG[m[2]], 'Cache-Control': 'public, max-age=2592000, immutable', 'Accept-Ranges': 'bytes',
      'Content-Security-Policy': "default-src 'none'; sandbox", 'Cross-Origin-Resource-Policy': 'same-origin',
    };
    let ini = 0, fim = st.size - 1, status = 200;
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (r && (r[1] || r[2])) {
      if (r[1]) { ini = Number(r[1]); if (r[2]) fim = Math.min(Number(r[2]), fim); } else { ini = Math.max(0, st.size - Number(r[2])); }
      if (ini > fim || ini >= st.size) { res.writeHead(416, { 'Content-Range': 'bytes */' + st.size }); return res.end(); }
      status = 206; cab['Content-Range'] = `bytes ${ini}-${fim}/${st.size}`;
    }
    cab['Content-Length'] = fim - ini + 1;
    res.writeHead(status, cab);
    if (req.method === 'HEAD') return res.end();
    const rs = fs.createReadStream(arq, { start: ini, end: fim });
    rs.on('error', () => res.destroy());
    rs.pipe(res);
  });
}

function lerForm(req) {
  return new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    req.on('data', (c) => {
      tam += c.length;
      if (tam > 20 * 1024) { falha(new ErroHttp(413, 'Dados grandes demais')); req.destroy(); } else partes.push(c);
    });
    req.on('end', () => ok(Object.fromEntries(new URLSearchParams(Buffer.concat(partes).toString('utf8')))));
    req.on('error', falha);
  });
}

function cookie(req, nome) {
  const m = String(req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(nome + '='));
  return m ? decodeURIComponent(m.slice(nome.length + 1)) : '';
}

function redirecionar(res, destino) {
  res.writeHead(302, { Location: destino, 'Cache-Control': 'no-store' });
  res.end();
}

const LOCAL = /^(::1|127\.|::ffff:127\.)/;
function ip(req) {
  const real = req.socket.remoteAddress || '?';
  if (!LOCAL.test(real)) return real;
  return String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || real;
}

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' https://d8j0ntlcm91z4.cloudfront.net",
  "connect-src 'self' https://accounts.google.com/gsi/",
  "frame-src https://accounts.google.com/gsi/",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');
function seguranca(req, res) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Server', 'loja');
  if (String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

function servirArquivo(req, res, url) {
  let rel;
  try { const pg = url.pathname.replace(/\/+$/, '') || '/'; rel = PAGINAS[pg] || decodeURIComponent(url.pathname); } catch (_) { res.writeHead(400); return res.end(); }
  if (rel.includes('\0') || rel.split(/[\\/]/).some((p) => p.startsWith('.') && p !== '')) { res.writeHead(404); return res.end(); }
  const arq = path.normalize(path.join(PUBLIC, rel));
  if (!arq.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(arq, (err, buf) => {
    if (err) {
      res.writeHead(302, { Location: '/' });
      return res.end();
    }
    const ext = path.extname(arq).toLowerCase();
    if (ext === '.html') {
      buf = Buffer.from(buf.toString('utf8').replace(/(href|src)="(\/assets\/[^"?]+)(\?[^"]*)?"/g, (t, at, url) => {
        try { return `${at}="${url}?v=${Math.floor(fs.statSync(path.join(PUBLIC, url)).mtimeMs / 1000).toString(36)}"`; } catch (_) { return t; }
      }));
    }
    res.writeHead(200, {
      'Content-Type': TIPOS[ext] || 'application/octet-stream',
      'Cache-Control': (ext === '.html' || ext === '.js' || ext === '.css') ? 'no-cache' : (ext === '.webp' ? 'public, max-age=2592000' : 'public, max-age=300'),
    });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
}

const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

module.exports = { ErroHttp, json, lerCorpo, lerBruto, servirUpload, UPLOADS, RE_UPLOAD, lerForm, cookie, redirecionar, ip, seguranca, servirArquivo, texto };
