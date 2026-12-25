const { createHash } = require("crypto");
const path = require("path");
const { processImage, isImage } = require("./image");
const { RequestError } = require("./messageService");

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function safeFileName(name) {
  const base = path.basename(String(name || "attachment").replace(/\\/g, "/"))
    .replace(/[^a-zA-Z0-9._ ()-]/g, "_").trim().replace(/^\.+/, "");
  if (!base) return "attachment";
  const extension = path.extname(base);
  return base.slice(0, base.length - extension.length).slice(0, 100) + extension.slice(0, 20);
}

async function prepareMedia(file) {
  if (!file?.buffer?.length) throw new RequestError(400, "Select a non-empty file");
  if (file.buffer.length > MAX_FILE_SIZE) throw new RequestError(400, "File exceeds 10 MB");
  const original = file.buffer;
  const fileName = safeFileName(file.originalname);
  const extension = path.extname(fileName).toLowerCase();
  let buffer = original;
  let mimeType = "application/octet-stream";
  let kind = "file";
  let storedName = fileName;

  if (isImage(original)) {
    try {
      buffer = await processImage(original);
    } catch (error) {
      throw new RequestError(400, "Invalid image");
    }
    kind = "image";
    mimeType = "image/webp";
    storedName = path.basename(fileName, path.extname(fileName)) + ".webp";
  } else if (original.length >= 12 && original.toString("ascii", 4, 8) === "ftyp" &&
      /^(isom|iso[2-9]|mp4[12]|avc1|dash|M4V )$/.test(original.toString("ascii", 8, 12))) {
    kind = "video";
    mimeType = "video/mp4";
    storedName = path.basename(fileName, path.extname(fileName)) + ".mp4";
  } else if (original.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163])) &&
      original.toString("ascii", 0, 4096).includes("webm")) {
    kind = "video";
    mimeType = "video/webm";
    storedName = path.basename(fileName, path.extname(fileName)) + ".webm";
  } else if (original.subarray(0, 1024).includes(Buffer.from("%PDF-"))) {
    mimeType = "application/pdf";
    if (extension !== ".pdf") storedName += ".pdf";
  } else if ([".jpg", ".jpeg", ".png", ".webp", ".mp4", ".webm", ".pdf"].includes(extension)) {
    throw new RequestError(400, "File contents do not match the expected format");
  }

  if (buffer.length > MAX_FILE_SIZE) throw new RequestError(400, "Processed file exceeds 10 MB");

  return {
    buffer,
    metadata: {
      kind, mimeType, fileName: storedName, size: buffer.length,
      digest: createHash("sha256").update(original).digest("hex"),
    },
  };
}

module.exports = { prepareMedia, safeFileName, MAX_FILE_SIZE };
