const express = require('express');
const { getDb } = require('../db/database');
const { authMiddleware, requireRole, optionalAuth } = require('../middleware/auth');

const router = express.Router();

// Liste publique des artistes
router.get('/', optionalAuth, (req, res) => {
  const db = getDb();
  const { style, city, sort = 'recent', search, page = 1, limit = 12 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let where = ['1=1'];
  let params = [];

  if (style) {
    where.push("artists.styles LIKE ?");
    params.push(`%${style}%`);
  }
  if (city) {
    where.push("artists.city LIKE ?");
    params.push(`%${city}%`);
  }
  if (search) {
    where.push("(artists.stage_name LIKE ? OR artists.styles LIKE ?)");
    params.push(`%${search}%`, `%${search}%`);
  }

  const orderMap = {
    recent: 'artists.created_at DESC',
    plays: 'artists.play_count DESC',
    alpha: 'artists.stage_name ASC'
  };
  const order = orderMap[sort] || 'artists.created_at DESC';

  const total = db.prepare(
    `SELECT COUNT(*) as c FROM artists JOIN users ON artists.user_id = users.id WHERE users.active = 1 AND ${where.join(' AND ')}`
  ).get(...params).c;

  const rows = db.prepare(
    `SELECT artists.*, users.email FROM artists
     JOIN users ON artists.user_id = users.id
     WHERE users.active = 1 AND ${where.join(' AND ')}
     ORDER BY ${order}
     LIMIT ? OFFSET ?`
  ).all(...params, parseInt(limit), offset);

  rows.forEach(r => {
    try { r.styles = JSON.parse(r.styles); } catch { r.styles = []; }
    r.sounds = db.prepare('SELECT id, title, duration, play_count FROM sounds WHERE artist_id = ?').all(r.id);
  });

  res.json({ artists: rows, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
});

// Profil artiste public
router.get('/:id', optionalAuth, (req, res) => {
  const db = getDb();
  const artist = db.prepare(
    `SELECT artists.*, users.email FROM artists
     JOIN users ON artists.user_id = users.id
     WHERE artists.id = ? AND users.active = 1`
  ).get(req.params.id);

  if (!artist) return res.status(404).json({ error: 'Artiste introuvable' });

  try { artist.styles = JSON.parse(artist.styles); } catch { artist.styles = []; }
  artist.sounds = db.prepare('SELECT * FROM sounds WHERE artist_id = ?').all(artist.id);
  artist.concerts = db.prepare('SELECT * FROM concerts WHERE artist_id = ? AND date >= date(\'now\') ORDER BY date ASC').all(artist.id);

  res.json(artist);
});

// Mise à jour profil artiste (connecté)
router.put('/me/profile', ...requireRole('artist'), (req, res) => {
  const db = getDb();
  const { stage_name, bio, city, styles, youtube_url, soundcloud_url,
          instagram_url, facebook_url, rate, availability_text } = req.body;

  const artist = db.prepare('SELECT * FROM artists WHERE user_id = ?').get(req.user.id);
  if (!artist) return res.status(404).json({ error: 'Profil artiste introuvable' });

  db.prepare(`
    UPDATE artists SET
      stage_name = ?, bio = ?, city = ?, styles = ?,
      youtube_url = ?, soundcloud_url = ?, instagram_url = ?, facebook_url = ?,
      rate = ?, availability_text = ?, updated_at = datetime('now')
    WHERE user_id = ?
  `).run(
    stage_name || artist.stage_name,
    bio ?? artist.bio,
    city ?? artist.city,
    JSON.stringify(styles || []),
    youtube_url ?? artist.youtube_url,
    soundcloud_url ?? artist.soundcloud_url,
    instagram_url ?? artist.instagram_url,
    facebook_url ?? artist.facebook_url,
    rate ?? artist.rate,
    availability_text ?? artist.availability_text,
    req.user.id
  );

  res.json({ ok: true });
});

// Dashboard artiste
router.get('/me/dashboard', ...requireRole('artist'), (req, res) => {
  const db = getDb();
  const artist = db.prepare('SELECT * FROM artists WHERE user_id = ?').get(req.user.id);
  if (!artist) return res.status(404).json({ error: 'Profil introuvable' });

  try { artist.styles = JSON.parse(artist.styles); } catch { artist.styles = []; }

  const sounds = db.prepare('SELECT * FROM sounds WHERE artist_id = ?').all(artist.id);
  const bookings = db.prepare(`
    SELECT bookings.*, organizers.name as org_name, organizers.type as org_type
    FROM bookings
    JOIN organizers ON bookings.organizer_id = organizers.id
    WHERE bookings.artist_id = ?
    ORDER BY bookings.created_at DESC
  `).all(artist.id);

  const concerts = db.prepare('SELECT * FROM concerts WHERE artist_id = ? ORDER BY date ASC').all(artist.id);
  const unread = db.prepare(`
    SELECT COUNT(*) as c FROM messages
    WHERE booking_id IN (SELECT id FROM bookings WHERE artist_id = ?)
    AND sender_id != ? AND read = 0
  `).get(artist.id, req.user.id).c;

  res.json({ artist, sounds, bookings, concerts, unread_messages: unread });
});

// Incrémenter play_count artiste
router.post('/:id/play', (req, res) => {
  const db = getDb();
  db.prepare('UPDATE artists SET play_count = play_count + 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Concerts artiste - ajout
router.post('/me/concerts', ...requireRole('artist'), (req, res) => {
  const db = getDb();
  const artist = db.prepare('SELECT id FROM artists WHERE user_id = ?').get(req.user.id);
  if (!artist) return res.status(404).json({ error: 'Profil introuvable' });

  const { title, date, location, city, description } = req.body;
  if (!title || !date) return res.status(400).json({ error: 'Titre et date requis' });

  const r = db.prepare(
    'INSERT INTO concerts (artist_id, title, date, location, city, description) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(artist.id, title, date, location || '', city || '', description || '');

  res.json({ ok: true, id: r.lastInsertRowid });
});

// Concerts artiste - suppression
router.delete('/me/concerts/:id', ...requireRole('artist'), (req, res) => {
  const db = getDb();
  const artist = db.prepare('SELECT id FROM artists WHERE user_id = ?').get(req.user.id);
  db.prepare('DELETE FROM concerts WHERE id = ? AND artist_id = ?').run(req.params.id, artist.id);
  res.json({ ok: true });
});

module.exports = router;
