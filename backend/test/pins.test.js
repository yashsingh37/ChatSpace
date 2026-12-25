const test = require("node:test");
const assert = require("node:assert/strict");
const { Types } = require("mongoose");
const User = require("../models/User");
const Conversation = require("../models/Conversation");
const { setPinned, markAndSort, MAX_PINS } = require("../services/pins");
const { updateUsername } = require("../controllers/profileController");

const userId = String(new Types.ObjectId());
const ids = Array.from({ length: 5 }, () => String(new Types.ObjectId()));

function query(value) {
  return { select: () => ({ lean: async () => value }) };
}

test("pins are sorted first and regular chats remain recent-first", () => {
  const list = ids.slice(0, 4).map((id, index) => ({
    _id: id, updatedAt: new Date(2026, 11, index + 1), isGroup: index === 2,
  }));
  const sorted = markAndSort(list, [ids[0], ids[2]]);
  assert.deepEqual(sorted.map((item) => item._id), [ids[0], ids[2], ids[3], ids[1]]);
  assert.deepEqual(sorted.map((item) => item.isPinned), [true, true, false, false]);
});

test("the model validates the maximum pin count", () => {
  const user = new User({ name: "Test", email: "test@example.com", password: "hash", pinnedConversations: ids.slice(0, MAX_PINS + 1) });
  assert.ok(user.validateSync().errors.pinnedConversations);
});

test("pin service makes a conditional atomic update, rejects a fourth pin and permits unpinning", async (t) => {
  let saved = [];
  t.mock.method(Conversation, "exists", async (filter) => {
    assert.equal(filter.participants, userId);
    return ids.includes(String(filter._id)) ? { _id: filter._id } : null;
  });
  t.mock.method(User, "findById", () => query({ pinnedConversations: [...saved] }));
  t.mock.method(User, "findOneAndUpdate", (filter, update) => {
    assert.equal(filter._id, userId);
    if (update.$addToSet) {
      assert.deepEqual(filter["pinnedConversations.2"], { $exists: false });
      const target = String(update.$addToSet.pinnedConversations);
      assert.equal(String(filter.pinnedConversations.$ne), target);
      if (saved.includes(target) || saved.length >= MAX_PINS) return query(null);
      saved.push(target);
    } else saved = saved.filter((x) => x !== String(update.$pull.pinnedConversations));
    return query({ pinnedConversations: [...saved] });
  });
  await setPinned(userId, ids[0], true);
  await setPinned(userId, ids[1], true);
  const outcomes = await Promise.allSettled([
    setPinned(userId, ids[2], true),
    setPinned(userId, ids[3], true),
  ]);
  assert.equal(outcomes.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(outcomes.filter((result) => result.status === "rejected")[0].reason.status, 409);
  assert.equal(saved.length, 3);
  assert.equal((await setPinned(userId, ids[0], true)).length, 3);
  await setPinned(userId, ids[0], false);
  assert.equal(saved.length, 2);
  await setPinned(userId, ids[4], true);
  assert.equal(saved.length, 3);
  await assert.rejects(setPinned(userId, String(new Types.ObjectId()), true), { status: 403 });
  await assert.rejects(setPinned(userId, ids[1], "true"), { status: 400 });
});

test("registered username changes are rejected through the API", async (t) => {
  t.mock.method(User, "findOneAndUpdate", (filter) => {
    assert.deepEqual(filter.$or, [{ username: { $exists: false } }, { username: null }, { username: "" }]);
    return { select: async () => null };
  });
  t.mock.method(User, "exists", async () => ({ _id: userId }));
  const res = { code: 200, body: null, status(n) { this.code = n; return this; }, json(body) { this.body = body; return this; } };
  await updateUsername({ user: { userId }, body: { username: "new_name" } }, res);
  assert.equal(res.code, 409);
  assert.match(res.body.message, /permanent/);
});

test("a legacy user can claim an available username once", async (t) => {
  let assigned = "";
  t.mock.method(User, "findOneAndUpdate", (filter, update) => {
    assert.equal(filter._id, userId);
    if (assigned) return { select: async () => null };
    assigned = update.$set.username;
    return { select: async () => ({ _id: userId, username: assigned }) };
  });
  t.mock.method(User, "exists", async () => ({ _id: userId }));
  const response = () => ({ code: 200, body: null, status(n) { this.code = n; return this; }, json(body) { this.body = body; return this; } });
  const req = { user: { userId }, body: { username: "FIRST_NAME" }, app: { get: () => null } };
  const first = response();
  await updateUsername(req, first);
  assert.equal(first.body.username, "first_name");
  const second = response();
  await updateUsername({ ...req, body: { username: "second_name" } }, second);
  assert.equal(second.code, 409);
});
