const router = require("express").Router();
const auth = require("../middleware/authMiddleware");
const { createConversation, getConversations, updatePin } = require("../controllers/conversationController");

router.get("/", auth, getConversations);
router.post("/", auth, createConversation);
router.put("/:conversationId/pin", auth, updatePin);

module.exports = router;
