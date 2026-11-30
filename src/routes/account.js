const express = require('express');
const db = require('../db');
const config = require('../config');
const h = require('../helpers');
const auth = require('../auth');
const listings = require('../listings');
const { upload, processImages, removeUploaded } = require('../upload');
const rate = require('../ratelimit');

const router = express.Router();
router.use(['/publier', '/mon-compte', '/demandes/nouvelle'], auth.requireAuth);

function loadOwned(req, res) {
  const id = h.parseIntSafe(req.params.id);
  const listing = id && listings.get(id);
  if (!listing) { res.status(404).render('error', { title: 'Annonce introuvable', message: "Cette annonce n'existe pas." }); return null; }
  if (listing.user_id !== req.user.id && !req.user.isAdmin) {
    res.status(403).render('error', { title: 'Accès refusé', message: 'Vous ne pouvez pas modifier cette annonce.' });
    return null;
  }
  return listing;
}

function toArray(v) {
  if (v === undefined) return [];
  return (Array.isArray(v) ? v : [v]).map((x) => h.parseIntSafe(x)).filter(Boolean);
}

// ---- Publier une annonce ----
router.get('/publier', (req, res) => {
  const t = config.transactions[req.query.transaction] ? req.query.transaction : 'vente';
  res.render('listing-form', { title: 'Publier une annonce', values: { transaction_type: t }, errors: [], photos: [], editing: false });
});

