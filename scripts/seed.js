// Ajoute des annonces d'EXEMPLE pour tester le site en local.
// Ne pas lancer en production. Usage : npm run seed
const db = require('../src/db');
const { hashPassword } = require('../src/auth');

const already = db.prepare("SELECT id FROM users WHERE phone = '221770000001'").get();
if (already) {
  console.log('Les données de démonstration existent déjà.');
  process.exit(0);
}

const now = Date.now();
const day = 24 * 60 * 60 * 1000;
const u = db.prepare('INSERT INTO users (name, phone, password_hash, created_at) VALUES (?, ?, ?, ?)')
  .run('Compte Démo', '221770000001', hashPassword('demo1234'), now);
const userId = Number(u.lastInsertRowid);

const items = [
  ['Maison 4 pièces clôturée avec forage', 'Maison en dur de 4 pièces, cour clôturée, forage privé, compteur Senelec. Titre foncier disponible. Proche du marché.', 'vente', 'maison', 18000000, null, 450, 4, 'Ranérou (commune)', 'Près du marché'],
  ['Terrain à bâtir 20 x 20 viabilisé', 'Terrain de 400 m² avec délibération municipale, accès route, réseau électrique à proximité.', 'vente', 'terrain', 2500000, null, 400, null, 'Ranérou (commune)', 'Nouveau lotissement'],
  ['Chambre meublée pour enseignant ou agent', 'Grande chambre carrelée avec toilettes internes, eau et électricité comprises. Idéal pour fonctionnaire en poste.', 'location', 'chambre', 25000, 'mois', 16, 1, 'Ranérou (commune)', 'Quartier administratif'],
  ['Appartement 3 pièces à louer', 'Appartement au rez-de-chaussée : salon, 2 chambres, cuisine, douche. Cour commune calme.', 'location', 'appartement', 60000, 'mois', 85, 3, 'Ranérou (commune)', null],
  ['Boutique sur la route principale', 'Local commercial de 20 m² avec rideau métallique, bien placé sur la route principale, fort passage.', 'location', 'local', 35000, 'mois', 20, 1, 'Ranérou (commune)', 'Route principale'],
  ['Champ de 2 hectares pour culture ou élevage', 'Terrain agricole de 2 ha, clôturé en partie, puits à proximité. Convient au maraîchage ou à un parc à bétail.', 'vente', 'champ', 4000000, null, 20000, null, 'Vélingara Ferlo', null],
  ['Maison familiale 6 pièces', 'Grande maison familiale avec 6 pièces, deux cours, magasin et enclos. Papiers en règle.', 'vente', 'maison', 25000000, null, 800, 6, 'Oudalaye', null],
];

const ins = db.prepare(`INSERT INTO listings
  (user_id, title, description, transaction_type, property_type, price, price_period, surface, rooms, localite, quartier, status, views, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'publiee', ?, ?, ?)`);
items.forEach((it, i) => {
  const ts = now - i * day;
  ins.run(userId, ...it, Math.floor(Math.random() * 80), ts, ts);
});

const insD = db.prepare(`INSERT INTO demands (user_id, transaction_type, property_type, localite, budget_max, details, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?)`);
insD.run(userId, 'location', 'chambre', 'Ranérou (commune)', 30000, "Infirmier affecté au poste de santé, je cherche une chambre propre avec toilettes, à partir du mois prochain.", now - day);
insD.run(userId, 'achat', 'terrain', 'Ranérou (commune)', 3000000, 'Émigré en France, je souhaite acheter un terrain avec papiers en règle pour construire.', now - 2 * day);

console.log('Données de démonstration ajoutées. Compte démo : 77 000 00 01 / demo1234');
