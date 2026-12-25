const mongoose = require("mongoose");
const Message = require("../models/Message");
const { sendMessage, findConversation } = require("../services/messageService");
const { prepareMedia } = require("../services/media");

exports.getMessages = async (req, res) => {
  const conversationId = req.params.conversationId;
  await findConversation(conversationId, req.user.userId);
  const parsed = Number(req.query.limit || 20);
  const limit = Number.isInteger(parsed) ? Math.max(1, Math.min(parsed, 50)) : 20;
  const filter = { conversationId };
  if (req.query.before) {
    if (typeof req.query.before !== "string" || !mongoose.isValidObjectId(req.query.before)) {
      return res.status(400).json({ message: "Invalid cursor" });
    }
    const cursor = await Message.findOne({ _id: req.query.before, conversationId }).select("createdAt");
    if (!cursor) return res.status(400).json({ message: "Invalid cursor" });
    filter.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor._id } },
    ];
  }
  const results = await Message.find(filter).sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1).populate("sender", "name username avatar").lean();
  const hasMore = results.length > limit;
  const messages = results.slice(0, limit);
  const nextCursor = hasMore ? String(messages[messages.length - 1]._id) : null;
  res.json({ messages: messages.reverse(), hasMore, nextCursor });
};

exports.checkUploadMembership = async (req, res, next) => {
  await findConversation(req.params.conversationId, req.user.userId);
  next();
};

exports.sendMedia = async (req, res) => {
  const media = await prepareMedia(req.file);
  const payload = {
    conversationId: req.params.conversationId,
    content: req.body?.content || "",
    clientMessageId: req.body?.clientMessageId,
  };
  const message = await sendMessage(req.app.get("io"), req.user.userId, payload, media);
  res.status(201).json({ success: true, message });
};

exports.getMedia = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.messageId)) return res.sendStatus(404);
  const message = await Message.findById(req.params.messageId).select("conversationId attachment");
  if (!message?.attachment) return res.sendStatus(404);
  await findConversation(String(message.conversationId), req.user.userId);
  const document = await Message.findById(message._id).select("attachmentData attachment");
  if (!document?.attachmentData?.length) return res.sendStatus(404);
  const attachment = document.attachment;
  const inline = (
    (attachment.kind === "image" && attachment.mimeType === "image/webp") ||
    (attachment.kind === "video" && ["video/mp4", "video/webm"].includes(attachment.mimeType))
  );
  res.set({
    "Content-Type": inline ? attachment.mimeType : "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  if (inline) res.set("Content-Disposition", "inline");
  else {
    res.attachment(attachment.fileName || "attachment");
    res.set("Content-Type", "application/octet-stream");
  }
  res.send(Buffer.from(document.attachmentData));
};
