const path = require('path');

const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const isProd = process.env.NODE_ENV === 'production';

module.exports = {
  port: Number(process.env.PORT) || 3000,
  isProd,
  dataDir,
  uploadsDir: path.join(dataDir, 'uploads'),
  dbFile: path.join(dataDir, 'ranerou.db'),

  siteName: process.env.SITE_NAME || 'Leydi Ranérou',
  siteTagline: 'Immobilier à Ranérou et dans le Ferlo',
  contactPhone: process.env.CONTACT_PHONE || '',

  // Si true, les annonces doivent être validées par un administrateur avant publication.
  moderation: process.env.MODERATION !== 'false',

  // Cookies "secure" (HTTPS) en production, sauf si COOKIE_SECURE=false (ex : VPS sans HTTPS).
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : isProd,

  // Compte administrateur créé automatiquement au démarrage s'il n'existe pas.
  admin: {
    phone: process.env.ADMIN_PHONE || '',
    password: process.env.ADMIN_PASSWORD || '',
    name: process.env.ADMIN_NAME || 'Administrateur',
  },

  maxPhotos: 8,
  maxPhotoSizeMB: 5,
  perPage: 12,

  transactions: {
    vente: 'À vendre',
    location: 'À louer',
  },

  demandTransactions: {
    achat: 'Cherche à acheter',
    location: 'Cherche à louer',
  },

  types: {
    maison: 'Maison',
    appartement: 'Appartement',
    chambre: 'Chambre',
    terrain: 'Terrain à bâtir',
    champ: 'Terrain agricole / pâturage',
    local: 'Boutique / local commercial',
  },

  pricePeriods: {
    mois: 'par mois',
    jour: 'par jour',
    an: 'par an',
  },

  // Localités proposées dans les formulaires (modifiez cette liste selon vos besoins).
  localites: [
    'Ranérou (commune)',
    'Vélingara Ferlo',
    'Oudalaye',
    'Lougré Thiolly',
    'Autre localité du département',
  ],
};
