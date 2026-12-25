const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const sharp = require("sharp");
const bcrypt = require("bcrypt");
const User = require("../models/User");
const Message = require("../models/Message");
const { processImage } = require("../services/image");
const { prepareMedia } = require("../services/media");
const { editMessage } = require("../services/messageService");

test("existing accounts may omit usernames; new usernames normalize", () => {
  const legacy = new User({ name: "Old", email: "old@example.com", password: "hash" });
  assert.equal(legacy.validateSync(), undefined);
  const user = new User({ name: "New", email: "new@example.com", password: "hash", username: "YASH123" });
  assert.equal(user.username, "yash123");
  assert.equal(user.validateSync(), undefined);
  user.username = "bad name";
  assert.ok(user.validateSync());
});

test("profile images become 256 x 256 WebP", async () => {
  const source = await sharp({ create: { width: 320, height: 240, channels: 3, background: "#176b65" } }).png().toBuffer();
  const avatar = await processImage(source, true);
  const info = await sharp(avatar).metadata();
  assert.equal(info.width, 256);
  assert.equal(info.height, 256);
  assert.equal(info.format, "webp");
});

test("attachments support a captionless message; empty text-only messages fail", async () => {
  const source = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#176b65" } }).png().toBuffer();
  const media = await prepareMedia({ buffer: source, originalname: "example.png" });
  const ids = { conversationId: new mongoose.Types.ObjectId(), sender: new mongoose.Types.ObjectId(), clientMessageId: "test-id" };
  assert.equal(media.metadata.kind, "image");
  assert.equal(media.metadata.mimeType, "image/webp");
  assert.equal(new Message({ ...ids, content: "", attachment: media.metadata, attachmentData: media.buffer }).validateSync(), undefined);
  assert.ok(new Message({ ...ids, content: "" }).validateSync());
  assert.equal(new Message({ ...ids, content: "hello" }).validateSync(), undefined);
});

test("fake HTML disguised as an image is rejected", async () => {
  await assert.rejects(prepareMedia({ buffer: Buffer.from("<html>bad</html>"), originalname: "x.png" }));
});

test("message-edit input is validated before database access", async () => {
  await assert.rejects(editMessage(null, "user", { messageId: "invalid", content: "edit" }), { status: 400 });
});

test("password hashes can be checked", async () => {
  assert.equal(await bcrypt.compare("test-password", await bcrypt.hash("test-password", 4)), true);
});

test("PDFs and arbitrary files retain their content as download-only attachments", async () => {
  const pdf = Buffer.from("%PDF-1.4\nexample");
  const result = await prepareMedia({ buffer: pdf, originalname: "report.pdf" });
  assert.equal(result.metadata.kind, "file");
  assert.equal(result.metadata.mimeType, "application/pdf");
  assert.equal(result.metadata.fileName, "report.pdf");
  assert.deepEqual(result.buffer, pdf);
  const generic = await prepareMedia({ buffer: Buffer.from("a,b\n1,2"), originalname: "report.csv" });
  assert.equal(generic.metadata.kind, "file");
  assert.equal(generic.metadata.mimeType, "application/octet-stream");
  assert.equal(generic.metadata.fileName, "report.csv");
  const html = await prepareMedia({ buffer: Buffer.from("<script>alert(1)</script>"), originalname: "note.html" });
  assert.equal(html.metadata.kind, "file");
  assert.equal(html.metadata.mimeType, "application/octet-stream");
});

test("empty, oversized and incorrectly labeled PDF files are rejected", async () => {
  await assert.rejects(prepareMedia({ buffer: Buffer.alloc(0), originalname: "empty.zip" }), { status: 400 });
  await assert.rejects(prepareMedia({ buffer: Buffer.alloc(10 * 1024 * 1024 + 1), originalname: "large.bin" }), { status: 400 });
  await assert.rejects(prepareMedia({ buffer: Buffer.from("not a pdf"), originalname: "fake.pdf" }), { status: 400 });
});

test("file names are reduced to safe download names", async () => {
  const { safeFileName } = require("../services/media");
  assert.equal(safeFileName("../../report.pdf"), "report.pdf");
  assert.equal(safeFileName("..\\..\\report.docx"), "report.docx");
  assert.equal(safeFileName('a"\r\n.txt'), "a___.txt");
});
