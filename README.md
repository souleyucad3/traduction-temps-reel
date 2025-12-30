# Translation App - Application de Traduction en Temps Réel

Application web de traduction en temps réel pour les présentations. Permet à un présentateur de parler dans sa langue et aux auditeurs de recevoir instantanément la traduction dans leur langue préférée.

## 📋 Fonctionnalités

### Côté Présentateur
- ✅ Création de session avec code unique
- ✅ Capture audio en direct (reconnaissance vocale)
- ✅ Transcription automatique (speech-to-text)
- ✅ Aperçu en temps réel du texte capturé
- ✅ Contrôle de session (pause, reprise, fin)
- ✅ Statistiques (nombre d'auditeurs connectés)

### Côté Auditeur
- ✅ Rejoindre une session via code
- ✅ Sélection de la langue cible (16+ langues)
- ✅ Affichage des traductions en temps réel
- ✅ Historique des messages traduits
- ✅ Mode défilement automatique
- ✅ Ajustement de la taille du texte

### Fonctionnalités Système
- ✅ Communication WebSocket en temps réel (Laravel Reverb)
- ✅ Mise en cache des traductions
- ✅ Support de sessions multiples simultanées
- ✅ API REST pour la gestion des sessions

## 🛠️ Stack Technologique

### Backend
- **Framework**: Laravel 11.x
- **WebSocket**: Laravel Reverb
- **Base de données**: MySQL
- **Cache & Queue**: Redis
- **API de traduction**: Google Translate ou DeepL

### Frontend
- **Framework**: React 18
- **Build Tool**: Vite
- **Styling**: Tailwind CSS
- **WebSocket Client**: Laravel Echo + Pusher JS
- **HTTP Client**: Axios
- **Routing**: React Router

## 📦 Installation

### Prérequis
- PHP 8.2 ou supérieur
- Composer
- Node.js 18+ et npm/yarn
- MySQL
- Redis
- WAMP/XAMPP (pour Windows)

### 1. Installation du Backend (Laravel)

```bash
# Naviguer vers le dossier backend
cd backend

# Installer les dépendances PHP
composer install

# Copier le fichier d'environnement
copy .env.example .env

# Générer la clé d'application
php artisan key:generate

# Configurer la base de données dans .env
# DB_DATABASE=translationapp
# DB_USERNAME=root
# DB_PASSWORD=

# Configurer Redis dans .env
# REDIS_HOST=127.0.0.1
# REDIS_PORT=6379

# Exécuter les migrations
php artisan migrate

# Installer Laravel Reverb
php artisan reverb:install

# Générer les clés Reverb
php artisan reverb:keys

# Publier la configuration
php artisan vendor:publish --provider="Laravel\Reverb\ReverbServiceProvider"
```

### 2. Configuration des APIs de Traduction

Dans le fichier `.env`, ajouter votre clé API :

```env
# Pour Google Translate
TRANSLATION_SERVICE=google
GOOGLE_TRANSLATE_API_KEY=votre-cle-api-google

# OU pour DeepL
TRANSLATION_SERVICE=deepl
DEEPL_API_KEY=votre-cle-api-deepl
```

**Obtenir une clé API:**
- Google Translate: https://cloud.google.com/translate/docs/setup
- DeepL: https://www.deepl.com/fr/pro-api

### 3. Installation du Frontend (React)

```bash
# Naviguer vers le dossier frontend
cd ../frontend

# Installer les dépendances
npm install

# Copier le fichier d'environnement
copy .env.example .env

# Configurer l'URL de l'API et Reverb dans .env
# VITE_API_URL=http://localhost:8000/api
# VITE_REVERB_APP_KEY=votre-app-key
# VITE_REVERB_HOST=localhost
# VITE_REVERB_PORT=8080
# VITE_REVERB_SCHEME=http
```

### 4. Configuration de la Base de Données

1. Démarrer WAMP/XAMPP
2. Créer une base de données nommée `translationapp`
3. Vérifier que MySQL et Redis sont démarrés

## 🚀 Démarrage de l'Application

### Terminal 1 - Backend Laravel
```bash
cd backend
php artisan serve
# L'API sera accessible sur http://localhost:8000
```

### Terminal 2 - Laravel Reverb (WebSocket)
```bash
cd backend
php artisan reverb:start
# Reverb démarrera sur ws://localhost:8080
```

### Terminal 3 - Queue Worker (optionnel mais recommandé)
```bash
cd backend
php artisan queue:work redis
```

### Terminal 4 - Frontend React
```bash
cd frontend
npm run dev
# L'application sera accessible sur http://localhost:3000
```

## 📖 Utilisation

### Pour le Présentateur

1. Accéder à l'application: `http://localhost:3000`
2. Cliquer sur "Je suis présentateur"
3. Remplir le formulaire:
   - Votre nom
   - Titre de la présentation
   - Langue de présentation
4. Cliquer sur "Créer la session"
5. Un code unique est généré (ex: ABC123)
6. Partager ce code avec les auditeurs
7. Cliquer sur le bouton micro pour commencer la capture audio
8. Parler normalement - la transcription et traduction se feront automatiquement

### Pour les Auditeurs

1. Accéder à l'application: `http://localhost:3000`
2. Cliquer sur "Je suis auditeur"
3. Entrer le code de session fourni par le présentateur
4. Sélectionner la langue de traduction souhaitée
5. Cliquer sur "Rejoindre la session"
6. Les traductions s'afficheront en temps réel

## 🗂️ Structure du Projet

```
translationapp/
├── backend/                    # Application Laravel
│   ├── app/
│   │   ├── Models/            # Session, Translation, Listener
│   │   ├── Http/Controllers/  # SessionController, TranslationController
│   │   ├── Events/            # Events de broadcasting
│   │   └── Services/          # TranslationService
│   ├── database/
│   │   └── migrations/        # Migrations de base de données
│   ├── routes/
│   │   └── api.php           # Routes API
│   └── config/
│       ├── broadcasting.php   # Configuration Reverb
│       └── services.php       # Configuration APIs externes
│
└── frontend/                   # Application React
    ├── src/
    │   ├── pages/             # HomePage, PresenterPage, ListenerPage
    │   ├── services/          # api.js, echo.js
    │   ├── utils/             # helpers.js
    │   └── App.jsx            # Composant principal
    ├── package.json
    └── vite.config.js
```

## 🔧 Configuration Avancée

### Activer HTTPS (Production)

```env
# Backend .env
APP_URL=https://votre-domaine.com
REVERB_SCHEME=https

# Frontend .env
VITE_API_URL=https://votre-domaine.com/api
VITE_REVERB_SCHEME=https
```

### Optimisation de la Production

```bash
# Backend
php artisan config:cache
php artisan route:cache
php artisan view:cache

# Frontend
npm run build
```

## 🌐 Langues Supportées

- 🇱🇧 Arabe libanais (apc) - **Nouveau !** Utilise Microsoft Azure Translator
- 🇸🇦 Arabe standard (ar)
- 🇬🇧 Anglais (en)
- 🇮🇷 Iranais - Farsi (fa)
- 🇫🇷 Français (fr)
- 🇵🇰 Pakistanais - Urdu (ur)
- 🇨🇳 Chinois (zh)

## 🐛 Dépannage

### Problème: "Connection refused" pour Reverb
- Vérifier que Reverb est démarré: `php artisan reverb:start`
- Vérifier les ports dans `.env` (8080 par défaut)

### Problème: Reconnaissance vocale ne fonctionne pas
- La reconnaissance vocale nécessite HTTPS en production
- En développement, utiliser `localhost` (pas `127.0.0.1`)
- Autoriser l'accès au microphone dans le navigateur

### Problème: Traductions ne s'affichent pas
- Vérifier que la clé API de traduction est correcte
- Vérifier les logs Laravel: `tail -f storage/logs/laravel.log`
- Vérifier la connexion Redis

### Problème: Base de données non connectée
- Démarrer WAMP/XAMPP
- Vérifier les credentials dans `.env`
- Exécuter: `php artisan migrate:fresh`

## 📝 API Endpoints

### Sessions
- `POST /api/sessions` - Créer une session
- `GET /api/sessions/{code}` - Obtenir une session
- `PATCH /api/sessions/{code}/status` - Mettre à jour le statut
- `GET /api/sessions/{code}/listeners` - Liste des auditeurs
- `GET /api/sessions/{code}/translations` - Historique des traductions

### Traductions
- `POST /api/sessions/{code}/translations` - Créer une traduction
- `GET /api/sessions/{code}/translations/{id}/{lang}` - Obtenir une traduction

### Auditeurs
- `POST /api/sessions/{code}/listeners/join` - Rejoindre une session
- `POST /api/sessions/{code}/listeners/leave` - Quitter une session
- `PATCH /api/sessions/{code}/listeners/language` - Changer de langue

## 🔐 Sécurité

- Les sessions sont identifiées par des codes aléatoires uniques
- Les connexions WebSocket sont sécurisées
- Les clés API sont stockées dans des variables d'environnement
- Validation des entrées côté serveur
- Protection CSRF activée

## 🤝 Contribution

Les contributions sont les bienvenues ! N'hésitez pas à ouvrir une issue ou soumettre une pull request.

## 📄 Licence

Ce projet est sous licence MIT.

## 👥 Auteur

Développé par Souleymane Diallo et Alioune Badara Youme 
Étudiants à L'école Supérieure polytechnique de Dakar

## 🙏 Remerciements

- Laravel pour le framework backend
- React pour l'interface utilisateur
- Google Translate / DeepL pour les services de traduction
- Laravel Reverb pour les WebSockets

---

**Note**: Cette application est conçue pour des environnements de présentation. Pour une utilisation en production à grande échelle, des optimisations supplémentaires sont recommandées.
