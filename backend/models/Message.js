const mongoose = require("mongoose");

const attachmentSchema = new mongoose.Schema({
  kind: { type: String, enum: ["image", "video", "file"], required: true },
  mimeType: { type: String, required: true },
  fileName: { type: String, required: true },
  size: { type: Number, required: true },
  digest: { type: String, required: true, select: false },
}, { _id: false });

const messageSchema = new mongoose.Schema({
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  content: {
    type: String,
    default: "",
    trim: true,
    maxlength: 2000,
    required: function () { return !this.attachment; },
  },
  clientMessageId: { type: String, required: true, maxlength: 100 },
  attachment: { type: attachmentSchema, default: undefined },
  attachmentData: { type: Buffer, select: false },
  deliveredTo: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  editedAt: { type: Date, default: null },
  editVersion: { type: Number, default: 0 },
  originalContent: { type: String, select: false },
}, { timestamps: true });

messageSchema.index({ conversationId: 1, createdAt: -1 });
messageSchema.index({ sender: 1, clientMessageId: 1 }, { unique: true });
messageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model("Message", messageSchema);
