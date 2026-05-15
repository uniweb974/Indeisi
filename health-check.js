/**
 * INDEISI Health Check
 * Usage : node health-check.js
 * Vérifie que le serveur, la DB et les variables d'env sont OK.
 */

require('dotenv').config();
const http = require('http');

const PORT = process.env.PORT || 3010;
const BASE = `http://localhost:${PORT}`;

let passed = 0;
let failed = 0;

function ok(msg)  { console.log(`  ✅ ${msg}`); passed++; }
function err(msg) { console.log(`  ❌ ${msg}`); failed++; }

function get(path) {
  return new Promise((resolve, reject) => {
    http.get(`${BASE}${path}`, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    }).on('error', reject);
  });
}

async function run() {
  console.log('\n🔍 INDEISI Health Check\n');

  // 1. Variables d'environnement
  console.log('── Variables d\'environnement');
  process.env.JWT_SECRET    ? ok('JWT_SECRET défini')     : err('JWT_SECRET manquant !');
  process.env.ADMIN_EMAIL   ? ok('ADMIN_EMAIL défini')    : err('ADMIN_EMAIL manquant !');
  process.env.ADMIN_PASSWORD? ok('ADMIN_PASSWORD défini') : err('ADMIN_PASSWORD manquant !');

  // 2. Base de données
  console.log('\n── Base de données');
  try {
    const { getDb } = require('./db/database');
    const db = getDb();
    const row = db.prepare("SELECT COUNT(*) as c FROM users").get();
    ok(`SQLite accessible — ${row.c} utilisateur(s)`);
  } catch (e) {
    err(`SQLite inaccessible : ${e.message}`);
  }

  // 3. Serveur HTTP
  console.log('\n── Serveur HTTP');
  try {
    const r = await get('/api/artists');
    r.status === 200 ? ok(`GET /api/artists → 200 (${r.body.total} artiste(s))`) : err(`GET /api/artists → ${r.status}`);
  } catch {
    err(`Serveur injoignable sur le port ${PORT} — lance "npm start" d'abord`);
  }

  try {
    const r = await get('/api/events');
    r.status === 200 ? ok(`GET /api/events  → 200`) : err(`GET /api/events → ${r.status}`);
  } catch {}

  try {
    const r = await get('/api/auth/me');
    r.status === 401 ? ok('Auth guard actif (401 sans token)') : err(`/api/auth/me → ${r.status} inattendu`);
  } catch {}

  // Résultat
  console.log(`\n── Résultat : ${passed} OK · ${failed} échec(s)`);
  if (failed === 0) {
    console.log('🎉 Tout est opérationnel !\n');
  } else {
    console.log('⚠️  Des problèmes ont été détectés. Corrige-les avant de déployer.\n');
    process.exit(1);
  }
}

run().catch(e => { console.error(e); process.exit(1); });
