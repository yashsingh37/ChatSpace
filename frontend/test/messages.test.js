import test from "node:test";
import assert from "node:assert/strict";
import { mergeMessages, addReceipt, preview } from "../src/messages.js";

test("an old message arriving after its edit does not undo the edit", () => {
  const original = { _id: "a", createdAt: "2026-01-01", content: "old", editVersion: 0, deliveredTo: [], readBy: [] };
  const edited = { ...original, content: "new", editVersion: 1, editedAt: "2026-01-02" };
  const list = mergeMessages([edited], [original]);
  assert.equal(list.length, 1);
  assert.equal(list[0].content, "new");
});

test("read receipts are retained and deduplicated", () => {
  let message = { _id: "a", createdAt: "2026-01-01", content: "hello", deliveredTo: [], readBy: [] };
  message = addReceipt(message, { userId: "b", status: "read" });
  message = addReceipt(message, { userId: "b", status: "delivered" });
  assert.deepEqual(message.deliveredTo, ["b"]);
  assert.deepEqual(message.readBy, ["b"]);
  assert.deepEqual(mergeMessages([message], [{ ...message, deliveredTo: [], readBy: [] }])[0].readBy, ["b"]);
});

test("media-only messages have meaningful conversation previews", () => {
  assert.equal(preview({ content: "", attachment: { kind: "image" } }), "Photo");
  assert.equal(preview({ content: "", attachment: { kind: "video" } }), "Video");
});

test("document messages display their file name in conversation previews", () => {
  assert.equal(preview({ content: "", attachment: { kind: "file", fileName: "report.pdf" } }), "report.pdf");
});
