// ===== GLOBAL STATE =====
window.APP = {
  user: null,
  currentAudio: null,
  currentSoundId: null
};

// ===== TOAST =====
function showToast(msg, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = type === 'success' ? '✓ ' + msg : '✕ ' + msg;
  container.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// ===== AUTH STATE =====
async function loadUser() {
  try {
    const { user, profile } = await API.auth.me();
    APP.user = { ...user, profile };
    updateNavForUser();
    return APP.user;
  } catch {
    APP.user = null;
    updateNavForUser();
    return null;
  }
}

function updateNavForUser() {
  const user = APP.user;

  // Desktop nav auth buttons
  const authArea = document.getElementById('nav-auth');
  if (authArea) {
    if (user) {
      const dashPath = user.role === 'artist' ? '/dashboard/artiste' : user.role === 'organizer' ? '/dashboard/organisateur' : '/admin';
      authArea.innerHTML = `
        <a href="${dashPath}" class="btn btn-outline btn-sm">Mon espace</a>
        <button onclick="logout()" class="btn btn-sm" style="background:rgba(255,255,255,0.08);color:#fff">Déconnexion</button>
      `;
    } else {
      authArea.innerHTML = `
        <a href="/login" class="btn btn-outline btn-sm">Connexion</a>
        <a href="/register" class="btn btn-primary btn-sm">S'inscrire</a>
      `;
    }
  }

  // Update unread badge
  if (user && (user.role === 'artist' || user.role === 'organizer')) {
    updateUnreadBadge();
  }
}

async function updateUnreadBadge() {
  try {
    const { count } = await API.messages.unread();
    const badges = document.querySelectorAll('.unread-badge');
    badges.forEach(b => {
      b.textContent = count;
      b.classList.toggle('hidden', count === 0);
    });
  } catch {}
}

async function logout() {
  await API.auth.logout().catch(() => {});
  window.location.href = '/';
}

// ===== AUDIO PLAYER =====
function playSound(url, title, soundId) {
  if (APP.currentAudio) {
    APP.currentAudio.pause();
    document.querySelectorAll('.play-btn').forEach(b => b.textContent = '▶');
  }

  if (APP.currentSoundId === soundId) {
    APP.currentAudio = null;
    APP.currentSoundId = null;
    hideMiniPlayer();
    return;
  }

  const audio = new Audio(url);
  APP.currentAudio = audio;
  APP.currentSoundId = soundId;

  const btn = document.querySelector(`[data-sound-id="${soundId}"] .play-btn`);
  if (btn) btn.textContent = '⏸';

  showMiniPlayer(title, soundId);
  API.upload.playSound(soundId).catch(() => {});

  audio.addEventListener('timeupdate', () => {
    const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
    document.querySelectorAll(`[data-sound-id="${soundId}"] .progress-fill`).forEach(el => el.style.width = pct + '%');
    document.querySelectorAll(`[data-sound-id="${soundId}"] .player-time`).forEach(el => {
      el.textContent = `${fmt(audio.currentTime)} / ${fmt(audio.duration || 0)}`;
    });
    const mf = document.getElementById('mini-progress-fill');
    if (mf) mf.style.width = pct + '%';
  });

  audio.addEventListener('ended', () => {
    if (btn) btn.textContent = '▶';
    APP.currentAudio = null;
    APP.currentSoundId = null;
    hideMiniPlayer();
  });

  audio.play().catch(() => showToast('Impossible de lire ce son', 'error'));
}

function fmt(s) {
  if (isNaN(s)) return '0:00';
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

function showMiniPlayer(title, soundId) {
  const mp = document.getElementById('mini-player');
  if (!mp) return;
  mp.classList.add('visible');
  const t = mp.querySelector('#mini-title');
  if (t) t.textContent = title;
}

function hideMiniPlayer() {
  const mp = document.getElementById('mini-player');
  if (mp) mp.classList.remove('visible');
}

// ===== LIKES (localStorage) =====
function isLiked(artistId) {
  const likes = JSON.parse(localStorage.getItem('liked_artists') || '[]');
  return likes.includes(artistId);
}

function toggleLike(artistId) {
  let likes = JSON.parse(localStorage.getItem('liked_artists') || '[]');
  if (likes.includes(artistId)) {
    likes = likes.filter(id => id !== artistId);
  } else {
    likes.push(artistId);
  }
  localStorage.setItem('liked_artists', JSON.stringify(likes));
  return likes.includes(artistId);
}

// ===== ARTIST CARD RENDERER =====
function renderArtistCard(artist) {
  const styles = Array.isArray(artist.styles) ? artist.styles : [];
  const liked = isLiked(artist.id);
  const photo = artist.photo_path
    ? `<img class="card-img" src="${artist.photo_path}" alt="${artist.stage_name}" loading="lazy">`
    : `<div class="card-img-placeholder">🎵</div>`;

  return `
    <div class="card artist-card" onclick="window.location='/artiste/${artist.id}'">
      ${photo}
      <div class="card-body">
        <div class="flex justify-between items-center mb-1">
          <div class="artist-name">${escHtml(artist.stage_name)}</div>
          <button class="like-btn" data-id="${artist.id}" onclick="event.stopPropagation();handleLike(this, ${artist.id})"
            style="background:none;border:none;font-size:1.2rem;cursor:pointer">
            ${liked ? '❤️' : '🤍'}
          </button>
        </div>
        <div class="artist-city">📍 ${escHtml(artist.city || 'La Réunion')}</div>
        <div class="pills mt-1">
          ${styles.slice(0, 3).map(s => `<span class="pill pill-primary">${escHtml(s)}</span>`).join('')}
        </div>
        ${artist.rate ? `<div class="artist-rate mt-1">💰 ${escHtml(artist.rate)}</div>` : ''}
        <div class="flex gap-1 mt-1" style="color:var(--text-muted);font-size:0.78rem">
          <span>▶ ${artist.play_count || 0}</span>
          <span>❤ ${artist.like_count || 0}</span>
          ${artist.sounds?.length ? `<span>🎵 ${artist.sounds.length} son${artist.sounds.length > 1 ? 's' : ''}</span>` : ''}
        </div>
      </div>
    </div>
  `;
}

function handleLike(btn, id) {
  const liked = toggleLike(id);
  btn.textContent = liked ? '❤️' : '🤍';
  if (liked) API.get(`/api/artists/${id}`).then(a => {
    // Update like display
  }).catch(() => {});
}

function renderEventCard(event) {
  const date = new Date(event.date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  return `
    <div class="card event-card" style="cursor:pointer" onclick="window.location='/evenements'">
      <div class="card-body">
        <div class="event-date">📅 ${date}</div>
        <div class="event-title">${escHtml(event.title)}</div>
        <div class="event-location">📍 ${escHtml(event.location || '')} ${escHtml(event.city || '')}</div>
        ${event.org_name ? `<div class="text-muted mt-1">par ${escHtml(event.org_name)}</div>` : ''}
        ${event.artists?.length ? `<div class="pills mt-1">${event.artists.map(a => `<span class="pill pill-accent">${escHtml(a.stage_name)}</span>`).join('')}</div>` : ''}
      </div>
    </div>
  `;
}

// ===== AUDIO PLAYER RENDERER =====
function renderAudioPlayer(sound) {
  return `
    <div class="audio-player" data-sound-id="${sound.id}">
      <button class="play-btn" onclick="playSound('${sound.file_path}', '${escHtml(sound.title).replace(/'/g, "\\'")}', ${sound.id})">▶</button>
      <div class="player-info">
        <div class="player-title">${escHtml(sound.title)}</div>
        <div class="player-progress">
          <div class="progress-bar"><div class="progress-fill"></div></div>
          <div class="player-time">0:00 / 0:00</div>
        </div>
      </div>
      <span style="color:var(--text-muted);font-size:0.78rem">▶ ${sound.play_count || 0}</span>
    </div>
  `;
}

// ===== PAGINATION =====
function renderPagination(current, total, onPage) {
  if (total <= 1) return '';
  let html = '<div class="flex gap-1 justify-center mt-3" style="flex-wrap:wrap">';
  for (let i = 1; i <= total; i++) {
    html += `<button onclick="(${onPage})(${i})" class="btn btn-sm ${i === current ? 'btn-primary' : 'btn-outline'}">${i}</button>`;
  }
  return html + '</div>';
}

// ===== ESCAPE HTML =====
function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ===== MODAL HELPER =====
function openModal(id) { document.getElementById(id)?.classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id)?.classList.add('hidden'); }

// ===== TABS =====
function initTabs(containerSelector) {
  const container = document.querySelector(containerSelector);
  if (!container) return;
  const btns = container.querySelectorAll('.tab-btn');
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      btns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.tab;
      container.querySelectorAll('.tab-panel').forEach(p => {
        p.classList.toggle('active', p.id === target);
      });
    });
  });
  btns[0]?.click();
}

// ===== ACTIVE NAV =====
function setActiveNav() {
  const path = window.location.pathname;
  document.querySelectorAll('.navbar-links a, .bottom-nav a').forEach(a => {
    a.classList.toggle('active', a.getAttribute('href') === path || (path.startsWith(a.getAttribute('href')) && a.getAttribute('href') !== '/'));
  });
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', async () => {
  setActiveNav();
  await loadUser();
  setActiveNav();
});
