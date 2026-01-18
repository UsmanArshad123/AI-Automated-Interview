// First, install multer:
// npm install multer

// Create a new file: config/multer.js
const multer = require("multer");
const path = require("path");
const fs = require("fs");

// Create uploads directory if it doesn't exist
const uploadDir = "uploads/cvs";
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir); // Store in uploads/cvs folder
  },
  filename: function (req, file, cb) {
    // Create unique filename: timestamp-originalname
    const uniqueName = Date.now() + "-" + file.originalname;
    cb(null, uniqueName);
  },
});

// File filter - only allow PDF and DOC files
const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only PDF, DOC, and DOCX files are allowed!"), false);
  }
};

// Configure multer for CV uploads
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit per file
    files: 50, // Maximum 50 files at once
  },
});

// ========================================
// AUDIO UPLOAD CONFIGURATION
// ========================================

// Create audio uploads directory
const audioUploadDir = "uploads/interview-audio";
if (!fs.existsSync(audioUploadDir)) {
  fs.mkdirSync(audioUploadDir, { recursive: true });
}

// Audio storage configuration
const audioStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, audioUploadDir); // Store in uploads/interview-audio
  },
  filename: function (req, file, cb) {
    // Keep the original filename from frontend (already unique with timestamp)
    cb(null, file.originalname);
  },
});

// Audio file filter - only allow audio files
const audioFileFilter = (req, file, cb) => {
  const allowedTypes = [
    "audio/webm",
    "audio/mp4",
    "audio/mpeg",
    "audio/wav",
    "audio/ogg"
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only audio files are allowed (webm, mp4, mp3, wav, ogg)!"), false);
  }
};

// Configure multer for audio uploads
const audioUpload = multer({
  storage: audioStorage,
  fileFilter: audioFileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit (audio files can be larger)
    files: 1 // One file at a time
  },
});

// ========================================
// PHOTO UPLOAD CONFIGURATION
// ========================================

// Create photo uploads directory
const photoUploadDir = "uploads/interview-photos";
if (!fs.existsSync(photoUploadDir)) {
  fs.mkdirSync(photoUploadDir, { recursive: true });
}

// Photo storage configuration
const photoStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, photoUploadDir); // Store in uploads/interview-photos
  },
  filename: function (req, file, cb) {
    // Keep the original filename from frontend (already unique with sessionId + timestamp)
    cb(null, file.originalname);
  },
});

// Photo file filter - only allow image files
const photoFileFilter = (req, file, cb) => {
  const allowedTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png"
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only image files are allowed (JPEG, JPG, PNG)!"), false);
  }
};

// Configure multer for photo uploads (3 photos at once)
const photoUpload = multer({
  storage: photoStorage,
  fileFilter: photoFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit per photo
    files: 3 // Exactly 3 photos (front, left, right)
  },
});

// Export upload as default for backward compatibility
module.exports = upload;

// Also export as named exports
module.exports.upload = upload;
module.exports.audioUpload = audioUpload;
module.exports.photoUpload = photoUpload;
