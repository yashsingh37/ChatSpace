const mongoose = require("mongoose");
const User = require("../models/User");
const Conversation = require("../models/Conversation");
const { userRooms } = require("../services/rooms");

exports.createGroup = async (req, res) => {
  const { groupName, participantIds } = req.body || {};
  if (typeof groupName !== "string" || !groupName.trim() || groupName.trim().length > 80 ||
      !Array.isArray(participantIds) || participantIds.length > 49 ||
      !participantIds.every((id) => typeof id === "string" && mongoose.isValidObjectId(id))) {
    return res.status(400).json({ message: "Invalid group details" });
  }
  const userId = String(req.user.userId);
  const participants = [...new Set([userId, ...participantIds.map((id) => String(new mongoose.Types.ObjectId(id)))])];
  if (participants.length < 3 || participants.length > 50) {
    return res.status(400).json({ message: "A group must contain 3–50 users" });
  }
  if (await User.countDocuments({ _id: { $in: participants } }) !== participants.length) {
    return res.status(404).json({ message: "Some users do not exist" });
  }
  const conversation = await Conversation.create({
    participants, isGroup: true, groupName: groupName.trim(), groupAdmin: userId,
  });
  await conversation.populate("participants", "name username email avatar lastSeen");
  req.app.get("io")?.to(userRooms(participants)).emit("conversationUpdated", { conversationId: conversation._id });
  res.status(201).json(conversation);
};
