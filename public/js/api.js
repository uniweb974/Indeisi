// Couche d'appels API centralisée
const API = {
  async request(method, url, body) {
    const opts = {
      method,
      credentials: 'include',
      headers: {}
    };
    if (body && !(body instanceof FormData)) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    } else if (body instanceof FormData) {
      opts.body = body;
    }
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Erreur réseau');
    return data;
  },

  get: (url) => API.request('GET', url),
  post: (url, body) => API.request('POST', url, body),
  put: (url, body) => API.request('PUT', url, body),
  patch: (url, body) => API.request('PATCH', url, body),
  delete: (url) => API.request('DELETE', url),

  // Auth
  auth: {
    me: () => API.get('/api/auth/me'),
    login: (email, password) => API.post('/api/auth/login', { email, password }),
    register: (data) => API.post('/api/auth/register', data),
    logout: () => API.post('/api/auth/logout')
  },

  // Artistes
  artists: {
    list: (params = {}) => API.get('/api/artists?' + new URLSearchParams(params)),
    get: (id) => API.get(`/api/artists/${id}`),
    updateProfile: (data) => API.put('/api/artists/me/profile', data),
    dashboard: () => API.get('/api/artists/me/dashboard'),
    play: (id) => API.post(`/api/artists/${id}/play`),
    addConcert: (data) => API.post('/api/artists/me/concerts', data),
    deleteConcert: (id) => API.delete(`/api/artists/me/concerts/${id}`)
  },

  // Organisateurs
  organizers: {
    me: () => API.get('/api/organizers/me'),
    update: (data) => API.put('/api/organizers/me', data),
    dashboard: () => API.get('/api/organizers/me/dashboard')
  },

  // Events
  events: {
    list: (params = {}) => API.get('/api/events?' + new URLSearchParams(params)),
    get: (id) => API.get(`/api/events/${id}`),
    create: (data) => API.post('/api/events', data),
    update: (id, data) => API.put(`/api/events/${id}`, data),
    delete: (id) => API.delete(`/api/events/${id}`),
    myList: () => API.get('/api/events/me/list')
  },

  // Bookings
  bookings: {
    create: (data) => API.post('/api/bookings', data),
    sent: () => API.get('/api/bookings/me/sent'),
    received: () => API.get('/api/bookings/me/received'),
    get: (id) => API.get(`/api/bookings/${id}`),
    setStatus: (id, status) => API.patch(`/api/bookings/${id}/status`, { status })
  },

  // Messages
  messages: {
    send: (booking_id, content) => API.post('/api/messages', { booking_id, content }),
    forBooking: (id) => API.get(`/api/messages/booking/${id}`),
    unread: () => API.get('/api/messages/unread'),
    conversations: () => API.get('/api/messages/conversations')
  },

  // Upload
  upload: {
    sound: (formData) => API.request('POST', '/api/upload/sound', formData),
    deleteSound: (id) => API.delete(`/api/upload/sound/${id}`),
    photo: (formData) => API.request('POST', '/api/upload/photo', formData),
    playSound: (id) => API.post(`/api/upload/sound/${id}/play`)
  },

  // Admin
  admin: {
    stats: () => API.get('/api/admin/stats'),
    artists: (params) => API.get('/api/admin/artists?' + new URLSearchParams(params || {})),
    organizers: () => API.get('/api/admin/organizers'),
    events: () => API.get('/api/admin/events'),
    moderators: () => API.get('/api/admin/moderators'),
    createMod: (data) => API.post('/api/admin/moderators', data),
    deleteMod: (id) => API.delete(`/api/admin/moderators/${id}`),
    toggleUser: (id) => API.patch(`/api/admin/users/${id}/toggle`),
    deleteUser: (id) => API.delete(`/api/admin/users/${id}`),
    deleteEvent: (id) => API.delete(`/api/admin/events/${id}`),
    reports: () => API.get('/api/admin/reports'),
    resolveReport: (id, status) => API.patch(`/api/admin/reports/${id}`, { status })
  }
};

window.API = API;
