# INDEISI – La scène indépendante réunionnaise

Plateforme web de mise en avant des artistes musicaux réunionnais émergents et de connexion avec les organisateurs d'événements.

## Démarrage rapide

```bash
# 1. Installer les dépendances
npm install

# 2. Copier le fichier de configuration
cp .env.example .env
# (Modifier .env si nécessaire)

# 3. Lancer le serveur
npm start
# ou en développement :
npm run dev
```

Le serveur démarre sur **http://localhost:3010**

## Credentials par défaut

- **Admin** : `admin@indeisi.re` / `AdminSecure2024!` → `/admin`

## Structure

```
INDEISI/
├── server.js              # Point d'entrée Express
├── db/database.js         # SQLite + initialisation des tables
├── middleware/auth.js     # Vérification JWT + rôles
├── routes/
│   ├── auth.js            # Inscription / Connexion / Me
│   ├── artists.js         # Profils artistes + dashboard
│   ├── organizers.js      # Profils organisateurs + dashboard
│   ├── events.js          # Événements
│   ├── bookings.js        # Demandes de booking
│   ├── messages.js        # Messagerie interne
│   ├── upload.js          # Upload sons + photos
│   └── admin.js           # Administration
└── public/
    ├── css/style.css      # Thème complet
    ├── js/api.js          # Couche fetch API
    ├── js/main.js         # Logique frontend globale
    ├── index.html         # Accueil
    ├── artistes.html      # Annuaire artistes
    ├── artiste-profil.html# Profil public artiste
    ├── evenements.html    # Liste événements
    ├── booking.html       # Demande de booking
    ├── login.html         # Connexion
    ├── register.html      # Inscription
    ├── dashboard-artiste.html
    ├── dashboard-organisateur.html
    ├── messages.html      # Messagerie
    └── admin.html         # Administration
```

## Pages & Routes

| URL | Description |
|-----|-------------|
| `/` | Accueil avec artistes récents + événements |
| `/artistes` | Annuaire avec filtres (style, ville, tri) |
| `/artiste/:id` | Profil public artiste |
| `/evenements` | Événements à venir |
| `/booking` | Formulaire de demande de booking |
| `/login` | Connexion |
| `/register` | Inscription (artiste ou organisateur) |
| `/dashboard/artiste` | Espace artiste connecté |
| `/dashboard/organisateur` | Espace organisateur connecté |
| `/messages` | Messagerie interne |
| `/admin` | Administration (admin + modérateurs) |

## Variables d'environnement (.env)

```env
PORT=3010
JWT_SECRET=votre_secret_jwt_long_et_aleatoire
ADMIN_EMAIL=admin@indeisi.re
ADMIN_PASSWORD=VotreMotDePasse!
```
