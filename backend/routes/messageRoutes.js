const router = require("express").Router();
const auth = require("../middleware/authMiddleware");
const { uploadMedia } = require("../middleware/uploads");
const { getMessages, checkUploadMembership, sendMedia, getMedia } = require("../controllers/messageController");

router.get("/:messageId/media", auth, getMedia);
router.post("/:conversationId/media", auth, checkUploadMembership, uploadMedia, sendMedia);
router.get("/:conversationId", auth, getMessages);

module.exports = router;
