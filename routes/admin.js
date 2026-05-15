const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db/database');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

const isAdmin = requireRole('admin');
const isAdminOrMod = requireRole('admin', 'moderator');

// Stats globales
router.get('/stats', ...isAdminOrMod, (req, res) => {
  const db = getDb();
  const stats = {
    artists: db.prepare("SELECT COUNT(*) as c FROM users WHERE role='artist'").get().c,
    organizers: db.prepare("SELECT COUNT(*) as c FROM users WHERE role='organizer'").get().c,
    bookings: db.prepare("SELECT COUNT(*) as c FROM bookings").get().c,
    events: db.prepare("SELECT COUNT(*) as c FROM events").get().c,
    total_plays: db.prepare("SELECT COALESCE(SUM(play_count),0) as c FROM artists").get().c,
    pending_reports: db.prepare("SELECT COUNT(*) as c FROM reports WHERE status='pending'").get().c
  };
  res.json(stats);
});

// Liste artistes
router.get('/artists', ...isAdminOrMod, (req, res) => {
  const db = getDb();
  const { search, page = 1, limit = 20 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  let where = ['1=1']; let params = [];

  if (search) {
    where.push('(artists.stage_name LIKE ? OR users.email LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const total = db.prepare(
    `SELECT COUNT(*) as c FROM artists JOIN users ON artists.user_id = users.id WHERE ${where.join(' AND ')}`
  ).get(...params).c;

  const rows = db.prepare(
    `SELECT artists.*, users.email, users.active FROM artists
     JOIN users ON artists.user_id = users.id
     WHERE ${where.join(' AND ')}
     ORDER BY artists.created_at DESC LIMIT ? OFFSET ?`
  ).all(...params, parseInt(limit), offset);

  rows.forEach(r => { try { r.styles = JSON.parse(r.styles); } catch { r.styles = []; } });
  res.json({ artists: rows, total });
});

// Liste organisateurs
router.get('/organizers', ...isAdminOrMod, (req, res) => {
  const db = getDb();
  const rows = db.prepare(
    `SELECT organizers.*, users.email, users.active FROM organizers
     JOIN users ON organizers.user_id = users.id
     ORDER BY organizers.created_at DESC`
  ).all();
  res.json(rows);
});

// Liste événements
router.get('/events', ...isAdminOrMod, (req, res) => {
  const db = getDb();
  const rows = db.prepare(
    `SELECT events.*, organizers.name as org_name FROM events
     JOIN organizers ON events.organizer_id = organizers.id
     ORDER BY events.date DESC`
  ).all();
  res.json(rows);
});

// Liste modérateurs
router.get('/moderators', ...isAdmin, (req, res) => {
  const db = getDb();
  const rows = db.prepare("SELECT id, email, active, created_at FROM users WHERE role='moderator'").all();
  res.json(rows);
});

// Créer modérateur
router.post('/moderators', ...isAdmin, (req, res) => {
  const db = getDb();
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email et mot de passe requis' });

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'Email déjà utilisé' });

  const hash = bcrypt.hashSync(password, 10);
  const r = db.prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'moderator')").run(email, hash);
  res.json({ ok: true, id: r.lastInsertRowid });
});

// Supprimer modérateur
router.delete('/moderators/:id', ...isAdmin, (req, res) => {
  const db = getDb();
  const mod = db.prepare("SELECT * FROM users WHERE id = ? AND role='moderator'").get(req.params.id);
  if (!mod) return res.status(404).json({ error: 'Modérateur introuvable' });
  db.prepare('DELETE FROM users WHERE id = ?').run(mod.id);
  res.json({ ok: true });
});

// Activer/désactiver un utilisateur
router.patch('/users/:id/toggle', ...isAdminOrMod, (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });
  if (user.role === 'admin') return res.status(403).json({ error: 'Impossible de désactiver un admin' });

  db.prepare('UPDATE users SET active = ? WHERE id = ?').run(user.active ? 0 : 1, user.id);
  res.json({ ok: true, active: !user.active });
});

// Supprimer un utilisateur
router.delete('/users/:id', ...isAdmin, (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });
  if (user.role === 'admin') return res.status(403).json({ error: 'Impossible de supprimer un admin' });

  db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
  res.json({ ok: true });
});

// Supprimer un événement
router.delete('/events/:id', ...isAdminOrMod, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM events WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Signalements
router.get('/reports', ...isAdminOrMod, (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM reports ORDER BY created_at DESC').all();
  res.json(rows);
});

router.post('/reports', (req, res) => {
  const db = getDb();
  const { target_type, target_id, reason, reporter_id } = req.body;
  if (!target_type || !target_id) return res.status(400).json({ error: 'Cible requise' });
  db.prepare('INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES (?, ?, ?, ?)')
    .run(reporter_id || null, target_type, target_id, reason || '');
  res.json({ ok: true });
});

router.patch('/reports/:id', ...isAdminOrMod, (req, res) => {
  const db = getDb();
  const { status } = req.body;
  db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ ok: true });
});

module.exports = router;
