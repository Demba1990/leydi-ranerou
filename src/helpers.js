const config = require('./config');

const nf = new Intl.NumberFormat('fr-FR');

function formatPrice(price, period) {
  const base = `${nf.format(price || 0).replace(/ | /g, ' ')} FCFA`;
  return period && config.pricePeriods[period] ? `${base} ${config.pricePeriods[period]}` : base;
}

function formatNumber(n) {
  return nf.format(n || 0).replace(/ | /g, ' ');
}

function formatDate(ts) {
  return new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "à l'instant";
  const m = Math.floor(s / 60);
  if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `il y a ${d} jour${d > 1 ? 's' : ''}`;
  return `le ${formatDate(ts)}`;
}

/**
 * Normalise un numéro de téléphone en chiffres avec indicatif (sans « + »).
 * 77 123 45 67 -> 221771234567 ; +33 6 12 34 56 78 -> 33612345678.
 * Retourne null si invalide.
 */
function normalizePhone(input) {
  if (!input) return null;
  const raw = String(input).trim();
  let digits = raw.replace(/\D/g, '');
  const international = raw.startsWith('+') || digits.startsWith('00');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (!international && digits.length === 9) digits = '221' + digits;
  if (digits.startsWith('221') && digits.length !== 12) return null;
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

function displayPhone(digits) {
  if (!digits) return '';
  if (digits.startsWith('221') && digits.length === 12) {
    const n = digits.slice(3);
    return `+221 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5, 7)} ${n.slice(7)}`;
  }
  return '+' + digits;
}

function whatsappLink(digits, text) {
  const q = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${digits}${q}`;
}

function parseIntSafe(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = parseInt(String(v).replace(/[\s.]/g, ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function statusLabel(listing) {
  switch (listing.status) {
    case 'en_attente': return 'En attente de validation';
    case 'publiee': return 'Publiée';
    case 'refusee': return 'Refusée';
    case 'conclue': return listing.transaction_type === 'location' ? 'Louée' : 'Vendue';
    default: return listing.status;
  }
}

/** Construit une URL de recherche en conservant les filtres actuels. */
function queryUrl(base, query, changes) {
  const params = new URLSearchParams();
  const merged = { ...query, ...changes };
  for (const [k, v] of Object.entries(merged)) {
    if (v !== undefined && v !== null && v !== '') params.set(k, v);
  }
  const s = params.toString();
  return s ? `${base}?${s}` : base;
}

module.exports = {
  formatPrice, formatNumber, formatDate, timeAgo, normalizePhone, displayPhone,
  whatsappLink, parseIntSafe, statusLabel, queryUrl,
};
