const express = require('express');
const { getDb } = require('../db/database');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// Créer une demande de booking
router.post('/', ...requireRole('organizer'), (req, res) => {
  const db = getDb();
  const org = db.prepare('SELECT id FROM organizers WHERE user_id = ?').get(req.user.id);
  if (!org) return res.status(404).json({ error: 'Profil organisateur introuvable' });

  const { artist_id, event_date, location, budget, message } = req.body;
  if (!artist_id) return res.status(400).json({ error: 'Artiste requis' });

  const artist = db.prepare('SELECT id FROM artists WHERE id = ?').get(artist_id);
  if (!artist) return res.status(404).json({ error: 'Artiste introuvable' });

  const r = db.prepare(`
    INSERT INTO bookings (organizer_id, artist_id, event_date, location, budget, message)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(org.id, artist_id, event_date || '', location || '', budget || '', message || '');

  if (message) {
    db.prepare('INSERT INTO messages (booking_id, sender_id, content) VALUES (?, ?, ?)')
      .run(r.lastInsertRowid, req.user.id, message);
  }

  res.json({ ok: true, id: r.lastInsertRowid });
});

// Bookings de l'organisateur connecté
router.get('/me/sent', ...requireRole('organizer'), (req, res) => {
  const db = getDb();
  const org = db.prepare('SELECT id FROM organizers WHERE user_id = ?').get(req.user.id);
  if (!org) return res.status(404).json({ error: 'Profil introuvable' });

  const bookings = db.prepare(`
    SELECT bookings.*, artists.stage_name, artists.photo_path, artists.city
    FROM bookings
    JOIN artists ON bookings.artist_id = artists.id
    WHERE bookings.organizer_id = ?
    ORDER BY bookings.created_at DESC
  `).all(org.id);

  res.json(bookings);
});

// Bookings reçus par l'artiste connecté
router.get('/me/received', ...requireRole('artist'), (req, res) => {
  const db = getDb();
  const artist = db.prepare('SELECT id FROM artists WHERE user_id = ?').get(req.user.id);
  if (!artist) return res.status(404).json({ error: 'Profil introuvable' });

  const bookings = db.prepare(`
    SELECT bookings.*, organizers.name as org_name, organizers.type as org_type, organizers.city as org_city
    FROM bookings
    JOIN organizers ON bookings.organizer_id = organizers.id
    WHERE bookings.artist_id = ?
    ORDER BY bookings.created_at DESC
  `).all(artist.id);

  res.json(bookings);
});

// Changer le statut d'un booking (artiste)
router.patch('/:id/status', ...requireRole('artist'), (req, res) => {
  const db = getDb();
  const artist = db.prepare('SELECT id FROM artists WHERE user_id = ?').get(req.user.id);
  if (!artist) return res.status(404).json({ error: 'Profil introuvable' });

  const booking = db.prepare('SELECT * FROM bookings WHERE id = ? AND artist_id = ?').get(req.params.id, artist.id);
  if (!booking) return res.status(404).json({ error: 'Booking introuvable' });

  const { status } = req.body;
  if (!['pending', 'accepted', 'refused', 'done'].includes(status)) {
    return res.status(400).json({ error: 'Statut invalide' });
  }

  db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(status, booking.id);
  res.json({ ok: true });
});

// Détail booking
router.get('/:id', ...requireRole('artist', 'organizer', 'admin', 'moderator'), (req, res) => {
  const db = getDb();
  const booking = db.prepare(`
    SELECT bookings.*,
      artists.stage_name, artists.photo_path,
      organizers.name as org_name, organizers.type as org_type
    FROM bookings
    JOIN artists ON bookings.artist_id = artists.id
    JOIN organizers ON bookings.organizer_id = organizers.id
    WHERE bookings.id = ?
  `).get(req.params.id);

  if (!booking) return res.status(404).json({ error: 'Booking introuvable' });

  // Vérifier accès
  if (req.user.role === 'artist') {
    const artist = db.prepare('SELECT id FROM artists WHERE user_id = ?').get(req.user.id);
    if (!artist || artist.id !== booking.artist_id) return res.status(403).json({ error: 'Accès refusé' });
  } else if (req.user.role === 'organizer') {
    const org = db.prepare('SELECT id FROM organizers WHERE user_id = ?').get(req.user.id);
    if (!org || org.id !== booking.organizer_id) return res.status(403).json({ error: 'Accès refusé' });
  }

  booking.messages = db.prepare(`
    SELECT messages.*, users.role as sender_role
    FROM messages JOIN users ON messages.sender_id = users.id
    WHERE messages.booking_id = ?
    ORDER BY messages.created_at ASC
  `).all(booking.id);

  res.json(booking);
});

module.exports = router;
