const express = require('express');
const { getDb } = require('../db/database');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

function canAccessBooking(db, bookingId, user) {
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
  if (!booking) return null;

  if (user.role === 'artist') {
    const artist = db.prepare('SELECT id FROM artists WHERE user_id = ?').get(user.id);
    if (!artist || artist.id !== booking.artist_id) return null;
  } else if (user.role === 'organizer') {
    const org = db.prepare('SELECT id FROM organizers WHERE user_id = ?').get(user.id);
    if (!org || org.id !== booking.organizer_id) return null;
  } else if (!['admin', 'moderator'].includes(user.role)) {
    return null;
  }

  return booking;
}

// Envoyer un message
router.post('/', ...requireRole('artist', 'organizer'), (req, res) => {
  const db = getDb();
  const { booking_id, content } = req.body;
  if (!booking_id || !content?.trim()) {
    return res.status(400).json({ error: 'booking_id et content requis' });
  }

  const booking = canAccessBooking(db, booking_id, req.user);
  if (!booking) return res.status(403).json({ error: 'Accès refusé' });

  const r = db.prepare(
    'INSERT INTO messages (booking_id, sender_id, content) VALUES (?, ?, ?)'
  ).run(booking_id, req.user.id, content.trim());

  res.json({ ok: true, id: r.lastInsertRowid });
});

// Messages d'un booking
router.get('/booking/:bookingId', ...requireRole('artist', 'organizer', 'admin', 'moderator'), (req, res) => {
  const db = getDb();
  const booking = canAccessBooking(db, req.params.bookingId, req.user);
  if (!booking) return res.status(403).json({ error: 'Accès refusé' });

  // Marquer comme lus
  db.prepare(
    'UPDATE messages SET read = 1 WHERE booking_id = ? AND sender_id != ?'
  ).run(booking.id, req.user.id);

  const messages = db.prepare(`
    SELECT messages.*, users.role as sender_role
    FROM messages JOIN users ON messages.sender_id = users.id
    WHERE messages.booking_id = ?
    ORDER BY messages.created_at ASC
  `).all(booking.id);

  res.json(messages);
});

// Nb de messages non lus
router.get('/unread', ...requireRole('artist', 'organizer'), (req, res) => {
  const db = getDb();
  let bookingIds = [];

  if (req.user.role === 'artist') {
    const artist = db.prepare('SELECT id FROM artists WHERE user_id = ?').get(req.user.id);
    if (artist) {
      bookingIds = db.prepare('SELECT id FROM bookings WHERE artist_id = ?').all(artist.id).map(b => b.id);
    }
  } else {
    const org = db.prepare('SELECT id FROM organizers WHERE user_id = ?').get(req.user.id);
    if (org) {
      bookingIds = db.prepare('SELECT id FROM bookings WHERE organizer_id = ?').all(org.id).map(b => b.id);
    }
  }

  if (bookingIds.length === 0) return res.json({ count: 0 });

  const placeholders = bookingIds.map(() => '?').join(',');
  const count = db.prepare(
    `SELECT COUNT(*) as c FROM messages WHERE booking_id IN (${placeholders}) AND sender_id != ? AND read = 0`
  ).get(...bookingIds, req.user.id).c;

  res.json({ count });
});

// Liste des conversations (bookings avec messages)
router.get('/conversations', ...requireRole('artist', 'organizer'), (req, res) => {
  const db = getDb();
  let rows = [];

  if (req.user.role === 'artist') {
    const artist = db.prepare('SELECT id FROM artists WHERE user_id = ?').get(req.user.id);
    if (artist) {
      rows = db.prepare(`
        SELECT bookings.*, organizers.name as other_name,
          (SELECT COUNT(*) FROM messages WHERE booking_id = bookings.id AND sender_id != ? AND read = 0) as unread
        FROM bookings JOIN organizers ON bookings.organizer_id = organizers.id
        WHERE bookings.artist_id = ?
        ORDER BY bookings.created_at DESC
      `).all(req.user.id, artist.id);
    }
  } else {
    const org = db.prepare('SELECT id FROM organizers WHERE user_id = ?').get(req.user.id);
    if (org) {
      rows = db.prepare(`
        SELECT bookings.*, artists.stage_name as other_name,
          (SELECT COUNT(*) FROM messages WHERE booking_id = bookings.id AND sender_id != ? AND read = 0) as unread
        FROM bookings JOIN artists ON bookings.artist_id = artists.id
        WHERE bookings.organizer_id = ?
        ORDER BY bookings.created_at DESC
      `).all(req.user.id, org.id);
    }
  }

  res.json(rows);
});

module.exports = router;
