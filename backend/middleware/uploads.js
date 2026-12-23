const multer = require("multer");

function receiveFile(field, fileSize, fields) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize, files: 1, fields, parts: fields + 2, fieldSize: 10000 },
  }).single(field);

  return (req, res, next) => upload(req, res, (error) => {
    if (error) return res.status(400).json({
      message: error.code === "LIMIT_FILE_SIZE" ? "File exceeds upload limit" : "Invalid upload",
    });
    next();
  });
}

module.exports = {
  uploadAvatar: receiveFile("avatar", 3 * 1024 * 1024, 0),
  uploadMedia: receiveFile("media", 10 * 1024 * 1024, 2),
};
