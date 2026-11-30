const db = require('./db');
const config = require('./config');
const h = require('./helpers');
const { removeFile } = require('./upload');

const COVER = `(SELECT filename FROM photos p WHERE p.listing_id = l.id ORDER BY position, id LIMIT 1) AS cover`;

function validateListing(body) {
  const errors = [];
  const data = {
    title: String(body.title || '').trim(),
    description: String(body.description || '').trim(),
    transaction_type: body.transaction_type,
    property_type: body.property_type,
    price: h.parseIntSafe(body.price),
    price_period: null,
    surface: h.parseIntSafe(body.surface),
    rooms: h.parseIntSafe(body.rooms),
    localite: body.localite,
    quartier: String(body.quartier || '').trim().slice(0, 120) || null,
    contact_phone: null,
  };

  if (data.title.length < 5 || data.title.length > 120) errors.push('Le titre doit contenir entre 5 et 120 caractères.');
  if (data.description.length < 20 || data.description.length > 5000) errors.push('La description doit contenir entre 20 et 5000 caractères.');
  if (!config.transactions[data.transaction_type]) errors.push('Choisissez « À vendre » ou « À louer ».');
  if (!config.types[data.property_type]) errors.push('Choisissez un type de bien.');
  if (data.price === null) errors.push('Indiquez un prix valide en FCFA.');
  if (!config.localites.includes(data.localite)) errors.push('Choisissez une région.');
  if (!data.quartier || data.quartier.length < 2) errors.push('Indiquez la ville et le quartier.');
  if (data.transaction_type === 'location') {
    data.price_period = config.pricePeriods[body.price_period] ? body.price_period : 'mois';
  }
  if (body.contact_phone && String(body.contact_phone).trim()) {
    data.contact_phone = h.normalizePhone(body.contact_phone);
    if (!data.contact_phone) errors.push('Le numéro de contact est invalide.');
  }
  return { errors, data };
}

function search(query) {
  const where = ["l.status = 'publiee'"];
  const params = [];

  if (config.transactions[query.transaction]) { where.push('l.transaction_type = ?'); params.push(query.transaction); }
  if (config.types[query.type]) { where.push('l.property_type = ?'); params.push(query.type); }
  if (config.localites.includes(query.localite)) { where.push('l.localite = ?'); params.push(query.localite); }
  const min = h.parseIntSafe(query.prix_min);
  const max = h.parseIntSafe(query.prix_max);
  if (min !== null) { where.push('l.price >= ?'); params.push(min); }
  if (max !== null) { where.push('l.price <= ?'); params.push(max); }
  const rooms = h.parseIntSafe(query.pieces);
  if (rooms) { where.push('l.rooms >= ?'); params.push(rooms); }
  const q = String(query.q || '').trim().slice(0, 80);
  if (q) {
    where.push('(l.title LIKE ? OR l.description LIKE ? OR l.quartier LIKE ?)');
    const like = `%${q.replace(/[%_]/g, '')}%`;
    params.push(like, like, like);
  }

  const order = { prix_asc: 'l.price ASC', prix_desc: 'l.price DESC' }[query.tri] || 'l.created_at DESC';
  const whereSql = where.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) AS n FROM listings l WHERE ${whereSql}`).get(...params).n;
  const pages = Math.max(1, Math.ceil(total / config.perPage));
  const page = Math.min(Math.max(1, h.parseIntSafe(query.page) || 1), pages);
  const items = db.prepare(`SELECT l.*, ${COVER} FROM listings l WHERE ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(...params, config.perPage, (page - 1) * config.perPage);
  return { items, total, page, pages };
}

function latest(limit) {
  return db.prepare(`SELECT l.*, ${COVER} FROM listings l WHERE l.status = 'publiee' ORDER BY l.created_at DESC LIMIT ?`).all(limit);
}

function byUser(userId) {
  return db.prepare(`SELECT l.*, ${COVER} FROM listings l WHERE l.user_id = ? ORDER BY l.created_at DESC`).all(userId);
}

function get(id) {
  return db.prepare(`
    SELECT l.*, u.name AS owner_name, u.phone AS owner_phone
    FROM listings l JOIN users u ON u.id = l.user_id WHERE l.id = ?`).get(id);
}

function photos(listingId) {
  return db.prepare('SELECT * FROM photos WHERE listing_id = ? ORDER BY position, id').all(listingId);
}

function addPhotos(listingId, files) {
  const start = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM photos WHERE listing_id = ?').get(listingId).n;
  const ins = db.prepare('INSERT INTO photos (listing_id, filename, position) VALUES (?, ?, ?)');
  files.forEach((f, i) => ins.run(listingId, f.filename, start + i));
}

function removePhotos(listingId, photoIds) {
  const sel = db.prepare('SELECT filename FROM photos WHERE id = ? AND listing_id = ?');
  const del = db.prepare('DELETE FROM photos WHERE id = ? AND listing_id = ?');
  for (const pid of photoIds) {
    const row = sel.get(pid, listingId);
    if (row) { del.run(pid, listingId); removeFile(row.filename); }
  }
}

function remove(listingId) {
  photos(listingId).forEach((p) => removeFile(p.filename));
  db.prepare('DELETE FROM listings WHERE id = ?').run(listingId);
}

module.exports = { validateListing, search, latest, byUser, get, photos, addPhotos, removePhotos, remove, COVER };
