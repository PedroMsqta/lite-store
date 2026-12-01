// Loja — servidor principal (Node puro, sem dependências)
// Rodar:  node server.js
'use strict';
const http = require('http');
const config = require('./src/cfg');
const db = require('./src/db');
const auth = require('./src/auth');
const rotas = require('./src/rotas');
const { json, seguranca, servirArquivo, servirUpload, ip } = require('./src/util');

// Portas que Chrome/Brave/Firefox bloqueiam (ERR_UNSAFE_PORT)
const PORTAS_BLOQUEADAS = [1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77, 79, 87, 95, 101, 102, 103, 104,
  109, 110, 111, 113, 115, 117, 119, 123, 135, 137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531, 532,
  540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000,
  6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080];

const PORTA = Number(process.env.SERVER_PORT || process.env.PORT || config.porta);
if (!PORTA) { console.error('  ❌ Defina a "porta" no config.json.'); process.exit(1); }

db.iniciar();
auth.iniciar(db.segredo());

// Limite geral: no máximo 240 pedidos por minuto por IP (freia robôs e varredura de rotas)
const contagem = new Map();
setInterval(() => contagem.clear(), 60 * 1000).unref();
function excedeu(req) {
  const k = ip(req);
  const n = (contagem.get(k) || 0) + 1;
  contagem.set(k, n);
  return n > 240;
}

const servidor = http.createServer((req, res) => {
  seguranca(req, res);
  if (excedeu(req)) { res.writeHead(429, { 'Retry-After': '60' }); return res.end(); }
  let url;
  try { url = new URL(req.url, 'http://local'); } catch (_) { res.writeHead(400); return res.end(); }

  if (url.pathname.startsWith('/api/')) {
    rotas(req, res, url).catch((e) => {
      const status = e.status || 500;
      if (status === 500) console.error('[erro]', e);
      json(res, status, { erro: status === 500 ? 'Erro interno do servidor' : e.message });
    });
  } else if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname.startsWith('/uploads/')) {
    servirUpload(req, res, url);
  } else if (req.method === 'GET' || req.method === 'HEAD') {
    servirArquivo(req, res, url);
  } else {
    res.writeHead(405); res.end();
  }
});
// Contra conexões lentas/penduradas (ataque "slowloris")
servidor.headersTimeout = 15000;
servidor.requestTimeout = 30000;
servidor.keepAliveTimeout = 5000;
servidor.maxHeadersCount = 50;
// "escutar" no config.json: use "127.0.0.1" para o site só ser acessível pelo Nginx (recomendado). Vazio = aberto.
const ESCUTAR = config.escutar || '0.0.0.0';
servidor.listen(PORTA, ESCUTAR, () => {
  console.log(`\n  🛒 Loja rodando na porta ${PORTA}`);
  console.log(`     Loja:   http://localhost:${PORTA}/`);
  console.log(`     Admin:  http://localhost:${PORTA}/admin\n`);
  if (PORTAS_BLOQUEADAS.includes(PORTA)) {
    console.warn(`  ⚠️  A porta ${PORTA} é BLOQUEADA pelos navegadores (ERR_UNSAFE_PORT).`);
    console.warn('     Ninguém vai conseguir abrir o site. Use outra porta (ex: 3000, 8080, 25570).\n');
  }
  if (!config.admins.length) console.warn('  ⚠️  Nenhum admin no config.json (campo "admins"). Ninguém vai conseguir entrar no painel.\n');
});
