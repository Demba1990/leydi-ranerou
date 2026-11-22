const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const config = require('./config');

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.uploadsDir),
  filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + EXT[file.mimetype]),
});

const upload = multer({
  storage,
  limits: { fileSize: config.maxPhotoSizeMB * 1024 * 1024, files: config.maxPhotos, fields: 40 },
  fileFilter: (req, file, cb) => {
    if (EXT[file.mimetype]) return cb(null, true);
    const err = new Error('Seules les photos JPG, PNG ou WEBP sont acceptées.');
    err.code = 'BAD_FILE_TYPE';
    cb(err);
  },
});

function removeFile(filename) {
  if (!filename || filename.includes('/') || filename.includes('\\')) return;
  fs.unlink(path.join(config.uploadsDir, filename), () => {});
}

function removeUploaded(files) {
  (files || []).forEach((f) => fs.unlink(f.path, () => {}));
}

module.exports = { upload, removeFile, removeUploaded };
