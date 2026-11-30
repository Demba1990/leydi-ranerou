const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cookieParser = require('cookie-parser');
const config = require('./src/config');
const db = require('./src/db');
const startedAt = Date.now();
const auth = require('./src/auth');
const helpers = require('./src/helpers');
const { removeUploaded } = require('./src/upload');

auth.ensureAdmin(helpers.normalizePhone);
auth.purgeExpiredSessions();
setInterval(auth.purgeExpiredSessions, 6 * 60 * 60 * 1000).unref();

// Version des fichiers CSS/JS/images : change dès que leur contenu change,
// pour que les navigateurs téléchargent la nouvelle version au lieu de garder l'ancienne en cache.
const assetVersion = (() => {
  const hash = crypto.createHash('sha1');
  for (const dir of ['css', 'js', 'img']) {
    const full = path.join(__dirname, 'public', dir);
    for (const file of fs.readdirSync(full).sort()) hash.update(fs.readFileSync(path.join(full, file)));
  }
  return hash.digest('hex').slice(0, 10);
})();

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', 1);
app.disable('x-powered-by');

// En-têtes de sécurité
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});

app.use(express.static(path.join(__dirname, 'public'), { maxAge: config.isProd ? '7d' : 0 }));
app.use('/uploads', express.static(config.uploadsDir, { maxAge: '30d', index: false }));
app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(cookieParser());

// Protection CSRF : refuse les formulaires envoyés depuis un autre site.
app.use((req, res, next) => {
  if (req.method !== 'POST') return next();
  const origin = req.get('Origin');
  if (origin && origin !== 'null') {
    try {
      if (new URL(origin).host !== req.get('Host')) return res.status(403).send('Requête refusée.');
    } catch { return res.status(403).send('Requête refusée.'); }
  }
  next();
});

app.use(auth.loadUser);

// Messages flash + variables communes aux vues
app.use((req, res, next) => {
  res.flash = (type, msg) => res.cookie('flash', JSON.stringify({ type, msg }), {
    httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge: 60 * 1000, path: '/',
  });
  res.locals.flash = null;
  if (req.cookies.flash) {
    try { res.locals.flash = JSON.parse(req.cookies.flash); } catch { /* ignore */ }
    res.clearCookie('flash', { path: '/' });
  }
  res.locals.v = assetVersion;
  res.locals.config = config;
  res.locals.h = helpers;
  res.locals.user = req.user;
  res.locals.currentPath = req.path;
  res.locals.query = req.query;
  next();
});

app.get('/sante', (req, res) => res.json({
  ok: true,
  baseCreeeLe: new Date(db.createdAt).toISOString(),
  serveurDemarreLe: new Date(startedAt).toISOString(),
  donneesConserveesApresRedemarrage: db.createdAt < startedAt - 1000,
}));
app.use(require('./src/routes/public'));
app.use(require('./src/routes/auth'));
app.use(require('./src/routes/account'));
app.use('/admin', require('./src/routes/admin'));

app.use((req, res) => {
  res.status(404).render('error', { title: 'Page introuvable', message: "La page demandée n'existe pas ou a été retirée." });
});

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  removeUploaded(req.files);
  if (err.code === 'LIMIT_FILE_SIZE' || err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'BAD_FILE_TYPE') {
    const msg = err.code === 'BAD_FILE_TYPE' ? err.message
      : err.code === 'LIMIT_FILE_SIZE' ? `Chaque photo doit faire moins de ${config.maxPhotoSizeMB} Mo.`
        : `Maximum ${config.maxPhotos} photos par annonce.`;
    res.flash('error', msg);
    return res.redirect(req.originalUrl);
  }
  console.error(err);
  res.status(500).render('error', { title: 'Erreur', message: 'Une erreur est survenue. Veuillez réessayer.' });
});

app.listen(config.port, () => {
  console.log(`${config.siteName} démarré sur http://localhost:${config.port}`);
});
