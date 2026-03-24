const multer = require("multer");

// Store file in memory (not on disk) — we send it directly to the AI API
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (allowed.includes(file.mimetype)) {
    cb(null, true); // accept file
  } else {
    cb(new Error("Only image files are allowed (JPG, PNG, WEBP)"), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
});

module.exports = upload;