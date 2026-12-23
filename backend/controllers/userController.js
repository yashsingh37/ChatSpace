const User = require("../models/User");

exports.searchUsers = async (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  if (!search || search === "@" || search.length > 100) return res.json([]);
  const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(escape(search), "i");
  const username = new RegExp(escape(search.replace(/^@/, "")), "i");
  const users = await User.find({
    _id: { $ne: req.user.userId },
    $or: [{ name: pattern }, { username }, { email: pattern }],
  }).select("name username email avatar").limit(50);
  res.json(users);
};
