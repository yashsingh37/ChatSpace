import test from "node:test";
import assert from "node:assert/strict";
import { filterConversations, dayLabel, MAX_PINS } from "../src/conversations.js";

const conversations = [
  { _id: "1", isGroup: false, participants: [{ _id: "me", name: "Yash" }, { _id: "1", name: "Rahul", username: "rahul123" }] },
  { _id: "2", isGroup: true, groupName: "Developers", participants: [] },
];

test("filter by username without matching the signed-in user", () => {
  assert.deepEqual(filterConversations(conversations, "me", "@rahul123", "all").map((c) => c._id), ["1"]);
  assert.deepEqual(filterConversations(conversations, "me", "Yash", "all"), []);
});

test("filter private conversations and groups", () => {
  assert.equal(filterConversations(conversations, "me", "", "private").length, 1);
  assert.equal(filterConversations(conversations, "me", "dev", "groups")[0]._id, "2");
  assert.equal(filterConversations(conversations, "me", "dev", "private").length, 0);
  assert.equal(MAX_PINS, 3);
});

test("today's messages have a date label", () => assert.equal(dayLabel(new Date()), "Today"));
