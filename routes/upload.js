const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../db/database');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

const ALLOWED_AUDIO = ['audio/mpeg', 'audio/wav', 'audio/mp3', 'audio/x-wav'];
const ALLOWED_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_AUDIO_SIZE = 10 * 1024 * 1024;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

function storageFor(type) {
  return multer.diskStorage({
    destination(req, file, cb) {
      const dir = path.join(__dirname, '..', 'public', 'uploads', String(req.user.id));
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename(req, file, cb) {
      const ext = path.extname(file.originalname);
      cb(null, `${type}_${Date.now()}${ext}`);
    }
  });
}

const audioUpload = multer({
  storage: storageFor('sound'),
  limits: { fileSize: MAX_AUDIO_SIZE },
  fileFilter(req, file, cb) {
    if (ALLOWED_AUDIO.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Format audio non supporté (mp3/wav uniquement)'));
  }
});

const imageUpload = multer({
  storage: storageFor('photo'),
  limits: { fileSize: MAX_IMAGE_SIZE },
  fileFilter(req, file, cb) {
    if (ALLOWED_IMAGE.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Format image non supporté (jpg/png/webp uniquement)'));
  }
});

// Upload son
router.post('/sound', ...requireRole('artist'), (req, res) => {
  audioUpload.single('sound')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'Fichier manquant' });

    const db = getDb();
    const artist = db.prepare('SELECT id FROM artists WHERE user_id = ?').get(req.user.id);
    if (!artist) return res.status(404).json({ error: 'Profil artiste introuvable' });

    const soundCount = db.prepare('SELECT COUNT(*) as c FROM sounds WHERE artist_id = ?').get(artist.id).c;
    if (soundCount >= 3) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'Maximum 3 sons autorisés' });
    }

    const filePath = `/uploads/${req.user.id}/${req.file.filename}`;
    const title = req.body.title || req.file.originalname.replace(/\.[^.]+$/, '');

    const r = db.prepare(
      'INSERT INTO sounds (artist_id, title, file_path) VALUES (?, ?, ?)'
    ).run(artist.id, title, filePath);

    res.json({ ok: true, id: r.lastInsertRowid, file_path: filePath, title });
  });
});

// Supprimer un son
router.delete('/sound/:id', ...requireRole('artist'), (req, res) => {
  const db = getDb();
  const artist = db.prepare('SELECT id FROM artists WHERE user_id = ?').get(req.user.id);
  if (!artist) return res.status(404).json({ error: 'Profil introuvable' });

  const sound = db.prepare('SELECT * FROM sounds WHERE id = ? AND artist_id = ?').get(req.params.id, artist.id);
  if (!sound) return res.status(404).json({ error: 'Son introuvable' });

  const fullPath = path.join(__dirname, '..', 'public', sound.file_path);
  if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);

  db.prepare('DELETE FROM sounds WHERE id = ?').run(sound.id);
  res.json({ ok: true });
});

// Upload photo de profil
router.post('/photo', ...requireRole('artist', 'organizer', 'admin', 'moderator'), (req, res) => {
  imageUpload.single('photo')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'Fichier manquant' });

    const db = getDb();
    const filePath = `/uploads/${req.user.id}/${req.file.filename}`;

    if (req.user.role === 'artist') {
      db.prepare("UPDATE artists SET photo_path = ?, updated_at = datetime('now') WHERE user_id = ?")
        .run(filePath, req.user.id);
    }

    res.json({ ok: true, file_path: filePath });
  });
});

// Incrémenter lecture d'un son
router.post('/sound/:id/play', (req, res) => {
  const db = getDb();
  db.prepare('UPDATE sounds SET play_count = play_count + 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
