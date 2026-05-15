const express = require('express');
const { getDb } = require('../db/database');
const { requireRole, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// Liste événements publique
router.get('/', optionalAuth, (req, res) => {
  const db = getDb();
  const { city, type, page = 1, limit = 12 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let where = ["date >= date('now')"];
  let params = [];

  if (city) { where.push('city LIKE ?'); params.push(`%${city}%`); }
  if (type) { where.push('type = ?'); params.push(type); }

  const total = db.prepare(
    `SELECT COUNT(*) as c FROM events WHERE ${where.join(' AND ')}`
  ).get(...params).c;

  const rows = db.prepare(
    `SELECT events.*, organizers.name as org_name
     FROM events JOIN organizers ON events.organizer_id = organizers.id
     WHERE ${where.join(' AND ')}
     ORDER BY date ASC
     LIMIT ? OFFSET ?`
  ).all(...params, parseInt(limit), offset);

  rows.forEach(r => {
    try { r.artist_ids = JSON.parse(r.artist_ids); } catch { r.artist_ids = []; }
    r.artists = r.artist_ids.map(id => {
      return db.prepare('SELECT id, stage_name, photo_path, city FROM artists WHERE id = ?').get(id);
    }).filter(Boolean);
  });

  res.json({ events: rows, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
});

// Détail événement
router.get('/:id', (req, res) => {
  const db = getDb();
  const event = db.prepare(
    `SELECT events.*, organizers.name as org_name, organizers.type as org_type
     FROM events JOIN organizers ON events.organizer_id = organizers.id
     WHERE events.id = ?`
  ).get(req.params.id);

  if (!event) return res.status(404).json({ error: 'Événement introuvable' });

  try { event.artist_ids = JSON.parse(event.artist_ids); } catch { event.artist_ids = []; }
  event.artists = event.artist_ids.map(id =>
    db.prepare('SELECT id, stage_name, photo_path, city, styles FROM artists WHERE id = ?').get(id)
  ).filter(Boolean);

  res.json(event);
});

// Créer un événement
router.post('/', ...requireRole('organizer', 'admin'), (req, res) => {
  const db = getDb();
  const { title, description, date, location, city, type, artist_ids } = req.body;
  if (!title || !date) return res.status(400).json({ error: 'Titre et date requis' });

  let org;
  if (req.user.role === 'organizer') {
    org = db.prepare('SELECT id FROM organizers WHERE user_id = ?').get(req.user.id);
    if (!org) return res.status(404).json({ error: 'Profil organisateur introuvable' });
  }

  const r = db.prepare(`
    INSERT INTO events (organizer_id, title, description, date, location, city, type, artist_ids)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    org ? org.id : req.body.organizer_id,
    title, description || '', date, location || '', city || '', type || '',
    JSON.stringify(artist_ids || [])
  );

  res.json({ ok: true, id: r.lastInsertRowid });
});

// Modifier un événement
router.put('/:id', ...requireRole('organizer', 'admin', 'moderator'), (req, res) => {
  const db = getDb();
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!event) return res.status(404).json({ error: 'Événement introuvable' });

  if (req.user.role === 'organizer') {
    const org = db.prepare('SELECT id FROM organizers WHERE user_id = ?').get(req.user.id);
    if (!org || org.id !== event.organizer_id) return res.status(403).json({ error: 'Accès refusé' });
  }

  const { title, description, date, location, city, type, artist_ids } = req.body;
  db.prepare(`
    UPDATE events SET title=?, description=?, date=?, location=?, city=?, type=?, artist_ids=?
    WHERE id=?
  `).run(
    title || event.title,
    description ?? event.description,
    date || event.date,
    location ?? event.location,
    city ?? event.city,
    type ?? event.type,
    JSON.stringify(artist_ids || []),
    event.id
  );

  res.json({ ok: true });
});

// Supprimer un événement
router.delete('/:id', ...requireRole('organizer', 'admin', 'moderator'), (req, res) => {
  const db = getDb();
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!event) return res.status(404).json({ error: 'Événement introuvable' });

  if (req.user.role === 'organizer') {
    const org = db.prepare('SELECT id FROM organizers WHERE user_id = ?').get(req.user.id);
    if (!org || org.id !== event.organizer_id) return res.status(403).json({ error: 'Accès refusé' });
  }

  db.prepare('DELETE FROM events WHERE id = ?').run(event.id);
  res.json({ ok: true });
});

// Événements de l'organisateur connecté
router.get('/me/list', ...requireRole('organizer'), (req, res) => {
  const db = getDb();
  const org = db.prepare('SELECT id FROM organizers WHERE user_id = ?').get(req.user.id);
  if (!org) return res.status(404).json({ error: 'Profil introuvable' });

  const events = db.prepare('SELECT * FROM events WHERE organizer_id = ? ORDER BY date DESC').all(org.id);
  events.forEach(e => {
    try { e.artist_ids = JSON.parse(e.artist_ids); } catch { e.artist_ids = []; }
  });

  res.json(events);
});

module.exports = router;
