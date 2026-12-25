const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String, required: true, select: false },
  username: { type: String, trim: true, lowercase: true, match: /^[a-z0-9_]{3,24}$/ },
  avatar: { type: String, default: "" },
  avatarData: { type: Buffer, select: false },
  lastSeen: { type: Date, default: null },
  pinnedConversations: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Conversation" }],
    default: [],
    select: false,
    validate: (pins) => pins.length <= 3,
  },
}, { timestamps: true });

userSchema.index(
  { username: 1 },
  { unique: true, partialFilterExpression: { username: { $type: "string" } } }
);

module.exports = mongoose.model("User", userSchema);
