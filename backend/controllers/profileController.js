const { randomUUID } = require("crypto");
const mongoose = require("mongoose");
const User = require("../models/User");
const { processImage } = require("../services/image");
const { notifyContacts } = require("../services/rooms");

const fields = "name username email avatar lastSeen";

const unclaimedUsername = { $or: [{ username: { $exists: false } }, { username: null }, { username: "" }] };

exports.updateUsername = async (req, res) => {
  const raw = req.body?.username;
  const username = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return res.status(400).json({ message: "Use 3–24 letters, numbers or underscores" });
  }
  try {
    const user = await User.findOneAndUpdate(
      { _id: req.user.userId, ...unclaimedUsername },
      { $set: { username } },
      { new: true, runValidators: true }
    ).select(fields);
    if (!user) {
      if (!await User.exists({ _id: req.user.userId })) {
        return res.status(404).json({ message: "User not found" });
      }
      return res.status(409).json({ message: "Your username is permanent and cannot be changed" });
    }
    notifyContacts(req.app.get("io"), user._id).catch(console.error);
    res.json(user);
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Username already taken" });
    throw error;
  }
};

exports.updateAvatar = async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "Select an image" });
  let image;
  try {
    image = await processImage(req.file.buffer, true);
  } catch (error) {
    return res.status(400).json({ message: "Invalid JPG, PNG or WebP image" });
  }
  const userId = req.user.userId;
  const user = await User.findByIdAndUpdate(userId, {
    $set: { avatarData: image, avatar: "/api/users/" + userId + "/avatar?v=" + randomUUID() },
  }, { new: true }).select(fields);
  if (!user) return res.status(404).json({ message: "User not found" });
  notifyContacts(req.app.get("io"), user._id).catch(console.error);
  res.json(user);
};

exports.getAvatar = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.userId)) return res.sendStatus(404);
  const user = await User.findById(req.params.userId).select("avatarData");
  if (!user?.avatarData?.length) return res.sendStatus(404);
  res.set({ "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" });
  res.send(Buffer.from(user.avatarData));
};
