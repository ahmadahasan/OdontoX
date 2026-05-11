const fs = require("fs");
const multer = require("multer");
const path = require("path");

const PROFILE_DIR = path.resolve(process.cwd(), "uploads", "profiles");

const ensureProfileDir = () => {
  fs.mkdirSync(PROFILE_DIR, { recursive: true });
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureProfileDir();
    cb(null, PROFILE_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueName}${ext}`);
  },
});

module.exports = multer({ storage });
