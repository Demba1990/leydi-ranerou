const crypto = require('crypto');
const express = require('express');
const db = require('../db');
const h = require('../helpers');
const auth = require('../auth');
const listings = require('../listings');

const router = express.Router();
router.use(auth.requireAuth, auth.requireAdmin);

const STATUSES = ['en_attente', 'publiee', 'refusee', 'conclue'];

router.get('/', (req, res) => {
  const status = STATUSES.includes(req.query.statut) ? req.query.statut : 'en_attente';
  const items = db.prepare(`
    SELECT l.*, u.name AS owner_name, u.phone AS owner_phone, ${listings.COVER}
    FROM listings l JOIN users u ON u.id = l.user_id
    WHERE l.status = ? ORDER BY l.created_at DESC LIMIT 200`).all(status);
  const counts = {};
  db.prepare('SELECT status, COUNT(*) AS n FROM listings GROUP BY status').all().forEach((r) => { counts[r.status] = r.n; });
  const totals = {
    users: db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
    demands: db.prepare("SELECT COUNT(*) AS n FROM demands WHERE status = 'active'").get().n,
    messages: db.prepare('SELECT COUNT(*) AS n FROM messages').get().n,
  };
  res.render('admin', { title: 'Administration', items, status, counts, totals, statuses: STATUSES });
});

router.post('/annonces/:id/:action', (req, res, next) => {
  const id = h.parseIntSafe(req.params.id);
  const action = { valider: 'publiee', refuser: 'refusee' }[req.params.action];
  if (!id || !action) return next();
  db.prepare('UPDATE listings SET status = ?, updated_at = ? WHERE id = ?').run(action, Date.now(), id);
  res.flash('success', action === 'publiee' ? 'Annonce validée et publiée.' : 'Annonce refusée.');
  res.redirect('/admin' + (req.body.retour ? `?statut=${encodeURIComponent(req.body.retour)}` : ''));
});

function renderUsers(res, tempPassword) {
  const users = db.prepare(`
    SELECT u.*, (SELECT COUNT(*) FROM listings l WHERE l.user_id = u.id) AS nb_listings
    FROM users u ORDER BY u.created_at DESC LIMIT 500`).all();
  res.render('admin-users', { title: 'Utilisateurs', users, tempPassword });
}

router.get('/utilisateurs', (req, res) => renderUsers(res, null));

// Réinitialise le mot de passe d'un utilisateur (mot de passe oublié) et l'affiche une seule fois.
router.post('/utilisateurs/:id/mot-de-passe', (req, res) => {
  const id = h.parseIntSafe(req.params.id);
  const u = id && id !== req.user.id && db.prepare('SELECT id, name FROM users WHERE id = ?').get(id);
  if (!u) { res.flash('error', 'Action impossible.'); return res.redirect('/admin/utilisateurs'); }
  const value = crypto.randomBytes(6).toString('base64url');
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(auth.hashPassword(value), id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  res.set('Cache-Control', 'no-store');
  renderUsers(res, { name: u.name, value });
});

router.post('/utilisateurs/:id/supprimer', (req, res) => {
  const id = h.parseIntSafe(req.params.id);
  if (!id || id === req.user.id) { res.flash('error', 'Action impossible.'); return res.redirect('/admin/utilisateurs'); }
  db.prepare('SELECT id FROM listings WHERE user_id = ?').all(id).forEach((l) => listings.remove(l.id));
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.flash('success', 'Utilisateur et ses annonces supprimés.');
  res.redirect('/admin/utilisateurs');
});

module.exports = router;
