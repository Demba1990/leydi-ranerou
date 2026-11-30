const express = require('express');
const db = require('../db');
const h = require('../helpers');
const auth = require('../auth');
const rate = require('../ratelimit');

const router = express.Router();

// Limitation simple des tentatives de connexion (par adresse IP).
const attempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

function tooManyAttempts(ip) {
  const now = Date.now();
  const a = attempts.get(ip);
  if (!a || now - a.first > WINDOW_MS) { attempts.set(ip, { first: now, count: 1 }); return false; }
  a.count += 1;
  return a.count > MAX_ATTEMPTS;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, a] of attempts) if (now - a.first > WINDOW_MS) attempts.delete(ip);
}, WINDOW_MS).unref();

function safeNext(url) {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : '/mon-compte';
}

router.get('/inscription', (req, res) => {
  if (req.user) return res.redirect('/mon-compte');
  res.render('register', { title: 'Créer un compte', values: {}, errors: [], suite: req.query.suite || '' });
});

router.post('/inscription', rate.register, (req, res) => {
  const values = { name: String(req.body.name || '').trim(), phone: req.body.phone || '', email: String(req.body.email || '').trim() };
  const errors = [];
  const phone = h.normalizePhone(values.phone);
  if (values.name.length < 2 || values.name.length > 80) errors.push('Indiquez votre nom (2 à 80 caractères).');
  if (!phone) errors.push('Numéro de téléphone invalide (ex : 77 123 45 67).');
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.push('Adresse e-mail invalide.');
  const password = String(req.body.password || '');
  if (password.length < 6) errors.push('Le mot de passe doit contenir au moins 6 caractères.');
  if (password !== req.body.password2) errors.push('Les deux mots de passe ne correspondent pas.');
  if (phone && db.prepare('SELECT 1 FROM users WHERE phone = ?').get(phone)) errors.push('Un compte existe déjà avec ce numéro.');

  if (errors.length) return res.status(400).render('register', { title: 'Créer un compte', values, errors, suite: req.body.suite || '' });

  const r = db.prepare('INSERT INTO users (name, phone, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(values.name, phone, values.email || null, auth.hashPassword(password), Date.now());
  auth.createSession(res, Number(r.lastInsertRowid));
  res.flash('success', `Bienvenue ${values.name} ! Votre compte est créé.`);
  res.redirect(safeNext(req.body.suite));
});

router.get('/connexion', (req, res) => {
  if (req.user) return res.redirect('/mon-compte');
  res.render('login', { title: 'Connexion', phone: '', error: null, suite: req.query.suite || '' });
});

router.post('/connexion', (req, res) => {
  const render = (error) => res.status(400).render('login', { title: 'Connexion', phone: req.body.phone || '', error, suite: req.body.suite || '' });
  if (tooManyAttempts(req.ip)) return render('Trop de tentatives. Réessayez dans quelques minutes.');
  const phone = h.normalizePhone(req.body.phone);
  const user = phone && db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (!user || !auth.verifyPassword(String(req.body.password || ''), user.password_hash)) {
    return render('Numéro ou mot de passe incorrect.');
  }
  attempts.delete(req.ip);
  auth.createSession(res, user.id);
  res.redirect(safeNext(req.body.suite));
});

router.post('/deconnexion', (req, res) => {
  auth.destroySession(req, res);
  res.redirect('/');
});

module.exports = router;
