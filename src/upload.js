const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');
const config = require('./config');

const ACCEPTED = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SIDE = 1600;

// Les fichiers reçus sont d'abord stockés temporairement, puis convertis par processImages().
const upload = multer({
  dest: path.join(config.uploadsDir, 'tmp'),
  limits: { fileSize: config.maxPhotoSizeMB * 1024 * 1024, files: config.maxPhotos, fields: 40 },
  fileFilter: (req, file, cb) => {
    if (ACCEPTED.has(file.mimetype)) return cb(null, true);
    const err = new Error('Seules les photos JPG, PNG ou WEBP sont acceptées.');
    err.code = 'BAD_FILE_TYPE';
    cb(err);
  },
});

/**
 * Redimensionne (1600 px max), remet à l'endroit, convertit en WebP et supprime
 * les métadonnées (dont la position GPS) de chaque photo reçue.
 * Remplace f.filename par le nom du fichier final. Lance une erreur si une photo est illisible.
 */
async function processImages(files) {
  const done = [];
  try {
    for (const f of files || []) {
      const filename = crypto.randomBytes(16).toString('hex') + '.webp';
      await sharp(f.path, { failOn: 'error' })
        .rotate()
        .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 78 })
        .toFile(path.join(config.uploadsDir, filename));
      done.push(filename);
      fs.unlink(f.path, () => {});
      f.filename = filename;
    }
  } catch (e) {
    done.forEach(removeFile);
    removeUploaded(files);
    const err = new Error("Une des photos est illisible ou abîmée. Essayez avec une autre photo.");
    err.code = 'BAD_FILE_TYPE';
    throw err;
  }
}

function removeFile(filename) {
  if (!filename || filename.includes('/') || filename.includes('\\')) return;
  fs.unlink(path.join(config.uploadsDir, filename), () => {});
}

function removeUploaded(files) {
  (files || []).forEach((f) => fs.unlink(f.path, () => {}));
}

module.exports = { upload, processImages, removeFile, removeUploaded };
