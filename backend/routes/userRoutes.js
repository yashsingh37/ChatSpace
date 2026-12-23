const router = require("express").Router();
const auth = require("../middleware/authMiddleware");
const { uploadAvatar } = require("../middleware/uploads");
const { searchUsers } = require("../controllers/userController");
const { updateUsername, updateAvatar, getAvatar } = require("../controllers/profileController");

router.get("/search", auth, searchUsers);
router.patch("/me/username", auth, updateUsername);
router.patch("/me/avatar", auth, uploadAvatar, updateAvatar);
router.get("/:userId/avatar", getAvatar);

module.exports = router;
