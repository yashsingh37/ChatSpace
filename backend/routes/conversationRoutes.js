const router = require("express").Router();
const auth = require("../middleware/authMiddleware");
const { createConversation, getConversations } = require("../controllers/conversationController");

router.get("/", auth, getConversations);
router.post("/", auth, createConversation);

module.exports = router;
