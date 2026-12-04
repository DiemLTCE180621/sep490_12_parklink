const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const hasCloudinaryConfig = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
);

function buildSafeFilename(originalname) {
  const ext = path.extname(originalname) || '';
  const rawName = path.basename(originalname, ext)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${Date.now()}_${Math.round(Math.random() * 1e6)}_${rawName}${ext}`;
}

let storage;

if (hasCloudinaryConfig) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });

  storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: async (req, file) => {
      const folderMap = {
        complaints: 'ParkLink/Complaints',
        'id-cards': 'ParkLink/IdCards',
        vehicles: 'ParkLink/Vehicles'
      };
      const folder = folderMap[req.query.folder] || 'ParkLink/Chat';

      const isImage = file.mimetype?.startsWith('image/');
      const isVideo = file.mimetype?.startsWith('video/');

      if (isImage) {
        return {
          folder: folder,
          resource_type: 'image',
          allowed_formats: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif']
        };
      }

      if (isVideo) {
        return {
          folder: folder,
          resource_type: 'video',
          allowed_formats: ['mp4', 'mov', 'webm', 'ogg']
        };
      }

      return {
        folder: folder,
        resource_type: 'raw',
        public_id: buildSafeFilename(file.originalname)
      };
    }
  });
} else {
  const localUploadDir = path.join(__dirname, '../../uploads');
  if (!fs.existsSync(localUploadDir)) {
    fs.mkdirSync(localUploadDir, { recursive: true });
  }

  storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, localUploadDir);
    },
    filename: (req, file, cb) => {
      cb(null, buildSafeFilename(file.originalname));
    }
  });
}

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024
  }
});

module.exports = { cloudinary, upload };
