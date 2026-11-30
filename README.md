# Sama Kër — Immobilier au Sénégal

Site web pour **vendre, acheter et louer** des biens immobiliers partout au Sénégal (14 régions) : maisons, appartements, chambres, terrains à bâtir, terrains agricoles et boutiques.

## Fonctionnalités

- **Annonces** à vendre / à louer avec jusqu'à 8 photos, prix en FCFA, surface, pièces, région, ville et quartier.
- **Recherche** par type (achat/location), type de bien, région, ville, budget, nombre de pièces et mot-clé, avec tri par prix.
- **Contact direct** du propriétaire : appel, WhatsApp (message pré-rempli) ou message via le site.
- **Recherches publiées** (« Je cherche… ») : acheteurs et locataires décrivent leur besoin, les propriétaires les appellent.
- **Espace personnel** : mes annonces (modifier, marquer vendu/loué, supprimer), mes recherches, messages reçus, profil.
- **Administration** : validation/refus des annonces (modération), statistiques, gestion des utilisateurs, réinitialisation de mot de passe.
- Comptes avec **numéro de téléphone** (numéros sénégalais et internationaux pour la diaspora).
- Photos compressées automatiquement (WebP, 1600 px max) et nettoyées de leurs métadonnées (position GPS).
- Protection anti-spam (limites par adresse IP), pages CGU et confidentialité, suppression de compte, robots.txt et sitemap.xml pour Google.
- Responsive (téléphone, tablette, ordinateur), léger.

## Technique

- Node.js ≥ 22.13 (testé avec Node 24), Express 5, rendu serveur EJS.
- Base de données **SQLite** intégrée à Node (`node:sqlite`) : aucun serveur de base de données à installer.
- Photos stockées sur disque. Base + photos dans le dossier `DATA_DIR` (par défaut `./data`).

## Lancer en local

```powershell
npm install
npm run seed      # facultatif : ajoute des annonces d'exemple (compte démo 77 000 00 01 / demo1234)
npm start
```

Ouvrez http://localhost:3000.

Pour avoir un compte administrateur, créez un fichier `.env` (copie de `.env.example`) avec `ADMIN_PHONE` et `ADMIN_PASSWORD`, puis redémarrez. En local, ajoutez `NODE_ENV=development` (ou `COOKIE_SECURE=false`) pour pouvoir vous connecter en HTTP.

## Configuration (variables d'environnement)

| Variable | Rôle | Défaut |
|---|---|---|
| `PORT` | Port HTTP | `3000` |
| `DATA_DIR` | Dossier persistant (base + photos) | `./data` |
| `ADMIN_PHONE` / `ADMIN_PASSWORD` | Compte admin créé au démarrage | — |
| `ADMIN_NAME` | Nom de l'admin | `Administrateur` |
| `CONTACT_PHONE` | Numéro affiché en pied de page et pages légales | — |
| `LEGAL_NAME` | Responsable du site (CGU, confidentialité) | `l'équipe Sama Kër` |
| `MODERATION` | `false` = publication sans validation | `true` |
| `SITE_NAME` | Nom du site | `Sama Kër` |
| `COOKIE_SECURE` | `false` si le site est en HTTP sans HTTPS | `true` en production |

La liste des régions et des types de biens se modifie dans `src/config.js`.

## Déploiement

> ⚠️ Le site a besoin d'un **disque persistant** pour garder la base de données et les photos. Sans disque, tout est effacé à chaque redémarrage.

### Option 1 — Render (le plus simple)

1. Mettez le projet sur GitHub.
2. Sur https://render.com : **New → Blueprint**, choisissez le dépôt. Le fichier `render.yaml` configure tout (offre Starter, Docker, disque de 1 Go monté sur `/data`).
3. Renseignez `ADMIN_PHONE`, `ADMIN_PASSWORD` (et `CONTACT_PHONE`) quand Render les demande.
4. Le site est en ligne en HTTPS sur `https://leydi-ranerou.onrender.com` ; vous pouvez ajouter votre nom de domaine.

### Option 2 — Railway / Fly.io

Le `Dockerfile` fonctionne tel quel. Ajoutez un **volume** monté sur `/data` et les variables `ADMIN_PHONE` / `ADMIN_PASSWORD`.

### Option 3 — Serveur VPS (Docker)

```powershell
cp .env.example .env    # puis modifiez les valeurs
docker compose up -d --build
```

Placez ensuite un reverse proxy HTTPS (Caddy, Nginx + Let's Encrypt) devant le port 3000. Les données sont dans le volume Docker `immo-data`.

### Sauvegarde

Sauvegardez régulièrement le dossier `DATA_DIR` (fichier `immobilier.db` + dossier `uploads/`).
