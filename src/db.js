// Banco de dados em arquivos JSON (pasta /database).
// Pode editar os .json na mão: o servidor percebe a mudança e recarrega sozinho.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(__dirname, '..', 'database');

// Formato de cada arquivo quando ele ainda não existe
const VAZIO = {
  produtos: () => [],
  usuarios: () => [],
  pedidos: () => [],
  admins: () => [],
  auditoria: () => [],
  loja: () => ({ nomeLoja: 'Minha Loja', subtitulo: 'Loja oficial', whatsapp: '' }),
};

const cache = {}; // nome -> { valor, mtime }

function arquivo(nome) { return path.join(DIR, nome + '.json'); }

function ler(nome) {
  const arq = arquivo(nome);
  let st = null;
  try { st = fs.statSync(arq); } catch (e) { if (e.code !== 'ENOENT') throw e; }

  if (!st) { // não existe: cria vazio
    const v = VAZIO[nome]();
    salvar(nome, v);
    return v;
  }
  const c = cache[nome];
  if (c && c.mtime === st.mtimeMs) return c.valor;

  let v;
  try { v = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) {
    // Não sobrescreve um arquivo quebrado: isso apagaria seus dados.
    if (c) { console.error(`[database] ${nome}.json está com erro de JSON (${e.message}). Usando a última versão boa.`); return c.valor; }
    throw new Error(`database/${nome}.json está com erro de JSON: ${e.message}`);
  }
  const esperaLista = Array.isArray(VAZIO[nome]());
  if (esperaLista !== Array.isArray(v)) throw new Error(`database/${nome}.json tem formato errado`);
  cache[nome] = { valor: v, mtime: st.mtimeMs };
  return v;
}

function salvar(nome, valor) {
  fs.mkdirSync(DIR, { recursive: true });
  const arq = arquivo(nome);
  const tmp = arq + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(valor, null, 2), { mode: 0o600 }); // só o dono do servidor lê
  fs.renameSync(tmp, arq); // escrita atômica: nunca deixa o arquivo pela metade
  cache[nome] = { valor, mtime: fs.statSync(arq).mtimeMs };
}

// Chave secreta que assina as sessões (gerada uma vez e guardada em database/.segredo)
function segredo() {
  const arq = path.join(DIR, '.segredo');
  try {
    const s = fs.readFileSync(arq, 'utf8').trim();
    if (s.length >= 32) return s;
  } catch (_) { /* cria abaixo */ }
  fs.mkdirSync(DIR, { recursive: true });
  const s = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(arq, s, { mode: 0o600 });
  return s;
}

function iniciar() { Object.keys(VAZIO).forEach(ler); }

module.exports = { ler, salvar, segredo, iniciar };
