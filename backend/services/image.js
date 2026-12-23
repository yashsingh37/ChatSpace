const sharp = require("sharp");

function isImage(buffer) {
  return (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ||
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP");
}

async function processImage(buffer, avatar = false) {
  if (!isImage(buffer)) throw new Error("Only JPG, PNG and WebP images are supported");
  const processor = sharp(buffer, { limitInputPixels: 16000000 });
  const metadata = await processor.metadata();
  if (!["jpeg", "png", "webp"].includes(metadata.format)) throw new Error("Invalid image");
  return processor.rotate().resize(
    avatar ? { width: 256, height: 256, fit: "cover" } :
      { width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }
  ).webp({ quality: 82 }).toBuffer();
}

module.exports = { processImage, isImage };
