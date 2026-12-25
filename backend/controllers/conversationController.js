const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const User = require("../models/User");
const { userRooms } = require("../services/rooms");
const { getPinnedIds, setPinned, markAndSort } = require("../services/pins");

const participantFields = "name username email avatar lastSeen";
const lastMessageFields = "content sender createdAt editedAt attachment";

exports.createConversation = async (req, res) => {
  const userId = String(req.user.userId);
  const receiverId = req.body?.receiverId;
  if (typeof receiverId !== "string" || !mongoose.isValidObjectId(receiverId)) {
    return res.status(400).json({ message: "Invalid receiver" });
  }
  const receiver = String(new mongoose.Types.ObjectId(receiverId));
  if (receiver === userId) return res.status(400).json({ message: "Cannot message yourself" });
  if (!await User.exists({ _id: receiver })) return res.status(404).json({ message: "User not found" });
  const participants = [userId, receiver].sort();
  const privateKey = participants.join(":");
  let conversation = await Conversation.findOne({
    isGroup: false,
    participants: { $all: participants, $size: 2 },
  });
  if (!conversation) {
    try {
      conversation = await Conversation.findOneAndUpdate({ privateKey }, {
        $setOnInsert: { privateKey, participants, isGroup: false },
      }, { upsert: true, new: true, setDefaultsOnInsert: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
      conversation = await Conversation.findOne({ privateKey });
      if (!conversation) throw error;
    }
  }
  await conversation.populate("participants", participantFields);
  req.app.get("io")?.to(userRooms(participants)).emit("conversationUpdated", {
    conversationId: conversation._id,
  });
  res.json(conversation);
};

exports.getConversations = async (req, res) => {
  const conversations = await Conversation.find({ participants: req.user.userId })
    .populate("participants", participantFields)
    .populate("lastMessage", lastMessageFields)
    .sort({ updatedAt: -1 }).lean();
  const pins = await getPinnedIds(req.user.userId);
  res.json(markAndSort(conversations, pins));
};


exports.updatePin = async (req, res) => {
  const userId = String(req.user.userId);
  const pinnedConversations = await setPinned(
    userId, req.params.conversationId, req.body?.pinned
  );
  req.app.get("io")?.to("user:" + userId).emit("conversationUpdated", {
    conversationId: req.params.conversationId,
  });
  res.json({ pinnedConversations });
};
