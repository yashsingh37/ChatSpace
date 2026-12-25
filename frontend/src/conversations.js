import { id } from "./messages.js";

export const MAX_PINS = 3;

export function filterConversations(conversations, userId, query, filter) {
  const term = query.trim().toLowerCase().replace(/^@/, "");
  return conversations.filter((conversation) => {
    if (filter === "private" && conversation.isGroup) return false;
    if (filter === "groups" && !conversation.isGroup) return false;
    if (!term) return true;
    if (conversation.isGroup) return (conversation.groupName || "").toLowerCase().includes(term);
    return conversation.participants.some((person) => id(person) !== userId &&
      [person?.name, person?.username, person?.email].some((value) => value?.toLowerCase().includes(term)));
  });
}

export function timeLabel(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  if (date.toDateString() === new Date().toDateString()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString([], { day: "numeric", month: "short" });
}

export function dayLabel(value) {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
