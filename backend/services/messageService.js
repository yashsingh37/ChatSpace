const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const { userRooms } = require("./rooms");

const senderFields = "name username avatar";

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function findConversation(conversationId, userId) {
  if (typeof conversationId !== "string" || !mongoose.isValidObjectId(conversationId)) {
    throw new RequestError(400, "Invalid conversation");
  }
  const conversation = await Conversation.findOne({ _id: conversationId, participants: userId });
  if (!conversation) throw new RequestError(403, "Access denied");
  return conversation;
}

async function publicMessage(messageId) {
  return Message.findById(messageId)
    .select("-attachmentData -originalContent -attachment.digest")
    .populate("sender", senderFields).lean();
}

async function sendMessage(io, userId, payload, media) {
  const { conversationId, content, clientMessageId } = payload || {};
  if (typeof content !== "string" || content.length > 2000 ||
      (!media && !content.trim()) ||
      typeof clientMessageId !== "string" || !clientMessageId || clientMessageId.length > 100) {
    throw new RequestError(400, "Invalid message");
  }
  const conversation = await findConversation(conversationId, userId);
  const clean = content.trim();
  let message;
  try {
    message = await Message.create({
      conversationId: conversation._id,
      sender: userId,
      content: clean,
      originalContent: clean,
      clientMessageId,
      ...(media ? { attachment: media.metadata, attachmentData: media.buffer } : {}),
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    message = await Message.findOne({ sender: userId, clientMessageId })
      .select("+originalContent +attachment.digest");
    if (!message ||
        String(message.conversationId) !== String(conversation._id) ||
        (message.originalContent ?? message.content) !== clean ||
        Boolean(message.attachment) !== Boolean(media) ||
        (media && message.attachment.digest !== media.metadata.digest)) {
      throw new RequestError(409, "Message ID conflict");
    }
  }

  await Conversation.updateOne({
    _id: conversation._id,
    $or: [
      { lastMessageAt: { $exists: false } },
      { lastMessageAt: null },
      { lastMessageAt: { $lt: message.createdAt } },
      { lastMessageAt: message.createdAt, lastMessage: { $lt: message._id } },
    ],
  }, { $set: { lastMessage: message._id, lastMessageAt: message.createdAt } });

  const result = await publicMessage(message._id);
  io?.to(userRooms(conversation.participants)).emit("newMessage", result);
  return result;
}

async function editMessage(io, userId, payload) {
  const { messageId, content } = payload || {};
  if (typeof messageId !== "string" || !mongoose.isValidObjectId(messageId) ||
      typeof content !== "string" || content.length > 2000) {
    throw new RequestError(400, "Invalid edit");
  }
  const original = await Message.findOne({ _id: messageId, sender: userId }).select("+originalContent");
  if (!original) throw new RequestError(403, "You can only edit your own messages");
  const conversation = await findConversation(String(original.conversationId), userId);
  const clean = content.trim();
  if (!original.attachment && !clean) throw new RequestError(400, "Message cannot be empty");
  if (original.content === clean) return publicMessage(original._id);

  const updated = await Message.findOneAndUpdate(
    { _id: messageId, sender: userId },
    [{ $set: {
      content: { $literal: clean },
      editedAt: "$$NOW",
      editVersion: { $add: [{ $ifNull: ["$editVersion", 0] }, 1] },
      originalContent: { $ifNull: ["$originalContent", "$content"] },
    } }],
    { new: true, updatePipeline: true }
  ).select("_id");
  if (!updated) throw new RequestError(404, "Message not found");
  const result = await publicMessage(updated._id);
  io?.to(userRooms(conversation.participants)).emit("messageEdited", result);
  return result;
}

module.exports = { sendMessage, editMessage, findConversation, RequestError };
