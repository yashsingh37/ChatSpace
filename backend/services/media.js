const { createHash } = require("crypto");
const { processImage, isImage } = require("./image");
const { RequestError } = require("./messageService");

async function prepareMedia(file) {
  if (!file?.buffer?.length) throw new RequestError(400, "Select a media file");
  const original = file.buffer;
  let buffer = original;
  let mimeType;
  let kind;
  let extension;
  if (isImage(original)) {
    try {
      buffer = await processImage(original);
    } catch (error) {
      throw new RequestError(400, "Invalid image");
    }
    kind = "image";
    mimeType = "image/webp";
    extension = ".webp";
  } else if (original.length >= 12 && original.toString("ascii", 4, 8) === "ftyp" &&
      /^(isom|iso[2-9]|mp4[12]|avc1|dash|M4V )$/.test(original.toString("ascii", 8, 12))) {
    kind = "video";
    mimeType = "video/mp4";
    extension = ".mp4";
  } else if (original.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163])) &&
      original.toString("ascii", 0, 4096).includes("webm")) {
    kind = "video";
    mimeType = "video/webm";
    extension = ".webm";
  } else {
    throw new RequestError(400, "Only JPG, PNG, WebP, MP4 and WebM are supported");
  }
  if (buffer.length > 10 * 1024 * 1024) throw new RequestError(400, "Media exceeds 10 MB");
  const baseName = String(file.originalname || "media").replace(/[^a-zA-Z0-9._ -]/g, "_")
    .replace(/\.[^.]*$/, "").slice(0, 100) || "media";
  return {
    buffer,
    metadata: {
      kind, mimeType, fileName: baseName + extension,
      size: buffer.length,
      digest: createHash("sha256").update(original).digest("hex"),
    },
  };
}

module.exports = { prepareMedia };