router.post('/publier', rate.publish, upload.array('photos', config.maxPhotos), async (req, res) => {
  const { errors, data } = listings.validateListing(req.body);
  if (errors.length) {
    removeUploaded(req.files);
    return res.status(400).render('listing-form', { title: 'Publier une annonce', values: req.body, errors, photos: [], editing: false });
  }
  await processImages(req.files);
  const now = Date.now();
  const status = config.moderation && !req.user.isAdmin ? 'en_attente' : 'publiee';
  const r = db.prepare(`INSERT INTO listings
    (user_id, title, description, transaction_type, property_type, price, price_period, surface, rooms, localite, quartier, contact_phone, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    req.user.id, data.title, data.description, data.transaction_type, data.property_type, data.price, data.price_period,
    data.surface, data.rooms, data.localite, data.quartier, data.contact_phone, status, now, now);
  const id = Number(r.lastInsertRowid);
  listings.addPhotos(id, req.files || []);
  res.flash('success', status === 'publiee'
    ? 'Votre annonce est publiée !'
    : "Merci ! Votre annonce sera visible dès qu'un administrateur l'aura validée.");
  res.redirect(`/annonces/${id}`);
});

// ---- Modifier une annonce ----
router.get('/annonces/:id/modifier', auth.requireAuth, (req, res) => {
  const listing = loadOwned(req, res);
  if (!listing) return;
  res.render('listing-form', { title: "Modifier l'annonce", values: listing, errors: [], photos: listings.photos(listing.id), editing: true });
});

router.post('/annonces/:id/modifier', auth.requireAuth, rate.publish, upload.array('photos', config.maxPhotos), async (req, res) => {
  const listing = loadOwned(req, res);
  if (!listing) return removeUploaded(req.files);
  const { errors, data } = listings.validateListing(req.body);
  const toDelete = toArray(req.body.delete_photos);
  const existing = listings.photos(listing.id).filter((p) => !toDelete.includes(p.id)).length;
  const files = req.files || [];
  if (existing + files.length > config.maxPhotos) errors.push(`Maximum ${config.maxPhotos} photos par annonce.`);

  if (errors.length) {
    removeUploaded(files);
    return res.status(400).render('listing-form', {
      title: "Modifier l'annonce", values: { ...req.body, id: listing.id }, errors, photos: listings.photos(listing.id), editing: true,
    });
  }

  await processImages(files);
  let status = listing.status;
  if (status === 'refusee') status = config.moderation && !req.user.isAdmin ? 'en_attente' : 'publiee';

  db.prepare(`UPDATE listings SET title = ?, description = ?, transaction_type = ?, property_type = ?, price = ?, price_period = ?,
    surface = ?, rooms = ?, localite = ?, quartier = ?, contact_phone = ?, status = ?, updated_at = ? WHERE id = ?`).run(
    data.title, data.description, data.transaction_type, data.property_type, data.price, data.price_period,
    data.surface, data.rooms, data.localite, data.quartier, data.contact_phone, status, Date.now(), listing.id);
  listings.removePhotos(listing.id, toDelete);
  listings.addPhotos(listing.id, files);
  res.flash('success', 'Annonce mise à jour.');
  res.redirect(`/annonces/${listing.id}`);
});

router.post('/annonces/:id/statut', auth.requireAuth, (req, res) => {
  const listing = loadOwned(req, res);
  if (!listing) return;
  if (req.body.statut === 'conclue' && listing.status === 'publiee') {
    db.prepare("UPDATE listings SET status = 'conclue', updated_at = ? WHERE id = ?").run(Date.now(), listing.id);
    res.flash('success', listing.transaction_type === 'location' ? 'Annonce marquée comme louée.' : 'Annonce marquée comme vendue.');
  } else if (req.body.statut === 'publiee' && listing.status === 'conclue') {
    db.prepare("UPDATE listings SET status = 'publiee', updated_at = ? WHERE id = ?").run(Date.now(), listing.id);
    res.flash('success', 'Annonce remise en ligne.');
  }
  res.redirect(`/annonces/${listing.id}`);
});

router.post('/annonces/:id/supprimer', auth.requireAuth, (req, res) => {
  const listing = loadOwned(req, res);
  if (!listing) return;
  listings.remove(listing.id);
  res.flash('success', 'Annonce supprimée.');
  res.redirect(req.user.isAdmin && listing.user_id !== req.user.id ? '/admin' : '/mon-compte');
});

// ---- Demandes (acheteurs / locataires) ----
router.get('/demandes/nouvelle', (req, res) => {
  const t = config.demandTransactions[req.query.transaction] ? req.query.transaction : 'achat';
  res.render('demand-form', { title: 'Publier une recherche', values: { transaction_type: t }, errors: [] });
});

router.post('/demandes/nouvelle', rate.demand, (req, res) => {
  const v = {
    transaction_type: req.body.transaction_type,
    property_type: req.body.property_type,
    localite: req.body.localite,
    budget_max: h.parseIntSafe(req.body.budget_max),
    details: String(req.body.details || '').trim(),
  };
  const errors = [];
  if (!config.demandTransactions[v.transaction_type]) errors.push('Choisissez « acheter » ou « louer ».');
  if (!config.types[v.property_type]) errors.push('Choisissez un type de bien.');
  if (!config.localites.includes(v.localite)) errors.push('Choisissez une région.');
  if (v.details.length < 10 || v.details.length > 2000) errors.push('Décrivez votre recherche (10 à 2000 caractères).');
  if (errors.length) return res.status(400).render('demand-form', { title: 'Publier une recherche', values: req.body, errors });

  db.prepare(`INSERT INTO demands (user_id, transaction_type, property_type, localite, budget_max, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(req.user.id, v.transaction_type, v.property_type, v.localite, v.budget_max, v.details, Date.now());
  res.flash('success', 'Votre recherche est publiée. Les propriétaires pourront vous contacter.');
  res.redirect('/demandes');
});

router.post('/demandes/:id/:action', auth.requireAuth, (req, res, next) => {
  const id = h.parseIntSafe(req.params.id);
  const d = id && db.prepare('SELECT * FROM demands WHERE id = ?').get(id);
  if (!d || !['supprimer', 'cloturer'].includes(req.params.action)) return next();
  if (d.user_id !== req.user.id && !req.user.isAdmin) return res.status(403).render('error', { title: 'Accès refusé', message: 'Action non autorisée.' });
  if (req.params.action === 'supprimer') db.prepare('DELETE FROM demands WHERE id = ?').run(id);
  else db.prepare("UPDATE demands SET status = 'close' WHERE id = ?").run(id);
  res.flash('success', req.params.action === 'supprimer' ? 'Recherche supprimée.' : 'Recherche clôturée.');
  res.redirect(req.get('Referer') && new URL(req.get('Referer'), 'http://x').pathname === '/demandes' ? '/demandes' : '/mon-compte');
});

// ---- Espace personnel ----
router.get('/mon-compte', (req, res) => {
  const messages = db.prepare(`
    SELECT m.*, l.title AS listing_title FROM messages m JOIN listings l ON l.id = m.listing_id
    WHERE m.to_user_id = ? ORDER BY m.created_at DESC LIMIT 100`).all(req.user.id);
  const unread = messages.filter((m) => !m.is_read).map((m) => m.id);
  res.render('account', {
    title: 'Mon compte',
    myListings: listings.byUser(req.user.id),
    myDemands: db.prepare('SELECT * FROM demands WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id),
    messages,
    unreadIds: unread,
  });
  if (unread.length) db.prepare('UPDATE messages SET is_read = 1 WHERE to_user_id = ?').run(req.user.id);
});

router.post('/mon-compte/profil', auth.requireAuth, (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim();
  if (name.length < 2 || name.length > 80) { res.flash('error', 'Nom invalide.'); return res.redirect('/mon-compte#profil'); }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { res.flash('error', 'Adresse e-mail invalide.'); return res.redirect('/mon-compte#profil'); }
  db.prepare('UPDATE users SET name = ?, email = ? WHERE id = ?').run(name, email || null, req.user.id);

  const pw = String(req.body.new_password || '');
  if (pw) {
    const u = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
    if (!auth.verifyPassword(String(req.body.current_password || ''), u.password_hash)) {
      res.flash('error', 'Mot de passe actuel incorrect.'); return res.redirect('/mon-compte#profil');
    }
    if (pw.length < 6) { res.flash('error', 'Le nouveau mot de passe doit contenir au moins 6 caractères.'); return res.redirect('/mon-compte#profil'); }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(auth.hashPassword(pw), req.user.id);
  }
  res.flash('success', 'Profil mis à jour.');
  res.redirect('/mon-compte#profil');
});

router.post('/mon-compte/supprimer', auth.requireAuth, (req, res) => {
  if (req.user.isAdmin) {
    res.flash('error', "Le compte administrateur ne peut pas être supprimé depuis cette page.");
    return res.redirect('/mon-compte#supprimer');
  }
  const u = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!auth.verifyPassword(String(req.body.password || ''), u.password_hash)) {
    res.flash('error', "Mot de passe incorrect : le compte n'a pas été supprimé.");
    return res.redirect('/mon-compte#supprimer');
  }
  db.prepare('SELECT id FROM listings WHERE user_id = ?').all(req.user.id).forEach((l) => listings.remove(l.id));
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
  res.clearCookie('sid', { path: '/' });
  res.flash('success', 'Votre compte et toutes vos données ont été supprimés.');
  res.redirect('/');
});

module.exports = router;
