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
