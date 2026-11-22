const crypto = require('crypto');
const db = require('./db');
const config = require('./config');

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [saltHex, hashHex] = String(stored).split(':');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function cookieOptions(maxAge) {
  return { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge, path: '/' };
}

function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(sha256(token), userId, Date.now() + SESSION_MS);
  res.cookie('sid', token, cookieOptions(SESSION_MS));
}

function destroySession(req, res) {
  if (req.cookies.sid) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(req.cookies.sid));
  res.clearCookie('sid', { path: '/' });
}

function loadUser(req, res, next) {
  req.user = null;
  const token = req.cookies.sid;
  if (token) {
    const row = db.prepare(`
      SELECT u.id, u.name, u.phone, u.email, u.role FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?`).get(sha256(token), Date.now());
    if (row) req.user = { ...row, isAdmin: row.role === 'admin' };
  }
  next();
}

function requireAuth(req, res, next) {
  if (req.user) return next();
  res.redirect('/connexion?suite=' + encodeURIComponent(req.originalUrl));
}

function requireAdmin(req, res, next) {
  if (req.user && req.user.isAdmin) return next();
  res.status(403).render('error', { title: 'Accès refusé', message: "Cette page est réservée à l'administrateur." });
}

/** Crée (ou promeut) le compte administrateur défini dans les variables d'environnement. */
function ensureAdmin(normalizePhone) {
  const { phone, password, name } = config.admin;
  if (!phone || !password) return;
  const p = normalizePhone(phone);
  if (!p) return console.warn('ADMIN_PHONE invalide, compte administrateur non créé.');
  const existing = db.prepare('SELECT id, role FROM users WHERE phone = ?').get(p);
  if (!existing) {
    db.prepare('INSERT INTO users (name, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(name, p, hashPassword(password), 'admin', Date.now());
    console.log(`Compte administrateur créé (${p}).`);
  } else if (existing.role !== 'admin') {
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(existing.id);
  }
}

function purgeExpiredSessions() {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}

module.exports = {
  hashPassword, verifyPassword, createSession, destroySession, loadUser,
  requireAuth, requireAdmin, ensureAdmin, purgeExpiredSessions,
};
