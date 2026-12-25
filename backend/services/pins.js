const mongoose = require("mongoose");
const User = require("../models/User");
const Conversation = require("../models/Conversation");
const { RequestError } = require("./messageService");

const MAX_PINS = 3;

async function getPinnedIds(userId) {
  const user = await User.findById(userId).select("pinnedConversations").lean();
  if (!user) throw new RequestError(404, "User not found");
  return (user.pinnedConversations || []).map(String);
}

async function setPinned(userId, conversationId, pinned) {
  if (typeof conversationId !== "string" || !mongoose.isValidObjectId(conversationId) ||
      typeof pinned !== "boolean") {
    throw new RequestError(400, "Invalid pin request");
  }
  const target = new mongoose.Types.ObjectId(conversationId);
  if (!await Conversation.exists({ _id: target, participants: userId })) {
    throw new RequestError(403, "You are not a member of this conversation");
  }
  const filter = pinned ? {
    _id: userId,
    pinnedConversations: { $ne: target },
    ["pinnedConversations." + (MAX_PINS - 1)]: { $exists: false },
  } : { _id: userId };
  const update = pinned
    ? { $addToSet: { pinnedConversations: target } }
    : { $pull: { pinnedConversations: target } };
  const updated = await User.findOneAndUpdate(filter, update, { new: true })
    .select("pinnedConversations").lean();

  if (updated) return (updated.pinnedConversations || []).map(String);

  const current = await getPinnedIds(userId);
  if (pinned && !current.includes(String(target))) {
    throw new RequestError(409, "You can pin up to 3 chats or groups. Unpin one first.");
  }
  return current;
}

function markAndSort(conversations, pinnedIds) {
  const order = new Map(pinnedIds.map((id, index) => [String(id), index]));
  const result = conversations.map((conversation) => ({
    ...conversation,
    isPinned: order.has(String(conversation._id)),
  }));
  return result.sort((a, b) => {
    const left = order.get(String(a._id));
    const right = order.get(String(b._id));
    if (left !== undefined || right !== undefined) {
      return (left ?? Number.MAX_SAFE_INTEGER) - (right ?? Number.MAX_SAFE_INTEGER);
    }
    return new Date(b.updatedAt) - new Date(a.updatedAt);
  });
}

module.exports = { MAX_PINS, getPinnedIds, setPinned, markAndSort };
