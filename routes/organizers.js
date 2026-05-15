const express = require('express');
const { getDb } = require('../db/database');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// Profil organisateur connecté
router.get('/me', ...requireRole('organizer'), (req, res) => {
  const db = getDb();
  const org = db.prepare('SELECT * FROM organizers WHERE user_id = ?').get(req.user.id);
  if (!org) return res.status(404).json({ error: 'Profil introuvable' });
  res.json(org);
});

// Mettre à jour profil organisateur
router.put('/me', ...requireRole('organizer'), (req, res) => {
  const db = getDb();
  const { name, type, description, city } = req.body;

  const org = db.prepare('SELECT * FROM organizers WHERE user_id = ?').get(req.user.id);
  if (!org) return res.status(404).json({ error: 'Profil introuvable' });

  db.prepare('UPDATE organizers SET name=?, type=?, description=?, city=? WHERE user_id=?')
    .run(name || org.name, type || org.type, description ?? org.description, city ?? org.city, req.user.id);

  res.json({ ok: true });
});

// Dashboard organisateur
router.get('/me/dashboard', ...requireRole('organizer'), (req, res) => {
  const db = getDb();
  const org = db.prepare('SELECT * FROM organizers WHERE user_id = ?').get(req.user.id);
  if (!org) return res.status(404).json({ error: 'Profil introuvable' });

  const bookings = db.prepare(`
    SELECT bookings.*, artists.stage_name, artists.photo_path
    FROM bookings JOIN artists ON bookings.artist_id = artists.id
    WHERE bookings.organizer_id = ?
    ORDER BY bookings.created_at DESC
  `).all(org.id);

  const events = db.prepare('SELECT * FROM events WHERE organizer_id = ? ORDER BY date DESC').all(org.id);
  events.forEach(e => { try { e.artist_ids = JSON.parse(e.artist_ids); } catch { e.artist_ids = []; } });

  const unread = db.prepare(`
    SELECT COUNT(*) as c FROM messages
    WHERE booking_id IN (SELECT id FROM bookings WHERE organizer_id = ?)
    AND sender_id != ? AND read = 0
  `).get(org.id, req.user.id).c;

  res.json({ organizer: org, bookings, events, unread_messages: unread });
});

module.exports = router;
