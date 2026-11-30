/**
 * Limiteur simple en mémoire, par adresse IP : au-delà de `max` envois en `windowMs`,
 * la requête est refusée avec un message. Suffisant pour un seul serveur.
 */
function limit({ windowMs, max, message }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [ip, h] of hits) if (now - h.first > windowMs) hits.delete(ip);
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    let h = hits.get(req.ip);
    if (!h || now - h.first > windowMs) { h = { first: now, count: 0 }; hits.set(req.ip, h); }
    h.count += 1;
    if (h.count > max) {
      return res.status(429).render('error', { title: 'Trop de tentatives', message });
    }
    next();
  };
}

const HOUR = 60 * 60 * 1000;
const tryLater = 'Vous avez fait trop de demandes en peu de temps. Merci de réessayer un peu plus tard.';

module.exports = {
  limit,
  register: limit({ windowMs: HOUR, max: 5, message: tryLater }),
  contact: limit({ windowMs: 10 * 60 * 1000, max: 10, message: tryLater }),
  publish: limit({ windowMs: HOUR, max: 15, message: tryLater }),
  demand: limit({ windowMs: HOUR, max: 5, message: tryLater }),
};
