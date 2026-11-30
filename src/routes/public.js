const express = require('express');
const db = require('../db');
const config = require('../config');
const h = require('../helpers');
const listings = require('../listings');
const rate = require('../ratelimit');

const router = express.Router();

const DEMANDS_SQL = `
  SELECT d.*, u.name AS user_name, u.phone AS user_phone
  FROM demands d JOIN users u ON u.id = d.user_id`;

router.get('/', (req, res) => {
  const counts = db.prepare(`
    SELECT transaction_type AS t, COUNT(*) AS n FROM listings WHERE status = 'publiee' GROUP BY transaction_type`).all();
  const stats = { vente: 0, location: 0 };
  counts.forEach((c) => { stats[c.t] = c.n; });
  stats.demandes = db.prepare("SELECT COUNT(*) AS n FROM demands WHERE status = 'active'").get().n;

  res.render('home', {
    title: `${config.siteName} — ${config.siteTagline}`,
    latest: listings.latest(8),
    demands: db.prepare(`${DEMANDS_SQL} WHERE d.status = 'active' ORDER BY d.created_at DESC LIMIT 3`).all(),
    stats,
  });
});

router.get('/annonces', (req, res) => {
  const result = listings.search(req.query);
  const label = config.transactions[req.query.transaction];
  res.render('listings', {
    title: label ? `Biens ${label.toLowerCase()} au Sénégal` : 'Toutes les annonces',
    ...result,
  });
});

router.get('/annonces/:id', (req, res, next) => {
  const id = h.parseIntSafe(req.params.id);
  const listing = id && listings.get(id);
  if (!listing) return next();

  const isOwner = req.user && req.user.id === listing.user_id;
  const isAdmin = req.user && req.user.isAdmin;
  const visible = listing.status === 'publiee' || listing.status === 'conclue';
  if (!visible && !isOwner && !isAdmin) return next();

  if (listing.status === 'publiee' && !isOwner) {
    db.prepare('UPDATE listings SET views = views + 1 WHERE id = ?').run(id);
  }

  const similar = db.prepare(`
    SELECT l.*, ${listings.COVER} FROM listings l
    WHERE l.status = 'publiee' AND l.id != ? AND l.transaction_type = ? AND l.property_type = ?
    ORDER BY l.created_at DESC LIMIT 4`).all(id, listing.transaction_type, listing.property_type);

  res.render('listing', {
    title: listing.title,
    listing,
    photos: listings.photos(id),
    phone: listing.contact_phone || listing.owner_phone,
    isOwner,
    canManage: isOwner || isAdmin,
    similar,
    sent: req.query.envoye === '1',
  });
});

router.post('/annonces/:id/contact', rate.contact, (req, res, next) => {
  const id = h.parseIntSafe(req.params.id);
  const listing = id && listings.get(id);
  if (!listing || listing.status !== 'publiee') return next();

  const name = String(req.body.name || '').trim().slice(0, 80);
  const phone = h.normalizePhone(req.body.phone);
  const body = String(req.body.message || '').trim().slice(0, 2000);
  if (!name || !phone || body.length < 5) {
    res.flash('error', 'Merci de renseigner votre nom, un numéro valide et un message.');
    return res.redirect(`/annonces/${id}#contact`);
  }
  db.prepare(`INSERT INTO messages (listing_id, to_user_id, sender_name, sender_phone, body, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run(id, listing.user_id, name, phone, body, Date.now());
  res.flash('success', 'Votre message a été transmis au propriétaire. Il vous recontactera.');
  res.redirect(`/annonces/${id}#contact`);
});

router.get('/demandes', (req, res) => {
  const where = ["d.status = 'active'"];
  const params = [];
  if (config.demandTransactions[req.query.transaction]) { where.push('d.transaction_type = ?'); params.push(req.query.transaction); }
  if (config.types[req.query.type]) { where.push('d.property_type = ?'); params.push(req.query.type); }
  const demands = db.prepare(`${DEMANDS_SQL} WHERE ${where.join(' AND ')} ORDER BY d.created_at DESC LIMIT 100`).all(...params);
  res.render('demands', { title: 'Ils cherchent un bien au Sénégal', demands });
});

router.get('/a-propos', (req, res) => {
  res.render('about', { title: `À propos de ${config.siteName}` });
});

router.get('/cgu', (req, res) => res.render('cgu', { title: "Conditions générales d'utilisation" }));
router.get('/confidentialite', (req, res) => res.render('confidentialite', { title: 'Politique de confidentialité' }));

// ---- Référencement (Google) ----
const origin = (req) => `${req.protocol}://${req.get('host')}`;

router.get('/robots.txt', (req, res) => {
  res.type('text/plain').send([
    'User-agent: *',
    'Disallow: /admin',
    'Disallow: /mon-compte',
    'Disallow: /publier',
    'Disallow: /connexion',
    'Disallow: /inscription',
    `Sitemap: ${origin(req)}/sitemap.xml`,
    '',
  ].join('\n'));
});

router.get('/sitemap.xml', (req, res) => {
  const base = origin(req);
  const pages = ['/', '/annonces', '/annonces?transaction=vente', '/annonces?transaction=location', '/demandes', '/a-propos'];
  const items = db.prepare("SELECT id, updated_at FROM listings WHERE status = 'publiee' ORDER BY updated_at DESC LIMIT 5000").all();
  const esc = (s) => s.replace(/&/g, '&amp;');
  const urls = pages.map((p) => `<url><loc>${esc(base + p)}</loc></url>`)
    .concat(items.map((l) => `<url><loc>${base}/annonces/${l.id}</loc><lastmod>${new Date(l.updated_at).toISOString().slice(0, 10)}</lastmod></url>`));
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
});

module.exports = router;
