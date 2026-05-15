require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const { initDb } = require('./db/database');

const app = express();
const PORT = process.env.PORT || 3010;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// Routes API
app.use('/api/auth', require('./routes/auth'));
app.use('/api/artists', require('./routes/artists'));
app.use('/api/organizers', require('./routes/organizers'));
app.use('/api/events', require('./routes/events'));
app.use('/api/bookings', require('./routes/bookings'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/upload', require('./routes/upload'));

// Routes HTML
const pages = [
  ['/', 'index.html'],
  ['/artistes', 'artistes.html'],
  ['/evenements', 'evenements.html'],
  ['/booking', 'booking.html'],
  ['/login', 'login.html'],
  ['/register', 'register.html'],
  ['/dashboard/artiste', 'dashboard-artiste.html'],
  ['/dashboard/organisateur', 'dashboard-organisateur.html'],
  ['/admin', 'admin.html'],
  ['/messages', 'messages.html'],
  ['/artiste/:id', 'artiste-profil.html']
];

pages.forEach(([route, file]) => {
  app.get(route, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', file));
  });
});

// Init DB et démarrage
initDb();
app.listen(PORT, () => {
  console.log(`\n🎵 INDEISI démarré sur http://localhost:${PORT}`);
  console.log(`   Admin : ${process.env.ADMIN_EMAIL}`);
});
