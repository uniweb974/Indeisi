const { Database: RawDatabase } = require('node-sqlite3-wasm');
const path = require('path');

const DB_PATH = path.join(__dirname, 'indeisi.db');

let db;

// Wrapper pour rendre node-sqlite3-wasm compatible avec l'API better-sqlite3
// (spread params au lieu d'array)
function wrapStatement(stmt) {
  return {
    get(...args) {
      const params = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      return stmt.get(params);
    },
    all(...args) {
      const params = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      return stmt.all(params);
    },
    run(...args) {
      const params = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      return stmt.run(params);
    },
    iterate(...args) {
      const params = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      return stmt.iterate ? stmt.iterate(params) : [];
    }
  };
}

function wrapDb(raw) {
  return {
    prepare(sql) {
      return wrapStatement(raw.prepare(sql));
    },
    exec(sql) {
      return raw.exec(sql);
    },
    pragma(str) {
      raw.exec(`PRAGMA ${str}`);
    }
  };
}

function getDb() {
  if (!db) {
    const raw = new RawDatabase(DB_PATH);
    raw.exec('PRAGMA journal_mode = WAL');
    raw.exec('PRAGMA foreign_keys = ON');
    db = wrapDb(raw);
  }
  return db;
}

function initDb() {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('artist','organizer','moderator','admin')),
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS artists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      stage_name TEXT NOT NULL,
      bio TEXT,
      photo_path TEXT,
      city TEXT,
      styles TEXT DEFAULT '[]',
      youtube_url TEXT,
      soundcloud_url TEXT,
      instagram_url TEXT,
      facebook_url TEXT,
      rate TEXT,
      availability_text TEXT,
      play_count INTEGER DEFAULT 0,
      like_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      artist_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      file_path TEXT NOT NULL,
      duration INTEGER DEFAULT 0,
      play_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (artist_id) REFERENCES artists(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS organizers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      description TEXT,
      city TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organizer_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      date TEXT NOT NULL,
      location TEXT,
      city TEXT,
      type TEXT,
      artist_ids TEXT DEFAULT '[]',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (organizer_id) REFERENCES organizers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organizer_id INTEGER NOT NULL,
      artist_id INTEGER NOT NULL,
      event_date TEXT,
      location TEXT,
      budget TEXT,
      message TEXT,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','accepted','refused','done')),
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (organizer_id) REFERENCES organizers(id) ON DELETE CASCADE,
      FOREIGN KEY (artist_id) REFERENCES artists(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL,
      sender_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS concerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      artist_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      location TEXT,
      city TEXT,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (artist_id) REFERENCES artists(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      reason TEXT,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  seedAdmin();
}

function seedAdmin() {
  const db = getDb();
  const bcrypt = require('bcryptjs');

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@indeisi.re';
  const adminPassword = process.env.ADMIN_PASSWORD || 'AdminSecure2024!';

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail);
  if (!existing) {
    const hash = bcrypt.hashSync(adminPassword, 10);
    db.prepare('INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)')
      .run(adminEmail, hash, 'admin');
    console.log(`[DB] Admin créé : ${adminEmail}`);
  }
}

module.exports = { getDb, initDb };
