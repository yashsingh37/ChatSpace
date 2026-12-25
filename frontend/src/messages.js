export const id = (value) => String(value?._id || value || "");

const union = (a, b) => [...new Set([...(a || []).map(id), ...(b || []).map(id)])];

export function mergeMessage(old = {}, incoming) {
  const newer = (incoming.editVersion || 0) >= (old.editVersion || 0);
  const merged = { ...old, ...incoming };
  if (!newer) {
    merged.content = old.content;
    merged.editedAt = old.editedAt;
    merged.editVersion = old.editVersion;
    merged.updatedAt = old.updatedAt;
  }
  merged.deliveredTo = union(old.deliveredTo, incoming.deliveredTo);
  merged.readBy = union(old.readBy, incoming.readBy);
  return merged;
}

export function mergeMessages(previous, incoming) {
  const map = new Map(previous.map((message) => [id(message._id), message]));
  for (const message of incoming) map.set(id(message._id), mergeMessage(map.get(id(message._id)), message));
  return [...map.values()].sort((a, b) =>
    new Date(a.createdAt) - new Date(b.createdAt) || id(a._id).localeCompare(id(b._id))
  );
}

export function addReceipt(message, receipt) {
  return {
    ...message,
    deliveredTo: union(message.deliveredTo, [receipt.userId]),
    readBy: union(message.readBy, receipt.status === "read" ? [receipt.userId] : []),
  };
}

export function preview(message) {
  return message?.content || (message?.attachment?.kind === "image" ? "Photo" :
    message?.attachment?.kind === "video" ? "Video" :
    message?.attachment?.kind === "file" ? message.attachment.fileName || "Attachment" : "Start chatting");
}
