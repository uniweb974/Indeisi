const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDb } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.post('/register', (req, res) => {
  const { email, password, role, stage_name, name, type, city } = req.body;

  if (!email || !password || !role) {
    return res.status(400).json({ error: 'Champs requis manquants' });
  }
  if (!['artist', 'organizer'].includes(role)) {
    return res.status(400).json({ error: 'Rôle invalide' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Mot de passe trop court (min 6 caractères)' });
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'Email déjà utilisé' });

  const hash = bcrypt.hashSync(password, 10);

  const result = db.prepare(
    'INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)'
  ).run(email, hash, role);

  const userId = result.lastInsertRowid;

  if (role === 'artist') {
    if (!stage_name) return res.status(400).json({ error: 'Nom de scène requis' });
    db.prepare(
      'INSERT INTO artists (user_id, stage_name, city) VALUES (?, ?, ?)'
    ).run(userId, stage_name, city || '');
  } else if (role === 'organizer') {
    if (!name || !type) return res.status(400).json({ error: 'Nom et type requis' });
    db.prepare(
      'INSERT INTO organizers (user_id, name, type, city) VALUES (?, ?, ?, ?)'
    ).run(userId, name, type, city || '');
  }

  const token = jwt.sign(
    { id: userId, email, role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );

  res.cookie('token', token, {
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: 'lax'
  });

  res.json({ ok: true, role });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Champs requis' });

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ? AND active = 1').get(email);
  if (!user) return res.status(401).json({ error: 'Identifiants incorrects' });

  const valid = bcrypt.compareSync(password, user.password_hash);
  if (!valid) return res.status(401).json({ error: 'Identifiants incorrects' });

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );

  res.cookie('token', token, {
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: 'lax'
  });

  res.json({ ok: true, role: user.role });
});

router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

router.get('/me', authMiddleware, (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT id, email, role, created_at FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });

  let profile = null;
  if (user.role === 'artist') {
    profile = db.prepare('SELECT * FROM artists WHERE user_id = ?').get(user.id);
  } else if (user.role === 'organizer') {
    profile = db.prepare('SELECT * FROM organizers WHERE user_id = ?').get(user.id);
  }

  res.json({ user, profile });
});

module.exports = router;
